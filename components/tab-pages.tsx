"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { QrCode, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CloseTab } from "@/components/close-tab"
import { CodeDrawer } from "@/components/code-drawer"
import { DashboardLoading } from "@/components/dashboard-loading"
import { LiveTab } from "@/components/live-tab"
import { Owl } from "@/components/owl"
import { sharedMe } from "@/components/shared-group"
import { useAuth } from "@/contexts/auth-context"
import { useGroupDetails } from "@/hooks/use-groups"
import { useSharedGroup } from "@/hooks/use-links"
import { TabTile, useOpenTab, useOpenNewTab } from "@/hooks/use-tab"

const ICON = "h-11 w-11 flex items-center justify-center active:opacity-60"

/** A group's tab for its members, who can also start and close it. */
export const MemberTab = ({ groupId }: { groupId: string }) => {
  const router = useRouter()
  const { user } = useAuth()
  const { data } = useGroupDetails(groupId)
  const { data: tab } = useOpenTab(groupId)
  const openTab = useOpenNewTab(groupId)
  const [isCodeOpen, setIsCodeOpen] = useState(false)
  /** What was on the tab when closing began. Others can keep tapping without moving the prices. */
  const [closing, setClosing] = useState<{ tiles: TabTile[]; version: number } | null>(null)

  if (!user || !data) return <DashboardLoading />
  const { group } = data
  if (closing && tab) return <CloseTab tabId={tab.id} tiles={closing.tiles} version={closing.version} group={group} onBack={() => setClosing(null)} />

  return (
    <>
      <LiveTab
        source={{ groupId }}
        title={group.name}
        meId={user.id}
        actions={
          <>
            <button onClick={() => setIsCodeOpen(true)} aria-label="Invite the table" className={ICON}><QrCode className="h-5 w-5" /></button>
            <button onClick={() => router.push(`/groups/${groupId}`)} aria-label="Leave the tab open" className={ICON}><X className="h-5 w-5" strokeWidth={2.5} /></button>
          </>
        }
        footer={(tiles, version, isSending) => (
          <Button onClick={() => setClosing({ tiles, version })} disabled={isSending} className="w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">Get the bill</Button>
        )}
        closed={
          <main className="min-h-[100svh] bg-[#FFD60A] flex flex-col items-center justify-center gap-6 p-6 text-center">
            <Owl isBlack isFull mood="dancing" className="h-48 w-[174px]" />
            <h1 className="text-5xl font-black italic uppercase tracking-tighter leading-[0.95]">Live tab</h1>
            <p className="max-w-xs text-lg font-bold text-balance">Everyone taps what they order. Scan the bill at the end, and it splits itself.</p>
            <Button onClick={() => openTab.mutate()} disabled={openTab.isPending} className="h-14 w-full max-w-xs rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">Open the tab</Button>
            <button onClick={() => router.back()} className="h-11 font-bold underline underline-offset-4">Not now</button>
          </main>
        }
      />
      <CodeDrawer isOpen={isCodeOpen} onClose={() => setIsCodeOpen(false)} group={group} />
    </>
  )
}

/** The same tab for people at the table who only have the link. */
export const GuestTab = ({ code }: { code: string }) => {
  const router = useRouter()
  const { data: group } = useSharedGroup(code)
  const [meId, setMeId] = useState<string | null>()
  useEffect(() => setMeId(sharedMe.get(code)), [code])

  const me = group?.hides_bills ? undefined : group?.members.find((m) => m.id === meId && m.is_guest)
  const shouldLeave = !!group && meId !== undefined && !me
  useEffect(() => {
    // Picking a name happens on the group's page.
    if (shouldLeave) router.replace(`/j/${code}`)
  }, [shouldLeave, code, router])

  if (!group || !me) return <DashboardLoading />
  const leave = <button onClick={() => router.push(`/j/${code}`)} aria-label="Back to the group" className={ICON}><X className="h-5 w-5" strokeWidth={2.5} /></button>
  return (
    <LiveTab
      source={{ code }}
      title={group.name}
      meId={me.id}
      actions={leave}
      closed={
        <main className="min-h-[100svh] bg-[#FFD60A] flex flex-col items-center justify-center gap-6 p-6 text-center">
          <Owl isBlack isFull className="h-48 w-[174px]" />
          <h1 className="text-4xl font-black italic uppercase tracking-tighter leading-[0.95]">The tab is closed</h1>
          <Button onClick={() => router.push(`/j/${code}`)} className="h-14 w-full max-w-xs rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">See what you owe</Button>
        </main>
      }
    />
  )
}
