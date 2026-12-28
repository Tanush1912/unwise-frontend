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
  { code: "AFN", name: "Afghan Afghani", symbol: "AFN " },
  { code: "ALL", name: "Albanian Lek", symbol: "ALL " },
  { code: "DZD", name: "Algerian Dinar", symbol: "DZD " },
  { code: "AOA", name: "Angolan Kwanza", symbol: "AOA " },
  { code: "ARS", name: "Argentine Peso", symbol: "ARS " },
  { code: "AMD", name: "Armenian Dram", symbol: "֏" },
  { code: "AWG", name: "Aruban Florin", symbol: "AWG " },
  { code: "AZN", name: "Azerbaijani Manat", symbol: "₼" },
  { code: "BSD", name: "Bahamian Dollar", symbol: "BSD " },
  { code: "BDT", name: "Bangladeshi Taka", symbol: "৳" },
  { code: "BBD", name: "Barbadian Dollar", symbol: "BBD " },
  { code: "BYN", name: "Belarusian Ruble", symbol: "BYN " },
  { code: "BZD", name: "Belize Dollar", symbol: "BZD " },
  { code: "BMD", name: "Bermudan Dollar", symbol: "BMD " },
  { code: "BTN", name: "Bhutanese Ngultrum", symbol: "BTN " },
  { code: "BOB", name: "Bolivian Boliviano", symbol: "BOB " },
  { code: "BAM", name: "Bosnian Convertible Mark", symbol: "BAM " },
  { code: "BWP", name: "Botswana Pula", symbol: "BWP " },
  { code: "BRL", name: "Brazilian Real", symbol: "R$" },
  { code: "BND", name: "Brunei Dollar", symbol: "BND " },
  { code: "BIF", name: "Burundian Franc", symbol: "BIF " },
  { code: "CVE", name: "Cape Verdean Escudo", symbol: "CVE " },
  { code: "XCG", name: "Caribbean Guilder", symbol: "XCG " },
  { code: "KYD", name: "Cayman Islands Dollar", symbol: "KYD " },
  { code: "XAF", name: "Central African CFA Franc", symbol: "XAF " },
  { code: "XPF", name: "CFP Franc", symbol: "XPF " },
  { code: "CLP", name: "Chilean Peso", symbol: "CLP " },
  { code: "COP", name: "Colombian Peso", symbol: "COP " },
  { code: "KMF", name: "Comorian Franc", symbol: "KMF " },
  { code: "CDF", name: "Congolese Franc", symbol: "CDF " },
  { code: "CRC", name: "Costa Rican Colón", symbol: "₡" },
  { code: "CUP", name: "Cuban Peso", symbol: "CUP " },
  { code: "CZK", name: "Czech Koruna", symbol: "Kč" },
  { code: "DKK", name: "Danish Krone", symbol: "DKK " },
  { code: "DJF", name: "Djiboutian Franc", symbol: "DJF " },
  { code: "DOP", name: "Dominican Peso", symbol: "DOP " },
  { code: "XCD", name: "East Caribbean Dollar", symbol: "XCD " },
  { code: "EGP", name: "Egyptian Pound", symbol: "EGP " },
  { code: "ERN", name: "Eritrean Nakfa", symbol: "ERN " },
  { code: "ETB", name: "Ethiopian Birr", symbol: "ETB " },
  { code: "FKP", name: "Falkland Islands Pound", symbol: "FKP " },
  { code: "FJD", name: "Fijian Dollar", symbol: "FJD " },
  { code: "GMD", name: "Gambian Dalasi", symbol: "GMD " },
  { code: "GEL", name: "Georgian Lari", symbol: "₾" },
  { code: "GHS", name: "Ghanaian Cedi", symbol: "GH₵" },
  { code: "GIP", name: "Gibraltar Pound", symbol: "GIP " },
  { code: "GTQ", name: "Guatemalan Quetzal", symbol: "GTQ " },
  { code: "GNF", name: "Guinean Franc", symbol: "GNF " },
  { code: "GYD", name: "Guyanese Dollar", symbol: "GYD " },
  { code: "HTG", name: "Haitian Gourde", symbol: "HTG " },
  { code: "HNL", name: "Honduran Lempira", symbol: "HNL " },
  { code: "HUF", name: "Hungarian Forint", symbol: "Ft" },
  { code: "ISK", name: "Icelandic Króna", symbol: "ISK " },
  { code: "IRR", name: "Iranian Rial", symbol: "IRR " },
  { code: "IQD", name: "Iraqi Dinar", symbol: "IQD " },
  { code: "ILS", name: "Israeli Shekel", symbol: "₪" },
  { code: "JMD", name: "Jamaican Dollar", symbol: "JMD " },
  { code: "KZT", name: "Kazakhstani Tenge", symbol: "₸" },
  { code: "KES", name: "Kenyan Shilling", symbol: "KES " },
  { code: "KGS", name: "Kyrgyz Som", symbol: "KGS " },
  { code: "LBP", name: "Lebanese Pound", symbol: "LBP " },
  { code: "LSL", name: "Lesotho Loti", symbol: "LSL " },
  { code: "LRD", name: "Liberian Dollar", symbol: "LRD " },
  { code: "MOP", name: "Macanese Pataca", symbol: "MOP " },
  { code: "MKD", name: "Macedonian Denar", symbol: "MKD " },
  { code: "MGA", name: "Malagasy Ariary", symbol: "MGA " },
  { code: "MWK", name: "Malawian Kwacha", symbol: "MWK " },
  { code: "MVR", name: "Maldivian Rufiyaa", symbol: "MVR " },
  { code: "MRU", name: "Mauritanian Ouguiya", symbol: "MRU " },
  { code: "MUR", name: "Mauritian Rupee", symbol: "MUR " },
  { code: "MXN", name: "Mexican Peso", symbol: "MX$" },
  { code: "MDL", name: "Moldovan Leu", symbol: "MDL " },
  { code: "MNT", name: "Mongolian Tugrik", symbol: "₮" },
  { code: "MAD", name: "Moroccan Dirham", symbol: "MAD " },
  { code: "MZN", name: "Mozambican Metical", symbol: "MZN " },
  { code: "NAD", name: "Namibian Dollar", symbol: "NAD " },
  { code: "NIO", name: "Nicaraguan Córdoba", symbol: "NIO " },
  { code: "NGN", name: "Nigerian Naira", symbol: "₦" },
  { code: "NOK", name: "Norwegian Krone", symbol: "NOK " },
  { code: "PKR", name: "Pakistani Rupee", symbol: "PKR " },
  { code: "PAB", name: "Panamanian Balboa", symbol: "PAB " },
  { code: "PGK", name: "Papua New Guinean Kina", symbol: "PGK " },
  { code: "PYG", name: "Paraguayan Guarani", symbol: "₲" },
  { code: "PEN", name: "Peruvian Sol", symbol: "PEN " },
  { code: "PLN", name: "Polish Zloty", symbol: "zł" },
  { code: "QAR", name: "Qatari Riyal", symbol: "QAR " },
  { code: "RON", name: "Romanian Leu", symbol: "RON " },
  { code: "RUB", name: "Russian Ruble", symbol: "₽" },
  { code: "RWF", name: "Rwandan Franc", symbol: "RWF " },
  { code: "WST", name: "Samoan Tala", symbol: "WST " },
  { code: "STN", name: "São Tomé Dobra", symbol: "STN " },
  { code: "SAR", name: "Saudi Riyal", symbol: "SAR " },
  { code: "RSD", name: "Serbian Dinar", symbol: "RSD " },
  { code: "SCR", name: "Seychellois Rupee", symbol: "SCR " },
  { code: "SLE", name: "Sierra Leonean Leone", symbol: "SLE " },
  { code: "SBD", name: "Solomon Islands Dollar", symbol: "SBD " },
  { code: "SOS", name: "Somali Shilling", symbol: "SOS " },
  { code: "ZAR", name: "South African Rand", symbol: "R" },
  { code: "SSP", name: "South Sudanese Pound", symbol: "SSP " },
  { code: "SHP", name: "St. Helena Pound", symbol: "SHP " },
  { code: "SDG", name: "Sudanese Pound", symbol: "SDG " },
  { code: "SRD", name: "Surinamese Dollar", symbol: "SRD " },
  { code: "SZL", name: "Swazi Lilangeni", symbol: "SZL " },
  { code: "SEK", name: "Swedish Krona", symbol: "SEK " },
  { code: "SYP", name: "Syrian Pound", symbol: "SYP " },
  { code: "TJS", name: "Tajikistani Somoni", symbol: "TJS " },
  { code: "TZS", name: "Tanzanian Shilling", symbol: "TZS " },
  { code: "TOP", name: "Tongan Paʻanga", symbol: "TOP " },
  { code: "TTD", name: "Trinidad and Tobago Dollar", symbol: "TTD " },
  { code: "TRY", name: "Turkish Lira", symbol: "₺" },
  { code: "TMT", name: "Turkmenistani Manat", symbol: "TMT " },
  { code: "UGX", name: "Ugandan Shilling", symbol: "UGX " },
  { code: "UAH", name: "Ukrainian Hryvnia", symbol: "₴" },
  { code: "UYU", name: "Uruguayan Peso", symbol: "UYU " },
  { code: "UZS", name: "Uzbekistani Som", symbol: "UZS " },
  { code: "VUV", name: "Vanuatu Vatu", symbol: "VUV " },
  { code: "VES", name: "Venezuelan Bolívar", symbol: "VES " },
  { code: "XOF", name: "West African CFA Franc", symbol: "XOF " },
  { code: "YER", name: "Yemeni Rial", symbol: "YER " },
  { code: "ZMW", name: "Zambian Kwacha", symbol: "ZMW " },
  { code: "ZWG", name: "Zimbabwean Gold", symbol: "ZWG " },
]

