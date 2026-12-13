// Cyber Center → Properties. Owner only; the caller has already checked (requireOwner / isPlatformOwnerEmail).
// A security record points at an EXISTING unit and never copies it: short stays are properties.id, tenancies are pm_units.id.
// Bookings, leases, tenants and deals are read live, so a changed checkout date or a new lease updates the checks by itself.
// Tasks: a check that falls due makes one task in Staff Centre → Tasks (staff_tasks); finishing the task ticks the check and
// ticking the check finishes the task. Same source for the Cyber Center page, the unit badge, the Dashboard tile and both AIs.
import { serviceClient as db } from '@/lib/admin-auth'
import { isMissingTable } from '@/lib/cyber'
import { aiAlert } from '@/lib/push'
import { CHECKS, STAY_LABEL, checksFor, effective, scoreOf, isAtRisk, type StayType, type CheckStatus, type StoredCheck } from '@/lib/cyber-unit-checks'

const STAYS: StayType[] = ['short_stay', 'tenancy', 'mixed']
const s = (v: any, max: number) => String(v ?? '').trim().slice(0, max)
const today = () => new Date().toISOString().slice(0, 10)
const addDays = (iso: string, d: number) => new Date(new Date(iso).getTime() + d * 86400000).toISOString().slice(0, 10)

export type UnitCheck = { key: string; label: string; help: string; status: CheckStatus; due: string | null; note: string | null; checked_at: string | null; task_id: string | null; trigger: string }
export type UnitRow = {
  id: string; unit_kind: 'property' | 'pm_unit'; unit_ref: string; stay_type: StayType
  name: string; address: string | null; building: string | null
  score: number; open: number; due: number; atRisk: boolean
  links: { property?: string; tenant?: string; lease?: string; deals: number; lastBooking?: string; nextBooking?: string }
  checks: UnitCheck[]
}
export type Candidate = { unit_kind: 'property' | 'pm_unit'; unit_ref: string; name: string; address: string | null; stay_type: StayType }
export type UnitsData = { units: UnitRow[]; candidates: Candidate[]; needsMigration: boolean; summary: UnitsSummary }
export type UnitsSummary = { tracked: number; atRisk: number; avgScore: number | null; openIssues: number; locksDue: number }

const empty = (needs: boolean): UnitsData => ({ units: [], candidates: [], needsMigration: needs, summary: { tracked: 0, atRisk: 0, avgScore: null, openIssues: 0, locksDue: 0 } })

