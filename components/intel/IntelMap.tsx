'use client'
// Jamaica map for Property Intelligence. Pins are approximate: an area or advertised location, never a surveyed boundary.
import { useEffect, useRef } from 'react'
import 'leaflet/dist/leaflet.css'

export type Pin = { id: string; title: string; kind: string; lat: number; lng: number; verification: string }
export const KIND_COLOR: Record<string, string> = { Development: '#2F6DB5', Land: '#7A3FB0', Opportunity: '#7A3FB0', 'Government project': '#0E7C55', 'Planning application': '#C98A00' }

export type Outline = { id: string; title: string; points: [number, number][]; acres?: number | null }
export default function IntelMap({ pins, placing, onPlace, outlines = [], tracing = [], onTrace }: { pins: Pin[]; placing: boolean; onPlace: (lat: number, lng: number) => void; outlines?: Outline[]; tracing?: [number, number][] | null; onTrace?: (lat: number, lng: number) => void }) {
  const box = useRef<HTMLDivElement>(null); const map = useRef<any>(null); const layer = useRef<any>(null); const L = useRef<any>(null); const cb = useRef(onPlace); const pl = useRef(placing); const tr = useRef(onTrace); const tracingOn = useRef(false)
  cb.current = onPlace; pl.current = placing; tr.current = onTrace; tracingOn.current = tracing !== null
  useEffect(() => {
    let dead = false
    ;(async () => {
      L.current = (await import('leaflet')).default
      if (dead || !box.current || map.current) return
      const m = L.current.map(box.current, { scrollWheelZoom: false }).setView([18.15, -77.3], 9)
      L.current.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 18 }).addTo(m)
      layer.current = L.current.layerGroup().addTo(m); map.current = m
      m.on('click', (e: any) => { if (tracingOn.current) tr.current?.(e.latlng.lat, e.latlng.lng); else if (pl.current) cb.current(e.latlng.lat, e.latlng.lng) })
      draw(); drawOutlines()
    })()
    return () => { dead = true; if (map.current) { map.current.remove(); map.current = null } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const draw = () => {
    if (!map.current || !layer.current) return
    layer.current.clearLayers()
    for (const p of pins) L.current.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: KIND_COLOR[p.kind] ?? '#667085', fillOpacity: .9 }).bindPopup(`<b>${p.title.replace(/</g, '&lt;')}</b><br>${p.kind}<br>${p.verification}<br><i>Approximate location</i>`).addTo(layer.current)
  }
  const drawOutlines = () => {
    if (!map.current || !layer.current || !L.current) return
    for (const o of outlines) L.current.polygon(o.points, { color: '#7A3FB0', weight: 2, fillOpacity: .15 }).bindPopup(`<b>${o.title.replace(/</g, '&lt;')}</b><br>${o.acres != null ? o.acres + ' acres traced' : 'Traced outline'}<br><i>Indicative outline traced by hand, not a survey</i>`).addTo(layer.current)
    if (tracing && tracing.length) {
      if (tracing.length > 2) L.current.polygon(tracing, { color: '#C0392B', weight: 2, dashArray: '5 4', fillOpacity: .1 }).addTo(layer.current)
      else L.current.polyline(tracing, { color: '#C0392B', weight: 2, dashArray: '5 4' }).addTo(layer.current)
      for (const p of tracing) L.current.circleMarker(p, { radius: 4, color: '#C0392B', fillColor: '#fff', fillOpacity: 1, weight: 2 }).addTo(layer.current)
    }
  }
  useEffect(() => { draw(); drawOutlines() }, [pins, outlines, tracing])
  useEffect(() => { if (box.current) box.current.style.cursor = placing || tracing !== null ? 'crosshair' : '' }, [placing, tracing])
  return <div ref={box} style={{ height: 460, borderRadius: 8, border: '1px solid #E4E9F2', background: '#a8d3da' }} />
}
