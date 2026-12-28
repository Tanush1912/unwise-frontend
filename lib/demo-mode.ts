// Client-side demo mode.
//
// Serves a consistent fixture dataset through the auth-fetch chokepoint so
// the full product UI works with no backend and no auth — including inside
// cross-site iframes, where third-party cookies are blocked and session
// auth can never succeed. Activated by ?demo=true (persisted for the
// session so in-app navigation keeps working).

const DEMO_FLAG = "unwise-demo"

export const isDemoMode = (): boolean => {
  if (typeof window === "undefined") return false
  try {
    if (new URLSearchParams(window.location.search).get("demo") === "true") {
      sessionStorage.setItem(DEMO_FLAG, "1")
      return true
    }
    return sessionStorage.getItem(DEMO_FLAG) === "1"
  } catch {
    return false
  }
}

export const endDemo = () => {
  try {
    sessionStorage.removeItem(DEMO_FLAG)
  } catch {
    // Then it was never remembered either.
  }
}

export const DEMO_USER = {
  id: "demo-user",
  email: "demo@unwise.app",
  user_metadata: { name: "Demo User", full_name: "Demo User" },
  app_metadata: {},
  aud: "authenticated",
  created_at: "2026-01-05T09:00:00Z",
}

/** The bills and answers of the demo are only loaded when someone looks at it. */
export const resolveDemoRequest = async (url: string, options?: RequestInit): Promise<Response> =>
  (await import("./demo-data")).resolveDemoRequest(url, options)
