// Server-side gate for the Platform Owner pages. Every /api/platform/* route calls
// requireOwner first: only the platform owner's own login (lib/platform-owner.ts) gets through,
// so a client company's admin can never read cross-client data, even by calling the route directly.
import type { NextRequest } from 'next/server'
import { getCaller, type Caller } from '@/lib/mailbox'
import { serviceClient } from '@/lib/admin-auth'
import { isPlatformOwnerEmail } from '@/lib/platform-owner'
import { grantedKeys } from '@/lib/owner-tabs'

export async function requireOwner(req: NextRequest): Promise<Caller | null> {
  const c = await getCaller(req)
  if (c && isPlatformOwnerEmail(c.email)) return c
  // Someone is reaching for owner-only data: the Cyber Center records it (signed in = worth an alert, not signed in = noise).
  const { cyberNoteAttack } = await import('@/lib/cyber')
  if (c) await cyberNoteAttack(req, 'privilege_abuse', 'medium', 'A signed-in user tried to open owner-only data', `${c.email} called ${req.nextUrl.pathname}, which only the platform owner may use.`)
  else await cyberNoteAttack(req, 'port_scan', 'low', 'Unsigned request to owner-only data', `Someone called ${req.nextUrl.pathname} without being signed in.`)
  return null
}

// NOVOURQ Internal pages (lib/owner-tabs.ts): the platform owner, or a member of the owner's own team whom the owner has ticked
// for this tab in Team Management (team_members.owner_tabs). Anyone else is refused and logged exactly as requireOwner does.
// For a ticked staff member uid is the owner's business id, so every query that files data under the owner's business works
// unchanged. Personal pages (My Money) keep using requireOwner: they are never grantable.
export async function requireOwnerTab(req: NextRequest, key: string): Promise<Caller | null> {
  const c = await getCaller(req)
  if (c && isPlatformOwnerEmail(c.email)) return c
  if (c && c.businessId !== c.uid) {
    let ownerEmail = ''
    try { ownerEmail = (await serviceClient.auth.admin.getUserById(c.businessId)).data.user?.email ?? '' } catch { /* unknown business */ }
    if (isPlatformOwnerEmail(ownerEmail)) {
      const { data } = await serviceClient.from('team_members').select('email, owner_tabs').eq('user_id', c.businessId)
      const mine = (data ?? []).find((r: any) => String(r.email ?? '').toLowerCase() === c.email)
      if (mine && grantedKeys(mine.owner_tabs).includes(key)) return { ...c, uid: c.businessId }
    }
  }
  return requireOwner(req)
}

// Readable names for client companies: the company name from their invoice settings,
// otherwise the sign-in email of the business owner.
export async function clientLabels(ids: string[]): Promise<Record<string, { name: string; email: string }>> {
  const uniq = Array.from(new Set(ids.filter(Boolean)))
  const out: Record<string, { name: string; email: string }> = {}
  if (!uniq.length) return out
  const { data: inv } = await serviceClient.from('invoice_settings').select('business_id, company_name').in('business_id', uniq)
  const names = new Map((inv ?? []).map((r: any) => [r.business_id, String(r.company_name ?? '').trim()]))
  await Promise.all(uniq.map(async id => {
    let email = ''
    try { email = (await serviceClient.auth.admin.getUserById(id)).data.user?.email ?? '' } catch { /* unknown user */ }
    out[id] = { name: names.get(id) || email || 'Unknown client', email }
  }))
  return out
}
