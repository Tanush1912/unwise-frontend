import type { TabTile } from "@/hooks/use-tab"
import { splitAmount } from "@/lib/split"
import type { ReceiptItem } from "@/store/expense-store"

export interface BillLine {
  name: string
  price: number
}

/** How often it was ordered. A shared plate is one plate, however many people are on it. */
export const tileTotal = (tile: TabTile) => {
  const counts = Object.values(tile.counts)
  return tile.is_shared ? Math.max(0, ...counts) : counts.reduce((sum, count) => sum + count, 0)
}
/** A shared tile with fewer plates than taps: the extra taps were only somebody tapping twice. */
export const upTo = (tile: TabTile, plates: number): TabTile => ({ ...tile, counts: Object.fromEntries(Object.entries(tile.counts).map(([id, count]) => [id, Math.min(count, plates)])) })
export const peopleOn = (tile: TabTile) => Object.values(tile.counts).filter((count) => count > 0).length

/**
 * Turns lines of the bill into items with people on them. A line is shared by how often each
 * person tapped its tile, which fits both "three beers for Asha, one for Ben" and "one plate of
 * nachos for four people". On a shared tile, the second plate is only for those who took a second time.
 */
export const tabItems = (lines: (BillLine & { tile?: TabTile })[], nameOf: (id: string) => string, everyone: string[]) => {
  const itemsOf = ({ name, price, tile }: (typeof lines)[number]): Omit<ReceiptItem, "id">[] => {
    const people = Object.entries(tile?.counts ?? {}).filter(([, count]) => count > 0).sort(([a], [b]) => a.localeCompare(b))
    // A discount belongs to everybody. Anything else unknown is for the group to decide.
    if (people.length === 0) return [{ name, price, assignedUsers: price < 0 ? everyone : [] }]
    if (people.every(([, count]) => count === people[0][1])) return [{ name, price, assignedUsers: people.map(([id]) => id) }]
    if (tile?.is_shared) {
      const plates = splitAmount(price, Array(tileTotal(tile)).fill(1))
      return plates.map((platePrice, i) => ({ name: `${name} ${i + 1}`, price: platePrice, assignedUsers: people.filter(([, count]) => count > i).map(([id]) => id) })).filter((item) => item.price !== 0)
    }
    // The app shares an item equally, so an uneven one becomes one item for each person.
    const prices = splitAmount(price, people.map(([, count]) => count))
    return people.map(([id, count], i) => ({ name: `${name} (${nameOf(id)} ×${count})`, price: prices[i], assignedUsers: [id] })).filter((item) => item.price !== 0)
  }
  const byLine = lines.map((line, i) => itemsOf(line).map((item, j) => ({ ...item, id: `item-${i}-${j}` })))
  return {
    items: byLine.flat(),
    /** The items that a line of the bill became. */
    idsOf: (line: number) => (byLine[line] ?? []).map((item) => item.id),
  }
}

const EMOJI: [RegExp, string][] = [
  [/beer|pint|lager|ale\b|kingfisher/i, "🍺"], [/wine|sangria/i, "🍷"], [/shot|tequila|vodka|whisk|rum|gin|feni|soju|sake/i, "🥃"], [/cocktail|mojito|margarita|liit/i, "🍹"],
  [/coffee|latte|espresso|cappuccino/i, "☕"], [/tea|chai/i, "🍵"], [/coconut/i, "🥥"], [/water/i, "💧"], [/coke|cola|soda|juice|drink|sprite/i, "🥤"],
  [/pizza/i, "🍕"], [/burger/i, "🍔"], [/fries|chips/i, "🍟"], [/nacho|taco/i, "🌮"], [/wing|chicken|tikka|kebab/i, "🍗"], [/prawn|shrimp|crab|lobster/i, "🦐"], [/fish/i, "🐟"], [/momo|dumpling|dim ?sum/i, "🥟"],
  [/noodle|ramen|pad thai/i, "🍜"], [/rice|biryani|curry|thali/i, "🍛"], [/salad/i, "🥗"], [/bread|naan|roti|dosa/i, "🫓"], [/ice ?cream|gelato/i, "🍨"], [/cake|dessert|brownie/i, "🍰"],
  [/hookah|shisha|sheesha|smoke|cig/i, "💨"], [/cab|taxi|uber|ola|auto\b/i, "🚕"], [/ticket|entry/i, "🎟️"], [/game|bowling|pool|dart/i, "🎯"],
]
export const emojiFor = (name: string, kind?: TabTile["kind"]) => EMOJI.find(([pattern]) => pattern.test(name))?.[1] ?? (kind === "drink" ? "🥤" : "🍽️")
