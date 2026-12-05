// The Holy Trinity always-on engine. Server-only.
//   Live events (a new lead, a maintenance report) and an hourly sweep both land here.
//   Detectors read patterns in the company's own records and write SIGNALS with the evidence.
//   A signal that needs work becomes a CASE (detect, propose, check) and the proposal goes through
//   queueAiAction, so locks, per-skill autonomy, daily caps and Pause All all apply exactly as before.
//   The learning loop reads what people approved, rejected or edited and writes LESSONS, and recommends
//   autonomy changes. It never changes an autonomy setting itself. Money and contracts stay locked.
import { createClient } from '@supabase/supabase-js'
import { authorityFor, trinitySettings } from './ai-authority'
import { aiTaskBy } from './ai-proposal-utils'

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const day = (off = 0) => new Date(Date.now() + off * 86400000).toISOString().slice(0, 10)
const iso = (off = 0) => new Date(Date.now() + off * 86400000).toISOString()

export type Signal = { kind: string; subject_key: string; title: string; detail: string; severity: 'info' | 'watch' | 'act'; evidence: Record<string, any>; agentKey?: string; draft?: string }

// ── Detectors: plain rules over the company's own rows, each with its evidence ──────────────────
type Detector = (biz: string) => Promise<Signal[]>

const repeatRepairs: Detector = async biz => {
  const c = db(); const since = iso(-60); const out: Signal[] = []
  const { data: props } = await c.from('properties').select('id').eq('user_id', biz)
  const tix = props?.length ? await c.from('maintenance_tickets').select('id,property_id,title,created_at').in('property_id', props.map(p => p.id)).gte('created_at', since) : { data: [] as any[] }
  const [est, pm] = await Promise.all([
    c.from('estate_maintenance').select('id,property_id,title,created_at').eq('user_id', biz).gte('created_at', since),
    c.from('pm_maintenance').select('id,property_id,title,created_at').eq('user_id', biz).gte('created_at', since),
  ])
  const by: Record<string, any[]> = {}
  for (const r of [...(est.data ?? []), ...(pm.data ?? []), ...(tix.data ?? [])]) if (r.property_id) (by[r.property_id] ??= []).push(r)
  for (const [pid, rows] of Object.entries(by)) if (rows.length >= 3) {
    out.push({ kind: 'repeat_repairs', subject_key: pid, severity: 'act', title: `${rows.length} repair jobs in 60 days on the same property`,
      detail: 'Repeat jobs usually mean one underlying fault. Worth an inspection before the next call-out.', evidence: { property_id: pid, jobs: rows.map(r => ({ title: r.title, on: r.created_at?.slice(0, 10) })) } })
  }
  return out
}

const arrearsTrend: Detector = async biz => {
  const { data } = await db().from('pm_rent_payments').select('id,property_id,tenant_id,amount,due_date,status').eq('user_id', biz).lt('due_date', day(-7)).gte('due_date', day(-120))
  const late = (data ?? []).filter(r => String(r.status ?? '').toLowerCase() !== 'paid')
  const by: Record<string, any[]> = {}
  for (const r of late) (by[r.tenant_id ?? r.property_id ?? 'unknown'] ??= []).push(r)
  return Object.entries(by).filter(([, rows]) => rows.length >= 2).map(([key, rows]) => ({
    kind: 'arrears_trend', subject_key: key, severity: 'act' as const, title: `${rows.length} unpaid rent payments, more than a week late`,
    detail: 'A pattern, not a one-off. A person should call the tenant; the Trinity does not chase money on its own.', evidence: { payments: rows.map(r => ({ due: r.due_date, amount: r.amount })) } }))
}

const unpaidInvoices: Detector = async biz => {
  const { data } = await db().from('invoices').select('id,total,due_date,status').eq('business_id', biz).in('status', ['sent', 'overdue']).lt('due_date', day(-14))
  return (data ?? []).length ? [{ kind: 'unpaid_invoices', subject_key: 'all', severity: 'watch' as const, title: `${data!.length} invoices more than 14 days overdue`,
    detail: 'Chasing is a person\'s call; this is flagged so it is not missed.', evidence: { count: data!.length, total: data!.reduce((a, r) => a + Number(r.total || 0), 0) } }] : []
}

