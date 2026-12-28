"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { X } from "lucide-react"
import { Member } from "@/hooks/use-groups"
import { useItemClaims, useSuggestions } from "@/hooks/use-links"
import { formatMoney } from "@/lib/currency"
import { tellApart } from "@/lib/names"

/** Bills proposed by people with the group's link. Adding one opens the normal form to check it. */
export const SuggestionsBar = ({ groupId, members }: { groupId: string; members: Member[] }) => {
  const router = useRouter()
  const { suggestions, dismiss } = useSuggestions(groupId)
  const { claims, dismiss: dismissClaim } = useItemClaims(groupId)
  const named = tellApart(members)
  const nameOf = (id: string) => {
    const name = members.find((m) => m.id === id)?.name
    // A first name, unless there are two of them.
    return (name && members.filter((m) => m.name === name).length > 1 ? named.find((m) => m.id === id)!.name : name?.split(" ")[0]) ?? "Someone"
  }

  // Anyone with the link can send these, so they must never push the group itself off the screen.
  const [isShowingAll, setIsShowingAll] = useState(false)
  const all = [
    ...suggestions.map((s) => ({
      key: s.id,
      title: `${s.description}, ${formatMoney(s.amount, s.currency)}`,
      detail: `${nameOf(s.suggested_by)} suggested this from the link`,
      open: `/expenses/add?${new URLSearchParams({ groupId, suggestion: s.id, payer: s.paid_by, description: s.description, amount: String(s.amount), currency: s.currency })}`,
      decline: () => dismiss.mutate(s.id),
    })),
    ...claims.map((c) => ({
      key: `${c.expense_id}-${c.user_id}`,
      title: c.description,
      detail: `${nameOf(c.user_id)} picked what they had`,
      open: `/expenses/edit?${new URLSearchParams({ groupId, expenseId: c.expense_id, claim: c.user_id })}`,
      decline: () => dismissClaim.mutate(c),
    })),
  ]
  const shown = isShowingAll ? all : all.slice(0, all.length > 2 ? 1 : 2)
  const hidden = all.length - shown.length

  return <>{shown.map((s) => (
    <div key={s.key} className="flex items-center gap-2 border-b-2 border-black bg-[#FFF6CC] pl-4 pr-1 py-2.5">
      <div className="flex-1 min-w-0">
        <p className="truncate font-bold">{s.title}</p>
        <p className="truncate text-sm text-black/60">{s.detail}</p>
      </div>
      <button
        onClick={() => router.push(s.open)}
        className="h-11 shrink-0 rounded-xl border-2 border-black bg-white px-4 font-bold active:scale-[0.97] transition-transform"
      >
        Check
      </button>
      <button onClick={s.decline} aria-label={`Decline ${s.title}`} className="h-11 w-11 shrink-0 flex items-center justify-center text-black/60 active:text-black">
        <X className="h-5 w-5" strokeWidth={2.5} />
      </button>
    </div>
  ))}
  {hidden > 0 && (
    <button onClick={() => setIsShowingAll(true)} className="w-full h-11 border-b-2 border-black bg-[#FFF6CC] text-sm font-bold active:opacity-70">
      {hidden} more suggestions
    </button>
  )}</>
}
