import type { Expense } from "@/hooks/use-groups"

const LAST_GROUP = "unwise-last-group"
const DAY = 24 * 60 * 60 * 1000
/** A trip is looked at every day or so. After this, any group is as likely as the last one. */
const GROUP_LASTS = 3 * DAY
/** One outing. The next day the bills are for everyone again. */
const PEOPLE_LAST = DAY / 2

export const rememberGroup = (groupId: string) => {
  try {
    localStorage.setItem(LAST_GROUP, `${groupId}|${Date.now()}`)
  } catch {
    // Private windows can refuse storage. The group is asked for instead.
  }
}

/** The group a new bill is most likely for. */
export const likelyGroup = (groupIds: string[]) => {
  if (groupIds.length === 1) return groupIds[0]
  try {
    const [id, at] = (localStorage.getItem(LAST_GROUP) ?? "").split("|")
    return groupIds.includes(id) && Date.now() - Number(at) < GROUP_LASTS ? id : undefined
  } catch {
    return undefined
  }
}

/** Who was on this person's last bill, when that was only some of the group and not long ago. */
export const lastPeople = (expenses: Expense[], userId: string | undefined, memberIds: string[], now = Date.now()) => {
  // Of two yen for four people, two of them pay nothing, but they were still picked.
  const isPicked = (e: Expense) => e.saved?.split_method === "EQUAL" || e.saved?.split_method === "SHARES" || e.saved?.split_method === "PERCENTAGE"
  const peopleOn = (e: Expense) => e.splits.filter((s) => s.amount > 0 || isPicked(e)).map((s) => s.userId)
  const last = expenses
    // Nobody picked the people on a bill that repeats by itself.
    .filter((e) => e.type === "expense" && !e.recurring_id && peopleOn(e).includes(userId ?? ""))
    .reduce<Expense | undefined>((a, b) => (a && Date.parse(a.created_at) >= Date.parse(b.created_at) ? a : b), undefined)
  if (!last || !(now - Date.parse(last.created_at) < PEOPLE_LAST)) return null
  const ids = peopleOn(last)
  // A bill for one person is a one-off, like a loan.
  return ids.length > 1 && ids.length < memberIds.length && ids.every((id) => memberIds.includes(id)) ? ids : null
}
