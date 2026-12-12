// The company's departments for the AI Call Line (Reception, Development, Property Management...). The list is edited on
// Human Intelligence Hub → Inbox → AI Call Line → Departments; The Holy Trinity and The Holy Ghost read and edit it with the
// same access as the owner. It is a list and a tag: it does not change the phone system or Retell, which keep their own
// extensions and transfer settings. Per company (business_id) with row security.
import { serviceClient as db } from '@/lib/admin-auth'

export type Dept = {
  id: string; name: string; extension: string | null; phone: string | null; handles: string | null
  is_default: boolean; active: boolean; sort_order: number
}

export async function listDepartments(businessId: string): Promise<Dept[]> {
  const { data } = await db.from('call_departments').select('*').eq('business_id', businessId).order('sort_order').order('created_at')
  return (data ?? []) as Dept[]
}

// Markdown for Ask AI / the voice agent: each department, where it rings, what it handles, and how many calls it has had.
export async function departmentsSummary(businessId: string): Promise<string> {
  const [depts, calls] = await Promise.all([
    listDepartments(businessId),
    db.from('phone_calls').select('department').eq('business_id', businessId).not('department', 'is', null).limit(2000),
  ])
  if (!depts.length) return ''
  const counts = new Map<string, number>()
  for (const c of (calls.data ?? []) as { department: string }[]) counts.set(c.department.toLowerCase(), (counts.get(c.department.toLowerCase()) || 0) + 1)
  const rows = depts.map(d => `| ${d.name}${d.is_default ? ' (default)' : ''}${d.active ? '' : ' (off)'} | ${d.extension || '—'} | ${d.phone || '—'} | ${d.handles || '—'} | ${counts.get(d.name.toLowerCase()) || 0} |`)
  return `## Call departments (Human Intelligence Hub → Inbox → AI Call Line → Departments)\nThis list tags each call Nova answers. It does not control the phones or Retell's transfers; those are set in the phone system and Retell.\n| Department | Extension | Number | Handles | Calls tagged |\n|---|---|---|---|---|\n${rows.join('\n')}`
}

type Who = { businessId: string }
const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)

// Add a department, or change the one with the same name. make_default moves "where unsure and no answer go" to it.
export async function saveDepartment(c: Who, i: { name?: string; new_name?: string; extension?: string; phone?: string; handles?: string; make_default?: boolean | string; active?: boolean | string }):
  Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const name = clip(i.name, 60)
  if (!name) return { ok: false, error: 'Say which department.' }
  const yes = (v: unknown) => v === true || /^(true|yes|1)$/i.test(String(v ?? ''))
  const given = (v: unknown) => v !== undefined && v !== null && String(v) !== ''
  const { data: all } = await db.from('call_departments').select('*').eq('business_id', c.businessId)
  const rows = (all ?? []) as Dept[]
  const cur = rows.find(d => d.name.toLowerCase() === name.toLowerCase())
  const wantDefault = yes(i.make_default)
  if (wantDefault) await db.from('call_departments').update({ is_default: false }).eq('business_id', c.businessId).eq('is_default', true)
  if (cur) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (given(i.new_name)) {
      const nn = clip(i.new_name, 60)
      if (rows.some(d => d.id !== cur.id && d.name.toLowerCase() === nn.toLowerCase())) return { ok: false, error: `There is already a department called ${nn}.` }
      patch.name = nn
    }
    if (given(i.extension)) patch.extension = clip(i.extension, 30) || null
    if (given(i.phone)) patch.phone = clip(i.phone, 60) || null
    if (given(i.handles)) patch.handles = clip(i.handles, 500) || null
    if (given(i.active)) patch.active = yes(i.active)
    if (wantDefault) patch.is_default = true
    const { error } = await db.from('call_departments').update(patch).eq('id', cur.id)
    if (error) return { ok: false, error: error.message }
    return { ok: true, summary: `Department ${patch.name || cur.name} updated` }
  }
  const { error } = await db.from('call_departments').insert({
    business_id: c.businessId, name, extension: clip(i.extension, 30) || null, phone: clip(i.phone, 60) || null, handles: clip(i.handles, 500) || null,
    is_default: wantDefault || rows.length === 0, active: true, sort_order: rows.length,
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `Department ${name} added` }
}

// The default department (where unsure and unanswered calls go) cannot be removed until another is made the default.
export async function removeDepartment(c: Who, name: string): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const n = clip(name, 60)
  const { data } = await db.from('call_departments').select('id,name,is_default').eq('business_id', c.businessId).ilike('name', n).limit(1)
  const d = data?.[0]
  if (!d) return { ok: false, error: `There is no department called ${n}.` }
  if (d.is_default) return { ok: false, error: `${d.name} is the default for unsure and unanswered calls. Make another department the default first.` }
  const { error } = await db.from('call_departments').delete().eq('id', d.id)
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: `Department ${d.name} removed (calls already tagged with it keep the name)` }
}
