"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"
import { Flame, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Owl } from "@/components/owl"
import { WrapItUp } from "@/components/wrapped-entry"
import { Member } from "@/hooks/use-groups"
import { WrappedFacts } from "@/hooks/use-wrapped"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { cn } from "@/lib/utils"

interface Award {
  key: string
  title: string
  stat: string
  user_ids: string[]
  date?: string
}

const LOOKS: Record<string, { emoji: string; color: string }> = {
  bank: { emoji: "🏦", color: "bg-green-100" },
  ghost: { emoji: "👻", color: "bg-gray-100" },
  taste: { emoji: "🍾", color: "bg-pink-100" },
  settler: { emoji: "😇", color: "bg-blue-100" },
  duo: { emoji: "👯", color: "bg-purple-100" },
  biggest: { emoji: "💸", color: "bg-orange-100" },
  day: { emoji: "🎢", color: "bg-yellow-100" },
  petty: { emoji: "🤏", color: "bg-teal-100" },
}

const fetchJson = async <T,>(url: string, options?: RequestInit) => {
  const response = await authFetch(url, options)
  if (!response.ok) throw await parseApiError(response)
  return await response.json() as T
}

interface TeaViewProps {
  groupId: string
  members: Member[]
  currentUserId: string
  billCount: number
  onStory: (facts: WrappedFacts, dates: { from: string; to: string }) => void
}

/** What it takes to have a story. Keep in sync with the server's wrapped_service.go. */
const FEWEST_BILLS = 5

export const TeaView = ({ groupId, members, currentUserId, billCount, onStory }: TeaViewProps) => {
  const { data: awards, isError } = useQuery({
    // Under "group", so it refreshes whenever the group's expenses change.
    queryKey: ["group", groupId, "awards"],
    queryFn: () => fetchJson<Award[]>(`/api/groups/${groupId}/awards`),
  })
  const roast = useMutation({
    mutationFn: () => fetchJson<{ roast: string }>(`/api/groups/${groupId}/roast`, { method: "POST" }),
    onError: (error) => toast.error(error.message),
  })

  if (isError) return <p className="p-12 text-center font-bold">Could not load the tea. Pull to refresh.</p>
  if (!awards) return <Loader2 className="h-6 w-6 animate-spin mx-auto my-16" />
  if (awards.length === 0) {
    return (
      <div className="py-20 px-6 text-center">
        <p className="text-5xl mb-4">🍵</p>
        <h2 className="text-2xl font-black italic uppercase tracking-tighter">No tea yet</h2>
        <p className="font-bold text-[#757575] mt-2">Three bills and we start talking.</p>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-5">
      <div className="bg-black text-white rounded-2xl p-5 space-y-4">
        {roast.data && <p className="text-lg font-bold leading-snug">{roast.data.roast}</p>}
        <Button
          onClick={() => roast.mutate()}
          disabled={roast.isPending}
          className="w-full h-12 bg-white text-black hover:bg-gray-200 font-black text-base"
        >
          {roast.isPending ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Flame className="h-5 w-5 mr-2" />}
          {roast.isPending ? "Cooking" : roast.data ? "Again" : "Roast us"}
        </Button>
      </div>

      {billCount >= FEWEST_BILLS ? <WrapItUp groupId={groupId} onStory={onStory} /> : (
        <div className="flex items-center gap-4 rounded-2xl border-2 border-dashed border-black px-5 py-4">
          <Owl isBlack className="h-10 w-[35px] shrink-0" />
          <span className="flex-1 font-black">Wrapped</span>
          <span className="font-bold tabular-nums">{billCount} of {FEWEST_BILLS} bills</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        {awards.map((award) => {
          const winners = award.user_ids.map((id) => members.find((m) => m.id === id)).filter((m) => !!m)
          const look = LOOKS[award.key] ?? { emoji: "🏆", color: "bg-gray-100" }
          return (
            <div
              key={award.key}
              className={cn("border-2 border-black rounded-2xl p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex flex-col min-w-0", look.color)}
            >
              <span className="text-4xl leading-none mb-3">{look.emoji}</span>
              <h3 className="font-black text-lg leading-tight tracking-tight">{award.title}</h3>
              <p className="text-sm font-medium text-black/70 mt-1 break-words">{award.stat}</p>
              <div className="mt-auto pt-3 space-y-1.5">
                {winners.map((winner) => (
                  <div key={winner.id} className="flex items-center gap-2 min-w-0">
                    <Avatar className="h-6 w-6 border border-black shrink-0">
                      <AvatarImage src={winner.avatar_url} className="object-cover" />
                      <AvatarFallback className="bg-white text-[10px] font-black">{winner.name[0]?.toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="font-bold text-sm truncate">{winner.id === currentUserId ? "You" : winner.name}</span>
                  </div>
                ))}
                {award.date && <span className="font-bold text-sm">{format(parseISO(award.date), "d MMMM yyyy")}</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
