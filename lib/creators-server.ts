// Creators: server side. Loading, the AI summary and adding a sponsorship deal. Server-only.
// Admin only (unless an admin ticks "Foundation Program" for someone in Team Management), per company (business_id).
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'
import { hasScTab } from '@/lib/staff-access'
import { creatorMoney, cash, DEAL_STATUS, type Creator, type CreatorDeal, type CreatorIncome, type CreatorContent } from '@/lib/creators'

export async function loadCreators(biz: string) {
  const [a, b, c, d] = await Promise.all([
    db.from('creators').select('*').eq('business_id', biz).order('created_at', { ascending: true }),
    db.from('creator_deals').select('*').eq('business_id', biz).order('created_at', { ascending: false }),
    db.from('creator_income').select('*').eq('business_id', biz).order('month', { ascending: false }),
    db.from('creator_content').select('*').eq('business_id', biz).order('scheduled_for', { ascending: true }),
  ])
  return { creators: (a.data ?? []) as Creator[], deals: (b.data ?? []) as CreatorDeal[], income: (c.data ?? []) as CreatorIncome[], content: (d.data ?? []) as CreatorContent[] }
}

// Read-only text for The Holy Trinity. Empty for anyone without the Foundation Program tab.
export async function creatorSummary(c: Caller): Promise<string> {
  if (!(await hasScTab(c, 'creators'))) return ''
  const { creators, deals, income, content } = await loadCreators(c.businessId)
  if (!creators.length) return ''
  const lines = creators.filter(x => x.status !== 'Left').map(x => {
    const m = creatorMoney(x, deals, income)
    const open = deals.filter(d => d.creator_id === x.id && !['Paid', 'Declined'].includes(d.status))
    const next = content.filter(k => k.creator_id === x.id && k.status === 'Planned' && k.scheduled_for && k.scheduled_for >= new Date().toISOString()).slice(0, 2)
    return `- ${x.name}${x.handle ? ' (' + x.handle + ')' : ''}, ${x.status}, ${x.main_platform ?? 'no platform'}${x.games ? ', plays ' + x.games : ''}. NOVOURQ takes ${x.deal_split_pct ?? 25}% of deals and ${x.income_split_pct ?? 0}% of platform income. Received so far: ${cash(m.grossReceived, x.currency)}, of which NOVOURQ's share ${cash(m.ourShare, x.currency)}. Delivered, not yet paid: ${cash(m.owed, x.currency)}. In play (not money yet): ${cash(m.inPlay, x.currency)}.` +
      (open.length ? ' Open deals: ' + open.map(d => `${d.brand ?? 'deal'} ${cash(Number(d.amount) || 0, d.currency)} (${d.status}${d.due_date ? ', due ' + d.due_date : ''})`).join('; ') + '.' : '') +
      (next.length ? ' Next content: ' + next.map(k => `${k.title} ${String(k.scheduled_for).slice(0, 10)}`).join('; ') + '.' : '')
  })
  return '## Foundation Program (left menu, NOVOURQ Internal, Foundation Program; admins only). Money counts only once received (deal marked Paid).\n' + lines.join('\n')
}

// Adds a sponsorship deal for a creator found by part of their name. Used by Ask AI and The Holy Ghost.
export async function addCreatorDeal(c: Caller, i: { creator: string; brand: string; amount?: number; status?: string; due_date?: string; deal_type?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  if (!(await hasScTab(c, 'creators'))) return { ok: false, error: 'Only admins, or people an admin has given Creators, can add creator deals.' }
  const { data: cs } = await db.from('creators').select('id,name,currency').eq('business_id', c.businessId)
  const q = String(i.creator || '').toLowerCase().trim()
  const hits = (cs ?? []).filter((x: any) => q && String(x.name).toLowerCase().includes(q))
  if (hits.length !== 1) return { ok: false, error: hits.length ? `More than one creator matches "${i.creator}". Ask which one.` : `No creator called "${i.creator}" in Creators.` }
  const brand = String(i.brand || '').trim()
  if (!brand) return { ok: false, error: 'Which brand is the deal with?' }
  const status = DEAL_STATUS.find(s => s.toLowerCase() === String(i.status || 'Pitched').toLowerCase()) ?? 'Pitched'
  const amount = Math.max(0, Number(i.amount) || 0)
  const due = /^\d{4}-\d{2}-\d{2}$/.test(String(i.due_date || '')) ? i.due_date : null
  const { error } = await db.from('creator_deals').insert({ business_id: c.businessId, creator_id: hits[0].id, brand, amount, currency: hits[0].currency || 'GBP', status, due_date: due, deal_type: i.deal_type || 'Sponsorship', paid_on: status === 'Paid' ? new Date().toISOString().slice(0, 10) : null })
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `${hits[0].name}: ${brand} ${cash(amount, hits[0].currency)} (${status})` }
}
