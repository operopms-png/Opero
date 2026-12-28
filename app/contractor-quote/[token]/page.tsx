'use client'
// Public page for a contractor to see a repair job and send their quote — no login. Reached only through the
// one-off link in the email from Staff Centre -> Operations -> Repairs (app/api/repairs/quote-portal).
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'

const NAVY = '#1B2F6E'
const box: React.CSSProperties = { border: '1px solid #D0D4E4', borderRadius: 6, padding: '10px 12px', fontSize: 14, fontFamily: 'inherit', width: '100%', boxSizing: 'border-box', outline: 'none' }

type Job = { title: string; description: string | null; category: string | null; photos: string[]; reported: string } | null

export default function ContractorQuotePage() {
  const params = useParams<{ token: string }>()
  const token = params?.token as string
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [contractor, setContractor] = useState('')
  const [job, setJob] = useState<Job>(null)
  const [amount, setAmount] = useState(''), [currency, setCurrency] = useState('GBP'), [note, setNote] = useState('')
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false)

  useEffect(() => {
    if (!token) return
    fetch(`/api/repairs/quote-portal?token=${encodeURIComponent(token)}`).then(r => r.json()).then(j => {
      if (j.error) { setError(j.error); return }
      setStatus(j.status); setContractor(j.contractor || ''); setJob(j.job)
      if (j.amount != null) { setAmount(String(j.amount)); setCurrency(j.currency || 'GBP'); setNote(j.note || '') }
    }).catch(() => setError('Could not load this job')).finally(() => setLoading(false))
  }, [token])

  const submit = async () => {
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/repairs/quote-portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, amount, currency, note }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not send your quote')
      setDone(true)
    } catch (e: any) { setError(e.message) }
    setBusy(false)
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F4F6FB', fontFamily: 'Figtree, Inter, -apple-system, sans-serif', padding: '40px 16px' }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap');`}</style>
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: NAVY, marginBottom: 18 }}>NOVOURQ</div>
        <div style={{ background: '#fff', border: '1px solid #D0D4E4', borderRadius: 12, padding: 28 }}>
          {loading && <div style={{ color: '#676879' }}>Loading…</div>}
          {!loading && error && !done && <div style={{ color: '#DF2F4A' }}>{error}</div>}
          {!loading && !error && job && (
            <>
              <h1 style={{ fontSize: 20, fontWeight: 600, color: NAVY, margin: '0 0 6px' }}>Quote request{contractor ? ` for ${contractor}` : ''}</h1>
              <div style={{ fontSize: 13, color: '#676879', marginBottom: 18 }}>No account needed — this link is only for this job.</div>
              <div style={{ background: '#EAF3FC', borderRadius: 8, padding: '14px 16px', marginBottom: 20 }}>
                <div style={{ fontSize: 16, fontWeight: 600, color: '#323338' }}>{job.title}</div>
                {job.category && <div style={{ fontSize: 12.5, color: '#1B2F6E', marginTop: 2 }}>{job.category}</div>}
                {job.description && <div style={{ fontSize: 13.5, color: '#323338', marginTop: 8, lineHeight: 1.5 }}>{job.description}</div>}
                {job.photos.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                    {job.photos.map((p, i) => <a key={i} href={p} target="_blank" rel="noreferrer"><img src={p} alt="" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 6, border: '1px solid #C9DEF3' }} /></a>)}
                  </div>
                )}
              </div>

              {done || status === 'selected' || status === 'rejected' ? (
                <div style={{ color: '#047857', fontWeight: 600 }}>
                  {done ? 'Your quote has been sent. The team will be in touch.' : status === 'selected' ? 'Your quote was chosen for this job — the team will be in touch to confirm.' : 'This job has gone to another contractor this time.'}
                </div>
              ) : (
                <>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: '#323338' }}>Your quote</label>
                  <div style={{ display: 'flex', gap: 8, margin: '6px 0 10px' }}>
                    <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="Amount" style={box} />
                    <select value={currency} onChange={e => setCurrency(e.target.value)} style={{ ...box, width: 90 }}>{['GBP', 'USD', 'EUR', 'JMD', 'CAD', 'AED'].map(c => <option key={c}>{c}</option>)}</select>
                  </div>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: '#323338' }}>Notes (optional)</label>
                  <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="What's included, when you could start…" style={{ ...box, resize: 'vertical', margin: '6px 0 16px' }} />
                  {error && <div style={{ color: '#DF2F4A', fontSize: 13, marginBottom: 10 }}>{error}</div>}
                  <button onClick={submit} disabled={busy} style={{ background: NAVY, color: '#fff', border: 0, borderRadius: 999, padding: '10px 22px', fontWeight: 600, fontSize: 14, cursor: busy ? 'wait' : 'pointer' }}>
                    {status === 'submitted' ? 'Update quote' : 'Send quote'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
