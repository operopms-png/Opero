// Developments: phases, savings and expenses, for The Holy Trinity (Ask AI) and The Holy Ghost (voice).
// Same rows the Checklist tab uses (dev_milestones, dev_savings, dev_expenses), always for the caller's own company.
// It only records numbers; nothing is paid or moved.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'
import { phasingRows, cashBeforeRent, suggestedStages, type Stage } from '@/lib/dev-phasing'
import { linePayable, STATE_LABEL } from '@/lib/dev-payables'

const n = (v: any) => parseFloat(v) || 0
const gbp = (v: number) => '£' + Math.round(v).toLocaleString()

export async function devMoneySummary(businessId: string): Promise<string> {
  const [{ data: projects }, { data: items }, { data: exps }, { data: sav }, { data: bud }, { data: apr }] = await Promise.all([
    db.from('dev_projects').select('id,name,status,location').eq('user_id', businessId),
    db.from('dev_milestones').select('project_id,phase,step_no,name,status,sort_order,quoted_cost').eq('user_id', businessId).not('phase', 'is', null),
    db.from('dev_expenses').select('project_id,milestone_id,amount,from_savings').eq('user_id', businessId),
    db.from('dev_savings').select('project_id,amount').eq('user_id', businessId),
    db.from('dev_budget_items').select('project_id,budgeted,actual').eq('user_id', businessId),
    db.from('dev_planning').select('project_id,authority,kind,status').eq('user_id', businessId),
  ])
  if (!projects?.length) return ''
  const rows = projects.map((p: any) => {
    const its = (items || []).filter((m: any) => m.project_id === p.id).sort((a: any, b: any) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9))
    const budget = (bud || []).filter((b: any) => b.project_id === p.id).reduce((s: number, b: any) => s + n(b.budgeted), 0)
    const e = (exps || []).filter((x: any) => x.project_id === p.id)
    const spent = e.reduce((s: number, x: any) => s + n(x.amount), 0) + (bud || []).filter((b: any) => b.project_id === p.id).reduce((s: number, b: any) => s + n(b.actual), 0)
    const saved = (sav || []).filter((x: any) => x.project_id === p.id).reduce((s: number, x: any) => s + n(x.amount), 0)
    const left = saved - e.filter((x: any) => x.from_savings).reduce((s: number, x: any) => s + n(x.amount), 0)
    const next = its.find((m: any) => m.status !== 'completed')
    const done = its.filter((m: any) => m.status === 'completed').length
    return `| ${p.name} | ${p.status || '—'} | ${gbp(budget)} | ${gbp(saved)}${budget ? ` (${Math.min(100, Math.round(saved / budget * 100))}%)` : ''} | ${gbp(spent)} | ${gbp(left)} | ${its.length ? `${next ? next.phase : 'All complete'} (${done}/${its.length} steps)` : 'no phases'} | ${next ? `${next.step_no ? next.step_no + ' ' : ''}${next.name}` : '—'} |`
  })
  const base = '## Developments — phases, savings and expenses (Real Estate Intelligence → Developments → Projects → Checklist)\n| Project | Status | Budget | Saved | Spent | Savings left | Current phase | Next step |\n|---|---|---|---|---|---|---|---|\n' + rows.join('\n') + (apr?.length ? '\n\nApprovals (Planning & Approvals, linked to the checklist steps; approving one ticks its step and ticking the step approves it): ' + projects.filter((p: any) => apr.some((a: any) => a.project_id === p.id)).map((p: any) => { const a = apr.filter((x: any) => x.project_id === p.id); const ok = a.filter((x: any) => String(x.status).startsWith('Approved')).length; return `${p.name}: ${ok} of ${a.length} approved` + (a.length - ok ? ' (waiting: ' + a.filter((x: any) => !String(x.status).startsWith('Approved')).map((x: any) => `${x.authority || x.kind} ${x.status}`).join(', ') + ')' : '') }).join('; ') : '')
  const [{ data: des }, { data: sit }, { data: ten }, { data: ins }, { data: wps }, { data: han }, { data: office }] = await Promise.all([
    db.from('dev_designs').select('project_id,status,milestone_id').eq('user_id', businessId).not('milestone_id', 'is', null),
    db.from('dev_site_assessments').select('project_id,status,milestone_id').eq('user_id', businessId).not('milestone_id', 'is', null),
    db.from('dev_tenders').select('project_id,status,milestone_id').eq('user_id', businessId).not('milestone_id', 'is', null),
    db.from('dev_insurance').select('project_id,status,milestone_id').eq('user_id', businessId).not('milestone_id', 'is', null),
    db.from('dev_work_packages').select('project_id,name,status,percent_complete,phase').eq('user_id', businessId).not('phase', 'is', null),
    db.from('dev_handover').select('project_id,status,milestone_id').eq('user_id', businessId).not('milestone_id', 'is', null),
    db.from('office_expenses').select('property_name,amount').eq('user_id', businessId).not('property_name', 'is', null),
  ])
  const frac = (rowsX: any[] | null, pid: string, ok: string[]) => { const r = (rowsX || []).filter((x: any) => x.project_id === pid); return r.length ? `${r.filter((x: any) => ok.includes(x.status)).length}/${r.length}` : null }
  const lines = projects.map((p: any) => {
    const parts = [
      frac(des, p.id, ['Approved']) && `design items approved ${frac(des, p.id, ['Approved'])}`,
      frac(sit, p.id, ['Done']) && `site assessments done ${frac(sit, p.id, ['Done'])}`,
      frac(ten, p.id, ['Awarded', 'Signed']) && `tenders/contracts awarded or signed ${frac(ten, p.id, ['Awarded', 'Signed'])}`,
      frac(ins, p.id, ['Active']) && `insurance active ${frac(ins, p.id, ['Active'])}`,
      frac(han, p.id, ['Done']) && `handover items done ${frac(han, p.id, ['Done'])}`,
      (office || []).some((x: any) => x.property_name === p.name) && `Expenses-tab costs tagged to this project (counted in its Spent) ${gbp((office || []).filter((x: any) => x.property_name === p.name).reduce((s: number, x: any) => s + n(x.amount), 0))}`,
    ].filter(Boolean)
    const w = (wps || []).filter((x: any) => x.project_id === p.id).map((x: any) => `${x.name} ${Math.round(n(x.percent_complete))}% (${x.status})`)
    return parts.length || w.length ? `- ${p.name}: ${[...parts, w.length ? 'construction schedule: ' + w.join('; ') : ''].filter(Boolean).join('; ')}` : ''
  }).filter(Boolean)
  const phasing = await devPhasingSummary(businessId, projects, items || [], exps || [], sav || [])
  const docs = await devDocsSummary(businessId, projects)
  const roomsTxt = await devRoomsSummary(businessId, projects)
  const payTxt = await devPayablesSummary(businessId, projects)
  return base + phasing + docs + roomsTxt + payTxt + (lines.length ? '\n\nLinked records (each is tied to a checklist step, so finishing the record ticks the step and ticking the step updates the record; project status moves forward by itself as phases complete):\n' + lines.join('\n') : '')
}

