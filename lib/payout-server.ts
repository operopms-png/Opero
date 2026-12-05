// Payout Projector, server side: the company's fee plan, a worked projection for Ask AI and Voice, and the summary of projector leads.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'
import { SITE_URL } from '@/lib/brand'
import { project, fmt, PER_GBP } from '@/lib/payout'

export async function payoutSettings(biz: string) { const { data } = await db.from('payout_projector_settings').select('*').eq('business_id', biz).maybeSingle(); return data as any }

export async function payoutSummary(biz: string): Promise<string> {
  const [st, { data: leads }] = await Promise.all([payoutSettings(biz), db.from('landlord_estimates').select('name,location,currency,projection,created_at,status').eq('business_id', biz).eq('source', 'Payout projector').order('created_at', { ascending: false }).limit(10)])
  const fee = !st ? 'No management fee entered yet, so the public payout projector says it is not available.' : `Fee plans offered: ${st.fee_flat_gbp != null ? `£${st.fee_flat_gbp} a month` : ''}${st.fee_flat_gbp != null && Number(st.fee_percent) > 0 ? ' or ' : ''}${Number(st.fee_percent) > 0 ? `${st.fee_percent}% of revenue` : ''}. Public link: ${SITE_URL}/payout`
  const rows = (leads ?? []).map((l: any) => `- ${l.name}, ${l.location}: ${(l.projection?.properties ?? []).map((p: any) => `${p.name} payout ${fmt(p.result.payout, l.projection.currency)} a month`).join('; ')} (${l.status})`)
  return `## Payout Projector (Landlord Leads; owners work out what they could take home each month)\n${fee}\n${rows.length ? 'Recent projector leads:\n' + rows.join('\n') : 'No projector leads yet.'}`
}

// Worked projection for an owner, using the company's own fee. Figures are an illustration, not a guarantee.
export async function projectPayout(biz: string, i: { rate: number; occupancy?: number; stay?: number; cleaning_fee?: number; plan?: string; currency?: string; platform_pct?: number; maintenance_pct?: number; utilities?: number }) {
  const st = await payoutSettings(biz)
  if (!st) return 'No management fee has been entered yet. Enter it in Landlord Leads, Link and embed code, so the projector can use it.'
  const cur = ['USD', 'GBP', 'JMD'].includes(String(i.currency)) ? String(i.currency) : 'GBP'
  const plan = i.plan === 'percent' && Number(st.fee_percent) > 0 ? 'percent' : st.fee_flat_gbp != null ? 'flat' : 'percent'
  const r = project({ rate: i.rate, occupancy: i.occupancy ?? 60, stay: i.stay ?? 3, cleaningFee: i.cleaning_fee ?? 0, feeMode: plan as any, feeFlat: Number(st.fee_flat_gbp ?? 0) * PER_GBP[cur], feePercent: Number(st.fee_percent) || 0, platformPct: i.platform_pct ?? 0, maintenancePct: i.maintenance_pct ?? 0, cleaningCost: 0, linen: 0, toiletries: 0, utilities: i.utilities ?? 0 })
  return `At ${fmt(i.rate, cur)} a night and ${i.occupancy ?? 60}% booked, revenue is about ${fmt(r.revenue, cur)} a month; after the ${plan === 'percent' ? st.fee_percent + '% fee' : '£' + st.fee_flat_gbp + ' flat fee'} and the other costs entered, the owner's payout is about ${fmt(r.payout, cur)} a month (${fmt(r.year, cur)} a year), keeping ${r.keep.toFixed(1)}% of revenue. An illustration, not a guarantee.`
}
export async function setPayoutFee(c: Caller, i: { flat_gbp?: number; percent?: number }) {
  const flat = i.flat_gbp ?? null, pct = i.percent && i.percent > 0 ? i.percent : null
  if (flat === null && pct === null) return { ok: false as const, error: 'Give a flat monthly fee in pounds, a percentage, or both.' }
  if ((flat !== null && flat < 0) || (pct !== null && pct > 50)) return { ok: false as const, error: 'The flat fee cannot be negative and the percentage must be 50 or less.' }
  const { error } = await db.from('payout_projector_settings').upsert({ business_id: c.businessId, enabled: true, fee_mode: flat !== null ? 'flat' : 'percent', fee_flat_gbp: flat, fee_percent: pct, updated_at: new Date().toISOString() }, { onConflict: 'business_id' })
  return error ? { ok: false as const, error: error.message } : { ok: true as const, summary: `Payout projector fee set to ${[flat !== null ? `£${flat} a month` : '', pct !== null ? `${pct}% of revenue` : ''].filter(Boolean).join(' or ')}` }
}
