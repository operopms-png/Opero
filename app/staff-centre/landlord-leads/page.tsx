'use client'
// Staff Centre → Landlord Leads. Landlords who used the "What could your
// property earn?" checker on www.thenovourq.com or app.thenovourq.com/earnings.
// Each lead shows their property, the market estimate they were sent and a
// status the team moves along: New → Contacted → Valuation → Meeting → Signed / Lost.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import HostOutreach from '../../../components/leads/HostOutreach'
import { C, CrmPage, CrmHeader, Body, Stat, Pill, Group, Row, Empty, Modal, Loading, btn, input, label } from '../../../components/crm/Page'

const STATUS: Record<string, { l: string; c: string }> = {
  new: { l: 'New', c: C.blue }, contacted: { l: 'Contacted', c: C.orange }, valuation: { l: 'Valuation sent', c: C.purple },
  meeting: { l: 'Meeting booked', c: C.goldDark }, signed: { l: 'Signed', c: C.green }, lost: { l: 'Lost', c: C.grey },
}
const ORDER = ['new', 'contacted', 'valuation', 'meeting', 'signed', 'lost']
const SYM: Record<string, string> = { USD: '$', JMD: 'J$', GBP: '£', EUR: '€', AED: 'AED ', CAD: 'C$' }
const money = (n: any, c: string) => n == null ? '—' : (SYM[c] || '') + Math.round(Number(n)).toLocaleString('en-GB')

async function api(body?: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/landlord-estimates', { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: body ? JSON.stringify(body) : undefined })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.error) throw new Error(d.error || 'Something went wrong')
  return d
}

