import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { listIntel, saveRecord, setVerification, runIntelAgent, placeRecord, toggleSaved, saveBoundary } from '@/lib/intel'

// GET -> everything for this company; POST {action:'save'|'verify'|'archive'|'source'|'doc'|'read_alerts'|'agent', ...}. Per company.
export const maxDuration = 120
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  return NextResponse.json({ ...(await listIntel(c.businessId)), me: { uid: c.uid, isAdmin: c.isAdmin } })
}
export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  const out = (r: any) => (r.ok ? NextResponse.json(r) : bad(r.error))
  if (b.action === 'save') return out(await saveRecord(c, b.data ?? {}))
  if (b.action === 'verify') return out(await setVerification(c, b.id, b.to, b.note))
  if (b.action === 'agent') return out(await runIntelAgent(c, b.agent, b.focus))
  if (b.action === 'place') return out(await placeRecord(c, b.id, Number(b.lat), Number(b.lng)))
  if (b.action === 'boundary') return out(await saveBoundary(c, b.id, b.points, !!b.set_acres))
  if (b.action === 'saved') return out(await toggleSaved(c, b.id))
  if (b.action === 'archive') {
    if (!c.isAdmin) return bad('Only an admin can archive a record.', 403)
    const { error } = await db.from('intel_records').update({ archived_at: new Date().toISOString() }).eq('id', b.id).eq('business_id', c.businessId); return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }
  if (b.action === 'read_alerts') { await db.from('intel_alerts').update({ read_at: new Date().toISOString() }).eq('business_id', c.businessId).is('read_at', null); return NextResponse.json({ ok: true }) }
  if (b.action === 'source') {
    const d = b.data ?? {}; if (!String(d.name || '').trim()) return bad('Give the source a name')
    const { error } = await db.from('intel_sources').insert({ business_id: c.businessId, name: String(d.name).slice(0, 160), url: d.url || null, owner: d.owner || null, kind: d.kind || null, reliability: d.reliability || null, notes: d.notes || null })
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }
  if (b.action === 'doc') {
    const d = b.data ?? {}; if (!d.record_id || !String(d.title || '').trim()) return bad('Choose a record and give the document a title')
    const { error } = await db.from('intel_documents').insert({ business_id: c.businessId, record_id: d.record_id, kind: d.kind || 'Reference', title: String(d.title).slice(0, 200), url: d.url || null, body: d.body || null, created_by: c.name || c.email })
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }
  return bad('Unknown action')
}
