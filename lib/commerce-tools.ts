// NOVOURQ Commerce actions shared by the page, The Holy Trinity and The Holy Ghost. Server-only.
// Import: give a supplier SKU or Amazon ASIN and the product is created as a Draft with its cost, stock, title and images filled in.
// Research: give candidate SKUs, ASINs or search words and see what each would earn on eBay UK today.
import { serviceClient as db } from '@/lib/admin-auth'
import { fleetLevel } from '@/lib/fleet-checks'
import { commerceRules, productProfit, suggestPrice } from '@/lib/commerce'
import { quoteFromAmazon, quoteFromFeed, type Quote } from '@/lib/commerce-suppliers'
import { marketPrice } from '@/lib/commerce-ebay'
import { runCommerceSync } from '@/lib/commerce-sync'
import type { Caller } from '@/lib/mailbox'

type R<T> = ({ ok: true } & T) | { ok: false; error: string }

async function quote(source: string, ref: string, supplierId?: string | null): Promise<Quote | null> {
  if (source === 'Amazon') return quoteFromAmazon(ref)
  if (!supplierId) throw new Error('Pick the supplier so its feed can be read.')
  const { data: s } = await db.from('commerce_suppliers').select('feed_url').eq('id', supplierId).maybeSingle()
  if (!s?.feed_url) throw new Error('That supplier has no feed link yet. Add it in Suppliers.')
  return quoteFromFeed(s.feed_url, ref)
}

export async function importProduct(c: Caller, i: { source: string; ref: string; supplier_id?: string; category_id?: string }): Promise<R<{ summary: string; id: string }>> {
  if ((await fleetLevel(c)) !== 'full') return { ok: false, error: 'Only people with full access can import products.' }
  const source = i.source === 'Amazon' ? 'Amazon' : 'Wholesale'
  const ref = String(i.ref ?? '').trim()
  if (!ref) return { ok: false, error: 'Give the supplier SKU or Amazon ASIN.' }
  try {
    const q = await quote(source, ref, i.supplier_id)
    if (!q || !(q.cost > 0)) return { ok: false, error: `No price found for ${ref}.` }
    const rules = await commerceRules(c.businessId)
    const price = suggestPrice(q.cost, rules.default_markup_pct)
    const calc = productProfit({ cost: q.cost, sell_price: price }, rules)
    const { data, error } = await db.from('commerce_products').insert({
      user_id: c.businessId, title: q.title || ref, source_kind: source, supplier_id: i.supplier_id || null, source_ref: ref, cost: q.cost, source_stock: q.stock,
      sell_price: price, image_urls: (q.images ?? []).join('\n') || null, ebay_category_id: i.category_id || null, status: 'Draft', last_synced: new Date().toISOString(),
    }).select('id').single()
    if (error) return { ok: false, error: error.message }
    return { ok: true, id: data.id, summary: `${q.title || ref} imported as a Draft: cost ${q.cost.toFixed(2)}, sells ${price.toFixed(2)}, profit ${calc.profit.toFixed(2)}${calc.belowMin ? ' (below your minimum)' : ''}` }
  } catch (e: any) { return { ok: false, error: e.message } }
}

export type ResearchRow = { input: string; title?: string; cost?: number; ebayMedian?: number; sellers?: number; profit?: number; marginPct?: number; verdict: string }

// Estimated profit = typical eBay UK asking price less eBay fees less your cost. Asking prices are not sold prices.
export async function researchProducts(c: Caller, i: { source: string; items: string[]; supplier_id?: string }): Promise<R<{ rows: ResearchRow[] }>> {
  if ((await fleetLevel(c)) === 'none') return { ok: false, error: 'No access to Commerce.' }
  const rules = await commerceRules(c.businessId)
  const source = i.source === 'Amazon' ? 'Amazon' : 'Wholesale'
  const rows: ResearchRow[] = []
  for (const input of i.items.map(x => x.trim()).filter(Boolean).slice(0, 15)) {
    try {
      const q = await quote(source, input, i.supplier_id)
      if (!q || !(q.cost > 0)) { rows.push({ input, verdict: 'No price found' }); continue }
      const m = await marketPrice(q.title || input)
      if (!m) { rows.push({ input, title: q.title, cost: q.cost, verdict: 'No eBay matches' }); continue }
      const p = productProfit({ cost: q.cost, sell_price: m.median }, rules)
      rows.push({ input, title: q.title, cost: q.cost, ebayMedian: m.median, sellers: m.sellers, profit: p.profit, marginPct: p.marginPct, verdict: p.belowMin ? 'Skip: under your minimum profit' : m.sellers > 200 ? 'Profitable but crowded' : 'Worth listing' })
    } catch (e: any) { rows.push({ input, verdict: e.message }) }
  }
  return { ok: true, rows }
}

export async function setOrderTracking(c: Caller, i: { order: string; tracking: string; carrier?: string }): Promise<R<{ summary: string }>> {
  if ((await fleetLevel(c)) !== 'full') return { ok: false, error: 'Only people with full access can add tracking.' }
  const { data } = await db.from('commerce_orders').select('id,ebay_order_id,buyer').eq('user_id', c.businessId).or(`ebay_order_id.ilike.%${i.order}%,buyer.ilike.%${i.order}%`).limit(3)
  if (!data || data.length !== 1) return { ok: false, error: data?.length ? `More than one order matches "${i.order}".` : `No order matches "${i.order}".` }
  const { error } = await db.from('commerce_orders').update({ tracking: i.tracking, carrier: i.carrier || null, status: 'Shipped', tracking_pushed: false }).eq('id', data[0].id)
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `Order ${data[0].ebay_order_id} marked Shipped with tracking ${i.tracking}; it goes to eBay on the next sync` }
}

export async function syncNow(c: Caller): Promise<R<{ summary: string }>> {
  if ((await fleetLevel(c)) !== 'full') return { ok: false, error: 'Only people with full access can run the sync.' }
  const r = await runCommerceSync()
  return { ok: true, summary: r.summary }
}
