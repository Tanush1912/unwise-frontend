import { localTime } from "@/lib/utils"
import { useEffect, useMemo } from "react"
import {
    QueryClient,
    useQuery,
    useMutation,
    useQueryClient,
} from "@tanstack/react-query"
import { authFetch, canSend, OfflineError, SAVES_WITHIN } from "@/lib/auth-fetch"
import { useOutbox, wait, Waiting } from "@/lib/outbox"
import { fromBody, SavedExpense } from "@/lib/outbox-merge"
import { parseApiError } from "@/lib/api-error"
import type { GroupType } from "@/components/group-type-picker"
import type { SavedAdjustment } from "@/lib/bill"
import { useAuth } from "@/contexts/auth-context"
import { CurrencyAmount, Debt, DEFAULT_CURRENCY, Payment } from "@/lib/currency"
import { DefaultSplit } from "@/lib/split"
import { Couples } from "@/lib/couples"
import { fetchFriends } from "@/hooks/use-friends"
import { keepTicketsOf } from "@/lib/ticket-files"
import { ticketsQuery } from "@/hooks/use-tickets"
import { memoriesQuery } from "@/hooks/use-memories"

interface BackendMember {
    id: string
    name?: string
    avatar_url?: string
    avatar?: string
    is_placeholder?: boolean
}

interface BackendGroup {
    id: string
    name: string
    members?: BackendMember[]
    avatar_url?: string
    avatar?: string
    default_currency?: string
    default_split?: DefaultSplit
    couples?: Couples
}

interface BackendTransaction {
    id: string
    description: string
    total_amount: number
    currency?: string
    /** Missing when nobody is recorded as the payer. */
    paid_by_user?: {
        id: string
        name?: string
    }
    date: string
    time?: string
    type?: string
    user_share?: number
    user_net_amount?: number
    user_is_owed?: boolean
    user_is_lent?: boolean
    user_is_payer?: boolean
    user_is_recipient?: boolean
    explanation?: string
    splits?: Array<{
        user_id: string
        user_name?: string
        amount: number
    }>
    payers?: Array<{
        user_id: string
        user_name?: string
        amount_paid: number
    }>
    receipt_image_url?: string
    receipt_url?: string
    receipt_image?: string
    receipt_items?: Array<{
        id?: string
        name: string
        price: number
        assignments?: Array<{ user_id: string }>
    }>
    tax?: number
    cgst?: number
    sgst?: number
    service_charge?: number
    created_at: string
    date_iso?: string
    group_id?: string
    category?: string
    user_id?: string
    recurring_id?: string
}

export interface Member {
    id: string
    name: string
    avatar_url?: string
    is_placeholder?: boolean
    claimed_by?: string | null
    claimed_at?: string | null
}

export interface Group {
    id: string
    name: string
    memberCount: number
    avatar_url?: string
    currency: string
}

export interface GroupDetails extends Group {
    members: Member[]
    debts: Debt[]
    couples: Couples
    defaultSplit?: DefaultSplit
}

export interface Expense {
    id: string
    description: string
    amount: number
    currency: string
    paidBy: {
        id: string
        name: string
    }
    date: string
    time?: string
    type: "expense" | "repayment"
    expense_type?: string
    user_share: number
    user_net_amount: number
    user_is_owed: boolean
    user_is_lent: boolean
    user_is_payer: boolean
    user_is_recipient: boolean
    splits: Array<{
        userId: string
        userName: string
        amount: number
    }>
    category?: string
    receiptImage?: string
    receipt_items?: Array<{
        id?: string
        name: string
        price: number
        assignedUsers: string[]
    }>
    tax?: number
    cgst?: number
    sgst?: number
    service_charge?: number
    /** Discounts, charges and taxes, as the server stores them. */
    adjustments?: SavedAdjustment[]
    explanation?: string
    payers: Array<{
        userId: string
        userName: string
        amount: number
    }>
    created_at: string
    full_date: string
    group_id?: string
    recurring_id?: string
    /** The bill as the server stores it, to edit it without a connection. */
    saved?: SavedExpense
    /** The server does not have this version yet. */
    isWaiting?: boolean
}

