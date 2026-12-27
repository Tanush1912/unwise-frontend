"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ImagePlus, Loader2, MapPin, PenLine, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { useAddPhotos, useDeletePhoto, useMemories, useSaveMemory, MemoryPhoto } from "@/hooks/use-memories"
import { cn } from "@/lib/utils"

const MAX_PHOTOS = 10
const MAX_CHIPS = 8
const FIELD = "w-full rounded-xl border-2 border-black px-4 text-base font-bold placeholder:font-medium placeholder:text-black/40"
const ADD = "h-11 flex items-center gap-2 rounded-xl border-2 border-black px-3.5 text-[15px] font-bold active:scale-[0.97] transition-transform"

interface EditorProps {
  groupId: string
  expenseId: string
  /** What to start typing in. Null while it is closed. */
  field: "place" | "note" | null
  onClose: () => void
}

const MemoryEditor = ({ groupId, expenseId, field, onClose }: EditorProps) => {
  const { data: memories = {} } = useMemories(groupId)
  const save = useSaveMemory(groupId, expenseId)
  const [place, setPlace] = useState("")
  const [note, setNote] = useState("")
  useEffect(() => {
    if (!field) return
    setPlace(memories[expenseId]?.place ?? "")
    setNote(memories[expenseId]?.note ?? "")
  }, [field])

  const search = place.trim().toLowerCase()
  const known = [...new Set(Object.values(memories).map((m) => m.place).filter(Boolean))]
    .filter((name) => name.toLowerCase() !== search && (!search || name.toLowerCase().includes(search) || place === memories[expenseId]?.place))
    .slice(0, MAX_CHIPS)

  return (
    <Drawer open={!!field} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[92svh]">
        <form
          className="mx-auto w-full max-w-md min-h-0 overflow-y-auto px-5 pt-4 pb-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            // Only what changed, because someone else can have written the other one just now.
            const old = memories[expenseId]
            save.mutate({ ...(place !== (old?.place ?? "") && { place }), ...(note !== (old?.note ?? "") && { note }) }, { onSuccess: onClose, onError: (error) => toast.error(error.message) })
          }}
        >
          <DrawerTitle className="text-2xl font-black tracking-tight">Remember this</DrawerTitle>
          <div>
            <input value={place} onChange={(e) => setPlace(e.target.value)} autoFocus={field === "place"} maxLength={80} placeholder="Where were you?" aria-label="Place" className={cn(FIELD, "h-14")} />
            {known.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {known.map((name) => <button key={name} type="button" onClick={() => setPlace(name)} className={cn(ADD, "max-w-full")}><span className="truncate">{name}</span></button>)}
              </div>
            )}
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} autoFocus={field === "note"} maxLength={500} rows={3} placeholder="What happened?" aria-label="Note" className={cn(FIELD, "py-3.5 resize-none")} />
          <Button type="submit" disabled={save.isPending} className="w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
            {save.isPending && <Loader2 className="h-5 w-5 animate-spin" />} Save
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  )
}

const PhotoViewer = ({ photo, onDelete, onClose }: { photo: MemoryPhoto; onDelete: () => void; onClose: () => void }) =>
  createPortal(
    <div role="dialog" aria-modal aria-label="Photo" className="fixed inset-0 z-[70] bg-black text-white flex flex-col">
      <div className="flex justify-between px-2 pt-[env(safe-area-inset-top)]">
        <button onClick={onDelete} aria-label="Delete photo" className="h-14 w-14 flex items-center justify-center active:opacity-60"><Trash2 className="h-5 w-5" strokeWidth={2.5} /></button>
        <button onClick={onClose} aria-label="Close" className="h-14 w-14 flex items-center justify-center active:opacity-60"><X className="h-6 w-6" strokeWidth={2.5} /></button>
      </div>
      <div className="flex-1 min-h-0 pb-[env(safe-area-inset-bottom)] touch-pinch-zoom">
        <img src={photo.url} alt="" className="h-full w-full object-contain" style={{ background: `center / contain no-repeat url("${photo.thumb_url}")` }} />
      </div>
    </div>,
    document.body
  )

/** Where a bill was, what happened and photos of it. */
export const BillMemory = ({ groupId, expenseId }: { groupId: string; expenseId: string }) => {
  const { data: memories } = useMemories(groupId)
  const addPhotos = useAddPhotos(groupId, expenseId)
  const deletePhoto = useDeletePhoto(groupId, expenseId)
  const inputRef = useRef<HTMLInputElement>(null)
  const [field, setField] = useState<"place" | "note" | null>(null)
  const [opened, setOpened] = useState<MemoryPhoto | null>(null)
  // Also when loading failed: it would look as if there was nothing yet.
  if (!memories) return null

  const { place = "", note = "", photos = [] } = memories[expenseId] ?? {}
  const pick = () => inputRef.current?.click()
  const busy = addPhotos.isPending && <Loader2 className="h-5 w-5 animate-spin" />
  return (
    <section aria-label="Memories" className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []).slice(0, MAX_PHOTOS - photos.length)
          event.target.value = ""
          if (files.length > 0) addPhotos.mutate(files, { onError: (error) => toast.error(error.message) })
        }}
      />
      {place && (
        <button onClick={() => setField("place")} className="flex w-full items-center gap-2 text-left text-lg font-bold active:opacity-60">
          <MapPin className="h-5 w-5 shrink-0" strokeWidth={2.5} /> <span className="min-w-0 break-words">{place}</span>
        </button>
      )}
      {note && <button onClick={() => setField("note")} className="block w-full whitespace-pre-wrap break-words text-left text-base font-medium active:opacity-60">{note}</button>}
      {photos.length > 0 && (
        <div className="-mx-6 flex gap-2.5 overflow-x-auto px-6 pb-1 [scrollbar-width:none]">
          {photos.map((photo) => (
            <button key={photo.id} onClick={() => setOpened(photo)} aria-label="Open photo" className="h-32 w-32 shrink-0 overflow-hidden rounded-xl border-2 border-black bg-gray-100 active:opacity-70">
              <img src={photo.thumb_url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button onClick={pick} disabled={addPhotos.isPending} aria-label="Add photos" className="h-32 w-20 shrink-0 rounded-xl border-2 border-dashed border-black flex items-center justify-center active:bg-black/5">{busy || <ImagePlus className="h-6 w-6" />}</button>
          )}
        </div>
      )}
      {(!place || !note || photos.length === 0) && (
        <div className="flex flex-wrap gap-2">
          {!place && <button onClick={() => setField("place")} className={ADD}><MapPin className="h-4 w-4" strokeWidth={2.5} /> Place</button>}
          {photos.length === 0 && <button onClick={pick} disabled={addPhotos.isPending} className={ADD}>{busy || <ImagePlus className="h-4 w-4" strokeWidth={2.5} />} Photos</button>}
          {!note && <button onClick={() => setField("note")} className={ADD}><PenLine className="h-4 w-4" strokeWidth={2.5} /> Note</button>}
        </div>
      )}
      <MemoryEditor groupId={groupId} expenseId={expenseId} field={field} onClose={() => setField(null)} />
      {opened && (
        <PhotoViewer
          photo={opened}
          onClose={() => setOpened(null)}
          onDelete={() => {
            if (!window.confirm("Delete this photo for everyone?")) return
            deletePhoto.mutate(opened.id, { onError: (error) => toast.error(error.message) })
            setOpened(null)
          }}
        />
      )}
    </section>
  )
}
