import { AddExpenseFlow } from "@/components/add-expense-flow"
import { BottomNav } from "@/components/bottom-nav"

export default async function AddExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ groupId?: string; payer?: string; with?: string }>
}) {
  const params = await searchParams
  return (
    <main className="min-h-screen pb-24">
      <AddExpenseFlow groupId={params?.groupId} payerId={params?.payer} withIds={params?.with?.split(",")} />
      <BottomNav />
    </main>
  )
}

