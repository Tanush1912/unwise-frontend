import { MoneyStack } from "@/components/money-stack"
import { CurrencyAmount } from "@/lib/currency"
import { cn } from "@/lib/utils"

const direction = (balances: CurrencyAmount[]) => {
  const owed = balances.some((b) => b.amount > 0)
  const owe = balances.some((b) => b.amount < 0)
  return owed && owe ? "mixed" : owed ? "owed" : owe ? "owe" : "settled"
}

/** Hidden when you owe in one currency and are owed in another; the signed amounts say it. */
export const BalanceBadge = ({ balances }: { balances: CurrencyAmount[] }) => {
  const state = direction(balances)
  if (state === "mixed") return null
  return (
    <div className={cn(
      "h-6 flex items-center px-2 rounded-md border-2 border-black text-[9px] font-black uppercase tracking-widest shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] shrink-0",
      state === "owed" ? "bg-green-100 text-green-800" :
        state === "owe" ? "bg-orange-100 text-orange-800" :
          "bg-gray-100 text-gray-400 opacity-60"
    )}>
      {state === "owed" ? "Owed to you" : state === "owe" ? "You owe" : "Settled"}
    </div>
  )
}

export const BalanceBox = ({ balances, emptyCurrency }: { balances: CurrencyAmount[]; emptyCurrency: string }) => {
  const state = direction(balances)
  return (
    <div className="ml-auto text-right shrink-0 px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-all group-hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] bg-white min-w-[100px] mt-1 self-start">
      <p className={cn(
        "text-[9px] font-black uppercase tracking-[0.1em] mb-1 opacity-50 text-center",
        state === "owed" ? "text-green-700" : state === "owe" ? "text-orange-700" : "text-gray-500"
      )}>
        Balance
      </p>
      <p className={cn(
        "font-black tabular-nums tracking-tighter text-center",
        balances.length > 1 ? "text-base leading-snug" : "text-lg sm:text-xl leading-none"
      )}>
        <MoneyStack amounts={balances} emptyCurrency={emptyCurrency} signed={state === "mixed"} colored />
      </p>
    </div>
  )
}
