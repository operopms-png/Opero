import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { nameForPhone } from '@/lib/sms'
import { signatureOk, markRead } from '@/lib/whatsapp-meta'
import { setAiPaused } from '@/lib/whatsapp-meta'
import { maybeAiReply } from '@/lib/whatsapp-ai'
import { ensureCrmContact } from '@/lib/crm-from-channel'

// Meta webhook for WhatsApp Business. In the Meta app (WhatsApp → Configuration) set:
//   Callback URL  https://app.thenovourq.com/api/whatsapp/webhook
//   Verify token  the same value as WHATSAPP_VERIFY_TOKEN in Netlify
// and subscribe to the "messages" field.
export const maxDuration = 30

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams
  if (p.get('hub.mode') === 'subscribe' && process.env.WHATSAPP_VERIFY_TOKEN && p.get('hub.verify_token') === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(p.get('hub.challenge') || '', { status: 200 })
  }
  return new NextResponse('Forbidden', { status: 403 })
}

const PLACEHOLDER: Record<string, string> = { image: 'a picture', video: 'a video', audio: 'a voice note', document: 'a document', sticker: 'a sticker', location: 'a location', contacts: 'a contact card' }

const digits = (x: any) => String(x ?? '').replace(/[^\d]/g, '')
// Text for a message that came in a history or echo feed (no AI, no alerts).
function plainBody(m: any): string {
  const t: string = m?.text?.body || m?.button?.text || m?.image?.caption || m?.video?.caption || m?.document?.caption || ''
  if (t) return String(t).slice(0, 5000)
  if (m?.type === 'media_placeholder') return '[a picture, video or file — open WhatsApp on the phone to view it]'
  return PLACEHOLDER[m?.type] ? `[${PLACEHOLDER[m.type]} — open WhatsApp on the phone to view it]` : ''
}

// Coexistence: with the WhatsApp Business app and the Cloud API on one number, Meta also sends
//   smb_message_echoes  replies you type in the phone app (shown as "Phone app")
//   history             older chats (up to 180 days) once, if you chose to share them when linking
// Subscribe the "history", "smb_message_echoes" and "smb_app_state_sync" fields in the Meta app (WhatsApp → Configuration → Webhook fields).
async function saveFeed(conn: any, rows: { phone: string; from_me: boolean; wamid: string; body: string; at: string | null; status?: string }[]) {
  const clean = rows.filter(r => r.wamid && r.phone.length > 6 && r.body)
  for (let i = 0; i < clean.length; i += 400) {
    const part = clean.slice(i, i + 400)
    const { data: have } = await db.from('whatsapp_messages').select('wamid').in('wamid', part.map(r => r.wamid))
    const seen = new Set((have ?? []).map((x: any) => x.wamid))
    const fresh = part.filter(r => !seen.has(r.wamid))
    if (!fresh.length) continue
    await db.from('whatsapp_messages').insert(fresh.map(r => ({
      connection_id: conn.id, business_id: conn.user_id, contact_phone: r.phone, sender: r.from_me ? 'Phone app' : 'contact',
      body: r.body, wamid: r.wamid, status: r.from_me ? (r.status === 'read' ? 'read' : r.status === 'delivered' ? 'delivered' : 'sent') : 'received',
      read_at: r.from_me || r.at ? new Date().toISOString() : null,
      ...(r.at ? { created_at: r.at } : {}),
    })))
  }
}
const iso = (ts: any) => { const n = Number(ts); return Number.isFinite(n) && n > 1e9 ? new Date(n * 1000).toISOString() : null }

