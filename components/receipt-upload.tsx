"use client"

import { useEffect, useRef, useState } from "react"
import { useExpenseStore } from "@/store/expense-store"
import { Button } from "@/components/ui/button"
import { Camera, X } from "lucide-react"
import { Card } from "@/components/ui/card"
import { toast } from "sonner"
import { shrinkImage } from "@/lib/shrink-image"
import { apiRequestFormData } from "@/lib/api-client"
import { adjustmentsFromTaxes, loadAdjustments, SavedAdjustment, withoutIncluded, workOutBill } from "@/lib/bill"

interface ReceiptUploadProps {
  /** The currency is missing when the receipt does not make it clear. */
  onUploaded: (currency?: string) => void
}

interface ScanReceiptResponse {
  items: Array<{ name: string; price: number }>
  total: number
  subtotal: number
  tax: number
  cgst: number
  sgst: number
  service_charge: number
  receipt_image_url?: string
  adjustments?: SavedAdjustment[]
  currency?: string
  place?: string
}

export const ReceiptUpload = ({ onUploaded }: ReceiptUploadProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const { setReceipt } = useExpenseStore()
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => { isMountedRef.current = false }
  }, [])

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onloadend = () => {
      setPreview(reader.result as string)
    }
    reader.readAsDataURL(file)

    setIsUploading(true)

    const image = await shrinkImage(file, 2400).catch((error) => {
      toast.error(error.message)
      return null
    })
    if (!image) {
      handleRemove()
      setIsUploading(false)
      return
    }

    try {
      const formData = new FormData()
      formData.append("image", image)

      const data = await apiRequestFormData("/scan-receipt", formData) as ScanReceiptResponse
      // Closed or moved on to another expense: this receipt no longer belongs anywhere.
      if (!isMountedRef.current) return
      const scannedItems = (data.items || []).map((item, index) => ({
        id: `item-${index}`,
        name: item.name,
        price: item.price,
        assignedUsers: [],
      }))
      const taxes = { tax: data.tax || 0, cgst: data.cgst || 0, sgst: data.sgst || 0, serviceCharge: data.service_charge || 0 }
      // Nobody has to pay for a free item, so nobody has to be picked for it.
      const receiptItems = scannedItems.filter((item) => item.price !== 0)
      const scannedAdjustments = (data.adjustments?.length ? loadAdjustments(data.adjustments, scannedItems) : adjustmentsFromTaxes(taxes)).map((a) => {
        const itemIds = a.itemIds?.filter((id) => receiptItems.some((item) => item.id === id))
        return { ...a, itemIds: itemIds?.length ? itemIds : null }
      })
      if (receiptItems.length === 0) throw new Error("No items found")
      const adjustments = data.total ? withoutIncluded(receiptItems, scannedAdjustments, data.total) : scannedAdjustments
      setReceipt({
        receiptItems,
        adjustments,
        // Some receipts have no readable total.
        totalAmount: data.total || workOutBill(receiptItems, adjustments).sum,
        receiptImageUrl: data.receipt_image_url || null,
        place: data.place ?? "",
        ...taxes,
      })

      onUploaded(data.currency || undefined)
    } catch (error) {
      console.error("Error scanning receipt:", error)
      if (!isMountedRef.current) return
      toast.error("Could not read this receipt. Please try again.")
      handleRemove()
    } finally {
      setIsUploading(false)
    }
  }

  const handleRemove = () => {
    setPreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const handleClick = () => {
    fileInputRef.current?.click()
  }

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />

      {preview ? (
        <Card className="relative border-2 border-black">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl">
            <img
              src={preview}
              alt="Receipt preview"
              className="h-full w-full object-contain"
            />
            <Button
              variant="destructive"
              size="icon"
              className="absolute right-2 top-2 h-10 w-10 rounded-full"
              onClick={handleRemove}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
          {isUploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm">
              <div className="text-center">
                <div className="mb-2 h-8 w-8 animate-spin rounded-full border-4 border-black border-t-transparent mx-auto" />
                <p className="text-sm font-semibold">Scanning receipt...</p>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <Button
          onClick={handleClick}
          className="h-44 w-full flex-col gap-2"
          variant="outline"
          disabled={isUploading}
        >
          <Camera className="h-12 w-12 text-muted-foreground" />
          <span className="text-lg font-medium">Take Photo or Upload Receipt</span>
          <span className="text-sm text-muted-foreground">Tap to capture or select image</span>
        </Button>
      )}
    </div>
  )
}