// Budget lines (Real Estate Intelligence → Developments → Finance → Budget): what was agreed, what has been paid (payments linked to the line) and what is still owed.
async function devPayablesSummary(businessId: string, projects: any[]): Promise<string> {
  const [{ data: items }, { data: exps }] = await Promise.all([
    db.from('dev_budget_items').select('id,project_id,name,budgeted,actual').eq('user_id', businessId),
    db.from('dev_expenses').select('budget_item_id,amount').eq('user_id', businessId).not('budget_item_id', 'is', null),
  ])
  if (!items?.length) return ''
  const out = projects.map((p: any) => {
    const its = (items || []).filter((b: any) => b.project_id === p.id)
    if (!its.length) return ''
    const rows = its.map((b: any) => { const x = linePayable(b, exps || []); return { name: b.name, ...x } })
    const tot = rows.reduce((t, r) => ({ agreed: t.agreed + r.agreed, paid: t.paid + r.paid, outstanding: t.outstanding + r.outstanding }), { agreed: 0, paid: 0, outstanding: 0 })
    return `- ${p.name}: agreed ${gbp(tot.agreed)}, paid ${gbp(tot.paid)}, STILL OUTSTANDING ${gbp(tot.outstanding)}\n` + rows.map(r => `    ${r.name}: agreed ${gbp(r.agreed)}, paid ${gbp(r.paid)}, outstanding ${gbp(r.outstanding)} (${STATE_LABEL[r.state]})`).join('\n')
  }).filter(Boolean)
  return out.length ? '\n\nBudget lines: agreed, paid and still outstanding (Developments → Finance → Budget). A payment linked to a line is one expense row, so it counts once in Spent and lowers the line\'s outstanding:\n' + out.join('\n') : ''
}

