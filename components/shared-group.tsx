"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"
import { Check, ChevronDown, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import { CurrencySelect } from "@/components/currency-select"
import { DashboardLoading } from "@/components/dashboard-loading"
import { Owl } from "@/components/owl"
import { TabBar } from "@/components/tab-bar"
import { useAuth } from "@/contexts/auth-context"
import { useGroups } from "@/hooks/use-groups"
import { SharedGroup, useSharedGroup, useSuggest, useClaimItems } from "@/hooks/use-links"
import { fitMoney, balancesFromDebts, formatMoney, joinMoney, MAX_AMOUNT, formatSigned, typedMoney, hasFraction } from "@/lib/currency"
import { forViewer, partnerOf, standIn } from "@/lib/couples"
import { agreedInvite } from "@/lib/links"
import { cn } from "@/lib/utils"
import { initialsOf } from "@/lib/names"

const JUST_LOOKING = "nobody"
const meKey = (code: string) => `unwise-shared-me:${code}`
/** Who this person said they are, on a page that works without signing in. */
export const sharedMe = {
  get: (code: string) => {
    try {
      return localStorage.getItem(meKey(code))
    } catch {
      return null
    }
  },
  set: (code: string, id: string | null) => {
    try {
      if (id) localStorage.setItem(meKey(code), id)
      else localStorage.removeItem(meKey(code))
    } catch {
      // They are asked again next time.
    }
  },
}
/** Without the "(guest 2)" of someone with the same name as another. */

export const BrokenLink = ({ message }: { message: string }) => {
  const router = useRouter()
  return (
    <main className="min-h-[100svh] bg-white flex flex-col items-center justify-center gap-6 p-6 text-center">
      <Owl isBlack isFull className="h-40 w-[145px]" />
      <h1 className="max-w-xs text-2xl font-black text-balance">{message}</h1>
      <Button onClick={() => router.push("/")} className="h-14 w-full max-w-xs rounded-xl text-base font-bold">Open Unwise</Button>
    </main>
  )
}

const Face = ({ member, className }: { member: SharedGroup["members"][number]; className?: string }) => (
  <Avatar className={cn("border-2 border-black", className)}>
    <AvatarImage src={member.avatar_url} className="object-cover" />
    <AvatarFallback className="bg-white font-black">{initialsOf(member.name)}</AvatarFallback>
  </Avatar>
)

const WhoAreYou = ({ group, onPick }: { group: SharedGroup; onPick: (id: string) => void }) => (
  <main className="min-h-[100svh] bg-[#FFD60A] px-6 pt-[calc(env(safe-area-inset-top)+3rem)] pb-10 flex flex-col items-center">
    <Owl isBlack isFull className="h-36 w-[130px]" />
    <p className="mt-5 text-lg font-bold text-center [overflow-wrap:anywhere]">{group.name}</p>
    <h1 className="text-4xl font-black italic uppercase tracking-tighter leading-[0.95] text-center">Which one are you?</h1>
    <div className="mt-8 w-full max-w-md flex flex-wrap justify-center gap-x-3 gap-y-5">
      {group.members.filter((m) => m.is_guest).map((member) => (
        <button key={member.id} onClick={() => onPick(member.id)} className="w-[30%] flex flex-col items-center gap-2 active:scale-95 transition-transform">
          <Face member={member} className="h-20 w-20 text-xl shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]" />
          <span className="w-full truncate text-center font-bold">{member.name}</span>
        </button>
      ))}
    </div>
    <button onClick={() => onPick(JUST_LOOKING)} className="mt-auto pt-8 h-20 font-bold underline decoration-2 underline-offset-4">None of these</button>
  </main>
)

const SuggestDrawer = ({ code, group, meId, isOpen, onClose }: { code: string; group: SharedGroup; meId: string; isOpen: boolean; onClose: () => void }) => {
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [currency, setCurrency] = useState(group.currency)
  const [paidBy, setPaidBy] = useState(meId)
  const suggest = useSuggest(code)
  const total = Math.round((parseFloat(amount) || 0) * 100) / 100
  const isReady = !!description.trim() && total > 0 && total <= MAX_AMOUNT

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined}>
        <form
          className="mx-auto w-full max-w-md overflow-y-auto px-6 pt-5 pb-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!isReady) return
            if (hasFraction(total, currency)) return void toast.error(`There is nothing smaller than ${formatMoney(1, currency)}. Use a whole amount.`)
            suggest.mutate({ suggested_by: meId, paid_by: paidBy, description, amount: total, currency }, {
              onSuccess: () => {
                toast.success("Sent. Someone in the group has to add it.")
                setDescription("")
                setAmount("")
                onClose()
              },
              onError: (error) => toast.error(error.message),
            })
          }}
        >
          <DrawerTitle className="text-2xl font-black tracking-tight">Suggest a bill</DrawerTitle>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={100} placeholder="What was it for?" aria-label="What was it for?" className="h-14 rounded-xl border-2 border-black text-base font-bold" />
          <div className="flex gap-2">
            <CurrencySelect value={currency} onChange={setCurrency} recent={[group.currency]} compact className="!h-14 w-20 shrink-0 rounded-xl border-2 border-black text-base font-bold" />
            <Input value={amount} onChange={(e) => setAmount(typedMoney(e.target.value, amount))} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" aria-label="Amount" style={fitMoney([amount], 20, "10rem")} className="h-14 rounded-xl border-2 border-black font-black" />
          </div>
          <fieldset>
            <legend className="mb-2 font-bold">Who paid?</legend>
            <div className="flex flex-wrap gap-2">
              {group.members.map(({ id, name }) => (
                <button key={id} type="button" aria-pressed={id === paidBy} onClick={() => setPaidBy(id)} className={cn("h-11 max-w-full truncate rounded-xl border-2 border-black px-4 font-bold", id === paidBy && "bg-black text-white")}>
                  {id === meId ? "Me" : name}
                </button>
              ))}
            </div>
          </fieldset>
          <Button type="submit" disabled={!isReady || suggest.isPending} className="w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
            {suggest.isPending && <Loader2 className="h-5 w-5 animate-spin" />} Send
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  )
}

