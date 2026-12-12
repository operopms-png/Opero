'use client'
// NOVOURQ CYBER client portal. A client signs in and sees only their own engagement: what we cover, findings and how each gets fixed,
// the work being done and their invoices. Read only. The platform owner can open any client's view with ?engagement=<id> to see exactly what the client sees.
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { ownerFetch } from '../../lib/platform-fetch'

const INK = '#1F3A5F', MUTED = '#5C6F86', FAINT = '#8EA3BE', LINE = '#DCE6F2', ACCENT = '#3B7DD8', RED = '#C62F3E', AMBER = '#B8750F', GREEN = '#1E8E5A'
const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + LINE, borderRadius: 12, boxShadow: '0 1px 2px rgba(31,58,95,0.04), 0 6px 18px rgba(31,58,95,0.05)' }
const SEV: Record<string, string> = { critical: RED, high: RED, medium: AMBER, low: MUTED }
const STAT: Record<string, string> = { open: 'Open', fixed: 'Fixed', accepted: 'Risk accepted', in_progress: 'In progress', done: 'Done' }
const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const money = (n: number, c: string) => (c === 'GBP' ? '£' : c + ' ') + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const TABS = ['Overview', 'Findings', 'Work', 'Invoices']

function Inner() {
  const sp = useSearchParams()
  const preview = sp.get('engagement')
  const [engs, setEngs] = useState<any[] | null>(null)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState(0)
  const [tab, setTab] = useState('Overview')

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { window.location.href = '/login'; return }
      try {
        if (preview) {
          const r = await ownerFetch('/api/platform/cyber?preview=' + encodeURIComponent(preview))
          if (!r.ok) { setErr('Only the platform owner can preview a client portal.'); return }
          setEngs(r.data.engagements ?? [])
        } else {
          const r = await fetch('/api/cyber-client', { headers: { Authorization: 'Bearer ' + session.access_token } })
          if (!r.ok) { setErr('We could not load your portal. Please sign in again.'); return }
          setEngs((await r.json()).engagements ?? [])
        }
      } catch { setErr('We could not load your portal. Please try again.') }
    })()
  }, [preview])

  const e = engs?.[sel]
  const openF = (e?.findings ?? []).filter((f: any) => f.status === 'open')
  const sevCount = (s: string) => openF.filter((f: any) => f.severity === s).length

  return (
    <div style={{ minHeight: '100vh', background: '#F3F8FE', fontFamily: 'Figtree, Arial, sans-serif', color: INK }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');`}</style>
      {preview && <div style={{ background: '#FFF3E3', color: AMBER, fontSize: 13, padding: '8px 16px', textAlign: 'center' }}>You are viewing this as the client sees it. <a href="/staff-centre/platform/cyber" style={{ color: AMBER, fontWeight: 600 }}>Back to Cyber Center</a></div>}
      <div style={{ background: '#0F1F3D', color: '#fff', padding: '16px 20px' }}>
        <div style={{ maxWidth: 940, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div><div style={{ fontSize: 12, letterSpacing: '0.16em', opacity: 0.75 }}>NOVOURQ CYBER</div><div style={{ fontSize: 20, fontWeight: 700, marginTop: 2 }}>Client portal</div></div>
          {!preview && <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/login' }} style={{ background: 'transparent', color: '#fff', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 8, padding: '7px 14px', fontSize: 13, cursor: 'pointer' }}>Sign out</button>}
        </div>
      </div>
      <div style={{ maxWidth: 940, margin: '0 auto', padding: '20px 16px 48px' }}>
        {err && <div style={{ ...card, padding: 20, color: RED }}>{err}</div>}
        {!err && !engs && <div style={{ textAlign: 'center', padding: 60, color: MUTED }}>Loading…</div>}
        {!err && engs && !e && <div style={{ ...card, padding: 22, color: MUTED }}>No NOVOURQ CYBER service is linked to this login yet. Please contact your NOVOURQ CYBER representative.</div>}
        {e && (<>
          {engs!.length > 1 && <select value={sel} onChange={x => { setSel(Number(x.target.value)); setTab('Overview') }} style={{ marginBottom: 12, padding: '8px 10px', borderRadius: 8, border: '1px solid ' + LINE }}>{engs!.map((x, i) => <option key={x.id} value={i}>{x.client}: {x.kind}</option>)}</select>}
          <div style={{ fontSize: 22, fontWeight: 700 }}>{e.client}</div>
          <div style={{ fontSize: 13.5, color: MUTED, marginTop: 2 }}>{e.kind}{e.signed_at ? ` · authorised ${fmt(e.signed_at)}` : ''}{e.expires_at ? ` · until ${fmt(e.expires_at)}` : ''}</div>
          <div style={{ display: 'flex', gap: 6, margin: '16px 0', flexWrap: 'wrap' }}>
            {TABS.map(t => <button key={t} onClick={() => setTab(t)} style={{ padding: '7px 16px', borderRadius: 999, border: '1px solid ' + (tab === t ? ACCENT : LINE), background: tab === t ? ACCENT : '#fff', color: tab === t ? '#fff' : INK, fontSize: 13.5, cursor: 'pointer' }}>{t}</button>)}
          </div>

          {tab === 'Overview' && (<div style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
              {[['Open findings', openF.length, openF.length ? AMBER : GREEN], ['Critical or high', sevCount('critical') + sevCount('high'), sevCount('critical') + sevCount('high') ? RED : GREEN], ['Fixed', (e.findings).filter((f: any) => f.status === 'fixed').length, GREEN], ['Work in progress', (e.work).filter((w: any) => w.status !== 'done').length, ACCENT]].map(([l, v, c]) => (
                <div key={l as string} style={{ ...card, padding: '12px 14px' }}><div style={{ fontFamily: MONO, fontSize: 11.5, color: MUTED }}>{l}</div><div style={{ fontFamily: MONO, fontSize: 26, color: c as string, marginTop: 4 }}>{v}</div></div>))}
            </div>
            <div style={{ ...card, padding: '16px 18px' }}><div style={{ fontWeight: 700, marginBottom: 6 }}>What we are covering</div><div style={{ fontSize: 14, color: MUTED, lineHeight: 1.6, overflowWrap: 'anywhere' }}>{e.scope}</div></div>
            {openF.length > 0 && <div style={{ ...card, padding: '16px 18px' }}><div style={{ fontWeight: 700, marginBottom: 8 }}>Needs attention</div>{openF.filter((f: any) => f.severity === 'critical' || f.severity === 'high').slice(0, 4).map((f: any, i: number) => <div key={i} style={{ fontSize: 14, padding: '6px 0', borderTop: i ? '1px solid ' + LINE : 'none' }}><span style={{ color: SEV[f.severity], fontWeight: 700, textTransform: 'capitalize' }}>{f.severity}</span> · {f.title}</div>)}{!openF.some((f: any) => f.severity === 'critical' || f.severity === 'high') && <div style={{ fontSize: 14, color: MUTED }}>Nothing critical or high is open.</div>}</div>}
          </div>)}

          {tab === 'Findings' && <div style={{ ...card, padding: '16px 18px' }}>
            {!e.findings.length && <div style={{ color: MUTED, fontSize: 14 }}>Nothing has been found so far.</div>}
            {e.findings.map((f: any, i: number) => (
              <div key={i} style={{ borderTop: i ? '1px solid ' + LINE : 'none', padding: '12px 0' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}><span style={{ fontSize: 12, fontWeight: 700, color: SEV[f.severity] ?? MUTED, textTransform: 'capitalize' }}>{f.severity}</span><span style={{ fontWeight: 600, flex: 1 }}>{f.title}</span><span style={{ fontSize: 12.5, color: f.status === 'fixed' ? GREEN : MUTED }}>{STAT[f.status] ?? f.status}</span></div>
                {f.detail && <div style={{ fontSize: 13.5, color: MUTED, marginTop: 4, lineHeight: 1.55 }}>{f.detail}</div>}
                {f.remediation && <div style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.55 }}><b>How to fix it.</b> {f.remediation}</div>}
              </div>))}
          </div>}

          {tab === 'Work' && <div style={{ ...card, padding: '16px 18px' }}>
            {!e.work.length && <div style={{ color: MUTED, fontSize: 14 }}>No work recorded yet.</div>}
            {e.work.map((w: any, i: number) => <div key={i} style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: i ? '1px solid ' + LINE : 'none', fontSize: 14, flexWrap: 'wrap' }}><span style={{ flex: 1 }}>{w.title}</span>{w.due && w.status !== 'done' && <span style={{ color: MUTED, fontSize: 12.5 }}>due {fmt(w.due)}</span>}<span style={{ fontSize: 12.5, color: w.status === 'done' ? GREEN : MUTED }}>{STAT[w.status] ?? w.status}</span></div>)}
          </div>}

          {tab === 'Invoices' && <div style={{ ...card, padding: '16px 18px' }}>
            {!e.invoices.length && <div style={{ color: MUTED, fontSize: 14 }}>No invoices yet.</div>}
            {e.invoices.map((v: any, i: number) => <div key={i} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: i ? '1px solid ' + LINE : 'none', fontSize: 14, alignItems: 'center', flexWrap: 'wrap' }}><span style={{ fontFamily: MONO }}>{v.number}</span><span style={{ flex: 1, color: MUTED }}>{fmt(v.issue_date)}{v.due_date && v.status !== 'paid' ? ` · due ${fmt(v.due_date)}` : ''}</span><span style={{ fontFamily: MONO }}>{money(v.total, v.currency)}</span><span style={{ fontSize: 12.5, color: v.status === 'paid' ? GREEN : AMBER }}>{v.status === 'paid' ? 'Paid' : 'Awaiting payment'}</span><a href={`/invoice/${v.token}`} target="_blank" rel="noreferrer" style={{ color: ACCENT, fontSize: 13 }}>View</a></div>)}
          </div>}
          <div style={{ textAlign: 'center', fontSize: 12, color: FAINT, marginTop: 20 }}>NOVOURQ CYBER · Confidential. This portal shows only your own service.</div>
        </>)}
      </div>
    </div>
  )
}
export default function CyberPortal() { return <Suspense fallback={null}><Inner /></Suspense> }
