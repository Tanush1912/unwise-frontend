"use client"

import { useEffect, useState } from "react"
import { Loader2, Plus, Wand2 } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { ClipHint } from "@/components/clip-hint"
import { Button } from "@/components/ui/button"
import { CurrencySelect } from "@/components/currency-select"
import { Member, useSettleDebt, useSimplifiedDebts } from "@/hooks/use-groups"
import { balancesFromDebts, Debt, formatMoney, joinMoney } from "@/lib/currency"
import { Couples, partnerOf, standIn } from "@/lib/couples"
import { cn } from "@/lib/utils"
import { initialsOf } from "@/lib/names"

interface BalancesViewProps {
  groupId: string
  members: Member[]
  currentUserId: string
  currency: string
  debts: Debt[]
  couples: Couples
  onSettleUp: (debt: Debt) => void
  onRecordPayment: () => void
  isRefreshing?: boolean
}


export const BalancesView = ({
  groupId,
  members,
  currentUserId,
  currency,
  debts: exactDebts,
  couples,
  onSettleUp,
  onRecordPayment,
  isRefreshing = false,
}: BalancesViewProps) => {
  const [isSimplified, setIsSimplified] = useState(false)
  const [targetCurrency, setTargetCurrency] = useState(currency)
  const [settling, setSettling] = useState<Debt | null>(null)

  const currencies = Array.from(new Set(exactDebts.map((d) => d.currency)))
  const canSimplify = currencies.length > 1
  const simplified = useSimplifiedDebts(groupId, targetCurrency, isSimplified && canSimplify)
  const settleDebt = useSettleDebt(groupId)

  useEffect(() => {
    if (simplified.error) {
      toast.error(simplified.error.message)
      setIsSimplified(false)
    }
  }, [simplified.error])

  const showSimplified = isSimplified && canSimplify && !!simplified.data
  const debts = showSimplified ? simplified.data! : exactDebts
  const estimate = showSimplified ? "≈ " : ""

  // Someone who left can still owe something, for example after an old bill was put back.
  const left = debts.flatMap((d) => [d.from_user, d.to_user]).filter((p, i, all) => !members.some((m) => m.id === p.id) && all.findIndex((other) => other.id === p.id) === i)
  const people: Member[] = [...members, ...left]
  const nameOf = (id: string) => people.find((m) => m.id === id)?.name ?? "Someone"
  /** A couple is named after both, and "you" are always first. */
  const named = (id: string, you: string) => {
    const partner = partnerOf(couples, id)
    if (!partner) return id === currentUserId ? you : nameOf(id)
    const first = (one: string) => nameOf(one).split(" ")[0]
    return `${id === currentUserId ? you : first(id)} & ${first(partner)}`
  }
  const subject = (id: string) => named(id, "You")
  const object = (id: string) => named(id, "you")
  const verb = (id: string, you: string, they: string) => (id === currentUserId || partnerOf(couples, id) ? you : they)

  const sortedMembers = people.filter((m) => standIn(couples, m.id, currentUserId) === m.id).sort((a, b) =>
    Number(b.id === currentUserId) - Number(a.id === currentUserId) || a.name.localeCompare(b.name)
  )

  const confirmSettle = () => {
    if (!settling?.parts) return
    settleDebt.mutate(settling.parts, {
      onSuccess: () => {
        toast.success("Settled up!")
        setSettling(null)
      },
      onError: (error) => {
        toast.error(error.message)
        setSettling(null)
      },
    })
  }

  return (
    <div>
      <ClipHint file="record-a-payment" isUseful={exactDebts.some((d) => [d.from_user.id, d.to_user.id].includes(currentUserId))} className="px-4 pt-4" />
      <div className="px-4 py-4 border-b-2 border-black space-y-4">
        <div className="flex gap-3">
          <Button
            onClick={onRecordPayment}
            disabled={isRefreshing}
            className="flex-1 h-12 border-2 border-black font-bold text-sm bg-white text-black hover:bg-gray-100 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all disabled:opacity-50"
          >
            <Plus className="h-5 w-5 mr-2" />
            {isRefreshing ? "Updating balances..." : "Record external payment"}
          </Button>
          {canSimplify && (
            <Button
              size="icon"
              onClick={() => setIsSimplified(!isSimplified)}
              aria-label="Show in one currency"
              aria-pressed={isSimplified}
              title="Show in one currency"
              className={cn(
                "h-12 w-12 border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all",
                isSimplified ? "bg-black text-white hover:bg-gray-800" : "bg-white text-black hover:bg-gray-100"
              )}
            >
              {isSimplified && simplified.isFetching ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />}
            </Button>
          )}
        </div>
        {isSimplified && canSimplify && (
          <div className="flex items-center justify-between gap-3">
            <CurrencySelect
              value={targetCurrency}
              onChange={setTargetCurrency}
              recent={Array.from(new Set([currency, ...currencies]))}
              className="w-auto font-bold"
            />
            {/* The rate provider's terms require this link. */}
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-muted-foreground underline"
            >
              Rates By Exchange Rate API
            </a>
          </div>
        )}
      </div>

      <div className="divide-y-2 divide-black">
        {sortedMembers.map((member) => {
          const balances = balancesFromDebts(debts, member.id)
          const owed = balances.filter((b) => b.amount > 0)
          const owes = balances.filter((b) => b.amount < 0)
          const otherIn = (debt: Debt) => (debt.to_user.id === member.id ? debt.from_user : debt.to_user)
          const memberDebts = debts
            .filter((d) => d.to_user.id === member.id || d.from_user.id === member.id)
            .sort((a, b) => otherIn(a).name.localeCompare(otherIn(b).name))

          return (
            <div key={member.id} className="bg-white">
              <div className="px-4 py-4 flex items-center gap-4">
                <Avatar className="h-12 w-12 border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                  <AvatarImage src={member.avatar_url} className="object-cover" />
                  <AvatarFallback className="bg-gray-100 font-bold">{initialsOf(member.name)}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-base font-bold line-clamp-2 [overflow-wrap:anywhere]">{subject(member.id)}</p>
                  {memberDebts.length === 0 && (
                    <p className="text-sm font-medium text-muted-foreground">Settled up</p>
                  )}
                  {owed.length > 0 && (
                    <p className="text-sm font-medium text-muted-foreground">
                      {verb(member.id, "get back", "gets back")}{" "}
                      <span className="text-green-600 font-black">{estimate}{joinMoney(owed, currency)}</span>
                    </p>
                  )}
                  {owes.length > 0 && (
                    <p className="text-sm font-medium text-muted-foreground">
                      {verb(member.id, "owe", "owes")}{" "}
                      <span className="text-orange-600 font-black">{estimate}{joinMoney(owes, currency)}</span>
                    </p>
                  )}
                </div>
              </div>

              {memberDebts.length > 0 && (
                <div className="pb-4">
                  {memberDebts.map((debt, idx) => {
                    const isIncoming = debt.to_user.id === member.id
                    const other = otherIn(debt)
                    const isEstimate = debt.parts?.some((part) => part.currency !== debt.currency)
                    return (
                      <div key={`${other.id}-${debt.currency}`} className="flex ml-10 relative">
                        <div className="absolute -left-4 top-0 bottom-0 w-[2px] bg-gray-200" />
                        <div className="absolute -left-4 top-1/2 w-4 h-[2px] bg-gray-200" />
                        {idx === memberDebts.length - 1 && (
                          <div className="absolute -left-4 top-1/2 bottom-0 w-[2px] bg-white z-10" />
                        )}

                        <div className="flex-1 min-w-0 flex items-center gap-3 p-2 bg-gray-50/50 rounded-lg mr-4 border border-transparent hover:border-gray-200 transition-all mb-1">
                          <Avatar className="h-8 w-8 border border-black shrink-0">
                            <AvatarImage src={members.find((m) => m.id === other.id)?.avatar_url} className="object-cover" />
                            <AvatarFallback className="text-[10px] font-bold">{initialsOf(other.name)}</AvatarFallback>
                          </Avatar>
                          <p className="flex-1 min-w-0 text-sm [overflow-wrap:anywhere]">
                            <span className="font-bold">{subject(debt.from_user.id)}</span>
                            <span className="text-muted-foreground"> {verb(debt.from_user.id, "owe", "owes")} </span>
                            <span className={cn("font-bold", isIncoming ? "text-green-600" : "text-orange-600")}>
                              {isEstimate && "≈ "}{formatMoney(debt.amount, debt.currency)}
                            </span>
                            <span className="text-muted-foreground"> to </span>
                            <span className="font-semibold">{object(debt.to_user.id)}</span>
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isRefreshing}
                            onClick={() => (debt.parts ? setSettling(debt) : onSettleUp(debt))}
                            className="h-8 border-2 border-black font-bold text-[10px] uppercase tracking-tight bg-white hover:bg-gray-50 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none shrink-0 disabled:opacity-50"
                          >
                            Settle
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {members.length === 0 && (
        <div className="px-4 py-12 text-center">
          <p className="text-muted-foreground font-medium italic">No members yet</p>
        </div>
      )}

      <AlertDialog open={!!settling} onOpenChange={(open) => !open && setSettling(null)}>
        <AlertDialogContent className="border-2 border-black">
          {settling && (
            <AlertDialogHeader>
              <AlertDialogTitle className="text-xl font-black">
                {subject(settling.from_user.id)} {verb(settling.from_user.id, "pay", "pays")} {object(settling.to_user.id)} ≈ {formatMoney(settling.amount, settling.currency)}
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <ul className="text-base font-medium text-black space-y-1">
                  {settling.parts?.map((part) => (
                    <li key={part.currency}>
                      {subject(part.from_user_id)} {verb(part.from_user_id, "owe", "owes")} {object(part.to_user_id)}{" "}
                      <span className="font-black">{formatMoney(part.amount, part.currency)}</span>
                    </li>
                  ))}
                </ul>
              </AlertDialogDescription>
            </AlertDialogHeader>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-black h-12">Cancel</AlertDialogCancel>
            <Button onClick={confirmSettle} disabled={settleDebt.isPending} className="h-12 font-semibold">
              {settleDebt.isPending ? "Saving..." : settling?.parts?.length === 1 ? "Mark as settled" : "Mark all as settled"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
