/** Wide enough that a door scanner reads a small code on a full page. */
const WIDTH = 1800

/**
 * Draws the pages of a PDF, which an app on an iPhone cannot show properly by itself. Only loaded
 * when someone picks one.
 */
export const pagesOfPdf = async (file: File, most: number): Promise<File[]> => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString()
  // The file is from outside, so nothing in it may run as code.
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
  try {
    const pdf = await task.promise
    if (pdf.numPages > most) throw new Error(`This PDF has ${pdf.numPages} pages. Up to ${most} fit.`)
    const pages: File[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const viewport = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width })
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvasContext: canvas.getContext("2d")!, viewport, background: "#fff" }).promise
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
      if (!blob) throw new Error("This PDF could not be opened. Try a screenshot of it.")
      pages.push(new File([blob], `page-${i}.jpg`, { type: "image/jpeg" }))
    }
    return pages
  } catch (error) {
    if ((error as Error).name === "PasswordException") throw new Error("This PDF has a password. Try a screenshot of it.")
    if ((error as Error).name === "InvalidPDFException") throw new Error("This PDF could not be opened. Try a screenshot of it.")
    throw error
  } finally {
    task.destroy()
  }
}
