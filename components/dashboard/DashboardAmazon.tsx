'use client'
// Dashboard → Online orders (Amazon plus any store the company has added): spend this month and in total, orders on the way, payments declined, and the 5 latest orders.
// It reads the same /api/amazon-orders as Finance → Online Spending, so the two always agree, and fetches again every minute.
// Only people with Finance access get an answer from that route; for everyone else, and for a company with no online orders, the box stays out of sight.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { staffApi, SYM } from '@/lib/staff-api'

type Kind = 'ordered' | 'dispatched' | 'out_for_delivery' | 'delivered' | 'payment_declined' | 'cancelled'
type Order = { id: string; store?: string; order_no: string; status: Kind; items: string | null; item_count: number; total: number | null; currency: string; ordered_at: string | null; ignored: boolean }
const LABEL: Record<Kind, string> = { ordered: 'Order placed', dispatched: 'Dispatched', out_for_delivery: 'Out for delivery', delivered: 'Delivered', payment_declined: 'Payment declined', cancelled: 'Cancelled' }
const COL: Record<Kind, string> = { ordered: '#2F6DB5', dispatched: '#3B7DD8', out_for_delivery: '#6A5ACD', delivered: '#0E7C55', payment_declined: '#C0392B', cancelled: '#8A8F98' }
const BABY = 'linear-gradient(135deg,#EAF3FC,#C9DEF3)', INK = '#1D4E89', SUB = '#4A6F98', LINE = '#C9DEF3', NAVY = '#0f2150'
const money = (n: number, cur = 'GBP') => `${SYM[cur] ?? cur + ' '}${Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const counts = (o: Order) => !o.ignored && o.total != null && o.status !== 'payment_declined' && o.status !== 'cancelled'
const day = (s: string | null) => s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'
const isNew = (s: string | null) => !!s && Date.now() - new Date(s).getTime() < 6 * 3600e3

export default function DashboardAmazon() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const load = useCallback(() => staffApi('/api/amazon-orders').then(d => { setOrders(d.orders ?? []); if (d.more) setTimeout(load, 400) }).catch(() => setOrders(null)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  if (!orders || orders.length === 0) return null

  const month = new Date().toISOString().slice(0, 7)
  const spentMonth = orders.filter(o => counts(o) && (o.ordered_at ?? '').startsWith(month)).reduce((s, o) => s + Number(o.total), 0)
  const spentAll = orders.filter(counts).reduce((s, o) => s + Number(o.total), 0)
  const onWay = orders.filter(o => ['ordered', 'dispatched', 'out_for_delivery'].includes(o.status)).length
  const declined = orders.filter(o => o.status === 'payment_declined').length
  const stat = (l: string, v: React.ReactNode, s: string, red?: boolean) => (
    <div style={{ padding: '16px 22px', borderRight: '1px solid #eef1f8', minWidth: 0 }}>
      <div style={{ fontSize: 12, color: '#6b7fae' }}>{l}</div>
      <div style={{ fontSize: 26, fontWeight: 600, marginTop: 3, color: red ? '#C0392B' : NAVY }}>{v}</div>
      <div style={{ fontSize: 11.5, color: '#8a9bbf', marginTop: 2 }}>{s}</div>
    </div>
  )

  return (
    <section aria-label="Online orders" style={{ marginTop: 16 }}>
      <div style={{ fontSize: 12.5, letterSpacing: '.1em', textTransform: 'uppercase', color: '#34508a', fontWeight: 700, margin: '0 2px 8px' }}>Online spending</div>
      <div style={{ background: 'rgba(255,255,255,.9)', border: '1px solid rgba(47,91,214,.14)', borderRadius: 16, boxShadow: '0 6px 20px rgba(47,91,214,.08)', overflow: 'hidden' }}>
        <div style={{ background: BABY, borderBottom: `1px solid ${LINE}`, padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>Online orders</div>
            <div style={{ fontSize: 12, color: SUB, marginTop: 2 }}>Read from the order emails of Amazon and your other stores in your shared mailboxes, so it is always up to date</div>
          </div>
          <Link href="/staff-centre/finance/amazon" style={{ fontSize: 12.5, fontWeight: 700, color: '#2f5bd6', textDecoration: 'none', whiteSpace: 'nowrap' }}>Open Online Spending →</Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', borderBottom: '1px solid #eef1f8' }}>
          {stat('Spent this month', money(spentMonth), 'Accepted orders only')}
          {stat('Spent in total', money(spentAll), `${orders.filter(counts).length} orders counted`)}
          {stat('On the way', onWay, 'Placed, dispatched or out for delivery')}
          {stat('Payment declined', declined, declined ? 'Update the card on the store so they can ship' : 'None', declined > 0)}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 640 }}>
            <thead><tr style={{ textAlign: 'left', color: '#6b7fae', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.06em' }}>
              {['Date', 'Store', 'Items', 'Order number', 'Total', 'Status'].map((h, i) => <th key={h} style={{ padding: '10px 22px', fontWeight: 600, textAlign: i === 4 ? 'right' : 'left' }}>{h}</th>)}
            </tr></thead>
            <tbody>{orders.slice(0, 5).map(o => (
              <tr key={o.id} style={{ borderTop: '1px solid #eef1f8', opacity: o.ignored ? .55 : 1 }}>
                <td style={{ padding: '11px 22px', whiteSpace: 'nowrap' }}>{day(o.ordered_at)}</td>
                <td style={{ padding: '11px 22px', whiteSpace: 'nowrap' }}>{o.store || 'Amazon'}</td>
                <td style={{ padding: '11px 22px', maxWidth: 340 }}>
                  <span style={{ display: 'inline-block', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'bottom' }} title={o.items ?? ''}>{o.items || 'Order'}</span>
                  {isNew(o.ordered_at) && <span style={{ marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#eaf3fc', color: '#1F5BB0', font: '600 10.5px Inter, sans-serif' }}>New</span>}
                </td>
                <td style={{ padding: '11px 22px', whiteSpace: 'nowrap', color: '#2F6DB5' }}>{o.order_no}</td>
                <td style={{ padding: '11px 22px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>{o.total != null ? money(o.total, o.currency) : <span style={{ color: '#6b7fae', fontWeight: 400 }}>not shown</span>}</td>
                <td style={{ padding: '11px 22px' }}><span style={{ display: 'inline-block', padding: '3px 11px', borderRadius: 5, background: COL[o.status], color: '#fff', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{LABEL[o.status] ?? o.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div style={{ padding: '10px 22px', borderTop: '1px solid #eef1f8', fontSize: 11.5, color: '#6b7fae' }}>The 5 latest orders. Accepted orders count as money out on Finance Overview. Refreshes every minute.</div>
      </div>
    </section>
  )
}
