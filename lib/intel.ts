// Property Intelligence (Real Estate Intelligence, Jamaica first): developments, land and planning records found by people or by the
// search agent. Server-only. Every record has a source link and a verification status; AI finds always start Unverified, and a person
// moves them to Verified only after checking the source. Every status change is written to intel_verifications (who, when, why).
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaudeWithSearch } from '@/lib/claude'
import type { Caller } from '@/lib/mailbox'

export const KINDS = ['Development', 'Land', 'Planning application', 'Government project', 'Opportunity']
export const STAGES = ['Idea', 'Planned', 'Approved', 'Under construction', 'Completed', 'Stalled']
export const VERIFY = ['Unverified', 'Source confirmed', 'Verified', 'Disputed', 'Archived']
export const ADMIN_ONLY = ['Verified', 'Disputed', 'Archived']
export const SOURCE_SEED: { name: string; owner: string; kind: string; access_method: string; requires_paid: boolean; reliability: string; notes: string }[] = [
  { name: 'National Land Agency (NLA)', owner: 'Government of Jamaica', kind: 'Government', access_method: 'Public search and paid services', requires_paid: true, reliability: 'High', notes: 'Titles, deposited plans, registered instruments. Paid services are left for a person.' },
  { name: 'National Housing Trust (NHT)', owner: 'Government of Jamaica', kind: 'Government', access_method: 'Public announcements', requires_paid: false, reliability: 'High', notes: 'Housing developments and land proposals.' },
  { name: 'Housing Agency of Jamaica (HAJ)', owner: 'Government of Jamaica', kind: 'Government', access_method: 'Public announcements', requires_paid: false, reliability: 'High', notes: 'Government housing projects and sales.' },
  { name: 'NEPA', owner: 'Government of Jamaica', kind: 'Planning', access_method: 'Public notices', requires_paid: false, reliability: 'High', notes: 'Environmental permits and development applications.' },
  { name: 'Municipal corporations and parish councils', owner: 'Local government', kind: 'Planning', access_method: 'Public notices, in person', requires_paid: false, reliability: 'Medium', notes: 'Planning applications and approvals by parish.' },
  { name: 'STATIN', owner: 'Statistical Institute of Jamaica', kind: 'Statistics', access_method: 'Public reports', requires_paid: false, reliability: 'High', notes: 'Population and construction statistics.' },
  { name: 'Developer announcements', owner: 'Developers', kind: 'Developer', access_method: 'Public websites and social media', requires_paid: false, reliability: 'Low', notes: 'Marketing claims: always check against a government source.' },
  { name: 'Agent and portal listings', owner: 'Agents', kind: 'Listings', access_method: 'Public listing sites', requires_paid: false, reliability: 'Low', notes: 'Asking prices only, not sale prices.' },
  { name: 'JAMPROP and registered transaction data', owner: 'NLA', kind: 'Transactions', access_method: 'Paid subscription', requires_paid: true, reliability: 'High', notes: 'Registered sale prices. Paid: a person must obtain it.' },
]
export const AGENT_LIST: { key: string; name: string; does: string; runs: 'search' | 'check' | 'report' | 'live' }[] = [
  { key: 'developments', name: 'Development Discovery Agent', does: 'Finds new and ongoing developments from public sources.', runs: 'search' },
  { key: 'land', name: 'Land Listing Agent', does: 'Finds publicly advertised land for sale.', runs: 'search' },
  { key: 'government', name: 'Government Land Agent', does: 'Finds government land, housing and infrastructure releases.', runs: 'search' },
  { key: 'planning', name: 'Planning Monitor Agent', does: 'Finds planning applications and approvals.', runs: 'search' },
  { key: 'checks', name: 'Verification and Duplicate Agent', does: 'Flags records with no source or not checked for 90 days, and possible duplicates.', runs: 'check' },
  { key: 'market', name: 'Market Price Agent', does: 'Per-parish figures from advertised prices; computed live in Market Analytics.', runs: 'live' },
  { key: 'report', name: 'Reporting Agent', does: 'Writes the weekly intelligence report from the records and saves it in Research Documents.', runs: 'report' },
  { key: 'audit', name: 'Audit Trail', does: 'Every status change and data change, with who and when; shown below.', runs: 'live' },
]
export const AGENTS: Record<string, string> = {
  developments: 'Search the public web for real property developments and housing projects in Jamaica (developer, parish, units, stage, price).',
  planning: 'Search the public web for real Jamaican planning applications and approvals (NEPA, parish councils, municipal corporations) for land and property.',
  government: 'Search the public web for real Jamaican government land, housing and infrastructure projects that affect property areas (NHT, HAJ, NLA, NWA).',
  land: 'Search the public web for real land and development sites being sold or offered in Jamaica, with parish, acres and price.',
}
const key = (t: string, l?: string) => `${t}|${l || ''}`.toLowerCase().replace(/[^a-z0-9|]/g, '')

