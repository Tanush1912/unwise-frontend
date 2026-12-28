"use client"

export const dynamic = "force-dynamic"

import { useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/contexts/auth-context"
import { Button } from "@/components/ui/button"
import { LogOut, Trash2, AlertTriangle, Loader2, Camera, KeyRound, Settings } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { BottomNav } from "@/components/bottom-nav"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Skeleton } from "@/components/ui/skeleton"
import { authFetch } from "@/lib/auth-fetch"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { useAvatarUpload } from "@/hooks/use-avatar-upload"
import { useDashboard, useWaiting } from "@/hooks/use-groups"
import { forgetAll } from "@/lib/outbox"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { MySpending } from "@/components/my-spending"
import { HelpClips } from "@/components/help-clips"
import { Owl } from "@/components/owl"
import { initialsOf } from "@/lib/names"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export default function ProfilePage() {
    const { user, loading, signOut } = useAuth()
    const router = useRouter()
    const [isDeleting, setIsDeleting] = useState(false)
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
    const queryClient = useQueryClient()
    const unsent = useWaiting().length
    const [isSettingsOpen, setIsSettingsOpen] = useState(false)
    const [isSettingsStill, setIsSettingsStill] = useState(false)
    useEffect(() => {
        setIsSettingsStill(false)
        if (!isSettingsOpen) return
        const timer = setTimeout(() => setIsSettingsStill(true), 600)
        return () => clearTimeout(timer)
    }, [isSettingsOpen])
    const [isAskingUnsent, setIsAskingUnsent] = useState(false)
    const { uploadAvatar, isUploading: isUploadingAvatar } = useAvatarUpload()
    const { data } = useDashboard()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [isResettingPassword, setIsResettingPassword] = useState(false)

    useEffect(() => {
        if (!loading && !user) {
            router.push("/login")
        }
    }, [user, loading, router])

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        if (!file) return

        try {
            await uploadAvatar(file, { type: 'user' })
        } finally {
            if (fileInputRef.current) {
                fileInputRef.current.value = ''
            }
        }
    }

    const handleResetPassword = async () => {
        if (!email) {
            toast.error("No email associated with this account")
            return
        }

        setIsResettingPassword(true)
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`,
            })

            if (error) {
                throw error
            }

            toast.success("Password reset email sent! Check your inbox.")
        } catch (error: any) {
            console.error("Error sending reset email:", error)
            toast.error(error.message || "Failed to send reset email")
        } finally {
            setIsResettingPassword(false)
        }
    }

    const handleDeleteAccount = async () => {
        setIsDeleting(true)
        try {
            const response = await authFetch("/api/user/me", {
                method: "DELETE",
            })

            const data = await response.json().catch(() => ({}))

            if (response.ok) {
                toast.success(data.message || "Account deleted successfully")
                await forgetAll(user!.id).catch(() => {})
                await signOut()
                router.push("/")
            } else if (response.status === 403) {
                toast.error(data.error || "Cannot delete account: outstanding balances.")
            } else if (response.status === 401) {
                toast.error("Session expired. Please log in again.")
                await signOut()
            } else {
                toast.error(data.error || "Something went wrong. Please try again later.")
            }
        } catch (error) {
            console.error("Error deleting account:", error)
            toast.error("Failed to delete account. Please check your connection.")
        } finally {
            setIsDeleting(false)
            setShowDeleteConfirm(false)
        }
    }

    if (loading) {
        return (
            <main className="min-h-screen pb-24 bg-white text-black">
                <div className="p-6 space-y-6">
                    <Skeleton className="h-8 w-48 bg-gray-200" />
                    <div className="flex gap-4">
                        <Skeleton className="h-20 w-20 rounded-full bg-gray-200" />
                        <div className="space-y-2 flex-1">
                            <Skeleton className="h-6 w-32 bg-gray-200" />
                            <Skeleton className="h-4 w-48 bg-gray-200" />
                        </div>
                    </div>
                    <Skeleton className="h-16 w-full rounded-2xl bg-gray-200" />
                    <Skeleton className="h-16 w-full rounded-2xl bg-gray-200" />
                </div>
            </main>
        )
    }

    if (!user) return null

    const displayName = data?.user?.name || user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split("@")[0] || "User"
    const email = user?.email || ""
    const avatarUrl = data?.user?.avatar_url || user?.user_metadata?.avatar_url || user?.user_metadata?.picture || user?.user_metadata?.avatar

    return (
        <main className="min-h-screen pb-24 bg-white">
            <div className="p-6">
                <div className="flex items-center gap-3 mb-10">
                    <Owl isBlack isAwake={false} className="h-10 w-[35px]" />
                    <h1 className="text-3xl font-black text-black tracking-tighter uppercase italic">Account</h1>
                    <button onClick={() => setIsSettingsOpen(true)} aria-label="Settings" className="ml-auto -mr-2 flex h-11 w-11 items-center justify-center active:opacity-60"><Settings className="h-6 w-6" /></button>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group">
                        <Avatar className="h-20 w-20 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                            <AvatarImage src={avatarUrl} className="object-cover" />
                            <AvatarFallback className="bg-orange-100 text-orange-600 font-black text-2xl">
                                {initialsOf(displayName)}
                            </AvatarFallback>
                        </Avatar>

                        <input
                            type="file"
                            ref={fileInputRef}
                            className="hidden"
                            accept="image/png, image/jpeg, image/gif, image/webp"
                            onChange={handleFileChange}
                        />

                        <Button
                            size="icon"
                            variant="secondary"
                            aria-label="Change your picture"
                            className="absolute -bottom-2 -right-2 h-9 w-9 rounded-full border-2 border-black shadow-none bg-white hover:bg-gray-100"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploadingAvatar}
                        >
                            {isUploadingAvatar ? (
                                <Loader2 className="h-4 w-4 animate-spin text-black" />
                            ) : (
                                <Camera className="h-4 w-4 text-black" />
                            )}
                        </Button>
                    </div>

                    <div className="flex-1 min-w-0">
                        <h2 className="text-xl font-black text-black truncate">{displayName}</h2>
                        <p className="text-sm font-medium text-[#757575] truncate">{email}</p>
                    </div>
                </div>

            </div>
            <MySpending />

            <Drawer open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                <DrawerContent aria-describedby={undefined}>
                    <div className="mx-auto w-full max-w-md overflow-y-auto px-6 pt-4 pb-10">
                        <DrawerTitle className="text-2xl font-black tracking-tight">Settings</DrawerTitle>
                        <div className="space-y-4 pt-4">
                            <HelpClips />

                            <Button
                                onClick={handleResetPassword}
                                disabled={isResettingPassword}
                                variant="outline"
                                className="w-full bg-white hover:bg-gray-50 text-black border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] font-black py-7 text-lg rounded-2xl active:translate-x-1 active:translate-y-1 active:shadow-none transition-all"
                            >
                                {isResettingPassword ? (
                                    <>
                                        <Loader2 className="mr-2 h-6 w-6 animate-spin" />
                                        Sending...
                                    </>
                                ) : (
                                    <>
                                        <KeyRound className="mr-2 h-6 w-6" />
                                        Reset Password
                                    </>
                                )}
                            </Button>

                            <Button
                                onClick={() => {
                            setIsSettingsOpen(false)
                            if (unsent > 0) setIsAskingUnsent(true)
                            else signOut()
                        }}
                                className="w-full bg-orange-600 hover:bg-orange-700 text-white border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] font-black py-7 text-lg rounded-2xl active:translate-x-1 active:translate-y-1 active:shadow-none transition-all"
                            >
                                <LogOut className="mr-2 h-6 w-6" />
                                Sign Out
                            </Button>

                            <Button
                                // While the sheet slides in, a tap meant for the button above can land here.
                                disabled={!isSettingsStill}
                                onClick={() => {
                            setIsSettingsOpen(false)
                            setShowDeleteConfirm(true)
                        }}
                                variant="outline"
                                className="w-full bg-white hover:bg-red-50 text-red-600 border-4 border-black shadow-[4px_4px_0px_0px_rgba(220,38,38,1)] font-black py-7 text-lg rounded-2xl active:translate-x-1 active:translate-y-1 active:shadow-none transition-all"
                            >
                                <Trash2 className="mr-2 h-6 w-6" />
                                Delete Account
                            </Button>
                        </div>
                    </div>
                </DrawerContent>
            </Drawer>

            <Dialog open={isAskingUnsent} onOpenChange={setIsAskingUnsent}>
                <DialogContent aria-describedby={undefined} className="border-4 border-black sm:max-w-[425px] p-6">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-black text-center">{unsent === 1 ? "1 change is" : `${unsent} changes are`} only on this phone</DialogTitle>
                    </DialogHeader>
                    <DialogFooter className="flex-col sm:flex-col gap-3 mt-4">
                        <Button onClick={() => setIsAskingUnsent(false)} className="h-14 rounded-xl font-black">Stay signed in</Button>
                        <Button
                            variant="outline"
                            onClick={() => forgetAll(user!.id).catch(() => {}).then(signOut)}
                            className="border-2 border-black font-black h-14 rounded-xl text-red-600 hover:bg-gray-100"
                        >
                            Sign out and lose {unsent === 1 ? "it" : "them"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* An alert, so that Cancel has the focus: a second tap or Enter must never delete an account. */}
            <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                <AlertDialogContent className="border-4 border-black p-6 sm:max-w-[425px]">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-center text-2xl font-black">Delete your account?</AlertDialogTitle>
                        <AlertDialogDescription className="text-center font-medium text-gray-700">Your name, email, messages and tickets are removed for good. Old bills stay for the others, from a "Deleted user".</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-4 flex-col gap-3 sm:flex-col">
                        <AlertDialogCancel className="h-14 rounded-xl border-4 border-black font-black hover:bg-gray-100">Cancel</AlertDialogCancel>
                        <Button onClick={handleDeleteAccount} disabled={isDeleting} variant="outline" className="h-14 rounded-xl border-2 border-red-600 font-black text-red-600 hover:bg-red-50">
                            {isDeleting && <Loader2 className="h-5 w-5 animate-spin" />} {isDeleting ? "Deleting..." : "Yes, delete my account"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>


            <BottomNav />
        </main>
    )
}
