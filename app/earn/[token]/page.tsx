'use client'
export const dynamic = 'force-dynamic'
// Public owner page: What could your Montego Bay property earn? Real area figures only; the lead goes to the CRM.
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'

const NAVY = '#1B2B6B', BLUE = '#3F6FB5', INK = '#1f2a44', MUTED = '#667085'
const card: React.CSSProperties = { background: '#fff', borderRadius: 14, padding: '18px 18px', border: '1px solid #E4E9F2', marginBottom: 14 }
const inp: React.CSSProperties = { width: '100%', padding: '12px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 15, fontFamily: 'inherit', boxSizing: 'border-box' }
const row = (k: string, v: React.ReactNode) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '5px 0', fontSize: 14 }}><span style={{ color: MUTED }}>{k}</span><b>{v}</b></div>

export default function Earn() {
  const { token } = useParams() as { token: string }
  const [d, setD] = useState<any>(null); const [bad, setBad] = useState(false)
  const [area, setArea] = useState(''); const [rate, setRate] = useState('70')
  const [f, setF] = useState({ name: '', phone: '', website: '' }); const [err, setErr] = useState(''); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { fetch('/api/public/earn?t=' + encodeURIComponent(token)).then(async r => r.ok ? setD(await r.json()) : setBad(true)).catch(() => setBad(true)) }, [token])
  const a = d?.areas?.find((x: any) => x.name === area) ?? d?.areas?.[0]
  const nightly = Number(rate) || 0
  const month = (pct?: number | null) => pct == null ? null : Math.round(30.4 * pct / 100 * nightly)
  const gbp = (n: number | null) => n == null ? 'Not available' : '£' + n.toLocaleString('en-GB')
  const send = async () => { setBusy(true); setErr(''); const r = await fetch('/api/public/earn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...f, area: a ? `${a.name}, ${a.parish}` : '', rate: nightly }) }); const j = await r.json().catch(() => ({})); setBusy(false); r.ok ? setDone(true) : setErr(j.error || 'Something went wrong.') }
  if (bad) return <div style={{ padding: 32, fontFamily: 'system-ui' }}>This link is no longer active.</div>
  return (
    <div style={{ background: '#F2F5FB', minHeight: '100vh', fontFamily: "'Figtree', system-ui, sans-serif", color: INK }}>
      <div style={{ maxWidth: 480, margin: '0 auto' }}>
        <div style={{ background: NAVY, color: '#fff', padding: '26px 20px 22px' }}>
          <div style={{ letterSpacing: '.3em', fontSize: 12, fontWeight: 700, opacity: .85 }}>NOVOURQ</div>
          <h1 style={{ fontSize: 24, margin: '10px 0 6px', lineHeight: 1.2 }}>What could your Montego Bay property earn?</h1>
          <p style={{ margin: 0, fontSize: 14, opacity: .85 }}>Pick your area to see how many nights homes like yours are booked, then work out your payout.</p>
        </div>
        <div style={{ padding: '16px 16px 40px' }}>
          {d && !d.areas.length && <div style={card}>Area figures are being loaded. Leave your number below and we will come back to you with real numbers.</div>}
          {a && <>
            <div style={card}>
              <b>Your area</b>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>{d.areas.map((x: any) => <button key={x.name} onClick={() => setArea(x.name)} style={{ padding: '9px 14px', borderRadius: 8, border: `1px solid ${x.name === a.name ? NAVY : '#D0D5DD'}`, background: x.name === a.name ? NAVY : '#fff', color: x.name === a.name ? '#fff' : NAVY, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>{x.name}</button>)}</div>
              <div style={{ background: '#F2F5FB', borderRadius: 8, padding: '6px 12px' }}>{row('Nights booked, Dec to Mar', a.busy != null ? a.busy + '%' : 'Not available')}{row('Nights booked, Apr to Nov', a.low != null ? a.low + '%' : 'Not available')}</div>
              <label style={{ display: 'block', fontSize: 13, color: MUTED, margin: '12px 0 4px' }}>Your nightly rate (£)</label>
              <input style={inp} inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} />
            </div>
            <div style={card}><b>Your income, a month (sample)</b>{row('Busy season', gbp(month(a.busy)))}{row('Low season', gbp(month(a.low)))}
              <p style={{ fontSize: 12.5, color: MUTED, margin: '6px 0 0' }}>Nights booked × your nightly rate, before our fee, cleaning and running costs. An estimate, not a promise. Nights booked are area averages from before Hurricane Melissa and today’s figures may be lower.</p></div>
            <div style={card}><b>Long-term let in this area</b>{row('Typical rent, 2 bed, a month', a.rent_2bed != null ? `J$${Math.round(a.rent_2bed).toLocaleString('en-GB')} (£${Math.round(a.rent_2bed / d.perGbp).toLocaleString('en-GB')})` : 'No listings yet')}{row('Change in a year', a.rent_change != null ? a.rent_change + '%' : 'Not yet')}
              <p style={{ fontSize: 12.5, color: MUTED, margin: '6px 0 0' }}>Compare with your income above. Based on public rental listings, an estimate only.</p></div>
          </>}
          <div style={{ ...card, background: NAVY, color: '#fff', border: 0 }}>
            {done ? <b>Thank you. We will reply on WhatsApp.</b> : <>
              <b style={{ fontSize: 17 }}>Want us to run it for you?</b>
              <p style={{ fontSize: 13.5, opacity: .85, margin: '4px 0 12px' }}>Leave your name and number. We reply on WhatsApp.</p>
              <input style={{ ...inp, marginBottom: 8 }} placeholder="Your name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
              <input style={{ ...inp, marginBottom: 8 }} placeholder="WhatsApp number" inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
              <input style={{ display: 'none' }} tabIndex={-1} autoComplete="off" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
              {err && <div style={{ background: '#FEE4E2', color: '#B42318', padding: '8px 10px', borderRadius: 6, fontSize: 13, marginBottom: 8 }}>{err}</div>}
              <button disabled={busy} onClick={send} style={{ ...inp, background: '#fff', color: NAVY, fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Sending…' : 'Send my estimate'}</button></>}
          </div>
        </div>
      </div>
    </div>
  )
}
