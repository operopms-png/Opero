'use client'
// Human Intelligence Hub → Finance → Online Spending. Every online order the company has placed, read from the order emails in the
// shared mailboxes (NOVOURQ: finance@). Amazon is built in; each company adds its own other stores with Add account. One row per order
// with its latest status. Orders with a total count as money out on Finance → Overview; "Don't count" removes one logged elsewhere.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { C, CrmPage, Body, Stat, Loading, Pill, Empty, Modal, btn, input, label } from '../../../../components/crm/Page'
import { staffApi, SYM } from '../../../../lib/staff-api'
import { STORE_PRESETS } from '../../../../lib/store-parse'

type Kind = 'ordered' | 'dispatched' | 'out_for_delivery' | 'delivered' | 'payment_declined' | 'cancelled'
type Order = { id: string; store: string; order_no: string; status: Kind; items: string | null; item_count: number; total: number | null; currency: string; ordered_at: string | null; last_event_at: string | null; ignored: boolean }
type Account = { id: string; name: string; domains: string[] }
const LABEL: Record<Kind, string> = { ordered: 'Order placed', dispatched: 'Dispatched', out_for_delivery: 'Out for delivery', delivered: 'Delivered', payment_declined: 'Payment declined', cancelled: 'Cancelled' }
const COL: Record<Kind, string> = { ordered: '#2F6DB5', dispatched: '#3B7DD8', out_for_delivery: '#6A5ACD', delivered: '#0E7C55', payment_declined: '#C0392B', cancelled: '#8A8F98' }
const counts = (o: Order) => !o.ignored && o.total != null && o.status !== 'payment_declined' && o.status !== 'cancelled'
const when = (s: string | null) => s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const FILTERS: [string, string][] = [['all', 'All'], ['active', 'In progress'], ['delivered', 'Delivered'], ['payment_declined', 'Payment declined'], ['cancelled', 'Cancelled']]

