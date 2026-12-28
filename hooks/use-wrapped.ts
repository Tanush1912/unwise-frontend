import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/auth-context"
import { authFetch } from "@/lib/auth-fetch"
import { GroupType } from "@/components/group-type-picker"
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
  /** Whole months, like "2026-03", or years, when it is a long story. */
  days: { date: string; amount: number }[]
  /** Every bill with its time, when all of them are from one night. */
  night?: { time?: string; name: string; amount: number }[]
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
export type Wrapped = { offer?: "ask" | "ready"; offer_key?: string; group_type?: GroupType; bills: number } & Partial<WrappedFacts>

export const hasStory = (wrapped?: Wrapped): wrapped is WrappedFacts & Pick<Wrapped, "offer" | "offer_key"> => !!wrapped?.biggest

const query = (groupId: string, params: Record<string, string>) => ({
  // Under "group", so it refreshes whenever the group's expenses change.
  queryKey: ["group", groupId, "wrapped", params],
  queryFn: async () => {
    const response = await authFetch(`/api/groups/${groupId}/wrapped?${new URLSearchParams(params)}`)
    if (!response.ok) throw await parseApiError(response)
    return await response.json() as Wrapped
  },
})

/** The story of these dates, or of everything when they are empty. */
export const wrappedQuery = (groupId: string, from = "", to = "") => query(groupId, { from, to })
/** The story to offer right now: a trip that just ended, or one that someone showed to the group. */
const offerQuery = (groupId: string) => query(groupId, { offer: "1" })

// Not worth an error message: without an answer there is simply nothing to offer.
export const useWrapped = (groupId?: string) => {
  const { user } = useAuth()
  return useQuery({ ...offerQuery(groupId ?? ""), enabled: !!groupId && !!user, retry: false })
}

export const useAnswerTrip = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (isOver: boolean) => {
      const response = await authFetch(`/api/groups/${groupId}/wrapped`, { method: "POST", body: JSON.stringify({ is_over: isOver }) })
      if (!response.ok) throw await parseApiError(response)
    },
    onMutate: (isOver) => {
      queryClient.setQueryData(offerQuery(groupId).queryKey, (old?: Wrapped) => old && { ...old, offer: isOver ? "ready" as const : undefined })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: offerQuery(groupId).queryKey }),
  })
}

export const useShowStory = (groupId: string) =>
  useMutation({
    mutationFn: async (dates: { from: string; to: string }) => {
      const response = await authFetch(`/api/groups/${groupId}/wrapped/show`, { method: "POST", body: JSON.stringify(dates) })
      if (!response.ok) throw await parseApiError(response)
    },
  })
