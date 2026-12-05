// The Shield of the Trinity in NOVOURQ navy: Father, Son and Holy Ghost are each God, and none is another.
// `icon` draws the small version (no words, single lines) for the sidebar and tab bars; otherwise the full diagram.
import React from 'react'

type P = [number, number]
const NAVY = '#14264A'

export function shieldGeometry(w: number, h: number, r: number, F: P, S: P, H: P, G: P) {
  const bands: [P, P, 'not' | 'is'][] = [[F, S, 'not'], [F, H, 'not'], [S, H, 'not'], [F, G, 'is'], [S, G, 'is'], [H, G, 'is']]
  return { w, h, r, circles: [[F, 'Father'], [S, 'Son'], [H, 'Holy Ghost'], [G, 'God']] as [P, string][], bands }
}
const trim = (a: P, b: P, r: number): [P, P] => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; return [[a[0] + ux * r, a[1] + uy * r], [b[0] - ux * r, b[1] - uy * r]] }

export function TrinityIcon({ size = 20, color = 'currentColor', strokeWidth = 1.7 }: { size?: number; color?: string; strokeWidth?: number }) {
  const g = shieldGeometry(24, 24, 2.3, [3.8, 4.4], [20.2, 4.4], [12, 19.4], [12, 10.4])
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', flexShrink: 0 }} aria-hidden="true">
    {g.bands.map(([a, b], i) => { const [p, q] = trim(a, b, g.r); return <path key={i} d={`M${p[0]} ${p[1]}L${q[0]} ${q[1]}`} /> })}
    {g.circles.map(([c], i) => <circle key={i} cx={c[0]} cy={c[1]} r={g.r} />)}
  </svg>
}

export default function TrinityShield({ width = 560, color = NAVY }: { width?: number | string; color?: string }) {
  const F: P = [85, 80], S: P = [515, 80], H: P = [300, 440], G: P = [300, 200], r = 58
  const g = shieldGeometry(600, 520, r, F, S, H, G)
  return <svg viewBox="0 0 600 520" style={{ width, maxWidth: '100%', height: 'auto', display: 'block' }} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" role="img" aria-label="Shield of the Trinity: the Father, the Son and the Holy Ghost are each God, and none is another">
    {g.bands.map(([a, b, kind], i) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux, hw = kind === 'not' ? 20 : 14
      const p1 = [a[0] + ux * r, a[1] + uy * r], p2 = [b[0] - ux * r, b[1] - uy * r], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
      let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180
      return <g key={i}>
        <path d={`M${p1[0] + nx * hw} ${p1[1] + ny * hw}L${p2[0] + nx * hw} ${p2[1] + ny * hw}M${p1[0] - nx * hw} ${p1[1] - ny * hw}L${p2[0] - nx * hw} ${p2[1] - ny * hw}`} />
        <text x={mx} y={my} transform={`rotate(${ang} ${mx} ${my})`} textAnchor="middle" dominantBaseline="central" fontSize={kind === 'not' ? 30 : 24} fill={color} stroke="none" fontFamily="Georgia, 'Times New Roman', serif">{kind === 'not' ? 'Is Not' : 'Is'}</text>
      </g>
    })}
    {g.circles.map(([c, label], i) => <g key={i}>
      <circle cx={c[0]} cy={c[1]} r={r} fill="#fff" />
      <text textAnchor="middle" fill={color} stroke="none" fontFamily="Georgia, 'Times New Roman', serif" fontSize={label === 'God' ? 34 : 26} fontWeight={label === 'God' ? 700 : 400}>
        {label === 'Holy Ghost' ? <><tspan x={c[0]} y={c[1] - 4}>Holy</tspan><tspan x={c[0]} y={c[1] + 24}>Ghost</tspan></> : <tspan x={c[0]} y={c[1] + 9}>{label}</tspan>}
      </text>
    </g>)}
  </svg>
}