// Rooms (Real Estate Intelligence → Developments → Projects → Rooms): each room's spend (its tagged expenses) and its construction diagrams.
async function devRoomsSummary(businessId: string, projects: any[]): Promise<string> {
  const { data: rooms } = await db.from('dev_rooms').select('id,project_id,name,kind,floor,budget,sort_order').eq('user_id', businessId)
  if (!rooms?.length) return ''
  const [{ data: exps }, { data: docs }] = await Promise.all([
    db.from('dev_expenses').select('room_id,amount').eq('user_id', businessId).not('room_id', 'is', null),
    db.from('dev_documents').select('room_id,name').eq('user_id', businessId).not('room_id', 'is', null),
  ])
  const lines = projects.map((p: any) => {
    const rs = rooms.filter((r: any) => r.project_id === p.id).sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    if (!rs.length) return ''
    const beds = rs.filter((r: any) => r.kind === 'Bedroom').length
    const parts = rs.map((r: any) => {
      const spent = (exps || []).filter((x: any) => x.room_id === r.id).reduce((s: number, x: any) => s + n(x.amount), 0)
      const d = (docs || []).filter((x: any) => x.room_id === r.id)
      return `${r.name} (${String(r.kind).toLowerCase()}${r.floor ? ', ' + String(r.floor).toLowerCase() : ''}): spent ${gbp(spent)}${n(r.budget) ? ` of ${gbp(n(r.budget))}` : ''}; ${d.length} diagram${d.length === 1 ? '' : 's'}${d.length ? ' (' + d.map((x: any) => x.name).join(', ') + ')' : ''}`
    })
    return `- ${p.name}: ${rs.length} rooms${beds ? `, ${beds} bedroom${beds === 1 ? '' : 's'}` : ''}. ${parts.join('; ')}`
  }).filter(Boolean)
  return lines.length ? '\n\n## Developments — Rooms (Real Estate Intelligence → Developments → Projects → Rooms; room spend is the same expenses as the Checklist and counts once in the project\'s Spent)\n' + lines.join('\n') : ''
}

// Documents (Real Estate Intelligence → Developments → Documents): names only, so the AI can say where a drawing set or contract is.
async function devDocsSummary(businessId: string, projects: any[]): Promise<string> {
  const { data } = await db.from('dev_documents').select('project_id,name,type,shared_with_investors').eq('user_id', businessId)
  if (!data?.length) return ''
  const lines = projects.map((p: any) => {
    const d = data.filter((x: any) => x.project_id === p.id)
    return d.length ? `- ${p.name}: ${d.map((x: any) => `${x.name} (${x.type || 'other'}${x.shared_with_investors ? ', shared with investors' : ''})`).join('; ')}` : ''
  }).filter(Boolean)
  return lines.length ? '\n\n## Developments — Documents (Real Estate Intelligence → Developments → Documents, pick the project; press View to open a file)\n' + lines.join('\n') : ''
}

