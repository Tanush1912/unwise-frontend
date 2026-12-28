"use client"

import { ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { differenceInCalendarDays, differenceInCalendarMonths, format, parseISO } from "date-fns"
import { Bone, Cherry, Eye, EyeOff, Fish, Glasses, Share, Shell, Umbrella, X } from "lucide-react"
import { toast } from "sonner"
import { Owl } from "@/components/owl"
import { Member } from "@/hooks/use-groups"
import { WrappedFacts } from "@/hooks/use-wrapped"
import { formatMoney, formatSigned } from "@/lib/currency"
import { drawWrapped } from "@/lib/wrapped-image"
import { Stop } from "@/lib/stops"
import { cn } from "@/lib/utils"
import { Walk, walkSeconds } from "@/components/wrapped-walk"

const EASE_OUT = [0.23, 1, 0.32, 1] as const
const CARD = "absolute inset-0 flex flex-col px-6 pt-[calc(env(safe-area-inset-top)+4.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
const BIG_OWL = "h-[min(34svh,16.5rem)] aspect-[452/500] mx-auto"
const SMALL_OWL = "h-[min(25svh,12rem)] aspect-[452/500] mx-auto"

interface CardProps {
  title: string
  facts: WrappedFacts
  stops: Stop[]
  isHeld: boolean
  nameOf: (id?: string) => string
}

const Rise = ({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: EASE_OUT }}>
    {children}
  </motion.div>
)

/** Shrinks big text until its longest word fits, so that long names stay whole. */
const fitted = (text: string, largest: number, width = "(min(100vw, 440px) - 3rem)") => {
  const longest = Math.max(...text.split(" ").map((word) => word.length))
  // A heavy capital is about three quarters as wide as it is tall. Digits are narrower.
  const em = /\d{2}/.test(text) ? 0.62 : 0.75
  return { fontSize: `min(${largest}px, calc(${width} / ${(longest * em).toFixed(2)}))` }
}

const Title = ({ children }: { children: string }) => (
  <motion.h2
    className="leading-[0.95] font-black italic uppercase tracking-tighter text-balance"
    style={fitted(children, 38)}
    initial={{ opacity: 0, y: 22 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.5, ease: EASE_OUT }}
  >
    {children}
  </motion.h2>
)

const dateRange = (from: string, to: string) => {
  const [a, b] = [parseISO(from), parseISO(to)]
  if (from === to) return format(b, "d MMMM")
  if (format(a, "yyyy") !== format(b, "yyyy")) return `${format(a, "d MMMM yyyy")} to ${format(b, "d MMMM yyyy")}`
  return `${format(a, a.getMonth() === b.getMonth() ? "d" : "d MMMM")} to ${format(b, "d MMMM")}`
}

const dayCount = ({ from, to }: WrappedFacts) => differenceInCalendarDays(parseISO(to), parseISO(from)) + 1
/** Whole months, or years when it has two of the same month. */
const hasMonths = (facts: WrappedFacts) => (facts.days[0]?.date.length ?? 10) <= "2026-03".length
const hasYears = (facts: WrappedFacts) => facts.days[0]?.date.length === "2026".length
/** Within a week the weekday says enough, and in a year the month does. */
const dayName = (facts: WrappedFacts, date: string, isShort = false) =>
  hasYears(facts) ? date : hasMonths(facts) ? format(parseISO(`${date}-01`), !isShort ? "MMMM" : facts.days.length > 8 ? "MMMMM" : "MMM") : format(parseISO(date), dayCount(facts) <= 7 ? (isShort ? "EEE" : "EEEE") : (isShort ? "d MMM" : "d MMMM"))

