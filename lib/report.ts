import { format, parseISO } from "date-fns"
import type { Expense, GroupDetails } from "@/hooks/use-groups"
import { standIn } from "@/lib/couples"
import { formatMoney } from "@/lib/currency"
import { pdfOf } from "@/lib/pdf"
import { drawOwl } from "@/lib/wrapped-image"

interface Person {
  id: string
  name: string
  paid: number
  share: number
  /** Payments made, less payments received. */
  settled: number
  balance: number
}

export interface Report {
  title: string
  dates: string
  /** All amounts are in cents, so that adding them up is exact. */
  currencies: { code: string; total: number; people: Person[]; debts: { from: string; to: string; amount: number }[] }[]
  bills: { date: string; name: string; paidBy: string; shares: string; amount: string }[]
  payments: { date: string; name: string; amount: string }[]
}

const cents = (amount: number) => Math.round(amount * 100)

/** Keeps an amount on the same line as its name. */
const NBSP = "\u00a0"
const sharesOf = (e: Expense, nameOf: (id: string) => string) => {
  const shares = e.splits.filter((s) => s.amount !== 0)
  const isSame = shares.length > 1 && shares.every((s) => cents(s.amount) === cents(shares[0].amount))
  if (isSame) return `${formatMoney(shares[0].amount, e.currency)} each for ${shares.map((s) => nameOf(s.userId)).join(", ")}`
  return shares.map((s) => `${nameOf(s.userId)}${NBSP}${formatMoney(s.amount, e.currency)}`).join(", ")
}

/** Everything that the report says. Fails when it would not agree with the balances in the app. */
export const reportOf = (group: GroupDetails, expenses: Expense[]): Report => {
  const bills = expenses.filter((e) => e.type === "expense")
  const payments = expenses.filter((e) => e.type === "repayment")
  const names = new Map(group.members.map((m) => [m.id, m.name]))
  const nameOf = (id: string) => names.get(id) ?? "Someone who left"

  const currencies = [...new Set(expenses.map((e) => e.currency))].sort().map((code) => {
    const people = new Map<string, Person>()
    const person = (id: string) => {
      if (!people.has(id)) people.set(id, { id, name: nameOf(id), paid: 0, share: 0, settled: 0, balance: 0 })
      return people.get(id)!
    }
    bills.filter((e) => e.currency === code).forEach((e) => {
      e.payers.forEach((p) => { person(p.userId).paid += cents(p.amount) })
      e.splits.forEach((s) => { person(s.userId).share += cents(s.amount) })
    })
    payments.filter((e) => e.currency === code).forEach((e) => {
      e.payers.forEach((p) => { person(p.userId).settled += cents(p.amount) })
      e.splits.forEach((s) => { person(s.userId).settled -= cents(s.amount) })
    })
    people.forEach((p) => { p.balance = p.paid - p.share + p.settled })

    const debts = group.debts.filter((d) => d.currency === code)
    // A couple settles together, so there the two balances count as one.
    const left = new Map<string, number>()
    const change = (id: string, amount: number) => left.set(standIn(group.couples, id), (left.get(standIn(group.couples, id)) ?? 0) + amount)
    people.forEach((p) => change(p.id, p.balance))
    debts.forEach((d) => {
      change(d.from_user.id, cents(d.amount))
      change(d.to_user.id, -cents(d.amount))
    })
    if ([...left.values()].some((amount) => amount !== 0)) throw new Error("These numbers don't match the balances yet. Refresh the group and try again.")
    return {
      code,
      total: bills.filter((e) => e.currency === code).reduce((sum, e) => sum + cents(e.amount), 0),
      people: [...people.values()].filter((p) => p.paid || p.share || p.settled).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name)),
      debts: debts.map((d) => ({ from: d.from_user.name, to: d.to_user.name, amount: cents(d.amount) })),
    }
  })

  const byDate = (list: Expense[]) => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
  const day = (date: string) => format(parseISO(date.slice(0, 10)), "d MMM yyyy")
  const dates = byDate(bills).map((e) => e.date)
  return {
    title: group.name,
    dates: dates.length === 0 ? "" : dates[0].slice(0, 10) === dates.at(-1)!.slice(0, 10) ? day(dates[0]) : `${day(dates[0])} to ${day(dates.at(-1)!)}`,
    currencies,
    bills: byDate(bills).map((e) => ({
      date: day(e.date),
      name: e.description,
      paidBy: e.payers.length > 1 ? e.payers.map((p) => `${nameOf(p.userId)} ${formatMoney(p.amount, e.currency)}`).join(", ") : nameOf(e.payers[0]?.userId ?? e.paidBy.id),
      shares: sharesOf(e, nameOf),
      amount: formatMoney(e.amount, e.currency),
    })),
    payments: byDate(payments).map((e) => ({ date: day(e.date), name: `${nameOf(e.payers[0]?.userId ?? e.paidBy.id)} paid ${nameOf(e.splits[0]?.userId ?? "")}`, amount: formatMoney(e.amount, e.currency) })),
  }
}

const WIDTH = 1240
const HEIGHT = 1754
const MARGIN = 90
const RIGHT = WIDTH - MARGIN
const GREY = "#666"

