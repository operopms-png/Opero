// Contractor directory for the maintenance agent. The AI picks the best-fitting contractor from the
// business's own list (Vendors tab) for a job, then drafts the request. It never invents a contractor,
// and the request is only sent after a person approves it in AI Approvals.
import { callClaude } from './claude'
import { queueAiAction } from './ai-approvals'
import { svc, enabledBusinesses, aiTask, aiTaskBy, freshCounts } from './ai-proposal-utils'
import { styleInstructions } from './ai-style'

export type Contractor = { id: string; name: string; email: string; phone: string; type: string; company: string; area: string }

// Contractors with an email address or a phone number can be sent a request (a phone gets a text, an email gets an email).
export async function listContractors(biz: string, module: string): Promise<Contractor[]> {
  const { data } = await svc().from('vendor_contractors').select('id, name, email, phone, type, company, status, area').eq('user_id', biz).eq('module', module).limit(60)
  return (data ?? []).filter((c: any) => (String(c.email ?? '').includes('@') || String(c.phone ?? '').replace(/\D/g, '').length >= 7) && !/inactive|blocked/i.test(String(c.status ?? '')))
    .map((c: any) => ({ id: c.id, name: String(c.name), email: String(c.email ?? ''), phone: String(c.phone ?? ''), type: String(c.type ?? ''), company: String(c.company ?? ''), area: String(c.area ?? '') }))
}

// Contractors whose area (e.g. "Montego Bay, St James") appears in the property's name or address.
export function inArea(list: Contractor[], propertyText: string): Contractor[] {
  const hay = propertyText.toLowerCase()
  return list.filter(c => c.area.split(/[,;]/).map(a => a.trim().toLowerCase()).filter(a => a.length > 2).some(a => hay.includes(a)))
}

// Picks one contractor whose type fits the job, or null if none fits. Never returns someone not on the list.
// A contractor whose area matches the property is preferred over one with no match.
export async function pickContractor(biz: string, list: Contractor[], issue: string, propertyText = ''): Promise<Contractor | null> {
  if (!list.length) return null
  const local = propertyText ? inArea(list, propertyText) : []
  if (local.length) list = local
  if (list.length === 1 && !/clean/i.test(list[0].type)) return list[0]
  const system = `Choose the best contractor for a maintenance job from the list. Match the contractor's type to the work, and prefer one whose area covers the property's place. Return only JSON: {"id": "<id from the list>"} or {"id": null} if none fits. Do not choose a cleaner for repairs.\n\nProperty place: ${propertyText.slice(0, 200) || 'unknown'}\n\nContractors:\n${list.map(c => `${c.id} | ${c.name}${c.company ? ' (' + c.company + ')' : ''} | ${c.type}${c.area ? ' | covers ' + c.area : ''}`).join('\n')}`
  const r = await callClaude(system, issue.slice(0, 600), 80)
  const m = r.text?.match(/\{[\s\S]*\}/)
  try { const id = JSON.parse(m?.[0] ?? '{}').id; return list.find(c => c.id === id) ?? null } catch { return null }
}

// Adds a contractor to the Contractors list (Human Intelligence Hub → Property Management → Operations → Contractors).
// Used by The Holy Trinity chat and The Holy Ghost, with the same access staff have. Does not send anything.
export async function addContractor(biz: string, input: { name: unknown; phone?: unknown; email?: unknown; type?: unknown; company?: unknown; area?: unknown; module?: unknown }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const { normalizePhone } = await import('./sms')
  const name = String(input.name || '').trim().slice(0, 120)
  if (!name) return { ok: false, error: 'Tell me the contractor\'s name.' }
  const rawPhone = String(input.phone || '').trim()
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  if (rawPhone && !phone) return { ok: false, error: 'Check the phone number: start with + and the country code, e.g. +1 876…' }
  const email = String(input.email || '').trim().toLowerCase().slice(0, 160)
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'That email address does not look right.' }
  if (!phone && !email) return { ok: false, error: 'I need a phone number or an email address so requests can be sent to them.' }
  const module = ['pm', 'str', 'dev', 'estate'].includes(String(input.module)) ? String(input.module) : 'pm'
  const db = svc()
  const { data: existing } = await db.from('vendor_contractors').select('id, name, phone, email').eq('user_id', biz).eq('module', module).limit(200)
  const tail = (x: string) => x.replace(/\D/g, '').slice(-9)
  const dupe = (existing ?? []).find((c: any) => (phone && c.phone && tail(c.phone) === tail(phone)) || (email && c.email && String(c.email).toLowerCase() === email))
  const row = { type: String(input.type || '').trim().slice(0, 60) || 'Maintenance', company: String(input.company || '').trim().slice(0, 120) || null, area: String(input.area || '').trim().slice(0, 160) || null }
  if (dupe) {
    const upd: Record<string, any> = {}
    if (phone) upd.phone = phone
    if (email) upd.email = email
    if (row.company) upd.company = row.company
    if (row.area) upd.area = row.area
    if (input.type) upd.type = row.type
    await db.from('vendor_contractors').update(upd).eq('id', dupe.id)
    return { ok: true, summary: `${dupe.name} was already on the Contractors list, so I updated their details` }
  }
  const { error } = await db.from('vendor_contractors').insert({ user_id: biz, module, name, phone, email: email || null, status: 'Active', ...row })
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `${name} added to Contractors${row.area ? ' (covers ' + row.area + ')' : ''}` }
}

