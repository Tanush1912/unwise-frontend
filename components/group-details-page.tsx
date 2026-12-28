"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ClipHint } from "@/components/clip-hint"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowLeft,
  Plus,
  Settings,
  Loader2,
  List,
  History,
  QrCode,
  Wallet,
  PieChart,
  BarChart3,
  Sparkles,
  Coffee,
  Search,
  X
} from "lucide-react"
import { ExpenseListView } from "@/components/expense-list-view"
import { ExpenseTimelineView } from "@/components/expense-timeline-view"
import { BalancesView } from "@/components/balances-view"
import { BreakdownView } from "@/components/breakdown-view"
import { SettleUpDialog } from "@/components/settle-up-dialog"
import { TrendsView } from "@/components/trends-view"
import { ExpenseInsightsView } from "@/components/expense-insights-view"
import { TeaView } from "@/components/tea-view"
import { OwlBar, OwlButton, WhoseTurn } from "@/components/whose-turn"
import { CodeDrawer } from "@/components/code-drawer"
import { SuggestionsBar } from "@/components/suggestions-bar"
import { TabBar } from "@/components/tab-bar"
import { BudgetBar, BudgetDrawer } from "@/components/budget"
import { matchBill } from "@/lib/search"
import { NothingFound } from "@/components/nothing-found"
import { useBudget } from "@/hooks/use-budget"
import { TicketsBar } from "@/components/tickets"
import { WaitingBar } from "@/components/waiting"
import { NotOnPhone, OldData } from "@/components/connection"
import { RecurringDrawer, RecurringProblemBar } from "@/components/recurring"
import { useRecurring } from "@/hooks/use-recurring"
import { useMemories } from "@/hooks/use-memories"
import { stopsOf } from "@/lib/stops"
import { rememberGroup } from "@/lib/smart-defaults"
import { useOpenTab } from "@/hooks/use-tab"
import { tileTotal } from "@/lib/tab-items"
import { WrappedBar } from "@/components/wrapped-entry"
import { WrappedStory } from "@/components/wrapped-story"
import { GroupSkeleton } from "@/components/ui/skeleton-loaders"
import { useAuth } from "@/contexts/auth-context"
import { useReadyPages } from "@/hooks/use-ready-pages"
import { isComing, useGroupDetails, Expense, GroupDetails } from "@/hooks/use-groups"
import { PageTransition } from "@/components/page-transition"
import { CurrencyTabs } from "@/components/currency-tabs"
import { hasStory, useAnswerTrip, useShowStory, useWrapped, WrappedFacts } from "@/hooks/use-wrapped"
import { Debt, DEFAULT_CURRENCY } from "@/lib/currency"
import { savedPlace, savePlace } from "@/lib/place"

const OWL_BAR_HIDDEN = "unwise-owl-bar-hidden"
/** The offered story that this person has already seen or put away. */
const wrappedSeenKey = (groupId?: string) => `unwise-wrapped-seen:${groupId}`

