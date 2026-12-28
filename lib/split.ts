import { Adjustment, workOutBill } from "@/lib/bill"
import { smallestUnit } from "@/lib/currency"
import type { ReceiptItem } from "@/store/expense-store"

/** Divides an amount by weight into whole cents, or whole yen, that always add up to it exactly. */
export const splitAmount = (total: number, weights: number[], unit = 0.01): number[] => {
  const perOne = Math.round(1 / unit)
  const totalCents = Math.round(total * perOne)
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  if (totalWeight <= 0) return weights.map(() => 0)
  const exact = weights.map((weight) => (totalCents * weight) / totalWeight)
  const cents = exact.map((amount) => Math.floor(amount + 1e-6))
  const left = totalCents - cents.reduce((sum, c) => sum + c, 0)
  // Whoever lost the most to rounding down gets a cent back first. The backend does the same.
  weights
    .map((_, i) => i)
    // Rounded, because equal parts can differ in the last digits, and then chance would decide.
    .sort((a, b) => Math.round((exact[b] - cents[b] - (exact[a] - cents[a])) * 1e6) || a - b)
    .slice(0, left)
    .forEach((i) => { cents[i] += 1 })
  return cents.map((c) => c / perOne)
}

/** Amounts are keyed by member ID, because two members can have the same name. */
export type Amounts = Record<string, number>

export type SplitMethod = "equally" | "exact" | "percentage" | "shares"

export interface Split {
  method: SplitMethod
  /** Who is in an equal split. Null means everyone. */
  ids: string[] | null
  amounts: Amounts
  percentages: Amounts
  /** How many parts each person takes, like 2 for a couple. */
  shares: Amounts
}

/** How new bills in a group are split unless someone changes it. */
export interface DefaultSplit {
  method: Exclude<SplitMethod, "exact">
  weights: Amounts
  /** The group when this was saved. It stops applying when people join or leave. */
  member_ids?: string[]
}

export const EQUAL_SPLIT: Split = { method: "equally", ids: null, amounts: {}, percentages: {}, shares: {} }

export const sumAmounts = (amounts: Amounts) =>
  Math.round(Object.values(amounts).reduce((sum, amount) => sum + amount, 0) * 100) / 100

const byWeight = (total: number, weights: Amounts, currency: string): Amounts => {
  // Sorted, so the odd cent always goes to the same person, whatever order things loaded in.
  const ids = Object.keys(weights).filter((id) => weights[id] > 0).sort()
  const amounts = splitAmount(total, ids.map((id) => weights[id]), smallestUnit(total, currency))
  return Object.fromEntries(ids.map((id, i) => [id, amounts[i]]))
}

/** Null when it cannot be repeated, because it names exact amounts. */
export const toDefaultSplit = (split: Split, memberIds: string[]): DefaultSplit | null => {
  if (split.method === "exact") return null
  const weights = split.method === "percentage" ? split.percentages : split.method === "shares" ? split.shares :
    Object.fromEntries((split.ids ?? memberIds).map((id) => [id, 1]))
  return { method: split.method, weights: Object.fromEntries(Object.entries(weights).filter(([, weight]) => weight > 0)) }
}

export const fromDefaultSplit = (saved: DefaultSplit | undefined, memberIds: string[]): Split | null => {
  if (!saved?.member_ids || [...saved.member_ids].sort().join() !== [...memberIds].sort().join()) return null
  const ids = Object.keys(saved.weights)
  if (saved.method === "equally") return { ...EQUAL_SPLIT, ids: ids.length === memberIds.length ? null : ids }
  return { ...EQUAL_SPLIT, method: saved.method, [saved.method === "shares" ? "shares" : "percentages"]: saved.weights }
}

const sortedEntries = (weights: Amounts) => JSON.stringify(Object.entries(weights).sort(([a], [b]) => a.localeCompare(b)))
export const isSameDefault = (a: DefaultSplit | null, b: DefaultSplit | null) =>
  a === b || (!!a && !!b && a.method === b.method && sortedEntries(a.weights) === sortedEntries(b.weights))

/** What each person owes. */
export const splitShares = (split: Split, total: number, memberIds: string[], currency: string): Amounts => {
  if (split.method === "exact") return split.amounts
  if (split.method === "percentage") return byWeight(total, split.percentages, currency)
  if (split.method === "shares") return byWeight(total, split.shares, currency)
  return byWeight(total, Object.fromEntries((split.ids ?? memberIds).map((id) => [id, 1])), currency)
}

const itemWeights = (items: ReceiptItem[], costs: Map<string, number>) => {
  const weights: Amounts = {}
  // Not rounded yet: cents that are rounded for every item would add up on the same person.
  items.forEach((item) => item.assignedUsers.forEach((id) => {
    weights[id] = (weights[id] ?? 0) + costs.get(item.id)! / item.assignedUsers.length
  }))
  return weights
}

/** Someone whose lines come to less than nothing. Nobody can owe a negative share, so it would get lost. */
export const personInCredit = (items: ReceiptItem[], adjustments: Adjustment[]) =>
  Object.entries(itemWeights(items, workOutBill(items, adjustments).costs)).find(([, weight]) => weight < -0.005)?.[0]

/**
 * What each person owes for a receipt. Discounts, charges and taxes follow the items they are on.
 * Whatever is left, such as rounding, is shared in proportion to what each person had.
 */
export const receiptShares = (items: ReceiptItem[], total: number, adjustments: Adjustment[], currency: string): Amounts => {
  const weights = itemWeights(items, workOutBill(items, adjustments).costs)
  // Discounts that were misread can eat up the whole bill. Someone still has to pay its total.
  if (adjustments.length > 0 && Object.values(weights).every((weight) => weight <= 0)) return receiptShares(items, total, [], currency)
  return byWeight(total, weights, currency)
}
