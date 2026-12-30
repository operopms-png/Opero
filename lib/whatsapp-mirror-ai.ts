// The Holy Trinity answering on the linked (QR) WhatsApp number, with hand-over to staff. Server-only.
// Runs from /api/whatsapp-mirror/inbound after a customer's message is saved. It is OFF until an admin switches it on
// (Staff Centre → Human Intelligence Hub → Clients and sales → Inbox → WhatsApp). It stays silent when:
//   - it is off, or the office is open and it is set to out-of-hours only
//   - a person has typed in that chat in the last 12 hours, or the AI handed it over (the chat is paused for 12 hours)
//   - AI Authority says replies here wait for a person (the draft is sent to staff instead)
//   - it has already sent 5 replies in that chat in the last hour (stops loops with other auto-replies)
// It uses the same company knowledge and hours as the AI Assistant (Human Intelligence Hub → AI Assistant).
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaude } from '@/lib/claude'
import { basePrompt, getSettings, isOpen, parseJSON, claim, finish, alertStaff, FAST_MODEL } from '@/lib/receptionist'
import { authorityFor } from '@/lib/ai-authority'
import { sendWhatsApp } from '@/lib/whatsapp'

export const AI_SENDER = 'Ivy (AI)'
const PAUSE_MS = 12 * 3600 * 1000