/** Prices in these currencies are quoted in whole units. */
export const WHOLE_UNIT = [
  "JPY", "KRW", "VND", "IDR", "KHR", "LAK", "MMK",
  "AFN", "ALL", "BIF", "XAF", "XPF", "CLP", "COP", "KMF", "DJF", "GNF", "HUF", "ISK", "IRR", "IQD", "LBP", "MGA", "PKR", "PYG", "RWF", "SOS", "SYP", "UGX", "VUV", "XOF", "YER",
]

/** The smallest amount that people can hand over. Nobody can pay 0.33 yen. */
export const smallestUnit = (total: number, code: string) => (WHOLE_UNIT.includes(code) && Number.isInteger(total) ? 1 : 0.01)

/** These have nothing smaller at all. A card can still be charged 100.50 forint. Keep in sync with the server's currency.go. */
const NO_SMALLER_UNIT = ["BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"]

/** Whether this has a fraction that nobody can pay, like 100.50 yen. */
export const hasFraction = (amount: number, code: string) => NO_SMALLER_UNIT.includes(code) && !Number.isInteger(amount)

/**
 * The text of an amount after someone typed. It stays what they typed: without its point, 100.50 would become
 * 10050. Only a digit after the cents is not taken, and what cannot be paid is refused when it is saved.
 */
