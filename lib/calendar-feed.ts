// Builds the private calendar feed (.ics) of a company's booked meetings.
// Anyone holding the link can read it, so it carries only what a calendar needs:
// title, time, length, attendee name and topic. Never emails, phone numbers or notes.
type MeetingRow = {
  id: string; title: string | null; status: string; scheduled_at: string | null; duration_minutes: number | null
  attendee_name: string | null; topic: string | null; meeting_type: string | null
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

// RFC 5545: lines longer than 75 octets are folded onto continuation lines that start with a space.
function fold(line: string): string {
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const out: string[] = []
  let start = 0
  let limit = 75
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length)
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end-- // never split a multi-byte character
    out.push(bytes.subarray(start, end).toString('utf8'))
    start = end
    limit = 74
  }
  return out.join('\r\n ')
}

export function buildMeetingsIcs(meetings: MeetingRow[], calendarName: string): string {
  const now = new Date()
  const lines: string[] = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NOVOURQ//Portal Meetings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(calendarName)}`, 'X-PUBLISHED-TTL:PT1H', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
  ]
  for (const m of meetings) {
    if (!m.scheduled_at) continue
    const start = new Date(m.scheduled_at)
    if (Number.isNaN(start.getTime())) continue
    const end = new Date(start.getTime() + Math.max(5, Number(m.duration_minutes) || 30) * 60000)
    const cancelled = m.status === 'cancelled'
    const who = m.attendee_name?.trim()
    const title = (m.title?.trim() || 'Meeting') + (who && !(m.title ?? '').includes(who) ? ` with ${who}` : '')
    const desc = [who && `With: ${who}`, m.meeting_type && `Type: ${m.meeting_type}`, m.topic && `Topic: ${m.topic}`].filter(Boolean).join('\n')
    lines.push(
      'BEGIN:VEVENT', `UID:${m.id}@novourq-portal`, `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(title)}`,
      ...(desc ? [`DESCRIPTION:${esc(desc)}`] : []),
      `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:OPAQUE', 'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
