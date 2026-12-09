'use client'
// Dashboard → Market news: the latest property headlines for the country you pick (United Kingdom, Jamaica, Dubai, United States,
// or any country this company added on Real Estate Intelligence → Market news). It reads the same /api/market-news the full page
// uses, so the two always agree, and fetches again every ten minutes. A story is the publisher's headline, its own preview picture
// when it has one, and a link. Nothing is copied or rewritten, and if a country returns nothing the box says so.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { call } from '@/components/intel/ui'
import { useRole } from '@/lib/useRole'

const SERIF = "Georgia, 'Times New Roman', serif"
const BABY = 'linear-gradient(135deg,#EAF3FC,#C9DEF3)'
const BABY_DEEP = 'linear-gradient(135deg,#EAF3FC 0%,#CFE3F6 55%,#A9CBEA 125%)'
const INK = '#1D4E89', SUB = '#4A6F98', LINE = '#C9DEF3', NAVY = '#0f2150'
const KEY = 'novourq:news-country'
type Item = { title: string; url: string; source: string; published: string | null; summary: string; image: string | null; section?: string }

const ago = (iso?: string | null) => {
  if (!iso) return ''
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 60) return `${m || 1} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  const d = Math.round(m / 1440)
  return d < 14 ? `${d} day${d === 1 ? '' : 's'} ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
const when = (i: Item) => i.published ? new Date(i.published).getTime() : 0

function Pic({ src, mono, h, round }: { src: string | null; mono: string; h: number | string; round: number }) {
  const [bad, setBad] = useState(false)
  if (src && !bad) return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} style={{ display: 'block', width: '100%', height: h, objectFit: 'cover', borderRadius: round }} />
  return (
    <div style={{ position: 'relative', width: '100%', height: h, borderRadius: round, overflow: 'hidden', background: BABY_DEEP }}>
      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(135deg, rgba(29,78,137,.07) 0 1px, transparent 1px 16px)' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: SERIF, fontSize: 26, fontWeight: 700, color: 'rgba(29,78,137,.5)' }}>{mono}</div>
    </div>
  )
}

