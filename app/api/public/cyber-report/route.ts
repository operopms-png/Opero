import { NextRequest, NextResponse } from 'next/server'
import { publicReport } from '@/lib/cyber-engage'

// A NOVOURQ CYBER client's private report, by the link we gave them: scope, findings with fixes, and the work done.
// Read only. Turning the link off in the Cyber Center stops it at once.
export async function GET(req: NextRequest) {
  const r = await publicReport(req.nextUrl.searchParams.get('t') || '')
  if (!r) return NextResponse.json({ error: 'Report not found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}