interface SharedBillProps {
  code: string
  bill: SharedGroup["bills"][number]
  me?: SharedGroup["members"][number]
  nameOf: (id: string) => string
}

const SharedBill = ({ code, bill, me, nameOf }: SharedBillProps) => {
  const claim = useClaimItems(code, bill.id)
  const [isOpen, setIsOpen] = useState(false)
  const items = bill.items ?? []
  const waiting = me && bill.claims?.[me.id]
  /** What they have on the bill, or have said they had. */
  const had = waiting ?? items.flatMap((item, i) => (me && item.price > 0 && item.people.includes(me.id) ? [i] : []))
  const [picked, setPicked] = useState<number[] | null>(null)
  const mine = picked ?? had
  const isChanged = !!picked && [...picked].sort().join() !== [...had].sort().join()
  const share = me && bill.shares[me.id]

  const summary = (
    <>
      <span className="flex-1 min-w-0">
        <span className="block truncate font-bold">{bill.description}</span>
        <span className="block truncate text-sm text-muted-foreground">
          {format(parseISO(bill.date), "d MMM")}, {bill.paid_by.map(nameOf).join(" and ") || "someone"} paid
        </span>
      </span>
      <span className="text-right">
        <span className="block font-bold">{formatMoney(bill.amount, bill.currency)}</span>
        {!!share && !bill.is_payment && <span className="block text-sm text-muted-foreground">Your share {formatMoney(share, bill.currency)}</span>}
      </span>
    </>
  )
  if (items.length === 0) return <li className="px-5 py-3 flex items-center gap-3">{summary}</li>

  return (
    <li>
      <button onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-5 py-3 text-left active:bg-black/5 transition-colors">
        {summary}
        <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", isOpen && "rotate-180")} strokeWidth={2.5} />
      </button>
      {isOpen && (
        <div className="px-5 pb-4">
          {me && <p className="pb-1 font-black">What did you have?</p>}
          {items.map((item, i) => {
            const people = item.price <= 0 ? item.people : [...item.people.filter((id) => id !== me?.id), ...(me && mine.includes(i) ? [me.id] : [])]
            const line = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{item.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{people.map(nameOf).join(", ")}</span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatSigned(item.price, bill.currency)}</span>
              </>
            )
            // A line that takes something off belongs to the bill, not to a person.
            if (!me || item.price <= 0) return <div key={i} className="flex min-h-12 items-center gap-3 py-1.5">{line}</div>
            return (
              <button key={i} role="checkbox" aria-checked={mine.includes(i)} onClick={() => setPicked(mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i])} className="flex min-h-12 w-full items-center gap-3 py-1.5 text-left active:opacity-60">
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-black", mine.includes(i) && "bg-black text-white")}>{mine.includes(i) && <Check className="h-4 w-4" strokeWidth={4} />}</span>
                {line}
              </button>
            )
          })}
          {isChanged ? (
            <Button
              disabled={claim.isPending}
              onClick={() => claim.mutate({ user_id: me!.id, items: mine, version: bill.version }, {
                onSuccess: () => {
                  toast.success("Sent. Someone in the group has to accept it.")
                  setPicked(null)
                },
                onError: (error) => toast.error(error.message),
              })}
              className="mt-3 h-12 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800"
            >
              {claim.isPending && <Loader2 className="h-5 w-5 animate-spin" />} Send
            </Button>
          ) : waiting && <p className="mt-2 font-bold">Waiting for the group</p>}
        </div>
      )}
    </li>
  )
}

