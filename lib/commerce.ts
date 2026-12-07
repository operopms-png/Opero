// NOVOURQ Commerce (eBay dropshipping, NOVOURQ own company only). Server-only.
// One place for the pricing rules, so the page, The Holy Trinity and The Holy Ghost all agree on every number.
// Products come from a supplier (wholesale or Amazon, switchable per product). This file never contacts eBay or a supplier:
// those connections need keys that live in Netlify environment variables and are added in a later step.
import { serviceClient as db } from '@/lib/admin-auth'
import { fleetLevel } from '@/lib/fleet-checks'
import { ebayConfigured } from '@/lib/commerce-ebay'
import type { Caller } from '@/lib/mailbox'

import { DEFAULT_RULES, productProfit, SOURCE_KINDS, type Rules } from '@/lib/commerce-pricing'
export * from '@/lib/commerce-pricing'

export async function commerceRules(businessId: string): Promise<Rules> {
  const { data } = await db.from('commerce_settings').select('default_markup_pct,default_ebay_fee_pct,min_profit').eq('user_id', businessId).maybeSingle()
  return data ? { default_markup_pct: Number(data.default_markup_pct), default_ebay_fee_pct: Number(data.default_ebay_fee_pct), min_profit: Number(data.min_profit) } : DEFAULT_RULES
}

// What the AI is told about Commerce (empty for anyone without Fleet-level access, which Commerce shares).
export async function commerceSummary(c: Caller): Promise<string> {
  if ((await fleetLevel(c)) === 'none') return ''
  const since = new Date(Date.now() - 86400000).toISOString()
  const [rules, { data: ps }, { data: os }, { count: errs }] = await Promise.all([
    commerceRules(c.businessId),
    db.from('commerce_products').select('title,source_kind,cost,sell_price,markup_pct,ebay_fee_pct,status,source_stock').eq('user_id', c.businessId),
    db.from('commerce_orders').select('status,sale_price,profit,needs_review,ordered_on').eq('user_id', c.businessId),
    db.from('commerce_sync_log').select('id', { count: 'exact', head: true }).eq('user_id', c.businessId).eq('ok', false).gte('created_at', since),
  ])
  const products = ps ?? [], orders = os ?? []
  if (!products.length && !orders.length) return ''
  const listed = products.filter((p: any) => p.status === 'Listed')
  const below = products.filter((p: any) => productProfit(p, rules).belowMin)
  const open = orders.filter((o: any) => ['To order', 'Ordered', 'Shipped', 'Issue'].includes(o.status))
  const month = new Date().toISOString().slice(0, 7)
  const monthProfit = orders.filter((o: any) => String(o.ordered_on).startsWith(month) && o.status !== 'Refunded').reduce((a: number, o: any) => a + Number(o.profit || 0), 0)
  return '## NOVOURQ Commerce, eBay dropshipping (left menu, Platform Owner, Commerce; NOVOURQ own company only, never mention to other companies)\n' +
    `- ${products.length} products (${listed.length} listed, ${products.filter((p: any) => p.source_kind === 'Amazon').length} sourced from Amazon, ${products.filter((p: any) => p.source_kind === 'Wholesale').length} wholesale). ${below.length} below the minimum profit of ${rules.min_profit}.\n` +
    `- ${open.length} open orders (${orders.filter((o: any) => o.status === 'To order').length} still to order from the supplier, ${orders.filter((o: any) => o.needs_review).length} need a person to review). Profit this month: ${monthProfit.toFixed(2)}.\n` +
    `- eBay connection: ${ebayConfigured() ? 'connected' : 'NOT connected yet (needs keys in Netlify), so nothing is sent to or read from eBay'}. Automation runs every 30 minutes and its log is in Commerce, Activity. ${errs ? errs + ' automation errors in the last day.' : ''} Amazon as a source is against eBay UK and Amazon rules and can get a seller account restricted; say so if asked. Amazon orders are never placed automatically.`
}

// Adds one product. Needs full access. Price comes from the markup rules unless one is given.
export async function addCommerceProduct(c: Caller, i: { title: string; source: string; cost: number; ref?: string; sell_price?: number }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  if ((await fleetLevel(c)) !== 'full') return { ok: false, error: 'Only people with full access can add Commerce products.' }
  const kind = SOURCE_KINDS.find(k => k.toLowerCase() === String(i.source || '').toLowerCase())
  if (!kind) return { ok: false, error: `Source must be one of: ${SOURCE_KINDS.join(', ')}.` }
  if (!i.title || !(Number(i.cost) > 0)) return { ok: false, error: 'A product needs a title and a cost above zero.' }
  const rules = await commerceRules(c.businessId)
  const p = { cost: Number(i.cost), sell_price: i.sell_price ?? null }
  const calc = productProfit(p, rules)
  const { error } = await db.from('commerce_products').insert({ user_id: c.businessId, title: i.title, source_kind: kind, source_ref: i.ref || null, cost: Number(i.cost), sell_price: calc.price, status: 'Draft' })
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `${i.title} (${kind}) saved as a Draft at ${calc.price}, profit ${calc.profit} per sale${calc.belowMin ? ', below your minimum profit' : ''}` }
}
