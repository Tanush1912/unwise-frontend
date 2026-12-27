import type { Metadata } from "next"
import { FriendInvite } from "@/components/friend-invite"

export const metadata: Metadata = {
  title: "Unwise",
  description: "Split bills with a friend",
  // The address is the key, so it must not end up in search results or with other websites.
  robots: { index: false },
  referrer: "no-referrer",
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <FriendInvite code={(await params).code} />
}
