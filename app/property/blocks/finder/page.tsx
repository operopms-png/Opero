'use client'
// Real Estate Intelligence → Block Availability → How blocks are found: the Block Finder and the drafts waiting for review.
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { call, inp, btn, T } from '@/components/intel/ui'

const NAVY = '#1B2A6B'
const STEPS = [['Sources', 'Public property sites, developer announcements, agent listings and your own Landlord Leads and Property Intelligence records. Paid or login-only sources are left for a person.'], ['Block Finder agent', 'An admin presses Run. The agent searches the public web for whole apartment blocks for sale, let or coming to market in the chosen country.'], ['Drafts to review', 'Every find comes back as an Unverified draft with its source link. Nothing is invented: a rent, unit count or contact the page does not state stays blank.'], ['You decide', 'A person opens the source, checks it, then adds it to the list, creates a lead, or discards it. Unit availability comes from the owner or agent, never from guessing.']]
const Card = ({ children, title, right }: any) => <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: '12px 14px', marginBottom: 12 }}>{(title || right) && <div style={{ display: 'flex', marginBottom: 6 }}><b style={{ fontSize: 14, flex: 1 }}>{title}</b>{right}</div>}{children}</div>
const small: React.CSSProperties = { ...btn('ghost'), padding: '5px 12px', fontSize: 12.5 }

export default function Finder() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false)
  const [country, setCountry] = useState('United Kingdom'); const [focus, setFocus] = useState('')
  const load = useCallback(async () => { try { setD(await call('/api/blocks')); setErr('') } catch (e: any) { setErr(e.message) } }, [])
  useEffect(() => { load() }, [load])
  const run = async (b: any, ok: string | ((r: any) => string)) => { setBusy(true); setErr(''); setNote(''); try { const r = await call('/api/blocks', b); setNote(typeof ok === 'function' ? ok(r) : ok); await load() } catch (e: any) { setErr(e.message) } setBusy(false) }
  const blocks: any[] = d?.blocks ?? []
  const drafts = blocks.filter(b => b.status === 'Draft')
  const dup = (x: any) => !!x.source_url && blocks.some(b => b.id !== x.id && b.status !== 'Draft' && b.source_url === x.source_url)
  const last = (d?.runs ?? [])[0]
  return (
    <div style={{ background: '#F5F7FB', minHeight: '100vh', padding: '24px 20px 56px', fontFamily: "'Figtree', system-ui, sans-serif", color: '#1f2a44' }}>
      <div style={{ maxWidth: 1250, margin: '0 auto' }}>
        <Link href="/property/blocks" style={{ fontSize: 12.5, fontWeight: 600, color: T.blue, textDecoration: 'none' }}>&larr; Block Availability</Link>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '6px 0 12px', color: NAVY }}>How Block Availability finds blocks</h1>
        {err && <div style={{ background: '#FEE4E2', color: T.red, padding: '8px 12px', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{err}</div>}
        {note && <div style={{ background: '#D1FADF', color: T.green, padding: '8px 12px', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{note}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10, marginBottom: 12 }}>
          {STEPS.map(([t, x], i) => <div key={t} style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: '12px 14px' }}><div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, fontSize: 13.5 }}><span style={{ background: NAVY, color: '#fff', width: 22, height: 22, borderRadius: 11, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>{i + 1}</span>{t}</div><p style={{ fontSize: 12, color: T.muted, margin: '6px 0 0' }}>{x}</p></div>)}
        </div>
        <Card title="Run the Block Finder">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select style={inp} value={country} onChange={e => setCountry(e.target.value)}><option>Jamaica</option><option>United Kingdom</option><option>United States</option></select>
            <input style={{ ...inp, minWidth: 260 }} placeholder="Focus (optional): e.g. 30 plus units, furnished" value={focus} onChange={e => setFocus(e.target.value)} />
            <button style={{ ...btn(), background: NAVY }} disabled={busy} onClick={() => run({ action: 'find', country, focus }, (r: any) => `Found ${r.found}, added ${r.added} drafts to review`)}>{busy ? 'Searching…' : 'Run now'}</button>
            <span style={{ fontSize: 12, color: T.muted }}>{last ? `Last run: ${last.started_at?.slice(0, 10)}, ${last.country}, ${last.status === 'failed' ? 'failed: ' + last.error : `${last.added} added of ${last.found} found`}.` : 'Last run: never.'} Needs the AI key on the server; an admin only.</span>
          </div>
        </Card>
        <Card title={`Drafts waiting for review (${drafts.length})`}>
          {drafts.length === 0 && <div style={{ fontSize: 13, color: T.muted }}>No drafts waiting. Run the Block Finder to look for blocks.</div>}
          {drafts.map((x, i) => <div key={x.id} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: i ? `1px solid ${T.line}` : undefined, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 240, fontSize: 12.5 }}>
              <b style={{ fontSize: 14 }}>{x.name}</b> <span style={{ background: '#C98A12', color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 10 }}>Unverified draft</span> <span style={{ background: '#E6ECF7', fontSize: 10.5, padding: '2px 8px', borderRadius: 10 }}>{x.country}</span> {dup(x) && <span style={{ background: '#FEE4E2', color: T.red, fontSize: 10.5, padding: '2px 8px', borderRadius: 10 }}>Possible duplicate</span>}
              <div style={{ color: T.muted }}>{[x.units ? `${x.units} apartments` : null, x.bed_mix, x.rent_asked ? `Asking ${Number(x.rent_asked).toLocaleString('en-GB')}` : 'Rent or price: not stated on the page'].filter(Boolean).join(' · ')}</div>
              <div style={{ color: T.muted }}>Contact: {x.owner_name || 'not stated'} · Found {new Date(x.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
              {x.source_url && <div>Source: <a href={x.source_url} target="_blank" rel="noreferrer" style={{ color: T.blue }}>{x.source_url.replace(/^https?:\/\//, '').slice(0, 60)}</a> (opens the page it came from)</div>}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {dup(x) ? <button style={small} disabled={busy} onClick={() => run({ action: 'draft', id: x.id, what: 'merge' }, 'Merged')}>Merge with existing</button> : <>
                <button style={{ ...btn(), background: NAVY, padding: '5px 12px', fontSize: 12.5 }} disabled={busy} onClick={() => run({ action: 'draft', id: x.id, what: 'add' }, 'Added to the list')}>Add to list</button>
                <button style={small} disabled={busy} onClick={async () => { await run({ action: 'draft', id: x.id, what: 'add' }, 'Added and lead created'); await run({ action: 'lead', id: x.id }, 'Added and lead created') }}>Create lead</button></>}
              <button style={small} disabled={busy} onClick={() => run({ action: 'draft', id: x.id, what: 'discard' }, 'Discarded')}>Discard</button>
            </div></div>)}
        </Card>
        <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 8, padding: '12px 14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 16 }}>
          {[['What it can find', 'Blocks advertised for sale or lease, new developments, owner or agent names where the page states them.'], ['What it cannot find', 'Which units are free today, the owner\'s real asking rent for a master lease, or anything behind a login. That comes from the owner or agent, and a person types it in.'], ['Not built yet', 'Sending a Landlord Lead with many units, or a Property Intelligence development, here with one click.']].map(([t, x]) => <div key={t}><b style={{ fontSize: 13.5 }}>{t}</b><p style={{ fontSize: 12, color: T.muted, margin: '4px 0 0' }}>{x}</p></div>)}
        </div>
      </div>
    </div>
  )
}
