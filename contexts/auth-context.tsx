"use client"

import { createContext, useContext, useEffect, useState } from "react"
import { User, Session } from "@supabase/supabase-js"
import { toast } from "sonner"
import { endSession, hasStoredSession, oauthReturn, storedUser, supabase } from "@/lib/supabase"
import { forgetData, forgetOtherTickets, keepData, restoreData } from "@/lib/saved-data"
import { useRouter, usePathname } from "next/navigation"
import { getQueryClient } from "@/components/providers/query-provider"
// Here because every page loads this, and the event it waits for comes early.
import "@/lib/install"
import { pendingInvite } from "@/lib/links"
import { endDemo, isDemoMode, DEMO_USER } from "@/lib/demo-mode"

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => { },
  refreshUser: async () => { },
})

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    // Demo mode: inject a fixture user and never touch Supabase — works
    // with no backend and inside cross-site iframes.
    if (isDemoMode()) {
      setUser(DEMO_USER as unknown as User)
      setSession(null)
      setLoading(false)
      return
    }

    let isActive = true
    let stopKeeping = () => {}
    let shownUserId: string | undefined
    const known = storedUser()
    /** Whose data can still be on this phone. */
    let previousId = known?.id
    // One after the other: reading what is stored takes a moment, and in between someone else can
    // have signed in.
    let queue = Promise.resolve()
    const show = (next: User | null, session: Session | null) => (queue = queue.then(async () => {
      if (!isActive) return
      if (!next || next.id !== shownUserId) {
        const client = getQueryClient()
        stopKeeping()
        stopKeeping = () => {}
        // The next person on this phone must not see anything of the one before.
        if (shownUserId) client.clear()
        shownUserId = undefined
        if (previousId && previousId !== next?.id) await forgetData(previousId)
        if (next) await restoreData(client, next.id)
        if (!isActive) return
        previousId = shownUserId = next?.id
        if (next) stopKeeping = keepData(client, next.id)
        forgetOtherTickets(next?.id)
      }
      setSession(session)
      setUser(next)
      setLoading(false)
    }))
    const apply = (session: Session | null) => show(session?.user ?? null, session)

    // An installed app is often opened before the phone is back online. As long as this device
    // has a session, that means waiting for the network, not signing in again.
    const restoreSession = async () => {
      for (let attempt = 1; isActive; attempt++) {
        let { data: { session } } = await supabase.auth.getSession()
        const { isPending, accessToken, refreshToken } = oauthReturn
        if (!session && isPending && accessToken && refreshToken) {
          const { data } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
          session = data.session
        }

        const canRetry = hasStoredSession() || (isPending && !!accessToken && attempt < 5)
        if (session || !canRetry) {
          if (!session && isPending) toast.error("Google sign in didn't finish. Please try again.")
          // The client only removes the tokens from the address when its own first try worked.
          if (isPending) window.history.replaceState(null, "", window.location.pathname)
          oauthReturn.isPending = false
          toast.dismiss("reconnecting")
          apply(session)
          return
        }
        if (attempt === 3 && !shownUserId) toast.loading("Waiting for a connection", { id: "reconnecting" })
        await new Promise((resolve) => {
          window.addEventListener("online", resolve, { once: true })
          setTimeout(resolve, Math.min(attempt * 1000, 5000))
        })
      }
    }
    const start = async () => {
      // Shows what this phone knows at once. Whether the session is still good turns out later.
      // Not when someone just comes back from Google, because that can be another person.
      if (known && !oauthReturn.isPending) await show(known, null)
      await restoreSession()
    }
    start()

    // Asks the browser not to clear the session when the device runs low on space.
    navigator.storage?.persist?.()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session || event === "SIGNED_OUT") apply(session)
    })

    return () => {
      isActive = false
      stopKeeping()
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (loading) return
    // Shared links work without signing in.
    const isPublic = pathname === "/login" || /^\/[jf]\//.test(pathname)
    if (!user && !isPublic) router.push("/login")
    const invite = user && pathname === "/" && pendingInvite.get()
    if (invite) router.replace(invite)
  }, [loading, user, pathname, router])

  const signOut = async () => {
    // The real account in another tab has nothing to do with the demo.
    if (isDemoMode()) {
      endDemo()
      return window.location.replace("/login")
    }
    getQueryClient().clear()
    if (user) await forgetData(user.id)
    await endSession()
    // Something can have been stored while that took its time.
    if (user) await forgetData(user.id)
    // Loaded fresh, because the client would still have the session in memory.
    window.location.replace("/login")
  }

  const refreshUser = async () => {
    const { data: { user }, error } = await supabase.auth.getUser()
    if (!error && user) {
      setUser(user)
    }
  }

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}