export async function setWhatsAppAi(biz: string, input: { enabled?: boolean; when?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const { data: b } = await db.from('wa_bridges').select('business_id, ai_enabled, ai_when').eq('business_id', biz).maybeSingle()
  if (!b) return { ok: false, error: 'WhatsApp is not set up yet. Open Human Intelligence Hub → Clients and sales → Inbox → WhatsApp.' }
  const upd: Record<string, any> = {}
  if (typeof input.enabled === 'boolean') upd.ai_enabled = input.enabled
  if (input.when === 'always' || input.when === 'out_of_hours') upd.ai_when = input.when
  if (!Object.keys(upd).length) return { ok: false, error: 'Say whether to switch it on or off.' }
  const { error } = await db.from('wa_bridges').update({ ...upd, updated_at: new Date().toISOString() }).eq('business_id', biz)
  if (error) return { ok: false, error: error.message }
  const on = upd.ai_enabled ?? b.ai_enabled, when = upd.ai_when ?? b.ai_when
  return { ok: true, summary: on ? `The AI now answers WhatsApp messages on the linked number ${when === 'out_of_hours' ? 'outside opening hours only' : 'at all times'}` : 'The AI no longer answers WhatsApp messages by itself' }
}

async function pause(biz: string, paused: Record<string, string>, jid: string) {
  const now = Date.now(), next: Record<string, string> = {}
  for (const [k, v] of Object.entries(paused || {})) if (now - new Date(v).getTime() < PAUSE_MS) next[k] = v
  next[jid] = new Date().toISOString()
  await db.from('wa_bridges').update({ ai_paused: next }).eq('business_id', biz)
}

const tail9 = (p: string) => String(p || '').replace(/\D/g, '').slice(-9)

// Who is this number? A tenant or a landlord on record (matched on the last 9 digits of the phone).
export async function personByPhone(biz: string, phone: string | null): Promise<{ kind: 'tenant' | 'landlord'; row: any } | null> {
  const t = tail9(phone || '')
  if (t.length < 7) return null
  const like = `%${t.slice(-7)}`
  const { data: ten } = await db.from('pm_tenants').select('id,name,phone,property_id,unit_id,status').eq('user_id', biz).ilike('phone', like).limit(8)
  const tn = (ten ?? []).filter((r: any) => tail9(r.phone) === t).sort((a: any, b: any) => (String(a.status).toLowerCase() === 'active' ? -1 : 1) - (String(b.status).toLowerCase() === 'active' ? -1 : 1))[0]
  if (tn) return { kind: 'tenant', row: tn }
  const { data: ll } = await db.from('pm_landlords').select('id,name,phone').eq('user_id', biz).ilike('phone', like).limit(8)
  const ln = (ll ?? []).find((r: any) => tail9(r.phone) === t)
  return ln ? { kind: 'landlord', row: ln } : null
}

// A new message on the linked number from or to a tenant is filed in that tenant's conversation (Inbox and the tenant portal),
// so the chat is kept in one place. Landlord chats are not filed here.
export async function fileMirrorMessage(biz: string, phone: string | null, fromMe: boolean, body: string) {
  const p = await personByPhone(biz, phone)
  if (p?.kind !== 'tenant') return
  await db.from('pm_tenant_messages').insert({ tenant_id: p.row.id, sender: fromMe ? 'staff' : 'tenant', message: body.slice(0, 4000) })
}

export async function maybeMirrorAiReply(biz: string, m: { jid: string; phone: string | null; name: string | null; body: string; wa_id: string | null }) {
  if (!/@(s\.whatsapp\.net|lid)$/.test(m.jid)) return { skipped: 'not a private chat' }
  const { data: br } = await db.from('wa_bridges').select('ai_enabled, ai_when, ai_info, ai_paused').eq('business_id', biz).maybeSingle()
  if (!br?.ai_enabled) return { skipped: 'AI off' }
  const s = await getSettings(biz)
  if (!s) return { skipped: 'receptionist not set up' }
  if (br.ai_when === 'out_of_hours' && isOpen(s)) return { skipped: 'office open' }
  const paused = (br.ai_paused ?? {}) as Record<string, string>
  if (paused[m.jid] && Date.now() - new Date(paused[m.jid]).getTime() < PAUSE_MS) return { skipped: 'a person has this chat' }

  const label = m.name || (m.phone ? '+' + m.phone : m.jid.split('@')[0])
  const link = '/staff-centre/whatsapp'
  const since = new Date(Date.now() - PAUSE_MS).toISOString()
  const { data: mine } = await db.from('wa_messages').select('sent_by').eq('business_id', biz).eq('jid', m.jid).eq('from_me', true).gte('at', since)
  if ((mine ?? []).some((r: any) => !String(r.sent_by || '').startsWith('The Holy Trinity'))) { await pause(biz, paused, m.jid); return { skipped: 'a person replied' } }
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString()
  if ((mine ?? []).length >= 5 && (await db.from('wa_messages').select('id', { count: 'exact', head: true }).eq('business_id', biz).eq('jid', m.jid).eq('from_me', true).gte('at', hourAgo)).count! >= 5) {
    await pause(biz, paused, m.jid)
    await alertStaff(s, `${label} on WhatsApp: the AI stopped`, 'The AI sent 5 replies in an hour in this chat, so it stepped back in case it is talking to another automatic reply. Open the chat to take over.', link)
    return { skipped: 'loop guard' }
  }

  const logId = await claim(biz, 'whatsapp', 'mirror:' + (m.wa_id || m.jid + ':' + m.body.slice(0, 40)), { contact_name: m.name, contact: m.phone || m.jid, subject: 'WhatsApp message', link })
  if (!logId) return { skipped: 'already handled' }

  const { data: rows } = await db.from('wa_messages').select('from_me,sent_by,body').eq('business_id', biz).eq('jid', m.jid).order('at', { ascending: false }).limit(14)
  const convo = (rows ?? []).reverse().map((r: any) => `${!r.from_me ? 'CUSTOMER' : String(r.sent_by || '').startsWith('The Holy Trinity') ? 'YOU' : 'STAFF'}: ${r.body}`).join('\n')
  const first = !(rows ?? []).some((r: any) => r.from_me)
  const who = await personByPhone(biz, m.phone)
  let context = 'This number is not a tenant or landlord on record: treat them as a new enquiry.'
  let canTicket = false
  if (who?.kind === 'tenant') {
    const { data: prop } = who.row.property_id ? await db.from('pm_properties').select('name,address').eq('id', who.row.property_id).maybeSingle() : { data: null }
    const { data: jobs } = who.row.property_id ? await db.from('pm_maintenance').select('title,status').eq('user_id', biz).eq('property_id', who.row.property_id).neq('status', 'resolved').limit(6) : { data: [] }
    context = `Tenant: ${who.row.name}. Property: ${prop?.name ?? 'unknown'}${prop?.address ? ', ' + prop.address : ''}.\nOpen repair tickets for this property: ${(jobs ?? []).map((j: any) => `${j.title} (${j.status})`).join('; ') || 'none'}.`
    canTicket = !!who.row.property_id && !!(s as any).portal_create_maintenance
  } else if (who?.kind === 'landlord') {
    const { data: props } = await db.from('pm_properties').select('name').eq('owner_id', who.row.id).limit(10)
    context = `Landlord: ${who.row.name}. Their properties: ${(props ?? []).map((p: any) => p.name).join(', ') || 'none linked'}. Their statements are in the Reports tab of their landlord portal.`
  }
  const system = basePrompt(s, 'WhatsApp') + `

${br.ai_info ? `EXTRA INFORMATION FOR THIS WHATSAPP NUMBER:\n${br.ai_info}\n` : ''}${first ? 'This is the first message in this chat: greet them warmly and say who you are.\n' : ''}
Customer: ${label}.
${context}
Reply ONLY with JSON: {"reply": "your WhatsApp reply (short, plain text, no markdown)", "handover": boolean, "summary": "one line for staff"${canTicket ? ', "maintenance": null | {"title": "short title", "description": "details incl. what the tenant said", "priority": "low"|"medium"|"high"|"urgent"}' : ''}}
${canTicket ? '- If the tenant is reporting a repair or fault that is not already an open ticket, fill "maintenance" and tell them a repair has been logged and the team will be in touch. Ask one useful follow-up question if details are missing (where, since when, a photo).\n' : ''}
- handover=true for payments, refunds, disputes, notices, complaints, contracts, legal or financial questions, emergencies, anything you cannot answer from the knowledge, or if they ask for a person. When handing over, tell them a team member will reply as soon as they can. Never promise prices, dates, repairs or anything the knowledge does not say.`
  const r = await callClaude(system, `Conversation so far (oldest first):\n${convo}\n\nWrite the next reply to the customer.`, 600, FAST_MODEL)
  const out = parseJSON(r.text)
  const reply = String(out?.reply || '').trim().slice(0, 1500)
  if (!reply) { await finish(logId, { action: 'skipped', summary: r.error ? 'AI unavailable' : 'No reply generated' }); return { skipped: 'no reply' } }
  const summary = String(out?.summary || '').slice(0, 300) || null

  const gate = await authorityFor(biz, 'portal', 'portal_reply', `${m.body} ${reply}`).catch(() => ({ mode: 'auto' as const, why: '' }))
  if (gate.mode !== 'auto') {
    await pause(biz, paused, m.jid)
    await finish(logId, { action: 'drafted', summary, needs_staff: true, details: { why: gate.why } })
    await alertStaff(s, `${label} is waiting for a WhatsApp reply`, `${summary ?? ''}\n\nThey wrote: ${m.body}\n\n${gate.mode === 'approval' ? `Suggested reply: ${reply}\n\n` : ''}${gate.why}.`, link)
    return { held: true }
  }

  let ticketId: string | null = null
  if (canTicket && who?.kind === 'tenant' && out?.maintenance?.title) {
    const pr = ['low', 'medium', 'high', 'urgent'].includes(out.maintenance.priority) ? out.maintenance.priority : 'medium'
    const { data: t } = await db.from('pm_maintenance').insert({ user_id: biz, property_id: who.row.property_id, tenant_id: who.row.id, unit_id: who.row.unit_id ?? null, title: String(out.maintenance.title).slice(0, 120), description: `${out.maintenance.description ?? ''}\n\n(Logged by ${s.assistant_name} from a WhatsApp message)`.trim(), priority: pr, status: 'open', photos: [] }).select('id').single()
    ticketId = t?.id ?? null
  }
  const sent = await sendWhatsApp(biz, { to: m.jid, text: reply, by: AI_SENDER })
  if (!sent.ok) {
    await finish(logId, { action: 'skipped', summary: `Could not send: ${sent.error}`, needs_staff: true })
    await alertStaff(s, `WhatsApp reply to ${label} failed`, sent.error, link)
    return { error: sent.error }
  }
  if (out?.handover) {
    await pause(biz, paused, m.jid)
    await finish(logId, { action: 'replied', summary, needs_staff: true })
    await alertStaff(s, `${label} needs a person on WhatsApp`, `${summary ?? ''}\n\nThey wrote: ${m.body}\n\nThe AI has replied and stepped back. Open the chat to take over.`, link)
    return { replied: true, handover: true }
  }
  if (ticketId) {
    await finish(logId, { action: 'maintenance_created', summary, needs_staff: true, details: { ticket_id: ticketId, maintenance: out.maintenance } })
    await alertStaff(s, `Repair logged from WhatsApp: ${String(out.maintenance.title).slice(0, 80)}`, `${label} (${who?.row?.name ?? ''}) reported it on WhatsApp. It is on the Maintenance Board and a request to the contractor is drafted in AI Approvals.`, '/staff-centre/inbox')
    return { replied: true, ticket: ticketId }
  }
  await finish(logId, { action: 'replied', summary, needs_staff: false })
  return { replied: true }
}
