"use client"

import { format, parseISO } from "date-fns"
import { Repeat } from "lucide-react"
import { toast } from "sonner"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Every, EVERY, RecurringBill, useRepeatBill, useStopRepeating } from "@/hooks/use-recurring"
import { formatMoney } from "@/lib/currency"
import { cn } from "@/lib/utils"

const day = (iso: string) => format(parseISO(iso.slice(0, 10)), "d MMMM")

/** Everything that repeats in a group. */
export const RecurringDrawer = ({ bills, isOpen, onClose }: { bills: RecurringBill[]; isOpen: boolean; onClose: () => void }) => {
  const stop = useStopRepeating()
  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[88svh]">
        <div className="mx-auto w-full max-w-md min-h-0 overflow-y-auto pt-4 pb-8">
          <DrawerTitle className="px-5 pb-2 text-2xl font-black tracking-tight">Repeating bills</DrawerTitle>
          <ul className="divide-y-2 divide-black">
            {bills.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-black">{b.bill.description}</p>
                  <p className="font-medium text-black/60">{formatMoney(b.bill.amount, b.bill.currency)} {EVERY[b.every].toLowerCase()}</p>
                  {b.problem
                    ? <p className="font-bold text-red-600">{b.problem} Add it again with the right people.</p>
                    : <p className="font-medium text-black/60">Next on {day(b.next_on)}</p>}
                </div>
                <button
                  disabled={stop.isPending}
                  onClick={() => stop.mutate(b.id, { onSuccess: () => bills.length === 1 && onClose(), onError: (error) => toast.error(error.message) })}
                  className="h-11 shrink-0 rounded-xl border-2 border-black px-4 font-bold active:scale-[0.97] transition-transform"
                >
                  {b.problem ? "Remove" : "Stop"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </DrawerContent>
    </Drawer>
  )
}

/** Only when a bill has stopped repeating by itself, because then rent would silently be missing. */
export const RecurringProblemBar = ({ bills, onOpen }: { bills: RecurringBill[]; onOpen: () => void }) => {
  const stopped = bills.filter((b) => b.problem)
  if (stopped.length === 0) return null
  return (
    <button onClick={onOpen} className="flex w-full items-center gap-3 border-b-2 border-black bg-[#FFF6CC] px-5 py-3 text-left active:opacity-70 transition-opacity">
      <Repeat className="h-5 w-5 shrink-0" strokeWidth={2.5} />
      <span className="min-w-0 flex-1 truncate font-bold">{stopped[0].bill.description} has stopped repeating</span>
    </button>
  )
}

/** Picks how often a bill is added again. */
export const EveryPicker = ({ value, onPick, canStop }: { value: Every | null; onPick: (every: Every | null) => void; canStop?: boolean }) => (
  <div className="flex flex-col p-1.5">
    {canStop && <button type="button" aria-pressed={!value} onClick={() => onPick(null)} className={cn("h-11 rounded-lg px-4 text-left font-bold active:bg-black/5", !value && "bg-black text-white")}>Just once</button>}
    {(Object.keys(EVERY) as Every[]).map((every) => (
      <button key={every} type="button" aria-pressed={every === value} onClick={() => onPick(every)} className={cn("h-11 rounded-lg px-4 text-left font-bold active:bg-black/5", every === value && "bg-black text-white")}>
        {EVERY[every]}
      </button>
    ))}
  </div>
)

export const RepeatDrawer = ({ expenseId, isOpen, onClose }: { expenseId: string; isOpen: boolean; onClose: () => void }) => {
  const repeat = useRepeatBill()
  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined}>
        <div className="mx-auto w-full max-w-md px-3.5 pt-4 pb-8">
          <DrawerTitle className="px-1.5 pb-2 text-2xl font-black tracking-tight">Add this bill again</DrawerTitle>
          <EveryPicker
            value={null}
            onPick={(every) => every && !repeat.isPending && repeat.mutate({ expenseId, every }, {
              onSuccess: () => {
                toast.success(`${EVERY[every]} from now on`)
                onClose()
              },
              onError: (error) => toast.error(error.message),
            })}
          />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