export async function POST(req: NextRequest) {
  const raw = await req.text()
  if (!signatureOk(raw, req.headers.get('x-hub-signature-256'))) return new NextResponse('Forbidden', { status: 403 })
  let payload: any
  try { payload = JSON.parse(raw) } catch { return NextResponse.json({ ok: true }) }

  const aiJobs: Promise<unknown>[] = []
  for (const entry of payload?.entry ?? []) for (const ch of entry?.changes ?? []) {
    const v = ch?.value
    if (!v?.metadata?.phone_number_id) continue
    const { data: conn } = await db.from('whatsapp_connections').select('*').eq('phone_number_id', v.metadata.phone_number_id).eq('provider', 'meta').maybeSingle()
    if (!conn) continue


    // Replies typed in the WhatsApp Business app on the phone
    if (ch.field === 'smb_message_echoes' || (v.message_echoes ?? []).length) {
      const echoes = (v.message_echoes ?? []).filter((m: any) => m?.type !== 'revoke' && m?.type !== 'edit')
      await saveFeed(conn, echoes.map((m: any) => ({ phone: '+' + digits(m.to), from_me: true, wamid: m.id, body: plainBody(m), at: iso(m.timestamp) })))
      // A person answering from the phone means Ivy steps back in that chat.
      for (const to of new Set<string>(echoes.map((m: any) => '+' + digits(m.to)))) if (to.length > 7) await setAiPaused(conn, to, true, 'Phone app', 'A person replied from the WhatsApp Business app').catch(() => {})
    }
    // Older chats, sent in chunks after linking (only if you chose to share chat history)
    if (ch.field === 'history') {
      const own = digits(v.metadata?.display_phone_number)
      const rows: any[] = []
      for (const h of v.history ?? []) for (const th of h?.threads ?? []) {
        const tp = digits(th?.id || th?.context?.wa_id)
        for (const m of th?.messages ?? []) {
          const fromMe = !!own && digits(m.from) === own
          const phone = '+' + (fromMe ? digits(m.to) || tp : digits(m.from) || tp)
          rows.push({ phone, from_me: fromMe, wamid: m.id, body: plainBody(m), at: iso(m.timestamp), status: m.history_context?.status })
        }
      }
      await saveFeed(conn, rows)
    }

    // Delivery ticks for messages we sent
    for (const s of v.statuses ?? []) {
      if (!s?.id) continue
      const status = ['sent', 'delivered', 'read', 'failed'].includes(s.status) ? s.status : null
      if (status) {
        const e = Array.isArray(s.errors) ? s.errors[0] : null
        const err = status === 'failed' && e ? `${e.code ?? ''} ${e.title ?? ''} ${e.message ?? ''} ${e.error_data?.details ?? ''}`.trim().slice(0, 500) : null
        await db.from('whatsapp_messages').update(err ? { status, error: err } : { status }).eq('wamid', s.id)
      }
    }

    // Incoming messages
    for (const m of v.messages ?? []) {
      if (!m?.id || !m?.from) continue
      const from = '+' + String(m.from).replace(/[^\d]/g, '')
      const profile = (v.contacts ?? []).find((x: any) => x.wa_id === m.from)?.profile?.name as string | undefined
      let text: string = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || ''
      const media = m.image?.caption || m.video?.caption || m.document?.caption || ''
      if (!text) text = PLACEHOLDER[m.type] ? `[${PLACEHOLDER[m.type]}${media ? ': ' + media : ''} — open WhatsApp on the phone to view it]` : '[a message this portal cannot show yet]'
      text = text.slice(0, 5000)

      const { data: dup } = await db.from('whatsapp_messages').select('id').eq('wamid', m.id).maybeSingle()
      if (dup) continue
      const known = await nameForPhone(conn.user_id, from)
      const name = known.name || profile || null
      // Someone we don't know yet (not a tenant, landlord, partner or CRM contact): add them to the CRM.
      const contactId = known.contactId || (!known.name ? await ensureCrmContact(conn.user_id, from, profile || null, 'WhatsApp (company number)', text) : null)
      await db.from('whatsapp_messages').insert({
        connection_id: conn.id, business_id: conn.user_id, contact_phone: from, contact_name: name, contact_id: contactId,
        sender: 'contact', body: text, wamid: m.id, status: 'received',
      })
      await db.from('notifications').insert({
        user_id: conn.user_id, title: `WhatsApp from ${name || from}`.slice(0, 300), message: text.slice(0, 500),
        type: 'message', module: 'staffcentre', link: '/staff-centre/inbox', read: false,
      })
      aiJobs.push(markRead(conn, m.id).catch(() => {}))
      if (m.type === 'text' || m.type === 'button' || m.type === 'interactive') aiJobs.push(maybeAiReply(conn, from, name, text, m.id).catch(e => console.error('whatsapp ai', e)))
    }
  }
  await Promise.all(aiJobs)
  // Always answer 200 quickly once the signature is good, so Meta does not retry.
  return NextResponse.json({ ok: true })
}
