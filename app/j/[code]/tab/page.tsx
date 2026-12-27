import type { Metadata } from "next"
import { GuestTab } from "@/components/tab-pages"

export const metadata: Metadata = {
  title: "Unwise",
  robots: { index: false },
  referrer: "no-referrer",
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <GuestTab code={(await params).code} />
}
