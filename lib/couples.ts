import { Debt } from "@/lib/currency"

/** Pairs of members who settle together. */
export type Couples = string[][]

export const partnerOf = (couples: Couples, id: string) => couples.find((pair) => pair.includes(id))?.find((other) => other !== id)

/** The one of a couple who appears in debts: the viewer if possible, or always the same one. */
export const standIn = (couples: Couples, id: string, viewerId?: string) => {
  const partner = partnerOf(couples, id)
  if (!partner || id === viewerId) return id
  return partner === viewerId || partner < id ? partner : id
}

/** For debts that were worked out without knowing who is looking. */
export const forViewer = (debts: Debt[], couples: Couples, viewerId?: string): Debt[] =>
  debts.map((debt) => ({
    ...debt,
    from_user: { ...debt.from_user, id: standIn(couples, debt.from_user.id, viewerId) },
    to_user: { ...debt.to_user, id: standIn(couples, debt.to_user.id, viewerId) },
  }))
