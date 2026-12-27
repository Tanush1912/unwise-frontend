"use client"

import { useEffect, useId, useState } from "react"
import { motion, Transition, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export type OwlMood = "idle" | "dizzy" | "watching" | "sure" | "dancing" | "pointing"

interface Direction {
  x: number
  y: number
}

const VIEW_BOX = "30 20 452 500"
/** Shared with the picture people send to each other. Pairs are left, then right. */
export const OWL_SHAPES = {
  wings: ["M108 226 C52 252 40 338 78 398 C112 384 134 312 128 236 Z", "M404 226 C460 252 472 338 434 398 C400 384 378 312 384 236 Z"],
  ears: ["M106 184 L110 62 L214 124 Z", "M406 184 L402 62 L298 124 Z"],
  body: "M92 158 Q92 112 138 112 H374 Q420 112 420 158 V300 A164 150 0 0 1 92 300 Z",
  beak: "M268 284 L222 346 H254 L246 396 L294 328 H262 Z",
  chest: [[172, 366], [340, 366], [202, 392], [310, 392], [231, 418], [281, 418]].map(([x, y]) => `M${x - 13} ${y} Q${x} ${y + 15} ${x + 13} ${y}`),
  feet: [196, 316].map((x) => `M${x} 440 V478 M${x} 474 L${x - 24} 494 M${x} 474 V498 M${x} 474 L${x + 24} 494`),
}
/** The head alone, as in the app icon, for small sizes. */
const HEAD_VIEW_BOX = "66 36 380 440"
/** How far a pupil can move from the middle of its eye. */
const REACH = 25
const CROSS_EYED: Direction[] = [{ x: 0.6, y: 0.8 }, { x: 0.6, y: -0.8 }]
/** Where sparks fly on landing, in degrees around the head. */
const SPARKS = [-160, -125, -90, -55, -20]
const CIRCLE = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI * 2)

const FOLLOW: Transition = { type: "spring", stiffness: 380, damping: 24 }
// Crouch, jump, land, settle. Everything that moves in the jump shares these moments.
const JUMP = 0.85
const JUMP_TIMES = [0, 0.18, 0.45, 0.68, 0.8, 1]
const jumpTransition: Transition = { duration: JUMP, times: JUMP_TIMES, ease: "easeInOut" }
/** One beat of the dance, in seconds. It sways one way and back over two. */
const BEAT = 0.46
const sway = (duration = BEAT * 2): Transition => ({ duration, repeat: Infinity, ease: "easeInOut" })
/** The eyes have their own routine over eight beats. It opens with the best move, as loading is often quick. */
const DANCE_STEPS = Array.from({ length: 129 }, (_, i) => i / 16)
const danceEye = (eye: number) => DANCE_STEPS.map((beat): Direction => {
  const angle = Math.PI * beat
  // A slow roll of the eyes, over the top and back underneath.
  if (beat < 2) return { x: -Math.cos(angle), y: -Math.sin(angle) }
  // Spinning in opposite directions.
  if (beat >= 4 && beat < 6) return { x: -Math.cos(angle * 2), y: Math.sin(angle * 2) * (eye === 0 ? -1 : 1) }
  // Looking at whichever wing is up.
  return { x: -Math.cos(angle), y: 0.32 - 0.32 * Math.cos(angle * 2) }
})
const DANCE_EYES = [danceEye(0), danceEye(1)]
/** Half closed for the eye roll, then a blink near the end. */
const DANCE_LIDS = { y: [-12, 24, 24, -12, -12, 85, -12, -12], times: [0, 0.3, 1.7, 2, 6.8, 7.05, 7.35, 8].map((beat) => beat / 8) }
/** Seconds from deciding until the owl lands, for whatever should happen on impact. */
export const LANDING = JUMP * 0.68

