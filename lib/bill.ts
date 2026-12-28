import { WHOLE_UNIT } from "@/lib/currency"
import type { ReceiptItem } from "@/store/expense-store"

export interface Adjustment {
  id: string
  kind: "discount" | "charge" | "tax"
  name: string
  /** Never negative. A discount lowers the bill. */
  amount: number
  /** Set when a person entered a percentage, which then decides the amount. */
  percent?: number
  /** Null means everything on the bill. */
  itemIds: string[] | null
}

/** Where shops round to a whole amount without saying so. Keep in sync with the server's receipt_service.go. */
const SMALL_MONEY = ["INR", "PKR", "BDT", "LKR", "NPR", "BTN", "MUR", "THB", "PHP", "TWD", "RUB", "KES", "TZS", "NGN", "EGP", "CZK", "SEK", "NOK", "DKK"]

/** Whether a gap between what a bill lists and its total is only rounding, and not something that is missing. */
export const isRounding = (gap: number, total: number, currency: string) =>
  Math.abs(gap) < 0.0501 || ((SMALL_MONEY.includes(currency) || WHOLE_UNIT.includes(currency)) && Number.isInteger(total) && Math.abs(gap) < 0.5001)

/** The order in which a bill is worked out: tax is charged on what is left after a discount. */
const ORDER = ["discount", "charge", "tax"] as const

/** Half a cent goes up, also where the computer has 0.285 as 0.28499999. */
const cents = (amount: number) => Math.round(Number((amount * 100).toFixed(6))) / 100

/** What each line really costs, with its own discounts, charges and taxes. */
export const workOutBill = (items: ReceiptItem[], adjustments: Adjustment[]) => {
  const costs = new Map(items.map((item) => [item.id, item.price]))
  const amounts = new Map<string, number>()
  /** What each discount, charge or tax came to on each line. */
  const perItem = new Map<string, Map<string, number>>()
  /** What the items of each one cost before it. */
  const bases = new Map<string, number>()
  ORDER.forEach((kind) => adjustments.filter((a) => a.kind === kind).forEach((a) => {
    const scope = items.filter((item) => !a.itemIds || a.itemIds.includes(item.id))
    const base = scope.reduce((sum, item) => sum + Math.max(costs.get(item.id)!, 0), 0)
    const amount = a.percent === undefined ? a.amount : cents((base * a.percent) / 100)
    amounts.set(a.id, amount)
    bases.set(a.id, base)
    if (base <= 0) return
    const factor = Math.max(0, 1 + ((kind === "discount" ? -1 : 1) * amount) / base)
    perItem.set(a.id, new Map(scope.map((item) => [item.id, (amount * Math.max(costs.get(item.id)!, 0)) / base])))
    scope.forEach((item) => { if (costs.get(item.id)! > 0) costs.set(item.id, costs.get(item.id)! * factor) })
  }))
  return { costs, amounts, perItem, bases, sum: cents([...costs.values()].reduce((sum, cost) => sum + cost, 0)) }
}

/** A discount that takes more off than its items cost. The rest of it would get lost without a word. */
export const tooLargeDiscount = (items: ReceiptItem[], adjustments: Adjustment[]) => {
  const { amounts, bases } = workOutBill(items, adjustments)
  return adjustments.find((a) => a.kind === "discount" && amounts.get(a.id)! > bases.get(a.id)! + 0.005)
}

/**
 * Some bills have prices with tax or after a discount, and then list that again. Whichever reading comes closest to
 * the printed total is the right one, and what is in the prices already is left out.
 */
export const withoutIncluded = (items: ReceiptItem[], adjustments: Adjustment[], total: number) => {
  const only = (...kinds: Adjustment["kind"][]) => adjustments.filter((a) => kinds.includes(a.kind))
  // The last two are for bills that only mention a discount, such as "You saved 50".
  const readings = [adjustments, only("discount", "charge"), only("discount"), only("charge", "tax"), []]
  const distance = (reading: Adjustment[]) => Math.abs(workOutBill(items, reading).sum - total)
  return readings.reduce((best, other) => (distance(other) < distance(best) - 0.005 ? other : best))
}

/**
 * For a new scan. When no reading explains the total, no discount disappears, and the gap is shown as unexplained.
 * Taxes and charges can still be in the prices already, when that comes closer to the total.
 */
export const readingFor = (items: ReceiptItem[], printed: Adjustment[], total: number, currency: string) => {
  const reading = withoutIncluded(items, printed, total)
  const gap = (some: Adjustment[]) => Math.abs(workOutBill(items, some).sum - total)
  if (isRounding(gap(reading), total, currency)) return reading
  const without = (...kinds: Adjustment["kind"][]) => printed.filter((a) => !kinds.includes(a.kind))
  return [printed, without("tax"), without("tax", "charge")].reduce((best, other) => (gap(other) < gap(best) - 0.005 ? other : best))
}

/** For bills from before discounts and taxes had their own items. */
export const adjustmentsFromTaxes = ({ tax, cgst, sgst, serviceCharge }: { tax: number; cgst: number; sgst: number; serviceCharge: number }): Adjustment[] =>
  ([
    { id: "service", kind: "charge", name: "Service charge", amount: serviceCharge },
    { id: "cgst", kind: "tax", name: "CGST", amount: cgst },
    { id: "sgst", kind: "tax", name: "SGST", amount: sgst },
    { id: "tax", kind: "tax", name: "Tax", amount: cents(tax - cgst - sgst) },
  ] as const).filter((a) => a.amount > 0).map((a) => ({ ...a, itemIds: null }))

/** On the server, items have a position instead of an ID. */
export interface SavedAdjustment extends Omit<Adjustment, "id" | "itemIds"> {
  items: number[] | null
}

export const saveAdjustments = (adjustments: Adjustment[], items: ReceiptItem[], amounts: Map<string, number>): SavedAdjustment[] =>
  adjustments.map(({ id, itemIds, ...a }) => ({
    ...a,
    amount: amounts.get(id) ?? a.amount,
    items: itemIds && itemIds.map((itemId) => items.findIndex((item) => item.id === itemId)).filter((i) => i >= 0),
  }))

export const loadAdjustments = (saved: SavedAdjustment[], items: { id: string }[]): Adjustment[] =>
  saved.map(({ items: positions, ...a }, i) => ({ ...a, id: `adjustment-${i}`, itemIds: positions?.length ? positions.flatMap((p) => items[p]?.id ?? []) : null }))
