import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireStaffWithBusiness, serviceClient } from '@/lib/admin-auth'

// Returns this company's own private calendar link token, creating it the first time.
// POST replaces it (Reset link): the old address stops working straight away.
export const dynamic = 'force-dynamic'
const newToken = () => randomBytes(24).toString('base64url')

export async function GET(req: NextRequest) {
  const who = await requireStaffWithBusiness(req)
  if (!who) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const { data: existing } = await serviceClient.from('calendar_feed_tokens').select('token').eq('business_id', who.businessId).maybeSingle()
  if (existing?.token) return NextResponse.json({ token: existing.token })
  const token = newToken()
  const { error } = await serviceClient.from('calendar_feed_tokens').insert({ business_id: who.businessId, token })
  if (error) {
    // two tabs opened at once: the other one won, use its token
    const { data: again } = await serviceClient.from('calendar_feed_tokens').select('token').eq('business_id', who.businessId).maybeSingle()
    if (again?.token) return NextResponse.json({ token: again.token })
    return NextResponse.json({ error: 'Could not create your calendar link.' }, { status: 500 })
  }
  return NextResponse.json({ token })
}

export async function POST(req: NextRequest) {
  const who = await requireStaffWithBusiness(req)
  if (!who) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const token = newToken()
  const { error } = await serviceClient.from('calendar_feed_tokens').upsert({ business_id: who.businessId, token }, { onConflict: 'business_id' })
  if (error) return NextResponse.json({ error: 'Could not reset your calendar link.' }, { status: 500 })
  return NextResponse.json({ token })
}
