"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { DrawerNested, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Adjustment } from "@/lib/bill"
import { currencySymbol, MAX_AMOUNT, typedMoney, fitMoney } from "@/lib/currency"
import { cn } from "@/lib/utils"
import { useExpenseStore } from "@/store/expense-store"

const KINDS = { discount: "Discount", tax: "Tax", charge: "Tip or fee" } as const
const CHOICE = "h-11 rounded-xl border-2 border-black px-4 font-bold max-w-full truncate active:scale-[0.97] transition-transform"

/** Changes a discount, tax or charge, or adds one when it is "new". */
export const AdjustmentDrawer = ({ editing, currency, onClose }: { editing: Adjustment | "new" | null; currency: string; onClose: () => void }) => {
  const { receiptItems, saveAdjustment, removeAdjustment } = useExpenseStore()
  const [kind, setKind] = useState<Adjustment["kind"]>("discount")
  const [value, setValue] = useState("")
  const [isPercent, setIsPercent] = useState(true)
  const [itemIds, setItemIds] = useState<string[] | null>(null)
  const old = editing === "new" ? null : editing

  useEffect(() => {
    if (!editing) return
    setKind(old?.kind ?? "discount")
    setIsPercent(!old || old.percent !== undefined)
    setValue(old ? String(old.percent ?? old.amount) : "")
    setItemIds(old?.itemIds ?? null)
  }, [editing])

  const number = parseFloat(value) || 0
  const isReady = number > 0 && number <= (isPercent ? 100 : MAX_AMOUNT)
  const toggle = (id: string) => {
    const next = itemIds?.includes(id) ? itemIds.filter((other) => other !== id) : [...(itemIds ?? []), id]
    setItemIds(next.length === 0 || next.length === receiptItems.length ? null : next)
  }
  const save = () => {
    const isSameValue = !!old && old.kind === kind && number === (isPercent ? old.percent : old.amount)
    saveAdjustment({
      id: old?.id ?? crypto.randomUUID(),
      kind,
      name: isSameValue ? old.name : `${KINDS[kind]}${isPercent ? ` ${number}%` : ""}`,
      amount: isPercent ? 0 : number,
      ...(isPercent && { percent: number }),
      itemIds,
    })
    onClose()
  }

  return (
    <DrawerNested open={!!editing} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined} className="border-2 border-black max-h-[88svh]">
        <form
          className="mx-auto w-full max-w-md min-h-0 overflow-y-auto px-5 pt-4 pb-8 space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            // This sits inside the form of the whole expense.
            event.stopPropagation()
            if (isReady) save()
          }}
        >
          <DrawerTitle className="text-2xl font-black tracking-tight break-words">{old?.name ?? "Discount or tax"}</DrawerTitle>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(KINDS) as Adjustment["kind"][]).map((k) => (
              <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)} className={cn(CHOICE, "px-1", k === kind && "bg-black text-white")}>{KINDS[k]}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={value}
              onChange={(e) => setValue(typedMoney(e.target.value, value, currency, isPercent ? 3 : undefined))}
              placeholder="0"
              aria-label={isPercent ? "Percentage" : "Amount"}
              style={fitMoney([value], 24, "12.5rem")}
              className="h-14 w-full min-w-0 rounded-xl border-2 border-black px-4 font-black placeholder:text-black/30"
            />
            {[true, false].map((percent) => (
              <button key={String(percent)} type="button" aria-pressed={percent === isPercent} onClick={() => setIsPercent(percent)} className={cn("h-14 min-w-14 shrink-0 rounded-xl border-2 border-black px-3 text-xl font-black", percent === isPercent && "bg-black text-white")}>
                {percent ? "%" : currencySymbol(currency).trim()}
              </button>
            ))}
          </div>
          <fieldset>
            <legend className="mb-2 font-bold">On what?</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!itemIds} onClick={() => setItemIds(null)} className={cn(CHOICE, !itemIds && "bg-black text-white")}>Everything</button>
              {receiptItems.map((item) => (
                <button key={item.id} type="button" aria-pressed={!!itemIds?.includes(item.id)} onClick={() => toggle(item.id)} className={cn(CHOICE, itemIds?.includes(item.id) && "bg-black text-white")}>{item.name}</button>
              ))}
            </div>
          </fieldset>
          <div>
            <Button type="submit" disabled={!isReady} className="w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">Save</Button>
            {old && (
              <button
                type="button"
                onClick={() => {
                  removeAdjustment(old.id)
                  onClose()
                }}
                className="mt-2 w-full h-12 font-bold text-red-600"
              >
                Remove
              </button>
            )}
          </div>
        </form>
      </DrawerContent>
    </DrawerNested>
  )
}
