'use client'
export const dynamic = 'force-dynamic'
// Public Payout Projector: what could you take home each month? Revenue, running costs and payout for up to three properties, compared.
// The owner can leave their details and is emailed the projection; the team gets the lead in Landlord Leads and the CRM.
import { useEffect, useMemo, useState } from 'react'
import { project, fmt, CURRENCIES, PER_GBP, type Inputs } from '@/lib/payout'

const NAVY = '#1B2B6B', INK = '#1f2a44', MUTED = '#667085', LINE = '#E4E9F2'
type P = { name: string; plan: 'flat' | 'percent'; rate: string; occupancy: string; stay: string; cleaningFee: string; platformPct: string; maintenancePct: string; cleaningCost: string; linen: string; toiletries: string; utilities: string }
const blank = (n: number): P => ({ name: `Property ${n}`, plan: 'flat', rate: '', occupancy: '60', stay: '3', cleaningFee: '', platformPct: '', maintenancePct: '', cleaningCost: '', linen: '', toiletries: '', utilities: '' })
const num = (v: string) => Math.max(0, Number(v) || 0)

const box: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 8, overflow: 'hidden', minWidth: 0 }
const head = (t: string, v: string): React.ReactNode => <div style={{ background: NAVY, color: '#fff', display: 'flex', justifyContent: 'space-between', padding: '10px 14px', fontSize: 12.5, fontWeight: 700, letterSpacing: '.06em' }}><span>{t}</span><span>{v}</span></div>
const inp: React.CSSProperties = { width: 96, padding: '7px 8px', border: `1px solid ${LINE}`, borderRadius: 6, fontSize: 14, textAlign: 'right', fontFamily: 'inherit' }

