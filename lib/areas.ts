// Areas (Real Estate Intelligence → Areas): areas of Jamaica side by side. Public data only, with its source and date held beside each figure.
// Rent a month, the trend and "Ours" come from Market Rents (one source of truth, never copied). Server-only.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'
import { listRents, NAME } from '@/lib/market-rents'

export const SOURCE_SEED = [
  { name: 'STATIN census', covers: 'Households, housing, boundaries' },
  { name: 'OpenStreetMap (HDX)', covers: 'Roads, buildings, beaches, airport' },
  { name: 'Hurricane Melissa damage tags', covers: 'Damaged buildings, western Jamaica' },
  { name: 'AirROI', covers: 'Nights booked by month, Jul 2024 to Jun 2025' },
  { name: 'Rental listings (long term)', covers: 'Asking rents by area and bedrooms, saved monthly' },
]
const num = (v: any) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v))
const med = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export async function listAreas(biz: string) {
  const [{ data: areas }, { data: srcs }, rents] = await Promise.all([
    db.from('intel_areas').select('*').eq('business_id', biz).order('parish').order('name').limit(500),
    db.from('intel_area_sources').select('*').eq('business_id', biz),
    listRents(biz),
  ])
  const jm = rents.filter(r => r.country === 'Jamaica' && r.source !== 'published')
  const rows = (areas ?? []).map((a: any) => {
    const mine = jm.filter(r => r.parish === a.parish && (r.area || '').toLowerCase() === a.name.toLowerCase())
    const two = mine.filter(r => Number(r.bedrooms) === 2).map(r => Number(r.rent))
    const byM = new Map<string, number[]>(); for (const r of mine) { const m = String(r.observed_on ?? '').slice(0, 7); if (m) byM.set(m, [...(byM.get(m) ?? []), Number(r.rent)]) }
    const ms = [...byM.keys()].sort(); let change: number | null = null
    if (ms.length >= 2) { const x = med(byM.get(ms[ms.length - 1])!)!, y = med(byM.get(ms[ms.length - 2])!)!; if (y) change = Math.round((x - y) / y * 1000) / 10 }
    return { ...a, rent_2bed: med(two), rent_listings: mine.length, rent_change: change, ours: mine.filter(r => r.source === 'client_property').length }
  })
  const have = new Map((srcs ?? []).map((s: any) => [s.name, s]))
  const sources = SOURCE_SEED.map(s => ({ ...s, loaded_on: (have.get(s.name) as any)?.loaded_on ?? null, url: (have.get(s.name) as any)?.url ?? null }))
  return { areas: scoreAreas(rows), parishes: [...new Set(rows.map((r: any) => r.parish))], sources }
}

// Deal Analyser score out of 100: ranks areas only, never predicts what one property will earn. Only factors with real data count; the rest are shown as missing.
export const FACTORS = [
  { key: 'booked', label: 'Nights booked', w: 30 }, { key: 'rent', label: 'Long-term rent rising', w: 20 }, { key: 'households', label: 'Households growing', w: 15 },
  { key: 'near', label: 'Near beach, airport, hospital', w: 20 }, { key: 'damage', label: 'Less hurricane damage', w: 15 },
]
export function scoreAreas(rows: any[]) {
  const maxDmg = Math.max(0, ...rows.map(r => Number(r.damaged_buildings) || 0))
  const scored = rows.map(r => {
    const f: Record<string, number | null> = {
      booked: r.booked_busy != null || r.booked_low != null ? Math.min(1, ((Number(r.booked_busy ?? r.booked_low) + Number(r.booked_low ?? r.booked_busy)) / 2) / 70) : null,
      rent: r.rent_change != null ? Math.max(0, Math.min(1, (r.rent_change + 5) / 15)) : null,
      households: null,
      near: r.near_beach == null && r.near_airport == null && r.near_hospital == null ? null : ([r.near_beach, r.near_airport, r.near_hospital].filter(Boolean).length / 3),
      damage: r.damaged_buildings != null && maxDmg > 0 ? 1 - Number(r.damaged_buildings) / maxDmg : r.damaged_buildings != null ? 1 : null,
    }
    const used = FACTORS.filter(x => f[x.key] !== null); const w = used.reduce((s, x) => s + x.w, 0)
    const score = used.length >= 2 ? Math.round(used.reduce((s, x) => s + (f[x.key] as number) * x.w, 0) / w * 100) : null
    return { ...r, factors: f, score, factors_used: used.length }
  })
  const ranked = scored.filter(r => r.score !== null).sort((a, b) => b.score - a.score)
  return scored.map(r => ({ ...r, rank: r.score === null ? null : ranked.indexOf(ranked.find(x => x.id === r.id)!) + 1, ranked_of: ranked.length }))
}

export async function saveArea(c: Caller, i: any): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const parish = String(i.parish || '').trim(), name = String(i.name || '').trim()
  if (!parish || !name) return { ok: false, error: 'An area needs a parish and a name.' }
  const rec: any = { business_id: c.businessId, parish, name, updated_at: new Date().toISOString(), created_by: c.name || c.email }
  for (const k of ['households', 'booked_busy', 'booked_low', 'damaged_buildings']) if (k in i) rec[k] = num(i[k])
  for (const k of ['households_source', 'booked_source', 'damage_source', 'notes']) if (k in i) rec[k] = i[k] || null
  for (const k of ['households_on', 'booked_on', 'damage_on']) if (k in i) rec[k] = i[k] || null
  for (const k of ['near_beach', 'near_airport', 'near_hospital']) if (k in i) rec[k] = i[k] === null ? null : !!i[k]
  if (i.monthly_booked) rec.monthly_booked = i.monthly_booked
  const { error } = await db.from('intel_areas').upsert(rec, { onConflict: 'business_id,parish,name' })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${name}, ${parish} saved` }
}
export async function markSourceLoaded(c: Caller, name: string, on?: string, url?: string) {
  const { error } = await db.from('intel_area_sources').upsert({ business_id: c.businessId, name, loaded_on: on || new Date().toISOString().slice(0, 10), url: url || null }, { onConflict: 'business_id,name' })
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}
export async function removeArea(c: Caller, id: string) { const { error } = await db.from('intel_areas').delete().eq('id', id).eq('business_id', c.businessId); return error ? { ok: false as const, error: error.message } : { ok: true as const } }

export async function areasSummary(biz: string): Promise<string> {
  const { areas } = await listAreas(biz)
  if (!areas.length) return '## Areas (Real Estate Intelligence, Areas): none added yet'
  return '## Areas (Real Estate Intelligence, Areas; public data, scores rank areas only and do not predict what one property will earn)\n' + areas.slice(0, 40).map((a: any) =>
    `- ${a.name}, ${a.parish}: ${a.score !== null ? `score ${a.score}/100, rank ${a.rank} of ${a.ranked_of}` : 'not enough data to score'}; nights booked ${a.booked_busy ?? '?'}% busy, ${a.booked_low ?? '?'}% low; 2-bed rent ${a.rent_2bed ?? 'no listings'}; damaged buildings ${a.damaged_buildings ?? 'not loaded'}; ours ${a.ours}`).join('\n')
}
export { NAME }
