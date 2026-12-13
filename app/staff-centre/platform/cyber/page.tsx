'use client'
// Platform Owner → Cyber Center: NOVOURQ CYBER's live threat monitor in a white theme.
// Globe of recent attacks, four headline numbers, network traffic, log storage, where threats come from,
// the security events log, and the register of signed scopes (nothing is tested without one).
// Owner login only. Events come from monitoring tools via /api/cyber/ingest, the AI agents, or by hand.
// Preview example fills the page with made-up figures in the browser only; nothing is saved.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { C, CrmPage, CrmHeader, Body, Loading, Empty } from '../../../../components/crm/Page'
import { ownerFetch } from '../../../../lib/platform-fetch'
import { Globe, DotMap, CYBER as K } from '../../../../components/cyber/Globe'
import { Business } from '../../../../components/cyber/Business'
import { Engagements } from '../../../../components/cyber/Engagements'
import { Programme } from '../../../../components/cyber/Programme'
import { Properties } from '../../../../components/cyber/Properties'
import { exampleItems, type RegItem } from '../../../../lib/cyber-programme'
import { KIND_LABEL, countryPoint, exampleDash, type CyberDash, type CyberEvent, type CyberFinding } from '../../../../lib/cyber-geo'

const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const num = (n: number) => n.toLocaleString('en-GB')
const ago = (iso: string) => { const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd' }
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + K.line, borderRadius: 12, boxShadow: '0 1px 2px rgba(31,58,95,0.04), 0 6px 18px rgba(31,58,95,0.05)' }
const cap: React.CSSProperties = { fontFamily: MONO, fontSize: 12.5, color: K.ink, fontWeight: 500 }

const PATHS: Record<string, string> = {
  warn: 'M12 3 2.5 20h19L12 3Zm0 6v5m0 3v.01',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  bug: 'M9 7a3 3 0 0 1 6 0v1H9V7Zm-3 4h12v3a6 6 0 0 1-12 0v-3Zm-3 1h3m12 0h3M4 18l3-2m13 2-3-2M4 6l3 2m13-2-3 2',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
}
const Ic = ({ n, c = K.muted, s = 16 }: { n: string; c?: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[n]} /></svg>

const sevColor = (e: CyberEvent) => e.status === 'open' ? (e.severity === 'critical' || e.severity === 'high' ? K.red : K.amber) : e.status === 'blocked' ? K.red : e.status === 'resolved' ? K.green : K.faint
const pill = (st: string): React.CSSProperties => {
  const m: Record<string, [string, string]> = { resolved: ['#E6F6EE', K.green], blocked: ['#FDECEE', K.red], open: ['#FFF3E3', K.amber], ignored: ['#EEF2F7', K.muted] }
  const [bg, fg] = m[st] ?? m.ignored
  return { fontFamily: MONO, fontSize: 11.5, padding: '2px 10px', borderRadius: 999, background: bg, color: fg, border: '1px solid ' + fg + '33', textTransform: 'capitalize', whiteSpace: 'nowrap', cursor: st === 'open' ? 'pointer' : 'default' }
}
const input: React.CSSProperties = { padding: '8px 10px', borderRadius: 8, border: '1px solid ' + K.line, fontFamily: 'inherit', fontSize: 13, background: '#fff', color: K.ink, boxSizing: 'border-box', width: '100%' }
const sel: React.CSSProperties = { padding: '7px 10px', borderRadius: 8, border: '1px solid ' + K.line, fontFamily: MONO, fontSize: 12.5, background: '#fff', color: K.ink }


const scoreColor = (s: number | null) => s === null ? K.faint : s >= 90 ? K.green : s >= 70 ? K.amber : K.red
const sevPill = (s: string): React.CSSProperties => { const m: Record<string, [string, string]> = { critical: ['#FDECEE', K.red], high: ['#FDECEE', K.red], medium: ['#FFF3E3', K.amber], low: ['#EEF2F7', K.muted] }; const [bg, fg] = m[s] ?? m.low; return { fontFamily: MONO, fontSize: 11, padding: '2px 9px', borderRadius: 999, background: bg, color: fg, border: '1px solid ' + fg + '33', textTransform: 'capitalize', whiteSpace: 'nowrap' } }
function Ring({ score }: { score: number | null }) {
  const r = 26, c = 2 * Math.PI * r, v = score ?? 0
  return <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`Security score ${score ?? 'not scanned yet'}`}><circle cx="34" cy="34" r={r} fill="none" stroke="#E9EFF7" strokeWidth="6" /><circle cx="34" cy="34" r={r} fill="none" stroke={scoreColor(score)} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 34 34)" /><text x="34" y="39" textAnchor="middle" fontFamily={MONO} fontSize="16" fill={K.ink}>{score ?? '–'}</text></svg>
}

