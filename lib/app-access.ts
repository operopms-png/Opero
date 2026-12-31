import { serviceClient as db } from '@/lib/admin-auth'

// Settings -> App Access: "which area of the NOVOURQ app does this email land in, and what is missing?"
// It mirrors the rules in app/api/app/route.ts (who()) but only looks at THIS company's records, so
// a client company never sees another company's people. Read only: it changes nothing.
export type AppRole = 'staff' | 'business' | 'cohost' | 'owner' | 'partner' | 'tenant' | 'guest'
const ORDER: AppRole[] = ['business', 'staff', 'cohost', 'owner', 'partner', 'tenant', 'guest']
export const APP_ROLE_LABEL: Record<AppRole, string> = { staff: 'Staff', business: 'Business (Ivy)', cohost: 'Co-host', owner: 'Property owner', partner: 'Partner', tenant: 'Tenant', guest: 'Guest' }
const num = (v: any) => Number(v) || 0

export type AppAccess = {
  email: string
  name: string
  hasLogin: boolean
  lands: AppRole
  roles: { role: AppRole; label: string; why: string }[]
  notes: string[]
}

export async function checkAppAccess(businessId: string, rawEmail: string): Promise<AppAccess> {
  const email = String(rawEmail || '').trim().toLowerCase()
  const empty: AppAccess = { email, name: '', hasLogin: false, lands: 'guest', roles: [], notes: ['Type a full email address.'] }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return empty
  const eq = email.replace(/[\\%_]/g, '\\$&') // exact match: escape the LIKE wildcards

  const { data: props } = await db.from('properties').select('id').eq('user_id', businessId).limit(5000)
  const propIds = (props ?? []).map((p: any) => p.id)
  const [tm, op, ll, tn, bk, ch] = await Promise.all([
    db.from('team_members').select('role,name,status').eq('user_id', businessId).ilike('email', eq).limit(1),
    db.from('owner_profiles').select('name,invested,property_ids,partner_paid_at').eq('business_id', businessId).ilike('email', eq).limit(1),
    db.from('pm_landlords').select('name').eq('user_id', businessId).ilike('email', eq).limit(1),
    db.from('pm_tenants').select('name,status').eq('user_id', businessId).ilike('email', eq).order('created_at', { ascending: false }).limit(1),
    propIds.length ? db.from('bookings').select('id,guest_name', { count: 'exact' }).in('property_id', propIds).ilike('guest_email', eq).neq('status', 'cancelled').limit(1) : Promise.resolve({ data: [], count: 0 } as any),
    db.from('cohosts').select('name').eq('user_id', businessId).ilike('email', eq).limit(1),
  ])
  const team = tm.data?.[0], ownerProfile = op.data?.[0], landlord = ll.data?.[0], tenant = tn.data?.[0], cohost = ch.data?.[0]
  const bookings = bk.count ?? 0

  // Does this email already have a login? (Same lookup the portal uses elsewhere.)
  let hasLogin = false, isCompanyOwner = false, unconfirmed = false
  try {
    const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 })
    const u = list?.users?.find((x: any) => String(x.email || '').toLowerCase() === email)
    hasLogin = !!u
    unconfirmed = !!u && !u.email_confirmed_at
    isCompanyOwner = !!u && u.id === businessId // the company's own login is never a team_members row
  } catch { /* leave as false */ }

  const found = new Map<AppRole, string>()
  const activeTeam = !!(team && team.status !== 'inactive')
  const isAdminTeam = activeTeam && /^(admin|co founder)$/i.test(String(team?.role || '').trim())
  if (isCompanyOwner) { found.set('staff', 'This is the company\'s own login'); found.set('business', 'This is the company\'s own login') }
  if (activeTeam && !isCompanyOwner) found.set('staff', `Active team member (${team?.role || 'no role set'})`)
  if (isAdminTeam && !isCompanyOwner) found.set('business', `Team role is ${team?.role}`)
  if (cohost) found.set('cohost', 'Listed as a co-host')
  if ((ownerProfile && (ownerProfile.property_ids ?? []).length) || landlord) found.set('owner', landlord ? 'Listed as a landlord' : 'Owner profile with properties linked')
  if (ownerProfile && (num(ownerProfile.invested) > 0 || ownerProfile.partner_paid_at)) found.set('partner', 'Investor profile with money invested')
  if (tenant) found.set('tenant', `Has a tenancy record${tenant.status ? ` (${tenant.status})` : ''}`)
  if (bookings > 0) found.set('guest', `${bookings} booking${bookings === 1 ? '' : 's'} on this email`)

  const notes: string[] = []
  const roles = ORDER.filter(r => found.has(r)).map(r => ({ role: r, label: APP_ROLE_LABEL[r], why: found.get(r)! }))
  if (!roles.length) {
    roles.push({ role: 'guest', label: APP_ROLE_LABEL.guest, why: 'Nothing is linked to this email, so the app opens the Guest area' })
    notes.push('Nothing in this company is linked to this email. If they should see something else, add this exact email to their tenant, landlord, owner, co-host or team record.')
  }
  if (unconfirmed) notes.push('This login has not confirmed its email address, so the app and portal will not show it any records until it does.')
  if (/@privaterelay\.appleid\.com$/i.test(email)) notes.push('This is an Apple Hide My Email address. It cannot match any record until they link their real email: the app shows them a box to type it and confirm a code (or they can sign in with an email code instead).')
  if (!hasLogin) notes.push('No portal login exists for this email yet. They can create one in the app with an email code; once signed in, the records above are linked automatically.')
  if (ownerProfile && !(ownerProfile.property_ids ?? []).length && !landlord) notes.push('An owner profile exists but no properties are linked to it, so they do not get the Owner area yet.')
  if (ownerProfile && !found.has('partner') && !num(ownerProfile.invested)) notes.push('No money is recorded as invested, so they do not get the Partner area.')
  if (team && !activeTeam) notes.push('Their team record is switched off, so they do not get the Staff area.')
  if (roles.length > 1) notes.push(`More than one area applies. They open ${roles[0].label} first and can switch in Account.`)
  const name = String(team?.name || cohost?.name || ownerProfile?.name || landlord?.name || tenant?.name || '').trim()
  return { email, name, hasLogin, lands: roles[0].role, roles, notes }
}

export function appAccessText(a: AppAccess): string {
  if (!a.roles.length) return a.notes.join(' ')
  return [
    `${a.name ? a.name + ' ' : ''}(${a.email}) opens the ${APP_ROLE_LABEL[a.lands]} area of the NOVOURQ app.`,
    `Areas: ${a.roles.map(r => `${r.label} (${r.why})`).join('; ')}.`,
    `Portal login: ${a.hasLogin ? 'yes' : 'not yet'}.`,
    ...a.notes,
  ].join(' ')
}
