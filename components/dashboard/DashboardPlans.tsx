'use client'
// Dashboard box: Planning. Every unfinished Company Setup plan as a card you swipe across, with its progress and next step.
// A plan stays here until all its steps are Done; it is read from the same plans as Human Intelligence Hub → Company Setup.
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { staffApi } from '@/lib/staff-api'
import { useRole, ROLE_MODULES, getScTabs } from '@/lib/useRole'

export default function DashboardPlans() {
  const { role, modules, loading } = useRole()
  const allowed = !loading && getScTabs(role, modules ?? ROLE_MODULES[role] ?? []).includes('companysetup')
  const [plans, setPlans] = useState<any[] | null>(null)
  useEffect(() => {
    if (!allowed) return
    const load = () => staffApi('/api/company-setup').then((r: any) => setPlans(r.plans || [])).catch(() => setPlans([]))
    load()
    const t = setInterval(load, 60000) // stays in step without a reload
    const vis = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [allowed])
  if (!allowed || !plans || plans.length === 0) return null
  const doneN = (p: any) => (p.steps || []).filter((s: any) => s.status === 'done').length
  const open = plans.filter(p => !(p.steps || []).length || doneN(p) < p.steps.length)
  return (
    <div style={{ margin: '0 30px 16px', background: '#fff', border: '1px solid #E4E7EC', borderRadius: 12, padding: '18px 20px', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: 14.5, fontWeight: 700, color: '#16233F' }}>Planning</div><div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>{open.length ? `${open.length} plan${open.length === 1 ? '' : 's'} still open${open.length > 1 ? ', swipe across' : ''}. A plan leaves here once every step is Done.` : 'All your setup plans are complete.'}</div></div>
        <Link href="/staff-centre/company-setup" style={{ fontSize: 12.5, fontWeight: 600, color: '#2F6DB5', textDecoration: 'none', whiteSpace: 'nowrap' }}>Company Setup →</Link>
      </div>
      {open.length > 0 && <div style={{ display: 'flex', gap: 12, overflowX: 'auto', margin: '12px -4px 0', padding: '2px 4px 8px', scrollSnapType: 'x mandatory' }}>
        {open.map(p => {
          const steps = [...(p.steps || [])].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0))
          const d = doneN(p), total = steps.length
          const next = steps.find((s: any) => s.status !== 'done')
          return <div key={p.id} style={{ flex: '0 0 min(290px, 82%)', scrollSnapAlign: 'start', border: '1px solid #E4E7EC', borderRadius: 12, padding: 14, background: '#fff', minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#16233F', lineHeight: 1.3, minHeight: 36 }}>{p.title}</div>
            <div style={{ fontSize: 12, color: '#667085', marginTop: 6 }}>{total ? `${d} of ${total} done` : 'No steps yet'}</div>
            <div style={{ height: 6, borderRadius: 4, background: '#E8EDF5', margin: '7px 0 6px', overflow: 'hidden' }}><div style={{ height: '100%', width: `${total ? Math.round(d / total * 100) : 0}%`, background: '#2F6DB5' }} /></div>
            <div style={{ fontSize: 12, color: '#667085', minHeight: 32 }}>{next ? `${next.status === 'doing' ? 'In progress' : 'Next'}: ${next.title}` : 'Add the first step'}</div>
            <Link href={`/staff-centre/company-setup?plan=${p.id}`} style={{ display: 'inline-block', marginTop: 8, fontSize: 12, fontWeight: 600, color: '#2F6DB5', border: '1px solid #CFE3F3', background: '#F2F8FD', borderRadius: 8, padding: '5px 11px', textDecoration: 'none' }}>Open plan</Link>
          </div>
        })}
      </div>}
    </div>
  )
}
