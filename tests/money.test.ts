import assert from "node:assert/strict"
import test from "node:test"
import { Adjustment, workOutBill } from "@/lib/bill"
import { EQUAL_SPLIT, personInCredit, receiptShares, splitShares, sumAmounts } from "@/lib/split"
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
