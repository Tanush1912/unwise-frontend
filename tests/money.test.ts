import assert from "node:assert/strict"
import test from "node:test"
import { Adjustment, workOutBill, readingFor } from "@/lib/bill"
import { EQUAL_SPLIT, personInCredit, receiptShares, splitShares, sumAmounts } from "@/lib/split"
import { hasFraction, typedMoney } from "@/lib/currency"
import { tabItems, tileTotal } from "@/lib/tab-items"
import { explainShares } from "@/components/bill-shares"
import type { Expense } from "@/hooks/use-groups"
import { useExpenseStore } from "@/store/expense-store"

// The same numbers every time, so that a failure can be repeated.
let seed = 7
const random = (most: number) => (seed = (seed * 48271) % 2147483647) % most
const PEOPLE = ["a", "b", "c", "d", "e", "f", "g"]
const some = () => PEOPLE.slice(0, 1 + random(PEOPLE.length))

test("shares always add up to the bill", () => {
  for (let i = 0; i < 20_000; i++) {
    const currency = ["INR", "USD", "JPY"][random(3)]
    const total = currency === "JPY" ? 1 + random(90_000) : (1 + random(9_000_000)) / 100
    const ids = some()
    const weights = Object.fromEntries(ids.map((id) => [id, 1 + random(9)]))
    for (const split of [{ ...EQUAL_SPLIT, ids }, { ...EQUAL_SPLIT, method: "shares" as const, shares: weights }]) {
      const shares = splitShares(split, total, PEOPLE, currency)
      assert.equal(sumAmounts(shares), total)
      if (currency === "JPY") assert.ok(Object.values(shares).every(Number.isInteger))
    }
  }
})

test("receipts with tax, service and discounts add up too", () => {
  for (let i = 0; i < 5_000; i++) {
    const items = Array.from({ length: 1 + random(8) }, (_, n) => ({ id: `${n}`, name: `${n}`, price: (1 + random(200_000)) / 100, assignedUsers: some() }))
    const scope = () => (random(2) ? null : items.filter(() => random(2)).map((item) => item.id))
    const adjustments: Adjustment[] = [
      { id: "d", kind: "discount", name: "Coupon", amount: 0, percent: random(40), itemIds: scope() },
      { id: "s", kind: "charge", name: "Service", amount: random(500) / 100, itemIds: null },
      { id: "t", kind: "tax", name: "GST", amount: 0, percent: random(28), itemIds: scope() },
    ]
    const total = workOutBill(items, adjustments).sum
    if (total <= 0 || personInCredit(items, adjustments)) continue
    assert.equal(sumAmounts(receiptShares(items, total, adjustments, "INR")), total)
  }
})

test("a new price moves the total of a bill that added up, and keeps a printed one that did not", () => {
  const store = useExpenseStore.getState()
  const items = [{ id: "x", name: "x", price: 20, assignedUsers: ["a"] }]
  store.setReceipt({ currency: "USD", receiptItems: items, totalAmount: 20, rounding: 0, isSaved: false, adjustments: [] })
  store.updateReceiptItem("x", { price: 25 })
  assert.equal(useExpenseStore.getState().totalAmount, 25)
  store.setReceipt({ receiptItems: items, totalAmount: 30 })
  store.updateReceiptItem("x", { price: 22 })
  assert.equal(useExpenseStore.getState().totalAmount, 30)
})