const Intro = ({ title, facts }: CardProps) => (
  <div className={cn(CARD, "bg-black text-white text-center")}>
    <Rise className="font-bold text-[17px]" delay={0.2}>{dateRange(facts.from, facts.to)}</Rise>
    <motion.h1
      className="mt-1 font-black italic uppercase tracking-tighter leading-[0.95] line-clamp-4"
      style={fitted(title, 136)}
      initial={{ opacity: 0, scale: 1.5 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", duration: 0.7, bounce: 0.3, delay: 0.35 }}
    >
      {title}
    </motion.h1>
    <Rise delay={0.8} className="mt-3 text-lg font-semibold text-white/70">I kept the receipts.</Rise>
    <div className="mt-auto"><Owl isFull className={BIG_OWL} /></div>
  </div>
)

const Total = ({ facts }: CardProps) => {
  const isStill = useReducedMotion()
  const [amount, setAmount] = useState(0)
  useEffect(() => {
    const run = animate(isStill ? facts.total : 0, facts.total, { duration: 1.6, delay: 0.3, ease: EASE_OUT, onUpdate: setAmount })
    return () => run.stop()
  }, [facts.total, isStill])
  const days = dayCount(facts)
  const time = facts.night ? (isLate(facts) ? "one night" : "one day") : days === 1 ? "one day" :
    hasMonths(facts) ? `${differenceInCalendarMonths(parseISO(facts.to), parseISO(facts.from)) + 1} months` : `${days} days`
  const about = facts.is_estimate ? "≈" : ""
  return (
    <div className={cn(CARD, "bg-[#FFD60A]")}>
      <Rise className="text-3xl font-black italic uppercase tracking-tighter">{facts.people === 2 ? "The two of you spent" : "Together you spent"}</Rise>
      <div className="font-black tracking-tighter tabular-nums whitespace-nowrap leading-tight" style={fitted(about + formatMoney(facts.total, facts.currency, 0), 84)}>
        {about}{formatMoney(Math.round(amount), facts.currency, 0)}
      </div>
      <Rise delay={1.5} className="mt-1 text-lg font-semibold text-black/70">
        in {time}. About {formatMoney(facts.total / facts.people, facts.currency, 0)} each.
      </Rise>
      {facts.is_estimate && (
        // The rate provider's terms require this link.
        <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="relative z-20 mt-2 text-xs underline text-black/60">
          Rates By Exchange Rate API
        </a>
      )}
      <div className="mt-auto"><Owl isBlack isFull mood="dizzy" look={{ x: 0, y: 0 }} className={BIG_OWL} /></div>
    </div>
  )
}

const Route = ({ stops, isHeld }: CardProps) => (
  <div className={cn(CARD, "bg-black text-white")}>
    <Title>Where you went</Title>
    <Walk stops={stops} isHeld={isHeld} />
  </div>
)

const Days = ({ facts }: CardProps) => {
  const [hasLanded, setHasLanded] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setHasLanded(true), 2100)
    return () => clearTimeout(timer)
  }, [])
  const most = Math.max(...facts.days.map((d) => d.amount))
  return (
    <div className={cn(CARD, "bg-white")}>
      <Title>{`${dayName(facts, facts.worst_day!)} did the damage`}</Title>
      <div className="flex-1 min-h-0 mt-4 flex items-end gap-2">
        {facts.days.map(({ date, amount }, i) => {
          const isWorst = date === facts.worst_day
          return (
            <div key={date} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end">
              {isWorst && (
                <motion.div className="relative z-10 shrink-0 -mb-4" initial={{ y: "-60svh" }} animate={{ y: 0 }} transition={{ type: "spring", duration: 0.75, bounce: 0.25, delay: 1.35 }}>
                  <Owl isBlack isFull mood={hasLanded ? "sure" : "idle"} look={hasLanded ? { x: 0, y: 0.6 } : undefined} className="h-28 w-[101px]" />
                </motion.div>
              )}
              <motion.div
                className={cn("w-full shrink-0 origin-bottom rounded-t-xl rounded-b border-[3px] border-black pt-2.5 text-center font-black text-sm", isWorst && "bg-[#FFD60A]")}
                style={{ height: `${Math.max(4, (amount / most) * 58)}%` }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.7, delay: 0.35 + i * 0.08, ease: EASE_OUT }}
              />
              <span className="mt-2 text-xs font-bold whitespace-nowrap">{dayName(facts, date, true)}</span>
            </div>
          )
        })}
      </div>
      <Rise delay={1.9} className="mt-3 text-center text-lg font-semibold text-black/70">
        {facts.is_estimate && "≈"}{formatMoney(most, facts.currency, 0)}
      </Rise>
    </div>
  )
}

