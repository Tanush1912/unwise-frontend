import { differenceInCalendarDays } from "date-fns"
import type { Expense, Member } from "@/hooks/use-groups"
import { balancesFromDebts, Debt, formatMoney } from "@/lib/currency"

export interface OwlPick {
  id: string
  reason: string
}

const firstName = (name: string) => name.trim().split(" ")[0]

const newestBills = (expenses: Expense[]) =>
  expenses
    .filter((e) => e.type === "expense")
    .sort((a, b) => new Date(b.full_date).getTime() - new Date(a.full_date).getTime())

const daysAgo = (date: string) => {
  const days = differenceInCalendarDays(new Date(), new Date(date))
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`
}

/**
 * Picks who should pay next: whoever here is furthest behind, so the group evens out by itself.
 * The debts must all be in one currency.
 */
export const pickPayer = (here: Member[], debts: Debt[], expenses: Expense[], currentUserId: string, isEstimate: boolean): OwlPick => {
  const balances = here.map(({ id }) => ({ id, amount: balancesFromDebts(debts, id)[0]?.amount ?? 0 }))
  const lowest = Math.min(...balances.map((b) => b.amount))
  const furthestBehind = balances.filter((b) => b.amount === lowest)
  const { id } = furthestBehind[Math.floor(Math.random() * furthestBehind.length)]
  const isYou = id === currentUserId
  const who = isYou ? "You" : firstName(here.find((m) => m.id === id)!.name)

  if (furthestBehind.length === here.length) return { id, reason: "You're all even, so I just picked someone." }
  if (lowest >= 0) return { id, reason: `Nobody here owes money, but ${isYou ? "you're" : `${who} is`} owed the least.` }

  const debt = debts.find((d) => d.from_user.id === id)!
  const owes = `${who} ${isYou ? "owe" : "owes"} ${isEstimate ? "about " : ""}${formatMoney(lowest, debt.currency)}`
  const lastPaid = newestBills(expenses).find((e) => e.payers.some((p) => p.userId === id && p.amount > 0))
  return {
    id,
    reason: lastPaid
      ? `${owes} and last paid ${daysAgo(lastPaid.full_date)}.`
      : `${owes} and ${isYou ? "haven't" : "hasn't"} paid for anything yet.`,
  }
}

/** One true thing about who has been paying, for the owl to say between bills. */
export const owlRemark = (members: Member[], expenses: Expense[], currentUserId: string) => {
  const bills = newestBills(expenses)
  const payersOf = (bill: Expense) => bill.payers.filter((p) => p.amount > 0).map((p) => p.userId)
  const name = (id: string) => (id === currentUserId ? "You" : firstName(members.find((m) => m.id === id)!.name))

  const streaks = members.map(({ id }) => {
    const end = bills.findIndex((bill) => payersOf(bill).join() !== id)
    return { id, count: end === -1 ? bills.length : end }
  })
  const streak = streaks.find((s) => s.count >= 3)
  if (streak) return `${name(streak.id)} paid the last ${streak.count} bills.`

  const neverPaid = members
    .filter(({ id }) => !bills.some((bill) => payersOf(bill).includes(id)))
    .map(({ id }) => ({ id, count: bills.filter((bill) => bill.splits.some((s) => s.userId === id && s.amount > 0)).length }))
    .sort((a, b) => b.count - a.count)[0]
  if (neverPaid?.count >= 3) {
    return `${name(neverPaid.id)} ${neverPaid.id === currentUserId ? "haven't" : "hasn't"} paid for a bill yet.`
  }

  const paid = members
    .map(({ id }) => ({ id, count: bills.filter((bill) => payersOf(bill).includes(id)).length }))
    .sort((a, b) => b.count - a.count)
  if (bills.length >= 3 && paid[0].count > paid[1].count) {
    return `${name(paid[0].id)} paid ${paid[0].count} of ${bills.length} bills.`
  }
  return "Ask me when the bill comes."
}
