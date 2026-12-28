import { OWL_SHAPES } from "@/components/owl"

const WIDTH = 1080
const HEIGHT = 1350
const YELLOW = "#FFD60A"

export const drawOwl = (ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) => {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.translate(-256, -270)
  ctx.lineJoin = ctx.lineCap = "round"
  const paint = (d: string, color: string, width: number, isFilled = true) => {
    const path = new Path2D(d)
    ctx.lineWidth = width
    ctx.fillStyle = ctx.strokeStyle = color
    if (isFilled) ctx.fill(path)
    ctx.stroke(path)
  }
  OWL_SHAPES.feet.forEach((d) => paint(d, "#000", 13, false))
  OWL_SHAPES.wings.forEach((d) => paint(d, "#000", 10))
  ;[...OWL_SHAPES.ears, OWL_SHAPES.body].forEach((d) => paint(d, "#000", 16))
  OWL_SHAPES.chest.forEach((d) => paint(d, "#fff", 6, false))
  const dot = (cx: number, cy: number, r: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ;[[178, 15, 20], [334, 15, -20]].forEach(([cx, dx, dy]) => {
    dot(cx, 222, 52, "#fff")
    dot(cx + dx, 222 + dy, 25, "#000")
    dot(cx + dx + 9, 213 + dy, 7, "#fff")
  })
  paint(OWL_SHAPES.beak, YELLOW, 8)
  ctx.restore()
}

/** The last card as a picture, drawn by hand so that it looks the same on every phone. */
export const drawWrapped = async (title: string, rows: [label: string, value: string][], fontFamily: string) => {
  const font = (size: number, weight: number, style = "") => `${style} ${weight} ${size}px ${fontFamily}`
  await Promise.all([600, 900].map((weight) => document.fonts.load(font(40, weight))))

  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  const card = { x: 130, width: 820, height: 760 + rows.length * 92 - 60 }
  const top = (HEIGHT - card.height) / 2
  ctx.translate(WIDTH / 2, HEIGHT / 2)
  ctx.rotate(-0.03)
  ctx.translate(-WIDTH / 2, -HEIGHT / 2)
  const box = (x: number, y: number, color: string) => {
    ctx.beginPath()
    ctx.roundRect(x, y, card.width, card.height, 72)
    ctx.fillStyle = color
    ctx.fill()
  }
  box(card.x + 26, top + 26, "#000")
  box(card.x, top, "#fff")
  ctx.lineWidth = 12
  ctx.strokeStyle = "#000"
  ctx.stroke()

  drawOwl(ctx, WIDTH / 2, top + 210, 0.68)

  const fit = (text: string, width: number) => {
    if (ctx.measureText(text).width <= width) return text
    while (text && ctx.measureText(`${text}…`).width > width) text = text.slice(0, -1)
    return `${text.trimEnd()}…`
  }
  const inner = card.width - 120
  ctx.fillStyle = "#000"
  ctx.textAlign = "center"
  const name = title.toUpperCase()
  // The most even way to put it on two lines, for when one would make it tiny.
  const words = name.split(/\s+/)
  const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])
  const width = (text: string) => ctx.measureText(text).width
  let size = 168
  do ctx.font = font(size -= 8, 900, "italic")
  while (size > 88 && width(name) > inner)
  const best = halves.sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)))[0]
  if (width(name) <= inner || !best) {
    while (size > 64 && width(name) > inner) ctx.font = font(size -= 4, 900, "italic")
    ctx.fillText(fit(name, inner), WIDTH / 2, top + 520)
  } else {
    while (size > 52 && Math.max(...best.map(width)) > inner) ctx.font = font(size -= 4, 900, "italic")
    best.forEach((line, i) => ctx.fillText(fit(line, inner), WIDTH / 2, top + 455 + i * size * 0.95))
  }

  let y = top + 575
  const left = card.x + 60
  const line = () => ctx.fillRect(left, y, inner, 5)
  rows.forEach(([label, value]) => {
    ctx.fillStyle = "#000"
    line()
    ctx.font = font(38, 600)
    ctx.textAlign = "left"
    ctx.fillStyle = "#666"
    ctx.fillText(label, left, y + 60)
    const labelWidth = ctx.measureText(label).width
    ctx.font = font(40, 900)
    ctx.textAlign = "right"
    ctx.fillStyle = "#000"
    ctx.fillText(fit(value, inner - labelWidth - 40), left + inner, y + 60)
    y += 92
  })
  line()
  ctx.font = font(44, 900, "italic")
  ctx.textAlign = "center"
  ctx.fillText("UNWISE", WIDTH / 2, y + 72)

  return new Promise<File>((resolve, reject) => canvas.toBlob(
    (blob) => (blob ? resolve(new File([blob], "unwise-wrapped.png", { type: "image/png" })) : reject(new Error("Could not make the picture."))),
    "image/png"
  ))
}
