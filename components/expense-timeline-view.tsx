"use client"

import { Expense } from "@/components/group-details-page"
import { Pizza, Beer, UtensilsCrossed, Banknote, Car, ShoppingBag, Coffee, Home, ArrowDownWideNarrow, ArrowUpNarrowWide, MapPin, Pencil, User, Users } from "lucide-react"
import { useLayoutEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { CacheSnapshot, WindowVirtualizer, WindowVirtualizerHandle } from "virtua"
import { savedPlace, savePlace } from "@/lib/place"
import { cn } from "@/lib/utils"
import { fitMoney, formatMoney } from "@/lib/currency"
import { isInvolved, whoPaid } from "@/lib/search"
import { dayName } from "@/components/expense-list-view"
import { ChangeLine, changesOf } from "@/components/bill-history"
import { useGroupHistory } from "@/hooks/use-history"
import { Memory, useMemories } from "@/hooks/use-memories"
import { BillEvent, describeEvent } from "@/lib/history"

function formatTime(time: string): string {
  if (!time) return ""
  try {
    const [hours, minutes] = time.split(':')
    const h = parseInt(hours)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const h12 = h % 12 || 12
    return `${h12}:${minutes} ${ampm}`
  } catch (e) {
    return time
  }
}

import { parseISO, format } from "date-fns"

interface ExpenseTimelineViewProps {
  groupId: string
  /** Changes to bills are left out of search results. */
  isSearching: boolean
  expenses: Expense[]
  currentUserId: string
}

type Entry = { at: number; expense: Expense; event?: undefined } | { at: number; event: BillEvent; expense?: undefined }

export const ExpenseTimelineView = ({
  groupId,
  isSearching,
  expenses,
  currentUserId,
}: ExpenseTimelineViewProps) => {
  const router = useRouter()
  const [place] = useState(() => savedPlace<{ sortOrder: "newest" | "oldest"; viewMode: "personal" | "group"; top: number; cache?: CacheSnapshot }>("timeline"))
  const [sortOrder, setSortOrder] = useState(place?.sortOrder ?? "newest")
  const [viewMode, setViewMode] = useState(place?.viewMode ?? "personal")
  const daysRef = useRef<WindowVirtualizerHandle>(null)
  useLayoutEffect(() => {
    if (!place) return
    window.scrollTo(0, place.top)
    savePlace("timeline", undefined)
  }, [place])
  const open = (path: string) => {
    savePlace("timeline", { sortOrder, viewMode, top: window.scrollY, cache: daysRef.current?.cache })
    router.push(path)
  }

  const { data: history } = useGroupHistory(groupId)
  const { data: memories } = useMemories(groupId)
  const nameOf = (id: string) => (id === currentUserId ? "You" : history?.names[id] ?? "Someone who left")

  // A change shows on the day it was made, which can be long after the bill.
  const groupedByDate = useMemo(() => {
    const grouped: Record<string, Entry[]> = {}
    expenses.forEach((expense) => (grouped[expense.date] ??= []).push({ at: new Date(expense.full_date || expense.date).getTime(), expense }))
    if (!isSearching) {
      history?.events.forEach((event) => (grouped[format(parseISO(event.created_at), "yyyy-MM-dd")] ??= []).push({ at: parseISO(event.created_at).getTime(), event }))
    }
    const direction = sortOrder === "newest" ? -1 : 1
    Object.values(grouped).forEach((entries) => entries.sort((a, b) => direction * (a.at - b.at)))
    return Object.entries(grouped).sort(([a], [b]) => direction * a.localeCompare(b))
  }, [expenses, history, isSearching, sortOrder])

  return (
    <div className="bg-white py-6">
      <div className="max-w-2xl mx-auto px-4">
        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          {/* View Mode Toggle */}
          <div className="flex bg-gray-100 border-2 border-black rounded-xl p-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
            <button
              onClick={() => setViewMode("personal")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold text-sm transition-all",
                viewMode === "personal"
                  ? "bg-black text-white"
                  : "text-gray-600 hover:text-black"
              )}
            >
              <User className="h-4 w-4" />
              <span>Personal</span>
            </button>
            <button
              onClick={() => setViewMode("group")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg font-bold text-sm transition-all",
                viewMode === "group"
                  ? "bg-black text-white"
                  : "text-gray-600 hover:text-black"
              )}
            >
              <Users className="h-4 w-4" />
              <span>Group</span>
            </button>
          </div>

          {/* Sort Toggle */}
          <button
            onClick={() => setSortOrder(sortOrder === "newest" ? "oldest" : "newest")}
            className="flex items-center gap-2 px-3 py-2 border-2 border-black rounded-xl text-sm font-bold whitespace-nowrap bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-gray-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all group"
          >
            {sortOrder === "newest" ? (
              <>
                <ArrowDownWideNarrow className="h-4 w-4" />
                <span>Newest first</span>
              </>
            ) : (
              <>
                <ArrowUpNarrowWide className="h-4 w-4" />
                <span>Oldest first</span>
              </>
            )}
          </button>
        </div>

        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-black z-0" />

          {/* Only the days near the screen exist: a phone froze for seconds on a few thousand bills. */}
          <WindowVirtualizer ref={daysRef} cache={place?.cache}>
            {groupedByDate.map(([dateKey, entries]) => {
              const todayKey = format(new Date(), "yyyy-MM-dd")
              const isToday = dateKey === todayKey
              const date = parseISO(dateKey)
              return (
                <div key={dateKey} className="relative pb-8">
                  {/* Date Header */}
                  <div className="sticky top-0 z-10 py-2 mb-4 group/header">
                    {/* Header Background */}
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-sm" />
                    {/* Line segment */}
                    <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-black" />

                    <div className="relative ml-16 inline-block bg-black text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest italic border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                      {isToday ? "Today" : dayName(date)}
                    </div>
                  </div>

                  <div className="space-y-6">
                    {entries.map(({ expense, event }) => expense ? (
                      <TimelineItem
                        key={expense.id}
                        expense={expense}
                        currentUserId={currentUserId}
                        onClick={() => open(`/expenses/${expense.id}`)}
                        viewMode={viewMode}
                        memory={memories?.[expense.id]}
                      />
                    ) : (
                      <TimelineChange key={event.id} event={event} nameOf={nameOf} onClick={() => open(`/expenses/${event.expense_id}/history`)} />
                    ))}
                  </div>
                </div>
              )
            })}
          </WindowVirtualizer>
        </div>
      </div>
    </div>
  )
}