// Suggested phasing (Real Estate Intelligence → Developments → Projects → Checklist → Suggested phasing). Same maths as the screen (lib/dev-phasing.ts).
async function devPhasingSummary(businessId: string, projects: any[], items: any[], exps: any[], sav: any[]): Promise<string> {
  const { data: st } = await db.from('dev_phasing').select('*').eq('user_id', businessId)
  if (!st?.length) return ''
  const blocks = projects.map((p: any) => {
    const stages = (st as Stage[]).filter(s => s.project_id === p.id)
    if (!stages.length) return ''
    const saved = sav.filter((x: any) => x.project_id === p.id).reduce((s: number, x: any) => s + n(x.amount), 0)
    const rows = phasingRows(stages, items.filter((m: any) => m.project_id === p.id), exps.filter((x: any) => x.project_id === p.id), saved)
    const cash = cashBeforeRent(stages)
    const total = rows.reduce((s, r) => s + r.planned, 0)
    return `### ${p.name}: suggested phasing, plan total ${gbp(total)}${cash ? `, cash needed before the first rent ${gbp(cash.amount)} (up to the end of ${cash.stage})` : ''}, saved ${gbp(saved)}\n` +
      rows.map((r, i) => `${i + 1}. ${r.name} | planned ${gbp(r.planned)} (${Math.round(r.share)}%) | ${r.status}${r.steps ? ` ${r.stepsDone}/${r.steps} steps` : ''} | spent ${gbp(r.spent)} | ${r.fundedBy.toLowerCase()} by savings (cumulative ${gbp(r.cumulative)})`).join('\n')
  }).filter(Boolean)
  return blocks.length ? '\n\n## Developments — Suggested phasing (Checklist tab; a plan for paying for the build in stages; only the planned amounts are typed, the rest comes from the Checklist)\n' + blocks.join('\n\n') : ''
}