test("the explanation of a share ends at that share", () => {
  let explained = 0
  for (let i = 0; i < 3_000; i++) {
    const items = Array.from({ length: 1 + random(8) }, (_, n) => ({ id: `${n}`, name: `${n}`, price: (1 + random(200_000)) / 100, assignedUsers: some() }))
    const adjustments = [
      { kind: "discount" as const, name: "Coupon", amount: 0, percent: random(40), items: null },
      { kind: "charge" as const, name: "Service", amount: random(500) / 100, items: [0] },
      { kind: "tax" as const, name: "GST", amount: 0, percent: random(28), items: null },
    ]
    const loaded: Adjustment[] = adjustments.map(({ items: at, ...a }, n) => ({ ...a, id: `adjustment-${n}`, itemIds: at && at.map((x) => items[x].id) }))
    const total = workOutBill(items, loaded).sum
    if (total <= 0) continue
    const shares = receiptShares(items, total, loaded, "INR")
    const lines = explainShares({ amount: total, currency: "INR", receipt_items: items, adjustments, splits: Object.entries(shares).map(([userId, amount]) => ({ userId, userName: userId, amount })) } as unknown as Expense)
    if (!lines) continue
    explained++
    Object.entries(shares).forEach(([id, share]) => assert.equal(Math.round(lines[id].reduce((sum, line) => sum + line.amount, 0) * 100), Math.round(share * 100)))
  }
  assert.ok(explained > 2_900, `only ${explained} explained`)
})

test("a shared plate is one plate, split by everyone on it", () => {
  const tile = { id: "t", name: "Fries", emoji: "", kind: "food" as const, is_shared: true, counts: { robin: 1, asha: 1 } }
  assert.equal(tileTotal(tile), 1)
  const { items } = tabItems([{ name: "Fries", price: 12, tiles: [tile] }, { name: "Extra cheese", price: 3, tiles: [tile] }], (id) => id, [])
  assert.deepEqual(receiptShares(items, 15, [], "GBP"), { robin: 7.5, asha: 7.5 })
})

test("two shared plates on one line of the bill", () => {
  const plate = (id: string, ...people: string[]) => ({ id, name: id, emoji: "", kind: "food" as const, is_shared: true, counts: Object.fromEntries(people.map((p) => [p, 1])) })
  const { items } = tabItems([{ name: "2 x Nachos", price: 24, tiles: [plate("Nachos", "asha", "ben"), plate("Nachos 2", "asha", "chen")] }], (id) => id, [])
  assert.deepEqual(receiptShares(items, 24, [], "GBP"), { asha: 12, ben: 6, chen: 6 })
})

test("an amount stays what was typed", () => {
  const type = (keys: string) => [...keys].reduce((text, key) => typedMoney(text + key, text), "")
  assert.equal(type("1.035"), "1.03")
  assert.equal(type("100.50"), "100.50")
  assert.equal(type("-12.34"), "-12.34")
  assert.equal(type("12,5"), "12.5")
  assert.equal(typedMoney("£1,234.50", ""), "1234.50")
  assert.equal(typedMoney("1,234", ""), "1234")
  assert.equal(typedMoney("1.234", "12.34"), "12.34")
  assert.equal(typedMoney("1.23", "1.234"), "1.23")
  assert.ok(hasFraction(100.5, "JPY") && !hasFraction(100, "JPY") && !hasFraction(100.5, "HUF") && !hasFraction(100.5, "GBP"))
})

test("a total that nothing explains keeps every printed line", () => {
  const items = [{ id: "a", name: "Brunch", price: 40, assignedUsers: ["x"] }]
  const printed: Adjustment[] = [{ id: "d", kind: "discount", name: "Voucher", amount: 4, itemIds: null }, { id: "t", kind: "tax", name: "VAT", amount: 1.8, itemIds: null }, { id: "s", kind: "charge", name: "Service", amount: 3.6, itemIds: null }]
  assert.equal(readingFor(items, printed, 41.4, "GBP").length, 3)
  assert.deepEqual(readingFor(items, printed, 55.4, "GBP"), printed)
  assert.deepEqual(readingFor(items, printed, 40, "GBP"), [])
  // Tax that is in the prices already is not charged again because a pound is missing somewhere.
  assert.deepEqual(readingFor([{ ...items[0], price: 100 }], [{ ...printed[1], amount: 10 }], 101, "GBP"), [])
})