async function seedSources(biz: string) {
  const { count } = await db.from('intel_sources').select('id', { count: 'exact', head: true }).eq('business_id', biz)
  if (count) return
  await db.from('intel_sources').insert(SOURCE_SEED.map(x => ({ business_id: biz, ...x, url: null, frequency_days: 7, status: 'active' })))
}

export async function listIntel(biz: string) {
  await seedSources(biz).catch(() => {})
  const [r, s, a, d, t] = await Promise.all([
    db.from('intel_records').select('id,kind,title,parish,location,developer,category,stage,units,acres,price,currency,reference,source_url,source_name,verification,verification_note,last_verified_at,assigned_to,created_by_ai,details,created_at').eq('business_id', biz).is('archived_at', null).order('created_at', { ascending: false }).limit(600),
    db.from('intel_sources').select('*').eq('business_id', biz).order('name').limit(200),
    db.from('intel_alerts').select('id,record_id,kind,text,created_at,read_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(60),
    db.from('intel_documents').select('id,record_id,kind,title,url,created_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(100),
    db.from('intel_tasks').select('agent,status,summary,found,added,error,started_at').eq('business_id', biz).order('started_at', { ascending: false }).limit(10),
  ])
  const [v, o] = await Promise.all([
    db.from('intel_verifications').select('record_id,from_status,to_status,note,by_who,created_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(60),
    db.from('intel_observations').select('record_id,field,old_value,new_value,created_by,created_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(60),
  ])
  const lat = await db.from('intel_records').select('id,lat,lng,boundary').eq('business_id', biz).is('archived_at', null).not('lat', 'is', null).limit(600)
  const pos = new Map((lat.data ?? []).map((x: any) => [x.id, x]))
  const records = (r.data ?? []).map((x: any) => ({ ...x, lat: pos.get(x.id)?.lat ?? null, lng: pos.get(x.id)?.lng ?? null, boundary: pos.get(x.id)?.boundary ?? null }))
  return { records, sources: s.data ?? [], alerts: a.data ?? [], documents: d.data ?? [], runs: t.data ?? [], audit: { status: v.data ?? [], data: o.data ?? [] } }
}

export async function intelSummary(biz: string): Promise<string> {
  const { records, alerts } = await listIntel(biz)
  if (!records.length) return ''
  const v = (s: string) => (records as any[]).filter(r => r.verification === s).length
  return `## Property Intelligence (Real Estate Intelligence, Property Intelligence; Jamaica; AI finds are Unverified until a person checks the source)\n${records.length} records: ${v('Verified')} verified, ${v('In review')} in review, ${v('Unverified')} unverified, ${v('Rejected')} rejected. ${(alerts as any[]).filter(a => !a.read_at).length} unread alerts.\n` +
    (records as any[]).slice(0, 20).map(r => `- ${r.title} (${r.kind}${r.parish ? ', ' + r.parish : ''}${r.stage ? ', ' + r.stage : ''}${r.units ? ', ' + r.units + ' units' : ''}): ${r.verification}${r.source_url ? '' : ', NO source link'}`).join('\n')
}

export async function saveRecord(c: Caller, i: any): Promise<{ ok: true; id: string; summary: string } | { ok: false; error: string }> {
  const row: Record<string, any> = {}
  for (const f of ['kind', 'title', 'parish', 'location', 'developer', 'category', 'stage', 'units', 'acres', 'price', 'currency', 'reference', 'authority', 'source_url', 'source_name', 'assigned_to'])
    if (i[f] !== undefined) row[f] = i[f] === '' ? null : i[f]
  if (row.kind && !KINDS.includes(row.kind)) return { ok: false, error: `Kind must be one of ${KINDS.join(', ')}.` }
  if (row.stage && !STAGES.includes(row.stage)) return { ok: false, error: `Stage must be one of ${STAGES.join(', ')}.` }
  for (const f of ['units', 'acres', 'price']) if (row[f] != null && !Number.isFinite(Number(row[f]))) return { ok: false, error: `${f} must be a number.` }
  if (i.id) {
    const { data: old } = await db.from('intel_records').select('*').eq('id', i.id).eq('business_id', c.businessId).maybeSingle()
    if (!old) return { ok: false, error: 'Record not found.' }
    const watched = ['price', 'stage', 'units', 'acres', 'source_url']
    const changed = watched.filter(f => f in row && String(row[f] ?? '') !== String(old[f] ?? ''))
    for (const f of changed) await db.from('intel_observations').insert({ business_id: c.businessId, record_id: i.id, field: f, old_value: old[f] == null ? null : String(old[f]), new_value: row[f] == null ? null : String(row[f]), observed_on: new Date().toISOString().slice(0, 10), created_by: c.name || c.email })
    if (changed.length && old.verification === 'Verified') {
      row.verification = 'Source confirmed'; row.last_verified_at = null
      await db.from('intel_verifications').insert({ business_id: c.businessId, record_id: i.id, action: 'changed', from_status: 'Verified', to_status: 'Source confirmed', note: `${changed.join(', ')} changed after verification`, by_who: c.name || c.email })
    }
    const { error } = await db.from('intel_records').update({ ...row, updated_at: new Date().toISOString() }).eq('id', i.id).eq('business_id', c.businessId)
    return error ? { ok: false, error: error.message } : { ok: true, id: i.id, summary: row.verification === 'Source confirmed' ? 'Record updated and moved back to Source confirmed' : 'Record updated' }
  }
  if (!row.source_url && !i.allowNoSource) return { ok: false, error: 'A source link is required for every record.' }
  if (!row.title) return { ok: false, error: 'Give the record a title.' }
  row.kind = row.kind || 'Development'; row.currency = row.currency || 'JMD'
  row.dedupe_key = key(row.title, row.location || row.parish)
  const { data: dup } = await db.from('intel_records').select('id').eq('business_id', c.businessId).eq('dedupe_key', row.dedupe_key).is('archived_at', null).limit(1)
  if (dup?.length) return { ok: false, error: 'That record is already in Property Intelligence.' }
  const { data, error } = await db.from('intel_records').insert({ business_id: c.businessId, created_by: c.name || c.email, verification: 'Unverified', first_seen_at: new Date().toISOString(), ...row }).select('id').single()
  return error || !data ? { ok: false, error: error?.message || 'Could not save' } : { ok: true, id: data.id, summary: `${row.title} added as Unverified` }
}

// Moves a record along the verification steps. Verified needs a source link; Rejected needs a reason. Always logged.
export async function setVerification(c: Caller, id: string, to: string, note?: string): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  if (!VERIFY.includes(to)) return { ok: false, error: `Status must be one of ${VERIFY.join(', ')}.` }
  const { data: r } = await db.from('intel_records').select('id,title,verification,source_url').eq('id', id).eq('business_id', c.businessId).maybeSingle()
  if (!r) return { ok: false, error: 'Record not found.' }
  if (ADMIN_ONLY.includes(to) && !c.isAdmin) return { ok: false, error: 'Only an admin can mark a record Verified, Disputed or Archived.' }
  if (to === 'Verified' && !r.source_url) return { ok: false, error: 'Add the source link before marking a record Verified.' }
  if ((to === 'Disputed') && !String(note || '').trim()) return { ok: false, error: 'Say why it is disputed.' }
  const now = new Date().toISOString()
  await db.from('intel_records').update({ verification: to, verification_note: note || null, last_verified_at: to === 'Verified' ? now : null, updated_at: now }).eq('id', id)
  await db.from('intel_verifications').insert({ business_id: c.businessId, record_id: id, action: 'status', from_status: r.verification, to_status: to, note: note || null, by_who: c.name || c.email })
  if (to === 'Disputed') await db.from('intel_alerts').insert({ business_id: c.businessId, record_id: id, kind: 'disputed', text: `${r.title} was disputed: ${note}` })
  if (to === 'Archived') await db.from('intel_records').update({ archived_at: now }).eq('id', id)
  return { ok: true, summary: `${r.title}: ${r.verification} to ${to}` }
}

export async function runIntelAgent(c: Caller, agent: string, focus?: string): Promise<{ ok: true; found: number; added: number } | { ok: false; error: string }> {
  if (!c.isAdmin) return { ok: false, error: 'Only an admin can run the agents.' }
  if (agent === 'checks') return runChecks(c)
  if (agent === 'report') return runReport(c)
  if (!AGENTS[agent]) return { ok: false, error: `Agent must be one of ${Object.keys(AGENTS).join(', ')}.` }
  const { data: run } = await db.from('intel_tasks').insert({ business_id: c.businessId, agent, status: 'running', scope: focus || null, started_by: c.name || c.email }).select('id').single()
  const done = async (status: string, found: number, added: number, error?: string) => { if (run) await db.from('intel_tasks').update({ status, found, added, error: error || null, finished_at: new Date().toISOString(), summary: `${added} added of ${found} found` }).eq('id', run.id) }
  const sys = `${AGENTS[agent]}${focus ? ` Focus: ${focus}.` : ''} Reply with ONLY a JSON array (max 8) of objects with keys title, kind (one of ${KINDS.join(', ')}), parish, location, developer, stage (one of ${STAGES.join(', ')} or null), units (number or null), acres (number or null), price (number or null), source_url (the exact page), reference. Never invent a project, figure or link; use null when unknown. If you find nothing real, reply [].`
  const r = await callClaudeWithSearch(sys, 'Search now.', 2500)
  if (r.error || !r.text) { await done('failed', 0, 0, r.error); return { ok: false, error: r.error || 'No answer' } }
  let list: any[] = []
  try { const m = r.text.match(/\[[\s\S]*\]/); list = m ? JSON.parse(m[0]) : [] } catch { await done('failed', 0, 0, 'Could not read the result'); return { ok: false, error: 'The result could not be read. Try again.' } }
  let added = 0
  for (const x of list.slice(0, 8)) {
    if (!x?.title || !x?.source_url) continue
    const s = await saveRecord(c, { ...x, allowNoSource: false, kind: KINDS.includes(x.kind) ? x.kind : 'Development', stage: STAGES.includes(x.stage) ? x.stage : undefined, source_name: 'Web search' })
    if (s.ok) { added++; await db.from('intel_records').update({ created_by_ai: true }).eq('id', s.id); await db.from('intel_alerts').insert({ business_id: c.businessId, record_id: s.id, kind: 'new', text: `New find to check: ${x.title}` }) }
  }
  await done('done', list.length, added)
  return { ok: true, found: list.length, added }
}

// Flags records with no source, not checked for 90 days, or that look like duplicates (same title or same source link). Writes alerts only.
async function runChecks(c: Caller): Promise<{ ok: true; found: number; added: number }> {
  const { records } = await listIntel(c.businessId)
  const rs = records as any[]; const alerts: { record_id: string; text: string }[] = []
  const old = Date.now() - 90 * 86400000
  for (const r of rs) {
    if (!r.source_url) alerts.push({ record_id: r.id, text: `${r.title} has no source link` })
    else if (r.verification === 'Verified' && (!r.last_verified_at || new Date(r.last_verified_at).getTime() < old)) alerts.push({ record_id: r.id, text: `${r.title} was last verified over 90 days ago: check it again` })
  }
  const seen = new Map<string, any>()
  for (const r of rs) { const k = r.source_url || key(r.title, r.parish); if (seen.has(k)) alerts.push({ record_id: r.id, text: `${r.title} may duplicate ${seen.get(k).title}` }); else seen.set(k, r) }
  const { data: have } = await db.from('intel_alerts').select('record_id,text').eq('business_id', c.businessId).is('read_at', null)
  const fresh = alerts.filter(a => !(have ?? []).some((h: any) => h.record_id === a.record_id && h.text === a.text))
  if (fresh.length) await db.from('intel_alerts').insert(fresh.map(a => ({ business_id: c.businessId, record_id: a.record_id, kind: 'check', text: a.text })))
  await db.from('intel_tasks').insert({ business_id: c.businessId, agent: 'checks', status: 'done', found: alerts.length, added: fresh.length, summary: `${fresh.length} new alerts`, started_by: c.name || c.email, finished_at: new Date().toISOString() })
  return { ok: true, found: alerts.length, added: fresh.length }
}

// Weekly report: written only from the records on file, saved in Research Documents.
async function runReport(c: Caller): Promise<{ ok: true; found: number; added: number } | { ok: false; error: string }> {
  const { records } = await listIntel(c.businessId)
  const rs = records as any[]
  if (!rs.length) return { ok: false, error: 'There are no records to report on yet.' }
  const week = new Date(Date.now() - 7 * 86400000).toISOString()
  const facts = { total: rs.length, newThisWeek: rs.filter(r => r.created_at >= week).map(r => ({ title: r.title, kind: r.kind, parish: r.parish, stage: r.stage, verification: r.verification })).slice(0, 30), byStatus: Object.fromEntries(VERIFY.map(v => [v, rs.filter(r => r.verification === v).length])), noSource: rs.filter(r => !r.source_url).length }
  const { callClaude } = await import('./claude')
  const r = await callClaude('You write a short weekly property intelligence report for a Jamaican property company, from the JSON given. Use ONLY the figures given; never invent a project, price or date. Plain text, no emojis, under 200 words: what is new, what needs checking, and what is not yet verified.', JSON.stringify(facts), 500)
  if (r.error || !r.text) return { ok: false, error: r.error || 'No report written' }
  const first = rs[0]
  await db.from('intel_documents').insert({ business_id: c.businessId, record_id: first.id, kind: 'Weekly report', title: `Weekly report ${new Date().toISOString().slice(0, 10)}`, body: r.text.trim(), created_by: 'Reporting Agent' })
  return { ok: true, found: rs.length, added: 1 }
}

export async function placeRecord(c: Caller, id: string, lat: number, lng: number) {
  if (!(lat >= 17.5 && lat <= 18.7 && lng >= -78.5 && lng <= -76.1)) return { ok: false as const, error: 'That point is outside Jamaica.' }
  const { error } = await db.from('intel_records').update({ lat, lng, updated_at: new Date().toISOString() }).eq('id', id).eq('business_id', c.businessId)
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

// Area of a traced outline in acres (flat-earth approximation, fine at the size of a parcel). Indicative only.
export function outlineAcres(pts: [number, number][]) {
  const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540
  let a = 0
  for (let i = 0; i < pts.length; i++) { const [y1, x1] = pts[i], [y2, x2] = pts[(i + 1) % pts.length]; a += (x1 * kx) * (y2 * ky) - (x2 * kx) * (y1 * ky) }
  return Math.round(Math.abs(a) / 2 / 4046.8564224 * 100) / 100
}
export async function saveBoundary(c: Caller, id: string, points: any, setAcres = false) {
  if (points === null) { const { error } = await db.from('intel_records').update({ boundary: null, updated_at: new Date().toISOString() }).eq('id', id).eq('business_id', c.businessId); return error ? { ok: false as const, error: error.message } : { ok: true as const, acres: null } }
  const pts = (Array.isArray(points) ? points : []).map((p: any) => [Number(p?.[0]), Number(p?.[1])] as [number, number])
  if (pts.length < 3 || pts.length > 200 || pts.some(p => !(p[0] >= 17.5 && p[0] <= 18.7 && p[1] >= -78.5 && p[1] <= -76.1))) return { ok: false as const, error: 'Trace at least 3 points, all inside Jamaica.' }
  const acres = outlineAcres(pts)
  const row: any = { boundary: { points: pts, acres, traced_by: c.name || c.email, traced_at: new Date().toISOString() }, updated_at: new Date().toISOString() }
  if (setAcres) row.acres = acres
  const { error } = await db.from('intel_records').update(row).eq('id', id).eq('business_id', c.businessId)
  return error ? { ok: false as const, error: error.message } : { ok: true as const, acres }
}

export async function toggleSaved(c: Caller, id: string) {
  const { data: r } = await db.from('intel_records').select('saved_by').eq('id', id).eq('business_id', c.businessId).maybeSingle()
  if (!r) return { ok: false as const, error: 'Record not found.' }
  const cur: string[] = r.saved_by ?? []
  const next = cur.includes(c.uid) ? cur.filter(x => x !== c.uid) : [...cur, c.uid]
  await db.from('intel_records').update({ saved_by: next }).eq('id', id)
  return { ok: true as const }
}
