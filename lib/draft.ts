import type { Every } from "@/hooks/use-recurring"
import type { ExpenseBody } from "@/lib/outbox-merge"
import type { Amounts, Split } from "@/lib/split"
import type { useExpenseStore } from "@/store/expense-store"

type Receipt = Partial<Parameters<ReturnType<typeof useExpenseStore.getState>["setReceipt"]>[0]>

/** A bill that someone was still typing. */
export interface Draft {
  /** The ID that the bill will get. If it was sent just before the page closed, sending it again changes nothing. */
  id: string
  description: string
  amount: string
  currency: string | null
  payer: string | Amounts | null
  split: Split | null
  date: string | null
  repeat?: Every | null
  /** What was sent for it without an answer yet. The server can have any of these. */
  tried?: ExpenseBody[]
  /** Set when it came from a scanned receipt. */
  receipt?: Receipt
}

/** Tomorrow nobody remembers it. */
const LASTS = 24 * 60 * 60 * 1000
const prefix = (userId: string) => `unwise-draft:${userId}:`

/** Kept on this phone only, one for each person and group. */
export const drafts = {
  get: (userId: string, groupId: string): Draft | null => {
    try {
      const saved = JSON.parse(localStorage.getItem(prefix(userId) + groupId) ?? "null") as { at: number; draft: Draft } | null
      return saved && Date.now() - saved.at < LASTS ? saved.draft : null
    } catch {
      return null
    }
  },
  set: (userId: string, groupId: string, draft: Draft | null) => {
    try {
      if (draft) localStorage.setItem(prefix(userId) + groupId, JSON.stringify({ at: Date.now(), draft }))
      else localStorage.removeItem(prefix(userId) + groupId)
    } catch {
      // Private windows can refuse storage. The form works without.
    }
  },
  forget: (userId: string) => {
    try {
      Object.keys(localStorage).filter((key) => key.startsWith(prefix(userId))).forEach((key) => localStorage.removeItem(key))
    } catch {
      // Then there is nothing to forget either.
    }
  },
}
