import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { requireOwnerTab } from '@/lib/platform-owner-auth'
import { cashSafety } from '@/lib/cash'

// Platform Owner → Cash Safety. Owner login only, for the owner's own company.
//   GET                                -> forecast, status, ways out
//   POST { opening_cash, opening_date, min_runway_weeks, min_buffer }
export async function GET(req: NextRequest) {
  const c = await requireOwnerTab(req, 'cash')
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  return NextResponse.json(await cashSafety(c.businessId))
}

export async function POST(req: NextRequest) {
  const c = await requireOwnerTab(req, 'cash')
  if (!c) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const b = await req.json().catch(() => ({}))
  const cash = Number(b.opening_cash), buffer = Number(b.min_buffer ?? 0), weeks = Math.floor(Number(b.min_runway_weeks ?? 8))
  if (!Number.isFinite(cash) || !Number.isFinite(buffer) || !(weeks >= 1 && weeks <= 52) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.opening_date))) return NextResponse.json({ error: 'Enter opening cash, its date, a buffer and a number of weeks between 1 and 52.' }, { status: 400 })
  const { error } = await db.from('cash_safety_settings').upsert({ business_id: c.businessId, opening_cash: cash, opening_date: b.opening_date, min_buffer: buffer, min_runway_weeks: weeks, updated_at: new Date().toISOString() }, { onConflict: 'business_id' })
  if (error) return NextResponse.json({ error: 'Could not save that. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
