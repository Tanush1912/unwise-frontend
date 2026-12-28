"use client"

import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { currencySymbol, formatMoney, typedMoney, LONG_AMOUNT, fitMoney } from "@/lib/currency"
import { useSetDefaultSplit } from "@/hooks/use-groups"
import { Amounts, DefaultSplit, fromDefaultSplit, isSameDefault, Split, SplitMethod, splitShares, sumAmounts, toDefaultSplit } from "@/lib/split"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Minus, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface SplitMethodDrawerProps {
  isOpen: boolean
  onClose: () => void
  totalAmount: number
  currency: string
  members: Array<{ id: string; name: string }>
  split: Split
  onSplitChange: (split: Split) => void
  groupId?: string
  /** How new bills in this group are split now. */
  savedDefault?: DefaultSplit
}

const toText = (amounts: Amounts) =>
  Object.fromEntries(Object.entries(amounts).map(([id, amount]) => [id, String(amount)]))

const toNumbers = (texts: Record<string, string>): Amounts =>
  Object.fromEntries(Object.entries(texts).map(([id, text]) => [id, parseFloat(text) || 0] as const).filter(([, n]) => n > 0))

export const SplitMethodDrawer = ({
  isOpen,
  onClose,
  totalAmount,
  currency,
  members,
  split,
  onSplitChange,
  groupId,
  savedDefault,
}: SplitMethodDrawerProps) => {
  const [method, setMethod] = useState<SplitMethod>("equally")
  const [equalIds, setEqualIds] = useState<string[]>([])
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({})
  const [percentages, setPercentages] = useState<Record<string, string>>({})
  const [partsOf, setPartsOf] = useState<Amounts>({})
  const [isDefault, setIsDefault] = useState(false)
  const setDefaultSplit = useSetDefaultSplit(groupId)
  const memberIds = members.map((m) => m.id)

  // The drawer stays mounted while closed, so it picks up the current split on opening.
  useEffect(() => {
    if (!isOpen) return
    setMethod(split.method)
    setEqualIds(split.ids ?? members.map((m) => m.id))
    setExactAmounts(toText(split.amounts))
    setPercentages(toText(split.percentages))
    setPartsOf(split.method === "shares" ? split.shares : Object.fromEntries(memberIds.map((id) => [id, 1])))
    setIsDefault(!!savedDefault && isSameDefault(toDefaultSplit(split, memberIds), toDefaultSplit(fromDefaultSplit(savedDefault, memberIds) ?? { ...split, method: "exact" }, memberIds)))
  }, [isOpen])

  const exactTotal = sumAmounts(toNumbers(exactAmounts))
  const exactRemaining = Math.round((totalAmount - exactTotal) * 100) / 100
  const percentageTotal = sumAmounts(toNumbers(percentages))
  const percentageRemaining = Math.round((100 - percentageTotal) * 100) / 100

  const draft: Split = { method, ids: equalIds, amounts: toNumbers(exactAmounts), percentages: toNumbers(percentages), shares: partsOf }
  const shares = splitShares(draft, totalAmount, [], currency)

  const handleEqualChange = (id: string, checked: boolean) =>
    setEqualIds(checked ? [...equalIds, id] : equalIds.filter((other) => other !== id))

  const handleExactAmountChange = (id: string, value: string) => {
    setExactAmounts({ ...exactAmounts, [id]: typedMoney(value, exactAmounts[id] ?? "", currency) })
  }

  const handlePercentageChange = (id: string, value: string) => {
    const cleaned = typedMoney(value, percentages[id] ?? "", currency, 2)
    if ((parseFloat(cleaned) || 0) <= 100) setPercentages({ ...percentages, [id]: cleaned })
  }

  const totalParts = sumAmounts(partsOf)
  const handlePartsChange = (id: string, change: number) =>
    setPartsOf({ ...partsOf, [id]: Math.min(99, Math.max(0, (partsOf[id] ?? 0) + change)) })

  const handleReset = () => {
    setEqualIds(memberIds)
    setPartsOf(Object.fromEntries(memberIds.map((id) => [id, 1])))
    setExactAmounts({})
    setPercentages({})
  }

  const handleSave = () => {
    // Null keeps meaning "everyone", so the split still fits if the group changes.
    onSplitChange(equalIds.length === members.length ? { ...draft, ids: null } : draft)
    const before = toDefaultSplit(fromDefaultSplit(savedDefault, memberIds) ?? { ...draft, method: "exact" }, memberIds)
    const wasDefault = isSameDefault(toDefaultSplit(split, memberIds), before)
    // Unticked means "forget it" only when it was ticked for this split. Otherwise this is just
    // one bill that is split differently.
    const after = isDefault ? toDefaultSplit(draft, memberIds) : wasDefault && method === split.method ? null : before
    if (!isSameDefault(before, after)) {
      setDefaultSplit.mutate(after, {
        onSuccess: () => toast.success(after ? "New bills here will be split like this" : "New bills here will be split equally"),
        onError: (error) => toast.error(error.message),
      })
    }
    onClose()
  }

  const canSave =
    method === "equally" ? equalIds.length > 0 :
      method === "exact" ? exactRemaining === 0 && exactTotal > 0 :
        method === "shares" ? totalParts > 0 :
          percentageRemaining === 0

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] bg-black/50" onClick={onClose}>
      <div
        className="absolute bottom-0 left-0 right-0 bg-white border-t-4 border-black rounded-t-2xl h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b-2 border-black shrink-0">
          <h2 className="text-xl font-bold">How to split?</h2>
          <Button aria-label="Close" variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 rounded-full">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex border-b-2 border-black bg-white z-10 shrink-0">
          <button aria-label="Equally"
            onClick={() => setMethod("equally")}
            className={cn(
              "flex-1 py-3 font-black text-xl border-r-2 border-black transition-all",
              method === "equally" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            )}
          >
            =
          </button>
          <button aria-label="Exact amounts"
            onClick={() => setMethod("exact")}
            className={cn(
              "flex-1 py-3 font-black text-xl border-r-2 border-black transition-all",
              method === "exact" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            )}
          >
            1.23
          </button>
          <button aria-label="Percentages"
            onClick={() => setMethod("percentage")}
            className={cn(
              "flex-1 py-3 font-black text-xl border-r-2 border-black transition-all",
              method === "percentage" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            )}
          >
            %
          </button>
          <button aria-label="Shares"
            onClick={() => setMethod("shares")}
            className={cn(
              "flex-1 py-3 font-black text-xl transition-all",
              method === "shares" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            )}
          >
            2:1
          </button>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 space-y-4">
            {method === "equally" && (
              <div className="space-y-3">
                {members.map((member) => (
                  <div
                    key={member.id}
                    onClick={() => handleEqualChange(member.id, !equalIds.includes(member.id))}
                    className={cn(
                      "flex items-center gap-4 p-4 rounded-xl border-2 border-black cursor-pointer transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none",
                      equalIds.includes(member.id) ? "bg-gray-50" : "bg-white"
                    )}
                  >
                    <Checkbox
                      aria-label={member.name}
                      checked={equalIds.includes(member.id)}
                      onCheckedChange={(checked) => handleEqualChange(member.id, checked as boolean)}
                      className="h-6 w-6 border-2 border-black data-[state=checked]:bg-black"
                    />
                    <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
                    <span className="min-w-0 flex-1 basis-24 font-bold text-lg [overflow-wrap:anywhere]">
                      {member.name}
                    </span>
                    {equalIds.includes(member.id) && (
                      <span className="ml-auto font-black text-black">{formatMoney(shares[member.id] ?? 0, currency)}</span>
                    )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {method === "exact" && (
              <div className="space-y-4">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 rounded-xl border-2 border-black bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
                  >
                    <label className="min-w-0 flex-1 basis-28 font-bold text-lg [overflow-wrap:anywhere]">{member.name}</label>
                    <div className={cn("relative shrink-0", (exactAmounts[member.id]?.length ?? 0) > LONG_AMOUNT ? "w-full" : "w-48")}>
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-lg font-black text-black">
                        {currencySymbol(currency).trim()}
                      </span>
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={exactAmounts[member.id] || ""}
                        onChange={(e) => handleExactAmountChange(member.id, e.target.value)}
                        placeholder="0.00"
                        className="pl-16 py-3 border-2 border-black text-lg font-bold rounded-lg focus-visible:ring-black w-full h-12"
                      />
                    </div>
                  </div>
                ))}
                <div className="mt-8 p-6 bg-black text-white border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]">
                  <div className="flex flex-wrap justify-between items-center gap-x-3 mb-2">
                    <span className="font-bold opacity-80">Total split:</span>
                    <span className="ml-auto font-black" style={fitMoney([formatMoney(exactTotal, currency), formatMoney(totalAmount, currency)], 24, "9rem")}>
                      {formatMoney(exactTotal, currency)} / {formatMoney(totalAmount, currency)}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-x-3">
                    <span className="font-bold opacity-80">Remaining:</span>
                    <span
                      className={cn(
                        "ml-auto font-black",
                        Math.abs(exactRemaining) < 0.01 ? "text-green-400" : "text-orange-400"
                      )}
                      style={fitMoney([`-${formatMoney(exactRemaining, currency)}`], 24, "9rem")}
                    >
                      {exactRemaining < 0 && "-"}{formatMoney(exactRemaining, currency)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {method === "percentage" && (
              <div className="space-y-4">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-end gap-2 p-3 rounded-xl border-2 border-black bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
                  >
                    <label className="min-w-0 flex-1 basis-24 font-bold text-base [overflow-wrap:anywhere]">{member.name}</label>
                    <div className="relative w-24 shrink-0">
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={percentages[member.id] || ""}
                        onChange={(e) => handlePercentageChange(member.id, e.target.value)}
                        placeholder="0"
                        className="pr-8 py-2 border-2 border-black text-base font-bold rounded-lg focus-visible:ring-black text-right w-full h-10"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-base font-black text-black">
                        %
                      </span>
                    </div>
                    <div className="min-w-20 text-right">
                      <span className="font-black text-black text-sm">
                        {formatMoney(shares[member.id] ?? 0, currency)}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="mt-8 p-6 bg-black text-white border-2 border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]">
                  <div className="flex flex-wrap justify-between items-center gap-x-3 mb-2">
                    <span className="font-bold opacity-80">Total split:</span>
                    <span className="font-black text-2xl">{percentageTotal.toFixed(2)}% / 100%</span>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-x-3">
                    <span className="font-bold opacity-80">Remaining:</span>
                    <span
                      className={cn(
                        "font-black text-2xl",
                        Math.abs(percentageRemaining) < 0.01 ? "text-green-400" : "text-orange-400"
                      )}
                    >
                      {percentageRemaining.toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>
            )}

            {method === "shares" && members.map((member) => {
              const parts = partsOf[member.id] ?? 0
              return (
                <div key={member.id} className={cn("flex items-center gap-3 p-3 rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]", parts === 0 && "opacity-50")}>
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-bold text-lg leading-tight">{member.name}</p>
                    <p className="text-sm font-bold text-muted-foreground">{formatMoney(shares[member.id] ?? 0, currency)}</p>
                  </div>
                  <button onClick={() => handlePartsChange(member.id, -1)} disabled={parts === 0} aria-label={`Less for ${member.name}`} className="h-11 w-11 shrink-0 rounded-xl border-2 border-black flex items-center justify-center active:bg-gray-100">
                    <Minus className="h-5 w-5" strokeWidth={3} />
                  </button>
                  <span className="w-8 text-center text-2xl font-black tabular-nums" aria-live="polite">{parts}</span>
                  <button onClick={() => handlePartsChange(member.id, 1)} aria-label={`More for ${member.name}`} className="h-11 w-11 shrink-0 rounded-xl bg-black text-white flex items-center justify-center active:opacity-80">
                    <Plus className="h-5 w-5" strokeWidth={3} />
                  </button>
                </div>
              )
            })}
          </div>
        </ScrollArea>

        {groupId && method !== "exact" && (
          <label className="flex items-center gap-3 px-4 py-3 border-t-2 border-black font-bold shrink-0">
            <Checkbox checked={isDefault} onCheckedChange={(checked) => setIsDefault(checked === true)} className="h-6 w-6 border-2 border-black data-[state=checked]:bg-black" />
            Split every new bill here like this
          </label>
        )}

        {/* Footer Actions */}
        <div className="p-4 pb-8 border-t-2 border-black flex gap-2 bg-white shrink-0">
          <Button
            variant="outline"
            onClick={handleReset}
            className="flex-1 border-2 border-black text-lg h-14 font-black"
          >
            Reset
          </Button>
          <Button onClick={handleSave} disabled={!canSave} className="flex-1 text-lg h-14 font-black">
            Done
          </Button>
        </div>
      </div>
    </div>
  )
}

