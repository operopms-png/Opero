'use client'
// Staff Centre → Marketing → Pack Builder. Build an investment pack (car, property, how the car covers the property),
// name it, move it through its stages and send the investor one private link (/p/…). Every pack is saved.
import { useCompanyBrand } from '@/lib/use-company-brand'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { staffApi } from '@/lib/staff-api'
import PackView from '@/components/packs/PackView'
import { CrmPage, CrmHeader, Body, Empty, Loading, btn, input, label } from '@/components/crm/Page'
import { STAGES, STAGE_COLOR, DEFAULT_AREA, DEFAULT_PLAN, cleanPack, stageLabel, type Example, type PackData } from '@/lib/pack-calc'

const card: React.CSSProperties = { background: '#fff', border: '1px solid #D9E2F0', borderRadius: 8, padding: 16, marginBottom: 16 }
const head: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#667085', margin: '22px 0 10px' }
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12 }
const when = (d: string | null) => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
const Stage = ({ k }: { k: string }) => { const c = STAGE_COLOR[k] || STAGE_COLOR.draft; return <span style={{ fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 6, background: c.bg, color: c.fg, whiteSpace: 'nowrap' }}>{stageLabel(k)}</span> }

function Num({ l, v, on, step }: { l: string; v: number; on: (n: number) => void; step?: number }) {
  return <div><span style={label}>{l}</span><input style={input} type="number" min={0} step={step ?? 1} value={Number.isFinite(v) ? v : 0} onChange={e => on(Number(e.target.value) || 0)} /></div>
}
// A number that can be left empty (shown as Not entered in the pack).
function Opt({ l, v, on, step }: { l: string; v: number | null | undefined; on: (n: number | null) => void; step?: number }) {
  return <div><span style={label}>{l}</span><input style={input} type="number" min={0} step={step ?? 1} value={v ?? ''} onChange={e => on(e.target.value === '' ? null : Number(e.target.value))} /></div>
}
function Txt({ l, v, on, wide }: { l: string; v: string; on: (s: string) => void; wide?: boolean }) {
  return <div style={wide ? { gridColumn: '1 / -1' } : undefined}><span style={label}>{l}</span><input style={input} value={v} onChange={e => on(e.target.value)} /></div>
}
// A short list of numbers typed with commas, e.g. 600, 700, 800
function List({ l, v, on }: { l: string; v: number[]; on: (n: number[]) => void }) {
  const [t, setT] = useState(v.join(', '))
  return <div style={{ gridColumn: '1 / -1' }}><span style={label}>{l}</span><input style={input} value={t} onChange={e => setT(e.target.value)} onBlur={() => { const n = t.split(/[ ,]+/).map(x => Number(x.replace(/[^0-9.]/g, ''))).filter(x => Number.isFinite(x) && x > 0).slice(0, 8); on(n); setT(n.join(', ')) }} /></div>
}

