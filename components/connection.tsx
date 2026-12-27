"use client"

import { useEffect, useSyncExternalStore } from "react"
import { usePathname, useRouter } from "next/navigation"
import { onlineManager, useQueryClient } from "@tanstack/react-query"
import { CloudOff } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Owl } from "@/components/owl"
import { useAuth } from "@/contexts/auth-context"
import { invalidateBalances, useWaiting } from "@/hooks/use-groups"
import { authFetch, serverReach } from "@/lib/auth-fetch"
import { questionOf } from "@/components/waiting"
import { keepAppOnPhone, reportStart } from "@/lib/offline-shell"
import { loadOutbox, sendOutbox, useOutbox } from "@/lib/outbox"

const useIsOnline = () => {
  const isOnline = useSyncExternalStore((onChange) => onlineManager.subscribe(onChange), () => onlineManager.isOnline(), () => true)
  const isReachable = useSyncExternalStore(serverReach.subscribe, () => serverReach.isReachable, () => true)
  return isOnline && isReachable
}

/** Instead of an empty list, when this phone has never loaded it. */
export const NotOnPhone = ({ onRetry }: { onRetry: () => void }) => {
  const isOnline = useIsOnline()
  return (
  <div className="flex min-h-[70svh] flex-col items-center justify-center gap-5 p-6 text-center">
    <Owl isBlack isFull className="h-36 w-[130px]" />
    <p className="text-xl font-black">{isOnline ? "Could not load this" : "No connection"}</p>
    <Button onClick={onRetry} className="h-12 rounded-xl px-6 font-bold">Try again</Button>
  </div>
  )
}

/** For what the phone still shows after loading the newest failed. */
export const OldData = ({ onRetry }: { onRetry: () => void }) => {
  // "No connection" says it already.
  if (!useIsOnline()) return null
  return (
    <button onClick={onRetry} className="flex w-full items-center justify-between gap-3 border-b-2 border-black bg-[#FFF6CC] px-5 py-3 text-left font-bold active:opacity-70 transition-opacity">
      <span>This may be out of date</span> <span className="underline underline-offset-4">Try again</span>
    </button>
  )
}

const TRY_EVERY = 5_000

/** Sends what was changed without a connection as soon as there is one. */
const useSendWaiting = () => {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const router = useRouter()
  const count = useWaiting().filter((item) => !item.problem).length

  useEffect(() => { loadOutbox() }, [])
  // Also for what another window of the app has sent.
  const arrived = useOutbox((outbox) => outbox.arrived)
  useEffect(() => {
    if (arrived.length === 0) return
    // Several arrive one after the other.
    const timer = setTimeout(() => { invalidateBalances(queryClient) }, 300)
    return () => clearTimeout(timer)
  }, [arrived, queryClient])
  useEffect(() => {
    if (!user || count === 0) return
    const send = async () => {
      if (!navigator.onLine) return
      const { count: sent, problems, refused } = await sendOutbox(user.id)
      // The question itself is on the group's page, and that can be anywhere from here.
      problems.forEach((item) => toast(questionOf(item), { duration: 10_000, action: { label: "Decide", onClick: () => router.push(`/groups/${item.groupId}`) } }))
      refused.forEach((message) => toast.error(message))
      if (sent === 0) return
      toast.success(sent === 1 ? "Your bill is saved for everyone now" : `Your ${sent} bills are saved for everyone now`)
    }
    send()
    // The phone cannot always tell that the connection is back.
    const timer = setInterval(send, TRY_EVERY)
    const onShow = () => { if (document.visibilityState === "visible") send() }
    window.addEventListener("online", send)
    document.addEventListener("visibilitychange", onShow)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", send)
      document.removeEventListener("visibilitychange", onShow)
    }
  }, [user?.id, count, queryClient, router])
}

/** Says when there is no connection, and keeps the newest version of the app on the phone. */
export const Connection = () => {
  const isOnline = useIsOnline()
  const pathname = usePathname()
  useSendWaiting()

  useEffect(() => {
    if (isOnline) return
    // Otherwise the bar would stay until someone happens to load something.
    const timer = setInterval(() => { authFetch("/api/currencies").catch(() => {}) }, 2 * TRY_EVERY)
    return () => clearInterval(timer)
  }, [isOnline])

  useEffect(() => {
    reportStart()
    // After the first screen is there.
    const timer = setTimeout(keepAppOnPhone, 4000)
    const onShow = () => { if (document.visibilityState === "visible") keepAppOnPhone() }
    document.addEventListener("visibilitychange", onShow)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onShow)
    }
  }, [])

  // The live tab says it in its own way.
  if (isOnline || pathname.endsWith("/tab")) return null
  return (
    <p role="status" className="sticky top-0 z-[60] flex items-center justify-center gap-2 bg-black px-4 pt-[calc(env(safe-area-inset-top)+0.375rem)] pb-1.5 text-sm font-bold text-white">
      <CloudOff className="h-4 w-4" strokeWidth={2.5} /> No connection
    </p>
  )
}
