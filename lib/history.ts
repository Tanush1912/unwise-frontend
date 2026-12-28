import { format, parseISO } from "date-fns"
import { formatMoney } from "@/lib/currency"

interface Share {
  user_id: string
  amount: number
}

export interface BillVersion {
  description: string
  amount: number
  currency: string
  date: string
  split_method: "EQUAL" | "EXACT_AMOUNT" | "PERCENTAGE" | "SHARES" | "ITEMIZED"
  category: string
  payers: Share[]
  splits: Share[]
  items: { name: string; price: number; people: string[] }[]
  tax: number
  cgst: number
  sgst: number
  service_charge: number
  adjustments: { kind: string; name: string; amount: number }[] | null
  receipt_image_url: string | null
}

export interface BillEvent {
  id: string
  expense_id: string
  user_id: string
  action: "added" | "edited" | "deleted" | "restored" | "set_aside"
  before?: BillVersion
  after?: BillVersion
  created_at: string
}

export interface BillHistory {
  group_id: string
  /** False for a deleted bill. */
  exists: boolean
  created_at?: string
  events: BillEvent[]
  names: Record<string, string>
}

export interface Change {
  label: string
  from?: string
  to?: string
}

const METHODS = { EQUAL: "equally", EXACT_AMOUNT: "by exact amounts", PERCENTAGE: "by percentage", SHARES: "by shares", ITEMIZED: "by item" }

/** Taking over a guest's place can put someone on a bill twice. */
const totals = (shares: Share[]) => {
  const sums = new Map<string, number>()
  shares.forEach(({ user_id, amount }) => sums.set(user_id, Math.round(((sums.get(user_id) ?? 0) + amount) * 100) / 100))
  return sums
}

/** What is different between two versions of a bill, in words. */
export const changesBetween = (before: BillVersion, after: BillVersion, nameOf: (id: string) => string): Change[] => {
  const changes: Change[] = []
  const compare = (label: string, from?: string, to?: string) => {
    if (from !== to) changes.push({ label, from: from || undefined, to: to || undefined })
  }
  const was = (amount: number) => formatMoney(amount, before.currency)
  const is = (amount: number) => formatMoney(amount, after.currency)
  const day = (date: string) => format(parseISO(date), "d MMM yyyy")

  // One amount from one person to another: nobody has a share of it.
  if (before.category !== "EXPENSE" && after.category !== "EXPENSE") {
    compare("Amount", was(before.amount), is(after.amount))
    compare("Date", day(before.date), day(after.date))
    compare("From", before.payers.map((p) => nameOf(p.user_id)).join(", "), after.payers.map((p) => nameOf(p.user_id)).join(", "))
    compare("To", before.splits.map((s) => nameOf(s.user_id)).join(", "), after.splits.map((s) => nameOf(s.user_id)).join(", "))
    return changes
  }
  compare("Name", before.description, after.description)
  compare("Total", was(before.amount), is(after.amount))
  compare("Date", day(before.date), day(after.date))

  const paidBy = (version: BillVersion, money: typeof was) => {
    const people = [...totals(version.payers)]
    return people.map(([id, amount]) => (people.length > 1 ? `${nameOf(id)} ${money(amount)}` : nameOf(id))).join(", ")
  }
  compare("Paid by", paidBy(before, was), paidBy(after, is))

  const sharesBefore = totals(before.splits), sharesAfter = totals(after.splits)
  new Set([...sharesBefore.keys(), ...sharesAfter.keys()]).forEach((id) => {
    const from = sharesBefore.get(id), to = sharesAfter.get(id)
    compare(nameOf(id) === "You" ? "Your share" : `${nameOf(id)}'s share`, from === undefined ? undefined : was(from), to === undefined ? undefined : is(to))
  })
  compare("Split", METHODS[before.split_method], METHODS[after.split_method])

  // The same dish can be on a bill several times, so each line is matched once.
  const left = [...after.items]
  const take = (matches: (item: BillVersion["items"][number]) => boolean) => {
    const i = left.findIndex(matches)
    return i < 0 ? undefined : left.splice(i, 1)[0]
  }
  const people = (ids: string[]) => ids.map(nameOf).join(", ") || "nobody"
  const unmatched = before.items.filter((item) => !take((other) => JSON.stringify(other) === JSON.stringify(item)))
  unmatched.forEach((item) => {
    const now = take((other) => other.name === item.name)
    if (!now) return compare(item.name, was(item.price), undefined)
    compare(item.name, was(item.price), is(now.price))
    compare(`${item.name}, shared by`, people(item.people), people(now.people))
  })
  left.forEach((item) => compare(item.name, undefined, is(item.price)))

  // Bills from before discounts and taxes were stored one by one only have the sums.
  const listed = (v: BillVersion) => v.adjustments ?? []
  if (listed(before).length || listed(after).length) {
    const signed = (a: { kind: string; amount: number }, money: typeof was) => (a.kind === "discount" ? "-" : "") + money(a.amount)
    const names = new Set([...listed(before), ...listed(after)].map((a) => a.name))
    names.forEach((name) => {
      const from = listed(before).find((a) => a.name === name), to = listed(after).find((a) => a.name === name)
      compare(name, from && signed(from, was), to && signed(to, is))
    })
  } else {
    const extras = (v: BillVersion) => v.tax + v.cgst + v.sgst + v.service_charge
    if (extras(before) || extras(after)) compare("Tax and charges", was(extras(before)), is(extras(after)))
  }
  if (before.receipt_image_url !== after.receipt_image_url) {
    changes.push({ label: after.receipt_image_url ? (before.receipt_image_url ? "New receipt photo" : "Receipt photo added") : "Receipt photo removed" })
  }
  return changes
}

const ACTIONS = { added: "added", edited: "changed", deleted: "deleted", restored: "put", set_aside: "did not use a change to" }

export const describeEvent = (event: BillEvent, who: string, what: string) =>
  `${who} ${ACTIONS[event.action]} ${what}${event.action === "restored" ? " back" : ""}`
