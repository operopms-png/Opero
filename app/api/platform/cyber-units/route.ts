import { NextRequest, NextResponse } from 'next/server'
import { requireOwnerTab } from '@/lib/platform-owner-auth'
import { cyberUnitsData, cyberUnitsSync, cyberUnitAdd, cyberUnitSetType, cyberUnitRemove, cyberUnitCheckSet } from '@/lib/cyber-unit'

export const maxDuration = 30

// Platform Owner → Cyber Center → Properties. Owner login only (requireOwner); everything is filed under the owner's business.
// GET gives the tracked units with live scores (and first brings tasks and checks into step); GET ?summary=1 gives just the totals
// for the Dashboard tile and the unit badge. POST { action: 'add', unit_kind: 'property'|'pm_unit', unit_ref, stay_type? }
//   { action: 'type', id, stay_type } · { action: 'check', id, key, status: 'ok'|'open'|'na', note? } · { action: 'remove', id } · { action: 'sync' }
export async function GET(req: NextRequest) {
  const c = await requireOwnerTab(req, 'cyber')
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  await cyberUnitsSync(c.uid).catch(() => {})
  const d = await cyberUnitsData(c.uid)
  const headers = { 'Cache-Control': 'no-store' }
  if (req.nextUrl.searchParams.get('summary')) return NextResponse.json({ summary: d.summary, needsMigration: d.needsMigration, units: d.units.map(u => ({ unit_kind: u.unit_kind, unit_ref: u.unit_ref, score: u.score, open: u.open, due: u.due, atRisk: u.atRisk })) }, { headers })
  return NextResponse.json(d, { headers })
}

export async function POST(req: NextRequest) {
  const c = await requireOwnerTab(req, 'cyber')
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const reply = (r: any) => NextResponse.json(r, { status: r?.error ? 400 : 200 })
  if (b.action === 'add') return reply(await cyberUnitAdd(c.uid, b))
  if (b.action === 'type') return reply(await cyberUnitSetType(c.uid, String(b.id ?? ''), String(b.stay_type ?? '')))
  if (b.action === 'check') return reply(await cyberUnitCheckSet(c.uid, String(b.id ?? ''), String(b.key ?? ''), String(b.status ?? ''), b.note === undefined ? undefined : String(b.note)))
  if (b.action === 'remove') return reply(await cyberUnitRemove(c.uid, String(b.id ?? '')))
  if (b.action === 'sync') return reply(await cyberUnitsSync(c.uid))
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
