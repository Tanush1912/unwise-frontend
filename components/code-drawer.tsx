"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Copy, Loader2, RefreshCw, Share } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { QrCode } from "@/components/qr-code"
import { QrScanner } from "@/components/qr-scanner"
import { useFollowLink, useLinkCode } from "@/hooks/use-links"
import { linkUrl, SharedLink } from "@/lib/links"
import { cn } from "@/lib/utils"

const ROW = "flex-1 h-12 flex items-center justify-center gap-2 text-sm font-bold active:opacity-60"

const CodeCard = ({ group, isOpen }: { group?: { id: string; name: string }; isOpen: boolean }) => {
  const { data: link, error, isPaused, refetch, reset, hideBills } = useLinkCode(group?.id, isOpen)
  const code = link?.code
  const [isConfirming, setIsConfirming] = useState(false)
  const url = code && linkUrl({ kind: group ? "j" : "f", code })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url!)
      toast.success("Link copied")
    } catch {
      toast.error("Could not copy the link")
    }
  }
  const share = async () => {
    if (!navigator.share) return copy()
    try {
      await navigator.share({ title: "Unwise", text: group ? (link?.hides_bills ? `Join ${group.name} on Unwise` : `See what you owe in ${group.name}`) : "Let's split bills on Unwise", url: url! })
    } catch {
      // The share menu was closed.
    }
  }

  return (
    <>
      <div className="rounded-3xl border-4 border-black bg-[#FFD60A] p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
        <div className="mx-auto max-w-[15rem] rounded-2xl border-4 border-black bg-white p-4">
          {url ? <QrCode text={url} /> : (
            <div className="aspect-square flex items-center justify-center">
              {error ? <button onClick={() => refetch()} className="font-bold underline">Try again</button> : isPaused ? <p className="font-bold">No signal</p> : <Loader2 className="h-6 w-6 animate-spin" />}
            </div>
          )}
        </div>
      </div>
      {group && link && (
        <label className="mt-6 flex min-h-14 cursor-pointer items-center gap-4">
          <Checkbox
            checked={!link.hides_bills}
            onCheckedChange={(checked) => hideBills.mutate(checked !== true, { onError: (e) => toast.error(e.message) })}
            className="h-6 w-6 border-2 border-black data-[state=checked]:bg-black"
          />
          <span>
            <span className="block font-bold">Show bills and balances</span>
            <span className="block text-sm font-medium text-black/60">{link.hides_bills ? "People see them once they have joined" : "Anyone with the link sees every bill and who owes what"}</span>
          </span>
        </label>
      )}
      <Button onClick={share} disabled={!url} className="mt-4 w-full h-14 rounded-xl bg-black text-white hover:bg-gray-800 text-base font-bold">
        <Share className="h-5 w-5" strokeWidth={2.5} /> Share link
      </Button>
      <div className="mt-1 flex">
        <button onClick={copy} disabled={!url} className={ROW}><Copy className="h-4 w-4" strokeWidth={2.5} /> Copy</button>
        <button onClick={() => setIsConfirming(true)} disabled={!url} className={ROW}><RefreshCw className="h-4 w-4" strokeWidth={2.5} /> New link</button>
      </div>

      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent className="border-2 border-black">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black">Make a new link?</AlertDialogTitle>
            <AlertDialogDescription className="text-base font-medium">The old link and code stop working. Whoever has joined stays.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-black h-12">Cancel</AlertDialogCancel>
            <Button
              disabled={reset.isPending}
              onClick={() => reset.mutate(undefined, { onError: (e) => toast.error(e.message), onSettled: () => setIsConfirming(false) })}
              className="h-12 font-semibold"
            >
              New link
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

interface CodeDrawerProps {
  isOpen: boolean
  onClose: () => void
  /** Shows this group's code. Without it, people find their own code and the scanner. */
  group?: { id: string; name: string }
}

export const CodeDrawer = ({ isOpen, onClose, group }: CodeDrawerProps) => {
  const router = useRouter()
  const [tab, setTab] = useState<"scan" | "mine">("scan")
  const follow = useFollowLink()

  const handleLink = (link: SharedLink) => {
    onClose()
    // Joining a group first asks who you are there.
    if (link.kind === "j") return router.push(`/j/${link.code}`)
    follow.mutate(link, {
      onSuccess: ({ path, message }) => {
        toast.success(message)
        router.push(path)
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent aria-describedby={undefined} className="data-[vaul-drawer-direction=bottom]:max-h-[92svh]">
        <div className="mx-auto w-full max-w-md overflow-y-auto px-6 pt-5 pb-8">
          <DrawerTitle className={cn("mb-5 text-center text-2xl font-black tracking-tight break-words", !group && "sr-only")}>
            {group ? `Join ${group.name}` : "Your code"}
          </DrawerTitle>
          {!group && (
            <div className="mx-auto mb-5 grid w-60 grid-cols-2 rounded-xl border-2 border-black p-1">
              {(["scan", "mine"] as const).map((name) => (
                <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)} className={cn("h-10 rounded-lg text-sm font-bold", tab === name && "bg-black text-white")}>
                  {name === "scan" ? "Scan" : "My code"}
                </button>
              ))}
            </div>
          )}
          {isOpen && (group || tab === "mine" ? <CodeCard group={group} isOpen={isOpen} /> : <QrScanner onLink={handleLink} />)}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
