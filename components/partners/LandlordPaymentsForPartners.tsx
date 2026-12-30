'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// Partner portal: payments NOVOURQ made to the landlord of a home the partner is linked to, with the proof, when staff chose to show them.
// Read only. Refreshes itself every minute. Shows nothing until there is a payment to show.
type P = { id: string; property_name: string; category: string; amount: number; currency: string | null; due_date: string | null; paid_date: string | null; notes: string | null; receipt_url: string | null }
const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: 'US$', EUR: '€', CAD: 'CA$', AED: 'AED ' }
const day = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

export default function LandlordPaymentsForPartners({ target }: { target?: string }) {
  const [rows, setRows] = useState<P[]>([])
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const r = await fetch('/api/partner-landlord-payments' + (target ? '?target=' + encodeURIComponent(target) : ''), { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
        const j = await r.json().catch(() => ({}))
        if (live && r.ok) setRows(j.payments ?? [])
      } catch { /* keep what is shown */ }
    }
    load(); const t = setInterval(load, 60000)
    return () => { live = false; clearInterval(t) }
  }, [target])
  if (!rows.length) return null
  return (
    <div style={{ background: '#fff', border: '1px solid #E6E9EF', borderRadius: 12, padding: 18, marginBottom: 14 }}>
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Payments to the landlord</div>
      <div style={{ fontSize: 12, color: '#667085', marginBottom: 12 }}>What NOVOURQ has paid the landlord of your properties, with the proof of payment.</div>
      {rows.map(p => (
        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', borderTop: '1px solid #F2F4F7', padding: '10px 0', fontSize: 13 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, color: '#323338' }}>{p.property_name} · {p.category}</div>
            <div style={{ color: '#667085', fontSize: 12 }}>{p.paid_date ? `Paid ${day(p.paid_date)}` : p.due_date ? `Due ${day(p.due_date)}, not paid yet` : 'Not paid yet'}{p.notes ? ` · ${p.notes}` : ''}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 700 }}>{SYM[p.currency ?? ''] ?? '£'}{p.amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            {p.receipt_url && <a href={p.receipt_url} target="_blank" rel="noreferrer" style={{ color: '#1B2F6E', fontSize: 12, fontWeight: 600 }}>View proof</a>}
          </div>
        </div>
      ))}
    </div>
  )
}