const MAX_CHANGES = 3
const MAX_THUMBS = 3

function TimelineChange({ event, nameOf, onClick }: { event: BillEvent; nameOf: (id: string) => string; onClick: () => void }) {
  const changes = changesOf(event, nameOf)
  const more = changes.length - MAX_CHANGES
  return (
    <button onClick={onClick} className="relative flex w-full items-start gap-4 text-left active:opacity-70 transition-opacity">
      <span className="relative z-10 ml-3 h-10 w-10 shrink-0 rounded-full border-4 border-black bg-white flex items-center justify-center">
        <Pencil className="h-4 w-4" strokeWidth={2.5} />
      </span>
      <span className="ml-3 min-w-0 flex-1 block pt-1.5 space-y-1">
        <span className="block font-bold break-words">{describeEvent(event, nameOf(event.user_id), (event.before ?? event.after)?.description ?? "a bill")}</span>
        {changes.slice(0, MAX_CHANGES).map((change, i) => <ChangeLine key={i} change={change} />)}
        {more > 0 && <span className="block text-sm font-medium text-black/60">and {more} more</span>}
      </span>
    </button>
  )
}

function TimelineItem({
  expense,
  currentUserId,
  onClick,
  viewMode,
  memory,
}: {
  expense: Expense
  currentUserId: string
  onClick: () => void
  viewMode: "personal" | "group"
  memory?: Memory
}) {
  const isRepayment = expense.type === "repayment"
  const amount = expense.user_net_amount || 0
  const isOwed = expense.user_is_owed || false
  const isLent = expense.user_is_lent || false
  const isPayer = expense.user_is_payer || false
  const isRecipient = expense.user_is_recipient || false
  const isGroupView = viewMode === "group"

  const getIcon = () => {
    const desc = expense.description.toLowerCase()

    if (isRepayment) {
      return Banknote
    }
    if (desc.includes("pizza") || desc.includes("dinner") || desc.includes("restaurant") || desc.includes("food")) {
      return Pizza
    }
    if (desc.includes("beer") || desc.includes("drink") || desc.includes("bar")) {
      return Beer
    }
    if (desc.includes("coffee") || desc.includes("breakfast")) {
      return Coffee
    }
    if (desc.includes("uber") || desc.includes("ride") || desc.includes("taxi") || desc.includes("car")) {
      return Car
    }
    if (desc.includes("shopping") || desc.includes("store")) {
      return ShoppingBag
    }
    if (desc.includes("home") || desc.includes("house")) {
      return Home
    }
    return UtensilsCrossed
  }

  const Icon = getIcon()

  return (
    <button
      onClick={onClick}
      className="relative flex items-start gap-4 mb-8 w-full text-left hover:opacity-80 transition-opacity group"
    >
      {/* Timeline dot */}
      <div className="relative z-10 flex-shrink-0">
        <div
          className={cn(
            "h-16 w-16 rounded-full border-4 border-black flex items-center justify-center",
            isGroupView
              ? "bg-blue-100"
              : isRepayment
                ? "bg-blue-100"
                : isOwed
                  ? "bg-green-100"
                  : isLent
                    ? "bg-orange-100"
                    : "bg-blue-100"
          )}
        >
          <Icon
            className={cn(
              "h-7 w-7",
              isGroupView
                ? "text-blue-600"
                : isRepayment
                  ? "text-blue-600"
                  : isOwed
                    ? "text-green-600"
                    : isLent
                      ? "text-orange-600"
                      : "text-blue-600"
            )}
          />
        </div>
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1 pt-1">
        {/* Date and Time */}
        <p className="text-sm font-bold text-muted-foreground/80 mb-2">
          {format(parseISO(expense.date), "MMM d, yyyy")}
          {expense.time && (
            <>
              <span className="mx-1.5">•</span>
              {formatTime(expense.time)}
            </>
          )}
        </p>

        {/* Expense details */}
        <div className="bg-white border-2 border-black rounded-xl p-4">
          <div className="flex flex-wrap items-start justify-between gap-x-4 mb-2">
            <div className="min-w-0 flex-1 basis-24 [overflow-wrap:anywhere]">
              {isRepayment ? (
                <>
                  <h3 className="font-bold text-lg mb-1">
                    {expense.paidBy.name} paid {isRecipient ? "you" : expense.splits.find((s: { userId: string; userName: string }) => s.userId !== expense.paidBy.id)?.userName || "someone"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Payment recorded
                  </p>
                </>
              ) : (
                <>
                  <h3 className="font-bold text-lg mb-1">{expense.description}</h3>
                  <p className="text-sm text-muted-foreground">
                    {whoPaid(expense, currentUserId)} paid {formatMoney(expense.amount, expense.currency)}
                  </p>
                </>
              )}
            </div>
            <div className="ml-auto text-right whitespace-nowrap">
              {isGroupView ? (
                <p className="font-bold text-xl text-black">
                  {formatMoney(expense.amount, expense.currency)}
                </p>
              ) : (
                <>
                  {amount === 0 && !isRepayment ? (
                    <p className="font-medium text-sm text-muted-foreground">
                      {isInvolved(expense, currentUserId) ? "you're even" : "not involved"}
                    </p>
                  ) : (
                    <p
                      style={fitMoney([`+${formatMoney(isRepayment ? expense.amount : amount, expense.currency)}`], 20, "9.5rem")}
                      className={cn(
                        "font-bold leading-snug",
                        isRepayment
                          ? "text-black"
                          : isOwed
                            ? "text-green-600"
                            : "text-orange-600"
                      )}
                    >
                      {isRepayment ? "" : isOwed ? "+" : "-"}{formatMoney(isRepayment ? expense.amount : amount, expense.currency)}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          {memory?.place && <p className="mt-2 flex items-center gap-1.5 font-bold"><MapPin className="h-4 w-4 shrink-0" strokeWidth={2.5} /> <span className="min-w-0 [overflow-wrap:anywhere]">{memory.place}</span></p>}
          {memory?.note && <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words font-medium">{memory.note}</p>}
          {!!memory?.photos.length && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {memory.photos.slice(0, MAX_THUMBS).map((photo, i) => (
                <span key={photo.id} className="relative aspect-square overflow-hidden rounded-lg border-2 border-black bg-gray-100">
                  <img src={photo.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {i === MAX_THUMBS - 1 && memory.photos.length > MAX_THUMBS && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-xl font-black text-white">+{memory.photos.length - MAX_THUMBS}</span>
                  )}
                </span>
              ))}
            </div>
          )}

          {!isRepayment && (
            <div className="mt-3 pt-3 border-t-2 border-black">
              <p className="text-xs font-semibold text-muted-foreground mb-1">
                {isGroupView ? "Breakdown" : amount === 0 ? "Breakdown" : isOwed ? "You lent" : "You borrowed"}
              </p>
              <p className="text-sm font-medium [overflow-wrap:anywhere]">
                {expense.splits
                  .map((s: { userName: string; amount: number }) => `${s.userName}: ${formatMoney(s.amount, expense.currency)}`)
                  .join(", ")}
              </p>
            </div>
          )}

          {isRepayment && (
            <div className="mt-3 pt-3 border-t-2 border-black">
              <p className="text-xs font-semibold text-muted-foreground">
                Payment settled
              </p>
            </div>
          )}
        </div>
      </div>
    </button>
  )
}