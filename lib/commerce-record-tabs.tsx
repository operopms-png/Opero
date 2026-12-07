import type { RecordTabConfig } from '@/components/pm/RecordTab'
import { productProfit, SOURCE_KINDS, PRODUCT_STATUS, ORDER_STATUS } from '@/lib/commerce-pricing'

// NOVOURQ Commerce list tabs (NOVOURQ own company only). They reuse RecordTab; the parent is the supplier.
// Money is shown in the company currency symbol; eBay UK sales are in £.
const m = (n: any) => (n == null || n === '' ? '—' : `£${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const PARENT = { table: 'commerce_suppliers', cols: 'name', label: 'supplier', all: 'No supplier' }
const NOPARENT = { table: '', cols: '', label: 'supplier' }
const green = '#067647', red = '#B42318', amber = '#B54708'

export const COMMERCE_SUPPLIERS: RecordTabConfig = {
  table: 'commerce_suppliers', noun: 'supplier', empty: 'No suppliers yet', orderBy: 'created_at', ascending: false, parent: NOPARENT,
  defaults: { kind: 'Wholesale', api_status: 'Manual only' },
  fields: [
    { key: 'name', label: 'Supplier name', required: true },
    { key: 'kind', label: 'Type', type: 'select', options: ['Wholesale', 'Amazon', 'Other'], required: true, half: true },
    { key: 'api_status', label: 'Connection', type: 'select', options: ['Not connected', 'Connected', 'Manual only'], required: true, half: true },
    { key: 'website', label: 'Website', half: true },
    { key: 'contact', label: 'Contact', half: true },
    { key: 'feed_url', label: 'Stock and price feed link (JSON or CSV with sku, price, stock)' },
    { key: 'order_method', label: 'How orders are placed', type: 'select', options: ['Manual', 'Email', 'API'], half: true },
    { key: 'handling_days', label: 'Days to dispatch', type: 'number', half: true },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { label: 'Supplier', width: '1.4fr', render: r => <b>{r.name}</b> },
    { label: 'Type', width: '110px', render: r => r.kind },
    { label: 'Connection', width: '130px', render: r => r.api_status },
    { label: 'Dispatch', width: '90px', render: r => (r.handling_days != null ? `${r.handling_days}d` : '—') },
  ],
}

export const COMMERCE_PRODUCTS = (rules: { default_markup_pct: number; default_ebay_fee_pct: number; min_profit: number }): RecordTabConfig => ({
  table: 'commerce_products', noun: 'product', empty: 'No products yet', orderBy: 'created_at', ascending: false, parent: PARENT,
  defaults: { source_kind: 'Wholesale', status: 'Draft' },
  fields: [
    { key: 'title', label: 'Product title (as it will show on eBay)', required: true },
    { key: 'source_kind', label: 'Source', type: 'select', options: SOURCE_KINDS, required: true, half: true },
    { key: 'supplier_id', label: 'Supplier', type: 'property', half: true },
    { key: 'source_ref', label: 'Supplier SKU or Amazon ASIN', half: true },
    { key: 'source_url', label: 'Source link', half: true },
    { key: 'cost', label: 'Your cost, delivered', type: 'number', required: true, half: true },
    { key: 'source_stock', label: 'Stock at source', type: 'number', half: true },
    { key: 'markup_pct', label: 'Markup % (blank = default)', type: 'number', half: true },
    { key: 'sell_price', label: 'Sell price (blank = from markup)', type: 'number', half: true },
    { key: 'ebay_fee_pct', label: 'eBay fee % (blank = default)', type: 'number', half: true },
    { key: 'ebay_category_id', label: 'eBay category id', half: true },
    { key: 'image_urls', label: 'Image links (one per line)', type: 'textarea' },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'ebay_item_id', label: 'eBay item number (filled when listed)', half: true },
    { key: 'status', label: 'Status', type: 'select', options: PRODUCT_STATUS, required: true },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { label: 'Product', width: '1.6fr', render: r => <b>{r.title}</b> },
    { label: 'Source', width: '100px', render: r => (r.source_kind === 'Amazon' ? <span style={{ color: amber, fontWeight: 600 }}>Amazon</span> : r.source_kind) },
    { label: 'Cost', width: '90px', render: r => m(r.cost) },
    { label: 'Sells at', width: '90px', render: r => m(productProfit(r, rules).price) },
    { label: 'Profit', width: '100px', render: r => { const p = productProfit(r, rules); return <span style={{ color: p.belowMin ? red : green, fontWeight: 600 }}>{m(p.profit)} ({p.marginPct}%)</span> } },
    { label: 'Stock', width: '70px', render: r => (r.source_stock == null ? '—' : r.source_stock === 0 ? <span style={{ color: red, fontWeight: 600 }}>0</span> : r.source_stock) },
    { label: 'Status', width: '110px', render: r => r.status },
  ],
  actions: [
    { label: 'List on eBay', show: r => r.status === 'Draft' || r.status === 'Paused', patch: () => ({ status: 'Listed' }) },
    { label: 'Pause', show: r => r.status === 'Listed', patch: () => ({ status: 'Paused' }) },
  ],
  summary: rows => [
    { label: 'Products', value: String(rows.length) },
    { label: 'Listed', value: String(rows.filter(r => r.status === 'Listed').length), tone: 'ok' },
    { label: 'Below minimum profit', value: String(rows.filter(r => productProfit(r, rules).belowMin).length), tone: rows.some(r => productProfit(r, rules).belowMin) ? 'warn' : undefined },
    { label: 'From Amazon', value: String(rows.filter(r => r.source_kind === 'Amazon').length), tone: rows.some(r => r.source_kind === 'Amazon') ? 'warn' : undefined },
  ],
})

export const COMMERCE_ORDERS: RecordTabConfig = {
  table: 'commerce_orders', noun: 'order', empty: 'No orders yet', orderBy: 'ordered_on', ascending: false, parent: NOPARENT,
  defaults: { status: 'To order', quantity: 1 },
  fields: [
    { key: 'ordered_on', label: 'Order date', type: 'date', required: true, half: true },
    { key: 'ebay_order_id', label: 'eBay order number', half: true },
    { key: 'buyer', label: 'Buyer', half: true },
    { key: 'quantity', label: 'Quantity', type: 'number', half: true },
    { key: 'sale_price', label: 'Sale price (total)', type: 'number', required: true, half: true },
    { key: 'ebay_fees', label: 'eBay fees', type: 'number', half: true },
    { key: 'supplier_cost', label: 'Supplier cost', type: 'number', half: true },
    { key: 'status', label: 'Status', type: 'select', options: ORDER_STATUS, required: true, half: true },
    { key: 'supplier_order_ref', label: 'Supplier order reference', half: true },
    { key: 'tracking', label: 'Tracking number (sent to eBay automatically)', half: true },
    { key: 'carrier', label: 'Carrier code (e.g. ROYAL_MAIL, DPD)', half: true },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { label: 'Date', width: '100px', render: r => r.ordered_on },
    { label: 'Order', width: '1.2fr', render: r => <b>{r.ebay_order_id ?? '—'}{r.buyer ? ` · ${r.buyer}` : ''}</b> },
    { label: 'Sale', width: '90px', render: r => m(r.sale_price) },
    { label: 'Profit', width: '90px', render: r => <span style={{ color: Number(r.profit) < 0 ? red : green, fontWeight: 600 }}>{m(r.profit)}</span> },
    { label: 'Status', width: '100px', render: r => (r.status === 'Issue' || r.needs_review ? <span style={{ color: red, fontWeight: 600 }}>{r.status}</span> : r.status) },
  ],
  actions: [
    { label: 'Ordered', show: r => r.status === 'To order', patch: () => ({ status: 'Ordered' }) },
    { label: 'Shipped', show: r => r.status === 'Ordered', patch: () => ({ status: 'Shipped' }) },
    { label: 'Delivered', show: r => r.status === 'Shipped', patch: () => ({ status: 'Delivered' }) },
  ],
  summary: rows => {
    const live = rows.filter(r => r.status !== 'Refunded')
    return [
      { label: 'Orders', value: String(rows.length) },
      { label: 'To order', value: String(rows.filter(r => r.status === 'To order').length), tone: rows.some(r => r.status === 'To order') ? 'warn' : undefined },
      { label: 'Profit', value: m(live.reduce((a, r) => a + Number(r.profit || 0), 0)), tone: 'ok' },
    ]
  },
}
