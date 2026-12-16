import { NextRequest, NextResponse } from 'next/server'
import { requireOwner } from '@/lib/platform-owner-auth'
import { emailStatus, emailAction } from '@/lib/owner-money-mail'

// Platform Owner → My Money → Spending → Email receipts. Owner login only.
// GET = status (on/off, your private mailboxes, stores, this month from email).
// POST { action: on | off | scan | add_store | remove_store, name?, domain? }. Reads only YOUR private mailbox; never a shared or staff one.
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export const maxDuration = 60
export async function GET(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  return NextResponse.json(await emailStatus(o.email))
}
export async function POST(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  const b = await req.json().catch(() => ({}))
  const r = await emailAction(o.email, String(b.action || ''), b)
  if (r.error) return bad(r.error)
  return NextResponse.json({ ...r, status: await emailStatus(o.email) })
}
