/** Width and height of A4 in the points that a PDF counts in. */
const A4 = [595.28, 841.89]

/**
 * Puts pictures of pages into a PDF. The fonts that every PDF reader has cannot show ₹ or Tamil, and
 * the phone can, so the pages are drawn first.
 */
export const pdfOf = async (pages: { image: Blob; width: number; height: number }[]) => {
  const parts: BlobPart[] = []
  const offsets: number[] = []
  let length = 0
  const write = (part: string | Uint8Array<ArrayBuffer>) => {
    parts.push(part)
    length += typeof part === "string" ? new TextEncoder().encode(part).length : part.length
  }
  const object = (id: number, body: () => void) => {
    offsets[id] = length
    write(`${id} 0 obj\n`)
    body()
    write("\nendobj\n")
  }

  write("%PDF-1.4\n")
  object(1, () => write("<< /Type /Catalog /Pages 2 0 R >>"))
  object(2, () => write(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`))
  for (const [i, { image, width, height }] of pages.entries()) {
    const id = 3 + i * 3
    const data = new Uint8Array(await image.arrayBuffer())
    const draw = `q ${A4[0]} 0 0 ${A4[1]} 0 0 cm /Page Do Q`
    object(id, () => write(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.join(" ")}] /Contents ${id + 1} 0 R /Resources << /XObject << /Page ${id + 2} 0 R >> >> >>`))
    object(id + 1, () => write(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`))
    object(id + 2, () => {
      write(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`)
      write(data)
      write("\nendstream")
    })
  }
  const start = length
  const count = offsets.length
  write(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`)
  return new Blob(parts, { type: "application/pdf" })
}