/** The torn edge at the bottom of a receipt. */
const TORN = `polygon(0 0, 100% 0, ${Array.from({ length: 21 }, (_, i) => `${100 - i * 5}% calc(100% - ${i % 2 ? 0 : 9}px)`).join(", ")})`

/** Not every day out ends at night. */
const isLate = (facts: WrappedFacts) => dayCount(facts) > 1 || !!facts.night?.some(({ time }) => time && time >= "20:00")

/** The whole night on one long receipt, line by line. */
const Night = ({ facts }: CardProps) => (
  <div className={cn(CARD, "bg-white")}>
    <Title>{isLate(facts) ? "How it got this late" : "Where the day went"}</Title>
    <div className="flex-1 min-h-0 mt-5 overflow-hidden">
      <motion.div
        initial={{ clipPath: "inset(0 0 100% 0)" }}
        animate={{ clipPath: "inset(0 0 0% 0)" }}
        transition={{ duration: 0.3 + facts.night!.length * 0.42, delay: 0.4, ease: "linear" }}
      >
      <ol className="bg-black text-white px-5 pt-5 pb-8 tabular-nums" style={{ clipPath: TORN }}>
        {facts.night!.map((line, i) => (
          <li key={i} className="flex items-baseline gap-3 py-[min(0.95svh,0.5rem)]">
            <span className="w-[3.25rem] shrink-0 text-lg font-black text-[#FFD60A]">{line.time}</span>
            <span className="min-w-0 flex-1 line-clamp-2 break-words text-[17px] leading-tight font-bold">{line.name}</span>
            <span className="shrink-0 font-semibold">{formatMoney(line.amount, facts.currency, Number.isInteger(line.amount) ? 0 : 2)}</span>
          </li>
        ))}
      </ol>
      </motion.div>
    </div>
    <div className="shrink-0 pt-3 [@media(max-height:640px)]:hidden"><Owl isBlack isFull mood="dizzy" look={{ x: 0, y: 0 }} className="h-[min(21svh,10rem)] aspect-[452/500] mx-auto" /></div>
  </div>
)

const MAX_SLIPS = 12
const Bank = ({ facts, nameOf }: CardProps) => {
  const most = facts.payers[0].bills
  // The biggest pile stands in the middle.
  const people = useMemo(() => {
    const [top, ...others] = facts.payers.slice(0, 5)
    const list = [...others]
    list.splice(Math.floor(others.length / 2), 0, top)
    return list
  }, [facts.payers])
  return (
    <div className={cn(CARD, "bg-black text-white")}>
      <Title>{`All hail ${nameOf(facts.top_payer)}`}</Title>
      <Rise delay={0.15} className="mt-2.5 text-lg font-semibold text-white/70">Paid for {most} of {facts.bills} bills</Rise>
      <div className="flex-1 min-h-0 my-5 flex items-end gap-2">
        {people.map(({ user_id, bills }, p) => {
          const isTop = user_id === facts.top_payer
          const slips = bills && Math.max(1, Math.round((bills / Math.max(most, MAX_SLIPS)) * MAX_SLIPS))
          return (
            <div key={user_id} className="flex-1 min-w-0 flex flex-col items-center gap-2">
              <div className="flex flex-col-reverse items-center gap-1">
                {Array.from({ length: slips }, (_, i) => (
                  <motion.i
                    key={i}
                    className={cn("block w-11 h-[min(1.5svh,0.75rem)] rounded-[3px]", isTop ? "bg-[#FFD60A]" : "bg-white")}
                    style={{ rotate: ((i * 37 + p * 13) % 9) - 4 }}
                    initial={{ opacity: 0, y: -160 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: "spring", duration: 0.45, bounce: 0.2, delay: 0.5 + p * 0.08 + i * 0.09 }}
                  />
                ))}
              </div>
              <span className={cn("w-full truncate text-center text-sm font-bold", isTop && "text-[#FFD60A]")}>{nameOf(user_id)}</span>
            </div>
          )
        })}
      </div>
      <motion.div
        className="origin-[50%_92%] motion-reduce:!transform-none"
        animate={{ rotate: [0, 0, 34, 34, 0, 0], y: [0, 0, 10, 10, 0, 0] }}
        transition={{ duration: 2.6, delay: 1.5, times: [0, 0.1, 0.32, 0.55, 0.78, 1], repeat: Infinity, ease: "easeInOut" }}
      >
        <Owl isFull mood="pointing" look={{ x: 0.7, y: -0.5 }} className={SMALL_OWL} />
      </motion.div>
    </div>
  )
}

