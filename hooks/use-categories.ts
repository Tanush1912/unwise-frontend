import { format } from "date-fns"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/auth-context"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import type { Category } from "@/lib/trends"

/** By the ID of the bill. */
export type Categories = Record<string, Category>

const categoriesKey = (groupId?: string) => ["group", groupId, "categories"]

const load = async (url: string, method = "GET") => {
  const response = await authFetch(url, { method })
  if (!response.ok) throw await parseApiError(response)
  return response.json()
}

/** What is known already. The names of the other bills stay where they are. */
export const useCategories = (groupId?: string) =>
  useQuery({ queryKey: categoriesKey(groupId), queryFn: () => load(`/api/groups/${groupId}/categories`) as Promise<Categories>, enabled: !!groupId, retry: 1 })

/** Lets the AI name what is still unknown, which only the charts need. */
export const useAllCategories = (groupId?: string) =>
  useQuery({ queryKey: [...categoriesKey(groupId), "all"], queryFn: () => load(`/api/groups/${groupId}/categories`, "POST") as Promise<Categories>, enabled: !!groupId, retry: 1 })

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
      const before = queryClient.getQueriesData<Categories>({ queryKey: key })
      queryClient.setQueriesData<Categories>({ queryKey: key }, (known) => ({ ...known, [expenseId]: category }))
      return before
    },
    onError: (_error, _category, before) => before?.forEach(([queryKey, known]) => queryClient.setQueryData(queryKey, known)),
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
  return useQuery({ queryKey: ["spending", user?.id], queryFn: () => load(`/api/spending?today=${format(new Date(), "yyyy-MM-dd")}`) as Promise<Spending>, enabled: !!user?.id })
}