export const fetchGroups = async (userId?: string) => {
    const response = await authFetch("/api/groups")
    if (!response.ok) {
        throw await parseApiError(response)
    }
    const backendGroups = await response.json() as BackendGroup[]

    return backendGroups.map((group) => ({
        id: group.id,
        name: group.name,
        memberCount: group.members?.length || 0,
        avatar_url: group.avatar_url || group.avatar,
        currency: group.default_currency || DEFAULT_CURRENCY,
    })) as Group[]
}

export const useGroups = () => {
    const { user } = useAuth()

    return useQuery({
        queryKey: ["groups", user?.id],
        queryFn: () => fetchGroups(user?.id),
        enabled: !!user?.id,
    })
}

export const fetchGroupDetails = async (groupId: string, userId?: string) => {
    const [groupRes, balancesRes, transactionsRes] = await Promise.all([
        authFetch(`/api/groups/${groupId}`),
        authFetch(`/api/groups/${groupId}/balances`),
        authFetch(`/api/groups/${groupId}/transactions`),
    ])

    // Showing "settled up" because a request failed would be worse than showing an error.
    for (const res of [groupRes, balancesRes, transactionsRes]) {
        if (!res.ok) throw await parseApiError(res)
    }

    const groupData = await groupRes.json() as BackendGroup
    const { debts } = await balancesRes.json() as { debts: Debt[] }
    const transactionsData = await transactionsRes.json() as BackendTransaction[]

    const members = (groupData.members || []).map((m) => ({
        id: m.id,
        name: m.name,
        avatar_url: m.avatar_url,
        is_placeholder: m.is_placeholder,
    }))

    const expenses: Expense[] = transactionsData.map((tx) => {
        const receiptItems = tx.receipt_items?.map((item) => ({
            id: item.id || Math.random().toString(),
            name: item.name,
            price: item.price,
            assignedUsers: item.assignments?.map((a) => a.user_id) || []
        })) || undefined

        return {
            id: tx.id,
            description: tx.description,
            amount: tx.total_amount,
            currency: tx.currency || DEFAULT_CURRENCY,
            paidBy: {
                id: tx.paid_by_user?.id || "unknown",
                name: tx.paid_by_user?.name || "Unknown",
            },
            date: tx.date,
            time: tx.time,
            type: (tx.type?.toLowerCase() === "repayment" || tx.type?.toUpperCase() === "PAYMENT") ? "repayment" : "expense",
            expense_type: tx.type,
            user_share: Math.abs(tx.user_share || 0),
            user_net_amount: tx.user_net_amount ?? 0,
            user_is_owed: tx.user_is_owed || false,
            user_is_lent: tx.user_is_lent || false,
            user_is_payer: tx.user_is_payer || false,
            user_is_recipient: tx.user_is_recipient || false,
            explanation: tx.explanation,
            splits: (tx.splits || []).map((split) => ({
                userId: split.user_id,
                userName: split.user_name || "Unknown",
                amount: split.amount,
            })),
            receiptImage: (() => {
                const url = tx.receipt_image_url || tx.receipt_url || tx.receipt_image;
                return url;
            })(),
            receipt_items: receiptItems,
            tax: tx.tax,
            cgst: tx.cgst,
            sgst: tx.sgst,
            service_charge: tx.service_charge,
            payers: (tx.payers || []).map((p) => ({
                userId: p.user_id,
                userName: p.user_name || members.find((m) => m.id === p.user_id)?.name || "Someone who left",
                amount: p.amount_paid,
            })),
            created_at: tx.created_at,
            full_date: tx.date_iso || tx.date,
            group_id: groupId,
            recurring_id: tx.recurring_id,
            saved: tx as unknown as SavedExpense,
        }
    })

    return {
        group: {
            id: groupData.id,
            name: groupData.name,
            memberCount: members.length,
            members,
            debts,
            avatar_url: groupData.avatar_url || groupData.avatar,
            currency: groupData.default_currency || DEFAULT_CURRENCY,
            defaultSplit: groupData.default_split,
            couples: groupData.couples ?? [],
        } as GroupDetails,
        expenses,
    }
}

