import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { tellApart } from "@/lib/names"
import { useAuth } from "@/contexts/auth-context"
import { BACKEND_URL } from "@/lib/api-client"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { Debt } from "@/lib/currency"
import { Couples } from "@/lib/couples"
import { SharedLink } from "@/lib/links"

export interface Suggestion {
  id: string
  suggested_by: string
  paid_by: string
  description: string
  amount: number
  currency: string
}

export interface SharedGroup {
  /** The group only lets people join with its link, so there are no bills or balances in here. */
  hides_bills?: boolean
  id: string
  name: string
  avatar_url?: string
  currency: string
  members: { id: string; name: string; avatar_url?: string; is_guest: boolean }[]
  debts: Debt[]
  bills: {
    id: string
    description: string
    amount: number
    currency: string
    date: string
    is_payment: boolean
    paid_by: string[]
    shares: Record<string, number>
    items?: { name: string; price: number; people: string[] }[]
    /** Positions of the items that a guest says they had. */
    claims?: Record<string, number[]>
    version: string
  }[]
  suggestions: Suggestion[]
  has_open_tab: boolean
  couples: Couples
}

const send = async <T,>(url: string, method = "GET", body?: unknown) => {
  const response = await authFetch(url, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })
  if (!response.ok) throw await parseApiError(response)
  return await response.json() as T
}

/** For pages that work without signing in. */
export const sendPublic = async <T,>(path: string, body?: unknown) => {
  const response = await fetch(`${(BACKEND_URL ?? "").replace(/\/$/, "")}/public${path}`, body === undefined ? undefined : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw await parseApiError(response)
  return await response.json() as T
}

export const useSharedGroup = (code: string, enabled = true) =>
  useQuery({ enabled, queryKey: ["shared-group", code], // Servers from before couples leave them out.
    queryFn: async () => {
      const group = await sendPublic<Omit<SharedGroup, "couples"> & Partial<Pick<SharedGroup, "couples">>>(`/groups/${code}`)
      return { couples: [], ...group, members: tellApart(group.members) }
    }, retry: 1 })

export const useSharedProfile = (code: string, enabled = true) =>
  useQuery({ enabled, queryKey: ["shared-profile", code], queryFn: () => sendPublic<{ name: string; avatar_url?: string }>(`/friends/${code}`), retry: 1 })

export const useSuggest = (code: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (suggestion: Omit<Suggestion, "id">) => sendPublic(`/groups/${code}/suggestions`, suggestion),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shared-group", code] }),
  })
}

export const useClaimItems = (code: string, expenseId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (claim: { user_id: string; items: number[]; version: string }) => sendPublic(`/groups/${code}/bills/${expenseId}/claim`, claim),
    // Also when it failed: the bill can have changed.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["shared-group", code] }),
  })
}

export interface ItemClaim {
  expense_id: string
  user_id: string
  description: string
  items: number[]
  version: string
  sent_at: string
}

/** What guests say they had, for a member to look at. The phone can have an old copy: `isFresh` is after asking again. */
export const useItemClaims = (groupId?: string) => {
  const queryClient = useQueryClient()
  const queryKey = ["group", groupId, "claims"]
  const query = useQuery({ queryKey, queryFn: () => send<ItemClaim[]>(`/api/groups/${groupId}/claims`), enabled: !!groupId, retry: false, refetchOnMount: "always" })
  const dismiss = useMutation({
    mutationFn: (claim: ItemClaim) => send(`/api/groups/${groupId}/claims/${claim.expense_id}/${claim.user_id}?sent=${encodeURIComponent(claim.sent_at)}`, "DELETE"),
    onMutate: (claim) => {
      queryClient.setQueryData(queryKey, (old?: ItemClaim[]) => old?.filter((c) => c.expense_id !== claim.expense_id || c.user_id !== claim.user_id))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })
  return { claims: query.data ?? [], isFresh: query.isFetchedAfterMount && !query.isFetching, isError: (query.isError && !query.isFetching) || query.isPaused, dismiss }
}

/** The code of a group, or of the signed in person when there is no group. */
export const useLinkCode = (groupId: string | undefined, enabled: boolean) => {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const url = groupId ? `/api/groups/${groupId}/link` : "/api/user/link"
  const queryKey = ["link-code", groupId ?? user?.id]
  const load = (reset: boolean) => send<{ code: string; hides_bills?: boolean }>(url, "POST", { reset })
  const query = useQuery({ queryKey, queryFn: () => load(false), enabled: enabled && !!user, staleTime: 0 })
  const reset = useMutation({ mutationFn: () => load(true), onSuccess: (link) => queryClient.setQueryData(queryKey, link) })
  const hideBills = useMutation({
    mutationFn: (hides_bills: boolean) => send(url, "PUT", { hides_bills }),
    onMutate: (hides_bills) => { queryClient.setQueryData<{ code: string }>(queryKey, (link) => link && { ...link, hides_bills }) },
    onError: () => queryClient.invalidateQueries({ queryKey }),
  })
  return { ...query, reset, hideBills }
}

/** Follows a link as the signed in person, and returns where to go next. */
export const useFollowLink = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ kind, code, guestId }: SharedLink & { guestId?: string }) => {
      if (kind === "f") {
        const friend = await send<{ name: string }>(`/api/links/friends/${code}`, "POST")
        return { path: "/friends", message: `You and ${friend.name} are now friends` }
      }
      const { group_id } = await send<{ group_id: string }>(`/api/links/groups/${code}/join`, "POST", { guest_id: guestId ?? "" })
      return { path: `/groups/${group_id}`, message: "You're in!" }
    },
    onSuccess: () => Promise.all(["groups", "group", "dashboard", "friends"].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  })
}

export const useSuggestions = (groupId: string) => {
  const queryClient = useQueryClient()
  const queryKey = ["group", groupId, "suggestions"]
  const query = useQuery({ queryKey, queryFn: () => send<Suggestion[]>(`/api/groups/${groupId}/suggestions`), retry: false })
  const dismiss = useMutation({
    mutationFn: (id: string) => send(`/api/groups/${groupId}/suggestions/${id}`, "DELETE"),
    onMutate: (id) => {
      queryClient.setQueryData(queryKey, (old?: Suggestion[]) => old?.filter((s) => s.id !== id))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })
  return { suggestions: query.data ?? [], dismiss }
}
