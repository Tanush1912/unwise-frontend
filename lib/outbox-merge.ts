import type { SavedAdjustment } from "@/lib/bill"
import type { BillVersion } from "@/lib/history"

/** A bill as the server stores it. */
export interface SavedExpense {
  id: string
  group_id: string
  recurring_id?: string
  updated_at: string
  description: string
  total_amount: number
  currency: string
  date: string
  date_iso: string
  split_method: "EQUAL" | "EXACT_AMOUNT" | "PERCENTAGE" | "SHARES" | "ITEMIZED"
  tax: number
  cgst: number
  sgst: number
  service_charge: number
  adjustments?: SavedAdjustment[]
  receipt_image_url?: string
  payers?: Array<{ user_id: string; amount_paid: number }>
  splits?: Array<{ user_id: string; amount: number; percentage?: number; shares?: number }>
  receipt_items?: Array<{ id: string; name: string; price: number; assignments?: Array<{ user_id: string }> }>
}

/** What the form sends to save a bill. */
export interface ExpenseBody {
  id?: string
  group_id: string
  total_amount: number
  currency: string
  description: string
  /** Missing when it was not changed. */
  date?: string
  split_method: SavedExpense["split_method"]
  type: "EXPENSE"
  tax?: number
  cgst?: number
  sgst?: number
  service_charge?: number
  receipt_image_url: string | null
  payers: { user_id: string; amount_paid: number }[]
  splits: { user_id: string; amount: number; percentage?: number; shares?: number }[]
  receipt_items?: { id?: string; name: string; price: number; assigned_to: string[] }[]
  adjustments?: SavedAdjustment[]
}

export const toBody = (saved: SavedExpense): ExpenseBody => ({
  group_id: saved.group_id,
  total_amount: saved.total_amount,
  currency: saved.currency,
  description: saved.description,
  date: saved.date_iso,
  split_method: saved.split_method,
  type: "EXPENSE",
  tax: saved.tax,
  cgst: saved.cgst,
  sgst: saved.sgst,
  service_charge: saved.service_charge,
  receipt_image_url: saved.receipt_image_url ?? null,
  payers: (saved.payers ?? []).map(({ user_id, amount_paid }) => ({ user_id, amount_paid })),
  splits: (saved.splits ?? []).map(({ user_id, amount, percentage, shares }) => ({ user_id, amount, ...(percentage != null && { percentage }), ...(shares != null && { shares }) })),
  ...(saved.receipt_items?.length && {
    receipt_items: saved.receipt_items.map((item) => ({ id: item.id, name: item.name, price: item.price, assigned_to: (item.assignments ?? []).map((a) => a.user_id) })),
  }),
  ...(saved.adjustments && { adjustments: saved.adjustments }),
})

/** The reverse, for a bill that only exists on this phone. */
export const fromBody = (body: ExpenseBody, id: string, base?: SavedExpense): SavedExpense => ({
  id,
  group_id: body.group_id,
  recurring_id: base?.recurring_id,
  updated_at: base?.updated_at ?? "",
  description: body.description,
  total_amount: body.total_amount,
  currency: body.currency,
  // The first part is the date where the bill was written down.
  date: body.date?.slice(0, 10) ?? base?.date ?? "",
  date_iso: body.date ?? base?.date_iso ?? "",
  split_method: body.split_method,
  tax: body.tax ?? 0,
  cgst: body.cgst ?? 0,
  sgst: body.sgst ?? 0,
  service_charge: body.service_charge ?? 0,
  adjustments: body.adjustments ?? base?.adjustments,
  receipt_image_url: body.receipt_image_url ?? undefined,
  payers: body.payers,
  splits: body.splits,
  receipt_items: body.receipt_items?.map((item, i) => ({ id: item.id ?? `item-${i}`, name: item.name, price: item.price, assignments: item.assigned_to.map((user_id) => ({ user_id })) })) ??
    (body.split_method === "ITEMIZED" ? base?.receipt_items : undefined),
})

