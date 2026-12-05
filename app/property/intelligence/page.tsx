'use client'
// Real Estate Intelligence → Property Intelligence (Jamaica). Eleven tabs: Overview, the four registers, Property Map, Market Analytics,
// Market Monitoring, Saved, Research Documents and AI Research Agents (with the audit trail).
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { call, inp, btn, T } from '@/components/intel/ui'
import { KIND_COLOR } from '@/components/intel/IntelMap'

const IntelMap = dynamic(() => import('@/components/intel/IntelMap'), { ssr: false })
const NAVY = '#1B2F6E'
const TABS = ['Overview', 'Development Register', 'Land Opportunities', 'Government Land & Housing', 'Property Map', 'Planning & Approvals', 'Market Analytics', 'Market Monitoring', 'Saved', 'Research Documents', 'AI Research Agents']
const REG: Record<string, { kinds: string[]; add: string }> = {
  'Development Register': { kinds: ['Development'], add: 'Development' }, 'Land Opportunities': { kinds: ['Land', 'Opportunity'], add: 'Land' },
  'Government Land & Housing': { kinds: ['Government project'], add: 'Government project' }, 'Planning & Approvals': { kinds: ['Planning application'], add: 'Planning application' },
}
const STAGES = ['Idea', 'Planned', 'Approved', 'Under construction', 'Completed', 'Stalled']
const VERIFY = ['Unverified', 'Source confirmed', 'Verified', 'Disputed', 'Archived']
const vt: Record<string, [string, string]> = { Verified: ['#D1FADF', '#05603A'], 'Source confirmed': ['#E0ECFB', '#1D4F91'], Unverified: ['#FEF0C7', '#93370D'], Disputed: ['#FEE4E2', '#B42318'], Archived: ['#F2F4F7', '#475467'] }
const AGENT_LIST: [string, string, string, string][] = [['developments', 'Development Discovery Agent', 'Finds new and ongoing developments from public sources.', 'search'], ['land', 'Land Listing Agent', 'Finds publicly advertised land for sale.', 'search'], ['government', 'Government Land Agent', 'Finds government land, housing and infrastructure releases.', 'search'], ['planning', 'Planning Monitor Agent', 'Finds planning applications and approvals.', 'search'], ['checks', 'Verification and Duplicate Agent', 'Flags records with no source or not checked for 90 days, and possible duplicates.', 'run'], ['market', 'Market Price Agent', 'Per-parish figures from advertised prices; computed live in Market Analytics.', 'live'], ['report', 'Reporting Agent', 'Writes the weekly report from the records and saves it in Research Documents.', 'run'], ['audit', 'Audit Trail', 'Every status and data change, with who and when (below).', 'live']]
const Pill = ({ s }: { s: string }) => { const [bg, fg] = vt[s] ?? ['#F2F4F7', '#475467']; return <span style={{ background: bg, color: fg, fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 10, whiteSpace: 'nowrap' }}>{s}</span> }
const Card = ({ title, right, children }: any) => <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: '12px 14px', marginBottom: 12, minWidth: 0 }}>{(title || right) && <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}><b style={{ fontSize: 14, flex: 1 }}>{title}</b>{right}</div>}{children}</div>
const th: React.CSSProperties = { textAlign: 'left', fontSize: 11.5, color: T.muted, fontWeight: 600, padding: '8px', borderBottom: `1px solid ${T.line}`, whiteSpace: 'nowrap' }
const td: React.CSSProperties = { fontSize: 12.5, padding: '8px', borderBottom: `1px solid ${T.line}`, verticalAlign: 'top' }
const small: React.CSSProperties = { ...btn('ghost'), padding: '3px 9px', fontSize: 12 }
const money = (v: number) => `J$${Number(v) >= 1e6 ? (Number(v) / 1e6).toFixed(1).replace(/\.0$/, '') + 'm' : Math.round(Number(v)).toLocaleString('en-GB')}`
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export default function Intel() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('Overview'); const [q, setQ] = useState(''); const [vf, setVf] = useState(''); const [pf, setPf] = useState('')
  const [form, setForm] = useState<any>(null); const [focus, setFocus] = useState(''); const [placing, setPlacing] = useState<string | null>(null)
  const [traceFor, setTraceFor] = useState(''); const [trace, setTrace] = useState<[number, number][] | null>(null)
  const [nla, setNla] = useState({ unit: 'sqft', gross: '', floors: '1', eff: '85', avg: '' })
  const [layers, setLayers] = useState<Record<string, boolean>>({ Development: true, Land: true, 'Government project': true, 'Planning application': true })
  const [doc, setDoc] = useState<any>({ record_id: '', title: '', url: '' }); const [src, setSrc] = useState<any>({ name: '', url: '', owner: '' })
  const load = useCallback(async () => { try { setD(await call('/api/intel')); setErr('') } catch (e: any) { setErr(e.message) } }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const run = async (b: any, ok: string | ((r: any) => string)) => { setBusy(true); setErr(''); setNote(''); try { const r = await call('/api/intel', b); setNote(typeof ok === 'function' ? ok(r) : ok); await load() } catch (e: any) { setErr(e.message) } setBusy(false) }
  const admin = !!d?.me?.isAdmin
  const recs: any[] = d?.records ?? []
  const verify = async (id: string, to: string) => { let n = ''; if (to === 'Disputed') n = window.prompt?.('Why is this disputed?') || ''; await run({ action: 'verify', id, to, note: n }, `Marked ${to}`) }
  const shown = (kinds: string[]) => recs.filter(r => kinds.includes(r.kind) && (!vf || r.verification === vf) && (!pf || r.parish === pf) && (!q || `${r.title} ${r.developer} ${r.parish}`.toLowerCase().includes(q.toLowerCase())))
  const parishes = [...new Set(recs.map(r => r.parish).filter(Boolean))] as string[]
  const analytics = useMemo(() => { const g = new Map<string, any[]>(); for (const r of recs) if (r.price && r.parish) g.set(r.parish, [...(g.get(r.parish) ?? []), r]); return [...g.entries()].map(([p, rs]) => ({ parish: p, n: rs.length, med: median(rs.map(r => Number(r.price))), perAcre: median(rs.filter(r => r.acres > 0).map(r => Number(r.price) / Number(r.acres))) })).sort((a, b) => b.n - a.n) }, [recs])
  const layerOf = (k: string) => (k === 'Opportunity' ? 'Land' : k)
  const pins = recs.filter(r => r.lat != null && layers[layerOf(r.kind)]).map(r => ({ id: r.id, title: r.title, kind: r.kind, lat: r.lat, lng: r.lng, verification: r.verification }))
  const unplaced = recs.filter(r => r.lat == null)
  const outlines = recs.filter(r => r.boundary?.points?.length >= 3).map(r => ({ id: r.id, title: r.title, points: r.boundary.points as [number, number][], acres: r.boundary.acres }))
  const nlaOut = (() => { const g = Number(nla.gross) * Number(nla.floors || 1), e = Number(nla.eff) / 100; if (!(g > 0) || !(e > 0 && e <= 1)) return null; const m2 = nla.unit === 'sqft' ? g * 0.092903 : g; const net = m2 * e; const avg = Number(nla.avg); const per = avg > 0 ? (nla.unit === 'sqft' ? avg * 0.092903 : avg) : 0; return { grossM2: m2, netM2: net, netFt2: net / 0.092903, units: per > 0 ? Math.floor(net / per) : null } })()
  const tile = (t: string, v: any) => <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: '10px 14px' }}><div style={{ fontSize: 12, color: T.muted }}>{t}</div><div style={{ fontSize: 26, fontWeight: 700, color: NAVY }}>{v}</div></div>
  const save = async () => { const f = form; await run({ action: 'save', data: { id: f.id, title: f.title, kind: f.kind, parish: f.parish, location: f.location, developer: f.developer, stage: f.stage || undefined, units: f.units === '' || f.units == null ? undefined : Number(f.units), acres: f.acres === '' || f.acres == null ? undefined : Number(f.acres), price: f.price === '' || f.price == null ? undefined : Number(f.price), reference: f.reference, source_url: f.source_url } }, f.id ? 'Saved' : 'Added as Unverified'); setForm(null) }

  const register = (name: string) => { const cfg = REG[name]; const rows = shown(cfg.kinds); return <>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
      <input style={{ ...inp, minWidth: 200 }} placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />
      <select style={inp} value={pf} onChange={e => setPf(e.target.value)}><option value="">All parishes</option>{parishes.map(p => <option key={p}>{p}</option>)}</select>
      <select style={inp} value={vf} onChange={e => setVf(e.target.value)}><option value="">Any status</option>{VERIFY.map(v => <option key={v}>{v}</option>)}</select>
      <span style={{ flex: 1 }} /><button style={{ ...btn(), background: NAVY }} onClick={() => setForm({ kind: cfg.add, title: '', parish: '', location: '', developer: '', stage: '', units: '', acres: '', price: '', reference: '', source_url: '' })}>+ Add a record</button></div>
    <Card><div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 860 }}>
      <thead><tr>{['Title', 'Parish / location', 'Developer', 'Stage', 'Units', 'Acres', 'Price', 'Status', 'Source / checked', ''].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
      <tbody>{rows.length === 0 && <tr><td style={td} colSpan={10}>No records here yet. Add one, or ask an admin to run the agents.</td></tr>}
        {rows.map(r => <tr key={r.id}><td style={td}><b>{r.title}</b>{r.created_by_ai && <div style={{ fontSize: 11, color: T.muted }}>AI found</div>}</td><td style={td}>{[r.parish, r.location].filter(Boolean).join(', ')}</td><td style={td}>{r.developer || '–'}</td><td style={td}>{r.stage || '–'}</td><td style={td}>{r.units ?? '–'}</td><td style={td}>{r.acres ?? '–'}</td><td style={td}>{r.price ? money(r.price) : '–'}</td>
          <td style={td}><Pill s={r.verification} />{admin && <select style={{ ...inp, fontSize: 11, padding: '2px 4px', marginTop: 4, display: 'block' }} value="" onChange={e => e.target.value && verify(r.id, e.target.value)}><option value="">Change…</option>{VERIFY.filter(v => v !== r.verification).map(v => <option key={v}>{v}</option>)}</select>}</td>
          <td style={td}>{r.source_url ? <a href={r.source_url} target="_blank" rel="noreferrer" style={{ color: T.blue }}>source</a> : <span style={{ color: T.red }}>none</span>}<div style={{ fontSize: 11, color: T.muted }}>{r.last_verified_at ? `verified ${r.last_verified_at.slice(0, 10)}` : `added ${r.created_at?.slice(0, 10)}`}</div></td>
          <td style={{ ...td, whiteSpace: 'nowrap' }}><button style={small} onClick={() => setForm({ ...r })}>Edit</button> <button style={small} onClick={() => run({ action: 'saved', id: r.id }, 'Saved')}>{(r.saved_by ?? []).includes(d?.me?.uid) ? 'Unsave' : 'Save'}</button></td></tr>)}</tbody></table></div></Card></> }

  return (
    <div style={{ background: '#F5F7FB', minHeight: '100vh', padding: '24px 20px 56px', fontFamily: "'Figtree', system-ui, sans-serif", color: '#1f2a44' }}>
      <div style={{ maxWidth: 1250, margin: '0 auto' }}>
        <Link href="/property" style={{ fontSize: 12.5, fontWeight: 600, color: T.blue, textDecoration: 'none' }}>&larr; Real Estate Intelligence</Link>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '6px 0 2px', color: NAVY }}>Property Intelligence</h1>
        <p style={{ color: T.muted, fontSize: 13, margin: '0 0 10px', maxWidth: 820 }}>Internal research on Jamaican developments, land for sale, government land and housing, and planning applications, each with a source, a date last checked and a status. A Verified record has been reviewed by staff against a source: it does not prove ownership, title, approval or availability.</p>
        <div style={{ background: '#FFF6DA', border: '1px solid #F3E3A3', color: '#6B4E00', fontSize: 12.5, padding: '8px 12px', borderRadius: 6, marginBottom: 12 }}><b>Jamaica Property Intelligence.</b> Internal research from public information. A verified record does not mean land ownership, title quality, planning approval or availability has been legally verified. For due diligence use the National Land Agency records, a qualified surveyor, a lawyer and the planning authority.</div>
        {err && <div style={{ background: '#FEE4E2', color: T.red, padding: '8px 12px', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{err}</div>}
        {note && <div style={{ background: '#D1FADF', color: T.green, padding: '8px 12px', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{note}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>{TABS.map(t => <button key={t} onClick={() => { setTab(t); setForm(null) }} style={{ ...btn(tab === t ? 'solid' : 'ghost'), background: tab === t ? NAVY : '#fff', padding: '6px 12px', fontSize: 12.5 }}>{t}</button>)}</div>

        {form && <Card title={form.id ? 'Edit record' : 'Add a record'}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {([['title', 'Title'], ['parish', 'Parish'], ['location', 'Location'], ['developer', 'Developer'], ['units', 'Units'], ['acres', 'Acres'], ['price', 'Price (J$)'], ['reference', 'Reference'], ['source_url', 'Source link (required)']] as const).map(([k, p]) => <input key={k} style={{ ...inp, width: ['units', 'acres', 'price'].includes(k) ? 110 : 190 }} placeholder={p} value={form[k] ?? ''} onChange={e => setForm({ ...form, [k]: e.target.value })} />)}
            <select style={inp} value={form.stage ?? ''} onChange={e => setForm({ ...form, stage: e.target.value })}><option value="">Stage</option>{STAGES.map(s => <option key={s}>{s}</option>)}</select>
            <button style={{ ...btn(), background: NAVY }} disabled={busy} onClick={save}>Save</button><button style={btn('ghost')} onClick={() => setForm(null)}>Cancel</button></div>
          <div style={{ fontSize: 12, color: T.muted, marginTop: 6 }}>New records start Unverified. Changing the price, stage, units, acres or source of a Verified record moves it back to Source confirmed and logs the change.</div></Card>}

        {tab === 'Overview' && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, marginBottom: 12 }}>
            {tile('Developments', recs.filter(r => r.kind === 'Development').length)}{tile('Land opportunities', recs.filter(r => ['Land', 'Opportunity'].includes(r.kind)).length)}{tile('Government land and housing', recs.filter(r => r.kind === 'Government project').length)}{tile('Planning and approvals', recs.filter(r => r.kind === 'Planning application').length)}{tile('Verified', recs.filter(r => r.verification === 'Verified').length)}{tile('Needs checking', recs.filter(r => r.verification === 'Unverified' || r.verification === 'Source confirmed').length)}
          </div>
          <Card title="Latest records">{recs.slice(0, 8).map(r => <div key={r.id} style={{ display: 'flex', gap: 10, padding: '6px 0', borderTop: `1px solid ${T.line}`, fontSize: 13, alignItems: 'center', flexWrap: 'wrap' }}><span style={{ width: 10, height: 10, borderRadius: 5, background: KIND_COLOR[r.kind] ?? '#667085' }} /><b style={{ flex: 1, minWidth: 160 }}>{r.title}</b><span style={{ color: T.muted }}>{r.kind}{r.parish ? `, ${r.parish}` : ''}</span><Pill s={r.verification} /></div>)}{recs.length === 0 && <div style={{ color: T.muted, fontSize: 13 }}>Nothing yet. Add a record in one of the registers, or ask an admin to run the agents.</div>}</Card>
          <Card title="Alerts" right={<button style={small} onClick={() => run({ action: 'read_alerts' }, 'All marked read')}>Mark all read</button>}>{(d?.alerts ?? []).slice(0, 8).map((a: any) => <div key={a.id} style={{ padding: '5px 0', borderTop: `1px solid ${T.line}`, fontSize: 13, fontWeight: a.read_at ? 400 : 600 }}>{a.created_at?.slice(0, 10)} · {a.text}</div>)}{(d?.alerts ?? []).length === 0 && <div style={{ color: T.muted, fontSize: 13 }}>No alerts.</div>}</Card>
          <Card title="How it works"><div style={{ fontSize: 13, color: T.muted }}>Anyone who can edit adds records as Unverified, and a source link is required. Only an admin can mark a record Verified, Disputed or Archived, archive one, or run the agents. Viewers can only read. Every status and data change is in the audit trail under AI Research Agents.</div></Card></>}

        {REG[tab] && register(tab)}

        {tab === 'Property Map' && <>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5, marginBottom: 6 }}>{Object.keys(layers).map(k => <label key={k}><input type="checkbox" checked={layers[k]} onChange={e => setLayers({ ...layers, [k]: e.target.checked })} /> <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: KIND_COLOR[k], marginRight: 4 }} />{k === 'Land' ? 'Land opportunity' : k === 'Government project' ? 'Government land and housing' : k === 'Planning application' ? 'Planning and approval' : k}</label>)}</div>
          <div style={{ fontSize: 12, color: T.muted, marginBottom: 8 }}>Pins are approximate: an area or advertised location, not a surveyed boundary. They are never proof of where a parcel lies or who owns it.{placing && <b style={{ color: T.red }}> Click the map to place the record.</b>}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
            {trace === null ? <>
              <select style={inp} value={traceFor} onChange={e => setTraceFor(e.target.value)}><option value="">Trace a boundary for…</option>{recs.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select>
              <button style={{ ...btn(), background: NAVY, opacity: traceFor ? 1 : .5 }} disabled={!traceFor} onClick={() => { setPlacing(null); setTrace([]) }}>Trace boundary</button>
              {traceFor && recs.find(r => r.id === traceFor)?.boundary && <button style={btn('ghost')} onClick={() => run({ action: 'boundary', id: traceFor, points: null }, 'Outline removed')}>Remove outline</button>}
            </> : <>
              <b style={{ fontSize: 12.5, color: T.red }}>Click the map to add corners ({trace.length} so far).</b>
              <button style={btn('ghost')} disabled={!trace.length} onClick={() => setTrace(trace.slice(0, -1))}>Undo last</button>
              <button style={{ ...btn(), background: NAVY, opacity: trace.length >= 3 ? 1 : .5 }} disabled={trace.length < 3 || busy} onClick={async () => { const noAcres = recs.find(r => r.id === traceFor)?.acres == null; await run({ action: 'boundary', id: traceFor, points: trace, set_acres: noAcres }, r => `Outline saved, about ${r.acres} acres${noAcres ? ' (filled in Acres because it was empty)' : ''}`); setTrace(null) }}>Save outline</button>
              <button style={btn('ghost')} onClick={() => setTrace(null)}>Cancel</button>
            </>}
          </div>
          <IntelMap pins={pins} outlines={outlines} tracing={trace} onTrace={(lat, lng) => setTrace(t => [...(t ?? []), [lat, lng]])} placing={!!placing} onPlace={(lat, lng) => { if (placing) { const id = placing; setPlacing(null); run({ action: 'place', id, lat, lng }, 'Placed on the map') } }} />
          <div style={{ fontSize: 12, color: T.muted, margin: '6px 0 8px' }}>Traced outlines are drawn by hand from the map and are indicative only. Acres from an outline are an estimate, never a survey or proof of title.</div>
          <Card title="NLA calculator (net lettable area)">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
              <select style={inp} value={nla.unit} onChange={e => setNla({ ...nla, unit: e.target.value })}><option value="sqft">sq ft</option><option value="m2">m²</option></select>
              <input style={{ ...inp, width: 130 }} placeholder="Gross floor area" inputMode="decimal" value={nla.gross} onChange={e => setNla({ ...nla, gross: e.target.value })} />
              <input style={{ ...inp, width: 80 }} placeholder="Floors" inputMode="numeric" value={nla.floors} onChange={e => setNla({ ...nla, floors: e.target.value })} />
              <input style={{ ...inp, width: 110 }} placeholder="Efficiency %" inputMode="decimal" value={nla.eff} onChange={e => setNla({ ...nla, eff: e.target.value })} />
              <input style={{ ...inp, width: 150 }} placeholder="Average unit size" inputMode="decimal" value={nla.avg} onChange={e => setNla({ ...nla, avg: e.target.value })} />
            </div>
            <div style={{ fontSize: 13, marginTop: 8 }}>{nlaOut ? <>Net lettable area <b>{Math.round(nlaOut.netFt2).toLocaleString('en-GB')} sq ft</b> ({Math.round(nlaOut.netM2).toLocaleString('en-GB')} m²) from {Math.round(nlaOut.grossM2).toLocaleString('en-GB')} m² gross{nlaOut.units !== null && <>, room for about <b>{nlaOut.units}</b> units</>}.</> : <span style={{ color: T.muted }}>Enter the gross floor area per floor and the number of floors.</span>}</div>
            <div style={{ fontSize: 12, color: T.muted, marginTop: 6 }}>Efficiency is the share of gross area you can let (corridors, stairs, plant and walls take the rest). It is your assumption, so check it with an architect. Net area = gross area per floor × floors × efficiency.</div>
          </Card>
          <Card title={`Not on the map yet (${unplaced.length})`}>{unplaced.length === 0 ? <div style={{ fontSize: 13, color: T.muted }}>Every record has a point.</div> : unplaced.map(r => <div key={r.id} style={{ display: 'flex', gap: 8, padding: '5px 0', borderTop: `1px solid ${T.line}`, fontSize: 13, alignItems: 'center' }}><b style={{ flex: 1 }}>{r.title}</b><span style={{ color: T.muted }}>{r.parish}</span><button style={small} onClick={() => setPlacing(r.id)}>Place on map</button></div>)}</Card></>}

        {tab === 'Market Analytics' && <Card title="By parish, from advertised prices only" right={<span style={{ fontSize: 12, color: T.muted }}>Asking prices, not registered sale prices</span>}>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}><thead><tr>{['Parish', 'Records with a price', 'Median asking price', 'Median per acre'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{analytics.length === 0 && <tr><td style={td} colSpan={4}>No prices recorded yet.</td></tr>}{analytics.map(a => <tr key={a.parish}><td style={td}>{a.parish}</td><td style={td}>{a.n}{a.n < 3 && <span style={{ color: T.muted }}> (too few to rely on)</span>}</td><td style={td}>{a.med ? money(a.med) : '–'}</td><td style={td}>{a.perAcre ? money(a.perAcre) : '–'}</td></tr>)}</tbody></table></div></Card>}

        {tab === 'Market Monitoring' && <Card title={`Source directory (${(d?.sources ?? []).length})`}>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}><thead><tr>{['Source', 'Owner', 'Access', 'Reliability', 'Paid', 'Notes'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>{(d?.sources ?? []).map((s: any) => <tr key={s.id}><td style={td}><b>{s.name}</b>{s.url && <> <a href={s.url} target="_blank" rel="noreferrer" style={{ color: T.blue }}>open</a></>}</td><td style={td}>{s.owner}</td><td style={td}>{s.access_method}</td><td style={td}>{s.reliability}</td><td style={td}>{s.requires_paid ? <span style={{ color: T.red, fontWeight: 600 }}>Paid: person needed</span> : 'No'}</td><td style={td}>{s.notes}</td></tr>)}</tbody></table></div>
          <div style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>No web addresses are pre-filled, so none are guessed. Add the real link to a source when you have it. Paid sources are flagged for a person; the agents never use them.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}><input style={inp} placeholder="New source name" value={src.name} onChange={e => setSrc({ ...src, name: e.target.value })} /><input style={inp} placeholder="Link" value={src.url} onChange={e => setSrc({ ...src, url: e.target.value })} /><input style={inp} placeholder="Owner" value={src.owner} onChange={e => setSrc({ ...src, owner: e.target.value })} /><button style={{ ...btn(), background: NAVY }} onClick={async () => { await run({ action: 'source', data: src }, 'Source added'); setSrc({ name: '', url: '', owner: '' }) }}>Add source</button></div></Card>}

        {tab === 'Saved' && <Card title="Saved by you">{recs.filter(r => (r.saved_by ?? []).includes(d?.me?.uid)).map(r => <div key={r.id} style={{ display: 'flex', gap: 10, padding: '6px 0', borderTop: `1px solid ${T.line}`, fontSize: 13, alignItems: 'center' }}><b style={{ flex: 1 }}>{r.title}</b><span style={{ color: T.muted }}>{r.kind}</span><Pill s={r.verification} /><button style={small} onClick={() => run({ action: 'saved', id: r.id }, 'Removed from Saved')}>Unsave</button></div>)}{!recs.some(r => (r.saved_by ?? []).includes(d?.me?.uid)) && <div style={{ fontSize: 13, color: T.muted }}>Nothing saved. Press Save on a record in any register.</div>}</Card>}

        {tab === 'Research Documents' && <>
          <Card title="Attach a reference or note to a record"><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select style={inp} value={doc.record_id} onChange={e => setDoc({ ...doc, record_id: e.target.value })}><option value="">Record</option>{recs.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select>
            <input style={inp} placeholder="Title, e.g. NLA document reference" value={doc.title} onChange={e => setDoc({ ...doc, title: e.target.value })} /><input style={inp} placeholder="Link or reference" value={doc.url} onChange={e => setDoc({ ...doc, url: e.target.value })} />
            <button style={{ ...btn(), background: NAVY }} onClick={async () => { await run({ action: 'doc', data: doc }, 'Saved'); setDoc({ record_id: '', title: '', url: '' }) }}>Save</button></div></Card>
          <Card title="Documents and weekly reports">{(d?.documents ?? []).length === 0 && <div style={{ fontSize: 13, color: T.muted }}>Nothing yet. An admin can run the Reporting Agent for a weekly report.</div>}
            {(d?.documents ?? []).map((x: any) => <div key={x.id} style={{ padding: '7px 0', borderTop: `1px solid ${T.line}`, fontSize: 13 }}><b>{x.title}</b> <span style={{ color: T.muted }}>{x.kind} · {x.created_at?.slice(0, 10)} · {recs.find(r => r.id === x.record_id)?.title}</span>{x.url && (/^https?:/.test(x.url) ? <> <a href={x.url} target="_blank" rel="noreferrer" style={{ color: T.blue }}>open</a></> : <span style={{ color: T.muted }}> {x.url}</span>)}{x.body && <div style={{ whiteSpace: 'pre-wrap', color: '#344054', marginTop: 4 }}>{x.body}</div>}</div>)}</Card></>}

        {tab === 'AI Research Agents' && <>
          <Card title="The eight agents" right={<span style={{ fontSize: 12, color: T.muted }}>{admin ? 'Finds are Unverified until you check them' : 'Only an admin can run the agents'}</span>}>
            {admin && <input style={{ ...inp, width: '100%', marginBottom: 8 }} placeholder="Optional focus for the search agents, e.g. St Catherine or 50+ units" value={focus} onChange={e => setFocus(e.target.value)} />}
            {AGENT_LIST.map(([k, n, does, mode]) => <div key={k} style={{ display: 'flex', gap: 10, padding: '8px 0', borderTop: `1px solid ${T.line}`, alignItems: 'center', flexWrap: 'wrap' }}><div style={{ flex: 1, minWidth: 220 }}><b style={{ fontSize: 13.5 }}>{n}</b><div style={{ fontSize: 12.5, color: T.muted }}>{does}</div></div>
              {mode !== 'live' && admin && <button style={{ ...btn(), background: NAVY }} disabled={busy} onClick={() => run({ action: 'agent', agent: k, focus }, r => k === 'checks' ? `${r.added} new alerts` : k === 'report' ? 'Weekly report saved in Research Documents' : `Found ${r.found}, added ${r.added} as Unverified`)}>{busy ? 'Working…' : 'Run'}</button>}
              {mode === 'live' && <span style={{ fontSize: 12, color: T.muted }}>Live</span>}</div>)}
            {(d?.runs ?? []).slice(0, 5).map((r: any, i: number) => <div key={i} style={{ fontSize: 12, color: T.muted, paddingTop: 4 }}>{r.started_at?.slice(0, 10)} · {r.agent} · {r.status === 'failed' ? `failed: ${r.error}` : r.summary}</div>)}</Card>
          <Card title="Audit trail"><div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}><thead><tr>{['When', 'Record', 'Change', 'By'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
            {[...(d?.audit?.status ?? []).map((a: any) => ({ at: a.created_at, rec: a.record_id, text: `${a.from_status ?? 'new'} to ${a.to_status}${a.note ? `: ${a.note}` : ''}`, by: a.by_who })), ...(d?.audit?.data ?? []).map((a: any) => ({ at: a.created_at, rec: a.record_id, text: `${a.field}: ${a.old_value ?? '–'} to ${a.new_value ?? '–'}`, by: a.created_by }))].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 60).map((a, i) => <tr key={i}><td style={td}>{String(a.at).slice(0, 16).replace('T', ' ')}</td><td style={td}>{recs.find(r => r.id === a.rec)?.title ?? '–'}</td><td style={td}>{a.text}</td><td style={td}>{a.by}</td></tr>)}</tbody></table></div></Card></>}
      </div>
    </div>
  )
}
