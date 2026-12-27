import { AddExpenseFlow } from "@/components/add-expense-flow"
import { BottomNav } from "@/components/bottom-nav"

export default async function AddExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ groupId?: string; payer?: string; with?: string; suggestion?: string; description?: string; amount?: string; currency?: string; tab?: string; version?: string }>
}) {
  const params = await searchParams
  return (
    <main className="min-h-screen pb-24">
      <AddExpenseFlow groupId={params?.groupId} payerId={params?.payer} withIds={params?.with?.split(",")} suggestion={params?.suggestion ? { id: params.suggestion, description: params.description ?? "", amount: params.amount ?? "", currency: params.currency } : undefined} tab={params?.tab ? { id: params.tab, version: Number(params.version), currency: params.currency } : undefined} />
      <BottomNav />
    </main>
  )
}