const slowEnquiries: Detector = async biz => {
  const { data } = await db().from('crm_deals').select('id,name,stage,lead_score,created_at').eq('user_id', biz).eq('stage', 'Enquiry').lt('created_at', iso(-2)).gte('created_at', iso(-30))
  return (data ?? []).map(d => ({ kind: 'slow_enquiry', subject_key: d.id, severity: (d.lead_score ?? 0) >= 70 ? 'act' as const : 'watch' as const,
    title: `Enquiry "${d.name}" has sat untouched for over 2 days`, detail: (d.lead_score ?? 0) >= 70 ? 'Scored hot. Reply first.' : 'Still at Enquiry stage.', evidence: { deal_id: d.id, lead_score: d.lead_score ?? null, created: d.created_at?.slice(0, 10) }, agentKey: 'crm_followup' }))
}

const propertyIds = async (biz: string) => ((await db().from('properties').select('id').eq('user_id', biz)).data ?? []).map(p => p.id as string)

const cancellations: Detector = async biz => {
  const ids = await propertyIds(biz); if (!ids.length) return []
  const { data } = await db().from('bookings').select('id,property_id').in('property_id', ids).eq('status', 'cancelled').gte('created_at', iso(-30))
  const by: Record<string, number> = {}
  for (const r of data ?? []) if (r.property_id) by[r.property_id] = (by[r.property_id] ?? 0) + 1
  return Object.entries(by).filter(([, n]) => n >= 3).map(([pid, n]) => ({ kind: 'cancellations', subject_key: pid, severity: 'watch' as const,
    title: `${n} cancellations in 30 days on one property`, detail: 'Check the listing, price and house rules for the cause.', evidence: { property_id: pid, count: n } }))
}

const bookingGaps: Detector = async biz => {
  const c = db(); const ids = await propertyIds(biz); if (!ids.length) return []
  const [recent, upcoming] = await Promise.all([
    c.from('bookings').select('property_id').in('property_id', ids).eq('status', 'confirmed').gte('check_in', day(-90)).lt('check_in', day(0)),
    c.from('bookings').select('property_id').in('property_id', ids).eq('status', 'confirmed').gte('check_in', day(0)).lt('check_in', day(21)),
  ])
  const active = new Set((recent.data ?? []).map(r => r.property_id).filter(Boolean))
  const booked = new Set((upcoming.data ?? []).map(r => r.property_id))
  return [...active].filter(p => !booked.has(p)).map(p => ({ kind: 'booking_gap', subject_key: p as string, severity: 'watch' as const,
    title: 'Nothing booked in the next 21 days', detail: 'Had stays in the last 90 days but is empty ahead. Review price and availability.', evidence: { property_id: p } }))
}

// Health: the Trinity watching itself. A skill that keeps failing, or a sudden flood of drafts.
const failingActions: Detector = async biz => {
  const { data } = await db().from('ai_pending_actions').select('agent_key').eq('user_id', biz).eq('status', 'failed').gte('decided_at', iso(-1))
  const by: Record<string, number> = {}
  for (const r of data ?? []) by[r.agent_key] = (by[r.agent_key] ?? 0) + 1
  return Object.entries(by).filter(([, n]) => n >= 3).map(([agent, n]) => ({ kind: 'health_failing', subject_key: agent, severity: 'act' as const, title: `${agent} failed ${n} times in the last 24 hours`,
    detail: 'Something it depends on may be down or misconfigured. Check the failed items in AI Approvals.', evidence: { agent, failures_24h: n }, agentKey: 'trinity' }))
}

const draftSpike: Detector = async biz => {
  const { data } = await db().from('ai_pending_actions').select('agent_key,created_at').eq('user_id', biz).gte('created_at', iso(-15))
  const today = day(0); const by: Record<string, { t: number; prev: number }> = {}
  for (const r of data ?? []) { const a = (by[r.agent_key] ??= { t: 0, prev: 0 }); r.created_at.slice(0, 10) === today ? a.t++ : a.prev++ }
  return Object.entries(by).filter(([, a]) => a.t >= 20 && a.t > 3 * Math.max(1, a.prev / 14)).map(([agent, a]) => ({ kind: 'health_spike', subject_key: `${agent}|${today}`, severity: 'act' as const,
    title: `${agent} drafted ${a.t} items today, far above its normal ${Math.round(a.prev / 14)} a day`, detail: 'An unusual surge can mean a loop or bad data. Review before approving in bulk.', evidence: { agent, today: a.t, daily_average: Math.round((a.prev / 14) * 10) / 10 }, agentKey: 'trinity' }))
}