export default function Payout() {
  const [code, setCode] = useState('')
  const [cfg, setCfg] = useState<any>(null); const [bad, setBad] = useState('')
  const [cur, setCur] = useState<string>('USD')
  const [props, setProps] = useState<P[]>([blank(1)]); const [sel, setSel] = useState(0)
  const [f, setF] = useState({ location: '', name: '', email: '', phone: '', consent: false, marketing: false, website: '' })
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState<string | null>(null)
  useEffect(() => { const c = new URLSearchParams(window.location.search).get('code') || ''; setCode(c); fetch('/api/public/payout' + (c ? `?code=${encodeURIComponent(c)}` : '')).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) setBad(d.error || 'This link is not available.'); else setCfg(d) }).catch(() => setBad('Please try again.')) }, [])
  const rate = PER_GBP[cur]
  const inputsFor = (p: P): Inputs => ({ rate: num(p.rate), occupancy: num(p.occupancy), stay: num(p.stay), cleaningFee: num(p.cleaningFee), feeMode: p.plan, feeFlat: (cfg?.fee?.flat_gbp ?? 0) * rate, feePercent: cfg?.fee?.percent ?? 0, platformPct: num(p.platformPct), maintenancePct: num(p.maintenancePct), cleaningCost: num(p.cleaningCost), linen: num(p.linen), toiletries: num(p.toiletries), utilities: num(p.utilities) })
  const results = useMemo(() => props.map(p => project(inputsFor(p))), [props, cur, cfg]) // eslint-disable-line react-hooks/exhaustive-deps
  const p = props[sel] ?? props[0], r = results[sel] ?? results[0]
  const set = (k: keyof P, v: string) => setProps(ps => ps.map((x, i) => i === sel ? { ...x, [k]: v } : x))
  const plans: ('flat' | 'percent')[] = cfg?.fee ? [...(cfg.fee.flat_gbp != null ? ['flat' as const] : []), ...(cfg.fee.percent ? ['percent' as const] : [])] : []
  const best = results.length > 1 ? results.indexOf(results.reduce((a, b) => (b.payout > a.payout ? b : a))) : -1
  const field = (label: string, sub: string, k: keyof P, unit?: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 14px', borderBottom: `1px solid ${LINE}` }}>
      <div style={{ fontSize: 13.5 }}>{label}<div style={{ fontSize: 11, color: MUTED }}>{sub}</div></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}><input style={inp} inputMode="decimal" value={p[k]} onChange={e => set(k, e.target.value)} />{unit && <span style={{ fontSize: 11.5, color: MUTED, width: 34 }}>{unit}</span>}</div>
    </div>)
  const calc = (label: string, v: string) => <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 14px', borderBottom: `1px solid ${LINE}`, fontSize: 13.5 }}><span style={{ color: MUTED }}>{label}</span><b>{v}</b></div>
  const send = async () => {
    setBusy(true); setErr('')
    const res = await fetch('/api/public/payout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, currency: cur, location: f.location, name: f.name, email: f.email, phone: f.phone, consent: f.consent, marketing_opt_in: f.marketing, website: f.website, properties: props }) })
    const d = await res.json().catch(() => ({})); setBusy(false)
    res.ok ? setDone(d.meetUrl || cfg?.meetUrl || '') : setErr(d.error || 'Something went wrong.')
  }
  if (bad) return <div style={{ padding: 32, fontFamily: 'system-ui' }}>{bad}</div>
  if (cfg && cfg.ok === false) return <div style={{ padding: 32, fontFamily: 'system-ui', maxWidth: 520 }}><h2>Payout projector</h2><p>The payout projector is not available yet. Please check back soon.</p></div>
  return (
    <div style={{ background: '#F2F5FB', minHeight: '100vh', fontFamily: "'Figtree', system-ui, sans-serif", color: INK }}>
      <div style={{ background: '#fff', borderBottom: `1px solid ${LINE}`, padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b style={{ letterSpacing: '.28em', color: NAVY }}>{(cfg?.company || 'NOVOURQ').toUpperCase()}</b><span style={{ fontSize: 12, color: MUTED }}>thenovourq.com</span></div>
      <div style={{ maxWidth: 1040, margin: '0 auto', padding: '22px 16px 48px' }}>
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          <div style={{ fontSize: 11, letterSpacing: '.16em', color: NAVY, fontWeight: 700 }}>PAYOUT PROJECTOR</div>
          <h1 style={{ fontSize: 28, margin: '4px 0' }}>What could you take home each month?</h1>
          <p style={{ color: MUTED, fontSize: 13.5, margin: 0 }}>Three parts: revenue, running costs and your payout. Change the figures to match your property, and add up to three to compare.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          {props.map((x, i) => <button key={i} onClick={() => setSel(i)} style={{ padding: '7px 14px', borderRadius: 20, border: `1px solid ${i === sel ? NAVY : LINE}`, background: i === sel ? NAVY : '#fff', color: i === sel ? '#fff' : NAVY, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{x.name}</button>)}
          {props.length < 3 && <button onClick={() => { setProps([...props, blank(props.length + 1)]); setSel(props.length) }} style={{ padding: '7px 14px', borderRadius: 20, border: `1px dashed ${NAVY}`, background: '#fff', color: NAVY, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>+ Add a property to compare</button>}
          {props.length > 1 && <button onClick={() => { setProps(props.filter((_, i) => i !== sel).map((x, i) => ({ ...x, name: x.name.startsWith('Property ') ? `Property ${i + 1}` : x.name }))); setSel(0) }} style={{ background: 'none', border: 0, color: '#B42318', fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>Remove {p.name}</button>}
          <span style={{ flex: 1 }} /><label style={{ fontSize: 12, color: MUTED }}>Currency <select value={cur} onChange={e => setCur(e.target.value)} style={{ padding: '5px 8px', border: `1px solid ${LINE}`, borderRadius: 6, fontFamily: 'inherit' }}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></label>
        </div>
        <input value={p.name} onChange={e => set('name', e.target.value)} aria-label="Name this property" style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', border: `1px solid ${LINE}`, borderRadius: 6, fontSize: 14, marginBottom: 12, fontFamily: 'inherit' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12, alignItems: 'start' }}>
          <div style={box}>{head('1 · REVENUE', `${fmt(r.revenue, cur)} / mo`)}
            {field('Average nightly rate', '', 'rate')}{field('Occupancy', 'Share of nights booked', 'occupancy', '%')}{field('Average stay', '', 'stay', 'nights')}{field('Cleaning fee guests pay', 'Per stay', 'cleaningFee')}
            {calc('Nights booked a month', r.nights.toFixed(1))}{calc('Nightly revenue', fmt(r.nightly, cur))}{calc('Cleaning fees collected', fmt(r.cleaningFees, cur))}</div>
          <div style={box}>{head('2 · RUNNING COSTS', `${fmt(r.costs, cur)} / mo`)}
            <div style={{ display: 'flex', gap: 6, padding: '10px 14px', borderBottom: `1px solid ${LINE}` }}>{plans.map(k => <button key={k} onClick={() => set('plan', k)} style={{ padding: '5px 12px', borderRadius: 14, border: `1px solid ${p.plan === k ? NAVY : LINE}`, background: p.plan === k ? NAVY : '#fff', color: p.plan === k ? '#fff' : NAVY, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{k === 'percent' ? `${cfg.fee.percent}% of revenue` : `${fmt(cfg.fee.flat_gbp * rate, cur)} a month`}</button>)}</div>
            {calc(`Management fee (${p.plan === 'percent' ? `${cfg?.fee?.percent}% of revenue` : 'flat monthly fee'}, ${cfg?.company ?? ''})`, fmt(r.fee, cur))}
            {field('Booking platform fees', 'Of revenue', 'platformPct', '%')}{field('Maintenance', 'Of revenue', 'maintenancePct', '%')}{field('Cleaning cost', 'Per stay', 'cleaningCost')}{field('Linen and laundry', 'Per stay', 'linen')}{field('Toiletries and supplies', 'Per stay', 'toiletries')}{field('Utilities and other fixed costs', 'Per month', 'utilities')}</div>
          <div style={box}>{head('3 · YOUR PAYOUT', `${fmt(r.payout, cur)} / mo`)}
            <div style={{ padding: '14px' }}><div style={{ fontSize: 11, color: MUTED, letterSpacing: '.1em' }}>PER MONTH</div><div style={{ fontSize: 30, fontWeight: 800 }}>{fmt(r.payout, cur)}</div>
              <div style={{ fontSize: 11, color: MUTED, letterSpacing: '.1em', marginTop: 8 }}>PER YEAR</div><div style={{ fontSize: 24, fontWeight: 800 }}>{fmt(r.year, cur)}</div>
              <p style={{ fontSize: 12, color: MUTED, margin: '10px 0 0' }}>You keep {r.keep.toFixed(2)}% of revenue. Revenue {fmt(r.revenue, cur)} less costs {fmt(r.costs, cur)}.</p></div></div>
        </div>
        {props.length > 1 && <div style={{ ...box, marginTop: 14 }}><div style={{ padding: '12px 14px', fontWeight: 700 }}>Compare your properties</div>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 460 }}><thead><tr style={{ background: NAVY, color: '#fff' }}><th style={{ padding: '8px 12px', textAlign: 'left' }}></th>{props.map((x, i) => <th key={i} style={{ padding: '8px 12px', textAlign: 'right' }}>{x.name}</th>)}</tr></thead><tbody>
            {([['Average nightly rate', (x: P) => fmt(num(x.rate), cur)], ['Occupancy', (x: P) => `${num(x.occupancy)}%`], ['Revenue per month', (_: P, i: number) => fmt(results[i].revenue, cur)], ['Running costs per month', (_: P, i: number) => fmt(results[i].costs, cur)], ['Payout per month', (_: P, i: number) => fmt(results[i].payout, cur)], ['Payout per year', (_: P, i: number) => fmt(results[i].year, cur)], ['Share of revenue you keep', (_: P, i: number) => `${results[i].keep.toFixed(2)}%`]] as [string, (x: P, i: number) => string][]).map(([l, fn]) => <tr key={l} style={{ background: l.startsWith('Payout') ? '#F2F5FB' : undefined, fontWeight: l.startsWith('Payout') ? 700 : 400 }}><td style={{ padding: '8px 12px', borderBottom: `1px solid ${LINE}` }}>{l}</td>{props.map((x, i) => <td key={i} style={{ padding: '8px 12px', borderBottom: `1px solid ${LINE}`, textAlign: 'right' }}>{fn(x, i)}{l === 'Payout per month' && i === best && <div style={{ fontSize: 10.5, color: '#05603A' }}>Highest payout</div>}</td>)}</tr>)}</tbody></table></div></div>}
        <div style={{ background: '#F2F5FB', border: `1px solid ${LINE}`, borderRadius: 8, padding: 16, marginTop: 14 }}>
          {done !== null ? <div><b>Thank you.</b> We have emailed your projection and the team will go through it with you.{done && <p><a href={done} style={{ display: 'inline-block', background: NAVY, color: '#fff', padding: '11px 18px', borderRadius: 6, fontWeight: 700, textDecoration: 'none' }}>Book a free call</a></p>}</div> : <>
            <b style={{ fontSize: 16 }}>Want us to check the numbers?</b>
            <p style={{ fontSize: 13, color: MUTED, margin: '4px 0 10px' }}>We will email you this projection, and the team will go through it with you. It is free.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 8 }}>
              {([['location', 'Where is the property?'], ['name', 'Your name'], ['email', 'Email'], ['phone', 'Phone or WhatsApp (optional)']] as const).map(([k, ph]) => <input key={k} placeholder={ph} value={(f as any)[k]} onChange={e => setF({ ...f, [k]: e.target.value })} style={{ padding: '10px 12px', border: `1px solid ${LINE}`, borderRadius: 6, fontSize: 14, fontFamily: 'inherit', minWidth: 0 }} />)}
              <input style={{ display: 'none' }} tabIndex={-1} autoComplete="off" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
            </div>
            <label style={{ display: 'flex', gap: 8, fontSize: 12.5, margin: '10px 0 4px' }}><input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })} />Send me my projection, and let {cfg?.company ?? 'us'} contact me about my property.</label>
            <label style={{ display: 'flex', gap: 8, fontSize: 12.5, marginBottom: 10 }}><input type="checkbox" checked={f.marketing} onChange={e => setF({ ...f, marketing: e.target.checked })} />I would also like to receive occasional emails from {cfg?.company ?? 'us'}. (Optional)</label>
            {err && <div style={{ background: '#FEE4E2', color: '#B42318', padding: '8px 10px', borderRadius: 6, fontSize: 13, marginBottom: 8 }}>{err}</div>}
            <button disabled={busy} onClick={send} style={{ background: NAVY, color: '#fff', border: 0, borderRadius: 6, padding: '11px 18px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{busy ? 'Sending…' : 'Email me my projection'}</button></>}
        </div>
        <p style={{ fontSize: 11.5, color: MUTED, textAlign: 'center', marginTop: 14 }}>This is an illustration worked out from the figures you enter. It is not a guarantee of income, and actual results depend on your property, the market and the season.</p>
      </div>
    </div>
  )
}
