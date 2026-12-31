export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { getCompanyBrand } from '@/lib/company-brand'
import { serviceClient } from '@/lib/admin-auth'

// Public, name and logo only (they are already shown on the company's own public pages and emails).
// ?business=<id> for tenants and owners; with no id, the signed-in staff member's own company.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  let id = q.get('business') || ''
  // Public pages known only by their link: a partner join link or a bookable property.
  const join = (q.get('join') || '').toLowerCase().slice(0, 80), prop = (q.get('property') || '').slice(0, 80)
  if (!id && join) id = (await serviceClient.from('partner_join_links').select('business_id').eq('slug', join).maybeSingle()).data?.business_id ?? ''
  if (!id && prop) id = (await serviceClient.from('properties').select('user_id').eq('slug', prop).maybeSingle()).data?.user_id ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) { id = ''; try { id = (await getCaller(req))?.businessId ?? '' } catch { /* not signed in */ } }
  if (!id) return NextResponse.json({ name: '', logo: '' })
  return NextResponse.json(await getCompanyBrand(id), { headers: { 'Cache-Control': 'private, max-age=60' } })
}
