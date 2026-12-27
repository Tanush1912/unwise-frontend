import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { invalidateBalances } from "@/hooks/use-groups"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { BillVersion } from "@/lib/history"

export type Every = "week" | "month" | "year"
export const EVERY: Record<Every, string> = { week: "Every week", month: "Every month", year: "Every year" }

export interface RecurringBill {
  id: string
  user_id: string
  every: Every
  next_on: string
  bill: BillVersion
  /** Why no more bills are added until someone looks at it. */
  problem: string
}

const send = async (url: string, method: string, body?: unknown) => {
  const response = await authFetch(url, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })
  if (!response.ok) throw await parseApiError(response)
}

export const recurringQuery = (groupId?: string) => ({
  queryKey: ["group", groupId, "recurring"],
  queryFn: async () => {
    const response = await authFetch(`/api/groups/${groupId}/recurring`)
    if (!response.ok) throw await parseApiError(response)
    return await response.json() as RecurringBill[]
  },
})

export const useRecurring = (groupId?: string) => useQuery({ ...recurringQuery(groupId), enabled: !!groupId, retry: false })

export const repeatBill = (expenseId: string, every: Every) =>
  send(`/api/expenses/${expenseId}/repeat`, "POST", { every, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone })

/** Makes the next bills look like this one. */
export const changeNextBills = (id: string, expenseId: string) => send(`/api/recurring/${id}`, "PUT", { expense_id: expenseId })

export const useRepeatBill = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ expenseId, every }: { expenseId: string; every: Every }) => repeatBill(expenseId, every),
    onSuccess: () => invalidateBalances(queryClient),
  })
}

export const useStopRepeating = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => send(`/api/recurring/${id}`, "DELETE"),
    onSuccess: () => invalidateBalances(queryClient),
  })
}
