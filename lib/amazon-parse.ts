// Amazon order emails -> one plain event. Pure text work, no database, so it can be tested on its own.
// Amazon sends these to the mailbox the account is registered with (NOVOURQ: finance@thenovourq.com):
//   "Ordered: ..."            auto-confirm@     the order was accepted (the amount is in this email)
//   "Dispatched: ..."         shipment-tracking@
//   "Out for delivery: ..."   shipment-tracking@
//   "Delivered: ..."          order-update@
//   "Payment declined: ..."   payments-update@  the order is on hold until the payment is fixed
// A normal Amazon account has no approval step, so "approved" means Amazon accepted the order ("Ordered").

export type AmazonKind = 'ordered' | 'dispatched' | 'out_for_delivery' | 'delivered' | 'payment_declined' | 'cancelled'
export type AmazonEvent = { kind: AmazonKind; orderNo: string; orderNos: string[]; items: string; itemCount: number; total: number | null; currency: string; at: string }

export const AMAZON_LABEL: Record<AmazonKind, string> = {
  ordered: 'Order placed', dispatched: 'Dispatched', out_for_delivery: 'Out for delivery', delivered: 'Delivered', payment_declined: 'Payment declined', cancelled: 'Cancelled',
}

const FROM = /@(?:[a-z0-9-]+\.)*amazon\.(?:co\.uk|com|de|fr|es|it|nl|se|pl|ca|com\.au|ae|com\.mx|co\.jp|in|sa|eg|sg|com\.tr|com\.br)$/i
const strip = (s: string) => s.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim()
const num = (s: string) => Number(s.replace(/,/g, ''))

export function kindOf(subject: string): AmazonKind | null {
  const s = subject.trim()
  if (/^ordered\b/i.test(s)) return 'ordered'
  if (/^(dispatched|shipped)\b/i.test(s)) return 'dispatched'
  if (/^out for delivery\b/i.test(s)) return 'out_for_delivery'
  if (/^delivered\b/i.test(s)) return 'delivered'
  if (/^payment declined\b/i.test(s)) return 'payment_declined'
  if (/^(your )?(amazon\.[a-z.]+ )?order (has been )?cancel+ed|^cancel+ed\b|^order cancel+ed/i.test(s)) return 'cancelled'
  return null
}

export function parseAmazon(m: { from_email?: string | null; subject?: string | null; body_text?: string | null; body_html?: string | null; date?: string | null }): AmazonEvent | null {
  if (!m.from_email || !FROM.test(m.from_email.trim())) return null
  const subject = String(m.subject ?? '')
  const kind = kindOf(subject)
  if (!kind) return null
  const text = m.body_text && m.body_text.trim() ? m.body_text.replace(/\s+/g, ' ') : strip(String(m.body_html ?? ''))
  const all = [...new Set([...text.matchAll(/\b(\d{3}-\d{7}-\d{7})\b/g)].map(x => x[1]))]
  const orderNo = all[0] ?? subject.match(/\b(\d{3}-\d{7}-\d{7})\b/)?.[1]
  if (!orderNo) return null
  // One delivery email can cover several orders ("… and 4 more"): the status applies to each order number in it.
  // An order or decline email is about the single order being placed, so only the first number counts there.
  const shipping = kind === 'dispatched' || kind === 'out_for_delivery' || kind === 'delivered'
  const orderNos = shipping && all.length > 1 ? all : [orderNo]

  // Item lines look like: "* Custom Sign, 5mm Rigid Plastic. Quantity: 2 26.49 GBP"  ...  "Total 52.98 GBP"
  const titles: string[] = []
  let count = 0
  for (const it of text.matchAll(/\*\s+(.+?)\s+Quantity:\s*(\d+)/g)) { titles.push(it[1].trim().replace(/\s+/g, ' ')); count += Number(it[2]) || 1 }
  if (!titles.length) { const t = subject.replace(/^[A-Za-z ]+:\s*/, '').replace(/[‘’'"]/g, '').trim(); if (t) titles.push(t); count = count || 1 }
  const totals = [...text.matchAll(/\bTotal\s+([\d,]+\.\d{2})\s+([A-Z]{3})\b/g)]
  const last = totals[totals.length - 1]
  const items = titles.join(' · ').slice(0, 240)
  return { kind, orderNo, orderNos, items, itemCount: count, total: last ? num(last[1]) : null, currency: last ? last[2] : 'GBP', at: m.date ? new Date(m.date).toISOString() : new Date().toISOString() }
}
