// NOVOURQ Internal → Competitor Intelligence. Per company (user_id = business). Competitors and dated, sourced findings.
// Research is FREE (no AI credit): Google News RSS plus the official London Gazette insolvency notices. Every finding carries a real source link.
// Nothing is invented: charts are counted from the saved findings only. Findings start unverified until a person ticks them.
import { serviceClient as db } from '@/lib/admin-auth'

export const CATEGORIES = ['Financial health and debt', 'Company registrations and insolvency', 'Property portfolio and expansion', 'Landlord relationships', 'Pricing and occupancy', 'Leadership changes', 'Funding and acquisitions', 'Customer reviews and complaints', 'Technology and AI', 'Opportunity']
const SEED = [
  { name: 'Blueground', website: 'https://www.theblueground.com', category: 'Corporate furnished accommodation' },
  { name: 'Sonder', website: 'https://www.sonder.com', category: 'Technology-enabled hospitality' },
  { name: 'Guesty', website: 'https://www.guesty.com', category: 'Property management software' },
  { name: 'Hostify', website: 'https://hostify.com', category: 'Short-term rental technology' },
  { name: 'Smoobu', website: 'https://www.smoobu.com', category: 'Holiday rental software' },
]
export const SEGMENTS = ['Property management companies', 'Developers and build-to-rent operators', 'Corporate accommodation providers', 'AI property-management software', 'Cybersecurity', 'E-commerce']
const clip = (v: any, n = 200) => String(v ?? '').trim().slice(0, n)

export async function compDashboard(biz: string) {
  let { data: comps } = await db.from('competitors').select('*').eq('user_id', biz).order('created_at')
  if (!comps?.length) { await db.from('competitors').insert(SEED.map(s => ({ ...s, user_id: biz }))); comps = (await db.from('competitors').select('*').eq('user_id', biz).order('created_at')).data ?? [] }
  const since = new Date(Date.now() - 120 * 864e5).toISOString()
  const { data: finds } = await db.from('competitor_findings').select('*').eq('user_id', biz).eq('dismissed', false).gte('created_at', since).order('created_at', { ascending: false }).limit(600)
  return { competitors: comps ?? [], findings: finds ?? [] }
}

