import type { Category } from "./trends"
import type { Wrapped } from "@/hooks/use-wrapped"
import type { Memories } from "@/hooks/use-memories"
import type { BudgetPlan } from "./budget"
import { balancesFromDebts, Debt, formatMoney, sumByCurrency } from "./currency"

// ---------------------------------------------------------------------------
// Fixture dataset — two groups, three friends, consistent balances.
// ---------------------------------------------------------------------------

const ME = { id: "demo-user", name: "Demo User", email: "demo@unwise.app" }
const MAYA = { id: "u-maya", name: "Maya Chen", email: "maya@example.com" }
const ARJUN = { id: "u-arjun", name: "Arjun Patel", email: "arjun@example.com" }
const SOFIA = { id: "u-sofia", name: "Sofia Reyes", email: "sofia@example.com" }

const now = Date.now()
const daysAgo = (d: number, h = 12) =>
  new Date(now - d * 86400000 - h * 3600000).toISOString()

let txCounter = 0
const txId = () => `demo-tx-${++txCounter}`

interface DemoTx {
  id: string
  description: string
  total_amount: number
  currency: string
  paid_by_user: { id: string; name: string; email: string }
  date: string
  date_iso: string
  time: string
  type: string
  user_share: number
  user_net_amount: number
  user_is_owed: boolean
  user_is_lent: boolean
  user_is_payer: boolean
  user_is_recipient: boolean
  explanation?: string
  splits: Array<{ user_id: string; user_name: string; amount: number }>
  payers: Array<{ user_id: string; user_name: string; amount_paid: number }>
  created_at: string
  group_id: string
  category?: string
  tax?: number
  service_charge?: number
}

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })

function makeTx(opts: {
  description: string
  amount: number
  paidBy: typeof ME
  splitWith: (typeof ME)[]
  when: string
  groupId: string
  type?: string
  category?: string
  explanation?: string
  currency?: string
}): DemoTx {
  const share = Math.round((opts.amount / opts.splitWith.length) * 100) / 100
  const isPayer = opts.paidBy.id === ME.id
  const iAmIn = opts.splitWith.some((u) => u.id === ME.id)
  const net = isPayer ? opts.amount - (iAmIn ? share : 0) : iAmIn ? -share : 0
  return {
    id: txId(),
    description: opts.description,
    total_amount: opts.amount,
    currency: opts.currency || "GBP",
    paid_by_user: { id: opts.paidBy.id, name: opts.paidBy.name, email: opts.paidBy.email },
    // ISO yyyy-MM-dd — components use this for grouping keys and parseISO.
    date: opts.when.slice(0, 10),
    date_iso: opts.when,
    time: fmtTime(opts.when),
    type: opts.type || "EXPENSE",
    user_share: iAmIn ? share : 0,
    user_net_amount: net,
    user_is_owed: net > 0,
    user_is_lent: net > 0,
    user_is_payer: isPayer,
    user_is_recipient: false,
    explanation: opts.explanation,
    splits: opts.splitWith.map((u) => ({ user_id: u.id, user_name: u.name, amount: share })),
    payers: [{ user_id: opts.paidBy.id, user_name: opts.paidBy.name, amount_paid: opts.amount }],
    created_at: opts.when,
    group_id: opts.groupId,
    category: opts.category,
  }
}

const flatTxs: DemoTx[] = [
  makeTx({
    description: "Weekly groceries — Tesco",
    amount: 86.4,
    paidBy: ME,
    splitWith: [ME, MAYA, ARJUN],
    when: daysAgo(1, 3),
    groupId: "g-flat",
    category: "Groceries",
    explanation:
      "You paid £86.40 and split it equally three ways. Maya and Arjun each owe you £28.80 for their shares.",
  }),
  makeTx({
    description: "Electricity bill — October",
    amount: 54.0,
    paidBy: ARJUN,
    splitWith: [ME, MAYA, ARJUN],
    when: daysAgo(3),
    groupId: "g-flat",
    category: "Utilities",
  }),
  makeTx({
    description: "Friday takeaway",
    amount: 45.9,
    paidBy: MAYA,
    splitWith: [ME, MAYA, ARJUN],
    when: daysAgo(5, 20),
    groupId: "g-flat",
    category: "Food & Drink",
  }),
  {
    ...makeTx({
      description: "Arjun settled up",
      amount: 20.0,
      paidBy: ARJUN,
      splitWith: [ME],
      when: daysAgo(7),
      groupId: "g-flat",
      type: "PAYMENT",
    }),
    user_is_recipient: true,
  },
]

