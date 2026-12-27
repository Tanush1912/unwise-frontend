"use client"

import { Loader2 } from "lucide-react"
import { Owl } from "@/components/owl"

export const DashboardLoading = () => {
    return (
        <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 pb-20">
            <Owl isBlack isFull mood="dancing" className="h-44 w-[159px]" />

            <div className="mt-8 text-center space-y-4">
                <h1 className="text-4xl font-black text-black tracking-tighter uppercase italic">
                    Unwise
                </h1>
                <div className="flex flex-col items-center gap-2">
                    <div className="flex items-center gap-2 px-4 py-2 bg-gray-100 border-2 border-black rounded-xl font-bold text-sm">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Calculating Debts...
                    </div>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                        Hold tight, simplifying the math
                    </p>
                </div>
            </div>

            {/* Chunks/Bar decoration at the bottom */}
            <div className="fixed bottom-0 left-0 w-full h-2 bg-gray-100 border-t-2 border-black">
                <div className="h-full bg-black animate-[loading_2s_ease-in-out_infinite]" style={{ width: '30%' }} />
            </div>

            <style jsx>{`
                @keyframes loading {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(400%); }
                }
            `}</style>
        </div>
    )
}
