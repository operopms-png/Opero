'use client'
// Instagram carousel for one area: three 1080 x 1350 slides drawn from the figures in Areas (hex map, nights booked by month, Comment EARN).
// Nothing is made up: the chart needs the monthly nights booked entered for the area, and each figure carries its source line.
import { useCompanyBrand } from '@/lib/use-company-brand'
import { useEffect, useRef, useState } from 'react'

const NAVY = '#1B2B6B', BLUE = '#3F6FB5', PALE = '#EAF0FA', INK = '#1f2a44', W = 1080, H = 1350
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function hex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) } ctx.closePath() }
function wrap(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, mw: number, lh: number) { const w = t.split(' '); let l = ''; for (const s of w) { if (ctx.measureText(l + s).width > mw && l) { ctx.fillText(l.trim(), x, y); y += lh; l = '' } l += s + ' ' } ctx.fillText(l.trim(), x, y); return y }

export function drawSlide(c: HTMLCanvasElement, i: number, a: any, company: string) {
  c.width = W; c.height = H; const ctx = c.getContext('2d')!
  ctx.fillStyle = i === 2 ? NAVY : '#fff'; ctx.fillRect(0, 0, W, H)
  const dark = i === 2, fg = dark ? '#fff' : INK
  ctx.fillStyle = dark ? '#fff' : NAVY; ctx.font = '700 34px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(company.toUpperCase(), 70, 100)
  const src = [a.booked_source, a.booked_on ? new Date(a.booked_on).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : ''].filter(Boolean).join(', ')
  if (i === 0) {
    ctx.fillStyle = PALE; ctx.fillRect(70, 520, W - 140, 640)
    const r = 46, dx = r * Math.sqrt(3), dy = r * 1.5
    for (let row = 0; row < 7; row++) for (let col = 0; col < 11; col++) { const cx = 110 + col * dx + (row % 2 ? dx / 2 : 0), cy = 560 + row * dy; if (cx > W - 100 || cy > 1130) continue; const mid = Math.abs(col - 5) + Math.abs(row - 3) < 3; hex(ctx, cx, cy, r - 4); ctx.fillStyle = mid ? BLUE : '#C9D7EE'; ctx.fill() }
    ctx.fillStyle = INK; ctx.font = '700 72px Arial, sans-serif'; wrap(ctx, `What owners can earn in ${a.name}`, 70, 230, W - 140, 86)
    ctx.font = '400 32px Arial, sans-serif'; ctx.fillStyle = '#667085'; ctx.fillText(`${a.parish}, Jamaica. Illustrative map, not to scale.`, 70, 470)
    ctx.fillStyle = INK; ctx.font = '600 34px Arial, sans-serif'
    const bits = [a.booked_busy != null && `${a.booked_busy}% of nights booked, Dec to Mar`, a.booked_low != null && `${a.booked_low}% of nights booked, Apr to Nov`].filter(Boolean) as string[]
    bits.forEach((b, k) => ctx.fillText(b, 70, 1220 + k * 48))
  } else if (i === 1) {
    ctx.fillStyle = fg; ctx.font = '700 62px Arial, sans-serif'; wrap(ctx, `Nights booked through the year in ${a.name}`, 70, 230, W - 140, 76)
    const m: (number | null)[] = Array.isArray(a.monthly_booked) ? a.monthly_booked.map((x: any) => (x === null || x === '' || isNaN(Number(x)) ? null : Number(x))) : []
    if (!m.some(v => v !== null)) { ctx.fillStyle = '#667085'; ctx.font = '400 36px Arial, sans-serif'; wrap(ctx, 'Monthly nights booked are not loaded for this area yet. Enter them in Real Estate Intelligence, Areas.', 70, 640, W - 140, 50) }
    else {
      const top = Math.max(1, ...m.map(v => v ?? 0)), bw = (W - 140) / 12, base = 1130, mh = 600
      m.forEach((v, k) => { const h = (v ?? 0) / top * mh; ctx.fillStyle = v === null ? '#E4E7EC' : BLUE; ctx.fillRect(70 + k * bw + 8, base - h, bw - 16, h); ctx.fillStyle = INK; ctx.font = '600 24px Arial, sans-serif'; ctx.textAlign = 'center'; if (v !== null) ctx.fillText(`${v}%`, 70 + k * bw + bw / 2, base - h - 12); ctx.fillStyle = '#667085'; ctx.font = '400 24px Arial, sans-serif'; ctx.fillText(MONTHS[k], 70 + k * bw + bw / 2, base + 36) })
      ctx.textAlign = 'left'
    }
  } else {
    ctx.fillStyle = fg; ctx.font = '700 84px Arial, sans-serif'; wrap(ctx, 'Own a home in Jamaica?', 70, 420, W - 140, 100)
    ctx.font = '400 42px Arial, sans-serif'; wrap(ctx, 'See what it could earn as a furnished stay, with nothing to pay to find out.', 70, 620, W - 140, 58)
    ctx.fillStyle = '#fff'; ctx.fillRect(70, 860, W - 140, 150); ctx.fillStyle = NAVY; ctx.font = '700 70px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Comment EARN', W / 2, 960); ctx.textAlign = 'left'
  }
  ctx.textAlign = 'left'; ctx.fillStyle = dark ? '#B8C4E0' : '#667085'; ctx.font = '400 24px Arial, sans-serif'
  if (i < 2 && src) ctx.fillText(`Source: ${src}`, 70, 1300)
  if (i === 2) ctx.fillText('Figures are indicative and not a promise of income.', 70, 1300)
}

export default function Carousel({ area, company: companyProp }: { area: any; company?: string }) {
  const brand = useCompanyBrand()
  const company = companyProp ?? brand.name
  const refs = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)]
  const [n, setN] = useState(0)
  useEffect(() => { refs.forEach((r, i) => r.current && drawSlide(r.current, i, area, company)); setN(x => x + 1) }, [area, company]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = (i: number) => { const c = refs[i].current; if (!c) return; c.toBlob(b => { if (!b) return; const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `${String(area.name).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-slide-${i + 1}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000) }, 'image/png') }
  return <div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
      {refs.map((r, i) => <div key={i}><canvas ref={r} style={{ width: '100%', height: 'auto', border: '1px solid #E4E9F2', borderRadius: 8, display: 'block' }} /><button type="button" onClick={() => save(i)} style={{ marginTop: 6, font: 'inherit', fontSize: 12.5, fontWeight: 600, padding: '6px 10px', borderRadius: 6, border: '1px solid #E4E9F2', background: '#fff', color: NAVY, cursor: 'pointer' }}>Download slide {i + 1}</button></div>)}
    </div>
    <p style={{ fontSize: 12, color: '#667085', margin: '8px 0 0' }}>1080 x 1350, ready for Instagram. Post them from Marketing → Social accounts; posts wait in AI Approvals until a person approves them.</p>
  </div>
}
