// Keep in sync with the backend's currencies table.
export const CURRENCIES = [
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥" },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
  { code: "CNY", name: "Chinese Yuan", symbol: "¥" },
  { code: "THB", name: "Thai Baht", symbol: "฿" },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$" },
  { code: "VND", name: "Vietnamese Dong", symbol: "₫" },
  { code: "IDR", name: "Indonesian Rupiah", symbol: "Rp" },
  { code: "MYR", name: "Malaysian Ringgit", symbol: "RM" },
  { code: "PHP", name: "Philippine Peso", symbol: "₱" },
  { code: "KHR", name: "Cambodian Riel", symbol: "៛" },
  { code: "LAK", name: "Lao Kip", symbol: "₭" },
  { code: "MMK", name: "Myanmar Kyat", symbol: "K" },
  { code: "KRW", name: "South Korean Won", symbol: "₩" },
  { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$" },
  { code: "TWD", name: "New Taiwan Dollar", symbol: "NT$" },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$" },
  { code: "AED", name: "UAE Dirham", symbol: "AED " },
  { code: "CHF", name: "Swiss Franc", symbol: "CHF " },
  { code: "LKR", name: "Sri Lankan Rupee", symbol: "Rs " },
  { code: "NPR", name: "Nepalese Rupee", symbol: "NRs " },
]

/** Prices in these currencies are quoted in whole units. */
const WHOLE_UNIT = ["JPY", "KRW", "VND", "IDR", "KHR", "LAK", "MMK"]

export const DEFAULT_CURRENCY = "INR"

/** High enough for everyday amounts in rupiah or dong. */
export const MAX_AMOUNT = 1_000_000_000_000

export interface CurrencyAmount {
  currency: string
  amount: number
}

export interface Payment extends CurrencyAmount {
  from_user_id: string
  to_user_id: string
}

export interface Debt extends CurrencyAmount {
  from_user: { id: string; name: string }
  to_user: { id: string; name: string }
  /** Set on debts converted into one currency: the exact debts behind the estimate. */
  parts?: Payment[]
}

export const currencySymbol = (code: string) =>
  CURRENCIES.find((c) => c.code === code)?.symbol ?? `${code} `

/** Formats the size of an amount. Callers add their own + or - sign. */
export const formatMoney = (amount: number, code: string, decimals = 2) => {
  const value = Math.abs(Number(amount) || 0)
  // An uneven split can still leave a fraction, which has to stay visible.
  const digits = WHOLE_UNIT.includes(code) && Number.isInteger(value) ? 0 : decimals
  return currencySymbol(code) + value.toLocaleString(code === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** For receipt lines, where a discount is negative. */
export const formatSigned = (amount: number, code: string) => (amount < 0 ? "-" : "") + formatMoney(amount, code)

/** Adds amounts up per currency. There are no exchange rates, so ₹ and € never mix. */
export const sumByCurrency = (amounts: CurrencyAmount[]): CurrencyAmount[] => {
  const totals = new Map<string, number>()
  amounts.forEach(({ currency, amount }) => totals.set(currency, (totals.get(currency) ?? 0) + amount))
  return Array.from(totals, ([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
    .filter(({ amount }) => amount !== 0)
    .sort((a, b) => a.currency.localeCompare(b.currency))
}

/** What one person gets back (positive) or owes (negative), per currency. */
export const balancesFromDebts = (debts: Debt[], userId: string) =>
  sumByCurrency(debts.flatMap(({ from_user, to_user, currency, amount }) =>
    to_user.id === userId ? [{ currency, amount }] : from_user.id === userId ? [{ currency, amount: -amount }] : []
  ))

export const joinMoney = (amounts: CurrencyAmount[], emptyCurrency: string, decimals = 2) =>
  amounts.map(({ currency, amount }) => formatMoney(amount, currency, decimals)).join(" + ") ||
  formatMoney(0, emptyCurrency, decimals)
