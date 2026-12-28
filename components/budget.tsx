"use client"

import { useEffect, useState } from "react"
import { format, parseISO } from "date-fns"
import { Loader2 } from "lucide-react"
import { DateRange } from "react-day-picker"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Checkbox } from "@/components/ui/checkbox"
import { CurrencySelect } from "@/components/currency-select"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { useBudget, useSaveBudget } from "@/hooks/use-budget"
import { Expense } from "@/hooks/use-groups"
import { Budget, budgetPace, dayCount } from "@/lib/budget"
import { formatMoney, MAX_AMOUNT, typedMoney, fitMoney } from "@/lib/currency"
import { cn } from "@/lib/utils"
import { lastCurrency } from "@/lib/last-currency"

const isoDay = (date: Date) => format(date, "yyyy-MM-dd")

/** Rounded down when it can still be spent and up when it is too much, so it never flatters. Small amounts stay exact. */
const whole = (amount: number, currency: string) =>
  Math.abs(amount) < 100 ? formatMoney(amount, currency) : formatMoney(amount < 0 ? Math.ceil(-amount) : Math.floor(amount), currency, 0)

const describe = (budget: Budget) => {
  const pace = budgetPace(budget, isoDay(new Date()))
  const money = (amount: number) => (budget.is_estimate ? "about " : "") + whole(amount, budget.currency)
  const spent = `${money(budget.spent)} of ${whole(budget.amount, budget.currency)} spent`
  if (pace.phase === "after") return null
  if (pace.left < 0) return { title: `${money(pace.left)} over budget`, detail: spent, isOver: true }
  if (pace.phase === "before") return { title: `${money(pace.perDay)} a day from ${format(parseISO(budget.from), "d MMM")}`, detail: spent, isOver: false }

  const { daysToGo, leftToday, perDayAfter } = pace
  if (pace.left < 0.005) return { title: "Budget used up", detail: spent, isOver: true }
  const left = `${money(pace.left)} left of ${whole(budget.amount, budget.currency)}`
  if (leftToday < 0) return { title: left, detail: `${money(perDayAfter)} a day from tomorrow`, isOver: false }
  return {
    title: `${money(leftToday)} left for today`,
    detail: `${left}, ${daysToGo === 1 ? "last day" : `${daysToGo} days to go`}`,
    isOver: false,
  }
}

/** What the group can still spend today. Gone once the last day is over. */
export const BudgetBar = ({ budget, onOpen }: { budget: Budget; onOpen: () => void }) => {
  const text = describe(budget)
  if (!text) return null
  return (
    <button onClick={onOpen} className="block w-full border-b-2 border-black bg-white px-5 py-3 text-left active:opacity-70 transition-opacity">
      <span className={cn("block break-words text-lg font-black leading-tight first-letter:uppercase", text.isOver && "text-red-600")}>{text.title}</span>
      <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-black/10">
        <span className={cn("block h-full rounded-full", text.isOver ? "bg-red-600" : "bg-black")} style={{ width: `${Math.min(100, (budget.spent / budget.amount) * 100)}%` }} />
      </span>
      <span className="mt-1.5 block break-words text-sm font-medium text-black/60 first-letter:uppercase">{text.detail}</span>
    </button>
  )
}

interface BudgetDrawerProps {
  groupId: string
  currency: string
  expenses: Expense[]
  isOpen: boolean
  onClose: () => void
}

export const BudgetDrawer = ({ groupId, currency: groupCurrency, expenses, isOpen, onClose }: BudgetDrawerProps) => {
  const { data: budget } = useBudget(groupId)
  const save = useSaveBudget(groupId)
  const [amount, setAmount] = useState("")
  const [currency, setCurrency] = useState(groupCurrency)
  const [range, setRange] = useState<DateRange>()
  const [countsEarlier, setCountsEarlier] = useState(true)

  // Only on opening: a refresh in the background must not undo what someone is typing.
  useEffect(() => {
    if (!isOpen) return
    setAmount(budget ? String(budget.amount) : "")
    // The same one that a new bill starts with.
    setCurrency(budget?.currency ?? lastCurrency.get(groupId, groupCurrency) ?? groupCurrency)
    setRange(budget ? { from: parseISO(budget.from), to: parseISO(budget.to) } : undefined)
    setCountsEarlier(budget?.counts_earlier ?? true)
  }, [isOpen])

  const total = Number(amount)
  const from = range?.from && isoDay(range.from)
  const to = range?.to && isoDay(range.to)
  const isReady = total > 0 && total <= MAX_AMOUNT && !!from && !!to
  const earlier = from ? expenses.filter((e) => e.type === "expense" && e.amount > 0 && e.date < from).length : 0

  // The calendar only stretches a finished range. Tapping a day then should start a new one.
  const pickDay = (next: DateRange | undefined, day: Date) =>
    setRange(from && to && from !== to ? { from: day, to: day } : next)

  const submit = (plan: Parameters<typeof save.mutate>[0]) =>
    save.mutate(plan, { onSuccess: onClose, onError: (error) => toast.error(error.message) })

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[94svh]">
        <form
          className="mx-auto w-full max-w-md min-h-0 overflow-y-auto px-5 pt-4 pb-8"
          onSubmit={(event) => {
            event.preventDefault()
            if (isReady && !save.isPending) submit({ amount: total, currency, from, to, counts_earlier: countsEarlier })
          }}
        >
          <DrawerTitle className="text-2xl font-black tracking-tight">Budget for everyone</DrawerTitle>
          <div className="mt-4 flex items-center gap-3">
            <CurrencySelect compact value={currency} onChange={setCurrency} recent={[groupCurrency]} className="h-14 data-[size=default]:h-14 w-20 shrink-0 rounded-xl border-2 border-black text-lg font-bold" />
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(typedMoney(e.target.value, amount, currency))}
              placeholder="0"
              aria-label="Amount"
              style={fitMoney([amount], 24, "11rem")}
              className="h-14 w-full min-w-0 rounded-xl border-2 border-black px-3 font-black placeholder:text-black/30"
            />
          </div>

          <p className="mt-5 font-bold">First and last day</p>
          <Calendar mode="range" selected={range} onSelect={pickDay} defaultMonth={range?.from} className="mt-1 w-full px-0 [--cell-size:--spacing(10)]" />

          {earlier > 0 && (
            <label className="flex min-h-11 items-center gap-3 font-bold">
              <Checkbox checked={countsEarlier} onCheckedChange={(checked) => setCountsEarlier(checked === true)} className="h-6 w-6 border-2 border-black data-[state=checked]:bg-black" />
              {earlier === 1 ? "Count the bill from before too" : `Count the ${earlier} bills from before too`}
            </label>
          )}

          <Button type="submit" disabled={!isReady || save.isPending} className="mt-3 w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
            {save.isPending && <Loader2 className="h-5 w-5 animate-spin" />}
            {isReady && dayCount(from, to) > 1 ? `Save, ${dayCount(from, to)} days` : "Save"}
          </Button>
          {budget && (
            <button type="button" onClick={() => submit(null)} disabled={save.isPending} className="mt-2 w-full h-12 font-bold text-red-600">Remove budget</button>
          )}
        </form>
      </DrawerContent>
    </Drawer>
  )
}
