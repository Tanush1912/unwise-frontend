"use client"

import { createContext, useContext, useEffect, useState } from "react"
import { User, Session } from "@supabase/supabase-js"
import { toast } from "sonner"
import { hasStoredSession, oauthReturn, supabase } from "@/lib/supabase"
import { useRouter, usePathname } from "next/navigation"
import { getQueryClient } from "@/components/providers/query-provider"
// Here because every page loads this, and the event it waits for comes early.
import "@/lib/install"
import { pendingInvite } from "@/lib/links"
import { isDemoMode, DEMO_USER } from "@/lib/demo-mode"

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
    const apply = (session: Session | null) => {
      if (!isActive) return
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    }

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
        if (attempt === 3) toast.loading("Waiting for a connection", { id: "reconnecting" })
        await new Promise((resolve) => {
          window.addEventListener("online", resolve, { once: true })
          setTimeout(resolve, Math.min(attempt * 1000, 5000))
        })
      }
    }
    restoreSession()

    // Asks the browser not to clear the session when the device runs low on space.
    navigator.storage?.persist?.()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session || event === "SIGNED_OUT") apply(session)
    })

    return () => {
      isActive = false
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
    const queryClient = getQueryClient()
    queryClient.clear()

    await supabase.auth.signOut()
    router.replace("/login")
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
