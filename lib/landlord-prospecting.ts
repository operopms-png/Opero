// Daily landlord call list. Server-only. Reads the landlord leads already in the CRM (contacts of type Landlord and their open
// deals, which the earnings checker, enquiry form and agent referral links all create) and lists who to call today and what to say.
// It only reads records and leaves ONE task; nothing is sent. The same finder feeds Ask AI and The Holy Ghost (landlordCallSummary).
import { serviceClient as db } from '@/lib/admin-auth'
import { sourceLabel } from './lead-source'

const WON = /won|signed|complete|onboard/i
const LOST = /lost|reject|declin|cancel|closed/i
const dayAge = (iso?: string | null) => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : 99

export type CallItem = { name: string; phone: string | null; email: string | null; property: string; source: string; stage: string; bucket: 'new' | 'waiting' | 'quiet'; days: number; opener: string }

export async function landlordCalls(biz: string): Promise<CallItem[]> {
  const { data: contacts } = await db.from('crm_contacts').select('id,name,email,phone,type').eq('user_id', biz).ilike('type', 'landlord').limit(1000)
  if (!contacts?.length) return []
  const byId = new Map(contacts.map((c: any) => [c.id, c]))
  const { data: deals } = await db.from('crm_deals').select('id,name,stage,lead_source,contact_id,created_at,updated_at').eq('user_id', biz).in('contact_id', [...byId.keys()]).order('created_at', { ascending: false }).limit(1000)
  const seen = new Set<string>()
  const out: CallItem[] = []
  for (const d of (deals ?? []) as any[]) {
    if (seen.has(d.contact_id)) continue // one line per landlord, newest deal
    seen.add(d.contact_id)
    const stage = String(d.stage ?? '')
    if (WON.test(stage) || LOST.test(stage)) continue
    const c: any = byId.get(d.contact_id)
    const age = dayAge(d.created_at), quiet = dayAge(d.updated_at || d.created_at)
    const fresh = /enquir|lead|new/i.test(stage) || !stage
    let bucket: CallItem['bucket'] | null = null
    if (fresh && age <= 2) bucket = 'new'
    else if (fresh && age <= 14) bucket = 'waiting'
    else if (!fresh && quiet >= 7 && quiet <= 30) bucket = 'quiet'
    if (!bucket) continue
    const first = String(c?.name ?? '').trim().split(/\s+/)[0] || 'there'
    const opener = bucket === 'new'
      ? `Hi ${first}, you asked what your property could earn as a short stay. Have you got five minutes?`
      : bucket === 'waiting'
        ? `Hi ${first}, we sent your earnings estimate and I wanted to check it made sense. Any questions about it?`
        : `Hi ${first}, we spoke a while back about managing your property. Is it still something you want to look at?`
    out.push({ name: c?.name || 'Unnamed landlord', phone: c?.phone ?? null, email: c?.email ?? null, property: String(d.name ?? '').split('—').slice(1).join('—').trim() || String(d.name ?? ''), source: sourceLabel(d.lead_source), stage: stage || 'Enquiry', bucket, days: bucket === 'quiet' ? quiet : age, opener })
  }
  const order = { new: 0, waiting: 1, quiet: 2 }
  return out.sort((a, b) => order[a.bucket] - order[b.bucket] || a.days - b.days)
}

const LABEL = { new: 'New, call today', waiting: 'Estimate sent, not called yet', quiet: 'Gone quiet, follow up' }

export async function findLandlordCalls(_db: unknown, biz: string): Promise<{ title: string; lines: string[]; dueInDays?: number } | null> {
  const items = await landlordCalls(biz)
  if (!items.length) return null
  const lines = items.slice(0, 12).map(i => `${LABEL[i.bucket]}: ${i.name}${i.phone ? ` ${i.phone}` : i.email ? ` ${i.email}` : ''}, ${i.property} (${i.source}, ${i.days} day${i.days === 1 ? '' : 's'}). Say: "${i.opener}"`)
  if (items.length > 12) lines.push(`…and ${items.length - 12} more in Landlord Leads`)
  return { title: `${items.length} landlord${items.length === 1 ? '' : 's'} to call today`, lines, dueInDays: 0 }
}

// For Ask AI and The Holy Ghost: the same list in a few lines.
export async function landlordCallSummary(biz: string): Promise<string> {
  const items = await landlordCalls(biz)
  if (!items.length) return ''
  return `## Landlords to call (CRM landlord leads: new, estimate sent but not called, gone quiet)\n${items.length} to call.\n` + items.slice(0, 8).map(i => `- ${LABEL[i.bucket]}: ${i.name}, ${i.property}, ${i.source}, ${i.days} days`).join('\n')
}
