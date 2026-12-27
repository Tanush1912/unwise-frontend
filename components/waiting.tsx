"use client"

import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { ChevronRight, CloudOff, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ChangeLine } from "@/components/bill-history"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { useAuth } from "@/contexts/auth-context"
import { invalidateBalances, Member, useWaiting } from "@/hooks/use-groups"
import { formatMoney } from "@/lib/currency"
import { changesBetween } from "@/lib/history"
import { decide, forget, Waiting } from "@/lib/outbox"
import { fromBody, SavedExpense, toVersion } from "@/lib/outbox-merge"

const nameOfBill = (item: Waiting) => item.base?.description ?? item.body?.description ?? "A bill"
const QUESTIONS = {
  conflict: (by: string, bill: string) => `${by} changed ${bill} too`,
  deleted: (by: string, bill: string) => `${by} deleted ${bill}`,
  changed: (by: string, bill: string) => `${by} changed ${bill} after you deleted it`,
  refused: (_by: string, bill: string) => `${bill} could not be saved`,
}
export const questionOf = (item: Waiting) => QUESTIONS[item.problem!](item.by ?? "Someone", nameOfBill(item))

const Version = ({ title, base, version, nameOf }: { title: string; base: SavedExpense; version: SavedExpense; nameOf: (id: string) => string }) => (
  <section className="border-t-2 border-black py-4">
    <h3 className="flex items-baseline justify-between gap-4 text-lg font-black">
      <span>{title}</span>
      <span>{formatMoney(version.total_amount, version.currency)}</span>
    </h3>
    <div className="mt-1.5 space-y-1">
      {changesBetween(toVersion(base), toVersion(version), nameOf).map((change, i) => <ChangeLine key={i} change={change} />)}
    </div>
  </section>
)

/** Asks about the one change that nobody but this person can decide on. */
const Decision = ({ item, members, onClose }: { item: Waiting; members: Member[]; onClose: () => void }) => {
  const router = useRouter()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<"mine" | "theirs" | null>(null)
  const by = item.by ?? "Someone"
  const nameOf = (id: string) => (id === user?.id ? "You" : members.find((m) => m.id === id)?.name ?? "Someone who left")
  const mine = item.body && fromBody(item.body, item.expenseId, item.base)

  const pick = async (useMine: boolean) => {
    setBusy(useMine ? "mine" : "theirs")
    try {
      const { left, refused } = await decide(item, useMine)
      refused.forEach((message) => toast.error(message))
      await invalidateBalances(queryClient)
      // It was changed again in the meantime, so there is a new version to look at first.
      if (left) toast(questionOf(left))
      else onClose()
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setBusy(null)
    }
  }
  const labels = {
    conflict: ["Use mine", `Keep ${by}'s`],
    deleted: ["Put it back with my change", "Leave it deleted"],
    changed: ["Delete it anyway", "Keep it"],
    refused: ["Change it", "Drop it"],
  }[item.problem!]

  return (
    <>
      <DrawerTitle className="pb-4 text-2xl font-black tracking-tight break-words">{questionOf(item)}</DrawerTitle>
      {item.problem === "refused" && <p className="border-t-2 border-black py-4 font-bold">{item.error}</p>}
      {item.base && item.theirs && <Version title={`${by}'s`} base={item.base} version={item.theirs} nameOf={nameOf} />}
      {item.base && mine && <Version title="Yours" base={item.base} version={mine} nameOf={nameOf} />}
      <div className="space-y-2 border-t-2 border-black pt-4">
        <Button
          disabled={!!busy}
          onClick={() => (item.problem === "refused" ? router.push(`/expenses/edit?expenseId=${item.expenseId}&groupId=${item.groupId}`) : pick(true))}
          className="h-14 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800"
        >
          {busy === "mine" && <Loader2 className="h-5 w-5 animate-spin" />} {labels[0]}
        </Button>
        <Button
          variant="outline"
          disabled={!!busy}
          onClick={() => (item.problem === "refused" ? forget(item).then(onClose) : pick(false))}
          className="h-14 w-full rounded-xl border-2 border-black text-base font-bold"
        >
          {busy === "theirs" && <Loader2 className="h-5 w-5 animate-spin" />} {labels[1]}
        </Button>
      </div>
    </>
  )
}

/** What this phone still has to send, and what it needs an answer for first. */
export const WaitingBar = ({ groupId, members }: { groupId: string; members: Member[] }) => {
  const items = useWaiting(groupId)
  const [openedId, setOpenedId] = useState<string | null>(null)
  const problems = items.filter((item) => item.problem)
  const opened = problems.find((item) => item.expenseId === openedId)
  const count = items.length - problems.length

  return (
    <>
      {count > 0 && (
        <p className="flex items-center gap-3 border-b-2 border-black bg-white px-5 py-3 font-bold">
          <CloudOff className="h-5 w-5 shrink-0" strokeWidth={2.5} /> {count === 1 ? "1 bill is" : `${count} bills are`} only on this phone. Balances don&apos;t count {count === 1 ? "it" : "them"} yet.
        </p>
      )}
      {problems.map((item) => (
        <button key={item.expenseId} onClick={() => setOpenedId(item.expenseId)} className="flex w-full items-center gap-3 border-b-2 border-black bg-[#FFD60A] px-5 py-3.5 text-left font-black active:opacity-70 transition-opacity">
          <span className="min-w-0 flex-1 truncate">{questionOf(item)}</span>
          <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={3} />
        </button>
      ))}
      <Drawer open={!!opened} onOpenChange={(open) => !open && setOpenedId(null)}>
        <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[90svh]">
          <div className="mx-auto w-full max-w-md min-h-0 overflow-y-auto px-5 pt-4 pb-8">
            {opened && <Decision key={opened.expenseId} item={opened} members={members} onClose={() => setOpenedId(null)} />}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
