import { dehydrate, DehydratedState, hydrate, QueryClient } from "@tanstack/react-query"
import { isGone } from "@/lib/api-error"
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
      // Shown at once, and asked for again: others can have changed anything since, and so can this person right
      // before closing the app.
      client.invalidateQueries({ refetchType: "none" })
    }
  } catch {
    // Private windows can refuse storage. Everything is loaded instead.
  }
}

/** Keeps the phone up to date with what the app shows. Returns how to stop. */
export const keepData = (client: QueryClient, userId: string) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  /** What the server said is gone, or not for this person any more. A lost connection after that changes nothing. */
  const gone = new Set<string>()
  const write = () => {
    clearTimeout(timer)
    timer = undefined
    const state = dehydrate(client, {
      shouldDehydrateMutation: () => false,
      // Also when asking again failed: what was known before is still worth having.
      shouldDehydrateQuery: ({ queryKey, queryHash, state }) => state.data !== undefined && !gone.has(queryHash) && KEPT.includes(String(queryKey[0])) && queryKey[2] !== "tab",
    })
    state.queries.forEach((query) => { query.state = { ...query.state, status: "success", error: null, fetchFailureReason: null, fetchStatus: "idle" } })
    deviceStore.set(keyOf(userId), { format: FORMAT, savedAt: Date.now(), state } satisfies Saved).catch(() => {})
  }
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated") return
    const { action, query } = event
    const isRefused = action.type === "error" && isGone(action.error)
    if (!isRefused && action.type !== "success") return
    if (isRefused) gone.add(query.queryHash)
    else gone.delete(query.queryHash)
    timer ??= setTimeout(write, WRITE_EVERY)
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
  try {
    // The next person on this phone must not send these taps, or start in this group.
    for (const key of ["unwise-unsent-taps", "unwise-last-group"]) localStorage.removeItem(key)
  } catch {
    // Without storage there is nothing to remove.
  }
  return Promise.all([deviceStore.remove(keyOf(userId)), deviceStore.removeAll(ticketsPrefix(userId))]).then(() => {}, () => {})
}
