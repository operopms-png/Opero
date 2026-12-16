import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { hasScTab } from '@/lib/staff-access'
import { loadCreators } from '@/lib/creators-server'
import { CREATOR_STATUS, DEAL_STATUS, CONTENT_STATUS } from '@/lib/creators'

// Creators page data. Admin only unless Foundation Program is ticked for someone in Team Management. Per company.
// GET  -> { creators, deals, income, content }
// POST {action:'save'|'remove', kind:'creator'|'deal'|'income'|'content', id?, data}
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

const TABLE = { creator: 'creators', deal: 'creator_deals', income: 'creator_income', content: 'creator_content' } as const
const FIELDS: Record<keyof typeof TABLE, string[]> = {
  creator: ['name', 'handle', 'main_platform', 'games', 'status', 'signed_on', 'term_end', 'deal_split_pct', 'income_split_pct', 'currency', 'contract_notes', 'notes'],
  deal: ['creator_id', 'brand', 'deal_type', 'amount', 'status', 'share_pct', 'due_date', 'paid_on', 'notes'],
  income: ['creator_id', 'month', 'source', 'amount', 'notes'],
  content: ['creator_id', 'title', 'kind', 'platform', 'scheduled_for', 'status'],
}
const NUMS = ['deal_split_pct', 'income_split_pct', 'share_pct', 'amount']
const DATES = ['signed_on', 'term_end', 'due_date', 'paid_on', 'month']

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  if (!(await hasScTab(c, 'creators'))) return bad('Foundation Program is for admins. Ask an admin to tick it in Team Management.', 403)
  return NextResponse.json(await loadCreators(c.businessId))
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in (or your login is view only)', 401)
  if (!(await hasScTab(c, 'creators'))) return bad('Foundation Program is for admins.', 403)
  const body = await req.json().catch(() => ({}))
  const kind = body.kind as keyof typeof TABLE
  if (!TABLE[kind]) return bad('Unknown kind')
  const table = TABLE[kind]

  if (body.action === 'remove') {
    if (!body.id) return bad('Missing id')
    const { error } = await db.from(table).delete().eq('id', body.id).eq('business_id', c.businessId)
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }
  if (body.action !== 'save') return bad('Unknown action')

  const row: Record<string, any> = {}
  for (const f of FIELDS[kind]) {
    if (!(f in (body.data ?? {}))) continue
    let v = body.data[f]
    if (v === '' || v === undefined) v = null
    if (v !== null && NUMS.includes(f)) { v = Number(v); if (!Number.isFinite(v) || v < 0) return bad(`${f} must be a number`); if (f.endsWith('pct') && v > 100) return bad('A share cannot be more than 100%') }
    if (v !== null && DATES.includes(f) && !/^\d{4}-\d{2}-\d{2}/.test(String(v))) return bad(`${f} must be a date`)
    row[f] = typeof v === 'string' ? v.trim().slice(0, 4000) : v
  }
  if (kind === 'creator') {
    if (!body.id && !row.name) return bad('Give the creator a name')
    if (row.status && !CREATOR_STATUS.includes(row.status)) return bad('Unknown status')
    if (row.currency) row.currency = String(row.currency).toUpperCase().slice(0, 3)
  } else {
    // Every other record belongs to one of this company's creators; its currency comes from the creator (one currency each).
    const cid = row.creator_id ?? (body.id ? (await db.from(table).select('creator_id').eq('id', body.id).eq('business_id', c.businessId).maybeSingle()).data?.creator_id : null)
    const { data: cr } = await db.from('creators').select('id,currency').eq('id', cid ?? '').eq('business_id', c.businessId).maybeSingle()
    if (!cr) return bad('Pick one of your creators')
    if (kind !== 'content') row.currency = cr.currency || 'GBP'
    if (kind === 'deal') {
      if (row.status && !DEAL_STATUS.includes(row.status)) return bad('Unknown deal status')
      if (row.status === 'Paid' && !row.paid_on) {
        const prev = body.id ? (await db.from(table).select('paid_on').eq('id', body.id).eq('business_id', c.businessId).maybeSingle()).data?.paid_on : null
        row.paid_on = prev || new Date().toISOString().slice(0, 10)
      }
    }
    if (kind === 'content' && row.status && !CONTENT_STATUS.includes(row.status)) return bad('Unknown status')
  }
  const q = body.id
    ? db.from(table).update(row).eq('id', body.id).eq('business_id', c.businessId)
    : db.from(table).insert({ ...row, business_id: c.businessId })
  const { data, error } = await q.select('id').maybeSingle()
  return error ? bad(error.message, 500) : NextResponse.json({ ok: true, id: data?.id })
}
