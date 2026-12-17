// Adds a lead to the CRM from a public form (listings viewing request,
// "tell us what you need", meeting booking link): one contact per email
// (existing contacts get the new details added to their notes rather than a
// duplicate), plus a deal in the Enquiry stage so it shows in the Pipeline.
// The CRM boards pick these rows up through their database triggers.
import { serviceClient } from '@/lib/admin-auth'
import { sendEmail } from '@/lib/send-email'
import { SITE_URL } from '@/lib/brand'

export type Lead = {
  businessId: string; name: string; email?: string | null; phone?: string | null
  source: string; module: string; type: string; notes: string; dealName: string
  leadSource?: string // goes on the deal so lead scoring and the call list can see where it came from, e.g. Referral
}

export async function addCrmLead(l: Lead): Promise<string | null> {
  const stamp = new Date().toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const entry = `[${stamp} · ${l.source}]\n${l.notes}`.slice(0, 4000)
  let contactId: string | null = null
  if (l.email) {
    const { data: existing } = await serviceClient.from('crm_contacts').select('id,notes,phone').eq('user_id', l.businessId).ilike('email', l.email).order('created_at').limit(1)
    if (existing?.[0]) {
      contactId = existing[0].id
      await serviceClient.from('crm_contacts').update({ notes: [existing[0].notes, entry].filter(Boolean).join('\n\n').slice(-8000), ...(l.phone && !existing[0].phone ? { phone: l.phone } : {}) }).eq('id', contactId)
    }
  }
  if (!contactId) {
    const { data } = await serviceClient.from('crm_contacts').insert({ user_id: l.businessId, name: l.name, email: l.email || null, phone: l.phone || null, source: l.source, module: l.module, type: l.type, status: 'prospect', notes: entry }).select('id').single()
    contactId = data?.id ?? null
  }
  await serviceClient.from('crm_deals').insert({ user_id: l.businessId, name: l.dealName.slice(0, 200), contact_id: contactId, module: l.module, stage: 'Enquiry', value: null, ...(l.leadSource ? { lead_source: l.leadSource } : {}) })
  // Live event for The Holy Trinity: reads the new lead against the pipeline straight away.
  import('./trinity').then(m => m.onEvent(l.businessId, 'lead')).catch(() => {})
  return contactId
}

const esc = (t: string) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

// Where a business's lead alerts go: its own alert address, else the account owner's login email. Never another company's.
export async function alertEmail(businessId: string): Promise<string | null> {
  const { data: s } = await serviceClient.from('ai_receptionist_settings').select('alert_email').eq('business_id', businessId).maybeSingle()
  if (s?.alert_email) return s.alert_email as string
  try { const { data: u } = await serviceClient.auth.admin.getUserById(businessId); return u?.user?.email ?? null } catch { return null }
}

// Bell notification + email to the team's alert address. Returns that address.
export async function alertTeam(businessId: string, title: string, body: string, link: string, replyTo?: string) {
  await serviceClient.from('notifications').insert({ user_id: businessId, title: title.slice(0, 300), message: body.slice(0, 500), type: 'lead', module: 'staffcentre', link, read: false })
  const to = await alertEmail(businessId)
  if (!to) return undefined
  await sendEmail(to, title, `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5"><p><b>${esc(title)}</b></p><p style="white-space:pre-wrap">${esc(body)}</p><p><a href="${SITE_URL}${link}">Open in the portal</a></p></div>`, replyTo).catch(() => {})
  return to
}
