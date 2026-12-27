"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { toast } from "sonner"
import { categoryLabel } from "@/components/spending"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useCategories, useChooseCategory } from "@/hooks/use-categories"
import { CATEGORIES, Category } from "@/lib/trends"
import { cn } from "@/lib/utils"

/** What a bill was for, and the way to correct it. */
export const CategoryPicker = ({ groupId, expenseId }: { groupId: string; expenseId: string }) => {
  const { data: categories } = useCategories(groupId)
  const choose = useChooseCategory(groupId, expenseId)
  const [isOpen, setIsOpen] = useState(false)
  if (!categories) return null

  const current = categories[expenseId] as Category | undefined
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger className="mx-auto flex h-11 items-center rounded-xl border-2 border-black px-3.5 font-bold active:scale-[0.97] transition-transform">
        {current ? categoryLabel(CATEGORIES[current]) : "What was it for?"} <ChevronDown className="ml-1.5 h-4 w-4" strokeWidth={3} />
      </PopoverTrigger>
      <PopoverContent onOpenAutoFocus={(event) => event.preventDefault()} className="max-h-(--radix-popover-content-available-height) w-60 overflow-y-auto rounded-xl border-2 border-black p-1.5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
        {(Object.keys(CATEGORIES) as Category[]).map((key) => (
          <button
            key={key}
            aria-pressed={key === current}
            onClick={() => {
              setIsOpen(false)
              choose.mutate(key, { onError: (error) => toast.error(error.message) })
            }}
            className={cn("flex h-11 w-full items-center rounded-lg px-3 font-bold active:bg-black/5", key === current && "bg-black text-white")}
          >
            {categoryLabel(CATEGORIES[key])}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
