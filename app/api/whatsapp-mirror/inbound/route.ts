import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { hashSecret } from '@/lib/secret-store'

// The company's WhatsApp mirror bridge posts every private message (in and out) here. Not signed-in traffic: the bridge proves who it
// is with its own secret, which belongs to exactly one company, so a message can only ever land in that company.
// (Separate from /api/whatsapp/inbound, which is the Twilio Phone Assistant webhook.)
export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-bridge-secret') || ''
  if (secret.length < 16) return NextResponse.json({ error: 'Not allowed' }, { status: 401 })
  const hashed = hashSecret(secret)
  let { data: br } = await db.from('wa_bridges').select('business_id').eq('secret_hash', hashed).maybeSingle()
  if (!br) {
    const legacy = await db.from('wa_bridges').select('business_id').eq('secret', secret).maybeSingle()
    br = legacy.data
  }
  if (!br) return NextResponse.json({ error: 'Not allowed' }, { status: 401 })
  const m = await req.json().catch(() => null)
  const jid = String(m?.jid || '').slice(0, 120), body = String(m?.body || '').slice(0, 4000)
  if (!jid || !body || jid.endsWith('@g.us')) return NextResponse.json({ ok: true })
  const at = new Date(m?.at)
  const { data: inserted, error } = await db.from('wa_messages').upsert({
    business_id: br.business_id, wa_id: m?.wa_id ? String(m.wa_id).slice(0, 120) : null, jid,
    phone: String(m?.phone || '').replace(/\D/g, '').slice(0, 20) || null, name: m?.from_me ? null : (String(m?.name || '').slice(0, 120) || null),
    from_me: !!m?.from_me, body, at: isNaN(at.getTime()) ? new Date().toISOString() : at.toISOString(),
  }, { onConflict: 'business_id,wa_id', ignoreDuplicates: true }).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // A customer's message: let the AI answer if an admin switched that on. Never lets an AI problem fail the save above.
  if (inserted?.length || !m?.wa_id) {
    try {
      const { fileMirrorMessage } = await import('@/lib/whatsapp-mirror-ai')
      await fileMirrorMessage(br.business_id, String(m?.phone || '').replace(/\D/g, '') || null, !!m?.from_me, body)
    } catch (e) { console.error('[whatsapp-mirror file]', e instanceof Error ? e.message : e) }
  }
  if (!m?.from_me && (inserted?.length || !m?.wa_id)) {
    try {
      const { maybeMirrorAiReply } = await import('@/lib/whatsapp-mirror-ai')
      await maybeMirrorAiReply(br.business_id, { jid, phone: String(m?.phone || '').replace(/\D/g, '') || null, name: String(m?.name || '').slice(0, 120) || null, body, wa_id: m?.wa_id ? String(m.wa_id).slice(0, 120) : null })
    } catch (e) { console.error('[whatsapp-mirror ai]', e instanceof Error ? e.message : e) }
  }
  return NextResponse.json({ ok: true })
}
