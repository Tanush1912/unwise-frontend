import { create } from "zustand"
import { authFetch, OfflineError, SAVES_WITHIN } from "@/lib/auth-fetch"
import { ApiError, parseApiError } from "@/lib/api-error"
import { deviceStore } from "@/lib/device-store"
import { ExpenseBody, fromBody, isSameBill, isSameMoney, mergeBills, SavedExpense, toBody, withArrived } from "@/lib/outbox-merge"

/** A change to a bill that the server does not have yet. There is at most one for each person and bill. */
export interface Waiting {
  /** The ID of the bill. A new one keeps it, so that sending it twice adds it once. */
  expenseId: string
  userId: string
  groupId: string
  kind: "add" | "edit" | "delete"
  /** New each time the person changes it, to notice that while an earlier version is on its way. */
  rev: string
  body?: ExpenseBody
  /** The bill as it was when this person changed it. */
  base?: SavedExpense
  /** Versions that were sent, maybe without an answer. The server can have any one of them. */
  tried?: ExpenseBody[]
  place?: string
  every?: string
  /** Made from a suggestion, which has to go once the bill is there. */
  isSuggestion?: boolean
  /** The person chose their own money once, which can have arrived without an answer. */
  hasChosenMine?: boolean
  /** The repeating bill whose next ones have to look like this too. */
  changesNext?: string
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

/** Something that the server has by now, although this window may not have loaded it yet. */
export type Arrived = Waiting & { at: number }

interface Outbox {
  items: Waiting[]
  arrived: Arrived[]
  isLoaded: boolean
}

const KEY = "outbox"
export const useOutbox = create<Outbox>(() => ({ items: [], arrived: [], isLoaded: false }))
/** Two people can share a phone, and both can change the same bill. */
const isFor = (item: Waiting, { expenseId, userId }: Pick<Waiting, "expenseId" | "userId">) => item.expenseId === expenseId && item.userId === userId
export const waitingFor = (expenseId?: string, userId?: string) => useOutbox.getState().items.find((item) => item.expenseId === expenseId && item.userId === userId)

const read = async () => {
  const saved = await deviceStore.get<Waiting[]>(KEY).catch(() => undefined)
  useOutbox.setState({ isLoaded: true, ...(saved && { items: saved }) })
}
// Another window of the app can change the list too.
const otherWindows = typeof window === "undefined" || !("BroadcastChannel" in window) ? undefined : new BroadcastChannel("unwise-outbox")
const noteArrived = (item: Arrived) =>
  useOutbox.setState(({ arrived }) => ({ arrived: [...arrived.filter((old) => !isFor(old, item)), item] }))
if (otherWindows) {
  otherWindows.onmessage = ({ data }: MessageEvent<{ arrived?: Arrived }>) => {
    // First, so that the bill never disappears in between.
    if (data.arrived) noteArrived(data.arrived)
    read()
  }
}

let loading: Promise<void> | undefined
/** Reads what was still waiting when the app was closed. */
export const loadOutbox = () => (loading ??= read())

const change = async (update: (items: Waiting[]) => Waiting[]) => {
  // What is stored counts, because this window may not know the newest list.
  const items = await deviceStore.update<Waiting[]>(KEY, (saved) => update(saved ?? []))
  useOutbox.setState({ isLoaded: true, items })
  otherWindows?.postMessage({})
}
/** Does nothing when the person has changed it again since. */
const replace = (item: Waiting, next: Waiting | null) =>
  change((items) => items.flatMap((old) => (old.rev !== item.rev ? [old] : next ? [next] : [])))

/** Adds a change, on top of an earlier one to the same bill. Fails when the phone cannot store it. */
export const wait = (item: Omit<Waiting, "rev">) => change((items) => {
  const earlier = items.find((old) => isFor(old, item))
  const others = items.filter((old) => old !== earlier)
  const next: Waiting = { ...item, rev: crypto.randomUUID() }
  if (!earlier) return [...others, next]
  next.tried = [...(earlier.tried ?? []), ...(item.tried ?? [])]
  if (item.kind === "delete" && earlier.kind === "add") {
    // Nobody else ever saw it, so there is nothing to delete.
    if (next.tried.length === 0) return others
    next.base = fromBody(next.tried.at(-1)!, item.expenseId)
    return [...others, next]
  }
  if (item.kind === "edit" && earlier.kind === "add") next.kind = "add"
  next.base = earlier.base
  // The form leaves out a date that it did not change, but the first change did.
  if (next.body && !next.body.date && earlier.body?.date) next.body = { ...next.body, date: earlier.body.date }
  next.place = item.place ?? earlier.place
  next.every = item.every ?? earlier.every
  next.changesNext = item.changesNext ?? earlier.changesNext
  next.isSuggestion = earlier.isSuggestion
  // The question about the money stays until it is answered. Changing the name is no answer.
  if (item.kind === "edit" && earlier.problem === "conflict") {
    const { problem, theirs, by, hasChosenMine } = earlier
    Object.assign(next, { problem, theirs, by, hasChosenMine })
  }
  return [...others, next]
})

export const forget = (item: Waiting) => replace(item, null)
/** For someone who signs out. */
export const forgetAll = (userId: string) => change((items) => items.filter((item) => item.userId !== userId))

/** Also changes the next bills once this one has arrived. False when it has arrived already. */
export const alsoChangeNext = async (expenseId: string, userId: string, recurringId: string) => {
  let isWaiting = false
  await change((items) => items.map((item) => {
    if (!isFor(item, { expenseId, userId })) return item
    isWaiting = true
    return { ...item, changesNext: recurringId }
  }))
  return isWaiting
}

const ANSWERS_WITHIN = 20_000
const send = async (url: string, method = "GET", body?: unknown, within = ANSWERS_WITHIN) => {
  const response = await authFetch(url, { method, within, ...(body !== undefined && { body: JSON.stringify(body) }) })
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
    const last = events.find((event: { action: string }) => event.action !== "set_aside")
    return names[last?.user_id]?.split(" ")[0] as string | undefined
  } catch {
    return undefined
  }
}

