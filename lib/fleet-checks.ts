// Vehicle checks for Fleet and Rides (NOVOURQ own company only). Server-only.
// The list of checks lives here so the tab, The Holy Trinity and The Holy Ghost all use the same names.
// Nothing here talks to the checking services: a person (or the AI, told by a person) records what they found.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'

export const CHECK_TYPES = [
  'Auto Data Jamaica E-History',
  'Jamaica Constabulary Force (Stolen Motor Vehicle Unit)',
  'Auto Terminal Japan (import inspection and mileage)',
  'Jamaica Security Interests Registry',
  'Independent mechanic inspection',
]
export const CHECK_STATUS = ['Not yet checked', 'Passed', 'Failed', 'Needs a closer look']

// Same rule as fleet_access() in the database: only the NOVOURQ owner company; Admin and Co Founder get full access,
// other staff view only unless the admin set Fleet access for them; Partners and client companies get none.
export async function fleetLevel(c: Caller): Promise<'none' | 'view' | 'full'> {
  const { data: owner } = await db.rpc('fleet_owner_id')
  if (!owner || owner !== c.businessId) return 'none'
  if (c.uid === owner) return 'full'
  const { data: m } = await db.from('team_members').select('fleet_access,role,status').eq('user_id', owner).ilike('email', c.email).limit(5)
  const row = (m ?? []).find((x: any) => String(x.status ?? 'active').toLowerCase() === 'active')
  if (!row) return 'none'
  if (['none', 'view', 'full'].includes(row.fleet_access)) return row.fleet_access
  if (row.role === 'Admin' || row.role === 'Co Founder') return 'full'
  return row.role === 'Partner' ? 'none' : 'view'
}

type Row = { vehicle_id: string | null; check_type: string; status: string; checked_on: string | null }

// For each vehicle that is not sold, which of the five checks are Passed. A vehicle is "cleared" when all five have passed.
export function clearance(vehicles: { id: string; name: string; vin?: string | null; status?: string }[], rows: Row[]) {
  return vehicles.filter(v => v.status !== 'Sold').map(v => {
    const mine = rows.filter(r => r.vehicle_id === v.id)
    const latest = (t: string) => mine.filter(r => r.check_type === t).sort((a, b) => String(b.checked_on ?? '').localeCompare(String(a.checked_on ?? '')))[0]
    const per = CHECK_TYPES.map(t => ({ type: t, status: latest(t)?.status ?? 'Not yet checked' }))
    return { id: v.id, name: v.name, vin: v.vin ?? null, per, cleared: per.every(p => p.status === 'Passed'), failed: per.filter(p => p.status === 'Failed').map(p => p.type) }
  })
}

export async function fleetChecksSummary(c: Caller): Promise<string> {
  if ((await fleetLevel(c)) === 'none') return ''
  const [{ data: v }, { data: r }] = await Promise.all([
    db.from('fleet_vehicles').select('id,name,vin,status').eq('user_id', c.businessId),
    db.from('fleet_vehicle_checks').select('vehicle_id,check_type,status,checked_on').eq('user_id', c.businessId),
  ])
  const list = clearance(v ?? [], (r ?? []) as Row[])
  if (!list.length) return ''
  return '## Fleet and Rides, Vehicle checks (Fleet and Rides, Vehicles, Checks; five checks per car: ' + CHECK_TYPES.join('; ') + ')\n' +
    list.map(x => `- ${x.name}${x.vin ? ` (chassis ${x.vin})` : ' (NO chassis number saved)'}: ${x.cleared ? 'all five passed' : x.per.map(p => `${p.type.split(' (')[0]} ${p.status}`).join(', ')}${x.failed.length ? ' . FAILED: ' + x.failed.join(', ') : ''}`).join('\n') +
    '\nThe portal cannot run these checks itself; a person searches each service and records the result.'
}

// Records one check result. Needs full fleet access. Match the car by part of its name or plate.
export async function recordVehicleCheck(c: Caller, i: { vehicle: string; check: string; status: string; reference?: string; notes?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  if ((await fleetLevel(c)) !== 'full') return { ok: false, error: 'Only people with full Fleet and Rides access can record vehicle checks.' }
  const { data: vs } = await db.from('fleet_vehicles').select('id,name,registration').eq('user_id', c.businessId)
  const q = String(i.vehicle || '').toLowerCase().trim()
  const hits = (vs ?? []).filter((v: any) => q && (`${v.name} ${v.registration ?? ''}`.toLowerCase().includes(q)))
  if (hits.length !== 1) return { ok: false, error: hits.length ? `More than one car matches "${i.vehicle}". Ask which one.` : `No car matches "${i.vehicle}" in Fleet and Rides.` }
  const t = CHECK_TYPES.find(x => x.toLowerCase().includes(String(i.check || '').toLowerCase().trim()) && i.check)
  if (!t) return { ok: false, error: `Unknown check. Use one of: ${CHECK_TYPES.join('; ')}.` }
  const status = CHECK_STATUS.find(s => s.toLowerCase() === String(i.status || '').toLowerCase())
  if (!status) return { ok: false, error: `Status must be one of: ${CHECK_STATUS.join(', ')}.` }
  const { error } = await db.from('fleet_vehicle_checks').insert({ user_id: c.businessId, vehicle_id: hits[0].id, check_type: t, status, checked_on: new Date().toISOString().slice(0, 10), reference: i.reference || null, notes: i.notes || null })
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `${hits[0].name}: ${t} marked ${status}` }
}
