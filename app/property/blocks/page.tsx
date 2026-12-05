'use client'
// Real Estate Intelligence → Block Availability: whole blocks for a master lease, by country, with a detail panel per block.
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { call, inp, btn, T } from '@/components/intel/ui'

const NAVY = '#1B2A6B'
const STATUS = ['Available', 'In talks', 'Paused until Jan', 'Passed', 'Signed']
const UNIT = ['Free', 'Reserved', 'Occupied']
const COUNTRIES = ['Jamaica', 'United Kingdom', 'United States']
const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$' }
const chip: Record<string, [string, string]> = { Available: ['#1E7A46', '#fff'], 'In talks': ['#2F6DB5', '#fff'], 'Paused until Jan': ['#C98A12', '#fff'], Passed: ['#98A2B3', '#fff'], Signed: ['#05603A', '#fff'], Draft: ['#C98A12', '#fff'] }
const unitCol: Record<string, string> = { Free: '#1E7A46', Reserved: '#E0A21B', Occupied: '#B5BCC8' }
const money = (v: any, c: string) => (v ? `${SYM[c] ?? ''}${Number(v) >= 1e6 ? (Number(v) / 1e6).toFixed(1).replace(/\.0$/, '') + 'm' : Number(v).toLocaleString('en-GB')}` : 'Not stated')
const BLANK = { name: '', region: '', area: '', address: '', units: '', rent_asked: '', term_years: '', bed_mix: '', furnished: false, owner_name: '', owner_contact: '', next_step: '', source_url: '', notes: '' }
const Lbl = ({ t }: { t: string }) => <div style={{ fontSize: 10.5, letterSpacing: .6, fontWeight: 700, color: T.muted, margin: '14px 0 6px', textTransform: 'uppercase' }}>{t}</div>
const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', fontSize: 12.5, borderBottom: `1px solid ${T.line}` }}><span style={{ color: T.muted }}>{k}</span><b style={{ textAlign: 'right', fontWeight: 600 }}>{v}</b></div>
const Pill = ({ s }: { s: string }) => { const [bg, fg] = chip[s] ?? ['#98A2B3', '#fff']; return <span style={{ background: bg, color: fg, fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 10, whiteSpace: 'nowrap' }}>{s}</span> }