/** A bill that only this phone knows, looking like one from the server. */
const waitingExpense = (saved: SavedExpense, members: Member[], userId?: string): Expense => {
    const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Someone who left"
    const paid = saved.payers?.find((p) => p.user_id === userId)?.amount_paid ?? 0
    const share = saved.splits?.find((s) => s.user_id === userId)?.amount ?? 0
    const net = Math.round((paid - share) * 100) / 100
    const payerId = saved.payers?.[0]?.user_id ?? "unknown"
    return {
        id: saved.id,
        description: saved.description,
        amount: saved.total_amount,
        currency: saved.currency,
        paidBy: { id: payerId, name: nameOf(payerId) },
        date: saved.date,
        full_date: saved.date_iso,
        time: saved.date_iso.slice(11, 16),
        type: "expense",
        expense_type: saved.split_method,
        user_share: share,
        user_net_amount: net,
        user_is_owed: net > 0,
        user_is_lent: net > 0,
        user_is_payer: paid > 0,
        user_is_recipient: false,
        splits: (saved.splits ?? []).map((s) => ({ userId: s.user_id, userName: nameOf(s.user_id), amount: s.amount })),
        payers: (saved.payers ?? []).map((p) => ({ userId: p.user_id, userName: nameOf(p.user_id), amount: p.amount_paid })),
        receiptImage: saved.receipt_image_url,
        receipt_items: saved.receipt_items?.map((item) => ({ id: item.id, name: item.name, price: item.price, assignedUsers: (item.assignments ?? []).map((a) => a.user_id) })),
        created_at: saved.date_iso,
        group_id: saved.group_id,
        recurring_id: saved.recurring_id,
        saved,
        isWaiting: true,
    }
}

const withWaiting = (expenses: Expense[], waiting: Waiting[], members: Member[], userId?: string) => {
    if (waiting.length === 0) return expenses
    const gone = new Set(waiting.map((item) => item.expenseId))
    const changed = waiting.filter((item) => item.body).map((item) => waitingExpense(fromBody(item.body!, item.expenseId, item.base), members, userId))
    return [...changed, ...expenses.filter((e) => !gone.has(e.id))].sort((a, b) => new Date(b.full_date).getTime() - new Date(a.full_date).getTime())
}

/** What this person changed in a group and could not send yet. */
export const useWaiting = (groupId?: string) => {
    const { user } = useAuth()
    const items = useOutbox((outbox) => outbox.items)
    return useMemo(() => items.filter((item) => item.userId === user?.id && (!groupId || item.groupId === groupId)), [items, user?.id, groupId])
}

export const useGroupDetails = (groupId?: string, options?: { staleTime: number }) => {
    const { user } = useAuth()
    const waiting = useWaiting(groupId)

    const query = useQuery({
        queryKey: ["group", groupId, user?.id],
        queryFn: async () => {
            if (!groupId) return null
            return fetchGroupDetails(groupId, user?.id)
        },
        enabled: !!groupId && !!user?.id,
        ...options,
    })
    const arrived = useOutbox((outbox) => outbox.arrived)
    const data = useMemo(() => {
        if (!query.data) return query.data
        // What was just sent stays on the screen until the list with it has been loaded.
        const notLoaded = arrived.filter((item) => item.groupId === groupId && item.userId === user?.id && item.at > query.dataUpdatedAt && !waiting.some((other) => other.expenseId === item.expenseId))
        return { ...query.data, expenses: withWaiting(query.data.expenses, [...waiting, ...notLoaded], query.data.group.members, user?.id) }
    }, [query.data, query.dataUpdatedAt, waiting, arrived, groupId, user?.id])
    return { ...query, data }
}