/** Bills that a form in this window is sending right now. After a reload nobody does, and the queue goes on with them. */
const inForm = new Set<string>()

/**
 * Sends a new bill that this phone has already stored, so that closing the app, a lost answer or half of one never
 * leaves a bill that nobody knows about. Whatever is not a clear answer is left to the queue, and then `saved` is null.
 */
export const sendNew = async (item: Omit<Waiting, "rev" | "kind" | "tried"> & { body: ExpenseBody }, onStored: () => void): Promise<{ saved: SavedExpense | null; refused: string[] }> => {
  inForm.add(item.expenseId)
  try {
    // Private windows can refuse storage. With a connection it can still be saved.
    await wait({ ...item, kind: "add", tried: [item.body] }).catch(() => {})
    const stored = waitingFor(item.expenseId, item.userId)
    if (stored) onStored()
    try {
      const saved = await send("/api/expenses", "POST", { ...item.body, id: item.expenseId }, SAVES_WITHIN) as SavedExpense
      // Under this ID the server can have an earlier version from this phone, whose answer was lost.
      const mine: Waiting = stored ?? { ...item, kind: "add", rev: "", tried: [toBody(saved)] }
      if (await settleAdd(mine, saved)) return { saved: null, refused: [] }
      const refused = await sendExtras(mine)
      if (stored) await forget(stored)
      return { saved, refused }
    } catch (error) {
      if (isTemporary(error) && stored) return { saved: null, refused: [] }
      if (stored) await forget(stored)
      throw error
    }
  } finally {
    inForm.delete(item.expenseId)
  }
}

const TRIES = 4
/** With a version that the person has seen and decided against, their own money replaces that one. */
const sendEdit = async (item: Waiting, theirs?: SavedExpense, refusedVersion?: SavedExpense): Promise<Waiting | null> => {
  const { expenseId, base, body, tried = [] } = item
  // A bill that only exists on this phone has no version to start from.
  let current: SavedExpense | null = theirs ?? (base!.updated_at ? base! : await find(expenseId))
  for (let i = 0; i < TRIES; i++) {
    if (!current) return { ...item, problem: "deleted", by: await whoChanged(expenseId) }
    const hasDecided = !!refusedVersion && isSameMoney(toBody(refusedVersion), toBody(current))
    const merged = current === base ? body! : mergeBills(withArrived(base!, tried, current), body!, current, hasDecided ? "mine" : undefined)
    if (!merged) return { ...item, problem: "conflict", theirs: current, by: await whoChanged(expenseId) }
    if (current !== base && isSameBill(merged, current)) return null
    try {
      await send(`/api/expenses/${expenseId}`, "PUT", { ...merged, version: current.updated_at })
      return null
    } catch (error) {
      // A guest who joined has another ID since. Merging with the newest version takes that over.
      const isOutdated = error instanceof ApiError && (error.status === 404 || error.code === "CONFLICT_007" || (error.status === 400 && current === base))
      if (!isOutdated) throw error
    }
    current = await find(expenseId)
  }
  throw new OfflineError()
}