export default function LandlordLeads() {
  // Your own company's checker: link and website code carry your company code, so leads reach you
  const [code, setCode] = useState('')
  useEffect(() => { (async () => { const { data: { session } } = await supabase.auth.getSession(); const r = await fetch('/api/meeting-link', { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } }); const d = await r.json().catch(() => ({})); if (d.code) setCode(d.code) })() }, [])
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const LINK = `${origin}/earnings${code ? `?code=${code}` : ''}`
  const PAYOUT = `${origin}/payout${code ? `?code=${code}` : ''}`
  const EMBED = `<div data-sg-earnings></div>\n<script src="${origin}/sg-earnings.js"${code ? ` data-code="${code}"` : ''} defer></script>`
  const [leads, setLeads] = useState<any[] | null>(null)
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<any>(null)
  const [share, setShare] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => { api().then(d => setLeads(d.leads)).catch(e => setErr(e.message)) }, [])
  const put = (l: any) => { setLeads(ls => (ls || []).map(x => x.id === l.id ? l : x)); setOpen((o: any) => o && o.id === l.id ? l : o) }

  const counts = useMemo(() => { const m: Record<string, number> = {}; (leads || []).forEach(l => { m[l.status] = (m[l.status] || 0) + 1 }); return m }, [leads])
  const shown = (leads || []).filter(l => (tab === 'all' || l.status === tab) && (!q || [l.name, l.email, l.location, l.phone].join(' ').toLowerCase().includes(q.toLowerCase())))
  const month = (leads || []).filter(l => new Date(l.created_at) > new Date(Date.now() - 30 * 864e5)).length
  const signed = counts.signed || 0, total = (leads || []).length

  return (
    <CrmPage>
      <CrmHeader title="Landlord Leads" subtitle="Landlords who checked what their property could earn on your website."
        actions={<><button style={btn('ghost')} onClick={() => setShare(true)}>Link &amp; embed code</button><a style={btn('gold')} href={LINK} target="_blank" rel="noreferrer">Open the checker</a></>}
        tabs={[{ k: 'all', l: 'All', count: total }, ...ORDER.map(k => ({ k, l: STATUS[k].l, count: counts[k] || undefined })), { k: 'hosts', l: 'Host outreach' }]} tab={tab} onTab={setTab} />
      <Body>
        {err && <div style={{ color: C.red, marginBottom: 12 }}>{err}</div>}
        {tab === 'hosts' ? <HostOutreach /> : !leads ? <Loading /> : <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 20 }}>
            <Stat label="Leads, last 30 days" value={month} highlight />
            <Stat label="New, not yet contacted" value={counts.new || 0} />
            <Stat label="Meetings booked" value={counts.meeting || 0} />
            <Stat label="Signed" value={signed} sub={total ? `${Math.round(signed / total * 100)}% of all leads` : undefined} />
          </div>
          <input placeholder="Search name, email, phone or area" value={q} onChange={e => setQ(e.target.value)} style={{ ...input, maxWidth: 360, marginBottom: 18 }} />
          {shown.length === 0 ? <Empty>{total === 0 ? <>No landlord leads yet. Share <b>{LINK}</b> in your ads, letters and with realtors, or put the form on your website.</> : 'No leads match.'}</Empty> : (
            <Group title={tab === 'all' ? 'All leads' : STATUS[tab].l} color={tab === 'all' ? C.goldDark : STATUS[tab].c} count={shown.length}
              cols={[{ k: 'n', l: 'Landlord', w: 'minmax(200px,1.3fr)' }, { k: 'p', l: 'Property', w: 'minmax(200px,1.4fr)' }, { k: 'h', l: 'Holiday let / mo', w: 130 }, { k: 'l', l: 'Long let / mo', w: 130 }, { k: 'g', l: 'Wants', w: 150 }, { k: 'w', l: 'Start', w: 120 }, { k: 's', l: 'Status', w: 140 }, { k: 'd', l: 'Date', w: 100 }]}>
              {shown.map(l => (
                <Row key={l.id} onClick={() => setOpen(l)} active={open?.id === l.id} cells={[
                  <div key="n" style={{ minWidth: 0 }}><div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.name}</div><div style={{ fontSize: 12, color: C.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.email}</div></div>,
                  <div key="p" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.bedrooms === 0 ? 'Studio' : l.bedrooms ? `${l.bedrooms}-bed` : ''} {(l.property_type || '').toLowerCase()} · {l.location}</div>,
                  <span key="h" style={{ fontWeight: 600 }}>{money(l.estimate?.short_let?.monthly_typical, l.currency)}</span>,
                  <span key="l" style={{ fontWeight: 600 }}>{money(l.estimate?.long_let?.monthly_typical, l.currency)}</span>,
                  <span key="g" style={{ fontSize: 12.5 }}>{l.goal || '—'}</span>,
                  <span key="w" style={{ fontSize: 12.5 }}>{l.start_when || l.lives_in || '—'}</span>,
                  <Pill key="s" color={STATUS[l.status]?.c || C.grey} width={120}>{STATUS[l.status]?.l || l.status}</Pill>,
                  <span key="d" style={{ fontSize: 12.5, color: C.muted }}>{new Date(l.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>,
                ]} />
              ))}
            </Group>
          )}
        </>}
      </Body>
      {open && <LeadModal lead={open} onClose={() => setOpen(null)} onSaved={put} />}
      {share && (
        <Modal title="Share the earnings checker and payout projector" onClose={() => setShare(false)} width={640}>
          <div style={{ display: 'grid', gap: 16 }}>
            <div><div style={label}>Link for ads, letters, emails and realtors</div><Copy text={LINK} /><div style={{ fontSize: 12.5, color: C.faint, marginTop: 6 }}>Add <b>?src=</b> to see where a lead came from, e.g. <b>{LINK}?src=facebook-uk</b> or <b>?src=realtor-jones</b>.</div></div>
            <div><div style={label}>Website embed (Elementor → HTML widget)</div><Copy text={EMBED} multi /></div>
            <PayoutSettings link={PAYOUT} />
          </div>
        </Modal>
      )}
    </CrmPage>
  )
}