export default function DashboardNews() {
  const { modules, loading: roleLoading } = useRole()
  const allowed = !roleLoading && modules.includes('pm')   // same gate as Real Estate Intelligence in the side menu
  const [countries, setCountries] = useState<{ name: string; builtIn: boolean }[]>([])
  const [country, setCountry] = useState('United Kingdom')
  const [news, setNews] = useState<any>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const cur = useRef(country); cur.current = country

  useEffect(() => { try { const c = localStorage.getItem(KEY); if (c) setCountry(c) } catch {} }, [])
  const pick = (c: string) => { setCountry(c); try { localStorage.setItem(KEY, c) } catch {} }

  const load = useCallback(async (c: string, quiet = false) => {
    if (!quiet) { setLoading(true); setNews(null) }
    try {
      const d = await call(`/api/market-news?country=${encodeURIComponent(c)}`)
      if (cur.current !== c) return
      setCountries(d.countries); setNews(d.news); setErr('')
    } catch (e: any) {
      // A country this company has since removed: fall back to the first one instead of showing an error.
      if (cur.current === c && /not on your list/i.test(String(e?.message))) { pick('United Kingdom'); return }
      if (cur.current === c) setErr(e?.message || 'Could not load the news.')
    }
    if (cur.current === c) setLoading(false)
  }, [])
  useEffect(() => { if (allowed) load(country) }, [allowed, country, load])
  useEffect(() => { if (!allowed) return; const t = setInterval(() => load(cur.current, true), 600000); return () => clearInterval(t) }, [allowed, load])

  if (!allowed) return null
  const lead: Item | null = news?.lead ?? null
  const seen = new Set<string>(lead ? [lead.url] : [])
  const rest: Item[] = [
    ...((news?.fromSources ?? []) as Item[]).map(i => ({ ...i, section: 'Chosen source' })),
    ...((news?.sections ?? []) as any[]).flatMap(s => (s.items as Item[]).map(i => ({ ...i, section: s.title as string }))),
  ].filter(i => { if (seen.has(i.url)) return false; seen.add(i.url); return true }).sort((a, b) => when(b) - when(a)).slice(0, 4)

  const chip = (on: boolean): React.CSSProperties => ({ padding: '6px 13px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? INK : '#B7D1EC'}`, background: on ? INK : 'rgba(255,255,255,.75)', color: on ? '#fff' : INK })
  const list = countries.length ? countries : ['United Kingdom', 'Jamaica', 'Dubai', 'United States'].map(name => ({ name, builtIn: true }))

  return (
    <section aria-label="Market news" style={{ marginTop: 16 }}>
      <div style={{ fontSize: 12.5, letterSpacing: '.1em', textTransform: 'uppercase', color: '#34508a', fontWeight: 700, margin: '0 2px 8px' }}>Market news</div>
      <div style={{ background: 'rgba(255,255,255,.88)', border: '1px solid rgba(47,91,214,.14)', borderRadius: 16, boxShadow: '0 6px 20px rgba(47,91,214,.08)', overflow: 'hidden' }}>
        <style>{'.dn-story:hover .dn-h{color:#2F6DB5}'}</style>
        <div style={{ background: BABY, borderBottom: `1px solid ${LINE}`, padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>Property market news</div>
            <div style={{ fontSize: 12, color: SUB, marginTop: 2 }}>Headlines for the country you pick, from your chosen sources</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {list.map(c => <button key={c.name} onClick={() => pick(c.name)} style={chip(country === c.name)}>{c.name}</button>)}
              <Link href="/property/news" style={{ ...chip(false), borderStyle: 'dashed', color: '#2f5bd6', textDecoration: 'none' }}>+ Add country</Link>
            </div>
            <Link href="/property/news" style={{ fontSize: 12.5, fontWeight: 700, color: '#2f5bd6', textDecoration: 'none', whiteSpace: 'nowrap' }}>Open Market news →</Link>
          </div>
        </div>

        {loading && <div style={{ padding: 28, color: '#6b7fae', fontSize: 13.5 }}>Loading the latest {country} stories…</div>}
        {!loading && err && <div style={{ padding: 28, color: '#B42318', fontSize: 13.5 }}>{err}</div>}
        {!loading && !err && !lead && rest.length === 0 && <div style={{ padding: 28, color: '#6b7fae', fontSize: 13.5 }}>No stories came back for {country} just now. The news sources may be down, so try again in a few minutes.</div>}
        {!loading && !err && (lead || rest.length > 0) && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(420px,100%),1fr))', gap: 22, padding: '18px 22px 20px' }}>
            {lead && (
              <a className="dn-story" href={lead.url} target="_blank" rel="noreferrer" style={{ display: 'flex', flexDirection: 'column', gap: 12, textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
                <div style={{ position: 'relative' }}>
                  <Pic src={lead.image} mono={(lead.source || 'N').charAt(0).toUpperCase()} h={210} round={12} />
                  <span style={{ position: 'absolute', top: 10, left: 10, font: '700 10px Inter, sans-serif', letterSpacing: '.08em', textTransform: 'uppercase', background: NAVY, color: '#fff', padding: '3px 9px', borderRadius: 999 }}>Top story</span>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2f5bd6' }}>{lead.source}</div>
                  <div className="dn-h" style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 700, lineHeight: 1.25, color: NAVY, marginTop: 5 }}>{lead.title}</div>
                  {lead.summary && <div style={{ fontSize: 13, color: '#5470a8', marginTop: 6, lineHeight: 1.45 }}>{lead.summary}</div>}
                  <div style={{ fontSize: 11.5, color: '#6b7fae', marginTop: 6 }}>{[ago(lead.published), (lead as any).section].filter(Boolean).join(' · ')}</div>
                </div>
              </a>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              {rest.map((it, i) => (
                <a key={it.url} className="dn-story" href={it.url} target="_blank" rel="noreferrer" style={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: 14, padding: i ? '12px 0' : '2px 0 12px', borderTop: i ? '1px solid #eef1f8' : 'none', textDecoration: 'none', color: 'inherit' }}>
                  <Pic src={it.image} mono={(it.source || 'N').charAt(0).toUpperCase()} h={66} round={9} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2f5bd6' }}>
                      {it.source}{it.section && <span style={{ marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#eaf3fc', color: '#1F5BB0', font: '600 10.5px Inter, sans-serif', letterSpacing: 0, textTransform: 'none' }}>{it.section}</span>}
                    </div>
                    <div className="dn-h" style={{ fontFamily: SERIF, fontSize: 15.5, fontWeight: 700, lineHeight: 1.3, color: NAVY, marginTop: 3 }}>{it.title}</div>
                    <div style={{ fontSize: 11.5, color: '#6b7fae', marginTop: 4 }}>{ago(it.published)}</div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}
        <div style={{ padding: '10px 22px', borderTop: '1px solid #eef1f8', fontSize: 11.5, color: '#6b7fae' }}>Headlines and links come from news feeds and refresh every 10 minutes. Pictures are each publisher’s own preview image where it has one. Press a story to read it at the publisher.</div>
      </div>
    </section>
  )
}
