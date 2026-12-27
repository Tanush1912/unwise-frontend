import { createClient, User } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials not configured. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY')
}

/**
 * What Google sent back in the address, read before the client below removes it. If the network
 * drops at that moment the client gives up silently, so AuthProvider tries again from here.
 */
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
    detectSessionInUrl: true,
  },
})


const readSession = () => {
  try {
    return localStorage.getItem(`sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`)
  } catch {
    return null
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
