import { create } from "zustand"
import { authFetch, OfflineError } from "@/lib/auth-fetch"
import { ApiError, parseApiError } from "@/lib/api-error"
import { deviceStore } from "@/lib/device-store"
import { ExpenseBody, isSameBill, mergeBills, SavedExpense } from "@/lib/outbox-merge"

/** A change to a bill that the server does not have yet. There is at most one for each bill. */
export interface Waiting {
  /** The ID of the bill. A new one keeps it, so that sending it twice adds it once. */
  expenseId: string
  userId: string
  groupId: string
  kind: "add" | "edit" | "delete"
  at: number
  body?: ExpenseBody
  /** The bill as it was when this person changed it. */
  base?: SavedExpense
  place?: string
  every?: string
  /**
   * What a person has to decide: both changed the money, the bill was deleted, it was changed
   * after being deleted here, or the server refused it.
   */
  problem?: "conflict" | "deleted" | "changed" | "refused"
  theirs?: SavedExpense
  /** Who made the other change. */
  by?: string
  error?: string
}

interface Outbox {
  items: Waiting[]
  isLoaded: boolean
}

const KEY = "outbox"
export const useOutbox = create<Outbox>(() => ({ items: [], isLoaded: false }))

let loading: Promise<void> | undefined
/** Reads what was still waiting when the app was closed. */
export const loadOutbox = () => (loading ??= deviceStore.get<Waiting[]>(KEY).catch(() => undefined).then((saved) => {
  useOutbox.setState(({ items }) => ({ isLoaded: true, items: [...(saved ?? []).filter((old) => !items.some((item) => item.expenseId === old.expenseId)), ...items] }))
}))

const change = async (update: (items: Waiting[]) => Waiting[]) => {
  await loadOutbox()
  useOutbox.setState(({ items }) => ({ items: update(items) }))
  await deviceStore.set(KEY, useOutbox.getState().items)
}
const replace = (expenseId: string, item: Waiting | null) =>
  change((items) => (item ? items.map((old) => (old.expenseId === expenseId ? item : old)) : items.filter((old) => old.expenseId !== expenseId)))

/** Adds a change, on top of an earlier one to the same bill. Fails when the phone cannot store it. */
export const wait = (item: Omit<Waiting, "at">) => change((items) => {
  const earlier = items.find((old) => old.expenseId === item.expenseId)
  const others = items.filter((old) => old !== earlier)
  // Nobody else ever saw it, so there is nothing to delete.
  if (item.kind === "delete" && earlier?.kind === "add") return others
  const next: Waiting = { ...item, at: Date.now() }
  if (earlier) {
    if (item.kind === "edit") next.kind = earlier.kind === "add" ? "add" : "edit"
    next.base = earlier.base ?? item.base
    next.place = item.place ?? earlier.place
    next.every = item.every ?? earlier.every
  }
  return [...others, next]
})

export const forget = (expenseId: string) => replace(expenseId, null)

