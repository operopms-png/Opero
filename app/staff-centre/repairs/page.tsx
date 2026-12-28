'use client'
// Staff Centre -> Operations -> Repairs: the WhatsApp repairs flow end to end. A tenant reports a repair on
// WhatsApp with a photo, Novourq Cloud AI asks follow-up questions and opens a ticket with a job number
// (gas, fire, flooding or electrical danger alerts a person at once instead of waiting), contractors quote here,
// staff pick one, the landlord approves it in their own portal, then a person instructs the contractor. The AI
// never picks a quote, approves one or marks anything paid — every one of those is a button a person presses.
import { useEffect, useState } from 'react'
import { supabase, getAccountId } from '@/lib/supabase'
import { C, CrmPage, Body, Stat, Pill, Group, Row, Empty, Modal, btn, input, label } from '@/components/crm/Page'
import StaffMaintenanceExtras from '@/components/maintenance/StaffMaintenanceExtras'

const TABLE: Record<'pm' | 'estate', string> = { pm: 'pm_maintenance', estate: 'estate_maintenance' }
const STAGE: Record<string, { l: string; c: string }> = { open: { l: 'Reported', c: C.blue }, in_progress: { l: 'In progress', c: C.orange }, resolved: { l: 'Fixed', c: C.green } }
const STAGE_ORDER = ['open', 'in_progress', 'resolved'] as const
const QSTATUS: Record<string, { l: string; c: string }> = { requested: { l: 'Requested', c: C.grey }, submitted: { l: 'Submitted', c: C.blue }, selected: { l: 'Selected', c: C.green }, rejected: { l: 'Rejected', c: C.faint } }

