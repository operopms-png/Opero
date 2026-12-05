// Market Rents (Real Estate Intelligence): rents people actually saw or were published, kept per company, per area and bedroom count.
// Server-only. Published averages (source 'published') are kept apart from the company's own listing readings and never feed the median
// or the trend. Rents from Client Properties count once (source_ref = the property id), never as a second reading.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'

export const COUNTRIES = ['Jamaica', 'United Kingdom', 'United States']
// The table stores ISO codes (JM, GB, US); the portal shows names.
export const CODE: Record<string, string> = { Jamaica: 'JM', 'United Kingdom': 'GB', 'United States': 'US' }
export const NAME: Record<string, string> = { JM: 'Jamaica', GB: 'United Kingdom', US: 'United States', Jamaica: 'Jamaica', 'United Kingdom': 'United Kingdom', 'United States': 'United States' }
export const PARISHES = ['St. James', 'Kingston', 'Manchester', 'St. Andrew', 'St. Thomas', 'Portland', 'St. Mary', 'St. Ann', 'Trelawny', 'Hanover', 'Westmoreland', 'St. Elizabeth', 'Clarendon', 'St. Catherine']
export const UK_REGIONS = ['London', 'South East', 'South West', 'East of England', 'East Midlands', 'West Midlands', 'Yorkshire and the Humber', 'North West', 'North East', 'Wales', 'Scotland', 'Northern Ireland']
export const US_STATES = ['Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut','Delaware','District of Columbia','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Jersey','New Mexico','New York','North Carolina','North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia','Wisconsin','Wyoming']
export const REGIONS: Record<string, string[]> = { Jamaica: PARISHES, 'United Kingdom': UK_REGIONS, 'United States': US_STATES }
// Shown beside each figure in brackets as pounds. Rough rates, stated on the page.
export const PER_GBP: Record<string, number> = { GBP: 1, JMD: 210, USD: 1.34 }
export const SOURCES = ['listing', 'client_property', 'published', 'manual']
const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$', EUR: '€' }
export const money = (v: number, cur?: string | null) => `${SYM[cur || 'GBP'] ?? ''}${Math.round(v).toLocaleString('en-GB')}`
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export type Row = { id: string; country: string | null; parish: string | null; area: string | null; bedrooms: number | null; furnished: boolean | null; rent: number; currency: string | null; source: string | null; source_url: string | null; observed_on: string | null; notes: string | null }

export async function listRents(biz: string): Promise<Row[]> {
  const { data } = await db.from('market_rents').select('id,country,parish,area,bedrooms,furnished,rent,currency,source,source_url,observed_on,notes').eq('business_id', biz).order('observed_on', { ascending: false }).limit(3000)
  return ((data ?? []) as any[]).map(r => ({ ...r, country: NAME[r.country ?? 'JM'] ?? r.country })) as Row[]
}

// Whole table for one country: every region listed (even with no readings), areas under each parish, published average beside.
export function countryTable(rows: Row[], country: string) {
  const rs = rows.filter(r => r.country === country)
  const cur = country === 'Jamaica' ? 'JMD' : country === 'United States' ? 'USD' : 'GBP'
  const stats = (xs: Row[]) => {
    const own = xs.filter(r => r.source !== 'published'); const v = own.map(r => Number(r.rent))
    const byM = new Map<string, number[]>(); for (const r of own) { const m = String(r.observed_on ?? '').slice(0, 7); if (m) byM.set(m, [...(byM.get(m) ?? []), Number(r.rent)]) }
    const ms = [...byM.keys()].sort(); let change: number | null = null
    if (ms.length >= 2) { const a = median(byM.get(ms[ms.length - 1])!)!, b = median(byM.get(ms[ms.length - 2])!)!; if (b) change = Math.round((a - b) / b * 1000) / 10 }
    return { listings: own.length, median: median(v), low: v.length ? Math.min(...v) : null, high: v.length ? Math.max(...v) : null, change, ours: own.filter(r => r.source === 'client_property').length }
  }
  const lat = (xs: Row[]) => xs.filter(r => r.source === 'published').sort((a, b) => String(b.observed_on ?? '').localeCompare(String(a.observed_on ?? '')))[0]
  const names = [...REGIONS[country]]; for (const r of rs) if (r.parish && !names.includes(r.parish)) names.push(r.parish)
  const out = names.map(n => {
    const xs = rs.filter(r => r.parish === n); const p = lat(xs)
    const areas = new Map<string, Row[]>(); for (const r of xs.filter(r => r.source !== 'published' && r.area)) areas.set(r.area!, [...(areas.get(r.area!) ?? []), r])
    return { name: n, ...stats(xs), published: p ? { rent: Number(p.rent), on: p.observed_on, url: p.source_url } : null,
      areas: [...areas.entries()].map(([a, ys]) => ({ name: a, ...stats(ys) })).sort((a, b) => b.listings - a.listings || a.name.localeCompare(b.name)) }
  }).sort((a, b) => b.listings - a.listings)  // regions with readings first, the rest in list order (stable)
  const all = stats(rs)
  const months = [...new Set(rs.filter(r => r.source !== 'published').map(r => String(r.observed_on ?? '').slice(0, 7)).filter(Boolean))].sort()
  const series = (region?: string) => months.map(m => ({ month: m, median: median(rs.filter(r => r.source !== 'published' && String(r.observed_on ?? '').startsWith(m) && (!region || r.parish === region)).map(r => Number(r.rent))) }))
  return { country, currency: cur, regions: out, total: all.listings, regionsWith: out.filter(o => o.listings > 0).length, regionCount: REGIONS[country].length, median: all.median, since: months[0] ?? null, months, series: Object.fromEntries([['', series()], ...out.filter(o => o.listings).map(o => [o.name, series(o.name)])]) }
}

