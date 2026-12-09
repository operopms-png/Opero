import { NextRequest, NextResponse } from 'next/server'
import { serviceClient } from '@/lib/admin-auth'
import { buildMeetingsIcs } from '@/lib/calendar-feed'

// Public on purpose: Google Calendar, Outlook and calendar displays fetch this without signing in.
// The long random token in the address is the secret, and Reset link in Meetings replaces it.
// Read-only: it only ever lists this company's booked (and cancelled) meetings.
export const dynamic = 'force-dynamic'
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const raw = (await params).token ?? ''
  const token = raw.replace(/\.ics$/i, '')
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new NextResponse('Not found', { status: 404 })

  const { data: row } = await serviceClient.from('calendar_feed_tokens').select('business_id').eq('token', token).maybeSingle()
  if (!row) return new NextResponse('Not found', { status: 404 })

  const since = new Date(Date.now() - 90 * 86400000).toISOString() // last 90 days onward keeps the feed small
  const { data: meetings, error } = await serviceClient
    .from('meetings')
    .select('id,title,status,scheduled_at,duration_minutes,attendee_name,topic,meeting_type')
    .eq('user_id', row.business_id)
    .in('status', ['scheduled', 'cancelled'])
    .not('scheduled_at', 'is', null)
    .gte('scheduled_at', since)
    .order('scheduled_at', { ascending: true })
    .limit(2000)
  if (error) return new NextResponse('Could not load meetings', { status: 500 })

  const { data: cs } = await serviceClient.from('invoice_settings').select('company_name').eq('business_id', row.business_id).maybeSingle()
  const name = (cs?.company_name as string | undefined)?.trim()
  const ics = buildMeetingsIcs(meetings ?? [], name ? `${name} meetings` : 'Portal meetings')
  return new NextResponse(ics, {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="meetings.ics"' },
  })
}
