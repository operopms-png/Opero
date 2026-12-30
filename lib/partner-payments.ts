// Payments to the landlord that staff ticked "Show to partners" on, for the homes a partner is linked to. Only the amount, dates,
// category, a note and the proof are shown. Never the landlord's name or bank details. Partners only see payments recorded after they were linked to that home.
// Server only.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Viewer } from '@/lib/maintenance-feed'

export type PartnerPayment = { id: string; property_name: string; category: string; amount: number; currency: string | null; due_date: string | null; paid_date: string | null; notes: string | null; receipt_url: string | null }

export async function partnerPaymentsFor(v: Viewer): Promise<PartnerPayment[]> {
  if (v.role !== 'partner') return []
  const pmIds = v.pairs.map(p => p.pm).filter(Boolean) as string[]
  if (!pmIds.length) return []
  const { data } = await db.from('pm_landlord_payments').select('id, property_id, category, amount, due_date, paid_date, notes, receipt_url, created_at').eq('user_id', v.businessId).eq('show_partner', true).in('property_id', pmIds).order('paid_date', { ascending: false, nullsFirst: true }).limit(200)
  const out: PartnerPayment[] = []
  for (const p of data ?? []) {
    const pr = v.pairs.find(x => x.pm === p.property_id); if (!pr) continue
    if (pr.since && String(p.created_at).slice(0, 10) < pr.since) continue
    out.push({ id: p.id, property_name: pr.name, category: p.category, amount: Number(p.amount), currency: pr.currency, due_date: p.due_date, paid_date: p.paid_date, notes: p.notes, receipt_url: p.receipt_url })
  }
  return out
}
