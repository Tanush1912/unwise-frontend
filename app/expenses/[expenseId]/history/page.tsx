import { BillHistoryPage } from "@/components/bill-history"

export default async function Page({ params }: { params: Promise<{ expenseId: string }> }) {
  return <BillHistoryPage expenseId={(await params).expenseId} />
}