export async function cyberUnitsData(biz: string): Promise<UnitsData> {
  const sec = await db.from('cyber_unit_security').select('id,unit_kind,unit_ref,stay_type,created_at').eq('business_id', biz).order('created_at', { ascending: true }).limit(500)
  if (sec.error) return empty(isMissingTable(sec.error))
  const rows = (sec.data ?? []) as any[]
  const [props, pmUnits, pmProps, tenants] = await Promise.all([
    db.from('properties').select('id,name,address').eq('user_id', biz).is('ended_at', null).limit(1000),
    db.from('pm_units').select('id,unit_number,property_id,tenant_id,lease_start,lease_end,status').eq('user_id', biz).limit(2000),
    db.from('pm_properties').select('id,name,address').eq('user_id', biz).limit(1000),
    db.from('pm_tenants').select('id,name').eq('user_id', biz).limit(3000),
  ])
  const P = new Map(((props.data ?? []) as any[]).map(x => [x.id, x])), U = new Map(((pmUnits.data ?? []) as any[]).map(x => [x.id, x]))
  const PP = new Map(((pmProps.data ?? []) as any[]).map(x => [x.id, x])), T = new Map(((tenants.data ?? []) as any[]).map(x => [x.id, x]))

  const ids = rows.map(r => r.id)
  const chk = ids.length ? await db.from('cyber_unit_checks').select('unit_id,key,status,note,checked_at,task_id').eq('business_id', biz).in('unit_id', ids).limit(10000) : { data: [] as any[] }
  const byUnit = new Map<string, StoredCheck[]>()
  for (const c of ((chk.data ?? []) as any[])) { const a = byUnit.get(c.unit_id) ?? []; a.push(c); byUnit.set(c.unit_id, a) }

  const propIds = rows.filter(r => r.unit_kind === 'property').map(r => r.unit_ref)
  const bk = propIds.length ? await db.from('bookings').select('property_id,check_in,check_out,status').in('property_id', propIds).neq('status', 'cancelled').limit(5000) : { data: [] as any[] }
  const t = today()
  const lastOut = new Map<string, string>(), nextIn = new Map<string, string>()
  for (const b of ((bk.data ?? []) as any[])) {
    const o = String(b.check_out ?? '').slice(0, 10), i = String(b.check_in ?? '').slice(0, 10)
    if (o && o <= t && (lastOut.get(b.property_id) ?? '') < o) lastOut.set(b.property_id, o)
    if (i && i >= t && (!nextIn.get(b.property_id) || nextIn.get(b.property_id)! > i)) nextIn.set(b.property_id, i)
  }
  const linkIds = new Set<string>(rows.flatMap(r => r.unit_kind === 'property' ? [r.unit_ref] : [U.get(r.unit_ref)?.property_id].filter(Boolean)))
  const deals = linkIds.size ? await db.from('investment_deals').select('property_id').eq('user_id', biz).in('property_id', [...linkIds]).limit(2000) : { data: [] as any[] }
  const dealCount = new Map<string, number>()
  for (const d of ((deals.data ?? []) as any[])) dealCount.set(d.property_id, (dealCount.get(d.property_id) ?? 0) + 1)

  const units: UnitRow[] = []
  for (const r of rows) {
    const stay = (STAYS.includes(r.stay_type) ? r.stay_type : 'short_stay') as StayType
    let name = '', address: string | null = null, building: string | null = null, leaseStart: string | null = null
    const links: UnitRow['links'] = { deals: 0 }
    if (r.unit_kind === 'property') {
      const p = P.get(r.unit_ref); if (!p) continue
      name = p.name ?? 'Property'; address = p.address ?? null; links.property = name
      links.deals = dealCount.get(r.unit_ref) ?? 0
      if (lastOut.get(r.unit_ref)) links.lastBooking = lastOut.get(r.unit_ref)
      if (nextIn.get(r.unit_ref)) links.nextBooking = nextIn.get(r.unit_ref)
    } else {
      const u = U.get(r.unit_ref); if (!u) continue
      const pp = PP.get(u.property_id)
      name = `${pp?.name ?? 'Property'}, Unit ${u.unit_number ?? ''}`.trim(); address = pp?.address ?? null; building = pp?.name ?? null
      leaseStart = u.lease_start ? String(u.lease_start).slice(0, 10) : null
      links.property = pp?.name; links.tenant = u.tenant_id ? T.get(u.tenant_id)?.name : undefined
      links.lease = u.lease_start || u.lease_end ? `${u.lease_start ?? '?'} to ${u.lease_end ?? 'open'}` : undefined
      links.deals = dealCount.get(u.property_id) ?? 0
    }
    const defs = checksFor(stay), stored = byUnit.get(r.id) ?? []
    const ctx = { lastCheckout: r.unit_kind === 'property' ? lastOut.get(r.unit_ref) ?? null : null, leaseStart }
    const eff = defs.map(d => effective(d, stored.find(x => x.key === d.key), ctx, t))
    const checks: UnitCheck[] = defs.map(d => {
      const e = eff.find(x => x.key === d.key)!, st = stored.find(x => x.key === d.key)
      return { key: d.key, label: d.label, help: d.help, status: e.status, due: e.due, note: st?.note ?? null, checked_at: st?.checked_at ?? null, task_id: st?.task_id ?? null, trigger: d.trigger }
    })
    const score = scoreOf(defs, eff), due = eff.filter(e => e.due).length
    units.push({ id: r.id, unit_kind: r.unit_kind, unit_ref: r.unit_ref, stay_type: stay, name, address, building, score, open: eff.filter(e => e.status === 'open').length, due, atRisk: isAtRisk(score, due), links, checks })
  }

  const tracked = new Set(rows.map(r => r.unit_kind + ':' + r.unit_ref))
  const candidates: Candidate[] = [
    ...((props.data ?? []) as any[]).filter(p => !tracked.has('property:' + p.id)).map(p => ({ unit_kind: 'property' as const, unit_ref: p.id, name: p.name ?? 'Property', address: p.address ?? null, stay_type: 'short_stay' as StayType })),
    ...((pmUnits.data ?? []) as any[]).filter(u => !tracked.has('pm_unit:' + u.id)).map(u => ({ unit_kind: 'pm_unit' as const, unit_ref: u.id, name: `${PP.get(u.property_id)?.name ?? 'Property'}, Unit ${u.unit_number ?? ''}`.trim(), address: PP.get(u.property_id)?.address ?? null, stay_type: 'tenancy' as StayType })),
  ]
  const locksDue = units.reduce((a, u) => a + u.checks.filter(c => (c.key === 'lock_checkout' || c.key === 'lock_movein') && c.due).length, 0)
  const summary: UnitsSummary = { tracked: units.length, atRisk: units.filter(u => u.atRisk).length, avgScore: units.length ? Math.round(units.reduce((a, u) => a + u.score, 0) / units.length) : null, openIssues: units.reduce((a, u) => a + u.open, 0), locksDue }
  return { units, candidates, needsMigration: false, summary }
}

