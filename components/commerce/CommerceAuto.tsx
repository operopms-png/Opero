'use client'
// NOVOURQ Commerce automation screens: Import and Research, Activity (what the sync did), and the automation switches.
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const box: React.CSSProperties = { padding: '20px 28px', display: 'grid', gap: 14, maxWidth: 760 }
const inp: React.CSSProperties = { width: '100%', padding: '9px 11px', border: '1px solid #D0D5DD', borderRadius: 8, fontSize: 14, boxSizing: 'border-box', background: '#fff' }
const btn: React.CSSProperties = { padding: '10px 16px', background: '#1D4E89', color: '#fff', border: 0, borderRadius: 8, fontWeight: 600, cursor: 'pointer', width: 'fit-content' }
const m = (n: any) => (n == null ? '—' : `£${Number(n).toFixed(2)}`)

async function post(body: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/api/commerce', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify(body) })
  return r.json()
}

export function ImportResearch({ suppliers, readOnly }: { suppliers: any[]; readOnly: boolean }) {
  const [source, setSource] = useState('Wholesale')
  const [supplier, setSupplier] = useState('')
  const [text, setText] = useState('')
  const [rows, setRows] = useState<any[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const items = () => text.split(/[\s,]+/).map(s => s.trim()).filter(Boolean)
  async function research() {
    setBusy(true); setMsg(''); setRows([])
    const r = await post({ action: 'research', source, supplier_id: supplier || undefined, items: items() })
    setBusy(false)
    if (!r.ok) { setMsg(r.error); return }
    setRows(r.rows)
  }
  async function importAll() {
    setBusy(true); setMsg('')
    const out: string[] = []
    for (const ref of items().slice(0, 15)) {
      const r = await post({ action: 'import', source, supplier_id: supplier || undefined, ref })
      out.push(r.ok ? r.summary : `${ref}: ${r.error}`)
    }
    setBusy(false); setMsg(out.join('\n'))
  }
  return (
    <div style={box}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <select value={source} onChange={e => setSource(e.target.value)} style={inp}><option>Wholesale</option><option>Amazon</option></select>
        <select value={supplier} onChange={e => setSupplier(e.target.value)} style={inp} disabled={source === 'Amazon'}><option value="">Supplier (wholesale only)</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={5} placeholder={source === 'Amazon' ? 'Amazon ASINs, one per line' : 'Supplier SKUs, one per line'} style={inp} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={research} disabled={busy || !items().length} style={btn}>{busy ? 'Working…' : 'Research profit'}</button>
        {!readOnly && <button onClick={importAll} disabled={busy || !items().length} style={{ ...btn, background: '#fff', color: '#1D4E89', border: '1px solid #1D4E89' }}>Import as drafts</button>}
      </div>
      {msg && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, color: '#475467', margin: 0, fontFamily: 'inherit' }}>{msg}</pre>}
      {rows.length > 0 && (
        <div style={{ border: '1px solid #E4E7EC', borderRadius: 8, overflow: 'hidden', background: '#fff' }}>
          {rows.map((r, k) => (
            <div key={k} style={{ padding: '10px 12px', borderTop: k ? '1px solid #E4E7EC' : 0, fontSize: 13 }}>
              <div style={{ fontWeight: 600 }}>{r.title || r.input}</div>
              <div style={{ color: '#667085' }}>Cost {m(r.cost)} · eBay typical {m(r.ebayMedian)} · {r.sellers ?? '—'} listings · profit <b style={{ color: (r.profit ?? 0) > 0 ? '#067647' : '#B42318' }}>{m(r.profit)}</b>{r.marginPct != null ? ` (${r.marginPct}%)` : ''}</div>
              <div style={{ color: '#344054' }}>{r.verdict}</div>
            </div>
          ))}
          <div style={{ padding: '8px 12px', fontSize: 12, color: '#667085', background: '#F9FAFB' }}>eBay prices are what sellers are asking today, not what items sold for.</div>
        </div>
      )}
    </div>
  )
}

export function Activity({ userId, readOnly }: { userId: string; readOnly: boolean }) {
  const [rows, setRows] = useState<any[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => {
    const { data } = await supabase.from('commerce_sync_log').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(80)
    setRows(data ?? [])
  }
  useEffect(() => { if (!userId) return; load(); const t = setInterval(load, 30000); return () => clearInterval(t) /* eslint-disable-next-line */ }, [userId])
  async function run() { setBusy(true); setMsg(''); const r = await post({ action: 'sync' }); setBusy(false); setMsg(r.ok ? r.summary : r.error); load() }
  return (
    <div style={box}>
      <div style={{ fontSize: 13, color: '#475467', lineHeight: 1.5 }}>The automation runs every 30 minutes by itself. Everything it does is listed here, newest first.</div>
      {!readOnly && <button onClick={run} disabled={busy} style={btn}>{busy ? 'Running…' : 'Run now'}</button>}
      {msg && <div style={{ fontSize: 13, color: '#344054' }}>{msg}</div>}
      <div style={{ border: '1px solid #E4E7EC', borderRadius: 8, background: '#fff' }}>
        {rows.length === 0 && <div style={{ padding: 14, fontSize: 13, color: '#667085' }}>Nothing yet. Once eBay and a supplier are connected, each action appears here.</div>}
        {rows.map((r, k) => (
          <div key={r.id} style={{ padding: '9px 12px', borderTop: k ? '1px solid #E4E7EC' : 0, fontSize: 13, display: 'flex', gap: 10 }}>
            <span style={{ width: 70, flex: '0 0 auto', fontWeight: 600, color: r.ok ? '#344054' : '#B42318' }}>{r.kind}</span>
            <span style={{ flex: 1, color: r.ok ? '#344054' : '#B42318' }}>{r.message}</span>
            <span style={{ color: '#98A2B3', whiteSpace: 'nowrap' }}>{new Date(r.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