// One block for The Holy Trinity's context: who is on the Contractors list and where they work.
export async function contractorSummary(biz: string): Promise<string> {
  const { data } = await svc().from('vendor_contractors').select('name, company, type, phone, email, area, status, module').eq('user_id', biz).in('module', ['pm', 'str']).order('name').limit(60)
  if (!data?.length) return ''
  return '## Contractors (Human Intelligence Hub → Property Management → Operations → Contractors). A new repair is drafted to the one whose area covers the property; a contractor with a phone is texted, otherwise emailed, and only after a person presses Approve in AI Approvals.\n| Name | Company | Type | Covers | Phone | Email | Status |\n|---|---|---|---|---|---|---|\n' +
    data.map((c: any) => `| ${c.name} | ${c.company || '—'} | ${c.type || '—'} | ${c.area || 'not set'} | ${c.phone || '—'} | ${c.email || '—'} | ${c.status || 'Active'} |`).join('\n')
}

// Carries out an approved repair request. A contractor with a phone gets a text when Texts are connected
// (Settings → Texts); if not, or if the text fails, the same message is emailed when they have an email.
export async function sendContractorRequest(biz: string, p: Record<string, any>, body: string, emailFallback: (to: string, subject: string, body: string) => Promise<any>): Promise<{ success: true } | { error: string }> {
  const text = String(body || '').trim()
  if (!text) return { error: 'There is no message to send.' }
  let textError = ''
  if (p.phone) {
    try {
      const { normalizePhone, smsConnection, smsCreds } = await import('./sms')
      const { sendSms } = await import('./send-sms')
      const to = normalizePhone(String(p.phone))
      const conn = to ? await smsConnection(biz) : null
      if (!to) textError = 'the contractor\'s phone number is not valid'
      else if (!conn) textError = 'Texts are not connected yet (Settings → Texts)'
      else {
        const r = await sendSms(to, text.slice(0, 1500), conn.phone, smsCreds(conn))
        if (r.success) {
          await svc().from('sms_messages').insert({ connection_id: conn.id, business_id: biz, contact_phone: to, contact_name: p.contractor_name || null, sender: 'staff', sent_by: 'The Holy Trinity (approved)', body: text.slice(0, 1500), twilio_sid: r.sid || null, status: r.status || 'queued' })
          return { success: true }
        }
        textError = r.error || 'the text could not be sent'
      }
    } catch (e: any) { textError = e?.message || 'the text could not be sent' }
  }
  if (p.to && String(p.to).includes('@')) return emailFallback(String(p.to), p.subject || 'Maintenance request', text) as any
  return { error: textError ? `Not sent: ${textError}, and this contractor has no email to fall back on.` : 'This contractor has no phone number or email address.' }
}

