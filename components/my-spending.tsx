"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"
import { categoryLabel, Few, SpendBar, SpendRow } from "@/components/spending"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Skeleton } from "@/components/ui/skeleton"
import { Spending, useSpending } from "@/hooks/use-categories"
import { useGroups } from "@/hooks/use-groups"
import { formatMoney } from "@/lib/currency"
import { add, addDays, CATEGORIES, daysBetween, daysFrom, rank } from "@/lib/trends"
import { cn } from "@/lib/utils"

const WEEKS = 53
const SHADES = ["bg-[#FFF0A3]", "bg-[#FFD60A]", "bg-[#B88900]", "bg-[#5C4300]"]
const LONGEST_TRIP = 31

/** A square for each day of the last year, darker when more was spent. */
const SpendingMap = ({ bills, today, picked, onPick }: { bills: Spending["bills"]; today: string; picked: string | null; onPick: (day: string) => void }) => {
  const scrollRef = useRef<HTMLDivElement>(null)
  // The newest weeks are on the right.
  useEffect(() => { scrollRef.current?.scrollTo({ left: scrollRef.current.scrollWidth }) }, [])

  const { days, shadeOf } = useMemo(() => {
    const weekday = (parseISO(today).getDay() + 6) % 7
    const first = addDays(today, -weekday - (WEEKS - 1) * 7)
    const spent = new Map<string, number>()
    bills.forEach((b) => {
      // Rent would make every other day look like nothing. Its day still gets the lightest colour.
      if (b.share > 0) spent.set(b.date, (spent.get(b.date) ?? 0) + (b.repeats || b.category === "home" ? 0 : b.share))
    })
    const amounts = [...spent.values()].filter((amount) => amount > 0).sort((a, b) => a - b)
    const limits = [0.25, 0.55, 0.85].map((part) => amounts[Math.floor(amounts.length * part)] ?? Infinity)
    return {
      days: daysFrom(first, today),
      shadeOf: (day: string) => {
        const amount = spent.get(day)
        return amount === undefined ? "bg-black/[0.07]" : SHADES[limits.filter((limit) => amount >= limit && limit > 0).length]
      },
    }
  }, [bills, today])

  return (
    <div ref={scrollRef} className="overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      <div className="w-max">
        <div className="grid h-6 grid-flow-col auto-cols-[20px] text-xs font-bold text-[#666]">
          {days.filter((_, i) => i % 7 === 0).map((monday) => <span key={monday} className="w-0 whitespace-nowrap">{Number(monday.slice(8)) <= 7 ? format(parseISO(monday), "MMM") : ""}</span>)}
        </div>
        <div className="grid grid-flow-col grid-rows-[repeat(7,20px)]">
          {days.map((day) => (
            <button key={day} onClick={() => onPick(day)} aria-pressed={picked === day} aria-label={format(parseISO(day), "d MMMM yyyy")} className="h-5 min-h-0! w-5 p-px">
              <span className={cn("block h-full w-full rounded-[4px]", shadeOf(day), picked === day && "ring-2 ring-black")} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** What someone spent in all of their groups. */
export const MySpending = () => {
  const router = useRouter()
  const { data: spending, isLoading } = useSpending()
  const { data: groups = [] } = useGroups()
  const [day, setDay] = useState<string | null>(null)
  const today = format(new Date(), "yyyy-MM-dd")

  if (isLoading) return <div className="space-y-4 px-5"><Skeleton className="h-40" /><Skeleton className="h-20" /></div>
  if (!spending || spending.bills.length === 0) return null

  const { bills, currency, people } = spending
  // Nobody needs the cents of a year.
  const money = (amount: number) => (spending.is_estimate ? "≈ " : "") + formatMoney(amount, currency, 0)
  const mine = bills.filter((b) => b.share > 0)
  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? "..."
  const categories = rank(mine, (b) => b.category, (b) => b.share)
  const byGroup = rank(mine, (b) => b.group_id, (b) => b.share)
  /** Only for something short like a trip, because a day in a flat means nothing. */
  const perDay = (id: string, amount: number) => {
    const dates = mine.filter((b) => b.group_id === id).map((b) => b.date).sort()
    const length = daysBetween(dates[0], dates.at(-1)!) + 1
    return length > 1 && length <= LONGEST_TRIP ? `${money(amount / length)} a day` : undefined
  }
  const friends = rank(mine.flatMap((b) => b.with), (id) => id, () => 1)
  const dayBills = mine.filter((b) => b.date === day)

  return (
    <div className="pb-4">
      <h2 className="px-5 pb-2 text-xl font-black tracking-tight">Last 12 months</h2>
      <SpendingMap bills={bills} today={today} picked={day} onPick={(next) => setDay(day === next ? null : next)} />
      {day && (
        <section className="mt-3 border-y border-black bg-[#F6F7F8] pb-1">
          <h3 className="flex justify-between gap-4 px-5 pt-3 pb-1 font-black"><span>{format(parseISO(day), "EEEE d MMMM")}</span>{dayBills.length > 0 && <span className="tabular-nums">{money(add(dayBills, (b) => b.share))}</span>}</h3>
          {dayBills.length > 0
            ? <Few key={day} items={dayBills} noun="bills">{(b) => <SpendRow key={b.id} id={b.id} description={b.description} detail={groupName(b.group_id)} amount={b.share} currency={currency} />}</Few>
            : <p className="px-5 py-2.5 font-medium text-[#666]">Nothing this day</p>}
        </section>
      )}

      <dl className="mt-5 grid grid-cols-2 border-y-2 border-black">
        {[["Your share", add(bills, (b) => b.share)] as const, ["You paid", add(bills, (b) => b.paid)] as const].map(([label, amount], i) => (
          <div key={label} className={cn("px-5 py-4", i > 0 && "border-l-2 border-black")}>
            <dt className="font-semibold text-[#666]">{label}</dt>
            <dd className="text-2xl leading-tight font-black tracking-tight tabular-nums [overflow-wrap:anywhere]">{money(amount)}</dd>
          </div>
        ))}
      </dl>

      <div className="pt-4">
        <Few items={categories} noun="categories">{([key, amount]) => <SpendBar key={key} name={categoryLabel(CATEGORIES[key])} amount={amount} most={categories[0][1]} currency={currency} decimals={0} />}</Few>
      </div>

      {byGroup.length > 1 && (
        <section className="pt-6">
          <h3 className="px-5 pb-1 text-xl font-black tracking-tight">Groups</h3>
          <Few items={byGroup} noun="groups">
            {([id, amount]) => <SpendBar key={id} name={<>{groupName(id)} <span className="ml-1 text-sm font-medium text-[#666]">{perDay(id, amount)}</span></>} amount={amount} most={byGroup[0][1]} currency={currency} decimals={0} onClick={() => router.push(`/groups/${id}`)} />}
          </Few>
        </section>
      )}

      {friends.length > 0 && (
        <section className="pt-6">
          <h3 className="px-5 pb-1 text-xl font-black tracking-tight">With friends</h3>
          <Few items={friends} noun="friends">
            {([id, count]) => {
              const person = people.find((p) => p.id === id)
              const name = person?.name ?? "Someone who left"
              return (
                <div key={id} className="flex min-h-14 items-center gap-3 px-5 py-2">
                  <Avatar className="h-10 w-10 border-2 border-black">
                    <AvatarImage src={person?.avatar_url} className="object-cover" />
                    <AvatarFallback className="bg-white font-black">{name[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 truncate font-bold">{name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{count} {count === 1 ? "bill" : "bills"}</span>
                </div>
              )
            }}
          </Few>
        </section>
      )}
    </div>
  )
}
