import type { ReceiptItem } from "@/store/expense-store"

/** Divides an amount by weight into whole cents that always add up to it exactly. */
export const splitAmount = (total: number, weights: number[]): number[] => {
  const totalCents = Math.round(total * 100)
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  if (totalWeight <= 0) return weights.map(() => 0)
  const cents = weights.map((weight) => Math.floor((totalCents * weight) / totalWeight + 1e-6))
  let left = totalCents - cents.reduce((sum, c) => sum + c, 0)
  return cents.map((c, i) => (weights[i] > 0 && left > 0 ? (left--, c + 1) : c) / 100)
}

/** Amounts are keyed by member ID, because two members can have the same name. */
export type Amounts = Record<string, number>

export type SplitMethod = "equally" | "exact" | "percentage"

export interface Split {
  method: SplitMethod
  /** Who is in an equal split. Null means everyone. */
  ids: string[] | null
  amounts: Amounts
  percentages: Amounts
}

export const EQUAL_SPLIT: Split = { method: "equally", ids: null, amounts: {}, percentages: {} }

export const sumAmounts = (amounts: Amounts) =>
  Math.round(Object.values(amounts).reduce((sum, amount) => sum + amount, 0) * 100) / 100

const byWeight = (total: number, weights: Amounts): Amounts => {
  const ids = Object.keys(weights).filter((id) => weights[id] > 0)
  const amounts = splitAmount(total, ids.map((id) => weights[id]))
  return Object.fromEntries(ids.map((id, i) => [id, amounts[i]]))
}

/** What each person owes. */
export const splitShares = (split: Split, total: number, memberIds: string[]): Amounts => {
  if (split.method === "exact") return split.amounts
  if (split.method === "percentage") return byWeight(total, split.percentages)
  return byWeight(total, Object.fromEntries((split.ids ?? memberIds).map((id) => [id, 1])))
}

/**
 * What each person owes for a receipt. Tax, service charges and discounts are whatever the
 * total differs from the items by, shared in proportion to what each person had.
 */
export const receiptShares = (items: ReceiptItem[], total: number): Amounts => {
  const subtotals: Amounts = {}
  items.forEach((item) => {
    const shares = splitAmount(item.price, item.assignedUsers.map(() => 1))
    item.assignedUsers.forEach((id, i) => { subtotals[id] = (subtotals[id] ?? 0) + shares[i] })
  })
  return byWeight(total, subtotals)
}
