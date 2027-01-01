import { NextRequest, NextResponse } from 'next/server'
import { requireOwnerTab } from '@/lib/platform-owner-auth'
import { compDashboard, compResearch, compAction } from '@/lib/competitors'

export const maxDuration = 60
// NOVOURQ Internal → Competitor Intelligence. The owner, and staff the owner ticks (tab key 'competitors'). Filed under the business.
// GET the dashboard · POST { kind: 'research', target: competitorId | 'market' } · { kind: add|archive|verify|dismiss|report, … }
export async function GET(req: NextRequest) {
  const c = await requireOwnerTab(req, 'competitors'); if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  return NextResponse.json(await compDashboard(c.businessId), { headers: { 'Cache-Control': 'no-store' } })
}
export async function POST(req: NextRequest) {
  const c = await requireOwnerTab(req, 'competitors'); if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const r = b.kind === 'research' ? await compResearch(c.businessId, String(b.target || '')) : await compAction(c.businessId, String(b.kind || ''), b)
  return r.error ? NextResponse.json({ error: r.error }, { status: 400 }) : NextResponse.json(r)
}
