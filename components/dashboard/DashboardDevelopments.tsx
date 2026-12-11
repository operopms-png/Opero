'use client'
// Dashboard → Developments: one card per development project with its picture, status, steps done and spend.
// Reads /api/dashboard-developments (the same rows as Real Estate Intelligence → Developments), fetches again every minute,
// and stays out of sight for a company with no projects.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { staffApi } from '@/lib/staff-api'

type P = { id: string; name: string; location: string | null; status: string; image_url: string | null; budget: number; spent: number; outstanding?: number; agreed?: number; steps: number; done: number; units: number; rooms?: number; bedrooms?: number }
const BABY = 'linear-gradient(135deg,#EAF3FC,#C9DEF3)', INK = '#1D4E89', SUB = '#4A6F98', LINE = '#C9DEF3', NAVY = '#0f2150'
const STATUS: Record<string, [string, string]> = { active: ['Active', '#16A34A'], planning: ['Planning', '#D97706'], proposed: ['Proposed', '#2F5BD6'], on_hold: ['On hold', '#6B7FAE'], completed: ['Completed', '#0E7C55'], cancelled: ['Cancelled', '#8A8F98'] }
const pretty = (s: string) => STATUS[s] ?? [s.replace(/_/g, ' ').replace(/^./, m => m.toUpperCase()), '#6B7FAE']

export default function DashboardDevelopments() {
  const [d, setD] = useState<{ symbol: string; projects: P[] } | null>(null)
  const load = useCallback(() => staffApi('/api/dashboard-developments').then(setD).catch(() => setD(null)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  if (!d || d.projects.length === 0) return null
  const sy = d.symbol || '£', f = (n: number) => `${sy}${Math.round(n).toLocaleString('en-GB')}`

  return (
    <section aria-label="Developments" style={{ marginTop: 16 }}>
      <div style={{ background: 'rgba(255,255,255,.9)', border: '1px solid rgba(47,91,214,.14)', borderRadius: 16, boxShadow: '0 6px 20px rgba(47,91,214,.08)', overflow: 'hidden' }}>
        <div style={{ background: BABY, borderBottom: `1px solid ${LINE}`, padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>Developments</div>
            <div style={{ fontSize: 12, color: SUB, marginTop: 2 }}>Your builds and projects at a glance</div>
          </div>
          <Link href="/dev" style={{ fontSize: 12.5, fontWeight: 700, color: '#2f5bd6', textDecoration: 'none', whiteSpace: 'nowrap' }}>Open Developments →</Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 16, padding: '18px 22px' }}>
          {d.projects.map(p => {
            const [label, col] = pretty(p.status)
            const pct = p.steps ? Math.round((p.done / p.steps) * 100) : 0
            return (
              <Link key={p.id} href="/dev" style={{ textDecoration: 'none', color: NAVY, border: '1px solid #e3e9f5', borderRadius: 12, overflow: 'hidden', background: '#fff', display: 'block', minWidth: 0 }}>
                {p.image_url
                  ? <img src={p.image_url} alt={p.name} style={{ display: 'block', width: '100%', height: 120, objectFit: 'cover' }} />
                  : <div style={{ height: 120, background: 'linear-gradient(135deg,#1D4E89,#2F5BD6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#CFE0F7', fontSize: 34, fontWeight: 700 }}>{(p.name || '?').trim().charAt(0).toUpperCase()}</div>}
                <div style={{ padding: '12px 14px' }}>
                  <div style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                  <div style={{ fontSize: 12, color: '#6b7fae', marginTop: 3, minHeight: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{(p.location || '').slice(0, 60)}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 8 }}>
                    <span style={{ display: 'inline-block', padding: '2px 9px', borderRadius: 5, background: col, color: '#fff', fontSize: 11, fontWeight: 600 }}>{label}</span>
                    {p.units > 0 && <span style={{ fontSize: 11.5, color: '#6b7fae' }}>{p.units} {p.units === 1 ? 'unit' : 'units'}</span>}
                    {p.units === 0 && (p.bedrooms ?? 0) > 0 && <span style={{ fontSize: 11.5, color: '#6b7fae' }}>{p.bedrooms} {p.bedrooms === 1 ? 'bedroom' : 'bedrooms'}</span>}
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: '#e8eef8', marginTop: 10, overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${pct}%`, background: '#2f5bd6' }} /></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, color: '#6b7fae', marginTop: 6 }}>
                    <span>{p.steps ? `${p.done} of ${p.steps} steps done` : 'No steps yet'}</span>
                    <span style={{ whiteSpace: 'nowrap' }}>{p.budget ? <><b style={{ color: NAVY, fontWeight: 600 }}>{f(p.spent)}</b> of {f(p.budget)}</> : <><b style={{ color: NAVY, fontWeight: 600 }}>{f(p.spent)}</b> spent</>}</span>
                  </div>
                  {(p.outstanding ?? 0) > 0 && <div style={{ fontSize: 11.5, color: '#B54708', marginTop: 4, textAlign: 'right' }}>{f(p.outstanding as number)} still outstanding</div>}
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
