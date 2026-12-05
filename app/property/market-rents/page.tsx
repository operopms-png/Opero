'use client'
// Real Estate Intelligence → Market Rents: Jamaica by parish and area, United Kingdom by region, United States by state.
import { useCallback, useEffect, useState } from 'react'
import { Page, Card, Msg, Pill, call, inp, btn, T, scroll, th, td } from '@/components/intel/ui'

const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$', EUR: '€' }
const money = (v: number, c?: string) => `${SYM[c || 'GBP'] ?? ''}${Math.round(v).toLocaleString('en-GB')}`
const COUNTRIES = ['Jamaica', 'United Kingdom', 'United States']
const NOUN: Record<string, [string, string]> = { Jamaica: ['Parish', 'Parishes'], 'United Kingdom': ['Region', 'Regions'], 'United States': ['State', 'States'] }
const BLANK = { country: 'Jamaica', parish: '', area: '', bedrooms: '', furnished: false, rent: '', source: 'manual', source_url: '', observed_on: '', notes: '' }
const fmtMonth = (m: string) => { const [y, mo] = m.split('-'); return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) }
const fmtDay = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–'

export default function MarketRents() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState(''); const [note, setNote] = useState('')
  const [country, setCountry] = useState('Jamaica')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [trend, setTrend] = useState('')
  const [f, setF] = useState<any>(BLANK)
  const load = useCallback(async () => { try { setD(await call('/api/market-rents')); setErr('') } catch (e: any) { setErr(e.message) } }, [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  const run = async (b: any, ok: string) => { setErr(''); setNote(''); try { await call('/api/market-rents', b); setNote(ok); await load() } catch (e: any) { setErr(e.message) } }
  const t = d?.tables?.[country]
  const cur: string = t?.currency ?? 'GBP'
  const gbp = (v: number) => cur === 'GBP' ? '' : ` (${money(v / (d?.perGbp?.[cur] ?? 1), 'GBP')})`
  const rows = (d?.rows ?? []).filter((r: any) => r.country === country)
  const series: { month: string; median: number | null }[] = (t?.series?.[trend] ?? []).filter((p: any) => p.median !== null)
  const [noun, nouns] = NOUN[country]
  return (
    <Page title="Market Rents" intro="What long term rents are doing in each parish of Jamaica, each region of the United Kingdom and each US state, with their areas, choosing the country at the top: how many listings, the median, lowest and highest rent a month, and how it has moved since we started recording. Readings come from every rent listing in Client Properties, plus any you add or paste. Click a parish to see its areas.">
      <Msg err={err} note={note} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {COUNTRIES.map(c => <button key={c} onClick={() => { setCountry(c); setTrend('') }} style={btn(country === c ? 'solid' : 'ghost')}>{c}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10, marginBottom: 14 }}>
        {[['Listings counted', t ? String(t.total) : '–'], [`${nouns} with listings`, t ? `${t.regionsWith} of ${t.regionCount}` : '–'], [country === 'Jamaica' ? 'Median, all parishes' : 'Median, whole country', t?.median != null ? money(t.median, cur) : '—'], ['History runs from', t?.since ? fmtDay(t.since + '-01').replace(/^1 /, '1 ') : '—']].map(([k, v]) => (
          <div key={k} style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 14px' }}><div style={{ fontSize: 12, color: T.muted }}>{k}</div><div style={{ fontSize: 22, fontWeight: 700, color: T.ink }}>{v}</div></div>))}
      </div>
      <Card title={`Long term rent by ${noun.toLowerCase()}${country === 'Jamaica' ? ' and area' : ''}, a month`}>
        <div style={scroll}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead><tr><th style={th}>{noun} / area</th><th style={{ ...th, textAlign: 'right' }}>Listings</th><th style={{ ...th, textAlign: 'right' }}>Median</th><th style={{ ...th, textAlign: 'right' }}>Low</th><th style={{ ...th, textAlign: 'right' }}>High</th><th style={{ ...th, textAlign: 'right' }}>Published average</th><th style={{ ...th, textAlign: 'right' }}>Change</th><th style={{ ...th, textAlign: 'right' }}>Ours</th></tr></thead>
          <tbody>
            {!t && <tr><td style={td} colSpan={8}>Loading…</td></tr>}
            {t?.regions.map((r: any) => {
              const canOpen = country === 'Jamaica' && r.areas.length > 0
              const o = open[r.name]
              const R = { ...td, textAlign: 'right' as const }
              return [
                <tr key={r.name} onClick={canOpen ? () => setOpen({ ...open, [r.name]: !o }) : undefined} style={{ cursor: canOpen ? 'pointer' : 'default', background: o ? T.soft : undefined }}>
                  <td style={{ ...td, fontWeight: 600 }}>{canOpen ? (o ? '▾ ' : '▸ ') : ''}{r.name}</td>
                  <td style={R}>{r.listings}</td>
                  <td style={{ ...R, fontWeight: 600 }}>{r.median != null ? <>{money(r.median, cur)}<span style={{ color: T.muted, fontWeight: 400 }}>{gbp(r.median)}</span></> : ''}</td>
                  <td style={R}>{r.listings ? money(r.low, cur) : <span style={{ color: T.muted }}>No listings yet</span>}</td>
                  <td style={R}>{r.listings ? money(r.high, cur) : ''}</td>
                  <td style={R}>{r.published ? <>{r.published.url ? <a href={r.published.url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ color: T.blue, fontWeight: 600 }}>{money(r.published.rent, cur)}</a> : money(r.published.rent, cur)} <span style={{ fontSize: 11, color: T.muted }}>{fmtDay(r.published.on).replace(/^\d+ /, '')}</span></> : <span style={{ color: T.muted }}>None found</span>}</td>
                  <td style={{ ...R, color: T.muted }}>{r.change === null ? 'Not yet' : `${r.change > 0 ? '+' : ''}${r.change}%`}</td>
                  <td style={R}>{r.ours}</td>
                </tr>,
                ...(o ? r.areas.map((a: any) => (
                  <tr key={r.name + a.name} style={{ background: '#fafbfe' }}>
                    <td style={{ ...td, paddingLeft: 28 }}>{a.name}</td><td style={R}>{a.listings}</td>
                    <td style={R}>{money(a.median, cur)}<span style={{ color: T.muted }}>{gbp(a.median)}</span></td>
                    <td style={R}>{money(a.low, cur)}</td><td style={R}>{money(a.high, cur)}</td><td style={R}></td>
                    <td style={{ ...R, color: T.muted }}>{a.listings < 3 ? 'Few listings' : a.change === null ? '' : `${a.change > 0 ? '+' : ''}${a.change}%`}</td><td style={R}>{a.ours}</td>
                  </tr>)) : []),
              ]
            })}
          </tbody></table></div>
        <p style={{ fontSize: 11.5, color: T.muted, margin: '10px 0 0', lineHeight: 1.5 }}>
          Asking rents from listings, not what tenants finally pay.{cur !== 'GBP' && <> Everything is shown in {cur === 'JMD' ? 'Jamaican' : 'US'} dollars at about {SYM[cur]}{d?.perGbp?.[cur]} per £1 (£ in brackets).</>} Median is the middle listing, so one very high or low rent does not distort it. Areas with fewer than 3 listings are only a guide. Ours counts Client Properties marked Signed. Published average is an official or market-wide figure for the whole {noun.toLowerCase()} from the named source and month (hover or click it); it is not our listings and is not used in the median or the trend. “None found” means no published figure could be read for it.
        </p>
      </Card>
      <Card title="What the market is doing: median rent by month" right={<select style={inp} value={trend} onChange={e => setTrend(e.target.value)}><option value="">{country === 'Jamaica' ? 'All parishes' : 'Whole country'}</option>{t?.regions.filter((r: any) => r.listings).map((r: any) => <option key={r.name}>{r.name}</option>)}</select>}>
        {series.length < 2
          ? <p style={{ fontSize: 13, color: T.muted, margin: 0 }}>The trend needs readings from at least two different months. Today there {series.length === 1 ? `is one month, so it starts building from ${fmtMonth(series[0].month)}` : 'are none, so it starts building from the first reading'} and gets clearer each month.</p>
          : <Spark pts={series} cur={cur} />}
      </Card>
      <Details title="Add readings">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <select style={inp} value={f.country} onChange={e => setF({ ...f, country: e.target.value })}>{COUNTRIES.map(c => <option key={c}>{c}</option>)}</select>
          <input style={inp} placeholder="Parish, region or state" value={f.parish} onChange={e => setF({ ...f, parish: e.target.value })} />
          <input style={inp} placeholder="Area (optional)" value={f.area} onChange={e => setF({ ...f, area: e.target.value })} />
          <input style={{ ...inp, width: 90 }} placeholder="Beds" value={f.bedrooms} onChange={e => setF({ ...f, bedrooms: e.target.value })} />
          <input style={{ ...inp, width: 120 }} placeholder="Rent a month" value={f.rent} onChange={e => setF({ ...f, rent: e.target.value })} />
          <select style={inp} value={f.source} onChange={e => setF({ ...f, source: e.target.value })}><option value="manual">Seen by us</option><option value="listing">Listing</option><option value="published">Published average</option></select>
          <input style={inp} placeholder={f.source === 'published' ? 'Link to the source (required)' : 'Link (optional)'} value={f.source_url} onChange={e => setF({ ...f, source_url: e.target.value })} />
          <input style={inp} type="date" value={f.observed_on} onChange={e => setF({ ...f, observed_on: e.target.value })} />
          <label style={{ fontSize: 13 }}><input type="checkbox" checked={f.furnished} onChange={e => setF({ ...f, furnished: e.target.checked })} /> Furnished</label>
          <button style={btn()} onClick={async () => { await run({ action: 'add', ...f, bedrooms: f.bedrooms === '' ? undefined : Number(f.bedrooms), rent: Number(f.rent), observed_on: f.observed_on || undefined }, 'Reading saved'); setF({ ...BLANK, country: f.country }) }}>Add</button>
        </div>
      </Details>
      <Details title={`Every reading (${rows.length})`}>
        <div style={scroll}><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
          <thead><tr><th style={th}>Date</th><th style={th}>{noun}</th><th style={th}>Area</th><th style={th}>Beds</th><th style={th}>Rent</th><th style={th}>Type</th><th style={th}></th></tr></thead>
          <tbody>{rows.map((r: any) => (
            <tr key={r.id}><td style={td}>{r.observed_on}</td><td style={td}>{r.parish}</td><td style={td}>{r.area}</td><td style={td}>{r.bedrooms ?? '–'}</td><td style={td}>{money(r.rent, r.currency)}</td>
              <td style={td}>{r.source === 'client_property' ? <Pill>Client Property</Pill> : r.source === 'published' ? <Pill bg="#E1ECFB" fg={T.blue}>Published</Pill> : r.source}</td>
              <td style={td}>{r.source !== 'client_property' && <button style={{ ...btn('ghost'), padding: '3px 8px' }} onClick={() => run({ action: 'remove', id: r.id }, 'Removed')}>Remove</button>}</td></tr>))}</tbody></table></div>
      </Details>
    </Page>
  )
}

function Details({ title, children }: { title: string; children: React.ReactNode }) {
  return <details style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 12, padding: '12px 16px', marginBottom: 14 }}><summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>{title}</summary><div style={{ marginTop: 12 }}>{children}</div></details>
}

function Spark({ pts, cur }: { pts: { month: string; median: number | null }[]; cur: string }) {
  const W = 640, H = 160, P = 28
  const v = pts.map(p => p.median as number); const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1
  const x = (i: number) => P + i * (W - 2 * P) / (pts.length - 1), y = (n: number) => H - P - (n - lo) / span * (H - 2 * P)
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 720 }}>
    <polyline fill="none" stroke={T.blue} strokeWidth={2} points={pts.map((p, i) => `${x(i)},${y(p.median as number)}`).join(' ')} />
    {pts.map((p, i) => <g key={p.month}><circle cx={x(i)} cy={y(p.median as number)} r={3.5} fill={T.blue} /><text x={x(i)} y={H - 8} fontSize={10} textAnchor="middle" fill={T.muted}>{fmtMonth(p.month)}</text><text x={x(i)} y={y(p.median as number) - 8} fontSize={10} textAnchor="middle" fill={T.ink}>{money(p.median as number, cur)}</text></g>)}
  </svg>
}
