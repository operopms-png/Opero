import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { stageImage, listStaged, deleteStaged, getHouseStyle, saveHouseStyle, STAGE_STYLES, STAGE_ROOMS, STAGE_AUDIENCES } from '@/lib/virtual-staging'

// Virtual Staging (units, rooms, client properties, saved deals), per company.
//   GET ?ref_type=&ref_id=       -> { items, options, ready }   furnished photos for one record (or the latest ones)
//   POST {action:'generate', ref_type, ref_id, ref_label, source_url, style, room_type, audience, note}
//   POST {action:'delete', id}
//   POST {action:'save_house_style', name, brief, reference_urls}   the company's own house style (brief + up to 4 reference photos)
export const maxDuration = 120
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const u = new URL(req.url)
  const items = await listStaged(c.businessId, u.searchParams.get('ref_type') || undefined, u.searchParams.get('ref_id') || undefined)
  const house = await getHouseStyle(c.businessId)
  return NextResponse.json({ items, house, ready: !!process.env.OPENAI_API_KEY, options: { styles: STAGE_STYLES, rooms: STAGE_ROOMS, audiences: STAGE_AUDIENCES } })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const b = await req.json().catch(() => ({}))
  if (b.action === 'delete') return (await deleteStaged(c.businessId, String(b.id || ''))) ? NextResponse.json({ ok: true }) : bad('Not found', 404)
  if (b.action === 'save_house_style') { const r = await saveHouseStyle(c, { name: b.name, brief: b.brief, reference_urls: b.reference_urls }); return r.ok ? NextResponse.json({ house: r.row }) : bad(r.error, 422) }
  if (b.action === 'generate') {
    const r = await stageImage(c, { refType: b.ref_type, refId: b.ref_id, refLabel: b.ref_label, sourceUrl: b.source_url, style: b.style, roomType: b.room_type, audience: b.audience, note: b.note })
    return r.ok ? NextResponse.json({ item: r.row }) : bad(r.error, 422)
  }
  return bad('Unknown action')
}
