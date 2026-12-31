import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { checkAppAccess } from '@/lib/app-access'

// Settings -> App Access. GET ?email=  -> which NOVOURQ app area that email opens, and what is missing.
// Admins only, this company's records only, read only.
export const dynamic = 'force-dynamic'
export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!c.isAdmin) return NextResponse.json({ error: 'Only an account admin can check app access.' }, { status: 403 })
  const email = req.nextUrl.searchParams.get('email') || ''
  return NextResponse.json(await checkAppAccess(c.businessId, email))
}
