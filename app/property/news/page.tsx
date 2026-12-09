'use client'
// Real Estate Intelligence → Market news: property-investing headlines by country, in six sections, laid out like a news front page.
// The four starting countries are built in; a company adds any others for itself. A story is the publisher's headline, a short
// extract, the publisher's own preview picture when it has one, and a link. Nothing is copied or rewritten.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Page, Msg, Pill, call, inp, T } from '@/components/intel/ui'

const SERIF = "Georgia, 'Times New Roman', serif"
const NAVY = '#0F2A4A'
const BABY = 'linear-gradient(135deg,#EAF3FC,#C9DEF3)'  // the page banner's baby blue
const BABY_DEEP = 'linear-gradient(135deg,#EAF3FC 0%,#CFE3F6 55%,#A9CBEA 125%)'
const BLUE_INK = '#1D4E89', BLUE_SUB = '#4A6F98', BLUE_LINE = '#C9DEF3'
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
type Item = { title: string; url: string; source: string; published: string | null; summary: string; image: string | null }
const clamp = (n: number): React.CSSProperties => ({ display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', overflow: 'hidden' })

// The picture area. With no picture (or one that fails to load) it is a navy panel, so the layout never has a hole in it.
function Tile({ label, sub, mono, h, round }: { label?: string; sub?: string; mono?: string; h: number | string; round?: number }) {
  return (
    <div style={{ position: h === '100%' ? 'absolute' : 'relative', ...(h === '100%' ? { inset: 0 } : { width: '100%', height: h }), overflow: 'hidden', borderRadius: round ?? 0, background: BABY_DEEP }}>
      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(135deg, rgba(29,78,137,.07) 0 1px, transparent 1px 16px)' }} />
      {mono && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: SERIF, fontSize: 26, fontWeight: 700, color: 'rgba(29,78,137,.5)' }}>{mono}</div>}
      {label && <div style={{ position: 'absolute', left: 16, right: 16, bottom: 14, color: BLUE_INK }}>
        <div style={{ fontSize: 10.5, letterSpacing: '.16em', textTransform: 'uppercase', opacity: .8 }}>{label}</div>
        {sub && <div style={{ fontFamily: SERIF, fontSize: 20, marginTop: 3 }}>{sub}</div>}
      </div>}
    </div>
  )
}
function Pic({ src, ...tile }: { src: string | null; label?: string; sub?: string; mono?: string; h: number | string; round?: number }) {
  const [bad, setBad] = useState(false)
  if (!src || bad) return <Tile {...tile} />
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} style={tile.h === '100%' ? { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } : { display: 'block', width: '100%', height: tile.h, objectFit: 'cover', borderRadius: tile.round ?? 0 }} />
}
const meta = (it: Item) => [it.source, ago(it.published)].filter(Boolean).join(' · ')

