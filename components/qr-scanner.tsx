"use client"

import { useEffect, useRef, useState } from "react"
import { parseLink, SharedLink } from "@/lib/links"
import { cn } from "@/lib/utils"

/** Looks for one of our codes with the camera. The camera is off as soon as this is gone. */
export const QrScanner = ({ onLink }: { onLink: (link: SharedLink) => void }) => {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [isForeign, setIsForeign] = useState(false)
  const onLinkRef = useRef(onLink)
  onLinkRef.current = onLink

  useEffect(() => {
    let isActive = true
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout>

    const start = async () => {
      try {
        const [{ default: decodeQR }, camera] = await Promise.all([
          import("qr/decode.js"),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } }),
        ])
        stream = camera
        const video = videoRef.current
        if (!isActive || !video) return camera.getTracks().forEach((track) => track.stop())
        video.srcObject = camera
        await video.play()

        const canvas = document.createElement("canvas")
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!
        const look = () => {
          if (!isActive) return
          // Only the middle square is searched, at a size that old phones can keep up with.
          const side = Math.min(video.videoWidth, video.videoHeight)
          if (side > 0) {
            canvas.width = canvas.height = Math.min(side, 640)
            ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
            try {
              const link = parseLink(decodeQR(ctx.getImageData(0, 0, canvas.width, canvas.height)))
              if (link) return onLinkRef.current(link)
              setIsForeign(true)
            } catch {
              // No code in this picture.
            }
          }
          timer = setTimeout(look, 150)
        }
        look()
      } catch (error) {
        if (!isActive) return
        setProblem((error as Error).name === "NotAllowedError"
          ? "Unwise can't use the camera. Allow it in your phone's settings, then try again."
          : "The camera could not be started.")
      }
    }
    start()

    return () => {
      isActive = false
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-3xl border-4 border-black bg-black">
      <video ref={videoRef} playsInline muted className={cn("h-full w-full object-cover", problem && "hidden")} />
      {!problem && <div className="absolute inset-[14%] rounded-3xl border-4 border-[#FFD60A]" />}
      {(problem || isForeign) && (
        <p className={cn("absolute inset-x-6 text-center font-bold text-white", problem ? "top-1/2 -translate-y-1/2" : "bottom-3 text-sm")}>
          {problem ?? "That's not an Unwise code"}
        </p>
      )}
    </div>
  )
}
