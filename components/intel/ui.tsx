'use client'
// Shared bits for the Real Estate Intelligence pages that sit under /property (Market Rents, Block Availability, Property Intelligence).
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

export const T = { ink: '#1f2a44', muted: '#667085', line: '#e4e9f2', soft: '#eef3fb', blue: '#2F6DB5', bg: '#f6f8fc', red: '#B42318', green: '#05603A' }
export async function call(url: string, body?: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: body ? JSON.stringify(body) : undefined })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.error) throw new Error(d.error || 'Something went wrong')
  return d
}
export const inp: React.CSSProperties = { padding: '8px 10px', border: `1px solid ${T.line}`, borderRadius: 6, fontSize: 13.5, fontFamily: 'inherit', background: '#fff', minWidth: 0 }
export const btn = (kind: 'solid' | 'ghost' = 'solid'): React.CSSProperties => ({ padding: '8px 14px', borderRadius: 6, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: kind === 'solid' ? 'none' : `1px solid ${T.line}`, background: kind === 'solid' ? T.blue : '#fff', color: kind === 'solid' ? '#fff' : T.ink })
export function Page({ title, intro, children, wide }: { title: string; intro?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div style={{ background: T.bg, minHeight: '100vh', padding: '24px 20px 56px', fontFamily: "'Figtree', system-ui, sans-serif", color: T.ink }}>
      <div style={{ maxWidth: wide ? 'none' : 1200, margin: '0 auto' }}>
        <Link href="/property" style={{ fontSize: 13, fontWeight: 600, color: T.blue, textDecoration: 'none' }}>&larr; Real Estate Intelligence</Link>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '8px 0 4px' }}>{title}</h1>
        {intro && <p style={{ color: T.muted, fontSize: 13.5, margin: '0 0 16px', maxWidth: 780 }}>{intro}</p>}
        {children}
      </div>
    </div>
  )
}
export function Card({ title, right, children }: { title?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return <div style={{ background: '#fff', border: `1px solid ${T.line}`, borderRadius: 12, padding: 16, marginBottom: 14, minWidth: 0 }}>{(title || right) && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}><b style={{ fontSize: 15, flex: 1 }}>{title}</b>{right}</div>}{children}</div>
}
export const Msg = ({ err, note }: { err?: string; note?: string }) => <>{err && <div style={{ background: '#FEE4E2', color: T.red, padding: '8px 12px', borderRadius: 6, marginBottom: 12, fontSize: 13 }}>{err}</div>}{note && <div style={{ background: '#D1FADF', color: T.green, padding: '8px 12px', borderRadius: 6, marginBottom: 12, fontSize: 13 }}>{note}</div>}</>
export const Pill = ({ children, bg = T.soft, fg = T.ink }: { children: React.ReactNode; bg?: string; fg?: string }) => <span style={{ fontSize: 11.5, padding: '2px 8px', borderRadius: 10, background: bg, color: fg, fontWeight: 600, whiteSpace: 'nowrap' }}>{children}</span>
export const scroll: React.CSSProperties = { overflowX: 'auto' }
export const th: React.CSSProperties = { textAlign: 'left', fontSize: 12, color: T.muted, fontWeight: 600, padding: '6px 8px', borderBottom: `1px solid ${T.line}`, whiteSpace: 'nowrap' }
export const td: React.CSSProperties = { fontSize: 13, padding: '7px 8px', borderBottom: `1px solid ${T.line}`, verticalAlign: 'top' }
