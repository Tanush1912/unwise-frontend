"use client"

import { useParams } from "next/navigation"
import { BillHistoryPage } from "@/components/bill-history"
import { useRouteId } from "@/hooks/use-route-id"

export default function Page() {
  return <BillHistoryPage expenseId={useRouteId(useParams<{ expenseId: string }>().expenseId)} />
}