// Leases: a head lease that is about to end or hit its break date, and tenant leases ending without a renewal under way.
const leaseExpiry: Detector = async biz => {
  const c = db(); const out: Signal[] = []
  const left = (d: string) => Math.round((new Date(d).getTime() - Date.now()) / 86400000)
  const { data: hl } = await c.from('pm_head_leases').select('id,landlord_name,expiry_date,break_date').eq('user_id', biz)
  for (const l of hl ?? []) for (const [f, label] of [['expiry_date', 'Head lease ends'], ['break_date', 'Head lease break date']] as const) {
    const d = (l as any)[f] as string | null; if (!d) continue; const n = left(d)
    if (n > 90 || n < -30) continue
    if (f === 'break_date' && n < 0) continue // a break date that has passed is no longer a decision point
    out.push({ kind: 'lease_expiry', subject_key: `${l.id}|${f}`, severity: n <= 30 ? 'act' : 'watch', title: n < 0 ? `${label}: passed ${-n} days ago (${l.landlord_name || 'landlord'})` : `${label} in ${n} days (${l.landlord_name || 'landlord'})`,
      detail: 'Decide whether to renew, renegotiate or exit before the date. Renewal terms are a contract, so a person handles them.', evidence: { head_lease_id: l.id, date: d, days_left: n } })
  }
  const { data: tl } = await c.from('pm_leases').select('id,end_date,renewal_status,status').eq('user_id', biz).not('end_date', 'is', null).gte('end_date', day(0)).lte('end_date', day(60))
  for (const l of tl ?? []) if (!l.renewal_status && !/ended|terminated|expired/i.test(String(l.status ?? ''))) out.push({ kind: 'lease_expiry', subject_key: `${l.id}|tenant`, severity: 'watch', title: `Tenant lease ends in ${left(l.end_date)} days with no renewal started`,
    detail: 'Open the lease in Property Management and start the renewal conversation. Offers are contracts, so a person sends them.', evidence: { lease_id: l.id, end_date: l.end_date } })
  return out
}

// Owner reporting: a property that had stays recently but no owner report for 45 days.
const ownerReportsOverdue: Detector = async biz => {
  const c = db(); const { data: props } = await c.from('properties').select('id,name').eq('user_id', biz)
  if (!props?.length) return []
  const ids = props.map(p => p.id as string)
  const [bk, rep] = await Promise.all([
    c.from('bookings').select('property_id').in('property_id', ids).eq('status', 'confirmed').gte('check_in', day(-60)).lt('check_in', day(0)),
    c.from('owner_reports').select('property_id,period_end').in('property_id', ids),
  ])
  const active = new Set((bk.data ?? []).map(b => b.property_id))
  const latest: Record<string, string> = {}
  for (const r of rep.data ?? []) if (r.period_end && (!latest[r.property_id] || r.period_end > latest[r.property_id])) latest[r.property_id] = r.period_end
  return props.filter(p => active.has(p.id) && (!latest[p.id] || latest[p.id] < day(-45))).map(p => ({ kind: 'owner_report_overdue', subject_key: p.id as string, severity: 'watch' as const,
    title: `No owner report for ${p.name || 'a property'} in over 45 days`, detail: 'It had stays recently. Draft the monthly owner report (it waits in AI Approvals for a person).', evidence: { property_id: p.id, last_report_period_end: latest[p.id] ?? null } }))
}

// Developments: milestones more than 14 days late, projects past their end date, and spend over budget.
const devDelays: Detector = async biz => {
  const c = db(); const out: Signal[] = []
  const { data: projs } = await c.from('dev_projects').select('id,name,status,end_date,total_budget,spent').eq('user_id', biz).not('status', 'in', '(completed,on_hold,cancelled)')
  const names: Record<string, string> = Object.fromEntries((projs ?? []).map(p => [p.id, p.name]))
  if (!projs?.length) return []
  const { data: ms } = await c.from('dev_milestones').select('project_id,name,due_date,status').eq('user_id', biz).in('project_id', projs.map(p => p.id)).neq('status', 'completed').lt('due_date', day(-14))
  const by: Record<string, any[]> = {}
  for (const m of ms ?? []) (by[m.project_id] ??= []).push(m)
  for (const [pid, rows] of Object.entries(by)) out.push({ kind: 'dev_delay', subject_key: pid, severity: 'act', title: `${names[pid]}: ${rows.length} milestone${rows.length === 1 ? '' : 's'} more than 14 days late`, detail: 'The project is slipping. Check the work packages and tell investors early.', evidence: { project_id: pid, milestones: rows.slice(0, 6).map(r => ({ name: r.name, due: r.due_date })) } })
  for (const p of projs) {
    if (p.end_date && p.end_date < day(0)) out.push({ kind: 'dev_delay', subject_key: `${p.id}|end`, severity: 'act', title: `${p.name} is past its end date`, detail: 'The planned end date has gone and the project is not complete.', evidence: { project_id: p.id, end_date: p.end_date } })
    if (Number(p.total_budget) > 0 && Number(p.spent) > Number(p.total_budget)) out.push({ kind: 'dev_over_budget', subject_key: p.id, severity: 'act', title: `${p.name} has spent more than its budget`, detail: 'Spend is above the total budget. A person should review before more is committed.', evidence: { project_id: p.id, budget: p.total_budget, spent: p.spent } })
  }
  return out
}

