"use client"

import { ReactNode, useState } from "react"
import Link from "next/link"
import { format, parseISO } from "date-fns"
import { formatMoney } from "@/lib/currency"
import { cn } from "@/lib/utils"

const FEW = 5

/** Shows the first few. One more is not worth a button. */
export const Few = <T,>({ items, noun, children }: { items: T[]; noun: string; children: (item: T, i: number) => ReactNode }) => {
  const [isAll, setIsAll] = useState(false)
  const isShort = items.length > FEW + 1
  return (
    <>
      {(isShort && !isAll ? items.slice(0, FEW) : items).map(children)}
      {isShort && (
        <button onClick={() => setIsAll(!isAll)} aria-expanded={isAll} className="h-12 w-full px-5 text-left font-bold underline decoration-2 underline-offset-4 active:opacity-60">
          {isAll ? "Show fewer" : `Show all ${items.length} ${noun}`}
        </button>
      )}
    </>
  )
}

interface SpendBarProps {
  name: ReactNode
  amount: number
  /** The longest bar of the list. */
  most: number
  currency: string
  decimals?: number
  isOn?: boolean
  onClick?: () => void
}

export const SpendBar = ({ name, amount, most, currency, decimals, isOn, onClick }: SpendBarProps) => {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag {...(onClick && { onClick })} {...(isOn !== undefined && { "aria-expanded": isOn })} className={cn("block w-full px-5 py-2.5 text-left", onClick && "active:bg-black/5 transition-colors")}>
      <span className="mb-1.5 flex items-baseline justify-between gap-3 font-bold">
        <span className="min-w-0 truncate">{name}</span>
        <span className="shrink-0 tabular-nums">{formatMoney(amount, currency, decimals)}</span>
      </span>
      <span
        className={cn("block h-3 min-w-[3px] rounded-r bg-black transition-[width] duration-300 ease-out motion-reduce:transition-none", isOn && "bg-[#FFD60A] ring-2 ring-inset ring-black")}
        style={{ width: `${most > 0 ? (amount / most) * 100 : 0}%` }}
      />
    </Tag>
  )
}

export const categoryLabel = ({ emoji, name }: { emoji: string; name: string }) => <><span className="mr-2">{emoji}</span>{name}</>

interface SpendRowProps {
  id: string
  description: string
  /** Where or when, whichever the list does not say yet. */
  detail?: string
  amount: number
  currency: string
}

export const SpendRow = ({ id, description, detail, amount, currency }: SpendRowProps) => (
  <Link href={`/expenses/${id}`} prefetch={false} className="flex min-h-12 items-center justify-between gap-4 px-5 py-1.5 active:bg-black/5 transition-colors">
    <span className="min-w-0 truncate font-medium">{description}{detail && <span className="ml-2 text-sm text-[#666]">{detail}</span>}</span>
    <span className="shrink-0 font-semibold tabular-nums">{formatMoney(amount, currency)}</span>
  </Link>
)

export const shortDay = (day: string) => format(parseISO(day), "d MMM")
