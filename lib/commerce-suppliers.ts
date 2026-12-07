// Supplier adapters for NOVOURQ Commerce. Server-only. One job: say what a product costs and whether it is in stock.
//  - Wholesale: the supplier's feed (supplier.feed_url, JSON or CSV with sku, price and stock columns).
//  - Amazon: Keepa's price API (KEEPA_API_KEY in Netlify). Keepa reports prices and availability; it does not sell or ship anything.
// Ordering is deliberately not here: a supplier order needs that supplier's own order API, and Amazon has no ordering API for this.
export type Quote = { cost: number; stock: number | null; title?: string; images?: string[] }

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/)
  const head = (lines.shift() ?? '').split(',').map(h => h.trim().toLowerCase())
  return lines.map(l => { const c = l.split(','); const o: Record<string, string> = {}; head.forEach((h, k) => { o[h] = (c[k] ?? '').trim() }); return o })
}

const feedCache = new Map<string, { at: number; rows: Record<string, any>[] }>()
async function feed(url: string) {
  const hit = feedCache.get(url)
  if (hit && Date.now() - hit.at < 5 * 60000) return hit.rows
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Supplier feed failed (${r.status})`)
  const text = await r.text()
  let rows: Record<string, any>[]
  try { const j = JSON.parse(text); rows = Array.isArray(j) ? j : (j.products ?? j.items ?? []) } catch { rows = parseCsv(text) }
  feedCache.set(url, { at: Date.now(), rows })
  return rows
}

export async function quoteFromFeed(feedUrl: string, sku: string): Promise<Quote | null> {
  const row = (await feed(feedUrl)).find(r => String(r.sku ?? r.SKU ?? '').trim().toLowerCase() === sku.trim().toLowerCase())
  if (!row) return null
  const price = Number(row.price ?? row.cost ?? row.Price)
  const stock = row.stock ?? row.quantity ?? row.Stock
  return { cost: price, stock: stock === undefined || stock === '' ? null : Number(stock) }
}

// Keepa prices are whole pence. current[0] is Amazon's own price, current[1] the lowest new price; -1 means none.
export async function quoteFromAmazon(asin: string): Promise<Quote | null> {
  const key = process.env.KEEPA_API_KEY
  if (!key) throw new Error('Amazon prices need KEEPA_API_KEY in Netlify.')
  const r = await fetch(`https://api.keepa.com/product?key=${key}&domain=2&asin=${encodeURIComponent(asin)}&stats=1`)
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok || !j.products?.[0]) throw new Error(`Keepa lookup failed (${r.status})`)
  const p = j.products[0]
  const cur: number[] = p.stats?.current ?? []
  const pence = [cur[0], cur[1]].filter(n => typeof n === 'number' && n > 0).sort((a, b) => a - b)[0]
  const inStock = !!pence && p.availabilityAmazon !== -1
  return { cost: pence ? pence / 100 : 0, stock: inStock ? 1 : 0, title: p.title, images: p.imagesCSV ? String(p.imagesCSV).split(',').map((f: string) => `https://m.media-amazon.com/images/I/${f}`) : undefined }
}
