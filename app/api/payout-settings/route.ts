import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'

// Landlord Leads → Payout projector settings: our management fee, a flat monthly amount in pounds, a percentage of revenue, or both (the owner picks).
// fee_mode is the plan shown first. Per company.
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  const { data } = await db.from('payout_projector_settings').select('*').eq('business_id', c.businessId).maybeSingle()
  return NextResponse.json({ settings: data ?? null })
}
export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  const has = (v: any) => v !== '' && v != null && isFinite(Number(v))
  const flat = has(b.fee_flat_gbp) ? Number(b.fee_flat_gbp) : null, pct = has(b.fee_percent) && Number(b.fee_percent) > 0 ? Number(b.fee_percent) : null
  if (flat === null && pct === null) return bad('Enter a flat monthly fee in pounds, a percentage of revenue, or both.')
  if (flat !== null && flat < 0) return bad('The flat fee cannot be negative.')
  if (pct !== null && pct > 50) return bad('The percentage must be between 1 and 50.')
  const mode = b.fee_mode === 'percent' && pct !== null ? 'percent' : flat !== null ? 'flat' : 'percent'
  const { error } = await db.from('payout_projector_settings').upsert({ business_id: c.businessId, enabled: b.enabled !== false, fee_mode: mode, fee_flat_gbp: flat, fee_percent: pct, updated_at: new Date().toISOString() }, { onConflict: 'business_id' })
  return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
}
