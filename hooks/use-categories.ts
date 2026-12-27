import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/auth-context"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import type { Category } from "@/lib/trends"

/** By the ID of the bill. */
export type Categories = Record<string, Category>

const categoriesKey = (groupId?: string) => ["group", groupId, "categories"]

const load = async (url: string) => {
  const response = await authFetch(url)
  if (!response.ok) throw await parseApiError(response)
  return response.json()
}

export const categoriesQuery = (groupId?: string) => ({
  queryKey: categoriesKey(groupId),
  queryFn: () => load(`/api/groups/${groupId}/categories`) as Promise<Categories>,
})
export const useCategories = (groupId?: string) => useQuery({ ...categoriesQuery(groupId), enabled: !!groupId, retry: 1 })

export const useChooseCategory = (groupId: string, expenseId: string) => {
  const queryClient = useQueryClient()
  const key = categoriesKey(groupId)
  return useMutation({
    mutationFn: async (category: Category) => {
      const response = await authFetch(`/api/expenses/${expenseId}/category`, { method: "PUT", body: JSON.stringify({ category }) })
      if (!response.ok) throw await parseApiError(response)
    },
    onMutate: async (category) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<Categories>(key)
      queryClient.setQueryData<Categories>(key, { ...before, [expenseId]: category })
      return before
    },
    onError: (_error, _category, before) => queryClient.setQueryData(key, before),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key })
      queryClient.invalidateQueries({ queryKey: ["spending"] })
    },
  })
}

export interface Spending {
  currency: string
  is_estimate: boolean
  bills: {
    id: string
    group_id: string
    description: string
    date: string
    category: Category
    repeats: boolean
    share: number
    paid: number
    with: string[]
  }[]
  people: { id: string; name: string; avatar_url?: string }[]
}

/** What this person spent in all groups in the last year. */
export const useSpending = () => {
  const { user } = useAuth()
  return useQuery({ queryKey: ["spending", user?.id], queryFn: () => load("/api/spending") as Promise<Spending>, enabled: !!user?.id })
}
