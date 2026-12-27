"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "framer-motion"
import { Loader2, X } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { LANDING, Owl, OwlMood } from "@/components/owl"
import { Expense, GroupDetails, Member, useSimplifiedDebts } from "@/hooks/use-groups"
import { OwlPick, owlRemark, pickPayer } from "@/lib/owl"
import { cn } from "@/lib/utils"

/** How long the owl looks at each face, in ms: a dizzy rush, then slower and slower. */
const DIZZY_HOPS = 9
const HOPS = [...Array(DIZZY_HOPS).fill(85), 120, 150, 190, 240, 310, 400]
const STARE = 550

const getInitials = (name: string) =>
  name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)

interface OwlBarProps {
  members: Member[]
  expenses: Expense[]
  currentUserId: string
  isHidden: boolean
  onOpen: () => void
  onHide: () => void
}

/** Invites the group to ask the owl. Once hidden, OwlButton in the header takes over. */
export const OwlBar = ({ members, expenses, currentUserId, isHidden, onOpen, onHide }: OwlBarProps) => (
  <div
    className={cn("grid bg-black transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none", isHidden ? "grid-rows-[0fr]" : "grid-rows-[1fr]")}
    inert={isHidden}
  >
    <div className="overflow-hidden">
      <div className="flex items-center text-white">
        <button onClick={onOpen} className="flex-1 min-w-0 pl-4 py-3 flex items-center gap-4 text-left active:opacity-70 transition-opacity">
          <span className="h-12 w-11 shrink-0">
            {!isHidden && (
              <motion.span layoutId="owl" layoutDependency={isHidden} className="block">
                <Owl className="h-12 w-11" />
              </motion.span>
            )}
          </span>
          <span className="min-w-0">
            <span className="block font-black text-base">Whose turn is it?</span>
            <span className="block text-sm font-medium text-white/70 truncate">{owlRemark(members, expenses, currentUserId)}</span>
          </span>
        </button>
        <button onClick={onHide} aria-label="Hide" className="h-[72px] w-12 shrink-0 flex items-center justify-center text-white/60 active:text-white transition-colors">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  </div>
)

export const OwlButton = ({ onOpen }: { onOpen: () => void }) => (
  <button
    onClick={onOpen}
    aria-label="Whose turn is it?"
    className="h-9 w-9 rounded-full shrink-0 flex items-center justify-center hover:bg-accent active:bg-accent transition-colors"
  >
    <motion.span layoutId="owl" layoutDependency className="block" transition={{ type: "spring", duration: 0.6, bounce: 0.25 }}>
      <Owl isBlack isAwake={false} className="h-6 w-[21px]" />
    </motion.span>
  </button>
)

