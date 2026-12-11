'use client'
// Cyber Center visuals, white theme: a rotating dotted globe with live attack arcs, and a flat dot map for threat distribution.
// Pure canvas, no map library. Land comes from lib/cyber-land.ts. Drag the globe to turn it; it turns itself slowly otherwise.
import React, { useEffect, useRef } from 'react'
import { landCells } from '@/lib/cyber-land'
import type { CyberEvent } from '@/lib/cyber-geo'

const RAD = Math.PI / 180
export const CYBER = { ink: '#1F3A5F', muted: '#5B7394', faint: '#8EA3BE', line: '#DCE6F3', accent: '#3B7DD8', red: '#D93F4C', green: '#1E9E6A', amber: '#D9822B', violet: '#7C5CE0', cyan: '#1FA2D0' }

type Pt = { lat: number; lon: number }
// Unit vector of a point, and back.
const vec = (lat: number, lon: number): [number, number, number] => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]
const unvec = (v: [number, number, number]): Pt => ({ lat: Math.asin(Math.max(-1, Math.min(1, v[2] / Math.hypot(...v)))) / RAD, lon: Math.atan2(v[1], v[0]) / RAD })
function slerp(a: Pt, b: Pt, t: number): [number, number, number] {
  const A = vec(a.lat, a.lon), B = vec(b.lat, b.lon)
  const d = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])))
  if (d < 1e-6) return A
  const k1 = Math.sin((1 - t) * d) / Math.sin(d), k2 = Math.sin(t * d) / Math.sin(d)
  return [k1 * A[0] + k2 * B[0], k1 * A[1] + k2 * B[1], k1 * A[2] + k2 * B[2]]
}

