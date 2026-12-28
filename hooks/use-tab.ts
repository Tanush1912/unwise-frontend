import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { sendPublic, SharedGroup } from "@/hooks/use-links"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { supabase } from "@/lib/supabase"

export interface TabTile {
  id: string
  name: string
  emoji: string
  kind: "food" | "drink"
  /** How many each person had, by user ID. */
  counts: Record<string, number>
  /** One plate, shared by everyone on it. Another plate is another tile. */
  is_shared?: boolean
}

export interface Tab {
  id: string
  opened_at: string
  /** Goes up with every tap and removal. */
  version: number
  tiles: TabTile[]
  latest: { id: string; tile_id: string; user_id: string }[]
  /** The latest taps and removals that the counts already include, by the ID the app gave them. */
  recent: string[]
  people: SharedGroup["members"]
}

/** People reach a tab as members of the group, or with the group's link. */
export type TabSource = { groupId: string } | { code: string }

const request = async <T,>(source: TabSource, path = "", body?: unknown) => {
  if ("code" in source) return sendPublic<T>(`/groups/${source.code}/tab${path}`, body)
  const response = await authFetch(`/api/groups/${source.groupId}/tab${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) })
  if (!response.ok) throw await parseApiError(response)
  return await response.json() as T
}

const tabQuery = (source: TabSource) => ({
  queryKey: ["group", "groupId" in source ? source.groupId : source.code, "tab"],
  queryFn: () => request<Tab | null>(source),
})

/** Whether a tab is open, for screens that only point at it. */
export const useOpenTab = (groupId?: string) =>
  useQuery({ ...tabQuery({ groupId: groupId ?? "" }), enabled: !!groupId, retry: false, refetchInterval: 30_000 })

interface PendingTap {
  id: string
  tileId: string
  userIds: string[]
  change: 1 | -1
}

const UNSENT = "unwise-unsent-taps"
/** Keeps taps that have not reached the server, so closing the app without signal loses nothing. */
const unsentTaps = {
  get: (tabId: string): PendingTap[] => {
    try {
      const saved = JSON.parse(localStorage.getItem(UNSENT) ?? "null") as { tabId: string; taps: PendingTap[] } | null
      return saved?.tabId === tabId ? saved.taps : []
    } catch {
      return []
    }
  },
  set: (tabId: string, taps: PendingTap[]) => {
    try {
      if (taps.length > 0) localStorage.setItem(UNSENT, JSON.stringify({ tabId, taps }))
      else localStorage.removeItem(UNSENT)
    } catch {
      // Private windows can refuse storage. The taps are still sent while the page is open.
    }
  },
}

/** Longer than this without an answer means that there is no signal. */
const SLOW = 4000

/** Reloads at most this often, however fast the table is tapping. */
const RELOAD_GAP = 1200

export const useLiveTab = (source: TabSource) => {
  const queryClient = useQueryClient()
  const options = useMemo(() => tabQuery(source), [JSON.stringify(source)])
  const [isLive, setIsLive] = useState(false)
  const query = useQuery({
    ...options,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    // Other people's taps arrive as a nudge. Without that connection, asking has to do.
    refetchInterval: isLive ? 20_000 : 4_000,
  })
  const tab = query.data
  const [pending, setPending] = useState<PendingTap[]>([])

  const reload = useCallback(() => queryClient.invalidateQueries({ queryKey: options.queryKey }), [queryClient, options])
  const reloadTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lastReload = useRef(0)
  const channelRef = useRef<ReturnType<typeof supabase.channel>>(undefined)

  useEffect(() => {
    if (!tab?.id) return
    const channel = supabase
      .channel(`tab-${tab.id}`)
      .on("broadcast", { event: "changed" }, () => {
        if (reloadTimer.current) return
        reloadTimer.current = setTimeout(() => {
          reloadTimer.current = undefined
          lastReload.current = Date.now()
          reload()
        }, Math.max(0, lastReload.current + RELOAD_GAP - Date.now()))
      })
      .subscribe((status) => setIsLive(status === "SUBSCRIBED"))
    channelRef.current = channel
    return () => {
      clearTimeout(reloadTimer.current)
      reloadTimer.current = undefined
      channelRef.current = undefined
      supabase.removeChannel(channel)
    }
  }, [tab?.id, reload])

  const nudge = () => channelRef.current?.send({ type: "broadcast", event: "changed", payload: {} })

  const { mutate: send } = useMutation({
    // One at a time: on a bad connection, taking something back must not overtake having it.
    scope: { id: "tab-taps" },
    // The same ID on every try, so a bad connection cannot count a drink twice.
    mutationFn: ({ id, tileId, userIds, change }: PendingTap) =>
      request(source, change === 1 ? "/taps" : "/untap", { id, tile_id: tileId, user_ids: userIds }),
    // Keeps trying until there is signal. An answer from the server is final.
    retry: (_count, error) => !(error as { status?: number }).status,
    retryDelay: (count) => Math.min(1000 * 2 ** count, 8000),
    onSuccess: () => { nudge() },
    onError: (error) => toast.error(error.message),
    // Not awaited, or the next tap would have to wait for it.
    onSettled: (_data, _error, { id }) => {
      reload().then(() => setPending((list) => list.filter((tap) => tap.id !== id)))
    },
  })

  const change = (tileId: string, userIds: string[], by: 1 | -1) => {
    const tap = { id: crypto.randomUUID(), tileId, userIds, change: by }
    setPending((list) => [...list, tap])
    send(tap)
  }

  const tabId = tab?.id
  const resumedRef = useRef<string>(undefined)
  useEffect(() => {
    if (!tabId) return
    if (resumedRef.current !== tabId) {
      resumedRef.current = tabId
      const unsent = unsentTaps.get(tabId)
      if (unsent.length > 0) {
        setPending(unsent)
        unsent.forEach((tap) => send(tap))
        return
      }
    }
    unsentTaps.set(tabId, pending)
  }, [tabId, pending, send])

  const [isWaiting, setIsWaiting] = useState(false)
  const oldest = pending[0]?.id
  useEffect(() => {
    setIsWaiting(false)
    if (!oldest) return
    const timer = setTimeout(() => setIsWaiting(true), SLOW)
    return () => clearTimeout(timer)
  }, [oldest])

  const addTile = useMutation({
    /** Together with who ordered it, so that a lost connection never leaves it at zero. */
    mutationFn: (tile: Pick<TabTile, "id" | "name" | "emoji" | "kind" | "is_shared"> & { user_ids: string[] }) => request(source, "/tiles", tile),
    onSuccess: () => {
      nudge()
      return reload()
    },
    onError: (error) => toast.error(error.message),
  })

  // What this phone just did shows at once, unless the answer from the server already has it.
  const tiles = useMemo(() => tab?.tiles.map((tile) => {
    const counts = { ...tile.counts }
    pending.forEach((tap) => {
      if (tap.tileId !== tile.id || tab.recent.includes(tap.id)) return
      tap.userIds.forEach((id) => { counts[id] = Math.min(tile.is_shared ? 1 : Infinity, Math.max(0, (counts[id] ?? 0) + tap.change)) })
    })
    return { ...tile, counts }
  }) ?? [], [tab, pending])

  return { ...query, tab, tiles, isWaiting, isSending: pending.length > 0, change, addTile }
}

export const useOpenNewTab = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => request<Tab>({ groupId }, "", {}),
    onSuccess: (tab) => queryClient.setQueryData(tabQuery({ groupId }).queryKey, tab),
    onError: (error) => toast.error(error.message),
  })
}

export const useCloseTab = (groupId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => request({ groupId }, "/close", { id }),
    onSuccess: () => queryClient.setQueryData(tabQuery({ groupId }).queryKey, null),
  })
}

/** Which tile each line of the bill belongs to, by position. Only the clear ones. */
export const matchTab = (groupId: string, items: { name: string; price: number }[]) =>
  request<Record<number, string>>({ groupId }, "/match", { items })