// Start tracking a unit. The unit must be the owner's own record; nothing is copied from it.
export async function cyberUnitAdd(biz: string, raw: any) {
  const kind = raw?.unit_kind === 'pm_unit' ? 'pm_unit' : raw?.unit_kind === 'property' ? 'property' : ''
  const ref = s(raw?.unit_ref, 64)
  if (!kind || !ref) return { error: 'Say which unit' }
  const own = await db.from(kind === 'property' ? 'properties' : 'pm_units').select('id').eq('id', ref).eq('user_id', biz).limit(1)
  if (own.error || !own.data?.length) return { error: 'That unit is not one of yours' }
  const stay = (STAYS.includes(raw?.stay_type) ? raw.stay_type : kind === 'property' ? 'short_stay' : 'tenancy') as StayType
  const ins = await db.from('cyber_unit_security').insert({ business_id: biz, unit_kind: kind, unit_ref: ref, stay_type: stay }).select('id').single()
  if (ins.error) return { error: /duplicate|unique/i.test(ins.error.message) ? 'That unit is already tracked' : ins.error.message }
  await db.from('cyber_unit_checks').insert(checksFor(stay).map(c => ({ business_id: biz, unit_id: ins.data.id, key: c.key, status: 'open' })))
  return { id: ins.data.id as string, error: undefined as string | undefined }
}

export async function cyberUnitSetType(biz: string, id: string, stay: string) {
  if (!STAYS.includes(stay as StayType)) return { error: 'Type must be short_stay, tenancy or mixed' }
  const u = await db.from('cyber_unit_security').update({ stay_type: stay }).eq('business_id', biz).eq('id', id).select('id')
  if (u.error || !u.data?.length) return { error: u.error?.message ?? 'Unit not found' }
  const have = await db.from('cyber_unit_checks').select('key').eq('unit_id', id)
  const keys = new Set(((have.data ?? []) as any[]).map(x => x.key))
  const add = checksFor(stay as StayType).filter(c => !keys.has(c.key)).map(c => ({ business_id: biz, unit_id: id, key: c.key, status: 'open' }))
  if (add.length) await db.from('cyber_unit_checks').insert(add)
  return { error: undefined as string | undefined }
}

export async function cyberUnitRemove(biz: string, id: string) {
  const { error } = await db.from('cyber_unit_security').delete().eq('business_id', biz).eq('id', id)
  return { error: error?.message }
}

