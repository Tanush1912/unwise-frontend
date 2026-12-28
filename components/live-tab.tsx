"use client"

import { ReactNode, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Loader2, Minus, Plus, Users } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DashboardLoading } from "@/components/dashboard-loading"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import { Owl, OwlMood } from "@/components/owl"
import { TabSource, TabTile, useLiveTab } from "@/hooks/use-tab"
import { dishOf, emojiFor, tileTotal } from "@/lib/tab-items"
import { cn } from "@/lib/utils"
import { initialsOf } from "@/lib/names"

const EVERYONE = "everyone"
const MOST_LETTERS = 30
const SECTIONS = [
  { kind: "food", title: "Food", example: "Nachos" },
  { kind: "drink", title: "Drinks", example: "Lime soda" },
] as const
/** After this many things, the owl has had enough too. */
const DIZZY_AT = 25

interface TileProps {
  tile: TabTile
  /** Who the next tap is for. */
  people: string[]
  onChange: (by: 1 | -1) => void
}

const Tile = ({ tile, people, onChange }: TileProps) => {
  const isStill = useReducedMotion()
  const [bursts, setBursts] = useState<number[]>([])
  const canTakeBack = people.some((id) => tile.counts[id] > 0)
  const total = tileTotal(tile)

  return (
    <div className="relative">
      <motion.button
        whileTap={isStill ? undefined : { scale: 0.94 }}
        transition={{ type: "spring", stiffness: 600, damping: 20 }}
        onClick={() => {
          setBursts((list) => [...list.slice(-6), Date.now() + Math.random()])
          onChange(1)
        }}
        aria-label={`Add ${tile.name}, ${total} so far`}
        className="w-full h-[132px] rounded-2xl border-[3px] border-black bg-white p-2.5 text-left shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] flex flex-col touch-manipulation select-none"
      >
        <span className="text-[2.125rem] leading-none">{tile.emoji}</span>
        <span className="mt-1.5 w-full font-black text-[15px] leading-tight [overflow-wrap:anywhere]"><span className={tile.is_shared ? "line-clamp-1" : "line-clamp-2"}>{tile.name}</span>{tile.is_shared && <span className="block text-xs font-bold text-black/60">to share</span>}</span>
      </motion.button>
      <motion.span
        key={total}
        initial={isStill ? false : { scale: 1.5 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 16 }}
        className={cn("absolute bottom-2 left-3 leading-none font-black tabular-nums tracking-tighter pointer-events-none", total > 99 ? "text-xl" : "text-3xl", total === 0 && "opacity-20")}
      >
        {total}
      </motion.span>
      {!isStill && bursts.map((id) => (
        <motion.span
          key={id}
          className="absolute left-1/2 top-8 z-10 -ml-5 text-4xl pointer-events-none"
          initial={{ opacity: 1, y: 0, scale: 0.8 }}
          animate={{ opacity: 0, y: -90, scale: 1.3, rotate: (id % 1) * 50 - 25 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          onAnimationComplete={() => setBursts((list) => list.filter((other) => other !== id))}
        >
          {tile.emoji}
        </motion.span>
      ))}
      {canTakeBack && (
        <button onClick={() => onChange(-1)} aria-label={`Take back one ${tile.name}`} className="absolute bottom-0 right-0 h-12 w-12 flex items-center justify-center group">
          <span className="h-8 w-8 rounded-full border-2 border-black bg-white flex items-center justify-center group-active:bg-gray-200"><Minus className="h-4 w-4" strokeWidth={3} /></span>
        </button>
      )}
    </div>
  )
}

interface LiveTabProps {
  source: TabSource
  title: string
  meId: string
  /** Buttons at the top right. */
  actions?: ReactNode
  /** What a member can do at the bottom. */
  footer?: (tiles: TabTile[], version: number, isSending: boolean) => ReactNode
  /** Shown when nobody has a tab open. */
  closed: ReactNode
}

export const LiveTab = ({ source, title, meId, actions, footer, closed }: LiveTabProps) => {
  const { tab, tiles, isWaiting, isSending, isPending, error, change, addTile, refetch } = useLiveTab(source)
  const [who, setWho] = useState(meId)
  const [adding, setAdding] = useState<(typeof SECTIONS)[number] | null>(null)
  const [newName, setNewName] = useState("")
  /** Tapped for everyone, which can mean two things. */
  const [asking, setAsking] = useState<TabTile | null>(null)

  const orderRef = useRef<{ key: string; id: string } | null>(null)
  // Closed without an answer, the next one is another order.
  useEffect(() => { if (!asking && !adding) orderRef.current = null }, [asking, adding])

  const latest = tab?.latest[0]
  const seenRef = useRef<string>(undefined)
  const [isCheering, setIsCheering] = useState(false)
  useEffect(() => {
    if (!latest) return
    const isNew = seenRef.current !== undefined && seenRef.current !== latest.id
    seenRef.current = latest.id
    if (!isNew) return
    setIsCheering(true)
    const timer = setTimeout(() => setIsCheering(false), 2200)
    return () => clearTimeout(timer)
  }, [latest?.id])

  if (error && !tab) {
    return (
      <main className="min-h-[100svh] flex flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="text-xl font-black">{error.message}</p>
        <Button onClick={() => refetch()} className="h-12">Try again</Button>
      </main>
    )
  }
  if (isPending) return <DashboardLoading />
  if (!tab) return closed

  const nameOf = (id: string) => (id === meId ? "You" : tab.people.find((p) => p.id === id)?.name.split(" ")[0] ?? "Someone")
  const people = who === EVERYONE ? tab.people.map((p) => p.id) : [who]
  const order = (tile: Pick<TabTile, "name" | "emoji" | "kind" | "is_shared">, onDone: () => void, who = people) => {
    // The same ID when the same thing is tried again, because the first try can have arrived.
    const key = JSON.stringify([dishOf(tile), tile.is_shared, who])
    if (orderRef.current?.key !== key) orderRef.current = { key, id: crypto.randomUUID() }
    // Whoever adds something is having it.
    addTile.mutate({ ...tile, id: orderRef.current.id, user_ids: who }, {
      onSuccess: () => {
        orderRef.current = null
        onDone()
      },
    })
  }
  /** Everybody on the plate that is asked about, when it is about another one. */
  const sharers = asking?.is_shared ? tab.people.map((p) => p.id).filter((id) => asking.counts[id] > 0) : people
  const orderToShare = (tile: TabTile) => {
    const name = tile.name.replace(/ \d+$/, "")
    const plates = tiles.filter((t) => t.is_shared && dishOf(t) === dishOf(tile)).length
    order({ name: plates > 0 ? `${name.slice(0, MOST_LETTERS - 3)} ${plates + 1}` : name, emoji: tile.emoji, kind: tile.kind, is_shared: true }, () => setAsking(null), sharers)
  }
  const tapped = (tile: TabTile, by: 1 | -1) => {
    if (by === -1) return change(tile.id, people.filter((id) => tile.counts[id] > 0), -1)
    if (!tile.is_shared) return people.length > 1 ? setAsking(tile) : change(tile.id, people, 1)
    // Joining the plate. Whoever is on it already can only mean another one.
    const joining = people.filter((id) => !tile.counts[id])
    if (joining.length > 0) change(tile.id, joining, 1)
    else setAsking(tile)
  }
  const submitNew = (isShared: boolean) => {
    const name = newName.trim()
    if (!name || !adding || addTile.isPending) return
    order({ name, emoji: emojiFor(name, adding.kind), kind: adding.kind, is_shared: isShared }, () => {
      setNewName("")
      setAdding(null)
    })
  }
  const total = tiles.reduce((sum, tile) => sum + tileTotal(tile), 0)
  const latestTile = tiles.find((t) => t.id === latest?.tile_id)
  const mood: OwlMood = isCheering ? "dancing" : total >= DIZZY_AT ? "dizzy" : "idle"
  const scores = tab.people
    .map((person) => ({ person, had: tiles.filter((t) => t.counts[person.id] > 0) }))
    .filter(({ had }) => had.length > 0)
    .sort((a, b) => Number(b.person.id === meId) - Number(a.person.id === meId))

  return (
    <main className="min-h-[100svh] bg-[#FFD60A] pb-40">
      <header className="bg-black text-white px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-5">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 flex items-center gap-2.5 text-lg font-bold">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500 animate-pulse motion-reduce:animate-none" />
              <span className="truncate">{title}</span>
            </p>
            <div className="shrink-0 -mr-3 flex">{actions}</div>
          </div>
          <div className="mt-2 flex items-end gap-10">
            <Owl isFull mood={mood} look={{ x: 0, y: 0 }} className="h-28 w-[101px]" />
            <div className="min-w-0 pb-2">
              <p className="text-6xl font-black tracking-tighter leading-none tabular-nums">{total}</p>
              <p className="mt-1 h-6 truncate font-bold text-white/70" aria-live="polite">
                {isWaiting ? "No signal, but saved" : latest && latestTile ? `${nameOf(latest.user_id)}: ${latestTile.name} ${latestTile.emoji}` : "Tap what you order"}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-20 bg-[#FFD60A] border-b-4 border-black">
        <div className="mx-auto max-w-2xl flex gap-1 overflow-x-auto px-3 py-3 [scrollbar-width:none]" role="radiogroup" aria-label="Who is it for?">
          {[...tab.people].sort((a, b) => Number(b.id === meId) - Number(a.id === meId)).map((person) => (
            <button key={person.id} role="radio" aria-checked={who === person.id} onClick={() => setWho(person.id)} className="w-[68px] shrink-0 flex flex-col items-center gap-1">
              <Avatar className={cn("h-12 w-12 border-2 border-black transition-transform", who === person.id ? "ring-4 ring-black scale-105" : "opacity-60")}>
                <AvatarImage src={person.avatar_url} className="object-cover" />
                <AvatarFallback className="bg-white font-black">{initialsOf(person.name, 1)}</AvatarFallback>
              </Avatar>
              <span className="w-full truncate text-center text-xs font-bold">{nameOf(person.id)}</span>
            </button>
          ))}
          {tab.people.length > 1 && (
            <button role="radio" aria-checked={who === EVERYONE} onClick={() => setWho(EVERYONE)} className="w-[68px] shrink-0 flex flex-col items-center gap-1">
              <span className={cn("h-12 w-12 rounded-full border-2 border-black bg-black text-white flex items-center justify-center transition-transform", who === EVERYONE ? "ring-4 ring-black ring-offset-2 ring-offset-[#FFD60A] scale-105" : "opacity-60")}>
                <Users className="h-5 w-5" />
              </span>
              <span className="text-xs font-bold">Everyone</span>
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-2xl px-4 pt-3 pb-6 space-y-4">
        {SECTIONS.map((section) => (
          <section key={section.kind}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">{section.title}</h2>
              <button onClick={() => setAdding(section)} aria-label={`Add ${section.title.toLowerCase()}`} className="-mr-2 h-11 px-2 flex items-center gap-1 font-black active:opacity-60">
                <Plus className="h-5 w-5" strokeWidth={3} /> Add
              </button>
            </div>
            <div className="mt-1 grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {tiles.filter((tile) => tile.kind === section.kind).map((tile) => (
                <Tile key={tile.id} tile={tile} people={people} onChange={(by) => tapped(tile, by)} />
              ))}
            </div>
          </section>
        ))}
      </div>

      {scores.length > 0 && (
        <ul className="mx-4 sm:mx-auto max-w-2xl rounded-3xl border-4 border-black bg-white divide-y-2 divide-black overflow-hidden">
          <AnimatePresence initial={false}>
            {scores.map(({ person, had }) => (
              <motion.li key={person.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-4 py-3 flex items-start gap-3">
                <span className="w-20 shrink-0 truncate font-black">{nameOf(person.id)}</span>
                <span className="flex-1 flex flex-wrap justify-end gap-x-3 gap-y-1">
                  {had.map((t) => <span key={t.id} className="font-bold tabular-nums whitespace-nowrap">{t.emoji} {t.is_shared ? "shared" : t.counts[person.id]}</span>)}
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-white border-t-4 border-black px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <div className="mx-auto max-w-2xl">{footer(tiles, tab.version, isSending)}</div>
        </div>
      )}

      <Drawer open={!!adding} onOpenChange={(open) => !open && setAdding(null)}>
        <DrawerContent aria-describedby={undefined}>
          <form
            className="mx-auto w-full max-w-md px-6 pt-5 pb-8 space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              submitNew(people.length > 1)
            }}
          >
            <DrawerTitle className="text-2xl font-black tracking-tight">{people.length > 1 ? "What did everyone order?" : who === meId ? "What did you order?" : `What did ${nameOf(who)} order?`}</DrawerTitle>
            <div className="flex gap-3">
              <span className="h-14 w-14 shrink-0 rounded-xl border-2 border-black flex items-center justify-center text-3xl">{emojiFor(newName, adding?.kind)}</span>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={MOST_LETTERS} autoFocus placeholder={adding?.example} aria-label="Name" className="h-14 rounded-xl border-2 border-black text-lg font-bold" />
            </div>
            <div className="flex gap-3">
              <Button type="submit" disabled={!newName.trim() || addTile.isPending} className="flex-1 h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
                {addTile.isPending && <Loader2 className="h-5 w-5 animate-spin" />} {people.length > 1 ? "One to share" : "Add to the tab"}
              </Button>
              {people.length > 1 && <Button type="button" variant="outline" onClick={() => submitNew(false)} disabled={!newName.trim() || addTile.isPending} className="flex-1 h-14 rounded-xl border-2 border-black text-base font-bold">One each</Button>}
            </div>
          </form>
        </DrawerContent>
      </Drawer>

      <Drawer open={!!asking} onOpenChange={(open) => !open && setAsking(null)}>
        <DrawerContent aria-describedby={undefined}>
          <div className="mx-auto w-full max-w-md px-6 pt-5 pb-8">
            <DrawerTitle className="text-2xl font-black tracking-tight">{asking?.emoji} {asking?.is_shared ? `Another ${asking.name.replace(/ \d+$/, "")}?` : `${asking?.name} for everyone`}</DrawerTitle>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => asking && orderToShare(asking)} disabled={addTile.isPending} className="flex h-24 flex-col items-center justify-center rounded-2xl border-2 border-black bg-[#FFD60A] active:scale-[0.97] transition-transform disabled:opacity-60">
                <span className="text-lg font-black">One to share</span>
                <span className="font-semibold">1 plate, {sharers.length} {sharers.length === 1 ? "person" : "people"}</span>
              </button>
              <button
                onClick={() => {
                  if (!asking) return
                  const name = asking.name.replace(/ \d+$/, "")
                  const own = asking.is_shared ? tiles.find((t) => !t.is_shared && t.name.toLowerCase() === name.toLowerCase()) : asking
                  // It can be there from a first try whose answer was lost. Then this is still the same order.
                  if (!own || own.id === orderRef.current?.id) return order({ name, emoji: asking.emoji, kind: asking.kind, is_shared: false }, () => setAsking(null))
                  change(own.id, people, 1)
                  setAsking(null)
                }}
                disabled={addTile.isPending}
                className="flex h-24 flex-col items-center justify-center rounded-2xl border-2 border-black active:scale-[0.97] transition-transform"
              >
                <span className="text-lg font-black">{people.length > 1 ? "One each" : `Just for ${who === meId ? "you" : nameOf(who)}`}</span>
                <span className="font-semibold">{people.length} ordered</span>
              </button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </main>
  )
}
