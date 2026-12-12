import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'

// Virtual Staging: a furnished version of a photo of an empty room, kept per company (staged_images) and linked to the record it
// belongs to. Used on Developments (units, rooms), Client Properties and saved deals in Deal Analyser. The photo is only ever
// furnished (furniture, rugs, lighting, decor); walls, windows, doors and floors are left as they are, and every result is
// labelled "Virtually staged" wherever it is shown. Nothing is sent or published from here.

export const STAGE_STYLES = ['Minimalist', 'Modern', 'Contemporary', 'Luxury', 'Scandinavian', 'Tropical', 'Industrial', 'Traditional']
export const STAGE_ROOMS = ['Living room', 'Bedroom', 'Kitchen', 'Dining room', 'Bathroom', 'Office / co-working', 'Outdoor / veranda', 'Whole studio']
export const STAGE_AUDIENCES = ['Professionals', 'Relocating families', 'Flexible short stays', 'Buyers']
export const STAGE_REFS = ['dev_unit', 'dev_room', 'client_property', 'deal'] as const
export type StageRef = typeof STAGE_REFS[number]
const DAILY_LIMIT = 30
export const HOUSE = 'house'   // the Style value that means "this company's own house style"

export async function getHouseStyle(businessId: string) {
  const { data } = await db.from('house_styles').select('name,brief,reference_urls,updated_at').eq('business_id', businessId).maybeSingle()
  return data && (data.brief || (data.reference_urls || []).length) ? data : null
}
export async function saveHouseStyle(c: Caller, i: { name?: string; brief?: string; reference_urls?: string[] }) {
  const own = SRC_PREFIX()
  const refs = (i.reference_urls || []).filter(u => typeof u === 'string' && u.startsWith(own)).slice(0, 4)
  const row = { business_id: c.businessId, name: (i.name || 'House style').trim().slice(0, 40) || 'House style', brief: (i.brief || '').trim().slice(0, 2000), reference_urls: refs, updated_by: c.email || c.name || null, updated_at: new Date().toISOString() }
  const { error } = await db.from('house_styles').upsert(row, { onConflict: 'business_id' })
  return error ? { ok: false as const, error: error.message } : { ok: true as const, row }
}
const SRC_PREFIX = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pm-files/`

export type StageInput = { refType: string; refId: string; refLabel?: string; sourceUrl: string; style?: string; roomType?: string; audience?: string; note?: string }

export async function stageImage(c: Caller, i: StageInput): Promise<{ ok: true; row: any } | { ok: false; error: string }> {
  if (!STAGE_REFS.includes(i.refType as StageRef)) return { ok: false, error: 'Unknown record type' }
  if (!i.refId) return { ok: false, error: 'Pick the unit, room, property or deal first' }
  // Only photos already stored in this portal's own bucket can be furnished (never an arbitrary web address).
  if (!i.sourceUrl || !i.sourceUrl.startsWith(SRC_PREFIX())) return { ok: false, error: 'Upload the photo here first, or pick one already saved on this record' }
  const key = process.env.OPENAI_API_KEY
  if (!key) return { ok: false, error: 'Virtual Staging needs its image service key added on the server (OPENAI_API_KEY). Ask whoever looks after the portal setup.' }
  const since = new Date(); since.setHours(0, 0, 0, 0)
  const { count } = await db.from('staged_images').select('id', { count: 'exact', head: true }).eq('business_id', c.businessId).gte('created_at', since.toISOString())
  if ((count ?? 0) >= DAILY_LIMIT) return { ok: false, error: `Daily limit of ${DAILY_LIMIT} staged photos reached for your company. It resets tomorrow.` }

  const house = i.style === HOUSE ? await getHouseStyle(c.businessId) : null
  if (i.style === HOUSE && !house) return { ok: false, error: 'Set up your house style first (Edit house style), or pick another style.' }
  const style = house ? `${house.name} house style` : STAGE_STYLES.includes(i.style || '') ? i.style! : 'Modern'
  const room = STAGE_ROOMS.includes(i.roomType || '') ? i.roomType! : 'Living room'
  const aud = STAGE_AUDIENCES.includes(i.audience || '') ? i.audience! : 'Professionals'
  const extra = (i.note || '').replace(/[\r\n]+/g, ' ').slice(0, 200)
  const houseText = house ? ` Follow this house style exactly, so the home is recognisable as ours: ${house.brief}${(house.reference_urls || []).length ? ' The extra images are style references only: copy their colours, materials, furniture style and mood, never their room layout or architecture.' : ''}` : ''
  const prompt = `Furnish this photo of an empty space as a ${room.toLowerCase()} in a ${house ? 'signature' : style.toLowerCase()} style, ready for ${aud.toLowerCase()} to live in. Add only furniture, rugs, lighting, curtains, plants and decor. Keep the windows, doors, floor, ceiling, wall positions, camera angle, perspective and natural light exactly as they are${house ? ', and change a wall colour only where the house style says to' : ', and keep the wall colours as they are'}. Do not change the structure or add rooms. Realistic photograph, no text, no people.${houseText}${extra ? ' Extra wishes: ' + extra : ''}`

  let row: any
  try {
    const src = await fetch(i.sourceUrl)
    if (!src.ok) return { ok: false, error: 'Could not open that photo' }
    const buf = await src.arrayBuffer()
    if (buf.byteLength > 12 * 1024 * 1024) return { ok: false, error: 'That photo is over 12 MB. Use a smaller one.' }
    const form = new FormData()
    form.append('model', 'gpt-image-1')
    form.append('prompt', prompt)
    form.append('size', 'auto')
    form.append('image[]', new Blob([buf], { type: src.headers.get('content-type') || 'image/jpeg' }), 'room.jpg')
    for (const [n, u] of ((house?.reference_urls || []) as string[]).entries()) {
      if (!u.startsWith(SRC_PREFIX())) continue
      const rr = await fetch(u).catch(() => null)
      if (rr?.ok) form.append('image[]', new Blob([await rr.arrayBuffer()], { type: rr.headers.get('content-type') || 'image/jpeg' }), `ref${n}.jpg`)
    }
    const r = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form })
    const j: any = await r.json().catch(() => ({}))
    if (!r.ok) return { ok: false, error: j?.error?.message ? `The image service said: ${String(j.error.message).slice(0, 200)}` : 'The image service could not furnish that photo' }
    const b64 = j?.data?.[0]?.b64_json
    if (!b64) return { ok: false, error: 'The image service sent nothing back. Try again.' }
    const path = `virtual-staging/${c.businessId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
    const up = await db.storage.from('pm-files').upload(path, Buffer.from(b64, 'base64'), { contentType: 'image/png', upsert: false })
    if (up.error) return { ok: false, error: 'Could not save the furnished photo: ' + up.error.message }
    const resultUrl = db.storage.from('pm-files').getPublicUrl(path).data.publicUrl
    const ins = await db.from('staged_images').insert({
      business_id: c.businessId, ref_type: i.refType, ref_id: String(i.refId), ref_label: (i.refLabel || '').slice(0, 120) || null,
      source_url: i.sourceUrl, result_url: resultUrl, style, room_type: room, audience: aud, note: extra || null, status: 'done', created_by: c.email || c.name || null,
    }).select('*').single()
    if (ins.error) return { ok: false, error: ins.error.message }
    row = ins.data
  } catch (e: any) { return { ok: false, error: e?.message || 'Something went wrong staging that photo' } }
  return { ok: true, row }
}

