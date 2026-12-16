// Orders from any online store a company adds under Finance → Online Spending (eBay, Etsy, AliExpress, Hack5, U7Buy, or any other
// store by its email domain). Amazon has its own exact reader (amazon-parse.ts). For other stores the reader is cautious on purpose:
// it only records an email that is clearly about an order (an order-type subject AND an order number), takes the total from a
// labelled "Total" line, and never invents one. Anything it cannot read is left out, and "Don't count" removes a wrong one.
import type { AmazonKind } from '@/lib/amazon-parse'

export const STORE_PRESETS: { name: string; domains: string[] }[] = [
  { name: 'eBay', domains: ['ebay.com', 'ebay.co.uk'] },
  { name: 'Etsy', domains: ['etsy.com'] },
  { name: 'AliExpress', domains: ['aliexpress.com'] },
  { name: 'DHgate', domains: ['dhgate.com'] },
  { name: 'Hack5', domains: ['hack5.com'] },
  { name: 'U7Buy', domains: ['u7buy.com'] },
]

export type StoreEvent = { kind: AmazonKind; orderNo: string; items: string; itemCount: number; total: number | null; currency: string; at: string }

const strip = (s: string) => s.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim()
const num = (s: string) => Number(s.replace(/,/g, ''))

// A domain is letters, digits, dots and hyphens only (it is put into a search, so nothing else is ever allowed through).
export const cleanDomain = (d: string) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/^.*@/, '').replace(/[/?#].*$/, '')
export const validDomain = (d: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && d.length <= 80
export const fromDomain = (from: string | null | undefined, domains: string[]) => {
  const host = String(from ?? '').trim().toLowerCase().split('@').pop() ?? ''
  return domains.some(d => host === d || host.endsWith('.' + d))
}

const NOT_AN_ORDER = /% off|\bsale\b|\bdeals?\b|coupon|recommend|review (your|this)|rate (your|this)|newsletter|price drop|back in stock|verification|confirm your email|password|sign.?in|welcome to|your code|reminder/i
export function storeKind(subject: string): AmazonKind | null {
  const s = subject.trim()
  if (!s || NOT_AN_ORDER.test(s)) return null
  if (/declin|payment (has )?(failed|unsuccessful|problem|issue)|couldn.?t (process|charge|take)|unable to (process|charge)/i.test(s)) return 'payment_declined'
  if (/cancel/i.test(s)) return 'cancelled'
  if (/out for delivery/i.test(s)) return 'out_for_delivery'
  if (/deliver(ed|y complete)|has arrived|was delivered|item arrived/i.test(s)) return 'delivered'
  if (/ship(ped|ment)|dispatch|on (its|the) way|tracking/i.test(s)) return 'dispatched'
  if (/order (confirm|receiv|placed|summary|number|#)|thank(s| you) for (your|shopping)|your (order|receipt|purchase)|purchase (confirm|receipt)|payment (receipt|confirm|received|successful)|you.?ve (bought|ordered|purchased)|order #|receipt|invoice|^order\s+\d{8,}/i.test(s)) return 'ordered'
  return null
}

export function parseStore(m: { subject?: string | null; body_text?: string | null; body_html?: string | null; date?: string | null }): StoreEvent | null {
  const subject = String(m.subject ?? '')
  const kind = storeKind(subject)
  if (!kind) return null
  // Some shops (DHgate) put raw HTML and &nbsp; in the plain-text part, so anything that looks like markup is cleaned the same way as HTML.
  const raw = m.body_text && m.body_text.trim() ? m.body_text : String(m.body_html ?? '')
  const text = /<[a-z!\/][^>]*>|&nbsp;|&#?\w+;/i.test(raw) ? strip(raw) : raw.replace(/\s+/g, ' ')
  const hay = `${subject} ${text}`

  // The order number must be a real reference: after "order/purchase/transaction/receipt/invoice", with at least five digits in it.
  let orderNo = ''
  for (const x of hay.matchAll(/\b(?:order|purchase|transaction|receipt|invoice)\s*(?:number|no\.?|id|ref(?:erence)?|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{4,28})\b/gi)) {
    if ((x[1].match(/\d/g) ?? []).length >= 5) { orderNo = x[1].toUpperCase(); break }
  }
  if (!orderNo) return null

  // Totals come only from a labelled line. Currency from the symbol, or a three-letter code next to it.
  const CUR: Record<string, string> = { '£': 'GBP', '￡': 'GBP', '$': 'USD', '€': 'EUR' }
  let total: number | null = null, currency = 'GBP'
  const tot = [...text.matchAll(/\b(?:order total|grand total|total (?:paid|charged|amount|price)|amount (?:paid|charged)|you paid|payment total|total)\s*[:\-]?\s*(?:([A-Z]{3})\s*)?(?:US|CA|AU)?\s*([£￡$€])?\s*([\d,]+\.\d{2})\s*(?:([A-Z]{3})\b)?/gi)]
  const last = tot[tot.length - 1]
  if (last) {
    total = num(last[3])
    // A currency code counts only when it is written in capitals (a word like "Shipping" after the amount is not one).
    const code = [last[1], last[4]].find(c => c && c === c.toUpperCase())
    currency = (code || '').toUpperCase() || CUR[last[2] ?? ''] || 'GBP'
    if (!/^[A-Z]{3}$/.test(currency)) currency = 'GBP'
  }
  const items = subject.replace(/^(re|fwd?):\s*/i, '').replace(/[‘’'"]/g, '').trim().slice(0, 200)
  return { kind, orderNo, items, itemCount: 1, total, currency, at: m.date ? new Date(m.date).toISOString() : new Date().toISOString() }
}
