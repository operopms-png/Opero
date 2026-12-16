'use client'
// My Money → Spending → Email receipts. Shows whether your private Gmail is being read for order receipts (Amazon, eBay, Etsy, AliExpress
// and any store you add), switches it on or off, scans now, and adds or removes stores. Only your own private mailbox is ever read.
import React, { useCallback, useEffect, useState } from 'react'
import { C, btn, input } from '../crm/Page'
import { ownerFetch } from '../../lib/platform-fetch'
import { money } from '../../lib/owner-money-calc'

type St = { on: boolean; mailboxes: { email: string; connected: boolean }[]; stores: { name: string; domains: string[] }[]; extra: { name: string; domains: string[] }[]; lastScan: string | null; thisMonth: { items: number; totals: Record<string, number> }; total: number; shops: { name: string; orders: number; spent: Record<string, number>; last: string | null; latest: { subject: string; date: string } | null }[] }
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + C.border, borderRadius: 8, padding: '14px 16px', marginBottom: 14 }

export default function EmailReceipts({ onChanged }: { onChanged: () => void }) {
  const [s, setS] = useState<St | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(''); const [dom, setDom] = useState('')
  const load = useCallback(async () => { const r = await ownerFetch('/api/platform/money/email'); if (r.ok) setS(r.data) }, [])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])
  const go = async (body: Record<string, any>) => {
    setBusy(true); setMsg(null)
    const r = await ownerFetch('/api/platform/money/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    setBusy(false)
    if (!r.ok) { setMsg({ t: r.data?.error || 'Something went wrong. Please try again.', bad: true }); return }
    setMsg({ t: r.data.text }); if (r.data.status) setS(r.data.status); onChanged()
  }
  if (!s) return null
  const got = Object.entries(s.thisMonth.totals).map(([c, v]) => money(v, c)).join(' + ')
  return (
    <div style={card}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>Email receipts</div>
        <span style={{ fontSize: 12, fontWeight: 600, padding: '2px 9px', borderRadius: 10, background: s.on ? '#E7F6EC' : '#F1F2F4', color: s.on ? '#1B7A3A' : C.muted }}>{s.on ? 'On' : 'Off'}</span>
        <div style={{ flex: 1 }} />
        {s.on && <button style={btn('ghost', true)} disabled={busy} onClick={() => go({ action: 'scan' })}>{busy ? 'Reading…' : 'Scan now'}</button>}
        <button style={btn('ghost', true)} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Stores and help'}</button>
        <button style={{ ...btn(s.on ? 'ghost' : 'gold', true), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => go({ action: s.on ? 'off' : 'on' })}>{s.on ? 'Switch off' : 'Switch on'}</button>
      </div>
      <div style={{ fontSize: 13, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
        {s.on
          ? <>Reading order receipts from {s.mailboxes.length ? s.mailboxes.map(m => m.email).join(', ') : 'your private mailbox'}. {s.thisMonth.items} order{s.thisMonth.items === 1 ? '' : 's'} added this month{got ? ` (${got})` : ''}, {s.total} in all. {s.lastScan ? 'Last read ' + new Date(s.lastScan).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.' : ''}</>
          : <>Reads your own Gmail for order receipts (Amazon, DHgate, AliExpress, Etsy, eBay and any store you add) and adds each order here once. Only a mailbox of yours set to Private is ever read. {s.mailboxes.length ? '' : 'You have not connected one yet: see Stores and help.'}</>}
      </div>
      {msg && <div style={{ fontSize: 13, marginTop: 8, color: msg.bad ? C.red : '#1B7A3A' }}>{msg.t}</div>}
      {s.on && (s.shops ?? []).length > 0 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginTop: 12 }}>
        {s.shops.map(sh => (
          <div key={sh.name} style={{ border: '1px solid ' + C.border, borderRadius: 8, padding: '9px 12px' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{sh.name}</div>
            {sh.orders > 0
              ? <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2, lineHeight: 1.45 }}>{sh.orders} order{sh.orders === 1 ? '' : 's'} in 90 days<br />{Object.entries(sh.spent).map(([c, v]) => money(v, c)).join(' + ')}<br />Last {sh.last ? new Date(sh.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}</div>
              : <div style={{ fontSize: 12.5, color: C.faint, marginTop: 2 }}>No orders seen in 90 days</div>}
            {sh.latest && <div style={{ fontSize: 12, color: C.muted, marginTop: 6, paddingTop: 6, borderTop: '1px solid ' + C.row, lineHeight: 1.4 }}>Latest email, {new Date(sh.latest.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: {sh.latest.subject}</div>}
          </div>
        ))}
      </div>}
      {open && <div style={{ marginTop: 12, borderTop: '1px solid ' + C.row, paddingTop: 12, fontSize: 13, color: C.ink, lineHeight: 1.55 }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>Connect your Gmail (once)</div>
        <ol style={{ margin: '0 0 12px 18px', padding: 0, color: C.muted }}>
          <li>Open Human Intelligence Hub → Inbox → Email → Mailbox settings.</li>
          <li>Press Add mailbox, choose Private (only me) in the box, then press Sign in with Google and choose your own Gmail. Google asks you to allow it; the portal never sees your password.</li>
          <li>Only you can open it. Other admins, staff, the company AI summaries and the Cyber Center scan cannot read a Private mailbox.</li>
          <li>Come back here and press Switch on. It reads the last 90 days, then every new receipt as it arrives.</li>
        </ol>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>Stores that are read</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {['Amazon', ...s.stores.filter(x => !s.extra.some(e => e.name === x.name)).map(x => x.name)].map(n => <span key={n} style={{ border: '1px solid ' + C.border, borderRadius: 14, padding: '2px 10px', fontSize: 12.5 }}>{n}</span>)}
          {s.extra.map(x => <span key={x.name} style={{ border: '1px solid ' + C.border, borderRadius: 14, padding: '2px 4px 2px 10px', fontSize: 12.5, display: 'inline-flex', gap: 6, alignItems: 'center' }}>{x.name} <span style={{ color: C.faint }}>{x.domains[0]}</span><button style={{ ...btn('ghost', true), padding: '0 6px' }} onClick={() => go({ action: 'remove_store', name: x.name })}>×</button></span>)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input style={{ ...input, width: 160 }} placeholder="Store, e.g. Temu" value={name} onChange={e => setName(e.target.value)} />
          <input style={{ ...input, width: 190 }} placeholder="Email domain, e.g. temu.com" value={dom} onChange={e => setDom(e.target.value)} />
          <button style={btn('ghost', true)} disabled={busy || !name || !dom} onClick={async () => { await go({ action: 'add_store', name, domain: dom }); setName(''); setDom('') }}>Add store</button>
        </div>
        <div style={{ color: C.faint, marginTop: 10, fontSize: 12.5 }}>It only adds an order when the email is clearly an order with an order number and a labelled total. A cancelled order is taken out. If a bank statement you import already has the same purchase (same amount, within 5 days), it is not added twice.</div>
      </div>}
    </div>
  )
}