export async function listStaged(businessId: string, refType?: string, refId?: string, limit = 60) {
  let q = db.from('staged_images').select('id,ref_type,ref_id,ref_label,source_url,result_url,style,room_type,audience,note,created_at').eq('business_id', businessId).eq('status', 'done')
  if (refType) q = q.eq('ref_type', refType)
  if (refId) q = q.eq('ref_id', refId)
  const { data } = await q.order('created_at', { ascending: false }).limit(limit)
  return data ?? []
}

export async function deleteStaged(businessId: string, id: string) {
  const { data } = await db.from('staged_images').select('id,result_url').eq('business_id', businessId).eq('id', id).maybeSingle()
  if (!data) return false
  await db.from('staged_images').delete().eq('id', id).eq('business_id', businessId)
  const p = (data.result_url || '').split('/pm-files/')[1]
  if (p && p.startsWith(`virtual-staging/${businessId}/`)) await db.storage.from('pm-files').remove([p]).catch(() => {})
  return true
}

// One block for The Holy Trinity's portalContext: what has been furnished, per record, newest first.
export async function stagedSummary(businessId: string): Promise<string> {
  const rows = await listStaged(businessId, undefined, undefined, 40)
  if (!rows.length) return ''
  const label: Record<string, string> = { dev_unit: 'Development unit', dev_room: 'Development room', client_property: 'Client property', deal: 'Saved deal' }
  return '## Virtual Staging — furnished photos (virtually staged; found under Virtual Staging on units, rooms, client properties and saved deals)\n| Record | Where | Room | Style | For | Date |\n|---|---|---|---|---|---|\n' +
    rows.map((r: any) => `| ${r.ref_label || r.ref_id} | ${label[r.ref_type] || r.ref_type} | ${r.room_type || '—'} | ${r.style || '—'} | ${r.audience || '—'} | ${String(r.created_at).slice(0, 10)} |`).join('\n')
}
