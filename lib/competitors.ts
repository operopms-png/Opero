// NOVOURQ Internal → Competitor Intelligence. Per company (user_id = business). Competitors and dated, sourced findings.
// The AI researches with live web search and every finding must carry a real source link; a finding with no link is dropped.
// Nothing is invented: charts are counted from the saved findings only. Findings start unverified until a person ticks them.
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaude, callClaudeWithSearch } from '@/lib/claude'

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
export async function compResearch(biz: string, target: string): Promise<R> {
  const seg = target.startsWith('segment:') ? SEGMENTS.find(x => x === target.slice(8)) : undefined
  if (target.startsWith('segment:') && !seg) return { error: 'Unknown market segment.' }
  const isMarket = target === 'market' || !!seg
  let comp: any = null
  if (!isMarket) { comp = (await db.from('competitors').select('*').eq('id', target).eq('user_id', biz).maybeSingle()).data; if (!comp) return { error: 'I could not find that competitor.' } }
  const subject = seg
    ? `the market segment "${seg}" relevant to NOVOURQ (furnished flexible-stay homes, an AI property-management platform, and related divisions in Jamaica, the UK and the UAE): notable companies, launches, funding, insolvencies, pricing and gaps NOVOURQ could use`
    : isMarket
    ? 'the furnished flexible-stay and serviced accommodation market in Jamaica, the UK and the UAE: gaps, unserved demand, new entrants and regulation changes that create an opportunity for NOVOURQ (a company that leases and manages furnished ready-to-live-in homes)'
    : `the company ${comp.name} (${comp.website || comp.category || ''}), a competitor of NOVOURQ (furnished flexible-stay homes leased from owners in Jamaica, the UK and the UAE)`
  const r = await callClaudeWithSearch(
    'You are a careful competitor research analyst. Use web search. Report only facts you found on a web page, each with that page URL and its publication date. Never invent a fact, figure or link. Reply with ONLY JSON: {"findings":[{"category":"one of: ' + CATEGORIES.join(' | ') + '","title":"short headline","summary":"1-2 plain sentences","source_url":"https://...","source_date":"YYYY-MM-DD or null","sentiment":"positive|negative|neutral (tone of the news about the subject)","confidence":"high|medium|low","severity":"critical|high|info"}]}. severity critical = insolvency, administration, major funding or acquisition, or a launch in Jamaica, the UK or the UAE; high = price changes, leadership change, large expansion; info otherwise. At most 6 findings, newest and most important first. If you find nothing reliable return {"findings":[]}.',
    `Research ${subject}. Today is ${new Date().toISOString().slice(0, 10)}. Look at the last 12 months.`, 2500)
  if (r.error) return { error: /credit balance/i.test(r.error) ? 'The AI cannot research right now: Anthropic credit is too low.' : 'The research could not run. Try again shortly.' }
  let j: any = null
  try { j = JSON.parse((r.text || '').match(/\{[\s\S]*\}/)?.[0] || 'null') } catch { /* unreadable */ }
  const rows = (j?.findings ?? []).filter((f: any) => /^https?:\/\//i.test(String(f?.source_url || '')) && f.title).slice(0, 6).map((f: any) => ({
    user_id: biz, competitor_id: comp?.id ?? null, segment: seg ?? comp?.segment ?? null,
    category: CATEGORIES.includes(f.category) ? f.category : (isMarket ? 'Opportunity' : 'General'),
    title: clip(f.title, 200), summary: clip(f.summary, 600), source_url: clip(f.source_url, 500),
    source_date: /^\d{4}-\d{2}-\d{2}$/.test(String(f.source_date || '')) ? f.source_date : null,
    sentiment: ['positive', 'negative', 'neutral'].includes(f.sentiment) ? f.sentiment : 'neutral',
    confidence: ['high', 'medium', 'low'].includes(f.confidence) ? f.confidence : 'medium',
    severity: ['critical', 'high', 'info'].includes(f.severity) ? f.severity : 'info',
  }))
  let added = 0
  if (rows.length) { const { data } = await db.from('competitor_findings').upsert(rows, { onConflict: 'user_id,source_url,title', ignoreDuplicates: true }).select('id'); added = (data ?? []).length }
  if (comp) await db.from('competitors').update({ last_researched_at: new Date().toISOString() }).eq('id', comp.id)
  return { ok: true, added, text: `${seg ?? (isMarket ? 'Market' : comp.name)}: ${added} new finding${added === 1 ? '' : 's'}${rows.length - added > 0 ? ` (${rows.length - added} already saved)` : ''}.` }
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
    const lines = recent.map((x: any) => `- [${x.severity}] ${nm(x.competitor_id)} | ${x.category} | ${x.title}: ${x.summary} (${x.source_url}, ${x.source_date ?? 'no date'}, ${x.verified ? 'verified' : 'unverified'})`).join('\n')
    const r = await callClaude('You write a short, plain management report for NOVOURQ from saved competitor findings only. Sections: Headlines, Threats, Opportunities, Suggested actions. Use only the findings given; cite the competitor and keep source links. Say where something is unverified. No emojis.', lines, 1500)
    return r.error ? { error: 'The report could not be written. Try again shortly.' } : { ok: true, text: r.text }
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
  for (const t of targets) { const r = await compResearch(biz, t); out.push(r.error ? `error: ${r.error}` : String(r.text)); if (r.error && /credit/i.test(r.error)) break }
  return out
}
