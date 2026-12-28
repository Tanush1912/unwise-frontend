import { useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Expense } from "@/hooks/use-groups"
import { adjustmentsFromTaxes, isRounding, loadAdjustments, withoutIncluded, workOutBill } from "@/lib/bill"
import { formatMoney, formatSigned } from "@/lib/currency"
import { receiptShares } from "@/lib/split"
import { cn } from "@/lib/utils"
import { initialsOf } from "@/lib/names"

interface Line {
  name: string
  amount: number
}

const cents = (amount: number) => Math.round(amount * 100) / 100

/** How a receipt became what each person owes, by user. Null when it was worked out in another way, such as by hand. */
export const explainShares = (expense: Expense): Record<string, Line[]> | null => {
  const items = (expense.receipt_items ?? []).map((item, i) => ({ ...item, id: item.id ?? `item-${i}` }))
  if (items.length === 0 || items.some((item) => item.assignedUsers.length === 0)) return null
  const saved = expense.adjustments ?? expense.saved?.adjustments
  const adjustments = saved ? loadAdjustments(saved, items) : withoutIncluded(items, adjustmentsFromTaxes({
    tax: expense.tax ?? 0, cgst: expense.cgst ?? 0, sgst: expense.sgst ?? 0, serviceCharge: expense.service_charge ?? 0,
  }), expense.amount)
  // An explanation that ends at another amount would be worse than none.
  const shares = receiptShares(items, expense.amount, adjustments, expense.currency)
  if (expense.splits.some((split) => Math.abs((shares[split.userId] ?? 0) - split.amount) >= 0.005)) return null

  const { perItem, sum } = workOutBill(items, adjustments)
  const rest = isRounding(cents(expense.amount - sum), expense.amount, expense.currency) ? "Rounding" : "Not explained by the bill"
  return Object.fromEntries(expense.splits.map(({ userId, amount }) => {
    const mine = items.filter((item) => item.assignedUsers.includes(userId))
    const lines: Line[] = mine.map((item) => ({
      name: item.assignedUsers.length > 1 ? `${item.name}, shared by ${item.assignedUsers.length}` : item.name,
      amount: cents(item.price / item.assignedUsers.length),
    }))
    adjustments.forEach((a) => {
      const part = mine.reduce((total, item) => total + (perItem.get(a.id)?.get(item.id) ?? 0) / item.assignedUsers.length, 0)
      if (cents(part)) lines.push({ name: a.name, amount: cents(a.kind === "discount" ? -part : part) })
    })
    const left = cents(amount - lines.reduce((total, line) => total + line.amount, 0))
    if (left) lines.push({ name: rest, amount: left })
    return [userId, lines]
  }))
}

/** Who owes what on a bill. With a receipt, each share opens to show how it came about. */
export const BillShares = ({ expense }: { expense: Expense }) => {
  const [openId, setOpenId] = useState<string | null>(null)
  const lines = useMemo(() => explainShares(expense), [expense])
  return (
    <div className="border-2 border-black rounded-xl overflow-hidden">
      <div className="bg-gray-50 px-4 py-2 border-b-2 border-black font-bold text-sm uppercase tracking-wider text-gray-500">Split with</div>
      <ul className="divide-y-2 divide-black">
        {expense.splits.map((split) => {
          const isOpen = openId === split.userId
          const row = (
            <>
              <span className="h-8 w-8 shrink-0 rounded-full bg-black text-white flex items-center justify-center text-xs font-bold">{initialsOf(split.userName, 1)}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
                <span className="min-w-0 flex-1 basis-24 font-bold [overflow-wrap:anywhere]">{split.userName}</span>
                <span className="ml-auto font-bold tabular-nums">{formatMoney(split.amount, expense.currency)}</span>
              </span>
            </>
          )
          return (
            <li key={split.userId}>
              {lines ? (
                <button onClick={() => setOpenId(isOpen ? null : split.userId)} aria-expanded={isOpen} className="flex w-full items-center gap-3 p-4 text-left active:bg-black/5 transition-colors">
                  {row}
                  <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} strokeWidth={2.5} />
                </button>
              ) : <div className="flex items-center gap-3 p-4">{row}</div>}
              {isOpen && lines && (
                <dl className="px-4 pb-4 pl-[3.75rem] text-[15px] font-medium">
                  {lines[split.userId].map((line, i) => (
                    <div key={i} className="flex justify-between gap-4 py-1">
                      <dt className="min-w-0 break-words">{line.name}</dt>
                      <dd className="shrink-0 tabular-nums">{formatSigned(line.amount, expense.currency)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
