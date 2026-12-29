// Lets The Holy Trinity (Ask AI) attach a file the user added in the chat (an inspection report, an invoice, a photo) to a repair,
// and choose whether partners and the landlord can see it. It is the same record staff make in Human Intelligence Hub →
// Maintenance Board → the repair → Invoices, so the partner and landlord Maintenance tabs show it with no extra step.
// Only links to the portal's own file storage are accepted. Tenants never see these files. A file can be removed or hidden
// from the same Invoices box. Repair emails are not sent for a file.
import { serviceClient as db } from '@/lib/admin-auth'

type Who = { businessId: string; name: string; email: string }
const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pm-files/`
const yes = (v: unknown, dflt: boolean) => { const s = String(v ?? '').trim().toLowerCase(); return !s ? dflt : /^(y|yes|true|on|1)/.test(s) }
const clean = (s: unknown) => String(s || '').replace(/[%_(),]/g, ' ').trim().slice(0, 100)

export async function attachRepairFile(c: Who, input: { property: unknown; repair: unknown; urls: unknown; note?: unknown; partners?: unknown; landlord?: unknown }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const urls = Array.from(new Set(String(input.urls || '').split(/[\s,]+/).filter(u => u.startsWith(BASE) && u.length < 400))).slice(0, 6)
  if (!urls.length) return { ok: false, error: 'I did not get an attached file. Attach it with the paperclip in this chat, then ask again.' }
  const pName = clean(input.property), rName = clean(input.repair)
  if (!pName || !rName) return { ok: false, error: 'Tell me which property and which repair the file belongs to.' }
  const { data: props } = await db.from('pm_properties').select('id,name').eq('user_id', c.businessId).is('ended_at', null).ilike('name', `%${pName}%`).limit(5)
  if (!props?.length) return { ok: false, error: `I could not find a property called "${pName}".` }
  if (props.length > 1 && !props.some(p => String(p.name).toLowerCase() === pName.toLowerCase())) return { ok: false, error: `More than one property matches "${pName}": ${props.map(p => p.name).join('; ')}. Which one?` }
  const prop = props.find(p => String(p.name).toLowerCase() === pName.toLowerCase()) ?? props[0]
  const { data: reps } = await db.from('pm_maintenance').select('id,title,status').eq('user_id', c.businessId).eq('property_id', prop.id).ilike('title', `%${rName}%`).order('created_at', { ascending: false }).limit(5)
  if (!reps?.length) return { ok: false, error: `I could not find a repair called "${rName}" at ${prop.name}.` }
  if (reps.length > 1 && !reps.some(r => String(r.title).toLowerCase() === rName.toLowerCase())) return { ok: false, error: `More than one repair at ${prop.name} matches "${rName}": ${reps.map(r => r.title).join('; ')}. Which one?` }
  const rep = reps.find(r => String(r.title).toLowerCase() === rName.toLowerCase()) ?? reps[0]
  const partners = yes(input.partners, false), landlord = yes(input.landlord, false)
  const note = String(input.note || '').slice(0, 500) || null
  for (const url of urls) {
    const { error } = await db.from('maintenance_invoices').insert({
      business_id: c.businessId, source: 'pm', maintenance_id: rep.id, file_url: url, file_name: decodeURIComponent(url.split('/').pop() || '').slice(0, 200) || null,
      note, show_partner: partners, show_landlord: landlord, uploaded_by: `The Holy Trinity (for ${c.name || c.email})`,
    })
    if (error) return { ok: false, error: error.message }
  }
  const who = [partners && 'linked partners', landlord && 'the landlord'].filter(Boolean).join(' and ') || 'staff only'
  return { ok: true, summary: `${urls.length} file${urls.length === 1 ? '' : 's'} to "${rep.title}" at ${prop.name} (visible to: ${who})` }
}

// Change who sees the files already attached to a repair (used by The Holy Ghost, which cannot receive files on a call).
export async function setRepairFileVisibility(biz: string, input: { property: unknown; repair: unknown; partners?: unknown; landlord?: unknown }): Promise<string> {
  const pName = clean(input.property), rName = clean(input.repair)
  const { data: props } = await db.from('pm_properties').select('id,name').eq('user_id', biz).is('ended_at', null).ilike('name', `%${pName}%`).limit(2)
  if (props?.length !== 1) return props?.length ? `More than one property matches "${pName}". Ask which one.` : `No property matched "${pName}".`
  const { data: reps } = await db.from('pm_maintenance').select('id,title').eq('user_id', biz).eq('property_id', props[0].id).ilike('title', `%${rName}%`).limit(2)
  if (reps?.length !== 1) return reps?.length ? `More than one repair matches "${rName}". Ask which one.` : `No repair matched "${rName}" at ${props[0].name}.`
  const patch: Record<string, boolean> = {}
  if (input.partners !== undefined && input.partners !== '') patch.show_partner = yes(input.partners, false)
  if (input.landlord !== undefined && input.landlord !== '') patch.show_landlord = yes(input.landlord, false)
  if (!Object.keys(patch).length) return 'Say whether partners, the landlord or both should see the files.'
  const { data, error } = await db.from('maintenance_invoices').update(patch).eq('business_id', biz).eq('source', 'pm').eq('maintenance_id', reps[0].id).select('id')
  if (error) return 'Could not change it: ' + error.message
  return data?.length ? `Updated ${data.length} file${data.length === 1 ? '' : 's'} on "${reps[0].title}" at ${props[0].name}.` : `There are no files attached to "${reps[0].title}" yet. They are added in the portal (Maintenance Board, the repair, Invoices) or by The Holy Trinity chat.`
}
