"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { X } from "lucide-react"
import { Member } from "@/hooks/use-groups"
import { useSuggestions } from "@/hooks/use-links"
import { formatMoney } from "@/lib/currency"

/** Bills proposed by people with the group's link. Adding one opens the normal form to check it. */
export const SuggestionsBar = ({ groupId, members }: { groupId: string; members: Member[] }) => {
  const router = useRouter()
  const { suggestions, dismiss } = useSuggestions(groupId)
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name.split(" ")[0] ?? "Someone"

  // Anyone with the link can send these, so they must never push the group itself off the screen.
  const [isShowingAll, setIsShowingAll] = useState(false)
  const shown = isShowingAll ? suggestions : suggestions.slice(0, suggestions.length > 2 ? 1 : 2)
  const hidden = suggestions.length - shown.length

  return <>{shown.map((s) => (
    <div key={s.id} className="flex items-center gap-2 border-b-2 border-black bg-[#FFF6CC] pl-4 pr-1 py-2.5">
      <div className="flex-1 min-w-0">
        <p className="truncate font-bold">{s.description}, {formatMoney(s.amount, s.currency)}</p>
        <p className="truncate text-sm text-black/60">{nameOf(s.suggested_by)} suggested this from the link</p>
      </div>
      <button
        onClick={() => router.push(`/expenses/add?${new URLSearchParams({
          groupId, suggestion: s.id, payer: s.paid_by, description: s.description, amount: String(s.amount), currency: s.currency,
        })}`)}
        className="h-11 shrink-0 rounded-xl border-2 border-black bg-white px-4 font-bold active:scale-[0.97] transition-transform"
      >
        Check
      </button>
      <button onClick={() => dismiss.mutate(s.id)} aria-label={`Decline ${s.description}`} className="h-11 w-11 shrink-0 flex items-center justify-center text-black/60 active:text-black">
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
