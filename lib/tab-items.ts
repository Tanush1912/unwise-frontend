import type { TabTile } from "@/hooks/use-tab"
import { splitAmount } from "@/lib/split"
import type { ReceiptItem } from "@/store/expense-store"

export interface BillLine {
  name: string
  price: number
}

/** How often it was ordered. A shared tile is one plate, however many people are on it. */
export const tileTotal = (tile: TabTile) => (tile.is_shared ? Math.min(1, peopleOn(tile)) : Object.values(tile.counts).reduce((sum, count) => sum + count, 0))
/** "Fries 2" is another plate of "Fries". */
export const dishOf = (tile: Pick<TabTile, "name">) => tile.name.replace(/ \d+$/, "").toLowerCase()
export const peopleOn = (tile: TabTile) => Object.values(tile.counts).filter((count) => count > 0).length

/**
 * Turns lines of the bill into items with people on them. A line is shared by how often each
 * person tapped its tile, which fits both "three beers for Asha, one for Ben" and "one plate of
 * nachos for four people". One line can also be several tiles, like "2 x Nachos" for two shared plates.
 */
export const tabItems = (lines: (BillLine & { tiles: TabTile[] })[], nameOf: (id: string) => string, everyone: string[]) => {
  const itemsOf = ({ name, price, tiles }: (typeof lines)[number]): Omit<ReceiptItem, "id">[] => {
    if (tiles.length > 1) {
      const prices = splitAmount(price, tiles.map(tileTotal))
      return tiles.flatMap((tile, i) => itemsOf({ name: `${name} (${i + 1})`, price: prices[i], tiles: [tile] }))
    }
    const [tile] = tiles
    const people = Object.entries(tile?.counts ?? {}).filter(([, count]) => count > 0).sort(([a], [b]) => a.localeCompare(b))
    // A discount belongs to everybody. Anything else unknown is for the group to decide.
    if (people.length === 0) return [{ name, price, assignedUsers: price < 0 ? everyone : [] }]
    if (people.every(([, count]) => count === people[0][1])) return [{ name, price, assignedUsers: people.map(([id]) => id) }]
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
