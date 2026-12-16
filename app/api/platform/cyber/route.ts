import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { requireOwnerTab } from '@/lib/platform-owner-auth'
import { cyberRoadmapSeed, cyberDashboard, cyberLogEvent, cyberSetStatus, cyberRegisterAdd, cyberRegisterSet, cyberRegisterDelete } from '@/lib/cyber'
import { runSelfScan } from '@/lib/cyber-scan'
import { engagementAdd, engagementItemAdd, engagementItemSet, engagementItemDelete, engagementReport, engagementInvoice, portalInvite, portalRevoke, portalPreview } from '@/lib/cyber-engage'
import { runIntelFeed } from '@/lib/cyber-intel'

export const maxDuration = 60

// Platform Owner → Cyber Center. Owner login only (requireOwner). Data is filed under the owner's own business.
// GET ?days=1|7|30 &client=… &hours=1|24|168 (traffic window) gives the whole dashboard.
// POST { action: 'status', id | kind, status } records a decision · { action: 'event', … } logs an event by hand
//      { action: 'item_add', register, title, rating?, owner?, due?, notes? } · { action: 'item_status', id, status: open|in_progress|done } · { action: 'item_delete', id } work the security programme registers
//      { action: 'scan' } runs the self-scan now (the hourly job does the same) · { action: 'engagement', client, scope, kind?, fee?, billing?, signed_at?, expires_at? } adds a signed scope (and links the client in the CRM) · { action: 'eng_item_add', engagement_id, kind: finding|work, title, severity?, remediation? } · { action: 'eng_item_set', id, status } · { action: 'eng_item_delete', id } · { action: 'eng_report', id, on } turns the client report link on or off · { action: 'eng_invoice', id } makes a DRAFT invoice in Finance → Invoices · { action: 'intel' } checks the threat feed now · { action: 'end_engagement', id }
export async function GET(req: NextRequest) {
  const c = await requireOwnerTab(req, 'cyber')
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const p = req.nextUrl.searchParams
  if (p.get('preview')) return NextResponse.json({ engagements: await portalPreview(c.uid, String(p.get('preview'))) }, { headers: { 'Cache-Control': 'no-store' } })
  const days = [1, 7, 30].includes(Number(p.get('days'))) ? Number(p.get('days')) : 1
  const hours = [1, 24, 168].includes(Number(p.get('hours'))) ? Number(p.get('hours')) : 24
  return NextResponse.json(await cyberDashboard(c.uid, days, (p.get('client') ?? '').slice(0, 120), hours))
}

export async function POST(req: NextRequest) {
  const c = await requireOwnerTab(req, 'cyber')
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  if (b.action === 'scan') {
    const r = await runSelfScan(c.uid, { deps: true })
    return NextResponse.json(r, { status: 'error' in r ? 400 : 200 })
  }
  if (b.action === 'item_add') { const r = await cyberRegisterAdd(c.uid, c.name || c.email, b); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'item_status') { const r = await cyberRegisterSet(c.uid, String(b.id ?? ''), String(b.status ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'item_delete') { const r = await cyberRegisterDelete(c.uid, String(b.id ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_item_add') { const r = await engagementItemAdd(c.uid, c.name || c.email, b); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_item_set') { const r = await engagementItemSet(c.uid, String(b.id ?? ''), String(b.status ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_item_delete') { const r = await engagementItemDelete(c.uid, String(b.id ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_portal_invite') { const r = await portalInvite(c.uid, String(b.id ?? ''), String(b.email ?? ''), b.password ? String(b.password) : undefined); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_portal_revoke') { const r = await portalRevoke(c.uid, String(b.id ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_report') { const r = await engagementReport(c.uid, String(b.id ?? ''), !!b.on); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'eng_invoice') { const r = await engagementInvoice(c.uid, c.name || c.email, String(b.id ?? '')); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'roadmap') { const r = await cyberRoadmapSeed(c.uid, c.name || c.email); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'intel') { const r = await runIntelFeed(c.uid); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'status') {
    const r = await cyberSetStatus(c.uid, c.name || c.email, String(b.status ?? ''), { id: b.id, kind: b.kind })
    return NextResponse.json(r, { status: r.error ? 400 : 200 })
  }
  if (b.action === 'event') {
    const r = await cyberLogEvent(c.uid, b, 'manual')
    return NextResponse.json(r, { status: r.error ? 400 : 200 })
  }
  if (b.action === 'engagement') { const r = await engagementAdd(c.uid, b); return NextResponse.json(r, { status: r.error ? 400 : 200 }) }
  if (b.action === 'end_engagement') {
    const { error } = await db.from('cyber_engagements').update({ status: 'ended' }).eq('business_id', c.uid).eq('id', String(b.id ?? ''))
    return NextResponse.json({ ok: !error, error: error?.message }, { status: error ? 400 : 200 })
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
