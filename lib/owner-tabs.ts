// NOVOURQ Internal: the section of the portal that belongs to NOVOURQ's own company and is never sold to clients.
// The platform owner always sees all of it; any other staff member sees only the tabs the owner ticks for them in
// Settings → Team Management. One place to rename the section or add a tab.
//
//  INTERNAL_TABS   tabs the owner can tick per staff member (stored in team_members.owner_tabs by key)
//  PERSONAL_TABS   the owner's own private pages (Admin Personal). Never grantable, never shown to staff.
//  Fleets and Rides and Commerce also keep their database rule (fleet_access()). The Foundation Program is ticked as a Staff Centre tab
//  (Custom module access) and is listed last in the sidebar.
export const INTERNAL_NAME = 'NOVOURQ Internal'
export const PERSONAL_NAME = 'Admin Personal'

export type InternalTab = { key: string; href: string; label: string; icon: string; blurb: string }

export const INTERNAL_TABS: InternalTab[] = [
  { key: 'onboarding', href: '/staff-centre/customer-onboarding', label: 'Customer Onboarding', icon: 'userplus', blurb: 'Setting up new clients' },
  { key: 'revenue', href: '/staff-centre/platform/revenue', label: 'Revenue and Customers', icon: 'revenue', blurb: 'NOVOURQ income, subscribers and cancellations across every client' },
  { key: 'cash', href: '/staff-centre/cash-safety', label: 'Cash Safety', icon: 'wallet', blurb: '13-week cash look and early warnings' },
  { key: 'cyber', href: '/staff-centre/platform/cyber', label: 'Cyber Center', icon: 'cyber', blurb: 'NOVOURQ CYBER threat monitor' },
  { key: 'ai', href: '/staff-centre/platform/ai-usage', label: 'AI Usage and Costs', icon: 'sparkles', blurb: 'What the AI costs per client' },
  { key: 'audit', href: '/staff-centre/platform/audit', label: 'Audit Log', icon: 'audit', blurb: 'Every recorded change across every client' },
  { key: 'competitors', href: '/staff-centre/platform/competitors', label: 'Competitor Intelligence', icon: 'globe', blurb: 'AI-monitored competitors, alerts and market gaps' },
  { key: 'notes', href: '/staff-centre/platform/notes', label: 'Notes', icon: 'notes', blurb: 'Their own private notes' },
  // Fleets and Rides and Commerce also need fleet_access() in the database (Team Management → Fleet and Rides level); this tick decides whether they see the link at all.
  { key: 'fleet', href: '/fleet', label: 'Fleets and Rides', icon: 'car', blurb: 'The taxi and ride business' },
  { key: 'commerce', href: '/commerce', label: 'Commerce', icon: 'cart', blurb: 'eBay dropshipping' },
]
export const PERSONAL_TABS: { href: string; label: string; icon: string }[] = [
  { href: '/staff-centre/platform/day', label: 'Dashboard', icon: 'home' },
  { href: '/staff-centre/platform/money', label: 'My Money', icon: 'calculator' },
  { href: '/staff-centre/platform/mail', label: 'My Email', icon: 'mail' },
]
// The left menu shows ONE personal tab. My Money, My Email and Notes are tabs inside it; their own paths stay in PERSONAL_TABS so they are still owner-only.
export const PERSONAL_MENU = PERSONAL_TABS.slice(0, 1)
export const INTERNAL_KEYS = INTERNAL_TABS.map(t => t.key)
export const tabByKey = (k: string) => INTERNAL_TABS.find(t => t.key === k)
export const tabKeyForPath = (pathname: string) =>
  INTERNAL_TABS.find(t => pathname === t.href || pathname.startsWith(t.href + '/'))?.key ?? null
export const isPersonalPath = (pathname: string) => PERSONAL_TABS.some(t => pathname === t.href || pathname.startsWith(t.href + '/'))
// What a staff member may open: the keys the owner ticked, limited to tabs that exist.
export const grantedKeys = (v: unknown): string[] => Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && INTERNAL_KEYS.includes(k)) : []