export function Globe({ events, height = 460 }: { events: CyberEvent[]; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const evRef = useRef(events)
  useEffect(() => { evRef.current = events }, [events])
  const state = useRef({ lon: -40, lat: 22, drag: false, lx: 0, ly: 0, t0: 0 })

  useEffect(() => {
    const cv = ref.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    const land = landCells().map(([lon, lat]) => vec(lat, lon))
    let raf = 0, w = 0, h = 0, last = 0
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const fit = () => { const r = cv.getBoundingClientRect(); w = r.width; h = r.height; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(cv)
    // First view: turn to the middle of the latest attack so the globe opens on something.
    const first = evRef.current.find(e => e.src_lat != null && e.dst_lat != null)
    if (first) { const m = unvec(slerp({ lat: first.src_lat!, lon: first.src_lon! }, { lat: first.dst_lat!, lon: first.dst_lon! }, 0.5)); state.current.lon = m.lon; state.current.lat = Math.max(-35, Math.min(45, m.lat)) }

    const down = (e: PointerEvent) => { state.current.drag = true; state.current.lx = e.clientX; state.current.ly = e.clientY; cv.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => { const s = state.current; if (!s.drag) return; s.lon -= (e.clientX - s.lx) * 0.35; s.lat = Math.max(-60, Math.min(60, s.lat + (e.clientY - s.ly) * 0.3)); s.lx = e.clientX; s.ly = e.clientY }
    const up = () => { state.current.drag = false }
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (document.hidden) return
      const dt = last ? Math.min(60, now - last) : 16; last = now
      const s = state.current
      if (!s.drag) s.lon += dt * 0.004
      const R = Math.min(w, h) * 0.42, cx = w * 0.5, cy = h * 0.5
      const l0 = s.lon * RAD, p0 = s.lat * RAD
      const sinp0 = Math.sin(p0), cosp0 = Math.cos(p0)
      // v is a unit vector in world axes; returns screen x, y and depth z (positive = facing us).
      const proj = (v: [number, number, number], r = 1) => {
        const lat = Math.asin(v[2]), lon = Math.atan2(v[1], v[0]), dl = lon - l0
        const cl = Math.cos(lat), x = cl * Math.sin(dl), y = cosp0 * Math.sin(lat) - sinp0 * cl * Math.cos(dl), z = sinp0 * Math.sin(lat) + cosp0 * cl * Math.cos(dl)
        return { x: cx + R * r * x, y: cy - R * r * y, z }
      }
      ctx.clearRect(0, 0, w, h)
      // soft halo and sphere
      const halo = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.25); halo.addColorStop(0, 'rgba(59,125,216,0.16)'); halo.addColorStop(1, 'rgba(59,125,216,0)')
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, 7); ctx.fill()
      const sph = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R)
      sph.addColorStop(0, '#FFFFFF'); sph.addColorStop(0.65, '#EEF4FC'); sph.addColorStop(1, '#D3E3F6')
      ctx.fillStyle = sph; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill()
      ctx.strokeStyle = '#BDD3EC'; ctx.lineWidth = 1; ctx.stroke()
      // graticule
      ctx.strokeStyle = 'rgba(59,125,216,0.10)'; ctx.lineWidth = 0.7
      for (let lat = -60; lat <= 60; lat += 30) { ctx.beginPath(); let pen = false; for (let lon = -180; lon <= 180; lon += 4) { const p = proj(vec(lat, lon)); if (p.z > 0) { pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); pen = true } else pen = false } ctx.stroke() }
      for (let lon = -180; lon < 180; lon += 30) { ctx.beginPath(); let pen = false; for (let lat = -88; lat <= 88; lat += 4) { const p = proj(vec(lat, lon)); if (p.z > 0) { pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); pen = true } else pen = false } ctx.stroke() }
      // land dots, fading towards the edge
      const dot = Math.max(1.6, R / 85)
      for (const v of land) {
        const p = proj(v); if (p.z <= 0.02) continue
        ctx.fillStyle = `rgba(47,109,181,${(0.32 + 0.6 * p.z).toFixed(2)})`
        ctx.fillRect(p.x - dot / 2, p.y - dot / 2, dot, dot)
      }
      // attack arcs: newest first, at most 12
      const evs = evRef.current.filter(e => e.src_lat != null && e.src_lon != null && e.dst_lat != null && e.dst_lon != null).slice(0, 12)
      evs.forEach((e, idx) => {
        const a = { lat: e.src_lat!, lon: e.src_lon! }, b = { lat: e.dst_lat!, lon: e.dst_lon! }
        const col = e.status === 'open' ? CYBER.red : e.status === 'blocked' ? CYBER.amber : CYBER.accent
        ctx.lineWidth = idx === 0 ? 1.8 : 1.1; ctx.strokeStyle = col; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -now / 60
        ctx.globalAlpha = idx === 0 ? 1 : 0.55
        ctx.beginPath(); let pen = false
        const N = 40
        for (let i = 0; i <= N; i++) {
          const t = i / N, v = slerp(a, b, t), lift = 1 + 0.28 * Math.sin(Math.PI * t)
          const p = proj(v, lift); if (p.z > 0.0) { pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); pen = true } else pen = false
        }
        ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1
        // a bead travelling from source to target
        const tt = ((now / 2200) + idx * 0.23) % 1, bv = slerp(a, b, tt), bp = proj(bv, 1 + 0.28 * Math.sin(Math.PI * tt))
        if (bp.z > 0) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bp.x, bp.y, 2.4, 0, 7); ctx.fill() }
        const sp = proj(vec(a.lat, a.lon)), dp = proj(vec(b.lat, b.lon))
        if (sp.z > 0) { const pulse = (now / 900 + idx) % 1; ctx.strokeStyle = col; ctx.globalAlpha = 0.5 * (1 - pulse); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(sp.x, sp.y, 4 + pulse * 12, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sp.x, sp.y, 4.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke() }
        if (dp.z > 0) { ctx.fillStyle = '#fff'; ctx.strokeStyle = CYBER.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(dp.x, dp.y, 5, 0, 7); ctx.fill(); ctx.stroke() }
      })
      // rim light
      const rim = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R); rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(120,160,210,0.18)')
      ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill()
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up) }
  }, [])

  return <canvas ref={ref} aria-label="Globe showing recent attacks" style={{ width: '100%', height, display: 'block', cursor: 'grab', touchAction: 'none' }} />
}

// Flat dot map: where attacks come from. Dot size follows the count.
export function DotMap({ points, height = 150 }: { points: { country: string; lat: number; lon: number; count: number }[]; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = r.width * dpr; cv.height = r.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const w = r.width, h = r.height, cell = w / 180
    const X = (lon: number) => ((lon + 180) / 360) * w, Y = (lat: number) => ((90 - lat) / 180) * h * 1.0
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#C9DCF2'
    const ch = h / 90
    for (const [lon, lat] of landCells()) { if (lat < -58) continue; ctx.fillRect(X(lon) - cell * 0.45, Y(lat) - ch * 0.45, cell * 0.9, ch * 0.9) }
    const max = Math.max(1, ...points.map(p => p.count))
    for (const p of points) {
      const rad = 3 + 7 * Math.sqrt(p.count / max)
      ctx.fillStyle = 'rgba(217,63,76,0.22)'; ctx.beginPath(); ctx.arc(X(p.lon), Y(p.lat), rad, 0, 7); ctx.fill()
      ctx.fillStyle = CYBER.red; ctx.beginPath(); ctx.arc(X(p.lon), Y(p.lat), 2.4, 0, 7); ctx.fill()
    }
  }, [points])
  return <canvas ref={ref} aria-label="Where attacks come from" style={{ width: '100%', height, display: 'block' }} />
}
