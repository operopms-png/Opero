'use client'
// Dashboard → Unit security: how many units are at risk, the average score, open issues and lock codes due.
// Platform Owner only: for everyone else the owner-only route answers 403 and the box stays out of sight, as it does until a unit is tracked.
// Same numbers as Settings → Platform Owner → Cyber Center → Properties; fetches again every minute.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ownerFetch } from '@/lib/platform-fetch'

type Sum = { tracked: number; atRisk: number; avgScore: number | null; openIssues: number; locksDue: number }
const BABY = 'linear-gradient(135deg,#EAF3FC,#C9DEF3)', INK = '#1D4E89', SUB = '#4A6F98', LINE = '#C9DEF3', NAVY = '#0f2150'

export default function DashboardUnitSecurity() {
  const [s, setS] = useState<Sum | null>(null)
  const load = useCallback(() => ownerFetch('/api/platform/cyber-units?summary=1').then(r => setS(r.ok && !r.data?.needsMigration ? r.data.summary : null)).catch(() => setS(null)), [])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  if (!s || s.tracked === 0) return null
  const stat = (l: string, v: React.ReactNode, sub: string, red?: boolean) => (
    <div style={{ padding: '16px 22px', borderRight: '1px solid #eef1f8', minWidth: 0 }}>
      <div style={{ fontSize: 12, color: '#6b7fae' }}>{l}</div>
      <div style={{ fontSize: 26, fontWeight: 600, marginTop: 3, color: red ? '#C0392B' : NAVY }}>{v}</div>
      <div style={{ fontSize: 11.5, color: '#8a9bbf', marginTop: 2 }}>{sub}</div>
    </div>
  )
  return (
    <section aria-label="Unit security" style={{ marginTop: 16 }}>
      <div style={{ fontSize: 12.5, letterSpacing: '.1em', textTransform: 'uppercase', color: '#34508a', fontWeight: 700, margin: '0 2px 8px' }}>Unit security</div>
      <div style={{ background: 'rgba(255,255,255,.9)', border: '1px solid rgba(47,91,214,.14)', borderRadius: 16, boxShadow: '0 6px 20px rgba(47,91,214,.08)', overflow: 'hidden' }}>
        <div style={{ background: BABY, borderBottom: `1px solid ${LINE}`, padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>Units at risk</div>
            <div style={{ fontSize: 12, color: SUB, marginTop: 2 }}>The security checklist for every short stay and tenancy we run, from the same records as Properties and Property Management</div>
          </div>
          <Link href="/staff-centre/platform/cyber#cyber-properties" style={{ fontSize: 12.5, fontWeight: 700, color: '#2f5bd6', textDecoration: 'none', whiteSpace: 'nowrap' }}>Open Cyber Center →</Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
          {stat('Units at risk', s.atRisk, `of ${s.tracked} tracked`, s.atRisk > 0)}
          {stat('Average unit score', s.avgScore === null ? '—' : s.avgScore + '%', 'Share of checks done')}
          {stat('Open issues', s.openIssues, 'Across all tracked units', s.openIssues > 0)}
          {stat('Lock codes due', s.locksDue, 'After a guest or a move-in', s.locksDue > 0)}
        </div>
      </div>
    </section>
  )
}