// Payout projector: the owner-facing page at /payout. It stays "not available yet" until a management fee is entered here.
function PayoutSettings({ link }: { link: string }) {
  const [flat, setFlat] = useState(''); const [pct, setPct] = useState(''); const [msg, setMsg] = useState(''); const [loaded, setLoaded] = useState(false)
  useEffect(() => { (async () => { const { data: { session } } = await supabase.auth.getSession(); const r = await fetch('/api/payout-settings', { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } }); const d = await r.json().catch(() => ({})); const s = d.settings; if (s) { setFlat(s.fee_flat_gbp != null ? String(s.fee_flat_gbp) : ''); setPct(s.fee_percent != null ? String(s.fee_percent) : '') } setLoaded(true) })() }, [])
  const save = async () => { setMsg(''); const { data: { session } } = await supabase.auth.getSession(); const r = await fetch('/api/payout-settings', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ fee_flat_gbp: flat, fee_percent: pct }) }); const d = await r.json().catch(() => ({})); setMsg(r.ok ? 'Saved. The payout projector is live.' : d.error || 'Could not save') }
  return (
    <div style={{ borderTop: '1px solid ' + C.row, paddingTop: 14 }}>
      <div style={label}>Payout projector link (what could you take home each month)</div><Copy text={link} />
      <div style={{ fontSize: 12.5, color: C.faint, margin: '6px 0 10px' }}>Owners enter their rate and costs and see their payout after your fee. They can pick either plan below. Leave one blank to offer only the other. Until you save a fee, the link says it is not available yet.</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div><div style={label}>Flat fee a month (£)</div><input style={{ ...input, width: 140 }} value={flat} onChange={e => setFlat(e.target.value)} placeholder="e.g. 149" disabled={!loaded} /></div>
        <div><div style={label}>Or % of revenue</div><input style={{ ...input, width: 140 }} value={pct} onChange={e => setPct(e.target.value)} placeholder="e.g. 20" disabled={!loaded} /></div>
        <button style={btn('gold')} onClick={save}>Save fee</button>
      </div>
      {msg && <div style={{ fontSize: 12.5, marginTop: 8 }}>{msg}</div>}
    </div>
  )
}

function Copy({ text, multi }: { text: string; multi?: boolean }) {
  const [ok, setOk] = useState(false)
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <pre style={{ flex: 1, margin: 0, padding: '9px 11px', background: '#F7F8FA', border: '1px solid ' + C.row, borderRadius: 4, fontSize: 12.5, whiteSpace: multi ? 'pre-wrap' : 'nowrap', overflow: 'auto', fontFamily: 'ui-monospace, Menlo, monospace' }}>{text}</pre>
      <button style={btn('ghost', true)} onClick={() => { navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500) }}>{ok ? 'Copied' : 'Copy'}</button>
    </div>
  )
}