export const DETECTORS: Record<string, Detector> = { leaseExpiry, ownerReportsOverdue, devDelays, failingActions, draftSpike, repeatRepairs, arrearsTrend, unpaidInvoices, slowEnquiries, cancellations, bookingGaps }

// ── Cases ─────────────────────────────────────────────────────────────────────────────────────────
async function openCase(biz: string, signalId: string, s: Signal) {
  const c = db()
  const { data: existing } = await c.from('trinity_cases').select('id').eq('business_id', biz).eq('signal_id', signalId).neq('status', 'closed').limit(1)
  if (existing?.length) return
  const steps: any[] = [{ at: new Date().toISOString(), step: 'Detected', note: s.title }]
  let status: 'open' | 'waiting' | 'closed' = 'open'; const actionId: string | null = null; let taskTitle: string | null = null
  // A follow-up task for the team is the only thing the engine does by itself. It still goes through the
  // authority gate (switched off in Settings, AI Authority means skipped) and never touches money or contracts.
  if (s.severity === 'act') {
    const gate = await authorityFor(biz, 'trinity', 'create_task', `${s.title} ${s.detail}`).catch(() => null)
    if (gate?.mode === 'never') steps.push({ at: new Date().toISOString(), step: 'Skipped', note: gate.why })
    else {
      const ok = await aiTaskBy('trinity', biz, `Look into: ${s.title}`.slice(0, 200), `${s.detail}\n\nEvidence: ${JSON.stringify(s.evidence).slice(0, 600)}`, 1).catch(() => false)
      steps.push({ at: new Date().toISOString(), step: ok ? 'Task created' : 'Task not created', note: ok ? 'Added to your team\'s tasks with the evidence' : 'A matching task may already exist' })
      if (ok) { status = 'waiting'; taskTitle = `Look into: ${s.title}`.slice(0, 140) }
    }
  } else steps.push({ at: new Date().toISOString(), step: 'Watching', note: 'Shown on the Command page. No action needed yet.' })
  await c.from('trinity_cases').insert({ business_id: biz, signal_id: signalId, title: s.title, agent_key: s.agentKey ?? 'trinity', steps, status, action_id: actionId, task_title: taskTitle })
}

async function recordSignals(biz: string, found: Signal[]) {
  const c = db(); let fresh = 0
  for (const s of found) {
    const { data: prev } = await c.from('trinity_signals').select('id,status').eq('business_id', biz).eq('kind', s.kind).eq('subject_key', s.subject_key).maybeSingle()
    if (prev) { await c.from('trinity_signals').update({ last_seen: new Date().toISOString(), evidence: s.evidence, title: s.title, ...(prev.status === 'resolved' ? { status: 'open' } : {}) }).eq('id', prev.id); continue }
    const { data: row } = await c.from('trinity_signals').insert({ business_id: biz, kind: s.kind, subject_key: s.subject_key, title: s.title, detail: s.detail, severity: s.severity, evidence: s.evidence }).select('id').single()
    if (row) { fresh++; await openCase(biz, row.id as string, s).catch(() => {}) }
  }
  // A signal not seen this sweep has cleared by itself.
  const seen = new Set(found.map(s => `${s.kind}|${s.subject_key}`))
  const { data: open } = await c.from('trinity_signals').select('id,kind,subject_key').eq('business_id', biz).eq('status', 'open')
  for (const o of open ?? []) if (o.kind !== 'analyst' && o.kind !== 'health_sweep_stale' && !seen.has(`${o.kind}|${o.subject_key}`)) await c.from('trinity_signals').update({ status: 'resolved' }).eq('id', o.id)
  return fresh
}

