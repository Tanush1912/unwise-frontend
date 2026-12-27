"use client"

import { useParams } from "next/navigation"
import { GroupDetailsPage } from "@/components/group-details-page"
import { BottomNav } from "@/components/bottom-nav"
import { useRouteId } from "@/hooks/use-route-id"

export default function GroupPage() {
  const groupId = useRouteId(useParams<{ id: string }>().id)
  return (
    <main className="min-h-screen pb-24">
      <GroupDetailsPage groupId={groupId} />
      <BottomNav />
    </main>
  )
}