export async function suggestDevPhasing(c: Caller, i: { project?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const { data: have } = await db.from('dev_phasing').select('id').eq('user_id', c.businessId).eq('project_id', f.project.id).limit(1)
  if (have?.length) return { ok: false, error: `${f.project.name} already has a phasing plan. Change a stage amount instead, or use Reset to suggestion on the Checklist tab.` }
  const { data: bud } = await db.from('dev_budget_items').select('budgeted').eq('user_id', c.businessId).eq('project_id', f.project.id)
  const budget = (bud || []).reduce((s: number, b: any) => s + n(b.budgeted), 0)
  if (budget <= 0) return { ok: false, error: `${f.project.name} has no budget yet. Add one on the Budget tab, because the plan is a share of it.` }
  const { error } = await db.from('dev_phasing').insert(suggestedStages(budget).map(s => ({ ...s, user_id: c.businessId, project_id: f.project.id })))
  return error ? { ok: false, error: error.message } : { ok: true, summary: `Suggested phasing created for ${f.project.name} from its ${gbp(budget)} budget` }
}

export async function setDevPhasing(c: Caller, i: { project?: string; stage?: string; amount: number }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const amount = Number(i.amount)
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, error: 'Give the planned amount as a number.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const { data } = await db.from('dev_phasing').select('id,name,sort_order').eq('user_id', c.businessId).eq('project_id', f.project.id).order('sort_order')
  const list = data || []
  if (!list.length) return { ok: false, error: `${f.project.name} has no phasing plan yet. Create the suggestion first.` }
  const q = String(i.stage || '').trim().toLowerCase()
  const hit = !q ? [] : list.filter((s: any) => String(s.name).toLowerCase().includes(q) || String(s.sort_order) === q)
  if (hit.length !== 1) return { ok: false, error: `Which stage: ${(hit.length ? hit : list).map((s: any) => s.name).join('; ')}?` }
  const { error } = await db.from('dev_phasing').update({ planned: amount }).eq('id', hit[0].id).eq('user_id', c.businessId)
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${hit[0].name} on ${f.project.name} set to ${gbp(amount)}` }
}

async function findProject(c: Caller, name?: string) {
  const { data } = await db.from('dev_projects').select('id,name').eq('user_id', c.businessId)
  const list = data || []
  if (!list.length) return { error: 'There are no development projects yet.' }
  if (!name?.trim()) return list.length === 1 ? { project: list[0] } : { error: `Which project? ${list.map((p: any) => p.name).join(', ')}.` }
  const q = name.trim().toLowerCase()
  const hit = list.filter((p: any) => String(p.name).toLowerCase().includes(q))
  return hit.length === 1 ? { project: hit[0] } : { error: hit.length ? `Which project: ${hit.map((p: any) => p.name).join(', ')}?` : `No project called "${name}".` }
}

async function findStep(c: Caller, projectId: string, step?: string) {
  const q = String(step || '').trim().toLowerCase()
  if (!q) return { error: 'Which step? Give its number (like 4.3) or part of its name.' }
  const { data } = await db.from('dev_milestones').select('id,phase,step_no,name').eq('user_id', c.businessId).eq('project_id', projectId).not('phase', 'is', null)
  const list = data || []
  const exact = list.filter((m: any) => String(m.step_no || '').toLowerCase() === q)
  const hit = exact.length ? exact : list.filter((m: any) => String(m.name).toLowerCase().includes(q))
  return hit.length === 1 ? { step: hit[0] } : { error: hit.length ? `Which step: ${hit.slice(0, 6).map((m: any) => `${m.step_no || ''} ${m.name}`.trim()).join('; ')}?` : `No step matches "${step}".` }
}

async function findLine(c: Caller, projectId: string, text?: string) {
  const q = String(text || '').trim().toLowerCase()
  const { data } = await db.from('dev_budget_items').select('id,name').eq('user_id', c.businessId).eq('project_id', projectId)
  const list = data || []
  if (!list.length) return { error: 'That project has no budget lines yet. Add one first in Developments → Finance → Budget.' }
  const exact = list.filter((b: any) => String(b.name).toLowerCase() === q)
  const hit = exact.length ? exact : list.filter((b: any) => String(b.name).toLowerCase().includes(q))
  return hit.length === 1 ? { line: hit[0] } : { error: hit.length ? `Which budget line: ${hit.map((b: any) => b.name).join('; ')}?` : `No budget line like "${text}". Lines: ${list.map((b: any) => b.name).join('; ')}.` }
}

export async function addDevBudgetLine(c: Caller, i: { project?: string; name?: string; amount?: number; category?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const amount = Number(i.amount)
  if (!i.name?.trim()) return { ok: false, error: 'Give the budget line a name, for example "Wignall Surveying, boundary survey".' }
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Give the agreed amount as a number.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const { error } = await db.from('dev_budget_items').insert({ user_id: c.businessId, project_id: f.project.id, name: i.name.trim(), category: (i.category || 'other').trim().toLowerCase().replace(/\s+/g, '_'), budgeted: amount, actual: 0, status: 'pending' })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `Budget line "${i.name.trim()}" of ${gbp(amount)} added to ${f.project.name}; log what you pay against it with a payment` }
}

async function findRoom(c: Caller, projectId: string, room?: string) {
  const q = String(room || '').trim().toLowerCase()
  const { data } = await db.from('dev_rooms').select('id,name,kind').eq('user_id', c.businessId).eq('project_id', projectId)
  const list = data || []
  if (!list.length) return { error: 'That project has no rooms yet. Add one first in Developments → Projects → Rooms.' }
  if (!q) return { error: `Which room? ${list.map((r: any) => r.name).join(', ')}.` }
  const exact = list.filter((r: any) => String(r.name).toLowerCase() === q)
  const hit = exact.length ? exact : list.filter((r: any) => String(r.name).toLowerCase().includes(q))
  return hit.length === 1 ? { room: hit[0] } : { error: hit.length ? `Which room: ${hit.map((r: any) => r.name).join(', ')}?` : `No room called "${room}". Rooms: ${list.map((r: any) => r.name).join(', ')}.` }
}

// Add a room to a development project (Developments → Projects → Rooms). It only adds a name to a list.
export async function addDevRoom(c: Caller, i: { project?: string; name?: string; kind?: string; floor?: string; budget?: number }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const name = String(i.name || '').trim()
  if (!name) return { ok: false, error: 'Give the room a name.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const { data: ex } = await db.from('dev_rooms').select('id,name,sort_order').eq('user_id', c.businessId).eq('project_id', f.project.id)
  if ((ex || []).some((r: any) => String(r.name).toLowerCase() === name.toLowerCase())) return { ok: false, error: `${f.project.name} already has a room called ${name}.` }
  const kinds = ['Bedroom', 'Bathroom', 'Kitchen', 'Living room', 'Dining room', 'Hallway', 'Garage', 'Other']
  const kind = kinds.find(k => k.toLowerCase() === String(i.kind || '').trim().toLowerCase()) || 'Bedroom'
  const budget = Number(i.budget)
  const { error } = await db.from('dev_rooms').insert({
    user_id: c.businessId, project_id: f.project.id, name, kind, floor: i.floor?.trim() || null,
    budget: Number.isFinite(budget) && budget > 0 ? budget : null, sort_order: Math.max(0, ...(ex || []).map((r: any) => r.sort_order ?? 0)) + 1,
  })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${name} (${kind.toLowerCase()}) added to ${f.project.name}` }
}

