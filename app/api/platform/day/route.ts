import { NextRequest, NextResponse } from 'next/server'
import { requireOwner } from '@/lib/platform-owner-auth'
import { loadDay, dayAction } from '@/lib/owner-day'

// Admin Personal → Dashboard: the owner's day-to-day dashboard. Owner login only, never grantable to staff.
// GET the whole day · POST {kind: routine_add|routine_done|routine_undo|routine_remove, ...}
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  return NextResponse.json(await loadDay(o.email, o.businessId))
}
export async function POST(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  const b = await req.json().catch(() => ({}))
  const r = await dayAction(o.email, String(b.kind || ''), b)
  return r.error ? bad(r.error) : NextResponse.json(r)
}
