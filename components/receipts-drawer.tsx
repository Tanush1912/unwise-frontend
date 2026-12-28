"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"
import { X } from "lucide-react"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Expense } from "@/hooks/use-groups"
import { receiptOf, useReceiptLinks } from "@/hooks/use-memories"
import { formatMoney } from "@/lib/currency"

export const withReceipt = (expenses: Expense[]) =>
  expenses.filter((e) => e.receiptImage).sort((a, b) => b.full_date.localeCompare(a.full_date))

/** Every receipt photo the group has added, newest first. */
export const ReceiptsDrawer = ({ groupId, expenses, isOpen, onClose }: { groupId: string; expenses: Expense[]; isOpen: boolean; onClose: () => void }) => {
  const router = useRouter()
  const { data: links } = useReceiptLinks(groupId, isOpen)
  const [opened, setOpened] = useState<Expense | null>(null)

  const close = () => {
    setOpened(null)
    onClose()
  }

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && close()}>
      <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[92svh]">
        <div className="relative mx-auto w-full max-w-xl min-h-0 flex flex-col">
          <DrawerTitle className="px-5 pt-4 pb-3 text-2xl font-black tracking-tight">Receipts</DrawerTitle>
          <div className="min-h-0 overflow-y-auto px-5 pb-8 grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-5">
            {withReceipt(expenses).map((expense) => (
              <button key={expense.id} onClick={() => setOpened(expense)} className="min-w-0 text-left active:opacity-70 transition-opacity">
                <img src={receiptOf(expense, links)} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-xl border-2 border-black bg-gray-100 object-cover object-top" />
                <span className="mt-2 block truncate font-bold">{expense.description}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {formatMoney(expense.amount, expense.currency)}, {format(parseISO(expense.date), "d MMM yyyy")}
                </span>
              </button>
            ))}
          </div>
        </div>

        {opened && (
          <div className="fixed inset-0 z-10 bg-black text-white flex flex-col" data-vaul-no-drag>
            <div className="flex items-center gap-2 pl-5 pr-2 pt-[env(safe-area-inset-top)]">
              <span className="flex-1 min-w-0 truncate font-bold">{opened.description}</span>
              <button onClick={() => setOpened(null)} aria-label="Close" className="h-14 w-12 flex items-center justify-center"><X className="h-5 w-5" strokeWidth={2.5} /></button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto touch-pinch-zoom">
              <img src={receiptOf(opened, links)} alt={`Receipt for ${opened.description}`} className="mx-auto min-h-full w-full max-w-2xl object-contain" />
            </div>
            <div className="p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
              <button onClick={() => router.push(`/expenses/${opened.id}`)} className="mx-auto block h-14 w-full max-w-md rounded-xl bg-white text-black font-bold">Open the bill</button>
            </div>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}
