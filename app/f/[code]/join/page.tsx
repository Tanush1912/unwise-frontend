import type { Metadata } from "next"
import { InviteJoin } from "@/components/invite-join"

interface PageProps {
  params: Promise<{ code: string }>
  searchParams: Promise<{ me?: string }>
}

export const generateMetadata = async ({ params, searchParams }: PageProps): Promise<Metadata> => {
  const { code } = await params
  const { me } = await searchParams
  return {
    title: "Unwise",
    manifest: `/f/${encodeURIComponent(code)}/manifest${me ? `?me=${encodeURIComponent(me)}` : ""}`,
    robots: { index: false },
    referrer: "no-referrer",
  }
}

export default async function Page({ params, searchParams }: PageProps) {
  const { code } = await params
  return <InviteJoin kind="f" code={code} guestId={(await searchParams).me} />
}
