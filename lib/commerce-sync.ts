// NOVOURQ Commerce automation engine. Server-only; runs every 30 minutes from netlify/functions/commerce-sync.mts and on demand
// (The Holy Ghost, or /api/cron/commerce-sync). One pass, in this order, for NOVOURQ's own company:
//  1. Refresh each product's cost and stock from its source (supplier feed or Amazon via Keepa).
//  2. Reprice (if auto reprice is on), and pause or restore listings by stock (if auto pause is on).
//  3. Publish products marked Listed that are not on eBay yet.
//  4. Import new eBay orders.
//  5. Order from the supplier by email (only if auto order is on, the supplier is set to Email, and the order is within the limit).
//  6. Send tracking numbers to eBay for shipped orders.
// Every action writes a line to commerce_sync_log. A failure on one product never stops the rest.
import { serviceClient as db } from '@/lib/admin-auth'
import { sendEmail } from '@/lib/send-email'
import { productProfit, suggestPrice, DEFAULT_RULES } from '@/lib/commerce-pricing'
import * as ebay from '@/lib/commerce-ebay'
import { quoteFromFeed, quoteFromAmazon, type Quote } from '@/lib/commerce-suppliers'

const MAX_LIST_QTY = 10
type Log = (kind: string, message: string, ok?: boolean, ids?: { product_id?: string; order_id?: string }) => Promise<void>