const tripTxs: DemoTx[] = [
  makeTx({
    description: "Taxi to Heathrow",
    amount: 36,
    paidBy: ME,
    splitWith: [ME, MAYA, SOFIA],
    when: daysAgo(12, 18),
    groupId: "g-trip",
    category: "Travel",
  }),
  makeTx({
    description: "Flights — LIS return",
    amount: 270.0,
    paidBy: SOFIA,
    splitWith: [ME, MAYA, SOFIA],
    when: daysAgo(12),
    groupId: "g-trip",
    currency: "EUR",
    category: "Travel",
  }),
  makeTx({
    description: "Dinner at Time Out Market",
    amount: 96.75,
    paidBy: ME,
    splitWith: [ME, MAYA, SOFIA],
    when: daysAgo(10, 21),
    groupId: "g-trip",
    currency: "EUR",
    category: "Food & Drink",
    explanation:
      "You covered dinner (€96.75) for the three of you. Maya and Sofia each owe you €32.25.",
  }),
  makeTx({
    description: "Tram tickets + museums",
    amount: 58.5,
    paidBy: MAYA,
    splitWith: [ME, MAYA, SOFIA],
    when: daysAgo(9, 15),
    groupId: "g-trip",
    currency: "EUR",
    category: "Entertainment",
  }),
]

type DemoPerson = typeof ME & { is_placeholder?: boolean }
interface DemoGroup {
  id: string
  name: string
  type?: string
  default_currency: string
  members: DemoPerson[]
  readonly debts: Debt[]
  transactions: DemoTx[]
}

const people: DemoPerson[] = [ME, MAYA, ARJUN, SOFIA]
const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone"

const addGuest = (name: string) => {
  const guest = { id: `u-${crypto.randomUUID()}`, name, email: "", is_placeholder: true }
  people.push(guest)
  return guest
}

const NEEDS_ACCOUNT = "This needs an account."

/** Puts the amounts of the form into a bill of the demo. */
const fill = (tx: DemoTx, body: { description?: string; total_amount: number; currency?: string; date?: string; type?: string; splits: { user_id: string; amount: number }[]; payers: { user_id: string; amount_paid: number }[] }) => {
  const paid = body.payers.find((p) => p.user_id === ME.id)?.amount_paid ?? 0
  const share = body.splits.find((p) => p.user_id === ME.id)?.amount ?? 0
  const net = Math.round((paid - share) * 100) / 100
  Object.assign(tx, {
    description: body.description ?? tx.description, total_amount: body.total_amount, currency: body.currency ?? tx.currency,
    ...(body.date && { date: body.date.slice(0, 10), date_iso: body.date }),
    splits: body.splits.map((p) => ({ ...p, user_name: nameOf(p.user_id) })),
    payers: body.payers.map((p) => ({ ...p, user_name: nameOf(p.user_id) })),
    paid_by_user: { id: body.payers[0].user_id, name: nameOf(body.payers[0].user_id), email: "" },
    user_share: share, user_net_amount: net, user_is_owed: net > 0, user_is_lent: net > 0, user_is_payer: paid > 0,
    user_is_recipient: tx.type === "PAYMENT" && share > 0,
  })
  return tx
}

const store: { groups: DemoGroup[] } = {
  groups: [
    {
      id: "g-flat",
      name: "Flat 4B",
      default_currency: "GBP",
      members: [ME, MAYA, ARJUN],
      get debts() { return demoDebts(this.transactions) },
      transactions: flatTxs,
    },
    {
      id: "g-trip",
      name: "Lisbon Trip",
      default_currency: "EUR",
      members: [ME, SOFIA, MAYA],
      get debts() { return demoDebts(this.transactions) },
      transactions: tripTxs,
    },
  ],
}

/** Worked out from the bills, so that every screen agrees. */
function demoDebts(transactions: DemoTx[]): Debt[] {
  return [...new Set(transactions.map((t) => t.currency))].flatMap((currency) => {
    const cents = new Map<string, number>()
    const change = (id: string, amount: number) => cents.set(id, (cents.get(id) ?? 0) + Math.round(amount * 100))
    transactions.filter((t) => t.currency === currency).forEach((t) => {
      t.payers.forEach((p) => change(p.user_id, p.amount_paid))
      t.splits.forEach((s) => change(s.user_id, -s.amount))
    })
    const debts: Debt[] = []
    for (;;) {
      const sorted = [...cents].sort((a, b) => a[1] - b[1])
      const [from, owes] = sorted[0] ?? ["", 0]
      const [to, gets] = sorted.at(-1) ?? ["", 0]
      const amount = Math.min(-owes, gets)
      if (amount <= 0) return debts
      cents.set(from, owes + amount)
      cents.set(to, gets - amount)
      debts.push({ from_user: { id: from, name: nameOf(from) }, to_user: { id: to, name: nameOf(to) }, amount: amount / 100, currency })
    }
  })
}

