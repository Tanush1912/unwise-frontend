"use client"

import { useEffect, useState } from "react"
import { endDemo, isDemoMode } from "@/lib/demo-mode"

/** A link can open the demo for somebody with an account, who would take its balances for their own. */
export const DemoBar = () => {
  const [isDemo, setIsDemo] = useState(false)
  useEffect(() => setIsDemo(isDemoMode()), [])
  if (!isDemo) return null
  return (
    <div className="flex items-center justify-between bg-black pl-5 font-bold text-white">
      Demo
      <button onClick={() => { endDemo(); window.location.replace("/") }} className="h-11 px-5 active:opacity-60">Leave</button>
    </div>
  )
}
