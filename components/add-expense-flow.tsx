"use client"

import { useState, useRef, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Tag, Users, X, Calendar as CalendarIcon, Camera, LayoutList, Repeat } from "lucide-react"
import { format, parseISO } from "date-fns"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CurrencySelect } from "@/components/currency-select"
import { ReceiptUpload } from "@/components/receipt-upload"
import { ReceiptVerification } from "@/components/receipt-verification"
import { ExpenseReview } from "@/components/expense-review"
import { PaidByDrawer } from "@/components/paid-by-drawer"
import { SplitMethodDrawer } from "@/components/split-method-drawer"
import { useExpenseStore } from "@/store/expense-store"
import { motion } from "framer-motion"
import { toast } from "sonner"
import { authFetch, canSend, OfflineError, SAVES_WITHIN } from "@/lib/auth-fetch"
import { alsoChangeNext, wait, waitingFor } from "@/lib/outbox"
import { NotOnPhone } from "@/components/connection"
import { ExpenseBody, fromBody, SavedExpense } from "@/lib/outbox-merge"
import { ApiError, parseApiError } from "@/lib/api-error"
import { DEFAULT_CURRENCY, formatMoney, MAX_AMOUNT, smallestUnit } from "@/lib/currency"
import { adjustmentsFromTaxes, isRounding, loadAdjustments, SavedAdjustment, saveAdjustments, withoutIncluded, workOutBill, tooLargeDiscount } from "@/lib/bill"
import { Amounts, EQUAL_SPLIT, fromDefaultSplit, receiptShares, Split, splitShares, sumAmounts, personInCredit } from "@/lib/split"
import { useAuth } from "@/contexts/auth-context"
import { GroupDetails, invalidateBalances, isComing, useGroups, useGroupDetails } from "@/hooks/use-groups"
import { EveryPicker } from "@/components/recurring"
import { changeNextBills, Every, EVERY, recurringQuery, repeatBill, useRecurring } from "@/hooks/use-recurring"
import { saveMemory } from "@/hooks/use-memories"
import { Owl } from "@/components/owl"
import { drafts } from "@/lib/draft"
import { tellApart } from "@/lib/names"
import { ItemClaim, useItemClaims } from "@/hooks/use-links"
import { lastPeople, likelyGroup, rememberGroup } from "@/lib/smart-defaults"

const METHODS = { equally: "EQUAL", exact: "EXACT_AMOUNT", percentage: "PERCENTAGE", shares: "SHARES" } as const

const loadSplit = (expense: SavedExpense): Split => {
  const splits = expense.splits ?? []
  const amounts = Object.fromEntries(splits.filter((s) => s.amount > 0).map((s) => [s.user_id, s.amount]))
  if (expense.split_method === "PERCENTAGE" && Math.abs(splits.reduce((sum, s) => sum + (s.percentage ?? 0), 0) - 100) < 0.005) {
    return { ...EQUAL_SPLIT, method: "percentage", percentages: Object.fromEntries(splits.map((s) => [s.user_id, s.percentage ?? 0])) }
  }
  if (expense.split_method === "SHARES" && splits.every((s) => s.shares)) {
    return { ...EQUAL_SPLIT, method: "shares", shares: Object.fromEntries(splits.map((s) => [s.user_id, s.shares!])) }
  }
  // Claiming a placeholder can leave an "equal" split uneven, so the amounts decide.
  const values = splits.map((s) => s.amount)
  if (expense.split_method === "EQUAL" && Math.max(...values) - Math.min(...values) < smallestUnit(expense.total_amount, expense.currency) * 1.5) {
    return { ...EQUAL_SPLIT, ids: splits.map((s) => s.user_id) }
  }
  return { ...EQUAL_SPLIT, method: "exact", amounts }
}

/**
 * The currency this person last picked in a group, so that a week in Thailand does not mean
 * picking baht every time. Forgotten once the group's default changes.
 */
const lastCurrency = {
  key: (groupId: string) => `unwise-currency:${groupId}`,
  get: (groupId: string, groupDefault: string) => {
    try {
      const [code, savedDefault] = (localStorage.getItem(lastCurrency.key(groupId)) ?? "").split("|")
      return code && savedDefault === groupDefault ? code : null
    } catch {
      return null
    }
  },
  set: (groupId: string, code: string, groupDefault: string) => {
    try {
      localStorage.setItem(lastCurrency.key(groupId), `${code}|${groupDefault}`)
    } catch {
      // Private windows can refuse storage. The default is used instead.
    }
  },
}

interface AddExpenseFlowProps {
  groupId?: string
  expenseId?: string
  /** Who the owl picked to pay, and who was there. */
  payerId?: string
  withIds?: string[]
  /** A bill proposed from the group's link. Saving it under the same ID is what accepts it. */
  suggestion?: { id: string; description: string; amount: string; currency?: string }
  /** A live tab whose items are already in the receipt store. The expense gets the tab's ID, so two people closing it at once still make one expense. */
  tab?: { id: string; version: number; currency?: string }
  /** A guest who said what they had on this bill. Saving it is what accepts that. */
  claimedBy?: string
}

/** What an untouched split of a new bill follows. */
const ruleOf = (group: GroupDetails) => JSON.stringify([group.defaultSplit ?? null, group.members.map((m) => m.id).sort()])

