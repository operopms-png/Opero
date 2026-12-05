'use client'
// Platform Owner → Cash Safety. Owner login only. A 13-week look at cash, early warning, and ranked ways out.
// It never moves money. Refreshes itself every minute.
import React, { useCallback, useEffect, useState } from 'react'
import { ownerFetch } from '../../../lib/platform-fetch'

const INK = '#101828', MUTED = '#667085', LINE = '#E4E9F2', RED = '#B42318', AMBER = '#B54708', GREEN = '#0E7C4A'
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: 16 }
const inp: React.CSSProperties = { padding: 7, border: `1px solid ${LINE}`, borderRadius: 8, marginTop: 3, width: 130 }
const STATUS: Record<string, [string, string]> = { ok: ['Safe for 13 weeks', GREEN], watch: ['Watch: cash dips below your buffer', AMBER], danger: ['Danger: cash dips below your buffer soon', RED], setup: ['Enter opening cash to start', MUTED] }

export default function CashSafety() {
  const [c, setC] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [f, setF] = useState({ opening_cash: '', opening_date: new Date().toISOString().slice(0, 10), min_buffer: '0', min_runway_weeks: '8' })
  const load = useCallback(async () => { const r = await ownerFetch('/api/platform/cash-safety'); if (!r.ok) { setErr(r.data?.error || 'Not authorized'); return } setC(r.data); setErr('') }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  useEffect(() => { if (c?.settings?.opening_cash !== null && c?.settings?.opening_cash !== undefined) setF({ opening_cash: String(c.settings.opening_cash), opening_date: c.settings.opening_date ?? f.opening_date, min_buffer: String(c.settings.min_buffer), min_runway_weeks: String(c.settings.min_runway_weeks) }) /* eslint-disable-next-line */ }, [c?.settings?.opening_cash])
  const save = async () => { setBusy(true); const r = await ownerFetch('/api/platform/cash-safety', { method: 'POST', body: JSON.stringify({ ...f, opening_cash: Number(f.opening_cash), min_buffer: Number(f.min_buffer), min_runway_weeks: Number(f.min_runway_weeks) }) }); if (!r.ok) setErr(r.data?.error || 'Could not save'); else await load(); setBusy(false) }
  if (!c) return <div style={{ padding: 30, color: err ? RED : MUTED }}>{err || 'Loading'}</div>
  const s = c.symbol, [label, col] = STATUS[c.status]; const m = (v: number | null) => (v === null ? 'n/a' : `${v < 0 ? '-' : ''}${s}${Math.abs(v).toLocaleString('en-GB')}`)
  const max = Math.max(1, ...c.weeks.map((w: any) => Math.abs(w.balance ?? 0)))
  return (
    <div style={{ padding: '28px 30px 40px', maxWidth: 1000 }}>
      <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: INK }}>Cash Safety</h1>
      <p style={{ margin: '6px 0 16px', fontSize: 14, color: MUTED, maxWidth: 680, lineHeight: 1.5 }}>Visible to your login only. A 13-week look at your cash, watched by The Holy Trinity every day. It never moves money; every decision stays with you.</p>
      {err && <div style={{ color: RED, marginBottom: 10, fontSize: 13 }}>{err}</div>}
      <div style={{ ...card, borderColor: col }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: col }}>{label}</div>
        {c.status !== 'setup' && <div style={{ fontSize: 13.5, color: MUTED, marginTop: 4 }}>Lowest projected balance {m(c.lowest)}{c.breachWeek ? `, below your buffer in week ${c.breachWeek}` : ''}.{c.gap ? ` Shortfall ${m(c.gap)}. The fast ways out below could cover ${m(c.fastLeversTotal)}.` : ''}{c.staleDays !== null && c.staleDays > 7 ? ` Opening cash is ${c.staleDays} days old. Update it.` : ''}</div>}
      </div>
      <div style={{ ...card, marginTop: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: INK, marginBottom: 8 }}>Your numbers</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <label style={{ fontSize: 12.5, color: MUTED }}>Cash in the bank today ({s})<br /><input style={inp} inputMode="decimal" value={f.opening_cash} onChange={e => setF({ ...f, opening_cash: e.target.value })} /></label>
          <label style={{ fontSize: 12.5, color: MUTED }}>As at<br /><input type="date" style={inp} value={f.opening_date} onChange={e => setF({ ...f, opening_date: e.target.value })} /></label>
          <label style={{ fontSize: 12.5, color: MUTED }}>Never go below ({s})<br /><input style={inp} inputMode="decimal" value={f.min_buffer} onChange={e => setF({ ...f, min_buffer: e.target.value })} /></label>
          <label style={{ fontSize: 12.5, color: MUTED }}>Danger if breach within (weeks)<br /><input style={inp} inputMode="numeric" value={f.min_runway_weeks} onChange={e => setF({ ...f, min_runway_weeks: e.target.value })} /></label>
          <button disabled={busy} onClick={save} style={{ border: `1px solid ${LINE}`, background: '#fff', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer' }}>Save</button>
        </div>
      </div>
      {c.status !== 'setup' && <>
        <h2 style={{ fontSize: 17, margin: '22px 0 8px', color: INK }}>Next 13 weeks</h2>
        <div style={{ ...card, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 560 }}>
            <thead><tr style={{ textAlign: 'left', color: MUTED }}><th style={{ padding: 6 }}>Week</th><th>Starts</th><th>In</th><th>Out</th><th>Balance</th><th style={{ width: '28%' }} /></tr></thead>
            <tbody>{c.weeks.map((w: any) => <tr key={w.week} style={{ borderTop: `1px solid ${LINE}` }}><td style={{ padding: 6 }}>{w.week}</td><td>{w.start}</td><td>{m(w.in)}</td><td>{m(w.out)}</td><td style={{ fontWeight: 700, color: w.balance < c.settings.min_buffer ? RED : INK }}>{m(w.balance)}</td><td><div style={{ height: 8, width: `${Math.max(2, (Math.abs(w.balance) / max) * 100)}%`, background: w.balance < c.settings.min_buffer ? RED : '#2F6DB5', borderRadius: 4 }} /></td></tr>)}</tbody>
          </table>
        </div>
      </>}
      <h2 style={{ fontSize: 17, margin: '22px 0 8px', color: INK }}>Ways out, fastest first</h2>
      <div style={card}>
        {c.levers.length === 0 ? <div style={{ fontSize: 13.5, color: MUTED }}>Nothing recorded to draw on.</div> : c.levers.map((l: any, i: number) => (
          <div key={l.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: i ? `1px solid ${LINE}` : 0 }}>
            <div style={{ minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 600, color: INK }}>{l.title} <span style={{ fontSize: 11.5, color: MUTED, fontWeight: 400 }}>· {l.speed}</span></div><div style={{ fontSize: 12.5, color: MUTED, marginTop: 2 }}>{l.detail}</div></div>
            <b style={{ whiteSpace: 'nowrap' }}>{m(l.amount)}</b>
          </div>))}
      </div>
      <p style={{ fontSize: 12.5, color: MUTED, marginTop: 10, lineHeight: 1.5 }}>{c.notes.join(' ')} The Holy Trinity emails you only if cash is in danger or a breach is coming, at most every 3 days in danger and every 7 in watch.</p>
    </div>
  )
}