// ── Learning loop: from what people decided ──────────────────────────────────────────────────────
export async function learn(biz: string) {
  const c = db()
  const { data } = await c.from('ai_pending_actions').select('agent_key,status,draft_body,final_body,decision_note,decided_at').eq('user_id', biz).not('decided_at', 'is', null).gte('decided_at', iso(-60)).neq('decision_note', 'Sent automatically')
  const by: Record<string, { ok: number; no: number; edited: number; notes: string[] }> = {}
  for (const r of data ?? []) {
    const a = (by[r.agent_key] ??= { ok: 0, no: 0, edited: 0, notes: [] })
    if (r.status === 'rejected') { a.no++; if (r.decision_note && !/expired|not approved in time/i.test(r.decision_note)) a.notes.push(r.decision_note.slice(0, 160)) }
    else { a.ok++; if (r.final_body && r.draft_body && r.final_body.trim() !== r.draft_body.trim()) a.edited++ }
  }
  let wrote = 0
  for (const [agent, a] of Object.entries(by)) {
    const n = a.ok + a.no
    const lessons: string[] = []
    if (n >= 5 && a.no / n >= 0.4) lessons.push(`${Math.round((a.no / n) * 100)}% of this skill's drafts were rejected in the last 60 days. Be more conservative and propose less.`)
    if (a.ok >= 5 && a.edited / a.ok >= 0.5) lessons.push(`Staff edited ${Math.round((a.edited / a.ok) * 100)}% of approved drafts before sending. Drafts need work on tone and detail.`)
    for (const note of [...new Set(a.notes)].slice(0, 3)) lessons.push(`Staff said when rejecting: "${note}"`)
    for (const lesson of lessons) { const { error } = await c.from('trinity_lessons').upsert({ business_id: biz, agent_key: agent, lesson, evidence: { approved: a.ok, rejected: a.no, edited: a.edited, window_days: 60 } }, { onConflict: 'business_id,agent_key,lesson', ignoreDuplicates: true }); if (!error) wrote++ }
  }
  return wrote
}

// Lessons a skill's prompt should carry. Call from any drafting prompt: `${await lessonsFor(biz, 'guest_reply')}`.
export async function lessonsFor(biz: string, agentKey: string): Promise<string> {
  const { data } = await db().from('trinity_lessons').select('lesson').eq('business_id', biz).eq('agent_key', agentKey).eq('active', true).order('created_at', { ascending: false }).limit(5)
  return data?.length ? `Lessons from this company's staff:\n${data.map(l => `- ${l.lesson}`).join('\n')}` : ''
}

// Recommendations only. A person changes the dial in Settings, AI Authority.
export async function recommendations(biz: string) {
  const c = db()
  const { data } = await c.from('ai_pending_actions').select('agent_key,status,decision_note').eq('user_id', biz).not('decided_at', 'is', null).gte('decided_at', iso(-60)).neq('decision_note', 'Sent automatically')
  const by: Record<string, { ok: number; no: number }> = {}
  for (const r of data ?? []) { const a = (by[r.agent_key] ??= { ok: 0, no: 0 }); r.status === 'rejected' ? a.no++ : a.ok++ }
  const { LOCKED_AGENTS } = await import('./ai-authority')
  const out: { agent: string; advice: string; why: string }[] = []
  for (const [agent, a] of Object.entries(by)) {
    if (LOCKED_AGENTS[agent]) continue
    const n = a.ok + a.no
    if (n >= 10 && a.no === 0) out.push({ agent, advice: 'Consider Automatic', why: `${a.ok} of ${a.ok} drafts approved in 60 days with none rejected.` })
    else if (n >= 5 && a.no / n >= 0.4) out.push({ agent, advice: 'Keep on approval', why: `${a.no} of ${n} drafts rejected in 60 days.` })
  }
  return out
}

// ── Entry points ─────────────────────────────────────────────────────────────────────────────────
async function businesses() {
  const { data } = await db().from('ai_agents').select('user_id').eq('enabled', true)
  return [...new Set((data ?? []).map((r: any) => r.user_id as string))]
}

const beat = (biz: string, errors: number) => db().from('trinity_settings').upsert({ business_id: biz, last_sweep_at: new Date().toISOString(), last_sweep_errors: errors }, { onConflict: 'business_id' })

export async function sweepBusiness(biz: string) {
  const s = await trinitySettings(biz)
  if (s.paused) { await beat(biz, 0); return { biz, paused: true, signals: 0, learned: 0 } }
  let found: Signal[] = []; const errors: string[] = []
  for (const [name, d] of Object.entries(DETECTORS)) { try { found = found.concat(await d(biz)) } catch (e: any) { errors.push(`${name}: ${e?.message ?? e}`) } }
  if (errors.length >= 2) found.push({ kind: 'health_detectors', subject_key: 'sweep', severity: 'act', title: `${errors.length} pattern checks failed in the last sweep`, detail: 'The Holy Trinity could not read some records. A table or column may have changed.', evidence: { errors: errors.slice(0, 5) }, agentKey: 'trinity' })
  const fresh = await recordSignals(biz, found)
  await verifyCases(biz).catch(() => {})
  await beat(biz, errors.length)
  const learned = await learn(biz).catch(() => 0)
  await import('./ghost-decisions').then(m => m.decideWaiting(biz)).catch(() => {})
  if (new Date().getUTCHours() === 7) await import('./cash').then(m => m.cashWatch(biz)).catch(() => {})
  if (new Date().getUTCDay() === 1 && new Date().getUTCHours() === 7) await analystRead(biz).catch(() => {})
  return { biz, paused: false, signals: found.length, fresh, learned, errors }
}

