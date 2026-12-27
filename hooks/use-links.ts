import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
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
    queryFn: async () => ({ couples: [], ...await sendPublic<Omit<SharedGroup, "couples"> & Partial<Pick<SharedGroup, "couples">>>(`/groups/${code}`) }), retry: 1 })

export const useSharedProfile = (code: string, enabled = true) =>
  useQuery({ enabled, queryKey: ["shared-profile", code], queryFn: () => sendPublic<{ name: string; avatar_url?: string }>(`/friends/${code}`), retry: 1 })

export const useSuggest = (code: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (suggestion: Omit<Suggestion, "id">) => sendPublic(`/groups/${code}/suggestions`, suggestion),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shared-group", code] }),
  })
}

/** The code of a group, or of the signed in person when there is no group. */
export const useLinkCode = (groupId: string | undefined, enabled: boolean) => {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const url = groupId ? `/api/groups/${groupId}/link` : "/api/user/link"
  const queryKey = ["link-code", groupId ?? user?.id]
  const load = async (reset: boolean) => (await send<{ code: string }>(url, "POST", { reset })).code
  const query = useQuery({ queryKey, queryFn: () => load(false), enabled: enabled && !!user, staleTime: 0 })
  const reset = useMutation({ mutationFn: () => load(true), onSuccess: (code) => queryClient.setQueryData(queryKey, code) })
  return { ...query, reset }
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