/** The server has the new bill, but not always as it is here: an earlier version can have arrived. */
const settleAdd = async (item: Waiting, saved: SavedExpense): Promise<Waiting | null> => {
  if (isSameBill(item.body!, saved)) return null
  const tried = item.tried ?? []
  // One of these arrived, and `withArrived` finds out which part of the bill is from which. Only a
  // suggestion can have been accepted by someone else, and then nobody can tell who changed what.
  const first = item.isSuggestion ? tried.find((body) => isSameBill(body, saved)) : tried[0]
  if (!first) return { ...item, kind: "edit", tried: undefined, base: saved, theirs: saved, problem: "conflict", by: await whoChanged(item.expenseId) }
  return sendEdit({ ...item, kind: "edit", base: fromBody(first, item.expenseId) }, saved)
}

const isTemporary = (error: unknown) => !(error instanceof ApiError) || error.status >= 500 || [401, 408, 429].includes(error.status)

/** What goes with a bill once the server has it. Returns what the server refused. */
const sendExtras = async ({ expenseId, groupId, body, place, every, changesNext, isSuggestion }: Waiting) => {
  const steps: [unknown, () => Promise<unknown>, string][] = [
    // Sent again later, it must not replace what someone has written since.
    [place, () => send(`/api/expenses/${expenseId}/memory`, "PUT", { place, only_first: true }), "is saved, but without its place"],
    [every, () => send(`/api/expenses/${expenseId}/repeat`, "POST", { every, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone }), "is saved, but it does not repeat"],
    // Nothing is lost when this fails: the suggestion is only offered again.
    [isSuggestion, () => send(`/api/groups/${groupId}/suggestions/${expenseId}`, "DELETE").catch(() => {}), ""],
    [changesNext, () => send(`/api/recurring/${changesNext}`, "PUT", { expense_id: expenseId }), "is saved, but the next ones stay as they were"],
  ]
  const refused: string[] = []
  for (const [isNeeded, step, message] of steps) {
    if (!isNeeded) continue
    try {
      await step()
    } catch (error) {
      if (isTemporary(error)) throw error
      refused.push(`${body?.description ?? "Your bill"} ${message}`)
    }
  }
  return refused
}

/** Sends one change. Returns what is left to decide, or null when it is done. */
const sendItem = async (item: Waiting, refused: string[]): Promise<Waiting | null> => {
  let left: Waiting | null
  const before = item.tried ?? []
  if (item.kind === "add") {
    try {
      left = await settleAdd(item, await send("/api/expenses", "POST", { ...item.body, id: item.expenseId }))
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "CONFLICT_008") throw error
      return { ...item, kind: "edit", base: fromBody(item.body!, item.expenseId), problem: "deleted", by: await whoChanged(item.expenseId) }
    }
  } else if (item.kind === "edit") {
    left = await sendEdit(item)
  } else {
    const theirs = await find(item.expenseId)
    if (!theirs) return null
    const isUntouched = theirs.updated_at === item.base!.updated_at || before.some((body) => isSameBill(body, theirs))
    if (!isUntouched) return { ...item, problem: "changed", theirs, by: await whoChanged(item.expenseId) }
    await send(`/api/expenses/${item.expenseId}`, "DELETE")
    return null
  }
  if (!left) refused.push(...await sendExtras(item))
  return left
}

export interface Sent {
  /** How many changes arrived. */
  count: number
  /** Changes that a person has to decide about. */
  problems: Waiting[]
  /** What the server refused although the bill itself arrived. */
  refused: string[]
}