// Fixed rates, so the demo needs no network.
const DEMO_RATES: Record<string, number> = { EUR: 1, GBP: 0.87, USD: 1.07, INR: 99 }

const simplifyDebts = (debts: Debt[], target: string): Debt[] => {
  const pairs = new Map<string, Debt[]>()
  debts.forEach((d) => {
    const key = [d.from_user.id, d.to_user.id].sort().join()
    pairs.set(key, [...(pairs.get(key) ?? []), d])
  })
  return Array.from(pairs.values(), (pair) => {
    const { from_user, to_user } = pair[0]
    const total = pair.reduce((sum, d) =>
      sum + (d.from_user.id === from_user.id ? 1 : -1) * d.amount / DEMO_RATES[d.currency] * DEMO_RATES[target], 0)
    return {
      from_user: total < 0 ? to_user : from_user,
      to_user: total < 0 ? from_user : to_user,
      amount: Math.round(Math.abs(total) * 100) / 100,
      currency: target,
      parts: pair.map((d) => ({ from_user_id: d.from_user.id, to_user_id: d.to_user.id, amount: d.amount, currency: d.currency })),
    }
  })
}

const DEMO_TEA: Record<string, { roast: string; awards: Array<{ key: string; title: string; stat: string; user_ids: string[] }> }> = {
  "g-flat": {
    roast: "Three people, one electricity bill, and somehow this needed an app. Maya ordered the Friday takeaway and suddenly remembered how splitting works.",
    awards: [
      { key: "biggest", title: "Main character bill", stat: "Weekly groceries — Tesco, £86.40", user_ids: [ME.id] },
    ],
  },
  "g-trip": {
    roast: "Sofia booked the flights and has mentioned it ever since. Maya paid for trams and museums, the two things nobody will remember.",
    awards: [
      { key: "bank", title: "The Bank of Demo", stat: "Paid for 2 of 4 bills", user_ids: [ME.id] },
      { key: "biggest", title: "Main character bill", stat: "Flights — LIS return, €270.00", user_ids: [SOFIA.id] },
    ],
  },
}

const demoMemories: Memories = {}

const demoBudgets: Record<string, BudgetPlan> = {}

const demoCategories: Record<string, Category> = {}
const DEMO_WORDS: [RegExp, Category][] = [[/rent|electric|wifi|internet|clean/i, "home"], [/grocer/i, "groceries"], [/taxi|flight|tram|uber|train/i, "travel"], [/airbnb|hotel|villa/i, "stay"], [/dinner|lunch|brunch|coffee|pizza/i, "food"], [/museum|ticket/i, "fun"]]
const demoCategory = (id: string, name: string) => demoCategories[id] ?? DEMO_WORDS.find(([words]) => words.test(name))?.[1] ?? "other"

const DEMO_WRAPPED: Record<string, Wrapped> = {
  "g-trip": {
    offer: "ready",
    offer_key: "demo",
    group_type: "TRIP",
    bills: 4,
    from: daysAgo(12).slice(0, 10),
    to: daysAgo(9).slice(0, 10),
    currency: "EUR",
    is_estimate: true,
    total: 466.63,
    people: 3,
    days: [
      { date: daysAgo(12).slice(0, 10), amount: 311.38 },
      { date: daysAgo(10).slice(0, 10), amount: 96.75 },
      { date: daysAgo(9).slice(0, 10), amount: 58.5 },
    ],
    worst_day: daysAgo(12).slice(0, 10),
    payers: [{ user_id: ME.id, bills: 2 }, { user_id: SOFIA.id, bills: 1 }, { user_id: MAYA.id, bills: 1 }],
    top_payer: ME.id,
    biggest: {
      description: "Flights — LIS return",
      date: daysAgo(12).slice(0, 10),
      amount: 270,
      currency: "EUR",
      lines: [ME, MAYA, SOFIA].map(({ id }) => ({ user_id: id, amount: 90 })),
    },
  },
}

const myBalances = () => store.groups.flatMap((g) => balancesFromDebts(g.debts, ME.id))

