"use client"

import { useMemo, useState } from "react"
import { format, parseISO } from "date-fns"
import { ArrowLeft, X } from "lucide-react"
import { categoryLabel, Few, shortDay, SpendBar, SpendRow } from "@/components/spending"
import { Skeleton } from "@/components/ui/skeleton"
import { useAllCategories } from "@/hooks/use-categories"
import type { Expense } from "@/hooks/use-groups"
import { formatMoney } from "@/lib/currency"
import { add, CATEGORIES, Category, columnLimit, daysFrom, daysIn, dishName, extrasOf, isLong, monthChange, monthOf, monthsFrom, rank, Spend } from "@/lib/trends"
import { cn } from "@/lib/utils"

interface TrendsViewProps {
  groupId: string
  expenses: Expense[]
  currency: string
  currentUserId: string
}

const monthName = (month: string) => format(parseISO(`${month}-01`), month.slice(0, 4) === String(new Date().getFullYear()) ? "MMMM" : "MMMM yyyy")

/** With many columns only some fit a label. */
const dayLabel = (day: string, count: number) => {
  if (count <= 7) return format(parseISO(day), "EEE")
  const n = Number(day.slice(8))
  return count <= 14 || n === 1 || n % 5 === 0 && n < 30 ? String(n) : ""
}

/** What everyone spent as the outline, and this person's share as the filled part. */
const Columns = ({ bars, picked, onPick }: { bars: { key: string; label: string; name: string; total: number; mine: number }[]; picked: string | null; onPick: (key: string) => void }) => {
  const most = columnLimit(bars.map((bar) => bar.total))
  // Thick outlines would fill narrow columns, and then everything looks like this person's share.
  const isNarrow = bars.length > 31
  return (
    <div className="flex h-[200px] items-stretch overflow-x-auto border-b-2 border-black px-5 [scrollbar-width:none]">
      {bars.map((bar) => (
        <button
          key={bar.key}
          onClick={() => onPick(bar.key)}
          aria-pressed={picked === bar.key}
          aria-label={bar.name}
          className={cn("flex min-w-0 flex-1 flex-col items-center justify-end transition-opacity", bars.length <= 12 && "min-w-[23px]", picked && picked !== bar.key && "opacity-30")}
        >
          {/* The line that all columns stand on. Without it, a day that cost this person nothing looks cut off. */}
          <span className={cn("flex min-h-0 w-full flex-1 items-end justify-center border-b-2 border-black", !isNarrow && "px-px")}>
          {bar.total > 0 && (
            <span className={cn("relative flex w-full max-w-9 items-end overflow-hidden border-b-0 border-black bg-white transition-[height] duration-300 ease-out motion-reduce:transition-none", isNarrow ? "rounded-t-[2px] border" : "rounded-t border-2")} style={{ height: `${(Math.min(bar.total, most) / most) * 94}%`, minHeight: 6 }}>
              {bar.total > most && <span className="absolute inset-x-[-4px] top-[18%] h-2 -skew-y-12 border-y-2 border-black bg-white" />}
              <span className={cn("block w-full bg-black", picked === bar.key && "bg-[#FFD60A]")} style={{ height: `${(bar.mine / bar.total) * 100}%` }} />
            </span>
          )}
          </span>
          <span className="h-6 shrink-0 pt-1 text-xs font-bold whitespace-nowrap text-[#666]">{bar.label}</span>
        </button>
      ))}
    </div>
  )
}