export const AddExpenseFlow = ({ groupId: initialGroupId, expenseId, payerId, withIds, suggestion, tab, claimedBy }: AddExpenseFlowProps) => {
  const router = useRouter()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const descriptionRef = useRef<HTMLInputElement>(null)

  const { data: groups, isPending, isPaused, refetch: refetchGroups } = useGroups()
  /** Null while someone is choosing another group than the suggested one. */
  const [pickedGroupId, setPickedGroupId] = useState<string | null | undefined>(initialGroupId)
  // Decided once, for the same reason as the split below.
  const likelyGroupRef = useRef<string | undefined>(undefined)
  if (!likelyGroupRef.current && groups) likelyGroupRef.current = likelyGroup(groups.map((g) => g.id))
  const internalGroupId = pickedGroupId === undefined ? likelyGroupRef.current : pickedGroupId ?? undefined
  const [description, setDescription] = useState(suggestion?.description ?? "")
  const [amount, setAmount] = useState(() => suggestion?.amount ?? (tab ? String(useExpenseStore.getState().totalAmount || "") : ""))
  const [pickedCurrency, setPickedCurrency] = useState<string | null>(suggestion?.currency ?? tab?.currency ?? null)
  const [pickedPayer, setPickedPayer] = useState<string | Amounts | null>(null)
  const [pickedSplit, setSplit] = useState<Split | null>(null)
  /** Null until picked, so that editing something else keeps the original time of day. */
  const [pickedDate, setPickedDate] = useState<Date | null>(null)
  /** The split comes from who had which receipt item, instead of from `split`. */
  const [isItemized, setIsItemized] = useState(!!tab)

  const [isPaidByOpen, setIsPaidByOpen] = useState(false)
  const [isSplitMethodOpen, setIsSplitMethodOpen] = useState(false)
  const [isReceiptOpen, setIsReceiptOpen] = useState(!!tab)
  const [receiptStep, setReceiptStep] = useState<"upload" | "verify" | "review">(tab ? "verify" : "upload")
  const [isSaving, setIsSaving] = useState(false)
  // State updates too late to stop the second tap of a double tap.
  const isSavingRef = useRef(false)
  const [showCloseConfirm, setShowCloseConfirm] = useState(false)

  const { receiptItems, adjustments, totalAmount, rounding, setReceipt, resetReceipt } = useExpenseStore()
  const [repeat, setRepeat] = useState<Every | null>(null)
  const [isRepeatOpen, setIsRepeatOpen] = useState(false)
  const { data: recurring } = useRecurring(expenseId ? internalGroupId : undefined)
  /** Asks about the next ones after a repeating bill was changed. */
  const [isAskingNext, setIsAskingNext] = useState(false)
  const [hasTabChanged, setHasTabChanged] = useState(false)
  /** Set once someone has said to save the bill without what was added to the tab later. */
  const ignoresTabRef = useRef(false)
  /** How much of the total the receipt's lines do not explain. Set while asking about it. */
  const [gap, setGap] = useState<number | null>(null)
  const acceptedGapRef = useRef<number | null>(null)
  // Someone may have joined, or changed how the group splits, a moment ago.
  const { data: detailsData, isFetchedAfterMount, refetch: refetchGroup } = useGroupDetails(internalGroupId, expenseId ? undefined : { staleTime: 0 })

  // Always loaded fresh: saving sends the whole expense, so starting from an old copy would undo
  // someone else's changes.
  const { data: savedExpense, isError, refetch } = useQuery({
    queryKey: ["expense-edit", expenseId],
    queryFn: async () => {
      // What is still waiting on this phone is newer than what the server has.
      const waiting = waitingFor(expenseId, user?.id)
      if (waiting?.body) return fromBody(waiting.body, waiting.expenseId, waiting.base)
      try {
        const response = await authFetch(`/api/expenses/${expenseId}`)
        if (!response.ok) throw await parseApiError(response)
        return await response.json() as SavedExpense
      } catch (error) {
        const known = error instanceof OfflineError && detailsData?.expenses.find((e) => e.id === expenseId)?.saved
        if (!known) throw error
        return known
      }
    },
    networkMode: "always",
    // The group is what there is to go by without a connection.
    enabled: !!expenseId && !!user && !!detailsData,
    retry: 1,
    staleTime: Infinity,
    gcTime: 0,
  })
  const { claims, isFresh: hasClaims, isError: hasNoClaims, dismiss: dismissClaim } = useItemClaims(claimedBy && internalGroupId)
  const claimRef = useRef<ItemClaim | null>(null)
  const [isLoaded, setIsLoaded] = useState(!expenseId)
  // Kept when saving is tried again, so a lost connection cannot add the expense twice.
  const [newId, setNewId] = useState(() => suggestion?.id ?? tab?.id ?? crypto.randomUUID())
  // The items and split as loaded. While these and the total are untouched, so is everyone's share.
  const loadedItemsRef = useRef("")
  const loadedSplitRef = useRef<Split | null>(null)

  useEffect(() => resetReceipt, [resetReceipt])

  useEffect(() => {
    // Reloading the page loses the scanned bill, but the tab itself is still open.
    if (tab && useExpenseStore.getState().receiptItems.length === 0) router.replace(`/groups/${initialGroupId}/tab`)
  }, [])

  useEffect(() => {
    if (!savedExpense || isLoaded || (claimedBy && !hasClaims && !hasNoClaims)) return
    setDescription(savedExpense.description)
    setAmount(String(savedExpense.total_amount))
    setPickedCurrency(savedExpense.currency)
    const payers = savedExpense.payers ?? []
    setPickedPayer(payers.length === 1 ? payers[0].user_id : Object.fromEntries(payers.map((p) => [p.user_id, p.amount_paid])))

    const items = (savedExpense.receipt_items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      assignedUsers: (item.assignments ?? []).map((a) => a.user_id),
    }))
    // Receipts saved before assignments were stored can only be edited by amount.
    const hasAssignments = items.length > 0 && items.every((item) => item.assignedUsers.length > 0)
    setReceipt({
      receiptImageUrl: savedExpense.receipt_image_url ?? null,
      receiptItems: hasAssignments ? items : [],
      isSaved: true,
      totalAmount: savedExpense.total_amount,
      tax: savedExpense.tax,
      cgst: savedExpense.cgst,
      sgst: savedExpense.sgst,
      serviceCharge: savedExpense.service_charge,
      adjustments: savedExpense.adjustments ? loadAdjustments(savedExpense.adjustments, items) : withoutIncluded(items, adjustmentsFromTaxes({
        tax: savedExpense.tax, cgst: savedExpense.cgst, sgst: savedExpense.sgst, serviceCharge: savedExpense.service_charge,
      }), savedExpense.total_amount),
    })
    if (savedExpense.split_method === "ITEMIZED" && hasAssignments) {
      loadedItemsRef.current = JSON.stringify([items, useExpenseStore.getState().adjustments])
      setIsItemized(true)
      setReceiptStep("verify")
      const claim = hasNoClaims ? undefined : claims.find((c) => c.expense_id === expenseId && c.user_id === claimedBy)
      if (claim && Date.parse(claim.version) === Date.parse(savedExpense.updated_at)) {
        claimRef.current = claim
        // Everyone else stays on what they had.
        setReceipt({ receiptItems: items.map((item, i) => {
          const others = item.assignedUsers.filter((id) => id !== claimedBy)
          return item.price <= 0 ? item : { ...item, assignedUsers: claim.items.includes(i) ? [...others, claimedBy!] : others }
        }) })
        setIsReceiptOpen(true)
      } else if (claimedBy) toast.info(hasNoClaims ? "Could not load what they picked. Open it again in a moment." : "This bill has changed since. They have to pick again.")
    }
    loadedSplitRef.current = loadSplit(savedExpense)
    setSplit(loadedSplitRef.current)
    setIsLoaded(true)
  }, [savedExpense, isLoaded, hasClaims, hasNoClaims, setReceipt])

  useEffect(() => {
    if (internalGroupId && !expenseId) descriptionRef.current?.focus()
  }, [internalGroupId, expenseId])

  const members = useMemo(() => {
    const current = detailsData?.group.members ?? []
    const list = tellApart(current, user?.id).map(({ id, name }) => ({ id, name }))
    // People who left the group stay on the expenses they were part of.
    const involved = [...(savedExpense?.payers ?? []), ...(savedExpense?.splits ?? [])].map((p) => p.user_id)
    const left = Array.from(new Set(involved)).filter((id) => !current.some((m) => m.id === id))
    return [...list, ...left.map((id) => ({ id, name: "Someone who left" }))]
  }, [detailsData, savedExpense])

  const defaultCurrency = detailsData?.group.currency ?? DEFAULT_CURRENCY
  const currency = pickedCurrency ?? (internalGroupId && lastCurrency.get(internalGroupId, defaultCurrency)) ?? defaultCurrency
  const usedCurrencies = useMemo(() =>
    Array.from(new Set([defaultCurrency, ...(detailsData?.expenses ?? []).map((e) => e.currency)])),
    [detailsData, defaultCurrency])

  // What counts as rounding depends on the currency.
  useEffect(() => setReceipt({ currency }), [currency, setReceipt])

  const isMember = (id: string) => members.some((m) => m.id === id)
  const payer = pickedPayer ?? (payerId && isMember(payerId) ? payerId : user?.id) ?? ""
  const suggestedIds = withIds?.filter(isMember) ?? []
  const memberIds = members.map((m) => m.id)
  const groupDefault = expenseId ? null : fromDefaultSplit(detailsData?.group.defaultSplit, memberIds)
  const recentIds = useMemo(
    () => (expenseId || suggestion ? null : lastPeople(detailsData?.expenses ?? [], user?.id, (detailsData?.group.members ?? []).map((m) => m.id))),
    [expenseId, suggestion, detailsData, user?.id])
  // Decided once: what others add in the meantime must not change a bill that someone is writing. The group's own
  // split is not kept, because the phone may have an old one until the group is loaded.
  const recentRef = useRef<{ groupId: string; ids: string[] | null } | null>(null)
  if (internalGroupId && detailsData && (recentRef.current?.groupId !== internalGroupId || !(recentRef.current.ids ?? []).every(isMember))) {
    recentRef.current = { groupId: internalGroupId, ids: recentIds }
  }
  const split = pickedSplit ?? (suggestedIds.length > 0 ? { ...EQUAL_SPLIT, ids: suggestedIds } : groupDefault ?? { ...EQUAL_SPLIT, ids: recentRef.current?.ids ?? null })
  const canDraft = !expenseId && !tab && !suggestion
  /** The group whose draft this form shows now. */
  const [draftGroupId, setDraftGroupId] = useState<string>()
  /** The group that the draft is kept under. Another bill can already lie in the group that was picked since. */
  const draftHomeRef = useRef<string>(undefined)
  const triedRef = useRef<ExpenseBody[]>([])
  const sentFromRef = useRef<{ groupId: string; id: string; tried: ExpenseBody[] } | null>(null)
  const [isRestored, setIsRestored] = useState(false)
  const isDoneRef = useRef(false)
  useEffect(() => {
    if (!canDraft || !user || !internalGroupId || !detailsData || draftGroupId === internalGroupId) return
    const isEmpty = !description.trim() && !amount && receiptItems.length === 0
    // A bill that may have arrived in one group cannot become a bill of another one. It stays there as it is, and
    // this form goes on as a new bill, until its own group is picked again.
    if (draftGroupId && triedRef.current.length > 0) {
      sentFromRef.current = { groupId: draftGroupId, id: newId, tried: triedRef.current }
      triedRef.current = []
      draftHomeRef.current = undefined
      const id = crypto.randomUUID()
      setNewId(id)
      if (!drafts.get(user.id, internalGroupId)) draftHomeRef.current = internalGroupId
      return setDraftGroupId(internalGroupId)
    }
    if (sentFromRef.current?.groupId === internalGroupId) {
      if (draftHomeRef.current) drafts.set(user.id, draftHomeRef.current, null)
      setNewId(sentFromRef.current.id)
      triedRef.current = sentFromRef.current.tried
      sentFromRef.current = null
      draftHomeRef.current = internalGroupId
      return setDraftGroupId(internalGroupId)
    }
    const kept = drafts.get(user.id, internalGroupId)
    const draft = isEmpty ? kept : null
    // What was typed moves along to another group, unless a different bill lies there.
    if (isEmpty || !kept || kept.id === newId) {
      if (draftHomeRef.current) drafts.set(user.id, draftHomeRef.current, null)
      draftHomeRef.current = internalGroupId
    }
    setDraftGroupId(internalGroupId)
    if (!draft) return
    const isHere = (ids: string[]) => ids.every((id) => detailsData.group.members.some((m) => m.id === id))
    setNewId(draft.id)
    triedRef.current = draft.tried ?? []
    setDescription(draft.description)
    setAmount(draft.amount)
    setPickedCurrency(draft.currency)
    if (draft.payer && isHere(typeof draft.payer === "string" ? [draft.payer] : Object.keys(draft.payer))) setPickedPayer(draft.payer)
    if (draft.split && isHere([...(draft.split.ids ?? []), ...Object.keys(draft.split.amounts), ...Object.keys(draft.split.percentages), ...Object.keys(draft.split.shares)])) setSplit(draft.split)
    if (draft.date) setPickedDate(new Date(draft.date))
    setRepeat(draft.repeat ?? null)
    if (draft.receipt) {
      setReceipt({ ...draft.receipt, receiptItems: draft.receipt.receiptItems?.map((item) => ({ ...item, assignedUsers: item.assignedUsers.filter((id) => isHere([id])) })) })
      setIsItemized(true)
      setReceiptStep("verify")
    }
    setIsRestored(true)
  }, [canDraft, user, internalGroupId, detailsData, draftGroupId])

  const keepDraft = () => {
    // Not before the draft is in the form, or the empty form would replace it.
    if (!canDraft || !user || !internalGroupId || draftGroupId !== internalGroupId || !draftHomeRef.current || isDoneRef.current) return
    const hasReceipt = isItemized && receiptItems.length > 0
    const { receiptImageUrl, place, tax, cgst, sgst, serviceCharge } = useExpenseStore.getState()
    drafts.set(user.id, draftHomeRef.current, !description.trim() && !amount && !hasReceipt ? null : {
      id: newId, description, amount, currency: pickedCurrency, payer: pickedPayer, split: pickedSplit, date: pickedDate?.toISOString() ?? null, tried: triedRef.current, repeat,
      ...(hasReceipt && { receipt: { receiptItems, adjustments, totalAmount, rounding, receiptImageUrl, place, tax, cgst, sgst, serviceCharge } }),
    })
  }
  useEffect(keepDraft, [canDraft, user, internalGroupId, draftGroupId, newId, description, amount, pickedCurrency, pickedPayer, pickedSplit, pickedDate, repeat, isItemized, receiptItems, adjustments, totalAmount, rounding])

  const finishDraft = () => {
    if (!canDraft) return
    isDoneRef.current = true
    if (user && draftHomeRef.current) drafts.set(user.id, draftHomeRef.current, null)
  }
  const startOver = () => {
    discardReceipt()
    triedRef.current = []
    setDescription("")
    setAmount("")
    setPickedCurrency(null)
    setPickedPayer(null)
    setSplit(null)
    setPickedDate(null)
    setRepeat(null)
    setNewId(crypto.randomUUID())
    setIsRestored(false)
    descriptionRef.current?.focus()
  }

  const total = Math.round((parseFloat(amount) || 0) * 100) / 100
  const followsGroup = !expenseId && !pickedSplit && !isItemized && suggestedIds.length === 0
  const groupRule = detailsData && ruleOf(detailsData.group)
  const seenRuleRef = useRef<{ groupId?: string; rule?: string }>({})
  useEffect(() => {
    if (!groupRule) return
    const seen = seenRuleRef.current
    seenRuleRef.current = { groupId: internalGroupId, rule: groupRule }
    if (followsGroup && total > 0 && seen.groupId === internalGroupId && seen.rule !== groupRule) toast.info("The group has just changed. Look at the split before you save.")
  }, [groupRule, internalGroupId])
  const isReady = isLoaded && members.length > 0

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "..."
  const getPaidByLabel = () => {
    if (typeof payer === "string") return nameOf(payer)
    const ids = Object.keys(payer)
    return ids.length === 1 ? nameOf(ids[0]) : `${ids.length} people`
  }
  const getSplitMethodLabel = () => {
    if (isItemized) return "By receipt"
    if (split.method !== "equally") return { exact: "Exact Amount", percentage: "Percentage", shares: "By shares" }[split.method]
    return split.ids && split.ids.length < members.length ? `Equally, ${split.ids.length} of ${members.length}` : "Equally"
  }

  const handleAmountChange = (value: string) => {
    setAmount(value)
    if (isItemized) setReceipt({ totalAmount: parseFloat(value) || 0 })
  }

  // Correcting a line of the bill can change its total.
  useEffect(() => {
    if (isItemized && isLoaded && totalAmount !== (parseFloat(amount) || 0)) setAmount(String(totalAmount))
  }, [totalAmount])

  const openSplit = () => (isItemized ? setIsReceiptOpen(true) : setIsSplitMethodOpen(true))

  const handleReceiptUploaded = (receiptCurrency?: string) => {
    if (receiptCurrency) setPickedCurrency(receiptCurrency)
    setAmount(String(useExpenseStore.getState().totalAmount))
    setIsItemized(true)
    setReceiptStep("verify")
  }

  const discardReceipt = () => {
    setShowCloseConfirm(false)
    setIsReceiptOpen(false)
    setReceiptStep("upload")
    setIsItemized(false)
    resetReceipt()
  }

  const save = async () => {
    if (isSavingRef.current || !isReady || !internalGroupId) return
    const name = description.trim() || (tab ? "Live tab" : isItemized ? "Scanned receipt" : "")
    if (!name || total <= 0) {
      toast.error("Please fill in all required fields")
      return
    }
    if (total > MAX_AMOUNT) {
      toast.error(`Amount exceeds maximum limit of ${formatMoney(MAX_AMOUNT, currency, 0)}`)
      return
    }

    // On a slow connection the split can still be from an old copy of the group. Without one there is nothing to wait for.
    if (followsGroup && !isFetchedAfterMount && canSend()) {
      isSavingRef.current = true
      setIsSaving(true)
      const fresh = await Promise.race([refetchGroup({ cancelRefetch: false }), new Promise<undefined>((done) => setTimeout(done, 3000))])
      isSavingRef.current = false
      setIsSaving(false)
      // The message about it comes with the new split.
      if (fresh?.data && ruleOf(fresh.data.group) !== groupRule) return
    }

    const paid = typeof payer === "string" ? { [payer]: total } : payer
    if (sumAmounts(paid) !== total) {
      toast.error(`The amounts paid add up to ${formatMoney(sumAmounts(paid), currency)}, not ${formatMoney(total, currency)}`)
      setIsReceiptOpen(false)
      setIsPaidByOpen(true)
      return
    }

    if (isItemized && receiptItems.some((item) => item.assignedUsers.length === 0)) {
      toast.error("Some receipt items have nobody assigned")
      setReceiptStep("verify")
      setIsReceiptOpen(true)
      return
    }
    // Working the shares out again could change them: claiming a placeholder adds two people's
    // shares together, which the items alone do not show.
    const isUntouched = !!savedExpense && total === savedExpense.total_amount && currency === savedExpense.currency &&
      (isItemized ? JSON.stringify([receiptItems, adjustments]) === loadedItemsRef.current : split === loadedSplitRef.current)
    const discount = isItemized && !isUntouched && tooLargeDiscount(receiptItems, adjustments)
    if (discount) {
      toast.error(`${discount.name} takes off more than its items cost. Lower it, or pick more items for it.`)
      setReceiptStep("verify")
      setIsReceiptOpen(true)
      return
    }
    const inCredit = isItemized && !isUntouched && personInCredit(receiptItems, adjustments)
    if (inCredit) {
      toast.error(`${nameOf(inCredit)} has more discounts than items. Share those with whoever had the items.`)
      setReceiptStep("verify")
      setIsReceiptOpen(true)
      return
    }
    const shares = isUntouched ? Object.fromEntries((savedExpense.splits ?? []).map((s) => [s.user_id, s.amount])) :
      isItemized ? receiptShares(receiptItems, total, adjustments, currency) : splitShares(split, total, members.map((m) => m.id), currency)
    if (sumAmounts(shares) !== total) {
      toast.error(`The split adds up to ${formatMoney(sumAmounts(shares), currency)}, not ${formatMoney(total, currency)}`)
      openSplit()
      return
    }

    if (!isUntouched && smallestUnit(total, currency) === 1 && [...Object.values(paid), ...Object.values(shares)].some((amount) => !Number.isInteger(amount))) {
      toast.error(`Use whole amounts, like ${formatMoney(Math.ceil(total / 2), currency)}`)
      if (Object.values(shares).every(Number.isInteger)) setIsPaidByOpen(true)
      else openSplit()
      return
    }

    const unexplained = isItemized && !isUntouched ? Math.round((total - workOutBill(receiptItems, adjustments).sum) * 100) / 100 : 0
    if (!isRounding(unexplained - rounding, total, currency) && acceptedGapRef.current !== unexplained) {
      setGap(unexplained)
      return
    }

    const { tax, cgst, sgst, serviceCharge, receiptImageUrl } = useExpenseStore.getState()
    // An old receipt without assignments stays a receipt as long as its amounts are untouched.
    const isOldReceipt = savedExpense?.split_method === "ITEMIZED" && !loadedItemsRef.current && total === savedExpense.total_amount
    const keepsReceipt = isItemized || isOldReceipt
    // The first try decides when it was, or the same bill sent again would look like a changed one.
    const firstTry = triedRef.current[0]?.date
    const date = pickedDate ?? (expenseId ? null : firstTry ? parseISO(firstTry) : new Date())

    rememberGroup(internalGroupId)
    isSavingRef.current = true
    setIsSaving(true)
    const body: ExpenseBody = {
      group_id: internalGroupId,
      total_amount: total,
      currency,
      description: name,
      ...(date && { date: format(date, "yyyy-MM-dd'T'HH:mm:ssXXX") }),
      split_method: keepsReceipt ? "ITEMIZED" : METHODS[split.method],
      type: "EXPENSE",
      ...(keepsReceipt && { tax, cgst, sgst, service_charge: serviceCharge }),
      receipt_image_url: receiptImageUrl,
      payers: Object.entries(paid).map(([user_id, amount_paid]) => ({ user_id, amount_paid })),
      splits: Object.entries(shares).map(([user_id, share]) => ({
        user_id,
        amount: share,
        ...(!keepsReceipt && split.method === "percentage" && { percentage: split.percentages[user_id] }),
        ...(!keepsReceipt && split.method === "shares" && { shares: split.shares[user_id] }),
      })),
      ...(isItemized && {
        receipt_items: receiptItems.map((item) => ({ id: item.id, name: item.name, price: item.price, assigned_to: item.assignedUsers })),
        // Opening and saving an older bill should not count as a change.
        ...(!(isUntouched && !savedExpense.adjustments) && { adjustments: saveAdjustments(adjustments, receiptItems, workOutBill(receiptItems, adjustments).amounts) }),
      }),
    }
    const { place } = useExpenseStore.getState()
    // A different date only says when this one was paid.
    const looksDifferent = !isUntouched || name !== savedExpense?.description || currency !== savedExpense.currency ||
      JSON.stringify(Object.entries(paid).sort()) !== JSON.stringify((savedExpense.payers ?? []).map((p) => [p.user_id, p.amount_paid]).sort())
    /** Keeps the bill on this phone until it can be sent. */
    const saveForLater = async (wasSent = false) => {
      await wait({
        expenseId: expenseId ?? newId, userId: user!.id, groupId: internalGroupId, kind: expenseId ? "edit" : "add", body, base: savedExpense,
        ...((wasSent || triedRef.current.length > 0) && { tried: wasSent ? [...triedRef.current, body] : triedRef.current }), ...(place && !expenseId && { place }), ...(repeat && { every: repeat }), ...(suggestion && { isSuggestion: true }),
      })
      lastCurrency.set(internalGroupId, currency, defaultCurrency)
      finishDraft()
      if (savedExpense?.recurring_id && looksDifferent && (!recurring || recurring.some((r) => r.id === savedExpense.recurring_id))) return setIsAskingNext(true)
      if (isItemized && !expenseId) router.push(`/groups/${internalGroupId}`)
      else router.back()
    }
    const saidOffline = () => toast.success("Saved on this phone. Everyone gets it when you're back online.")
    try {
      // Without a version, the bill was only on this phone when the form opened, and can have been sent since.
      if (waitingFor(expenseId, user?.id) || (savedExpense && !savedExpense.updated_at)) return await saveForLater()
      // An earlier version may have arrived, and this one is different: the two are brought together.
      if (canDraft && triedRef.current.some((sent) => JSON.stringify(sent) !== JSON.stringify(body))) return await saveForLater()
      if (!tab && !canSend()) {
        await saveForLater()
        saidOffline()
        return
      }
      const triedBefore = triedRef.current
      if (canDraft) {
        triedRef.current = [body]
        keepDraft()
      }
      const response = await authFetch(expenseId ? `/api/expenses/${expenseId}` : "/api/expenses", {
        method: expenseId ? "PUT" : "POST",
        within: SAVES_WITHIN,
        body: JSON.stringify({
          ...(savedExpense ? { version: savedExpense.updated_at } : { id: newId }),
          ...(tab && !ignoresTabRef.current && { tab_version: tab.version }),
          ...(tab && { knows_shared_plates: true }),
          ...body,
        }),
      })
      if (!response.ok) {
        if (canDraft && response.status < 500) {
          triedRef.current = triedBefore
          keepDraft()
        }
        throw await parseApiError(response)
      }

      // Two people can save the same tab or suggestion. The first one counts.
      const saved = await response.json() as SavedExpense
      // Not before the whole answer is here: without it, this form has to know that the bill may be there.
      finishDraft()
      lastCurrency.set(internalGroupId, currency, defaultCurrency)
      if (saved.total_amount !== total) toast.info(`Someone else saved this first, for ${formatMoney(saved.total_amount, saved.currency)}`)
      else toast.success(expenseId ? "Expense updated!" : "Expense added!")
      // The expense is saved either way, and the place can still be added later.
      if (place && !expenseId) await saveMemory(saved.id, { place }).catch(() => {})
      // It is accepted already. This only stops it from coming back if the expense is deleted later.
      if (suggestion) authFetch(`/api/groups/${internalGroupId}/suggestions/${suggestion.id}`, { method: "DELETE" }).catch(() => {})
      // Also when it was saved a bit differently from what they picked.
      if (claimRef.current) dismissClaim.mutate(claimRef.current)
      if (repeat) await repeatBill(saved.id, repeat).catch(() => toast.error("The bill is saved, but it does not repeat. Try again from its menu."))
      await invalidateBalances(queryClient)
      if (savedExpense?.recurring_id && looksDifferent) {
        const repeating = recurring ?? await queryClient.fetchQuery(recurringQuery(internalGroupId)).catch(() => [])
        if (repeating.some((r) => r.id === savedExpense.recurring_id)) return setIsAskingNext(true)
      }
      if (isItemized && !expenseId) router.push(`/groups/${internalGroupId}`)
      else router.back()
    } catch (error) {
      // Someone else changed the bill in the meantime: both changes are brought together. A tab can
      // only be closed with a connection, because others are still adding to it.
      const isLate = error instanceof ApiError && error.code === "CONFLICT_007"
      if (isLate || (error instanceof OfflineError && !tab)) {
        try {
          await saveForLater(!isLate)
          if (!isLate) saidOffline()
          return
        } catch {
          // The phone refuses to store it, so the form has to stay open.
        }
      }
      if (error instanceof ApiError && error.code === "CONFLICT_006") setHasTabChanged(true)
      else toast.error(error instanceof Error ? error.message : "Could not save this expense")
      isSavingRef.current = false
      setIsSaving(false)
    }
  }

  const shownDate = pickedDate ?? (savedExpense ? parseISO(savedExpense.date) : new Date())
  const isValid = isReady && total > 0 && (description.trim() || isItemized)

  if (isError) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-6 p-6 text-center">
        <h1 className="text-2xl font-black">Could not load this expense</h1>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => router.back()} className="border-2 border-black h-12">Go back</Button>
          <Button onClick={() => refetch()} className="h-12">Try again</Button>
        </div>
      </div>
    )
  }

  if (!internalGroupId && !groups && !isComing({ isPending, isPaused })) return <NotOnPhone onRetry={refetchGroups} />

  if (!internalGroupId) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="min-h-screen bg-white"
      >
        <header className="sticky top-0 z-40 bg-white border-b-2 border-black">
          <div className="flex items-center px-4 py-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.back()}
              className="h-10 w-10 rounded-full"
            >
              <span className="text-2xl">×</span>
            </Button>
            <div className="flex items-center gap-3 ml-2">
              <Owl isBlack isAwake={false} className="h-8 w-7" />
              <h1 className="text-xl font-black text-black tracking-tighter uppercase italic">Add Expense</h1>
            </div>
          </div>
        </header>

        <div className="p-4 space-y-4">
          <p className="text-muted-foreground font-medium">Choose a group</p>
          <div className="space-y-2">
            {!groups ? null : groups.length === 0 ? (
              <p>No groups found. Create one first!</p>
            ) : (
              groups.map((group) => (
                <button
                  key={group.id}
                  onClick={() => setPickedGroupId(group.id)}
                  className="w-full flex items-center gap-3 p-3 border-2 border-black rounded-xl hover:bg-gray-50 transition-colors shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                >
                  <div className="h-10 w-10 rounded-lg bg-gray-100 flex items-center justify-center border border-black/10">
                    <Users className="h-5 w-5 text-black" />
                  </div>
                  <span className="font-bold text-lg">{group.name}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-white flex flex-col"
    >
      <header className="sticky top-0 z-40 bg-white border-b-2 border-black">
        <div className="flex flex-col px-4 py-3 gap-2">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.back()}
              className="h-10 w-10 rounded-full"
            >
              <span className="text-2xl">×</span>
            </Button>
            <div className="flex items-center gap-2">
              <Owl isBlack isAwake={false} className="h-8 w-7" />
              <h1 className="text-xl font-black text-black tracking-tighter uppercase italic">{expenseId ? "Edit Expense" : "Add Expense"}</h1>
            </div>
            <div className="w-10" />
          </div>

          <div className="flex items-center justify-center">
            <div className="flex min-w-0 items-center gap-2 px-4 py-1.5 border-2 border-black rounded-full bg-white text-sm font-medium">
              <span className="shrink-0 text-muted-foreground">With you and:</span>
              <button
                // A tab or suggestion belongs to its group.
                disabled={!!expenseId || !!tab || !!suggestion}
                onClick={() => {
                  // Everyone and everything picked so far belongs to the other group.
                  setPickedPayer(null)
                  setPickedCurrency(null)
                  setSplit(null)
                  discardReceipt()
                  setPickedGroupId(null)
                }}
                className="flex min-w-0 items-center gap-1.5 hover:opacity-70 transition-opacity"
              >
                <div className="h-5 w-5 shrink-0 rounded-md bg-green-900 flex items-center justify-center">
                  <Users className="h-3 w-3 text-white" />
                </div>
                <span className="truncate font-bold">{detailsData?.group.name || "..."}</span>
              </button>
            </div>
          </div>
        </div>
        {isRestored && (
          <div className="flex min-h-12 items-center justify-between gap-3 border-t-2 border-black bg-[#FFF6CC] px-5 font-bold">
            Where you left off
            <button onClick={startOver} className="h-12 shrink-0 underline underline-offset-4">Start over</button>
          </div>
        )}
      </header>

      <div className="flex-1 flex flex-col justify-center px-6 space-y-8 max-w-md mx-auto w-full pb-32">
        {/* Description Field */}
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 border-2 border-black rounded-xl flex items-center justify-center bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] shrink-0">
            <Tag className="h-6 w-6 text-black" />
          </div>
          <div className="flex-1 border-b-2 border-black pb-1 group focus-within:border-green-600 transition-colors">
            <input
              ref={descriptionRef}
              type="text"
              placeholder="Enter a description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-transparent border-0 focus:outline-none focus:ring-0 text-xl font-bold placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* Amount Field */}
        <div className="flex items-center gap-4">
          <CurrencySelect
            compact
            value={currency}
            onChange={setPickedCurrency}
            recent={usedCurrencies}
            className="data-[size=default]:h-12 w-auto min-w-12 px-2 gap-1 text-xl font-black bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] shrink-0"
          />
          <div className="flex-1 border-b-2 border-black pb-1 group focus-within:border-green-600 transition-colors">
            <input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => handleAmountChange(e.target.value)}
              step="0.01"
              min="0"
              className="w-full bg-transparent border-0 focus:outline-none focus:ring-0 text-2xl font-black placeholder:text-gray-300"
            />
          </div>
        </div>

        {/* Paid By & Split Info */}
        <div className="py-2 text-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 text-base font-bold text-gray-700">
            <span>Paid by</span>
            <button
              onClick={() => setIsPaidByOpen(true)}
              className="max-w-full [overflow-wrap:anywhere] px-3 py-1.5 border-2 border-black rounded-xl bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-gray-50 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
            >
              {getPaidByLabel()}
            </button>
            <span>and split</span>
            <button
              onClick={openSplit}
              className="max-w-full [overflow-wrap:anywhere] px-3 py-1.5 border-2 border-black rounded-xl bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-gray-50 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
            >
              {getSplitMethodLabel()}
            </button>
          </div>
        </div>
        {!expenseId && !tab && !suggestion && !isItemized && (
          <button onClick={() => router.push(`/groups/${internalGroupId}/tab`)} className="mt-3 w-full h-12 flex items-center justify-center gap-2.5 font-bold active:opacity-60">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Out together? Start a live tab
          </button>
        )}
      </div>

      {/* Date & Toolbar Row (Splitwise Style) */}
      <div className="fixed bottom-[184px] left-0 right-0 px-4 py-2 bg-white flex items-center justify-between border-t border-gray-100 z-20">
        <Popover>
          <PopoverTrigger asChild>
            <button className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-transparent hover:border-black/10 hover:bg-gray-50 transition-all active:scale-95">
              <CalendarIcon className="h-5 w-5 text-black" />
              <span className="text-sm font-bold text-black">
                {format(shownDate, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd")
                  ? "Today"
                  : format(shownDate, "MMM d, yyyy")}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0 border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]" align="start">
            <Calendar
              mode="single"
              selected={shownDate}
              onSelect={(d) => d && setPickedDate(d)}
              initialFocus
            />
          </PopoverContent>
        </Popover>

        {!expenseId && !tab && (
          <Popover open={isRepeatOpen} onOpenChange={setIsRepeatOpen}>
            <PopoverTrigger asChild>
              <button aria-label="Repeat" className="mr-auto flex h-11 items-center gap-2 px-3 text-sm font-bold active:scale-95 transition-transform">
                <Repeat className="h-5 w-5" /> {repeat && EVERY[repeat]}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-48 p-0 border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]" align="start">
              <EveryPicker
                canStop
                value={repeat}
                onPick={(every) => {
                  setRepeat(every)
                  setIsRepeatOpen(false)
                }}
              />
            </PopoverContent>
          </Popover>
        )}

        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsReceiptOpen(true)}
            aria-label="Scan a receipt"
            className="p-2.5 rounded-full text-black hover:bg-gray-100 transition-all active:scale-90"
          >
            <Camera className="h-6 w-6" />
          </button>
          <button
            aria-label="Change the split"
            className="p-2.5 rounded-full text-black hover:bg-gray-100 transition-all active:scale-90"
            onClick={openSplit}
          >
            <LayoutList className="h-6 w-6" />
          </button>
        </div>
      </div>

      <div className="fixed bottom-24 left-0 right-0 px-4 pb-4 space-y-3 z-30 bg-white">
        <Button
          onClick={save}
          disabled={!isValid || isSaving}
          className="w-full h-14 text-lg font-semibold shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          {isSaving ? "Saving..." : "Save"}
        </Button>
      </div>

      <PaidByDrawer
        isOpen={isPaidByOpen}
        onClose={() => setIsPaidByOpen(false)}
        members={members}
        currency={currency}
        totalAmount={total}
        payer={payer}
        onPayerChange={setPickedPayer}
      />

      <SplitMethodDrawer
        isOpen={isSplitMethodOpen}
        onClose={() => setIsSplitMethodOpen(false)}
        totalAmount={total}
        members={members}
        currency={currency}
        split={split}
        onSplitChange={setSplit}
        groupId={internalGroupId}
        savedDefault={detailsData?.group.defaultSplit}
      />

      <Drawer
        open={isReceiptOpen}
        onOpenChange={(open) => {
          setIsReceiptOpen(open)
        }}
      >
        <DrawerContent className="border-2 border-black max-h-[90vh]">
          <DrawerHeader className="relative">
            <DrawerTitle className="text-2xl font-bold">{tab ? "Check the split" : "Scan Receipt"}</DrawerTitle>
            {receiptStep !== "upload" && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowCloseConfirm(true)}
                className="absolute right-4 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full"
              >
                <X className="h-5 w-5" />
              </Button>
            )}
          </DrawerHeader>
          <div className="overflow-y-auto p-4">
            {receiptStep === "upload" && (
              <ReceiptUpload onUploaded={handleReceiptUploaded} />
            )}
            {receiptStep === "verify" && (
              <ReceiptVerification
                onComplete={() => setReceiptStep("review")}
                groupId={internalGroupId}
                onCurrencyChange={setPickedCurrency}
                recentCurrencies={usedCurrencies}
                groupMembers={members}
                currency={currency}
              />
            )}
            {receiptStep === "review" && (
              <ExpenseReview
                onSubmit={save}
                onBack={() => setReceiptStep("verify")}
                members={members}
                currency={currency}
                description={description}
                onDescriptionChange={setDescription}
                payer={payer}
                onPayerChange={setPickedPayer}
                isSubmitting={isSaving}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog open={isAskingNext}>
        <AlertDialogContent className="border-2 border-black">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black">Change the next ones too?</AlertDialogTitle>
            <AlertDialogDescription className="sr-only">This bill repeats.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => router.back()} className="border-2 border-black h-12">Only this one</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const { id, recurring_id: recurringId } = savedExpense!
                alsoChangeNext(id, user!.id, recurringId!)
                  .then((isWaiting) => (isWaiting ? undefined : changeNextBills(recurringId!, id)))
                  .then(() => invalidateBalances(queryClient))
                  .catch(() => toast.error("The next ones stay as they were. Please try again."))
                router.back()
              }}
              className="h-12 bg-black hover:bg-gray-800"
            >
              The next ones too
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={gap !== null} onOpenChange={(open) => !open && setGap(null)}>
        <AlertDialogContent className="border-2 border-black">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black">{formatMoney(Math.abs(gap ?? 0), currency)} {(gap ?? 0) > 0 ? "is missing from the items" : "too much in the items"}</AlertDialogTitle>
            <AlertDialogDescription className="text-base font-medium">The items come to {formatMoney(total - (gap ?? 0), currency)}, and the total is {formatMoney(total, currency)}.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                acceptedGapRef.current = gap
                save()
              }}
              className="border-2 border-black h-12"
            >
              Share it between everyone
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setReceiptStep("verify")
                setIsReceiptOpen(true)
              }}
              className="h-12 bg-black hover:bg-gray-800"
            >
              Check the bill
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={hasTabChanged} onOpenChange={setHasTabChanged}>
        <AlertDialogContent className="border-2 border-black">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black">The tab changed</AlertDialogTitle>
            <AlertDialogDescription className="text-base font-medium">Someone added or removed something after you got the bill.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                ignoresTabRef.current = true
                save()
              }}
              className="border-2 border-black h-12"
            >
              Save without it
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => router.replace(`/groups/${internalGroupId}/tab`)} className="h-12 bg-black hover:bg-gray-800">Back to the tab</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Close confirmation dialog */}
      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent className="border-2 border-black">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard receipt scan?</AlertDialogTitle>
            <AlertDialogDescription>
              If you close now, your scanned receipt and all item assignments will be lost. You'll need to scan the receipt again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-black">Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={discardReceipt}
              className="bg-red-600 hover:bg-red-700 border-2 border-black"
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  )
}