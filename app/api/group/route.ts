import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { groupOverview } from '@/lib/group'

// Dashboard -> Group Performance and Group Finance. Admins and co-founders see the whole company.
export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!c.isAdmin) return NextResponse.json({ error: 'Group figures are for account admins.' }, { status: 403 })
  return NextResponse.json(await groupOverview(c.businessId))
}
