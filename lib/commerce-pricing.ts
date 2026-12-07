// NOVOURQ Commerce pricing rules. No server code, so the page and the server both import it.
export const SOURCE_KINDS = ['Wholesale', 'Amazon']
export const PRODUCT_STATUS = ['Draft', 'Listed', 'Paused', 'Out of stock', 'Ended']
export const ORDER_STATUS = ['To order', 'Ordered', 'Shipped', 'Delivered', 'Issue', 'Refunded']

export type Rules = { default_markup_pct: number; default_ebay_fee_pct: number; min_profit: number }
export const DEFAULT_RULES: Rules = { default_markup_pct: 30, default_ebay_fee_pct: 13, min_profit: 2 }

// Selling price from cost: cost plus markup, then rounded up to .99. A typed sell_price always wins.
export function suggestPrice(cost: number, markupPct: number) {
  const raw = cost * (1 + markupPct / 100)
  const p = Math.floor(raw) + 0.99
  return p >= raw ? p : p + 1
}

// Profit per sale after eBay's cut and the supplier's cost. Fee percentage applies to the sell price.
export function productProfit(p: { cost: any; sell_price: any; markup_pct?: any; ebay_fee_pct?: any }, r: Rules = DEFAULT_RULES) {
  const cost = Number(p.cost || 0)
  const markup = p.markup_pct != null && p.markup_pct !== '' ? Number(p.markup_pct) : r.default_markup_pct
  const price = p.sell_price != null && p.sell_price !== '' ? Number(p.sell_price) : suggestPrice(cost, markup)
  const feePct = p.ebay_fee_pct != null && p.ebay_fee_pct !== '' ? Number(p.ebay_fee_pct) : r.default_ebay_fee_pct
  const fee = +(price * feePct / 100).toFixed(2)
  const profit = +(price - fee - cost).toFixed(2)
  return { price: +price.toFixed(2), fee, profit, marginPct: price ? +((profit / price) * 100).toFixed(1) : 0, belowMin: profit < r.min_profit }
}

