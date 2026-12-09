'use client'
// Marketing → Social accounts: connect the company's own Facebook Page, Instagram business account and LinkedIn page,
// see new comments and how posts are doing. Replies and posts are drafted by the AI and wait in AI Approvals; nothing goes
// out unseen. Instagram posts need a picture; LinkedIn posts are text only and its comments and numbers are not read.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { C, btn, input, label } from '../crm/Page'

async function api(body?: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/social', { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: body ? JSON.stringify(body) : undefined })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.error) throw new Error(d.error || 'Something went wrong')
  return d
}
const PLATFORMS = [['facebook', 'Facebook Page'], ['instagram', 'Instagram business'], ['linkedin', 'LinkedIn']]
const tone = (s: string) => (s === 'negative' ? { bg: '#FEE4E2', fg: '#B42318' } : s === 'positive' ? { bg: '#D1FADF', fg: '#05603A' } : { bg: '#F2F4F7', fg: '#344054' })

export default function SocialPanel() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [f, setF] = useState({ platform: 'facebook', external_id: '', token: '', name: '' })
  const load = useCallback(async () => { try { setD(await api()); setErr('') } catch (e: any) { setErr(e.message) } }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const run = async (body: any, ok?: string) => {
    setBusy(true); setErr(''); setNote('')
    try { const r = await api(body); setNote(ok ?? (r.errors?.length ? `Done, with notes: ${r.errors.join('; ')}` : 'Done')); await load() } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  if (!d && !err) return <div style={{ padding: 40, color: C.muted }}>Loading…</div>
  const accounts: any[] = d?.accounts ?? []
  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '18px 24px 40px', background: '#F6F7FB' }}>
      <h1 style={{ fontSize: 26, fontWeight: 500, margin: '0 0 6px' }}>Social accounts</h1>
      <p style={{ color: C.muted, fontSize: 13, margin: '0 0 14px', maxWidth: 720 }}>Connect your own accounts. Draft posts and replies wait in The Holy Trinity, AI Approvals until a person approves them. Instagram posts need a picture; LinkedIn is text only and its comments and numbers are not read.</p>
      {err && <div style={{ background: '#FEE4E2', color: '#B42318', padding: '8px 12px', borderRadius: 6, marginBottom: 12, fontSize: 13 }}>{err}</div>}
      {note && <div style={{ background: '#D1FADF', color: '#05603A', padding: '8px 12px', borderRadius: 6, marginBottom: 12, fontSize: 13 }}>{note}</div>}

      <Card title="Connected accounts">
        {accounts.length === 0 && <div style={{ color: C.muted, fontSize: 13, marginBottom: 10 }}>Nothing connected yet.</div>}
        {accounts.map(a => (
          <div key={a.platform} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #EEF0F4', fontSize: 13 }}>
            <b style={{ width: 130 }}>{PLATFORMS.find(p => p[0] === a.platform)?.[1]}</b>
            <span style={{ flex: 1, minWidth: 0 }}>{a.account_name || a.external_id}{a.last_error ? <span style={{ color: '#B42318' }}>  Last error: {a.last_error}</span> : null}</span>
            <button style={btn('ghost', true)} disabled={busy} onClick={() => run({ action: 'disconnect', platform: a.platform }, 'Disconnected')}>Disconnect</button>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, alignItems: 'flex-end' }}>
          <div><div style={label}>Account</div><select style={input} value={f.platform} onChange={e => setF({ ...f, platform: e.target.value })}>{PLATFORMS.map(p => <option key={p[0]} value={p[0]}>{p[1]}</option>)}</select></div>
          <div><div style={label}>Page / account id</div><input style={input} value={f.external_id} onChange={e => setF({ ...f, external_id: e.target.value })} /></div>
          <div><div style={label}>Access token</div><input style={input} type="password" value={f.token} onChange={e => setF({ ...f, token: e.target.value })} /></div>
          <div><div style={label}>Name (optional)</div><input style={input} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
          <button style={btn('ghost', true)} disabled={busy} onClick={async () => { await run({ action: 'connect', ...f }, 'Connected'); setF({ ...f, external_id: '', token: '', name: '' }) }}>Connect</button>
        </div>
        <div style={{ color: C.muted, fontSize: 12, marginTop: 8 }}>The token is stored encrypted and is never shown again.</div>
      </Card>

      <Card title="Comments" right={<button style={btn('ghost', true)} disabled={busy || !accounts.length} onClick={() => run({ action: 'sync' }, 'Checked for new comments and numbers')}>Check now</button>}>
        {(d?.inbox ?? []).length === 0 && <div style={{ color: C.muted, fontSize: 13 }}>No comments yet.</div>}
        {(d?.inbox ?? []).map((c: any) => { const t = tone(c.sentiment); return (
          <div key={c.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: '1px solid #EEF0F4', fontSize: 13 }}>
            <span style={{ fontSize: 11.5, padding: '2px 7px', borderRadius: 3, background: t.bg, color: t.fg, height: 20 }}>{c.sentiment}</span>
            <span style={{ flex: 1, minWidth: 0 }}><b>{c.author || 'Someone'}</b> on {c.platform}: {c.body}</span>
            <span style={{ color: C.muted, fontSize: 12 }}>{c.status}</span>
          </div>) })}
      </Card>

      <Card title="How posts are doing (latest)">
        {(d?.metrics ?? []).length === 0 && <div style={{ color: C.muted, fontSize: 13 }}>No numbers yet. They appear after the first check.</div>}
        {(d?.metrics ?? []).map((m: any) => (
          <div key={m.platform + m.external_post_id} style={{ display: 'flex', gap: 12, padding: '5px 0', borderBottom: '1px solid #EEF0F4', fontSize: 13 }}>
            <b style={{ width: 90 }}>{m.platform}</b><span>Reach {m.reach}</span><span>Likes {m.likes}</span><span>Comments {m.comments}</span><span>Shares {m.shares}</span><span>Clicks {m.clicks}</span>
          </div>))}
      </Card>

      <Card title="What the weekly learning loop found">
        <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{d?.learning?.summary || 'Nothing yet. It runs on Mondays once Weekly learning loop is switched on in AI Command Centre, Agents.'}</div>
        {d?.learning && <div style={{ color: C.muted, fontSize: 12, marginTop: 6 }}>Week of {d.learning.week_start}</div>}
      </Card>
    </div>
  )
}
function Card({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return <div style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 8, padding: 14, marginBottom: 14 }}><div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}><div style={{ fontWeight: 600, fontSize: 14, flex: 1 }}>{title}</div>{right}</div>{children}</div>
}
