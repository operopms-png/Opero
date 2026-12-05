export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { addCrmLead, alertTeam } from '@/lib/crm-lead'
import { listAreas } from '@/lib/areas'
import { PER_GBP } from '@/lib/market-rents'

// Public "What could your property earn?" page. Uses the enquiry link token to find the company. GET ?t= -> areas with real figures only.
// POST {token,name,phone,area,rate} adds the owner to the CRM (one contact per phone/email) and alerts the team. No figures are invented.
const clean = (v: any, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n)
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })
async function biz(token: string) {
  if (!/^[a-z0-9]{8,40}$/i.test(token)) return null
  const { data } = await db.from('enquiry_links').select('business_id,active').eq('token', token).maybeSingle()
  return data?.active ? (data.business_id as string) : null
}
export async function GET(req: NextRequest) {
  const b = await biz(req.nextUrl.searchParams.get('t') || ''); if (!b) return err('This link is no longer active.', 404)
  const { areas } = await listAreas(b)
  return NextResponse.json({ perGbp: PER_GBP.JMD, areas: areas.filter((a: any) => a.booked_busy != null || a.booked_low != null).map((a: any) => ({ name: a.name, parish: a.parish, busy: a.booked_busy, low: a.booked_low, rent_2bed: a.rent_2bed, rent_change: a.rent_change })) })
}
export async function POST(req: NextRequest) {
  const x = await req.json().catch(() => ({}))
  if (x.website) return NextResponse.json({ ok: true })
  const business = await biz(clean(x.token, 40)); if (!business) return err('This link is no longer active.', 404)
  const name = clean(x.name, 120), phone = clean(x.phone, 40)
  if (!name) return err('Please enter your name.')
  if (phone.replace(/\D/g, '').length < 7) return err('Please check your WhatsApp number.')
  const area = clean(x.area, 80), rate = Number(x.rate) || null
  await addCrmLead({ businessId: business, name, phone, source: 'Owner earn page', module: 'str', type: 'landlord', dealName: `${name} — earn page`, notes: `Used the owner earn page. Area: ${area || 'not chosen'}. Nightly rate they entered: ${rate ? '£' + rate : 'not given'}. They asked us to run it for them and reply on WhatsApp.` })
  await alertTeam(business, 'New owner from the earn page', `${name} (${phone}) asked us to run their property. Area: ${area || 'not chosen'}.`, '/staff-centre/crm')
  return NextResponse.json({ ok: true })
}
