import { svc } from './ai-proposal-utils'

// Shared by Ask AI ([[ADD_TASK …]]) and The Holy Ghost: find the real property a task is about, and the person it is for.
// property_ref is 'pm:<id>', 'estate:<id>' or 'str:<id>' (the same home is in all three modules, so one is kept); property_name is its name.
export async function resolveProperty(businessId: string, text?: string): Promise<{ ref: string | null; name: string | null }> {
  const t = (text || '').trim()
  if (!t) return { ref: null, name: null }
  const db = svc()
  const q = (table: string) => db.from(table).select('id,name').eq('user_id', businessId).ilike('name', `%${t.replace(/[%,]/g, ' ')}%`).limit(1)
  for (const [mod, table] of [['pm', 'pm_properties'], ['estate', 'estate_properties'], ['str', 'properties']] as const) {
    const { data } = await q(table)
    if (data?.[0]) return { ref: `${mod}:${data[0].id}`, name: data[0].name }
  }
  return { ref: null, name: t.slice(0, 120) }
}

export async function addTask(businessId: string, i: { title: string; date?: string; time?: string; property?: string; assignee?: string; notes?: string }, by = 'Ask AI'): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const title = (i.title || '').trim().slice(0, 140)
  if (!title) return { ok: false, error: 'A task needs a title.' }
  const db = svc()
  const { data: open } = await db.from('staff_tasks').select('id').eq('user_id', businessId).eq('title', title).neq('status', 'Done').limit(1)
  if (open?.length) return { ok: false, error: 'An open task with that title already exists.' }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(i.date || '') ? i.date! : null
  const time = /^\d{1,2}:\d{2}$/.test(i.time || '') ? i.time!.padStart(5, '0') : null
  const prop = await resolveProperty(businessId, i.property)
  let assigned: string | null = null, who = ''
  if (i.assignee?.trim()) {
    const { data: tm } = await db.from('team_members').select('id,name').eq('user_id', businessId).ilike('name', `%${i.assignee.trim()}%`).limit(1)
    if (tm?.[0]) { assigned = tm[0].id; who = tm[0].name }
  }
  const { error } = await db.from('staff_tasks').insert({ user_id: businessId, title, status: 'On track', due_date: date, due_time: time, property_ref: prop.ref, property_name: prop.name, assigned_to: assigned, notes: (i.notes || '').slice(0, 500) || null })
  if (error) return { ok: false, error: error.message }
  await db.from('ai_activity_log').insert({ user_id: businessId, agent_key: 'ask_ai', action: `Created task: ${title}`, reason: by, authorised_by: 'Asked in chat' }).then(() => {}, () => {})
  const bits = [date && `due ${date}`, time && `${time} UK`, prop.name && prop.name, who ? `for ${who}` : 'unassigned']
  return { ok: true, summary: `task "${title}" (${bits.filter(Boolean).join(', ')})` }
}
