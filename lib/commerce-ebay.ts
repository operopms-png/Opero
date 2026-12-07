// eBay UK client for NOVOURQ Commerce. Server-only. Uses eBay's Sell Inventory and Sell Fulfillment REST APIs.
// Needs these Netlify environment variables (nothing is stored in the database):
//   EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, EBAY_REFRESH_TOKEN (from the seller account's consent flow),
//   EBAY_FULFILLMENT_POLICY_ID, EBAY_PAYMENT_POLICY_ID, EBAY_RETURN_POLICY_ID, EBAY_MERCHANT_LOCATION_KEY.
// Without them every call returns a clear "not connected" error and the sync does nothing.
const API = 'https://api.ebay.com'
const SCOPES = 'https://api.ebay.com/oauth/api_scope/sell.inventory https://api.ebay.com/oauth/api_scope/sell.fulfillment'

export function ebayConfigured() {
  return !!(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET && process.env.EBAY_REFRESH_TOKEN)
}
export function ebayListingReady() {
  return ebayConfigured() && !!(process.env.EBAY_FULFILLMENT_POLICY_ID && process.env.EBAY_PAYMENT_POLICY_ID && process.env.EBAY_RETURN_POLICY_ID && process.env.EBAY_MERCHANT_LOCATION_KEY)
}

let cached: { token: string; exp: number } | null = null
async function token(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60000) return cached.token
  if (!ebayConfigured()) throw new Error('eBay is not connected: add EBAY_CLIENT_ID, EBAY_CLIENT_SECRET and EBAY_REFRESH_TOKEN in Netlify.')
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64')
  const r = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: process.env.EBAY_REFRESH_TOKEN!, scope: SCOPES }),
  })
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) throw new Error(`eBay sign-in failed (${r.status}): ${j.error_description || j.error || 'no detail'}`)
  cached = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 7200) * 1000 }
  return cached.token
}

async function call(method: string, path: string, body?: any): Promise<any> {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', 'Content-Language': 'en-GB', 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_GB' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await r.text()
  let j: any = null
  try { j = text ? JSON.parse(text) : null } catch { /* some calls return no body */ }
  if (!r.ok) {
    const msg = j?.errors?.map((e: any) => e.longMessage || e.message).join('; ') || text.slice(0, 200)
    throw new Error(`eBay ${method} ${path.split('?')[0]} failed (${r.status}): ${msg}`)
  }
  return j
}

export type ListInput = { sku: string; title: string; description: string; imageUrls: string[]; quantity: number; price: number; categoryId: string }

// Creates the inventory item and the offer, then publishes it. Returns the offer id and the live listing id.
export async function publishListing(i: ListInput): Promise<{ offerId: string; listingId: string }> {
  if (!ebayListingReady()) throw new Error('eBay listing needs the three policy ids and the merchant location key set in Netlify.')
  await call('PUT', `/sell/inventory/v1/inventory_item/${encodeURIComponent(i.sku)}`, {
    availability: { shipToLocationAvailability: { quantity: i.quantity } },
    condition: 'NEW',
    product: { title: i.title.slice(0, 80), description: i.description || i.title, imageUrls: i.imageUrls },
  })
  const offer = await call('POST', '/sell/inventory/v1/offer', {
    sku: i.sku, marketplaceId: 'EBAY_GB', format: 'FIXED_PRICE', availableQuantity: i.quantity, categoryId: i.categoryId,
    listingDescription: i.description || i.title,
    listingPolicies: { fulfillmentPolicyId: process.env.EBAY_FULFILLMENT_POLICY_ID, paymentPolicyId: process.env.EBAY_PAYMENT_POLICY_ID, returnPolicyId: process.env.EBAY_RETURN_POLICY_ID },
    merchantLocationKey: process.env.EBAY_MERCHANT_LOCATION_KEY,
    pricingSummary: { price: { value: i.price.toFixed(2), currency: 'GBP' } },
  })
  const pub = await call('POST', `/sell/inventory/v1/offer/${offer.offerId}/publish`)
  return { offerId: String(offer.offerId), listingId: String(pub.listingId) }
}

