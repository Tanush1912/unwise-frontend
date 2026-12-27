import { currencySymbol } from "@/lib/currency"
import { cn } from "@/lib/utils"

interface CurrencyTabsProps {
  currencies: string[]
  value: string
  onChange: (code: string) => void
}

export const CurrencyTabs = ({ currencies, value, onChange }: CurrencyTabsProps) => (
  <div className="px-4 pt-4 flex justify-center">
    <div className="flex overflow-x-auto bg-gray-100 border-2 border-black rounded-xl p-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
      {currencies.map((code) => (
        <button
          key={code}
          onClick={() => onChange(code)}
          aria-pressed={code === value}
          className={cn(
            "px-3 py-2 rounded-lg font-bold text-sm transition-all whitespace-nowrap",
            code === value ? "bg-black text-white" : "text-gray-600 hover:text-black"
          )}
        >
          {currencySymbol(code).trim() === code ? code : `${currencySymbol(code).trim()} ${code}`}
        </button>
      ))}
    </div>
  </div>
)
