"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { useAuth } from "@/contexts/auth-context"
import { authFetch } from "@/lib/auth-fetch"
import { useQueryClient } from "@tanstack/react-query"
import { useExpenseDetails, useDeleteExpense, useWaiting } from "@/hooks/use-groups"
import { useRouteId } from "@/hooks/use-route-id"
import { useRestoreBill } from "@/hooks/use-history"
import { formatMoney } from "@/lib/currency"
import { Button } from "@/components/ui/button"
import { ExpenseSkeleton } from "@/components/ui/skeleton-loaders"
import { BillMemory } from "@/components/bill-memory"
import { CategoryPicker } from "@/components/category-picker"
import { RepeatDrawer } from "@/components/recurring"
import { questionOf } from "@/components/waiting"
import { EVERY, useRecurring, useStopRepeating } from "@/hooks/use-recurring"
import { ExpenseChat } from "@/components/expense-chat"
import { SettleUpDialog } from "@/components/settle-up-dialog"
import { ChevronLeft, ChevronRight, CloudOff, History, MoreVertical, Repeat, Trash2, Edit, AlertCircle, RefreshCw } from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { toast } from "sonner"
import { format, parseISO } from "date-fns"
import { PageTransition } from "@/components/page-transition"

interface GroupMember {
    id: string
    name: string
    avatar_url?: string
}

