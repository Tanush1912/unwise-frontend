"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { X } from "lucide-react"
import { ClipWithSteps, TOPICS } from "@/components/help-clips"
import { Owl } from "@/components/owl"

const shownKey = (file: string) => `unwise-hint-shown:${file}`
/** Whoever has passed it by this often does not need it. */
const MOST_SHOWN = 3

interface ClipHintProps {
  /** One of the clips in help-clips.tsx. */
  file: string
  /** The first moment that it can help. */
  isUseful?: boolean
  className?: string
}

/** The owl offers a clip the first times that it helps. All of them stay in the settings. */
export const ClipHint = ({ file, isUseful = true, className }: ClipHintProps) => {
  const isStill = useReducedMotion()
  const topic = TOPICS.find((t) => t.file === file)
  // Hidden until the phone has said how often it was here.
  const [isGone, setIsGone] = useState(true)
  const [isOpen, setIsOpen] = useState(false)

  const remember = (shown: number) => {
    try {
      localStorage.setItem(shownKey(file), String(shown))
    } catch {
      // Without storage it never shows up, see below.
    }
  }
  useEffect(() => {
    if (!isUseful) return
    try {
      const shown = Number(localStorage.getItem(shownKey(file)) ?? 0)
      if (shown >= MOST_SHOWN) return
      setIsGone(false)
      remember(shown + 1)
    } catch {
      // It would come back every time. It is in the settings anyway.
    }
  }, [file, isUseful])

  const toggle = () => {
    setIsOpen(!isOpen)
    remember(MOST_SHOWN)
  }
  const sendAway = () => {
    setIsGone(true)
    remember(MOST_SHOWN)
  }

  // Stays while it is open, also when what made it useful has passed.
  if (!topic || isGone || (!isUseful && !isOpen)) return null
  return (
    <div className={className}>
      <div className="overflow-hidden rounded-2xl border-2 border-black bg-[#FFD60A] text-black">
        <div className="flex items-center">
          <button onClick={toggle} aria-expanded={isOpen} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left active:opacity-60">
            <Owl isBlack isAwake={false} className="h-9 w-8 shrink-0" />
            {/* Not only the title: that can be the name of the button right below, which does it. */}
            <span className="min-w-0 font-black leading-tight">How to {topic.title[0].toLowerCase() + topic.title.slice(1)}</span>
          </button>
          <button onClick={sendAway} aria-label="Do not show this again" className="flex h-14 w-12 shrink-0 items-center justify-center active:opacity-60"><X className="h-5 w-5" strokeWidth={2.5} /></button>
        </div>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div className="overflow-hidden px-4" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: isStill ? 0 : 0.25, ease: [0.23, 1, 0.32, 1] }}>
              <ClipWithSteps {...topic} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
