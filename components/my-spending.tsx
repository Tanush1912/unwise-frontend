"use client"

import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"
import { categoryLabel, Few, SpendBar } from "@/components/spending"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Skeleton } from "@/components/ui/skeleton"
import { Spending, useSpending } from "@/hooks/use-categories"
import { isComing, useGroups } from "@/hooks/use-groups"
import { formatRound } from "@/lib/currency"
import { add, CATEGORIES, columnLimit, daysBetween, daysFrom, isLong, monthOf, monthsFrom, rank } from "@/lib/trends"
import { cn } from "@/lib/utils"
import { initialsOf } from "@/lib/names"

const LONGEST_TRIP = 31

/** "14 to 19 Nov", or months for something that goes on. */
const datesOf = (first: string, last: string, hasMonths: boolean) => {
  const [from, to] = [parseISO(first), parseISO(last)]
  if (first === last) return format(from, "d MMM")
  if (hasMonths) return `${format(from, monthOf(first).slice(0, 4) === monthOf(last).slice(0, 4) ? "MMM" : "MMM yyyy")} to ${format(to, "MMM yyyy")}`
  return `${format(from, monthOf(first) === monthOf(last) ? "d" : "d MMM")} to ${format(to, "d MMM")}`
}

interface GroupStripProps {
  name: string
  bills: Spending["bills"]
  money: (amount: number) => string
  onClick: () => void
}

/**
 * One group, over its own time only. Most people use the app for a few days on a trip and then not
 * for months, so a calendar of the year would be nearly empty.
 */
const GroupStrip = ({ name, bills, money, onClick }: GroupStripProps) => {
  const dates = bills.map((b) => b.date).sort()
  const [first, last] = [dates[0], dates.at(-1)!]
  const hasMonths = isLong(bills)
  const keys = hasMonths ? monthsFrom(first, last) : daysFrom(first, last)
  const bars = keys.map((key) => add(bills.filter((b) => (hasMonths ? monthOf(b.date) : b.date) === key), (b) => b.share))
  const most = columnLimit(bars)
  const total = add(bills, (b) => b.share)
  const days = daysBetween(first, last) + 1
  return (
    <button onClick={onClick} className="block w-full border-t-2 border-black px-5 py-4 text-left transition-colors active:bg-black/5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-lg font-black tracking-tight">{name}</span>
        <span className="shrink-0 text-lg font-black tabular-nums">{money(total)}</span>
      </span>
      <span className="flex justify-between gap-3 text-sm font-semibold text-[#666]">
        <span>{datesOf(first, last, hasMonths)}</span>
        {days > 1 && days <= LONGEST_TRIP && <span className="tabular-nums">{money(total / days)} a day</span>}
      </span>
      {bars.length > 1 && <span className="mt-3 flex h-11 items-end gap-[3px]" aria-hidden>
        {bars.map((amount, i) => (
          <span key={keys[i]} className={cn("min-w-0 max-w-7 flex-1 rounded-t-[3px]", amount > 0 ? "bg-[#FFD60A] ring-[1.5px] ring-inset ring-black" : "bg-black/15")} style={{ height: amount > 0 ? `${Math.max((Math.min(amount, most) / most) * 100, 14)}%` : 2 }} />
        ))}
      </span>}
    </button>
  )
}

/** What someone spent in all of their groups. */
export const MySpending = () => {
  const router = useRouter()
  const { data: spending, isPending, isPaused, isError, refetch } = useSpending()
  const { data: groups = [] } = useGroups()

  if (isComing({ isPending, isPaused })) return <div className="space-y-4 px-5"><Skeleton className="h-20" /><Skeleton className="h-40" /></div>
  const failed = isError && (
    <div className="px-5 pb-4">
      <p className="font-bold">{spending ? "This may be out of date" : "Could not load your spending"}</p>
      <button onClick={() => refetch()} className="h-11 font-bold underline decoration-2 underline-offset-4">Try again</button>
    </div>
  )
  if (!spending) return failed || null
  const { bills } = spending
  if (bills.length === 0) return failed || null

  const { currency, people } = spending
  const money = (amount: number) => (spending.is_estimate ? "≈ " : "") + formatRound(amount, currency)
  const mine = bills.filter((b) => b.share > 0)
  const categories = rank(mine, (b) => b.category, (b) => b.share)
  // The bills come with the newest first, so the groups do too.
  const groupIds = [...new Set(mine.map((b) => b.group_id))]
  /** Two of these do not fit beside each other on a phone. */
  const areLong = [add(bills, (b) => b.share), add(bills, (b) => b.paid)].some((amount) => money(amount).length > 11)
  const friends = rank(mine.flatMap((b) => b.with), (id) => id, () => 1)

  return (
    <div className="pb-4">
      <h2 className="px-5 pb-3 text-xl font-black tracking-tight">Last 12 months</h2>
      {failed}
      <dl className={cn("grid border-t-2 border-black", !areLong && "grid-cols-2")}>
        {[["Your share", add(bills, (b) => b.share)] as const, ["You paid", add(bills, (b) => b.paid)] as const].map(([label, amount], i) => (
          <div key={label} className={cn("px-5 py-4", i > 0 && (areLong ? "border-t-2 border-black" : "border-l-2 border-black"))}>
            <dt className="font-semibold text-[#666]">{label}</dt>
            <dd className="text-2xl leading-tight font-black tracking-tight tabular-nums [overflow-wrap:anywhere]">{money(amount)}</dd>
          </div>
        ))}
      </dl>

      <div className="border-b-2 border-black">
        <Few items={groupIds} noun="groups">
          {(id) => <GroupStrip key={id} name={groups.find((g) => g.id === id)?.name ?? "..."} bills={mine.filter((b) => b.group_id === id)} money={money} onClick={() => router.push(`/groups/${id}`)} />}
        </Few>
      </div>

      <section className="pt-6">
        <h3 className="px-5 pb-1 text-xl font-black tracking-tight">What it went on</h3>
        <Few items={categories} noun="categories">{([key, amount]) => <SpendBar key={key} name={categoryLabel(CATEGORIES[key])} amount={amount} most={categories[0][1]} money={money} />}</Few>
      </section>

      {friends.length > 0 && (
        <section className="pt-6">
          <h3 className="px-5 pb-1 text-xl font-black tracking-tight">People you shared bills with</h3>
          <Few items={friends} noun="people">
            {([id, count]) => {
              const person = people.find((p) => p.id === id)
              const name = person?.name ?? "Someone who left"
              return (
                <div key={id} className="flex min-h-14 items-center gap-3 px-5 py-2">
                  <Avatar className="h-10 w-10 border-2 border-black">
                    <AvatarImage src={person?.avatar_url} className="object-cover" />
                    <AvatarFallback className="bg-white font-black">{initialsOf(name, 1)}</AvatarFallback>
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
