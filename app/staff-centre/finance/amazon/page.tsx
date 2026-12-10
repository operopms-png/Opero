'use client'
// Human Intelligence Hub → Finance → Amazon Spending. Every Amazon order the company has placed, read from the
// Amazon emails in the shared mailboxes (NOVOURQ: finance@). One row per order with its latest status. Orders
// with a total count as money out on Finance → Overview; "Don't count" removes one that is logged elsewhere.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { C, CrmPage, Body, Stat, Loading, Pill, Empty } from '../../../../components/crm/Page'
import { staffApi, SYM } from '../../../../lib/staff-api'

// Amazon amounts keep their pence (the shared money() helper rounds to whole pounds).
const money = (n: number, cur = 'GBP') => `${SYM[cur] ?? cur + ' '}${Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

type Kind = 'ordered' | 'dispatched' | 'out_for_delivery' | 'delivered' | 'payment_declined' | 'cancelled'
type Order = { id: string; order_no: string; status: Kind; items: string | null; item_count: number; total: number | null; currency: string; ordered_at: string | null; last_event_at: string | null; ignored: boolean }
const LABEL: Record<Kind, string> = { ordered: 'Order placed', dispatched: 'Dispatched', out_for_delivery: 'Out for delivery', delivered: 'Delivered', payment_declined: 'Payment declined', cancelled: 'Cancelled' }
const COL: Record<Kind, string> = { ordered: '#2F6DB5', dispatched: '#3B7DD8', out_for_delivery: '#6A5ACD', delivered: '#0E7C55', payment_declined: '#C0392B', cancelled: '#8A8F98' }
const counts = (o: Order) => !o.ignored && o.total != null && o.status !== 'payment_declined' && o.status !== 'cancelled'
const when = (s: string | null) => s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const FILTERS: [string, string][] = [['all', 'All'], ['active', 'In progress'], ['delivered', 'Delivered'], ['payment_declined', 'Payment declined'], ['cancelled', 'Cancelled']]

export default function AmazonSpending() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState('all')
  const load = useCallback(() => staffApi('/api/amazon-orders').then(d => { setOrders(d.orders); setErr(''); if (d.more) setTimeout(load, 400) }).catch(e => setErr(e.message)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); const f = () => load(); window.addEventListener('focus', f); return () => { clearInterval(t); window.removeEventListener('focus', f) } }, [load])

  const toggle = async (o: Order) => {
    setOrders(os => os && os.map(x => x.id === o.id ? { ...x, ignored: !x.ignored } : x))
    try { await staffApi('/api/amazon-orders', { action: 'ignore', id: o.id, ignored: !o.ignored }) } catch (e: any) { setErr(e.message); load() }
  }

  const month = new Date().toISOString().slice(0, 7)
  const list = (orders ?? []).filter(o => filter === 'all' ? true : filter === 'active' ? ['ordered', 'dispatched', 'out_for_delivery'].includes(o.status) : o.status === filter)
  const spentMonth = (orders ?? []).filter(o => counts(o) && (o.ordered_at ?? '').startsWith(month)).reduce((s, o) => s + Number(o.total), 0)
  const spentAll = (orders ?? []).filter(counts).reduce((s, o) => s + Number(o.total), 0)
  const declined = (orders ?? []).filter(o => o.status === 'payment_declined').length
  const open = (orders ?? []).filter(o => ['ordered', 'dispatched', 'out_for_delivery'].includes(o.status)).length

  return (
    <CrmPage>
      <Body>
        {err && <div style={{ color: C.red, marginBottom: 12 }}>{err}</div>}
        {!orders ? (!err && <Loading />) : <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
            <Stat label="Spent this month" value={money(spentMonth, 'GBP')} sub="Accepted orders only" />
            <Stat label="Spent in total" value={money(spentAll, 'GBP')} sub={`${(orders ?? []).filter(counts).length} orders counted`} />
            <Stat label="On the way" value={open} sub="Placed, dispatched or out for delivery" />
            <Stat label="Payment declined" value={<span style={{ color: declined ? '#C0392B' : undefined }}>{declined}</span>} sub={declined ? 'Update the card on Amazon so they can ship' : 'None'} />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '18px 0 12px' }}>
            {FILTERS.map(([k, l]) => <button key={k} onClick={() => setFilter(k)} style={{ padding: '6px 14px', borderRadius: 999, border: '1px solid ' + (filter === k ? '#2F6DB5' : C.border), background: filter === k ? '#2F6DB5' : '#fff', color: filter === k ? '#fff' : C.ink, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{l}</button>)}
          </div>

          <div style={{ background: '#fff', border: '1px solid ' + C.row, borderRadius: 8, overflowX: 'auto' }}>
            {list.length === 0 ? <Empty>No Amazon orders here yet. They appear as soon as Amazon’s emails reach a shared mailbox.</Empty> : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 760 }}>
                <thead><tr style={{ textAlign: 'left', color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: .5 }}>
                  {['Date', 'Items', 'Order number', 'Total', 'Status', ''].map((h, i) => <th key={i} style={{ padding: '10px 14px', fontWeight: 600, textAlign: i === 3 ? 'right' : 'left' }}>{h}</th>)}
                </tr></thead>
                <tbody>{list.map(o => (
                  <tr key={o.id} style={{ borderTop: '1px solid ' + C.row, opacity: o.ignored ? .55 : 1 }}>
                    <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>{when(o.ordered_at)}</td>
                    <td style={{ padding: '11px 14px', maxWidth: 360 }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={o.items ?? ''}>{o.items || 'Amazon order'}</div>
                      {o.item_count > 1 && <div style={{ fontSize: 12, color: C.muted }}>{o.item_count} items</div>}
                    </td>
                    <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}><a href={`https://www.amazon.co.uk/your-orders/order-details?orderID=${o.order_no}`} target="_blank" rel="noreferrer" style={{ color: '#2F6DB5' }}>{o.order_no}</a></td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>{o.total != null ? money(o.total, o.currency) : <span style={{ color: C.muted, fontWeight: 400 }}>not shown</span>}</td>
                    <td style={{ padding: '11px 14px' }}><Pill color={COL[o.status]}>{LABEL[o.status] ?? o.status}</Pill></td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button onClick={() => toggle(o)} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 12, cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit' }}>{o.ignored ? 'Count it again' : 'Don’t count'}</button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 12, lineHeight: 1.6 }}>
            Accepted orders with a total count as money out on <Link href="/staff-centre/finance" style={{ color: '#2F6DB5' }}>Finance → Overview</Link> under “Amazon purchases”. Declined and cancelled orders never count.
            If you also raise the same purchase in <Link href="/staff-centre/approvals" style={{ color: '#2F6DB5' }}>Approvals</Link>, press “Don’t count” on it here so it is not counted twice.
            A normal Amazon account has no approval step, so “Order placed” means Amazon accepted the order.
          </div>

          <details open={orders.length === 0} style={{ marginTop: 16, background: '#fff', border: '1px solid ' + C.row, borderRadius: 8, padding: '14px 18px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: C.ink, fontSize: 14 }}>How to connect your Amazon orders</summary>
            <ol style={{ margin: '12px 0 0', paddingLeft: 20, fontSize: 13.5, lineHeight: 1.7, color: C.ink }}>
              <li>Go to Human Intelligence Hub → Inbox → Email → Mailbox settings and add the mailbox that receives your Amazon emails. The quickest way is the Sign in with Google or Sign in with Microsoft buttons (they work once the platform owner has switched them on); otherwise enter the mailbox details by hand.</li>
              <li>Keep it as a shared mailbox, not Private. Only shared mailboxes are read, and a Private mailbox never is.</li>
              <li>If your Amazon emails go to a different address, either change the email on your Amazon account to the connected one, or set your mail provider to forward Amazon’s emails to it automatically. Only emails that still come from Amazon are recognised, so a manual “Fwd:” email is not read.</li>
              <li>That’s all. Orders appear here after the mailbox next syncs, new orders and declined payments ring the bell, and each company only ever sees its own orders.</li>
            </ol>
          </details>
        </>}
      </Body>
    </CrmPage>
  )
}
