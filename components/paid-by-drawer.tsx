"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { currencySymbol, formatMoney, typedMoney, LONG_AMOUNT, fitMoney } from "@/lib/currency"
import { Amounts } from "@/lib/split"
import { Input } from "@/components/ui/input"
import { X, Check } from "lucide-react"
import { cn } from "@/lib/utils"

interface PaidByDrawerProps {
  isOpen: boolean
  onClose: () => void
  members: Array<{ id: string; name: string }>
  currency: string
  totalAmount: number
  /** One person who paid everything, or what each person paid. */
  payer: string | Amounts
  onPayerChange: (payer: string | Amounts) => void
}

export const PaidByDrawer = ({
  isOpen,
  onClose,
  members,
  currency,
  totalAmount,
  payer: selectedPayer,
  onPayerChange,
}: PaidByDrawerProps) => {
  const [mode, setMode] = useState<"single" | "multiple">("single")
  const [multiplePayers, setMultiplePayers] = useState<Record<string, string>>({})

  // The drawer stays mounted while closed, so it picks up the current payers on opening.
  useEffect(() => {
    if (!isOpen) return
    setMode(typeof selectedPayer === "string" ? "single" : "multiple")
    setMultiplePayers(typeof selectedPayer === "string" ? {} : Object.fromEntries(
      Object.entries(selectedPayer).map(([id, amount]) => [id, Number.isInteger(amount) ? String(amount) : amount.toFixed(2)])
    ))
  }, [isOpen])

  const totalPaid = Object.values(multiplePayers).reduce((sum, amount) => sum + (parseFloat(amount) || 0), 0)
  const remaining = Math.round((totalAmount - totalPaid) * 100) / 100

  const handleSingleSelect = (id: string) => {
    onPayerChange(id)
    onClose()
  }

  const handleMultipleAmountChange = (payer: string, amount: string) => {
    setMultiplePayers({ ...multiplePayers, [payer]: typedMoney(amount, multiplePayers[payer] ?? "", currency) })
  }

  const handleMultipleSave = () => {
    onPayerChange(Object.fromEntries(
      Object.entries(multiplePayers).map(([id, amount]) => [id, parseFloat(amount)] as const).filter(([, amount]) => amount > 0)
    ))
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] bg-black/50" onClick={onClose}>
      <div
        className="absolute bottom-0 left-0 right-0 bg-white border-t-4 border-black rounded-t-2xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b-2 border-black">
          <div className="flex items-center gap-2">
            {mode === "single" && selectedPayer && typeof selectedPayer === "string" && (
              <Check className="h-5 w-5 text-green-600" />
            )}
            {mode === "multiple" && Object.keys(multiplePayers).some((payer) => multiplePayers[payer] && parseFloat(multiplePayers[payer]) > 0) && (
              <Check className="h-5 w-5 text-green-600" />
            )}
            <h2 className="text-xl font-bold">Who paid?</h2>
          </div>
          <Button aria-label="Close" variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 rounded-full">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Mode Selection */}
        <div className="flex border-b-2 border-black">
          <button
            onClick={() => setMode("single")}
            className={cn(
              "flex-1 py-3 font-semibold border-r-2 border-black transition-colors",
              mode === "single" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            )}
          >
            Single Person
          </button>
          <button
            onClick={() => setMode("multiple")}
            className={cn(
              "flex-1 py-3 font-semibold transition-colors",
              mode === "multiple" ? "bg-black text-white" : "bg-white hover:bg-gray-100"
            )}
          >
            Multiple People
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="p-4 pb-24">
            {mode === "single" ? (
              <div className="space-y-2">
                {members.map((member) => (
                  <button
                    key={member.id}
                    onClick={() => handleSingleSelect(member.id)}
                    className={cn(
                      "w-full text-left px-4 py-4 rounded-xl border-2 border-black transition-colors",
                      selectedPayer === member.id
                        ? "bg-black text-white"
                        : "bg-white hover:bg-gray-100"
                    )}
                  >
                    <span className="min-w-0 font-semibold text-base [overflow-wrap:anywhere]">{member.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground mb-2">
                  Enter the amount each person paid
                </p>
                {members.map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-xl border-2 border-black bg-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
                    >
                      <label className="min-w-0 flex-1 basis-28 font-bold text-lg [overflow-wrap:anywhere]">{member.name}</label>
                      <div className={cn("relative shrink-0", (multiplePayers[member.id]?.length ?? 0) > LONG_AMOUNT ? "w-full" : "w-48")}>
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-lg font-black text-black">{currencySymbol(currency).trim()}</span>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={multiplePayers[member.id] || ""}
                          onChange={(e) => handleMultipleAmountChange(member.id, e.target.value)}
                          placeholder="0.00"
                          className="pl-16 py-3 border-2 border-black text-lg font-bold rounded-lg focus-visible:ring-black w-full h-12"
                        />
                      </div>
                    </div>
                  ))}
                {totalAmount > 0 && (
                  <div className="flex flex-wrap justify-between items-center gap-x-3 p-4 bg-black text-white rounded-xl">
                    <span className="font-bold opacity-80">Remaining:</span>
                    <span className={cn("ml-auto font-black", remaining === 0 ? "text-green-400" : "text-orange-400")} style={fitMoney([`-${formatMoney(remaining, currency)}`], 24, "9rem")}>
                      {remaining < 0 && "-"}{formatMoney(remaining, currency)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {mode === "multiple" && (
          <div className="p-4 pb-24 border-t-2 border-black bg-white">
            <Button onClick={handleMultipleSave} disabled={totalPaid === 0 || (totalAmount > 0 && remaining !== 0)} className="w-full text-lg h-14 font-black">
              Done
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