export async function runSweep() {
  const results = []
  for (const b of await businesses()) results.push(await sweepBusiness(b).catch(e => ({ biz: b, error: String(e?.message ?? e) })))
  return results
}

// Live event: runs the detectors that matter for the thing that just happened, without waiting for the hour.
export async function onEvent(biz: string, event: 'lead' | 'maintenance' | 'booking') {
  try {
    if ((await trinitySettings(biz)).paused) return
    const det = event === 'lead' ? [slowEnquiries] : event === 'maintenance' ? [repeatRepairs] : [cancellations, bookingGaps]
    let found: Signal[] = []
    for (const d of det) found = found.concat(await d(biz))
    for (const s of found) {
      const { data: prev } = await db().from('trinity_signals').select('id').eq('business_id', biz).eq('kind', s.kind).eq('subject_key', s.subject_key).maybeSingle()
      if (!prev) await recordSignals(biz, [s])
    }
  } catch { /* a live hook must never break the thing that triggered it */ }
}

// Plain-language state for Ask AI and Voice.
export async function trinitySummary(biz: string): Promise<string> {
  const c = db(); const st = await trinitySettings(biz)
  const [sig, cases, les] = await Promise.all([
    c.from('trinity_signals').select('title,severity,detail').eq('business_id', biz).eq('status', 'open').order('last_seen', { ascending: false }).limit(15),
    c.from('trinity_cases').select('title,status').eq('business_id', biz).neq('status', 'closed').limit(10),
    c.from('trinity_lessons').select('agent_key,lesson').eq('business_id', biz).eq('active', true).limit(8),
  ])
  const recs = await recommendations(biz).catch(() => [])
  const lines = [`The Holy Trinity is ${st.paused ? 'PAUSED (Pause All is on, nothing runs on its own)' : 'running around the clock (live events plus an hourly sweep)'}. Limits: ${st.autoDailyCap} automatic actions a day. Money, contracts, deposits and payouts always wait for a person.`]
  lines.push(sig.data?.length ? 'Patterns found:\n' + sig.data.map(x => `- [${x.severity}] ${x.title}. ${x.detail}`).join('\n') : 'No unusual patterns right now.')
  if (cases.data?.length) lines.push('Open cases:\n' + cases.data.map(x => `- ${x.title} (${x.status})`).join('\n'))
  const sc = await scorecard(biz).catch(() => null)
  if (sc) lines.push(`Performance, last 30 days: ${sc.drafts} drafts; approval rate ${sc.approval_rate ?? 'n/a'}%; rejection rate ${sc.rejection_rate ?? 'n/a'}%; completion rate ${sc.completion_rate ?? 'n/a'}%; false alert rate ${sc.false_alert_rate ?? 'n/a'}%; median hours to a decision ${sc.median_hours_to_decision ?? 'n/a'}; AI cost $${sc.cost_usd}.`)
  const gc = await import('./ghost-decisions').then(m => m.ghostCallsText(biz)).catch(() => ''); if (gc) lines.push(gc)
  if (les.data?.length) lines.push('Lessons learned:\n' + les.data.map(x => `- ${x.agent_key}: ${x.lesson}`).join('\n'))
  if (recs.length) lines.push('Advice on autonomy (a person changes it in Settings, AI Authority):\n' + recs.map(r => `- ${r.agent}: ${r.advice}. ${r.why}`).join('\n'))
  return lines.join('\n\n')
}

export async function setPaused(biz: string, paused: boolean, by: string) {
  const c = db()
  const { error } = await c.from('trinity_settings').upsert({ business_id: biz, paused, paused_by: paused ? by : null, paused_at: paused ? new Date().toISOString() : null, updated_at: new Date().toISOString() }, { onConflict: 'business_id' })
  if (error) return { ok: false as const, error: 'Could not save that.' }
  await c.from('ai_activity_log').insert({ user_id: biz, agent_key: 'trinity', action: paused ? 'Pause All switched on. Nothing runs on its own until resumed.' : 'Pause All switched off. The Holy Trinity is running again.', authorised_by: by })
  return { ok: true as const }
}

