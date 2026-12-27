"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { AddExpenseFlow } from "@/components/add-expense-flow"
import { BottomNav } from "@/components/bottom-nav"

const EditExpense = () => {
  const params = useSearchParams()
  return <AddExpenseFlow groupId={params.get("groupId") ?? undefined} expenseId={params.get("expenseId") ?? undefined} claimedBy={params.get("claim") ?? undefined} />
}

export default function EditExpensePage() {
  return (
    <main className="min-h-screen pb-24">
      <Suspense><EditExpense /></Suspense>
      <BottomNav />
    </main>
  )
}