// Tick or untick one check. Ticking it finishes its task, so the two always agree.
export async function cyberUnitCheckSet(biz: string, id: string, key: string, status: string, note?: string) {
  if (!['ok', 'open', 'na'].includes(status)) return { error: 'Status must be ok, open or na' }
  if (!CHECKS.some(c => c.key === key)) return { error: 'Unknown check' }
  const own = await db.from('cyber_unit_security').select('id').eq('business_id', biz).eq('id', id).limit(1)
  if (!own.data?.length) return { error: 'Unit not found' }
  const cur = await db.from('cyber_unit_checks').select('task_id').eq('unit_id', id).eq('key', key).maybeSingle()
  const now = new Date().toISOString()
  const patch: any = { business_id: biz, unit_id: id, key, status, checked_at: status === 'ok' ? now : null }
  if (note !== undefined) patch.note = s(note, 500) || null
  if (status === 'ok' && cur.data?.task_id) { await db.from('staff_tasks').update({ status: 'Done' }).eq('user_id', biz).eq('id', cur.data.task_id); patch.task_id = null }
  const { error } = await db.from('cyber_unit_checks').upsert(patch, { onConflict: 'unit_id,key' })
  return { error: error?.message }
}

// Keep tasks and checks in step. Safe to run as often as you like (page load, hourly job, AI call).
export async function cyberUnitsSync(biz: string) {
  const d = await cyberUnitsData(biz)
  if (d.needsMigration) return { created: 0, ticked: 0 }
  const t = today()
  let created = 0, ticked = 0
  const withTask = d.units.flatMap(u => u.checks.filter(c => c.task_id).map(c => ({ u, c })))
  if (withTask.length) {
    const tasks = await db.from('staff_tasks').select('id,status').eq('user_id', biz).in('id', withTask.map(x => x.c.task_id!))
    const done = new Set(((tasks.data ?? []) as any[]).filter(x => x.status === 'Done').map(x => x.id))
    const gone = new Set(withTask.map(x => x.c.task_id!).filter(id => !((tasks.data ?? []) as any[]).some(x => x.id === id)))
    for (const { u, c } of withTask) {
      if (done.has(c.task_id!)) { await db.from('cyber_unit_checks').update({ status: 'ok', checked_at: new Date().toISOString(), task_id: null }).eq('unit_id', u.id).eq('key', c.key); ticked++ }
      else if (gone.has(c.task_id!)) await db.from('cyber_unit_checks').update({ task_id: null }).eq('unit_id', u.id).eq('key', c.key)
    }
  }
  const fresh = ticked || withTask.length ? await cyberUnitsData(biz) : d
  for (const u of fresh.units) for (const c of u.checks) {
    if (c.status !== 'open' || c.trigger === 'once' || c.task_id) continue
    const ins = await db.from('staff_tasks').insert({ user_id: biz, title: `Security: ${u.name}, ${c.label}`.slice(0, 200), status: 'At risk', due_date: addDays(t, 2), notes: `${c.due ?? 'Due now'}. ${c.help} (Cyber Center → Properties)` }).select('id').single()
    if (ins.error || !ins.data) continue
    await db.from('cyber_unit_checks').update({ task_id: ins.data.id }).eq('unit_id', u.id).eq('key', c.key)
    created++
  }
  if (created) await aiAlert(biz, 'Security checks due on your units', `${created} unit security check${created === 1 ? '' : 's'} came due and ${created === 1 ? 'is' : 'are'} in Tasks.`, '/staff-centre/platform/cyber#cyber-properties').catch(() => {})
  return { created, ticked }
}

// Short text for The Holy Trinity and The Holy Ghost. Owner only.
export async function cyberUnitsText(biz: string): Promise<string> {
  const d = await cyberUnitsData(biz)
  if (d.needsMigration) return 'Unit security is not switched on yet (run migrations/cyber-unit-security.sql).'
  if (!d.units.length) return `No units are tracked yet. ${d.candidates.length} units could be added in Cyber Center → Properties.`
  const lines = d.units.map(u => `- ${u.name} [id ${u.id}] ${STAY_LABEL[u.stay_type]}, score ${u.score}%, ${u.open} open${u.due ? `, ${u.due} due now` : ''}${u.checks.filter(c => c.status === 'open').slice(0, 4).map(c => `\n    · ${c.label} (key ${c.key})${c.due ? ': ' + c.due : ''}`).join('')}`)
  return `Unit security: ${d.summary.tracked} units tracked, ${d.summary.atRisk} at risk, average score ${d.summary.avgScore}%, ${d.summary.locksDue} lock codes due.\n${lines.join('\n')}`
}
