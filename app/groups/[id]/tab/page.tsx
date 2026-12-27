"use client"

import { useParams } from "next/navigation"
import { MemberTab } from "@/components/tab-pages"
import { useRouteId } from "@/hooks/use-route-id"

export default function TabPage() {
  return <MemberTab groupId={useRouteId(useParams<{ id: string }>().id)} />
}
