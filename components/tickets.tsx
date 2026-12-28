"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { addDays, format, parseISO } from "date-fns"
import { CalendarDays, ChevronRight, Loader2, MoreVertical, Plus, Ticket as TicketIcon, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useAuth } from "@/contexts/auth-context"
import { Member } from "@/hooks/use-groups"
import { Ticket, useDeleteTicket, useSaveTicket, useTickets } from "@/hooks/use-tickets"
import { shrinkImage } from "@/lib/shrink-image"
import { ticketOnPhone } from "@/lib/ticket-files"
import { cn } from "@/lib/utils"

const MOST_PAGES = 10
const isoDay = (date: Date) => format(date, "yyyy-MM-dd")

/** The pictures of a ticket, over everything else, for someone at a door. */
const TicketViewer = ({ groupId, ticket, onClose }: { groupId: string; ticket: Ticket; onClose: () => void }) => {
  const { user } = useAuth()
  const [pages, setPages] = useState<string[] | null>(null)

  useEffect(() => {
    let isActive = true
    let made: string[] = []
    ticketOnPhone(user!.id, groupId, ticket.id).then((files) => {
      if (!isActive) return
      made = files?.map((file) => URL.createObjectURL(file)) ?? []
      setPages(files ? made : ticket.urls ?? [])
    })
    return () => {
      isActive = false
      made.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [user?.id, groupId, ticket.id])

  // The screen must not go dark while someone is waiting in line.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let isActive = true
    const keep = () => {
      if (document.visibilityState !== "visible") return
      navigator.wakeLock?.request("screen").then((next) => { if (isActive) lock = next; else next.release() }, () => {})
    }
    keep()
    document.addEventListener("visibilitychange", keep)
    return () => {
      isActive = false
      lock?.release()
      document.removeEventListener("visibilitychange", keep)
    }
  }, [])

  return createPortal(
    // White, because scanners read a code best on a bright screen.
    <div role="dialog" aria-modal aria-label={ticket.title} className="pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-white">
      <div className="flex items-center border-b-2 border-black pl-5 pt-[env(safe-area-inset-top)]">
        <h2 className="min-w-0 flex-1 truncate text-lg font-black">{ticket.title}</h2>
        <button onClick={onClose} aria-label="Close" className="flex h-14 w-14 items-center justify-center active:opacity-60"><X className="h-6 w-6" strokeWidth={2.5} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)] touch-pinch-zoom">
        {pages?.length === 0 && <p className="px-6 py-24 text-center text-xl font-black">Not on this phone yet</p>}
        {pages?.map((url) => <img key={url} src={url} alt="" className="mx-auto w-full max-w-2xl" />)}
      </div>
    </div>,
    document.body
  )
}

/** The tickets for today and tomorrow, one tap away. */
export const TicketsBar = ({ groupId }: { groupId: string }) => {
  const { data: tickets = [] } = useTickets(groupId)
  const [opened, setOpened] = useState<Ticket | null>(null)
  const today = isoDay(new Date()), tomorrow = isoDay(addDays(new Date(), 1))
  return (
    <>
      {tickets.filter((t) => t.day === today || t.day === tomorrow).map((ticket) => (
        <button key={ticket.id} onClick={() => setOpened(ticket)} className="flex w-full items-center gap-3 border-b-2 border-black bg-white px-5 py-3 text-left active:opacity-70 transition-opacity">
          <TicketIcon className="h-5 w-5 shrink-0" strokeWidth={2.5} />
          <span className="min-w-0 flex-1 truncate text-lg font-black leading-tight">{ticket.title}</span>
          <span className="shrink-0 text-sm font-medium text-black/60">{ticket.day === today ? "Today" : "Tomorrow"}</span>
          <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={3} />
        </button>
      ))}
      {opened && <TicketViewer groupId={groupId} ticket={opened} onClose={() => setOpened(null)} />}
    </>
  )
}

interface TicketFormProps {
  groupId: string
  members: Member[]
  /** Missing for a new one. */
  ticket?: Ticket
  pages: File[]
  name?: string
  onDone: () => void
}

const TicketForm = ({ groupId, members, ticket, pages, name, onDone }: TicketFormProps) => {
  const { user } = useAuth()
  const save = useSaveTicket(groupId)
  const [title, setTitle] = useState(ticket?.title ?? name ?? "")
  const [day, setDay] = useState(ticket?.day ?? null)
  const [people, setPeople] = useState<string[] | null>(ticket ? ticket.people?.filter((id) => members.some((m) => m.id === id)) ?? null : [])
  const [isPicking, setIsPicking] = useState(false)
  // Whoever added it always sees it.
  const others = members.filter((m) => m.id !== (ticket?.user_id ?? user?.id))
  const chip = "h-11 max-w-full truncate rounded-xl border-2 border-black px-4 font-bold active:scale-[0.97] transition-transform"

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (title.trim()) save.mutate({ id: ticket?.id, details: { title, day, people }, pages }, { onSuccess: onDone, onError: (error) => toast.error(error.message) })
      }}
      className="space-y-4 px-5 pb-8"
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Flight to Goa" aria-label="Name" autoFocus={!ticket} className="h-14 w-full rounded-xl border-2 border-black px-4 text-lg font-bold placeholder:font-medium placeholder:text-black/40" />
      <Popover open={isPicking} onOpenChange={setIsPicking}>
        <PopoverTrigger type="button" className="flex h-14 w-full items-center gap-3 rounded-xl border-2 border-black px-4 text-left text-lg font-bold">
          <CalendarDays className="h-5 w-5" strokeWidth={2.5} /> {day ? format(parseISO(day), "EEEE d MMMM") : "Which day?"}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto rounded-xl border-2 border-black p-1 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
          <Calendar mode="single" selected={day ? parseISO(day) : undefined} defaultMonth={day ? parseISO(day) : undefined} onSelect={(next) => { setDay(next ? isoDay(next) : null); setIsPicking(false) }} />
        </PopoverContent>
      </Popover>
      {/* Also for someone who is still alone: others can join later. */}
        <fieldset>
          <legend className="mb-2 font-bold">Who can see it?</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={people?.length === 0} onClick={() => setPeople([])} className={cn(chip, people?.length === 0 && "bg-black text-white")}>Only you</button>
            <button type="button" aria-pressed={!people} onClick={() => setPeople(null)} className={cn(chip, !people && "bg-black text-white")}>Everyone</button>
            {others.map(({ id, name }) => {
              const isOn = !!people?.includes(id)
              return <button key={id} type="button" aria-pressed={isOn} onClick={() => setPeople(isOn ? people!.filter((p) => p !== id) : [...(people ?? []), id])} className={cn(chip, isOn && "bg-black text-white")}>{name}</button>
            })}
          </div>
        </fieldset>
      <Button type="submit" disabled={!title.trim() || save.isPending} className="h-14 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800">
        {save.isPending && <Loader2 className="h-5 w-5 animate-spin" />} Save
      </Button>
    </form>
  )
}

