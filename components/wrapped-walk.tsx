"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Owl } from "@/components/owl"
import { Stop } from "@/lib/stops"
import { cn } from "@/lib/utils"

const WALK = 0.85
const PAUSE = 0.5
const START = 0.6
/** How long the whole walk takes, with a moment to look at the end. */
export const walkSeconds = (stops: number) => START + (stops - 1) * WALK + stops * PAUSE + 2

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)

/** The owl walks from stop to stop, and what happened there pops up as it arrives. */
export const Walk = ({ stops, isHeld }: { stops: Stop[]; isHeld: boolean }) => {
  const isStill = useReducedMotion()
  const boxRef = useRef<HTMLDivElement>(null)
  const owlRef = useRef<HTMLDivElement>(null)
  /** Seconds into the walk. Turning the phone draws it anew, but must not start it again. */
  const clockRef = useRef(0)
  const isHeldRef = useRef(isHeld)
  isHeldRef.current = isHeld
  const pathRefs = useRef<(SVGPathElement | null)[]>([])
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [arrived, setArrived] = useState(isStill ? stops.length - 1 : -1)

  useLayoutEffect(() => {
    const box = boxRef.current!
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const { width, height } = size
  // Room for the owl above the first stop and for half a photo below the last one.
  const top = 78
  const gap = (height - top - 44) / (stops.length - 1)
  const points = stops.map((_, i) => ({ x: width * (i % 2 ? 0.82 : 0.18), y: top + i * gap }))
  const photo = Math.min(92, gap * 0.86)

  useEffect(() => {
    if (!width) return
    const place = (x: number, y: number, tilt = 0) => {
      owlRef.current!.style.transform = `translate(${x}px, ${y}px) translate(-50%, -94%) rotate(${tilt}deg)`
    }
    if (isStill) return place(points.at(-1)!.x, points.at(-1)!.y)
    let last = performance.now()
    let shown = -1
    let frame = requestAnimationFrame(function step(now) {
      if (!isHeldRef.current) clockRef.current += (now - last) / 1000
      last = now
      const time = clockRef.current - START
      const index = Math.min(stops.length - 1, Math.max(0, Math.floor(time / (WALK + PAUSE))))
      const into = time - index * (WALK + PAUSE) - PAUSE
      if (time >= 0 && index > shown) {
        shown = index
        setArrived(index)
      }
      // A slow phone can skip the end of a stretch.
      pathRefs.current.slice(0, index).forEach((done) => { if (done) done.style.strokeDashoffset = "0" })
      const path = pathRefs.current[index]
      if (path && into > 0) {
        const progress = easeInOut(Math.min(1, into / WALK))
        path.style.strokeDashoffset = String(1 - progress)
        const { x, y } = path.getPointAtLength(progress * path.getTotalLength())
        place(x, y, Math.sin(into * 22) * 8)
      } else if (index < stops.length) {
        place(points[index].x, points[index].y)
      }
      if (time < stops.length * (WALK + PAUSE)) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [width, height, isStill])

  const isWalkingRight = arrived % 2 === 0
  return (
    <div ref={boxRef} className="relative flex-1 min-h-0 -mx-2">
      {width > 0 && (
        <>
          <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {points.slice(1).map((to, i) => {
              const from = points[i]
              const middle = (from.y + to.y) / 2
              const d = `M ${from.x} ${from.y} C ${from.x} ${middle + gap * 0.12}, ${to.x} ${middle - gap * 0.12}, ${to.x} ${to.y}`
              return (
                <g key={i} fill="none" strokeLinecap="round">
                  <path d={d} stroke="currentColor" strokeOpacity={0.28} strokeWidth={5} strokeDasharray="0.1 13" />
                  <path ref={(path) => { pathRefs.current[i] = path }} d={d} pathLength={1} stroke="#FFD60A" strokeWidth={6} strokeDasharray={1} strokeDashoffset={isStill ? 0 : 1} />
                </g>
              )
            })}
          </svg>
          {stops.map((stop, i) => {
            const isLeft = i % 2 === 0
            const hasArrived = arrived >= i
            return (
              <div key={i} className="absolute" style={{ left: points[i].x, top: points[i].y }}>
                <span className={cn("absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-black ring-[3px] transition-colors duration-200", hasArrived ? "bg-[#FFD60A] ring-[#FFD60A]" : "bg-black ring-white/40")} />
                <motion.div
                  className={cn("absolute flex items-center gap-2.5", isLeft ? "left-9 origin-left" : "right-9 flex-row-reverse text-right origin-right")}
                  // Leaves the other side of the path free.
                  style={{ width: width * 0.62, y: "-50%" }}
                  initial={isStill ? false : { opacity: 0, scale: 0.5 }}
                  animate={hasArrived ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.5 }}
                  transition={{ type: "spring", duration: 0.55, bounce: 0.4 }}
                >
                  {stop.photo && (
                    <img src={stop.photo} alt="" className="shrink-0 rounded-md border-4 border-white bg-white/20 object-cover shadow-lg" style={{ width: photo, height: photo, rotate: `${[-5, 4, -3, 6, -4, 3][i % 6]}deg` }} />
                  )}
                  <span className="min-w-0 text-[17px] font-black leading-tight line-clamp-3 break-words">{stop.name}</span>
                </motion.div>
              </div>
            )
          })}
          <div ref={owlRef} className="absolute left-0 top-0 z-10 origin-[50%_94%] will-change-transform">
            <Owl isFull look={{ x: isWalkingRight ? 0.7 : -0.7, y: 0.35 }} className="h-[4.75rem] w-[69px]" />
          </div>
        </>
      )}
    </div>
  )
}
