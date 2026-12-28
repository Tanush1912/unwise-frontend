import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/auth-context"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { keepTickets } from "@/lib/ticket-files"

export interface Ticket {
  id: string
  /** Who added it. */
  user_id: string
  title: string
  day: string | null
  pages: number
  /** Who can see it besides the one who added it. Null is everyone in the group. */
  people: string[] | null
  urls: string[] | null
}
export type TicketDetails = Pick<Ticket, "title" | "day" | "people">

const ticketsKey = (groupId?: string) => ["group", groupId, "tickets"]

const send = async (url: string, options: RequestInit) => {
  const response = await authFetch(url, options)
  if (!response.ok) throw await parseApiError(response)
}

export const ticketsQuery = (groupId: string | undefined, userId: string | undefined) => ({
  queryKey: ticketsKey(groupId),
  queryFn: async () => {
    const response = await authFetch(`/api/groups/${groupId}/tickets`)
    // Not in this group any more, so its tickets go from this phone.
    const isOut = response.status === 403 || response.status === 404
    if (!response.ok && !isOut) throw await parseApiError(response)
    const tickets = isOut ? [] : await response.json() as Ticket[]
    // Not waited for: the list is worth showing before the pictures are there.
    keepTickets(userId!, groupId!, tickets).catch((error) => console.warn("Could not keep the tickets on this phone:", error))
    return tickets
  },
})

export const useTickets = (groupId?: string) => {
  const { user } = useAuth()
  return useQuery({ ...ticketsQuery(groupId, user?.id), enabled: !!groupId && !!user, retry: false })
}

export const useSaveTicket = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, details, pages }: { id?: string; details: TicketDetails; pages: File[] }) => {
      if (id) return send(`/api/tickets/${id}`, { method: "PUT", body: JSON.stringify(details) })
      const form = new FormData()
      form.append("ticket", JSON.stringify(details))
      pages.forEach((page) => form.append("page", page))
      return send(`/api/groups/${groupId}/tickets`, { method: "POST", body: form })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ticketsKey(groupId) }),
  })
}

export const useDeleteTicket = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => send(`/api/tickets/${id}`, { method: "DELETE" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ticketsKey(groupId) }),
  })
}