// Adds what this company's staff taught the skill (from approvals, rejections and edits) to a drafting prompt.
export async function withLessons(system: string, biz: string, agentKey: string): Promise<string> {
  try { const l = await lessonsFor(biz, agentKey); return l ? `${system}\n\n${l}\nFollow these lessons unless they conflict with the rules above.` : system } catch { return system }
}

// Weekly analyst: one bounded AI read over AGGREGATED counts only (no names, messages or amounts per person).
// Capped per day by the company's analyst limit; writes a single info signal. Never acts.
export async function analystRead(biz: string) {
  const c = db(); const st = await trinitySettings(biz)
  if (st.paused || st.analystDailyCap <= 0) return { skipped: 'paused or cap is 0' }
  const start = new Date(); start.setUTCHours(0, 0, 0, 0)
  const { count: usedToday } = await c.from('trinity_signals').select('id', { count: 'exact', head: true }).eq('business_id', biz).eq('kind', 'analyst').gte('first_seen', start.toISOString())
  if ((usedToday ?? 0) >= st.analystDailyCap) return { skipped: 'daily analyst cap reached' }
  const wk = day(-7) + 'T00:00:00Z'
  const [leads, deals, tasks, maint, approvals] = await Promise.all([
    c.from('crm_contacts').select('id', { count: 'exact', head: true }).eq('user_id', biz).gte('created_at', wk),
    c.from('crm_deals').select('id', { count: 'exact', head: true }).eq('user_id', biz).gte('created_at', wk),
    c.from('staff_tasks').select('id', { count: 'exact', head: true }).eq('user_id', biz).neq('status', 'Done'),
    c.from('estate_maintenance').select('id', { count: 'exact', head: true }).eq('user_id', biz).gte('created_at', wk),
    c.from('ai_pending_actions').select('status').eq('user_id', biz).gte('created_at', wk),
  ])
  const ap = approvals.data ?? []
  const facts = { new_contacts_7d: leads.count ?? 0, new_deals_7d: deals.count ?? 0, open_tasks: tasks.count ?? 0, new_repairs_7d: maint.count ?? 0, ai_drafts_7d: ap.length, ai_rejected_7d: ap.filter(a => a.status === 'rejected').length }
  const { callClaude } = await import('./claude')
  const r = await callClaude('You are an operations analyst for a property company. From these weekly counts, write ONE or TWO plain sentences on what stands out and what a manager should look at. Use only the numbers given. Do not invent causes or figures. No emojis.', JSON.stringify(facts), 150)
  if (!r.text) return { skipped: r.error ?? 'no answer' }
  await c.from('trinity_signals').insert({ business_id: biz, kind: 'analyst', subject_key: day(), title: 'Weekly read', detail: r.text.trim().slice(0, 500), severity: 'info', evidence: facts })
  return { ok: true }
}

// ── Closed loop: a case is not finished because a task was made, only when the work is done ─────────
// Task done and the pattern has cleared: close the case as verified. Task done but the pattern is still there,
// or the task is still open 3 days on: escalate once to the team's bell notifications.
export async function verifyCases(biz: string) {
  const c = db()
  const { data: cases } = await c.from('trinity_cases').select('id,title,signal_id,steps,created_at,task_title').eq('business_id', biz).eq('status', 'waiting').not('task_title', 'is', null).is('escalated_at', null)
  for (const k of cases ?? []) {
    const [{ data: task }, { data: sig }] = await Promise.all([
      c.from('staff_tasks').select('status').eq('user_id', biz).eq('title', k.task_title).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      k.signal_id ? c.from('trinity_signals').select('status').eq('id', k.signal_id).maybeSingle() : Promise.resolve({ data: null as any }),
    ])
    const done = String(task?.status ?? '').toLowerCase() === 'done'; const cleared = sig?.status === 'resolved' || sig?.status === 'dismissed'
    const ageDays = (Date.now() - new Date(k.created_at).getTime()) / 86400000
    const add = (step: string, note: string) => [...(k.steps ?? []), { at: new Date().toISOString(), step, note }]
    if (done && cleared) await c.from('trinity_cases').update({ status: 'closed', closed_at: new Date().toISOString(), outcome: 'Verified: task done and the pattern has cleared', steps: add('Verified', 'Task done and the pattern has cleared') }).eq('id', k.id)
    else if ((done && !cleared) || (!done && ageDays >= 3)) {
      const why = done ? 'The task is marked done but the pattern is still showing in your records.' : 'The task is still open after 3 days.'
      await c.from('notifications').insert({ user_id: biz, title: `The Holy Trinity: ${k.title}`.slice(0, 300), message: `${why} Open Staff Centre, The Holy Trinity, Command.`, type: 'ai', module: 'staffcentre', link: '/staff-centre/ai-command-centre/trinity', read: false })
      await c.from('trinity_cases').update({ escalated_at: new Date().toISOString(), steps: add('Escalated', why) }).eq('id', k.id)
    }
  }
}

