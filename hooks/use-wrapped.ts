import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/auth-context"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"

export interface WrappedFacts {
  bills: number
  from: string
  to: string
  currency: string
  /** Bills in several currencies were added up at today's rates. */
  is_estimate: boolean
  total: number
  people: number
  days: { date: string; amount: number }[]
  worst_day?: string
  payers: { user_id: string; bills: number }[]
  top_payer?: string
  biggest: {
    description: string
    date: string
    amount: number
    currency: string
    lines: { name?: string; user_id?: string; amount: number }[]
  }
  never_paid?: { user_id: string; bills: number }
}

/** With too few bills there is only their number. */
export type Wrapped = { offer?: "ask" | "ready"; bills: number } & Partial<WrappedFacts>

export const hasStory = (wrapped?: Wrapped): wrapped is WrappedFacts & Pick<Wrapped, "offer"> => !!wrapped?.biggest

export const wrappedQuery = (groupId: string, from = "", to = "") => ({
  // Under "group", so it refreshes whenever the group's expenses change.
  queryKey: ["group", groupId, "wrapped", from, to],
  queryFn: async () => {
    const response = await authFetch(`/api/groups/${groupId}/wrapped?${new URLSearchParams({ from, to })}`)
    if (!response.ok) throw await parseApiError(response)
    return await response.json() as Wrapped
  },
})

// Not worth an error message: without an answer there is simply nothing to offer.
export const useWrapped = (groupId?: string) => {
  const { user } = useAuth()
  return useQuery({ ...wrappedQuery(groupId ?? ""), enabled: !!groupId && !!user, retry: false })
}

export const useAnswerTrip = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (isOver: boolean) => {
      const response = await authFetch(`/api/groups/${groupId}/wrapped`, { method: "POST", body: JSON.stringify({ is_over: isOver }) })
      if (!response.ok) throw await parseApiError(response)
    },
    onMutate: (isOver) => {
      queryClient.setQueryData(wrappedQuery(groupId).queryKey, (old?: Wrapped) => old && { ...old, offer: isOver ? "ready" as const : undefined })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: wrappedQuery(groupId).queryKey }),
  })
}