let isSending = false
/** Sends what is waiting, in order. */
export const sendOutbox = async (userId: string): Promise<Sent> => {
  const result: Sent = { count: 0, problems: [], refused: [] }
  await loadOutbox()
  if (isSending || !useOutbox.getState().items.some((item) => item.userId === userId && !item.problem)) return result
  isSending = true
  try {
    // Another window of the app could be sending the same changes.
    const run = async () => {
      await read()
      for (const { expenseId } of useOutbox.getState().items.filter((item) => item.userId === userId)) {
        // Read again each time, because the ones before it took a while.
        const item = waitingFor(expenseId, userId)
        if (!item || item.problem || inForm.has(expenseId)) continue
        try {
          // Noted first: if the answer gets lost, the change can be there all the same.
          const { body, tried = [] } = item
          if (body && !tried.some((sent) => JSON.stringify(sent) === JSON.stringify(body))) await replace(item, { ...item, tried: [...tried, body] })
          // Changed or deleted while that was written down, so this version must not go out.
          if (waitingFor(expenseId, userId)?.rev !== item.rev) continue
          const left = await sendItem(item, result.refused).catch((error): Waiting => {
            if (isTemporary(error)) throw error
            return { ...item, problem: "refused", error: (error as ApiError).message }
          })
          await read()
          const current = waitingFor(item.expenseId, userId)
          // Changed again while it was on its way: what is there now goes with the next try. It still
          // knows what it started from and what was sent, which is all that is needed to merge.
          if (current?.rev !== item.rev) continue
          // The answer about the next ones can come while the bill is on its way.
          if (!left && current.changesNext !== item.changesNext) result.refused.push(...await sendExtras({ ...current, place: undefined, every: undefined }))
          if (!left) {
            const arrived = { ...item, at: Date.now() }
            noteArrived(arrived)
            otherWindows?.postMessage({ arrived })
          }
          await replace(item, left && { ...left, changesNext: current.changesNext, ...(left.problem === "refused" && { tried: current.tried }) })
          if (left) result.problems.push(left)
          else result.count++
        } catch (error) {
          // One bill that the server chokes on must not hold up the others.
          if (error instanceof ApiError && error.status >= 500) continue
          // The rest goes with the next try.
          if (isTemporary(error)) return
          throw error
        }
      }
    }
    if (navigator.locks) await navigator.locks.request("unwise-outbox", { ifAvailable: true }, async (lock) => { if (lock) await run() })
    else await run()
  } finally {
    isSending = false
  }
  return result
}

/** Carries out what the person decided about a problem. Returns what is left to decide, and what the server refused. */
export const decide = async (item: Waiting, useMine: boolean): Promise<{ left: Waiting | null; refused: string[] }> => {
  const { expenseId } = item
  const done = async (left: Waiting | null = null, refused: string[] = []) => {
    await replace(item, left)
    return { left, refused }
  }
  const saveMine = async (theirs?: SavedExpense, refusedVersion?: SavedExpense) => {
    // Noted, because this can also arrive without an answer.
    const sent = { ...item, tried: [...(item.tried ?? []), item.body!], hasChosenMine: true }
    await replace(item, sent)
    try {
      const left = await sendEdit({ ...item, problem: undefined }, theirs, refusedVersion)
      return done(left && { ...left, tried: sent.tried, hasChosenMine: true }, left ? [] : await sendExtras(item))
    } catch (error) {
      if (isTemporary(error)) throw error
      return done({ ...sent, problem: "refused", error: (error as ApiError).message })
    }
  }

  if (item.problem === "conflict") {
    if (useMine) return saveMine(item.theirs, item.theirs)
    const theirs = toBody(item.theirs!)
    const current = await find(expenseId)
    const isMineThere = !!current && !!item.hasChosenMine && [item.body!, ...(item.tried ?? [])].some((sent) => isSameMoney(sent, toBody(current))) && !isSameMoney(theirs, toBody(current))
    try {
      // "Use mine" arrived after all, and now they chose otherwise.
      // Only the money goes back: the name can be newer.
      if (isMineThere) await send(`/api/expenses/${expenseId}`, "PUT", { ...theirs, description: current.description, date: undefined, receipt_image_url: current.receipt_image_url ?? null, version: current.updated_at })
      // Stays in the history, so that nothing anyone wrote is ever lost.
      else if (current) await send(`/api/expenses/${expenseId}/set-aside`, "POST", { ...item.body, version: item.theirs!.updated_at })
    } catch (error) {
      // Their version stands either way. The history can refuse mine, when someone on it has left.
      if (isTemporary(error) || isMineThere) throw error
    }
    return done()
  }
  if (item.problem === "deleted" && useMine) {
    // It can be back already, when the answer to an earlier try got lost.
    let restored = await find(expenseId)
    if (!restored) {
      await send(`/api/expenses/${expenseId}/restore`, "POST")
      restored = await find(expenseId)
    }
    // Merged like any other change: someone can have renamed it before it was deleted.
    if (restored) return saveMine(restored)
  }
  if (item.problem === "changed" && useMine) {
    await send(`/api/expenses/${expenseId}`, "DELETE").catch((error) => {
      // Somebody else has deleted it by now.
      if (!(error instanceof ApiError) || error.status !== 404) throw error
    })
  }
  return done()
}
