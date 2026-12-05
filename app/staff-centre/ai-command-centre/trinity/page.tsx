'use client'
// AI Command Centre -> Trinity: one front door to the three parts of the AI. Strategy (Chief of Staff, Portfolio), Operations (the agents and
// workflows) and Autonomy (watchers, alerts, escalation). Every number comes from the same records as the pages it links to; nothing here acts on its own.
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { staffApi } from '../../../../lib/staff-api'
import TrinityShield from '../../../../components/ai/TrinityShield'
import TrinityControls from '../../../../components/ai/TrinityControls'
import TrinityAgents from '../../../../components/ai/TrinityAgents'
import { commanderOf, COMMANDERS } from '../../../../lib/trinity-commanders'

const BASE = '/staff-centre/ai-command-centre'
const NAVY = '#14264A', INK = '#101828', MUTED = '#667085', LINE = '#E4E9F2'
const when = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const NAME: Record<string, string> = { marketing_posts: 'Marketing', sales_followup: 'Sales', guest: 'Guest agent', cleaning: 'Cleaning', maintenance: 'Maintenance', revenue: 'Pricing', owner: 'Owner' }

export default function Trinity() {
  const [ro, setRo] = useState<any[]>([]); const [o, setO] = useState<any>(null); const [cn, setCn] = useState<{ approvals: number; alerts: number } | null>(null); const [act, setAct] = useState<any[]>([]); const [err, setErr] = useState('')
  useEffect(() => { const rl = () => staffApi<{ entries: any[] }>('/api/trinity/agents').then(d => setRo(d.entries || [])).catch(() => {}); rl(); const ti = setInterval(rl, 30000); return () => clearInterval(ti) }, [])
  useEffect(() => { staffApi('/api/ai-overview').then(setO).catch(e => setErr(e.message)); staffApi<{ approvals: number; alerts: number }>('/api/ai-overview?counts=1').then(setCn).catch(() => {}); staffApi<{ items: any[] }>('/api/ai-activity').then(d => setAct(d.items || [])).catch(() => {}) }, [])
  const rs = (k: string) => { const e = ro.find(x => x.key === k); return e ? `${e.workersOn} of ${e.workersTotal} workers on · ${e.waiting} waiting` : '' }
  const parts = [
    { k: 'Father', role: 'Strategy', text: 'Understands the whole business and ranks what matters today.', stat: rs('father') || 'Business view', links: [[BASE + '/chief', 'Chief of Staff'], [BASE + '/portfolio', 'Portfolio'], [BASE + '/snapshot', 'Snapshot']] },
    { k: 'Son', role: 'Operations', text: 'Runs the work: maintenance, guests, cleaning, invoices and matching.', stat: rs('son') || (o ? `${o.agentsOn} of ${o.agentsTotal} skills on` : '…'), links: [[BASE + '/agent-pool', 'Agent Pool'], [BASE + '/workflows', 'Workflows'], [BASE + '/agents', 'Skills']] },
    { k: 'Holy Ghost', role: 'Autonomy', text: 'You in AI form. Decides waiting drafts the way you would, watches in the background and alerts you before problems grow. Also the voice button at the bottom right.', stat: cn ? `${cn.alerts} unread alert${cn.alerts === 1 ? '' : 's'}${rs('ghost') ? ' · ' + rs('ghost') : ''}` : '…', links: [[BASE + '/alerts', 'Alerts'], [BASE + '/escalation', 'Escalation rules'], [BASE + '/morning', 'Morning brief']] },
  ]
  return (
    <div style={{ padding: '28px 30px 40px', maxWidth: 1000 }}>
      <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: INK }}>The Holy Trinity</h1>
      <p style={{ margin: '6px 0 18px', fontSize: 14, color: MUTED, maxWidth: 640, lineHeight: 1.5 }}>Three parts of the AI, one place. They read the same company records, they only propose, and a person approves anything that changes money, contracts or messages.</p>
      {err && <div style={{ color: '#B42318', marginBottom: 12 }}>{err}</div>}
      <div style={{ background: NAVY, color: '#fff', borderRadius: 14, padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 11.5, letterSpacing: '.08em', textTransform: 'uppercase', color: '#9FB4E0' }}>
          <span>Trinity command</span><span style={{ color: '#7BE0A8' }}>{cn ? `${cn.approvals} waiting for approval` : 'Loading'}</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 12, margin: '14px 0' }}>
          {parts.map(p => <div key={p.k} style={{ background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.14)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11.5, letterSpacing: '.08em', textTransform: 'uppercase', color: '#9FB4E0' }}>{p.role}</div>
            <div style={{ fontSize: 20, fontWeight: 700, margin: '2px 0 6px' }}>{p.k}</div>
            <div style={{ fontSize: 13, color: '#D6E0F5', lineHeight: 1.45, minHeight: 56 }}>{p.text}</div>
            <div style={{ fontSize: 13, fontWeight: 600, margin: '8px 0' }}>{p.stat}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{p.links.map(([h, l]) => <Link key={h} href={h} style={{ fontSize: 12, color: '#fff', border: '1px solid rgba(255,255,255,.3)', borderRadius: 14, padding: '3px 10px', textDecoration: 'none' }}>{l}</Link>)}</div>
          </div>)}
        </div>
        <Link href={BASE + '/ask-grok'} style={{ display: 'block', background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)', borderRadius: 10, padding: '12px 14px', color: '#D6E0F5', fontSize: 14, textDecoration: 'none' }}>Ask The Holy Trinity to analyse the property portfolio…</Link>
      </div>
      <TrinityAgents />
      <TrinityControls />
      <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: '18px 14px', margin: '16px 0 0' }}>
        <div style={{ maxWidth: 520, margin: '0 auto' }}><TrinityShield /></div>
        <p style={{ fontSize: 12.5, color: MUTED, textAlign: 'center', margin: '8px 0 0' }}>The Shield of the Trinity: Father, Son and Holy Ghost are each God, and none is another.</p>
      </div>
      <h2 style={{ fontSize: 17, margin: '24px 0 8px', color: INK }}>What happened lately</h2>
      <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12 }}>
        {act.length === 0 ? <div style={{ padding: 16, fontSize: 13.5, color: MUTED }}>No activity yet. When an agent drafts something and a person decides, it shows here in order.</div> : act.slice(0, 8).map((i, n) =>
          <div key={n} style={{ display: 'flex', gap: 14, padding: '10px 14px', borderTop: n ? `1px solid ${LINE}` : 0, fontSize: 13.5, flexWrap: 'wrap' }}>
            <span style={{ color: MUTED, minWidth: 118 }}>{when(i.at)}</span><b style={{ minWidth: 100 }}>{NAME[i.agent] ?? i.agent}<span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: MUTED }}>{COMMANDERS[commanderOf(i.agent)].name}</span></b><span style={{ flex: 1, minWidth: 160 }}>{i.text}</span></div>)}
      </div>
      <p style={{ fontSize: 12.5, color: MUTED, marginTop: 10 }}>Full detail and who decided is in Activity log. Anything that spends money, changes a contract or sends a message waits in Approvals.</p>
    </div>
  )
}
