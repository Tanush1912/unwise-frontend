"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"
import { Play, Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FILM_HOSTS } from "@/lib/film"

const LARGE = "unwise-film.mp4"
/** For phones: a third of the size, and there nobody sees the difference. */
const SMALL = "unwise-film-small.mp4"
const POSTER = "unwise-film.jpg"
/** The very first picture, so that nothing jumps when it starts. */
const FIRST = "unwise-film-start.jpg"
/** This long without a new picture, and it counts as broken. */
const STUCK_AFTER = 10000
/** Turned on this early, the sound is worth beginning again for. */
const EARLY = 5
/** When the button in the film is there to be tapped. From here the last picture is Home, where Skip would lie on the menu. */
const BUTTON_FROM = 28.9
const CONTROL = "absolute bottom-[calc(env(safe-area-inset-bottom)+1rem)] flex h-12 items-center gap-2 rounded-xl border-2 border-black bg-white px-4 font-bold active:scale-[0.97] transition-transform"

interface WelcomeFilmProps {
  /** Starts with a tap instead of by itself. */
  isWaiting?: boolean
  /** After the last picture, or when somebody skips it. */
  onDone: () => void
  /** The film ends on this button. Without it, that is only a picture. */
  onCreateGroup?: () => void
}

/** Lies over the first screen, which its last picture shows too. */
export const WelcomeFilm = ({ isWaiting = false, onDone, onCreateGroup }: WelcomeFilmProps) => {
  const isStill = !!useReducedMotion()
  const videoRef = useRef<HTMLVideoElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // Not every device can open the large one, so the small one comes after it.
  const [sources] = useState(() => (window.innerWidth < 768 ? [SMALL] : [LARGE, SMALL]).flatMap((name) => FILM_HOSTS.map((host) => ({ host, name }))))
  const [tried, setTried] = useState(0)
  const { host, name } = sources[tried]
  const src = host + name
  const [isPosterHere, setIsPosterHere] = useState(false)
  /** Browsers only start a film by themselves when it is silent. */
  const [hasSound, setHasSound] = useState(false)
  /** Chosen by hand, it plays even with less motion. */
  const [isWanted, setIsWanted] = useState(false)
  /** A phone that saves power refuses to start it, and a connection can break. */
  const [hasFailed, setHasFailed] = useState(false)
  const [isAtButton, setIsAtButton] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)
  const isPlaying = !hasFailed && (isWanted || (!isStill && !isWaiting))

  const leave = () => {
    videoRef.current?.pause()
    setIsLeaving(true)
  }
  useEffect(() => {
    if (!isLeaving) return
    // Not left to the end of the fade, which a phone in the background never reaches.
    const timer = setTimeout(onDone, isStill ? 0 : 450)
    return () => clearTimeout(timer)
  }, [isLeaving])

  useEffect(() => {
    const video = videoRef.current
    if (!isPlaying || !video) return
    const start = () => video.play().catch((error: DOMException) => {
      if (error.name !== "NotAllowedError") return
      if (video.muted) return setHasFailed(true)
      // Better silent than not at all.
      video.muted = true
      setHasSound(false)
      start()
    })
    // React leaves this out of the page, and without it iPhones do not start by themselves.
    video.muted = !hasSound
    start()

    let last = -1
    let movedAt = Date.now()
    const timer = setInterval(() => {
      // In the background nothing plays, and nothing is wrong.
      if (document.hidden || video.ended || video.currentTime !== last) {
        last = video.currentTime
        movedAt = Date.now()
      } else if (Date.now() - movedAt > STUCK_AFTER) setHasFailed(true)
    }, 500)
    const onVisibility = () => {
      if (document.hidden) video.pause()
      else if (!video.ended) start()
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [isPlaying, src])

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

  const toggleSound = () => {
    const video = videoRef.current
    if (!video) return
    // On the video itself and right in the tap, or an iPhone does not allow it.
    video.muted = hasSound
    if (!hasSound && video.currentTime < EARLY) video.currentTime = 0
    video.play().catch(() => {})
    setHasSound(!hasSound)
  }
  const playByHand = () => {
    // Asked for, so it can be heard.
    setHasSound(true)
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
        A short film without words. Four friends share a dinner, and the one who had the lobster wants to split it equally. The owl gives everyone what they had, takes them on a trip with several currencies, lets a friend join without an account, and finds out who forgot their wallet.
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
            <video
              key={src}
              ref={videoRef}
              src={src}
              poster={host + FIRST}
              muted={!hasSound}
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              onTimeUpdate={(event) => setIsAtButton(event.currentTarget.currentTime >= BUTTON_FROM)}
              onEnded={leave}
              onError={() => (tried < sources.length - 1 ? setTried(tried + 1) : setHasFailed(true))}
              aria-hidden
              className="h-full w-full object-cover"
            />
            {/* Lies exactly on the button that the film draws. The film is as high as the box, so all of it is in percent of that. */}
            {isAtButton && onCreateGroup && (
              <button onClick={onCreateGroup} aria-label="Create a group" className="absolute top-[61.1%] left-1/2 h-[7.6%] w-[36.7svh] max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-2xl active:bg-white/20" />
            )}
            {!isAtButton && (
              <button onClick={toggleSound} aria-label={hasSound ? "Turn off the sound" : "Turn on the sound"} className={`${CONTROL} left-4`}>
                {hasSound ? <Volume2 className="h-5 w-5" strokeWidth={2.5} /> : <><VolumeX className="h-5 w-5" strokeWidth={2.5} /> Tap for sound</>}
              </button>
            )}
            {/* Over in a second anyway. */}
            {!isAtButton && <button onClick={leave} className={`${CONTROL} right-4 px-5`}>Skip</button>}
          </>
        ) : (
          <>
            <img src={FILM_HOSTS[isPosterHere ? 1 : 0] + POSTER} onError={() => setIsPosterHere(true)} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 border-t-4 border-black bg-white px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
              <Button onClick={playByHand} className="h-14 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800"><Play className="h-5 w-5 fill-current" /> Play the film</Button>
              <button onClick={leave} className="mt-1 h-11 w-full font-bold active:opacity-60">Skip</button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body
  )
}
