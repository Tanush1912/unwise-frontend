import { Heart, Home, List, Plane } from "lucide-react"
import { cn } from "@/lib/utils"

export type GroupType = "TRIP" | "HOME" | "COUPLE" | "OTHER"

const TYPES = [
  { value: "TRIP", label: "Trip", Icon: Plane },
  { value: "HOME", label: "Home", Icon: Home },
  { value: "COUPLE", label: "Couple", Icon: Heart },
  { value: "OTHER", label: "Other", Icon: List },
] as const

/** Nothing is on until someone picks, or until the bills say what it is. */
export const GroupTypePicker = ({ value, onChange }: { value?: GroupType; onChange: (type: GroupType) => void }) => (
  <div className="grid grid-cols-4 gap-2 sm:gap-4">
    {TYPES.map(({ value: type, label, Icon }) => {
      const isOn = type === value
      return (
        <button
          key={type}
          type="button"
          aria-pressed={isOn}
          onClick={() => onChange(type)}
          className={cn(
            "flex flex-col items-center justify-center p-4 rounded-xl border-2 bg-white transition-all space-y-2",
            isOn ? "border-black text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] -translate-x-1 -translate-y-1" : "border-gray-200 text-gray-400 hover:border-gray-300"
          )}
        >
          <Icon className="h-8 w-8" />
          <span className={cn("text-xs font-bold", !isOn && "text-gray-500")}>{label}</span>
        </button>
      )
    })}
  </div>
)