export const TrendsView = ({ groupId, expenses, currency, currentUserId }: TrendsViewProps) => {
  const { data: categories, isLoading } = useAllCategories(groupId)
  const [month, setMonth] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [category, setCategory] = useState<Category | null>(null)

  const paid = useMemo(() => expenses.filter((e) => e.type === "expense"), [expenses])
  const bills = useMemo<Spend[]>(() => paid.map((e) => ({
    id: e.id,
    description: e.description,
    date: e.date.slice(0, 10),
    total: e.amount,
    mine: add(e.splits.filter((s) => s.userId === currentUserId), (s) => s.amount),
    category: categories?.[e.id] ?? "other",
  })), [paid, categories, currentUserId])

  if (bills.length === 0) return <p className="px-6 py-24 text-center text-xl font-black">No bills yet</p>

  const dates = bills.map((b) => b.date).sort()
  const hasMonths = isLong(bills)
  const money = (amount: number) => formatMoney(amount, currency)
  const inPeriod = (b: Spend) => (day ? b.date === day : !month || monthOf(b.date) === month)
  const inCategory = (b: Spend) => !category || b.category === category

  const period = bills.filter(inPeriod)
  const shown = period.filter(inCategory)
  const change = month && !day ? monthChange(bills.filter(inCategory), month, format(new Date(), "yyyy-MM-dd")) : null

  const keys = month ? daysIn(month) : hasMonths ? monthsFrom(dates[0], dates.at(-1)!) : daysFrom(dates[0], dates.at(-1)!)
  const bars = keys.map((key) => {
    const own = bills.filter((b) => inCategory(b) && (key.length === 7 ? monthOf(b.date) : b.date) === key)
    return {
      key,
      label: key.length === 7 ? format(parseISO(`${key}-01`), "MMM") : dayLabel(key, keys.length),
      name: `${key.length === 7 ? monthName(key) : format(parseISO(key), "d MMMM")}, ${money(add(own, (b) => b.mine))} of ${money(add(own, (b) => b.total))}`,
      total: add(own, (b) => b.total),
      mine: add(own, (b) => b.mine),
    }
  })
  // The first day says when it began, unless the next number would run into it.
  const nextLabel = bars.findIndex((bar) => bar.label)
  if (keys[0].length === 10 && nextLabel >= (keys.length > 31 ? 5 : 2)) bars[0].label = String(Number(keys[0].slice(8)))
  const pick = (key: string) => (key.length === 7 ? setMonth(key) : setDay(day === key ? null : key))

  const ranked = rank(period, (b) => b.category, (b) => b.mine)
  // Stays in the list where nothing was spent on it, so that it can be switched off there too.
  if (category && !ranked.some(([key]) => key === category)) ranked.push([category, 0])
  const byMine = [...shown].filter((b) => b.mine > 0).sort((a, b) => b.mine - a.mine)

  const ids = new Set(shown.map((b) => b.id))
  const receipts = paid.filter((e) => ids.has(e.id))
  const extras = receipts.map((e) => extrasOf(e, currentUserId))
  const tax = add(extras, (e) => e.tax)
  const tips = add(extras, (e) => e.tips)
  const dishes = rank(
    receipts.flatMap((e) => (e.receipt_items ?? []).filter((item) => item.price > 0 && item.assignedUsers.includes(currentUserId))),
    (item) => dishName(item.name),
    (item) => item.price / item.assignedUsers.length,
  )
  const billList = <Few items={byMine} noun="bills">{(b) => <SpendRow key={b.id} {...b} detail={day ? undefined : shortDay(b.date)} amount={b.mine} currency={currency} />}</Few>

  return (
    <div className="pb-6">
      <header className="min-h-[152px] px-5 pt-5 pb-3">
        <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1">
          {month && (
            <button onClick={() => { setDay(null); setMonth(null) }} aria-label="All months" className="-ml-2.5 flex h-11 w-11 items-center justify-center active:opacity-60">
              <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
            </button>
          )}
          <h2 className="text-xl font-black tracking-tight">{day ? format(parseISO(day), "EEEE d MMMM") : month ? monthName(month) : "In total"}</h2>
          {category && (
            <button onClick={() => setCategory(null)} aria-label={`Show more than ${CATEGORIES[category].name}`} className="flex h-9 items-center gap-1.5 rounded-lg bg-[#FFD60A] px-3 font-bold active:opacity-70">
              {CATEGORIES[category].name} <X className="h-4 w-4" strokeWidth={3} />
            </button>
          )}
        </div>
        <p className="text-4xl leading-tight font-black tracking-tighter tabular-nums [overflow-wrap:anywhere]">{money(add(shown, (b) => b.mine))}</p>
        <p className="font-semibold text-[#666]">your share of {money(add(shown, (b) => b.total))}</p>
        {change && Math.abs(change.change) >= 0.005 && (
          <p className="mt-1 font-bold">{money(Math.abs(change.change))} {change.change > 0 ? "more" : "less"} than {change.untilDay && `by ${Number(change.untilDay)} `}{monthName(change.before)}</p>
        )}
      </header>

      <Columns bars={bars} picked={day} onPick={pick} />

      <div className="pt-3">
        {day || (!categories && !isLoading) ? billList : isLoading ? (
          <div className="space-y-5 px-5 py-3">{[80, 55, 30].map((width) => <Skeleton key={width} className="h-10" style={{ width: `${width}%` }} />)}</div>
        ) : (
          <Few items={ranked} noun="categories">
            {([key, amount]) => (
              <div key={key}>
                <SpendBar name={categoryLabel(CATEGORIES[key])} amount={amount} most={ranked[0][1]} money={(a) => formatMoney(a, currency)} isOn={category === key} onClick={() => setCategory(category === key ? null : key)} />
                {category === key && <div className="pb-2 pl-7">{byMine.length > 0 ? billList : <p className="px-5 py-3 font-medium text-[#666]">Nothing here</p>}</div>}
              </div>
            )}
          </Few>
        )}
      </div>

      {(tax >= 0.005 || tips >= 0.005) && (
        <dl className="mx-5 mt-4 space-y-2 border-t-2 border-dashed border-black pt-4 font-bold">
          {tax >= 0.005 && <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{money(tax)}</dd></div>}
          {tips >= 0.005 && <div className="flex justify-between"><dt>Service and tips</dt><dd className="tabular-nums">{money(tips)}</dd></div>}
        </dl>
      )}

      {dishes.length > 2 && (
        <section className="pt-7">
          <h3 className="px-5 pb-1 text-xl font-black tracking-tight">What you had</h3>
          <Few items={dishes} noun="things">
            {([name, amount]) => <SpendBar key={name} name={<span className="capitalize">{name}</span>} amount={amount} most={dishes[0][1]} money={(a) => formatMoney(a, currency)} />}
          </Few>
        </section>
      )}
    </div>
  )
}