const send = async (url: string, method = "GET", body?: unknown) => {
  const response = await authFetch(url, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })
  if (!response.ok) throw await parseApiError(response)
  return response.json()
}
const find = async (id: string): Promise<SavedExpense | null> => {
  try {
    return await send(`/api/expenses/${id}`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}
/** Best effort: the name only makes the question clearer. */
const whoChanged = async (id: string) => {
  try {
    const { events, names } = await send(`/api/expenses/${id}/history`)
    return names[events[0]?.user_id]?.split(" ")[0] as string | undefined
  } catch {
    return undefined
  }
}

const TRIES = 4
const sendEdit = async (item: Waiting, money?: "mine"): Promise<Waiting | null> => {
  let theirs: SavedExpense | null = item.base!
  let body: ExpenseBody | null = item.body!
  for (let i = 0; i < TRIES; i++) {
    try {
      await send(`/api/expenses/${item.expenseId}`, "PUT", { ...body, version: theirs.updated_at })
      return null
    } catch (error) {
      if (!(error instanceof ApiError) || (error.status !== 404 && error.code !== "CONFLICT_007")) throw error
    }
    theirs = await find(item.expenseId)
    if (!theirs) return { ...item, problem: "deleted", by: await whoChanged(item.expenseId) }
    body = mergeBills(item.base!, item.body!, theirs, money)
    if (!body) return { ...item, problem: "conflict", theirs, by: await whoChanged(item.expenseId) }
    if (isSameBill(body, theirs)) return null
  }
  throw new OfflineError()
}

/** Sends one change. Returns what is left to decide, or null when it is done. */
const sendItem = async (item: Waiting): Promise<Waiting | null> => {
  if (item.kind === "add") {
    await send("/api/expenses", "POST", { ...item.body, id: item.expenseId })
    // The bill itself is safe by now, and both can still be done from its page.
    if (item.place) await send(`/api/expenses/${item.expenseId}/memory`, "PUT", { place: item.place, note: "" }).catch(() => {})
    if (item.every) await send(`/api/expenses/${item.expenseId}/repeat`, "POST", { every: item.every, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone }).catch(() => {})
    return null
  }
  if (item.kind === "edit") return sendEdit(item)
  const theirs = await find(item.expenseId)
  if (!theirs) return null
  if (theirs.updated_at !== item.base!.updated_at) return { ...item, problem: "changed", theirs, by: await whoChanged(item.expenseId) }
  await send(`/api/expenses/${item.expenseId}`, "DELETE")
  return null
}

const isTemporary = (error: unknown) => !(error instanceof ApiError) || error.status >= 500 || [401, 408, 429].includes(error.status)

let isSending = false
/** Sends what is waiting, in order. Returns how many changes arrived. */
export const sendOutbox = async (userId: string): Promise<number> => {
  await loadOutbox()
  if (isSending || !useOutbox.getState().items.some((item) => item.userId === userId && !item.problem)) return 0
  isSending = true
  let sent = 0
  try {
    // Another window of the app could be sending the same changes.
    const run = async () => {
      for (const item of useOutbox.getState().items) {
        if (item.userId !== userId || item.problem) continue
        let left: Waiting | null
        try {
          left = await sendItem(item)
        } catch (error) {
          if (isTemporary(error)) return
          left = { ...item, problem: "refused", error: (error as ApiError).message }
        }
        // Changed again while it was on its way: what is there now has to be sent too.
        const current = useOutbox.getState().items.find((other) => other.expenseId === item.expenseId)
        if (current !== item) {
          if (current && !left) await rebase(current)
          continue
        }
        await replace(item.expenseId, left)
        if (!left) sent++
      }
    }
    if (navigator.locks) await navigator.locks.request("unwise-outbox", { ifAvailable: true }, async (lock) => { if (lock) await run() })
    else await run()
  } finally {
    isSending = false
  }
  return sent
}

/** After the first version of a change arrived, the second one is an edit of that. */
const rebase = async (item: Waiting) => {
  const base = await find(item.expenseId)
  await replace(item.expenseId, base ? { ...item, kind: item.kind === "delete" ? "delete" : "edit", base } : { ...item, problem: "deleted" })
}

/** Carries out what the person decided about a problem. */
export const decide = async (item: Waiting, useMine: boolean) => {
  if (item.problem === "conflict") {
    if (useMine) return replace(item.expenseId, await sendEdit({ ...item, problem: undefined }, "mine"))
    // Stays in the history, so that nothing anyone wrote is ever lost.
    await send(`/api/expenses/${item.expenseId}/set-aside`, "POST", { ...item.body, version: item.theirs!.updated_at })
  } else if (item.problem === "deleted" && useMine) {
    await send(`/api/expenses/${item.expenseId}/restore`, "POST")
    const restored = await find(item.expenseId)
    if (restored) return replace(item.expenseId, await sendEdit({ ...item, problem: undefined, base: { ...item.base!, updated_at: restored.updated_at } }, "mine"))
  } else if (item.problem === "changed" && useMine) {
    await send(`/api/expenses/${item.expenseId}`, "DELETE")
  }
  return forget(item.expenseId)
}
