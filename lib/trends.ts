import type { Expense } from "@/hooks/use-groups"
import { loadAdjustments, workOutBill } from "@/lib/bill"

/** What a bill was for. The server only knows these. */
export const CATEGORIES = {
  food: { emoji: "🍽️", name: "Eating out" },
  drinks: { emoji: "🍻", name: "Drinks" },
  groceries: { emoji: "🛒", name: "Groceries" },
  travel: { emoji: "🚕", name: "Getting around" },
  stay: { emoji: "🛏️", name: "Places to stay" },
  home: { emoji: "🏠", name: "Rent and bills" },
  fun: { emoji: "🎟️", name: "Things to do" },
  shopping: { emoji: "🛍️", name: "Shopping" },
  other: { emoji: "📦", name: "Everything else" },
} as const
export type Category = keyof typeof CATEGORIES

/** A bill as the charts see it. Dates are plain days, so that time zones cannot move them. */
export interface Spend {
  id: string
  description: string
  date: string
  total: number
  mine: number
  category: Category
}

const DAY = 24 * 60 * 60 * 1000
const time = (day: string) => Date.parse(`${day}T00:00:00Z`)
export const addDays = (day: string, n: number) => new Date(time(day) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => Math.round((time(to) - time(from)) / DAY)
export const monthOf = (day: string) => day.slice(0, 7)

export const add = <T,>(list: T[], value: (item: T) => number) => list.reduce((sum, item) => sum + value(item), 0)

/** Adds up by a key, the largest first. */
export const rank = <T, K extends string>(list: T[], keyOf: (item: T) => K, value: (item: T) => number): [K, number][] => {
  const sums = new Map<K, number>()
  list.forEach((item) => sums.set(keyOf(item), (sums.get(keyOf(item)) ?? 0) + value(item)))
  return [...sums].filter(([, sum]) => sum >= 0.005).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

/** Every day from the first to the last, also those without a bill. */
export const daysFrom = (first: string, last: string) => Array.from({ length: daysBetween(first, last) + 1 }, (_, i) => addDays(first, i))
export const daysIn = (month: string) => {
  const [year, m] = month.split("-").map(Number)
  return Array.from({ length: new Date(Date.UTC(year, m, 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)
}
export const monthsFrom = (first: string, last: string) => {
  const months = [monthOf(first)]
  while (months.at(-1)! < monthOf(last)) {
    const [year, m] = months.at(-1)!.split("-").map(Number)
    months.push(new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 7))
  }
  return months
}

/**
 * What a column of full height stands for. One that is far above the rest, like the day of the
 * rent, is cut off, because the others would be flat otherwise.
 */
export const columnLimit = (totals: number[]) => {
  const [first = 0, second = 0] = [...totals].sort((a, b) => b - a)
  return Math.max(second > 0 && first > second * 4 ? second * 1.6 : first, 0.01)
}

/** Up to about two months, days say more than months. */
const LONGEST_IN_DAYS = 62
export const isLong = (bills: { date: string }[]) => {
  const dates = bills.map((b) => b.date).sort()
  return dates.length > 0 && daysBetween(dates[0], dates.at(-1)!) >= LONGEST_IN_DAYS
}

/**
 * How much more or less this month was than the one before. A month that is not over is compared
 * with the same days, because otherwise it always looks cheap.
 */
export const monthChange = (bills: Spend[], month: string, today: string) => {
  const [year, m] = month.split("-").map(Number)
  const before = new Date(Date.UTC(year, m - 2, 1)).toISOString().slice(0, 7)
  // With bills that are still to come, the total of this month cannot be compared with anything.
  if (bills.some((b) => monthOf(b.date) === month && b.date > today)) return null
  const untilDay = monthOf(today) === month ? today.slice(8) : undefined
  const previous = add(bills.filter((b) => monthOf(b.date) === before && (!untilDay || b.date.slice(8) <= untilDay)), (b) => b.mine)
  const current = add(bills.filter((b) => monthOf(b.date) === month), (b) => b.mine)
  return previous > 0 && current > 0 ? { before, untilDay, change: current - previous } : null
}

/** Someone's part of the taxes and tips on a bill, worked out like the bill itself. */
export const extrasOf = (e: Expense, userId: string) => {
  const items = (e.saved?.receipt_items ?? []).map((item, i) => ({ id: String(i), name: item.name, price: item.price, assignedUsers: (item.assignments ?? []).map((a) => a.user_id) }))
  const saved = e.saved?.adjustments ?? []
  if (saved.length === 0 || items.length === 0) {
    const part = e.amount > 0 ? add(e.splits.filter((s) => s.userId === userId), (s) => s.amount) / e.amount : 0
    return { tax: (e.tax ?? 0) * part, tips: (e.service_charge ?? 0) * part }
  }
  const adjustments = loadAdjustments(saved, items)
  const { perItem } = workOutBill(items, adjustments)
  const of = (kind: "tax" | "charge") => add(adjustments.filter((a) => a.kind === kind), (a) =>
    add(items.filter((item) => item.assignedUsers.includes(userId)), (item) => (perItem.get(a.id)?.get(item.id) ?? 0) / item.assignedUsers.length))
  return { tax: of("tax"), tips: of("charge") }
}

/** "2 x Garlic Naan" and "garlic naan ×3" are the same dish. */
export const dishName = (name: string) => name.trim().replace(/^\d+\s*[x×]\s+/i, "").replace(/\s*\(?[x×]\s*\d+\)?$/i, "").toLowerCase()
