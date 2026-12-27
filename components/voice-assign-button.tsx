"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Mic, Square } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { isDemoMode } from "@/lib/demo-mode"
import { cn } from "@/lib/utils"
import { ReceiptItem } from "@/store/expense-store"

const MAX_SECONDS = 90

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
    try {
      // The browser asks for permission here the first time.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const chunks: Blob[] = []
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 })
      recorder.ondataavailable = (event) => chunks.push(event.data)
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        if (isMountedRef.current) assign(new Blob(chunks, { type: recorder.mimeType }))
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

  // The demo has no backend to listen with.
  if (isDemoMode() || typeof MediaRecorder === "undefined" || !navigator.mediaDevices) return null

  const isRecording = state === "recording"
  return (
    <Button
      onClick={isRecording ? () => recorderRef.current?.stop() : start}
      disabled={state === "starting" || state === "assigning"}
      className={cn(
        "w-full h-12 border-2 border-black font-bold text-base shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none",
        isRecording ? "bg-red-600 text-white hover:bg-red-700" : "bg-white text-black hover:bg-gray-100"
      )}
    >
      {isRecording ? (
        <>
          <Square className="h-4 w-4 mr-2 fill-current animate-pulse" />
          Stop
          <span className="ml-2 tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
        </>
      ) : state === "assigning" ? (
        <>
          <Loader2 className="h-5 w-5 mr-2 animate-spin" />
          Assigning items
        </>
      ) : (
        <>
          <Mic className="h-5 w-5 mr-2" />
          Say who had what
        </>
      )}
    </Button>
  )
}
