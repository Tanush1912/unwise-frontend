"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { format, startOfYear, subDays } from "date-fns"
import { Loader2, X } from "lucide-react"
import { DateRange } from "react-day-picker"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Owl } from "@/components/owl"
import { hasStory, WrappedFacts, wrappedQuery } from "@/hooks/use-wrapped"
import { cn } from "@/lib/utils"

const BUTTON = "h-11 rounded-xl border-2 border-black px-3.5 text-[15px] font-bold active:scale-[0.97] transition-transform"

interface WrappedBarProps {
  groupName: string
  offer: "ask" | "ready"
  onAnswer: (isOver: boolean) => void
  onPlay: () => void
  onDismiss: () => void
}

/** Takes the place of the owl's usual bar when a trip has ended. */
export const WrappedBar = ({ groupName, offer, onAnswer, onPlay, onDismiss }: WrappedBarProps) =>
  offer === "ask" ? (
    <div className="bg-[#FFD60A] px-4 py-3.5 flex items-center gap-4">
      <Owl isBlack isFull className="h-[86px] w-[78px]" />
      <div className="min-w-0">
        <p className="text-xl font-black tracking-tight leading-tight line-clamp-2 break-words">Is {groupName} over?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button onClick={() => onAnswer(true)} className={cn(BUTTON, "bg-black text-white")}>Yes, show us</button>
          <button onClick={() => onAnswer(false)} className={BUTTON}>Not yet</button>
        </div>
      </div>
    </div>
  ) : (
    <div className="bg-[#FFD60A] flex items-center">
      <button onClick={onPlay} className="flex-1 min-w-0 pl-4 py-3 flex items-center gap-4 text-left active:opacity-70 transition-opacity">
        <Owl isBlack className="h-12 w-11" />
        <span className="min-w-0">
          <span className="block font-black text-base truncate">{groupName}, wrapped</span>
          <span className="block text-sm font-medium text-black/70">See how it went</span>
        </span>
      </button>
      <button onClick={onDismiss} aria-label="Hide" className="h-[72px] w-12 shrink-0 flex items-center justify-center text-black/60 active:text-black transition-colors">
        <X className="h-4 w-4" />
      </button>
    </div>
  )

const day = (date: Date) => format(date, "yyyy-MM-dd")
const RANGES = {
  Everything: () => ["", ""],
  "Last 30 days": () => [day(subDays(new Date(), 30)), ""],
  "This year": () => [day(startOfYear(new Date())), ""],
  "Pick dates": (picked?: DateRange) => (picked?.from && picked.to ? [day(picked.from), day(picked.to)] : null),
}

/** Tells the story whenever someone asks for it, over any dates. */
export const WrapItUp = ({ groupId, onStory }: { groupId: string; onStory: (facts: WrappedFacts, dates: { from: string; to: string }) => void }) => {
  const queryClient = useQueryClient()
  const [isOpen, setIsOpen] = useState(false)
  const [choice, setChoice] = useState<keyof typeof RANGES>("Everything")
  const [picked, setPicked] = useState<DateRange>()
  const range = RANGES[choice](picked)

  const load = useMutation({
    mutationFn: ([from, to]: string[]) => queryClient.fetchQuery(wrappedQuery(groupId, from, to)),
    onSuccess: (wrapped, [from, to]) => {
      if (!hasStory(wrapped)) {
        toast.error(`A story takes 5 bills. There ${wrapped.bills === 1 ? "is" : "are"} ${wrapped.bills || "none"} here.`)
        return
      }
      setIsOpen(false)
      onStory(wrapped, { from, to })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="w-full h-16 flex items-center justify-center gap-3 bg-[#FFD60A] border-2 border-black rounded-2xl font-black text-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all"
      >
        <Owl isBlack className="h-10 w-[35px]" />
        Wrap it up
      </button>
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[94svh]">
          <div className="mx-auto w-full max-w-md overflow-y-auto px-5 pt-5 pb-8">
            <DrawerTitle className="text-2xl font-black tracking-tight">Wrap up what?</DrawerTitle>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((name) => (
                <button key={name} onClick={() => setChoice(name)} aria-pressed={name === choice} className={cn(BUTTON, "h-12", name === choice && "bg-[#FFD60A]")}>
                  {name}
                </button>
              ))}
            </div>
            {choice === "Pick dates" && (
              <Calendar mode="range" selected={picked} onSelect={setPicked} disabled={{ after: new Date() }} className="mt-3 w-full [--cell-size:--spacing(10)]" />
            )}
            <Button onClick={() => range && load.mutate(range)} disabled={!range || load.isPending} className="mt-5 w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
              {load.isPending && <Loader2 className="h-5 w-5 animate-spin" />}
              Wrap it up
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