// Order amounts keep their pence (the shared money() helper rounds to whole pounds).
const money = (n: number, cur = 'GBP') => `${SYM[cur] ?? cur + ' '}${Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function OnlineSpending() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState('all')
  const [store, setStore] = useState('all')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [busy, setBusy] = useState(false)
  const [formErr, setFormErr] = useState('')
  const load = useCallback(() => staffApi('/api/amazon-orders').then(d => { setOrders(d.orders); setAccounts(d.accounts ?? []); setErr(''); if (d.more) setTimeout(load, 400) }).catch(e => setErr(e.message)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); const f = () => load(); window.addEventListener('focus', f); return () => { clearInterval(t); window.removeEventListener('focus', f) } }, [load])

  const toggle = async (o: Order) => {
    setOrders(os => os && os.map(x => x.id === o.id ? { ...x, ignored: !x.ignored } : x))
    try { await staffApi('/api/amazon-orders', { action: 'ignore', id: o.id, ignored: !o.ignored }) } catch (e: any) { setErr(e.message); load() }
  }
  const addAccount = async (n: string, d: string) => {
    setBusy(true); setFormErr('')
    try { await staffApi('/api/amazon-orders', { action: 'add_account', name: n, domains: d }); setAdding(false); setName(''); setDomain(''); setOrders(null); load() }
    catch (e: any) { setFormErr(e.message) }
    setBusy(false)
  }
  const removeAccount = async (a: Account) => {
    if (!window.confirm(`Remove ${a.name}? Its orders are taken off this page and out of your spending. Emails in your mailbox are not touched.`)) return
    try { await staffApi('/api/amazon-orders', { action: 'remove_account', id: a.id }); if (store === a.name) setStore('all'); setOrders(null); load() } catch (e: any) { setErr(e.message) }
  }

  const month = new Date().toISOString().slice(0, 7)
  const inStore = (orders ?? []).filter(o => store === 'all' || o.store === store)
  const list = inStore.filter(o => filter === 'all' ? true : filter === 'active' ? ['ordered', 'dispatched', 'out_for_delivery'].includes(o.status) : o.status === filter)
  const spentMonth = inStore.filter(o => counts(o) && (o.ordered_at ?? '').startsWith(month)).reduce((s, o) => s + Number(o.total), 0)
  const spentAll = inStore.filter(counts).reduce((s, o) => s + Number(o.total), 0)
  const declined = inStore.filter(o => o.status === 'payment_declined').length
  const open = inStore.filter(o => ['ordered', 'dispatched', 'out_for_delivery'].includes(o.status)).length
  const stores = ['Amazon', ...accounts.map(a => a.name)]
  const have = new Set(stores.map(s => s.toLowerCase()))
  const pill = (on: boolean): React.CSSProperties => ({ padding: '6px 14px', borderRadius: 999, border: '1px solid ' + (on ? '#2F6DB5' : C.border), background: on ? '#2F6DB5' : '#fff', color: on ? '#fff' : C.ink, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' })

  return (
    <CrmPage>
      <Body>
        {err && <div style={{ color: C.red, marginBottom: 12 }}>{err}</div>}
        {!orders ? (!err && <Loading />) : <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
            <span style={{ fontSize: 12.5, color: C.muted, marginRight: 4 }}>Stores</span>
            <button onClick={() => setStore('all')} style={pill(store === 'all')}>All stores</button>
            {stores.map(s => <button key={s} onClick={() => setStore(s)} style={pill(store === s)}>{s}</button>)}
            <button onClick={() => { setAdding(true); setFormErr('') }} style={{ ...pill(false), borderStyle: 'dashed', color: '#2F6DB5', borderColor: '#2F6DB5' }}>+ Add account</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }}>
            <Stat label="Spent this month" value={money(spentMonth, 'GBP')} sub="Accepted orders only" />
            <Stat label="Spent in total" value={money(spentAll, 'GBP')} sub={`${inStore.filter(counts).length} orders counted`} />
            <Stat label="On the way" value={open} sub="Placed, dispatched or out for delivery" />
            <Stat label="Payment declined" value={<span style={{ color: declined ? '#C0392B' : undefined }}>{declined}</span>} sub={declined ? 'Update the card on the store so they can ship' : 'None'} />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '18px 0 12px' }}>
            {FILTERS.map(([k, l]) => <button key={k} onClick={() => setFilter(k)} style={pill(filter === k)}>{l}</button>)}
          </div>

          <div style={{ background: '#fff', border: '1px solid ' + C.row, borderRadius: 8, overflowX: 'auto' }}>
            {list.length === 0 ? <Empty>No orders here yet. They appear as soon as a store’s order emails reach a shared mailbox.</Empty> : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 820 }}>
                <thead><tr style={{ textAlign: 'left', color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: .5 }}>
                  {['Date', 'Store', 'Items', 'Order number', 'Total', 'Status', ''].map((h, i) => <th key={i} style={{ padding: '10px 14px', fontWeight: 600, textAlign: i === 4 ? 'right' : 'left' }}>{h}</th>)}
                </tr></thead>
                <tbody>{list.map(o => (
                  <tr key={o.id} style={{ borderTop: '1px solid ' + C.row, opacity: o.ignored ? .55 : 1 }}>
                    <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>{when(o.ordered_at)}</td>
                    <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>{o.store}</td>
                    <td style={{ padding: '11px 14px', maxWidth: 320 }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={o.items ?? ''}>{o.items || 'Order'}</div>
                      {o.item_count > 1 && <div style={{ fontSize: 12, color: C.muted }}>{o.item_count} items</div>}
                    </td>
                    <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>
                      {o.store === 'Amazon' ? <a href={`https://www.amazon.co.uk/your-orders/order-details?orderID=${o.order_no}`} target="_blank" rel="noreferrer" style={{ color: '#2F6DB5' }}>{o.order_no}</a> : o.order_no}
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>{o.total != null ? money(o.total, o.currency) : <span style={{ color: C.muted, fontWeight: 400 }}>amount not shown</span>}</td>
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
            Accepted orders with a total count as money out on <Link href="/staff-centre/finance" style={{ color: '#2F6DB5' }}>Finance → Overview</Link> under “[Store] purchases”. Declined and cancelled orders never count.
            If you also raise the same purchase in <Link href="/staff-centre/approvals" style={{ color: '#2F6DB5' }}>Approvals</Link>, press “Don’t count” on it here so it is not counted twice.
            A normal Amazon account has no approval step, so “Order placed” means Amazon accepted the order. Amazon is read exactly; other stores are read more cautiously, so check an amount that looks wrong and press “Don’t count” on a mistake.
          </div>

          {accounts.length > 0 && (
            <div style={{ marginTop: 16, background: '#fff', border: '1px solid ' + C.row, borderRadius: 8, padding: '14px 18px' }}>
              <div style={{ fontWeight: 600, color: C.ink, fontSize: 14, marginBottom: 8 }}>Your store accounts</div>
              {accounts.map(a => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderTop: '1px solid ' + C.row, fontSize: 13.5, flexWrap: 'wrap' }}>
                  <div><b>{a.name}</b> <span style={{ color: C.muted }}>· reads emails from {a.domains.join(', ')}</span></div>
                  <button onClick={() => removeAccount(a)} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 12, cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit' }}>Remove</button>
                </div>
              ))}
            </div>
          )}

          <details open={orders.length === 0} style={{ marginTop: 16, background: '#fff', border: '1px solid ' + C.row, borderRadius: 8, padding: '14px 18px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: C.ink, fontSize: 14 }}>How to connect your orders</summary>
            <ol style={{ margin: '12px 0 0', paddingLeft: 20, fontSize: 13.5, lineHeight: 1.7, color: C.ink }}>
              <li>Go to Human Intelligence Hub → Inbox → Email → Mailbox settings and add the mailbox that receives your order emails. The quickest way is the Sign in with Google or Sign in with Microsoft buttons (they work once the platform owner has switched them on); otherwise enter the mailbox details by hand.</li>
              <li>Keep it as a shared mailbox, not Private. Only shared mailboxes are read, and a Private mailbox never is.</li>
              <li>Amazon needs nothing more. For any other store, press + Add account here and pick the store, or add its email domain (for example ebay.co.uk), so the portal knows which emails to read.</li>
              <li>If a store emails a different address, either change the email on your store account to the connected one, or set your mail provider to forward the store’s emails to it automatically. Only emails that still come from the store are recognised, so a manual “Fwd:” email is not read.</li>
              <li>That’s all. Orders appear here after the mailbox next syncs, new orders and declined payments ring the bell, and each company only ever sees its own orders and stores.</li>
            </ol>
          </details>
        </>}
      </Body>

      {adding && (
        <Modal title="Add a store account" onClose={() => setAdding(false)} width={520}>
          <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.6, marginBottom: 14 }}>Pick a store, or add your own. The portal then reads that store’s order emails from your shared mailboxes. Nothing is bought or sent.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            {STORE_PRESETS.map(p => <button key={p.name} disabled={busy || have.has(p.name.toLowerCase())} onClick={() => addAccount(p.name, p.domains.join(','))} style={{ ...pill(false), opacity: have.has(p.name.toLowerCase()) ? .45 : 1, cursor: have.has(p.name.toLowerCase()) ? 'default' : 'pointer' }}>{have.has(p.name.toLowerCase()) ? p.name + ' ✓' : '+ ' + p.name}</button>)}
          </div>
          <div style={{ borderTop: '1px solid ' + C.row, margin: '16px 0 14px' }} />
          <div style={{ marginBottom: 12 }}><label style={label}>Store name</label><input style={input} value={name} onChange={e => setName(e.target.value)} placeholder="For example Temu" maxLength={40} /></div>
          <div style={{ marginBottom: 12 }}><label style={label}>Email domain the order emails come from</label><input style={input} value={domain} onChange={e => setDomain(e.target.value)} placeholder="For example temu.com" />
            <div style={{ fontSize: 12, color: C.muted, marginTop: 5 }}>The part after the @ in the store’s order emails. Separate more than one with a comma.</div></div>
          {formErr && <div style={{ color: C.red, fontSize: 13, marginBottom: 10 }}>{formErr}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button style={btn('ghost')} onClick={() => setAdding(false)}>Cancel</button>
            <button style={btn('gold')} disabled={busy || !name.trim() || !domain.trim()} onClick={() => addAccount(name, domain)}>{busy ? 'Adding…' : 'Add store'}</button>
          </div>
        </Modal>
      )}
    </CrmPage>
  )
}
