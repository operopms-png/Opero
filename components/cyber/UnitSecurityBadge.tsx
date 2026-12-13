'use client'
// A small Security badge on a unit in Property Management → Units. Platform Owner only: for everyone else the owner-only route
// answers 403 and nothing is drawn. It reads the same numbers as Cyber Center → Properties, so the two always agree.
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ownerFetch } from '../../lib/platform-fetch'

type Mini = { unit_kind: string; unit_ref: string; score: number; open: number; due: number; atRisk: boolean }
let cache: { at: number; p: Promise<Mini[] | null> } | null = null
function units(): Promise<Mini[] | null> {
  if (cache && Date.now() - cache.at < 30000) return cache.p
  const p = ownerFetch('/api/platform/cyber-units?summary=1').then(r => (r.ok && !r.data?.needsMigration ? (r.data.units as Mini[]) : null)).catch(() => null)
  cache = { at: Date.now(), p }
  return p
}

export default function UnitSecurityBadge({ kind, id }: { kind: 'property' | 'pm_unit'; id: string }) {
  const [u, setU] = useState<Mini | null>(null)
  useEffect(() => {
    let live = true
    const run = () => units().then(a => { if (live) setU(a?.find(x => x.unit_kind === kind && x.unit_ref === id) ?? null) })
    run(); const t = setInterval(run, 60000)
    return () => { live = false; clearInterval(t) }
  }, [kind, id])
  if (!u) return null
  const bad = u.atRisk
  return (
    <Link href="/staff-centre/platform/cyber#cyber-properties" title={`Security checklist: ${u.score}% done, ${u.open} open${u.due ? `, ${u.due} due now` : ''}`}
      style={{ marginLeft: 8, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, textDecoration: 'none', background: bad ? '#FDECEE' : '#E6F6EE', color: bad ? '#C0392B' : '#0E7C55', whiteSpace: 'nowrap' }}>
      Security {u.score}%
    </Link>
  )
}
