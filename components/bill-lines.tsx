import { ChevronRight } from "lucide-react"
import { Adjustment, workOutBill } from "@/lib/bill"
import { formatMoney, formatSigned } from "@/lib/currency"
import { useExpenseStore } from "@/store/expense-store"

/** Up to this much, printed bills just round the total. */
const ROUNDING = 1

/** How the items of the bill become its total. */
export const BillLines = ({ currency, onEdit }: { currency: string; onEdit?: (adjustment: Adjustment) => void }) => {
  const { receiptItems, adjustments, totalAmount } = useExpenseStore()
  const { amounts, sum } = workOutBill(receiptItems, adjustments)
  const rest = Math.round((totalAmount - sum) * 100) / 100
  if (adjustments.length === 0 && rest === 0) return null

  const nameOf = (id: string) => receiptItems.find((item) => item.id === id)?.name
  return (
    <div className="font-medium">
      <div className="flex justify-between gap-4 py-1.5">
        <span>Items</span>
        <span className="font-bold">{formatMoney(receiptItems.reduce((total, item) => total + item.price, 0), currency)}</span>
      </div>
      {adjustments.map((a) => {
        const line = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block break-words">{a.name}</span>
              {a.itemIds && <span className="block truncate text-sm text-black/60">Only {a.itemIds.map(nameOf).filter(Boolean).join(", ")}</span>}
            </span>
            <span className="font-bold">{a.kind === "discount" ? "-" : "+"}{formatMoney(amounts.get(a.id) ?? 0, currency)}</span>
          </>
        )
        return onEdit
          ? <button key={a.id} type="button" onClick={() => onEdit(a)} className="flex min-h-11 w-full items-center gap-3 text-left active:opacity-60">{line}<ChevronRight className="h-4 w-4 shrink-0 -ml-2" strokeWidth={3} /></button>
          : <div key={a.id} className="flex items-center gap-3 py-1.5">{line}</div>
      })}
      {rest !== 0 && (
        <div className="flex justify-between gap-4 py-1.5">
          <span>{Math.abs(rest) <= ROUNDING ? "Rounding" : "Not explained by the bill"}</span>
          <span className="font-bold">{rest > 0 && "+"}{formatSigned(rest, currency)}</span>
        </div>
      )}
    </div>
  )
}