function Tile({ icon, label, value, cur, prev, goodWhenUp, since }: { icon: string; label: string; value: number; cur: number; prev: number; goodWhenUp?: boolean; since: string }) {
  const pct = prev ? Math.round(((cur - prev) / prev) * 100) : null
  const up = pct !== null && pct > 0, good = pct === null ? true : goodWhenUp ? up : !up
  return (
    <div style={{ ...card, padding: '14px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 26, height: 26, borderRadius: 7, background: '#EEF4FC', display: 'grid', placeItems: 'center' }}><Ic n={icon} c={K.accent} s={14} /></span>
        <span style={{ ...cap, fontSize: 12 }}>{label}</span>
      </div>
      <div style={{ fontFamily: MONO, fontSize: 30, fontWeight: 500, color: K.ink, margin: '14px 0 6px', letterSpacing: '-0.02em' }}>{num(value)}</div>
      <div style={{ fontFamily: MONO, fontSize: 11.5, color: pct === null ? K.faint : good ? K.green : K.red }}>
        {pct === null ? 'no earlier data' : `${up ? '↗' : pct < 0 ? '↘' : '→'} ${Math.abs(pct)}% vs ${since}`}
      </div>
    </div>
  )
}

function Traffic({ pts: readings, hours, setHours }: { pts: CyberDash['traffic']; hours: number; setHours: (h: number) => void }) {
  const [hi, setHi] = useState<number | null>(null)
  const real = readings.length >= 2
  // With no readings yet, draw the graph on a flat zero line so it is always there; it only rises when real traffic is sent in.
  const pts = useMemo(() => real ? readings : [0, 1, 2, 3, 4].map(i => ({ t: new Date(Date.now() - hours * 3600000 * (1 - i / 4)).toISOString(), inbound: 0, outbound: 0 })), [readings, real, hours])
  const W = 560, H = 190, L = 34, B = 24, T = 12, R = 10
  const max = Math.max(0.5, ...pts.flatMap(p => [p.inbound, p.outbound])) * 1.15
  const X = (i: number) => L + (pts.length < 2 ? 0 : (i / (pts.length - 1)) * (W - L - R)), Y = (v: number) => T + (1 - v / max) * (H - T - B)
  const refs = useRef<Record<string, SVGPathElement | null>>({})
  // Radio-wave motion: the real readings are the carrier; small travelling ripples and two fading echoes ride on top of each line.
  useEffect(() => {
    if (pts.length < 2) return
    let raf = 0
    const N = 150
    const val = (k: 'inbound' | 'outbound', u: number) => { const f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), m = (1 - Math.cos((f - i) * Math.PI)) / 2; return pts[i][k] * (1 - m) + pts[i + 1][k] * m }
    const build = (k: 'inbound' | 'outbound', amp: number, ph: number, tm: number) => {
      let d = ''
      for (let s = 0; s <= N; s++) {
        const u = s / N, x = L + u * (W - L - R)
        const wave = amp * Math.sin(u * 40 - tm / 340 + ph) * (0.55 + 0.45 * Math.sin(u * 9 + tm / 1100))
        d += (s ? 'L' : 'M') + x.toFixed(1) + ' ' + (Y(val(k, u)) + wave).toFixed(1) + ' '
      }
      return d
    }
    const set = (id: string, d: string) => refs.current[id]?.setAttribute('d', d)
    const frame = (tm: number) => {
      raf = requestAnimationFrame(frame)
      if (document.hidden) return
      const inb = build('inbound', 3.4, 0, tm)
      set('in', inb); set('area', inb + ` L${X(pts.length - 1)} ${H - B} L${X(0)} ${H - B} Z`)
      set('out', build('outbound', 3.4, 1.6, tm))
      set('in2', build('inbound', 8, 1.1, tm)); set('in3', build('inbound', 14, 2.3, tm))
      set('out2', build('outbound', 8, 2.7, tm)); set('out3', build('outbound', 14, 3.9, tm))
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, max])
  const last = pts.at(-1), cur = hi !== null ? pts[hi] : last
  const tick = (iso: string) => hours > 24 ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return (
    <div style={{ ...card, padding: '14px 16px', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={cap}>Network Traffic</span>
        <div style={{ display: 'flex', border: '1px solid ' + K.line, borderRadius: 7, overflow: 'hidden' }}>
          {[[1, '1h'], [24, '24h'], [168, '7d']].map(([h, l]) => <button key={l as string} onClick={() => setHours(h as number)} style={{ fontFamily: MONO, fontSize: 11.5, padding: '4px 10px', border: 'none', cursor: 'pointer', background: hours === h ? K.accent : '#fff', color: hours === h ? '#fff' : K.muted }}>{l}</button>)}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 22, margin: '10px 0 2px', fontFamily: MONO }}>
        <div><div style={{ fontSize: 11.5, color: K.cyan }}>● Inbound</div><div style={{ fontSize: 19, color: K.ink }}>{real && cur ? cur.inbound.toFixed(2) : '—'} <span style={{ fontSize: 11, color: K.faint }}>Gbps</span></div></div>
        <div><div style={{ fontSize: 11.5, color: K.violet }}>● Outbound</div><div style={{ fontSize: 19, color: K.ink }}>{real && cur ? cur.outbound.toFixed(2) : '—'} <span style={{ fontSize: 11, color: K.faint }}>Gbps</span></div></div>
      </div>
      {(

        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block', marginTop: 4 }}
          onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; setHi(Math.max(0, Math.min(pts.length - 1, Math.round(((x - L) / (W - L - R)) * (pts.length - 1))))) }} onMouseLeave={() => setHi(null)}>
          <defs><linearGradient id="cyIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={K.cyan} stopOpacity="0.22" /><stop offset="1" stopColor={K.cyan} stopOpacity="0" /></linearGradient></defs>
          {[0, 0.25, 0.5, 0.75, 1].map(f => <g key={f}><line x1={L} x2={W - R} y1={Y(max * f)} y2={Y(max * f)} stroke="#EDF2F9" /><text x={L - 6} y={Y(max * f) + 3} fontSize="9.5" textAnchor="end" fill={K.faint} fontFamily={MONO}>{(max * f).toFixed(1)}</text></g>)}
          <path ref={el => { refs.current.area = el }} fill="url(#cyIn)" />
          <path ref={el => { refs.current.in3 = el }} fill="none" stroke={K.cyan} strokeWidth="1" strokeOpacity="0.22" strokeLinejoin="round" />
          <path ref={el => { refs.current.in2 = el }} fill="none" stroke={K.cyan} strokeWidth="1.2" strokeOpacity="0.42" strokeLinejoin="round" />
          <path ref={el => { refs.current.in = el }} fill="none" stroke={K.cyan} strokeWidth="2" strokeLinejoin="round" />
          <path ref={el => { refs.current.out3 = el }} fill="none" stroke={K.violet} strokeWidth="1" strokeOpacity="0.22" strokeLinejoin="round" />
          <path ref={el => { refs.current.out2 = el }} fill="none" stroke={K.violet} strokeWidth="1.2" strokeOpacity="0.42" strokeLinejoin="round" />
          <path ref={el => { refs.current.out = el }} fill="none" stroke={K.violet} strokeWidth="2" strokeLinejoin="round" />
          {[0, 0.25, 0.5, 0.75, 1].map(f => { const i = Math.round(f * (pts.length - 1)); return <text key={f} x={X(i)} y={H - 7} fontSize="9.5" fill={K.faint} fontFamily={MONO} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>{tick(pts[i].t)}</text> })}
          {hi !== null && <g><line x1={X(hi)} x2={X(hi)} y1={T} y2={H - B} stroke={K.faint} strokeDasharray="3 3" /><circle cx={X(hi)} cy={Y(pts[hi].inbound)} r="4" fill="#fff" stroke={K.cyan} strokeWidth="2" /><circle cx={X(hi)} cy={Y(pts[hi].outbound)} r="4" fill="#fff" stroke={K.violet} strokeWidth="2" /></g>}
        </svg>
      )}
      {!real && <div style={{ fontSize: 12, color: K.faint, textAlign: 'center', marginTop: 2 }}>No traffic readings yet, so the line stays flat. It rises when readings arrive from your firewall or monitoring tool (see Connect a source, below).</div>}
    </div>
  )
}

