'use client'
// Left menu → NOVOURQ Internal → Foundation Program (this page was called Creators; admins only unless ticked in Team Management).
// The streamers and players NOVOURQ manages: their sponsorships, platform income, content plan and agreement.
// Money counts only once it is received (a deal marked Paid). Each creator has one currency.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { staffApi } from '@/lib/staff-api'
import { CrmPage, CrmHeader, Body, Stat, Pill, Empty, Modal, Loading, btn, input, label as lbl, C } from '@/components/crm/Page'
import { cash, creatorMoney, dealShare, CREATOR_STATUS, PLATFORMS, DEAL_STATUS, DEAL_TYPE, INCOME_SOURCE, CONTENT_KIND, CONTENT_STATUS, CURRENCIES, type Creator, type CreatorDeal, type CreatorIncome, type CreatorContent } from '@/lib/creators'

type Data = { creators: Creator[]; deals: CreatorDeal[]; income: CreatorIncome[]; content: CreatorContent[] }
type Kind = 'creator' | 'deal' | 'income' | 'content'
type F = { k: string; l: string; t?: 'text' | 'number' | 'date' | 'select' | 'datetime' | 'area'; o?: string[]; half?: boolean }

const FORMS: Record<Kind, { title: string; fields: F[] }> = {
  creator: { title: 'creator', fields: [
    { k: 'name', l: 'Name' }, { k: 'handle', l: 'Handle', half: true }, { k: 'main_platform', l: 'Main platform', t: 'select', o: PLATFORMS, half: true },
    { k: 'games', l: 'Games they play' }, { k: 'status', l: 'Status', t: 'select', o: CREATOR_STATUS, half: true }, { k: 'currency', l: 'Currency (one per creator)', t: 'select', o: CURRENCIES, half: true },
    { k: 'signed_on', l: 'Signed on', t: 'date', half: true }, { k: 'term_end', l: 'Term ends', t: 'date', half: true },
    { k: 'deal_split_pct', l: 'NOVOURQ share of deals %', t: 'number', half: true }, { k: 'income_split_pct', l: 'NOVOURQ share of platform income %', t: 'number', half: true },
    { k: 'notes', l: 'Notes', t: 'area' } ] },
  deal: { title: 'sponsorship deal', fields: [
    { k: 'brand', l: 'Brand' }, { k: 'deal_type', l: 'Type', t: 'select', o: DEAL_TYPE, half: true }, { k: 'status', l: 'Status', t: 'select', o: DEAL_STATUS, half: true },
    { k: 'amount', l: 'Amount', t: 'number', half: true }, { k: 'share_pct', l: 'NOVOURQ share % (blank = creator default)', t: 'number', half: true },
    { k: 'due_date', l: 'Payment due', t: 'date', half: true }, { k: 'paid_on', l: 'Paid on', t: 'date', half: true }, { k: 'notes', l: 'Notes', t: 'area' } ] },
  income: { title: 'platform income', fields: [
    { k: 'month', l: 'Month (any day in it)', t: 'date', half: true }, { k: 'source', l: 'Source', t: 'select', o: INCOME_SOURCE, half: true },
    { k: 'amount', l: 'Amount received', t: 'number' }, { k: 'notes', l: 'Notes', t: 'area' } ] },
  content: { title: 'content item', fields: [
    { k: 'title', l: 'Title' }, { k: 'kind', l: 'Kind', t: 'select', o: CONTENT_KIND, half: true }, { k: 'platform', l: 'Platform', t: 'select', o: PLATFORMS, half: true },
    { k: 'scheduled_for', l: 'When', t: 'datetime', half: true }, { k: 'status', l: 'Status', t: 'select', o: CONTENT_STATUS, half: true } ] },
}
const TABS = [{ k: 'overview', l: 'Overview' }, { k: 'deals', l: 'Sponsorships' }, { k: 'income', l: 'Platform income' }, { k: 'content', l: 'Content plan' }, { k: 'agreement', l: 'Agreement' }]
const dealColor = (s: string) => s === 'Paid' ? C.green : s === 'Delivered' ? C.orange : s === 'Declined' ? C.red : s === 'Agreed' ? C.blue : C.grey
const row: React.CSSProperties = { display: 'flex', gap: 12, alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid ' + C.row, flexWrap: 'wrap', background: '#fff' }

export default function CreatorsPage() {
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState('')
  const [tab, setTab] = useState('overview')
  const [form, setForm] = useState<{ kind: Kind; id?: string; v: Record<string, any> } | null>(null)
  const load = useCallback(() => staffApi<Data>('/api/creators').then(r => { setD(r); setErr('') }).catch(e => { setErr(e.message); setD(prev => prev ?? { creators: [], deals: [], income: [], content: [] }) }), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); const f = () => load(); window.addEventListener('focus', f); return () => { clearInterval(t); window.removeEventListener('focus', f) } }, [load])
  useEffect(() => { if (d && !d.creators.find(c => c.id === sel)) setSel(d.creators[0]?.id ?? '') }, [d, sel])
  const cr = d?.creators.find(c => c.id === sel)
  const m = useMemo(() => (cr && d ? creatorMoney(cr, d.deals, d.income) : null), [cr, d])
  if (!d) return <Loading />
  const cur = cr?.currency
  const save = async () => {
    if (!form) return
    try { await staffApi('/api/creators', { action: 'save', kind: form.kind, id: form.id, data: form.kind === 'creator' ? form.v : { ...form.v, creator_id: cr?.id } }); setForm(null); await load() } catch (e: any) { setErr(e.message) }
  }
  const remove = async (kind: Kind, id: string) => { if (!window.confirm('Delete this? It cannot be undone.')) return; try { await staffApi('/api/creators', { action: 'remove', kind, id }); await load() } catch (e: any) { setErr(e.message) } }
  const edit = (kind: Kind, r: any) => setForm({ kind, id: r.id, v: { ...r } })
  const add = (kind: Kind) => setForm({ kind, v: kind === 'creator' ? { status: 'Onboarding', main_platform: 'Twitch', currency: 'GBP', deal_split_pct: 25, income_split_pct: 0 } : kind === 'deal' ? { status: 'Pitched', deal_type: 'Sponsorship' } : kind === 'income' ? { source: 'Twitch', month: new Date().toISOString().slice(0, 10) } : { kind: 'Stream', status: 'Planned', platform: cr?.main_platform ?? 'Twitch' } })
  const deals = d.deals.filter(x => x.creator_id === sel), income = d.income.filter(x => x.creator_id === sel), content = d.content.filter(x => x.creator_id === sel)
  const addBtn = (k: Kind, text: string) => <button style={btn()} onClick={() => add(k)}>{text}</button>

  return (
    <CrmPage>
      <CrmHeader title="Foundation Program" subtitle="Streamers and players NOVOURQ manages: sponsorships, platform income, content plan and agreement. Money counts once it is received." tabs={cr ? TABS : undefined} tab={tab} onTab={setTab}
        actions={<button style={btn()} onClick={() => add('creator')}>Add creator</button>}
        below={d.creators.length > 0 && <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>{d.creators.map(c => <button key={c.id} onClick={() => setSel(c.id)} style={{ ...btn(c.id === sel ? 'gold' : 'ghost', true) }}>{c.name}</button>)}</div>} />
      <Body>
        {err && <div style={{ background: '#FEF3F2', color: '#B42318', padding: '8px 12px', borderRadius: 6, marginBottom: 14, fontSize: 13.5 }}>{err}</div>}
        {!cr && <Empty>No creators yet. Press Add creator to sign your first one.</Empty>}
        {cr && m && tab === 'overview' && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 20 }}>
            <Stat label="Received in total" value={cash(m.grossReceived, cur)} sub="Paid deals plus platform income" />
            <Stat label="NOVOURQ share received" value={cash(m.ourShare, cur)} highlight />
            <Stat label="Delivered, not yet paid" value={cash(m.owed, cur)} sub={`NOVOURQ share ${cash(m.owedOurShare, cur)}`} />
            <Stat label="In play" value={cash(m.inPlay, cur)} sub="Pitched, negotiating or agreed: not money yet" />
          </div>
          <div style={{ background: '#fff', border: '1px solid ' + C.row, borderRadius: 8, padding: 16, lineHeight: 1.7, fontSize: 14 }}>
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>{cr.name} {cr.handle && <span style={{ color: C.muted, fontWeight: 400 }}>{cr.handle}</span>}</div>
            <div><Pill color={cr.status === 'Active' ? C.green : cr.status === 'Left' ? C.red : C.orange}>{cr.status}</Pill> &nbsp;{cr.main_platform}{cr.games ? ' · ' + cr.games : ''}</div>
            <div style={{ color: C.muted }}>NOVOURQ keeps {cr.deal_split_pct ?? 25}% of deals and {cr.income_split_pct ?? 0}% of platform income. {m.toCreator ? `${cash(m.toCreator, cur)} has gone to the creator so far.` : ''}</div>
            <div style={{ color: C.muted }}>{cr.signed_on ? 'Signed ' + cr.signed_on : 'Signing date not set'}{cr.term_end ? ', term ends ' + cr.term_end : ''}.</div>
            <div style={{ marginTop: 8 }}><button style={btn('ghost', true)} onClick={() => edit('creator', cr)}>Edit creator</button></div>
          </div>
        </>}
        {cr && tab === 'deals' && <>
          <div style={{ marginBottom: 12 }}>{addBtn('deal', 'Add sponsorship')}</div>
          {!deals.length ? <Empty>No sponsorships yet.</Empty> : deals.map(x => (
            <div key={x.id} style={row}><b style={{ flex: '1 1 160px' }}>{x.brand}</b><span style={{ color: C.muted }}>{x.deal_type}</span><Pill color={dealColor(x.status)}>{x.status}</Pill><span>{cash(Number(x.amount) || 0, cur)}</span>
              <span style={{ color: C.muted, fontSize: 13 }}>{x.status === 'Paid' ? `NOVOURQ ${cash(dealShare(x, cr), cur)}` : x.due_date ? 'due ' + x.due_date : ''}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}><button style={btn('ghost', true)} onClick={() => edit('deal', x)}>Edit</button><button style={btn('danger', true)} onClick={() => remove('deal', x.id)}>Delete</button></span></div>))}
        </>}
        {cr && tab === 'income' && <>
          <div style={{ marginBottom: 12 }}>{addBtn('income', 'Add income')}</div>
          {!income.length ? <Empty>No platform income entered yet. Type in what the platform paid out each month.</Empty> : income.map(x => (
            <div key={x.id} style={row}><b style={{ flex: '1 1 120px' }}>{String(x.month).slice(0, 7)}</b><span style={{ color: C.muted }}>{x.source}</span><span>{cash(Number(x.amount) || 0, cur)}</span>
              <span style={{ color: C.muted, fontSize: 13 }}>NOVOURQ {cash((Number(x.amount) || 0) * (cr.income_split_pct ?? 0) / 100, cur)}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}><button style={btn('ghost', true)} onClick={() => edit('income', x)}>Edit</button><button style={btn('danger', true)} onClick={() => remove('income', x.id)}>Delete</button></span></div>))}
        </>}
        {cr && tab === 'content' && <>
          <div style={{ marginBottom: 12 }}>{addBtn('content', 'Add to plan')}</div>
          {!content.length ? <Empty>Nothing planned. Add streams, videos and tournaments.</Empty> : content.map(x => (
            <div key={x.id} style={row}><b style={{ flex: '1 1 160px' }}>{x.title}</b><span style={{ color: C.muted }}>{x.kind} · {x.platform}</span><span>{x.scheduled_for ? new Date(x.scheduled_for).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'No date'}</span><Pill color={x.status === 'Done' ? C.green : x.status === 'Cancelled' ? C.red : C.blue}>{x.status}</Pill>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}><button style={btn('ghost', true)} onClick={() => edit('content', x)}>Edit</button><button style={btn('danger', true)} onClick={() => remove('content', x.id)}>Delete</button></span></div>))}
        </>}
        {cr && tab === 'agreement' && <div style={{ maxWidth: 760 }}>
          <label style={lbl}>Agreement notes (term, exclusivity, what each side provides). Saved when you click away.</label>
          <textarea key={cr.id} defaultValue={cr.contract_notes ?? ''} rows={10} style={input} onBlur={async e => { if (e.target.value !== (cr.contract_notes ?? '')) { try { await staffApi('/api/creators', { action: 'save', kind: 'creator', id: cr.id, data: { contract_notes: e.target.value } }); await load() } catch (er: any) { setErr(er.message) } } }} />
          <div style={{ marginTop: 16 }}><button style={btn('danger', true)} onClick={() => remove('creator', cr.id)}>Delete creator</button></div>
        </div>}
      </Body>
      {form && <Modal title={(form.id ? 'Edit ' : 'Add ') + FORMS[form.kind].title} onClose={() => setForm(null)}>
        <div style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {FORMS[form.kind].fields.map(f => (
            <div key={f.k} style={{ flex: f.half ? '1 1 200px' : '1 1 100%' }}>
              <label style={lbl}>{f.l}</label>
              {f.t === 'select' ? <select style={input} value={form.v[f.k] ?? ''} onChange={e => setForm({ ...form, v: { ...form.v, [f.k]: e.target.value } })}>{f.o!.map(o => <option key={o}>{o}</option>)}</select>
                : f.t === 'area' ? <textarea rows={3} style={input} value={form.v[f.k] ?? ''} onChange={e => setForm({ ...form, v: { ...form.v, [f.k]: e.target.value } })} />
                : <input style={input} type={f.t === 'number' ? 'number' : f.t === 'date' ? 'date' : f.t === 'datetime' ? 'datetime-local' : 'text'} value={f.t === 'datetime' ? String(form.v[f.k] ?? '').slice(0, 16) : f.t === 'date' ? String(form.v[f.k] ?? '').slice(0, 10) : form.v[f.k] ?? ''} onChange={e => setForm({ ...form, v: { ...form.v, [f.k]: f.t === 'datetime' && e.target.value ? new Date(e.target.value).toISOString() : e.target.value } })} />}
            </div>))}
          <div style={{ flex: '1 1 100%', display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button style={btn('ghost')} onClick={() => setForm(null)}>Cancel</button><button style={btn()} onClick={save}>Save</button></div>
        </div>
      </Modal>}
    </CrmPage>
  )
}
