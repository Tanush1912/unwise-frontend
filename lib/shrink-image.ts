const redraw = async (file: File, longestSide: number): Promise<Blob> => {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" })
  const scale = Math.min(1, longestSide / Math.max(image.width, image.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext("2d")!
  // A photo without a background would turn black as a JPEG.
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8))
  if (!blob) throw new Error("Could not draw the photo")
  return blob
}

const CANNOT_OPEN = "This photo could not be opened. Try a screenshot of it."

/**
 * Makes a photo smaller before it is sent, which saves storage and is much faster on a weak
 * connection. Receipts stay sharp enough to read. Never the original, even when that is smaller:
 * it can contain where it was taken, and this app does not collect that.
 */
export const shrinkImage = async (file: File, longestSide: number): Promise<File> => {
  const blob = await redraw(file, longestSide).catch(() => { throw new Error(CANNOT_OPEN) })
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
}

/** A copy to look at and one for lists. */
export const photoCopies = async (file: File) => {
  const [photo, small] = await Promise.all([shrinkImage(file, 1600), shrinkImage(file, 400)])
  return { photo, small }
}
