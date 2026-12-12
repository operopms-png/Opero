// NOVOURQ CYBER client engagements: type, fee and billing, CRM link, findings and work items, and the shareable client report.
// Server-only. PLATFORM OWNER ONLY (the caller checks). Billing goes through the portal's own Invoices (no second billing system):
// an invoice for an engagement carries the tag [cyber:<engagement id>] in its note, so it is counted once and found again.
import { randomBytes } from 'crypto'
import { serviceClient as db } from '@/lib/admin-auth'
import type { CyberEngagement, EngItem } from '@/lib/cyber-geo'

const s = (v: any, max: number) => String(v ?? '').trim().slice(0, max)
export const KINDS = ['monitoring', 'pentest', 'consultancy', 'compliance', 'other']
export const KIND_NAME: Record<string, string> = { monitoring: 'Managed monitoring', pentest: 'Penetration test', consultancy: 'Consultancy', compliance: 'Compliance support', other: 'Other' }
const SEV = ['low', 'medium', 'high', 'critical']
const FSTAT = ['open', 'fixed', 'accepted'], WSTAT = ['open', 'in_progress', 'done']
const date = (v: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null)

// The client's CRM contact, found by name or created once, so the same client is never two records.
async function crmContact(biz: string, client: string): Promise<string | null> {
  try {
    const f = await db.from('crm_contacts').select('id').eq('user_id', biz).ilike('name', client).limit(1).maybeSingle()
    if (f.data?.id) return f.data.id
    const c = await db.from('crm_contacts').insert({ user_id: biz, name: client, type: 'client', source: 'NOVOURQ CYBER', module: 'cyber', status: 'active', notes: 'Client of NOVOURQ CYBER' }).select('id').single()
    return c.data?.id ?? null
  } catch { return null }
}

export async function engagementAdd(biz: string, raw: any) {
  const client = s(raw.client, 120), scope = s(raw.scope, 2000)
  if (!client || !scope) return { error: 'Client and scope are needed' }
  const kind = KINDS.includes(String(raw.kind)) ? String(raw.kind) : 'monitoring'
  const fee = Number(raw.fee) > 0 ? Number(raw.fee) : null
  const crm = await crmContact(biz, client)
  const { data, error } = await db.from('cyber_engagements').insert({ business_id: biz, client, scope, signed_at: date(raw.signed_at), expires_at: date(raw.expires_at), kind, fee, billing: raw.billing === 'monthly' ? 'monthly' : 'one_off', currency: s(raw.currency, 3).toUpperCase() || 'GBP', crm_contact_id: crm }).select('id').single()
  return { id: data?.id as string | undefined, error: error?.message }
}

export async function engagementItemAdd(biz: string, who: string, raw: any) {
  const kind = raw.kind === 'work' ? 'work' : 'finding', title = s(raw.title, 300)
  if (!title) return { error: 'A title is needed' }
  const eng = await db.from('cyber_engagements').select('id').eq('business_id', biz).eq('id', s(raw.engagement_id, 60)).maybeSingle()
  if (!eng.data) return { error: 'That engagement was not found' }
  const { data, error } = await db.from('cyber_engagement_items').insert({ business_id: biz, engagement_id: eng.data.id, kind, title, detail: s(raw.detail, 3000) || null, severity: kind === 'finding' ? (SEV.includes(String(raw.severity)) ? String(raw.severity) : 'medium') : null, remediation: s(raw.remediation, 3000) || null, due: date(raw.due), created_by: s(who, 120) }).select('id').single()
  return { id: data?.id as string | undefined, error: error?.message }
}
export async function engagementItemSet(biz: string, id: string, status: string) {
  const { data: it } = await db.from('cyber_engagement_items').select('kind').eq('business_id', biz).eq('id', id).maybeSingle()
  if (!it) return { updated: 0, error: 'Not found' }
  if (!(it.kind === 'finding' ? FSTAT : WSTAT).includes(status)) return { updated: 0, error: 'Status must be ' + (it.kind === 'finding' ? FSTAT : WSTAT).join(', ') }
  const { error } = await db.from('cyber_engagement_items').update({ status, updated_at: new Date().toISOString() }).eq('business_id', biz).eq('id', id)
  return { updated: error ? 0 : 1, error: error?.message }
}
export async function engagementItemDelete(biz: string, id: string) {
  const { error } = await db.from('cyber_engagement_items').delete().eq('business_id', biz).eq('id', id)
  return { error: error?.message }
}

