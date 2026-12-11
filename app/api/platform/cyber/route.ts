import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { requireOwner } from '@/lib/platform-owner-auth'
import { cyberDashboard, cyberLogEvent, cyberSetStatus, cyberRegisterAdd, cyberRegisterSet, cyberRegisterDelete } from '@/lib/cyber'
import { runSelfScan } from '@/lib/cyber-scan'

export const maxDuration = 60

// Platform Owner → Cyber Center. Owner login only (requireOwner). Data is filed under the owner's own business.
// GET ?days=1|7|30 &client=… &hours=1|24|168 (traffic window) gives the whole dashboard.
// POST { action: 'status', id | kind, status } records a decision · { action: 'event', … } logs an event by hand
//      { action: 'item_add', register, title, rating?, owner?, due?, notes? } · { action: 'item_status', id, status: open|in_progress|done } · { action: 'item_delete', id } work the security programme registers
//      { action: 'scan' } runs the self-scan now (the hourly job does the same) · { action: 'engagement', client, scope, signed_at?, expires_at? } adds a signed scope · { action: 'end_engagement', id }
export async function GET(req: NextRequest) {
  const c = await requireOwner(req)
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const p = req.nextUrl.searchParams
  const days = [1, 7, 30].includes(Number(p.get('days'))) ? Number(p.get('days')) : 1
  const hours = [1, 24, 168].includes(Number(p.get('hours'))) ? Number(p.get('hours')) : 24
  return NextResponse.json(await cyberDashboard(c.uid, days, (p.get('client') ?? '').slice(0, 120), hours))
}

export async function POST(req: NextRequest) {
  const c = await requireOwner(req)
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  if (b.action === 'scan') {
    const r = await runSelfScan(c.uid, { deps: true })
    return NextResponse.json(r, { status: 'error' in r ? 400 : 200 })
  }
  if (b.action === 'item_add') { const r = await cyberRegisterAdd(c.uid, c.name || c.email, b); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'item_status') { const r = await cyberRegisterSet(c.uid, String(b.id ?? ''), String(b.status ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'item_delete') { const r = await cyberRegisterDelete(c.uid, String(b.id ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'status') {
    const r = await cyberSetStatus(c.uid, c.name || c.email, String(b.status ?? ''), { id: b.id, kind: b.kind })
    return NextResponse.json(r, { status: r.error ? 400 : 200 })
  }
  if (b.action === 'event') {
    const r = await cyberLogEvent(c.uid, b, 'manual')
    return NextResponse.json(r, { status: r.error ? 400 : 200 })
  }
  if (b.action === 'engagement') {
    const client = String(b.client ?? '').trim().slice(0, 120), scope = String(b.scope ?? '').trim().slice(0, 2000)
    if (!client || !scope) return NextResponse.json({ error: 'Client and scope are needed' }, { status: 400 })
    const d = (v: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null)
    const { error } = await db.from('cyber_engagements').insert({ business_id: c.uid, client, scope, signed_at: d(b.signed_at), expires_at: d(b.expires_at) })
    return NextResponse.json({ ok: !error, error: error?.message }, { status: error ? 400 : 200 })
  }
  if (b.action === 'end_engagement') {
    const { error } = await db.from('cyber_engagements').update({ status: 'ended' }).eq('business_id', c.uid).eq('id', String(b.id ?? ''))
    return NextResponse.json({ ok: !error, error: error?.message }, { status: error ? 400 : 200 })
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
