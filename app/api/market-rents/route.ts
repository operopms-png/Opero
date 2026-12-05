import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { listRents, summarise, addReading, countryTable, COUNTRIES, PER_GBP } from '@/lib/market-rents'

// GET -> { rows, summary }; POST {action:'add', ...reading} | {action:'remove', id}. Per company.
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  const rows = await listRents(c.businessId)
  return NextResponse.json({ rows: rows.slice(0, 300), summary: summarise(rows), tables: Object.fromEntries(COUNTRIES.map(k => [k, countryTable(rows, k)])), perGbp: PER_GBP })
}
export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  if (b.action === 'remove') {
    if (!b.id) return bad('Missing id')
    const { error } = await db.from('market_rents').delete().eq('id', b.id).eq('business_id', c.businessId)
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }
  if (b.action === 'add') { const r = await addReading(c, b); return r.ok ? NextResponse.json(r) : bad(r.error) }
  return bad('Unknown action')
}
