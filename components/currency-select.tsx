"use client"

import { useMemo, useRef, useState } from "react"
import { Check, ChevronDown, Search } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CURRENCIES, currencySymbol } from "@/lib/currency"
import { cn } from "@/lib/utils"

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
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  /** What Enter picks. */
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const text = search.trim().toLowerCase()
  const found = useMemo(() => {
    const pinned = CURRENCIES.filter(({ code }) => recent.includes(code))
    return [...pinned, ...CURRENCIES.filter((currency) => !pinned.includes(currency))]
      .filter(({ code, name, symbol }) => !text || code.toLowerCase().startsWith(text) || name.toLowerCase().includes(text) || symbol.trim().toLowerCase() === text)
  }, [text, recent])
  const pinnedCount = text ? 0 : found.filter(({ code }) => recent.includes(code)).length

  const pick = (code: string) => {
    onChange(code)
    setIsOpen(false)
  }
  const move = (to: number) => {
    const next = Math.max(0, Math.min(found.length - 1, to))
    setActive(next)
    listRef.current?.querySelectorAll("button")[next]?.scrollIntoView({ block: "nearest" })
  }
  const current = CURRENCIES.find(({ code }) => code === value)

  return (
    // Modal, because it is also used inside drawers, which would take the focus back.
    <Popover modal open={isOpen} onOpenChange={(open) => { setIsOpen(open); setSearch(""); setActive(0) }}>
      <PopoverTrigger
        id={id}
        type="button"
        aria-label="Currency"
        data-size="default"
        className={cn("flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border-2 border-black bg-transparent px-4 py-2 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-black data-[size=default]:h-10", className)}
      >
        {compact ? currencySymbol(value).trim() : <span className="flex min-w-0 items-center"><span className="mr-2 min-w-7">{current?.symbol}</span><span className="truncate">{current?.name}</span></span>}
        <ChevronDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // On a phone the keyboard would cover the currencies that are used the most.
        onOpenAutoFocus={(event) => { if (!window.matchMedia("(pointer: fine)").matches) event.preventDefault() }}
        className="flex max-h-[min(var(--radix-popover-content-available-height),26rem)] w-72 flex-col overflow-hidden rounded-xl border-2 border-black p-0 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
      >
        <label className="flex h-12 shrink-0 items-center gap-2 border-b-2 border-black px-3.5">
          <Search className="size-4 shrink-0" strokeWidth={2.5} />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setActive(0) }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault()
                move(active + (e.key === "ArrowDown" ? 1 : -1))
              } else if (e.key === "Enter") {
                e.preventDefault()
                if (found[active]) pick(found[active].code)
              }
            }}
            placeholder="Search"
            aria-label="Search currencies"
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent text-base font-medium outline-none"
          />
        </label>
        <div ref={listRef} className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
          {found.map(({ code, name, symbol }, i) => (
            <button
              key={code}
              type="button"
              onClick={() => pick(code)}
              aria-pressed={code === value}
              className={cn("flex h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left font-bold active:bg-black/10 [@media(pointer:fine)]:hover:bg-black/5", i === active && text && "bg-black/5", i === pinnedCount - 1 && "mb-1.5")}
            >
              <span className="w-11 shrink-0">{symbol}</span>
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {code === value && <Check className="size-4 shrink-0" strokeWidth={3} />}
            </button>
          ))}
          {found.length === 0 && <p className="px-2.5 py-4 font-medium text-[#666]">No currency found</p>}
        </div>
      </PopoverContent>
    </Popover>
  )
}
