'use client'
// NOVOURQ Commerce dashboard: sales, profit and what needs a person, from commerce_products and commerce_orders.
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { productProfit, type Rules } from '@/lib/commerce-pricing'

const m = (n: number) => `£${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const tile: React.CSSProperties = { background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, padding: '14px 16px', cursor: 'pointer', textAlign: 'left' }

export default function CommerceDashboard({ userId, rules, go }: { userId: string; rules: Rules; go: (tab: string) => void }) {
  const [products, setProducts] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  useEffect(() => {
    if (!userId) return
    let alive = true
    const load = async () => {
      const [p, o] = await Promise.all([
        supabase.from('commerce_products').select('*').eq('user_id', userId),
        supabase.from('commerce_orders').select('*').eq('user_id', userId),
      ])
      if (!alive) return
      setProducts(p.data ?? []); setOrders(o.data ?? [])
    }
    load()
    const t = setInterval(load, 30000) // shared numbers refresh themselves
    return () => { alive = false; clearInterval(t) }
  }, [userId])

  const month = new Date().toISOString().slice(0, 7)
  const live = orders.filter(o => o.status !== 'Refunded')
  const thisMonth = live.filter(o => String(o.ordered_on).startsWith(month))
  const sum = (rows: any[], k: string) => rows.reduce((a, r) => a + Number(r[k] || 0), 0)
  const toOrder = orders.filter(o => o.status === 'To order')
  const review = orders.filter(o => o.needs_review || o.status === 'Issue')
  const below = products.filter(p => productProfit(p, rules).belowMin)
  const oos = products.filter(p => p.status === 'Listed' && p.source_stock === 0)
  const amazon = products.filter(p => p.source_kind === 'Amazon' && p.status === 'Listed')

  const T = (label: string, value: string, tab: string, warn = false) => (
    <button key={label} onClick={() => go(tab)} style={{ ...tile, borderColor: warn ? '#FEC84B' : '#E4E7EC' }}>
      <div style={{ fontSize: 12, color: '#667085' }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color: warn ? '#B54708' : '#101828' }}>{value}</div>
    </button>
  )
  return (
    <div style={{ padding: '20px 28px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
        {T('Sales this month', m(sum(thisMonth, 'sale_price')), 'Orders')}
        {T('Profit this month', m(sum(thisMonth, 'profit')), 'Orders')}
        {T('Profit all time', m(sum(live, 'profit')), 'Orders')}
        {T('Listed products', String(products.filter(p => p.status === 'Listed').length), 'Products')}
        {T('Orders to place', String(toOrder.length), 'Orders', toOrder.length > 0)}
        {T('Orders needing review', String(review.length), 'Orders', review.length > 0)}
        {T('Below minimum profit', String(below.length), 'Products', below.length > 0)}
        {T('Listed but out of stock', String(oos.length), 'Products', oos.length > 0)}
      </div>
      {amazon.length > 0 && (
        <div style={{ marginTop: 16, padding: '12px 14px', background: '#FFFAEB', border: '1px solid #FEC84B', borderRadius: 8, fontSize: 13, color: '#93370D', lineHeight: 1.5 }}>
          {amazon.length} listed product{amazon.length === 1 ? ' is' : 's are'} sourced from Amazon. Buying from Amazon to fill eBay orders is against eBay UK and Amazon rules and can get a seller account restricted. Switch a product to Wholesale in Products, Edit, Source.
        </div>
      )}
      <div style={{ marginTop: 16, fontSize: 12.5, color: '#667085', lineHeight: 1.5 }}>
        eBay and supplier connections are not switched on yet, so listings, stock and orders are entered by hand for now.
      </div>
    </div>
  )
}
