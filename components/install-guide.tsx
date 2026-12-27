"use client"

import { ReactNode, useEffect, useState, useSyncExternalStore } from "react"
import { motion } from "framer-motion"
import { AlignLeft, ArrowDown, ChevronDown, Compass, Ellipsis, EllipsisVertical, LucideIcon, Share, SquarePlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Owl } from "@/components/owl"
import { installPrompt, InstallWay } from "@/lib/install"
import { cn } from "@/lib/utils"

interface Guide {
  steps: { icon: LucideIcon; label: string }[]
  /** Where along the bottom of the screen the first button is, in percent. */
  target?: number
  hint?: ReactNode
}

const SHARE = { icon: Share, label: "Share" }
const MORE = { icon: ChevronDown, label: "View More" }
const ADD = { icon: SquarePlus, label: "Add to Home Screen" }
// Safari's layout is a setting that a page cannot read, but every layout has Share somewhere. (A page
// can open a share sheet itself, but Apple leaves Add to Home Screen out of that one.)
const FIND_SHARE = <>Looks different? Find <Share className="inline h-4 w-4 -mt-1 text-black" strokeWidth={2.5} aria-hidden /> Share and start there.</>

const GUIDES: Record<InstallWay, Guide> = {
  "ios-27": { steps: [{ icon: AlignLeft, label: "Left of the address" }, SHARE, MORE, ADD], target: 26, hint: FIND_SHARE },
  "ios-26": { steps: [{ icon: Ellipsis, label: "The three dots" }, SHARE, MORE, ADD], target: 85, hint: FIND_SHARE },
  "ios-18": { steps: [SHARE, ADD], target: 50 },
  "ios-other": { steps: [{ icon: Share, label: "Share, by the address" }, ADD], hint: "Not in the list? Tap View More." },
  "in-app": { steps: [{ icon: Ellipsis, label: "This app's menu" }, { icon: Compass, label: "Open in your browser" }] },
  android: { steps: [{ icon: EllipsisVertical, label: "Your browser's menu" }, { icon: SquarePlus, label: "Install or Add to Home screen" }] },
}

/** Shown before signing in, because on an iPhone the installed app has its own sign in. */
export const InstallGuide = ({ way, note, onSkip }: { way: InstallWay; note?: string; onSkip: () => void }) => {
  const isPromptReady = useSyncExternalStore(installPrompt.subscribe, installPrompt.isReady, () => false)
  const canPrompt = way === "android" && isPromptReady
  const [isInstalled, setIsInstalled] = useState(false)
  const [isLookingAtYou, setIsLookingAtYou] = useState(false)
  const { steps, target, hint } = GUIDES[way]

  useEffect(() => {
    const timer = setInterval(() => setIsLookingAtYou((is) => !is), 1500)
    return () => clearInterval(timer)
  }, [])

  // The owl stands beside the arrow, on the side with more room.
  const isOwlLeft = (target ?? 50) >= 50
  const side = isOwlLeft ? 1 : -1

  return (
    <div className="relative h-[100svh] bg-white overflow-hidden">
      <div className="mx-auto max-w-md px-6 pt-[max(2rem,env(safe-area-inset-top))] [@media(max-height:660px)]:pt-5">
        <h1 className="text-4xl [@media(max-height:660px)]:text-3xl font-black tracking-tighter uppercase italic leading-[0.95] text-balance">
          {isInstalled ? "Now open it from your home screen" : way === "in-app" ? "Open Unwise in your browser" : "Put Unwise on your home screen"}
        </h1>
        {!isInstalled && way !== "in-app" && (
          <p className="mt-3 text-base font-medium text-muted-foreground">
            {way === "android" ? "It opens like any other app." : "Do this first and you only sign in once."}
          </p>
        )}

        {canPrompt ? (
          <Button
            onClick={async () => setIsInstalled(await installPrompt.open())}
            className="mt-8 w-full h-14 bg-black text-white text-base font-bold rounded-xl hover:bg-gray-800"
          >
            Install
          </Button>
        ) : !isInstalled && (
          <ol className="mt-6 grid gap-3 [@media(max-height:660px)]:mt-4 [@media(max-height:660px)]:grid-cols-2">
            {steps.map(({ icon: Icon, label }, i) => (
              <motion.li
                key={label}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: 0.15 + i * 0.07, ease: [0.23, 1, 0.32, 1] }}
                className="flex items-center gap-4 [@media(max-height:660px)]:gap-2.5"
              >
                <span className={cn(
                  "h-11 w-11 shrink-0 rounded-xl border-2 border-black flex items-center justify-center",
                  i === 0 ? "bg-black text-white" : "bg-white"
                )}>
                  <Icon className="h-5 w-5" strokeWidth={2.5} />
                </span>
                <span className="text-lg font-bold leading-tight [@media(max-height:660px)]:text-sm">{label}</span>
              </motion.li>
            ))}
          </ol>
        )}
        {hint && !isInstalled && <p className="mt-4 text-sm font-medium text-muted-foreground">{hint}</p>}
        {note && <p className="mt-2 text-sm font-medium text-muted-foreground">{note}</p>}
        <button onClick={onSkip} className="mt-2 h-11 text-sm text-muted-foreground underline decoration-2 underline-offset-2 active:text-black">
          Continue in the browser
        </button>
      </div>

      {target === undefined ? (
        <Owl isBlack isFull className="absolute bottom-6 left-1/2 -translate-x-1/2 h-32 w-[116px]" />
      ) : (
        <div className="absolute inset-x-0 bottom-0 h-52 pointer-events-none">
          <div className="absolute bottom-4" style={{ left: `calc(${target}% - ${side * 108}px)`, transform: "translateX(-50%)" }}>
            <Owl
              isBlack
              isFull
              mood="pointing"
              look={isLookingAtYou ? { x: 0, y: 0 } : { x: side * 0.75, y: 0.7 }}
              pointsLeft={!isOwlLeft}
              className="h-44 w-[159px] [@media(max-height:660px)]:h-36 [@media(max-height:660px)]:w-[130px]"
            />
          </div>
          <div className="absolute bottom-2" style={{ left: `${target}%`, transform: "translateX(-50%)" }}>
            <ArrowDown className="h-14 w-14 animate-bounce motion-reduce:animate-none" strokeWidth={3} />
          </div>
        </div>
      )}
    </div>
  )
}
