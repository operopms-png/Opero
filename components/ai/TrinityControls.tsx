'use client'
// Staff Centre -> The Holy Trinity -> Command: Pause All, daily caps, patterns found, cases, lessons and advice.
// Reads /api/trinity and refreshes itself every 30 seconds.
import React, { useCallback, useEffect, useState } from 'react'
import { staffApi } from '../../lib/staff-api'

const INK = '#101828', MUTED = '#667085', LINE = '#E4E9F2', RED = '#B42318', GREEN = '#0E7C4A', AMBER = '#B54708'
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12 }
const btn: React.CSSProperties = { border: `1px solid ${LINE}`, background: '#fff', borderRadius: 8, padding: '5px 10px', fontSize: 12.5, cursor: 'pointer', color: INK }
const sev: Record<string, string> = { act: RED, watch: AMBER, info: MUTED }

export default function TrinityControls() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [auto, setAuto] = useState(''); const [analyst, setAnalyst] = useState('')
  const load = useCallback(() => staffApi('/api/trinity').then(r => { setD(r); setAuto(a => a || String(r.autoDailyCap)); setAnalyst(a => a || String(r.analystDailyCap)) }).catch(e => setErr(e.message)), [])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])
  const post = async (body: any) => { setBusy(true); setErr(''); try { await staffApi('/api/trinity', body); await load() } catch (e: any) { setErr(e.message) } setBusy(false) }
  if (!d) return <div style={{ ...card, padding: 16, fontSize: 13.5, color: MUTED, marginTop: 16 }}>{err || 'Loading controls'}</div>
  return (
    <div style={{ marginTop: 16 }}>
      {err && <div style={{ color: RED, marginBottom: 8, fontSize: 13 }}>{err}</div>}
      <div style={{ ...card, padding: 16, borderColor: d.paused ? RED : LINE, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <div style={{ minWidth: 240, flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: d.paused ? RED : GREEN }}>{d.paused ? 'Paused. Nothing runs on its own.' : 'Running around the clock'}</div>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 3, lineHeight: 1.45 }}>{d.paused ? `Paused by ${d.pausedBy ?? 'an admin'}. Drafts still queue in AI Approvals for a person.` : 'Live events plus an hourly sweep. Money, contracts, deposits and payouts always wait for a person.'}</div>
        </div>
        <button disabled={busy || !d.isAdmin} onClick={() => post({ action: 'pause', paused: !d.paused })} style={{ ...btn, background: d.paused ? GREEN : RED, color: '#fff', border: 0, padding: '9px 16px', fontSize: 13.5, fontWeight: 600, opacity: d.isAdmin ? 1 : 0.5 }} title={d.isAdmin ? '' : 'Only an account admin can do this'}>{d.paused ? 'Resume' : 'Pause All'}</button>
      </div>

      <div style={{ ...card, padding: 16, marginTop: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: INK }}>Daily limits</div>
        <div style={{ fontSize: 12.5, color: MUTED, margin: '3px 0 10px' }}>{d.autoToday} automatic action{d.autoToday === 1 ? '' : 's'} today. Past the limit, drafts wait in AI Approvals. What each skill may do on its own is set in Settings, AI Authority.</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <label style={{ fontSize: 12.5, color: MUTED }}>Automatic actions a day<br /><input value={auto} onChange={e => setAuto(e.target.value)} inputMode="numeric" style={{ width: 90, padding: 6, border: `1px solid ${LINE}`, borderRadius: 8, marginTop: 3 }} /></label>
          <label style={{ fontSize: 12.5, color: MUTED }}>Analyst reads a day<br /><input value={analyst} onChange={e => setAnalyst(e.target.value)} inputMode="numeric" style={{ width: 90, padding: 6, border: `1px solid ${LINE}`, borderRadius: 8, marginTop: 3 }} /></label>
          <button disabled={busy || !d.isAdmin} style={btn} onClick={() => post({ action: 'caps', auto: Number(auto), analyst: Number(analyst) })}>Save limits</button>
          <button disabled={busy || !d.isAdmin || d.paused} style={btn} onClick={() => post({ action: 'sweep' })}>Read patterns now</button>
        </div>
      </div>

      {d.scorecard && (() => { const s = d.scorecard; const p = (v: number | null) => (v === null || v === undefined ? 'None yet' : `${v}%`); const tiles: [string, string][] = [
        ['Drafts', String(s.drafts)], ['Approval rate', p(s.approval_rate)], ['Rejection rate', p(s.rejection_rate)], ['Completion rate', p(s.completion_rate)], ['Failed', String(s.failed)],
        ['Automatic', String(s.auto_sent)], ['Hours to a decision', s.median_hours_to_decision === null ? 'None yet' : String(s.median_hours_to_decision)], ['False alert rate', p(s.false_alert_rate)],
        ['AI cost', s.cost_usd ? `$${s.cost_usd}` : 'Not recorded'], ['Cost per draft', s.cost_per_draft ? `$${s.cost_per_draft}` : 'Not recorded']]
        return <>
          <h2 style={{ fontSize: 17, margin: '22px 0 8px', color: INK }}>How well it is performing</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8 }}>{tiles.map(([k, v]) => <div key={k} style={{ ...card, padding: '10px 12px' }}><div style={{ fontSize: 11.5, color: MUTED }}>{k}</div><div style={{ fontSize: 18, fontWeight: 700, color: INK }}>{v}</div></div>)}</div>
          <p style={{ fontSize: 12, color: MUTED, margin: '6px 0 0' }}>Last {s.window_days} days. {s.note}</p>
        </> })()}

      <h2 style={{ fontSize: 17, margin: '22px 0 8px', color: INK }}>Patterns it found</h2>
      <div style={card}>
        {d.signals.length === 0 ? <div style={{ padding: 16, fontSize: 13.5, color: MUTED }}>Nothing unusual right now. It checks repeat repairs, late rent, overdue invoices, slow enquiries, cancellations and empty weeks ahead.</div> : d.signals.map((s: any, n: number) => (
          <div key={s.id} style={{ padding: '10px 14px', borderTop: n ? `1px solid ${LINE}` : 0, display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: INK }}><span style={{ color: sev[s.severity], textTransform: 'uppercase', fontSize: 11, letterSpacing: '.06em', marginRight: 8 }}>{s.severity === 'act' ? 'Act' : s.severity === 'watch' ? 'Watch' : 'Info'}</span>{s.title}</div>
              <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2 }}>{s.detail}</div>
              <details style={{ fontSize: 12, color: MUTED, marginTop: 3 }}><summary style={{ cursor: 'pointer' }}>Evidence</summary><pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0', fontSize: 11.5 }}>{JSON.stringify(s.evidence, null, 1)}</pre></details>
            </div>
            <button style={btn} disabled={busy} onClick={() => post({ action: 'dismiss_signal', id: s.id })}>Dismiss</button>
          </div>))}
      </div>

      <h2 style={{ fontSize: 17, margin: '22px 0 8px', color: INK }}>Cases it is working</h2>
      <div style={card}>
        {d.cases.length === 0 ? <div style={{ padding: 16, fontSize: 13.5, color: MUTED }}>No cases yet. A case opens when a pattern needs follow-up: detect, act within limits, then check.</div> : d.cases.map((c: any, n: number) => (
          <div key={c.id} style={{ padding: '10px 14px', borderTop: n ? `1px solid ${LINE}` : 0, display: 'flex', gap: 10, justifyContent: 'space-between' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: INK }}>{c.title} <span style={{ fontWeight: 400, color: MUTED, fontSize: 12 }}>· {c.status}</span></div>
              <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2 }}>{(c.steps ?? []).map((s: any) => `${s.step}: ${s.note}`).join(' → ')}</div>
            </div>
            {c.status !== 'closed' && <button style={btn} disabled={busy} onClick={() => post({ action: 'close_case', id: c.id })}>Close</button>}
          </div>))}
      </div>

      <h2 style={{ fontSize: 17, margin: '22px 0 8px', color: INK }}>What it has learned</h2>
      <div style={card}>
        {d.lessons.length === 0 && d.recommendations.length === 0 ? <div style={{ padding: 16, fontSize: 13.5, color: MUTED }}>Nothing yet. It learns from what your team approves, rejects and edits in AI Approvals, and only after enough decisions to mean something.</div> : <>
          {d.recommendations.map((r: any, n: number) => <div key={r.agent} style={{ padding: '10px 14px', borderTop: n ? `1px solid ${LINE}` : 0, fontSize: 13.5 }}><b>{r.agent}</b>: {r.advice}. <span style={{ color: MUTED }}>{r.why} Change it in Settings, AI Authority; the Trinity never does this itself.</span></div>)}
          {d.lessons.map((l: any) => <div key={l.id} style={{ padding: '10px 14px', borderTop: `1px solid ${LINE}`, display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13.5 }}><span><b>{l.agent_key}</b>: {l.lesson}</span><button style={btn} disabled={busy} onClick={() => post({ action: 'dismiss_lesson', id: l.id })}>Forget</button></div>)}
        </>}
      </div>
      <p style={{ fontSize: 12.5, color: MUTED, marginTop: 10 }}>Limits: sent messages cannot be recalled. Pause All stops new automatic work; drafts already waiting stay in AI Approvals for a person to reject.</p>
    </div>
  )
}
