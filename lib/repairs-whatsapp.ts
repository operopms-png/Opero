// Turns a WhatsApp conversation with a known tenant into a repair ticket. Hooked into lib/whatsapp-ai.ts's
// maybeAiReply: called first on every incoming message from a recognised PM/Estate Agency tenant; if the message
// is not about a repair it returns null and the normal AI receptionist reply runs instead.
//
// The AI only ever: asks follow-up questions, opens the ticket, gives the job number back, and alerts a person
// at once for gas, fire, flooding or electrical danger. It never picks a contractor's quote, approves one or
// marks anything paid — those are staff/landlord button-clicks (Staff Centre -> Operations -> Repairs; the
// landlord's own portal), never an AI action.
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaude } from '@/lib/claude'
import { alertStaff, parseJSON, type Settings, FAST_MODEL } from '@/lib/receptionist'
import { findTenantByPhone, findRecentWhatsAppTicket, createRepairTicket, REPAIR_CATEGORIES, DANGER_CATEGORIES, SAFETY_TEXT } from '@/lib/repairs'

export async function draftRepairReply(
  s: Settings, phone: string, name: string | null, convo: string, incoming: string, mediaUrl: string | null
): Promise<{ reply: string; summary: string; handover: boolean } | null> {
  const tenant = await findTenantByPhone(s.business_id, phone)
  if (!tenant) return null

  const system = `You are ${s.assistant_name}, triaging WhatsApp messages from ${tenant.name}, a tenant at ${tenant.propertyName}, for repair reports only.
Decide if this conversation is reporting a repair or maintenance problem at their home (leaks, breakages, no heating, faults, pests, damage, danger, etc.) rather than something else (a general question, payment, booking, complaint about a person, etc.).

Reply ONLY with JSON: {"is_repair": boolean, "category": one of ${JSON.stringify(REPAIR_CATEGORIES)}, "danger": boolean, "enough_info": boolean, "title": "short title", "description": "what the tenant has said so far, in your own words", "severity": "low"|"medium"|"high"|"urgent", "reply": "your WhatsApp reply to the tenant (short, plain text)"}
- is_repair=false for anything that is not a repair report; then the other fields do not matter.
- category: "Gas", "Fire", "Flooding" or "Electrical danger" for anything that could be dangerous right now (a gas smell, fire, a flood near electrics, sparking or exposed wiring, no power with a medical need). Set danger=true for these. Otherwise pick the closest of the other categories and danger=false.
- enough_info=true once you know roughly what is wrong and where (or it is dangerous — then say true even with little detail, safety comes first). Otherwise false, and your "reply" should ask ONE short, useful follow-up question (e.g. which room, since when, is it getting worse) and mention they can send a photo.
- If enough_info is true, your "reply" must end with exactly this sentence, unchanged: "We've logged this as job JOBNO and the team will be in touch." (the real job number is filled in automatically — always write the literal text JOBNO).
- If danger is true, your "reply" must start by telling them their safety comes first, in your own words, before anything else.
- Plain text, no markdown, warm and brief, British English.${mediaUrl ? '\n- They have just sent a photo; thank them for it.' : ''}`

  const r = await callClaude(system, `Conversation so far (oldest first):\n${convo}\n\nTenant's latest message: ${incoming}`, 500, FAST_MODEL)
  const out = parseJSON<{ is_repair?: boolean; category?: string; danger?: boolean; enough_info?: boolean; title?: string; description?: string; severity?: string; reply?: string }>(r.text)
  if (!out?.is_repair || !out?.reply) return null

  const category = REPAIR_CATEGORIES.includes(out.category as any) ? out.category! : 'Other'
  const danger = DANGER_CATEGORIES.has(category) || !!out.danger
  const enoughInfo = danger || !!out.enough_info
  if (!enoughInfo) return { reply: out.reply, summary: `Tenant is reporting a possible repair: ${out.title || incoming}`.slice(0, 300), handover: false }

  // Already an open ticket from this WhatsApp conversation in the last 2 hours: don't open a second one, just
  // point back at it (and skip the JOBNO token if the AI left it in by mistake).
  const existing = await findRecentWhatsAppTicket(tenant.kind, tenant.tenantId)
  if (existing) return { reply: out.reply.replace(/JOBNO/g, existing.job_no || 'already logged'), summary: `Follow-up on job ${existing.job_no}`, handover: danger }

  const photos: string[] = []
  const since = new Date(Date.now() - 45 * 60000).toISOString()
  const { data: recentMedia } = await db.from('whatsapp_messages').select('media_url,created_at').eq('contact_phone', phone).eq('business_id', s.business_id).not('media_url', 'is', null).gte('created_at', since).order('created_at', { ascending: false }).limit(5)
  for (const m of recentMedia ?? []) if (m.media_url) photos.push(m.media_url)
  if (mediaUrl && !photos.includes(mediaUrl)) photos.unshift(mediaUrl)

  const priority = danger ? 'urgent' : (['low', 'medium', 'high', 'urgent'].includes(out.severity || '') ? out.severity! : 'medium') as 'low' | 'medium' | 'high' | 'urgent'
  const ticket = await createRepairTicket({
    businessId: s.business_id, kind: tenant.kind, tenantId: tenant.tenantId, propertyId: tenant.propertyId, unitId: tenant.unitId,
    title: out.title || `${category} issue`, description: out.description || incoming, category, danger, priority, photos,
  })

  const reply = (danger ? `${SAFETY_TEXT[category] || ''} ` : '') + out.reply.replace(/JOBNO/g, ticket.job_no)
  if (danger) {
    const { MAINT_TABLE } = await import('@/lib/repairs')
    await db.from(MAINT_TABLE[tenant.kind]).update({ danger_alerted_at: new Date().toISOString() }).eq('id', ticket.id)
    await alertStaff(s, `${category} reported by ${tenant.name} — job ${ticket.job_no}`, `${tenant.propertyName}. ${out.description || incoming}\n\nThis was reported as dangerous and needs attention now.`, '/staff-centre/repairs')
  }
  return { reply, summary: `${danger ? 'DANGER — ' : ''}${category} reported, job ${ticket.job_no}`.slice(0, 300), handover: danger }
}
