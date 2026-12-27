import { CurrencyAmount, formatMoney } from "@/lib/currency"
import { cn } from "@/lib/utils"

interface MoneyStackProps {
  amounts: CurrencyAmount[]
  /** Currency for the zero shown when nothing is owed. */
  emptyCurrency: string
  signed?: boolean
  colored?: boolean
}

/** One line per currency, since amounts in different currencies cannot be added up. */
export const MoneyStack = ({ amounts, emptyCurrency, signed, colored }: MoneyStackProps) => {
  const lines = amounts.length > 0 ? amounts : [{ currency: emptyCurrency, amount: 0 }]
  return (
    <>
      {lines.map(({ currency, amount }) => (
        <span
          key={currency}
          className={cn(
            "block whitespace-nowrap",
            colored && (amount > 0 ? "text-green-600" : amount < 0 ? "text-orange-600" : "text-black")
          )}
        >
          {signed && (amount < 0 ? "-" : "+")}
          {formatMoney(amount, currency)}
        </span>
      ))}
    </>
  )
}