export interface DashboardResponse {
    user: {
        id: string
        name: string
        avatar_url?: string
    }
    metrics: {
        total_balances?: CurrencyAmount[]
        balances_owe?: CurrencyAmount[]
        balances_owed?: CurrencyAmount[]
    }
    groups: Array<{
        id: string
        name: string
        /** Null when settled up in every currency. */
        balances: CurrencyAmount[] | null
        last_activity_at: string
        /** Nothing owed either way, and no new bills for a week. */
        is_settled?: boolean
        avatar_url?: string
        currency: string
    }>
    recent_activity: Array<{
        id: string
        description: string
        amount: number
        currency: string
        type: "EXPENSE" | "PAYMENT" | "REPAYMENT"
        action_text: string
        created_at: string
        date?: string
        /** The date as it was written down. These three are missing in what a phone saved before. */
        day?: string
        /** What it changed for this person: positive when they are owed. */
        user_net?: number
        is_involved?: boolean
        paid_by?: string
        receipt_image_url?: string
    }>
}

export const useDashboard = () => {
    const { user } = useAuth()
    const queryClient = useQueryClient()

    return useQuery({
        queryKey: ["dashboard", user?.id],
        queryFn: async () => {
            const response = await authFetch("/api/dashboard")
            if (!response.ok) {
                throw await parseApiError(response)
            }
            const dashboard = (await response.json()) as DashboardResponse
            // Someone who was removed from a group must not keep it on their phone.
            const ids = dashboard.groups.map((group) => group.id)
            queryClient.removeQueries({ type: "inactive", predicate: ({ queryKey: [key, id] }) => key === "group" && !!id && !ids.includes(id as string) })
            keepTicketsOf(user!.id, ids).catch((error) => console.warn("Could not remove old tickets from this phone:", error))
            return dashboard
        },
        enabled: !!user?.id,
    })

}

export const useAddMember = (groupId: string) => {
    const queryClient = useQueryClient()
    const { user } = useAuth()

    return useMutation({
        mutationFn: async (email: string) => {
            const res = await authFetch(`/api/groups/${groupId}/members`, {
                method: "POST",
                body: JSON.stringify({ email }),
            })
            if (!res.ok) throw await parseApiError(res)
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["group", groupId] })
            queryClient.invalidateQueries({ queryKey: ["dashboard"] })
        },
    })
}

export const useAddPlaceholderMember = (groupId: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (name: string) => {
            const res = await authFetch(`/api/groups/${groupId}/placeholders`, {
                method: "POST",
                body: JSON.stringify({ name }),
            })
            if (!res.ok) throw await parseApiError(res)
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["group", groupId] })
            queryClient.invalidateQueries({ queryKey: ["dashboard"] })
        },
    })
}

export const useRemoveMember = (groupId: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (userId: string) => {
            const response = await authFetch(`/api/groups/${groupId}/members/${userId}`, {
                method: "DELETE",
            })
            if (!response.ok) {
                throw await parseApiError(response)
            }
            return response.json()
        },
        onMutate: async (userId) => {
            await queryClient.cancelQueries({ queryKey: ["group", groupId] })
            const previousGroupDetails = queryClient.getQueryData<{ group: GroupDetails; expenses: Expense[] }>(["group", groupId])
            if (previousGroupDetails) {
                queryClient.setQueryData(["group", groupId], {
                    ...previousGroupDetails,
                    group: {
                        ...previousGroupDetails.group,
                        members: previousGroupDetails.group.members.filter((m) => m.id !== userId)
                    }
                })
            }
            return { previousGroupDetails }
        },
        onError: (err, userId, context) => {
            if (context?.previousGroupDetails) {
                queryClient.setQueryData(["group", groupId], context.previousGroupDetails)
            }
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ["group", groupId] })
            queryClient.invalidateQueries({ queryKey: ["groups"] })
            queryClient.invalidateQueries({ queryKey: ["dashboard"] })
        },
    })
}