export async function runCommerceSync(): Promise<{ ok: boolean; summary: string }> {
  const { data: owner } = await db.rpc('fleet_owner_id')
  if (!owner) return { ok: false, summary: 'No platform owner account found.' }
  const uid = String(owner)
  const log: Log = async (kind, message, ok = true, ids = {}) => { await db.from('commerce_sync_log').insert({ user_id: uid, kind, message, ok, ...ids }) }

  const { data: s } = await db.from('commerce_settings').select('*').eq('user_id', uid).maybeSingle()
  const settings = { ...DEFAULT_RULES, auto_pause_out_of_stock: true, auto_reprice: false, auto_order: false, max_auto_order_value: 50, ...(s ?? {}) } as any
  const rules = { default_markup_pct: Number(settings.default_markup_pct), default_ebay_fee_pct: Number(settings.default_ebay_fee_pct), min_profit: Number(settings.min_profit) }
  const [{ data: products }, { data: suppliers }] = await Promise.all([
    db.from('commerce_products').select('*').eq('user_id', uid),
    db.from('commerce_suppliers').select('*').eq('user_id', uid),
  ])
  const sup = new Map((suppliers ?? []).map((x: any) => [x.id, x]))
  const counts = { checked: 0, repriced: 0, paused: 0, restored: 0, published: 0, orders: 0, ordered: 0, tracked: 0, errors: 0 }
  const fail = async (e: any, ids: { product_id?: string; order_id?: string } = {}) => { counts.errors++; await log('Error', String(e?.message ?? e).slice(0, 300), false, ids) }

  // 1 and 2: source data, repricing, stock
  for (const p of (products ?? []) as any[]) {
    if (!['Listed', 'Out of stock', 'Paused'].includes(p.status) || !p.source_ref) continue
    try {
      let q: Quote | null = null
      if (p.source_kind === 'Amazon') q = await quoteFromAmazon(p.source_ref)
      else { const f = sup.get(p.supplier_id)?.feed_url; if (f) q = await quoteFromFeed(f, p.source_ref) }
      if (!q) continue
      counts.checked++
      const patch: any = { last_synced: new Date().toISOString() }
      if (q.cost > 0 && q.cost !== Number(p.cost)) {
        await log('Price', `${p.title}: supplier cost ${Number(p.cost).toFixed(2)} to ${q.cost.toFixed(2)}`, true, { product_id: p.id })
        patch.cost = q.cost
      }
      if (q.stock != null && q.stock !== p.source_stock) patch.source_stock = q.stock
      const now = { ...p, ...patch }
      const live = !!p.ebay_offer_id && ebay.ebayConfigured()
      const stock = now.source_stock
      // price: markup rules decide; if the new profit is under the minimum, the listing is paused instead of sold at a loss
      let price = Number(p.sell_price)
      if (settings.auto_reprice && patch.cost != null) price = suggestPrice(Number(now.cost), Number(now.markup_pct ?? rules.default_markup_pct))
      const calc = productProfit({ ...now, sell_price: price }, rules)
      const tooThin = settings.auto_reprice && patch.cost != null && calc.belowMin
      const empty = settings.auto_pause_out_of_stock && stock === 0
      if (price !== Number(p.sell_price) && !tooThin) { patch.sell_price = price; counts.repriced++ }
      if ((empty || tooThin) && p.status === 'Listed') {
        patch.status = empty ? 'Out of stock' : 'Paused'
        if (live) await ebay.updatePriceQuantity(p.id, p.ebay_offer_id, Number(patch.sell_price ?? p.sell_price), 0)
        counts.paused++
        await log('Stock', `${p.title}: ${empty ? 'out of stock at the supplier' : `profit would fall to ${calc.profit.toFixed(2)}, below your minimum`}; listing paused`, true, { product_id: p.id })
      } else if (!empty && !tooThin && p.status === 'Out of stock' && (stock == null || stock > 0)) {
        patch.status = 'Listed'
        counts.restored++
        await log('Stock', `${p.title}: back in stock; listing restored`, true, { product_id: p.id })
      }
      const qty = Math.min(MAX_LIST_QTY, Math.max(1, Number(stock ?? MAX_LIST_QTY)))
      const wasLive = patch.status ? patch.status === 'Listed' : p.status === 'Listed'
      if (live && wasLive && (patch.sell_price != null || patch.status === 'Listed' || (stock != null && qty !== p.listed_quantity))) {
        await ebay.updatePriceQuantity(p.id, p.ebay_offer_id, Number(patch.sell_price ?? p.sell_price), qty)
        patch.listed_quantity = qty
      }
      await db.from('commerce_products').update(patch).eq('id', p.id)
    } catch (e) { await fail(e, { product_id: p.id }) }
  }

  // 3: publish new listings
  if (ebay.ebayListingReady()) {
    for (const p of (products ?? []) as any[]) {
      if (p.status !== 'Listed' || p.ebay_offer_id) continue
      try {
        const images = String(p.image_urls ?? '').split(/\s+/).filter(Boolean)
        if (!p.ebay_category_id || !images.length) { await log('Listing', `${p.title}: needs an eBay category id and at least one image link before it can be listed`, false, { product_id: p.id }); continue }
        const qty = Math.min(MAX_LIST_QTY, Math.max(1, Number(p.source_stock ?? MAX_LIST_QTY)))
        const price = productProfit(p, rules)
        if (price.belowMin) { await log('Listing', `${p.title}: not listed, profit ${price.profit.toFixed(2)} is below your minimum`, false, { product_id: p.id }); continue }
        const r = await ebay.publishListing({ sku: p.id, title: p.title, description: p.description ?? '', imageUrls: images, quantity: qty, price: price.price, categoryId: p.ebay_category_id })
        await db.from('commerce_products').update({ ebay_offer_id: r.offerId, ebay_item_id: r.listingId, sell_price: price.price, listed_quantity: qty }).eq('id', p.id)
        counts.published++
        await log('Listing', `${p.title}: live on eBay (item ${r.listingId}) at ${price.price.toFixed(2)}`, true, { product_id: p.id })
      } catch (e) { await fail(e, { product_id: p.id }) }
    }
  }

  // 4: import new orders
  if (ebay.ebayConfigured()) {
    try {
      const byId = new Map(((products ?? []) as any[]).map(p => [p.id, p]))
      for (const o of await ebay.newOrders()) {
        const { data: have } = await db.from('commerce_orders').select('id').eq('user_id', uid).eq('ebay_order_id', o.orderId).maybeSingle()
        if (have) continue
        const p: any = byId.get(o.sku)
        const cost = p ? Number(p.cost) * o.quantity : 0
        const { data: row, error } = await db.from('commerce_orders').insert({
          user_id: uid, ordered_on: o.created || undefined, ebay_order_id: o.orderId, product_id: p?.id ?? null, buyer: o.buyer, quantity: o.quantity,
          sale_price: o.total, ebay_fees: o.fees, supplier_cost: cost, status: 'To order', ebay_line_item_id: o.lineItemId, ship_to: o.shipTo,
          needs_review: !p, notes: p ? null : `eBay SKU ${o.sku} does not match a Commerce product`,
        }).select('id').single()
        if (error) { await fail(error); continue }
        counts.orders++
        await log('Order', `New eBay order ${o.orderId}: ${p?.title ?? o.sku} x${o.quantity}, ${o.total.toFixed(2)}`, true, { order_id: row.id, product_id: p?.id })
      }
    } catch (e) { await fail(e) }
  }

  // 5: order from the supplier by email, only when allowed
  if (settings.auto_order) {
    const { data: todo } = await db.from('commerce_orders').select('*').eq('user_id', uid).eq('status', 'To order').eq('needs_review', false)
    for (const o of (todo ?? []) as any[]) {
      try {
        const p: any = (products ?? []).find((x: any) => x.id === o.product_id)
        const s2: any = p && sup.get(p.supplier_id)
        const to = s2 && s2.order_method === 'Email' && String(s2.contact ?? '').includes('@') ? String(s2.contact).trim() : null
        if (!p || p.source_kind === 'Amazon' || !to) continue // Amazon is never auto-bought; suppliers without an order email stay "To order" for a person
        if (Number(o.supplier_cost) > Number(settings.max_auto_order_value)) {
          await db.from('commerce_orders').update({ needs_review: true, notes: `Over the auto-order limit of ${settings.max_auto_order_value}` }).eq('id', o.id)
          await log('Order', `Order ${o.ebay_order_id} is over the auto-order limit; waiting for a person`, false, { order_id: o.id })
          continue
        }
        const a = o.ship_to?.contactAddress ?? {}
        const lines = [o.ship_to?.fullName, a.addressLine1, a.addressLine2, a.city, a.stateOrProvince, a.postalCode, a.countryCode].filter(Boolean)
        if (!lines.length) { await db.from('commerce_orders').update({ needs_review: true, notes: 'No delivery address came with the eBay order' }).eq('id', o.id); continue }
        const ref = `NVQ-${String(o.ebay_order_id).slice(-8)}`
        const html = `<p>Please dispatch this order direct to the customer.</p><p>Our reference: <b>${ref}</b><br/>SKU: <b>${p.source_ref}</b><br/>Product: ${p.title}<br/>Quantity: <b>${o.quantity}</b></p><p>Deliver to:<br/>${lines.join('<br/>')}</p><p>Please reply with the tracking number and carrier.</p>`
        const res: any = await sendEmail(to, `Order ${ref}: ${p.source_ref} x${o.quantity}`, html)
        if (res?.skipped || res?.error) { await log('Order', `Order ${o.ebay_order_id}: supplier email not sent (${res?.skipped ? 'email is not set up' : 'email error'})`, false, { order_id: o.id }); continue }
        await db.from('commerce_orders').update({ status: 'Ordered', supplier_order_ref: ref }).eq('id', o.id)
        counts.ordered++
        await log('Order', `Ordered ${p.source_ref} x${o.quantity} from ${s2.name} by email (${ref})`, true, { order_id: o.id })
      } catch (e) { await fail(e, { order_id: o.id }) }
    }
  }

  // 6: tracking back to eBay
  if (ebay.ebayConfigured()) {
    const { data: ship } = await db.from('commerce_orders').select('*').eq('user_id', uid).eq('tracking_pushed', false).not('tracking', 'is', null).not('ebay_line_item_id', 'is', null).in('status', ['Ordered', 'Shipped', 'Delivered'])
    for (const o of (ship ?? []) as any[]) {
      try {
        await ebay.pushTracking(o.ebay_order_id, o.ebay_line_item_id, o.quantity, o.carrier || 'OTHER', o.tracking)
        await db.from('commerce_orders').update({ tracking_pushed: true, status: o.status === 'Ordered' ? 'Shipped' : o.status }).eq('id', o.id)
        counts.tracked++
        await log('Tracking', `Tracking ${o.tracking} sent to eBay for order ${o.ebay_order_id}`, true, { order_id: o.id })
      } catch (e) { await fail(e, { order_id: o.id }) }
    }
  }

  const summary = `Checked ${counts.checked} products, repriced ${counts.repriced}, paused ${counts.paused}, restored ${counts.restored}, published ${counts.published}, new orders ${counts.orders}, ordered ${counts.ordered}, tracking sent ${counts.tracked}, errors ${counts.errors}.` + (ebay.ebayConfigured() ? '' : ' eBay is not connected yet, so nothing was sent to or read from eBay.')
  return { ok: counts.errors === 0, summary }
}
