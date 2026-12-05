'use client'
// Real Estate Intelligence → Areas: areas of Jamaica side by side, the Deal Analyser score, and where each figure came from.
import Carousel from '@/components/intel/Carousel'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Page, Card, Msg, Pill, call, inp, btn, T, scroll, th, td } from '@/components/intel/ui'

const dash = (v: any, s = '') => v === null || v === undefined ? <span style={{ color: T.muted }}>Not loaded</span> : `${Number(v).toLocaleString('en-GB')}${s}`
const day = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null
const BLANK: any = { parish: 'St. James', name: '', monthly: '', households: '', booked_busy: '', booked_low: '', damaged_buildings: '', booked_source: 'AirROI', households_source: 'STATIN census', damage_source: 'Hurricane Melissa damage tags' }

export default function Areas() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState(''); const [note, setNote] = useState('')
  const [parish, setParish] = useState(''); const [sel, setSel] = useState<string>('')
  const [f, setF] = useState<any>(BLANK); const [showCar, setShowCar] = useState(false)
  const load = useCallback(async () => { try { setD(await call('/api/areas')); setErr('') } catch (e: any) { setErr(e.message) } }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const run = async (b: any, ok: string) => { setErr(''); setNote(''); try { await call('/api/areas', b); setNote(ok); await load() } catch (e: any) { setErr(e.message) } }
  const parishes: string[] = d?.parishes ?? []
  const p = parish || parishes[0] || ''
  const areas = (d?.areas ?? []).filter((a: any) => a.parish === p)
  const cur = areas.find((a: any) => a.id === sel) ?? areas[0]
  const ranked = (d?.areas ?? []).filter((a: any) => a.score !== null).sort((a: any, b: any) => b.score - a.score).slice(0, 3)
  const scoreSel = ranked.find((a: any) => a.id === sel) ?? ranked[0]
  return (
    <Page title="Areas" intro="Compare areas of Jamaica side by side: households, housing, nights booked, long-term rents over time and how many of our properties sit in each. Public data only, with its source and date under every column.">
      <Msg err={err} note={note} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 14, alignItems: 'start' }}>
        <Card>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>{parishes.map(x => <button key={x} style={btn(x === p ? 'solid' : 'ghost')} onClick={() => { setParish(x); setSel('') }}>{x}</button>)}{!parishes.length && <span style={{ color: T.muted, fontSize: 13 }}>No areas yet. Add one below.</span>}</div>
          <div style={scroll}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
            <thead><tr><th style={th}>Area</th><th style={th}>Households</th><th style={th}>Booked, busy</th><th style={th}>Booked, low</th><th style={th}>Rent a month</th><th style={th}>Rent, 1 yr</th><th style={th}>Damage</th><th style={th}>Ours</th></tr></thead>
            <tbody>{areas.map((a: any) => (
              <tr key={a.id} onClick={() => setSel(a.id)} style={{ cursor: 'pointer', background: a.id === cur?.id ? T.soft : undefined }}>
                <td style={{ ...td, fontWeight: 700 }}>{a.name}</td><td style={td}>{dash(a.households)}</td><td style={td}>{dash(a.booked_busy, '%')}</td><td style={td}>{dash(a.booked_low, '%')}</td>
                <td style={td}>{a.rent_2bed != null ? `J$${Math.round(a.rent_2bed).toLocaleString('en-GB')}` : <span style={{ color: T.muted }}>No listings</span>}</td>
                <td style={td}>{a.rent_change != null ? `${a.rent_change > 0 ? '+' : ''}${a.rent_change}%` : <span style={{ color: T.muted }}>Not yet</span>}</td><td style={td}>{dash(a.damaged_buildings)}</td><td style={td}>{a.ours}</td></tr>))}</tbody></table></div>
          <p style={{ fontSize: 11.5, color: T.muted, marginTop: 10, lineHeight: 1.5 }}>Sources: STATIN census, HDX housing tables, AirROI (Jul 2024 to Jun 2025, before Hurricane Melissa), long-term rents from public rental listings checked monthly and stored so the trend builds (Market Rents), Humanitarian OpenStreetMap damage tags. “Not loaded” means no real figure has been entered yet. Nothing is estimated.</p>
        </Card>
        {cur && <Card title={cur.name}>
          <p style={{ fontSize: 13, color: T.muted, margin: '0 0 10px' }}>Selected. Press Use in a pack to add this area to an investor pack.</p>
          <div style={{ background: T.soft, borderRadius: 8, padding: '8px 12px', display: 'grid', gap: 6, fontSize: 13 }}>
            {[['Nights booked, Dec to Mar', cur.booked_busy != null ? `${cur.booked_busy}%` : 'Not loaded'], ['Nights booked, Apr to Nov', cur.booked_low != null ? `${cur.booked_low}%` : 'Not loaded'], ['Long-term rent, 2 bed, a month', cur.rent_2bed != null ? `J$${Math.round(cur.rent_2bed).toLocaleString('en-GB')}` : 'No listings'], ['Long-term rent, 1 year change', cur.rent_change != null ? `${cur.rent_change}%` : 'Not yet'], ['Ours here', String(cur.ours)]].map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ color: T.muted }}>{k}</span><b>{v}</b></div>)}
          </div>
          {(cur.booked_on || cur.booked_source) && <p style={{ fontSize: 11.5, color: T.muted }}>Nights booked: {cur.booked_source || 'source not recorded'}{cur.booked_on ? `, loaded ${day(cur.booked_on)}` : ''}</p>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <Link href={`/staff-centre/packs?area=${encodeURIComponent(cur.name + ', ' + cur.parish)}`} style={{ ...btn(), textDecoration: 'none' }}>Use in a pack</Link>
            <Link href="/property/map" style={{ ...btn('ghost'), textDecoration: 'none' }}>Open on Map</Link>
            <button style={btn('ghost')} onClick={() => setShowCar(s => !s)}>{showCar ? 'Hide carousel' : 'Instagram carousel'}</button>
            <button style={btn('ghost')} onClick={() => run({ action: 'remove', id: cur.id }, 'Area removed')}>Remove</button>
          </div>
          {showCar && <div style={{ marginTop: 12 }}><Carousel area={cur} /></div>}
        </Card>}
      </div>
      <Card title="Where should the next property be?">
        <p style={{ background: T.soft, border: `1px solid ${T.line}`, borderRadius: 8, padding: '8px 12px', fontSize: 13, margin: '0 0 12px' }}>Each area is scored out of 100 from public data. Scores rank areas only; they do not predict what one property will earn. Only factors with real data count, so an area with fewer than two factors loaded is not scored.</p>
        {!ranked.length ? <p style={{ fontSize: 13, color: T.muted, margin: 0 }}>No area has enough data to score yet. Add nights booked or damage counts below.</p> : <>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${ranked.length},minmax(0,1fr))`, gap: 10, marginBottom: 12 }}>
            {ranked.map((a: any) => <div key={a.id} onClick={() => setSel(a.id)} style={{ cursor: 'pointer', border: `${a.id === scoreSel?.id ? 2 : 1}px solid ${a.id === scoreSel?.id ? T.ink : T.line}`, borderRadius: 10, padding: '10px 12px' }}><div style={{ fontSize: 12.5, color: T.muted }}>{a.name}</div><div style={{ fontSize: 28, fontWeight: 800 }}>{a.score}</div><div style={{ fontSize: 11.5, color: T.muted }}>Score, rank {a.rank} of {a.ranked_of}</div></div>)}
          </div>
          <div style={scroll}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 480 }}>
            <thead><tr><th style={th}>What the score is made of</th>{ranked.map((a: any) => <th key={a.id} style={th}>{a.name}</th>)}</tr></thead>
            <tbody>{(d?.factors ?? []).map((x: any) => <tr key={x.key}><td style={td}>{x.label} <span style={{ color: T.muted, fontSize: 11 }}>({x.w}%)</span></td>{ranked.map((a: any) => <td key={a.id} style={td}>{a.factors[x.key] === null ? <span style={{ color: T.muted, fontSize: 12 }}>Not loaded</span> : <div style={{ background: '#eef1f6', borderRadius: 6, height: 8, width: '100%' }}><div style={{ background: a.id === scoreSel?.id ? T.ink : T.blue, width: `${Math.round(a.factors[x.key] * 100)}%`, height: 8, borderRadius: 6 }} /></div>}</td>)}</tr>)}</tbody></table></div>
        </>}
      </Card>
      <Card title="Where the data came from">
        <div style={scroll}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
          <thead><tr><th style={th}>Area data source</th><th style={th}>Covers</th><th style={th}>Last loaded</th></tr></thead>
          <tbody>{(d?.sources ?? []).map((s: any) => <tr key={s.name}><td style={{ ...td, fontWeight: 700 }}>{s.name}</td><td style={td}>{s.covers}</td><td style={td}>{s.loaded_on ? day(s.loaded_on) : <span style={{ color: T.muted }}>Not loaded yet</span>} <button style={{ ...btn('ghost'), padding: '2px 8px', marginLeft: 6 }} onClick={() => run({ action: 'source', name: s.name }, `${s.name} marked loaded today`)}>Mark loaded today</button></td></tr>)}</tbody></table></div>
      </Card>
      <details style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 12, padding: '12px 16px', marginBottom: 14 }}><summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>Add or update an area</summary>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <input style={inp} placeholder="Parish" value={f.parish} onChange={e => setF({ ...f, parish: e.target.value })} />
          <input style={inp} placeholder="Area name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          <input style={{ ...inp, width: 120 }} placeholder="Households" value={f.households} onChange={e => setF({ ...f, households: e.target.value })} />
          <input style={{ ...inp, width: 130 }} placeholder="Booked busy %" value={f.booked_busy} onChange={e => setF({ ...f, booked_busy: e.target.value })} />
          <input style={{ ...inp, width: 130 }} placeholder="Booked low %" value={f.booked_low} onChange={e => setF({ ...f, booked_low: e.target.value })} />
          <input style={{ ...inp, width: 150 }} placeholder="Damaged buildings" value={f.damaged_buildings} onChange={e => setF({ ...f, damaged_buildings: e.target.value })} />
          <input style={{ ...inp, width: 300 }} placeholder="Nights booked Jan to Dec, 12 % figures with commas" value={f.monthly} onChange={e => setF({ ...f, monthly: e.target.value })} />
          {(['near_beach', 'near_airport', 'near_hospital'] as const).map(k => <label key={k} style={{ fontSize: 13 }}><input type="checkbox" checked={!!f[k]} onChange={e => setF({ ...f, [k]: e.target.checked })} /> {k.replace('near_', 'Near ')}</label>)}
          <button style={btn()} onClick={async () => { const mo = String(f.monthly || '').split(',').map((x: string) => x.trim()).filter(Boolean).map(Number); const b: any = { action: 'save', ...f, monthly: undefined, monthly_booked: mo.length === 12 && mo.every((x: number) => isFinite(x)) ? mo : undefined, booked_on: f.booked_busy || f.booked_low ? new Date().toISOString().slice(0, 10) : undefined }; await run(b, 'Area saved'); setF({ ...BLANK, parish: f.parish }) }}>Save area</button>
        </div>
        <p style={{ fontSize: 11.5, color: T.muted, marginTop: 8 }}>Enter only figures you have read from the source named beside them.</p>
      </details>
    </Page>
  )
}