export const useDeleteGroup = () => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (groupId: string) => {
            const response = await authFetch(`/api/groups/${groupId}`, {
                method: "DELETE",
            })
            if (!response.ok) {
                throw await parseApiError(response)
            }
            return response.json()

        },
        onMutate: async (groupId) => {
            await queryClient.cancelQueries({ queryKey: ["groups"] })
            await queryClient.cancelQueries({ queryKey: ["dashboard"] })

            const previousGroups = queryClient.getQueryData<Group[]>(["groups"])
            const previousDashboard = queryClient.getQueryData<DashboardResponse>(["dashboard"])

            if (previousGroups) {
                queryClient.setQueryData(["groups"], previousGroups.filter(g => g.id !== groupId))
            }
            if (previousDashboard) {
                queryClient.setQueryData(["dashboard"], {
                    ...previousDashboard,
                    groups: previousDashboard.groups.filter((g) => g.id !== groupId)
                })
            }

            return { previousGroups, previousDashboard }
        },
        onError: (err, groupId, context) => {
            if (context?.previousGroups) {
                queryClient.setQueryData(["groups"], context.previousGroups)
            }
            if (context?.previousDashboard) {
                queryClient.setQueryData(["dashboard"], context.previousDashboard)
            }
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ["groups"] })
            queryClient.invalidateQueries({ queryKey: ["dashboard"] })
        },
    })
}

export const useUpdateGroup = (groupId: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (name: string) => {
            const response = await authFetch(`/api/groups/${groupId}`, {
                method: "PUT",
                body: JSON.stringify({ name }),
            })
            if (!response.ok) {
                throw await parseApiError(response)
            }
            return response.json()
        },
        onMutate: async (newName) => {
            await queryClient.cancelQueries({ queryKey: ["group", groupId] })
            await queryClient.cancelQueries({ queryKey: ["groups"] })
            await queryClient.cancelQueries({ queryKey: ["dashboard"] })

            const previousGroupDetails = queryClient.getQueryData<{ group: GroupDetails; expenses: Expense[] }>(["group", groupId])
            const previousGroups = queryClient.getQueryData<Group[]>(["groups"]) || []
            const previousDashboard = queryClient.getQueryData<DashboardResponse>(["dashboard"])

            if (previousGroupDetails) {
                queryClient.setQueryData(["group", groupId], {
                    ...previousGroupDetails,
                    group: { ...previousGroupDetails.group, name: newName }
                })
            }

            queryClient.setQueryData(["groups"], (old: Group[] | undefined) =>
                old?.map(g => g.id === groupId ? { ...g, name: newName } : g)
            )

            if (previousDashboard) {
                queryClient.setQueryData(["dashboard"], {
                    ...previousDashboard,
                    groups: previousDashboard.groups.map((g) => g.id === groupId ? { ...g, name: newName } : g)
                })
            }

            return { previousGroupDetails, previousGroups, previousDashboard }
        },
        onError: (err, newName, context) => {
            if (context?.previousGroupDetails) queryClient.setQueryData(["group", groupId], context.previousGroupDetails)
            if (context?.previousGroups) queryClient.setQueryData(["groups"], context.previousGroups)
            if (context?.previousDashboard) queryClient.setQueryData(["dashboard"], context.previousDashboard)
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ["group", groupId] })
            queryClient.invalidateQueries({ queryKey: ["groups"] })
            queryClient.invalidateQueries({ queryKey: ["dashboard"] })
        },
    })
}

// Returned by onSuccess so a mutation stays pending until fresh balances have loaded.
export const invalidateBalances = (queryClient: QueryClient) => Promise.all([
    ...["group", "groups", "dashboard", "friends", "expense", "spending"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] })
    ),
    // These only load when asked for, so an outdated one has to go away.
    queryClient.resetQueries({ queryKey: ["expense-explanation"] }),
])

/** Debts estimated in one currency at today's rates, with the exact debts as parts. */
export const useSimplifiedDebts = (groupId: string, currency: string, enabled: boolean) =>
    useQuery({
        queryKey: ["group", groupId, "simplified", currency],
        queryFn: async () => {
            const response = await authFetch(`/api/groups/${groupId}/balances?convert_to=${currency}`)
            if (!response.ok) {
                throw await parseApiError(response)
            }
            return (await response.json() as { debts: Debt[] }).debts
        },
        enabled,
        retry: false,
        placeholderData: (previous) => previous,
    })

export const useSettleDebt = (groupId: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (payments: Payment[]) => {
            const response = await authFetch(`/api/groups/${groupId}/settle`, {
                method: "POST",
                body: JSON.stringify({ payments, at: localTime() }),
            })
            if (!response.ok) {
                throw await parseApiError(response)
            }
            return response.json()
        },
        // Also after an error: the usual one is that someone else settled it first.
        onSettled: () => invalidateBalances(queryClient),
    })
}

