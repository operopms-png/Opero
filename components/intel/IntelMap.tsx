'use client'
// Jamaica map for Property Intelligence. Pins are approximate: an area or advertised location, never a surveyed boundary.
import { useEffect, useRef } from 'react'
import 'leaflet/dist/leaflet.css'

export type Pin = { id: string; title: string; kind: string; lat: number; lng: number; verification: string }
export const KIND_COLOR: Record<string, string> = { Development: '#2F6DB5', Land: '#7A3FB0', Opportunity: '#7A3FB0', 'Government project': '#0E7C55', 'Planning application': '#C98A00' }

export default function IntelMap({ pins, placing, onPlace }: { pins: Pin[]; placing: boolean; onPlace: (lat: number, lng: number) => void }) {
  const box = useRef<HTMLDivElement>(null); const map = useRef<any>(null); const layer = useRef<any>(null); const L = useRef<any>(null); const cb = useRef(onPlace); const pl = useRef(placing)
  cb.current = onPlace; pl.current = placing
  useEffect(() => {
    let dead = false
    ;(async () => {
      L.current = (await import('leaflet')).default
      if (dead || !box.current || map.current) return
      const m = L.current.map(box.current, { scrollWheelZoom: false }).setView([18.15, -77.3], 9)
      L.current.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 18 }).addTo(m)
      layer.current = L.current.layerGroup().addTo(m); map.current = m
      m.on('click', (e: any) => { if (pl.current) cb.current(e.latlng.lat, e.latlng.lng) })
      draw()
    })()
    return () => { dead = true; if (map.current) { map.current.remove(); map.current = null } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const draw = () => {
    if (!map.current || !layer.current) return
    layer.current.clearLayers()
    for (const p of pins) L.current.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: KIND_COLOR[p.kind] ?? '#667085', fillOpacity: .9 }).bindPopup(`<b>${p.title.replace(/</g, '&lt;')}</b><br>${p.kind}<br>${p.verification}<br><i>Approximate location</i>`).addTo(layer.current)
  }
  useEffect(draw, [pins])
  useEffect(() => { if (box.current) box.current.style.cursor = placing ? 'crosshair' : '' }, [placing])
  return <div ref={box} style={{ height: 460, borderRadius: 8, border: '1px solid #E4E9F2', background: '#a8d3da' }} />
}