const Biggest = ({ facts: { biggest }, nameOf }: CardProps) => (
  <div className={cn(CARD, "bg-[#FFD60A]")}>
    <Title>The bill nobody wants to discuss</Title>
    <div className="flex-1 min-h-0 mt-5 overflow-hidden">
      <div className="relative z-10 h-3 rounded-lg bg-black" />
      <div className="mx-3.5 -mt-1.5 overflow-hidden">
        <motion.div
          className="bg-white px-[18px] pt-5 pb-6 text-[15px] font-semibold tabular-nums"
          style={{ clipPath: TORN }}
          initial={{ y: "-101%" }}
          animate={{ y: ["-101%", "-72%", "-70%", "-40%", "-38%", "0%"] }}
          transition={{ duration: 2.2, delay: 0.5, ease: "easeOut" }}
        >
          <p className="font-black text-lg leading-tight line-clamp-2">{biggest.description}</p>
          <p className="mb-2 text-black/55">{format(parseISO(biggest.date), "EEEE, d MMMM")}</p>
          {biggest.lines.map((line, i) => (
            <p key={i} className="flex justify-between gap-4 py-[3px] [@media(max-height:640px)]:py-0">
              <span className="truncate">{line.name ?? nameOf(line.user_id)}</span>
              <span>{formatSigned(line.amount, biggest.currency)}</span>
            </p>
          ))}
          <p className="mt-2 pt-2.5 border-t-[3px] border-black flex justify-between text-xl font-black">
            <span>Total</span>
            <span>{formatMoney(biggest.amount, biggest.currency)}</span>
          </p>
        </motion.div>
      </div>
    </div>
    <div className="shrink-0 pt-3 [@media(max-height:640px)]:hidden"><Owl isBlack isFull mood="watching" look={{ x: -0.15, y: -0.9 }} className="h-[min(21svh,10rem)] aspect-[452/500] mx-auto" /></div>
  </div>
)

const JUNK = [[Fish, 14, 28], [Shell, 46, 52], [Umbrella, 72, 24], [Bone, 27, 70], [Glasses, 86, 58], [Cherry, 50, 18], [Shell, 66, 72], [Fish, 32, 40], [Bone, 88, 32]] as const
const Wallet = ({ facts, nameOf }: CardProps) => {
  const isStill = useReducedMotion()
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (isStill) return
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      setSeconds((now - start) / 1000)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [isStill])
  const x = 50 + 36 * Math.sin(seconds * 1.25)
  const y = 46 + 24 * Math.sin(seconds * 2.1 + 1)
  // In steps, because the ears never settle when the head moves on every frame.
  const gaze = Math.round((x - 50) / 12) / 3
  return (
    <div className={cn(CARD, "bg-black text-white")}>
      <Title>{`Has anyone seen ${nameOf(facts.never_paid!.user_id)}'s wallet?`}</Title>
      <Rise delay={0.15} className="mt-2.5 text-lg font-semibold text-white/70">In on {facts.never_paid!.bills} bills. Paid for none.</Rise>
      <motion.div className="relative flex-1 min-h-0 -mx-6 my-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
        <div className="absolute inset-0 bg-[#FFD60A] text-black" style={{ clipPath: `circle(62px at ${x}% ${y}%)` }}>
          {JUNK.map(([Icon, left, top], i) => (
            <Icon key={i} className="absolute h-9 w-9 -m-[18px]" style={{ left: `${left}%`, top: `${top}%`, rotate: `${i * 40}deg` }} strokeWidth={2.2} />
          ))}
        </div>
      </motion.div>
      <Owl isFull mood="watching" look={{ x: gaze, y: -0.75 }} className={SMALL_OWL} />
    </div>
  )
}

