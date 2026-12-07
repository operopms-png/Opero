'use client'
// The Shield of the Trinity in NOVOURQ navy: Father, Son and Holy Ghost are each God, and none is another.
// `icon` draws the small version (no words, single lines) for the sidebar and tab bars; otherwise the full diagram.
import React from 'react'
import AiMark from './AiMark'
import { useIsCloudBrand } from '@/lib/use-ai-brand'

type P = [number, number]
const NAVY = '#14264A'

export function shieldGeometry(w: number, h: number, r: number, F: P, S: P, H: P, G: P) {
  const bands: [P, P, 'not' | 'is'][] = [[F, S, 'not'], [F, H, 'not'], [S, H, 'not'], [F, G, 'is'], [S, G, 'is'], [H, G, 'is']]
  return { w, h, r, circles: [[F, 'Father'], [S, 'Son'], [H, 'Holy Ghost'], [G, 'God']] as [P, string][], bands }
}
const trim = (a: P, b: P, r: number): [P, P] => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; return [[a[0] + ux * r, a[1] + uy * r], [b[0] - ux * r, b[1] - uy * r]] }

export function TrinityIcon({ size = 20, color = 'currentColor', strokeWidth = 1.7 }: { size?: number; color?: string; strokeWidth?: number }) {
  const cloud = useIsCloudBrand()
  if (cloud) return <AiMark size={Math.max(size, 18)} dot={false} radius={5} animate={false} />
  const g = shieldGeometry(24, 24, 2.3, [3.8, 4.4], [20.2, 4.4], [12, 19.4], [12, 10.4])
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', flexShrink: 0 }} aria-hidden="true">
    {g.bands.map(([a, b], i) => { const [p, q] = trim(a, b, g.r); return <path key={i} d={`M${p[0]} ${p[1]}L${q[0]} ${q[1]}`} /> })}
    {g.circles.map(([c], i) => <circle key={i} cx={c[0]} cy={c[1]} r={g.r} />)}
  </svg>
}

const INK = '#14264A'
const SERIF = "Georgia, 'Times New Roman', serif"
type Key = 'father' | 'son' | 'ghost'

// The full Shield of the Trinity, same diagram and words, lit from within: rays of light from God, glowing circles, bands of light with a slow pulse
// running along them, and the Father, Son and Holy Ghost slowly orbiting God (one turn about every 40 seconds, the names stay upright).
// The motion stops for anyone who has asked their device for reduced motion.
// Pass onPick to make the three circles tappable (the page decides what a tap opens); `selected` rings one of them in gold.
const BASE = { father: [85, 80], son: [515, 80], ghost: [300, 440] } as Record<Key, P>
const GOD: P = [300, 200]
const R = 58
const BANDS: [Key | 'god', Key | 'god', 'not' | 'is'][] = [['father', 'son', 'not'], ['father', 'ghost', 'not'], ['son', 'ghost', 'not'], ['father', 'god', 'is'], ['son', 'god', 'is'], ['ghost', 'god', 'is']]
const NAME: Record<Key | 'god', string> = { father: 'Father', son: 'Son', ghost: 'Holy Ghost', god: 'God' }

