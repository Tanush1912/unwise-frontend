"use client"

import { useState, useEffect, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { CurrencySelect } from "@/components/currency-select"
import { balancesFromDebts, Debt, formatMoney, MAX_AMOUNT, typedMoney, fitMoney, LONG_AMOUNT } from "@/lib/currency"
import { Couples, standIn } from "@/lib/couples"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ArrowRight } from "lucide-react"
import { toast } from "sonner"
import { authFetch } from "@/lib/auth-fetch"
import { useAuth } from "@/contexts/auth-context"
import { invalidateBalances } from "@/hooks/use-groups"
import { initialsOf } from "@/lib/names"
import { cn, localTime } from "@/lib/utils"

interface Member {
  id: string
  name: string
  avatar_url?: string
}

interface SettleUpDialogProps {
  groupId: string
  members: Member[]
  /** The group's default. */
  currency: string
  isOpen: boolean
  onClose: () => void
  debts?: Debt[]
  couples?: Couples
  prefill?: { payerId: string; recipientId: string; amount: number; currency: string }
  /** The payment being edited, exactly as it was just loaded. */
  editing?: { id: string; version: string; description: string }
}

export const SettleUpDialog = ({
  groupId,
  members,
  currency: defaultCurrency,
  isOpen,
  onClose,
  debts = [],
  couples = [],
  prefill,
  editing,
}: SettleUpDialogProps) => {
  const [payerId, setPayerId] = useState<string>("")
  const [recipientId, setRecipientId] = useState<string>("")
  const [amount, setAmount] = useState<string>("")
  /** An amount that nobody typed belongs to two people, and goes when one of them changes. */
  const [isTyped, setIsTyped] = useState(false)
  const [currency, setCurrency] = useState(defaultCurrency)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isSubmittingRef = useRef(false)
  /** The debts on screen when this opened. Whether this settles one of them is decided from
   *  these, so an error and a refresh cannot turn it into an extra payment. */
  const [openedDebts, setOpenedDebts] = useState<Debt[]>([])
  const queryClient = useQueryClient()
  const { user } = useAuth()

  useEffect(() => {
    if (!isOpen) return
    setOpenedDebts(debts)
    // Without a chosen debt, suggest one of yours, starting with what you owe.
    const debt = debts.find((d) => d.from_user.id === user?.id) ?? debts.find((d) => d.to_user.id === user?.id)
    setPayerId(prefill?.payerId ?? debt?.from_user.id ?? user?.id ?? "")
    setRecipientId(prefill?.recipientId ?? debt?.to_user.id ?? "")
    setAmount((prefill?.amount ?? debt?.amount)?.toFixed(2) ?? "")
    setCurrency(prefill?.currency ?? debt?.currency ?? defaultCurrency)
    setIsTyped(false)
    // Only on opening, so a background refresh never overwrites what was typed.
  }, [isOpen])

  const inDebts = (id: string) => standIn(couples, id, user?.id)
  const change = (next: { payerId?: string; recipientId?: string; currency?: string }) => {
    const [from, to, paidIn] = [next.payerId ?? payerId, next.recipientId ?? recipientId, next.currency ?? currency]
    setPayerId(from)
    setRecipientId(to)
    setCurrency(paidIn)
    // Correcting who paid does not change what was paid.
    if (isTyped || editing) return
    const debt = openedDebts.find((d) => d.from_user.id === inDebts(from) && d.to_user.id === inDebts(to) && d.currency === paidIn)
    setAmount(debt?.amount.toFixed(2) ?? "")
  }

  /** What the payer is owed, or owes when it is below zero, as this screen shows it. */
  const payerNet = () => balancesFromDebts(openedDebts, inDebts(payerId)).find((b) => b.currency === currency)?.amount ?? 0

  /** What this payment leaves the payer with, when that is more than they owe. */
  const paysTooMuch = () => {
    const paid = parseFloat(amount)
    // Between the two of a couple, money only moves within what they owe together.
    if (!payerId || !recipientId || inDebts(payerId) === inDebts(recipientId) || !(paid > 0)) return null
    let before = payerNet()
    // As if the payment that is being changed had never been there.
    if (editing && prefill?.currency === currency) {
      if (inDebts(prefill.payerId) === inDebts(payerId)) before -= prefill.amount
      if (inDebts(prefill.recipientId) === inDebts(payerId)) before += prefill.amount
    }
    const after = Math.round((before + paid) * 100) / 100
    return after > 0 ? { owes: Math.max(0, -before), after } : null
  }
  const extra = paysTooMuch()

  const handleSubmit = async () => {
    const numAmount = parseFloat(amount)

    if (!payerId || !recipientId || !amount || numAmount <= 0) {
      toast.error("Please fill in all fields")
      return
    }

    if (numAmount > MAX_AMOUNT) {
      toast.error(`Amount exceeds maximum limit of ${formatMoney(MAX_AMOUNT, currency, 0)}`)
      return
    }

    if (isSubmittingRef.current) return
    isSubmittingRef.current = true
    setIsSubmitting(true)
    try {
      let response
      if (editing) {
        const payload = {
          type: "PAYMENT",
          version: editing.version,
          description: payerId === prefill?.payerId && recipientId === prefill?.recipientId
            ? editing.description
            : `Payment from ${payer?.name} to ${recipient?.name}`,
          total_amount: numAmount,
          currency,
          payers: [{ user_id: payerId, amount_paid: numAmount }],
          splits: [{ user_id: recipientId, amount: numAmount }],
        }
        response = await authFetch(`/api/expenses/${editing.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        })
      } else {
        // Settling a debt from the list is checked against the current debts. Any other amount is recorded as
        // typed, as long as the payer still owes what this screen says.
        const isListedDebt = openedDebts.some((d) =>
          d.from_user.id === inDebts(payerId) && d.to_user.id === inDebts(recipientId) && d.currency === currency && numAmount <= d.amount)
        const payload = isListedDebt
          ? { at: localTime(), payments: [{ from_user_id: payerId, to_user_id: recipientId, amount: numAmount, currency }] }
          : { at: localTime(), payer_id: payerId, receiver_id: recipientId, amount: numAmount, currency, ...(inDebts(payerId) !== inDebts(recipientId) && { payer_net: payerNet() }) }
        response = await authFetch(`/api/groups/${groupId}/settle`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        })
      }

      if (response.ok) {
        toast.success(editing ? "Payment updated successfully!" : "Payment recorded successfully!")

        await invalidateBalances(queryClient)
        onClose()
        setPayerId("")
        setRecipientId("")
        setAmount("")
      } else {
        const error = await response.json().catch(() => ({}))
        toast.error(error.error || "Could not save this payment")
        if (response.status === 409) {
          await invalidateBalances(queryClient)
          onClose()
        }
      }
    } catch (error) {
      console.error("Error with payment:", error)
      toast.error(editing ? "Failed to update payment" : "Failed to record payment")
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const payer = members.find((m) => m.id === payerId)
  const recipient = members.find((m) => m.id === recipientId)


  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="border-2 border-black sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">
            {editing ? "Edit Payment" : "Record a Payment"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Visual: Two Avatars with Arrow */}
          {payer && recipient && (
            <div className="flex items-center justify-center gap-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <Avatar className="h-14 w-14 border-4 border-black">
                  {payer.avatar_url && <AvatarImage src={payer.avatar_url} />}
                  <AvatarFallback className="bg-primary/10 text-primary font-bold text-lg">
                    {initialsOf(payer.name)}
                  </AvatarFallback>
                </Avatar>
                <p className="w-full text-center text-sm font-bold line-clamp-2">{payer.name}</p>
              </div>
              <ArrowRight className="h-6 w-6 shrink-0 text-muted-foreground" />
              <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <Avatar className="h-14 w-14 border-4 border-black">
                  {recipient.avatar_url && <AvatarImage src={recipient.avatar_url} />}
                  <AvatarFallback className="bg-green-100 text-green-700 font-bold text-lg">
                    {initialsOf(recipient.name)}
                  </AvatarFallback>
                </Avatar>
                <p className="w-full text-center text-sm font-bold line-clamp-2">{recipient.name}</p>
              </div>
            </div>
          )}

          {/* Payer Select */}
          <div className="space-y-2">
            <Label htmlFor="payer" className="text-base font-semibold">Payer</Label>
            <Select value={payerId} onValueChange={(id) => change({ payerId: id })}>
              <SelectTrigger id="payer" className="w-full min-w-0 border-2 border-black h-12 [&>span]:truncate">
                <SelectValue placeholder="Select payer" />
              </SelectTrigger>
              <SelectContent>
                {members.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Recipient Select */}
          <div className="space-y-2">
            <Label htmlFor="recipient" className="text-base font-semibold">Recipient</Label>
            <Select value={recipientId} onValueChange={(id) => change({ recipientId: id })}>
              <SelectTrigger id="recipient" className="w-full min-w-0 border-2 border-black h-12 [&>span]:truncate">
                <SelectValue placeholder="Select recipient" />
              </SelectTrigger>
              <SelectContent>
                {members
                  .filter((m) => m.id !== payerId)
                  .map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {/* Amount Input */}
          <div className="space-y-2">
            <Label htmlFor="amount" className="text-sm font-bold">Amount</Label>
            <div className="flex flex-wrap gap-2">
              <CurrencySelect
                compact
                value={currency}
                onChange={(code) => change({ currency: code })}
                recent={Array.from(new Set([defaultCurrency, ...debts.map((d) => d.currency)]))}
                className="w-auto data-[size=default]:h-auto text-2xl font-black"
              />
              <Input
                id="amount"
                type="number"
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  // What is owed from an old bill can have a fraction, and then so can the payment.
                  const next = typedMoney(e.target.value, amount, currency, Number.isInteger(payerNet()) ? undefined : 2)
                  setAmount(next)
                  setIsTyped(!!next)
                }}
                step="0.01"
                min="0"
                style={fitMoney([amount], 24, "8.75rem")}
                className={cn("min-w-0 px-4 py-4 font-black text-center border-2 border-black h-auto", amount.length > LONG_AMOUNT ? "basis-full" : "flex-1")}
              />
            </div>
            {extra && payer && (
              <p role="status" className="rounded-xl border-2 border-black bg-[#FFD60A] px-4 py-3 font-bold">
                {payerId === user?.id
                  ? <>You owe {extra.owes ? `only ${formatMoney(extra.owes, currency)}` : "nothing"}. After this, the others owe you {formatMoney(extra.after, currency)}.</>
                  : <>{payer.name} owes {extra.owes ? `only ${formatMoney(extra.owes, currency)}` : "nothing"}. After this, the others owe {payer.name} {formatMoney(extra.after, currency)}.</>}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 border-2 border-black h-12"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!payerId || !recipientId || payerId === recipientId || !amount || parseFloat(amount) <= 0 || isSubmitting}
            className="flex-1 h-12 text-base font-semibold"
          >
            {isSubmitting ? "Saving..." : extra ? "Save anyway" : editing ? "Update Payment" : "Save Payment"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}