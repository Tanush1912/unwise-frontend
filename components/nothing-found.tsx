import { Button } from "@/components/ui/button"
import { Owl } from "@/components/owl"

/** For a search without results, which is not the same as having nothing. */
export const NothingFound = ({ query, onClear }: { query: string; onClear?: () => void }) => (
  <div className="pt-16 flex flex-col items-center gap-5 text-center">
    <Owl isBlack isFull className="h-36 w-[130px]" />
    <p className="px-6 text-xl font-black break-words">Nothing called &ldquo;{query}&rdquo;</p>
    {onClear && <Button onClick={onClear} className="h-12 rounded-xl px-6 font-bold">Clear search</Button>}
  </div>
)