// ── Health: runs from a SEPARATE hourly job, so it still notices if the sweep itself has stopped ────
export async function healthCheck() {
  const c = db(); const out: string[] = []
  const { data } = await c.from('trinity_settings').select('business_id,paused,last_sweep_at').eq('paused', false).not('last_sweep_at', 'is', null)
  for (const r of data ?? []) {
    const hrs = (Date.now() - new Date(r.last_sweep_at).getTime()) / 3600000
    if (hrs < 3) continue
    const key = r.business_id as string
    const { data: prev } = await c.from('trinity_signals').select('id,status').eq('business_id', key).eq('kind', 'health_sweep_stale').eq('subject_key', 'sweep').maybeSingle()
    if (prev?.status === 'open') continue
    const evidence = { last_sweep: r.last_sweep_at, hours_since: Math.round(hrs) }
    if (prev) await c.from('trinity_signals').update({ status: 'open', last_seen: new Date().toISOString(), evidence }).eq('id', prev.id)
    else await c.from('trinity_signals').insert({ business_id: key, kind: 'health_sweep_stale', subject_key: 'sweep', title: `The hourly sweep has not run for ${Math.round(hrs)} hours`, detail: 'The Holy Trinity is not checking your records. This is a platform fault, not something you did.', severity: 'act', evidence })
    await c.from('notifications').insert({ user_id: key, title: 'The Holy Trinity: hourly sweep has stopped', message: `No sweep for ${Math.round(hrs)} hours. Open Staff Centre, The Holy Trinity, Command.`, type: 'ai', module: 'staffcentre', link: '/staff-centre/ai-command-centre/trinity', read: false })
    out.push(key)
  }
  // Sweep is healthy again: clear the stale signal.
  const fresh = (data ?? []).filter(r => (Date.now() - new Date(r.last_sweep_at).getTime()) / 3600000 < 3).map(r => r.business_id)
  if (fresh.length) await c.from('trinity_signals').update({ status: 'resolved' }).eq('kind', 'health_sweep_stale').eq('status', 'open').in('business_id', fresh)
  return out
}

// ── Scorecard: how well it is actually performing, last 30 days ───────────────────────────────────
export async function scorecard(biz: string) {
  const c = db(); const since = iso(-30)
  const [acts, sigs, usage] = await Promise.all([
    c.from('ai_pending_actions').select('status,decision_note,created_at,decided_at').eq('user_id', biz).gte('created_at', since),
    c.from('trinity_signals').select('status,severity,first_seen').eq('business_id', biz).neq('kind', 'analyst').gte('first_seen', since),
    c.from('ai_usage_log').select('cost_usd').eq('business_id', biz).gte('created_at', since),
  ])
  const a = acts.data ?? []
  const byPerson = a.filter(x => x.decision_note !== 'Sent automatically' && x.decided_at && ['approved', 'executed', 'rejected', 'failed'].includes(x.status))
  const approved = byPerson.filter(x => x.status === 'approved' || x.status === 'executed').length
  const rejected = byPerson.filter(x => x.status === 'rejected').length
  const ran = a.filter(x => x.status === 'executed').length, failed = a.filter(x => x.status === 'failed').length
  const hrs = byPerson.map(x => (new Date(x.decided_at!).getTime() - new Date(x.created_at).getTime()) / 3600000).sort((p, q) => p - q)
  const s = sigs.data ?? []; const judged = s.filter(x => x.status !== 'open')
  const cost = (usage.data ?? []).reduce((t, r) => t + Number(r.cost_usd || 0), 0)
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null)
  return {
    window_days: 30,
    drafts: a.length,
    approval_rate: pct(approved, approved + rejected), rejection_rate: pct(rejected, approved + rejected),
    completion_rate: pct(ran, ran + failed), failed: failed,
    auto_sent: a.filter(x => x.decision_note === 'Sent automatically').length,
    median_hours_to_decision: hrs.length ? Math.round(hrs[Math.floor(hrs.length / 2)] * 10) / 10 : null,
    patterns_found: s.length, false_alert_rate: pct(s.filter(x => x.status === 'dismissed').length, judged.length),
    cost_usd: Math.round(cost * 100) / 100, cost_per_draft: a.length && cost ? Math.round((cost / a.length) * 1000) / 1000 : null,
    note: 'Detection is checked hourly and on live events by design. Cost counts only AI calls attributed to this company.',
  }
}
