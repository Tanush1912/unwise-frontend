import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { invalidateBalances } from "@/hooks/use-groups"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { BillHistory } from "@/lib/history"

const load = async (url: string) => {
  const response = await authFetch(url)
  if (!response.ok) throw await parseApiError(response)
  return await response.json() as BillHistory
}

// Under "expense" and "group", so both refresh whenever a bill changes.
export const useBillHistory = (expenseId: string) =>
  useQuery({ queryKey: ["expense", expenseId, "history"], queryFn: () => load(`/api/expenses/${expenseId}/history`), staleTime: 0 })

/** The latest changes to a group's bills, without new ones. */
export const useGroupHistory = (groupId?: string) =>
  useQuery({ queryKey: ["group", groupId, "history"], queryFn: () => load(`/api/groups/${groupId}/history`), enabled: !!groupId, retry: false })

export const useRestoreBill = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (expenseId: string) => {
      const response = await authFetch(`/api/expenses/${expenseId}/restore`, { method: "POST" })
      if (!response.ok) throw await parseApiError(response)
    },
    onSuccess: () => invalidateBalances(queryClient),
  })
}
