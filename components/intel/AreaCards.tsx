'use client'
// Area cards shared by Client Properties → Deal Analyser (the area score) and Human Intelligence Hub → Oversight → Data Hub (where the area data came from).
// Both read /api/areas, which is per company and holds only real figures: "Not loaded" is shown where there is none.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { staffApi } from '@/lib/staff-api'

const NAVY = '#1B2B6B', BLUE = '#3F6FB5', INK = '#1f2a44', MUTED = '#667085', LINE = '#E4E9F2'
const card: React.CSSProperties = { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: 18, minWidth: 0 }
const day = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null

function useAreas() {
  const [d, setD] = useState<any>(null)
  useEffect(() => { staffApi('/api/areas').then(setD).catch(() => setD({ areas: [], sources: [], factors: [] })) }, [])
  return d
}

export function AreaScoreCard() {
  const d = useAreas(); const [sel, setSel] = useState('')
  if (!d) return null
  const ranked = (d.areas as any[]).filter(a => a.score !== null).sort((a, b) => b.score - a.score).slice(0, 3)
  const cur = ranked.find(a => a.id === sel) ?? ranked[0]
  return (
    <div style={{ ...card, marginBottom: 16 }}>
      <b style={{ fontSize: 16, color: INK }}>Where should the next property be?</b>
      <p style={{ background: '#EEF3FB', border: `1px solid ${LINE}`, borderRadius: 8, padding: '8px 12px', fontSize: 13, color: INK, margin: '10px 0 12px' }}>Each area is scored out of 100 from public data. Scores rank areas only; they do not predict what one property will earn. Only factors with real data count.</p>
      {!ranked.length ? <div style={{ fontSize: 13, color: MUTED }}>No area has enough data to score yet. Add figures in Real Estate Intelligence → Areas.</div> : <>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${ranked.length},minmax(0,1fr))`, gap: 10, marginBottom: 12 }}>
          {ranked.map(a => <div key={a.id} onClick={() => setSel(a.id)} style={{ cursor: 'pointer', border: `${a.id === cur?.id ? 2 : 1}px solid ${a.id === cur?.id ? NAVY : LINE}`, borderRadius: 10, padding: '10px 12px' }}><div style={{ fontSize: 12.5, color: MUTED }}>{a.name}</div><div style={{ fontSize: 28, fontWeight: 800, color: INK }}>{a.score}</div><div style={{ fontSize: 11.5, color: MUTED }}>Score, rank {a.rank} of {a.ranked_of}</div></div>)}
        </div>
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 460 }}>
          <thead><tr><th style={{ textAlign: 'left', fontSize: 12, color: MUTED, fontWeight: 500, padding: '6px 8px' }}>What the score is made of</th>{ranked.map(a => <th key={a.id} style={{ textAlign: 'left', fontSize: 12, color: MUTED, fontWeight: 500, padding: '6px 8px' }}>{a.name}</th>)}</tr></thead>
          <tbody>{(d.factors as any[]).map(x => <tr key={x.key}><td style={{ fontSize: 13, padding: '7px 8px', borderTop: `1px solid ${LINE}` }}>{x.label}</td>{ranked.map(a => <td key={a.id} style={{ padding: '7px 8px', borderTop: `1px solid ${LINE}`, width: `${70 / ranked.length}%` }}>{a.factors[x.key] === null ? <span style={{ fontSize: 12, color: MUTED }}>Not loaded</span> : <div style={{ background: '#eef1f6', borderRadius: 6, height: 8 }}><div style={{ background: a.id === cur?.id ? NAVY : BLUE, width: `${Math.round(a.factors[x.key] * 100)}%`, height: 8, borderRadius: 6 }} /></div>}</td>)}</tr>)}</tbody></table></div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <Link href="/property/areas" style={{ background: NAVY, color: '#fff', padding: '8px 14px', borderRadius: 6, fontWeight: 600, fontSize: 13, textDecoration: 'none' }}>Open Areas</Link>
          {cur && <Link href={`/staff-centre/packs?area=${encodeURIComponent(cur.name + ', ' + cur.parish)}`} style={{ border: `1px solid ${LINE}`, color: NAVY, padding: '8px 14px', borderRadius: 6, fontWeight: 600, fontSize: 13, textDecoration: 'none' }}>Use {cur.name} in a pack</Link>}
        </div></>}
    </div>
  )
}

export function AreaSourcesCard() {
  const d = useAreas()
  if (!d) return null
  return (
    <div style={card}>
      <h3 style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: MUTED, margin: '0 0 8px' }}>Where the area data came from</h3>
      {(d.sources as any[]).map((s, i) => <div key={s.name} style={{ padding: '9px 0', borderTop: i ? '1px solid #F2F4F7' : 'none', fontSize: 13.5 }}><b>{s.name}</b><small style={{ display: 'block', color: MUTED, fontSize: 12.5 }}>{s.covers}</small><small style={{ color: s.loaded_on ? '#067647' : '#98A2B3', fontSize: 12 }}>{s.loaded_on ? `Last loaded ${day(s.loaded_on)}` : 'Not loaded yet'}</small></div>)}
      <div style={{ marginTop: 8 }}><Link href="/property/areas" style={{ fontSize: 13, color: '#2F6DB5' }}>Open Areas</Link></div>
    </div>
  )
}