// The top story: a large picture beside the headline.
function Lead({ it, section, country }: { it: Item; section: string; country: string }) {
  return (
    <a className="nv-story" href={it.url} target="_blank" rel="noreferrer" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(420px,100%),1fr))', background: '#fff', border: `1px solid ${T.line}`, borderRadius: 14, overflow: 'hidden', textDecoration: 'none', color: T.ink, marginBottom: 16, boxShadow: '0 1px 2px rgba(15,42,74,.04)' }}>
      <div style={{ position: 'relative', minHeight: 340 }}><Pic src={it.image} label={section} sub={country} h="100%" /></div>
      <div style={{ padding: '28px 32px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Pill bg={NAVY} fg="#fff">TOP STORY</Pill><span style={{ fontSize: 11.5, letterSpacing: '.12em', textTransform: 'uppercase', color: T.blue, fontWeight: 700 }}>{section}</span></div>
        <div className="nv-h" style={{ fontFamily: SERIF, fontSize: 32, fontWeight: 700, lineHeight: 1.18, ...clamp(5) }}>{it.title}</div>
        {it.summary && <div style={{ fontSize: 15.5, color: T.muted, lineHeight: 1.55, ...clamp(4) }}>{it.summary}</div>}
        <div style={{ fontSize: 12.5, color: T.muted }}>{meta(it)}</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: T.blue }}>Read at the publisher →</div>
      </div>
    </a>
  )
}
// First story of a section: picture on top, serif headline.
function Feature({ it, section, country }: { it: Item; section: string; country: string }) {
  return (
    <a className="nv-story" href={it.url} target="_blank" rel="noreferrer" style={{ display: 'block', textDecoration: 'none', color: T.ink, paddingBottom: 14, borderBottom: `1px solid ${T.line}` }}>
      <Pic src={it.image} label={section} sub={country} h={176} round={8} />
      <div className="nv-h" style={{ fontFamily: SERIF, fontSize: 20, fontWeight: 700, lineHeight: 1.25, marginTop: 12, ...clamp(4) }}>{it.title}</div>
      {it.summary && <div style={{ fontSize: 13.5, color: T.muted, marginTop: 6, lineHeight: 1.5, ...clamp(3) }}>{it.summary}</div>}
      <div style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>{meta(it)}</div>
    </a>
  )
}
// The rest: headline on the left, small picture on the right.
function Row({ it }: { it: Item }) {
  return (
    <a className="nv-story" href={it.url} target="_blank" rel="noreferrer" style={{ display: 'flex', gap: 14, textDecoration: 'none', color: T.ink, padding: '12px 0', borderBottom: `1px solid ${T.line}`, alignItems: 'flex-start' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="nv-h" style={{ fontFamily: SERIF, fontSize: 16, fontWeight: 700, lineHeight: 1.3, ...clamp(3) }}>{it.title}</div>
        <div style={{ fontSize: 12, color: T.muted, marginTop: 5 }}>{meta(it)}</div>
      </div>
      <div style={{ width: 92, flex: 'none' }}><Pic src={it.image} mono={(it.source || '·').trim().charAt(0).toUpperCase()} h={68} round={6} /></div>
    </a>
  )
}

export default function MarketNews() {
  const [countries, setCountries] = useState<{ id: string | null; name: string; builtIn: boolean }[]>([])
  const [country, setCountry0] = useState('United Kingdom')
  const setCountry = (c: string) => { setCountry0(c); try { localStorage.setItem('novourq:news-country', c) } catch {} }
  useEffect(() => { try { const c = localStorage.getItem('novourq:news-country'); if (c) setCountry0(c) } catch {} }, [])
  const [news, setNews] = useState<any>(null)
  const [rents, setRents] = useState<any>(null)
  const [err, setErr] = useState(''); const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false); const [name, setName] = useState('')
  const [confirm, setConfirm] = useState('')
  const [srcFilter, setSrcFilter] = useState('')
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
  useEffect(() => { setSrcFilter(''); load(country) }, [country, load])
  // Fresh without a reload: the stories are fetched again every ten minutes (the server keeps each feed for up to an hour).
  useEffect(() => { const t = setInterval(() => load(cur.current, true), 600000); return () => clearInterval(t) }, [load])
  useEffect(() => { call('/api/market-rents').then(setRents).catch(() => setRents(null)) }, [])

  const add = async () => {
    setErr(''); setNote('')
    try {
      await call('/api/market-news', { action: 'add', name })
      const n = name.trim().toLowerCase(); setName(''); setAdding(false); setNote('Added.')
      const d = await call('/api/market-news'); setCountries(d.countries)
      const hit = (d.countries as any[]).find(c => !c.builtIn && (c.name.toLowerCase() === n || c.name.toLowerCase().startsWith(n.slice(0, 3)))); if (hit) setCountry(hit.name)
    } catch (e: any) { setErr(e.message) }
  }
  const remove = async (id: string, nm: string) => {
    setErr(''); setNote('')
    try { await call('/api/market-news', { action: 'remove', id }); setConfirm(''); setNote(`${nm} removed.`); if (country === nm) setCountry('United Kingdom'); const d = await call('/api/market-news'); setCountries(d.countries) } catch (e: any) { setErr(e.message) }
  }

  const rt = rents?.tables?.[country]
  const figs: [string, string][] = [
    ['Stories this week', news ? String(news.total) : '–'],
    ['Your rent readings', rt ? String(rt.total) : '–'],
    ['Median rent, your readings', rt && rt.median != null ? money(rt.median, rt.currency) : '–'],
    ['Refreshes itself', 'every 10 min'],
  ]
  const custom = countries.filter(c => !c.builtIn)
  const chip = (on: boolean): React.CSSProperties => ({ padding: '7px 16px', borderRadius: 20, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? BLUE_INK : '#B7D1EC'}`, background: on ? BLUE_INK : 'rgba(255,255,255,.7)', color: on ? '#fff' : BLUE_INK })
  const updated = news ? new Date(news.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''

  return (
    <Page wide title="Market News" intro="Property-investing headlines for each country you follow, in six sections. Choose a country at the top, or add your own. Each story is the publisher’s headline with a link to read it in full.">
      <style>{'.nv-story:hover .nv-h{color:#2F6DB5}'}</style>
      <Msg err={err} note={note} />

      <div style={{ background: BABY, border: `1px solid ${BLUE_LINE}`, borderRadius: 16, padding: '24px 28px 20px', color: BLUE_INK, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: 11.5, letterSpacing: '.18em', textTransform: 'uppercase', color: BLUE_SUB }}>Market news{updated ? ` · updated ${updated}` : ''}</div>
            <div style={{ fontFamily: SERIF, fontSize: 40, fontWeight: 700, lineHeight: 1.1, marginTop: 6 }}>{country}</div>
          </div>
          {adding
            ? <form onSubmit={e => { e.preventDefault(); add() }} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Country, e.g. Spain" maxLength={60} style={{ ...inp, width: 200 }} />
                <button type="submit" disabled={!name.trim()} style={{ ...chip(true), opacity: name.trim() ? 1 : .6 }}>Add</button>
                <button type="button" onClick={() => { setAdding(false); setName('') }} style={chip(false)}>Cancel</button>
              </form>
            : <button onClick={() => { setAdding(true); setNote(''); setErr('') }} style={{ ...chip(false), borderStyle: 'dashed' }}>+ Add country</button>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 18 }}>
          {countries.length === 0 && ['United Kingdom', 'Jamaica', 'Dubai', 'United States'].map(c => <button key={c} onClick={() => setCountry(c)} style={chip(country === c)}>{c}</button>)}
          {countries.map(c => <button key={c.name} onClick={() => setCountry(c.name)} style={chip(country === c.name)}>{c.name}</button>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 0, marginTop: 20, borderTop: `1px solid ${BLUE_LINE}` }}>
          {figs.map(([k, v], i) => (
            <div key={k} style={{ padding: '14px 0 0', paddingLeft: i ? 20 : 0, borderLeft: i ? `1px solid ${BLUE_LINE}` : 'none' }}>
              <div style={{ fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', color: BLUE_SUB }}>{k}</div>
              <div style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 700, marginTop: 3 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      {loading && <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 14, padding: 24, color: T.muted, fontSize: 14, marginBottom: 16 }}>Loading the latest {country} stories…</div>}

      {news?.lead && <Lead it={news.lead} section={news.lead.section} country={country} />}
      {news?.sources?.length > 0 && (() => {
        const shown: Item[] = (news.fromSources as Item[]).filter(i => !srcFilter || i.source === srcFilter).slice(0, srcFilter ? 12 : 6)
        const sel = (news.sources as any[]).find(s => s.name === srcFilter)
        return (
          <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderTop: `3px solid ${T.blue}`, borderRadius: 12, padding: '16px 18px 8px', marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <div>
                <div style={{ fontSize: 11.5, letterSpacing: '.14em', textTransform: 'uppercase', color: T.blue, fontWeight: 700 }}>From your chosen sources</div>
                <div style={{ fontSize: 12.5, color: T.muted, margin: '3px 0 12px' }}>{news.sources.length} publishers and agencies followed for {country}. Press one to see only its stories.</div>
              </div>
              {srcFilter && <button onClick={() => setSrcFilter('')} style={{ padding: '4px 12px', fontSize: 12.5, fontWeight: 600, borderRadius: 14, cursor: 'pointer', border: `1px solid ${T.line}`, background: '#fff', color: T.ink }}>Show all</button>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {(news.sources as any[]).map(s => {
                const on = srcFilter === s.name
                return (
                  <button key={s.name} onClick={() => setSrcFilter(on ? '' : s.name)} title={`${s.kind}: ${s.about}${s.site ? '' : '. Website address to be confirmed.'}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 8px 6px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? NAVY : T.line}`, background: on ? NAVY : '#fff', color: on ? '#fff' : s.site ? T.ink : T.muted }}>
                    {s.name}
                    <span style={{ minWidth: 22, textAlign: 'center', padding: '1px 6px', borderRadius: 10, fontSize: 11.5, background: on ? 'rgba(255,255,255,.2)' : T.soft, color: on ? '#fff' : T.muted }}>{s.site ? s.count : '–'}</span>
                  </button>
                )
              })}
            </div>
            {shown.length > 0
              ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(270px,100%),1fr))', gap: 18, paddingBottom: 10 }}>
                  {shown.map(it => (
                    <a key={it.url} className="nv-story" href={it.url} target="_blank" rel="noreferrer" style={{ display: 'block', textDecoration: 'none', color: T.ink }}>
                      <Pic src={it.image} mono={(it.source || '·').trim().charAt(0).toUpperCase()} h={128} round={8} />
                      <div style={{ fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', color: T.blue, fontWeight: 700, marginTop: 10 }}>{it.source}</div>
                      <div className="nv-h" style={{ fontFamily: SERIF, fontSize: 16.5, fontWeight: 700, lineHeight: 1.28, marginTop: 4, ...clamp(3) }}>{it.title}</div>
                      <div style={{ fontSize: 12, color: T.muted, marginTop: 6 }}>{ago(it.published)}</div>
                    </a>
                  ))}
                </div>
              : <div style={{ fontSize: 13, color: T.muted, padding: '0 0 14px' }}>
                  {sel && !sel.site ? `${sel.name} has no website address set yet, so nothing can be searched for it. Its news usually appears through the newspapers and the Jamaica Information Service.`
                    : sel ? `No ${sel.name} stories on property or housing this fortnight${sel.ok ? '' : ', and its source could not be reached just now'}.`
                    : 'No stories from your chosen sources just now.'}
                </div>}
          </div>
        )
      })()}
      {news && !news.lead && !loading && (
        <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 14, padding: 24, fontSize: 14, color: T.muted, marginBottom: 16 }}>No stories came back for {country} just now. The news sources may be busy, so try again in a few minutes. Nothing here is ever made up.</div>
      )}

      {news && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(480px,100%),1fr))', gap: 16 }}>
          {news.sections.map((s: any) => (
            <section key={s.key} style={{ background: '#fff', border: `1px solid ${T.line}`, borderTop: `3px solid ${NAVY}`, borderRadius: 12, padding: '16px 18px 8px', minWidth: 0 }}>
              <div style={{ fontSize: 11.5, letterSpacing: '.14em', textTransform: 'uppercase', color: T.blue, fontWeight: 700 }}>{s.title}</div>
              <div style={{ fontSize: 12.5, color: T.muted, margin: '3px 0 14px' }}>{s.note}</div>
              {s.items.length > 0
                ? <>
                    <Feature it={s.items[0]} section={s.title} country={country} />
                    {s.items.slice(1).map((it: Item) => <Row key={it.url} it={it} />)}
                  </>
                : <div style={{ fontSize: 13, color: T.muted, padding: '8px 0 14px' }}>{s.ok ? `No new ${country} stories in this section this fortnight.` : 'This news source could not be reached just now. Try again in a few minutes.'}</div>}
            </section>
          ))}
        </div>
      )}

      {custom.length > 0 && (
        <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 12, padding: 16, marginTop: 16 }}>
          <div style={{ fontSize: 11.5, letterSpacing: '.14em', textTransform: 'uppercase', color: T.blue, fontWeight: 700, marginBottom: 10 }}>Countries you added</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {custom.map(c => (
              <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: T.soft, borderRadius: 16, padding: '4px 6px 4px 12px', fontSize: 13 }}>
                {c.name}
                {confirm === c.id
                  ? <><button onClick={() => remove(c.id!, c.name)} style={{ padding: '3px 10px', fontSize: 12, fontWeight: 600, borderRadius: 6, cursor: 'pointer', border: `1px solid ${T.red}`, background: T.red, color: '#fff' }}>Remove</button><button onClick={() => setConfirm('')} style={{ padding: '3px 10px', fontSize: 12, fontWeight: 600, borderRadius: 6, cursor: 'pointer', border: `1px solid ${T.line}`, background: '#fff', color: T.ink }}>Keep</button></>
                  : <button onClick={() => setConfirm(c.id!)} aria-label={`Remove ${c.name}`} style={{ padding: '1px 8px', fontSize: 13, borderRadius: 6, cursor: 'pointer', border: `1px solid ${T.line}`, background: '#fff', color: T.ink }}>×</button>}
              </span>
            ))}
          </div>
          <div style={{ fontSize: 12, color: T.muted, marginTop: 8 }}>The four starting countries (United Kingdom, Jamaica, Dubai, United States) stay for everyone. The countries above are only on your company’s list.</div>
        </div>
      )}
      <div style={{ fontSize: 12, color: T.muted, marginTop: 12 }}>Headlines and links come from news feeds and are kept for up to an hour. Pictures are each publisher’s own preview image where it has one. Press a story to read it at the publisher.</div>
    </Page>
  )
}
