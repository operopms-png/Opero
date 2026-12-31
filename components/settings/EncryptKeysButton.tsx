'use client'
// TEMPORARY (BUG-002): one press encrypts every saved integration key. Admin only. Remove after it has been run.
import React, { useState } from 'react'
import { staffApi } from '@/lib/staff-api'
import { useRole } from '@/lib/useRole'

export default function EncryptKeysButton() {
  const { isPlatformOwner, loading } = useRole()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true); setMsg('')
    try {
      const r: any = await staffApi('/api/integrations/migrate-secrets', {})
      const done = Object.entries(r.encrypted || {}).map(([k, v]) => `${k}: ${v}`).join('\n')
      setMsg('Done.\n' + (done || 'Nothing left to encrypt.'))
    } catch (e: any) { setMsg('Stopped: ' + e.message) }
    setBusy(false)
  }
  if (loading || !isPlatformOwner) return null
  return (
    <div style={{ border: '1px solid #E4E7EC', borderRadius: 10, padding: 14, marginBottom: 20, background: '#F6F8FB' }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: '#16233F' }}>Encrypt saved keys (admins only)</div>
      <div style={{ fontSize: 12.5, color: '#667085', margin: '4px 0 10px' }}>Scrambles every saved connection key once. Safe to press again. Shows counts only, never the keys.</div>
      <button onClick={run} disabled={busy} style={{ border: 0, background: '#1B2F6E', color: '#fff', borderRadius: 8, padding: '9px 16px', fontWeight: 600, fontSize: 13.5, cursor: 'pointer' }}>{busy ? 'Working…' : 'Encrypt now'}</button>
      {msg && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, color: '#16233F', margin: '10px 0 0' }}>{msg}</pre>}
    </div>
  )
}
