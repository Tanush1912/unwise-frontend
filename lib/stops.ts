import type { Expense } from "@/hooks/use-groups"
import type { Memories } from "@/hooks/use-memories"

export interface Stop {
  name: string
  date: string
  photo?: string
}

const FEWEST = 3
const MOST = 6

/** Where a trip went, in order, for the owl to walk along. Empty when there is too little to show. */
export const stopsOf = (expenses: Expense[], memories: Memories, from: string, to: string): Stop[] => {
  const stops: Stop[] = []
  expenses
    .filter((e) => e.type === "expense" && e.date >= from && e.date <= to)
    .sort((a, b) => new Date(a.full_date).getTime() - new Date(b.full_date).getTime() || a.created_at.localeCompare(b.created_at))
    .forEach((expense) => {
      const memory = memories[expense.id]
      if (!memory || (!memory.place && memory.photos.length === 0)) return
      // The town after the comma is the same for half the trip.
      const name = memory.place.split(",")[0].trim() || expense.description
      const photo = memory.photos[0]?.thumb_url
      const last = stops.at(-1)
      if (last?.name === name) last.photo ??= photo
      else stops.push({ name, date: expense.date, photo })
    })
  if (stops.length < FEWEST) return []
  while (stops.length > MOST) {
    // Gives up stops without a photo first, but never where the trip began and ended.
    const plain = stops.findIndex((stop, i) => i > 0 && i < stops.length - 1 && !stop.photo)
    stops.splice(plain > 0 ? plain : Math.floor(stops.length / 2), 1)
  }
  return stops
}