// One line per country and region: median of the company's own readings (3 or more makes it a guide), the published average kept beside it.
export function summarise(rows: Row[]) {
  const key = (r: Row) => `${r.country || 'Jamaica'}|${r.parish || 'Unspecified'}|${r.currency || 'GBP'}`
  const g = new Map<string, Row[]>()
  for (const r of rows) { const k = key(r); g.set(k, [...(g.get(k) ?? []), r]) }
  return [...g.entries()].map(([k, rs]) => {
    const [country, parish, currency] = k.split('|')
    const own = rs.filter(r => r.source !== 'published')
    const pub = rs.filter(r => r.source === 'published').sort((a, b) => String(b.observed_on ?? '').localeCompare(String(a.observed_on ?? '')))[0]
    const med = median(own.map(r => Number(r.rent)))
    // Trend only when there are readings in two different months: latest month median against the one before.
    const byMonth = new Map<string, number[]>()
    for (const r of own) { const m = String(r.observed_on ?? '').slice(0, 7); if (m) byMonth.set(m, [...(byMonth.get(m) ?? []), Number(r.rent)]) }
    const months = [...byMonth.keys()].sort()
    let change: number | null = null
    if (months.length >= 2) { const a = median(byMonth.get(months[months.length - 1])!)!; const b = median(byMonth.get(months[months.length - 2])!)!; if (b) change = Math.round((a - b) / b * 1000) / 10 }
    return { country, parish, currency, listings: own.length, guide: own.length >= 3, median: med, published: pub ? { rent: Number(pub.rent), on: pub.observed_on, url: pub.source_url } : null, change }
  }).sort((a, b) => a.country.localeCompare(b.country) || a.parish.localeCompare(b.parish))
}

export async function marketRentsSummary(biz: string): Promise<string> {
  const s = summarise(await listRents(biz))
  if (!s.length) return ''
  return '## Market Rents (Real Estate Intelligence, Market Rents; the company\'s own readings, published averages kept apart)\n' + s.slice(0, 40).map(x =>
    `- ${x.country}, ${x.parish}: ${x.median !== null ? `median ${money(x.median, x.currency)} from ${x.listings} reading${x.listings === 1 ? '' : 's'}${x.guide ? '' : ' (fewer than 3, not a guide yet)'}` : 'no own readings'}${x.published ? `; published average ${money(x.published.rent, x.currency)} (${x.published.on ?? 'undated'})` : ''}${x.change !== null ? `; ${x.change > 0 ? '+' : ''}${x.change}% on the month before` : ''}`).join('\n')
}

export async function addReading(c: Caller, i: { country?: string; area?: string; parish?: string; bedrooms?: number; furnished?: boolean; rent: number; currency?: string; source?: string; source_url?: string; observed_on?: string; notes?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const rent = Number(i.rent)
  if (!Number.isFinite(rent) || rent <= 0) return { ok: false, error: 'Enter the monthly rent as a number.' }
  const country = COUNTRIES.find(x => x.toLowerCase() === String(i.country || 'Jamaica').toLowerCase())
  if (!country) return { ok: false, error: `Country must be one of ${COUNTRIES.join(', ')}.` }
  const source = SOURCES.includes(String(i.source)) ? String(i.source) : 'manual'
  if (source === 'published' && !i.source_url) return { ok: false, error: 'A published average needs a link to where it was published.' }
  const currency = (i.currency || (country === 'Jamaica' ? 'JMD' : country === 'United States' ? 'USD' : 'GBP')).toUpperCase().slice(0, 3)
  const { error } = await db.from('market_rents').insert({ business_id: c.businessId, country: CODE[country], parish: i.parish?.trim() || null, area: i.area?.trim() || null, bedrooms: i.bedrooms ?? null, furnished: i.furnished ?? null, rent, currency, source, source_url: i.source_url || null, observed_on: i.observed_on || new Date().toISOString().slice(0, 10), notes: i.notes || null, created_by: c.name || c.email })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${country}${i.parish ? ', ' + i.parish : ''}: ${money(rent, currency)} a month recorded as ${source}` }
}
