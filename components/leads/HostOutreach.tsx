'use client'
// Landlord Leads → Host outreach. Public Airbnb hosts we may offer management to. Staff add a host, the AI notes what looks weak and drafts
// a first message, staff send it themselves (nothing is sent from here), then move the host along. A host who replies becomes a CRM landlord lead.
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { C, Pill, Empty, Loading, btn, input, label } from '../crm/Page'

const STATUS: Record<string, { l: string; c: string }> = {
  new: { l: 'New', c: C.blue }, drafted: { l: 'Drafted', c: C.purple }, contacted: { l: 'Contacted', c: C.orange },
  replied: { l: 'Replied', c: C.green }, converted: { l: 'In CRM', c: C.goldDark }, dropped: { l: 'Dropped', c: C.grey },
}
const ROUTES = ['Airbnb message', 'Email', 'Instagram', 'WhatsApp']

async function call(body?: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/host-prospects', { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: body ? JSON.stringify(body) : undefined })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.error) throw new Error(d.error || 'Something went wrong')
  return d
}

export default function HostOutreach() {
  const [hosts, setHosts] = useState<any[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [f, setF] = useState({ host_name: '', area: '', listing_url: '', contact: '', route: ROUTES[0], listing_notes: '' })
  const [conv, setConv] = useState<Record<string, { email: string; phone: string }>>({})

  useEffect(() => { call().then(d => setHosts(d.hosts)).catch(e => setErr(e.message)) }, [])
  const put = (h: any) => setHosts(hs => (hs || []).map(x => x.id === h.id ? h : x))
  const act = async (id: string, body: any, key: string, then?: (d: any) => void) => {
    setBusy(id + key); setErr('')
    try { const d = await call({ id, ...body }); then?.(d); if (d.host) put(d.host); if (key === 'draft' || key === 'convert') { const r = await call(); setHosts(r.hosts) } } catch (e: any) { setErr(e.message) }
    setBusy('')
  }
  const add = async () => {
    setErr(''); setBusy('add')
    try { const d = await call({ action: 'add', ...f }); setHosts(hs => [d.host, ...(hs || [])]); setF({ host_name: '', area: '', listing_url: '', contact: '', route: f.route, listing_notes: '' }) } catch (e: any) { setErr(e.message) }
    setBusy('')
  }

  return (
    <div>
      <div style={{ background: '#fff', border: '1px solid ' + C.row, borderRadius: 6, padding: 16, marginBottom: 18 }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>Add an Airbnb host</div>
        <div style={{ fontSize: 12.5, color: C.faint, marginBottom: 12 }}>Use public listings only: paste the listing link and a few things you can see on it (photos, title, price, reviews). The AI notes what could be better and drafts a short first message. Nothing is sent from here, you send it yourself, then move the host along.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          <div><div style={label}>Host name</div><input style={input} value={f.host_name} onChange={e => setF({ ...f, host_name: e.target.value })} /></div>
          <div><div style={label}>Area</div><input style={input} value={f.area} onChange={e => setF({ ...f, area: e.target.value })} placeholder="e.g. Mandeville" /></div>
          <div><div style={label}>Listing link</div><input style={input} value={f.listing_url} onChange={e => setF({ ...f, listing_url: e.target.value })} placeholder="https://www.airbnb.com/rooms/…" /></div>
          <div><div style={label}>Send it by</div><select style={input} value={f.route} onChange={e => setF({ ...f, route: e.target.value })}>{ROUTES.map(r => <option key={r}>{r}</option>)}</select></div>
          <div><div style={label}>Email or phone (if they publish one)</div><input style={input} value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} /></div>
        </div>
        <div style={{ marginTop: 10 }}><div style={label}>What you can see on the listing</div><textarea style={{ ...input, minHeight: 70 }} value={f.listing_notes} onChange={e => setF({ ...f, listing_notes: e.target.value })} placeholder="e.g. 6 photos, dark bedroom picture, no reviews yet, price J$40,000 a night, title is just 'House'" /></div>
        <div style={{ marginTop: 12 }}><button style={btn('gold')} disabled={busy === 'add'} onClick={add}>{busy === 'add' ? 'Adding…' : 'Add host'}</button></div>
      </div>
      {err && <div style={{ color: C.red, marginBottom: 12 }}>{err}</div>}
      {!hosts ? <Loading /> : hosts.length === 0 ? <Empty>No hosts yet. Add one above.</Empty> : (
        <div style={{ display: 'grid', gap: 12 }}>
          {hosts.map(h => (
            <div key={h.id} style={{ background: '#fff', border: '1px solid ' + C.row, borderRadius: 6, padding: 14 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ fontWeight: 600 }}>{h.host_name}</div>
                <div style={{ fontSize: 12.5, color: C.muted }}>{[h.area, h.route].filter(Boolean).join(' · ')}</div>
                <Pill color={STATUS[h.status]?.c || C.grey} width={96}>{STATUS[h.status]?.l || h.status}</Pill>
                {h.listing_url && <a href={h.listing_url} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: C.blue }}>Open listing</a>}
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button style={btn('ghost', true)} disabled={busy === h.id + 'draft'} onClick={() => act(h.id, { action: 'draft' }, 'draft')}>{busy === h.id + 'draft' ? 'Writing…' : h.draft ? 'Redraft' : 'Draft message'}</button>
                  <select style={{ ...input, width: 'auto', padding: '4px 8px', fontSize: 12.5 }} value={h.status} onChange={e => act(h.id, { action: 'update', status: e.target.value }, 'status')}>
                    {Object.keys(STATUS).filter(k => k !== 'converted').map(k => <option key={k} value={k}>{STATUS[k].l}</option>)}{h.status === 'converted' && <option value="converted">In CRM</option>}
                  </select>
                  <button style={btn('danger', true)} onClick={() => { if (window.confirm('Remove this host?')) act(h.id, { action: 'delete' }, 'del', () => setHosts(hs => (hs || []).filter(x => x.id !== h.id))) }}>Remove</button>
                </div>
              </div>
              {h.weakness && <div style={{ fontSize: 13, marginTop: 10, whiteSpace: 'pre-wrap' }}><b>Could be better:</b> {h.weakness}</div>}
              {h.draft && (
                <div style={{ marginTop: 10 }}>
                  <div style={label}>First message (check it, edit it, send it yourself)</div>
                  <textarea style={{ ...input, minHeight: 110 }} defaultValue={h.draft} onBlur={e => { if (e.target.value !== h.draft) act(h.id, { action: 'update', draft: e.target.value }, 'draftsave') }} />
                  <button style={{ ...btn('ghost', true), marginTop: 6 }} onClick={() => navigator.clipboard.writeText(h.draft)}>Copy</button>
                </div>
              )}
              {h.status === 'replied' && (
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div><div style={label}>Email</div><input style={{ ...input, width: 220 }} value={conv[h.id]?.email ?? ''} onChange={e => setConv({ ...conv, [h.id]: { email: e.target.value, phone: conv[h.id]?.phone ?? '' } })} /></div>
                  <div><div style={label}>Phone</div><input style={{ ...input, width: 160 }} value={conv[h.id]?.phone ?? ''} onChange={e => setConv({ ...conv, [h.id]: { email: conv[h.id]?.email ?? '', phone: e.target.value } })} /></div>
                  <button style={btn('gold', true)} disabled={busy === h.id + 'convert'} onClick={() => act(h.id, { action: 'convert', ...(conv[h.id] ?? {}) }, 'convert')}>Add to CRM as a landlord lead</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
