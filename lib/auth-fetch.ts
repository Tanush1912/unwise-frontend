import { lastChange } from "@/lib/last-change"
import { getAuthToken, BACKEND_URL } from './api-client'
import { ApiError, parseApiError } from './api-error'
import { isDemoMode, resolveDemoRequest } from './demo-mode'
import { hasStoredSession } from './supabase'

/** Whether the last request got through. The phone itself often believes that a dead Wi-Fi works. */
export const serverReach = {
  isReachable: true,
  listeners: new Set<() => void>(),
  set(isReachable: boolean) {
    if (isReachable === serverReach.isReachable) return
    serverReach.isReachable = isReachable
    serverReach.listeners.forEach((listener) => listener())
  },
  subscribe(listener: () => void) {
    serverReach.listeners.add(listener)
    return () => { serverReach.listeners.delete(listener) }
  },
}

/** Whether it is worth trying the server first, instead of keeping a change on this phone right away. */
export const canSend = () => navigator.onLine && serverReach.isReachable
/** How long someone waits for a change to be saved before it is kept on the phone. */
export const SAVES_WITHIN = 10_000

/** Nothing reached the server, as far as this phone can tell. */
export class OfflineError extends Error {
  constructor() {
    super('No connection. Please try again later.')
    this.name = 'OfflineError'
  }
}

/** Renewing an old session is tried for half a minute, which is too long to wait for. */
const TOKEN_WITHIN = 5_000
/** A dead Wi-Fi never answers. Only for loading, because the AI can take longer than this. */
const LOADS_WITHIN = 20_000

export interface AuthFetchOptions extends RequestInit {
  throwOnError?: boolean
  /** After how many milliseconds without an answer it counts as no connection. */
  within?: number
}

export const authFetch = async (
  url: string,
  options: AuthFetchOptions = {}
): Promise<Response> => {
  const { throwOnError = false, within, ...fetchOptions } = options

  // Demo mode: serve fixtures locally — no backend, no auth required.
  if (isDemoMode()) {
    return resolveDemoRequest(url, fetchOptions)
  }

  if (!navigator.onLine) throw new OfflineError()
  const token = await Promise.race([getAuthToken(), new Promise<null>((resolve) => setTimeout(resolve, TOKEN_WITHIN, null))])

  if (!token) {
    // An old session has to be renewed first, which takes a connection.
    if (hasStoredSession()) {
      serverReach.set(false)
      throw new OfflineError()
    }
    if (throwOnError) {
      throw new ApiError({ error: 'Not authenticated', code: 'AUTH_001' }, 401)
    }
    throw new Error('Not authenticated')
  }

  const isFormData = fetchOptions.body instanceof FormData

  let hasContentType = false
  if (fetchOptions.headers) {
    if (fetchOptions.headers instanceof Headers) {
      hasContentType = fetchOptions.headers.has('Content-Type') || fetchOptions.headers.has('content-type')
    } else if (Array.isArray(fetchOptions.headers)) {
      hasContentType = fetchOptions.headers.some(([key]) =>
        key.toLowerCase() === 'content-type'
      )
    } else {
      hasContentType = 'Content-Type' in fetchOptions.headers || 'content-type' in fetchOptions.headers
    }
  }

  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    ...(fetchOptions.headers instanceof Headers
      ? Object.fromEntries(fetchOptions.headers.entries())
      : Array.isArray(fetchOptions.headers)
        ? Object.fromEntries(fetchOptions.headers)
        : fetchOptions.headers || {}),
  }

  if (!isFormData && !hasContentType) {
    headers['Content-Type'] = 'application/json'
  }

  const cleanBackendUrl = (BACKEND_URL || '').replace(/\/$/, '')

  const absoluteUrl = url.startsWith('http')
    ? url
    : url.startsWith('/api')
      ? `${cleanBackendUrl}${url.substring(4)}`
      : url.startsWith('/')
        ? `${cleanBackendUrl}${url}`
        : `${cleanBackendUrl}/${url}`

  const limit = within ?? (!fetchOptions.method || fetchOptions.method === 'GET' ? LOADS_WITHIN : undefined)
  const controller = new AbortController()
  const stop = () => controller.abort()
  if (fetchOptions.signal?.aborted) stop()
  fetchOptions.signal?.addEventListener('abort', stop)
  let isTooLate = false
  const timer = limit && setTimeout(() => { isTooLate = true; stop() }, limit)
  const isChange = !!fetchOptions.method && fetchOptions.method !== 'GET'
  // Before too: a page that closes while this is on its way never sees the answer.
  if (isChange) lastChange.set()
  const response = await fetch(absoluteUrl, { ...fetchOptions, headers, signal: controller.signal }).catch((error) => {
    if (!isTooLate && !(error instanceof TypeError)) throw error
    serverReach.set(false)
    throw new OfflineError()
  }).finally(() => clearTimeout(timer))
  serverReach.set(true)
  if (isChange) lastChange.set()

  if (throwOnError && !response.ok) {
    const error = await parseApiError(response)

    if (response.status === 401) {
      if (typeof window !== 'undefined') {
        window.location.href = '/login'
      }
    }

    throw error
  }

  return response
}

export async function authFetchJson<T>(
  url: string,
  options: Omit<AuthFetchOptions, 'throwOnError'> = {}
): Promise<T> {
  const response = await authFetch(url, { ...options, throwOnError: true })
  return response.json()
}


export async function getErrorFromResponse(response: Response): Promise<{ error: string; code?: string; details?: string }> {
  try {
    return await response.json()
  } catch {
    return { error: 'An unexpected error occurred' }
  }
}
