export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { viewerFor } from '@/lib/maintenance-feed'
import { partnerPaymentsFor } from '@/lib/partner-payments'

// Partner portal: payments to the landlord that staff chose to show to partners.
//   GET                   the signed-in partner's own list
//   GET ?target=<id>      staff previewing a partner's portal
export async function GET(req: NextRequest) {
  const target = req.nextUrl.searchParams.get('target') || ''
  let v
  if (target) {
    const c = await getCaller(req); if (!c) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    v = await viewerFor('partner', { target, businessId: c.businessId })
  } else {
    const uid = await requireUser(req); if (!uid) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    v = await viewerFor('partner', { uid })
  }
  if (!v) return NextResponse.json({ payments: [] })
  return NextResponse.json({ payments: await partnerPaymentsFor(v) })
}