// Changes price and/or quantity of a live listing. Quantity 0 makes it unavailable without ending it.
export async function updatePriceQuantity(sku: string, offerId: string, price: number, quantity: number) {
  await call('POST', '/sell/inventory/v1/bulk_update_price_quantity', {
    requests: [{ sku, shipToLocationAvailability: { quantity }, offers: [{ offerId, availableQuantity: quantity, price: { value: price.toFixed(2), currency: 'GBP' } }] }],
  })
}

export async function endListing(offerId: string) {
  await call('POST', `/sell/inventory/v1/offer/${offerId}/withdraw`)
}

export type EbayOrder = { orderId: string; created: string; buyer: string; total: number; fees: number; lineItemId: string; sku: string; quantity: number; shipTo: any }

// Orders that still need sending (not started or in progress). One row per line item.
export async function newOrders(): Promise<EbayOrder[]> {
  const j = await call('GET', '/sell/fulfillment/v1/order?filter=orderfulfillmentstatus:%7BNOT_STARTED%7CIN_PROGRESS%7D&limit=50')
  const out: EbayOrder[] = []
  for (const o of j?.orders ?? []) {
    for (const li of o.lineItems ?? []) {
      out.push({
        orderId: o.orderId, created: String(o.creationDate ?? '').slice(0, 10), buyer: o.buyer?.username ?? '',
        total: Number(li.total?.value ?? o.pricingSummary?.total?.value ?? 0), fees: Number(o.totalMarketplaceFee?.value ?? 0),
        lineItemId: li.lineItemId, sku: li.sku, quantity: Number(li.quantity ?? 1),
        shipTo: o.fulfillmentStartInstructions?.[0]?.shippingStep?.shipTo ?? null,
      })
    }
  }
  return out
}

// Sends the tracking number to eBay, which marks the order shipped for the buyer.
export async function pushTracking(orderId: string, lineItemId: string, quantity: number, carrier: string, tracking: string) {
  await call('POST', `/sell/fulfillment/v1/order/${encodeURIComponent(orderId)}/shipping_fulfillment`, {
    lineItems: [{ lineItemId, quantity }], shippedDate: new Date().toISOString(), shippingCarrierCode: carrier, trackingNumber: tracking,
  })
}

// Public eBay UK prices for a search, used by Research. Needs only the app keys (no seller sign-in).
let appTok: { token: string; exp: number } | null = null
async function appToken(): Promise<string> {
  if (appTok && appTok.exp > Date.now() + 60000) return appTok.token
  if (!process.env.EBAY_CLIENT_ID || !process.env.EBAY_CLIENT_SECRET) throw new Error('eBay is not connected: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET in Netlify.')
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64')
  const r = await fetch(`${API}/identity/v1/oauth2/token`, { method: 'POST', headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }) })
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) throw new Error(`eBay sign-in failed (${r.status})`)
  appTok = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 7200) * 1000 }
  return appTok.token
}

// Median asking price and how many sellers are listing it, for new items on eBay UK.
export async function marketPrice(query: string): Promise<{ median: number; sellers: number } | null> {
  const r = await fetch(`${API}/buy/browse/v1/item_summary/search?q=${encodeURIComponent(query)}&limit=40&filter=${encodeURIComponent('conditions:{NEW},buyingOptions:{FIXED_PRICE}')}`, { headers: { Authorization: `Bearer ${await appToken()}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_GB' } })
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`eBay search failed (${r.status})`)
  const prices = (j.itemSummaries ?? []).map((x: any) => Number(x.price?.value)).filter((n: number) => n > 0).sort((a: number, b: number) => a - b)
  if (!prices.length) return null
  return { median: prices[Math.floor(prices.length / 2)], sellers: Number(j.total ?? prices.length) }
}
