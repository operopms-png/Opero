// Cyber Center → Properties: the security checklist for a unit. Pure rules, no database, so the page and the server share them.
// A check is "done" only when a person (or an AI on their say-so) ticks it. Locks, routers and cameras cannot be read by
// the portal, so nothing here claims a device is secure by itself.
export type StayType = 'short_stay' | 'tenancy' | 'mixed'
export type CheckStatus = 'ok' | 'open' | 'na'
export type Trigger = 'once' | 'checkout' | 'movein' | 'every90'

export type CheckDef = {
  key: string
  label: string
  help: string
  applies: 'short' | 'tenancy' | 'both'
  trigger: Trigger
  weight: number
}

export const STAY_LABEL: Record<StayType, string> = { short_stay: 'Short stay', tenancy: 'Tenancy', mixed: 'Mixed' }

export const CHECKS: CheckDef[] = [
  { key: 'lock_checkout', label: 'Lock code changed after the last guest', help: 'Change the door code or reset the smart lock as soon as a guest checks out, so a former guest cannot walk back in.', applies: 'short', trigger: 'checkout', weight: 3 },
  { key: 'wifi_guest', label: 'Guest Wi-Fi is separate from your own network', help: 'Use the router’s guest network so guests can never reach your own devices, cameras or files.', applies: 'short', trigger: 'once', weight: 2 },
  { key: 'booking_2fa', label: 'Booking account has two-step login on', help: 'Turn on two-step login on Airbnb, Booking.com and your channel manager. Stolen booking accounts are how guests get scammed in your name.', applies: 'short', trigger: 'once', weight: 3 },
  { key: 'guest_data', label: 'Guest details kept in the portal only', help: 'Passports, IDs and card details are never kept in chats, photos or email threads.', applies: 'short', trigger: 'once', weight: 2 },
  { key: 'lock_movein', label: 'Lock code or keys changed at move-in', help: 'New code or re-keyed lock before the tenant moves in. Keep a record of who holds keys.', applies: 'tenancy', trigger: 'movein', weight: 3 },
  { key: 'tenant_data', label: 'Tenant ID and documents stored in the portal only', help: 'References, IDs and bank details sit in the tenant record, not in personal phones or chat apps.', applies: 'tenancy', trigger: 'once', weight: 2 },
  { key: 'rent_bank', label: 'Rent bank details confirmed by phone', help: 'Any request to change where rent is paid is confirmed by phone on a number you already hold. This is the most common property scam.', applies: 'tenancy', trigger: 'once', weight: 3 },
  { key: 'review90', label: '90-day security review', help: 'Every 90 days: check who has keys and codes, the Wi-Fi, the cameras and the router.', applies: 'tenancy', trigger: 'every90', weight: 2 },
  { key: 'router_admin', label: 'Router admin password changed from the factory one', help: 'The password on the router’s own settings page, not the Wi-Fi password. Factory ones are public.', applies: 'both', trigger: 'once', weight: 3 },
  { key: 'cameras_outside', label: 'Cameras only outside, none inside', help: 'No camera in bedrooms, bathrooms or living areas. Disclose outside cameras in the listing or tenancy.', applies: 'both', trigger: 'once', weight: 3 },
  { key: 'firmware', label: 'Router and camera updates installed', help: 'Install the latest firmware. Old firmware is how routers and cameras get taken over.', applies: 'both', trigger: 'every90', weight: 2 },
]

export function checksFor(t: StayType): CheckDef[] {
  return CHECKS.filter(c => c.applies === 'both' || (t === 'mixed') || (t === 'short_stay' && c.applies === 'short') || (t === 'tenancy' && c.applies === 'tenancy'))
}

export type Ctx = { lastCheckout: string | null; leaseStart: string | null }
export type StoredCheck = { key: string; status: CheckStatus; checked_at: string | null; note?: string | null; task_id?: string | null }
export type Effective = { key: string; status: CheckStatus; due: string | null }

const DAY = 86400000
const day = (iso: string | null) => (iso ?? '').slice(0, 10)

// What the checklist says today. A stored tick stays good until the thing that makes it due happens again.
export function effective(def: CheckDef, row: StoredCheck | undefined, ctx: Ctx, today: string): Effective {
  const st: CheckStatus = row?.status ?? 'open'
  if (st === 'na') return { key: def.key, status: 'na', due: null }
  const done = st === 'ok' ? day(row?.checked_at ?? null) : ''
  if (def.trigger === 'checkout') {
    if (ctx.lastCheckout && ctx.lastCheckout <= today && (!done || done < ctx.lastCheckout)) return { key: def.key, status: 'open', due: `Guest checked out ${ctx.lastCheckout}` }
    return { key: def.key, status: st === 'ok' || !ctx.lastCheckout ? 'ok' : 'open', due: null }
  }
  if (def.trigger === 'movein') {
    if (ctx.leaseStart && ctx.leaseStart <= today && (!done || done < ctx.leaseStart)) return { key: def.key, status: 'open', due: `Lease started ${ctx.leaseStart}` }
    return { key: def.key, status: st === 'ok' || !ctx.leaseStart ? 'ok' : 'open', due: null }
  }
  if (def.trigger === 'every90') {
    if (!done) return { key: def.key, status: 'open', due: 'Not checked yet' }
    const age = Math.floor((new Date(today).getTime() - new Date(done).getTime()) / DAY)
    return age > 90 ? { key: def.key, status: 'open', due: `Last checked ${done}` } : { key: def.key, status: 'ok', due: null }
  }
  return { key: def.key, status: st, due: null }
}

// Weighted share of the checks that apply and are ticked. A unit with nothing applicable scores 100.
export function scoreOf(defs: CheckDef[], eff: Effective[]): number {
  let tot = 0, ok = 0
  for (const d of defs) {
    const e = eff.find(x => x.key === d.key)
    if (!e || e.status === 'na') continue
    tot += d.weight
    if (e.status === 'ok') ok += d.weight
  }
  return tot ? Math.round((ok / tot) * 100) : 100
}

export const RISK_BELOW = 70
export const isAtRisk = (score: number, due: number) => score < RISK_BELOW || due > 0
