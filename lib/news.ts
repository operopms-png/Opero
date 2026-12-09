// Real Estate Intelligence → Market news. Pure helpers shared by the page, the API route and the AI tools (no database, no network here).
// A story is only ever a publisher's headline, a short extract and a link to the full story. Nothing is copied or rewritten.

export type NewsItem = { title: string; url: string; source: string; published: string | null; summary: string; image: string | null }

// The four countries every company starts with. They are built in; a company adds any others for itself (table news_locations).
export const DEFAULT_COUNTRIES: { name: string; code: string }[] = [
  { name: 'United Kingdom', code: 'GB' },
  { name: 'Jamaica', code: 'JM' },
  { name: 'Dubai', code: 'AE' },
  { name: 'United States', code: 'US' },
]

// Edition used for the search feed of a country a company adds. Anything not listed uses the US edition; the country name is in
// the search words, so the stories are still about that country.
const EDITION: Record<string, string> = {
  canada: 'CA', australia: 'AU', ireland: 'IE', 'new zealand': 'NZ', 'south africa': 'ZA', nigeria: 'NG', ghana: 'GH', kenya: 'KE',
  india: 'IN', singapore: 'SG', 'hong kong': 'HK', philippines: 'PH', malaysia: 'MY', pakistan: 'PK', 'united arab emirates': 'AE',
  'abu dhabi': 'AE', 'saudi arabia': 'SA', qatar: 'QA', spain: 'ES', portugal: 'PT', france: 'FR', germany: 'DE', italy: 'IT',
  'cayman islands': 'US', barbados: 'US', bahamas: 'US', 'trinidad and tobago': 'US', mexico: 'MX', brazil: 'BR', 'costa rica': 'US',
}
export const editionFor = (name: string) => DEFAULT_COUNTRIES.find(c => c.name === name)?.code ?? EDITION[name.toLowerCase()] ?? 'US'

export const SECTIONS: { key: string; title: string; note: string; terms: string }[] = [
  { key: 'prices', title: 'Property prices and sales', note: 'House prices, sales volumes and what homes are selling for', terms: 'property prices OR house prices OR home sales OR property market' },
  { key: 'rental', title: 'Rental market', note: 'Rents, landlords, tenants and short-term lets', terms: 'rent OR rental OR landlord OR tenants OR short-term rental' },
  { key: 'regulation', title: 'Regulation, tax and planning', note: 'Property tax, stamp duty, planning and the rules that change returns', terms: 'property tax OR stamp duty OR regulation OR planning permission OR zoning' },
  { key: 'development', title: 'Development and construction', note: 'New schemes, building costs and construction activity', terms: 'development OR construction OR new build OR building costs OR off-plan' },
  { key: 'finance', title: 'Finance and rates', note: 'Mortgages, interest rates, lending and exchange rates', terms: 'mortgage OR interest rate OR lending OR exchange rate' },
  { key: 'opportunities', title: 'Opportunities', note: 'Auctions, launches and investment openings', terms: 'auction OR investment opportunity OR new launch OR property investment' },
]

// Search words for one country and section.
export const searchQuery = (country: string, sectionKey: string) => {
  const s = SECTIONS.find(x => x.key === sectionKey) ?? SECTIONS[0]
  return `${country} real estate (${s.terms})`
}
// Google's news search feed first, Bing's as the back-up. Both are plain RSS, so a headline, extract and link come back and nothing else.
export const googleQueryUrl = (q: string, gl: string, days = 14) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ` when:${days}d`)}&hl=en-${gl}&gl=${gl}&ceid=${gl}:en`
export const bingQueryUrl = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss`
export const googleUrl = (country: string, sectionKey: string) => googleQueryUrl(searchQuery(country, sectionKey), editionFor(country))
export const bingUrl = (country: string, sectionKey: string) => bingQueryUrl(searchQuery(country, sectionKey))