// Property Management repair jobs that nobody has been asked to do yet. Recent ones only, so switching the
// agent on does not message the whole backlog. Each one is drafted for the nearest fitting contractor (by area, then
// type) and waits in AI Approvals: a contractor with a phone is sent a short text, otherwise an email. Nothing is
// sent until a person presses Approve. `hours` is how far back to look; `quiet` skips the "find a contractor" tasks
// so the 5-minute run does not repeat them.
export async function proposePmContractorRequests(opts: { hours?: number; quiet?: boolean } = {}) {
  const db = svc()
  const result = freshCounts()
  const businesses = await enabledBusinesses('maintenance')
  result.businesses = businesses.length
  const since = new Date(Date.now() - (opts.hours ?? 72) * 3600000).toISOString()
  for (const biz of businesses) {
    const list = await listContractors(biz, 'pm')
    const { data: jobs } = await db.from('pm_maintenance').select('id, property_id, title, description, priority, status, assigned_to')
      .eq('user_id', biz).eq('status', 'open').is('assigned_to', null).gte('created_at', since).limit(15)
    if (!jobs?.length) continue
    // Skip jobs that already have a request waiting or decided, before spending anything on drafting.
    const { data: done } = await db.from('ai_pending_actions').select('payload').eq('user_id', biz).eq('action_type', 'maintenance_instruction').in('payload->>job_id', jobs.map((j: any) => String(j.id)))
    const seen = new Set((done ?? []).map((d: any) => String(d.payload?.job_id)))
    const todo = jobs.filter((j: any) => !seen.has(String(j.id)))
    if (!todo.length) continue
    const { data: props } = await db.from('pm_properties').select('id, name, address').eq('user_id', biz).is('ended_at', null)
    const sms = list.some(c => c.phone) ? await import('./sms').then(m => m.smsConnection(biz)).catch(() => null) : null
    for (const j of todo) {
      const prop: any = (props ?? []).find((p: any) => p.id === j.property_id)
      const issue = `${j.title ?? ''}. ${j.description ?? ''}`
      const to = await pickContractor(biz, list, issue, `${prop?.name ?? ''} ${prop?.address ?? ''}`)
      if (!to) {
        result.noRecipient++
        if (!opts.quiet) await aiTaskBy('maintenance', biz, `Find a contractor: ${String(j.title ?? 'repair').slice(0, 60)} at ${prop?.name ?? 'a property'}`, list.length ? 'No contractor on your Contractors list fits this job. Add one with a phone number or email address.' : 'There are no contractors with a phone number or email address on your Contractors list. Add one so the AI can send repair requests.')
        continue
      }
      const byText = !!to.phone
      const first = to.name.trim().split(/\s+/)[0]
      const system = byText
        ? `You are a maintenance coordinator for a property management company. Write a text message to ${first} about the repair below. Under 300 characters. Start "Hi ${first},". Say the property, the problem and the priority, and ask when they can attend. Plain text, no emoji, no subject line, ready to send. Use only the information given.\n\nProperty: ${prop?.name ?? 'Unknown'} (${prop?.address ?? ''})\nPriority: ${j.priority ?? 'medium'}${await styleInstructions(biz, 'maintenance')}`
        : `You are a maintenance coordinator for a property management company. Draft a short, clear message to ${to.name} asking them to quote for or deal with the repair below. Include the property, the problem and the priority, and ask when they can attend and for a quote. Plain text, no subject line, ready to send. Use only the information given.\n\nProperty: ${prop?.name ?? 'Unknown'} (${prop?.address ?? ''})\nPriority: ${j.priority ?? 'medium'}${await styleInstructions(biz, 'maintenance')}`
      const { text, error } = await callClaude(system, `Repair: ${j.title ?? 'Repair'}\nDetails: ${j.description || 'No further details provided.'}`, byText ? 200 : 400)
      if (error || !text) { result.errors.push(`pm repair ${j.id}: ${error ?? 'no text'}`); continue }
      const how = byText
        ? (sms ? `will be texted to ${to.phone}` : `will be texted to ${to.phone} once Texts are connected (Settings → Texts)${to.email.includes('@') ? '; until then it is emailed to ' + to.email : ''}`)
        : `will be emailed to ${to.email}`
      const q = await queueAiAction({
        userId: biz, agentKey: 'maintenance', actionType: 'maintenance_instruction',
        title: `Repair request: ${j.title ?? 'repair'} (${prop?.name ?? 'property'})`, propertyName: prop?.name ?? null, draftBody: text,
        payload: { job_id: j.id, to: to.email.includes('@') ? to.email : '', phone: byText ? to.phone : '', contractor_name: to.name, subject: `Repair request: ${j.title ?? 'repair'}` },
        context: { summary: `${j.priority ?? 'medium'} priority · chosen from your Contractors list: ${to.name}${to.type ? ' (' + to.type + ')' : ''}${to.area ? ' · covers ' + to.area : ''} · ${how}` },
        dedupe: { key: 'job_id', value: j.id },
      })
      if ('queued' in q) result.queued++; else { result.skipped++; if ('error' in q) result.errors.push(`pm repair ${j.id}: ${q.error}`) }
    }
  }
  return result
}
