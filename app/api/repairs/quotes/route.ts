export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { MAINT_TABLE, type RepairKind } from '@/lib/repairs'
import { sendEmail } from '@/lib/send-email'
import { SITE_URL } from '@/lib/brand'

// Quotes for one repair ticket. Staff only — a contractor never signs in; they reach their own quote through
// the token link in app/contractor-quote/[token] (app/api/repairs/quote-portal). Picking a quote here is a
// plain staff action; approving it is the landlord's, in their own portal (app/api/maintenance-portal/approve-quote).
//   GET  ?source=pm|estate&id=…                        quotes for a ticket
//   POST {source, id, contractor_ids: string[]}         invite contractors to quote
//   PATCH {quote_id, action: 'select'|'reject'}         staff pick (or drop) a quote
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

async function ticketFor(source: string, id: string, businessId: string) {
  if (!MAINT_TABLE[source as RepairKind] || !id) return null
  const { data } = await db.from(MAINT_TABLE[source as RepairKind]).select('id,title,description,category,property_id').eq('id', id).eq('user_id', businessId).maybeSingle()
  return data
}

export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  const source = req.nextUrl.searchParams.get('source') || '', id = req.nextUrl.searchParams.get('id') || ''
  if (!(await ticketFor(source, id, c.businessId))) return bad('Not found', 404)
  const { data } = await db.from('repair_quotes').select('id,contractor_id,status,amount,currency,note,requested_at,submitted_at,decided_at,vendor_contractors(name,company,email)').eq('business_id', c.businessId).eq('source', source).eq('maintenance_id', id).order('created_at')
  return NextResponse.json({ quotes: data ?? [] })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  if (!c.isAdmin) return bad('Admins only', 403)
  const b = await req.json().catch(() => null); if (!b) return bad('Missing details')
  const source = String(b.source || ''), id = String(b.id || '')
  const ticket = await ticketFor(source, id, c.businessId); if (!ticket) return bad('Not found', 404)
  const ids: string[] = Array.isArray(b.contractor_ids) ? b.contractor_ids.filter(Boolean) : []
  if (!ids.length) return bad('Choose at least one contractor')
  const { data: contractors } = await db.from('vendor_contractors').select('id,name,company,email').eq('user_id', c.businessId).in('id', ids)
  if (!contractors?.length) return bad('Those contractors were not found')

  const made: any[] = [], errors: string[] = []
  for (const con of contractors) {
    if (!con.email) { errors.push(`${con.name} has no email address`); continue }
    const token = crypto.randomBytes(20).toString('hex')
    const { data: q, error } = await db.from('repair_quotes').insert({
      business_id: c.businessId, source, maintenance_id: id, contractor_id: con.id, token, status: 'requested',
    }).select('id').single()
    if (error) { errors.push(`${con.name}: ${error.message}`); continue }
    made.push(q.id)
    const link = `${SITE_URL}/contractor-quote/${token}`
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#14171f"><p>Hello ${con.name},</p><p>Could you quote for this repair job${ticket.title ? `: <b>${ticket.title}</b>` : ''}?</p>${ticket.description ? `<p>${String(ticket.description).replace(/</g, '&lt;')}</p>` : ''}<p><a href="${link}" style="background:#1B2F6E;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">View the job and send your quote</a></p><p>No account is needed — the link above is just for this job.</p></div>`
    await sendEmail(con.email, `Quote request: ${ticket.title || 'repair job'}`, html).catch((e: any) => errors.push(`${con.name}: ${e?.message || 'could not send'}`))
  }
  if (!made.length) return bad(errors.join('; ') || 'Could not send any quote requests', 500)
  return NextResponse.json({ ok: true, requested: made.length, errors })
}

export async function PATCH(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  if (!c.isAdmin) return bad('Admins only', 403)
  const b = await req.json().catch(() => null); if (!b?.quote_id || !['select', 'reject'].includes(b.action)) return bad('Missing details')
  const { data: q } = await db.from('repair_quotes').select('id,source,maintenance_id,status').eq('id', b.quote_id).eq('business_id', c.businessId).maybeSingle()
  if (!q) return bad('Not found', 404)
  if (b.action === 'reject') {
    await db.from('repair_quotes').update({ status: 'rejected', decided_at: new Date().toISOString() }).eq('id', q.id)
    return NextResponse.json({ ok: true })
  }
  if (!['submitted', 'requested'].includes(q.status)) return bad('Only a submitted quote can be picked')
  const table = MAINT_TABLE[q.source as RepairKind]; if (!table) return bad('Unknown ticket type')
  const now = new Date().toISOString()
  await db.from('repair_quotes').update({ status: 'selected', decided_at: now }).eq('id', q.id)
  await db.from('repair_quotes').update({ status: 'rejected', decided_at: now }).eq('source', q.source).eq('maintenance_id', q.maintenance_id).neq('id', q.id).in('status', ['requested', 'submitted'])
  // Picking a new quote clears any earlier approval: the landlord approves the quote that was actually picked.
  await db.from(table).update({ selected_quote_id: q.id, quote_approved_at: null, quote_approved_by: null, instructed_at: null }).eq('id', q.maintenance_id).eq('user_id', c.businessId)
  return NextResponse.json({ ok: true })
}