const decode = (s: string) => s
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&#8217;/g, '’').replace(/&#8216;/g, '‘').replace(/&#8211;/g, '–').replace(/&#8212;/g, '—').replace(/&nbsp;/g, ' ')
// Feeds often carry escaped HTML (&lt;a&gt;…), so decode, remove the tags, then decode what is left.
const strip = (s: string) => decode(decode(s.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const tag = (xml: string, name: string) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : '' }

// Bing's links go through its own redirect; the publisher's real address is in the url= part.
const realLink = (raw: string) => {
  const link = strip(raw)
  try { const u = new URL(link); if (/bing\.com$/i.test(u.hostname)) { const t = u.searchParams.get('url'); if (t && /^https?:\/\//i.test(t)) return t } } catch { /* keep the link as given */ }
  return link
}
const safeUrl = (u: string) => /^https?:\/\//i.test(u) ? u : ''

// A picture only if the feed itself carries one (Bing's News:Image, media:content, media:thumbnail or an image enclosure). https only.
const attr = (xml: string, tagName: string, name: string) => { const m = xml.match(new RegExp(`<${tagName}\\b[^>]*\\s${name}=["']([^"']+)["']`, 'i')); return m ? decode(m[1]) : '' }
const httpsImage = (u: string) => { const t = decode(u).trim().replace(/^http:\/\/(www\.bing\.com|tse\d*\.mm\.bing\.net)/i, 'https://$1'); return /^https:\/\//i.test(t) ? t : '' }
function rssImage(m: string): string | null {
  const cands = [strip(tag(m, 'News:Image')), attr(m, 'media:content', 'url'), attr(m, 'media:thumbnail', 'url'), /type=["']image\//i.test(m) ? attr(m, 'enclosure', 'url') : '']
  for (const c of cands) { const u = c && httpsImage(c); if (u) return u }
  return null
}

// The publisher's own preview picture (og:image or twitter:image) from the head of a story page. Relative addresses are made absolute; https only.
export function findOgImage(html: string, base: string): string | null {
  const head = html.slice(0, 120000)
  for (const re of [/<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]*>/i, /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]*>/i]) {
    const tagText = head.match(re)?.[0]; if (!tagText) continue
    const c = tagText.match(/content=["']([^"']+)["']/i)?.[1]; if (!c) continue
    try { const u = new URL(decode(c).trim(), base); if (u.protocol === 'https:' && !/\.(svg)(\?|$)/i.test(u.pathname)) return u.toString() } catch { /* not a usable address */ }
  }
  return null
}
// Story pages are fetched by the server, so only ordinary public web addresses are allowed: no IP addresses, no localhost, no internal names.
export function publicWebUrl(u: string): boolean {
  try {
    const x = new URL(u); if (!/^https?:$/.test(x.protocol) || x.port) return false
    const h = x.hostname.toLowerCase()
    return h.includes('.') && !/^[\d.]+$/.test(h) && !h.includes(':') && !/(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h)
  } catch { return false }
}

export function parseRss(xml: string, limit = 12): NewsItem[] {
  const out: NewsItem[] = []
  for (const m of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []) {
    let title = strip(tag(m, 'title'))
    const url = safeUrl(realLink(tag(m, 'link')))
    if (!title || !url) continue
    const source = strip(tag(m, 'source') || tag(m, 'News:Source') || '')
    // Google puts " - Publisher" on the end of every headline.
    if (source && title.toLowerCase().endsWith(' - ' + source.toLowerCase())) title = title.slice(0, title.length - source.length - 3).trim()
    const d = new Date(strip(tag(m, 'pubDate')))
    let summary = strip(tag(m, 'description'))
    // Google's description is the headline again with the publisher; that is not an extract.
    if (!summary || summary.toLowerCase().startsWith(title.toLowerCase().slice(0, 40))) summary = ''
    if (summary.length > 220) summary = summary.slice(0, 217).replace(/\s+\S*$/, '') + '…'
    out.push({ title, url, source, published: isNaN(d.getTime()) ? null : d.toISOString(), summary, image: rssImage(m) })
    if (out.length >= limit) break
  }
  return out
}

// One story once: the same headline from two feeds, or in two sections, shows a single time.
export const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 70)
export function dedupe<T extends NewsItem>(items: T[], seen = new Set<string>()): T[] {
  const out: T[] = []; const at = new Map<string, number>()
  for (const it of items) {
    const k = norm(it.title); if (!k) continue
    // The same story from two feeds: keep one, and keep the copy that has a picture.
    if (at.has(k)) { const i = at.get(k)!; if (!out[i].image && it.image) out[i] = { ...out[i], image: it.image }; continue }
    if (seen.has(k)) continue
    seen.add(k); at.set(k, out.length); out.push(it)
  }
  return out
}
export const newest = <T extends NewsItem>(a: T[]): T[] => [...a].sort((x, y) => (y.published ?? '').localeCompare(x.published ?? ''))

// A country name as typed: letters, spaces, hyphens, apostrophes and full stops only, tidied.
export function cleanCountry(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const n = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (n.length < 2 || n.length > 60) return { ok: false, error: 'Type a country name of 2 to 60 letters.' }
  if (!/^[\p{L} .'’-]+$/u.test(n)) return { ok: false, error: 'A country name can only use letters, spaces, hyphens and apostrophes.' }
  const ALIAS: Record<string, string> = { uk: 'United Kingdom', 'great britain': 'United Kingdom', britain: 'United Kingdom', england: 'United Kingdom', usa: 'United States', us: 'United States', america: 'United States', 'united states of america': 'United States' }
  const name = ALIAS[n.toLowerCase()] ?? n.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_m, p, c) => p + c.toUpperCase()).replace(/ (Of|And|The) /g, w => w.toLowerCase())
  return { ok: true, name }
}
