'use client'
// Real Estate Intelligence → Market news: property-investing headlines by country, in six sections.
// The four starting countries are built in; a company adds any others for itself. Headline, extract and link only.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Page, Card, Msg, Pill, call, inp, btn, T } from '@/components/intel/ui'

const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$', EUR: '€' }
const money = (v: number, c?: string) => `${SYM[c || 'GBP'] ?? ''}${Math.round(v).toLocaleString('en-GB')}`
const ago = (iso?: string | null) => {
  if (!iso) return ''
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 60) return `${m || 1} min ago`
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`
  const d = Math.round(m / 1440)
  return d < 14 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
type Item = { title: string; url: string; source: string; published: string | null; summary: string }
const Story = ({ it, big }: { it: Item; big?: boolean }) => (
  <a href={it.url} target="_blank" rel="noreferrer" style={{ display: 'block', textDecoration: 'none', color: T.ink, padding: big ? 0 : '10px 0', borderBottom: big ? 'none' : `1px solid ${T.line}` }}>
    <div style={{ fontSize: big ? 22 : 14.5, fontWeight: 700, lineHeight: 1.3, color: T.ink }}>{it.title}</div>
    {it.summary && <div style={{ fontSize: big ? 14.5 : 13, color: T.muted, marginTop: 4, lineHeight: 1.45 }}>{it.summary}</div>}
    <div style={{ fontSize: 12, color: T.muted, marginTop: 5 }}>{[it.source, ago(it.published)].filter(Boolean).join(' · ')}</div>
  </a>
)

export default function MarketNews() {
  const [countries, setCountries] = useState<{ id: string | null; name: string; builtIn: boolean }[]>([])
  const [country, setCountry] = useState('United Kingdom')
  const [news, setNews] = useState<any>(null)
  const [rents, setRents] = useState<any>(null)
  const [err, setErr] = useState(''); const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false); const [name, setName] = useState('')
  const [confirm, setConfirm] = useState('')
  const cur = useRef(country); cur.current = country

  const load = useCallback(async (c: string, quiet = false) => {
    if (!quiet) { setLoading(true); setNews(null) }
    try {
      const d = await call(`/api/market-news?country=${encodeURIComponent(c)}`)
      if (cur.current !== c) return
      setCountries(d.countries); setNews(d.news); setErr('')
    } catch (e: any) { if (cur.current === c) setErr(e.message) }
    if (cur.current === c) setLoading(false)
  }, [])
  useEffect(() => { load(country) }, [country, load])
  // Fresh without a reload: the stories are fetched again every ten minutes (the server keeps each feed for an hour).
  useEffect(() => { const t = setInterval(() => load(cur.current, true), 600000); return () => clearInterval(t) }, [load])
  useEffect(() => { call('/api/market-rents').then(setRents).catch(() => setRents(null)) }, [])

  const add = async () => {
    setErr(''); setNote('')
    try { await call('/api/market-news', { action: 'add', name }); const n = name; setName(''); setAdding(false); setNote('Added.'); const d = await call('/api/market-news'); setCountries(d.countries); const hit = (d.countries as any[]).find(c => c.name.toLowerCase() === n.trim().toLowerCase() || !c.builtIn && c.name.toLowerCase().startsWith(n.trim().toLowerCase().slice(0, 3))); if (hit) setCountry(hit.name) } catch (e: any) { setErr(e.message) }
  }
  const remove = async (id: string, nm: string) => {
    setErr(''); setNote('')
    try { await call('/api/market-news', { action: 'remove', id }); setConfirm(''); setNote(`${nm} removed.`); if (country === nm) setCountry('United Kingdom'); const d = await call('/api/market-news'); setCountries(d.countries) } catch (e: any) { setErr(e.message) }
  }

  const rt = rents?.tables?.[country]
  const figs: [string, string, string?][] = [
    ['Stories this week', news ? String(news.total) : '–', 'From the publishers’ own feeds'],
    ['Your rent readings', rt ? String(rt.total) : '–', rt ? undefined : 'Market Rents covers Jamaica, the UK and the US'],
    ['Median rent, your readings', rt && rt.median != null ? money(rt.median, rt.currency) : '–', rt ? 'A month, from Market Rents' : undefined],
    ['Last updated', news ? new Date(news.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '–', 'Refreshes itself every 10 minutes'],
  ]
  const custom = countries.filter(c => !c.builtIn)

  return (
    <Page wide title="Market News" intro="Property-investing headlines for each country you follow, in six sections. Choose a country at the top, or add your own. Each story is the publisher’s headline with a link to read it in full.">
      <Msg err={err} note={note} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        {countries.length === 0 && ['United Kingdom', 'Jamaica', 'Dubai', 'United States'].map(c => <button key={c} onClick={() => setCountry(c)} style={btn(country === c ? 'solid' : 'ghost')}>{c}</button>)}
        {countries.map(c => <button key={c.name} onClick={() => setCountry(c.name)} style={btn(country === c.name ? 'solid' : 'ghost')}>{c.name}</button>)}
        {!adding && <button onClick={() => { setAdding(true); setNote(''); setErr('') }} style={{ ...btn('ghost'), borderStyle: 'dashed' }}>+ Add country</button>}
        {adding && <form onSubmit={e => { e.preventDefault(); add() }} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Country, e.g. Spain" maxLength={60} style={{ ...inp, width: 200 }} />
          <button type="submit" disabled={!name.trim()} style={btn('solid')}>Add</button>
          <button type="button" onClick={() => { setAdding(false); setName('') }} style={btn('ghost')}>Cancel</button>
        </form>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10, marginBottom: 14 }}>
        {figs.map(([k, v, h]) => (
          <div key={k} style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 14px' }}>
            <div style={{ fontSize: 12, color: T.muted }}>{k}</div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{v}</div>
            {h && <div style={{ fontSize: 11.5, color: T.muted, marginTop: 2 }}>{h}</div>}
          </div>
        ))}
      </div>

      {loading && <Card><div style={{ color: T.muted, fontSize: 14 }}>Loading the latest {country} stories…</div></Card>}

      {news?.lead && (
        <Card>
          <div style={{ marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center' }}><Pill bg={T.blue} fg="#fff">TOP STORY</Pill><Pill>{news.lead.section}</Pill></div>
          <Story it={news.lead} big />
        </Card>
      )}

      {news && !news.lead && !loading && (
        <Card><div style={{ fontSize: 14, color: T.muted }}>No stories came back for {country} just now. The news sources may be busy, so try again in a few minutes. Nothing here is ever made up.</div></Card>
      )}

      {news && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(480px,100%),1fr))', gap: 14 }}>
          {news.sections.map((s: any) => (
            <Card key={s.key} title={s.title}>
              <div style={{ fontSize: 12, color: T.muted, margin: '-4px 0 6px' }}>{s.note}</div>
              {s.items.length > 0 ? s.items.map((it: Item) => <Story key={it.url} it={it} />)
                : <div style={{ fontSize: 13, color: T.muted, padding: '8px 0' }}>{s.ok ? `No new ${country} stories in this section this fortnight.` : 'This news source could not be reached just now. Try again in a few minutes.'}</div>}
            </Card>
          ))}
        </div>
      )}

      {custom.length > 0 && (
        <Card title="Countries you added">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {custom.map(c => (
              <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: T.soft, borderRadius: 16, padding: '4px 6px 4px 12px', fontSize: 13 }}>
                {c.name}
                {confirm === c.id
                  ? <><button onClick={() => remove(c.id!, c.name)} style={{ ...btn('solid'), padding: '3px 10px', fontSize: 12, background: T.red, borderColor: T.red }}>Remove</button><button onClick={() => setConfirm('')} style={{ ...btn('ghost'), padding: '3px 10px', fontSize: 12 }}>Keep</button></>
                  : <button onClick={() => setConfirm(c.id!)} aria-label={`Remove ${c.name}`} style={{ ...btn('ghost'), padding: '1px 8px', fontSize: 12 }}>×</button>}
              </span>
            ))}
          </div>
          <div style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>The four starting countries (United Kingdom, Jamaica, Dubai, United States) stay for everyone. The countries above are only on your company’s list.</div>
        </Card>
      )}
      <div style={{ fontSize: 12, color: T.muted, marginTop: 6 }}>Headlines and links come from news feeds and are kept for up to an hour. Press a story to read it at the publisher.</div>
    </Page>
  )
}
