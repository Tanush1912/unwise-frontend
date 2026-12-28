"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronDown } from "lucide-react"
import { WelcomeFilm } from "@/components/welcome-film"
import { FILM_HOSTS } from "@/lib/film"
import { cn } from "@/lib/utils"

interface Topic {
  /** The name of its files in public/film. */
  file: string
  title: string
  /** What to tap, in the words of the buttons. */
  steps: string[]
}

export const TOPICS: Topic[] = [
  { file: "say-who-had-what", title: "Say who had what", steps: ["Scan a receipt", "Tap Say who had what", "Say names and items, then tap Stop"] },
  { file: "live-tab", title: "Order together", steps: ["In a new bill, tap Start a live tab", "Tap Open the tab", "Everyone taps what they order", "Tap Get the bill at the end"] },
  { file: "invite-without-account", title: "Invite someone without an account", steps: ["In the group's settings, tap Add a guest", "Back in the group, tap the code at the top", "Tap Share link", "They open it and tap their name"] },
  { file: "record-a-payment", title: "Record a payment", steps: ["Open Balances in the group", "Tap Settle next to the debt", "Tap Save Payment"] },
  { file: "scan-a-receipt", title: "Scan a receipt", steps: ["In a new bill, tap the camera", "Take a photo or pick one"] },
  { file: "several-currencies", title: "Use several currencies", steps: ["In a new bill, tap the currency sign", "Pick the currency and save", "In Balances, tap the wand for one total"] },
]

const Clip = ({ file }: { file: string }) => {
  const isStill = !!useReducedMotion()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [tried, setTried] = useState(0)
  const hasFailed = tried === FILM_HOSTS.length
  const src = (FILM_HOSTS[tried] ?? "/film/") + file
  const className = "aspect-[9/13] w-full rounded-2xl border-2 border-black bg-[#FFD60A] object-cover"

  useEffect(() => {
    const video = videoRef.current
    if (!video || isStill) return
    video.muted = true
    // Refused in low power mode. The controls are there then.
    video.play().catch((error: DOMException) => { if (error.name !== "AbortError") video.controls = true })
  }, [isStill, src])

  // The steps below say the same, so the picture is enough.
  if (hasFailed) return <img src={`${src}.jpg`} alt="" className={className} />
  return <video ref={videoRef} src={`${src}.mp4`} poster={`${src}.jpg`} muted loop playsInline autoPlay={!isStill} controls={isStill} preload="metadata" onError={() => setTried(tried + 1)} aria-hidden={!isStill} className={className} />
}

export const ClipWithSteps = ({ file, steps }: Topic) => (
  <div className="mx-auto max-w-xs pb-5">
    <Clip file={file} />
    <ol className="mt-4 space-y-2">
      {steps.map((step, i) => (
        <li key={step} className="flex gap-3 font-medium">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black text-xs font-black text-white">{i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  </div>
)

/** For the settings. A question opens under itself, one at a time. */
export const HelpClips = () => {
  const isStill = useReducedMotion()
  const [open, setOpen] = useState<string | null>(null)
  const [isFilmOpen, setIsFilmOpen] = useState(false)

  return (
    <section>
      <h2 className="text-lg font-black tracking-tight">Help</h2>
      <ul className="mt-2 divide-y-2 divide-black border-y-2 border-black">
        {TOPICS.map((topic) => {
          const { file, title } = topic
          const isOpen = open === file
          return (
            <li key={file}>
              <button onClick={() => setOpen(isOpen ? null : file)} aria-expanded={isOpen} className="flex min-h-14 w-full items-center gap-3 py-2 text-left font-bold active:opacity-60">
                <span className="min-w-0 flex-1">{title}</span>
                <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} strokeWidth={2.5} />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    className="overflow-hidden"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: isStill ? 0 : 0.25, ease: [0.23, 1, 0.32, 1] }}
                  >
                    <ClipWithSteps {...topic} />
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
        <li>
          <button onClick={() => setIsFilmOpen(true)} className="flex min-h-14 w-full items-center text-left font-bold active:opacity-60">Watch the film again</button>
        </li>
      </ul>
      {isFilmOpen && <WelcomeFilm onDone={() => setIsFilmOpen(false)} />}
    </section>
  )
}
