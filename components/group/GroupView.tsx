'use client'
// Dashboard -> Group Performance / Group Finance. Reads /api/group and refreshes itself every minute.
import React, { useCallback, useEffect, useState } from 'react'
import { staffApi } from '../../lib/staff-api'
import { CrmPage, CrmHeader, Body, Loading, C } from '../crm/Page'

const card: React.CSSProperties = { background: '#fff', border: '1px solid #E4E9F2', borderRadius: 12, padding: 16 }
const fmt = (n: any, sym: string, money?: boolean) => (n === null || n === undefined ? 'Not recorded' : money ? `${sym}${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 })}` : typeof n === 'number' ? n.toLocaleString('en-GB') : n)

export default function GroupView({ mode }: { mode: 'performance' | 'finance' }) {
  const [g, setG] = useState<any>(null); const [err, setErr] = useState('')
  const load = useCallback(() => staffApi('/api/group').then(setG).catch(e => setErr(e.message)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const title = mode === 'performance' ? 'Group Performance' : 'Group Finance'
  const sub = mode === 'performance' ? 'Your divisions side by side for the last 90 days, from your own records.' : 'What your records show coming in, going out and owed over the last 90 days.'
  if (!g) return <CrmPage><CrmHeader title={title} subtitle={sub} />{err ? <Body><div style={{ color: C.red }}>{err}</div></Body> : <Loading />}</CrmPage>
  const s = g.symbol
  return (
    <CrmPage>
      <CrmHeader title={title} subtitle={sub} />
      <Body>
        {mode === 'performance' ? <>
          <div style={{ ...card, marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#101828' }}>Look first at</div>
            <div style={{ fontSize: 13.5, color: '#475467', marginTop: 4 }}>{g.first.length ? g.first.map((f: any) => `${f.name} (${f.attention} open pattern${f.attention === 1 ? '' : 's'})`).join(', ') : 'Nothing is flagged. The Holy Trinity checks every hour.'}</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
            {g.divisions.map((d: any) => (
              <div key={d.key} style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><div style={{ fontSize: 15, fontWeight: 700, color: '#101828' }}>{d.name}</div>{d.attention > 0 && <span style={{ fontSize: 11.5, color: '#B42318', fontWeight: 700 }}>{d.attention} to look at</span>}</div>
                {d.measures.map((m: any) => <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', borderTop: '1px solid #F2F4F7', fontSize: 13.5 }}><span style={{ color: '#667085' }}>{m.label}</span><b style={{ color: '#101828' }}>{fmt(m.value, s, m.money)}</b></div>)}
                {d.note && <div style={{ fontSize: 12, color: '#667085', marginTop: 8 }}>{d.note}</div>}
              </div>))}
          </div>
        </> : <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 14 }}>
            {[['Recorded in', g.finance.totalIn], ['Recorded out', g.finance.totalOut], ['Net recorded', g.finance.net]].map(([k, v]: any) => <div key={k} style={card}><div style={{ fontSize: 12, color: '#667085' }}>{k}</div><div style={{ fontSize: 22, fontWeight: 700, color: k === 'Net recorded' && v < 0 ? '#B42318' : '#101828' }}>{fmt(v, s, true)}</div></div>)}
          </div>
          {([['Coming in', g.finance.in], ['Going out', g.finance.out], ['Owed', g.finance.owed]] as [string, any[]][]).map(([h, rows]) => (
            <div key={h} style={{ ...card, marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#101828', marginBottom: 4 }}>{h}</div>
              {rows.map(r => <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', borderTop: '1px solid #F2F4F7', fontSize: 13.5 }}><span style={{ color: '#667085' }}>{r.label}</span><b>{fmt(r.value, s, true)}</b></div>)}
            </div>))}
        </>}
        <div style={{ fontSize: 12.5, color: '#667085', marginTop: 10, lineHeight: 1.5 }}>{g.notes.join(' ')} Where The Holy Trinity looks first is set by the patterns it finds in Staff Centre → The Holy Trinity → Command.</div>
      </Body>
    </CrmPage>
  )
}