function LeadModal({ lead, onClose, onSaved }: { lead: any; onClose: () => void; onSaved: (l: any) => void }) {
  const [notes, setNotes] = useState(lead.staff_notes || '')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const e = lead.estimate, c = lead.currency
  const run = async (body: any, key: string) => { setBusy(key); setErr(''); try { const d = await api({ id: lead.id, ...body }); onSaved(d.lead) } catch (x: any) { setErr(x.message) } setBusy('') }
  const card = (title: string, main: string, sub: string, dark?: boolean) => (
    <div style={{ border: '1px solid ' + (dark ? '#191815' : C.row), background: dark ? '#191815' : '#fff', color: dark ? '#fff' : C.ink, borderRadius: 6, padding: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: dark ? '#89CFF0' : C.muted }}>{title}</div>
      <div style={{ fontSize: 24, fontWeight: 700, margin: '4px 0 2px' }}>{main}</div>
      <div style={{ fontSize: 12.5, color: dark ? '#CFC9BC' : C.muted }}>{sub}</div>
    </div>
  )
  return (
    <Modal title={lead.name} onClose={onClose} width={680}>
      <div style={{ display: 'grid', gap: 16, maxHeight: '72vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 13.5 }}>
          <a href={`mailto:${lead.email}`} style={btn('ghost', true)}>{lead.email}</a>
          {lead.phone && <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} style={btn('ghost', true)}>{lead.phone}</a>}
          {lead.crm_contact_id && <a href="/staff-centre/crm" style={btn('ghost', true)}>Open in CRM</a>}
        </div>
        <div style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.7, background: '#F7F8FA', borderRadius: 6, padding: '10px 14px' }}>
          <b>{lead.bedrooms === 0 ? 'Studio' : lead.bedrooms ? `${lead.bedrooms}-bed` : ''} {(lead.property_type || 'property').toLowerCase()}</b> in {lead.location}{lead.country ? `, ${lead.country}` : ''}
          {lead.bathrooms ? ` · ${lead.bathrooms} bath` : ''}{lead.furnished ? ` · furnished: ${lead.furnished}` : ''}<br />
          Wants: <b>{lead.goal || '—'}</b>{lead.rent_type ? <> · <b>{lead.rent_type}</b></> : null}{lead.start_when ? <> · start <b>{lead.start_when}</b></> : null} · Marketing emails: <b>{lead.marketing_opt_in ? 'yes' : 'no'}</b>{lead.lives_in ? <> · Lives in: <b>{lead.lives_in}</b></> : null} · Came from: {lead.source || '—'} · {new Date(lead.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </div>
        {lead.projection && (
          <div style={{ border: '1px solid ' + C.row, borderRadius: 6, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: C.muted, marginBottom: 6 }}>Payout projector figures they entered (a month)</div>
            {lead.projection.properties.map((p: any, i: number) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, padding: '5px 0', borderBottom: '1px solid ' + C.row, flexWrap: 'wrap' }}><span><b>{p.name}</b> · {p.inputs.rate ? `${money(p.inputs.rate, lead.currency)} a night` : 'no rate'} · {p.inputs.occupancy}% booked · {p.plan === 'percent' ? `${lead.projection.fee.percent}% fee` : 'flat fee'}</span><span>revenue {money(p.result.revenue, lead.currency)} · costs {money(p.result.costs, lead.currency)} · <b>payout {money(p.result.payout, lead.currency)}</b> ({money(p.result.year, lead.currency)} a year)</span></div>)}
            <div style={{ fontSize: 11.5, color: C.faint, marginTop: 6 }}>Worked out from their own figures, so check the rate and occupancy with them. Not a market estimate.</div>
          </div>
        )}
        {e ? (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {e.short_let?.monthly_typical ? card('Holiday let / month', money(e.short_let.monthly_typical, c), `${money(e.short_let.monthly_low, c)} – ${money(e.short_let.monthly_high, c)} · ${money(e.short_let.nightly_typical, c)}/night at ${e.short_let.occupancy_pct ?? '—'}%`, true) : <div />}
              {e.long_let?.monthly_typical ? card('Long let / month', money(e.long_let.monthly_typical, c), `${money(e.long_let.monthly_low, c)} – ${money(e.long_let.monthly_high, c)}`) : <div />}
            </div>
            {[['Similar holiday lets', e.short_let?.comparables], ['Similar homes to rent', e.long_let?.comparables]].map(([t, list]: any) => list?.length ? (
              <div key={t} style={{ marginTop: 12 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>{t}</div>
                {list.map((x: any, i: number) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12.5, padding: '4px 0', borderBottom: '1px solid ' + C.row }}>{x.url ? <a href={x.url} target="_blank" rel="noreferrer" style={{ color: C.goldDark }}>{x.title}</a> : <span>{x.title}</span>}<span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{x.price_text}</span></div>)}
              </div>
            ) : null)}
            <div style={{ fontSize: 11.5, color: C.faint, marginTop: 8 }}>Market checked {new Date(e.checkedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Figures in {c}.</div>
          </div>
        ) : lead.projection ? null : <div style={{ fontSize: 13, color: C.orange }}>No estimate yet{lead.estimate_error ? ` (${lead.estimate_error})` : ''} — the landlord was told the team will send one within 24 hours.</div>}
        <button style={{ ...btn('ghost', true), justifySelf: 'start' }} disabled={!!busy} onClick={() => run({ action: 'rerun' }, 'rerun')}>{busy === 'rerun' ? 'Checking the market… (about 40s)' : e ? 'Re-check the market' : 'Run the estimate now'}</button>
        <div>
          <div style={label}>Status</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {ORDER.map(k => <button key={k} disabled={!!busy} onClick={() => run({ action: 'update', status: k }, 's')} style={{ ...btn(lead.status === k ? 'gold' : 'ghost', true), ...(lead.status === k ? { background: STATUS[k].c, borderColor: STATUS[k].c } : {}) }}>{STATUS[k].l}</button>)}
          </div>
        </div>
        <div>
          <div style={label}>Team notes</div>
          <textarea value={notes} onChange={x => setNotes(x.target.value)} rows={3} style={{ ...input, resize: 'vertical' }} placeholder="Called, owner in London, wants valuation next week…" />
          <button style={{ ...btn('gold', true), marginTop: 8 }} disabled={!!busy || notes === (lead.staff_notes || '')} onClick={() => run({ action: 'update', staff_notes: notes }, 'n')}>{busy === 'n' ? 'Saving…' : 'Save notes'}</button>
        </div>
        {err && <div style={{ color: C.red, fontSize: 13 }}>{err}</div>}
      </div>
    </Modal>
  )
}
