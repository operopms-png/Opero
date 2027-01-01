'use client'
// NOVOURQ Internal → Competitor Intelligence. Dark dashboard: Overview, Competitors, Mentions, Alerts, Reports.
// Every number is counted from saved, sourced findings (nothing made up). Refreshes itself every 60 seconds.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ownerFetch } from '../../../../lib/platform-fetch'

type Comp = { id: string; name: string; website: string | null; category: string | null; status: string; last_researched_at: string | null; archived: boolean }
type Find = { segment?: string | null; id: string; competitor_id: string | null; category: string; title: string; summary: string | null; source_url: string; source_date: string | null; sentiment: string; confidence: string; severity: string; verified: boolean; created_at: string }
// Light blue portal look (same as the rest of the portal). Accent colours are darker so they read on white.
const K = { bg: 'transparent', panel: '#FFFFFF', line: '#D3E2F4', ink: '#1B2A44', mute: '#5F7391', green: '#0E9F6E', orange: '#E07B00', grey: '#7A8699', red: '#D6333F', blue: '#2F6FD0', navy: '#1F4E8C' }
const SERIES = [K.green, K.blue, K.orange, K.grey]
const panel: React.CSSProperties = { background: K.panel, border: '1px solid ' + K.line, borderRadius: 12, padding: '14px 14px', minWidth: 0, boxShadow: '0 1px 2px rgba(31,78,140,.06)' }
const ttl: React.CSSProperties = { fontSize: 12, fontWeight: 700, letterSpacing: '.06em', color: K.ink, textTransform: 'uppercase', margin: 0 }
const DAY = 864e5
const SEGMENTS = ['Property management companies', 'Developers and build-to-rent operators', 'Corporate accommodation providers', 'AI property-management software', 'Cybersecurity', 'E-commerce']
const when = (f: Find) => new Date(f.source_date ? f.source_date + 'T12:00:00' : f.created_at).getTime()
const ago = (iso: string) => { const s = (Date.now() - new Date(iso).getTime()) / 1000; return s < 3600 ? Math.max(1, Math.floor(s / 60)) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' d ago' }
const TABS = [['overview', 'Overview'], ['competitors', 'Competitors'], ['mentions', 'Mentions'], ['alerts', 'Alerts'], ['reports', 'Reports']] as const