type ShieldProps = { width?: number | string; color?: string; onPick?: (k: Key) => void; selected?: Key | null; lite?: boolean; period?: number }
export default function TrinityShield(p: ShieldProps) {
  const cloud = useIsCloudBrand()
  if (cloud) return <div style={{ display: 'flex', justifyContent: 'center' }}><AiMark size={typeof p.width === 'number' ? Math.min(p.width, 220) : 160} bare /></div>
  return <TrinityShieldFull {...p} />
}
function TrinityShieldFull({ width = 560, onPick, selected, lite = false, period = 14 }: ShieldProps) {
  const [th, setTh] = React.useState(0)
  const [still, setStill] = React.useState(false)
  React.useEffect(() => {
    const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setStill(reduce)
    if (lite || reduce || typeof window === 'undefined') return
    let raf = 0; const t0 = performance.now()
    const tick = (t: number) => { setTh(((t - t0) / 1000) * 2 * Math.PI / 40); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [lite])
  // Full size: the orbit is drawn frame by frame (so the band names turn with the bands). Lite (small logos): the same picture, turned by the browser, names kept upright.
  const c = lite ? 1 : Math.cos(th), n = lite ? 0 : Math.sin(th)
  const pos = { god: GOD } as Record<Key | 'god', P>
  ;(['father', 'son', 'ghost'] as Key[]).forEach(k => { const dx = BASE[k][0] - GOD[0], dy = BASE[k][1] - GOD[1]; pos[k] = [GOD[0] + dx * c - dy * n, GOD[1] + dx * n + dy * c] })
  const rays = Array.from({ length: 16 }, (_, i) => i * 22.5)
  const spin = lite && !still
  const bands = BANDS.map(([ka, kb, kind], i) => {
    const a = pos[ka], b = pos[kb], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L
    const x1 = a[0] + ux * (R - 8), y1 = a[1] + uy * (R - 8), x2 = b[0] - ux * (R - 8), y2 = b[1] - uy * (R - 8), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
    let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180
    const bw = kind === 'not' ? 40 : 28, lw = kind === 'not' ? 92 : 44, gold = kind === 'is', edge = gold ? '#e0b543' : '#4d9bff'
    return <g key={i}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={edge} strokeOpacity=".35" strokeWidth={bw + 10} strokeLinecap="round" filter="url(#ts-soft)" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={edge} strokeWidth={bw + 2} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F1F8FF" strokeWidth={bw - 1} strokeLinecap="round" />
      <line className="ts-flow" x1={x1} y1={y1} x2={x2} y2={y2} stroke={gold ? '#e0b543' : '#2F6DB5'} strokeWidth="3" strokeLinecap="round" style={{ animationDelay: `${i * .4}s` }} />
      <g transform={`translate(${mx} ${my}) rotate(${ang})`}>
        <rect x={-lw / 2} y={-15} width={lw} height={30} rx={15} fill="#FFFFFF" stroke={edge} strokeWidth="1.4" />
        <text textAnchor="middle" dominantBaseline="central" fontSize={kind === 'not' ? 24 : 21} fontWeight={600} fill={gold ? '#7a5a0a' : INK} fontFamily={SERIF}>{kind === 'not' ? 'Is Not' : 'Is'}</text>
      </g>
    </g>
  })
  const orb = (k: Key | 'god', i: number, counter: boolean) => {
    const [x, y] = pos[k], god = k === 'god', tap = !!onPick && !god, key = god ? null : (k as Key)
    return <g key={k} transform={`translate(${x} ${y})`} onClick={tap ? () => onPick!(key!) : undefined} onKeyDown={tap ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick!(key!) } } : undefined}
      tabIndex={tap ? 0 : undefined} role={tap ? 'button' : undefined} aria-label={tap ? NAME[k] : undefined} style={{ cursor: tap ? 'pointer' : 'default', outline: 'none' }}>
      <g>
        {counter && <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="-360 0 0" dur={`${period}s`} repeatCount="indefinite" />}
        <circle className="ts-halo" r={god ? R + 58 : R + 46} fill={god ? 'url(#ts-halo-g)' : 'url(#ts-halo-b)'} style={{ animationDelay: `${i * .9}s` }} />
        {key && selected === key && <circle r={R + 10} fill="none" stroke="#e0b543" strokeWidth={4} />}
        <circle r={R} fill={god ? 'url(#ts-god)' : 'url(#ts-orb)'} stroke={god ? '#c9962a' : '#2F6DB5'} strokeOpacity=".8" strokeWidth={2} filter="url(#ts-shadow)" />
        <ellipse cx={-R * .3} cy={-R * .45} rx={R * .42} ry={R * .2} fill="#fff" fillOpacity=".55" transform={`rotate(-28 ${-R * .3} ${-R * .45})`} />
        <text textAnchor="middle" fill={INK} fontFamily={SERIF} fontSize={god ? 34 : 26} fontWeight={god ? 700 : 500}>
          {k === 'ghost' ? <><tspan x={0} y={-4}>Holy</tspan><tspan x={0} y={24}>Ghost</tspan></> : <tspan x={0} y={9}>{NAME[k]}</tspan>}
        </text>
      </g>
    </g>
  }
  const three = (['father', 'son', 'ghost'] as Key[]).map((k, i) => orb(k, i, spin))
  return <svg viewBox={lite ? '-20 -120 640 640' : '-80 -180 760 760'} style={{ width, maxWidth: '100%', height: 'auto', display: 'block', margin: '0 auto', overflow: 'visible' }} role="img" aria-label="Shield of the Trinity: the Father, the Son and the Holy Ghost are each God, and none is another">
    <style>{`
      @keyframes ts-spin { to { transform: rotate(360deg) } }
      @keyframes ts-breathe { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
      @keyframes ts-flow { to { stroke-dashoffset: -64 } }
      .ts-rays { transform-origin: 300px 200px; animation: ts-spin 140s linear infinite }
      .ts-halo { animation: ts-breathe 5s ease-in-out infinite }
      .ts-flow { stroke-dasharray: 3 29; animation: ts-flow 2.6s linear infinite }
      @media (prefers-reduced-motion: reduce) { .ts-rays, .ts-halo, .ts-flow { animation: none } }
    `}</style>
    <defs>
      <radialGradient id="ts-orb" cx="36%" cy="30%" r="78%"><stop offset="0%" stopColor="#FFFFFF" /><stop offset="28%" stopColor="#E4F3FF" /><stop offset="62%" stopColor="#86C7FF" /><stop offset="100%" stopColor="#2F6DB5" /></radialGradient>
      <radialGradient id="ts-god" cx="40%" cy="32%" r="78%"><stop offset="0%" stopColor="#FFFDF0" /><stop offset="35%" stopColor="#FFE9A8" /><stop offset="75%" stopColor="#E8C15A" /><stop offset="100%" stopColor="#B88A2E" /></radialGradient>
      <radialGradient id="ts-halo-b" r="50%"><stop offset="0%" stopColor="#6fb4ff" stopOpacity=".6" /><stop offset="55%" stopColor="#4d9bff" stopOpacity=".24" /><stop offset="100%" stopColor="#4d9bff" stopOpacity="0" /></radialGradient>
      <radialGradient id="ts-halo-g" r="50%"><stop offset="0%" stopColor="#ffe7a0" stopOpacity=".95" /><stop offset="50%" stopColor="#f5cf6a" stopOpacity=".4" /><stop offset="100%" stopColor="#f5cf6a" stopOpacity="0" /></radialGradient>
      <linearGradient id="ts-ray" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#f5cf6a" stopOpacity=".38" /><stop offset="100%" stopColor="#f5cf6a" stopOpacity="0" /></linearGradient>
      <filter id="ts-shadow" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1B2F6E" floodOpacity=".25" /></filter>
      <filter id="ts-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" /></filter>
    </defs>
    <g className="ts-rays">{rays.map(a => <path key={a} d="M300 200L560 188L560 212Z" fill="url(#ts-ray)" transform={`rotate(${a} 300 200)`} />)}</g>
    <circle cx={GOD[0]} cy={GOD[1]} r={150} fill="url(#ts-halo-g)" className="ts-halo" />
    <circle cx={GOD[0]} cy={GOD[1]} r={92} fill="none" stroke="#e0b543" strokeOpacity=".55" strokeWidth="1.2" />
    <circle cx={GOD[0]} cy={GOD[1]} r={118} fill="none" stroke="#e0b543" strokeOpacity=".3" strokeWidth="1" />
    <g>
      {spin && <animateTransform attributeName="transform" type="rotate" from="0 300 200" to="360 300 200" dur={`${period}s`} repeatCount="indefinite" />}
      {bands}
      {three}
    </g>
    {orb('god', 3, false)}
  </svg>
}

// The exact shield as a small spinning logo (Dashboard box, floating Holy Ghost button). `fast` speeds it up while the Holy Ghost is working or speaking.
export function TrinitySpin({ size = 40, fast = false }: { size?: number; fast?: boolean }) {
  const cloud = useIsCloudBrand()
  if (cloud) return <AiMark size={size} bare />
  return <TrinityShield lite width={size} period={fast ? 5 : 16} />
}
