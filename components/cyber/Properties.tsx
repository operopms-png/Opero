'use client'
// Cyber Center → Properties: a security checklist for each real unit, short stay or tenancy.
// A unit here is the same record as in Properties and Property Management (never a second list). Bookings, leases, tenants and
// deals are read live, so a checkout or a new lease makes the right checks come due by themselves, and each one makes a task.
import React, { useCallback, useEffect, useState } from 'react'
import { CYBER as K } from './Globe'
import { ownerFetch } from '../../lib/platform-fetch'
import { STAY_LABEL, type StayType } from '../../lib/cyber-unit-checks'
import type { UnitsData, UnitRow } from '../../lib/cyber-unit'

const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + K.line, borderRadius: 12, boxShadow: '0 1px 2px rgba(31,58,95,0.04), 0 6px 18px rgba(31,58,95,0.05)' }
const cap: React.CSSProperties = { fontFamily: MONO, fontSize: 11.5, letterSpacing: '0.04em', textTransform: 'uppercase', color: K.muted }
const sel: React.CSSProperties = { padding: '7px 10px', borderRadius: 8, border: '1px solid ' + K.line, fontFamily: MONO, fontSize: 12.5, background: '#fff', color: K.ink, minWidth: 0, maxWidth: '100%' }
const col = (s: number) => s >= 90 ? K.green : s >= 70 ? K.amber : K.red
const TYPE_BG: Record<StayType, [string, string]> = { short_stay: ['#EAF2FD', K.accent], tenancy: ['#EFEAFB', K.violet], mixed: ['#E5F6FA', K.cyan] }

function Bar({ v }: { v: number }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ width: 70, height: 6, borderRadius: 3, background: '#E9EFF7', overflow: 'hidden', display: 'inline-block' }}><span style={{ display: 'block', width: v + '%', height: '100%', background: col(v) }} /></span><span style={{ fontFamily: MONO, fontSize: 12.5, color: col(v) }}>{v}%</span></span>
}
const Chip = ({ label, v }: { label: string; v: string }) => <span style={{ fontSize: 12, background: '#F4F8FD', border: '1px solid ' + K.line, borderRadius: 999, padding: '3px 10px', color: K.ink }}><span style={{ color: K.muted }}>{label} </span>{v}</span>

