import { ChevronRight } from "lucide-react"

/** After this, nobody is still at the table. */
const LAST_NIGHT = 10 * 60 * 60 * 1000

export const TabBar = ({ openedAt, count, onOpen }: { openedAt?: string; count?: number; onOpen: () => void }) => {
  const isOld = !!openedAt && Date.now() - new Date(openedAt).getTime() > LAST_NIGHT
  return (
    <button onClick={onOpen} className="w-full bg-[#FFD60A] border-b-2 border-black px-5 py-3.5 flex items-center gap-3 text-left font-black active:opacity-70 transition-opacity">
      <span className="h-3 w-3 shrink-0 rounded-full bg-red-500 animate-pulse motion-reduce:animate-none" />
      <span className="flex-1 min-w-0 truncate">{isOld ? "The last tab is still open. Close it?" : count ? `Live tab, ${count} so far` : "The live tab is open"}</span>
      <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={3} />
    </button>
  )
}
