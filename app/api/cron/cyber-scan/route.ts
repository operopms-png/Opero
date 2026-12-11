import { NextRequest, NextResponse } from 'next/server'
import { ownerBusinessId } from '@/lib/cyber'
import { runSelfScan } from '@/lib/cyber-scan'

export const maxDuration = 60
// Manual trigger for the hourly Cyber Center self-scan (same as netlify/functions/cyber-scan.mts).
// Needs CRON_SECRET in Netlify env vars:  /api/cron/cyber-scan?secret=YOUR_SECRET
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET is not set in Netlify env vars' }, { status: 500 })
  if (req.nextUrl.searchParams.get('secret') !== secret) return NextResponse.json({ error: 'Invalid or missing secret' }, { status: 401 })
  const biz = await ownerBusinessId()
  if (!biz) return NextResponse.json({ error: 'Platform owner account not found' }, { status: 500 })
  return NextResponse.json(await runSelfScan(biz))
}
