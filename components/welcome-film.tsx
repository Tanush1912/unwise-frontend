"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const FILM = "/film/unwise-film.mp4"
/** The same film with fewer pixels, for a connection that cannot keep up. */
const SMALL = "/film/unwise-film-small.mp4"
const POSTER = "/film/unwise-film.jpg"
/** The very first picture, so that nothing jumps when it starts. */
const FIRST = "/film/unwise-film-start.jpg"
/** This long without a new picture, and it counts as broken. */
const STUCK_AFTER = 5000
/** One pause can be chance. After this long, or a second one, the smaller film goes on. */
const SLOW_AFTER = 1000
/** The last picture is Home, where the button would lie on the menu. */
const NO_SKIP_LAST = 2
/** A phone that leaves out more pictures than this share has too much work with the large film. */
const MOST_DROPPED = 0.2

interface WelcomeFilmProps {
  /** Starts with a tap instead of by itself. */
  isWaiting?: boolean
  /** After the last picture, or when somebody skips it. */
  onDone: () => void
}

/** Lies over the first screen, which its last picture shows too. */
export const WelcomeFilm = ({ isWaiting = false, onDone }: WelcomeFilmProps) => {
  const isStill = !!useReducedMotion()
  const videoRef = useRef<HTMLVideoElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const lastPictureRef = useRef<HTMLCanvasElement>(null)
  /** Chosen by hand, it plays even with less motion. */
  const [isWanted, setIsWanted] = useState(false)
  /** A phone that saves power refuses to start it, and a connection can break. */
  const [hasFailed, setHasFailed] = useState(false)
  /** Where the smaller film took over, in seconds. */
  const [smallFrom, setSmallFrom] = useState<number | null>(null)
  const [isEnding, setIsEnding] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)
  const isPlaying = !hasFailed && (isWanted || (!isStill && !isWaiting))
  const isFilmFirst = isWaiting && !isStill && !hasFailed

  const leave = () => setIsLeaving(true)
  useEffect(() => {
    if (!isLeaving) return
    // Not left to the end of the fade, which a phone in the background never reaches.
    const timer = setTimeout(onDone, isStill ? 0 : 450)
    return () => clearTimeout(timer)
  }, [isLeaving])

  useEffect(() => {
    const video = videoRef.current
    if (!isPlaying || !video) return
    // React leaves this out of the page, and without it iPhones do not start by themselves.
    video.muted = true
    // Anything else that goes wrong comes as an error of the video itself.
    video.play().catch((error: DOMException) => { if (error.name === "NotAllowedError") setHasFailed(true) })

    const goSmall = () => {
      const from = video.currentTime
      const canvas = lastPictureRef.current
      if (canvas && video.videoWidth > 0) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        canvas.getContext("2d")?.drawImage(video, 0, 0)
      }
      // Otherwise it goes on loading, and leaves too little for the smaller one.
      video.removeAttribute("src")
      video.load()
      setSmallFrom(from)
    }
    const slowDown = () => { if (smallFrom === null && video.currentTime > 0 && !document.hidden) goSmall() }
    // Not every phone can open the large film.
    const onError = () => { if (smallFrom === null) goSmall(); else setHasFailed(true) }
    video.addEventListener("error", onError)
    let pauses = 0
    const onWaiting = () => { if (video.currentTime > 0 && ++pauses > 1) slowDown() }
    video.addEventListener("waiting", onWaiting)

    let last = -1
    let movedAt = Date.now()
    const timer = setInterval(() => {
      const { totalVideoFrames, droppedVideoFrames } = video.getVideoPlaybackQuality()
      if (totalVideoFrames > 120 && droppedVideoFrames > totalVideoFrames * MOST_DROPPED) slowDown()
      // In the background nothing plays, and nothing is wrong.
      if (document.hidden || video.ended || video.currentTime !== last) {
        last = video.currentTime
        movedAt = Date.now()
      } else if (Date.now() - movedAt > STUCK_AFTER) setHasFailed(true)
      else if (Date.now() - movedAt > SLOW_AFTER) slowDown()
    }, 250)
    const onVisible = () => { if (!document.hidden && !video.ended) video.play().catch((error: DOMException) => { if (error.name === "NotAllowedError") setHasFailed(true) }) }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(timer)
      video.pause()
      video.removeEventListener("waiting", onWaiting)
      video.removeEventListener("error", onError)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [isPlaying, smallFrom])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") leave() }
    window.addEventListener("keydown", onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const box = boxRef.current
    box?.focus()
    // Opened from the settings, it lies outside of a drawer, which would close on the first tap.
    const keep = (event: Event) => event.stopPropagation()
    box?.addEventListener("pointerdown", keep)
    return () => {
      box?.removeEventListener("pointerdown", keep)
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = before
    }
  }, [])

  const playByHand = () => {
    setIsWanted(true)
    setHasFailed(false)
  }

  return createPortal(
    <motion.div
      ref={boxRef}
      role="dialog"
      aria-modal
      aria-label="Welcome to Unwise"
      tabIndex={-1}
      className="pointer-events-auto fixed inset-0 z-[90] flex justify-center bg-white text-black outline-none"
      initial={false}
      animate={{ opacity: isLeaving ? 0 : 1 }}
      transition={{ duration: isStill ? 0 : 0.22, delay: isStill ? 0 : 0.18, ease: "easeOut" }}
    >
      <p className="sr-only">
        A short film without sound. Four friends share a dinner, and one of them wants to split a lobster equally. The owl gives everyone what they had, takes them on a trip with several currencies, lets a friend join without an account, and finds out who forgot their wallet.
      </p>
      {/* As high as the screen. On a wide one it stays as narrow as a phone. */}
      <motion.div
        className="relative h-full w-full max-w-[56.25svh] overflow-hidden"
        initial={false}
        // Gone before Home appears: no phone has exactly the size of the last picture, and both at once look doubled.
        animate={{ opacity: isLeaving ? 0 : 1 }}
        transition={{ duration: isStill ? 0 : 0.18, ease: "easeOut" }}
      >
        {isPlaying ? (
          <>
            {/* Shows where the first film stopped, until the smaller one is there. */}
            <canvas ref={lastPictureRef} aria-hidden className="absolute inset-0 h-full w-full object-cover" />
            <video
              key={smallFrom === null ? "film" : "small"}
              ref={videoRef}
              src={smallFrom === null ? FILM : SMALL}
              poster={smallFrom === null ? FIRST : undefined}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              onLoadedMetadata={(event) => { if (smallFrom !== null) event.currentTarget.currentTime = smallFrom }}
              onTimeUpdate={({ currentTarget: { duration, currentTime } }) => setIsEnding(duration - currentTime < NO_SKIP_LAST)}
              onEnded={leave}
              aria-hidden
              className="absolute inset-0 h-full w-full object-cover"
            />
          </>
        ) : (
          <img src={POSTER} alt="" className="h-full w-full object-cover" />
        )}
        {isPlaying ? (
          <button
            onClick={leave}
            className={cn("absolute right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] h-12 min-w-20 rounded-xl border-2 border-black bg-white px-5 font-bold active:scale-[0.97] transition", isEnding && "invisible opacity-0")}
          >
            Skip
          </button>
        ) : (
          <div className="absolute inset-x-0 bottom-0 border-t-4 border-black bg-white px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            <Button onClick={isFilmFirst ? playByHand : leave} className="h-14 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800">{isFilmFirst ? "Play the film" : "Open Unwise"}</Button>
            <button onClick={isFilmFirst ? leave : playByHand} className="mt-1 h-11 w-full font-bold active:opacity-60">{isFilmFirst ? "Skip" : "Play the film"}</button>
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body
  )
}