export const TicketsDrawer = ({ groupId, members, isOpen, onClose }: { groupId: string; members: Member[]; isOpen: boolean; onClose: () => void }) => {
  const { user } = useAuth()
  const { data: tickets = [] } = useTickets(groupId)
  const remove = useDeleteTicket(groupId)
  const inputRef = useRef<HTMLInputElement>(null)
  const [opened, setOpened] = useState<Ticket | null>(null)
  const [form, setForm] = useState<{ ticket?: Ticket; pages: File[]; name?: string } | null>(null)
  const [isReading, setIsReading] = useState(false)

  const read = async (files: File[]) => {
    setIsReading(true)
    try {
      const pages: File[] = []
      for (const file of files) {
        const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name)
        if (isPdf) pages.push(...await (await import("@/lib/pdf-pages")).pagesOfPdf(file, MOST_PAGES))
        else pages.push(await shrinkImage(file, 2200))
      }
      if (pages.length > MOST_PAGES) throw new Error(`Up to ${MOST_PAGES} pages fit in one ticket.`)
      // Names that a camera makes up say nothing.
      const name = files[0].name.replace(/\.\w+$/, "").replace(/[_-]+/g, " ").trim()
      setForm({ pages, name: /^(img|image|photo|screenshot|dsc|pxl)?[\s\d.at]*$/i.test(name) ? "" : name.slice(0, 80) })
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setIsReading(false)
    }
  }
  const canChange = (ticket: Ticket) => ticket.user_id === user?.id || !members.some((m) => m.id === ticket.user_id)

  const describe = (ticket: Ticket) => {
    const people = ticket.people && [ticket.user_id, ...ticket.people].map((id) => (id === user?.id ? "you" : members.find((m) => m.id === id)?.name.split(" ")[0])).filter((name) => !!name)
    const who = !people ? "" : people.length < 2 ? "only you" : `for ${people.slice(0, -1).join(", ")} and ${people.at(-1)}`
    return [ticket.day && format(parseISO(ticket.day), "EEE d MMM"), who].filter(Boolean).join(", ")
  }

  return (
    <>
      <Drawer open={isOpen} onOpenChange={(open) => !open && (form ? setForm(null) : onClose())}>
        <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[92svh]">
          <div className="mx-auto w-full max-w-md min-h-0 overflow-y-auto">
            <DrawerTitle className="px-5 pt-4 pb-3 text-2xl font-black tracking-tight">{form ? (form.ticket ? "Change ticket" : "New ticket") : "Tickets"}</DrawerTitle>
            {form ? <TicketForm groupId={groupId} members={members} {...form} onDone={() => setForm(null)} /> : (
              <div className="pb-8">
                {tickets.length > 0 && (
                  <ul className="mb-5 divide-y-2 divide-black border-y-2 border-black">
                    {tickets.map((ticket) => (
                      <li key={ticket.id} className="flex items-center">
                        <button onClick={() => setOpened(ticket)} className="min-w-0 flex-1 py-3 pl-5 text-left active:opacity-60">
                          <span className="block truncate text-lg font-bold">{ticket.title}</span>
                          <span className="block truncate text-sm font-medium text-[#666] first-letter:uppercase">
                            {describe(ticket)}
                          </span>
                        </button>
                        {canChange(ticket) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger aria-label={`More for ${ticket.title}`} className="flex h-14 w-12 shrink-0 items-center justify-center active:opacity-60"><MoreVertical className="h-5 w-5" /></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="z-[100] border-2 border-black">
                              <DropdownMenuItem onClick={() => setForm({ ticket, pages: [] })} className="h-11 font-bold">Change</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => remove.mutate(ticket.id, { onError: (error) => toast.error(error.message) })} className="h-11 font-bold text-red-600 focus:text-red-600">Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? [])
                    event.target.value = ""
                    if (files.length > 0) read(files)
                  }}
                />
                <div className="px-5">
                  <Button onClick={() => inputRef.current?.click()} disabled={isReading} className="h-14 w-full rounded-xl bg-black text-base font-bold text-white hover:bg-gray-800">
                    {isReading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" strokeWidth={3} />} Add a photo or PDF
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DrawerContent>
      </Drawer>
      {opened && <TicketViewer groupId={groupId} ticket={opened} onClose={() => setOpened(null)} />}
    </>
  )
}