export const GroupDetailsPage = ({ groupId }: { groupId?: string }) => {
  const router = useRouter()
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const { data, isPending, isPaused, isFetching, isError, refetch } = useGroupDetails(groupId)
  const isLoading = isComing({ isPending, isPaused })
  const group = data?.group
  const expenses = data?.expenses || []

  const lastBill = expenses.find((e) => e.type === "expense")
  useReadyPages(groupId && group ? [`/expenses/add?groupId=${groupId}`, ...(lastBill ? [`/expenses/${lastBill.id}`] : [])] : [])

  const [isSettleUpOpen, setIsSettleUpOpen] = useState(false)
  const [debtToSettle, setDebtToSettle] = useState<Debt | undefined>()
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const { data: memories } = useMemories(groupId)
  const matches = searchQuery ? expenses.map((e) => ({ e, match: matchBill(e, searchQuery, memories?.[e.id]) })).filter(({ match }) => match) : []
  const filteredExpenses = searchQuery ? matches.map(({ e }) => e) : expenses
  /** The receipt line that was found, by bill. */
  const foundItems = Object.fromEntries(matches.map(({ e, match }) => [e.id, match?.item]))

  // Spending in different currencies cannot be added up, so the stats show one at a time.
  const spendCurrencies = Array.from(new Set(expenses.filter(e => e.type === "expense").map(e => e.currency))).sort()
  const [pickedStatsCurrency, setPickedStatsCurrency] = useState<string | null>(null)
  const statsCurrency = [pickedStatsCurrency, group?.currency].find(c => c && spendCurrencies.includes(c)) ?? spendCurrencies[0] ?? DEFAULT_CURRENCY
  const statsExpenses = filteredExpenses.filter(e => e.currency === statsCurrency)
  const statsTotalSpend = statsExpenses.reduce((sum, e) => sum + (e.type === 'expense' ? e.amount : 0), 0)
  const currencyTabs = spendCurrencies.length > 1 && (
    <CurrencyTabs currencies={spendCurrencies} value={statsCurrency} onChange={setPickedStatsCurrency} />
  )
  const currentUserId = user?.id || ""
  const [activeTab, setActiveTab] = useState(() => savedPlace<string>("tab") ?? "list")
  // Not above: on the way here from another page, the address is still the old one at that moment.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("tab")
    if (asked && !savedPlace("tab")) setActiveTab(asked)
  }, [])
  // There are more tabs than fit on a phone.
  useEffect(() => {
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    document.querySelector("[role=tab][data-state=active]")?.scrollIntoView({ block: "nearest", inline: "center", behavior: isCalm ? "auto" : "smooth" })
  }, [activeTab, !group])
  const [isOwlOpen, setIsOwlOpen] = useState(false)
  const [isOwlBarHidden, setIsOwlBarHidden] = useState(false)
  const hasOwl = (group?.members.length ?? 0) > 1

  const { data: wrapped } = useWrapped(groupId)
  const { data: openTab } = useOpenTab(groupId)
  const { data: budget } = useBudget(groupId)
  const [isBudgetOpen, setIsBudgetOpen] = useState(false)
  /** Has dates when someone asked for the story themselves, so the others have not seen it. */
  const [story, setStory] = useState<{ facts: WrappedFacts; dates?: { from: string; to: string } } | null>(null)
  const { data: recurring = [] } = useRecurring(groupId)
  const [isRecurringOpen, setIsRecurringOpen] = useState(false)
  const stops = useMemo(() => (story && memories ? stopsOf(expenses, memories, story.facts.from, story.facts.to) : []), [story, memories])
  const answerTrip = useAnswerTrip(groupId ?? "")
  const showStory = useShowStory(groupId ?? "")
  const [isCodeOpen, setIsCodeOpen] = useState(false)
  /** Every offer that was put away, because an older one can come back after a newer one. */
  const [seenOffers, setSeenOffers] = useState<string[]>([])
  const offer = hasStory(wrapped) && !seenOffers.includes(wrapped.offer_key ?? "") ? wrapped.offer : undefined

  useEffect(() => {
    if (data && groupId) rememberGroup(groupId)
  }, [!!data, groupId])

  useEffect(() => {
    try {
      setSeenOffers(localStorage.getItem(wrappedSeenKey(groupId))?.split(",") ?? [])
    } catch {
      // Private windows can refuse storage. The story is offered again.
    }
  }, [groupId])

  const markTripSeen = () => {
    if (!wrapped?.offer_key) return
    const seen = [...seenOffers, wrapped.offer_key].slice(-10)
    setSeenOffers(seen)
    try {
      localStorage.setItem(wrappedSeenKey(groupId), seen.join(","))
    } catch {
      // It stays away until the page is opened again.
    }
  }

  const closeStory = useCallback(() => setStory(null), [])

  useEffect(() => {
    try {
      setIsOwlBarHidden(localStorage.getItem(OWL_BAR_HIDDEN) === "1")
    } catch {
      // Private windows can refuse storage. The bar is shown.
    }
  }, [])

  const hideOwlBar = () => {
    setIsOwlBarHidden(true)
    try {
      localStorage.setItem(OWL_BAR_HIDDEN, "1")
    } catch {
      // It stays hidden until the page is opened again.
    }
  }

  if (!groupId || (isLoading && !group)) {
    return <GroupSkeleton />
  }

  if (!group) {
    if (isPaused) return <NotOnPhone onRetry={refetch} />
    return (
      <div className="min-h-screen bg-white">
        <div className="sticky top-0 z-40 bg-white border-b-2 border-black px-4 py-3">
          <h1 className="font-bold text-lg">Group</h1>
        </div>
        <div className="px-4 py-16 text-center space-y-4">
          <p className="text-xl font-black">Could not open this group</p>
          <Button onClick={() => refetch()} className="h-12 px-8 rounded-xl border-2 border-black bg-black text-white font-bold">Try again</Button>
          <button onClick={() => router.push("/")} className="block mx-auto h-11 font-bold underline decoration-2 underline-offset-4">Your groups</button>
        </div>
      </div>
    )
  }

  const handleRefresh = () => {
    if (user?.id) {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, user.id] })
      queryClient.invalidateQueries({ queryKey: ["groups", user.id] })
      queryClient.invalidateQueries({ queryKey: ["dashboard", user.id] })
    }
    queryClient.invalidateQueries({ queryKey: ["group", groupId] })
    queryClient.invalidateQueries({ queryKey: ["groups"] })
    queryClient.invalidateQueries({ queryKey: ["dashboard"] })
  }

  return (
    <PageTransition>
      <div className="min-h-screen bg-white">
        <header className="sticky top-0 z-40 bg-white border-b-4 border-black">
          <div className="flex items-center justify-between px-4 py-2.5">
            {!isSearchOpen ? (
              <>
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <Button aria-label="Back"
                    variant="ghost"
                    size="icon"
                    onClick={() => router.back()}
                    className="h-9 w-9 rounded-full shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <h1 className="font-bold text-lg truncate">{group.name}</h1>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-1 shrink-0" />}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    autoFocus
                    type="text"
                    placeholder="Search expenses..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 rounded-xl border-2 border-black focus:outline-none focus:ring-2 focus:ring-black/20 font-bold placeholder:font-medium text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-1 shrink-0 ml-2">
              {hasOwl && isOwlBarHidden && !isSearchOpen && <OwlButton onOpen={() => setIsOwlOpen(true)} />}
              {!isSearchOpen && (
                <Button variant="ghost" size="icon" onClick={() => setIsCodeOpen(true)} aria-label="Invite people" className="h-9 w-9 rounded-full shrink-0">
                  <QrCode className="h-4 w-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (isSearchOpen) {
                    setSearchQuery("")
                    setIsSearchOpen(false)
                  } else {
                    setIsSearchOpen(true)
                  }
                }}
                aria-label={isSearchOpen ? "Close search" : "Search"}
                className="h-9 w-9 rounded-full shrink-0"
              >
                {isSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  const settingsUrl = `/groups/${groupId}/settings`
                  router.push(settingsUrl)
                }}
                aria-label="Group settings"
                className="h-9 w-9 rounded-full shrink-0"
              >
                <Settings className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </header>

        {offer && hasStory(wrapped) ? (
          <WrappedBar
            groupName={group.name}
            offer={offer}
            onAnswer={(isOver) => {
              answerTrip.mutate(isOver)
              if (isOver) {
                setStory({ facts: wrapped })
                markTripSeen()
              }
            }}
            onPlay={() => {
              setStory({ facts: wrapped })
              markTripSeen()
            }}
            onDismiss={markTripSeen}
          />
        ) : hasOwl && (
          <OwlBar
            members={group.members}
            expenses={expenses}
            currentUserId={currentUserId}
            isHidden={isOwlBarHidden}
            onOpen={() => setIsOwlOpen(true)}
            onHide={hideOwlBar}
          />
        )}

        {openTab && <TabBar openedAt={openTab.opened_at} count={openTab.tiles.reduce((sum, tile) => sum + tileTotal(tile), 0)} onOpen={() => router.push(`/groups/${groupId}/tab`)} />}
        <TicketsBar groupId={groupId} />
        {budget && <BudgetBar budget={budget} onOpen={() => setIsBudgetOpen(true)} />}
        {isError && <OldData onRetry={refetch} />}
        <WaitingBar groupId={groupId} members={group.members} />
        <RecurringProblemBar bills={recurring} onOpen={() => setIsRecurringOpen(true)} />
        <SuggestionsBar groupId={groupId} members={group.members} />

        <Tabs value={activeTab} onValueChange={(tab) => { setActiveTab(tab); savePlace("tab", tab) }} className="w-full">
          <div className="sticky top-[56px] z-30 bg-white border-b-2 border-black h-[48px] flex-shrink-0">
            <TabsList className="h-full overflow-x-auto flex-nowrap">
              <TabsTrigger value="list" className="py-3 shrink-0">
                <List className="h-4 w-4 mr-1.5" />
                List
              </TabsTrigger>
              <TabsTrigger value="timeline" className="py-3 shrink-0">
                <History className="h-4 w-4 mr-1.5" />
                Timeline
              </TabsTrigger>
              <TabsTrigger value="balances" className="py-3 shrink-0">
                <Wallet className="h-4 w-4 mr-1.5" />
                Balances
              </TabsTrigger>
              <TabsTrigger value="breakdown" className="py-3 shrink-0">
                <PieChart className="h-4 w-4 mr-1.5" />
                Breakdown
              </TabsTrigger>
              <TabsTrigger value="trends" className="py-3 shrink-0">
                <BarChart3 className="h-4 w-4 mr-1.5" />
                Trends
              </TabsTrigger>
              <TabsTrigger value="insights" className="py-3 shrink-0">
                <Sparkles className="h-4 w-4 mr-1.5" />
                Insights
              </TabsTrigger>
              <TabsTrigger value="tea" className="py-3 shrink-0">
                <Coffee className="h-4 w-4 mr-1.5" />
                The Tea
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="list" className="mt-0">
            <ClipHint file="invite-without-account" isUseful={expenses.length === 0} className="px-4 pt-4" />
            {searchQuery && matches.length === 0 ? <NothingFound query={searchQuery} onClear={() => setSearchQuery("")} /> : <ExpenseListView
              expenses={filteredExpenses}
              foundItems={foundItems}
              currentUserId={currentUserId}
            />}
          </TabsContent>

          <TabsContent value="timeline" className="mt-0">
            {searchQuery && matches.length === 0 ? <NothingFound query={searchQuery} onClear={() => setSearchQuery("")} /> : <ExpenseTimelineView
              groupId={groupId}
              expenses={filteredExpenses}
              isSearching={!!searchQuery}
              currentUserId={currentUserId}
            />}
          </TabsContent>

          <TabsContent value="balances" className="mt-0">
            <BalancesView
              groupId={groupId}
              members={group.members}
              currentUserId={currentUserId}
              currency={group.currency}
              debts={group.debts}
              couples={group.couples}
              isRefreshing={isFetching}
              onSettleUp={(debt) => {
                setDebtToSettle(debt)
                setIsSettleUpOpen(true)
              }}
              onRecordPayment={() => {
                setDebtToSettle(undefined)
                setIsSettleUpOpen(true)
              }}
            />
          </TabsContent>

          <TabsContent value="breakdown" className="mt-0">
            {currencyTabs}
            <BreakdownView
              expenses={statsExpenses}
              members={group.members}
              totalSpend={statsTotalSpend}
              currency={statsCurrency}
              onSetBudget={budget === null ? () => setIsBudgetOpen(true) : undefined}
            />
          </TabsContent>

          <TabsContent value="trends" className="mt-0">
            {currencyTabs}
            {activeTab === "trends" && <TrendsView key={statsCurrency} groupId={groupId} expenses={statsExpenses} currency={statsCurrency} currentUserId={currentUserId} />}
          </TabsContent>

          <TabsContent value="insights" className="mt-0">
            <ExpenseInsightsView expenses={filteredExpenses} members={group.members} />
          </TabsContent>

          <TabsContent value="tea" className="mt-0">
            <TeaView billCount={expenses.filter((e) => e.type === "expense").length} groupId={groupId} members={group.members} currentUserId={currentUserId} onStory={(facts, dates) => setStory({ facts, dates })} />
          </TabsContent>
        </Tabs>

        <div className="h-40" />

        {story && (
          <WrappedStory
            title={group.name}
            facts={story.facts}
            stops={stops}
            members={group.members}
            onClose={closeStory}
            onShowGroup={story.dates && (() => showStory.mutate(story.dates!, {
              onSuccess: () => {
                toast.success("Everyone in the group can see it now")
                setStory({ facts: story.facts })
              },
              onError: (error) => toast.error(error.message),
            }))}
            onSettleUp={group.debts.some((d) => [d.from_user.id, d.to_user.id].includes(currentUserId)) ? () => {
              setStory(null)
              setActiveTab("balances")
            } : undefined}
          />
        )}

        <RecurringDrawer bills={recurring} isOpen={isRecurringOpen} onClose={() => setIsRecurringOpen(false)} />

        <BudgetDrawer groupId={groupId} currency={group.currency} expenses={expenses} isOpen={isBudgetOpen} onClose={() => setIsBudgetOpen(false)} />

        <CodeDrawer isOpen={isCodeOpen} onClose={() => setIsCodeOpen(false)} group={group} />

        <WhoseTurn
          group={group}
          expenses={expenses}
          currentUserId={currentUserId}
          isOpen={isOwlOpen}
          onOpenChange={setIsOwlOpen}
        />

        <SettleUpDialog
          groupId={groupId}
          members={group.members}
          currency={group.currency}
          isOpen={isSettleUpOpen}
          onClose={() => {
            setIsSettleUpOpen(false)
            handleRefresh()
          }}
          debts={group.debts}
          couples={group.couples}
          prefill={debtToSettle && {
            payerId: debtToSettle.from_user.id,
            recipientId: debtToSettle.to_user.id,
            amount: debtToSettle.amount,
            currency: debtToSettle.currency,
          }}
        />
      </div>
    </PageTransition>
  )
}

export type { Expense, GroupDetails }
