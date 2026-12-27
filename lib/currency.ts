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
]

export const DEFAULT_CURRENCY = "INR"

export interface CurrencyAmount {
  currency: string
  amount: number
}

export const currencySymbol = (code: string) =>
  CURRENCIES.find((c) => c.code === code)?.symbol ?? `${code} `

/** Formats the size of an amount. Callers add their own + or - sign. */
export const formatMoney = (amount: number, code: string, decimals = 2) => {
  const value = Math.abs(Number(amount) || 0)
  // Yen has no minor unit, but an uneven split can still leave a fraction.
  const digits = code === "JPY" && Number.isInteger(value) ? 0 : decimals
  return currencySymbol(code) + value.toLocaleString(code === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** Adds amounts up per currency. There are no exchange rates, so ₹ and € never mix. */
export const sumByCurrency = (amounts: CurrencyAmount[]): CurrencyAmount[] => {
  const totals = new Map<string, number>()
  amounts.forEach(({ currency, amount }) => totals.set(currency, (totals.get(currency) ?? 0) + amount))
  return Array.from(totals, ([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
    .filter(({ amount }) => amount !== 0)
    .sort((a, b) => a.currency.localeCompare(b.currency))
}
