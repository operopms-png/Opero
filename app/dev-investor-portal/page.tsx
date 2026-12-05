'use client'
// Development Project Portal: where an investor signs in to see their project updates, milestones, progress,
// shared documents and their own payments. Reads /api/dev-investor, which returns only what the company shares.
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

const ACCENT = '#2F6DB5', INK = '#101828', MUTED = '#667085', LINE = '#E4E7EC'
const card = { background: '#fff', borderRadius: 14, border: `1px solid ${LINE}`, padding: 22, marginBottom: 18 } as const
const when = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date')
const nice = (s?: string | null) => String(s ?? '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())

export default function DevelopmentProjectPortal() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [signedOut, setSignedOut] = useState(false)
  useEffect(() => {
    let alive = true
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { if (alive) setSignedOut(true); return }
      const r = await fetch('/api/dev-investor', { headers: { Authorization: `Bearer ${session.access_token}` } })
      const j = await r.json().catch(() => ({}))
      if (!alive) return
      if (!r.ok) setErr(j.error || 'Could not load your projects.'); else setD(j)
    }
    load(); const t = setInterval(load, 60000); return () => { alive = false; clearInterval(t) }
  }, [])
  return (
    <div style={{ minHeight: '100vh', background: '#F7F8FA', fontFamily: "'Inter',sans-serif", padding: '40px 20px' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: ACCENT, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>NOVOURQ Developments</div>
        <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 700, color: INK }}>Development Project Portal</h1>
        <p style={{ fontSize: 14, color: MUTED, margin: '0 0 24px', lineHeight: 1.5 }}>Project updates, milestones, documents and your own payments. You only see what has been shared with you.</p>
        {signedOut && <div style={card}><a href="/login?redirect=/dev-investor-portal" style={{ color: ACCENT, fontWeight: 600 }}>Sign in</a> with the email address your investment is registered under.</div>}
        {err && <div style={{ ...card, color: '#B42318' }}>{err}</div>}
        {d && !d.projects.length && <div style={card}>No projects are linked to this email address yet. Ask your contact at the company to add this address to your investment.</div>}
        {d?.projects.map((p: any) => (
          <div key={p.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div><div style={{ fontSize: 20, fontWeight: 700, color: INK }}>{p.name}</div><div style={{ fontSize: 13, color: MUTED }}>{[p.location, nice(p.status)].filter(Boolean).join(' · ')}</div></div>
              {p.progress !== null && <div style={{ textAlign: 'right' }}><div style={{ fontSize: 22, fontWeight: 700, color: ACCENT }}>{p.progress}%</div><div style={{ fontSize: 12, color: MUTED }}>complete</div></div>}
            </div>
            {p.progress !== null && <div style={{ height: 8, background: '#EAECF0', borderRadius: 4, margin: '12px 0' }}><div style={{ width: `${Math.min(100, p.progress)}%`, height: 8, background: ACCENT, borderRadius: 4 }} /></div>}
            {p.description && <p style={{ fontSize: 14, color: '#344054', lineHeight: 1.5 }}>{p.description}</p>}
            <div style={{ fontSize: 12.5, color: MUTED }}>Start {when(p.start_date)} · Planned end {when(p.end_date)}</div>
            <h3 style={{ fontSize: 15, margin: '18px 0 6px', color: INK }}>Milestones</h3>
            {p.milestones.length ? p.milestones.map((m: any, n: number) => <div key={n} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderTop: `1px solid #F2F4F7`, fontSize: 13.5 }}><span>{m.name}</span><span style={{ color: m.status === 'completed' ? '#0E7C4A' : MUTED }}>{m.status === 'completed' ? 'Done' : `Due ${when(m.due_date)}`}</span></div>) : <div style={{ fontSize: 13, color: MUTED }}>No milestones shared yet.</div>}
            <h3 style={{ fontSize: 15, margin: '18px 0 6px', color: INK }}>Documents</h3>
            {p.documents.length ? p.documents.map((x: any, n: number) => <div key={n} style={{ padding: '7px 0', borderTop: `1px solid #F2F4F7`, fontSize: 13.5 }}><a href={x.url} target="_blank" rel="noreferrer" style={{ color: ACCENT }}>{x.name}</a> <span style={{ color: MUTED }}>{nice(x.type)}</span></div>) : <div style={{ fontSize: 13, color: MUTED }}>No documents shared yet.</div>}
            {p.my.map((i: any, n: number) => (
              <div key={n}>
                <h3 style={{ fontSize: 15, margin: '18px 0 6px', color: INK }}>Your investment</h3>
                <div style={{ fontSize: 13.5, color: '#344054' }}>{i.investment_amount ? `Invested ${Number(i.investment_amount).toLocaleString('en-GB')}` : 'Amount not recorded'}{i.equity_percentage ? ` · ${i.equity_percentage}% equity` : ''}</div>
                {i.payments.map((x: any, k: number) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #F2F4F7', fontSize: 13.5 }}><span>{when(x.date)}{x.note ? ` · ${x.note}` : ''}</span><b>{Number(x.amount).toLocaleString('en-GB')}</b></div>)}
              </div>))}
          </div>))}
      </div>
    </div>
  )
}