interface WhoseTurnProps {
  group: GroupDetails
  expenses: Expense[]
  currentUserId: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

export const WhoseTurn = ({ group, expenses, currentUserId, isOpen, onOpenChange }: WhoseTurnProps) => {
  const router = useRouter()
  const { members, debts, currency } = group
  const [awayIds, setAwayIds] = useState<string[]>([])
  /** The face the owl is looking at. */
  const [watchedId, setWatchedId] = useState<string | null>(null)
  const [look, setLook] = useState<{ x: number; y: number }>()
  const [mood, setMood] = useState<OwlMood>("idle")
  const isStill = useReducedMotion()
  const [pick, setPick] = useState<OwlPick | null>(null)

  const owlRef = useRef<HTMLDivElement>(null)
  const faceRefs = useRef(new Map<string, HTMLElement>())
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Balances in different currencies can only be compared after converting them.
  const isMixed = new Set(debts.map((d) => d.currency)).size > 1
  const converted = useSimplifiedDebts(group.id, currency, isOpen && isMixed)
  const here = members.filter((m) => !awayIds.includes(m.id))

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const reset = () => {
    clearTimeout(timerRef.current)
    setMood("idle")
    setWatchedId(null)
    setLook(undefined)
    setPick(null)
  }

  const watch = (id: string) => {
    const face = faceRefs.current.get(id)?.getBoundingClientRect()
    const owl = owlRef.current?.getBoundingClientRect()
    setWatchedId(id)
    if (!face || !owl) return
    const x = face.left + face.width / 2 - owl.left - owl.width / 2
    const y = face.top + face.height / 2 - owl.top - owl.height / 2
    const distance = Math.hypot(x, y) || 1
    setLook({ x: x / distance, y: y / distance })
  }

  const ask = () => {
    if (isMixed && !converted.data) {
      toast.error(converted.error?.message ?? "Could not compare the currencies. Please try again.")
      converted.refetch()
      return
    }
    const next = pickPayer(here, isMixed ? converted.data! : debts, expenses, currentUserId, isMixed)
    const target = here.findIndex((m) => m.id === next.id)
    setPick(null)

    // Goes round the faces and always ends on the pick.
    const hop = (step: number) => {
      const left = HOPS.length - step
      const index = (((target - left) % here.length) + here.length) % here.length
      watch(here[index].id)
      setMood(step < DIZZY_HOPS ? "dizzy" : "watching")
      if (left === 0) faceRefs.current.get(next.id)?.scrollIntoView({ block: "nearest", behavior: "smooth" })
      timerRef.current = setTimeout(() => {
        if (left > 0) return hop(step + 1)
        setMood("sure")
        setPick(next)
      }, HOPS[step] ?? STARE)
    }
    hop(isStill ? HOPS.length : 0)
  }

  const toggleAway = (id: string) => {
    const isAway = awayIds.includes(id)
    if (!isAway && here.length <= 2) return
    reset()
    setAwayIds(isAway ? awayIds.filter((a) => a !== id) : [...awayIds, id])
  }

  const addExpense = () => {
    const params = new URLSearchParams({ groupId: group.id, payer: pick!.id })
    if (awayIds.length > 0) params.set("with", here.map((m) => m.id).join())
    router.push(`/expenses/add?${params}`)
  }

  const picked = members.find((m) => m.id === pick?.id)
  const isThinking = mood === "dizzy" || mood === "watching"
  const headline = picked ? (picked.id === currentUserId ? "You!" : `${picked.name}!`) : isThinking ? "Hmm..." : "Who's here?"

  return (
      <Drawer
        open={isOpen}
        onOpenChange={(open) => {
          onOpenChange(open)
          if (!open) reset()
        }}
      >
        <DrawerContent aria-describedby={undefined}>
          <div className="min-h-0 px-4 pb-8 flex flex-col items-center">
            <div ref={owlRef} className="shrink-0 pt-10">
              <Owl isBlack isFull mood={mood} look={look} className="h-40 w-[145px]" />
            </div>

            <div className="mt-4 min-h-[92px] shrink-0 max-w-md text-center text-balance" aria-live="polite">
              <DrawerTitle asChild>
                <motion.h2
                  key={headline}
                  initial={{ opacity: 0, scale: isStill ? 1 : pick ? 0.8 : 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={pick ? { type: "spring", duration: 0.5, bounce: 0.3, delay: isStill ? 0 : LANDING } : { duration: 0.15 }}
                  className="text-3xl font-black tracking-tight break-words"
                >
                  {headline}
                </motion.h2>
              </DrawerTitle>
              {pick && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.25, delay: isStill ? 0 : LANDING + 0.15 }}
                  className="mt-1 text-base font-medium text-muted-foreground"
                >
                  {pick.reason}
                </motion.p>
              )}
            </div>

            <div className="min-h-0 w-full max-w-md overflow-y-auto overflow-x-hidden py-4 flex flex-wrap justify-center gap-x-3 gap-y-4">
              {members.map((member) => {
                const isAway = awayIds.includes(member.id)
                const isWatched = watchedId === member.id
                return (
                  <button
                    key={member.id}
                    onClick={() => toggleAway(member.id)}
                    disabled={isThinking}
                    aria-pressed={!isAway}
                    className="w-[72px] flex flex-col items-center gap-1.5"
                  >
                    <span
                      ref={(face) => {
                        if (face) faceRefs.current.set(member.id, face)
                        else faceRefs.current.delete(member.id)
                      }}
                      className={cn(
                        "relative rounded-full transition-opacity duration-200",
                        isAway && "opacity-30 grayscale",
                        pick && !isWatched && !isAway && "opacity-50"
                      )}
                    >
                      {isWatched && pick && !isStill && (
                        <motion.span
                          className="absolute inset-0 rounded-full border-4 border-[#FFD60A]"
                          initial={{ opacity: 0, scale: 1 }}
                          animate={{ opacity: [0, 1, 0], scale: [1, 1.2, 2] }}
                          transition={{ duration: 0.55, delay: LANDING, ease: "easeOut", times: [0, 0.1, 1] }}
                        />
                      )}
                      <motion.span
                        className={cn("block rounded-full", isWatched && "ring-4 ring-black ring-offset-2")}
                        initial={false}
                        animate={isStill ? {} : isWatched && pick
                          ? { y: [0, -14, 0, -4, 0], scale: [1, 1.12, 1.04, 1.06, 1.05] }
                          : { y: isWatched ? -5 : 0, scale: isWatched ? 1.06 : 1 }}
                        transition={isWatched && pick
                          ? { duration: 0.55, delay: LANDING, ease: "easeOut" }
                          : { type: "spring", stiffness: 600, damping: 24 }}
                      >
                        <Avatar className="h-14 w-14 border-2 border-black">
                          <AvatarImage src={member.avatar_url} className="object-cover" />
                          <AvatarFallback className="bg-gray-100 font-bold">{getInitials(member.name)}</AvatarFallback>
                        </Avatar>
                      </motion.span>
                    </span>
                    <span className={cn("w-full truncate text-xs font-bold text-center", isAway && "text-muted-foreground line-through")}>
                      {member.id === currentUserId ? "You" : member.name}
                    </span>
                  </button>
                )
              })}
            </div>

            <Button
              onClick={pick ? addExpense : ask}
              disabled={isThinking || (isMixed && converted.isFetching)}
              className="mt-2 w-full max-w-md h-14 shrink-0 bg-black text-white text-base font-bold rounded-xl hover:bg-gray-800"
            >
              {isMixed && converted.isFetching && <Loader2 className="h-5 w-5 animate-spin" />}
              {pick ? "Add the bill" : "Ask the owl"}
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
  )
}