/** Draws the report on A4 pages. */
export const drawReport = async (report: Report, fontFamily: string) => {
  const font = (size: number, weight: number) => `${weight} ${size}px ${fontFamily}`
  await Promise.all([400, 600, 900].map((weight) => document.fonts.load(font(24, weight))))
  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext("2d")!
  const pages: { image: Blob; width: number; height: number }[] = []
  let y = 0

  const begin = () => {
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    y = MARGIN
  }
  const finish = async () => {
    text(String(pages.length + 1), RIGHT, HEIGHT - 50, { size: 20, color: GREY, align: "right" })
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9))
    if (!image) throw new Error("Could not make the report.")
    pages.push({ image, width: WIDTH, height: HEIGHT })
  }
  /** Goes on to the next page when this much does not fit any more. */
  const need = async (height: number) => {
    if (y + height <= HEIGHT - 110) return
    await finish()
    begin()
  }
  const text = (value: string, x: number, at: number, { size = 24, weight = 400, color = "#000", align = "left" as CanvasTextAlign } = {}) => {
    ctx.font = font(size, weight)
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, at)
  }
  const fit = (value: string, width: number, size: number, weight: number) => {
    ctx.font = font(size, weight)
    if (ctx.measureText(value).width <= width) return value
    let short = [...value]
    while (short.length > 1 && ctx.measureText(short.join("") + "…").width > width) short = short.slice(0, -1)
    return short.join("").trimEnd() + "…"
  }
  /** An amount is never cut short. It gets smaller instead. */
  const amount = (value: string, x: number, width: number, size: number, weight: number) => {
    ctx.font = font(size, weight)
    text(value, x, y, { size: Math.min(size, (size * width) / ctx.measureText(value).width), weight, align: "right" })
  }
  const wrap = (value: string, width: number, size: number, weight: number) => {
    ctx.font = font(size, weight)
    const lines = [""]
    value.split(" ").forEach((word) => {
      const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
      if (ctx.measureText(longer).width <= width || !lines.at(-1)) lines[lines.length - 1] = longer
      else lines.push(word)
    })
    return lines.map((line) => fit(line, width, size, weight))
  }
  const rule = (thickness = 2, color = "#000") => {
    ctx.fillStyle = color
    ctx.fillRect(MARGIN, y, RIGHT - MARGIN, thickness)
  }
  const heading = async (value: string) => {
    await need(150)
    y += 62
    text(value, MARGIN, y, { size: 34, weight: 900 })
    y += 20
  }

  begin()
  drawOwl(ctx, MARGIN + 36, y + 34, 0.2)
  text(fit(report.title, RIGHT - MARGIN - 110, 48, 900), MARGIN + 100, y + 32, { size: 48, weight: 900 })
  text([report.dates, `${report.bills.length} ${report.bills.length === 1 ? "bill" : "bills"}`].filter(Boolean).join(", "), MARGIN + 100, y + 72, { color: GREY, weight: 600 })
  y += 90

  const columns = { paid: 640, share: 815, settled: 990, balance: RIGHT }
  for (const { code, total, people, debts } of report.currencies) {
    const money = (amount: number) => formatMoney(amount / 100, code)
    const signed = (amount: number) => (amount < 0 ? "-" : "") + money(amount)
    await heading(`${money(total)} together`)
    y += 34
    ;([["Paid", columns.paid], ["Share", columns.share], ["Settled", columns.settled], ["Balance", columns.balance]] as const).forEach(([label, x]) => text(label, x, y, { size: 20, weight: 600, color: GREY, align: "right" }))
    y += 14
    for (const p of people) {
      await need(54)
      rule(1, "#ccc")
      y += 37
      text(fit(p.name, columns.paid - 190 - MARGIN, 24, 600), MARGIN, y, { weight: 600 })
      ;([[money(p.paid), columns.paid], [money(p.share), columns.share], [signed(p.settled), columns.settled]] as const).forEach(([value, x]) => amount(value, x, 165, 21, 400))
      amount(p.balance > 0 ? `+${money(p.balance)}` : signed(p.balance), columns.balance, 146, 22, 900)
      y += 17
    }
    rule()
    y += 14
    if (debts.length === 0) {
      await need(50)
      y += 34
      text("Everyone is settled up", MARGIN, y, { weight: 600 })
    }
    for (const debt of debts) {
      await need(50)
      y += 38
      text(fit(`${debt.from} pays ${debt.to}`, 760, 24, 600), MARGIN, y, { weight: 600 })
      amount(money(debt.amount), RIGHT, 280, 24, 900)
    }
  }

  const list = async (title: string, rows: { date: string; name: string; amount: string; lines: string[] }[]) => {
    if (rows.length === 0) return
    await heading(title)
    y += 8
    for (const row of rows) {
      const lines = row.lines.flatMap((line) => wrap(line, 760, 20, 400))
      await need(58 + Math.min(lines.length, 4) * 28)
      rule(1, "#ccc")
      y += 38
      text(row.date, MARGIN, y, { size: 21, color: GREY })
      text(fit(row.name, 590, 24, 600), MARGIN + 170, y, { weight: 600 })
      amount(row.amount, RIGHT, 280, 24, 900)
      for (const line of lines) {
        await need(28)
        y += 28
        text(line, MARGIN + 170, y, { size: 20, color: GREY })
      }
      y += 18
    }
  }
  await list("Bills", report.bills.map((b) => ({ ...b, lines: [`Paid by ${b.paidBy}`, b.shares] })))
  await list("Payments", report.payments.map((p) => ({ ...p, lines: [] })))
  await finish()
  return pdfOf(pages)
}
