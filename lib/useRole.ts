'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { STAFF_CENTRE_TABS, TEAM_MODULES, type StaffCentreKey } from '@/lib/accessRegistry'
import { isPlatformOwnerEmail } from '@/lib/platform-owner'
import { grantedKeys } from '@/lib/owner-tabs'

export { STAFF_CENTRE_TABS, TEAM_MODULES }
export type { StaffCentreKey, ModuleKey } from '@/lib/accessRegistry'

export type UserRole = 'Admin' | 'Co Founder' | 'HR Team' | 'Vacation Rental Team' | 'Property Management Team' | 'Development Team' | 'Upkeep Team' | 'Viewer' | 'Finance Team' | 'Partner'

export const ROLE_MODULES: Record<string, string[]> = {
  'Admin':                       ['str', 'pm', 'dev', 'ea', 'invest', 'aipm', 'sc'],
  'Co Founder':                  ['str', 'pm', 'dev', 'ea', 'invest', 'aipm', 'sc'],
  'Vacation Rental Team':        ['str'],
  'HR Team':                     ['sc'],
  'Property Management Team':    ['pm'],
  'Development Team':            ['dev'],
  'Finance Team':                ['sc'],
  'Upkeep Team':                  ['str', 'pm', 'ea'],
  'Viewer':                      ['str', 'pm', 'dev', 'ea', 'invest', 'aipm', 'sc'],
  // Investors / partners: Staff Centre → Partners only, unless an admin grants more
  'Partner':                     ['sc'],
}

export const ROLE_SETTINGS: Record<string, boolean> = {
  'Admin':                       true,
  'Co Founder':                  true,
  'Vacation Rental Team':        false,
  'Property Management Team':    false,
  'Development Team':            false,
  'Finance Team':                false,
  'Upkeep Team':                  false,
  'Viewer':                      false,
  'Partner':                     false,
}

export const ROLE_READONLY: Record<string, boolean> = {
  'Viewer': true,
}

export const RESTRICTED_TABS: Record<string, Record<string, string>> = {
  // Upkeep covers maintenance and cleaning; its jobs live in the Upkeep portal
  'Upkeep Team': { str: 'Maintenance,Cleaning', pm: 'Maintenance,Cleaning', estate: 'Maintenance,Cleaning' },
}

export function getAllowedTabs(role: string, moduleKey: string): string[] | null {
  const v = RESTRICTED_TABS[role]?.[moduleKey]
  return v ? v.split(',') : null
}

/** The first allowed tab (where a locked role lands). */
export function getAllowedTab(role: string, moduleKey: string): string | null {
  return getAllowedTabs(role, moduleKey)?.[0] ?? null
}

export const SC_TABS: StaffCentreKey[] = STAFF_CENTRE_TABS.map(t => t.k)
// Finance and Company Setup are admin-only unless an admin ticks it for someone in Team Management
export const DEFAULT_SC_TABS: StaffCentreKey[] = SC_TABS.filter(t => t !== 'finance' && t !== 'companysetup' && t !== 'creators')

export function getScTabs(role: string, modules: string[]): string[] {
  if (!modules.includes('sc')) return []
  if (role === 'Admin') return [...SC_TABS]
  const explicit = modules.filter(m => m.startsWith('sc:')).map(m => m.slice(3))
  // Partners always get the Partners tab, plus only what an admin has ticked
  if (role === 'Partner') return ['partners', ...explicit.filter(t => t !== 'partners')]
  return explicit.length ? explicit : DEFAULT_SC_TABS
}

// Modules and Staff Centre tabs an admin can grant a partner on top of Partners
export const PARTNER_GRANTABLE_MODULES: { k: string; l: string }[] = [
  { k: 'str', l: 'Vacation Rentals' },
  { k: 'pm', l: 'Property Management' },
  { k: 'ea', l: 'Estate Agency' },
  { k: 'dev', l: 'Developments' },
]

export type Access = {
  role: UserRole
  customModules: string[] | null
  // NOVOURQ Internal tabs the owner has ticked for this person (keys in lib/owner-tabs.ts)
  ownerTabs: string[]
  propertyIds: string[]
  businessId: string
  isPartner: boolean
  // Set when the person is a tenant or landlord with no staff record:
  // they belong in their own portal, never in the staff side of the app.
  portalPath?: string
}

