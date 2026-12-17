import { NextRequest, NextResponse } from 'next/server'
import { serviceClient } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { draftHostMessage, convertHost, HOST_STATUS } from '@/lib/host-prospects'

// Host outreach (Landlord Leads → Host outreach). Per company; view-only people are refused by getCaller.
//   GET                                          -> this company's hosts, newest first
//   POST {action:'add', host_name, listing_url?, area?, listing_notes?, route?, contact?}
//   POST {action:'update', id, status?, draft?, contact?, listing_notes?}
//   POST {action:'draft', id}                    -> AI points out what looks weak and drafts the first message
//   POST {action:'convert', id, email?, phone?}  -> host replied: make them a CRM landlord lead
//   POST {action:'delete', id}
export const maxDuration = 60
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
const clean = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const { data, error } = await serviceClient.from('host_prospects').select('*').eq('business_id', c.businessId).order('created_at', { ascending: false }).limit(500)
  if (error) return bad(error.message, 500)
  return NextResponse.json({ hosts: data ?? [] })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const b = await req.json().catch(() => ({}))
  const biz = c.businessId
  if (b.action === 'add') {
    const host_name = clean(b.host_name, 120)
    if (!host_name) return bad('Enter the host\'s name')
    const { data, error } = await serviceClient.from('host_prospects').insert({ business_id: biz, host_name, listing_url: clean(b.listing_url, 500) || null, area: clean(b.area, 120) || null, listing_notes: clean(b.listing_notes, 3000) || null, route: clean(b.route, 40) || 'Airbnb message', contact: clean(b.contact, 200) || null, created_by: c.email }).select('*').single()
    if (error) return bad(error.message, 500)
    return NextResponse.json({ host: data })
  }
  const id = clean(b.id, 60)
  if (!id) return bad('Missing host')
  if (b.action === 'update') {
    const patch: Record<string, any> = { updated_at: new Date().toISOString() }
    if (b.status !== undefined) { if (!(HOST_STATUS as readonly string[]).includes(b.status)) return bad('Unknown status'); patch.status = b.status }
    for (const k of ['draft', 'contact', 'listing_notes'] as const) if (b[k] !== undefined) patch[k] = clean(b[k], 3000) || null
    const { data, error } = await serviceClient.from('host_prospects').update(patch).eq('id', id).eq('business_id', biz).select('*').single()
    if (error) return bad(error.message, 500)
    return NextResponse.json({ host: data })
  }
  if (b.action === 'draft') { const r = await draftHostMessage(biz, id); return r.ok ? NextResponse.json(r) : bad(r.error, 500) }
  if (b.action === 'convert') { const r = await convertHost(biz, id, { email: clean(b.email, 200), phone: clean(b.phone, 60) }); return r.ok ? NextResponse.json({ ok: true }) : bad(r.error, 500) }
  if (b.action === 'delete') { await serviceClient.from('host_prospects').delete().eq('id', id).eq('business_id', biz); return NextResponse.json({ ok: true }) }
  return bad('Unknown action')
}