function Area({ a, b, labels, la, lb }: { a: number[]; b: number[]; labels: string[]; la: string; lb: string }) {
  const W = 620, H = 240, P = 44, max = Math.max(1, ...a, ...b), n = a.length
  const x = (i: number) => P + (i * (W - P * 1.5)) / Math.max(1, n - 1), y = (v: number) => H - P - (v / max) * (H - P * 1.6)
  const path = (s: number[]) => s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = (s: number[]) => `${path(s)} L${x(n - 1)},${H - P} L${x(0)},${H - P} Z`
  return (
    <div><div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, margin: '8px 0 2px' }}><span><span style={{ color: K.green }}>●</span> {la}</span><span><span style={{ color: K.orange }}>●</span> {lb}</span></div>
    <svg viewBox={`0 0 ${W} ${H + 16}`} style={{ width: '100%', height: 'auto' }}>
      <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={K.green} stopOpacity=".35" /><stop offset="1" stopColor={K.green} stopOpacity="0" /></linearGradient><linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={K.orange} stopOpacity=".3" /><stop offset="1" stopColor={K.orange} stopOpacity="0" /></linearGradient></defs>
      {[0, 0.25, 0.5, 0.75, 1].map(t => <g key={t}><line x1={P} x2={W - P / 2} y1={y(max * t)} y2={y(max * t)} stroke={K.line} /><text x={4} y={y(max * t) + 4} fill={K.mute} fontSize="17">{Math.round(max * t)}</text></g>)}
      <path d={area(b)} fill="url(#gb)" /><path d={path(b)} fill="none" stroke={K.orange} strokeWidth="2" />
      <path d={area(a)} fill="url(#ga)" /><path d={path(a)} fill="none" stroke={K.green} strokeWidth="2.4" />
      {labels.map((l, i) => i % 3 === 0 ? <text key={i} x={x(i)} y={H + 8} fill={K.mute} fontSize="17" textAnchor="middle">{l}</text> : null)}
    </svg></div>
  )
}
function Lines({ series, labels }: { series: { name: string; color: string; v: number[] }[]; labels: string[] }) {
  const W = 420, H = 190, P = 26, max = Math.max(1, ...series.flatMap(s => s.v)), n = labels.length
  const x = (i: number) => P + (i * (W - P * 1.5)) / Math.max(1, n - 1), y = (v: number) => H - P - (v / max) * (H - P * 1.6)
  return (
    <svg viewBox={`0 0 ${W} ${H + 16}`} style={{ width: '100%', height: 'auto' }}>
      {[0, 0.5, 1].map(t => <line key={t} x1={P} x2={W - P / 2} y1={y(max * t)} y2={y(max * t)} stroke={K.line} />)}
      {series.map(s => <path key={s.name} d={s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2.2" />)}
      {labels.map((l, i) => i % 3 === 0 ? <text key={i} x={x(i)} y={H + 8} fill={K.mute} fontSize="13" textAnchor="middle">{l}</text> : null)}
    </svg>
  )
}
const Badge = ({ c, children }: { c: string; children: React.ReactNode }) => <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, border: '1px solid ' + c, color: c, whiteSpace: 'nowrap' }}>{children}</span>
const sevC = (s: string) => s === 'critical' ? K.red : s === 'high' ? K.orange : K.mute

export default function CompetitorIntelligence() {
  const [tab, setTab] = useState<string>('overview')
  const [d, setD] = useState<{ competitors: Comp[]; findings: Find[] } | null>(null)
  const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [days, setDays] = useState(90); const [fcat, setFcat] = useState('all'); const [fcomp, setFcomp] = useState('all')
  const [nf, setNf] = useState({ name: '', website: '', category: '' }); const [report, setReport] = useState('')
  const load = useCallback(async () => { const r = await ownerFetch('/api/platform/competitors'); if (r.ok) { setD(r.data); setErr('') } else setErr(r.data?.error || 'Could not load.') }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const post = async (body: any) => { const r = await ownerFetch('/api/platform/competitors', { method: 'POST', body: JSON.stringify(body) }); return r }
  const run = async (targets: { id: string; name: string }[]) => {
    setBusy(true); setMsg(''); const out: string[] = []
    for (const t of targets) { setMsg(`Researching ${t.name} (${out.length + 1} of ${targets.length})...`); const r = await post({ kind: 'research', target: t.id }); out.push(r.ok ? r.data.text : `${t.name}: ${r.data?.error || 'failed'}`); if (!r.ok && /credit/i.test(r.data?.error || '')) break; await load() }
    setBusy(false); setMsg(out.join(' ')); load()
  }

  const live = useMemo(() => (d?.competitors ?? []).filter(c => !c.archived), [d])
  const nameOf = (id: string | null) => d?.competitors.find(c => c.id === id)?.name ?? 'Market'
  const F = useMemo(() => (d?.findings ?? []).filter(f => Date.now() - when(f) <= days * DAY), [d, days])
  const weeks = Math.max(6, Math.min(13, Math.ceil(days / 7)))
  const buckets = useMemo(() => Array.from({ length: weeks }, (_, i) => Date.now() - (weeks - 1 - i) * 7 * DAY), [weeks])
  const bin = (fs: Find[]) => buckets.map(t => fs.filter(f => when(f) <= t && when(f) > t - 7 * DAY).length)
  const lbl = buckets.map(t => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }))
  const byComp = useMemo(() => { const m = new Map<string, number>(); for (const f of F) if (f.competitor_id) m.set(f.competitor_id, (m.get(f.competitor_id) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]) }, [F])
  const totalC = byComp.reduce((s, x) => s + x[1], 0)
  const cats = useMemo(() => { const m = new Map<string, number>(); for (const f of F) m.set(f.category, (m.get(f.category) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6) }, [F])
  const alerts = (d?.findings ?? []).filter(f => f.severity !== 'info' && Date.now() - new Date(f.created_at).getTime() < 30 * DAY)
  const crit = alerts.filter(f => f.severity === 'critical')
  const opps = (d?.findings ?? []).filter(f => f.category === 'Opportunity')
  const verifiedPct = F.length ? Math.round((F.filter(f => f.verified).length / F.length) * 100) : 0
  const lastRun = live.map(c => c.last_researched_at).filter(Boolean).sort().slice(-1)[0] as string | undefined

  if (!d) return <div style={{ padding: 24, color: K.mute, fontSize: 14 }}>{err || 'Loading...'}</div>
  const Stat = ({ v, l, c }: { v: React.ReactNode; l: string; c?: string }) => <div style={{ ...panel, padding: '14px 16px' }}><div style={{ fontSize: 30, fontWeight: 700, color: c || K.ink, lineHeight: 1.1 }}>{v}</div><div style={{ fontSize: 12, color: K.mute, marginTop: 4 }}>{l}</div></div>
  const Item = ({ f }: { f: Find }) => (
    <div style={{ padding: '10px 0', borderBottom: '1px solid ' + K.line, fontSize: 13 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
        <b style={{ color: K.ink }}>{nameOf(f.competitor_id)}</b><Badge c={K.blue}>{f.category}</Badge>{f.severity !== 'info' && <Badge c={sevC(f.severity)}>{f.severity}</Badge>}
        <Badge c={f.verified ? K.green : K.mute}>{f.verified ? 'Verified' : 'Unverified'}</Badge><Badge c={K.mute}>{f.confidence} confidence</Badge>
      </div>
      <div style={{ color: K.ink }}>{f.title}</div>
      {f.summary && <div style={{ color: K.mute, marginTop: 2 }}>{f.summary}</div>}
      <div style={{ marginTop: 4, display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12 }}>
        <a href={f.source_url} target="_blank" rel="noreferrer" style={{ color: K.green }}>Source</a><span style={{ color: K.mute }}>{f.source_date ? new Date(f.source_date).toLocaleDateString('en-GB') : 'no date'}</span>
        <button onClick={async () => { await post({ kind: 'verify', id: f.id, verified: !f.verified }); load() }} style={{ background: 'none', border: 'none', color: K.mute, cursor: 'pointer', padding: 0 }}>{f.verified ? 'Mark unverified' : 'Mark verified'}</button>
        <button onClick={async () => { await post({ kind: 'dismiss', id: f.id }); load() }} style={{ background: 'none', border: 'none', color: K.mute, cursor: 'pointer', padding: 0 }}>Dismiss</button>
      </div>
    </div>
  )
  const sel: React.CSSProperties = { background: K.panel, color: K.ink, border: '1px solid ' + K.line, borderRadius: 8, padding: '10px 12px', fontSize: 14, minHeight: 42 }
  const inp: React.CSSProperties = { ...sel, width: '100%', boxSizing: 'border-box' }
  const btn = (primary?: boolean): React.CSSProperties => ({ background: primary ? K.navy : '#fff', color: primary ? '#fff' : K.ink, border: '1px solid ' + (primary ? K.navy : K.line), borderRadius: 8, padding: '10px 16px', fontSize: 14, fontWeight: 600, minHeight: 42, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 })

  return (
    <div style={{ color: K.ink, fontFamily: 'Figtree, Inter, Arial, sans-serif', width: '100%', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22, padding: '0 16px', borderBottom: '1px solid ' + K.line, overflowX: 'auto', flexWrap: 'nowrap', background: '#fff', WebkitOverflowScrolling: 'touch' }}>
        {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} style={{ background: 'none', border: 'none', borderBottom: '2px solid ' + (tab === k ? K.navy : 'transparent'), color: tab === k ? K.navy : K.mute, fontWeight: tab === k ? 700 : 500, padding: '14px 2px', cursor: 'pointer', fontSize: 14, whiteSpace: 'nowrap' }}>{l}{k === 'alerts' && crit.length ? ` (${crit.length})` : ''}</button>)}
      </div>
      <div style={{ padding: '16px 14px 32px' }}>
        {err && <div style={{ color: K.red, fontSize: 13, marginBottom: 10 }}>{err}</div>}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 19, lineHeight: 1.25 }}>{tab === 'overview' ? 'Competitors and market over time' : TABS.find(t => t[0] === tab)![1]}</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={days} onChange={e => setDays(Number(e.target.value))} style={sel}>{[30, 90, 120].map(n => <option key={n} value={n}>{n} days</option>)}</select>
            <button disabled={busy} onClick={() => run([...live.map(c => ({ id: c.id, name: c.name })), { id: 'market', name: 'the market' }, ...SEGMENTS.map(x => ({ id: 'segment:' + x, name: x }))])} style={btn(true)}>{busy ? 'Researching...' : 'Research all'}</button>
          </div>
        </div>
        {msg && <div style={{ fontSize: 13, color: K.mute, marginBottom: 12 }}>{msg}</div>}

        {tab === 'overview' && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12, marginBottom: 14 }}>
            <Stat v={live.length} l="Competitors tracked" /><Stat v={crit.length} l="Critical alerts" c={crit.length ? K.red : undefined} /><Stat v={opps.length} l="Market opportunities" c={K.green} /><Stat v={<span style={{ color: K.green }}>{live.some(c => c.last_researched_at) ? 'Live' : 'Ready'}</span>} l={lastRun ? 'Last research ' + ago(lastRun) : 'Press Research all'} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,340px),1fr))', gap: 14 }}>
            <div style={panel}>
              <p style={ttl}>Competitor share of voice</p><div style={{ fontSize: 12, color: K.mute, marginBottom: 12 }}>Last {days} days, by findings</div>
              {byComp.length === 0 ? <div style={{ color: K.mute, fontSize: 13 }}>No findings yet. Press Research all.</div> : <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 150 }}>
                {byComp.slice(0, 4).map(([id, n], i) => <div key={id} style={{ flex: 1, textAlign: 'center' }}><div style={{ fontSize: 12, marginBottom: 4 }}>{Math.round((n / totalC) * 100)}%</div><div style={{ height: Math.max(8, (n / byComp[0][1]) * 110), background: SERIES[i], borderRadius: 6 }} /><div style={{ fontSize: 11, color: K.mute, marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nameOf(id)}</div></div>)}
                {byComp.length > 4 && <div style={{ flex: 1, textAlign: 'center' }}><div style={{ fontSize: 12, marginBottom: 4 }}>{Math.round((byComp.slice(4).reduce((s, x) => s + x[1], 0) / totalC) * 100)}%</div><div style={{ height: 30, background: K.grey, borderRadius: 6 }} /><div style={{ fontSize: 11, color: K.mute, marginTop: 6 }}>Others</div></div>}
              </div>}
            </div>
            <div style={{ ...panel, gridColumn: '1 / -1' }}>
              <p style={ttl}>Market detection trends</p>
              <Area a={bin(F.filter(f => !f.competitor_id))} b={bin(F.filter(f => f.competitor_id))} labels={lbl} la="Market and opportunities" lb="Competitor findings" />
            </div>
            <div style={panel}>
              <p style={ttl}>Live intelligence feed</p><div style={{ fontSize: 12, color: K.mute, marginBottom: 8 }}>Newest findings</div>
              {(d.findings.slice(0, 6)).map(f => <div key={f.id} style={{ padding: '7px 0', borderBottom: '1px solid ' + K.line, fontSize: 12 }}><span style={{ color: K.mute }}>{ago(f.created_at)}</span> <b>{nameOf(f.competitor_id)}</b><div style={{ color: K.ink }}>{f.title}</div></div>)}
              {!d.findings.length && <div style={{ color: K.mute, fontSize: 13 }}>Nothing yet.</div>}
            </div>
            <div style={{ ...panel, gridColumn: '1 / -1' }}>
              <p style={ttl}>Sentiment over time</p>
              <div style={{ display: 'flex', gap: 14, fontSize: 11, margin: '6px 0' }}><span style={{ color: K.green }}>Positive</span><span style={{ color: K.orange }}>Negative</span><span style={{ color: K.grey }}>Neutral</span></div>
              <Lines labels={lbl} series={[{ name: 'Positive', color: K.green, v: bin(F.filter(f => f.sentiment === 'positive')) }, { name: 'Negative', color: K.orange, v: bin(F.filter(f => f.sentiment === 'negative')) }, { name: 'Neutral', color: K.grey, v: bin(F.filter(f => f.sentiment === 'neutral')) }]} />
            </div>
            <div style={panel}>
              <p style={ttl}>Top competing topics</p><div style={{ fontSize: 12, color: K.mute, marginBottom: 10 }}>Category</div>
              {cats.map(([c, n], i) => <div key={c} style={{ display: 'grid', gridTemplateColumns: '1fr 86px 38px', gap: 8, alignItems: 'center', padding: '5px 0', fontSize: 12 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c}</span><div style={{ height: 6, borderRadius: 3, background: K.line }}><div style={{ height: 6, borderRadius: 3, width: Math.round((n / F.length) * 100) + '%', background: i === 0 ? K.green : i < 3 ? '#27B985' : K.orange }} /></div><span style={{ textAlign: 'right' }}>{Math.round((n / F.length) * 100)}%</span></div>)}
              {!cats.length && <div style={{ color: K.mute, fontSize: 13 }}>No findings yet.</div>}
            </div>
            <div style={panel}>
              <p style={ttl}>Key metrics</p>
              <div style={{ fontSize: 12, color: K.mute, marginTop: 10 }}>Findings in {days} days</div><div style={{ fontSize: 30, fontWeight: 700 }}>{F.length}</div>
              <div style={{ fontSize: 12, color: K.mute, marginTop: 10 }}>Verified by a person</div><div style={{ fontSize: 30, fontWeight: 700, color: K.green }}>{verifiedPct}%</div>
              <div style={{ fontSize: 12, color: K.mute, marginTop: 10 }}>Sources linked</div><div style={{ fontSize: 30, fontWeight: 700 }}>{new Set(F.map(f => f.source_url)).size}</div>
            </div>
          </div>
        </>}

        {tab === 'competitors' && <>
          <div style={{ ...panel, marginBottom: 14 }}>
            <p style={ttl}>Add a competitor</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,180px),1fr))', gap: 8, marginTop: 10 }}>
              <input placeholder="Company name" value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} style={inp} /><input placeholder="Website" value={nf.website} onChange={e => setNf({ ...nf, website: e.target.value })} style={inp} /><input placeholder="What they do" value={nf.category} onChange={e => setNf({ ...nf, category: e.target.value })} style={inp} />
              <button disabled={busy} style={btn(true)} onClick={async () => { const r = await post({ kind: 'add', ...nf }); setMsg(r.ok ? r.data.text : (r.data?.error || 'Failed')); if (r.ok) setNf({ name: '', website: '', category: '' }); load() }}>Add</button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))', gap: 12 }}>
            {d.competitors.map(c => { const fs = d.findings.filter(f => f.competitor_id === c.id); return (
              <div key={c.id} style={{ ...panel, opacity: c.archived ? 0.55 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b style={{ fontSize: 16 }}>{c.name}</b><Badge c={c.archived ? K.mute : K.orange}>{c.archived ? 'Archived' : c.status}</Badge></div>
                <div style={{ color: K.mute, fontSize: 13, margin: '4px 0 8px' }}>{c.category || 'No description'}{c.website && <> · <a href={c.website} target="_blank" rel="noreferrer" style={{ color: K.green }}>Website</a></>}</div>
                <div style={{ fontSize: 13 }}>{fs.length} finding{fs.length === 1 ? '' : 's'}{fs.filter(f => f.severity === 'critical').length ? <span style={{ color: K.red }}> · {fs.filter(f => f.severity === 'critical').length} critical</span> : ''}</div>
                <div style={{ fontSize: 12, color: K.mute, margin: '2px 0 10px' }}>{c.last_researched_at ? 'Researched ' + ago(c.last_researched_at) : 'Not researched yet'}</div>
                <div style={{ display: 'flex', gap: 8 }}><button disabled={busy || c.archived} style={btn()} onClick={() => run([{ id: c.id, name: c.name }])}>Research</button><button style={btn()} onClick={async () => { await post({ kind: 'archive', id: c.id, archived: !c.archived }); load() }}>{c.archived ? 'Restore' : 'Archive'}</button></div>
              </div>) })}
          </div>
          <div style={{ ...panel, marginTop: 14 }}>
            <p style={ttl}>Market segments</p><div style={{ color: K.mute, fontSize: 12, margin: '4px 0 10px' }}>Research a whole part of the market, not just one company. Runs daily with the rest.</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{SEGMENTS.map(x => <button key={x} disabled={busy} style={btn()} onClick={() => run([{ id: 'segment:' + x, name: x }])}>{x} ({d.findings.filter(f => f.segment === x).length})</button>)}</div>
          </div>
          <div style={{ ...panel, marginTop: 14 }}><p style={ttl}>What the AI watches for each competitor</p><div style={{ color: K.mute, fontSize: 13, marginTop: 8, lineHeight: 1.7 }}>Financial health and debt, company registrations and insolvency, property portfolio and expansion, landlord relationships, pricing and occupancy, leadership changes, funding and acquisitions, customer reviews and complaints, technology and AI. Every finding has a source link and date and starts unverified.</div></div>
        </>}

        {tab === 'mentions' && <div style={panel}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <select value={fcomp} onChange={e => setFcomp(e.target.value)} style={sel}><option value="all">All competitors</option><option value="market">Market</option>{SEGMENTS.map(x => <option key={x} value={'segment:' + x}>{x}</option>)}{d.competitors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select value={fcat} onChange={e => setFcat(e.target.value)} style={sel}><option value="all">All topics</option>{[...new Set(d.findings.map(f => f.category))].map(c => <option key={c} value={c}>{c}</option>)}</select>
          </div>
          {F.filter(f => (fcomp === 'all' || (fcomp === 'market' ? !f.competitor_id : fcomp.startsWith('segment:') ? f.segment === fcomp.slice(8) : f.competitor_id === fcomp)) && (fcat === 'all' || f.category === fcat)).map(f => <Item key={f.id} f={f} />)}
          {!F.length && <div style={{ color: K.mute, fontSize: 13 }}>No findings yet. Press Research all.</div>}
        </div>}

        {tab === 'alerts' && <div style={panel}>
          {alerts.length === 0 ? <div style={{ color: K.mute, fontSize: 13 }}>No alerts in the last 30 days.</div> : alerts.sort((a, b) => (a.severity === 'critical' ? 0 : 1) - (b.severity === 'critical' ? 0 : 1)).map(f => <Item key={f.id} f={f} />)}
        </div>}

        {tab === 'reports' && <div style={panel}>
          <button disabled={busy} style={btn(true)} onClick={async () => { setBusy(true); setReport(''); const r = await post({ kind: 'report' }); setBusy(false); setReport(r.ok ? r.data.text : (r.data?.error || 'Failed')) }}>{busy ? 'Writing...' : 'Write management report'}</button>
          <div style={{ fontSize: 12, color: K.mute, margin: '8px 0' }}>Written only from the saved, sourced findings of the last 30 days.</div>
          {report && <><div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, borderTop: '1px solid ' + K.line, paddingTop: 12 }}>{report}</div><button style={{ ...btn(), marginTop: 10 }} onClick={() => navigator.clipboard?.writeText(report).catch(() => {})}>Copy</button></>}
        </div>}
      </div>
    </div>
  )
}