// Single source of truth for who someone is when they sign in.
//  1. A team_members row (staff, or a partner an admin has granted extra access to)
//  2. Otherwise an owner_profiles row → investor partner (Partners tab only)
//  3. Otherwise the business owner's own login → Admin
export async function resolveAccess(user: { id: string; email?: string | null }): Promise<Access> {
  const [{ data: rows }, { data: owner }] = await Promise.all([
    supabase.from('team_members').select('role, user_id, property_ids, custom_modules, owner_tabs').eq('email', user.email ?? '').order('created_at', { ascending: false }).limit(1),
    // select('*') so this never fails if newer owner_profiles columns aren't in the database yet —
    // a failed lookup here would otherwise treat an investor as Admin
    supabase.from('owner_profiles').select('*').eq('user_id', user.id).maybeSingle(),
  ])
  const row = rows?.[0]
  if (row) {
    const role = owner ? 'Partner' : normalizeRole(row.role)
    return {
      role,
      customModules: row.custom_modules?.length ? row.custom_modules : null,
      ownerTabs: grantedKeys(row.owner_tabs),
      propertyIds: row.property_ids ?? [],
      businessId: row.user_id ?? user.id,
      isPartner: role === 'Partner',
    }
  }
  if (owner) {
    return {
      role: 'Partner',
      customModules: owner.custom_modules?.length ? owner.custom_modules : null,
      ownerTabs: [],
      propertyIds: [],
      businessId: owner.business_id ?? user.id,
      isPartner: true,
    }
  }
  const portals: [string, string][] = [
    ['pm_landlords', '/pm-owner-portal'],
    ['estate_landlords', '/estate-owner-portal'],
    ['pm_tenants', '/pm-tenant-portal'],
    ['estate_tenants', '/estate-tenant-portal'],
  ]
  const hits = await Promise.all(portals.map(([table]) =>
    supabase.from(table).select('id').eq('portal_user_id', user.id).limit(1)))
  const hit = hits.findIndex(r => (r.data?.length ?? 0) > 0)
  if (hit >= 0) {
    return { role: 'Viewer', customModules: [], ownerTabs: [], propertyIds: [], businessId: user.id, isPartner: false, portalPath: portals[hit][1] }
  }
  return { role: 'Admin', customModules: null, ownerTabs: [], propertyIds: [], businessId: user.id, isPartner: false }
}

const KNOWN_ROLES: UserRole[] = ['Admin', 'Co Founder', 'Vacation Rental Team', 'Property Management Team', 'Development Team', 'Upkeep Team', 'Viewer', 'Finance Team', 'Partner']

const LEGACY_ROLE_ALIASES: Record<string, UserRole> = {
  'airbnb agent':     'Vacation Rental Team',
  'property manager': 'Property Management Team',
  'dev':              'Development Team',
  'cleaner':          'Upkeep Team',
  'maintenance':      'Upkeep Team',
  'cleaning team':    'Upkeep Team',
  'maintenance team': 'Upkeep Team',
  'upkeep':           'Upkeep Team',
  'estate agent':     'Partner',
}

export function normalizeRole(raw: string | null | undefined): UserRole {
  if (!raw) return 'Admin'
  const trimmed = raw.trim().toLowerCase()
  const match = KNOWN_ROLES.find(r => r.toLowerCase() === trimmed)
  if (match) return match
  return LEGACY_ROLE_ALIASES[trimmed] ?? 'Admin'
}

export function useRole() {
  const [role, setRole] = useState<UserRole>('Admin')
  const [propertyIds, setPropertyIds] = useState<string[]>([])
  const [customModules, setCustomModules] = useState<string[] | null>(null)
  const [ownerTabs, setOwnerTabs] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [isPlatformOwner, setIsPlatformOwner] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoading(false); return }
      setIsPlatformOwner(isPlatformOwnerEmail(user.email))
      const access = await resolveAccess(user)
      setRole(access.role)
      setPropertyIds(access.propertyIds)
      setCustomModules(access.customModules)
      setOwnerTabs(access.ownerTabs)
      setLoading(false)
    })
  }, [])

  return { role, propertyIds, loading, isPlatformOwner, ownerTabs, modules: customModules ?? (ROLE_MODULES[role] ?? []), hasSettings: ROLE_SETTINGS[role] ?? false, readOnly: ROLE_READONLY[role] ?? false }
}
