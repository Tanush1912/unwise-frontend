import { create } from "zustand"
import { Adjustment, isRounding, workOutBill } from "@/lib/bill"

export interface ReceiptItem {
  id: string
  name: string
  price: number
  assignedUsers: string[]
}

export interface TaxDetails {
  tax: number
  cgst: number
  sgst: number
  serviceCharge: number
}

/** The receipt being worked on. Everything else about an expense lives in the form itself. */
interface ExpenseState extends TaxDetails {
  receiptImageUrl: string | null
  currency: string
  /** Where the receipt is from. */
  place: string
  receiptItems: ReceiptItem[]
  adjustments: Adjustment[]
  totalAmount: number
  /** What the receipt itself says it was rounded by. */
  rounding: number

  setReceipt: (receipt: Partial<Pick<ExpenseState, "receiptImageUrl" | "place" | "receiptItems" | "adjustments" | "totalAmount" | "rounding" | "currency"> & TaxDetails>) => void
  setReceiptItems: (items: ReceiptItem[]) => void
  updateReceiptItem: (id: string, updates: Partial<ReceiptItem>) => void
  /** Adds or replaces it. */
  saveAdjustment: (adjustment: Adjustment) => void
  removeAdjustment: (id: string) => void
  assignUserToItem: (itemId: string, userId: string) => void
  unassignUserFromItem: (itemId: string, userId: string) => void
  resetReceipt: () => void
}

const emptyReceipt = {
  receiptImageUrl: null,
  place: "",
  receiptItems: [],
  adjustments: [],
  totalAmount: 0,
  rounding: 0,
  tax: 0,
  cgst: 0,
  sgst: 0,
  serviceCharge: 0,
}

type Bill = Pick<ExpenseState, "receiptItems" | "adjustments" | "totalAmount" | "rounding" | "currency">

/**
 * A change to a bill that added up changes its total. If it did not add up, the change is a
 * correction of what was read, and the printed total stays.
 */
const changeBill = (bill: Bill, change: Partial<Bill>): Partial<Bill> => {
  const rounding = bill.totalAmount - workOutBill(bill.receiptItems, bill.adjustments).sum
  if (!isRounding(rounding - bill.rounding, bill.totalAmount, bill.currency)) return change
  const next = { ...bill, ...change }
  return { ...change, totalAmount: Math.max(0, Math.round((workOutBill(next.receiptItems, next.adjustments).sum + rounding) * 100) / 100) }
}

export const useExpenseStore = create<ExpenseState>((set) => {
  const updateItem = (id: string, update: (item: ReceiptItem) => ReceiptItem) =>
    set((state) => ({ receiptItems: state.receiptItems.map((item) => (item.id === id ? update(item) : item)) }))

  return {
    ...emptyReceipt,
    // Stays when the receipt is thrown away, because the form keeps its currency too.
    currency: "",
    setReceipt: (receipt) => set(receipt),
    setReceiptItems: (receiptItems) => set({ receiptItems }),
    updateReceiptItem: (id, updates) => set((state) =>
      changeBill(state, { receiptItems: state.receiptItems.map((item) => (item.id === id ? { ...item, ...updates } : item)) })),
    saveAdjustment: (adjustment) => set((state) => changeBill(state, {
      adjustments: state.adjustments.some((a) => a.id === adjustment.id)
        ? state.adjustments.map((a) => (a.id === adjustment.id ? adjustment : a))
        : [...state.adjustments, adjustment],
    })),
    removeAdjustment: (id) => set((state) => changeBill(state, { adjustments: state.adjustments.filter((a) => a.id !== id) })),
    assignUserToItem: (itemId, userId) => updateItem(itemId, (item) =>
      item.assignedUsers.includes(userId) ? item : { ...item, assignedUsers: [...item.assignedUsers, userId] }),
    unassignUserFromItem: (itemId, userId) => updateItem(itemId, (item) =>
      ({ ...item, assignedUsers: item.assignedUsers.filter((id) => id !== userId) })),
    resetReceipt: () => set(emptyReceipt),
  }
})
