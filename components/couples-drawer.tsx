"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { GroupDetails, invalidateBalances } from "@/hooks/use-groups"
import { authFetch } from "@/lib/auth-fetch"
import { parseApiError } from "@/lib/api-error"
import { partnerOf } from "@/lib/couples"
import { cn } from "@/lib/utils"

/** Picks two people who pay and get paid as one. */
export const CouplesDrawer = ({ group, isOpen, onClose }: { group: GroupDetails; isOpen: boolean; onClose: () => void }) => {
  const queryClient = useQueryClient()
  const [picked, setPicked] = useState<string[]>([])
  const save = useMutation({
    mutationFn: async ({ members, isTogether }: { members: string[]; isTogether: boolean }) => {
      const response = await authFetch(`/api/groups/${group.id}/couples`, { method: "PUT", body: JSON.stringify({ members, is_together: isTogether }) })
      if (!response.ok) throw await parseApiError(response)
      await invalidateBalances(queryClient)
    },
    onSuccess: () => setPicked([]),
    onError: (error) => toast.error(error.message),
  })
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? "Someone who left"
  const single = group.members.filter((m) => !partnerOf(group.couples, m.id))

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[88svh]">
        <div className="mx-auto w-full max-w-md min-h-0 overflow-y-auto px-5 pt-4 pb-8">
          <DrawerTitle className="text-2xl font-black tracking-tight">Who settles together?</DrawerTitle>
          {group.couples.length > 0 && (
            <ul className="mt-3 divide-y-2 divide-black border-y-2 border-black">
              {group.couples.map(([a, b]) => (
                <li key={a} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 break-words text-lg font-black">{nameOf(a)} &amp; {nameOf(b)}</span>
                  <button disabled={save.isPending} onClick={() => save.mutate({ members: [a, b], isTogether: false })} className="h-11 shrink-0 rounded-xl border-2 border-black px-4 font-bold active:scale-[0.97] transition-transform">Separate</button>
                </li>
              ))}
            </ul>
          )}
          {single.length > 1 && (
            <>
              <div className="mt-5 flex flex-wrap gap-2">
                {single.map(({ id, name }) => {
                  const isPicked = picked.includes(id)
                  return (
                    <button
                      key={id}
                      aria-pressed={isPicked}
                      onClick={() => setPicked(isPicked ? picked.filter((other) => other !== id) : [...picked, id].slice(-2))}
                      className={cn("h-11 max-w-full truncate rounded-xl border-2 border-black px-4 font-bold active:scale-[0.97] transition-transform", isPicked && "bg-black text-white")}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
              <Button disabled={picked.length !== 2 || save.isPending} onClick={() => save.mutate({ members: picked, isTogether: true })} className="mt-5 h-14 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800">
                {save.isPending && <Loader2 className="h-5 w-5 animate-spin" />} Settle together
              </Button>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
