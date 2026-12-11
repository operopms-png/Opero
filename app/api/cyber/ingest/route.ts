import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { normaliseEvent, ownerBusinessId, cyberNoteAttack } from '@/lib/cyber'
import { timingSafeEqual } from 'crypto'

// Cyber Center intake for monitoring tools (Wazuh, scripts, the AI agents' own scanners).
// POST with header  x-cyber-key: <CYBER_INGEST_KEY from Netlify>  and JSON:
//   { source?: 'wazuh', events?: [{ kind, severity, status?, title, detail?, client?, asset?, src_ip?, src_country?, dst_country?, count?, occurred_at? }],
//     metrics?: [{ bucket: ISO time, inbound_gbps, outbound_gbps }], storage?: { used_tb, total_tb, compression_pct? } }
// kind: brute_force | malware | login_anomaly | port_scan | privilege_abuse | phishing | ddos | failed_login | vulnerability | other
// severity: low | medium | high | critical. Up to 500 events per call. Everything lands in the platform owner's Cyber Center.
export async function POST(req: NextRequest) {
  const key = process.env.CYBER_INGEST_KEY ?? ''
  const given = req.headers.get('x-cyber-key') ?? ''
  const a = Buffer.from(given), b = Buffer.from(key)
  if (!key || a.length !== b.length || !timingSafeEqual(a, b)) {
    if (given) await cyberNoteAttack(req, 'brute_force', 'medium', 'Wrong key sent to the Cyber Center intake', 'Someone tried to send events to /api/cyber/ingest with a key that does not match.')
    return NextResponse.json({ error: 'Not authorized' }, { status: 401 })
  }
  const biz = await ownerBusinessId()
  if (!biz) return NextResponse.json({ error: 'Platform owner account not found' }, { status: 500 })
  const body = await req.json().catch(() => ({}))
  const source = String(body.source ?? 'ingest').slice(0, 40)
  let events = 0, metrics = 0
  if (Array.isArray(body.events) && body.events.length) {
    const rows = body.events.slice(0, 500).map((e: any) => normaliseEvent(e, biz, source))
    const { error } = await db.from('cyber_events').insert(rows)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    events = rows.length
  }
  if (Array.isArray(body.metrics) && body.metrics.length) {
    const rows = body.metrics.slice(0, 500).filter((m: any) => !isNaN(new Date(m?.bucket).getTime())).map((m: any) => ({
      business_id: biz, bucket: new Date(m.bucket).toISOString(), inbound_gbps: Math.max(0, Number(m.inbound_gbps) || 0), outbound_gbps: Math.max(0, Number(m.outbound_gbps) || 0),
    }))
    if (rows.length) {
      const { error } = await db.from('cyber_metrics').upsert(rows, { onConflict: 'business_id,bucket' })
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      metrics = rows.length
    }
  }
  if (body.storage && Number(body.storage.total_tb) > 0) {
    await db.from('cyber_log_storage').upsert({
      business_id: biz, used_tb: Math.max(0, Number(body.storage.used_tb) || 0), total_tb: Number(body.storage.total_tb),
      compression_pct: body.storage.compression_pct === undefined ? null : Number(body.storage.compression_pct) || 0, updated_at: new Date().toISOString(),
    }, { onConflict: 'business_id' })
  }
  return NextResponse.json({ ok: true, events, metrics })
}
