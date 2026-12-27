"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { AddExpenseFlow } from "@/components/add-expense-flow"
import { BottomNav } from "@/components/bottom-nav"

// Read in the browser, because the app can open this page from the phone without a server.
const AddExpense = () => {
  const params = useSearchParams()
  const get = (name: string) => params.get(name) ?? undefined
  const [suggestion, tab] = [get("suggestion"), get("tab")]
  return (
    <AddExpenseFlow
      groupId={get("groupId")}
      payerId={get("payer")}
      withIds={get("with")?.split(",")}
      suggestion={suggestion ? { id: suggestion, description: get("description") ?? "", amount: get("amount") ?? "", currency: get("currency") } : undefined}
      tab={tab ? { id: tab, version: Number(get("version")), currency: get("currency") } : undefined}
    />
  )
}

export default function AddExpensePage() {
  return (
    <main className="min-h-screen pb-24">
      <Suspense><AddExpense /></Suspense>
      <BottomNav />
    </main>
  )
}