function Photos({ urls, onAdd, onRemove, busy }: { urls: string[]; onAdd: (f: File[]) => void; onRemove: (i: number) => void; busy: boolean }) {
  return <div style={{ gridColumn: '1 / -1' }}>
    <span style={label}>Photos ({urls.length}). The first one is the main photo. Add as many as you like.</span>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {urls.map((u, i) => <div key={u + i} style={{ position: 'relative', width: 84, height: 62, borderRadius: 6, overflow: 'hidden', border: '1px solid #D0D5DD' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={u} alt={`Photo ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onRemove(i)} style={{ position: 'absolute', top: 2, right: 2, width: 20, height: 20, borderRadius: '50%', border: 'none', background: 'rgba(20,38,74,.85)', color: '#fff', cursor: 'pointer', fontSize: 13, lineHeight: '20px', padding: 0 }}>×</button>
      </div>)}
      <label style={{ ...btn('ghost', true), cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Uploading…' : 'Add photos'}
        <input type="file" accept="image/*" multiple style={{ display: 'none' }} disabled={busy} onChange={e => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) onAdd(f) }} />
      </label>
    </div>
  </div>
}

export default function PackBuilder() {
  const brand = useCompanyBrand()
  const [packs, setPacks] = useState<any[] | null>(null), [isAdmin, setIsAdmin] = useState(false)
  const [err, setErr] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null)
  const [cur, setCur] = useState<any>(null)            // the pack being edited (row)
  const [data, setData] = useState<PackData | null>(null), [name, setName] = useState('')
  const [save, setSave] = useState<'' | 'saving' | 'saved'>(''), [up, setUp] = useState('')
  const dirty = useRef(false)

  const load = useCallback(() => staffApi('/api/packs').then((r: any) => { setPacks(r.packs); setIsAdmin(!!r.isAdmin) }).catch(e => setErr(e.message)), [])
  useEffect(() => { load() }, [load])

  const open = async (id: string) => {
    setErr(''); setNote('')
    try { const r: any = await staffApi('/api/packs?id=' + id); dirty.current = false; setCur(r.pack); setName(r.pack.name); setData(r.pack.data); setSave('') } catch (e: any) { setErr(e.message) }
  }
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('id'); if (id) open(id) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (body: any, ok?: string) => { setBusy(true); setErr(''); setNote(''); try { const r: any = await staffApi('/api/packs', body); if (ok) setNote(ok); await load(); return r } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }
  const newPack = async (from?: string, kind?: 'property') => { const r = await act({ action: 'create', from, kind }); if (r?.pack) open(r.pack.id) }

  // Save as you type: the name and every figure
  useEffect(() => {
    if (!cur || !data || !dirty.current) return
    setSave('saving')
    const t = setTimeout(async () => {
      try { await staffApi('/api/packs', { action: 'update', id: cur.id, name: name.trim() || undefined, data }); dirty.current = false; setSave('saved'); load() } catch (e: any) { setErr(e.message); setSave('') }
    }, 800)
    return () => clearTimeout(t)
  }, [data, name]) // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (fn: (d: PackData) => PackData) => { dirty.current = true; setData(d => d ? fn(d) : d) }

  const upload = async (files: File[], section: 'car' | 'home') => {
    setUp(section); setErr('')
    try {
      const urls: string[] = []
      for (const f of files) {
        const path = `packs/${Date.now()}-${Math.random().toString(36).slice(2)}.${(f.name.split('.').pop() || 'jpg').toLowerCase()}`
        const { error } = await supabase.storage.from('pm-files').upload(path, f, { contentType: f.type })
        if (error) throw new Error(error.message)
        urls.push(supabase.storage.from('pm-files').getPublicUrl(path).data.publicUrl)
      }
      edit(d => ({ ...d, [section]: { ...d[section], photos: [...d[section].photos, ...urls].slice(0, 24) } }) as PackData)
    } catch (e: any) { setErr(e.message) } finally { setUp('') }
  }
  // The area section: pick an area from Real Estate Intelligence → Areas; its figures are copied into the pack so the investor's page needs no login.
  const [areaList, setAreaList] = useState<any[]>([]); const [wantArea, setWantArea] = useState('')
  useEffect(() => { setWantArea(new URLSearchParams(window.location.search).get('area') || ''); staffApi('/api/areas').then((r: any) => setAreaList(r.areas || [])).catch(() => {}) }, [])
  const useArea = (id: string) => { const a = areaList.find(x => x.id === id); if (!a) return; const m = Array.isArray(a.monthly_booked) ? a.monthly_booked : []
    edit(d => ({ ...d, area: { ...DEFAULT_AREA, ...(d.area || {}), on: true, name: a.name, parish: a.parish, busy: a.booked_busy ?? null, low: a.booked_low ?? null, rent_jmd: a.rent_2bed ?? null, rent_change: a.rent_change ?? null, damaged: a.damaged_buildings ?? null, households: a.households ?? null, monthly: m.length ? m : [] } })) }
  const setAreaOn = (on: boolean) => edit(d => ({ ...d, area: { ...DEFAULT_AREA, ...(d.area || {}), on } }))
  const setEx = (patch: Partial<Example>) => edit(d => ({ ...d, example: { ...d.example, ...patch } }))
  const dropPhoto = (section: 'car' | 'home', i: number) => edit(d => ({ ...d, [section]: { ...d[section], photos: d[section].photos.filter((_, k) => k !== i) } }) as PackData)

  const url = (t: string) => `${window.location.origin}/p/${t}`
  const copy = async (text: string, msg: string) => { try { await navigator.clipboard.writeText(text); setNote(msg) } catch { setNote(text) } }
  const message = (p: any, u: string) => `Hi${p.prepared_for ? ' ' + p.prepared_for : ''}, here is your investment pack. It shows what you put in, ${p.kind === 'property' ? 'the property and how we price a guaranteed rent' : 'the car, the property and how the car covers the rent'}. This link is private to you.\n\n${u}`

  const flush = async () => { if (cur && data && dirty.current) { await staffApi('/api/packs', { action: 'update', id: cur.id, name: name.trim() || undefined, data }); dirty.current = false } }
  const setStage = async (stage: string, ok?: string) => { try { await flush() } catch (e: any) { return setErr(e.message) } const r = await act({ action: 'stage', id: cur.id, stage }, ok); if (r?.pack) setCur({ ...cur, ...r.pack }) }
  const setActive = async (active: boolean) => { const r = await act({ action: 'active', id: cur.id, active }, active ? 'Link is live again.' : 'Link paused. Anyone opening it sees that it is no longer available.'); if (r?.pack) setCur({ ...cur, ...r.pack }) }

  if (!packs) return err ? <CrmPage><Body><div style={{ color: '#B42318' }}>{err}</div></Body></CrmPage> : <Loading />

  // ---------------- one pack ----------------
  if (cur && data) {
    const live = cur.stage !== 'draft', link = url(cur.token), c = cleanPack(data)
    return (
      <CrmPage>
        <CrmHeader title={name || 'Untitled pack'} subtitle="Change anything below and it saves by itself. The preview at the bottom is what the investor sees." actions={<button style={btn('ghost')} onClick={async () => { try { await flush() } catch {} setCur(null); setData(null); load() }}>Back to all packs</button>} />
        <Body>
          {err && <div style={{ color: '#B42318', marginBottom: 12 }}>{err}</div>}
          {note && <div style={{ color: '#067647', marginBottom: 12, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{note}</div>}

          <div style={card}>
            <div style={grid}>
              <div style={{ gridColumn: '1 / -1' }}><span style={label}>Pack name (the investor sees this at the top)</span><input style={{ ...input, fontSize: 16, fontWeight: 600 }} value={name} onChange={e => { dirty.current = true; setName(e.target.value) }} /></div>
              <Txt l="Prepared for" v={c.prepared_for} on={s => edit(d => ({ ...d, prepared_for: s }))} />
              <Num l="Number of investors" v={c.investors} on={n => edit(d => ({ ...d, investors: Math.max(1, n) }))} />
              <Num l="Jamaican dollars to £1" v={c.rate} step={0.01} on={n => edit(d => ({ ...d, rate: n }))} />
              <div><span style={label}>Stage</span><select style={input} value={cur.stage} disabled={busy} onChange={e => setStage(e.target.value, 'Stage updated.')}>{STAGES.map(s => <option key={s.k} value={s.k}>{s.l}</option>)}</select></div>
            </div>
            <div style={{ fontSize: 12.5, color: '#667085', marginTop: 8 }}>{STAGES.find(s => s.k === cur.stage)?.hint} {save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved.' : ''}</div>
          </div>

          <div style={head}>Send it</div>
          <div style={card}>
            {!live ? <>
              <div style={{ fontSize: 13.5, color: '#475467', marginBottom: 10 }}>This pack is a draft, so its link is not live. Check the preview, then create the link.</div>
              <button style={btn('gold')} disabled={busy} onClick={() => setStage('sent', 'Link created. Copy it or the message below and send it to the investor.')}>Create link and mark Sent</button>
            </> : <>
              <input readOnly style={input} value={link} onFocus={e => e.currentTarget.select()} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <button style={btn('gold', true)} onClick={() => copy(link, 'Link copied.')}>Copy link</button>
                <button style={btn('ghost', true)} onClick={() => copy(message(c, link), 'Message copied. Paste it into WhatsApp or a text:\n\n' + message(c, link))}>Copy WhatsApp message</button>
                <a style={btn('ghost', true)} href={`mailto:?subject=${encodeURIComponent(name)}&body=${encodeURIComponent(message(c, link))}`}>Email it</a>
                <a style={btn('ghost', true)} href={link} target="_blank" rel="noreferrer">Open</a>
                <button style={btn('ghost', true)} disabled={busy} onClick={() => setActive(!cur.active)}>{cur.active ? 'Pause link' : 'Resume link'}</button>
              </div>
              <div style={{ fontSize: 12.5, color: '#667085', marginTop: 8 }}>{cur.opens ? `Opened ${cur.opens} ${cur.opens === 1 ? 'time' : 'times'}, last ${when(cur.last_opened_at)}.` : 'Not opened yet.'}{cur.active ? '' : ' The link is paused.'} Anyone holding the link can see the pack, so send it only to the investor.</div>
            </>}
          </div>

          <div style={head}>About us</div>
          <div style={card}>
            <span style={label}>What the business does. The investor sees this at the top.</span>
            <textarea style={{ ...input, minHeight: 70 }} value={c.about} onChange={e => edit(d => ({ ...d, about: e.target.value }))} />
          </div>

          {c.kind !== 'property' && <><div style={head}>1. The car</div>
          <div style={{ ...card, ...grid }}>
            <Txt wide l="Car" v={c.car.title} on={s => edit(d => ({ ...d, car: { ...d.car, title: s } }))} />
            <Num l="Purchase price (J$)" v={c.car.price_jmd} on={n => edit(d => ({ ...d, car: { ...d.car, price_jmd: n } }))} />
            <Num l="Deposit (%)" v={c.car.deposit_pct} on={n => edit(d => ({ ...d, car: { ...d.car, deposit_pct: n } }))} />
            <Num l="Car earns each week, target (J$)" v={c.car.weekly_jmd} on={n => edit(d => ({ ...d, car: { ...d.car, weekly_jmd: n } }))} />
            <Txt wide l="Note under the price" v={c.car.note} on={s => edit(d => ({ ...d, car: { ...d.car, note: s } }))} />
            <Txt wide l="Photo credit" v={c.car.credit} on={s => edit(d => ({ ...d, car: { ...d.car, credit: s } }))} />
            <Photos urls={c.car.photos} busy={up === 'car'} onAdd={f => upload(f, 'car')} onRemove={i => dropPhoto('car', i)} />
          </div></>}

          <div style={head}>{c.kind === 'property' ? '1. The property' : '2. The property'}</div>
          <div style={{ ...card, ...grid }}>
            <Txt wide l="Property" v={c.home.title} on={s => edit(d => ({ ...d, home: { ...d.home, title: s } }))} />
            <Txt wide l="Details" v={c.home.details} on={s => edit(d => ({ ...d, home: { ...d.home, details: s } }))} />
            <Num l="Rent a month (£)" v={c.home.rent_gbp} on={n => edit(d => ({ ...d, home: { ...d.home, rent_gbp: n } }))} />
            <Num l="Months of rent paid up front" v={c.home.rent_months} on={n => edit(d => ({ ...d, home: { ...d.home, rent_months: n } }))} />
            <Num l="Months of security deposit" v={c.home.deposit_months} on={n => edit(d => ({ ...d, home: { ...d.home, deposit_months: n } }))} />
            <List l="Sublet rent scenarios a month in £, separated by commas" v={c.home.sublet_gbp} on={n => edit(d => ({ ...d, home: { ...d.home, sublet_gbp: n } }))} />
            <Photos urls={c.home.photos} busy={up === 'home'} onAdd={f => upload(f, 'home')} onRemove={i => dropPhoto('home', i)} />
          </div>

          <div style={head}>The area (optional)</div>
          <div style={{ ...card, ...grid }}>
            <div style={{ gridColumn: '1 / -1' }}><label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}><input type="checkbox" checked={!!c.area?.on} onChange={e => setAreaOn(e.target.checked)} /> Show an area section between the property and the return tables</label></div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span style={label}>Area (from Real Estate Intelligence → Areas)</span>
              <select style={input} value={areaList.find(a => a.name === c.area?.name && a.parish === c.area?.parish)?.id || (wantArea && areaList.find(a => `${a.name}, ${a.parish}` === wantArea)?.id) || ''} onChange={e => e.target.value && useArea(e.target.value)}>
                <option value="">{areaList.length ? 'Choose an area' : 'No areas yet. Add one in Real Estate Intelligence → Areas'}</option>
                {areaList.map(a => <option key={a.id} value={a.id}>{a.name}, {a.parish}</option>)}
              </select>
              {wantArea && !c.area?.on && <div style={{ fontSize: 12.5, color: '#667085', marginTop: 6 }}>You came from Areas with {wantArea}. Choose it above to add it to this pack.</div>}
              {c.area?.on && <div style={{ fontSize: 12.5, color: '#667085', marginTop: 6 }}>Figures were copied from Areas when you chose it. Choose the area again to refresh them. Anything not loaded shows as Not available.</div>}
            </div>
          </div>

          <div style={head}>The plan: furnishing, return, channels and wages (optional)</div>
          {(() => { const pl = { ...DEFAULT_PLAN, ...(c.plan || {}) }; const set = (patch: any) => edit(d => ({ ...d, plan: { ...DEFAULT_PLAN, ...(d.plan || {}), ...patch } }))
            return <div style={{ ...card, ...grid }}>
              <div style={{ gridColumn: '1 / -1' }}><label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}><input type="checkbox" checked={!!pl.on} onChange={e => set({ on: e.target.checked })} /> Show a plan section: payback, 1 to 7 year return, Airbnb and Booking.com, Jamaica wages</label></div>
              {pl.on && <>
                <Opt l="Furnishing cost (£)" v={pl.furnish_gbp} on={n => set({ furnish_gbp: n })} />
                <Opt l="Net income a month once let (£)" v={pl.monthly_net_gbp} on={n => set({ monthly_net_gbp: n })} />
                <Opt l="Net income growth a year (%)" v={pl.growth_pct} on={n => set({ growth_pct: n })} />
                <Opt l="Airbnb nightly rate (£)" v={pl.airbnb.nightly} on={n => set({ airbnb: { ...pl.airbnb, nightly: n } })} />
                <Opt l="Airbnb nights booked (%)" v={pl.airbnb.occ} on={n => set({ airbnb: { ...pl.airbnb, occ: n } })} />
                <Opt l="Airbnb fee (%)" v={pl.airbnb.fee} on={n => set({ airbnb: { ...pl.airbnb, fee: n } })} step={0.1} />
                <Opt l="Booking.com nightly rate (£)" v={pl.booking.nightly} on={n => set({ booking: { ...pl.booking, nightly: n } })} />
                <Opt l="Booking.com nights booked (%)" v={pl.booking.occ} on={n => set({ booking: { ...pl.booking, occ: n } })} />
                <Opt l="Booking.com fee (%)" v={pl.booking.fee} on={n => set({ booking: { ...pl.booking, fee: n } })} step={0.1} />
                <div style={{ gridColumn: '1 / -1' }}><span style={label}>Staff wages in Jamaica, one per line as: Role, J$ a month</span>
                  <textarea style={{ ...input, minHeight: 80 }} defaultValue={pl.wages.map(w => `${w.role}, ${w.jmd ?? ''}`).join('\n')} onBlur={e => set({ wages: e.target.value.split('\n').map(l => { const i = l.lastIndexOf(','); const role = (i < 0 ? l : l.slice(0, i)).trim(); const n = i < 0 ? NaN : Number(l.slice(i + 1).replace(/[^0-9.]/g, '')); return { role, jmd: Number.isFinite(n) && l.slice(i + 1).trim() !== '' ? n : null } }).filter(w => w.role) })} /></div>
                <div style={{ gridColumn: '1 / -1', fontSize: 12.5, color: '#667085' }}>Leave a figure empty and the pack shows Not entered. Nothing here is filled in for you, and the pack labels all of it as assumptions.</div></>}
            </div> })()}

          {c.kind !== 'property' && <><div style={head}>3. Can the car pay for the property?</div>
          <div style={{ ...card, ...grid }}>
            <Num l="Property rent a month if empty (J$)" v={c.cover.rent_jmd} on={n => edit(d => ({ ...d, cover: { ...d.cover, rent_jmd: n } }))} />
            <Num l="Car finance a month (J$)" v={c.cover.finance_jmd} on={n => edit(d => ({ ...d, cover: { ...d.cover, finance_jmd: n } }))} />
            <List l="Weekly car earnings to test in J$, separated by commas" v={c.cover.weekly_jmd} on={n => edit(d => ({ ...d, cover: { ...d.cover, weekly_jmd: n } }))} />
          </div></>}

          <div style={head}>Example: how we price a guaranteed rent offer</div>
          <div style={{ ...card, ...grid }}>
            <div style={{ gridColumn: '1 / -1' }}><label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}><input type="checkbox" checked={c.example.on} onChange={e => setEx({ on: e.target.checked })} />Show this worked example in the pack (all figures in pounds)</label></div>
            {c.example.on && <>
              <Txt wide l="Heading" v={c.example.title} on={s => setEx({ title: s })} />
              <Txt wide l="Intro" v={c.example.intro} on={s => setEx({ intro: s })} />
              <Num l="Market rent a month (£)" v={c.example.market_gbp} on={n => setEx({ market_gbp: n })} />
              <Num l="What the landlord really keeps (£)" v={c.example.keeps_gbp} on={n => setEx({ keeps_gbp: n })} />
              <Num l="Our income a month (£)" v={c.example.income_gbp} on={n => setEx({ income_gbp: n })} />
              <Num l="Our other costs a month (£)" v={c.example.costs_gbp} on={n => setEx({ costs_gbp: n })} />
              <Num l="Target profit (% of income)" v={c.example.target_pct} on={n => setEx({ target_pct: n })} />
              <Num l="Landlord is asking (£)" v={c.example.ask_gbp} on={n => setEx({ ask_gbp: n })} />
              <Num l="Term (years)" v={c.example.term_years} on={n => setEx({ term_years: Math.max(1, n) })} />
              <List l="Levels, percent below market, separated by commas (Light, Medium, Firm)" v={c.example.levels} on={n => setEx({ levels: n })} />
            </>}
          </div>

          <div style={head}>Small print</div>
          <div style={{ ...card, ...grid }}>
            <Txt wide l="Small print at the bottom" v={c.footer} on={s => edit(d => ({ ...d, footer: s }))} />
          </div>

          <div style={head}>Preview: what the investor sees</div>
          <div style={{ maxWidth: 620 }}><PackView data={c} name={name} company={brand.name} /></div>
        </Body>
      </CrmPage>
    )
  }

  // ---------------- all packs ----------------
  return (
    <CrmPage>
      <CrmHeader title="Pack Builder" subtitle="Build an investment pack, send the investor one private link and track where it has got to. Every pack is saved." actions={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button style={btn('gold')} disabled={busy} onClick={() => newPack()}>+ New pack</button><button style={btn('ghost')} disabled={busy} onClick={() => newPack(undefined, 'property')}>+ New property pack</button></div>} />
      <Body>
        {err && <div style={{ color: '#B42318', marginBottom: 12 }}>{err}</div>}
        {note && <div style={{ color: '#067647', marginBottom: 12 }}>{note}</div>}
        {packs.length === 0 ? <Empty>No packs yet. Press New pack for the car and property pack, or New property pack for the property breakdown only.</Empty> : (
          <div style={{ display: 'grid', gap: 8 }}>
            {packs.map(p => { const rn = rename?.id === p.id ? rename : null; return (
              <div key={p.id} style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 8, padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  {rn ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input autoFocus style={input} value={rn.name} onChange={e => setRename({ id: p.id, name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') (e.currentTarget.nextSibling as HTMLElement | null)?.click() }} />
                      <button style={btn('gold', true)} disabled={busy} onClick={async () => { await act({ action: 'update', id: p.id, name: rn.name }); setRename(null) }}>Save</button>
                      <button style={btn('ghost', true)} onClick={() => setRename(null)}>Cancel</button>
                    </div>
                  ) : <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <a onClick={() => open(p.id)} style={{ fontWeight: 700, color: '#1B2F6E', cursor: 'pointer' }}>{p.name}</a>
                      <button type="button" aria-label={`Rename ${p.name}`} title="Rename" onClick={() => setRename({ id: p.id, name: p.name })} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#667085', fontSize: 13, padding: 0 }}>Rename</button>
                    </div>
                    <div style={{ fontSize: 12, color: '#667085', marginTop: 3 }}>{p.kind === 'property' ? 'Property only · ' : ''}{p.prepared_for ? `For ${p.prepared_for} · ` : ''}{p.stage === 'draft' ? 'Link not live yet' : p.opens ? `Opened ${p.opens} ${p.opens === 1 ? 'time' : 'times'}, last ${when(p.last_opened_at)}` : `Sent ${when(p.sent_at)}, not opened yet`}{p.stage !== 'draft' && !p.active ? ' · Link paused' : ''}</div>
                  </>}
                </div>
                <Stage k={p.stage} />
                <button style={btn('gold', true)} onClick={() => open(p.id)}>Open</button>
                <button style={btn('ghost', true)} disabled={busy} onClick={() => newPack(p.id)}>Copy</button>
                {isAdmin && <button style={btn('ghost', true)} onClick={() => { if (confirm('Delete this pack? Its link stops working.')) act({ action: 'delete', id: p.id }) }}>Delete</button>}
              </div>
            ) })}
          </div>
        )}
      </Body>
    </CrmPage>
  )
}