export const toVersion = (saved: SavedExpense): BillVersion => ({
  description: saved.description,
  amount: saved.total_amount,
  currency: saved.currency,
  date: saved.date,
  split_method: saved.split_method,
  category: "EXPENSE",
  payers: (saved.payers ?? []).map(({ user_id, amount_paid }) => ({ user_id, amount: amount_paid })),
  splits: (saved.splits ?? []).map(({ user_id, amount }) => ({ user_id, amount })),
  items: (saved.receipt_items ?? []).map((item) => ({ name: item.name, price: item.price, people: (item.assignments ?? []).map((a) => a.user_id).sort() })),
  tax: saved.tax,
  cgst: saved.cgst,
  sgst: saved.sgst,
  service_charge: saved.service_charge,
  adjustments: saved.adjustments ?? null,
  receipt_image_url: saved.receipt_image_url ?? null,
})

const byUser = <T extends { user_id: string }>(list: T[]) => [...list].sort((a, b) => a.user_id.localeCompare(b.user_id))
/** The amount, who paid and the split only make sense together. */
const moneyOf = (body: ExpenseBody) => JSON.stringify([
  body.total_amount, body.currency, body.split_method,
  byUser(body.payers).map((p) => [p.user_id, p.amount_paid]),
  byUser(body.splits).map((s) => [s.user_id, s.amount]),
  // The server stores two decimals.
  (body.receipt_items ?? []).map((item) => [item.name, Math.round(item.price * 100) / 100, [...item.assigned_to].sort()]),
  (body.adjustments ?? []).map((a) => [a.kind, a.name, a.amount, a.items ?? null]),
])
const timeOf = (body: ExpenseBody) => (body.date ? new Date(body.date).getTime() : 0)

export const isSameMoney = (a: ExpenseBody, b: ExpenseBody) => moneyOf(a) === moneyOf(b)

/**
 * The bill that this phone's change started from, as far as anyone else is concerned. What this
 * phone sent before without getting an answer can have arrived, and is then not someone else's.
 */
export const withArrived = (base: SavedExpense, tried: ExpenseBody[], theirs: SavedExpense): SavedExpense => {
  const was = toBody(base), is = toBody(theirs)
  const hasArrived = (isSame: (a: ExpenseBody, b: ExpenseBody) => boolean) => tried.some((sent) => isSame(sent, is) && !isSame(sent, was))
  const { description, date, date_iso, receipt_image_url } = base
  return {
    ...(hasArrived(isSameMoney) ? { ...theirs, description, date, date_iso, receipt_image_url } : base),
    ...(hasArrived((a, b) => a.description === b.description) && { description: theirs.description }),
    ...(hasArrived((a, b) => a.receipt_image_url === b.receipt_image_url) && { receipt_image_url: theirs.receipt_image_url }),
    ...(hasArrived((a, b) => !!a.date && timeOf(a) === timeOf(b)) && { date: theirs.date, date_iso: theirs.date_iso }),
  }
}

/**
 * Brings together what this phone changed and what others changed in the meantime. Changes to
 * different parts are both kept. Null means that both changed the money, so a person has to choose.
 * With "mine" as the money, that choice has been made.
 */
export const mergeBills = (base: SavedExpense, mine: ExpenseBody, theirs: SavedExpense, money?: "mine"): ExpenseBody | null => {
  const was = toBody(base), is = toBody(theirs)
  const didChangeMoney = moneyOf(mine) !== moneyOf(was)
  if (didChangeMoney && !money && moneyOf(is) !== moneyOf(was) && moneyOf(is) !== moneyOf(mine)) return null
  const merged = didChangeMoney ? { ...mine } : { ...is }
  merged.description = mine.description !== was.description ? mine.description : is.description
  // Left out when it is not new: the server knows on which day it was where the bill was paid.
  merged.date = mine.date && timeOf(mine) !== timeOf(was) ? mine.date : undefined
  merged.receipt_image_url = mine.receipt_image_url !== was.receipt_image_url ? mine.receipt_image_url : is.receipt_image_url
  return merged
}

/** Whether the merge changes anything that the others have not done already. */
export const isSameBill = (body: ExpenseBody, saved: SavedExpense) => {
  const is = toBody(saved)
  return moneyOf(body) === moneyOf(is) && body.description === is.description && body.receipt_image_url === is.receipt_image_url && (!body.date || timeOf(body) === timeOf(is))
}
