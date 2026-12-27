import type { Metadata } from "next"
import { SharedGroupView } from "@/components/shared-group"

export const metadata: Metadata = {
  title: "Unwise",
  description: "You have been invited to a group",
  // The address is the key, so it must not end up in search results or with other websites.
  robots: { index: false },
  referrer: "no-referrer",
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <SharedGroupView code={(await params).code} />
}