export const useSetDefaultSplit = (groupId?: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (split: DefaultSplit | null) => {
            const response = await authFetch(`/api/groups/${groupId}/default-split`, { method: "PUT", body: JSON.stringify({ split }) })
            if (!response.ok) throw await parseApiError(response)
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["group", groupId] }),
    })
}

export const usePickGroupType = (groupId: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (type: GroupType) => {
            const response = await authFetch(`/api/groups/${groupId}`, { method: "PUT", body: JSON.stringify({ type }) })
            if (!response.ok) throw await parseApiError(response)
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["group", groupId, "wrapped"] }),
    })
}

export const useUpdateGroupCurrency = (groupId: string) => {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (currency: string) => {
            const response = await authFetch(`/api/groups/${groupId}/currency`, {
                method: "PUT",
                body: JSON.stringify({ currency }),
            })
            if (!response.ok) {
                throw await parseApiError(response)
            }
            return response.json()
        },
        onSuccess: () => invalidateBalances(queryClient),
    })
}

export const fetchExpenseDetails = async (expenseId: string) => {
    const res = await authFetch(`/api/expenses/${expenseId}`)
    if (!res.ok) {
        throw await parseApiError(res)
    }
    const data = await res.json() as BackendTransaction


    const memberMap = new Map<string, string>()
    if (data.group_id) {
        try {
            const groupRes = await authFetch(`/api/groups/${data.group_id}`)
            if (groupRes.ok) {
                const groupData = await groupRes.json() as BackendGroup
                if (groupData.members) {
                    groupData.members.forEach((m) => {
                        memberMap.set(m.id, m.name || "Unknown Member")
                    })
                }
            }
        } catch (err) {
            console.warn("Failed to fetch group details for name resolution", err)
        }
    }

    const getName = (userId: string, fallbackUserObj?: { name?: string; user_name?: string }) => {
        if (memberMap.has(userId)) return memberMap.get(userId)!
        if (fallbackUserObj) {
            return fallbackUserObj.name || fallbackUserObj.user_name || "Unknown"
        }
        return "Unknown"
    }

    const receiptItems = data.receipt_items?.map((item) => ({
        id: item.id || Math.random().toString(),
        name: item.name,
        price: item.price,
        assignedUsers: item.assignments?.map((a) => a.user_id) || []
    })) || undefined

    const mappedExpense: Expense = {
        id: data.id,
        description: data.description,
        amount: data.total_amount,
        currency: data.currency || DEFAULT_CURRENCY,
        date: data.date,
        time: data.time,
        full_date: data.date_iso || data.date,
        paidBy: {
            id: data.payers?.[0]?.user_id || "unknown",
            name: getName(data.payers?.[0]?.user_id || "unknown", data.payers?.[0]),
        },
        type: (data.type?.toLowerCase() === "repayment" || data.type?.toUpperCase() === "PAYMENT") ? "repayment" : "expense",
        expense_type: data.type,
        user_share: 0,
        user_net_amount: 0,
        user_is_owed: false,
        user_is_lent: false,
        user_is_payer: false,
        user_is_recipient: false,
        created_at: data.created_at,
        payers: (data.payers || []).map((p) => ({
            userId: p.user_id,
            userName: getName(p.user_id, p),
            amount: p.amount_paid
        })),
        splits: (data.splits || []).map((s) => ({
            userId: s.user_id,
            userName: getName(s.user_id, s),
            amount: s.amount
        })),
        receiptImage: data.receipt_image_url || data.receipt_url || data.receipt_image,
        receipt_items: receiptItems,
        cgst: data.cgst,
        sgst: data.sgst,
        service_charge: data.service_charge,
        tax: data.tax,
        adjustments: (data as { adjustments?: SavedAdjustment[] }).adjustments,
        category: data.category,
        group_id: data.group_id,
        recurring_id: data.recurring_id,
    }

    return mappedExpense
}

