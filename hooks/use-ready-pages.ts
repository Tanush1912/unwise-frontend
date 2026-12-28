import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types"

/** Gets the pages that someone probably opens next ready while nothing else happens. */
export const useReadyPages = (paths: string[]) => {
  const router = useRouter()
  const list = paths.join()
  useEffect(() => {
    if (!list || !navigator.onLine) return
    // Safari has no requestIdleCallback.
    const timer = setTimeout(() => list.split(",").forEach((path) => router.prefetch(path, { kind: PrefetchKind.FULL })), 1200)
    return () => clearTimeout(timer)
  }, [list, router])
}
