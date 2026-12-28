"use client"

export const dynamic = "force-dynamic"

import { Suspense } from "react"
import { Dashboard } from "@/components/dashboard"
import { BottomNav } from "@/components/bottom-nav"
import { useAuth } from "@/contexts/auth-context"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardLoading } from "@/components/dashboard-loading"
import { WelcomeFilm } from "@/components/welcome-film"
import { filmWaits, markFilmSeen, shouldSeeFilm } from "@/lib/film"

function HomeContent() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [isFilmDone, setIsFilmDone] = useState(false)

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login")
    }
  }, [user, loading, router])

  if (loading) {
    return <DashboardLoading />
  }

  if (!user) {
    return null
  }

  return (
    <main className="min-h-screen pb-24">
      <Dashboard />
      <BottomNav />
      {!isFilmDone && shouldSeeFilm(user) && (
        <WelcomeFilm isWaiting={filmWaits.get()} onDone={() => { markFilmSeen(user.id); setIsFilmDone(true) }} onCreateGroup={() => { markFilmSeen(user.id); router.push("/groups/create") }} />
      )}
    </main>
  )
}

export default function Home() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <HomeContent />
    </Suspense>
  )
}