const allTxs = () => store.groups.flatMap((g) => g.transactions)

// ---------------------------------------------------------------------------
// Request resolver
// ---------------------------------------------------------------------------

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

/** Normalize any authFetch/apiRequest url to a bare path like /groups/g-flat */
function normalize(url: string): string {
  let path = url
  if (path.startsWith("http")) {
    try {
      path = new URL(path).pathname
    } catch {
      /* keep as-is */
    }
  }
  if (path.startsWith("/api/")) path = path.slice(4)
  if (!path.startsWith("/")) path = `/${path}`
  return path.split("?")[0]
}

export async function resolveDemoRequest(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  // Small artificial latency so loading states render naturally.
  await new Promise((r) => setTimeout(r, 220))

  const path = normalize(url)
  const method = (options.method || "GET").toUpperCase()

  if (path === "/groups" && method === "GET") {
    return json(
      store.groups.map(({ transactions: _t, debts: _d, ...g }) => g)
    )
  }

  if (path === "/groups" && method === "POST") {
    const body = JSON.parse(String(options.body))
    if (body.member_emails?.length) return json({ error: "Inviting someone by email needs an account. A name works here." }, 400)
    const group: DemoGroup = {
      id: `g-${crypto.randomUUID()}`, name: body.name, type: body.type, default_currency: body.currency,
      members: [ME, ...(body.guests ?? []).map(addGuest)], get debts() { return demoDebts(this.transactions) }, transactions: [],
    }
    store.groups.unshift(group)
    return json({ id: group.id, name: group.name }, 201)
  }

  if (path === "/dashboard") {
    return json({
      user: { id: ME.id, name: ME.name },
      metrics: {
        total_balances: sumByCurrency(myBalances()),
        balances_owe: sumByCurrency(myBalances().filter((b) => b.amount < 0)),
        balances_owed: sumByCurrency(myBalances().filter((b) => b.amount > 0)),
      },
      groups: store.groups.map((g) => ({
        id: g.id,
        name: g.name,
        currency: g.default_currency,
        balances: balancesFromDebts(g.debts, ME.id),
        last_activity_at: g.transactions[0]?.date_iso || daysAgo(1),
      })),
      recent_activity: allTxs()
        .sort((a, b) => (a.date_iso < b.date_iso ? 1 : -1))
        .slice(0, 5)
        .map((tx) => ({
          id: tx.id,
          description: tx.description,
          amount: tx.total_amount,
          currency: tx.currency,
          type: tx.type === "PAYMENT" ? "PAYMENT" : "EXPENSE",
          action_text:
            tx.paid_by_user.id === ME.id
              ? `You paid ${formatMoney(tx.total_amount, tx.currency)}`
              : `${tx.paid_by_user.name} paid ${formatMoney(tx.total_amount, tx.currency)}`,
          created_at: tx.created_at,
          date: tx.date_iso.split("T")[0],
        })),
    })
  }

  const groupMatch = path.match(/^\/groups\/([^/]+)(?:\/(.+))?$/)
  if (groupMatch) {
    const group = store.groups.find((g) => g.id === groupMatch[1])
    if (!group) return json({ error: "Group not found" }, 404)
    const sub = groupMatch[2]

    if (!sub && method === "GET") {
      const { transactions: _t, debts: _d, ...g } = group
      return json(g)
    }
    if (!sub && method === "DELETE") {
      store.groups = store.groups.filter((g) => g !== group)
      return json({ success: true })
    }
    if (!sub) {
      const { name, type } = JSON.parse(String(options.body))
      Object.assign(group, { ...(name && { name }), ...(type && { type }) })
      return json({ success: true })
    }
    if (sub === "placeholders") {
      group.members.push(addGuest(JSON.parse(String(options.body)).name))
      return json({ success: true })
    }
    if (sub === "settle") {
      const { payments, payer_id, receiver_id, amount, currency } = JSON.parse(String(options.body))
      for (const p of payments ?? [{ from_user_id: payer_id, to_user_id: receiver_id, amount, currency }]) {
        const tx = makeTx({ description: `Payment from ${nameOf(p.from_user_id)} to ${nameOf(p.to_user_id)}`, amount: p.amount, paidBy: ME, splitWith: [ME], when: new Date().toISOString(), groupId: group.id, type: "PAYMENT", currency: p.currency })
        group.transactions.unshift(fill(tx, { total_amount: p.amount, splits: [{ user_id: p.to_user_id, amount: p.amount }], payers: [{ user_id: p.from_user_id, amount_paid: p.amount }] }))
      }
      return json({ success: true }, 201)
    }
    if (sub.startsWith("members/") && method === "DELETE") {
      const id = sub.slice("members/".length)
      if (group.debts.some((d) => d.from_user.id === id || d.to_user.id === id)) return json({ error: "Settle up first." }, 400)
      group.members = group.members.filter((m) => m.id !== id)
      if (id === ME.id) store.groups = store.groups.filter((g) => g !== group)
      return json({ success: true })
    }
    if (sub === "receipts") return json({})
    if (sub === "currency") {
      group.default_currency = JSON.parse(String(options.body)).currency
      return json({ success: true })
    }
    if (sub === "balances") {
      const target = new URL(url, "http://demo").searchParams.get("convert_to")
      if (target && !DEMO_RATES[target]) return json({ error: "The demo has no rate for this currency." }, 503)
      return json({ debts: target ? simplifyDebts(group.debts, target) : group.debts })
    }
    if (sub === "link") return json({ error: "The demo has no links to share." }, 400)
    if (sub === "tickets") return method === "GET" ? json([]) : json({ error: "Tickets need an account." }, 400)
    if (sub === "suggestions" || sub === "claims") return json([])
    if (sub?.startsWith("tab")) return method === "GET" ? json(null) : json({ error: "Live tabs need an account." }, 400)
    if (sub === "wrapped") return json(DEMO_WRAPPED[group.id] ?? { bills: group.transactions.length })
    if (sub === "recurring") return json([])
    if (sub === "couples") return json({ error: "Couples need an account." }, 400)
    if (sub === "memories") return json(demoMemories)
    if (sub === "categories") return json(Object.fromEntries(group.transactions.map((t) => [t.id, demoCategory(t.id, t.description)])))
    if (sub === "history") return json({ group_id: group.id, exists: true, events: [], names: {} })
    if (sub === "budget") {
      if (method === "PUT") demoBudgets[group.id] = JSON.parse(String(options.body))
      if (method === "DELETE") delete demoBudgets[group.id]
      const plan = demoBudgets[group.id]
      if (method !== "GET") return json({ success: true })
      if (!plan) return json(null)
      const days: Record<string, number> = {}
      group.transactions.forEach((t) => {
        const date = t.date.slice(0, 10)
        if (t.type === "PAYMENT" || date > plan.to || (!plan.counts_earlier && date < plan.from)) return
        days[date] = (days[date] ?? 0) + t.total_amount / DEMO_RATES[t.currency] * (DEMO_RATES[plan.currency] ?? 1)
      })
      return json({ ...plan, days, spent: Object.values(days).reduce((a, b) => a + b, 0), is_estimate: group.transactions.some((t) => t.currency !== plan.currency) })
    }
    if (sub === "awards") return json(DEMO_TEA[group.id]?.awards ?? [])
    if (sub === "roast") return DEMO_TEA[group.id] ? json({ roast: DEMO_TEA[group.id].roast }) : json({ error: "The owl only knows the two groups that came with the demo." }, 400)
    if (sub === "transactions") {
      return json([...group.transactions].sort((a, b) => (a.date_iso < b.date_iso ? 1 : -1)))
    }
    return method === "GET" ? json([]) : json({ error: NEEDS_ACCOUNT }, 400)
  }

  const categoryMatch = path.match(/^\/expenses\/([^/]+)\/category$/)
  if (categoryMatch) {
    demoCategories[categoryMatch[1]] = JSON.parse(String(options.body)).category
    return json({ success: true })
  }

  if (path === "/spending") {
    const bills = allTxs().filter((t) => t.type !== "PAYMENT")
    if (bills.some((t) => !DEMO_RATES[t.currency])) return json({ error: "The demo has no rate for this currency." }, 503)
    const inEuros = (amount: number, currency: string) => (amount / DEMO_RATES[currency]) * DEMO_RATES.EUR
    return json({
      currency: "EUR",
      is_estimate: bills.some((t) => t.currency !== "EUR"),
      bills: bills.map((t) => ({
        id: t.id, group_id: t.group_id, description: t.description, date: t.date.slice(0, 10), category: demoCategory(t.id, t.description), repeats: false,
        share: inEuros(t.splits.find((s) => s.user_id === ME.id)?.amount ?? 0, t.currency),
        paid: inEuros(t.payers.find((p) => p.user_id === ME.id)?.amount_paid ?? 0, t.currency),
        with: t.splits.map((s) => s.user_id).filter((id) => id !== ME.id),
      })),
      people: [...new Map(store.groups.flatMap((g) => g.members).filter((m) => m.id !== ME.id).map((m) => [m.id, { id: m.id, name: m.name }])).values()],
    })
  }

  if (path === "/expenses/explain" && method === "POST") {
    const tx = allTxs().find((t) => t.id === JSON.parse(String(options.body || "{}")).transaction_id)
    if (!tx) return json({ error: "Not found" }, 404)
    const payer = tx.paid_by_user.id === ME.id ? "You" : tx.paid_by_user.name
    return json({
      explanation: tx.explanation || `${payer} paid ${formatMoney(tx.total_amount, tx.currency)} for "${tx.description}". It was split between ${tx.splits.length} people, ${formatMoney(tx.splits[0]?.amount, tx.currency)} each.`,
      before: [],
      after: [],
    })
  }

  if (/^\/expenses\/[^/]+\/repeat$/.test(path)) return json({ error: "Repeating bills need an account." }, 400)

  const memoryMatch = path.match(/^\/expenses\/([^/]+)\/(memory|photos)/)
  if (memoryMatch) {
    if (memoryMatch[2] === "photos") return json({ error: "Photos need an account." }, 400)
    demoMemories[memoryMatch[1]] = { ...JSON.parse(String(options.body)), photos: [] }
    return json({ success: true })
  }

  const historyMatch = path.match(/^\/expenses\/([^/]+)\/history$/)
  if (historyMatch) {
    const tx = allTxs().find((t) => t.id === historyMatch[1])
    return tx ? json({ group_id: tx.group_id, exists: true, created_at: tx.created_at, events: [], names: {} }) : json({ error: "Not found" }, 404)
  }

  const expenseMatch = path.match(/^\/expenses\/([^/]+)$/)
  if (expenseMatch) {
    const tx = allTxs().find((t) => t.id === expenseMatch[1])
    if (method === "GET") {
      return tx ? json(tx) : json({ error: "Not found" }, 404)
    }
    if (method === "DELETE" && tx) {
      const group = store.groups.find((g) => g.id === tx.group_id)
      if (group) group.transactions = group.transactions.filter((t) => t.id !== tx.id)
      return json({ success: true })
    }
    if (method === "PUT" && tx) return json(fill(tx, JSON.parse(String(options.body))))
    return json({ error: NEEDS_ACCOUNT }, 400)
  }

  if (path === "/expenses" && method === "POST") {
    const body = JSON.parse(String(options.body))
    const group = store.groups.find((g) => g.id === body.group_id)
    if (!group) return json({ error: "Group not found" }, 404)
    const known = group.transactions.find((t) => t.id === body.id)
    if (known) return json(known)
    const tx = makeTx({ description: body.description, amount: body.total_amount, paidBy: ME, splitWith: [ME], when: new Date().toISOString(), groupId: group.id, currency: body.currency })
    group.transactions.unshift(fill({ ...tx, id: body.id ?? tx.id }, body))
    return json(group.transactions[0], 201)
  }

  if (path === "/friends" && method === "GET") {
    return json([MAYA, ARJUN, SOFIA].map((friend) => {
      const groups = store.groups.filter((g) => g.members.some((m) => m.id === friend.id))
      const group_balances = groups.flatMap((g) => {
        const shared = g.debts.filter((d) => [d.from_user.id, d.to_user.id].includes(friend.id))
        return balancesFromDebts(shared, ME.id).map((b) => ({ group_id: g.id, group_name: g.name, ...b }))
      })
      return {
        ...friend,
        balances: sumByCurrency(group_balances),
        groups: groups.map((g) => ({ id: g.id, name: g.name, avatar_url: null, currency: g.default_currency })),
        group_balances,
      }
    }))
  }

  if (path.startsWith("/friends/search")) {
    return json([])
  }

  if (path === "/user/me") {
    return json({ id: ME.id, name: ME.name, email: ME.email })
  }

  if (path === "/scan-receipt") {
    return json({
      items: [
        { name: "Flat white", price: 3.8 },
        { name: "Butter croissant", price: 2.9 },
        { name: "Fresh orange juice", price: 4.2 },
        { name: "Granola bowl", price: 7.5 },
      ],
      total: 18.4,
      subtotal: 18.4,
      tax: 0,
      cgst: 0,
      sgst: 0,
      service_charge: 0,
    })
  }

  // Never "success" for something that did not happen: the next page would not find it.
  return method === "GET" ? json([]) : json({ error: NEEDS_ACCOUNT }, 400)
}
