"use client"

import { useDeferredValue, useState } from "react"
import { useRouter } from "next/navigation"
import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"
import { ArrowLeft, ChevronRight, Search, Users } from "lucide-react"
import { GroupDetails, Expense, useGroups } from "@/hooks/use-groups"
import { authFetch, OfflineError } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { formatMoney } from "@/lib/currency"
import { savedPlace, savePlace } from "@/lib/place"
import { matchBill } from "@/lib/search"
import { Memories, memoriesQuery } from "@/hooks/use-memories"
import { NothingFound } from "@/components/nothing-found"
import { cn } from "@/lib/utils"

interface SearchResult {
  id: string
  group_id: string
  group_name: string
  description: string
  amount: number
  currency: string
  date: string
  paid_by: string
  /** The receipt line that matched, when the bill's own name did not. */
  item?: string
}

const DELAY = 200
const MOST = 50

/** The same search over the bills that this phone has, for when there is no connection. */
const searchPhone = (queryClient: QueryClient, query: string): SearchResult[] => {
  return queryClient.getQueriesData<{ group?: GroupDetails; expenses?: Expense[] }>({ queryKey: ["group"] }).flatMap(([, data]) => {
    if (!data?.group || !Array.isArray(data.expenses)) return []
    const memories = queryClient.getQueryData<Memories>(memoriesQuery(data.group.id).queryKey)
    return data.expenses.flatMap((e) => {
      const match = matchBill(e, query, memories?.[e.id])
      if (!match) return []
      return [{ id: e.id, group_id: data.group!.id, group_name: data.group!.name, description: e.description, amount: e.amount, currency: e.currency, date: e.date, paid_by: e.payers.map((p) => p.userName).join(" and "), item: match.item }]
    })
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, MOST)
}

export const SearchView = () => {
  const router = useRouter()
  const [text, setText] = useState(() => savedPlace<string>("search") ?? "")
  const query = useDeferredValue(text.trim())
  const queryClient = useQueryClient()
  const { data: results, isFetching, error } = useQuery({
    queryKey: ["search", query],
    queryFn: async ({ signal }) => {
      // Waits for a pause in typing. Another letter cancels this one.
      await new Promise((resolve) => setTimeout(resolve, DELAY))
      if (signal.aborted) return []
      try {
        const response = await authFetch(`/api/search?${new URLSearchParams({ q: query })}`, { signal })
        if (!response.ok) throw await parseApiError(response)
        return await response.json() as SearchResult[]
      } catch (error) {
        if (!(error instanceof OfflineError)) throw error
        return searchPhone(queryClient, query)
      }
    },
    networkMode: "always",
    enabled: query.length >= 2,
    placeholderData: (previous) => (query.length >= 2 ? previous : undefined),
    staleTime: 0,
  })

  const { data: groups = [] } = useGroups()
  const foundGroups = query.length >= 2 ? groups.filter((group) => group.name.toLowerCase().includes(query.toLowerCase())) : []

  return (
    <main className="min-h-screen bg-white pb-16">
      <header className="sticky top-0 z-20 bg-white border-b-4 border-black px-3 py-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="mx-auto max-w-2xl flex items-center gap-2">
          <button onClick={() => router.back()} aria-label="Back" className="h-11 w-11 shrink-0 flex items-center justify-center"><ArrowLeft className="h-5 w-5" /></button>
          <label className="flex-1 h-12 flex items-center gap-3 rounded-xl border-2 border-black px-4 focus-within:ring-2 focus-within:ring-black/20">
            <Search className="h-5 w-5 shrink-0" />
            <input
              autoFocus
              type="search"
              enterKeyHint="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                savePlace("search", e.target.value)
              }}
              placeholder="Pizza, Goa taxi, 450, Asha"
              aria-label="Search all groups"
              className="w-full min-w-0 bg-transparent text-base font-bold outline-none placeholder:font-medium [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
        </div>
      </header>

      <div className={cn("mx-auto max-w-2xl transition-opacity", isFetching && "opacity-60")}>
        {error ? <p className="p-12 text-center font-bold">{error.message}</p> : results?.length === 0 && foundGroups.length === 0 && !isFetching ? (
          <NothingFound query={query} />
        ) : (
          <ul className="divide-y-2 divide-black border-b-2 border-black empty:border-0">
            {foundGroups.map((group) => (
              <li key={group.id}>
                <button onClick={() => router.push(`/groups/${group.id}`)} className="w-full px-5 py-3.5 flex items-center gap-4 text-left active:bg-gray-100">
                  <Users className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-label="Group" />
                  <span className="flex-1 min-w-0 truncate font-bold">{group.name}</span>
                  <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={2.5} />
                </button>
              </li>
            ))}
            {results?.map((result) => (
              <li key={result.id}>
                <button onClick={() => router.push(`/expenses/${result.id}`)} className="w-full px-5 py-3.5 flex items-center gap-4 text-left active:bg-gray-100">
                  <span className="flex-1 min-w-0">
                    <span className="block truncate font-bold">{result.description}</span>
                    {result.item && <span className="block truncate text-sm font-semibold">{result.item}</span>}
                    <span className="block truncate text-sm text-muted-foreground">
                      {result.group_name}, {format(parseISO(result.date), "d MMM yyyy")}{result.paid_by && `, ${result.paid_by} paid`}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold">{formatMoney(result.amount, result.currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
