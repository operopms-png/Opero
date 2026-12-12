import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { stageImage, listStaged, deleteStaged, STAGE_STYLES, STAGE_ROOMS, STAGE_AUDIENCES } from '@/lib/virtual-staging'

// Virtual Staging (units, rooms, client properties, saved deals), per company.
//   GET ?ref_type=&ref_id=       -> { items, options, ready }   furnished photos for one record (or the latest ones)
//   POST {action:'generate', ref_type, ref_id, ref_label, source_url, style, room_type, audience, note}
//   POST {action:'delete', id}
export const maxDuration = 120
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const u = new URL(req.url)
  const items = await listStaged(c.businessId, u.searchParams.get('ref_type') || undefined, u.searchParams.get('ref_id') || undefined)
  return NextResponse.json({ items, ready: !!process.env.OPENAI_API_KEY, options: { styles: STAGE_STYLES, rooms: STAGE_ROOMS, audiences: STAGE_AUDIENCES } })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const b = await req.json().catch(() => ({}))
  if (b.action === 'delete') return (await deleteStaged(c.businessId, String(b.id || ''))) ? NextResponse.json({ ok: true }) : bad('Not found', 404)
  if (b.action === 'generate') {
    const r = await stageImage(c, { refType: b.ref_type, refId: b.ref_id, refLabel: b.ref_label, sourceUrl: b.source_url, style: b.style, roomType: b.room_type, audience: b.audience, note: b.note })
    return r.ok ? NextResponse.json({ item: r.row }) : bad(r.error, 422)
  }
  return bad('Unknown action')
}