export const typedMoney = (text: string, before: string, digits = 2) => {
  // "12,5" is how half of Europe writes it, and "1,234" is a thousand.
  const cleaned = (text.includes(".") ? text : text.replace(/,(\d{0,2})$/, ".$1")).replace(/[^\d.\-e]/gi, "")
  const tooLong = new RegExp(`\\.\\d{${digits + 1}}`)
  // Taking digits away always works, also from an amount that had too many from the start.
  return tooLong.test(cleaned) && !(tooLong.test(before) && cleaned.length < before.length) ? before : cleaned
}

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

/** For totals of many bills, where nobody needs the cents. Small ones keep them, or 0.49 would be nothing. */
export const formatRound = (amount: number, code: string) => formatMoney(amount, code, Math.abs(amount) < 100 ? 2 : 0)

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

/** How long an amount can be before its field needs a line of its own. */
export const LONG_AMOUNT = 9

/** The font size at which the longest of these fits on one line. A cut off amount reads as another amount. */
export const fitMoney = (texts: string[], largest: number, margins = "7rem") => ({
  // A bold digit is about 0.62 times as wide as it is tall.
  fontSize: `min(${largest}px, calc((min(100vw, 42rem) - ${margins}) / ${(Math.max(1, ...texts.map((text) => text.length)) * 0.64).toFixed(2)}))`,
})