function when(iso: string | null) { return iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—' }
const money = (n: number | null, c?: string | null) => n == null ? '—' : `${c || ''} ${Number(n).toFixed(2)}`

export default function RepairsPage() {
  const [loading, setLoading] = useState(true)
  const [businessId, setBusinessId] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [tickets, setTickets] = useState<any[]>([])
  const [filter, setFilter] = useState<'open' | 'in_progress' | 'resolved' | 'all'>('open')
  const [open, setOpen] = useState<any | null>(null)
  const [quotes, setQuotes] = useState<any[]>([])
  const [contractors, setContractors] = useState<any[]>([])
  const [pickOpen, setPickOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => { init() }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { window.location.href = '/login'; return }
    const bid = await getAccountId(user)
    setBusinessId(bid)
    const { data: tm } = await supabase.from('team_members').select('role').eq('user_id', bid).eq('email', user.email ?? '').maybeSingle()
    setIsAdmin(bid === user.id || String(tm?.role ?? '').toLowerCase() === 'admin')
    await load(bid)
    setLoading(false)
  }

  async function load(bid: string | null = businessId) {
    if (!bid) return
    const [pm, es, cons] = await Promise.all([
      supabase.from('pm_maintenance').select('*,pm_properties(name)').eq('user_id', bid).order('created_at', { ascending: false }).limit(300),
      supabase.from('estate_maintenance').select('*,estate_properties(name)').eq('user_id', bid).order('created_at', { ascending: false }).limit(300),
      supabase.from('vendor_contractors').select('id,name,email,phone,type,company,status').eq('user_id', bid).order('name'),
    ])
    const all = [
      ...(pm.data ?? []).map((m: any) => ({ ...m, source: 'pm', propertyName: m.pm_properties?.name })),
      ...(es.data ?? []).map((m: any) => ({ ...m, source: 'estate', propertyName: m.estate_properties?.name })),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    setTickets(all)
    setContractors((cons.data ?? []).filter((c: any) => c.email && !/inactive|blocked/i.test(c.status || '')))
  }

  async function openTicket(t: any) {
    setOpen(t); setQuotes([]); setNotice('')
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch(`/api/repairs/quotes?source=${t.source}&id=${t.id}`, { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
    const j = await r.json().catch(() => ({}))
    setQuotes(j.quotes ?? [])
  }

  async function setStage(t: any, status: string) {
    setTickets(list => list.map(x => x.id === t.id && x.source === t.source ? { ...x, status } : x))
    setOpen((o: any) => (o && o.id === t.id ? { ...o, status } : o))
    await supabase.from(TABLE[t.source as 'pm' | 'estate']).update({ status }).eq('id', t.id)
  }

  async function api(path: string, init?: RequestInit) {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}`, ...(init?.headers || {}) } })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Something went wrong')
    return j
  }

  async function requestQuotes() {
    if (!open || !picked.length) return
    setBusy(true); setNotice('')
    try {
      await api('/api/repairs/quotes', { method: 'POST', body: JSON.stringify({ source: open.source, id: open.id, contractor_ids: picked }) })
      setPickOpen(false); setPicked([])
      await openTicket(open)
    } catch (e: any) { setNotice(e.message) }
    setBusy(false)
  }

  async function decideQuote(q: any, action: 'select' | 'reject') {
    setBusy(true); setNotice('')
    try { await api('/api/repairs/quotes', { method: 'PATCH', body: JSON.stringify({ quote_id: q.id, action }) }); await openTicket(open) }
    catch (e: any) { setNotice(e.message) }
    setBusy(false)
  }

  async function instruct() {
    if (!open) return
    setBusy(true); setNotice('')
    try { await api('/api/repairs/instruct', { method: 'POST', body: JSON.stringify({ source: open.source, id: open.id }) }); await load(); setOpen((o: any) => ({ ...o, instructed_at: new Date().toISOString() })) }
    catch (e: any) { setNotice(e.message) }
    setBusy(false)
  }

  if (loading) return <CrmPage><div style={{ padding: 60, color: C.faint }}>Loading…</div></CrmPage>

  const shown = filter === 'all' ? tickets : tickets.filter(t => (t.status || 'open') === filter)
  const counts = { open: tickets.filter(t => (t.status || 'open') === 'open').length, in_progress: tickets.filter(t => t.status === 'in_progress').length, resolved: tickets.filter(t => t.status === 'resolved').length }
  const selectedQuote = open ? quotes.find((q: any) => q.id === open.selected_quote_id) : null

  return (
    <CrmPage>
      <Body>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 20 }}>
          <Stat label="Reported" value={counts.open} highlight={counts.open > 0} />
          <Stat label="In progress" value={counts.in_progress} />
          <Stat label="Fixed" value={counts.resolved} />
          <Stat label="Urgent" value={tickets.filter(t => t.danger && t.status !== 'resolved').length} />
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={() => setFilter('open')} style={btn(filter === 'open' ? 'gold' : 'ghost', true)}>Reported</button>
          <button onClick={() => setFilter('in_progress')} style={btn(filter === 'in_progress' ? 'gold' : 'ghost', true)}>In progress</button>
          <button onClick={() => setFilter('resolved')} style={btn(filter === 'resolved' ? 'gold' : 'ghost', true)}>Fixed</button>
          <button onClick={() => setFilter('all')} style={btn(filter === 'all' ? 'gold' : 'ghost', true)}>All</button>
          <div style={{ flex: 1 }} />
          <button onClick={() => load()} style={btn('ghost', true)}>Refresh</button>
        </div>

        {shown.length === 0 ? (
          <Empty>{tickets.length === 0 ? 'No repairs yet. A tenant reporting one on WhatsApp, or a job added on the Maintenance Board, will appear here.' : 'Nothing with this status.'}</Empty>
        ) : (
          <Group title="Repairs" color={C.gold} count={shown.length} cols={[
            { k: 'w', l: 'Reported', w: 118 },
            { k: 'j', l: 'Job', w: 150 },
            { k: 't', l: 'Issue', w: 'minmax(170px,1.4fr)' },
            { k: 'p', l: 'Property', w: 'minmax(130px,1fr)' },
            { k: 'c', l: 'Category', w: 120 },
            { k: 's', l: 'Status', w: 120 },
          ]}>
            {shown.map(t => {
              const stg = STAGE[t.status as string] ?? STAGE.open
              return (
                <Row key={t.source + t.id} onClick={() => openTicket(t)} cells={[
                  <span key="w" style={{ fontSize: 13, color: C.muted }}>{when(t.created_at)}</span>,
                  <span key="j" style={{ fontSize: 12.5, color: C.muted }}>{t.job_no || '—'}</span>,
                  <div key="t" style={{ minWidth: 0, textAlign: 'left', width: '100%' }}>
                    <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}{t.danger && <span style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 700, color: C.red, border: '1px solid ' + C.red, borderRadius: 20, padding: '1px 6px' }}>URGENT</span>}</div>
                  </div>,
                  <span key="p" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{t.propertyName || '—'}</span>,
                  <span key="c" style={{ fontSize: 13 }}>{t.category || '—'}</span>,
                  <span key="s" onClick={e => e.stopPropagation()}><Pill color={stg.c} width={110}>{stg.l}</Pill></span>,
                ]} />
              )
            })}
          </Group>
        )}
      </Body>

      {open && (
        <Modal title={`${open.job_no ? open.job_no + ' · ' : ''}${open.title}`} onClose={() => setOpen(null)} width={760}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            {STAGE_ORDER.map(k => <button key={k} onClick={() => setStage(open, k)} style={btn((open.status || 'open') === k ? 'gold' : 'ghost', true)}>{STAGE[k].l}</button>)}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 18 }}>
            <div><div style={label}>Property</div><div style={{ fontSize: 14 }}>{open.propertyName || '—'}</div></div>
            <div><div style={label}>Category</div><div style={{ fontSize: 14 }}>{open.category || '—'}{open.danger && <span style={{ marginLeft: 8, color: C.red, fontWeight: 600 }}>Danger reported</span>}</div></div>
          </div>
          {open.description && <div style={{ marginBottom: 18 }}><div style={label}>Description</div><div style={{ fontSize: 13.5, background: C.cream, border: '1px solid ' + C.creamLine, borderRadius: 6, padding: '10px 12px', lineHeight: 1.5 }}>{open.description}</div></div>}
          {Array.isArray(open.photos) && open.photos.length > 0 && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
              {open.photos.map((p: string, i: number) => <a key={i} href={p} target="_blank" rel="noreferrer"><img src={p} alt="" style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 6, border: '1px solid ' + C.row }} /></a>)}
            </div>
          )}

          <div style={{ borderTop: '1px solid ' + C.row, paddingTop: 16, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>Contractor quotes</div>
              {isAdmin && <button onClick={() => setPickOpen(true)} style={btn('ghost', true)}>Request quotes</button>}
            </div>
            {quotes.length === 0 ? <div style={{ fontSize: 13, color: C.faint }}>No quotes requested yet.</div> : quotes.map((q: any) => {
              const qs = QSTATUS[q.status] ?? QSTATUS.requested
              return (
                <div key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid ' + C.row, borderRadius: 6, padding: '8px 10px', marginBottom: 6 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 13.5 }}>{q.vendor_contractors?.company || q.vendor_contractors?.name || 'Contractor'}</div>
                    <div style={{ fontSize: 12, color: C.faint }}>{q.amount != null ? money(q.amount, q.currency) : 'No quote sent yet'}{q.note ? ` · ${q.note}` : ''}</div>
                  </div>
                  <Pill color={qs.c} width={90}>{qs.l}</Pill>
                  {isAdmin && q.status === 'submitted' && <button onClick={() => decideQuote(q, 'select')} disabled={busy} style={btn('gold', true)}>Select</button>}
                  {isAdmin && ['requested', 'submitted'].includes(q.status) && <button onClick={() => decideQuote(q, 'reject')} disabled={busy} style={btn('danger', true)}>Drop</button>}
                </div>
              )
            })}
          </div>

          {open.selected_quote_id && (
            <div style={{ background: '#FFF8E6', border: '1px solid #F5DFA0', borderRadius: 8, padding: '10px 12px', marginBottom: 18, fontSize: 13 }}>
              <div><b>Picked:</b> {selectedQuote?.vendor_contractors?.company || selectedQuote?.vendor_contractors?.name || 'a contractor'}{selectedQuote?.amount != null ? ` · ${money(selectedQuote.amount, selectedQuote.currency)}` : ''}</div>
              <div style={{ marginTop: 4, color: C.muted }}>
                {open.quote_approved_at ? `Approved by the landlord (${open.quote_approved_by || ''}) on ${when(open.quote_approved_at)}.` : 'Waiting for the landlord to approve this quote in their own portal.'}
              </div>
              {isAdmin && (
                <button onClick={instruct} disabled={busy || !open.quote_approved_at || !!open.instructed_at} style={{ ...btn('gold', true), marginTop: 8, opacity: (!open.quote_approved_at || open.instructed_at) ? 0.5 : 1 }}>
                  {open.instructed_at ? `Instructed ${when(open.instructed_at)}` : 'Instruct contractor'}
                </button>
              )}
            </div>
          )}
          {notice && <div style={{ color: C.red, fontSize: 13, marginBottom: 12 }}>{notice}</div>}

          <div style={{ borderTop: '1px solid ' + C.row, paddingTop: 12 }}>
            <div style={{ fontSize: 12.5, color: C.faint }}>Fix notes, cost and invoices open on the right, same as the Maintenance Board.</div>
          </div>
        </Modal>
      )}

      {open && <StaffMaintenanceExtras key={open.source + open.id} source={open.source} id={open.id} />}

      {pickOpen && (
        <Modal title="Request quotes" onClose={() => setPickOpen(false)} width={480}>
          <div style={{ fontSize: 13, color: C.muted, marginBottom: 14 }}>Choose who should quote for this job. Each gets an email with a one-off link — no account needed.</div>
          {contractors.length === 0 ? <div style={{ fontSize: 13, color: C.faint }}>No contractors with an email address yet. Add one under Vendors.</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16, maxHeight: 320, overflowY: 'auto' }}>
              {contractors.map(c => (
                <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={picked.includes(c.id)} onChange={e => setPicked(p => e.target.checked ? [...p, c.id] : p.filter(x => x !== c.id))} />
                  {c.company || c.name}{c.type ? ` · ${c.type}` : ''}
                </label>
              ))}
            </div>
          )}
          {notice && <div style={{ color: C.red, fontSize: 13, marginBottom: 10 }}>{notice}</div>}
          <button onClick={requestQuotes} disabled={busy || !picked.length} style={{ ...btn('gold'), opacity: (busy || !picked.length) ? 0.6 : 1 }}>{busy ? 'Sending…' : 'Send quote requests'}</button>
        </Modal>
      )}
    </CrmPage>
  )
}
