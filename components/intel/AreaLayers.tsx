'use client'
// Real Estate Intelligence → Map: area layers. One layer at a time, each drawn from the figures in Real Estate Intelligence → Areas.
// Circles sit at town centres (not boundaries). Areas with no figure for the chosen layer are listed as Not loaded, never guessed.
import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import { staffApi } from '@/lib/staff-api'
import { placeOf } from '@/lib/area-coords'

const NAVY = '#1B2B6B', INK = '#1f2a44', MUTED = '#667085', LINE = '#E4E9F2'
type Layer = { key: string; label: string; color: string; unit: string; get: (a: any) => number | null }
const num = (v: any) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v))
const LAYERS: Layer[] = [
  { key: 'booked', label: 'Nights booked (busy month)', color: '#2F6DB5', unit: 'nights', get: a => num(a.booked_busy) },
  { key: 'damage', label: 'Hurricane Melissa damage', color: '#C0392B', unit: 'damaged buildings', get: a => num(a.damaged_buildings) },
  { key: 'census', label: 'Census households', color: '#7A3FB0', unit: 'households', get: a => num(a.households) },
  { key: 'recovery', label: 'Hurricane recovery (quiet month as % of busy)', color: '#0E7C55', unit: '%', get: a => { const b = num(a.booked_busy), l = num(a.booked_low); return b && l !== null ? Math.round(l / b * 100) : null } },
]
const PENDING = ['Buildings (OpenStreetMap)', 'Amenities (OpenStreetMap)']

export default function AreaLayers() {
  const [areas, setAreas] = useState<any[] | null>(null); const [key, setKey] = useState('booked')
  const box = useRef<HTMLDivElement>(null); const map = useRef<any>(null); const grp = useRef<any>(null); const LRef = useRef<any>(null)
  useEffect(() => { staffApi('/api/areas').then(d => setAreas(d.areas ?? [])).catch(() => setAreas([])) }, [])
  const layer = LAYERS.find(l => l.key === key)!
  const rows = (areas ?? []).map(a => ({ a, v: layer.get(a), at: placeOf(a.name, a.parish) }))
  const drawn = rows.filter(r => r.v !== null && r.at), missing = rows.filter(r => r.v === null), noPos = rows.filter(r => r.v !== null && !r.at)
  useEffect(() => {
    if (areas === null || !box.current) return
    ;(async () => {
      const L = (LRef.current ??= (await import('leaflet')).default)
      if (!box.current) return
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false }).setView([18.15, -77.3], 8)
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(map.current)
        grp.current = L.layerGroup().addTo(map.current)
      }
      grp.current.clearLayers()
      const max = Math.max(1, ...drawn.map(r => r.v as number))
      for (const r of drawn) L.circle(r.at!.pos, { radius: 4000 + 16000 * Math.sqrt((r.v as number) / max), color: layer.color, weight: 2, fillColor: layer.color, fillOpacity: .3 })
        .bindPopup(`<b>${String(r.a.name).replace(/</g, '&lt;')}</b>, ${String(r.a.parish).replace(/</g, '&lt;')}<br>${layer.label}: ${(r.v as number).toLocaleString()} ${layer.unit}<br><i>${r.at!.exact ? 'Town centre' : 'Parish centre'}, not a boundary</i>`).addTo(grp.current)
      map.current.invalidateSize()
      if (drawn.length) map.current.fitBounds(L.latLngBounds(drawn.map(r => r.at!.pos)), { padding: [70, 70], maxZoom: 10 })
      setTimeout(() => map.current?.invalidateSize(), 150)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas, key])
  useEffect(() => () => { map.current?.remove(); map.current = null }, [])
  return (
    <div style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 12, padding: 16, minWidth: 0 }}>
      <b style={{ fontSize: 16, color: INK }}>Area layers</b>
      <p style={{ background: '#EEF3FB', border: `1px solid ${LINE}`, borderRadius: 8, padding: '8px 12px', fontSize: 13, color: INK, margin: '10px 0' }}>One layer at a time, from the figures entered in Real Estate Intelligence → Areas. Circles are drawn at town or parish centres, not boundaries, and a bigger circle means a bigger figure.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {LAYERS.map(l => <button key={l.key} type="button" aria-pressed={key === l.key} onClick={() => setKey(l.key)} style={{ font: 'inherit', fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 20, border: `1px solid ${key === l.key ? NAVY : LINE}`, background: key === l.key ? NAVY : '#fff', color: key === l.key ? '#fff' : INK, cursor: 'pointer' }}>{l.label}</button>)}
        {PENDING.map(p => <span key={p} title="No OpenStreetMap extract is loaded yet" style={{ fontSize: 12.5, padding: '6px 12px', borderRadius: 20, border: `1px dashed ${LINE}`, color: MUTED }}>{p}: Not loaded</span>)}
      </div>
      <div ref={box} style={{ height: 420, borderRadius: 8, border: `1px solid ${LINE}`, background: '#E9EEF6' }} aria-label="Map of area layers" />
      <div style={{ fontSize: 12.5, color: MUTED, marginTop: 8, lineHeight: 1.6 }}>
        {areas === null ? 'Loading areas…' : !areas.length ? 'No areas yet. Add them in Real Estate Intelligence → Areas.' : <>
          {drawn.length} area{drawn.length === 1 ? '' : 's'} shown.
          {missing.length > 0 && <> Not loaded for this layer: {missing.map(r => r.a.name).join(', ')}.</>}
          {noPos.length > 0 && <> No map position for: {noPos.map(r => r.a.name).join(', ')}.</>}</>}
      </div>
    </div>
  )
}
