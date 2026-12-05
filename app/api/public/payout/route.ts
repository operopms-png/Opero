export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { addCrmLead, alertTeam } from '@/lib/crm-lead'
import { sendEmail } from '@/lib/send-email'
import { LISTINGS_BUSINESS_ID } from '@/lib/listings'
import { SITE_URL } from '@/lib/brand'
import { project, fmt, PER_GBP, type Inputs } from '@/lib/payout'

// Public Payout Projector. GET ?code= -> { ok, company, fee, perGbp, meetUrl }; "not available yet" until the company has entered its fee in
// Landlord Leads. POST saves the lead (Landlord Leads + CRM + team alert) with the figures they entered, and emails them their projection.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }
const clean = (v: any, n = 200) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n)
const esc = (t: string) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: CORS })
export async function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }) }

async function resolve(codeRaw: string) {
  let biz = LISTINGS_BUSINESS_ID; const code = clean(codeRaw, 40)
  if (code) {
    const { data: pg } = await db.from('meeting_booking_pages').select('business_id').eq('code', code === 'sangsters' ? 'novourq' : code).eq('enabled', true).maybeSingle()
    if (!pg) return null
    biz = pg.business_id as string
  }
  const [{ data: st }, { data: cs }] = await Promise.all([
    db.from('payout_projector_settings').select('*').eq('business_id', biz).maybeSingle(),
    db.from('invoice_settings').select('company_name').eq('business_id', biz).maybeSingle(),
  ])
  const ready = !!st && st.enabled && (Number(st.fee_percent) > 0 || st.fee_flat_gbp != null)
  return { biz, code, st, ready, company: (cs?.company_name as string | undefined)?.trim() || 'NOVOURQ', meetUrl: `${SITE_URL}/meeting${code ? `?code=${encodeURIComponent(code)}` : ''}` }
}
export async function GET(req: NextRequest) {
  const r = await resolve(req.nextUrl.searchParams.get('code') || ''); if (!r) return err('This link is not available.', 404)
  if (!r.ready) return NextResponse.json({ ok: false, company: r.company }, { headers: CORS })
  return NextResponse.json({ ok: true, company: r.company, fee: { mode: r.st.fee_mode, percent: Number(r.st.fee_percent) > 0 ? Number(r.st.fee_percent) : null, flat_gbp: r.st.fee_flat_gbp != null ? Number(r.st.fee_flat_gbp) : null }, perGbp: PER_GBP, meetUrl: r.meetUrl }, { headers: CORS })
}
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  if (b.website) return NextResponse.json({ ok: true }, { headers: CORS })
  const r = await resolve(b.code); if (!r) return err('This link is not available.', 404)
  if (!r.ready) return err('The payout projector is not available yet.', 409)
  const name = clean(b.name, 120), email = clean(b.email, 200).toLowerCase(), phone = clean(b.phone, 40), location = clean(b.location, 160)
  if (!name) return err('Please add your name.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Please add a valid email address.')
  if (!location) return err('Please add where the property is.')
  if (!b.consent) return err('Please tick the box so we can send you your projection.')
  const currency = ['USD', 'GBP', 'JMD'].includes(b.currency) ? b.currency : 'USD'
  // Recompute on the server from the figures sent, with our own fee, so what is saved and emailed cannot be altered in the browser.
  const n = (v: any, max = 1e7) => Math.min(max, Math.max(0, Number(v) || 0))
  const props = (Array.isArray(b.properties) ? b.properties : []).slice(0, 3).map((p: any) => {
    const hasPct = Number(r.st.fee_percent) > 0, hasFlat = r.st.fee_flat_gbp != null
    const plan: 'flat' | 'percent' = (p.plan === 'percent' && hasPct) || (p.plan !== 'flat' && !hasFlat) ? 'percent' : 'flat'
    const feeFlat = Number(r.st.fee_flat_gbp) * PER_GBP[currency]
    const inp: Inputs = { rate: n(p.rate), occupancy: n(p.occupancy, 100), stay: n(p.stay, 365), cleaningFee: n(p.cleaningFee), feeMode: plan, feeFlat, feePercent: Number(r.st.fee_percent) || 0, platformPct: n(p.platformPct, 100), maintenancePct: n(p.maintenancePct, 100), cleaningCost: n(p.cleaningCost), linen: n(p.linen), toiletries: n(p.toiletries), utilities: n(p.utilities) }
    return { name: clean(p.name, 60) || 'Property', plan, inputs: inp, result: project(inp) }
  })
  if (!props.length) return err('Please enter at least one property.')
  const ip = clean(req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || '', 60)
  const since = new Date(Date.now() - 864e5).toISOString()
  const { count } = await db.from('landlord_estimates').select('id', { count: 'exact', head: true }).eq('business_id', r.biz).ilike('email', email).eq('source', 'Payout projector').gte('created_at', since)
  if ((count ?? 0) >= 3) return err('You have already requested a few projections today. Our team will be in touch, or book a call.', 429)
  const projection = { currency, fee: { mode: r.st.fee_mode, percent: Number(r.st.fee_percent) || null, flat_gbp: Number(r.st.fee_flat_gbp) || null }, properties: props, at: new Date().toISOString() }
  const { data: saved, error: insErr } = await db.from('landlord_estimates').insert({ business_id: r.biz, name, email, phone: phone || null, location, country: clean(b.country, 60) || 'Jamaica', currency, goal: 'Vacation rental', marketing_opt_in: b.marketing_opt_in === true, source: 'Payout projector', ip: ip || null, projection }).select('id').single()
  if (insErr || !saved) return err('Sorry, something went wrong. Please try again.', 500)
  const lines = props.map((p: any) => `${p.name}: ${fmt(p.result.revenue, currency)} revenue, ${fmt(p.result.costs, currency)} costs, payout ${fmt(p.result.payout, currency)} a month (${fmt(p.result.year, currency)} a year)`)
  const details = [`Location: ${location}`, ...lines, `Fee plan chosen: ${props.map((p: any) => `${p.name} ${p.plan === 'percent' ? r.st.fee_percent + '% of revenue' : '£' + r.st.fee_flat_gbp + ' a month'}`).join('; ')}`, `Phone: ${phone || '—'}`, `Marketing emails: ${b.marketing_opt_in ? 'yes' : 'no'}`].join('\n')
  const contactId = await addCrmLead({ businessId: r.biz, name, email, phone, source: 'Payout projector', module: 'str', type: 'landlord', notes: details, dealName: `${name} — payout projector` }).catch(() => null)
  if (contactId) await db.from('landlord_estimates').update({ crm_contact_id: contactId }).eq('id', saved.id)
  const alertTo = await alertTeam(r.biz, `New landlord lead from the payout projector: ${name}`, `${name} <${email}>${phone ? ` · ${phone}` : ''}\n${details}`, '/staff-centre/landlord-leads', email).catch(() => undefined)
  const rows = props.map((p: any) => `<tr><td style="padding:10px 12px;border-bottom:1px solid #ece8df"><b>${esc(p.name)}</b></td><td style="padding:10px 12px;border-bottom:1px solid #ece8df;text-align:right">${fmt(p.result.revenue, currency)}</td><td style="padding:10px 12px;border-bottom:1px solid #ece8df;text-align:right">${fmt(p.result.costs, currency)}</td><td style="padding:10px 12px;border-bottom:1px solid #ece8df;text-align:right"><b>${fmt(p.result.payout, currency)}</b></td></tr>`).join('')
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#323338;max-width:560px"><p>Dear ${esc(name.split(' ')[0])},</p><p>Here is your payout projection for <b>${esc(location)}</b>. All figures are a month.</p><table style="width:100%;border-collapse:collapse;border:1px solid #ece8df"><tr style="background:#1B2B6B;color:#fff"><td style="padding:10px 12px">Property</td><td style="padding:10px 12px;text-align:right">Revenue</td><td style="padding:10px 12px;text-align:right">Costs</td><td style="padding:10px 12px;text-align:right">Your payout</td></tr>${rows}</table><p style="font-size:12px;color:#8a857a">An illustration worked out from the figures you entered. It is not a guarantee of income, and actual results depend on your property, the market and the season.</p><p><a href="${r.meetUrl}" style="display:inline-block;background:#1B2B6B;color:#fff;text-decoration:none;padding:12px 20px;border-radius:4px;font-weight:700">Book a free call</a></p><p>Kind regards,<br>${esc(r.company)}</p></div>`
  await sendEmail(email, 'Your payout projection', html, alertTo).catch(() => {})
  return NextResponse.json({ ok: true, meetUrl: r.meetUrl }, { headers: CORS })
}
