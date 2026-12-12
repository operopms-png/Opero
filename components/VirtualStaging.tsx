'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'

// Virtual Staging panel, shared by Developments (units, rooms), Client Properties and saved deals in Deal Analyser.
// Pick or upload a photo of an empty room, choose a style, and get it back furnished. Every result is labelled
// "Virtually staged". Results are saved against the record (staged_images), so they are there next time and for the team.

type Item = { id: string; source_url: string; result_url: string; style: string; room_type: string; audience: string; created_at: string }
const BLUE = '#2F6DB5'
const lbl: React.CSSProperties = { display: 'block', fontSize: 11, fontWeight: 600, color: '#667085', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '.05em' }
const sel: React.CSSProperties = { width: '100%', padding: '7px 9px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 13, fontFamily: 'inherit', background: '#fff', boxSizing: 'border-box' }
const OWN = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pm-files/`

async function hdr() {
  const { data: { session } } = await supabase.auth.getSession()
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }
}

export default function VirtualStaging({ refType, refId, refLabel, photos = [], defaultRoom, onCount }: {
  refType: 'dev_unit' | 'dev_room' | 'client_property' | 'deal'
  refId: string; refLabel: string
  photos?: (string | null | undefined)[]
  defaultRoom?: string
  onCount?: (n: number) => void
}) {
  const [items, setItems] = useState<Item[]>([])
  const [opts, setOpts] = useState<{ styles: string[]; rooms: string[]; audiences: string[] }>({ styles: [], rooms: [], audiences: [] })
  const [ready, setReady] = useState(true)
  const [src, setSrc] = useState('')
  const [style, setStyle] = useState('Modern')
  const [room, setRoom] = useState(defaultRoom || 'Living room')
  const [aud, setAud] = useState('Professionals')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [big, setBig] = useState<Item | null>(null)
  const [house, setHouse] = useState<{ name: string; brief: string; reference_urls: string[] } | null>(null)
  const [editing, setEditing] = useState(false)
  const [hn, setHn] = useState(''); const [hb, setHb] = useState(''); const [hr, setHr] = useState<string[]>([])
  const [hmsg, setHmsg] = useState('')
  const picked = useRef(false)
  const refFile = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const mine = photos.filter((p): p is string => !!p && p.startsWith(OWN()))

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/virtual-staging?ref_type=${refType}&ref_id=${encodeURIComponent(refId)}`, { headers: await hdr() })
      const d = await r.json()
      if (r.ok) { setItems(d.items || []); setOpts(d.options); setReady(!!d.ready); setHouse(d.house || null); if (d.house && !picked.current) { picked.current = true; setStyle('house') } onCount?.((d.items || []).length) }
    } catch { /* the panel still shows */ }
  }, [refType, refId, onCount])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!src && mine[0]) setSrc(mine[0]) }, [mine, src])

  async function upload(f: File | undefined) {
    if (!f) return
    setErr(''); setBusy(true)
    const ext = f.name.split('.').pop()
    const path = `virtual-staging-source/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const { error } = await supabase.storage.from('pm-files').upload(path, f)
    setBusy(false)
    if (error) { setErr('Could not upload that photo: ' + error.message); return }
    setSrc(supabase.storage.from('pm-files').getPublicUrl(path).data.publicUrl)
  }
  async function go() {
    if (!src) { setErr('Pick or upload a photo of the empty room first'); return }
    setErr(''); setBusy(true)
    try {
      const r = await fetch('/api/virtual-staging', { method: 'POST', headers: await hdr(), body: JSON.stringify({ action: 'generate', ref_type: refType, ref_id: refId, ref_label: refLabel, source_url: src, style, room_type: room, audience: aud, note }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setErr(d.error || 'Could not furnish that photo'); else { setNote(''); await load() }
    } catch (e: any) { setErr(e?.message || 'Something went wrong') }
    setBusy(false)
  }
  function openHouse() { setHn(house?.name || 'NOVOURQ'); setHb(house?.brief || ''); setHr(house?.reference_urls || []); setHmsg(''); setEditing(e => !e) }
  async function addRef(f: File | undefined) {
    if (!f || hr.length >= 4) return
    const path = `virtual-staging-style/${Date.now()}-${Math.random().toString(36).slice(2)}.${f.name.split('.').pop()}`
    const { error } = await supabase.storage.from('pm-files').upload(path, f)
    if (error) { setHmsg('Could not upload that photo: ' + error.message); return }
    setHr(x => [...x, supabase.storage.from('pm-files').getPublicUrl(path).data.publicUrl])
  }
  async function saveHouse() {
    setHmsg('')
    const r = await fetch('/api/virtual-staging', { method: 'POST', headers: await hdr(), body: JSON.stringify({ action: 'save_house_style', name: hn, brief: hb, reference_urls: hr }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setHmsg(d.error || 'Could not save'); return }
    setHouse(d.house); setStyle('house'); picked.current = true; setEditing(false)
  }
  async function del(id: string) {
    if (!confirm('Delete this furnished photo?')) return
    await fetch('/api/virtual-staging', { method: 'POST', headers: await hdr(), body: JSON.stringify({ action: 'delete', id }) })
    load()
  }

  return (
    <div style={{ border: '1px solid #E4E7EC', borderRadius: 12, padding: 16, background: '#F9FAFB', marginTop: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#323338' }}>Virtual Staging</div>
        <div style={{ fontSize: 12, color: '#667085' }}>See how this space could be furnished before you spend a penny on furniture.</div>
      </div>
      {!ready && <div style={{ fontSize: 12, color: '#B54708', background: '#FEF0C7', borderRadius: 8, padding: '8px 10px', margin: '8px 0' }}>The image service key has not been added on the server yet, so photos cannot be furnished until it is.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, margin: '10px 0' }}>
        <div><label style={lbl}>Room</label><select value={room} onChange={e => setRoom(e.target.value)} style={sel}>{opts.rooms.map(o => <option key={o}>{o}</option>)}</select></div>
        <div><label style={lbl}>Style</label><select value={style} onChange={e => setStyle(e.target.value)} style={sel}>{house && <option value="house">{house.name} house style</option>}{opts.styles.map(o => <option key={o}>{o}</option>)}</select>
          <button type="button" onClick={openHouse} style={{ fontSize: 11.5, color: BLUE, background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0 0', fontFamily: 'inherit' }}>{house ? 'Edit house style' : 'Set up your house style'}</button></div>
        <div><label style={lbl}>Furnished for</label><select value={aud} onChange={e => setAud(e.target.value)} style={sel}>{opts.audiences.map(o => <option key={o}>{o}</option>)}</select></div>
      </div>
      {editing && (
        <div style={{ background: '#fff', border: `1px solid ${BLUE}`, borderRadius: 10, padding: 12, margin: '0 0 12px' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#323338', marginBottom: 2 }}>House style</div>
          <div style={{ fontSize: 12, color: '#667085', marginBottom: 8 }}>Describe the look you want every property to share, and add up to 4 reference photos. Every furnish in this style follows it, so your homes are recognisable at a glance.</div>
          <label style={lbl}>Name</label><input value={hn} onChange={e => setHn(e.target.value)} maxLength={40} style={{ ...sel, marginBottom: 8 }} />
          <label style={lbl}>The look, in words (colours, materials, furniture, a signature piece in every room)</label>
          <textarea value={hb} onChange={e => setHb(e.target.value)} maxLength={2000} rows={7} style={{ ...sel, resize: 'vertical', marginBottom: 8 }} />
          <label style={lbl}>Reference photos ({hr.length}/4)</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
            {hr.map(u => <span key={u} style={{ position: 'relative' }}><img src={u} alt="" style={{ width: 72, height: 54, objectFit: 'cover', borderRadius: 8, display: 'block' }} /><button type="button" onClick={() => setHr(x => x.filter(y => y !== u))} aria-label="Remove" style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 9, border: 'none', background: '#EF4444', color: '#fff', fontSize: 11, cursor: 'pointer', lineHeight: '18px', padding: 0 }}>×</button></span>)}
            {hr.length < 4 && <button type="button" onClick={() => refFile.current?.click()} style={{ fontSize: 12, fontWeight: 600, color: BLUE, background: '#fff', border: `1px dashed ${BLUE}`, borderRadius: 8, padding: '14px 12px', cursor: 'pointer' }}>+ Add reference</button>}
            <input ref={refFile} type="file" accept="image/*" hidden onChange={e => { addRef(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" onClick={saveHouse} disabled={!hb.trim() && hr.length === 0} style={{ fontSize: 13, fontWeight: 600, color: '#fff', background: !hb.trim() && hr.length === 0 ? '#98A2B3' : BLUE, border: 'none', borderRadius: 8, padding: '8px 14px', cursor: 'pointer' }}>Save house style</button>
            <button type="button" onClick={() => setEditing(false)} style={{ fontSize: 13, color: '#475467', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
            {hmsg && <span style={{ fontSize: 12, color: '#B42318' }}>{hmsg}</span>}
          </div>
        </div>
      )}
      <label style={lbl}>Photo of the empty room</label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        {[...new Set([...mine, ...(src && !mine.includes(src) ? [src] : [])])].map(p => (
          <img key={p} src={p} alt="" onClick={() => setSrc(p)} style={{ width: 72, height: 54, objectFit: 'cover', borderRadius: 8, cursor: 'pointer', border: src === p ? `2px solid ${BLUE}` : '2px solid transparent' }} />
        ))}
        <button type="button" onClick={() => file.current?.click()} disabled={busy} style={{ fontSize: 12, fontWeight: 600, color: BLUE, background: '#fff', border: `1px dashed ${BLUE}`, borderRadius: 8, padding: '14px 12px', cursor: 'pointer' }}>+ Upload photo</button>
        <input ref={file} type="file" accept="image/*" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <input value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="Optional: anything specific, e.g. a desk by the window, two single beds" style={{ ...sel, marginBottom: 10 }} />
      <button type="button" onClick={go} disabled={busy || !src} style={{ fontSize: 13, fontWeight: 600, color: '#fff', background: busy || !src ? '#98A2B3' : BLUE, border: 'none', borderRadius: 8, padding: '9px 16px', cursor: busy || !src ? 'default' : 'pointer' }}>{busy ? 'Working, this takes up to a minute…' : 'Furnish this room'}</button>
      {err && <div style={{ fontSize: 12, color: '#B42318', marginTop: 8 }}>{err}</div>}
      {items.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))', gap: 10, marginTop: 14 }}>
          {items.map(it => (
            <div key={it.id} style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ position: 'relative' }}>
                <img src={it.result_url} alt={`${it.room_type} staged ${it.style}`} onClick={() => setBig(it)} style={{ display: 'block', width: '100%', height: 150, objectFit: 'cover', cursor: 'zoom-in' }} />
                <span style={{ position: 'absolute', left: 8, bottom: 8, fontSize: 10, fontWeight: 700, letterSpacing: '.04em', color: '#fff', background: 'rgba(25,45,95,.85)', borderRadius: 4, padding: '2px 6px' }}>Virtually staged</span>
              </div>
              <div style={{ padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <div style={{ fontSize: 12, color: '#475467' }}>{it.room_type} · {it.style}<div style={{ fontSize: 11, color: '#98A2B3' }}>For {it.audience?.toLowerCase()} · {String(it.created_at).slice(0, 10)}</div></div>
                <button type="button" onClick={() => del(it.id)} style={{ fontSize: 12, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {big && (
        <div onClick={() => setBig(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, cursor: 'zoom-out' }}>
          <div style={{ display: 'grid', gridTemplateColumns: big.source_url ? 'repeat(auto-fit,minmax(280px,1fr))' : '1fr', gap: 12, maxWidth: 1100, width: '100%' }}>
            <figure style={{ margin: 0 }}><img src={big.source_url} alt="Original" style={{ width: '100%', borderRadius: 8 }} /><figcaption style={{ color: '#fff', fontSize: 12, marginTop: 4 }}>Original</figcaption></figure>
            <figure style={{ margin: 0 }}><img src={big.result_url} alt="Virtually staged" style={{ width: '100%', borderRadius: 8 }} /><figcaption style={{ color: '#fff', fontSize: 12, marginTop: 4 }}>Virtually staged · {big.room_type}, {big.style}</figcaption></figure>
          </div>
        </div>
      )}
    </div>
  )
}
