// Server side: which department address an email goes out under. The address comes from the company's
// Invoice settings → Documents (lib/dept-email.ts), with NOVOURQ's own defaults. It is used as the reply-to, and as the
// From address when it is on the domain emails are sent from (EMAIL_DOMAIN in Netlify, which must be verified in
// Resend); otherwise the normal sender is kept so nothing fails to send.
import { createClient } from '@supabase/supabase-js'
import { EMAIL_DOMAIN } from './brand'
import { deptEmails, type Dept } from './dept-email'

export function deptFrom(company: string, address?: string | null): string | undefined {
  const a = String(address || '').trim().toLowerCase()
  if (!a.endsWith('@' + EMAIL_DOMAIN.toLowerCase())) return undefined
  return `${String(company || 'NOVOURQ').replace(/[<>"]/g, '')} <${a}>`
}

export async function deptRoute(businessId: string, dept: Dept): Promise<{ address?: string; replyTo?: string; from?: string }> {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { data: s } = await db.from('invoice_settings').select('company_name, dept_emails, offer_letter_email').eq('business_id', businessId).maybeSingle()
    const address = deptEmails((s ?? {}) as any)[dept]
    if (!address) return {}
    return { address, replyTo: address, from: deptFrom((s as any)?.company_name || 'NOVOURQ', address) }
  } catch { return {} }
}

// Emails a person sends by hand from the portal: when the sender is on the management side (the account owner, an
// Admin or a Co Founder) they go out under management@; everyone else's use the department the email belongs to.
export async function senderRoute(businessId: string, staffId: string, staffEmail: string | null | undefined, dept: Dept) {
  let management = staffId === businessId
  if (!management && staffEmail) {
    try {
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
      const { data } = await db.from('team_members').select('role').eq('user_id', businessId).ilike('email', staffEmail).limit(1)
      management = /^(admin|co[\s-]?founder)$/i.test(String(data?.[0]?.role ?? '').trim())
    } catch { /* keep the department address */ }
  }
  return deptRoute(businessId, management ? 'management' : dept)
}