/** Now and then the owl blinks, glances somewhere, and goes back to being cross-eyed. */
const useIdle = (isIdle: boolean) => {
  const [glance, setGlance] = useState<Direction>()
  const [isBlinking, setIsBlinking] = useState(false)
  const [twitch, setTwitch] = useState(0)

  useEffect(() => {
    if (!isIdle) return
    let timer: ReturnType<typeof setTimeout>
    const wait = (ms: number, then: () => void) => { timer = setTimeout(then, ms) }
    const live = () => wait(900 + Math.random() * 1600, () => {
      setIsBlinking(true)
      wait(120, () => {
        setIsBlinking(false)
        const angle = Math.random() * Math.PI * 2
        setGlance({ x: Math.cos(angle), y: Math.sin(angle) })
        setTwitch((count) => count + 1)
        wait(800 + Math.random() * 800, () => { setGlance(undefined); live() })
      })
    })
    live()
    return () => {
      clearTimeout(timer)
      setGlance(undefined)
      setIsBlinking(false)
    }
  }, [isIdle])

  return { glance, isBlinking, twitch }
}

interface OwlProps {
  mood?: OwlMood
  /** Where to look when watching, sure or pointing. */
  look?: Direction
  /** Points with the wing on the left instead of the right. */
  pointsLeft?: boolean
  /** A black owl for white backgrounds. */
  isBlack?: boolean
  /** With wings and feet, and moving its whole body. */
  isFull?: boolean
  /** Small owls that are always on screen can hold still. */
  isAwake?: boolean
  className?: string
}

