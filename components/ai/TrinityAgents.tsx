'use client'
// Staff Centre -> The Holy Trinity -> Command: the three commanders over the workers, each with its remit, its workers, the last 30 days of its
// work, what waits for a person, and one command. Reads /api/trinity/agents and refreshes itself every 30 seconds.
import React, { useCallback, useEffect, useState } from 'react'
import { staffApi } from '../../lib/staff-api'

type E = { key: 'father' | 'son' | 'ghost'; name: string; role: string; remit: string; workersTotal: number; workersOn: number; workers: string[]; actions30: number; done30: number; waiting: number; last: { text: string; at: string } | null; patterns?: number; cases?: number; agreement?: number | null; agreementOf?: number }
const INK = '#101828', MUTED = '#667085', LINE = '#E4E9F2', NAVY = '#14264A'
const btn = { background: NAVY, color: '#fff', border: 0, borderRadius: 8, padding: '8px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer' } as const

export default function TrinityAgents() {
  const [d, setD] = useState<{ entries: E[]; locked: string[] } | null>(null), [err, setErr] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [text, setText] = useState(''), [open, setOpen] = useState<string | null>(null)
  const load = useCallback(() => staffApi('/api/trinity/agents').then(setD).catch(e => setErr(e.message)), [])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])
  const post = async (body: any, ok: (r: any) => string) => { setBusy(true); setErr(''); setMsg(''); try { const r = await staffApi('/api/trinity/agents', body); setMsg(ok(r)); await load() } catch (e: any) { setErr(e.message) } setBusy(false) }
  const cmd: Record<string, React.ReactNode> = {
    father: <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Tell the Father what you want done" maxLength={2000} style={{ flex: 1, minWidth: 180, border: `1px solid ${LINE}`, borderRadius: 8, padding: '8px 10px', fontSize: 13 }} />
      <button disabled={busy || !text.trim()} style={{ ...btn, opacity: busy || !text.trim() ? .5 : 1 }} onClick={() => post({ action: 'father', text }, r => { setText(''); return `${r.reply} ${r.tasks} task(s), ${r.drafts} draft(s) waiting in Approvals.` })}>Send</button></div>,
    son: <button disabled={busy} style={btn} onClick={() => post({ action: 'son_run' }, () => 'The Son has started a run of the divisions. New drafts will appear in Approvals.')}>Run the divisions now</button>,
    ghost: <button disabled={busy} style={btn} onClick={() => post({ action: 'ghost_read' }, () => 'The Holy Ghost has read the patterns. See Patterns below.')}>Read the patterns now</button>,
  }
  return (
    <div style={{ margin: '16px 0 0' }}>
      <h2 style={{ fontSize: 17, margin: '0 0 8px', color: INK }}>The three commanders</h2>
      <p style={{ fontSize: 13, color: MUTED, margin: '0 0 10px', maxWidth: 640, lineHeight: 1.5 }}>Father, Son and Holy Ghost run the whole portal between them. Each commands a group of workers, and every worker still follows the same limits. Anything that spends money, changes a contract or sends a message waits for a person.</p>
      {err && <div style={{ color: '#B42318', fontSize: 13, marginBottom: 8 }}>{err}</div>}
      {msg && <div style={{ color: '#067647', fontSize: 13, marginBottom: 8 }}>{msg}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
        {(d?.entries ?? []).map(e => <div key={e.key} style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: 14, minWidth: 0 }}>
          <div style={{ fontSize: 11.5, letterSpacing: '.08em', textTransform: 'uppercase', color: MUTED }}>{e.role}</div>
          <div style={{ fontSize: 19, fontWeight: 700, color: INK }}>{e.name}</div>
          <div style={{ fontSize: 13, color: MUTED, lineHeight: 1.45, margin: '4px 0 10px' }}>{e.remit}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
            {[[`${e.workersOn} of ${e.workersTotal}`, 'workers on'], [String(e.waiting), 'waiting for you'], [String(e.done30), 'done, 30 days'], [e.key === 'ghost' ? `${e.patterns ?? 0} / ${e.cases ?? 0}` : String(e.actions30), e.key === 'ghost' ? 'patterns / cases' : 'actions, 30 days']].map(([a, b]) => <div key={b} style={{ background: '#F5F7FB', border: `1px solid ${LINE}`, borderRadius: 8, padding: '6px 8px' }}><b style={{ fontSize: 16, color: INK }}>{a}</b><div style={{ fontSize: 11.5, color: MUTED }}>{b}</div></div>)}
          </div>
          {e.key === 'ghost' && <div style={{ fontSize: 12.5, color: INK, margin: '0 0 6px' }}>{e.agreement != null ? `Matched your own decision ${e.agreement}% of the time (${e.agreementOf} decisions, 30 days).` : 'It has not yet been checked against your decisions.'}</div>}
          <div style={{ fontSize: 12.5, color: MUTED, margin: '0 0 10px', overflowWrap: 'anywhere' }}>{e.last ? <>Latest: {e.last.text}</> : 'Nothing logged in the last 30 days.'}</div>
          {cmd[e.key]}
          <button onClick={() => setOpen(open === e.key ? null : e.key)} style={{ background: 'none', border: 0, color: NAVY, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', padding: '10px 0 0', display: 'block' }}>{open === e.key ? 'Hide workers' : `Show the ${e.workers.length} worker${e.workers.length === 1 ? '' : 's'}`}</button>
          {open === e.key && <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12.5, color: INK, lineHeight: 1.5 }}>{e.workers.map(w => <li key={w}>{w}</li>)}</ul>}
        </div>)}
        {!d && !err && <div style={{ fontSize: 13, color: MUTED }}>Loading…</div>}
      </div>
      {d && <p style={{ fontSize: 12.5, color: MUTED, margin: '10px 0 0', lineHeight: 1.5 }}>Locked for all three, always a person: {d.locked.join('; ')}.</p>}
    </div>
  )
}