export function Properties() {
  const [d, setD] = useState<UnitsData | null>(null)
  const [selId, setSelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [pick, setPick] = useState('')
  const [pickType, setPickType] = useState<StayType>('short_stay')

  const load = useCallback(async () => {
    const r = await ownerFetch('/api/platform/cyber-units')
    if (r.ok) setD(r.data as UnitsData)
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])

  const act = async (body: any) => {
    setBusy(true); setErr('')
    const r = await ownerFetch('/api/platform/cyber-units', { method: 'POST', body: JSON.stringify(body) })
    setBusy(false)
    if (!r.ok) setErr(r.data?.error || 'Could not save that')
    await load()
    return r
  }

  if (!d) return <div id="cyber-properties" style={{ ...card, padding: '14px 18px', marginTop: 16, fontSize: 13, color: K.muted }}>Loading unit security…</div>
  if (d.needsMigration) return <div id="cyber-properties" style={{ ...card, padding: '12px 16px', marginTop: 16, fontSize: 13.5, color: K.ink }}>Run <b>migrations/cyber-unit-security.sql</b> in the Supabase SQL Editor to switch on Properties security.</div>

  const u: UnitRow | undefined = d.units.find(x => x.id === selId) ?? d.units[0]
  const S = d.summary
  const tile = (label: string, value: React.ReactNode, sub: string, c?: string) => (
    <div style={{ ...card, padding: '12px 14px', boxShadow: 'none', minWidth: 0 }}>
      <div style={cap}>{label}</div>
      <div style={{ fontFamily: MONO, fontSize: 26, fontWeight: 500, color: c ?? K.ink, margin: '8px 0 2px' }}>{value}</div>
      <div style={{ fontSize: 11.5, color: K.faint }}>{sub}</div>
    </div>
  )
  const add = d.candidates.find(c => c.unit_kind + ':' + c.unit_ref === pick)

  return (
    <div id="cyber-properties" style={{ ...card, padding: '16px 18px', marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontFamily: MONO, fontSize: 14, color: K.ink, fontWeight: 500 }}>Properties</div>
          <div style={{ fontSize: 12.5, color: K.muted, maxWidth: 760, lineHeight: 1.55, marginTop: 3 }}>A security checklist for every unit we run, short stay or tenancy. Each unit is the same record as in Properties and Property Management, so nothing is entered twice. A checkout or a new lease makes the right checks come due, each one becomes a task, and finishing the task ticks the check. The portal cannot see locks, routers or cameras, so a person ticks those.</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 14 }}>
        {tile('Units tracked', S.tracked, `${d.candidates.length} more can be added`)}
        {tile('Average unit score', S.avgScore === null ? '—' : S.avgScore + '%', 'Weighted share of checks done', S.avgScore === null ? undefined : col(S.avgScore))}
        {tile('Open issues', S.openIssues, `${S.atRisk} unit${S.atRisk === 1 ? '' : 's'} at risk`, S.openIssues ? K.amber : K.green)}
        {tile('Lock codes due', S.locksDue, 'After a guest or a move-in', S.locksDue ? K.red : K.green)}
      </div>

      {err && <div role="alert" style={{ marginTop: 10, fontSize: 13, color: K.red }}>{err}</div>}

      {d.units.length === 0
        ? <div style={{ marginTop: 14, fontSize: 13.5, color: K.muted }}>No units are tracked yet. Pick one below to start its checklist.</div>
        : <div style={{ overflowX: 'auto', marginTop: 14 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 560 }}>
            <thead><tr style={{ textAlign: 'left', ...cap }}>{['Unit', 'Type', 'Score', 'Open', 'Status'].map(h => <th key={h} style={{ padding: '8px 10px', fontWeight: 500 }}>{h}</th>)}</tr></thead>
            <tbody>{d.units.map(x => (
              <tr key={x.id} onClick={() => setSelId(x.id)} style={{ borderTop: '1px solid #EDF2F9', cursor: 'pointer', background: x.id === u?.id ? '#F4F8FD' : undefined }}>
                <td style={{ padding: '10px', color: K.ink, fontWeight: 500 }}>{x.name}{x.address && <div style={{ fontSize: 11.5, color: K.faint, fontWeight: 400 }}>{x.address}</div>}</td>
                <td style={{ padding: '10px' }}><span style={{ fontSize: 11.5, fontFamily: MONO, padding: '2px 9px', borderRadius: 999, background: TYPE_BG[x.stay_type][0], color: TYPE_BG[x.stay_type][1] }}>{STAY_LABEL[x.stay_type]}</span></td>
                <td style={{ padding: '10px' }}><Bar v={x.score} /></td>
                <td style={{ padding: '10px', fontFamily: MONO }}>{x.open}</td>
                <td style={{ padding: '10px' }}><span style={{ fontSize: 11.5, fontFamily: MONO, padding: '2px 9px', borderRadius: 999, background: x.atRisk ? '#FDECEE' : '#E6F6EE', color: x.atRisk ? K.red : K.green }}>{x.atRisk ? (x.due ? `${x.due} due` : 'At risk') : 'Secure'}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>}

      {u && (
        <div style={{ marginTop: 16, border: '1px solid ' + K.line, borderRadius: 12, padding: '14px 16px', background: '#FBFDFF' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ fontFamily: MONO, fontSize: 14, color: K.ink }}>{u.name} <span style={{ color: col(u.score) }}>· {u.score}%</span></div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontSize: 12, color: K.muted }}>Type <select value={u.stay_type} disabled={busy} onChange={e => act({ action: 'type', id: u.id, stay_type: e.target.value })} style={sel}>{(Object.keys(STAY_LABEL) as StayType[]).map(k => <option key={k} value={k}>{STAY_LABEL[k]}</option>)}</select></label>
              <button disabled={busy} onClick={() => { if (window.confirm('Stop tracking this unit? Its checklist is removed, the property record is not touched.')) act({ action: 'remove', id: u.id }).then(() => setSelId(null)) }} style={{ ...sel, cursor: 'pointer', color: K.red }}>Stop tracking</button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 12px' }}>
            {u.links.property && <Chip label="Property" v={u.links.property} />}
            {u.links.tenant && <Chip label="Tenant" v={u.links.tenant} />}
            {u.links.lease && <Chip label="Lease" v={u.links.lease} />}
            {u.links.lastBooking && <Chip label="Last checkout" v={u.links.lastBooking} />}
            {u.links.nextBooking && <Chip label="Next check-in" v={u.links.nextBooking} />}
            {u.links.deals > 0 && <Chip label="Deals" v={String(u.links.deals)} />}
          </div>
          {u.checks.map(c => {
            const ok = c.status === 'ok', na = c.status === 'na'
            return (
              <div key={c.key} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '9px 0', borderTop: '1px solid #EDF2F9' }}>
                <button aria-label={ok ? 'Mark as not done' : 'Mark as done'} disabled={busy || na} onClick={() => act({ action: 'check', id: u.id, key: c.key, status: ok ? 'open' : 'ok' })} style={{ width: 22, height: 22, flex: '0 0 22px', borderRadius: 6, border: '1.5px solid ' + (ok ? K.green : na ? K.faint : c.due ? K.red : K.line), background: ok ? K.green : '#fff', color: '#fff', cursor: na ? 'default' : 'pointer', fontSize: 13, lineHeight: 1 }}>{ok ? '✓' : ''}</button>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, color: na ? K.faint : K.ink, textDecoration: na ? 'line-through' : 'none' }}>{c.label}{c.due && <span style={{ marginLeft: 8, fontSize: 11.5, fontFamily: MONO, color: K.red }}>{c.due}{c.task_id ? ' · task made' : ''}</span>}</div>
                  <div style={{ fontSize: 12, color: K.muted, lineHeight: 1.5, marginTop: 2 }}>{c.help}</div>
                  {ok && c.checked_at && <div style={{ fontSize: 11.5, color: K.faint, marginTop: 2 }}>Ticked {c.checked_at.slice(0, 10)}</div>}
                </div>
                <button disabled={busy} onClick={() => act({ action: 'check', id: u.id, key: c.key, status: na ? 'open' : 'na' })} style={{ ...sel, fontSize: 11.5, padding: '3px 8px', cursor: 'pointer', color: K.muted }}>{na ? 'Applies' : 'Not here'}</button>
              </div>
            )
          })}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 16 }}>
        <select value={pick} onChange={e => { setPick(e.target.value); const c = d.candidates.find(x => x.unit_kind + ':' + x.unit_ref === e.target.value); if (c) setPickType(c.stay_type) }} style={{ ...sel, flex: '1 1 260px' }}>
          <option value="">Add a unit to track…</option>
          {d.candidates.map(c => <option key={c.unit_kind + c.unit_ref} value={c.unit_kind + ':' + c.unit_ref}>{c.name}{c.unit_kind === 'property' ? ' (Properties)' : ' (Property Management)'}</option>)}
        </select>
        <select value={pickType} onChange={e => setPickType(e.target.value as StayType)} style={sel}>{(Object.keys(STAY_LABEL) as StayType[]).map(k => <option key={k} value={k}>{STAY_LABEL[k]}</option>)}</select>
        <button disabled={busy || !add} onClick={() => add && act({ action: 'add', unit_kind: add.unit_kind, unit_ref: add.unit_ref, stay_type: pickType }).then(() => setPick(''))} style={{ ...sel, cursor: add ? 'pointer' : 'default', background: add ? K.accent : '#fff', color: add ? '#fff' : K.faint, border: '1px solid ' + (add ? K.accent : K.line) }}>Start checklist</button>
      </div>
    </div>
  )
}
