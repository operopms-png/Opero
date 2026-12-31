'use client'
// Settings -> App Access: type an email and see which area of the NOVOURQ app that person opens, and what is missing.
import { useState } from 'react'
import { staffApi } from '@/lib/staff-api'

type Access = { email: string; name: string; hasLogin: boolean; lands: string; roles: { role: string; label: string; why: string }[]; notes: string[] }
const card: React.CSSProperties = { background: '#fff', border: '1px solid #E4E7EC', borderRadius: 12, padding: 22, marginBottom: 18 }

export default function AppAccessPanel() {
  const [email, setEmail] = useState('')
  const [res, setRes] = useState<Access | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function check() {
    setErr(''); setRes(null); setBusy(true)
    try { setRes(await staffApi<Access>(`/api/app-access?email=${encodeURIComponent(email.trim())}`)) } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div style={{ maxWidth: 760 }}>
      <h2 style={{ fontSize: 20, fontWeight: 700, color: '#323338', margin: '0 0 4px' }}>App Access</h2>
      <div style={{ fontSize: 13, color: '#667085', marginBottom: 20 }}>Everyone signs in to the NOVOURQ app the same way, and it opens the right area from the records linked to their email. Type an email to see where it lands and what is missing. Nothing is changed.</div>
      <div style={card}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') check() }} type="email" inputMode="email" autoCapitalize="none" placeholder="name@example.com" aria-label="Email to check"
            style={{ flex: '1 1 240px', minWidth: 0, border: '1px solid #D0D5DD', borderRadius: 8, padding: '9px 12px', fontSize: 14, fontFamily: 'inherit' }} />
          <button onClick={check} disabled={busy || !email.trim()} style={{ border: 0, background: '#2F6DB5', color: '#fff', borderRadius: 8, padding: '9px 18px', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', opacity: busy || !email.trim() ? 0.6 : 1 }}>{busy ? 'Checking…' : 'Check'}</button>
        </div>
        {err && <div role="alert" style={{ color: '#B42318', fontSize: 13, marginTop: 12 }}>{err}</div>}
      </div>
      {res && (
        <div style={card}>
          <div style={{ fontSize: 13, color: '#667085' }}>{res.name ? `${res.name} · ` : ''}{res.email}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#1B2F6E', margin: '6px 0 14px' }}>Opens: {res.roles.find(r => r.role === res.lands)?.label}</div>
          {res.roles.map((r, n) => (
            <div key={r.role} style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: n ? '1px solid #E4E7EC' : 0, alignItems: 'baseline' }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#323338', minWidth: 120 }}>{r.label}</span>
              <span style={{ fontSize: 13, color: '#667085', flex: 1, minWidth: 0 }}>{r.why}</span>
            </div>
          ))}
          <div style={{ fontSize: 13, color: '#344054', marginTop: 12 }}>Portal login: <b>{res.hasLogin ? 'yes' : 'not yet'}</b></div>
          {res.notes.length > 0 && <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 13, color: '#344054', lineHeight: 1.6 }}>{res.notes.map(t => <li key={t}>{t}</li>)}</ul>}
        </div>
      )}
    </div>
  )
}
