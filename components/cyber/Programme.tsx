'use client'
// Cyber Center → Security programme: the five-area posture score and the security registers, grouped into eight domains.
// Things the Cyber Center already does are shown as "Built in" with a pointer, so nothing is counted or kept twice.
import React, { useState } from 'react'
import { CYBER as K } from './Globe'
import { DOMAINS, ALL_REGISTERS, posture, type RegItem, type RegStatus, type PostureInput } from '../../lib/cyber-programme'

const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + K.line, borderRadius: 12, boxShadow: '0 1px 2px rgba(31,58,95,0.04), 0 6px 18px rgba(31,58,95,0.05)' }
const dateFix: React.CSSProperties = { WebkitAppearance: 'none', appearance: 'none', height: 36, display: 'block', minWidth: 0, width: '100%', maxWidth: '100%', textAlign: 'left' }
const inp: React.CSSProperties = { minWidth: 0, maxWidth: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid ' + K.line, fontFamily: 'inherit', fontSize: 13, background: '#fff', color: K.ink, boxSizing: 'border-box', width: '100%' }
const col = (s: number) => s >= 4 ? K.green : s >= 2.5 ? K.amber : K.red
const ST: Record<RegStatus, [string, string, string]> = { open: ['Open', '#FFF3E3', K.amber], in_progress: ['In progress', '#EAF2FD', K.accent], done: ['Done', '#E6F6EE', K.green] }
const NEXT: Record<RegStatus, RegStatus> = { open: 'in_progress', in_progress: 'done', done: 'open' }
const rate = (r: string | null) => r === 'high' ? K.red : r === 'medium' ? K.amber : K.muted

export function Programme({ items, input, readOnly, onAdd, onStatus, onDelete }: {
  items: RegItem[]; input: PostureInput; readOnly?: boolean
  onAdd: (register: string, f: { title: string; rating: string; owner: string; due: string }) => void
  onStatus: (id: string, status: RegStatus) => void
  onDelete: (id: string) => void
}) {
  const [sel, setSel] = useState<string>('risk')
  const [f, setF] = useState({ title: '', rating: 'medium', owner: '', due: '' })
  const areas = posture({ ...input, items })
  const overall = Math.round((areas.reduce((a, x) => a + x.score, 0) / areas.length) * 10) / 10
  const reg = ALL_REGISTERS.find(r => r.id === sel)!
  const rows = items.filter(i => i.register === sel)
  const open = (id: string) => items.filter(i => i.register === id && i.status !== 'done').length
  const overdue = (i: RegItem) => i.status !== 'done' && !!i.due && i.due < new Date().toISOString().slice(0, 10)
  const totalOpen = items.filter(i => i.status !== 'done').length

  return (
    <div id="cyber-programme" style={{ ...card, padding: '16px 18px', marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontFamily: MONO, fontSize: 14, color: K.ink, fontWeight: 500 }}>Security programme</div>
          <div style={{ fontSize: 12.5, color: K.muted, maxWidth: 720, lineHeight: 1.55, marginTop: 3 }}>The standard security trackers, in one place. The five scores are worked out from the real data in this portal, never typed in. Each register is a simple list the AI agents can add to and keep up to date for you.</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: MONO, fontSize: 28, color: col(overall), letterSpacing: '-0.02em' }}>{overall.toFixed(1)}<span style={{ fontSize: 14, color: K.faint }}> / 5</span></div>
          <div style={{ fontFamily: MONO, fontSize: 11.5, color: K.muted }}>{totalOpen} open item{totalOpen === 1 ? '' : 's'}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10, marginTop: 14 }}>
        {areas.map(a => (
          <div key={a.key} style={{ border: '1px solid ' + K.line, borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontFamily: MONO, fontSize: 12, color: K.muted, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{a.label}</span>
              <span style={{ fontFamily: MONO, fontSize: 22, color: col(a.score) }}>{a.score.toFixed(1)}</span>
            </div>
            <div style={{ height: 5, borderRadius: 3, background: '#E9EFF7', margin: '8px 0 8px' }}><div style={{ width: (a.score / 5) * 100 + '%', height: '100%', borderRadius: 3, background: col(a.score) }} /></div>
            <div style={{ fontSize: 12, color: K.muted, lineHeight: 1.45 }}>{a.plain}</div>
            <div style={{ fontSize: 11.5, color: K.ink, lineHeight: 1.45, marginTop: 8 }}>{a.lifts.length ? <><b>To lift it:</b> {a.lifts[0]}{a.lifts.length > 1 ? ` (+${a.lifts.length - 1} more)` : ''}</> : <span style={{ color: K.green }}>Nothing holding this back.</span>}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12, marginTop: 16 }}>
        {DOMAINS.map(dm => (
          <div key={dm.n} style={{ border: '1px solid ' + K.line, borderRadius: 10, padding: '12px 14px' }}>
            {(() => {
              const mine = items.filter(i => dm.registers.some(r => r.id === i.register)), started = dm.registers.filter(r => items.some(i => i.register === r.id)).length
              const done = mine.filter(i => i.status === 'done').length, share = mine.length ? done / mine.length : 0
              return <div style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontFamily: MONO, fontSize: 12.5, color: K.ink }}><span><span style={{ color: K.accent }}>{dm.n}</span>&nbsp; {dm.label}</span><span style={{ fontSize: 17, color: col(share * 5) }}>{mine.length ? Math.round(share * 100) + '%' : '–'}</span></div>
                <div style={{ height: 4, borderRadius: 2, background: '#E9EFF7', margin: '7px 0 5px' }}><div style={{ width: share * 100 + '%', height: '100%', borderRadius: 2, background: col(share * 5) }} /></div>
                <div style={{ fontFamily: MONO, fontSize: 11, color: K.faint }}>{started} of {dm.registers.length} registers started · {mine.length - done} open</div>
              </div>
            })()}
            {dm.builtIn.map(b => (
              <div key={b.label} style={{ display: 'flex', gap: 8, padding: '5px 0', fontSize: 12.5, color: K.muted, alignItems: 'flex-start' }}>
                <span style={{ color: K.green, fontFamily: MONO }}>✓</span>
                <span style={{ flex: 1 }}>{b.label}<span style={{ color: K.faint }}> · built in: {b.href ? <a href={b.href} style={{ color: K.accent }}>{b.where}</a> : b.where}</span></span>
              </div>
            ))}
            {dm.also.map(a => (
              <button key={a.label} onClick={() => setSel(a.id)} title="Same list as the register it points to, so it is counted once" style={{ display: 'flex', width: '100%', gap: 8, padding: '5px 8px', margin: '1px -8px', boxSizing: 'content-box', textAlign: 'left', border: 'none', borderRadius: 7, cursor: 'pointer', background: sel === a.id ? '#EAF2FD' : 'transparent', fontSize: 12.5, color: K.muted, alignItems: 'center' }}>
                <span style={{ flex: 1 }}>{a.label}</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: K.faint }}>↗ same list</span>
              </button>
            ))}
            {dm.registers.map(r => (
              <button key={r.id} onClick={() => setSel(r.id)} style={{ display: 'flex', width: '100%', gap: 8, padding: '6px 8px', margin: '2px -8px', boxSizing: 'content-box', textAlign: 'left', border: 'none', borderRadius: 7, cursor: 'pointer', background: sel === r.id ? '#EAF2FD' : 'transparent', fontSize: 12.5, color: K.ink, alignItems: 'center' }}>
                <span style={{ flex: 1 }}>{r.label}</span>
                <span style={{ fontFamily: MONO, fontSize: 11.5, color: open(r.id) ? K.amber : K.faint }}>{items.filter(i => i.register === r.id).length ? (open(r.id) ? `${open(r.id)} open` : 'all done') : 'empty'}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div style={{ border: '1px solid ' + K.line, borderRadius: 10, padding: '14px 16px', marginTop: 16 }}>
        <div style={{ fontFamily: MONO, fontSize: 13.5, color: K.ink }}>{reg.label}</div>
        <div style={{ fontSize: 12.5, color: K.muted, marginTop: 2 }}>{reg.blurb} Click a status to move it on.</div>
        <div style={{ overflowX: 'auto', marginTop: 10 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ textAlign: 'left', fontFamily: MONO, fontSize: 11.5, color: K.faint }}><th style={{ padding: '6px 8px 6px 0' }}>Item</th><th>Risk</th><th>Owner</th><th>Due</th><th style={{ textAlign: 'right' }}>Status</th><th /></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} style={{ padding: '12px 0', color: K.faint }}>Nothing here yet. Add the first one below, or ask The Holy Trinity to fill this in.</td></tr>}
              {rows.map(i => (
                <tr key={i.id} style={{ borderTop: '1px solid ' + K.line }}>
                  <td style={{ padding: '8px 8px 8px 0', color: K.ink }}>{i.title}{i.notes && <div style={{ fontSize: 11.5, color: K.faint }}>{i.notes}</div>}</td>
                  <td style={{ fontFamily: MONO, fontSize: 12, color: rate(i.rating), textTransform: 'capitalize' }}>{i.rating ?? '–'}</td>
                  <td style={{ fontSize: 12.5, color: K.muted }}>{i.owner ?? '–'}</td>
                  <td style={{ fontFamily: MONO, fontSize: 12, color: overdue(i) ? K.red : K.muted }}>{i.due ? new Date(i.due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + (overdue(i) ? ' overdue' : '') : '–'}</td>
                  <td style={{ textAlign: 'right' }}><button disabled={readOnly} onClick={() => onStatus(i.id, NEXT[i.status])} style={{ fontFamily: MONO, fontSize: 11.5, padding: '2px 10px', borderRadius: 999, border: '1px solid ' + ST[i.status][2] + '33', background: ST[i.status][1], color: ST[i.status][2], cursor: readOnly ? 'default' : 'pointer' }}>{ST[i.status][0]}</button></td>
                  <td style={{ textAlign: 'right', width: 28 }}>{!readOnly && <button aria-label="Remove" onClick={() => onDelete(i.id)} style={{ border: 'none', background: 'none', color: K.faint, cursor: 'pointer', fontSize: 15 }}>×</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form onSubmit={e => { e.preventDefault(); if (!f.title.trim() || readOnly) return; onAdd(sel, f); setF({ ...f, title: '' }) }} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8, marginTop: 12 }}>
          <input style={inp} placeholder={reg.titleHint} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
          <select style={inp} value={f.rating} onChange={e => setF({ ...f, rating: e.target.value })}><option value="low">Low risk</option><option value="medium">Medium risk</option><option value="high">High risk</option></select>
          <input style={inp} placeholder="Owner" value={f.owner} onChange={e => setF({ ...f, owner: e.target.value })} />
          <input style={{ ...inp, ...dateFix }} type="date" title="Due date" value={f.due} onChange={e => setF({ ...f, due: e.target.value })} />
          <button type="submit" disabled={readOnly} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: K.accent, color: '#fff', fontFamily: MONO, fontSize: 12.5, cursor: 'pointer' }}>Add</button>
        </form>
      </div>
    </div>
  )
}
