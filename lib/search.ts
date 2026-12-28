import type { Expense } from "@/hooks/use-groups"
import type { Memory } from "@/hooks/use-memories"

/** Whether a bill has this text, the same way as the server looks. `item` is the receipt line, place or note, when nothing else matched. */
export const matchBill = (bill: Expense, query: string, memory?: Pick<Memory, "place" | "note">): { item?: string } | null => {
  const text = query.trim().toLowerCase()
  if (!text) return {}
  // "£1,041.40" and "41.4" are both the amount as someone reads it.
  const amount = text.replace(/[^\d.]/g, "")
  if (bill.description.toLowerCase().includes(text) || bill.payers.some((p) => p.userName.toLowerCase().includes(text)) || bill.paidBy.name.toLowerCase().includes(text)) return {}
  if (/\d/.test(amount) && !/[a-z]/.test(text) && bill.amount.toFixed(2).includes(amount)) return {}
  const item = [...(bill.receipt_items ?? []).map((line) => line.name), memory?.place, memory?.note].find((line) => line?.toLowerCase().includes(text))
  return item ? { item } : null
}

/** Also true for a bill that changed nothing for them, like one that they paid just for themselves. */
export const isInvolved = (bill: Pick<Expense, "payers" | "paidBy" | "splits">, meId?: string) =>
  bill.paidBy.id === meId || bill.payers.some((p) => p.userId === meId) || bill.splits.some((s) => s.userId === meId && s.amount !== 0)

/** "You and Asha", or how many when there are too many to read. */
export const whoPaid = (bill: Pick<Expense, "payers" | "paidBy">, meId?: string) => {
  const names = (bill.payers.length > 0 ? bill.payers.map((p) => ({ id: p.userId, name: p.userName })) : [bill.paidBy])
    .sort((a, b) => Number(b.id === meId) - Number(a.id === meId))
    .map(({ id, name }) => (id === meId ? "You" : name))
  return names.length > 2 ? `${names.length} people` : names.join(" and ")
}
