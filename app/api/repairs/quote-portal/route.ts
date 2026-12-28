export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { MAINT_TABLE, type RepairKind } from '@/lib/repairs'

// Public, token-only page for a contractor to see a job and send a quote (app/contractor-quote/[token]).
// No login, and this never reads or writes repair_quotes except by its own random token — nothing here lets
// anyone browse or guess another job's quote. Staff side is app/api/repairs/quotes.
//   GET  ?token=…                                   the job, for the quote page
//   POST {token, amount, currency, note}             submit (or update, while still open) the quote
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

async function load(token: string) {
  const { data: q } = await db.from('repair_quotes').select('*').eq('token', token).maybeSingle()
  if (!q) return null
  const table = MAINT_TABLE[q.source as RepairKind]; if (!table) return null
  const { data: job } = await db.from(table).select('title,description,category,photos,created_at').eq('id', q.maintenance_id).maybeSingle()
  const { data: contractor } = await db.from('vendor_contractors').select('name,company').eq('id', q.contractor_id).maybeSingle()
  return { q, job, contractor }
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') || ''
  const found = await load(token); if (!found) return bad('That link is not valid', 404)
  const { q, job, contractor } = found
  return NextResponse.json({
    status: q.status, amount: q.amount, currency: q.currency, note: q.note,
    contractor: contractor?.company || contractor?.name || '',
    job: job ? { title: job.title, description: job.description, category: job.category, photos: job.photos ?? [], reported: job.created_at } : null,
  })
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null); if (!b?.token) return bad('Missing details')
  const found = await load(String(b.token)); if (!found) return bad('That link is not valid', 404)
  if (!['requested', 'submitted'].includes(found.q.status)) return bad('This job no longer needs a quote from you')
  const amount = Number(b.amount)
  if (!(amount > 0)) return bad('Enter your quote as a number')
  const currency = String(b.currency || 'GBP').slice(0, 6)
  const { error } = await db.from('repair_quotes').update({
    amount, currency, note: String(b.note || '').slice(0, 1000) || null, status: 'submitted', submitted_at: new Date().toISOString(),
  }).eq('token', b.token)
  if (error) return bad(error.message, 500)
  return NextResponse.json({ ok: true })
}
