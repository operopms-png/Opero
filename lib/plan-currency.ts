// NOVOURQ is sold in pounds, US dollars and Jamaican dollars. Each plan is ONE Stripe price whose extra currencies are set in Stripe
// (Product catalogue, the price, Add currency). Nothing here converts money: an amount is shown only when Stripe has one for that currency.
export const CURRENCIES = ['GBP', 'USD', 'JMD'] as const
export type Currency = (typeof CURRENCIES)[number]

export const isCurrency = (c: unknown): c is Currency => typeof c === 'string' && (CURRENCIES as readonly string[]).includes(c.toUpperCase())

// Every amount a Stripe price can charge: its own currency plus the ones added under currency_options (retrieve with expand: ['currency_options']).
export function priceAmounts(p: any): Partial<Record<Currency, number>> {
  const out: Partial<Record<Currency, number>> = {}
  const own = String(p?.currency || '').toUpperCase()
  if (isCurrency(own) && p.unit_amount != null) out[own as Currency] = p.unit_amount / 100
  for (const [k, v] of Object.entries(p?.currency_options ?? {})) {
    const c = k.toUpperCase()
    if (isCurrency(c) && (v as any)?.unit_amount != null) out[c as Currency] = (v as any).unit_amount / 100
  }
  return out
}

const SYMBOL: Record<Currency, string> = { GBP: '£', USD: 'US$', JMD: 'J$' }
export function money(amount: number, c: Currency): string {
  const n = Number.isInteger(amount) ? amount.toLocaleString('en-GB') : amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${SYMBOL[c]}${n}`
}

// First guess for a visitor: Jamaica time zone or locale gives JMD, a US locale or time zone gives USD, otherwise pounds.
export function guessCurrency(): Currency {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    const lang = (navigator.language || '').toLowerCase()
    if (tz === 'America/Jamaica' || lang.endsWith('-jm')) return 'JMD'
    if (tz.startsWith('America/') || tz.startsWith('US/') || tz.startsWith('Pacific/Honolulu') || lang === 'en-us') return 'USD'
  } catch {}
  return 'GBP'
}
