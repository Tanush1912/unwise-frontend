import { createClient, User } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials not configured. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY')
}

/** What Google or a link in an email sent back in the address. AuthProvider signs in with it. */
const returned = new URLSearchParams(typeof window === "undefined" ? "" : window.location.hash.slice(1))
export const oauthReturn = {
  isPending: returned.has("access_token") || returned.has("error"),
  accessToken: returned.get("access_token"),
  refreshToken: returned.get("refresh_token"),
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    // Would sign in as whoever is in the address, without asking.
    detectSessionInUrl: false,
  },
})

const STARTED = "unwise-sign-in-started"
const STARTED_WITHIN = 15 * 60 * 1000
/** Whether somebody on this device just went to Google. Anyone can send a link that signs in as them. */
export const signInStarted = {
  set: () => {
    try {
      localStorage.setItem(STARTED, String(Date.now()))
    } catch {
      // Then it asks when they come back.
    }
  },
  take: () => {
    try {
      const at = Number(localStorage.getItem(STARTED))
      localStorage.removeItem(STARTED)
      return Date.now() - at < STARTED_WITHIN
    } catch {
      return false
    }
  },
}

/** Whose sign-in it is. Only to show it: whether it is real turns out when it is used. */
export const personIn = (accessToken: string): { id?: string; email?: string } => {
  try {
    const { sub, email } = JSON.parse(atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
    return { id: sub, email }
  } catch {
    return {}
  }
}

const sessionKey = () => `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`
const readSession = () => {
  try {
    return localStorage.getItem(sessionKey())
  } catch {
    return null
  }
}

const SIGNS_OUT_WITHIN = 4000
/** Always signs out on this device. The client itself keeps the session when it cannot reach the server. */
export const endSession = async () => {
  await Promise.race([supabase.auth.signOut().catch(() => {}), new Promise((resolve) => setTimeout(resolve, SIGNS_OUT_WITHIN))])
  try {
    localStorage.removeItem(sessionKey())
  } catch {
    // Without storage there is no session to remove either.
  }
}

/**
 * Whether this device still has a session, even if it could not be renewed just now. The client
 * reports "no session" both when signed out and when the network is down.
 */
export const hasStoredSession = () => !!readSession()

/** Who was signed in on this device the last time, without asking the server. */
export const storedUser = (): User | null => {
  try {
    const user = JSON.parse(readSession() ?? "null")?.user
    return user?.id ? user : null
  } catch {
    return null
  }
}