export default function CyberCenterPage() {
  const [days, setDays] = useState(1)
  const [hours, setHours] = useState(24)
  const [client, setClient] = useState('')
  const [d, setD] = useState<CyberDash | null>(null)
  const [err, setErr] = useState('')
  const [demo, setDemo] = useState(false)
  const [pItems, setPItems] = useState<RegItem[]>(() => exampleItems())
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanMsg, setScanMsg] = useState('')
  const example = useMemo(() => exampleDash(), [])

  const load = useCallback(async () => {
    const r = await ownerFetch(`/api/platform/cyber?days=${days}&hours=${hours}&client=${encodeURIComponent(client)}`)
    if (r.ok) { setD(r.data); setErr('') } else setErr(r.data?.error || 'Could not load')
  }, [days, hours, client])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])

  const act = async (body: any) => { setBusy(true); const r = await ownerFetch('/api/platform/cyber', { method: 'POST', body: JSON.stringify(body) }); setBusy(false); if (!r.ok) setErr(r.data?.error || 'Could not save'); await load(); return r.ok }

  const scanNow = async () => { setScanning(true); setScanMsg(''); const r = await ownerFetch('/api/platform/cyber', { method: 'POST', body: JSON.stringify({ action: 'scan' }) }); setScanning(false); setScanMsg(r.ok ? `Scan finished${r.data?.newAlerts ? `: ${r.data.newAlerts} new alert(s) sent to your portal` : ': nothing new found'}.` : (r.data?.error || 'Scan failed')); await load() }

  if (err && !d) return <CrmPage><CrmHeader theme="blue" title="Cyber Center" /><Body><Empty>{err}</Empty></Body></CrmPage>
  if (!d) return <Loading />
  const v = demo ? example : d
  const t = v.totals, p = v.previous
  const since = days === 1 ? 'yesterday' : days === 7 ? 'last week' : 'last month'
  const evs = v.events
  const alert = evs.find(e => e.status === 'open' && (e.severity === 'high' || e.severity === 'critical')) ?? evs.find(e => e.status === 'open') ?? evs[0]
  const second = evs.find(e => e.id !== alert?.id)
  const live = evs.find(e => e.src_lat != null && e.dst_lat != null)
  const maxCount = Math.max(1, ...evs.map(e => e.count))
  const st = v.storage, usedPct = st && st.total ? Math.min(100, Math.round((st.used / st.total) * 100)) : 0
  const topCountries = v.distribution.slice(0, 3)
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  return (
    <CrmPage>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap');
        .cy-grid{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:16px;align-items:start}
        .cy-low{display:grid;grid-template-columns:minmax(0,330px) minmax(0,1fr);gap:16px}
        @media(max-width:1180px){.cy-grid{grid-template-columns:minmax(0,1fr)}}
        @media(max-width:760px){.cy-low{grid-template-columns:minmax(0,1fr)}}`}</style>
      <CrmHeader theme="blue" title="Cyber Center" subtitle="NOVOURQ CYBER's live threat monitor: every threat, every client, one view. Only the platform owner can see this."
        actions={<>
          <select value={client} onChange={e => setClient(e.target.value)} style={sel} aria-label="Client"><option value="">Client: All</option>{v.clients.map(c => <option key={c} value={c}>{c}</option>)}</select>
          <select value={days} onChange={e => setDays(Number(e.target.value))} style={sel} aria-label="Range"><option value={1}>Range: Last 24h</option><option value={7}>Range: Last 7 days</option><option value={30}>Range: Last 30 days</option></select>
          <button onClick={() => setDemo(x => !x)} style={{ ...sel, cursor: 'pointer', background: demo ? K.accent : '#fff', color: demo ? '#fff' : K.ink }}>{demo ? 'Hide example' : 'Preview example'}</button>
        </>} />
      <Body>
        {err && <div style={{ fontSize: 13, color: K.red, marginBottom: 10 }}>{err}</div>}
        {demo && <div style={{ fontSize: 12.5, color: K.muted, marginBottom: 10 }}>Example figures, shown in your browser only. Nothing here is real or saved.</div>}
        {!demo && d.needsMigration && <div style={{ ...card, padding: '12px 16px', marginBottom: 14, fontSize: 13.5, color: K.ink }}>The Cyber Center tables are not set up yet. Run <b>migrations/cyber-center.sql</b> in the Supabase SQL Editor, then reload. Press Preview example to see how it will look.</div>}
        {!demo && !d.needsMigration && !d.hasData && <div style={{ ...card, padding: '12px 16px', marginBottom: 14, fontSize: 13.5, color: K.ink }}>No events yet. Connect a monitoring tool under <b>Connect a source</b> at the bottom of this page, or tell The Holy Trinity to log one. Press Preview example to see it filled in.</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10, marginBottom: 16 }}>
          {(() => {
            const own = v.targets.reduce((a, x) => a + x.findings.length, 0), cli = v.engItems.filter(i => i.kind === 'finding' && i.status === 'open').length
            const work = v.engItems.filter(i => i.kind === 'work' && i.status !== 'done').length
            const intel = v.items.filter(i => i.register === 'intel' && i.status !== 'done').length, pol = v.items.filter(i => i.register === 'policies' && i.status !== 'done').length
            const act2 = v.engagements.filter(e => e.status === 'active'), mrr = act2.filter(e => e.billing === 'monthly').reduce((a, e) => a + (e.fee ?? 0), 0)
            const tiles: { t: string; s: string; n: string; sub: string; href: string }[] = [
              { t: 'Client Portal', s: 'Customer accounts and reports', n: String(act2.length), sub: act2.filter(e => e.report_on).length + ' with a report link · tap to open', href: '#cyber-engagements' },
              { t: 'Security Operations', s: 'Alerts and investigations', n: String(v.totals.open), sub: 'open incidents', href: '#cyber-events' },
              { t: 'Vulnerability Centre', s: 'Findings and remediation', n: String(own + cli), sub: `${own} ours · ${cli} clients`, href: '#cyber-protection' },
              { t: 'Threat Intelligence', s: 'Threat reports and monitoring', n: String(intel), sub: 'open indicators, checked daily', href: '#cyber-programme' },
              { t: 'Project Management', s: 'Testing and consultancy work', n: String(work), sub: 'open work items', href: '#cyber-engagements' },
              { t: 'Finance & Billing', s: 'Contracts and subscriptions', n: mrr ? '£' + mrr.toLocaleString('en-GB') : '£0', sub: 'monthly, drafts in Invoices', href: '#cyber-engagements' },
              { t: 'AI Command Centre', s: 'Automation and analysis', n: 'Open', sub: 'agents and approvals', href: '/staff-centre/ai-command-centre' },
              { t: 'Compliance Centre', s: 'Policies and evidence', n: String(pol), sub: 'open policy items · certificates', href: '/staff-centre/compliance' },
            ]
            return tiles.map(x => (
              <a key={x.t} href={x.href} style={{ ...card, padding: '12px 14px', textDecoration: 'none', display: 'block' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, fontWeight: 500 }}>{x.t}</span><span style={{ fontFamily: MONO, fontSize: 18, color: K.accent }}>{x.n}</span></div>
                <div style={{ fontSize: 12, color: K.muted, marginTop: 3 }}>{x.s}</div>
                <div style={{ fontFamily: MONO, fontSize: 11, color: K.faint, marginTop: 6 }}>{x.sub}</div>
              </a>
            ))
          })()}
        </div>

        <div className="cy-grid">
          <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
            <div style={{ ...card, position: 'relative', overflow: 'hidden', background: 'radial-gradient(120% 90% at 30% 20%, #FFFFFF 0%, #F3F8FE 60%, #E7F0FB 100%)' }}>
              <div style={{ position: 'absolute', top: 20, left: 24, zIndex: 2, pointerEvents: 'none' }}>
                <div style={{ fontFamily: MONO, fontSize: 28, fontWeight: 500, color: K.ink, letterSpacing: '-0.02em' }}>Cyber Threat Monitor</div>
                <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.muted, marginTop: 4 }}>Every threat, every region, one unified view.</div>
              </div>
              <Globe events={evs} height={470} />
              {live && (
                <div style={{ position: 'absolute', left: 20, bottom: 20, zIndex: 2, width: 270, background: 'rgba(255,255,255,0.86)', backdropFilter: 'blur(8px)', border: '1px solid ' + K.line, borderRadius: 10, padding: '12px 14px', boxShadow: '0 6px 18px rgba(31,58,95,0.10)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 12.5, color: K.ink }}><span><span style={{ color: K.red }}>●</span> Live Attack</span><span style={{ color: K.faint }}>{ago(live.occurred_at)}</span></div>
                  <div style={{ fontFamily: MONO, fontSize: 13, color: K.ink, margin: '8px 0 2px' }}>{countryPoint(live.src_country)?.name ?? live.src_country} → {countryPoint(live.dst_country)?.name ?? live.dst_country}</div>
                  <div style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint }}>{KIND_LABEL[live.kind] ?? live.kind}{live.src_ip ? ' · ' + live.src_ip : ''}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                    <div style={{ flex: 1, height: 5, borderRadius: 3, background: '#E3ECF7' }}><div style={{ width: Math.max(6, (live.count / maxCount) * 100) + '%', height: 5, borderRadius: 3, background: K.accent }} /></div>
                    <span style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink }}>{num(live.count)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="cy-low">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignContent: 'start' }}>
                <Tile icon="shield" label="Threats Blocked" value={t.blocked} cur={t.blocked} prev={p.blocked} goodWhenUp since={since} />
                <Tile icon="warn" label="Open Incidents" value={t.open} cur={t.open} prev={p.open} since={since} />
                <Tile icon="target" label="Attacks Detected" value={t.attacks} cur={t.attacks} prev={p.attacks} since={since} />
                <Tile icon="lock" label="Failed Logins" value={t.failedLogins} cur={t.failedLogins} prev={p.failedLogins} since={since} />
              </div>
              <Traffic pts={v.traffic} hours={hours} setHours={setHours} />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
            {alert ? (
              <div style={{ ...card, padding: '14px 16px', borderColor: alert.status === 'open' && (alert.severity === 'high' || alert.severity === 'critical') ? '#F0AEB5' : K.line, background: alert.status === 'open' && (alert.severity === 'high' || alert.severity === 'critical') ? '#FFF6F7' : '#fff', boxShadow: alert.status === 'open' && alert.severity !== 'low' ? '0 0 0 3px rgba(217,63,76,0.07)' : card.boxShadow }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ ...cap, color: sevColor(alert), display: 'flex', alignItems: 'center', gap: 8 }}><Ic n="warn" c={sevColor(alert)} s={15} />{alert.title}</span><span style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint }}>{ago(alert.occurred_at)}</span></div>
                <div style={{ fontFamily: MONO, fontSize: 12, color: K.muted, margin: '8px 0 12px', lineHeight: 1.5 }}>{alert.detail}{alert.client ? ` (${alert.client})` : ''}</div>
                {alert.status === 'open'
                  ? <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button disabled={busy || demo} title={demo ? 'Preview only' : 'Records the decision; your firewall or monitoring tool does the blocking'} onClick={() => act({ action: 'status', id: alert.id, status: 'blocked' })} style={{ fontFamily: MONO, fontSize: 12, padding: '6px 14px', borderRadius: 7, border: '1px solid ' + K.red, background: '#fff', color: K.red, cursor: demo ? 'not-allowed' : 'pointer', opacity: demo ? 0.6 : 1 }}>Block IPs</button>
                    <button disabled={busy || demo} onClick={() => act({ action: 'status', id: alert.id, status: 'ignored' })} style={{ fontFamily: MONO, fontSize: 12, padding: '6px 10px', border: 'none', background: 'none', color: K.muted, cursor: demo ? 'not-allowed' : 'pointer' }}>Ignore</button>
                  </div>
                  : <span style={pill(alert.status)}>{alert.status}</span>}
              </div>
            ) : <div style={{ ...card, padding: '14px 16px', fontFamily: MONO, fontSize: 12.5, color: K.faint }}>No alerts in this window.</div>}

            {second && (
              <div style={{ ...card, padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ ...cap, display: 'flex', alignItems: 'center', gap: 8 }}><Ic n={second.kind === 'malware' ? 'bug' : 'shield'} s={15} />{second.title}</span><span style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint }}>{ago(second.occurred_at)}</span></div>
                <div style={{ fontFamily: MONO, fontSize: 12, color: K.muted, marginTop: 8, lineHeight: 1.5 }}>{second.detail}</div>
              </div>
            )}

            <div style={{ ...card, padding: '14px 16px' }}>
              <div style={cap}>Log Storage</div>
              {st && st.total > 0 ? (<>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 11.5, color: K.muted, margin: '12px 0 6px' }}><span>{usedPct}% used</span><span>{100 - usedPct}% free</span></div>
                <div style={{ display: 'flex', gap: 2, height: 28 }}>{Array.from({ length: 48 }, (_, i) => { const on = (i + 1) / 48 * 100 <= usedPct; const hue = 200 - (i / 48) * 150; return <div key={i} style={{ flex: 1, borderRadius: 1.5, background: on ? `hsl(${hue},62%,58%)` : '#E9EFF7' }} /> })}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 11.5, marginTop: 8 }}><span style={{ color: K.ink }}><b>{st.used.toFixed(2)}</b> of {st.total} TB</span>{st.compression !== null && <span style={{ color: K.green }}>Compression +{st.compression}%</span>}</div>
              </>) : <div style={{ fontSize: 12.5, color: K.faint, marginTop: 10 }}>No storage reading yet.</div>}
            </div>

            <div style={{ ...card, padding: '14px 16px' }}>
              <div style={{ ...cap, marginBottom: 8 }}>Threat Distribution</div>
              {v.distribution.length ? <DotMap points={v.distribution} height={140} /> : <div style={{ fontSize: 12.5, color: K.faint, padding: '24px 0' }}>No attack sources in this window.</div>}
              {topCountries.map(c => <div key={c.country} style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 11.5, color: K.muted, padding: '2px 0' }}><span>{countryPoint(c.country)?.name ?? c.country}</span><span style={{ color: K.ink }}>{num(c.count)}</span></div>)}
            </div>

            <div id="cyber-events" style={{ ...card, padding: '14px 16px' }}>
              <div style={{ ...cap, marginBottom: 8 }}>Security Events Log</div>
              {evs.length === 0 ? <div style={{ fontSize: 12.5, color: K.faint }}>Nothing logged in this window.</div> : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: MONO, fontSize: 11.5 }}>
                  <thead><tr style={{ color: K.faint, textAlign: 'left' }}><th style={{ padding: '4px 0', fontWeight: 400 }}>Time</th><th style={{ fontWeight: 400 }}>Security Event</th><th style={{ fontWeight: 400, textAlign: 'right' }}>Status</th></tr></thead>
                  <tbody>{evs.slice(0, 8).map(e => (
                    <tr key={e.id} style={{ borderTop: '1px solid #EDF2F9' }}>
                      <td style={{ padding: '7px 0', color: K.muted }}>{clock(e.occurred_at)}</td>
                      <td style={{ color: K.ink }}>{KIND_LABEL[e.kind] ?? e.title}</td>
                      <td style={{ textAlign: 'right' }}>{e.status === 'open' && !demo ? <span role="button" title="Click to mark resolved" onClick={() => act({ action: 'status', id: e.id, status: 'resolved' })} style={pill('open')}>open</span> : <span style={pill(e.status)}>{e.status}</span>}</td>
                    </tr>))}</tbody>
                </table>
              )}
            </div>
          </div>
        </div>


        <div id="cyber-protection" style={{ ...card, padding: '16px 18px', marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ ...cap, fontSize: 14 }}>Our own protection</div>
              <div style={{ fontSize: 12.5, color: K.muted, maxWidth: 680, lineHeight: 1.55, marginTop: 3 }}>NOVOURQ CYBER tests itself first. Every hour it scans our website and portal, checks our code libraries for known weaknesses, watches our email domains for forgery and our inbox for scams, then sends a portal alert for anything new. You do not need to do anything; open a finding to learn what it means.</div>
            </div>
            <button onClick={scanNow} disabled={scanning || demo} title={demo ? 'Preview only' : 'Runs the hourly scan now'} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: K.accent, color: '#fff', fontFamily: MONO, fontSize: 12.5, cursor: demo ? 'not-allowed' : 'pointer', opacity: scanning || demo ? 0.6 : 1 }}>{scanning ? 'Scanning…' : 'Scan now'}</button>
          </div>
          {scanMsg && <div style={{ fontSize: 12.5, color: K.muted, marginTop: 8 }}>{scanMsg}</div>}
          {!demo && d.selfNeedsMigration && <div style={{ fontSize: 13, color: K.ink, marginTop: 12 }}>Run <b>migrations/cyber-self-protection.sql</b> in the Supabase SQL Editor to switch the self-scan on.</div>}
          {v.targets.length === 0 && !d.selfNeedsMigration && <div style={{ fontSize: 13, color: K.faint, marginTop: 12 }}>The first scan runs within the hour, or press Scan now.</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12, marginTop: 14 }}>
            {v.targets.map(x => (
              <div key={x.id} style={{ border: '1px solid ' + K.line, borderRadius: 10, padding: '12px 14px', display: 'flex', gap: 14, alignItems: 'center' }}>
                <Ring score={x.score} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: K.ink, fontSize: 14 }}>{x.label}</div>
                  <div style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint, overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.url.replace(/^https?:\/\//, '')}</div>
                  <div style={{ fontFamily: MONO, fontSize: 11.5, color: K.muted, marginTop: 6 }}>{x.last_scan_at ? `Scanned ${ago(x.last_scan_at)} ago` : 'Not scanned yet'}{x.checks ? ` · ${x.passed} of ${x.checks} checks passed` : ''}</div>
                </div>
              </div>
            ))}
          </div>
          {(() => {
            const all: (CyberFinding & { site: string })[] = v.targets.flatMap(x => x.findings.map(f => ({ ...f, site: x.label }))).sort((a, b) => ['critical', 'high', 'medium', 'low'].indexOf(a.severity) - ['critical', 'high', 'medium', 'low'].indexOf(b.severity))
            if (!v.targets.length) return null
            if (!all.length) return <div style={{ fontSize: 13, color: K.green, marginTop: 14 }}>Everything checked is clean right now.</div>
            return (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontFamily: MONO, fontSize: 12, color: K.muted, marginBottom: 6 }}>Findings ({all.length}). Open one to learn about it.</div>
                {all.map(f => (
                  <details key={f.site + f.fp} style={{ borderTop: '1px solid #EDF2F9', padding: '8px 0' }}>
                    <summary style={{ cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', listStyle: 'none' }}>
                      <span style={sevPill(f.severity)}>{f.severity}</span>
                      <span style={{ fontSize: 13.5, color: K.ink, flex: 1, minWidth: 200 }}>{f.title}</span>
                      <span style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint }}>{f.site} · found {ago(f.since)} ago</span>
                    </summary>
                    <div style={{ display: 'grid', gap: 8, padding: '10px 0 4px 4px', fontSize: 13, lineHeight: 1.6, color: K.ink }}>
                      <div style={{ color: K.muted }}>{f.detail}</div>
                      <div><b>What this is.</b> {f.what}</div>
                      <div><b>Why it matters.</b> {f.why}</div>
                      <div><b>How it gets fixed.</b> {f.fix}</div>
                      {f.ai_note && <div style={{ background: '#F4F8FD', border: '1px solid ' + K.line, borderRadius: 8, padding: '8px 12px' }}><b>Our AI analyst says.</b> {f.ai_note}</div>}
                    </div>
                  </details>
                ))}
              </div>
            )
          })()}
          {v.scams.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontFamily: MONO, fontSize: 12, color: K.muted, marginBottom: 6 }}>Scams caught in our inbox</div>
              {v.scams.map(s => (
                <details key={s.id} style={{ borderTop: '1px solid #EDF2F9', padding: '8px 0' }}>
                  <summary style={{ cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', listStyle: 'none' }}><span style={sevPill(s.severity)}>{s.severity}</span><span style={{ fontSize: 13.5, color: K.ink, flex: 1, minWidth: 200 }}>{s.title}</span><span style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint }}>{ago(s.occurred_at)} ago</span></summary>
                  <div style={{ fontSize: 13, lineHeight: 1.6, color: K.ink, padding: '8px 0 4px 4px' }}><div style={{ color: K.muted }}>{s.detail}</div><div style={{ marginTop: 6 }}><b>What to do.</b> Do not click links or open attachments. If it claims to be from someone you know, phone them on a number you already trust. Delete it or mark it as spam.</div></div>
                </details>
              ))}
            </div>
          )}
        </div>

        {!demo && d.programmeNeedsMigration && <div style={{ ...card, padding: '12px 16px', marginTop: 16, fontSize: 13.5, color: K.ink }}>Run <b>migrations/cyber-programme.sql</b> in the Supabase SQL Editor to switch on the Security programme registers. Press Preview example to see how they will look.</div>}
        {(demo || !d.programmeNeedsMigration) && <Programme items={demo ? pItems : v.items} readOnly={busy}
          input={{ items: demo ? pItems : v.items, scanScores: v.targets.map(x => x.score ?? 0), lastScanAt: v.targets[0]?.last_scan_at ?? null, events30d: v.events.length, resolved30d: v.events.filter(e => e.status !== 'open').length, hasScope: v.engagements.length > 0 }}
          onAdd={(register, f) => demo ? setPItems(x => [...x, { id: 'n' + Date.now(), register, title: f.title, status: 'open', rating: f.rating as RegItem['rating'], owner: f.owner || null, due: f.due || null, notes: null }]) : act({ action: 'item_add', register, title: f.title, rating: f.rating, owner: f.owner, due: f.due })}
          onStatus={(id, status) => demo ? setPItems(x => x.map(i => i.id === id ? { ...i, status } : i)) : act({ action: 'item_status', id, status })}
          onDelete={id => demo ? setPItems(x => x.filter(i => i.id !== id)) : act({ action: 'item_delete', id })} />}

        {!demo && <Properties />}

        {!demo && d.commandNeedsMigration && <div style={{ ...card, padding: '12px 16px', marginTop: 16, fontSize: 13.5, color: K.ink }}>Run <b>migrations/cyber-command.sql</b> and then <b>migrations/cyber-client-portal.sql</b> in the Supabase SQL Editor to switch on client fees, findings, work, client reports and client logins. Press Preview example to see how they will look.</div>}
        <Engagements engagements={v.engagements} items={v.engItems} demo={demo} busy={busy} origin={origin} act={act} onChanged={load} />
        <Business engagements={v.engagements} items={demo ? pItems : v.items} demo={demo} busy={busy} act={act} />

        <details style={{ ...card, padding: '14px 18px', marginTop: 16 }}>
          <summary style={{ ...cap, fontSize: 14, cursor: 'pointer' }}>Connect a source</summary>
          <div style={{ fontSize: 13, color: K.muted, lineHeight: 1.7, marginTop: 10 }}>
            Monitoring tools (Wazuh, scripts, your AI agents' scanners) send events here. Add <b>CYBER_INGEST_KEY</b> (any long random string) to Netlify, redeploy, then POST JSON with the header <code>x-cyber-key</code>:
            <pre style={{ background: '#F4F8FD', border: '1px solid ' + K.line, borderRadius: 8, padding: 12, fontFamily: MONO, fontSize: 11.5, overflowX: 'auto', color: K.ink }}>{`POST ${origin}/api/cyber/ingest
x-cyber-key: <your key>

{ "source": "wazuh",
  "events": [{ "kind": "brute_force", "severity": "high", "title": "Brute Force Detected",
               "detail": "214 failed logins on admin-portal from 3 IPs.", "client": "Client name",
               "src_ip": "185.220.x.x", "src_country": "BR", "dst_country": "GB", "count": 214 }],
  "metrics": [{ "bucket": "2026-12-11T22:00:00Z", "inbound_gbps": 4.8, "outbound_gbps": 1.4 }],
  "storage": { "used_tb": 2.04, "total_tb": 3, "compression_pct": 10 } }`}</pre>
            Kinds: brute_force, malware, login_anomaly, port_scan, privilege_abuse, phishing, ddos, failed_login, vulnerability, other. Severity: low, medium, high, critical. Marking an event Blocked here records your decision; the actual blocking is done by your firewall or monitoring tool.
          </div>
        </details>
      </Body>
    </CrmPage>
  )
}
