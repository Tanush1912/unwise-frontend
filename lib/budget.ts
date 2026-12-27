import { differenceInCalendarDays, parseISO } from "date-fns"

export interface BudgetPlan {
  amount: number
  currency: string
  /** Both dates are included. */
  from: string
  to: string
  /** Bills from before the first day count too, such as a villa booked in advance. */
  counts_earlier: boolean
}

export interface Budget extends BudgetPlan {
  spent: number
  /** What was spent on each date. */
  days: Record<string, number>
  /** Other currencies were added at today's rates. */
  is_estimate: boolean
}

export const dayCount = (from: string, to: string) => differenceInCalendarDays(parseISO(to), parseISO(from)) + 1

/**
 * Shares what is left over the days to go. Today's bills only use up today's part, so a big
 * dinner does not move the target while people are still eating.
 */
export const budgetPace = ({ amount, from, to, spent, days }: Budget, today: string) => {
  const left = amount - spent
  if (today > to) return { phase: "after" as const, left }
  if (today < from) return { phase: "before" as const, left, perDay: left / dayCount(from, to) }
  const spentToday = days[today] ?? 0
  const daysToGo = dayCount(today, to)
  return {
    phase: "during" as const,
    left,
    daysToGo,
    leftToday: (left + spentToday) / daysToGo - spentToday,
    /** Zero on the last day, when there is no tomorrow to save for. */
    perDayAfter: daysToGo > 1 ? left / (daysToGo - 1) : 0,
  }
}