const STORY_SECONDS = 6
const DECK: { Card: (props: CardProps) => ReactNode; isDark: boolean; isIn: (facts: WrappedFacts, stops: Stop[]) => boolean; seconds?: (stops: Stop[]) => number }[] = [
  { Card: Intro, isDark: true, isIn: () => true },
  { Card: Total, isDark: false, isIn: () => true },
  { Card: Route, isDark: true, isIn: (facts, stops) => stops.length > 0 && !hasMonths(facts), seconds: (stops) => walkSeconds(stops.length) },
  { Card: Night, isDark: false, isIn: (facts) => !!facts.night },
  { Card: Days, isDark: false, isIn: (facts) => !!facts.worst_day && !facts.night },
  { Card: Bank, isDark: true, isIn: (facts) => !!facts.top_payer },
  { Card: Biggest, isDark: false, isIn: () => true },
  { Card: Wallet, isDark: true, isIn: (facts) => !!facts.never_paid },
]

interface Row {
  label: string
  value: string
  /** Teases someone by name, so it can be left out of the picture. */
  canLeaveOut?: boolean
  /** Money, which people may not want to show outside the group. */
  isAmount?: boolean
}

const HIDDEN_AMOUNT = "•••••"

interface SummaryProps {
  title: string
  rows: Row[]
  isMoneyHidden: boolean
  onToggleMoney: () => void
  onLeaveOut: (label: string) => void
}

