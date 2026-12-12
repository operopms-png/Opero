import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/admin-auth'
import { clientPortalFor } from '@/lib/cyber-engage'

// NOVOURQ CYBER client portal data. A signed-in client sees only the engagement(s) linked to their own login.
export async function GET(req: NextRequest) {
  const uid = await requireUser(req)
  if (!uid) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  return NextResponse.json({ engagements: await clientPortalFor(uid) }, { headers: { 'Cache-Control': 'no-store' } })
}
