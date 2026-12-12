'use client'
// Cyber Center → Business targets: the numbers that show whether NOVOURQ CYBER is becoming a business. All worked out from the client
// engagements and invoices already in the portal (Finance → Invoices is the source for money), never typed in a second time.
import React from 'react'
import { CYBER as K } from './Globe'
import { MILESTONES, ROADMAP, CATALOGUE } from '../../lib/cyber-business'
import type { CyberEngagement } from '../../lib/cyber-geo'
import type { RegItem } from '../../lib/cyber-programme'

const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + K.line, borderRadius: 12, boxShadow: '0 1px 2px rgba(31,58,95,0.04), 0 6px 18px rgba(31,58,95,0.05)' }
const gbp = (n: number) => '£' + Math.round(n).toLocaleString('en-GB')
const ST: Record<string, string> = { open: 'Not started', in_progress: 'In progress', done: 'Achieved' }

export function Business({ engagements, items, demo, busy, act }: { engagements: CyberEngagement[]; items: RegItem[]; demo: boolean; busy: boolean; act: (b: any) => Promise<any> }) {
  const active = engagements.filter(e => e.status === 'active')
  const rec = active.filter(e => e.billing === 'monthly' && e.fee)
  const mrr = rec.reduce((a, e) => a + (e.fee ?? 0), 0)
  const invoiced = engagements.reduce((a, e) => a + e.invoiced, 0), paid = engagements.reduce((a, e) => a + e.paid, 0)
  const value: Record<string, number> = { paying: engagements.filter(e => e.paid > 0).length, recurring: rec.length, mrr, clients: active.length }
  const metrics: [string, string][] = [['Monthly recurring revenue', gbp(mrr)], ['Annual recurring revenue', gbp(mrr * 12)], ['Active clients', String(active.length)], ['Recurring clients', String(rec.length)], ['Money outstanding', gbp(Math.max(0, invoiced - paid))], ['Paid to date', gbp(paid)]]
  const find = (title: string) => items.find(i => i.register === 'policies' && i.title === title)
  const tracked = ROADMAP.every(r => find(r.title))
  return (
    <div id="cyber-business" style={{ ...card, padding: '16px 18px', marginTop: 16 }}>
      <div style={{ fontFamily: MONO, fontSize: 14, color: K.ink, fontWeight: 500 }}>Business targets</div>
      <div style={{ fontSize: 12.5, color: K.muted, maxWidth: 720, lineHeight: 1.55, marginTop: 3 }}>Is NOVOURQ CYBER becoming a business? Worked out from the clients and invoices above. Recurring revenue matters more than one-off jobs: grow it first, and use contractors before permanent staff.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 14 }}>
        {metrics.map(([l, v]) => <div key={l} style={{ border: '1px solid ' + K.line, borderRadius: 10, padding: '10px 12px' }}><div style={{ fontFamily: MONO, fontSize: 11.5, color: K.muted }}>{l}</div><div style={{ fontFamily: MONO, fontSize: 20, color: K.ink, marginTop: 4 }}>{v}</div></div>)}
      </div>
      <div className="cy-low" style={{ marginTop: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', display: 'grid', gap: 16 }}>
        <div>
          <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, marginBottom: 8 }}>Growth milestones</div>
          {MILESTONES.map((m, i) => { const cur = value[m.metric], p = Math.min(1, cur / m.target); return (
            <div key={i} style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: K.ink }}><span>{m.label}</span><span style={{ fontFamily: MONO, color: p >= 1 ? K.green : K.muted }}>{m.money ? gbp(cur) + ' of ' + gbp(m.target) : cur + ' of ' + m.target}</span></div>
              <div style={{ height: 5, borderRadius: 3, background: '#E9EFF7', marginTop: 4 }}><div style={{ width: p * 100 + '%', height: '100%', borderRadius: 3, background: p >= 1 ? K.green : K.accent }} /></div>
            </div>) })}
          <div style={{ fontSize: 11.5, color: K.faint, marginTop: 4 }}>These are internal milestones, not promises of results.</div>
        </div>
        <div>
          <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, marginBottom: 8 }}>Credibility roadmap</div>
          {ROADMAP.map(r => { const it = find(r.title); return (
            <div key={r.title} style={{ padding: '7px 0', borderTop: '1px solid #EDF2F9' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: K.ink }}><span>{r.title}</span><span style={{ fontFamily: MONO, fontSize: 11.5, color: it?.status === 'done' ? K.green : it ? K.accent : K.faint }}>{it ? ST[it.status] : 'Not tracked'}</span></div>
              <div style={{ fontSize: 12, color: K.muted, marginTop: 2 }}>{r.note}</div>
            </div>) })}
          <button disabled={demo || busy || tracked} onClick={() => act({ action: 'roadmap' })} title="Adds these to Security programme, Policies and compliance. Move each one on there." style={{ marginTop: 10, padding: '8px 14px', borderRadius: 8, border: '1px solid ' + K.line, background: '#fff', color: K.ink, fontFamily: MONO, fontSize: 12.5, cursor: demo || busy || tracked ? 'not-allowed' : 'pointer', opacity: demo || busy || tracked ? 0.55 : 1 }}>{tracked ? 'Tracked in Security programme' : 'Track these in Security programme'}</button>
        </div>
      </div>
      <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, margin: '16px 0 6px' }}>Service price list (starting prices)</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: '2px 20px' }}>
        {CATALOGUE.map(s => <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: K.ink, padding: '5px 0', borderTop: '1px solid #EDF2F9' }}><span>{s.name}</span><span style={{ fontFamily: MONO, color: K.muted }}>{gbp(s.fee)}{s.billing === 'monthly' ? ' / month' : ''}</span></div>)}
      </div>
      <div style={{ fontSize: 11.5, color: K.faint, marginTop: 6 }}>Starting prices only. Final quotes depend on size, locations, integrations and third-party licence costs. Pick one when you add a client and the fee fills in.</div>
    </div>
  )
}