/** The bill as its group's list has it, which is nearly everything there is to show. */
const knownExpense = (queryClient: QueryClient, expenseId?: string) => {
    for (const [, data] of queryClient.getQueriesData<{ expenses?: Expense[] }>({ queryKey: ["group"] })) {
        const expense = Array.isArray(data?.expenses) && data.expenses.find((e) => e.id === expenseId)
        if (expense) return expense
    }
}

/**
 * An answer that is still on its way. The library says "not loading" before a question is asked, which is
 * so on the server and while the phone's own data is read, and pages then showed an error for a moment.
 */
export const isComing = ({ isPending, isPaused }: { isPending: boolean; isPaused: boolean }) => isPending && !isPaused

export const useExpenseDetails = (expenseId?: string) => {
    const { user } = useAuth()
    const queryClient = useQueryClient()
    const item = useWaiting().find((item) => item.expenseId === expenseId)
    const query = useQuery({
        queryKey: ["expense", expenseId],
        queryFn: async () => {
            if (!expenseId) return null
            return fetchExpenseDetails(expenseId as string)
        },
        // The server does not know a bill that is still waiting.
        enabled: !!expenseId && item?.kind !== "add",
        staleTime: 1000 * 60 * 5,
    })
    // Not as the query's initial data: a page opened directly asks before the phone's data is there.
    const known = query.data ?? knownExpense(queryClient, expenseId)
    const members = item && queryClient.getQueryData<{ group: GroupDetails }>(["group", item.groupId, user?.id])?.group.members
    const data = item?.body ? waitingExpense(fromBody(item.body, item.expenseId, item.base), members ?? [], user?.id) : known
    return { ...query, data, isLoading: isComing(query) && !data }
}

const FRESH_FOR = 60 * 60 * 1000

/** Loads the groups that changed, so that every group opens at once and without a connection. */
export const useAllGroupsOnPhone = (groups?: DashboardResponse["groups"]) => {
    const { user } = useAuth()
    const queryClient = useQueryClient()
    useEffect(() => {
        if (!user || !groups) return
        let isActive = true
        const load = async () => {
            queryClient.prefetchQuery({ queryKey: ["groups", user.id], queryFn: () => fetchGroups(user.id) })
            queryClient.prefetchQuery({ queryKey: ["friends"], queryFn: fetchFriends })
            // One after the other, because the screen that someone is looking at comes first.
            for (const group of groups) {
                if (!isActive || !navigator.onLine) return
                const queryKey = ["group", group.id, user.id]
                const loadedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt ?? 0
                const isFresh = loadedAt > new Date(group.last_activity_at).getTime() && Date.now() - loadedAt < FRESH_FOR
                if (isFresh) continue
                await Promise.all([
                    queryClient.prefetchQuery({ queryKey, queryFn: () => fetchGroupDetails(group.id, user.id) }),
                    queryClient.prefetchQuery(memoriesQuery(group.id)),
                    queryClient.prefetchQuery(ticketsQuery(group.id, user.id)),
                ])
            }
        }
        load()
        return () => { isActive = false }
    }, [groups, user, queryClient])
}

export const useDeleteExpense = () => {
    const { user } = useAuth()
    const waiting = useWaiting()
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async ({ id }: { id: string; groupId?: string }) => {
            const earlier = waiting.find((item) => item.expenseId === id)
            const base = earlier?.base ?? knownExpense(queryClient, id)?.saved
            const later = async () => {
                await wait({ expenseId: id, userId: user!.id, groupId: earlier?.groupId ?? base!.group_id, kind: "delete", base })
                return { isWaiting: true }
            }
            if (earlier || (base && !canSend())) return await later()
            try {
                const response = await authFetch(`/api/expenses/${id}`, { method: "DELETE", within: SAVES_WITHIN })
                if (!response.ok) throw await parseApiError(response)
                return { isWaiting: false }
            } catch (error) {
                if (!(error instanceof OfflineError) || !base) throw error
                return await later()
            }
        },
        onSuccess: (_data, { id }) => {
            // The page of the deleted bill is still open. Asking for it again would only fail, slowly.
            queryClient.invalidateQueries({ queryKey: ["expense", id], refetchType: "none" })
            ;["group", "groups", "dashboard", "friends"].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
        },
    })
}
