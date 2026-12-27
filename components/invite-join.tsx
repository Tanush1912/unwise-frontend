"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DashboardLoading } from "@/components/dashboard-loading"
import { InstallGuide } from "@/components/install-guide"
import { Owl } from "@/components/owl"
import { useAuth } from "@/contexts/auth-context"
import { useFollowLink } from "@/hooks/use-links"
import { ApiError } from "@/lib/api-error"
import { detectInstallWay, InstallWay, skipInstall } from "@/lib/install"
import { pendingInvite, SharedLink, usedInvites } from "@/lib/links"

/**
 * Takes someone from an invite to being in. An iPhone gives the installed app its own storage,
 * so the app is installed from this page, which its manifest makes the app's first page.
 */
export const InviteJoin = ({ kind, code, guestId }: SharedLink & { guestId?: string }) => {
  const router = useRouter()
  const { user, loading } = useAuth()
  const { mutate: follow } = useFollowLink()
  const [way, setWay] = useState<InstallWay | null>()
  const [problem, setProblem] = useState<string | null>(null)
  const hasStarted = useRef(false)

  useEffect(() => setWay(detectInstallWay()), [])

  useEffect(() => {
    if (loading || hasStarted.current) return
    if (user) {
      hasStarted.current = true
      pendingInvite.set(null)
      if (usedInvites.has(code, user.id)) return router.replace("/")
      follow({ kind, code, guestId }, {
        onSuccess: ({ path, message }) => {
          usedInvites.add(code, user.id)
          toast.success(message)
          router.replace(path)
        },
        onError: (error) => {
          // Trying again will not help when the invite itself is the problem.
          if (error instanceof ApiError && [400, 404, 409].includes(error.status)) usedInvites.add(code, user.id)
          setProblem(error.message)
        },
      })
      return
    }
    if (way === undefined) return
    // Android shares its storage with the installed app, so this works there too.
    pendingInvite.set(`${window.location.pathname}${window.location.search}`)
    if (way === null) router.replace("/login")
  }, [loading, user, way, kind, code, guestId, follow, router])

  if (problem) {
    return (
      <div className="min-h-[100svh] bg-white flex flex-col items-center justify-center gap-6 p-6 text-center">
        <Owl isBlack isFull className="h-40 w-[145px]" />
        <p className="max-w-xs text-xl font-black text-balance">{problem}</p>
        <Button onClick={() => router.replace("/")} className="h-14 w-full max-w-xs rounded-xl text-base font-bold">Open Unwise</Button>
      </div>
    )
  }
  if (!loading && !user && way) {
    return (
      <InstallGuide
        way={way}
        note="Already have Unwise? Open it and scan the code there."
        onSkip={() => {
          skipInstall()
          setWay(null)
        }}
      />
    )
  }
  return <DashboardLoading />
}
