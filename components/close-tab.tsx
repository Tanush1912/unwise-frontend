"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Check, Loader2, Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Owl } from "@/components/owl"
import { ReceiptUpload } from "@/components/receipt-upload"
import { GroupDetails } from "@/hooks/use-groups"
import { matchTab, TabTile, useCloseTab } from "@/hooks/use-tab"
import { currencySymbol, formatMoney, formatSigned, MAX_AMOUNT, typedMoney, LONG_AMOUNT, hasFraction } from "@/lib/currency"
import { BillLine, dishOf, peopleOn, tabItems, tileTotal } from "@/lib/tab-items"
import { cn } from "@/lib/utils"
import { useExpenseStore } from "@/store/expense-store"

interface CloseTabProps {
  tabId: string
  tiles: TabTile[]
  version: number
  group: GroupDetails
  onBack: () => void
}

/** Turns a tab into an expense: from the printed bill, or from prices typed in by hand. */
export const CloseTab = ({ tabId, tiles: allTiles, version, group, onBack }: CloseTabProps) => {
  const router = useRouter()
  const { setReceipt, resetReceipt } = useExpenseStore()
  const [step, setStep] = useState<"start" | "matching" | "match" | "prices">("start")
  const [currency, setCurrency] = useState(group.currency)
  const [lines, setLines] = useState<BillLine[]>([])
  const [lineIds, setLineIds] = useState<string[]>([])
  /** Tile IDs for each line of the bill, by position. */
  const [tilesOf, setTilesOf] = useState<Record<number, string[]>>({})
  const [prices, setPrices] = useState<Record<string, string>>({})
  /** How many were ordered, when that is fewer than the taps: four people can share one plate. */
  const [ordered, setOrdered] = useState<Record<string, number>>({})
  const [isDiscarding, setIsDiscarding] = useState(false)
  const closeTab = useCloseTab(group.id)

  const tiles = allTiles.filter((tile) => tileTotal(tile) > 0)
  const everyone = group.members.filter((m) => tiles.some((t) => t.counts[m.id] > 0)).map((m) => m.id)
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name.split(" ")[0] ?? "Someone"

  const orderedOf = (tile: TabTile) => ordered[tile.id] ?? tileTotal(tile)
  const counter = (tile: TabTile) => (
    <div className="-ml-3 flex flex-wrap items-center">
      <button onClick={() => setOrdered({ ...ordered, [tile.id]: orderedOf(tile) - 1 })} disabled={orderedOf(tile) === 1} aria-label={`Fewer ${tile.name} ordered`} className="h-11 w-11 flex items-center justify-center disabled:opacity-25"><Minus className="h-4 w-4" strokeWidth={3} /></button>
      <span className="min-w-8 text-center font-black tabular-nums" aria-live="polite">×{orderedOf(tile)}</span>
      <button onClick={() => setOrdered({ ...ordered, [tile.id]: orderedOf(tile) + 1 })} disabled={orderedOf(tile) === tileTotal(tile)} aria-label={`More ${tile.name} ordered`} className="h-11 w-11 flex items-center justify-center disabled:opacity-25"><Plus className="h-4 w-4" strokeWidth={3} /></button>
      {parseFloat(prices[tile.id]) > 0 && <span className="ml-3 font-bold text-muted-foreground tabular-nums [overflow-wrap:anywhere]">{formatMoney(parseFloat(prices[tile.id]) * orderedOf(tile), currency)}</span>}
    </div>
  )

  const finish = (billLines: (BillLine & { tiles: TabTile[] })[], paidIn: string) => {
    const { items, idsOf } = tabItems(billLines, nameOf, everyone)
    const { adjustments } = useExpenseStore.getState()
    setReceipt({
      receiptItems: items,
      // A line can have become one item for each person.
      adjustments: adjustments.map((a) => ({ ...a, itemIds: a.itemIds && a.itemIds.flatMap((id) => idsOf(lineIds.indexOf(id))) })),
    })
    router.push(`/expenses/add?${new URLSearchParams({ groupId: group.id, tab: tabId, version: String(version), currency: paidIn })}`)
  }

  const handleScanned = async (billCurrency?: string) => {
    const { receiptItems } = useExpenseStore.getState()
    const items = receiptItems.map(({ name, price }) => ({ name, price }))
    setLines(items)
    setLineIds(receiptItems.map(({ id }) => id))
    if (billCurrency) setCurrency(billCurrency)
    setStep("matching")
    try {
      const matched = Object.entries(await matchTab(group.id, items)).map(([line, id]) => ({ line, tile: tiles.find((t) => t.id === id) }))
      // Equal plates are often printed on one line, like "2 x Nachos", and only one of them is matched then. Without
      // a number it stays at that one: the others are listed as missing, instead of paying for something unasked.
      setTilesOf(Object.fromEntries(matched.flatMap(({ line, tile }) => {
        if (!tile) return []
        const isOnlyLine = matched.filter((other) => other.tile && dishOf(other.tile) === dishOf(tile)).length === 1
        const printed = Number(/^\s*(\d{1,2})\s*[x×]?\s/i.exec(items[Number(line)].name)?.[1] ?? 1)
        const others = isOnlyLine ? tiles.filter((t) => t.id !== tile.id && dishOf(t) === dishOf(tile)) : []
        return [[line, [tile, ...others].slice(0, Math.max(1, printed)).map((t) => t.id)]]
      })))
    } catch {
      // Every line can still be matched by hand.
      setTilesOf({})
      toast.error("Could not match the bill by itself. Tap the right one for each line.")
    }
    setStep("match")
  }

  const header = (title: string, back: () => void) => (
    <header className="sticky top-0 z-20 bg-white border-b-4 border-black pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-2xl h-16 px-2 flex items-center gap-1">
        <button onClick={back} aria-label="Back" className="h-11 w-11 flex items-center justify-center"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="text-xl font-black">{title}</h1>
      </div>
    </header>
  )
  const bar = (content: React.ReactNode) => (
    <div className="fixed inset-x-0 bottom-0 z-20 bg-white border-t-4 border-black px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
      <div className="mx-auto max-w-2xl">{content}</div>
    </div>
  )

  if (step === "matching") {
    return (
      <main className="min-h-[100svh] bg-[#FFD60A] flex flex-col items-center justify-center gap-6">
        <Owl isBlack isFull mood="watching" look={{ x: 0, y: -0.8 }} className="h-48 w-[174px]" />
        <p className="text-2xl font-black italic uppercase tracking-tighter">Reading the bill</p>
      </main>
    )
  }

  if (step === "match") {
    const leftover = tiles.filter((tile) => !Object.values(tilesOf).flat().includes(tile.id))
    const goBack = () => {
      resetReceipt()
      setStep("start")
    }
    return (
      <main className="min-h-[100svh] bg-white pb-36">
        {header("Does this match?", goBack)}
        <div className="mx-auto max-w-2xl p-4 space-y-4">
          {leftover.length > 0 && (
            <p className="rounded-2xl border-2 border-black bg-[#FFF6CC] px-4 py-3 font-bold">
              Not on the bill yet: {leftover.map((tile) => `${tile.emoji} ${tile.name} ×${tileTotal(tile)}`).join(", ")}
            </p>
          )}
          {lines.map((line, i) => {
            const picked = tilesOf[i] ?? []
            const isMatched = picked.length > 0
            return (
              <section key={i} aria-label={line.name} className={cn("rounded-2xl border-2 p-4", isMatched ? "border-black" : "border-dashed border-black/50")}>
                <div className="flex items-start justify-between gap-4 text-lg font-black">
                  <span className="min-w-0 break-words">{line.name}</span>
                  <span className="shrink-0">{formatSigned(line.price, currency)}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {tiles.map((tile) => {
                    const isPicked = picked.includes(tile.id)
                    return (
                      <button
                        key={tile.id}
                        aria-pressed={isPicked}
                        onClick={() => setTilesOf({ ...tilesOf, [i]: isPicked ? picked.filter((id) => id !== tile.id) : [...picked, tile.id] })}
                        className={cn("h-11 max-w-full rounded-xl border-2 border-black px-3 font-bold flex items-center gap-1.5 active:scale-95 transition-transform", isPicked && "bg-black text-white")}
                      >
                        <span>{tile.emoji}</span>
                        <span className="truncate">{tile.name}</span>
                        <span className={cn("tabular-nums", isPicked ? "text-white/60" : "text-black/50")}>×{tileTotal(tile)}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
        {bar(
          <Button
            onClick={() => finish(lines.map((line, i) => ({ ...line, tiles: tiles.filter((tile) => tilesOf[i]?.includes(tile.id)) })), currency)}
            className="w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold"
          >
            <Check className="h-5 w-5" strokeWidth={3} /> Looks right
          </Button>
        )}
      </main>
    )
  }

  if (step === "prices") {
    const priced = tiles.map((tile) => ({ tile, price: Math.round((parseFloat(prices[tile.id]) || 0) * orderedOf(tile) * 100) / 100 }))
    const total = Math.round(priced.reduce((sum, { price }) => sum + price, 0) * 100) / 100
    return (
      <main className="min-h-[100svh] bg-white pb-36">
        {header("What did one cost?", () => setStep("start"))}
        <ul className="mx-auto max-w-2xl divide-y-2 divide-black border-b-2 border-black">
          {tiles.map((tile) => (
            <li key={tile.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <span className="text-3xl">{tile.emoji}</span>
              <div className="flex-1 min-w-0 basis-28">
                <p className="text-lg leading-tight font-black line-clamp-2 [overflow-wrap:anywhere]">{tile.name}</p>
                {tileTotal(tile) === 1 ? <p className="text-sm font-bold text-muted-foreground">×1{peopleOn(tile) > 1 && `, shared by ${peopleOn(tile)}`}</p> : counter(tile)}
                {orderedOf(tile) < tileTotal(tile) && <p className="text-sm font-bold text-muted-foreground">shared by {peopleOn(tile)}</p>}
              </div>
              <label className="ml-auto flex items-center gap-2">
                <span className="font-black">{currencySymbol(currency)}</span>
                <Input
                  id={`price-${tile.id}`}
                  type="text"
                  inputMode="decimal"
                  value={prices[tile.id] ?? ""}
                  onChange={(e) => setPrices({ ...prices, [tile.id]: typedMoney(e.target.value, prices[tile.id] ?? "") })}
                  placeholder="0"
                  aria-label={`Price of one ${tile.name}`}
                  className={cn("h-12 rounded-xl border-2 border-black text-right text-lg md:text-lg font-black", (prices[tile.id]?.length ?? 0) > LONG_AMOUNT - 1 ? "w-52" : "w-28")}
                />
              </label>
            </li>
          ))}
        </ul>
        {bar(
          <Button
            disabled={total <= 0 || total > MAX_AMOUNT}
            onClick={() => {
              // Left empty, it would be missing from the bill without a word. Free things get a 0.
              const forgotten = tiles.find((tile) => !prices[tile.id])
              if (forgotten) {
                toast.error(`What did one ${forgotten.name} cost?`)
                document.getElementById(`price-${forgotten.id}`)?.focus()
                return
              }
              const broken = tiles.find((tile) => hasFraction(parseFloat(prices[tile.id]), currency))
              if (broken) {
                toast.error(`There is nothing smaller than ${formatMoney(1, currency)}. Use a whole amount.`)
                document.getElementById(`price-${broken.id}`)?.focus()
                return
              }
              setReceipt({ receiptImageUrl: null, totalAmount: total, tax: 0, cgst: 0, sgst: 0, serviceCharge: 0, adjustments: [], place: "", isSaved: false })
              finish(priced.filter(({ price }) => price > 0).map(({ tile, price }) => ({ name: tile.name, price, tiles: [tile] })), currency)
            }}
            className="w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold"
          >
            Split {formatMoney(total, currency)}
          </Button>
        )}
      </main>
    )
  }

  return (
    <main className="min-h-[100svh] bg-white pb-10">
      {header("Close the tab", onBack)}
      <div className="mx-auto max-w-2xl p-4 space-y-3">
        {tiles.length > 0 && (
          <>
            <ReceiptUpload onUploaded={handleScanned} />
            <button onClick={() => setStep("prices")} className="w-full h-14 rounded-xl border-2 border-black font-bold active:scale-[0.98] transition-transform">No bill? Type the prices</button>
          </>
        )}
        <button onClick={() => setIsDiscarding(true)} className="w-full h-12 font-bold text-red-600">Throw this tab away</button>
      </div>

      <AlertDialog open={isDiscarding} onOpenChange={setIsDiscarding}>
        <AlertDialogContent className="border-2 border-black">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black">Throw this tab away?</AlertDialogTitle>
            <AlertDialogDescription className="text-base font-medium">Nothing on it will be split, and it closes for everyone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-black h-12">Keep it</AlertDialogCancel>
            <Button
              disabled={closeTab.isPending}
              onClick={() => closeTab.mutate(tabId, { onSuccess: () => router.replace(`/groups/${group.id}`), onError: (error) => toast.error(error.message) })}
              className="h-12 bg-red-600 hover:bg-red-700 font-semibold"
            >
              {closeTab.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Throw away
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  )
}
