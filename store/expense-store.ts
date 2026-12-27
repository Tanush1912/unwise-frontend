import { create } from "zustand"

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
  pricesIncludeTax: boolean
}

/** The receipt being worked on. Everything else about an expense lives in the form itself. */
interface ExpenseState extends TaxDetails {
  receiptImageUrl: string | null
  receiptItems: ReceiptItem[]
  totalAmount: number

  setReceipt: (receipt: Partial<Pick<ExpenseState, "receiptImageUrl" | "receiptItems" | "totalAmount"> & TaxDetails>) => void
  setReceiptItems: (items: ReceiptItem[]) => void
  updateReceiptItem: (id: string, updates: Partial<ReceiptItem>) => void
  assignUserToItem: (itemId: string, userId: string) => void
  unassignUserFromItem: (itemId: string, userId: string) => void
  resetReceipt: () => void
}

const emptyReceipt = {
  receiptImageUrl: null,
  receiptItems: [],
  totalAmount: 0,
  tax: 0,
  cgst: 0,
  sgst: 0,
  serviceCharge: 0,
  pricesIncludeTax: false,
}

export const useExpenseStore = create<ExpenseState>((set) => {
  const updateItem = (id: string, update: (item: ReceiptItem) => ReceiptItem) =>
    set((state) => ({ receiptItems: state.receiptItems.map((item) => (item.id === id ? update(item) : item)) }))

  return {
    ...emptyReceipt,
    setReceipt: (receipt) => set(receipt),
    setReceiptItems: (receiptItems) => set({ receiptItems }),
    updateReceiptItem: (id, updates) => updateItem(id, (item) => ({ ...item, ...updates })),
    assignUserToItem: (itemId, userId) => updateItem(itemId, (item) =>
      item.assignedUsers.includes(userId) ? item : { ...item, assignedUsers: [...item.assignedUsers, userId] }),
    unassignUserFromItem: (itemId, userId) => updateItem(itemId, (item) =>
      ({ ...item, assignedUsers: item.assignedUsers.filter((id) => id !== userId) })),
    resetReceipt: () => set(emptyReceipt),
  }
})