export async function addDevSaving(c: Caller, i: { project?: string; amount: number; note?: string; date?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const amount = Number(i.amount)
  if (!Number.isFinite(amount) || amount === 0) return { ok: false, error: 'Give the amount saved as a number.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const { error } = await db.from('dev_savings').insert({ user_id: c.businessId, project_id: f.project.id, amount, note: i.note?.trim() || null, ...(i.date ? { saved_on: i.date } : {}) })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${gbp(amount)} added to savings for ${f.project.name}` }
}

export async function addDevExpense(c: Caller, i: { project?: string; step?: string; room?: string; line?: string; amount: number; description?: string; from_savings?: boolean; date?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const amount = Number(i.amount)
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Give the expense amount as a number.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  // An expense can belong to a checklist step, to a room (Developments → Projects → Rooms), or both. Same row, so it counts once in the project's Spent.
  let room: any = null
  if (i.room?.trim()) {
    const r = await findRoom(c, f.project.id, i.room)
    if ('error' in r) return { ok: false, error: r.error as string }
    room = r.room
  }
  let line: any = null
  if (i.line?.trim()) {
    const l = await findLine(c, f.project.id, i.line)
    if ('error' in l) return { ok: false, error: l.error as string }
    line = l.line
  }
  let step: any = null
  if (i.step?.trim() || (!room && !line)) {
    const s = await findStep(c, f.project.id, i.step)
    if ('error' in s) return { ok: false, error: s.error as string }
    step = s.step
  }
  const { error } = await db.from('dev_expenses').insert({
    user_id: c.businessId, project_id: f.project.id, milestone_id: step?.id ?? null, phase: step?.phase ?? null, room_id: room?.id ?? null, budget_item_id: line?.id ?? null,
    description: (i.description || step?.name || (room ? `${room.name} work` : `Payment: ${line?.name}`)).trim(), amount, from_savings: i.from_savings !== false, ...(i.date ? { spent_on: i.date } : {}),
  })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${gbp(amount)} logged on ${f.project.name}${room ? ` for the ${room.name}` : ''}${line ? ` against the budget line "${line.name}"` : ''}${step ? ` against step ${step.step_no || ''} ${step.name}` : ''}`.replace(/\s+/g, ' ') }
}

export async function completeDevStep(c: Caller, i: { project?: string; step?: string; done?: boolean }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const s = await findStep(c, f.project.id, i.step)
  if ('error' in s) return { ok: false, error: s.error as string }
  const status = i.done === false ? 'pending' : 'completed'
  const { error } = await db.from('dev_milestones').update({ status }).eq('id', s.step.id).eq('user_id', c.businessId)
  return error ? { ok: false, error: error.message } : { ok: true, summary: `Step ${s.step.step_no || ''} ${s.step.name} on ${f.project.name} marked ${status === 'completed' ? 'complete' : 'not done'}`.replace(/\s+/g, ' ') }
}
