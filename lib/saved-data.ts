import { dehydrate, DehydratedState, hydrate, QueryClient } from "@tanstack/react-query"
import { lastChange } from "@/lib/last-change"
import { deviceStore } from "@/lib/device-store"
import { drafts } from "@/lib/draft"
import { ticketsPrefix } from "@/lib/ticket-files"

/** Goes up when the shape of the data changes, so that an update never reads old data wrongly. */
const FORMAT = 2
const KEEP_FOR = 30 * 24 * 60 * 60 * 1000
const WRITE_EVERY = 1500
/** What is worth having without a connection. */
const KEPT = ["dashboard", "groups", "group", "friends", "expense", "comments", "spending"]

interface Saved {
  format: number
  savedAt: number
  state: DehydratedState
}

// Two people can share a phone.
const keyOf = (userId: string) => `data:${userId}`

/** Fills the app with what this phone knew the last time. */
export const restoreData = async (client: QueryClient, userId: string) => {
  try {
    const saved = await deviceStore.get<Saved>(keyOf(userId))
    if (saved?.format === FORMAT && Date.now() - saved.savedAt < KEEP_FOR) {
      hydrate(client, saved.state)
      // Saving something and closing the app right away leaves what was stored a moment before. It is still shown,
      // but asked for again.
      // A version of the app from before this was noted can have changed anything until now.
      if (!lastChange.get()) lastChange.set()
      const changed = lastChange.get()
      client.invalidateQueries({ predicate: (query) => query.state.dataUpdatedAt <= changed, refetchType: "none" })
    }
  } catch {
    // Private windows can refuse storage. Everything is loaded instead.
  }
}

/** Keeps the phone up to date with what the app shows. Returns how to stop. */
export const keepData = (client: QueryClient, userId: string) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => {
    clearTimeout(timer)
    timer = undefined
    const state = dehydrate(client, {
      shouldDehydrateMutation: () => false,
      shouldDehydrateQuery: ({ queryKey, state }) => state.status === "success" && KEPT.includes(String(queryKey[0])) && queryKey[2] !== "tab",
    })
    deviceStore.set(keyOf(userId), { format: FORMAT, savedAt: Date.now(), state } satisfies Saved).catch(() => {})
  }
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "success") timer ??= setTimeout(write, WRITE_EVERY)
  })
  // The phone can end the app at any time once it is in the background.
  const flush = () => { if (document.visibilityState === "hidden" && timer) write() }
  document.addEventListener("visibilitychange", flush)
  return () => {
    clearTimeout(timer)
    unsubscribe()
    document.removeEventListener("visibilitychange", flush)
  }
}

/** Tickets of someone who signed out in a window that did not know about tickets yet. */
export const forgetOtherTickets = (userId?: string) =>
  deviceStore.keys(ticketsPrefix("").slice(0, -1))
    .then((keys) => Promise.all(keys.filter((key) => !userId || !key.startsWith(ticketsPrefix(userId))).map((key) => deviceStore.remove(key))))
    .then(() => {}, () => {})

export const forgetData = (userId: string) => {
  drafts.forget(userId)
  return Promise.all([deviceStore.remove(keyOf(userId)), deviceStore.removeAll(ticketsPrefix(userId))]).then(() => {}, () => {})
}