// Turn the client report link on (creating the private link once) or off.
export async function engagementReport(biz: string, id: string, on: boolean) {
  const { data: e } = await db.from('cyber_engagements').select('id,report_token').eq('business_id', biz).eq('id', id).maybeSingle()
  if (!e) return { error: 'Not found' }
  const token = e.report_token || randomBytes(24).toString('hex')
  const { error } = await db.from('cyber_engagements').update({ report_on: on, report_token: token }).eq('business_id', biz).eq('id', id)
  return { token, error: error?.message }
}

// A DRAFT invoice in the portal's own Invoices for this engagement. Nothing is sent to the client from here.
export async function engagementInvoice(biz: string, who: string, id: string) {
  const { data: e } = await db.from('cyber_engagements').select('*').eq('business_id', biz).eq('id', id).maybeSingle()
  if (!e) return { error: 'Engagement not found' }
  if (!(Number(e.fee) > 0)) return { error: 'Set a fee on the engagement first' }
  const { data: num, error: nErr } = await db.rpc('next_invoice_number', { biz })
  if (nErr) return { error: nErr.message }
  const { data, error } = await db.from('invoices').insert({
    business_id: biz, created_by: s(who, 120), number: num, status: 'draft', bill_to_name: e.client,
    person_kind: e.crm_contact_id ? 'crm' : null, person_id: e.crm_contact_id ?? null, module: 'company', currency: e.currency || 'GBP',
    items: [{ description: `${KIND_NAME[e.kind] ?? 'Service'}${e.billing === 'monthly' ? ' (monthly)' : ''}: ${s(e.scope, 160)}`, qty: 1, amount: Number(e.fee) }],
    total: Number(e.fee), note: `NOVOURQ CYBER [cyber:${e.id}]`,
  }).select('id,number').single()
  return { number: data?.number as string | undefined, invoiceId: data?.id as string | undefined, error: error?.message }
}

export async function engagementsFull(biz: string): Promise<{ engagements: CyberEngagement[]; engItems: EngItem[]; missing: boolean }> {
  const en = await db.from('cyber_engagements').select('id,client,scope,signed_at,expires_at,status,kind,fee,billing,currency,crm_contact_id,report_token,report_on,portal_email').eq('business_id', biz).order('created_at', { ascending: false }).limit(200)
  if (en.error) {
    // new columns not there yet: fall back to the original list so the page keeps working
    const old = await db.from('cyber_engagements').select('id,client,scope,signed_at,expires_at,status').eq('business_id', biz).order('created_at', { ascending: false }).limit(200)
    return { engagements: ((old.data ?? []) as any[]).map(x => ({ ...x, kind: 'monitoring', fee: null, billing: 'one_off', currency: 'GBP', crm_contact_id: null, report_on: false, invoiced: 0, paid: 0, invoices: 0 })), engItems: [], missing: true }
  }
  const [it, inv] = await Promise.all([
    db.from('cyber_engagement_items').select('id,engagement_id,kind,title,detail,severity,remediation,status,due').eq('business_id', biz).order('created_at', { ascending: true }).limit(5000),
    db.from('invoices').select('total,status,note').eq('business_id', biz).like('note', '%[cyber:%').limit(2000),
  ])
  const engs = ((en.data ?? []) as any[]).map(x => {
    const mine = ((inv.data ?? []) as any[]).filter(i => String(i.note).includes(`[cyber:${x.id}]`) && i.status !== 'void')
    const { report_token, ...rest } = x
    return { ...rest, report_token: x.report_on ? report_token : null, invoiced: mine.reduce((a, i) => a + Number(i.total || 0), 0), paid: mine.filter(i => i.status === 'paid').reduce((a, i) => a + Number(i.total || 0), 0), invoices: mine.length } as CyberEngagement
  })
  return { engagements: engs, engItems: ((it.data ?? []) as any[]) as EngItem[], missing: false }
}

// What the client sees at their private link. Nothing about our other clients, no ids, no internal notes.
export async function publicReport(token: string) {
  if (!/^[0-9a-f]{32,64}$/.test(token)) return null
  const { data: e } = await db.from('cyber_engagements').select('id,business_id,client,scope,signed_at,expires_at,status,kind,report_on').eq('report_token', token).maybeSingle()
  if (!e || !e.report_on) return null
  const { data: it } = await db.from('cyber_engagement_items').select('kind,title,detail,severity,remediation,status,due,updated_at').eq('business_id', e.business_id).eq('engagement_id', e.id).order('created_at', { ascending: true })
  return { client: e.client, scope: e.scope, kind: KIND_NAME[e.kind] ?? 'Service', signed_at: e.signed_at, expires_at: e.expires_at, status: e.status, findings: (it ?? []).filter(x => x.kind === 'finding'), work: (it ?? []).filter(x => x.kind === 'work'), generated: new Date().toISOString() }
}