/** A group as seen by someone who only has its link. They can look and suggest, nothing else. */
export const SharedGroupView = ({ code }: { code: string }) => {
  const router = useRouter()
  const { user } = useAuth()
  const { data: group, error } = useSharedGroup(code)
  const { data: myGroups } = useGroups()
  const [meId, setMeId] = useState<string | null>()
  const [isSuggesting, setIsSuggesting] = useState(false)

  useEffect(() => setMeId(sharedMe.get(code)), [code])

  const isMember = !!user && !!group && !!myGroups?.some((g) => g.id === group.id)
  useEffect(() => {
    if (isMember) router.replace(`/groups/${group.id}`)
  }, [isMember, group?.id, router])

  const pick = (id: string | null) => {
    setMeId(id)
    window.scrollTo(0, 0)
    sharedMe.set(code, id)
    // Someone who scans the code at the table wants to order, not to read old bills.
    if (id && id !== JUST_LOOKING && group?.has_open_tab) router.push(`/j/${code}/tab`)
  }

  if (error && !group) return <BrokenLink message={error.message} />
  if (!group || meId === undefined || isMember || (user && !myGroups)) return <DashboardLoading />

  const guests = group.members.filter((m) => m.is_guest)
  // Someone can have joined as this person since the last visit.
  const me = guests.find((m) => m.id === meId)
  if (!me && meId !== JUST_LOOKING && guests.length > 0) return <WhoAreYou group={group} onPick={pick} />

  const nameOf = (id: string) => (id === me?.id ? "You" : group.members.find((m) => m.id === id)?.name ?? "Someone who left")
  /** The server names a couple after both. */
  const debtorName = (person: { id: string; name: string }) => (partnerOf(group.couples, person.id) ? undefined : group.members.find((m) => m.id === person.id)?.name) ?? person.name
  const debts = forViewer(group.debts, group.couples, me?.id)
  const myDebts = me ? debts.filter((d) => d.from_user.id === me.id || d.to_user.id === me.id) : []
  /** Whoever is not in the group has no reason to read its bills. */
  const isClosed = group.hides_bills || !me
  const join = () => {
    agreedInvite.set(code)
    router.push(`/j/${code}/join${me ? `?me=${me.id}` : ""}`)
  }

  return (
    <main className="min-h-[100svh] bg-white pb-40">
      <header className="bg-black text-white px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-6">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-3">
            <Owl className="h-11 w-[38px]" />
            <h1 className="min-w-0 text-3xl font-black italic uppercase tracking-tighter leading-none line-clamp-2 [overflow-wrap:anywhere]">{group.name}</h1>
          </div>
          {me && (
            <div className="mt-6">
              <p className="text-lg font-bold">
                Hi {me.name}. <button onClick={() => pick(null)} className="text-white/60 underline underline-offset-4">Not you?</button>
              </p>
              {group.hides_bills ? (
                <p className="mt-1 text-4xl font-black tracking-tighter leading-none">Join to see your bills</p>
              ) : myDebts.length === 0 ? (
                <p className="mt-1 text-4xl font-black tracking-tighter">You&apos;re settled up</p>
              ) : myDebts.map((debt) => {
                const isOwing = debt.from_user.id === me.id
                return (
                  <p key={`${debt.from_user.id}-${debt.to_user.id}-${debt.currency}`} className="mt-2">
                    <span className="block font-bold text-white/70">{isOwing ? `You owe ${debtorName(debt.to_user)}` : `${debtorName(debt.from_user)} owes you`}</span>
                    <span className={cn("block font-black leading-tight tracking-tighter", isOwing ? "text-[#FFD60A]" : "text-green-400")} style={fitMoney([formatMoney(debt.amount, debt.currency)], 36, "3rem")}>{formatMoney(debt.amount, debt.currency)}</span>
                  </p>
                )
              })}
            </div>
          )}
        </div>
      </header>

      {group.has_open_tab && me && <TabBar onOpen={() => router.push(`/j/${code}/tab`)} />}

      {isClosed ? (
        <div className="flex flex-col items-center gap-5 px-6 pt-16 text-center">
          <Owl isBlack isFull className="h-40 w-[145px]" />
          {!me && <p className="max-w-xs text-2xl font-black tracking-tight text-balance">Join to see the bills and who owes what</p>}
          {!me && guests.length > 0 && <button onClick={() => pick(null)} className="h-11 font-bold underline decoration-2 underline-offset-4">Pick your name</button>}
        </div>
      ) : <div className="mx-auto max-w-2xl">
        <h2 className="px-5 pt-6 pb-2 text-xl font-black">Everyone</h2>
        <ul className="divide-y-2 divide-black border-y-2 border-black">
          {/* A couple has one balance, so also one row. */}
          {group.members.filter((member) => standIn(group.couples, member.id, me?.id) === member.id).map((member) => {
            const partner = partnerOf(group.couples, member.id)
            const balances = balancesFromDebts(debts, member.id)
            const owed = balances.filter((b) => b.amount > 0)
            const owes = balances.filter((b) => b.amount < 0)
            return (
              <li key={member.id} className="px-5 py-3 flex items-center gap-3">
                <Face member={member} className="h-10 w-10 text-sm" />
                <span className="flex-1 min-w-0">
                  <span className="block truncate font-bold">{nameOf(member.id)}{partner && ` and ${nameOf(partner)}`}</span>
                </span>
                <span className="text-right text-sm font-bold">
                  {balances.length === 0 && <span className="text-muted-foreground">Settled up</span>}
                  {owed.length > 0 && <span className="block text-green-600">gets {joinMoney(owed, group.currency)}</span>}
                  {owes.length > 0 && <span className="block text-orange-600">owes {joinMoney(owes, group.currency)}</span>}
                </span>
              </li>
            )
          })}
        </ul>

        {(group.bills.length > 0 || group.suggestions.length > 0) && <h2 className="px-5 pt-8 pb-2 text-xl font-black">Bills</h2>}
        <ul className="divide-y-2 divide-black border-y-2 border-black empty:hidden">
          {group.suggestions.map((s) => (
            <li key={s.id} className="px-5 py-3 flex items-center gap-3 bg-[#FFF6CC]">
              <div className="flex-1 min-w-0">
                <p className="truncate font-bold">{s.description}</p>
                <p className="text-sm text-muted-foreground">Waiting for the group</p>
              </div>
              <span className="font-bold">{formatMoney(s.amount, s.currency)}</span>
            </li>
          ))}
          {group.bills.map((bill) => (
            // Starts again when the bill changes, because its lines can have moved.
            <SharedBill key={`${bill.id}-${bill.version}`} code={code} bill={bill} me={me} nameOf={nameOf} />
          ))}
        </ul>
      </div>}

      <div className="fixed inset-x-0 bottom-0 z-40 bg-white border-t-4 border-black px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="mx-auto max-w-2xl flex gap-3">
          {me && <button onClick={() => setIsSuggesting(true)} className="h-14 flex-1 rounded-xl border-2 border-black font-bold active:scale-[0.97] transition-transform">Suggest a bill</button>}
          <button onClick={join} className="h-14 flex-1 rounded-xl bg-black text-white font-bold active:scale-[0.97] transition-transform">{me ? "Join" : "Join the group"}</button>
        </div>
      </div>
      {me && <SuggestDrawer key={me.id} code={code} group={group} meId={me.id} isOpen={isSuggesting} onClose={() => setIsSuggesting(false)} />}
    </main>
  )
}