export default function ExpensePage() {
    const router = useRouter()
    const params = useParams()
    const { user } = useAuth()
    const queryClient = useQueryClient()
    const deleteMutation = useDeleteExpense()
    const restore = useRestoreBill()
    const expenseId = useRouteId(params.expenseId as string)
    const { data: expense, isLoading, isError, refetch } = useExpenseDetails(expenseId)
    const problem = useWaiting().find((item) => item.expenseId === expenseId && item.problem)
    const { data: recurring } = useRecurring(expense?.group_id)
    const repeating = recurring?.find((r) => r.id === expense?.recurring_id)
    const stopRepeating = useStopRepeating()
    const [isRepeatOpen, setIsRepeatOpen] = useState(false)
    const [showReceiptLightbox, setShowReceiptLightbox] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
    /** The payment being edited, as loaded when Edit was tapped. */
    const [payment, setPayment] = useState<Pick<React.ComponentProps<typeof SettleUpDialog>, "prefill" | "editing"> | null>(null)
    const [groupMembers, setGroupMembers] = useState<GroupMember[]>([])
    const [groupId, setGroupId] = useState<string>("")

    useEffect(() => {
        if (isError) {
            toast.error("Could not load expense details")
        }
    }, [isError])


    const handleEdit = async () => {
        if (!expense) return

        // The form loads the bill itself, also without a connection.
        if (expense.type === "expense") {
            router.push(`/expenses/edit?expenseId=${expense.id}&groupId=${expense.group_id}`)
            return
        }

        try {
            const expenseRes = await authFetch(`/api/expenses/${expense.id}`)
            if (!expenseRes.ok) throw new Error("Failed to fetch expense")
            const expenseData = await expenseRes.json()

            const isRepayment = expenseData.type?.toLowerCase() === "repayment" || expenseData.type?.toUpperCase() === "PAYMENT"

            if (isRepayment) {
                const groupRes = await authFetch(`/api/groups/${expenseData.group_id}`)
                if (!groupRes.ok) throw new Error("Failed to fetch group")
                const groupData = await groupRes.json()

                setGroupId(expenseData.group_id)
                const payerId = expenseData.payers[0].user_id
                const recipientId = expenseData.splits[0].user_id
                const members: GroupMember[] = (groupData.members ?? []).map((m: any) => ({
                    id: m.id,
                    name: m.name || m.email,
                    avatar_url: m.avatar_url
                }))
                for (const id of [payerId, recipientId]) {
                    if (!members.some((m) => m.id === id)) members.push({ id, name: "Someone who left" })
                }
                setGroupMembers(members)
                setPayment({
                    prefill: { payerId, recipientId, amount: expenseData.total_amount, currency: expenseData.currency },
                    editing: { id: expense.id, version: expenseData.updated_at, description: expenseData.description },
                })
                return
            }

            router.push(`/expenses/edit?expenseId=${expense.id}&groupId=${expenseData.group_id}`)
        } catch (error) {
            console.error("Error preparing edit:", error)
            toast.error("Failed to load expense details")
        }
    }

    const handleDelete = () => {
        setShowDeleteConfirm(true)
    }

    const confirmDelete = async () => {
        setIsDeleting(true)
        try {
            const { isWaiting } = await deleteMutation.mutateAsync({
                id: expenseId,
                groupId: expense?.group_id
            })
            if (isWaiting) toast.success("Deleted on this phone. It goes for everyone when you're back online.")
            else toast.success("Expense deleted", {
                action: {
                    label: "Undo",
                    // This page is closed by then, and would not hear about the result otherwise.
                    onClick: () => {
                        restore.mutateAsync(expenseId).then(() => toast.success("It's back"), (error) => toast.error(error.message))
                    },
                },
            })
            router.back()
        } catch (error) {
            toast.error("Failed to delete expense")
        } finally {
            setIsDeleting(false)
            setShowDeleteConfirm(false)
        }
    }

    if (isLoading) return <ExpenseSkeleton />

    if (!expense) {
        return (
            <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
                <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mb-6 border-2 border-black shadow-[4px_4px_0_0_rgba(0,0,0,1)]">
                    <AlertCircle className="h-10 w-10 text-orange-600" />
                </div>
                <h2 className="text-2xl font-black mb-2 uppercase italic leading-tight">Oops! Something went sideways</h2>
                <p className="text-muted-foreground mb-8 font-medium">We couldn't load this expense. It might have been deleted, or you're momentarily offline.</p>
                <div className="flex flex-col sm:flex-row gap-4 w-full max-w-xs">
                    <Button
                        onClick={() => router.back()}
                        variant="outline"
                        className="border-2 border-black font-bold h-12 rounded-xl flex-1 shadow-[2px_2px_0_0_rgba(0,0,0,1)] active:shadow-none active:translate-x-[1px] active:translate-y-[1px]"
                    >
                        Go Back
                    </Button>
                    <Button
                        onClick={() => refetch()}
                        className="bg-black text-white border-2 border-black rounded-xl font-bold h-12 flex-1 shadow-[4px_4px_0_0_rgba(0,0,0,1)] active:shadow-none active:translate-x-1 active:translate-y-1 transition-all"
                    >
                        <RefreshCw className="mr-2 h-4 w-4" /> Retry
                    </Button>
                </div>
            </div>
        )
    }

    if (!expense) return null

    return (
        <PageTransition>
            <div className="min-h-screen bg-white pb-20">
                {/* Header */}
                <div className="sticky top-0 z-20 bg-white border-b-2 border-black px-4 py-3 flex items-center justify-between">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.back()}
                        className="h-10 w-10 rounded-full hover:bg-gray-100"
                    >
                        <ChevronLeft className="h-6 w-6" />
                    </Button>
                    <h1 className="text-xl font-black uppercase italic tracking-tighter">Expense Details</h1>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-10 w-10 rounded-full hover:bg-gray-100">
                                <MoreVertical className="h-5 w-5" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 border-2 border-black font-bold">
                            <DropdownMenuItem onClick={handleEdit}>
                                <Edit className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            {expense.type === "expense" && (repeating ? (
                                <DropdownMenuItem onClick={() => stopRepeating.mutate(repeating.id, { onSuccess: () => toast.success("It no longer repeats"), onError: (error) => toast.error(error.message) })}>
                                    <Repeat className="mr-2 h-4 w-4" /> Stop repeating
                                </DropdownMenuItem>
                            ) : (
                                <DropdownMenuItem onClick={() => setIsRepeatOpen(true)}>
                                    <Repeat className="mr-2 h-4 w-4" /> Repeat
                                </DropdownMenuItem>
                            ))}
                            <DropdownMenuItem onClick={() => router.push(`/expenses/${expenseId}/history`)}>
                                <History className="mr-2 h-4 w-4" /> History
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={handleDelete} className="text-red-600 focus:text-red-600">
                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Main Content */}
                <div className="max-w-2xl mx-auto">
                    {/* Expense Info Card */}
                    <div className="p-6 space-y-6">
                        <div className="text-center space-y-2">
                            <div className="w-16 h-16 bg-gray-100 border-2 border-black rounded-2xl flex items-center justify-center mx-auto shadow-[4px_4px_0_0_rgba(0,0,0,1)] mb-4">
                                <span className="text-2xl">🧾</span>
                            </div>
                            <h2 className="text-2xl font-bold leading-tight">{expense.description}</h2>
                            <p className="text-4xl font-black">{formatMoney(expense.amount, expense.currency)}</p>
                            <div className="inline-block px-3 py-1 bg-gray-100 border border-black rounded-full text-sm font-medium">
                                Paid by <span className="font-bold">
                                    {expense.payers.length > 1
                                        ? expense.payers.map((p) => `${p.userName} (${formatMoney(p.amount, expense.currency)})`).join(", ")
                                        : expense.paidBy.name}
                                </span>
                            </div>
                            {expense.group_id && expense.type === "expense" && !expense.isWaiting && <CategoryPicker groupId={expense.group_id} expenseId={expense.id} />}
                        </div>

                        {/* Split Details */}
                        <div className="border-2 border-black rounded-xl overflow-hidden">
                            <div className="bg-gray-50 px-4 py-2 border-b-2 border-black font-bold text-sm uppercase tracking-wider text-gray-500">
                                Split with
                            </div>
                            {expense.expense_type === "ITEMIZED" && expense.receipt_items && expense.receipt_items.length > 0 && (
                                <div className="bg-orange-50 border-b-2 border-black px-4 py-2 text-xs font-medium text-orange-800">
                                    <AlertCircle className="inline h-3 w-3 mr-1" />
                                    Itemized expense - showing calculated splits
                                </div>
                            )}
                            <div className="divide-y-2 divide-black">
                                {expense.splits.map((split) => (
                                    <div key={split.userId} className="flex items-center justify-between p-4 bg-white">
                                        <div className="flex items-center gap-3">
                                            <div className="h-8 w-8 rounded-full bg-black text-white flex items-center justify-center text-xs font-bold">
                                                {split.userName.charAt(0).toUpperCase()}
                                            </div>
                                            <span className="font-bold">{split.userName}</span>
                                        </div>
                                        <span className="font-bold">{formatMoney(split.amount, expense.currency)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Receipt (if exists) */}
                        {expense.receiptImage && (
                            <div className="space-y-2">
                                <p className="font-bold text-sm text-gray-500 uppercase">Receipt</p>
                                <button
                                    onClick={() => setShowReceiptLightbox(true)}
                                    className="w-full h-48 bg-gray-100 rounded-xl border-2 border-black overflow-hidden relative group"
                                >
                                    <img
                                        src={expense.receiptImage}
                                        className="w-full h-full object-cover"
                                        alt="Receipt"
                                    />
                                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                        <span className="text-white font-bold border-2 border-white px-3 py-1 rounded-full">View Full</span>
                                    </div>
                                </button>
                            </div>
                        )}

                        {expense.isWaiting && (problem ? (
                            <button onClick={() => router.push(`/groups/${problem.groupId}`)} className="flex w-full items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#FFD60A] px-4 py-3 text-left font-bold active:scale-[0.98] transition-transform">
                                {questionOf(problem)} <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={3} />
                            </button>
                        ) : (
                            <p className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-black px-4 py-3 font-bold"><CloudOff className="h-5 w-5 shrink-0" strokeWidth={2.5} /> Only on this phone until you&apos;re online</p>
                        ))}

                        {expense.group_id && expense.type === "expense" && !expense.isWaiting && <BillMemory groupId={expense.group_id} expenseId={expense.id} />}

                        <div className="text-center text-xs font-bold text-gray-400 uppercase tracking-widest">
                            {format(parseISO(expense.full_date), "MMMM d, yyyy • h:mm a")}
                        </div>
                        {repeating && (
                            <p className="-mt-3 flex items-center justify-center gap-1.5 text-sm font-bold"><Repeat className="h-4 w-4" strokeWidth={2.5} /> {EVERY[repeating.every]}</p>
                        )}
                    </div>

                    {/* Chat Section */}
                    <div className="mt-4">
                        <div className="px-6 pb-2">
                            <h3 className="font-black text-lg uppercase italic">Discussion</h3>
                        </div>
                        {user && <ExpenseChat expenseId={expense.id} currentUserId={user.id} />}
                    </div>
                </div>

                <RepeatDrawer expenseId={expense.id} isOpen={isRepeatOpen} onClose={() => setIsRepeatOpen(false)} />

                {/* Simple Lightbox */}
                {showReceiptLightbox && (
                    <div
                        className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
                        onClick={() => setShowReceiptLightbox(false)}
                    >
                        <img
                            src={expense.receiptImage || ""}
                            className="max-w-full max-h-full rounded-lg shadow-2xl border-2 border-white"
                            alt="Full Receipt"
                        />
                    </div>
                )}

                {/* Settle Up Dialog for editing repayments */}
                {payment && (
                    <SettleUpDialog
                        groupId={groupId}
                        members={groupMembers}
                        currency={expense.currency}
                        isOpen
                        onClose={() => {
                            setPayment(null)
                            refetch()
                        }}
                        {...payment}
                    />
                )}

                <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                    <AlertDialogContent className="border-2 border-black">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-xl font-black uppercase italic">Delete Expense?</AlertDialogTitle>
                            <AlertDialogDescription className="text-muted-foreground font-medium">
                                <span className="font-bold text-black">{expense.description}</span> no longer counts for anyone. You can put it back from the group&apos;s timeline.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="mt-4">
                            <AlertDialogCancel className="border-2 border-black font-bold rounded-xl shadow-[2px_2px_0_0_rgba(0,0,0,1)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all">
                                Cancel
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={(e) => {
                                    e.preventDefault()
                                    confirmDelete()
                                }}
                                disabled={isDeleting}
                                className="bg-red-600 hover:bg-red-700 text-white border-2 border-black font-bold rounded-xl shadow-[2px_2px_0_0_rgba(0,0,0,1)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all"
                            >
                                {isDeleting ? "Deleting..." : "Delete Expense"}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </PageTransition>
    )
}
