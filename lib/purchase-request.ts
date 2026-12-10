// The AI agents can ASK to buy something; they can never buy it. A request lands in Human Intelligence Hub → Finance →
// Approvals as a "Purchase" with the amount and the product link, rings the bell, and waits for a person. The person places
// the order themselves; once Amazon emails the confirmation it appears in Finance → Amazon Spending on its own.
import { serviceClient as db } from '@/lib/admin-auth'

type Who = { businessId: string; name?: string | null; email?: string | null }
const CUR: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$', EUR: '€', AED: 'AED ', CAD: 'C$' }

export async function requestPurchase(c: Who, i: { title?: string; amount?: number | string; currency?: string; link?: string; why?: string; module?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const title = String(i.title || '').trim().slice(0, 180)
  if (!title) return { ok: false, error: 'Say what to buy.' }
  const amount = Number(String(i.amount ?? '').replace(/[^0-9.]/g, ''))
  const cur = ['GBP', 'JMD', 'USD'].includes(String(i.currency)) ? String(i.currency) : 'GBP'
  const link = /^https?:\/\//.test(String(i.link || '')) ? String(i.link).slice(0, 500) : ''
  const requester = c.name || c.email || 'a team member'

  const { data: dup } = await db.from('approvals').select('id').eq('business_id', c.businessId).eq('kind', 'purchase').eq('status', 'pending').ilike('title', title).limit(1)
  if (dup?.length) return { ok: false, error: 'A purchase request with that name is already waiting in Approvals.' }

  const details = [i.why ? String(i.why).slice(0, 800) : '', link ? `Product link: ${link}` : '', 'Raised by The Holy Trinity. Nothing has been bought: place the order yourself once you approve it.'].filter(Boolean).join('\n')
  const row = { business_id: c.businessId, kind: 'purchase', title, details, amount: Number.isFinite(amount) && amount > 0 ? amount : null, currency: cur,
    module: ['vr', 'pm', 'ea', 'dev', 'company'].includes(String(i.module)) ? String(i.module) : 'company', property: null,
    requested_by: `The Holy Trinity for ${requester}`, requested_email: c.email ?? null }
  const { error } = await db.from('approvals').insert(row)
  if (error) return { ok: false, error: error.message }
  const amt = row.amount != null ? ` · ${CUR[cur] ?? ''}${row.amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''
  await db.from('notifications').insert({ user_id: c.businessId, title: `Approval needed: ${title}${amt}`.slice(0, 300), message: 'The Holy Trinity asked to buy this. Nothing is bought until you approve it and place the order.', type: 'approval', module: 'staffcentre', link: '/staff-centre/approvals', read: false })
  return { ok: true, summary: `Purchase request "${title}"${amt}` }
}
