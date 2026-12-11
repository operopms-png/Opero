'use client'
// NOVOURQ CYBER client report: the private link we give a client. Read only.
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'

const INK = '#1F3A5F', MUTED = '#5C6F86', LINE = '#DCE6F2'
const SEV: Record<string, string> = { critical: '#C62F3E', high: '#C62F3E', medium: '#B8750F', low: '#5C6F86' }
const STAT: Record<string, string> = { open: 'Open', fixed: 'Fixed', accepted: 'Risk accepted', in_progress: 'In progress', done: 'Done' }
const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export default function CyberReport() {
  const { token } = useParams() as { token: string }
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  useEffect(() => { fetch('/api/public/cyber-report?t=' + encodeURIComponent(token)).then(r => r.json()).then(j => j.error ? setErr(j.error) : setD(j)).catch(() => setErr('Could not load the report.')) }, [token])
  const box: React.CSSProperties = { background: '#fff', border: '1px solid ' + LINE, borderRadius: 12, padding: '18px 20px', marginTop: 16 }
  if (err) return <div style={{ maxWidth: 480, margin: '90px auto', textAlign: 'center', color: INK, fontFamily: 'Figtree, Arial, sans-serif' }}>This report link is not active. Please contact NOVOURQ CYBER.</div>
  if (!d) return <div style={{ textAlign: 'center', padding: 80, color: MUTED, fontFamily: 'Figtree, Arial, sans-serif' }}>Loading…</div>
  const open = d.findings.filter((f: any) => f.status === 'open')
  return (
    <div style={{ minHeight: '100vh', background: '#F3F8FE', padding: '28px 14px 48px', fontFamily: 'Figtree, Arial, sans-serif', color: INK }}>
      <meta name="robots" content="noindex" />
      <style>{`@media print{body{background:#fff}.np{display:none!important}}`}</style>
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <div style={{ background: '#0F1F3D', color: '#fff', borderRadius: 14, padding: '22px 24px' }}>
          <div style={{ fontSize: 12, letterSpacing: '0.14em', opacity: 0.75 }}>NOVOURQ CYBER</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>Security report for {d.client}</div>
          <div style={{ fontSize: 13.5, opacity: 0.85, marginTop: 6 }}>{d.kind}{d.signed_at ? ` · authorised ${fmt(d.signed_at)}` : ''}{d.expires_at ? ` · until ${fmt(d.expires_at)}` : ''}</div>
        </div>
        <div style={box}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>What we are covering</div>
          <div style={{ fontSize: 14, color: MUTED, lineHeight: 1.6 }}>{d.scope}</div>
          <div style={{ marginTop: 12, fontSize: 14 }}><b>{open.length}</b> open finding{open.length === 1 ? '' : 's'} · <b>{d.findings.filter((f: any) => f.status === 'fixed').length}</b> fixed</div>
        </div>
        <div style={box}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>Findings and how they get fixed</div>
          {!d.findings.length && <div style={{ fontSize: 14, color: MUTED }}>Nothing has been found so far.</div>}
          {d.findings.map((f: any, i: number) => (
            <div key={i} style={{ borderTop: i ? '1px solid ' + LINE : 'none', padding: '12px 0' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: SEV[f.severity] ?? MUTED, textTransform: 'capitalize' }}>{f.severity}</span>
                <span style={{ fontWeight: 600, flex: 1 }}>{f.title}</span>
                <span style={{ fontSize: 12.5, color: f.status === 'fixed' ? '#1E8E5A' : MUTED }}>{STAT[f.status] ?? f.status}</span>
              </div>
              {f.detail && <div style={{ fontSize: 13.5, color: MUTED, marginTop: 4, lineHeight: 1.55 }}>{f.detail}</div>}
              {f.remediation && <div style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.55 }}><b>How to fix it.</b> {f.remediation}</div>}
            </div>
          ))}
        </div>
        <div style={box}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>Work carried out</div>
          {!d.work.length && <div style={{ fontSize: 14, color: MUTED }}>No work recorded yet.</div>}
          {d.work.map((w: any, i: number) => (
            <div key={i} style={{ display: 'flex', gap: 10, padding: '8px 0', borderTop: i ? '1px solid ' + LINE : 'none', fontSize: 14 }}>
              <span style={{ flex: 1 }}>{w.title}</span>
              {w.due && w.status !== 'done' && <span style={{ color: MUTED, fontSize: 12.5 }}>due {fmt(w.due)}</span>}
              <span style={{ fontSize: 12.5, color: w.status === 'done' ? '#1E8E5A' : MUTED }}>{STAT[w.status] ?? w.status}</span>
            </div>
          ))}
        </div>
        <div className="np" style={{ textAlign: 'center', marginTop: 18 }}><button onClick={() => window.print()} style={{ background: INK, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13.5, cursor: 'pointer' }}>Print or save as PDF</button></div>
        <div style={{ textAlign: 'center', fontSize: 12, color: MUTED, marginTop: 14 }}>Prepared by NOVOURQ CYBER · {fmt(d.generated)} · Confidential</div>
      </div>
    </div>
  )
}