export default function Blocks() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false)
  const [country, setCountry] = useState('Jamaica'); const [parish, setParish] = useState(''); const [status, setStatus] = useState(''); const [min, setMin] = useState(''); const [q, setQ] = useState('')
  const [sel, setSel] = useState<string | null>(null); const [form, setForm] = useState<any>(null); const [imp, setImp] = useState<string | null>(null)
  const load = useCallback(async () => { try { setD(await call('/api/blocks')); setErr('') } catch (e: any) { setErr(e.message) } }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const run = async (b: any, ok: string) => { setBusy(true); setErr(''); setNote(''); try { await call('/api/blocks', b); setNote(ok); await load() } catch (e: any) { setErr(e.message) } setBusy(false) }
  const all: any[] = (d?.blocks ?? []).filter((b: any) => b.status !== 'Draft')
  const inC = all.filter(b => b.country === country)
  const units = (id: string) => (d?.units ?? []).filter((x: any) => x.block_id === id)
  const free = (b: any) => { const u = units(b.id); return u.length ? u.filter((x: any) => x.status === 'Free').length : null }
  const rows = useMemo(() => inC.filter(b => (!parish || b.region === parish) && (!status || b.status === status) && (!min || (b.units ?? 0) >= Number(min)) && (!q || `${b.name} ${b.owner_name} ${b.area} ${b.region}`.toLowerCase().includes(q.toLowerCase()))), [inC, parish, status, min, q])
  const parishes = [...new Set(inC.map(b => b.region).filter(Boolean))] as string[]
  const cur = all.find(b => b.id === (sel ?? rows[0]?.id)) ?? null
  const availUnits = inC.filter(b => b.status === 'Available').reduce((a, b) => a + (free(b) ?? b.units ?? 0), 0)
  const tile = (t: string, v: any) => <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: '10px 14px' }}><div style={{ fontSize: 12, color: T.muted }}>{t}</div><div style={{ fontSize: 26, fontWeight: 700, color: NAVY }}>{v}</div></div>
  const save = async () => { const f = form; await run({ action: 'save', data: { ...(f.id ? { id: f.id } : { country }), name: f.name, region: f.region, area: f.area, address: f.address, units: f.units === '' || f.units == null ? undefined : Number(f.units), rent_asked: f.rent_asked === '' || f.rent_asked == null ? undefined : Number(f.rent_asked), term_years: f.term_years === '' || f.term_years == null ? undefined : Number(f.term_years), bed_mix: f.bed_mix, furnished: !!f.furnished, owner_name: f.owner_name, owner_contact: f.owner_contact, next_step: f.next_step, source_url: f.source_url, notes: f.notes } }, 'Saved'); setForm(null) }
  return (
    <div style={{ background: '#F5F7FB', minHeight: '100vh', padding: '24px 20px 56px', fontFamily: "'Figtree', system-ui, sans-serif", color: '#1f2a44' }}>
      <div style={{ maxWidth: 1250, margin: '0 auto' }}>
        <Link href="/property" style={{ fontSize: 12.5, fontWeight: 600, color: T.blue, textDecoration: 'none' }}>&larr; Real Estate Intelligence</Link>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '6px 0 2px', color: NAVY }}>Block Availability</h1>
        <p style={{ color: T.muted, fontSize: 13, margin: '0 0 10px' }}>Whole apartment blocks we could take under management on a master lease. Jamaica, the UK and the USA.</p>
        <div style={{ background: '#FFF6DA', border: '1px solid #F3E3A3', color: '#6B4E00', fontSize: 12.5, padding: '8px 12px', borderRadius: 6, marginBottom: 12 }}><b>Master leases are paused until January.</b> Blocks here are tracked, not signed. Unit status is what the owner or agent told us, never live. <Link href="/property/blocks/finder" style={{ color: NAVY, fontWeight: 700 }}>How blocks are found</Link></div>
        {err && <div style={{ background: '#FEE4E2', color: T.red, padding: '8px 12px', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{err}</div>}
        {note && <div style={{ background: '#D1FADF', color: T.green, padding: '8px 12px', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{note}</div>}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {COUNTRIES.map(c => <button key={c} onClick={() => { setCountry(c); setSel(null); setParish('') }} style={{ ...btn(country === c ? 'solid' : 'ghost'), background: country === c ? NAVY : '#fff', padding: '6px 12px', fontSize: 12.5 }}>{c}</button>)}
          <span style={{ flex: 1 }} />
          <button style={{ ...btn('ghost'), padding: '6px 12px', fontSize: 12.5 }} onClick={() => setImp(imp === null ? '' : null)}>Import list</button>
          <button style={{ ...btn(), background: NAVY, padding: '6px 12px', fontSize: 12.5 }} onClick={() => setForm({ ...BLANK })}>+ Add a block</button>
        </div>
        {imp !== null && <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12.5, color: T.muted, marginBottom: 6 }}>One block per line for {country}: name, parish, units, rent asked a month, owner. Blocks already on the list are skipped.</div>
          <textarea style={{ ...inp, width: '100%', minHeight: 90 }} value={imp} onChange={e => setImp(e.target.value)} />
          <button style={{ ...btn(), background: NAVY, marginTop: 6 }} disabled={busy} onClick={async () => { await run({ action: 'import', country, text: imp }, 'Imported'); setImp(null) }}>Import</button></div>}
        {form && <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <b style={{ fontSize: 14 }}>{form.id ? 'Edit block' : `Add a block in ${country}`}</b>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {([['name', 'Block name'], ['region', 'Parish / region / state'], ['area', 'Area'], ['address', 'Address'], ['units', 'Units'], ['rent_asked', 'Rent asked a month'], ['term_years', 'Term (years)'], ['bed_mix', 'Bed mix'], ['owner_name', 'Owner / agent'], ['owner_contact', 'Email or phone'], ['next_step', 'Next step'], ['source_url', 'Source link']] as const).map(([k, p]) => <input key={k} style={{ ...inp, width: k === 'units' || k === 'term_years' ? 100 : 170 }} placeholder={p} value={form[k] ?? ''} onChange={e => setForm({ ...form, [k]: e.target.value })} />)}
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={!!form.furnished} onChange={e => setForm({ ...form, furnished: e.target.checked })} /> Furnished</label>
            <button style={{ ...btn(), background: NAVY }} disabled={busy} onClick={save}>Save</button><button style={btn('ghost')} onClick={() => setForm(null)}>Cancel</button></div></div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, marginBottom: 12 }}>
          {tile('Blocks tracked', inC.length)}{tile('Available to approach', inC.filter(b => b.status === 'Available').length)}{tile('In talks', inC.filter(b => b.status === 'In talks').length)}{tile('Units in available blocks', availUnits)}{tile('Signed (feeds Scale)', inC.filter(b => b.status === 'Signed').length)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <select style={inp} value={parish} onChange={e => setParish(e.target.value)}><option value="">All parishes</option>{parishes.map(p => <option key={p}>{p}</option>)}</select>
          <select style={inp} value={status} onChange={e => setStatus(e.target.value)}><option value="">Any status</option>{STATUS.map(s => <option key={s}>{s}</option>)}</select>
          <select style={inp} value={min} onChange={e => setMin(e.target.value)}><option value="">Min units</option>{[10, 20, 30, 50].map(n => <option key={n} value={n}>{n}+</option>)}</select>
          <input style={{ ...inp, minWidth: 200 }} placeholder="Search block, owner, area" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 360px', gap: 14, alignItems: 'start' }} className="blk-grid">
          <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, overflowX: 'auto', minHeight: 200 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}>
              <thead><tr>{['Block', 'Parish / area', 'Units', 'Free now', 'Rent asked', 'Status', 'Owner / agent', 'Next step'].map(h => <th key={h} style={{ textAlign: 'left', fontSize: 11.5, color: T.muted, fontWeight: 600, padding: '9px 8px', borderBottom: `1px solid ${T.line}` }}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={8} style={{ padding: 16, fontSize: 13, color: T.muted }}>No blocks here yet. Add one, import a list, or review finds from the Block Finder.</td></tr>}
                {rows.map(b => <tr key={b.id} onClick={() => setSel(b.id)} style={{ cursor: 'pointer', background: cur?.id === b.id ? '#EEF3FB' : undefined }}>
                  <td style={cell}><b>{b.name}</b></td><td style={cell}>{[b.region, b.area].filter(Boolean).join(', ')}</td><td style={cell}>{b.units ?? '–'}</td><td style={cell}>{free(b) ?? '–'}</td>
                  <td style={cell}>{b.rent_asked ? <>{money(b.rent_asked, b.currency)} /<br />month</> : 'Not stated'}</td><td style={cell}><Pill s={b.status} /></td><td style={cell}>{b.owner_name || '–'}</td><td style={cell}>{b.next_step || '–'}</td></tr>)}
              </tbody></table></div>
          {cur && <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ background: '#F1F4EE', padding: '12px 14px' }}>
              <div style={{ fontWeight: 700, fontSize: 14, textTransform: 'uppercase', color: NAVY }}>{cur.name}</div>
              <div style={{ fontSize: 12, marginTop: 4 }}><Pill s={cur.status} /> <span style={{ color: T.muted }}>{[cur.region, cur.area].filter(Boolean).join(', ')} · {cur.units ?? '?'} units{cur.last_checked_at ? ` · checked ${new Date(cur.last_checked_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}</span></div>
            </div>
            <div style={{ padding: '2px 14px 14px' }}>
              <Lbl t="Unit availability" />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {units(cur.id).map((u: any) => <span key={u.id} title={`${u.status} (click to change)`} onClick={() => run({ action: 'unit', data: { id: u.id, block_id: cur.id, label: u.label, beds: u.beds, rent: u.rent, status: UNIT[(UNIT.indexOf(u.status) + 1) % 3] } }, 'Unit updated')} style={{ background: unitCol[u.status] ?? '#B5BCC8', color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '4px 0', width: 30, textAlign: 'center', borderRadius: 4, cursor: 'pointer' }}>{u.label || '?'}</span>)}
                {units(cur.id).length === 0 && <span style={{ fontSize: 12, color: T.muted }}>No units recorded yet.</span>}
              </div>
              <div style={{ fontSize: 10.5, color: T.muted, marginTop: 4 }}>Green: free for us. Amber: reserved. Grey: occupied by the owner&apos;s tenants. Click a unit to change it.</div>
              <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                <input id="ul" style={{ ...inp, width: 70, padding: '4px 6px', fontSize: 12 }} placeholder="Unit" />
                <button style={{ ...btn('ghost'), padding: '3px 8px', fontSize: 12 }} onClick={() => { const el = document.getElementById('ul') as HTMLInputElement; if (el.value.trim()) { run({ action: 'unit', data: { block_id: cur.id, label: el.value.trim().slice(0, 12), status: 'Free' } }, 'Unit added'); el.value = '' } }}>Add unit</button>
              </div>
              <Lbl t="Deal terms" />
              <Row k="Rent asked (whole block)" v={cur.rent_asked ? `${SYM[cur.currency] ?? ''}${Number(cur.rent_asked).toLocaleString('en-GB')} / month` : 'Not stated'} />
              <Row k="Per unit" v={cur.rent_asked && cur.units ? `${SYM[cur.currency] ?? ''}${Math.round(cur.rent_asked / cur.units).toLocaleString('en-GB')}` : '–'} />
              <Row k="Lease term wanted" v={cur.term_years ? `${cur.term_years} years` : '–'} /><Row k="Beds mix" v={cur.bed_mix || '–'} /><Row k="Furnished" v={cur.furnished ? 'Yes' : 'No'} />
              <Lbl t="Linked in the portal" />
              <Row k="CRM contact" v={cur.crm_contact_id ? <Link href="/staff-centre/crm" style={{ color: T.blue }}>{cur.owner_name || 'Open in CRM'}</Link> : 'None yet'} />
              <Row k="Landlord lead" v={cur.lead_id ? <Link href="/staff-centre/landlord-leads" style={{ color: T.blue }}>Open lead</Link> : 'None yet'} />
              <Row k="Head lease" v={cur.head_lease_id ? <Link href="/pm?tab=Head%20Leases" style={{ color: T.blue }}>Open head lease</Link> : 'None yet'} />
              <Row k="Pack / numbers" v={<Link href="/staff-centre/packs" style={{ color: T.blue }}>Open in Packs</Link>} />
              <Lbl t="Source and checks" />
              <Row k="Source" v={cur.source_url ? <a href={cur.source_url} target="_blank" rel="noreferrer" style={{ color: T.blue }}>{cur.source_name || 'Listing link'}</a> : 'None'} />
              <Row k="Last checked" v={cur.last_checked_at ? new Date(cur.last_checked_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not yet'} />
              {cur.notes && <div style={{ fontSize: 12.5, marginTop: 8, whiteSpace: 'pre-wrap' }}>{cur.notes}</div>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                <button style={{ ...btn(), background: NAVY, padding: '6px 12px', fontSize: 12.5 }} disabled={busy || !!cur.crm_contact_id} onClick={() => run({ action: 'lead', id: cur.id }, 'Lead created in CRM')}>{cur.crm_contact_id ? 'In CRM' : 'Create lead'}</button>
                <button style={{ ...btn('ghost'), padding: '6px 12px', fontSize: 12.5 }} disabled={busy} onClick={() => run({ action: 'save', data: { id: cur.id, status: 'In talks' } }, 'Marked in talks')}>Mark in talks</button>
                <button style={{ ...btn('ghost'), padding: '6px 12px', fontSize: 12.5 }} onClick={() => { const u = window.prompt?.('Link to the file (agreement, brochure, floor plan)'); if (u) run({ action: 'save', data: { id: cur.id, notes: `${cur.notes ? cur.notes + '\n' : ''}File: ${u}` } }, 'Link attached') }}>Attach file</button>
                <button style={{ ...btn('ghost'), padding: '6px 12px', fontSize: 12.5 }} onClick={() => setForm({ ...cur })}>Edit</button>
                <select style={{ ...inp, fontSize: 12 }} value={cur.status} onChange={e => run({ action: 'save', data: { id: cur.id, status: e.target.value } }, 'Status saved')}>{STATUS.map(s => <option key={s}>{s}</option>)}</select>
                <button style={{ ...btn('ghost'), padding: '6px 12px', fontSize: 12.5 }} onClick={() => run({ action: 'remove', id: cur.id }, 'Removed')}>Remove</button>
              </div>
            </div></div>}
        </div>
      </div>
      <style>{`@media(max-width:900px){.blk-grid{grid-template-columns:minmax(0,1fr)!important}}`}</style>
    </div>
  )
}
const cell: React.CSSProperties = { fontSize: 12.5, padding: '9px 8px', borderBottom: `1px solid ${T.line}`, verticalAlign: 'top' }
