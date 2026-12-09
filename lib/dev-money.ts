// Developments: phases, savings and expenses, for The Holy Trinity (Ask AI) and The Holy Ghost (voice).
// Same rows the Checklist tab uses (dev_milestones, dev_savings, dev_expenses), always for the caller's own company.
// It only records numbers; nothing is paid or moved.
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'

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
  return base + (lines.length ? '\n\nLinked records (each is tied to a checklist step, so finishing the record ticks the step and ticking the step updates the record; project status moves forward by itself as phases complete):\n' + lines.join('\n') : '')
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

export async function addDevSaving(c: Caller, i: { project?: string; amount: number; note?: string; date?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const amount = Number(i.amount)
  if (!Number.isFinite(amount) || amount === 0) return { ok: false, error: 'Give the amount saved as a number.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const { error } = await db.from('dev_savings').insert({ user_id: c.businessId, project_id: f.project.id, amount, note: i.note?.trim() || null, ...(i.date ? { saved_on: i.date } : {}) })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${gbp(amount)} added to savings for ${f.project.name}` }
}

export async function addDevExpense(c: Caller, i: { project?: string; step?: string; amount: number; description?: string; from_savings?: boolean; date?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const amount = Number(i.amount)
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Give the expense amount as a number.' }
  const f = await findProject(c, i.project)
  if ('error' in f) return { ok: false, error: f.error as string }
  const s = await findStep(c, f.project.id, i.step)
  if ('error' in s) return { ok: false, error: s.error as string }
  const { error } = await db.from('dev_expenses').insert({
    user_id: c.businessId, project_id: f.project.id, milestone_id: s.step.id, phase: s.step.phase,
    description: (i.description || s.step.name).trim(), amount, from_savings: i.from_savings !== false, ...(i.date ? { spent_on: i.date } : {}),
  })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `${gbp(amount)} logged against step ${s.step.step_no || ''} ${s.step.name} on ${f.project.name}`.replace(/\s+/g, ' ') }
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
