// Real Estate Intelligence → Market news. Server-only: each company's countries, and the stories for a country.
// The four starting countries are built in. A company (owner or client) adds any others, kept in news_locations per company (user_id).
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'
import { norm } from '@/lib/news'
import { DEFAULT_COUNTRIES, SECTIONS, googleUrl, bingUrl, googleQueryUrl, bingQueryUrl, editionFor, parseRss, dedupe, newest, cleanCountry, findOgImage, publicWebUrl, type NewsItem } from '@/lib/news'
import { sourcesFor, PROPERTY_WORDS } from '@/lib/news-sources'

const MAX_CUSTOM = 20
export type Country = { id: string | null; name: string; builtIn: boolean }

export async function listCountries(biz: string): Promise<Country[]> {
  const { data } = await db.from('news_locations').select('id,name').eq('user_id', biz).order('sort_order').order('created_at')
  return [...DEFAULT_COUNTRIES.map(c => ({ id: null, name: c.name, builtIn: true })), ...(data ?? []).map((r: any) => ({ id: r.id as string, name: r.name as string, builtIn: false }))]
}

export async function addCountry(c: Caller, i: { name?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const t = cleanCountry(String(i?.name ?? ''))
  if (!t.ok) return t
  const have = await listCountries(c.businessId)
  if (have.some(x => x.name.toLowerCase() === t.name.toLowerCase())) return { ok: false, error: `${t.name} is already in your list.` }
  if (have.filter(x => !x.builtIn).length >= MAX_CUSTOM) return { ok: false, error: `You can add up to ${MAX_CUSTOM} countries of your own. Remove one first.` }
  const { error } = await db.from('news_locations').insert({ user_id: c.businessId, name: t.name, sort_order: have.length })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${t.name} added to Market news` }
}

export async function removeCountry(c: Caller, i: { id?: string; name?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  let q = db.from('news_locations').delete().eq('user_id', c.businessId)
  if (i.id) q = q.eq('id', i.id)
  else if (i.name) q = q.ilike('name', String(i.name).trim())
  else return { ok: false, error: 'Say which country to remove.' }
  const { data, error } = await q.select('name')
  if (error) return { ok: false, error: error.message }
  return data?.length ? { ok: true, summary: `${data[0].name} removed from Market news` } : { ok: false, error: 'That country is not one you added (the four starting countries cannot be removed).' }
}

// One feed: a headline, a short extract and a link per story. Cached for an hour so the page stays quick and the sources are not hammered.
async function fetchFeed(url: string): Promise<NewsItem[] | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NovourqBot/1.0)', Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(6000), next: { revalidate: 3600 } })
    if (!res.ok) return null
    return parseRss(await res.text(), 12)
  } catch { return null }
}

// The publisher's own preview picture for a story: the first part of the page is read, nothing is stored or copied, and the picture is
// shown by link. Remembered for six hours so each page is asked once. Google's links need a script to open, so they have no picture.
const pics = new Map<string, { at: number; url: string | null }>()
async function storyImage(url: string): Promise<string | null> {
  const hit = pics.get(url); if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.url
  let found: string | null = null
  try {
    if (publicWebUrl(url)) {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NovourqBot/1.0)', Accept: 'text/html' }, signal: AbortSignal.timeout(3500), redirect: 'follow', cache: 'no-store' })
      if (res.ok && /html/i.test(res.headers.get('content-type') || '') && res.url && publicWebUrl(res.url)) {
        // Only the top of the page is needed, so stop reading after about 120 KB.
        const rd = res.body?.getReader(); let html = ''; const dec = new TextDecoder()
        while (rd && html.length < 120000) { const { done, value } = await rd.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break }
        try { await rd?.cancel() } catch { /* already closed */ }
        found = findOgImage(html, res.url)
      }
    }
  } catch { /* no picture for this one */ }
  pics.set(url, { at: Date.now(), url: found })
  if (pics.size > 2000) pics.delete(pics.keys().next().value as string)
  return found
}
// Add pictures to the stories that show large or with a thumbnail, a few at a time, within a time limit so the page never waits long.
async function addPictures(list: NewsItem[]) {
  const todo = list.filter(i => !i.image && !/news\.google\.com/i.test(i.url))
  const deadline = Date.now() + 4500
  let next = 0
  const worker = async () => { while (next < todo.length && Date.now() < deadline) { const it = todo[next++]; const u = await storyImage(it.url); if (u) it.image = u } }
  await Promise.race([Promise.all(Array.from({ length: 8 }, worker)), new Promise(r => setTimeout(r, 5000))])
}

export type SectionNews = { key: string; title: string; note: string; items: NewsItem[]; ok: boolean }
export type SourceStatus = { name: string; kind: string; about: string; url: string | null; site: boolean; count: number; ok: boolean }
export type CountryNews = { country: string; updated: string; lead: (NewsItem & { section: string }) | null; sections: SectionNews[]; total: number; sources: SourceStatus[]; fromSources: NewsItem[] }

// Stories from the publishers and agencies chosen for a country (Jamaica starts with ten). One site search each, plus the agency's own feed
// where it has one. The publisher's name is put on every story. A source with no website yet is listed but has nothing to search.
async function sourceNews(country: string) {
  const list = sourcesFor(country)
  const gl = editionFor(country)
  const per = await Promise.all(list.map(async src => {
    if (!src.site) return { src, items: [] as NewsItem[], ok: true }
    const q = `site:${src.site} (${src.terms})`
    const [b, g, f] = await Promise.all([fetchFeed(bingQueryUrl(q)), fetchFeed(googleQueryUrl(q, gl, 30)), src.feed ? fetchFeed(src.feed) : Promise.resolve(null)])
    // A direct feed carries everything the agency publishes, so keep only what is about property and housing.
    const direct = (f ?? []).filter(i => PROPERTY_WORDS.test(i.title + ' ' + i.summary))
    const merged = [...direct, ...(b ?? []), ...(g ?? [])]
    const ok = b !== null || g !== null || f !== null
    return { src, items: dedupe(newest(merged)).map(i => ({ ...i, source: src.name })), ok }
  }))
  const seenAll = new Set<string>()
  const status: SourceStatus[] = per.map(p => ({ name: p.src.name, kind: p.src.kind, about: p.src.about, url: p.src.url, site: !!p.src.site, count: p.items.length, ok: p.ok }))
  const pool = per.flatMap(p => p.items.slice(0, 4))
  return { status, items: newest(dedupe(pool, seenAll)).slice(0, 24) }
}

// Every section for one country. A section with no working feed says so (ok false); nothing is ever made up.
export async function countryNews(country: string): Promise<CountryNews> {
  const seen = new Set<string>()
  const chosen = await sourceNews(country)
  // A story shown under your chosen sources is not shown a second time in a section.
  chosen.items.forEach(i => seen.add(norm(i.title)))
  const raw = await Promise.all(SECTIONS.map(async s => {
    // Bing's feed links straight to the publisher (so a picture can be found); Google's is the second source. Both are used and merged.
    const [b, g] = await Promise.all([fetchFeed(bingUrl(country, s.key)), fetchFeed(googleUrl(country, s.key))])
    const items = b === null && g === null ? null : [...(b ?? []), ...(g ?? [])]
    return { s, items }
  }))
  const sections: SectionNews[] = raw.map(({ s, items }) => ({ key: s.key, title: s.title, note: s.note, ok: items !== null, items: [] as NewsItem[], _raw: items ?? [] } as any))
  // Dedupe across sections in order, so the same story does not appear twice on the page.
  sections.forEach((s: any) => { s.items = newest(dedupe(newest(s._raw), seen)).slice(0, 6); delete s._raw })
  const all = [...sections.flatMap(s => s.items.map(it => ({ ...it, section: s.title }))), ...chosen.items.map(it => ({ ...it, section: 'Your chosen sources' }))]
  const lead = newest(all).find(x => x.published) ?? all[0] ?? null
  // The lead story is shown large, so it is taken out of its section list and out of the chosen-sources list.
  if (lead) { sections.forEach(s => { s.items = s.items.filter(it => it.url !== lead.url) }); chosen.items = chosen.items.filter(it => it.url !== lead.url) }
  // Pictures for the lead, the first story of each section (shown large) and the next two (shown as thumbnails).
  await addPictures([...(lead ? [lead] : []), ...chosen.items.slice(0, 6), ...sections.flatMap(s => s.items.slice(0, 3))])
  return { country, updated: new Date().toISOString(), lead, sections, total: all.length, sources: chosen.status, fromSources: chosen.items }
}

// A line for The Holy Trinity's portal context: which countries this company follows (stories themselves are fetched on request).
export async function newsSummary(biz: string): Promise<string> {
  const cs = await listCountries(biz)
  return `## Market news (Real Estate Intelligence → Market news)\nCountries followed: ${cs.map(c => c.name).join(', ')}. Each has six sections: property prices and sales, rental market, regulation tax and planning, development and construction, finance and rates, opportunities. A company adds its own countries with [[NEWS_COUNTRY name="..."]]. Jamaica also follows ten chosen sources (Jamaica Gleaner, Jamaica Observer, Jamaica Homes, National Housing Trust, Bank of Jamaica, Realtors Association of Jamaica, Real Estate Board, Jamaica Information Service, Jamaica Stock Exchange, Planning Institute of Jamaica). The Dashboard (Staff Centre → Oversight) also has a Market news box under Market intelligence with the top story and four more for the country picked there.`
}

// Top headlines for the AI to read out: one country, optionally one section.
export async function newsHeadlines(biz: string, country: string, section?: string): Promise<string> {
  const cs = await listCountries(biz)
  const hit = cs.find(c => c.name.toLowerCase() === String(country || '').trim().toLowerCase())
  if (!hit) return `${country || 'That country'} is not in Market news. The countries followed are: ${cs.map(c => c.name).join(', ')}. It can be added.`
  const n = await countryNews(hit.name)
  const secs = section ? n.sections.filter(s => s.key === section || s.title.toLowerCase().includes(String(section).toLowerCase())) : n.sections
  const lines: string[] = []
  if (!section && n.fromSources.length) lines.push(`From the chosen sources: ` + n.fromSources.slice(0, 4).map(i => `${i.title} (${i.source})`).join('; '))
  if (!section && n.lead) lines.push(`Top story: ${n.lead.title} (${n.lead.source || 'source not given'}${n.lead.published ? ', ' + n.lead.published.slice(0, 10) : ''})`)
  for (const s of secs) lines.push(`${s.title}: ` + (!s.ok ? 'the news source could not be reached just now' : s.items.length ? s.items.slice(0, 3).map(i => `${i.title} (${i.source || 'source not given'})`).join('; ') : 'no stories found'))
  return `Market news for ${hit.name}:\n${lines.join('\n')}\nStories are publisher headlines with links on the Market news page.`
}
