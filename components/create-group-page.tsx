"use client"

import { useState, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { List, X, Plus, Search, Loader2, Check } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { authFetch } from "@/lib/auth-fetch"
import { useSearchUsers, useFriends } from "@/hooks/use-friends"
import { useGroups } from "@/hooks/use-groups"
import { DEFAULT_CURRENCY } from "@/lib/currency"
import { GroupType, GroupTypePicker } from "@/components/group-type-picker"
import { CurrencySelect } from "@/components/currency-select"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export const CreateGroupPage = () => {
  const router = useRouter()
  const nameRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()

  const [groupName, setGroupName] = useState("")
  const [groupType, setGroupType] = useState<GroupType>()
  const [pickedCurrency, setPickedCurrency] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { data: groups } = useGroups()
  const currency = pickedCurrency ?? groups?.[0]?.currency ?? DEFAULT_CURRENCY

  const [members, setMembers] = useState<{ who: string; label: string; isGuest?: boolean }[]>([])
  const [searchQuery, setSearchQuery] = useState("")

  const debouncedQuery = useDebounce(searchQuery, 300)
  const { data: friends, isLoading: isFriendsLoading } = useFriends()
  const { data: searchResults, isLoading: isSearching } = useSearchUsers(debouncedQuery)

  /** An address that was typed, or the ID of someone they know. */
  const handleAddMember = (who: string, label: string, isGuest = false) => {
    if (members.some((member) => member.who === who)) {
      toast.error("Member already added")
      return
    }
    setMembers([...members, { who, label, ...(isGuest && { isGuest }) }])
    setSearchQuery("")
  }

  const displayUsers = searchQuery && searchResults ? searchResults : friends || []
  
  const typed = searchQuery.trim()
  /** An email address invites someone. A name is enough for a guest. */
  const typedMember = () => typed.includes("@") ? { who: typed.toLowerCase(), label: typed.toLowerCase() } : { who: `guest:${typed.toLowerCase()}`, label: typed.slice(0, 50), isGuest: true }
  const addTyped = () => {
    if (!typed) return
    const { who, label, isGuest } = typedMember()
    handleAddMember(who, label, isGuest)
  }

  const handleSubmit = async () => {
    if (!groupName.trim()) {
      toast.error("Please enter a group name")
      return
    }

    // A name that was typed but not added yet is somebody who comes along.
    const everyone = typed && !members.some((member) => member.who === typedMember().who) ? [...members, typedMember()] : members

    setIsSubmitting(true)
    try {
      const response = await authFetch("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name: groupName.trim(),
          type: groupType,
          currency,
          member_emails: everyone.filter((member) => !member.isGuest).map((member) => member.who),
          guests: everyone.filter((member) => member.isGuest).map((member) => member.label),
        }),
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Failed to create group" }))
        throw new Error(error.error || "Failed to create group")
      }

      const data = await response.json()
      toast.success("Group created successfully!")
      queryClient.invalidateQueries({ queryKey: ["groups"] })
      queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      router.push(`/groups/${data.id}`)
    } catch (error: any) {
      console.error("Error creating group:", error)
      toast.error(error instanceof Error ? error.message : "Failed to create group")
    } finally {
      setIsSubmitting(false)
    }
  }



  return (
    <div className="min-h-screen bg-white text-[#4a4a4a]">
      {/* Custom Header */}
      <header className="sticky top-0 z-40 bg-white px-4 py-4">
        <div className="flex items-center justify-between max-w-xl mx-auto">
          <button
            onClick={() => router.back()}
            className="text-black font-bold text-lg hover:opacity-70 transition-opacity"
          >
            Cancel
          </button>
          <h1 className="text-xl font-bold text-[#2d3748]">Create a group</h1>
          <button
            onClick={handleSubmit}
            disabled={!groupName.trim() || isSubmitting}
            className={cn(
              "text-black font-bold text-lg transition-opacity",
              (!groupName.trim() || isSubmitting) ? "opacity-30 cursor-not-allowed" : "hover:opacity-70"
            )}
          >
            {isSubmitting ? "Wait..." : "Done"}
          </button>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-6 py-4 space-y-12">
        {/* Group Name Section */}
        <div className="space-y-1">
          <label htmlFor="groupName" className="text-sm font-bold text-gray-600 block">
            Group name
          </label>
          <input
            ref={nameRef}
            id="groupName"
            type="text"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSubmit()
              }
            }}
            className="w-full bg-transparent border-b-2 border-black py-2 text-xl focus:outline-none placeholder-gray-300"
          />
        </div>

        {/* Group Type Section */}
        <div className="space-y-6">
          <label className="text-sm font-bold text-gray-500 uppercase tracking-wider block">
            Type
          </label>
          <GroupTypePicker value={groupType} onChange={(type) => setGroupType(type === groupType ? undefined : type)} />
        </div>

        <div className="space-y-4">
          <label htmlFor="currency" className="text-sm font-bold text-gray-500 uppercase tracking-wider block">
            Default currency
          </label>
          <CurrencySelect id="currency" value={currency} onChange={setPickedCurrency} className="h-12 text-lg font-bold" />
        </div>

        {/* Invite Members Section */}
        <div className="space-y-6">
          <label className="text-sm font-bold text-gray-500 uppercase tracking-wider block">
            People
          </label>

          {/* Search Input */}
          <div className="relative group">
            <Search className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 group-focus-within:text-black transition-colors" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Name or email"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addTyped()
                }
              }}
              className="w-full bg-transparent border-b-2 border-black py-2 pl-8 text-lg focus:outline-none placeholder-gray-300"
            />
            {searchQuery && (
              <button
                onClick={addTyped}
                aria-label="Add"
                className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-black hover:bg-gray-100 rounded-md"
              >
                <Plus className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Selected Members Chips */}
          {members.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {members.map(({ who, label, isGuest }) => (
                <div
                  key={who}
                  className="flex items-center gap-2 px-3 py-1.5 bg-black text-white rounded-xl text-sm font-bold border-2 border-black"
                >
                  <span>{label}{isGuest && <span className="font-medium text-white/70"> guest</span>}</span>
                  <button
                    type="button"
                    onClick={() => setMembers(members.filter((member) => member.who !== who))}
                    aria-label={`Remove ${label}`}
                    className="hover:text-red-400 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Suggestions List */}
          <div className="space-y-1 max-h-60 overflow-y-auto -mx-2 px-2">
            {(isFriendsLoading || isSearching) && (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
              </div>
            )}

            {!isFriendsLoading && !isSearching && displayUsers.length > 0 && (
              <>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                  {searchQuery ? "Search Results" : "Suggestions"}
                </p>
                {displayUsers.map(user => {
                  // Never what is typed now, because this row can be from an earlier search.
                  const who = user.email
                  const selected = members.some((member) => member.who === who)
                  return (
                    <div
                      key={user.id}
                      onClick={() => !selected && handleAddMember(who, user.name)}
                      className={cn(
                        "flex items-center justify-between py-2 px-3 rounded-xl transition-colors",
                        selected ? "opacity-50" : "hover:bg-gray-50 cursor-pointer"
                      )}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <Avatar className="h-10 w-10 border-2 border-black">
                          <AvatarImage src={user.avatar_url || (user as any).avatar} />
                          <AvatarFallback className="bg-orange-100 text-orange-700 font-bold text-sm">
                            {getInitials(user.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{user.name}</p>
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 text-green-600" />}
                    </div>
                  )
                })}
              </>
            )}

            {typed && (
              <button type="button" onClick={addTyped} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left active:bg-gray-100">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-black"><Plus className="h-5 w-5" strokeWidth={2.5} /></span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{typed.includes("@") ? `Add ${typed}` : `Add ${typed} as a guest`}</span>
                  {!typed.includes("@") && <span className="block text-sm font-medium text-gray-500">No account needed. They can join later.</span>}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => {
      clearTimeout(timer)
    }
  }, [value, delay])

  return debouncedValue
}

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}
