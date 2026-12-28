"use client"

import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"
import { isGone } from "@/lib/api-error"

let globalQueryClient: QueryClient | null = null

export function getQueryClient(): QueryClient {
    if (!globalQueryClient) {
        // It assumes a connection until it hears otherwise, but the app can be opened without one.
        // The server has a navigator too, one that knows nothing about a connection.
        if (typeof window !== "undefined") onlineManager.setOnline(navigator.onLine)
        globalQueryClient = new QueryClient({
            defaultOptions: {
                queries: {
                    staleTime: 60 * 1000,
                    // Kept on the phone too, so nothing should be forgotten while the app is open.
                    gcTime: 14 * 24 * 60 * 60 * 1000,
                    refetchOnWindowFocus: false,
                    retry: (count, error) => count < 3 && !isGone(error),
                },
            },
        })
    }
    return globalQueryClient
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
    const [queryClient] = useState(() => getQueryClient())

    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    )
}
