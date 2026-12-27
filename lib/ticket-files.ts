import { deviceStore } from "@/lib/device-store"
import { storedUser } from "@/lib/supabase"

/** Everything of one person starts with this, so that it can all go when they sign out. */
export const ticketsPrefix = (userId: string) => `ticket:${userId}:`
const groupPrefix = (userId: string, groupId: string) => `${ticketsPrefix(userId)}${groupId}:`

export const ticketOnPhone = (userId: string, groupId: string, id: string) =>
  deviceStore.get<Blob[]>(groupPrefix(userId, groupId) + id).catch(() => undefined)

/** For groups that this person is not in any more. */
export const keepTicketsOf = async (userId: string, groupIds: string[]) => {
  const keys = await deviceStore.keys(ticketsPrefix(userId))
  await Promise.all(keys.filter((key) => !groupIds.some((id) => key.startsWith(groupPrefix(userId, id)))).map((key) => deviceStore.remove(key)))
}

/** Puts the pictures of all tickets on this phone, and removes those that are gone. */
export const keepTickets = async (userId: string, groupId: string, tickets: { id: string; pages: number; urls: string[] | null }[]) => {
  const prefix = groupPrefix(userId, groupId)
  const stored = await deviceStore.keys(prefix)
  await Promise.all(stored.filter((key) => !tickets.some((t) => prefix + t.id === key)).map((key) => deviceStore.remove(key)))
  for (const { id, pages, urls } of tickets) {
    if (stored.includes(prefix + id) || urls?.length !== pages) continue
    const files = await Promise.all(urls.map(async (url) => {
      const response = await fetch(url)
      if (!response.ok) throw new Error("A ticket did not load")
      return response.blob()
    }))
    // They can have signed out while it loaded.
    if (storedUser()?.id !== userId) return
    await deviceStore.set(prefix + id, files)
  }
}