export const Owl = ({ mood = "idle", look, pointsLeft = false, isBlack = false, isFull = false, isAwake = true, className }: OwlProps) => {
  const clipId = useId()
  const isStill = !!useReducedMotion()
  const isSure = mood === "sure"
  const isDancing = mood === "dancing" && !isStill
  const { glance, isBlinking, twitch } = useIdle((mood === "idle" || mood === "pointing" || isSure) && isAwake && !isStill)
  const moves = isFull && !isStill

  const body = isBlack ? "fill-black stroke-black" : "fill-white stroke-white"
  const detail = isBlack ? "#fff" : "#000"
  const viewBox = isFull ? VIEW_BOX : HEAD_VIEW_BOX
  const lean = look && mood === "watching" ? look.x : 0
  // Owls tilt their whole head at things, some more than others.
  const tilt = mood === "idle" && glance ? glance.x * (twitch % 3 === 0 ? 15 : 6) : 0

  const stance = !moves ? {} : {
    idle: { rotate: tilt, x: 0, scaleX: 1, scaleY: 1 },
    dizzy: { rotate: [0, -7, 7, -7, 0], x: 0, scaleX: 1, scaleY: 1 },
    dancing: { rotate: [-11, 11, -11], x: [-9, 9, -9], scaleX: [1.06, 0.97, 1.06], scaleY: [0.92, 1.05, 0.92] },
    pointing: { rotate: pointsLeft ? -6 : 6, x: pointsLeft ? -5 : 5, scaleX: 1, scaleY: 1 },
    watching: { rotate: lean * -10, x: lean * 9, scaleX: 1.02, scaleY: 0.97 },
    sure: { rotate: 0, x: 0, scaleX: [1, 1.13, 0.92, 1.12, 0.98, 1], scaleY: [1, 0.8, 1.1, 0.84, 1.04, 1] },
  }[mood]
  const stanceTransition: Transition = {
    idle: { type: "spring", stiffness: 170, damping: 14 } as Transition,
    dizzy: { duration: 0.5, repeat: Infinity, ease: "easeInOut" } as Transition,
    dancing: { ...sway(), scaleX: sway(BEAT), scaleY: sway(BEAT) } as Transition,
    pointing: FOLLOW,
    watching: FOLLOW,
    sure: { ...jumpTransition, rotate: FOLLOW, x: FOLLOW } as Transition,
  }[mood]

  const lid = isBlinking ? 0.82 : mood === "watching" ? 0.4 : 0

  const bodyParts = (
    <svg viewBox={viewBox} className="absolute inset-0 h-full w-full overflow-visible">
      <defs>
        {[178, 334].map((cx, eye) => (
          <clipPath key={cx} id={`${clipId}${eye}`}>
            <circle cx={cx} cy="222" r="56" />
          </clipPath>
        ))}
      </defs>

      {isFull && [1, -1].map((side) => (
        <motion.path
          key={side}
          d={OWL_SHAPES.wings[side === 1 ? 0 : 1]}
          className={body}
          strokeWidth="10"
          strokeLinejoin="round"
          style={{ originX: side === 1 ? 0.72 : 0.28, originY: 0.04 }}
          animate={!moves ? {} : isSure
            ? { rotate: [0, -6, 96, 38, 88, 0].map((angle) => angle * side) }
            : mood === "pointing" && moves && (side === 1) === pointsLeft ? { rotate: [58 * side, 78 * side, 58 * side] }
            // One wing goes up as the other comes down.
            : isDancing ? { rotate: (side === 1 ? [92, 14, 92] : [14, 92, 14]).map((angle) => angle * side) }
            : { rotate: mood === "dizzy" ? 26 * side : mood === "watching" ? 5 * side : glance && !isSure && twitch % 3 === 1 ? 22 * side : 0 }}
          transition={isSure ? { duration: JUMP, times: [0, 0.16, 0.34, 0.48, 0.62, 1], ease: "easeInOut" } : isDancing ? sway() : mood === "pointing" ? sway(0.7) : FOLLOW}
        />
      ))}

      {[1, -1].map((side) => (
        <motion.path
          key={side}
          d={OWL_SHAPES.ears[side === 1 ? 0 : 1]}
          className={body}
          strokeWidth="16"
          strokeLinejoin="round"
          style={{ originX: side === 1 ? 0.3 : 0.7, originY: 1 }}
          animate={isStill || !isAwake ? {} : {
            // The ears trail behind the head, and one of them twitches when it glances around.
            rotate: isSure ? [0, -10, 12, -14, 4, 0].map((angle) => angle * side) :
              isDancing ? [9, -9, 9] :
              mood === "watching" ? lean * 9 - 5 * side :
              glance && twitch % 2 === (side === 1 ? 0 : 1) ? -9 * side : 0,
          }}
          transition={isSure ? jumpTransition : isDancing ? sway() : { type: "spring", stiffness: 240, damping: 11 }}
        />
      ))}

      <path
        d={OWL_SHAPES.body}
        className={body}
        strokeWidth="16"
        strokeLinejoin="round"
      />

      {isFull && OWL_SHAPES.chest.map((d) => (
        <path key={d} d={d} fill="none" stroke={detail} strokeWidth="6" strokeLinecap="round" />
      ))}

      {[178, 334].map((cx, eye) => {
        const { x, y } = (mood === "idle" ? glance : look) ?? CROSS_EYED[eye]
        const turn = eye === 0 ? 1 : -1
        return (
          <motion.g key={cx} animate={{ scale: isSure ? 1.09 : 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
            <circle cx={cx} cy="222" r="61" fill="#fff" stroke="#000" strokeWidth="18" />
            <g clipPath={`url(#${clipId}${eye})`}>
              <motion.g
                // `false` would skip the first animation, and the dance has only one.
                initial={isDancing ? { x: -REACH, y: 0 } : false}
                animate={mood === "dizzy" && !isStill
                  ? { x: CIRCLE.map((a) => Math.sin(a) * REACH * turn), y: CIRCLE.map((a) => Math.cos(a) * REACH), scale: 0.85 }
                  : isDancing ? { x: DANCE_EYES[eye].map((d) => d.x * REACH), y: DANCE_EYES[eye].map((d) => d.y * REACH), scale: 1.08 }
                  : { x: x * REACH * (isSure ? 0.7 : 1), y: y * REACH * (isSure ? 0.7 : 1), scale: isSure ? 1.2 : 1 }}
                transition={mood === "dizzy"
                  ? { duration: 0.42, repeat: Infinity, ease: "linear", scale: { duration: 0.2 } }
                  : isDancing ? { duration: BEAT * 8, repeat: Infinity, ease: "linear", scale: { duration: 0.2 } }
                  : { type: "spring", stiffness: 520, damping: 26 }}
              >
                <circle cx={cx} cy="222" r="25" fill="#000" />
                {isFull && <circle cx={cx + 9} cy="213" r="7" fill="#fff" />}
              </motion.g>
              <motion.path
                d={`M${cx - 80} 40 H${cx + 80} V166 Q${cx} 176 ${cx - 80} 166 Z`}
                fill={isBlack ? "#000" : "#fff"}
                stroke={detail}
                strokeWidth="9"
                initial={isDancing ? { y: -12 } : false}
                // Suspicious: the inner corners come down.
                animate={{ y: isDancing ? DANCE_LIDS.y : lid * 118 - 12, rotate: mood === "watching" ? 9 * turn : 0 }}
                transition={isDancing ? { duration: BEAT * 8, times: DANCE_LIDS.times, repeat: Infinity } : isBlinking ? { duration: 0.08 } : { type: "spring", stiffness: 420, damping: 30 }}
              />
            </g>
          </motion.g>
        )
      })}

      <motion.path
        d={OWL_SHAPES.beak}
        strokeWidth="8"
        strokeLinejoin="round"
        initial={false}
        animate={isSure && !isStill
          ? { fill: [detail, detail, "#FFD60A", "#FFD60A"], stroke: [detail, detail, "#FFD60A", "#FFD60A"], scale: [1, 1, 1.45, 1.1], rotate: [0, 0, -8, 0] }
          : { fill: detail, stroke: detail, scale: 1, rotate: 0 }}
        transition={isSure ? { duration: JUMP + 0.15, times: [0, 0.55, 0.68, 1], ease: "easeOut" } : { duration: 0.2 }}
      />
    </svg>
  )

  if (!isFull) return <span className={cn("relative block shrink-0", className)} aria-hidden>{bodyParts}</span>

  return (
    <div className={cn("relative shrink-0", className)} aria-hidden>
      <svg viewBox={viewBox} className="absolute inset-0 h-full w-full overflow-visible">
        <motion.ellipse
          cx="256" cy="500" rx="138" ry="13" className="fill-black/10"
          animate={!moves ? {} : isSure ? { scale: [1, 1.1, 0.6, 1.12, 1, 1] } : isDancing ? { scale: [1.05, 0.78, 1.05] } : { scale: 1 }}
          transition={isSure ? jumpTransition : isDancing ? sway(BEAT) : FOLLOW}
        />
        {isSure && !isStill && SPARKS.map((angle) => (
          <g key={angle} transform={`translate(256 250) rotate(${angle})`}>
            <motion.path
              d="M0 0 H34"
              stroke="#FFD60A"
              strokeWidth="15"
              strokeLinecap="round"
              initial={{ opacity: 0, x: 170, scaleX: 0.3 }}
              animate={{ opacity: [0, 1, 1, 0], x: [170, 215, 250, 262], scaleX: [0.3, 1.2, 1, 0.3] }}
              transition={{ duration: 0.5, delay: LANDING, ease: "easeOut" }}
            />
          </g>
        ))}
      </svg>
      <motion.div
        className="absolute inset-0"
        initial={isStill ? false : { y: -60, opacity: 0 }}
        animate={{ opacity: 1, y: isSure && moves ? [0, 0, -44, 0, 0, 0] : isDancing ? [0, -20, 0] : 0 }}
        // Slows into the top of the jump and falls faster, as gravity would.
        transition={isSure ? { duration: JUMP, times: JUMP_TIMES, ease: ["linear", "easeOut", "easeIn", "linear", "linear"] } :
          isDancing ? { duration: BEAT, repeat: Infinity, ease: ["easeOut", "easeIn"], opacity: { duration: 0.2 } } : { type: "spring", stiffness: 260, damping: 15, delay: 0.12 }}
      >
        <svg viewBox={viewBox} className="absolute inset-0 h-full w-full overflow-visible">
          {OWL_SHAPES.feet.map((d) => (
            <path
              key={d}
              d={d}
              className={isBlack ? "stroke-black" : "stroke-white"}
              strokeWidth="13"
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </svg>
        <motion.div className="absolute inset-0" style={{ originX: 0.5, originY: 0.9 }} animate={stance} transition={stanceTransition}>
          <div className="absolute inset-0 origin-[50%_90%] motion-safe:animate-[owl-breathe_2.8s_ease-in-out_infinite]">
            {bodyParts}
          </div>
        </motion.div>
      </motion.div>
    </div>
  )
}
