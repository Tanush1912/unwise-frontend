import encodeQR from "qr"
import { useMemo } from "react"
import { Owl } from "@/components/owl"

/** The owl covers the middle, so the code carries enough spare data to be read without it. */
export const QrCode = ({ text }: { text: string }) => {
  const { path, size } = useMemo(() => {
    // The library insists on a border. The card around the code is border enough.
    const rows = encodeQR(text, "raw", { ecc: "quartile", border: 1 }).slice(1, -1).map((row) => row.slice(1, -1))
    return { size: rows.length, path: rows.flatMap((row, y) => row.map((isOn, x) => (isOn ? `M${x} ${y}h1v1h-1z` : ""))).join("") }
  }, [text])
  return (
    <div className="relative aspect-square w-full bg-white" role="img" aria-label="QR code">
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="h-full w-full">
        <path d={path} />
      </svg>
      <div className="absolute inset-0 m-auto h-[24%] w-[24%] bg-white flex items-center justify-center">
        <Owl isBlack className="h-[84%] aspect-[380/440]" />
      </div>
    </div>
  )
}
