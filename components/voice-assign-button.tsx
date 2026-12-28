"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Loader2, Mic, Square } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { isDemoMode } from "@/lib/demo-mode"
import { cn } from "@/lib/utils"
import { ReceiptItem } from "@/store/expense-store"

const MAX_SECONDS = 90
/** Quieter than any voice near a phone, on a scale up to 1. */
const SILENCE = 0.01
const NOTHING_HEARD = "I didn't hear anything. Is the microphone muted?"

/** Listens for the loudest moment. From a recording without any sound, the AI makes up who had what. */
const measureLoudness = (stream: MediaStream) => {
  try {
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let loudest = 0
    const timer = setInterval(() => {
      // A phone can hold this back, and then it says nothing about the sound.
      if (context.state !== "running") return
      hasMeasured = true
      analyser.getFloatTimeDomainData(samples)
      loudest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), loudest)
    }, 50)
    let hasMeasured = false
    return () => {
      clearInterval(timer)
      context.close().catch(() => {})
      return hasMeasured && loudest < SILENCE
    }
  } catch {
    return () => false
  }
}

interface VoiceAssignButtonProps {
  groupId: string
  items: ReceiptItem[]
  /** User IDs per item ID, only for the items the speaker covered. */
  onAssigned: (assignments: Record<string, string[]>) => void
}

export const VoiceAssignButton = ({ groupId, items, onAssigned }: VoiceAssignButtonProps) => {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "assigning">("idle")
  const [seconds, setSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const isMountedRef = useRef(true)
  const isCancelledRef = useRef(false)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      // Closing the drawer mid-recording has to release the microphone.
      recorderRef.current?.stream.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => {
    if (state !== "recording") return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [state])

  useEffect(() => {
    if (seconds >= MAX_SECONDS && recorderRef.current?.state === "recording") recorderRef.current.stop()
  }, [seconds])

  const assign = async (recording: Blob) => {
    setState("assigning")
    try {
      const formData = new FormData()
      formData.append("audio", recording, "recording")
      formData.append("items", JSON.stringify(items.map(({ name, price }) => ({ name, price }))))
      const response = await authFetch(`/api/groups/${groupId}/assign-items`, { method: "POST", body: formData })
      if (!response.ok) throw await parseApiError(response)
      const { assignments } = await response.json() as { assignments: Record<string, string[]> }
      if (!isMountedRef.current) return

      if (Object.keys(assignments).length === 0) {
        toast.error("Couldn't tell who had what. Try saying names and items.")
        return
      }
      onAssigned(Object.fromEntries(
        Object.entries(assignments).map(([index, userIds]) => [items[Number(index)].id, userIds])
      ))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.")
    } finally {
      if (isMountedRef.current) setState("idle")
    }
  }

  const start = async () => {
    setState("starting")
    isCancelledRef.current = false
    try {
      // The browser asks for permission here the first time.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!isMountedRef.current || isCancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const chunks: Blob[] = []
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 })
      const stopMeasuring = measureLoudness(stream)
      recorder.ondataavailable = (event) => chunks.push(event.data)
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const wasSilent = stopMeasuring()
        if (!isMountedRef.current || isCancelledRef.current) return
        if (wasSilent) {
          setState("idle")
          toast.error(NOTHING_HEARD)
        } else assign(new Blob(chunks, { type: recorder.mimeType }))
      }
      recorderRef.current = recorder
      recorder.start()
      setSeconds(0)
      setState("recording")
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ""
      toast.error(
        name === "NotAllowedError" ? "Microphone access is off. Allow it in your browser settings, then try again." :
          name === "NotFoundError" ? "No microphone found." :
            "Could not start recording."
      )
      setState("idle")
    }
  }

  const cancel = () => {
    isCancelledRef.current = true
    if (recorderRef.current?.state === "recording") recorderRef.current.stop()
    setState("idle")
  }

  // The demo has no backend to listen with.
  if (isDemoMode() || typeof MediaRecorder === "undefined" || !navigator.mediaDevices) return null

  return (
    <>
      <Button
        onClick={start}
        disabled={state !== "idle"}
        className="w-full h-12 border-2 border-black font-bold text-base shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none bg-white text-black hover:bg-gray-100"
      >
        <Mic className="h-5 w-5 mr-2" />
        Say who had what
      </Button>
      {state !== "idle" && createPortal(<VoiceStrip state={state} seconds={seconds} onCancel={cancel} onStop={() => recorderRef.current?.stop()} />, document.body)}
    </>
  )
}

interface VoiceStripProps {
  state: "starting" | "recording" | "assigning"
  seconds: number
  onCancel: () => void
  onStop: () => void
}

/** Stays on top of everything, because people scroll through the receipt while they talk. */
const VoiceStrip = ({ state, seconds, onCancel, onStop }: VoiceStripProps) => {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // A tap outside a drawer closes it, and this is outside.
    const keep = (event: Event) => event.stopPropagation()
    const strip = ref.current
    strip?.addEventListener("pointerdown", keep)
    return () => strip?.removeEventListener("pointerdown", keep)
  }, [])
  const isRecording = state === "recording"
  return (
    <div ref={ref} role="status" aria-live="polite" className={cn("pointer-events-auto fixed inset-x-0 top-0 z-[100] border-b-4 border-black pt-[env(safe-area-inset-top)]", isRecording ? "bg-red-600 text-white" : "bg-[#FFD60A] text-black")}>
      <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4">
        {isRecording ? <span className="h-3 w-3 shrink-0 rounded-full bg-white animate-pulse motion-reduce:animate-none" /> : <Loader2 className="h-5 w-5 shrink-0 animate-spin" />}
        <p className="min-w-0 flex-1 truncate font-black">
          {isRecording ? <><span className="max-[359px]:sr-only">Listening </span><span aria-hidden className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span></> : state === "starting" ? "Waiting for the microphone" : "Working out who had what"}
        </p>
        {state !== "assigning" && <button onClick={onCancel} className="h-11 px-3 font-bold underline underline-offset-4">Cancel</button>}
        {isRecording && <button onClick={onStop} className="flex h-11 items-center gap-2 rounded-xl border-2 border-black bg-white px-4 font-bold text-black"><Square className="h-4 w-4 fill-current" /> Stop</button>}
      </div>
    </div>
  )
}
