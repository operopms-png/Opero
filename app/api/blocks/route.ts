import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { listBlocks, saveBlock, saveUnit, createBlockLead, runBlockFinder, draftAction, importBlocks } from '@/lib/blocks'

// GET -> { blocks, units, runs }; POST {action:'save'|'unit'|'remove_unit'|'remove'|'lead'|'find', ...}. Per company.
export const maxDuration = 120
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  const { data: runs } = await db.from('block_runs').select('country,scope,status,found,added,error,started_at').eq('business_id', c.businessId).order('started_at', { ascending: false }).limit(8)
  return NextResponse.json({ ...(await listBlocks(c.businessId)), runs: runs ?? [] })
}
export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  const out = (r: any) => (r.ok ? NextResponse.json(r) : bad(r.error))
  if (b.action === 'save') return out(await saveBlock(c, b.data ?? {}))
  if (b.action === 'unit') return out(await saveUnit(c, b.data ?? {}))
  if (b.action === 'remove_unit') { const { error } = await db.from('block_units').delete().eq('id', b.id).eq('business_id', c.businessId); return error ? bad(error.message, 500) : NextResponse.json({ ok: true }) }
  if (b.action === 'remove') { await db.from('block_units').delete().eq('block_id', b.id).eq('business_id', c.businessId); const { error } = await db.from('block_listings').delete().eq('id', b.id).eq('business_id', c.businessId); return error ? bad(error.message, 500) : NextResponse.json({ ok: true }) }
  if (b.action === 'lead') return out(await createBlockLead(c, b.id))
  if (b.action === 'draft') return out(await draftAction(c, b.id, b.what))
  if (b.action === 'import') return out(await importBlocks(c, b.country, b.text))
  if (b.action === 'find') return out(await runBlockFinder(c, b.country, b.focus))
  return bad('Unknown action')
}
