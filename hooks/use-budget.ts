import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { Budget, BudgetPlan } from "@/lib/budget"

// Under "group", so it refreshes whenever the group's expenses change.
const budgetKey = (groupId?: string) => ["group", groupId, "budget"]

export const useBudget = (groupId?: string) =>
  useQuery({
    queryKey: budgetKey(groupId),
    queryFn: async () => {
      const response = await authFetch(`/api/groups/${groupId}/budget`)
      if (!response.ok) throw await parseApiError(response)
      return await response.json() as Budget | null
    },
    enabled: !!groupId,
    retry: false,
  })

/** Saves the budget, or removes it when the plan is null. */
export const useSaveBudget = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (plan: BudgetPlan | null) => {
      const response = await authFetch(`/api/groups/${groupId}/budget`, plan ? { method: "PUT", body: JSON.stringify(plan) } : { method: "DELETE" })
      if (!response.ok) throw await parseApiError(response)
      await queryClient.invalidateQueries({ queryKey: budgetKey(groupId) })
    },
  })
}
