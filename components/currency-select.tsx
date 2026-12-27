"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CURRENCIES } from "@/lib/currency"

interface CurrencySelectProps {
  value: string
  onChange: (code: string) => void
  id?: string
  className?: string
}

export const CurrencySelect = ({ value, onChange, id, className }: CurrencySelectProps) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger id={id} aria-label="Currency" className={className}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {CURRENCIES.map(({ code, name, symbol }) => (
        <SelectItem key={code} value={code} className="font-bold">
          <span className="inline-block w-6">{symbol}</span>
          {name}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
)
