"use client"

import { useRouter } from "next/navigation"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DashboardLoading } from "@/components/dashboard-loading"
import { BrokenLink } from "@/components/shared-group"
import { useSharedProfile } from "@/hooks/use-links"
import { agreedInvite } from "@/lib/links"
import { initialsOf } from "@/lib/names"

export const FriendInvite = ({ code }: { code: string }) => {
  const router = useRouter()
  const { data: profile, error } = useSharedProfile(code)
  if (error) return <BrokenLink message={error.message} />
  if (!profile) return <DashboardLoading />
  return (
    <main className="min-h-[100svh] bg-[#FFD60A] flex flex-col items-center justify-center gap-6 p-6 text-center">
      <Avatar className="h-32 w-32 border-4 border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
        <AvatarImage src={profile.avatar_url} className="object-cover" />
        <AvatarFallback className="bg-white text-4xl font-black">{initialsOf(profile.name, 1)}</AvatarFallback>
      </Avatar>
      <h1 className="max-w-sm text-4xl font-black italic uppercase tracking-tighter leading-[0.95] text-balance break-words">
        Split bills with {profile.name}
      </h1>
      <Button onClick={() => {
        agreedInvite.set(code)
        router.push(`/f/${code}/join`)
      }} className="h-14 w-full max-w-xs rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
        Add {profile.name.split(" ")[0]}
      </Button>
    </main>
  )
}
