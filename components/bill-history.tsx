"use client"

import { useRouter } from "next/navigation"
import { format, isThisYear, parseISO } from "date-fns"
import { ArrowRight, ChevronLeft, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ExpenseSkeleton } from "@/components/ui/skeleton-loaders"
import { useAuth } from "@/contexts/auth-context"
import { useBillHistory, useRestoreBill } from "@/hooks/use-history"
import { formatMoney } from "@/lib/currency"
import { BillEvent, Change, changesBetween, describeEvent } from "@/lib/history"

const when = (iso: string) => {
  const date = parseISO(iso)
  return format(date, isThisYear(date) ? "d MMM, h:mm a" : "d MMM yyyy, h:mm a")
}

export const ChangeLine = ({ change: { label, from, to } }: { change: Change }) => (
  <p className="flex flex-wrap items-center gap-x-2 text-[15px] font-medium">
    <span className="break-words min-w-0">{label}</span>
    {from && <span className="text-red-600 line-through break-words min-w-0">{from}</span>}
    {from && to && <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-label="is now" />}
    {to && <span className="font-bold text-green-700 break-words min-w-0">{to}</span>}
  </p>
)

export const changesOf = (event: BillEvent, nameOf: (id: string) => string) =>
  event.before && event.after ? changesBetween(event.before, event.after, nameOf) : []

/** Everything that happened to a bill. Also the only place left to see a deleted one. */
export const BillHistoryPage = ({ expenseId }: { expenseId: string }) => {
  const router = useRouter()
  const { user } = useAuth()
  const { data: history, error, refetch } = useBillHistory(expenseId)
  const restore = useRestoreBill()

  if (error && !history) {
    return (
      <main className="min-h-[100svh] flex flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="text-xl font-black">{error.message}</p>
        <Button onClick={() => refetch()} className="h-12">Try again</Button>
      </main>
    )
  }
  if (!history) return <ExpenseSkeleton />

  const nameOf = (id: string) => (id === user?.id ? "You" : history.names[id] ?? "Someone who left")
  const { events } = history
  const latest = events[0]?.after ?? events[0]?.before
  const isOldBill = !!history.created_at && !events.some((e) => e.action === "added")

  return (
    <main className="min-h-[100svh] bg-white pb-32">
      <header className="sticky top-0 z-20 bg-white border-b-2 border-black pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-2xl h-16 px-2 flex items-center gap-1">
          <button onClick={() => router.back()} aria-label="Back" className="h-11 w-11 shrink-0 flex items-center justify-center"><ChevronLeft className="h-6 w-6" /></button>
          <h1 className="min-w-0 truncate text-xl font-black">{latest ? latest.description : "History"}</h1>
        </div>
      </header>

      {!history.exists && latest && (
        <div className="border-b-2 border-black bg-[#FFF6CC] px-5 py-4">
          <div className="mx-auto max-w-2xl flex items-center gap-4">
            <p className="flex-1 min-w-0 text-lg font-black">Deleted, {formatMoney(latest.amount, latest.currency)}</p>
            <Button
              disabled={restore.isPending}
              onClick={() => restore.mutate(expenseId, {
                onSuccess: () => {
                  toast.success("It's back")
                  router.replace(`/expenses/${expenseId}`)
                },
                onError: (e) => toast.error(e.message),
              })}
              className="h-11 rounded-xl bg-black px-5 font-bold text-white hover:bg-gray-800"
            >
              {restore.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Put it back
            </Button>
          </div>
        </div>
      )}

      <ol className="mx-auto max-w-2xl divide-y-2 divide-black border-b-2 border-black">
        {events.map((event) => (
          <li key={event.id} className="px-5 py-4 space-y-1.5">
            <div>
              <p className="text-lg font-black">{describeEvent(event, nameOf(event.user_id), "this bill")}</p>
              <p className="text-sm font-medium text-black/60">{when(event.created_at)}</p>
            </div>
            {changesOf(event, nameOf).map((change, i) => <ChangeLine key={i} change={change} />)}
          </li>
        ))}
        {isOldBill && (
          <li className="px-5 py-4">
            <p className="text-lg font-black">Added</p>
            <p className="text-sm font-medium text-black/60">{when(history.created_at!)}</p>
          </li>
        )}
      </ol>
    </main>
  )
}