type R = { ok?: true; error?: string; text?: string; added?: number }
const DISTRESS = 'bankruptcy OR insolvency OR "Chapter 11" OR administration OR liquidation OR receivership'
const MARKET_Q = ['furnished apartments serviced accommodation UK', 'short-term rental regulation Jamaica', 'corporate housing Dubai UAE furnished', 'build-to-rent furnished flexible stay']
const SEG_Q: Record<string, string> = {
  'Property management companies': 'property management company UK acquisition OR launch OR insolvency',
  'Developers and build-to-rent operators': 'build-to-rent developer UK OR Jamaica OR UAE launch OR funding OR administration',
  'Corporate accommodation providers': 'corporate housing serviced apartments provider funding OR insolvency OR expansion',
  'AI property-management software': 'AI property management software launch OR funding OR acquisition',
  'Cybersecurity': 'cybersecurity startup funding OR acquisition OR breach',
  'E-commerce': 'e-commerce dropshipping platform launch OR funding OR insolvency',
}
const unesc = (t: string) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const tag = (x: string, t: string) => unesc(x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] || '')
async function getText(url: string) {
  try { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 NOVOURQ-portal' }, signal: AbortSignal.timeout(12000) }); return r.ok ? await r.text() : null } catch { return null }
}
async function news(q: string) {
  const xml = await getText(`https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:365d')}&hl=en-GB&gl=GB&ceid=GB:en`)
  if (xml == null) return null
  return (xml.match(/<item>[\s\S]*?<\/item>/g) ?? []).slice(0, 12).map(i => {
    const d = new Date(tag(i, 'pubDate'))
    return { title: tag(i, 'title'), url: tag(i, 'link'), source: tag(i, 'source'), date: isNaN(+d) ? null : d.toISOString().slice(0, 10) }
  }).filter(x => x.title && /^https?:\/\//.test(x.url))
}
function classify(t: string, isMarket: boolean) {
  const x = t.toLowerCase()
  if (/bankrupt|insolven|chapter 11|administration|liquidat|receivership|winding|collapse|default/.test(x)) return { category: 'Company registrations and insolvency', severity: 'critical', sentiment: 'negative' }
  if (/raises|funding|acquir|acquisition|merger|investment|series [a-d]/.test(x)) return { category: 'Funding and acquisitions', severity: 'critical', sentiment: 'neutral' }
  if (/ceo|appoints|steps down|resign|chief/.test(x)) return { category: 'Leadership changes', severity: 'high', sentiment: 'neutral' }
  if (/price|pricing|rates|occupancy|revenue|loss|debt|lawsuit|settle/.test(x)) return { category: /lawsuit|settle|debt|loss/.test(x) ? 'Financial health and debt' : 'Pricing and occupancy', severity: 'high', sentiment: /loss|debt|lawsuit|settle/.test(x) ? 'negative' : 'neutral' }
  if (/launch|expan|opens|new city|portfolio|units|apartments/.test(x)) return { category: 'Property portfolio and expansion', severity: 'high', sentiment: 'positive' }
  if (/\bai\b|software|platform|app\b/.test(x)) return { category: 'Technology and AI', severity: 'info', sentiment: 'neutral' }
  return { category: isMarket ? 'Opportunity' : 'General', severity: 'info', sentiment: 'neutral' }
}
// Official UK insolvency notices naming the company (UK companies only; the named company, not necessarily the group).
async function gazette(name: string) {
  const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)
  const xml = await getText(`https://www.thegazette.co.uk/all-notices/notice/data.feed?text=${encodeURIComponent('"' + name + '"')}&start-publish-date=${since}`)
  if (xml == null) return null
  const first = name.toLowerCase().split(/\s+/)[0]
  return (xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? []).map(e => ({ company: tag(e, 'title'), kind: e.match(/<category term="([^"]+)"/)?.[1] || '', id: e.match(/\/notice\/(\d+)/)?.[1] || '', date: (e.match(/<published>([^<]+)</)?.[1] || '').slice(0, 10), body: tag(e, 'content') }))
    .filter(e => e.id && /winding|liquidat|administrat|receiver|insolven|creditors|wound/i.test(e.kind) && e.company.toLowerCase().includes(first))
    .slice(0, 6)
}
export async function compResearch(biz: string, target: string): Promise<R> {
  const seg = target.startsWith('segment:') ? SEGMENTS.find(x => x === target.slice(8)) : undefined
  if (target.startsWith('segment:') && !seg) return { error: 'Unknown market segment.' }
  const isMarket = target === 'market' || !!seg
  let comp: any = null
  if (!isMarket) { comp = (await db.from('competitors').select('*').eq('id', target).eq('user_id', biz).maybeSingle()).data; if (!comp) return { error: 'I could not find that competitor.' } }
  const queries = seg ? [SEG_Q[seg]] : isMarket ? MARKET_Q : [`"${comp.name}"`, `"${comp.name}" (${DISTRESS})`]
  const first = comp ? String(comp.name).toLowerCase().split(/\s+/)[0] : ''
  const rows: any[] = []
  let reached = false
  for (const q of queries) {
    const items = await news(q)
    if (items == null) continue
    reached = true
    for (const it of items.slice(0, 8)) {
      if (comp && !it.title.toLowerCase().includes(first)) continue
      const c = classify(it.title, isMarket)
      rows.push({ user_id: biz, competitor_id: comp?.id ?? null, segment: seg ?? comp?.segment ?? null, category: c.category, title: clip(it.title, 200), summary: clip(`${it.source ? it.source + ': ' : ''}${it.title}`, 600), source_url: clip(it.url, 500), source_date: it.date, sentiment: c.sentiment, confidence: 'medium', severity: c.severity })
    }
  }
  if (comp) {
    const g = await gazette(comp.name)
    if (g != null) reached = true
    for (const n of g ?? []) rows.push({ user_id: biz, competitor_id: comp.id, segment: comp.segment ?? null, category: 'Company registrations and insolvency', title: clip(`Gazette: ${n.kind}, ${n.company}`, 200), summary: clip(`Official London Gazette notice naming a company called ${comp.name}. It covers the named company only, not necessarily the whole group. Notice type: ${n.kind}. ${n.body}`, 600), source_url: `https://www.thegazette.co.uk/notice/${n.id}`, source_date: /^\d{4}-\d{2}-\d{2}$/.test(n.date) ? n.date : null, sentiment: 'negative', confidence: 'high', severity: 'critical' })
  }
  if (!reached) return { error: 'The news and Gazette sources could not be reached. Try again shortly.' }
  const seen = new Set<string>(); const uniq = rows.filter(r => { const k = r.source_url + '|' + r.title; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 25)
  let added = 0
  if (uniq.length) { const { data } = await db.from('competitor_findings').upsert(uniq, { onConflict: 'user_id,source_url,title', ignoreDuplicates: true }).select('id'); added = (data ?? []).length }
  if (comp) await db.from('competitors').update({ last_researched_at: new Date().toISOString() }).eq('id', comp.id)
  return { ok: true, added, text: `${seg ?? (isMarket ? 'Market' : comp.name)}: ${added} new finding${added === 1 ? '' : 's'}${uniq.length - added > 0 ? ` (${uniq.length - added} already saved)` : ''}.` }
}

export async function compAction(biz: string, kind: string, f: Record<string, any>): Promise<R> {
  if (kind === 'add') {
    const name = clip(f.name, 80); if (!name) return { error: 'Enter the competitor name.' }
    const { count } = await db.from('competitors').select('id', { count: 'exact', head: true }).eq('user_id', biz)
    if ((count ?? 0) >= 100) return { error: 'You can track up to 100 competitors.' }
    let site = clip(f.website, 200); if (site && !/^https?:\/\//i.test(site)) site = 'https://' + site
    const { error } = await db.from('competitors').insert({ user_id: biz, name, website: site || null, category: clip(f.category, 80) || null, segment: SEGMENTS.includes(f.segment) ? f.segment : null })
    return error ? { error: 'Could not add that.' } : { ok: true, text: `${name} added and under monitoring.` }
  }
  if (kind === 'archive') { const { error } = await db.from('competitors').update({ archived: !!f.archived }).eq('id', clip(f.id, 60)).eq('user_id', biz); return error ? { error: 'Could not change that.' } : { ok: true } }
  if (kind === 'verify') { await db.from('competitor_findings').update({ verified: !!f.verified }).eq('id', clip(f.id, 60)).eq('user_id', biz); return { ok: true } }
  if (kind === 'dismiss') { await db.from('competitor_findings').update({ dismissed: true }).eq('id', clip(f.id, 60)).eq('user_id', biz); return { ok: true } }
  if (kind === 'report') {
    const { competitors, findings } = await compDashboard(biz)
    const recent = findings.filter((x: any) => Date.now() - new Date(x.created_at).getTime() < 30 * 864e5).slice(0, 60)
    if (!recent.length) return { error: 'There are no findings from the last 30 days yet. Press Research all first.' }
    const nm = (id: string | null) => competitors.find((c: any) => c.id === id)?.name ?? 'Market'
    const sec = (t: string, xs: any[]) => xs.length ? `${t}\n` + xs.slice(0, 12).map((x: any) => `- ${nm(x.competitor_id)}: ${x.title} (${x.source_date ?? 'no date'}, ${x.verified ? 'verified' : 'unverified'}) ${x.source_url}`).join('\n') : `${t}\nNone.`
    const text = [`NOVOURQ competitor report, ${new Date().toISOString().slice(0, 10)}`, sec('Headlines', recent.filter((x: any) => x.severity !== 'info')), sec('Threats', recent.filter((x: any) => x.sentiment === 'negative' || x.severity === 'critical')), sec('Opportunities', recent.filter((x: any) => x.category === 'Opportunity' || (x.sentiment === 'negative' && x.category === 'Company registrations and insolvency'))), 'Suggested actions\n- Open each critical alert, check the source, then tick Mark verified.\n- Unverified findings come from news headlines and official notices and are not confirmed by a person.'].join('\n\n')
    return { ok: true, text }
  }
  return { error: 'Unknown action.' }
}

export async function compSummaryText(biz: string) {
  const { competitors, findings } = await compDashboard(biz)
  const nm = (id: string | null) => competitors.find((c: any) => c.id === id)?.name ?? 'Market'
  const live = competitors.filter((c: any) => !c.archived)
  const crit = findings.filter((x: any) => x.severity === 'critical')
  const L = [`Competitors tracked (${live.length}): ${live.map((c: any) => c.name).join(', ')}.`, `Critical alerts: ${crit.length}.`]
  for (const x of findings.slice(0, 8)) L.push(`- ${nm(x.competitor_id)}: ${x.title} [${x.severity}${x.verified ? ', verified' : ', unverified'}] ${x.source_url}`)
  return L.join('\n')
}

// Daily job (netlify/functions/competitor-research-background.mts): research every live competitor, the market and each segment once.
export async function compResearchAll(biz: string) {
  const { competitors } = await compDashboard(biz)
  const targets = [...competitors.filter((c: any) => !c.archived).map((c: any) => c.id), 'market', ...SEGMENTS.map(x => 'segment:' + x)]
  const out: string[] = []
  for (const t of targets) { const r = await compResearch(biz, t); out.push(r.error ? `error: ${r.error}` : String(r.text));  }
  return out
}
