import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { photoCopies } from "@/lib/shrink-image"

export interface MemoryPhoto {
  id: string
  user_id: string
  url: string
  thumb_url: string
}

export interface Memory {
  place: string
  note: string
  photos: MemoryPhoto[]
}

/** By the ID of the bill. */
export type Memories = Record<string, Memory>

const memoriesKey = (groupId?: string) => ["group", groupId, "memories"]

const send = async (url: string, options: RequestInit) => {
  const response = await authFetch(url, options)
  if (!response.ok) throw await parseApiError(response)
}

export const memoriesQuery = (groupId?: string) => ({
  queryKey: memoriesKey(groupId),
  queryFn: async () => {
    const response = await authFetch(`/api/groups/${groupId}/memories`)
    if (!response.ok) throw await parseApiError(response)
    return await response.json() as Memories
  },
})

/** Links to the receipt photos, by the ID of the bill. They stop working after a day, and only the group gets them. */
export const useReceiptLinks = (groupId?: string, isNeeded = true) =>
  useQuery({
    queryKey: ["group", groupId, "receipts"],
    queryFn: async () => {
      const response = await authFetch(`/api/groups/${groupId}/receipts`)
      if (!response.ok) throw await parseApiError(response)
      return await response.json() as Record<string, string>
    },
    enabled: !!groupId && isNeeded,
    retry: false,
  })

/** What is stored about one of our own photos only names it. A picture from anywhere else opens as it is. */
export const receiptOf = (bill: { id: string; receiptImage?: string }, links?: Record<string, string>) =>
  links?.[bill.id] ?? (bill.receiptImage?.includes("/object/public/") ? undefined : bill.receiptImage)

export const useMemories = (groupId?: string) => useQuery({ ...memoriesQuery(groupId), enabled: !!groupId, retry: false })

/** With `only_first`, whatever someone has written there already stays. */
export const saveMemory = (expenseId: string, memory: { place?: string; note?: string; only_first?: boolean }) =>
  send(`/api/expenses/${expenseId}/memory`, { method: "PUT", body: JSON.stringify(memory) })

export const useSaveMemory = (groupId: string, expenseId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (memory: { place?: string; note?: string }) => saveMemory(expenseId, memory),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memoriesKey(groupId) }),
  })
}

export const useAddPhotos = (groupId: string, expenseId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    // One after the other, so that they keep the order in which they were picked.
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const { photo, small } = await photoCopies(file)
        const form = new FormData()
        form.append("photo", photo)
        form.append("small", small)
        await send(`/api/expenses/${expenseId}/photos`, { method: "POST", body: form })
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: memoriesKey(groupId) }),
  })
}

export const useDeletePhoto = (groupId: string, expenseId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (photoId: string) => send(`/api/expenses/${expenseId}/photos/${photoId}`, { method: "DELETE" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: memoriesKey(groupId) }),
  })
}