// ---------------------------------------------------------------------------------------------------------------
// Client portal: a real sign-in for the client (role cyber_client) that sees ONLY their own engagement.
// The server decides what they see; nothing here exposes other clients, internal notes or who created what.
async function portalOne(e: any) {
  const [it, inv] = await Promise.all([
    db.from('cyber_engagement_items').select('kind,title,detail,severity,remediation,status,due,updated_at').eq('business_id', e.business_id).eq('engagement_id', e.id).order('created_at', { ascending: true }),
    db.from('invoices').select('number,total,currency,status,issue_date,due_date,token,note').eq('business_id', e.business_id).like('note', `%[cyber:${e.id}]%`).order('created_at', { ascending: false }),
  ])
  const rows = (it.data ?? []) as any[]
  return {
    id: e.id, client: e.client, scope: e.scope, kind: KIND_NAME[e.kind] ?? 'Service', status: e.status, signed_at: e.signed_at, expires_at: e.expires_at,
    findings: rows.filter(x => x.kind === 'finding'), work: rows.filter(x => x.kind === 'work'),
    // Only invoices that were actually sent or paid; drafts and voided ones are never shown.
    invoices: ((inv.data ?? []) as any[]).filter(i => ['sent', 'paid'].includes(i.status)).map(i => ({ number: i.number, total: Number(i.total), currency: i.currency, status: i.status, issue_date: i.issue_date, due_date: i.due_date, token: i.token })),
  }
}
export async function clientPortalFor(uid: string) {
  const { data } = await db.from('cyber_engagements').select('id,business_id,client,scope,signed_at,expires_at,status,kind').eq('portal_user_id', uid).neq('status', 'ended')
  return Promise.all(((data ?? []) as any[]).map(portalOne))
}
export async function portalPreview(biz: string, id: string) {
  const { data } = await db.from('cyber_engagements').select('id,business_id,client,scope,signed_at,expires_at,status,kind').eq('business_id', biz).eq('id', id).maybeSingle()
  return data ? [await portalOne(data)] : []
}

// Give the client a sign-in. The password is shown to the owner once so they can pass it on; the client can change it with Forgot password.
export async function portalInvite(biz: string, id: string, emailRaw: string, passwordRaw?: string) {
  const email = s(emailRaw, 200).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address' }
  const { data: e } = await db.from('cyber_engagements').select('id,client,portal_user_id').eq('business_id', biz).eq('id', id).maybeSingle()
  if (!e) return { error: 'Engagement not found' }
  if (e.portal_user_id) return { error: 'This client already has a login. Remove it first to make a new one.' }
  const generated = !passwordRaw
  const password = passwordRaw && passwordRaw.length >= 8 ? passwordRaw : randomBytes(9).toString('base64url')
  const { data: u, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { role: 'cyber_client' } })
  if (error || !u?.user) return { error: error?.message ?? 'Could not create the login' }
  const up = await db.from('cyber_engagements').update({ portal_user_id: u.user.id, portal_email: email }).eq('business_id', biz).eq('id', id)
  if (up.error) { await db.auth.admin.deleteUser(u.user.id); return { error: up.error.message } }
  return { email, password: generated || !passwordRaw || passwordRaw.length < 8 ? password : undefined }
}
// Remove the client's login. Only ever deletes a login that was made for a client; never a staff or owner login.
export async function portalRevoke(biz: string, id: string) {
  const { data: e } = await db.from('cyber_engagements').select('portal_user_id').eq('business_id', biz).eq('id', id).maybeSingle()
  if (!e?.portal_user_id) return { error: 'No login to remove' }
  const u = await db.auth.admin.getUserById(e.portal_user_id)
  if (u.data?.user?.user_metadata?.role === 'cyber_client') await db.auth.admin.deleteUser(e.portal_user_id)
  const { error } = await db.from('cyber_engagements').update({ portal_user_id: null, portal_email: null }).eq('business_id', biz).eq('id', id)
  return { error: error?.message }
}