const Summary = ({ title, rows, isMoneyHidden, onToggleMoney, onLeaveOut }: SummaryProps) => (
  <div className={cn(CARD, "bg-[#FFD60A] items-center")}>
    <motion.div
      className="w-full max-w-[17.5rem] rounded-[26px] border-4 border-black bg-white px-5 pt-4 pb-3.5 shadow-[9px_9px_0px_0px_rgba(0,0,0,1)]"
      initial={{ rotate: -7, scale: 0.9, opacity: 0 }}
      animate={{ rotate: -2, scale: 1, opacity: 1 }}
      transition={{ type: "spring", duration: 0.6, bounce: 0.3 }}
    >
      <Owl isBlack isFull mood="dancing" className="h-28 w-[101px] mx-auto [@media(max-height:640px)]:hidden" />
      <h2 className="my-2.5 text-center font-black italic uppercase tracking-tighter leading-[0.95] line-clamp-3 break-words" style={fitted(title, title.length > 14 ? 40 : 56, "14.5rem")}>{title}</h2>
      <dl className="text-[15px]">
        {rows.map(({ label, value, canLeaveOut, isAmount }) => (
          <div key={label} className="flex items-center justify-between gap-3 py-[7px] border-t-2 border-black">
            <dt className="shrink-0 font-semibold text-black/60">{label}</dt>
            <dd className="min-w-0 flex items-center gap-1 font-black">
              <span className="truncate">{value}</span>
              {isAmount && (
                <button onClick={onToggleMoney} aria-label={isMoneyHidden ? "Show the amount" : "Hide the amount"} aria-pressed={isMoneyHidden} className="relative z-20 -my-3 -mr-3 h-11 w-9 shrink-0 flex items-center justify-center text-black/50 active:text-black">
                  {isMoneyHidden ? <EyeOff className="h-4 w-4" strokeWidth={2.5} /> : <Eye className="h-4 w-4" strokeWidth={2.5} />}
                </button>
              )}
              {canLeaveOut && (
                <button onClick={() => onLeaveOut(label)} aria-label={`Leave out ${label.toLowerCase()}`} className="relative z-20 -my-3 -mr-3 h-11 w-9 shrink-0 flex items-center justify-center text-black/40 active:text-black">
                  <X className="h-4 w-4" strokeWidth={3} />
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="border-t-2 border-black pt-2.5 text-center font-black italic tracking-tighter">UNWISE</p>
    </motion.div>
  </div>
)

const NO_STOPS: Stop[] = []

interface WrappedStoryProps {
  title: string
  facts: WrappedFacts
  members: Member[]
  stops?: Stop[]
  onClose: () => void
  /** Given when the others have not been offered this story. */
  onShowGroup?: () => void
  /** Given when the person watching still has something to settle here. */
  onSettleUp?: () => void
}

export const WrappedStory = ({ title, facts, members, stops: givenStops = NO_STOPS, onClose, onShowGroup, onSettleUp }: WrappedStoryProps) => {
  const isStill = useReducedMotion()
  const [index, setIndex] = useState(0)
  // Fixed from the start: a card that appears later would move the one that is showing.
  const [stops] = useState(givenStops)
  const [isHeld, setIsHeld] = useState(false)
  const [leftOut, setLeftOut] = useState<string[]>([])
  const [isMoneyHidden, setIsMoneyHidden] = useState(false)
  const [picture, setPicture] = useState<File | null>(null)
  const heldSince = useRef(0)
  const screenRef = useRef<HTMLDivElement>(null)

  const deck = useMemo(() => DECK.filter(({ isIn }) => isIn(facts, stops)), [facts, stops])
  const last = deck.length
  const current = deck[index]
  const go = (to: number) => setIndex(Math.max(0, Math.min(last, to)))

  const nameOf = (id?: string) => {
    const name = members.find((m) => m.id === id)?.name.trim()
    if (!name) return "Someone"
    const first = name.split(" ")[0]
    return members.filter((m) => m.name.trim().split(" ")[0] === first).length > 1 ? name : first
  }

  const rows: Row[] = [
    { label: "Spent", value: isMoneyHidden ? HIDDEN_AMOUNT : (facts.is_estimate ? "≈" : "") + formatMoney(facts.total, facts.currency, 0), isAmount: true },
    ...(facts.top_payer ? [{ label: "Paid most often", value: nameOf(facts.top_payer) }] : []),
    ...(facts.worst_day && !facts.night ? [{ label: hasYears(facts) ? "Worst year" : hasMonths(facts) ? "Worst month" : "Worst day", value: dayName(facts, facts.worst_day) }] : []),
    ...(facts.never_paid ? [{ label: "Missing wallet", value: `${nameOf(facts.never_paid.user_id)}'s`, canLeaveOut: true }] : []),
  ].filter(({ label }) => !leftOut.includes(label))
  const rowsKey = JSON.stringify(rows)

  // Made ahead of time: phones only open the share menu right after a tap.
  useEffect(() => {
    if (index !== last || !screenRef.current) return
    let isCurrent = true
    setPicture(null)
    drawWrapped(title, (JSON.parse(rowsKey) as Row[]).map(({ label, value }) => [label, value]), getComputedStyle(screenRef.current).fontFamily)
      .then((file) => { if (isCurrent) setPicture(file) })
      .catch((error) => console.error("Could not draw the picture:", error))
    return () => { isCurrent = false }
  }, [index, last, title, rowsKey])

  const share = async () => {
    if (!picture) return
    try {
      if (navigator.canShare?.({ files: [picture] })) {
        await navigator.share({ files: [picture] })
        return
      }
    } catch (error) {
      // Closing the share menu also ends up here.
      if ((error as Error).name === "AbortError") return
    }
    const link = document.createElement("a")
    link.href = URL.createObjectURL(picture)
    link.download = picture.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    toast.success("Saved the picture")
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
      if (event.key === "ArrowRight") setIndex((i) => Math.min(last, i + 1))
      if (event.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1))
    }
    window.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    screenRef.current?.focus()
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [last, onClose])

  const isDark = !!current?.isDark
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black flex justify-center">
      <div
        ref={screenRef}
        role="dialog"
        aria-modal
        aria-label={`${title}, wrapped`}
        tabIndex={-1}
        className="relative h-full w-full max-w-[440px] overflow-hidden bg-black text-black outline-none select-none [-webkit-touch-callout:none]"
      >
        {/* Around the cards and not on top of them, because the last one has buttons of its own. */}
        <div
          className="absolute inset-0 touch-manipulation"
          onPointerDown={() => {
            heldSince.current = Date.now()
            setIsHeld(true)
          }}
          onPointerUp={(event) => {
            setIsHeld(false)
            if ((event.target as Element).closest("button")) return
            // Holding pauses, so letting go should not skip ahead.
            if (Date.now() - heldSince.current > 300) return
            const box = event.currentTarget.getBoundingClientRect()
            go(index + (event.clientX - box.left < box.width * 0.32 ? -1 : 1))
          }}
          onPointerLeave={() => setIsHeld(false)}
          onPointerCancel={() => setIsHeld(false)}
        >
        <AnimatePresence initial={false}>
          <motion.div
            key={index}
            className="absolute inset-0"
            initial={{ clipPath: "inset(0 0 0 100%)" }}
            animate={{ clipPath: "inset(0 0 0 0%)" }}
            // Stays underneath until the next card has covered it.
            exit={{ opacity: 0.999 }}
            transition={{ duration: isStill ? 0 : 0.42, ease: EASE_OUT }}
          >
            {current
              ? <current.Card title={title} facts={facts} stops={stops} isHeld={isHeld} nameOf={nameOf} />
              : <Summary title={title} rows={rows} isMoneyHidden={isMoneyHidden} onToggleMoney={() => setIsMoneyHidden(!isMoneyHidden)} onLeaveOut={(label) => setLeftOut([...leftOut, label])} />}
          </motion.div>
        </AnimatePresence>
        </div>

        <div className={cn("absolute top-[calc(env(safe-area-inset-top)+1.1rem)] left-5 right-16 z-20 flex gap-[5px] pointer-events-none", isDark ? "text-white" : "text-black")}>
          {Array.from({ length: last + 1 }, (_, i) => (
            <span key={i} className="relative flex-1 h-1 rounded-full overflow-hidden">
              <span className="absolute inset-0 bg-current opacity-25" />
              {i <= index && (
                <span
                  key={i === index ? `now-${index}` : "done"}
                  className={cn("absolute inset-0 bg-current rounded-full origin-left", i === index && i < last && !isStill && "animate-[wrapped-progress_6s_linear]")}
                  style={{ animationPlayState: isHeld ? "paused" : "running", animationDuration: `${current?.seconds?.(stops) ?? STORY_SECONDS}s` }}
                  onAnimationEnd={() => go(index + 1)}
                />
              )}
            </span>
          ))}
        </div>
        <button onClick={onClose} aria-label="Close" className={cn("absolute top-[env(safe-area-inset-top)] right-2 z-20 h-11 w-11 flex items-center justify-center", isDark && "text-white")}>
          <X className="h-5 w-5" strokeWidth={2.5} />
        </button>

        {index === last && (
          <div className="absolute inset-x-6 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-20 space-y-1">
            <button
              onClick={share}
              disabled={!picture}
              className="w-full h-14 rounded-xl bg-black text-white text-[17px] font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform disabled:opacity-60"
            >
              <Share className="h-[18px] w-[18px]" strokeWidth={2.6} /> Share
            </button>
            <div className="flex">
              {onShowGroup && <button onClick={onShowGroup} className="flex-1 h-11 font-bold">Show the group</button>}
              {onSettleUp && <button onClick={onSettleUp} className="flex-1 h-11 font-bold">Settle up</button>}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
