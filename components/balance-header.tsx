import { MoneyStack } from "@/components/money-stack"
import { CurrencyAmount } from "@/lib/currency"

interface BalanceHeaderProps {
  net: CurrencyAmount[]
  owe: CurrencyAmount[]
  owed: CurrencyAmount[]
  emptyCurrency: string
}

const Label = ({ children }: { children: string }) => (
  <p className="text-[10px] font-black text-[#757575] uppercase tracking-wider mb-0.5">{children}</p>
)

export const BalanceHeader = ({ net, owe, owed, emptyCurrency }: BalanceHeaderProps) => {
  // With several currencies the signed amounts already say who owes whom, and three columns do not fit.
  if (net.length > 1) {
    return (
      <div>
        <Label>Net Balance</Label>
        <div className="flex flex-wrap gap-x-4 text-lg font-black leading-snug">
          <MoneyStack amounts={net} emptyCurrency={emptyCurrency} signed colored />
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-6 overflow-hidden">
      <div className="flex-1">
        <Label>Net Balance</Label>
        <p className="text-2xl font-black leading-none">
          <MoneyStack amounts={net} emptyCurrency={emptyCurrency} signed colored />
        </p>
      </div>
      <div className="h-8 w-px bg-black opacity-10 shrink-0" />
      <div className="shrink-0">
        <Label>Owe</Label>
        <p className="text-xl font-bold text-orange-600 leading-none">
          <MoneyStack amounts={owe} emptyCurrency={emptyCurrency} />
        </p>
      </div>
      <div className="shrink-0">
        <Label>Owed</Label>
        <p className="text-xl font-bold text-green-600 leading-none">
          <MoneyStack amounts={owed} emptyCurrency={emptyCurrency} />
        </p>
      </div>
    </div>
  )
}
