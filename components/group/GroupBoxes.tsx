'use client'
// Dashboard -> the Group Performance and Group Finance boxes. Same figures as the full pages (/api/group), short form, refreshed every minute.
// Admins only: anyone else gets a 403 from the API and sees nothing here.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { staffApi } from '../../lib/staff-api'

const box: React.CSSProperties = { background: '#FBFDFF', border: '1px solid #D6E3F5', borderRadius: 16, padding: 16, boxShadow: '0 6px 18px rgba(47,91,214,.07)', minWidth: 0 }
const tile: React.CSSProperties = { border: '1px solid #E1EAF7', borderRadius: 10, padding: '9px 10px', minWidth: 0 }
const head: React.CSSProperties = { fontSize: 13, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#34508A', margin: '18px 0 10px' }
const pill: React.CSSProperties = { fontSize: 10, color: '#2F6DB5', background: '#E3F4FC', borderRadius: 8, padding: '2px 7px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }
const link: React.CSSProperties = { display: 'block', textAlign: 'center', border: '1px solid #BCD0EE', color: '#2F5BD6', borderRadius: 10, padding: 9, fontSize: 13, fontWeight: 600, background: '#F4F8FF', textDecoration: 'none', marginTop: 10 }
const fmt = (n: any, sym: string, money?: boolean) => (n === null || n === undefined ? 'Not recorded' : money ? `${sym}${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 })}` : typeof n === 'number' ? n.toLocaleString('en-GB') : n)

export default function GroupBoxes() {
  const [g, setG] = useState<any>(null)
  const load = useCallback(() => staffApi('/api/group').then(setG).catch(() => setG(null)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  if (!g?.finance || !g?.divisions) return null
  const s = g.symbol
  const lines = [...(g.finance.in ?? []), ...(g.finance.out ?? [])].filter((r: any) => r.value !== null && r.value !== undefined && Number(r.value) !== 0).slice(0, 4)
  const first = (g.first ?? []).map((f: any) => `${f.name} (${f.attention} open pattern${f.attention === 1 ? '' : 's'})`).join(', ')
  return (
    <>
      <h2 style={head}>Group Performance</h2>
      <div style={box}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}><div style={{ fontSize: 16, fontWeight: 700, color: '#14264A' }}>Group Performance</div><span style={pill}>90 days</span></div>
        <div style={{ fontSize: 12, color: '#667A9A', margin: '2px 0 10px' }}>Your divisions side by side, from your own records.</div>
        <div style={{ background: '#EEF4FD', borderRadius: 10, padding: '9px 11px', fontSize: 13, marginBottom: 10, color: '#14264A' }}>
          <div style={{ fontSize: 11, color: '#667A9A', textTransform: 'uppercase', letterSpacing: '.05em', fontWeight: 700 }}>Look first at</div>
          {first || 'Nothing is flagged.'}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8 }}>
          {g.divisions.slice(0, 6).map((d: any) => {
            const m = d.measures?.[0]
            return (
              <div key={d.key} style={tile}>
                <div style={{ fontSize: 12, color: '#667A9A' }}>{d.name}{d.attention > 0 && <span style={{ color: '#A8321F', fontWeight: 700 }}> · {d.attention}</span>}</div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2, color: '#14264A' }}>{m ? fmt(m.value, s, m.money) : 'Not recorded'}</div>
                {m && <div style={{ fontSize: 11, color: '#99AABB' }}>{m.label}</div>}
              </div>
            )
          })}
        </div>
        <Link href="/staff-centre/group-performance" style={link}>View all divisions</Link>
      </div>

      <h2 style={head}>Group Finance</h2>
      <div style={box}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}><div style={{ fontSize: 16, fontWeight: 700, color: '#14264A' }}>Group Finance</div><span style={pill}>90 days</span></div>
        <div style={{ fontSize: 12, color: '#667A9A', margin: '2px 0 10px' }}>What your records show coming in, going out and owed.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8, marginBottom: 8 }}>
          {[['In', g.finance.totalIn], ['Out', g.finance.totalOut], ['Net', g.finance.net]].map(([k, v]: any) => (
            <div key={k} style={tile}><div style={{ fontSize: 11, color: '#667A9A' }}>{k}</div><div style={{ fontSize: 16, fontWeight: 800, marginTop: 2, color: k === 'Net' && Number(v) < 0 ? '#A8321F' : '#14264A' }}>{fmt(v, s, true)}</div></div>
          ))}
        </div>
        {lines.map((r: any) => <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, padding: '7px 0', borderTop: '1px solid #E8EFF9' }}><span style={{ color: '#667A9A' }}>{r.label}</span><b style={{ color: '#14264A' }}>{fmt(r.value, s, true)}</b></div>)}
        <Link href="/staff-centre/group-finance" style={link}>View full finance</Link>
        <div style={{ fontSize: 11, color: '#8A9BB8', marginTop: 8 }}>Nothing is estimated beyond what is labelled.</div>
      </div>
    </>
  )
}
