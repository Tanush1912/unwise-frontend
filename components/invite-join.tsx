"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DashboardLoading } from "@/components/dashboard-loading"
import { InstallGuide } from "@/components/install-guide"
import { Owl } from "@/components/owl"
import { useAuth } from "@/contexts/auth-context"
import { useGroups } from "@/hooks/use-groups"
import { useFollowLink, useSharedGroup, useSharedProfile } from "@/hooks/use-links"
import { ApiError } from "@/lib/api-error"
import { detectInstallWay, InstallWay, skipInstall } from "@/lib/install"
import { agreedInvite, pendingInvite, SharedLink, usedInvites } from "@/lib/links"

const PAGE = "min-h-[100svh] flex flex-col items-center justify-center gap-6 p-6 text-center"

const JoinQuestion = ({ kind, code, guestId, userId, onJoin }: SharedLink & { guestId?: string; userId: string; onJoin: () => void }) => {
  const router = useRouter()
  const isGroup = kind === "j"
  const group = useSharedGroup(code, isGroup)
  const friend = useSharedProfile(code, !isGroup)
  const { data: myGroups } = useGroups()
  const isMember = !!group.data && !!myGroups?.some((g) => g.id === group.data.id)
  useEffect(() => {
    if (!isMember) return
    usedInvites.add(code, userId)
    router.replace(`/groups/${group.data?.id}`)
  }, [isMember, group.data?.id, code, userId, router])

  const error = isGroup ? group.error : friend.error
  const isGone = error instanceof ApiError && error.status === 404
  useEffect(() => {
    if (isGone) usedInvites.add(code, userId)
  }, [isGone, code, userId])
  if (error) return <Problem message={error.message} />
  if ((isGroup && (!group.data || !myGroups || isMember)) || (!isGroup && !friend.data)) return <DashboardLoading />
  const guest = group.data?.members.find((m) => m.id === guestId && m.is_guest)
  return (
    <main className={`${PAGE} bg-[#FFD60A]`}>
      <Owl isBlack isFull className="h-40 w-[145px]" />
      <h1 className="max-w-sm text-4xl font-black italic uppercase tracking-tighter leading-[0.95] text-balance break-words">
        {isGroup ? `Join ${group.data?.name}${guest ? ` as ${guest.name}` : ""}?` : `Split bills with ${friend.data?.name}?`}
      </h1>
      <Button onClick={onJoin} className="h-14 w-full max-w-xs rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">{isGroup ? "Join" : "Add"}</Button>
      <button onClick={() => router.replace("/")} className="h-11 font-bold underline underline-offset-4">Not now</button>
    </main>
  )
}

const Problem = ({ message }: { message: string }) => {
  const router = useRouter()
  return (
    <div className={`${PAGE} bg-white`}>
      <Owl isBlack isFull className="h-40 w-[145px]" />
      <p className="max-w-xs text-xl font-black text-balance">{message}</p>
      <Button onClick={() => router.replace("/")} className="h-14 w-full max-w-xs rounded-xl text-base font-bold">Open Unwise</Button>
    </div>
  )
}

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
  const [isAsking, setIsAsking] = useState(false)
  const hasStarted = useRef(false)

  useEffect(() => setWay(detectInstallWay()), [])

  const join = useCallback(() => {
    setIsAsking(false)
    const userId = user!.id
    follow({ kind, code, guestId }, {
      onSuccess: ({ path, message }) => {
        usedInvites.add(code, userId)
        toast.success(message)
        router.replace(path)
      },
      onError: (error) => {
        // A link that is gone stays gone. Anything else is worth another try.
        if (error instanceof ApiError && error.status === 404) usedInvites.add(code, userId)
        setProblem(error.message)
      },
    })
  }, [user, kind, code, guestId, follow, router])

  useEffect(() => {
    if (loading || hasStarted.current) return
    if (user) {
      hasStarted.current = true
      pendingInvite.set(null)
      // Someone who has just tapped Join means it, even if they left this group before.
      if (agreedInvite.take(code)) join()
      else if (usedInvites.has(code, user.id)) router.replace("/")
      else setIsAsking(true)
      return
    }
    if (way === undefined) return
    // Android shares its storage with the installed app, so this works there too.
    pendingInvite.set(`${window.location.pathname}${window.location.search}`)
    if (way === null) router.replace("/login")
  }, [loading, user, way, code, join, router])

  if (problem) return <Problem message={problem} />
  if (isAsking && user) return <JoinQuestion kind={kind} code={code} guestId={guestId} userId={user.id} onJoin={join} />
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
