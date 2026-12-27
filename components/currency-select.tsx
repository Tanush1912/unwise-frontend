"use client"

import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CURRENCIES, currencySymbol } from "@/lib/currency"

interface CurrencySelectProps {
  value: string
  onChange: (code: string) => void
  /** Listed first, for the currencies a group already uses. */
  recent?: string[]
  /** Shows only the symbol until opened. */
  compact?: boolean
  id?: string
  className?: string
}

export const CurrencySelect = ({ value, onChange, recent = [], compact, id, className }: CurrencySelectProps) => {
  const item = ({ code, name, symbol }: (typeof CURRENCIES)[number]) => (
    <SelectItem key={code} value={code} textValue={name} className="font-bold">
      <span className="inline-block w-9">{symbol}</span>
      {name}
    </SelectItem>
  )
  const pinned = CURRENCIES.filter(({ code }) => recent.includes(code))

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label="Currency" className={className}>
        {compact ? <SelectValue>{currencySymbol(value).trim()}</SelectValue> : <SelectValue />}
      </SelectTrigger>
      <SelectContent>
        {pinned.map(item)}
        {pinned.length > 0 && <SelectSeparator />}
        {CURRENCIES.filter((currency) => !pinned.includes(currency)).map(item)}
      </SelectContent>
    </Select>
  )
}
