import { NextRequest, NextResponse } from 'next/server'
import { runCommerceSync } from '@/lib/commerce-sync'

// Manual trigger for the Commerce sync. Requires CRON_SECRET in Netlify env vars:
//   curl "https://<site>/api/cron/commerce-sync?secret=YOUR_SECRET"
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET is not set in Netlify env vars' }, { status: 500 })
  if (req.nextUrl.searchParams.get('secret') !== secret) return NextResponse.json({ error: 'Invalid or missing secret' }, { status: 401 })
  const r = await runCommerceSync()
  return NextResponse.json(r, { status: r.ok ? 200 : 500 })
}
