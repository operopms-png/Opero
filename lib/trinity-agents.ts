// The Holy Trinity as three commanders over the existing workers (server only).
//   The Father  = strategy: reads the whole business, ranks priorities, turns an instruction into work (the Chief of Staff, plus the planning workers).
//   The Son     = operations: runs the divisions, the doing workers (replies, chasers, reminders, writers, schedulers).
//   The Holy Ghost = autonomy: the watchers, the pattern engine and the voice.
// The workers keep running exactly as before. This only groups them under a commander, reports each commander's work from the same records
// (ai_activity_log, ai_pending_actions, trinity_signals, trinity_cases) and gives each one a command. Money, contracts, deposits and payouts stay locked (lib/ai-authority).
import { serviceClient as db } from '@/lib/admin-auth'
import { WORKFLOWS } from '@/lib/ai-workflows'
import { LOCKED_LIST } from '@/lib/ai-authority'

import { commanderOf, COMMANDERS, type Commander } from '@/lib/trinity-commanders'
export { commanderOf, COMMANDERS }
export type { Commander }

export type RosterEntry = {
  key: Commander; name: string; role: string; remit: string
  workersTotal: number; workersOn: number; workers: string[]
  actions30: number; done30: number; waiting: number
  last: { text: string; at: string } | null
  patterns?: number; cases?: number; agreement?: number | null; agreementOf?: number
}

const text = (a: any) => String(a?.action ?? '').slice(0, 160)

export async function commanderRoster(biz: string): Promise<{ entries: RosterEntry[]; locked: string[] }> {
  const c = db; const since = new Date(Date.now() - 30 * 86400000).toISOString()
  const [en, log, wait, done, sig, cs] = await Promise.all([
    c.from('ai_agents').select('agent_key').eq('user_id', biz).eq('enabled', true),
    c.from('ai_activity_log').select('agent_key,action,created_at').eq('user_id', biz).gte('created_at', since).order('created_at', { ascending: false }).limit(1000),
    c.from('ai_pending_actions').select('agent_key').eq('user_id', biz).in('status', ['pending', 'failed']).limit(500),
    c.from('ai_pending_actions').select('agent_key').eq('user_id', biz).eq('status', 'executed').gte('created_at', since).limit(2000),
    c.from('trinity_signals').select('id', { count: 'exact', head: true }).eq('business_id', biz).eq('status', 'open'),
    c.from('trinity_cases').select('id', { count: 'exact', head: true }).eq('business_id', biz).neq('status', 'closed'),
  ])
  const on = new Set((en.data ?? []).map((r: any) => r.agent_key))
  const base = (k: Commander): RosterEntry => ({ key: k, ...COMMANDERS[k], workersTotal: 0, workersOn: 0, workers: [], actions30: 0, done30: 0, waiting: 0, last: null })
  const m: Record<Commander, RosterEntry> = { father: base('father'), son: base('son'), ghost: base('ghost') }
  for (const w of WORKFLOWS) { const e = m[commanderOf(w.agent)]; e.workersTotal++; if (on.has(w.agent)) e.workersOn++; e.workers.push(w.label) }
  for (const r of (log.data ?? []) as any[]) { const e = m[commanderOf(r.agent_key)]; e.actions30++; if (!e.last) e.last = { text: text(r), at: r.created_at } }
  for (const r of (wait.data ?? []) as any[]) m[commanderOf(r.agent_key)].waiting++
  for (const r of (done.data ?? []) as any[]) m[commanderOf(r.agent_key)].done30++
  m.ghost.patterns = sig.count ?? 0; m.ghost.cases = cs.count ?? 0
  const ag = await import('@/lib/ghost-decisions').then(x => x.ghostAgreement(biz)).catch(() => null); m.ghost.agreement = ag?.pct ?? null; m.ghost.agreementOf = ag?.decided ?? 0
  return { entries: [m.father, m.son, m.ghost], locked: LOCKED_LIST }
}

export async function rosterText(biz: string): Promise<string> {
  const { entries } = await commanderRoster(biz)
  return entries.map(e => `- ${e.name} (${e.role}): ${e.remit} Commands ${e.workersOn} of ${e.workersTotal} workers switched on. Last 30 days: ${e.actions30} actions logged, ${e.done30} approved and done, ${e.waiting} waiting for a person${e.key === 'ghost' ? `; ${e.patterns} open patterns, ${e.cases} open cases` : ''}.${e.last ? ` Latest: ${e.last.text}.` : ''}`).join('\n')
}

const log = (biz: string, key: string, action: string, by: string) => db.from('ai_activity_log').insert({ user_id: biz, agent_key: key, action, authorised_by: by })

// The Father takes an instruction in plain English and turns it into tasks (and email drafts only to addresses typed in it, which wait in Approvals).
export async function fatherInstruct(biz: string, instruction: string, by: string) {
  const { followInstruction } = await import('@/lib/ai-chief')
  const r = await followInstruction(biz, instruction)
  if (!('error' in r)) await log(biz, 'chief', `The Father took an instruction: ${r.tasks} task(s), ${r.drafts} draft(s) for approval`, by)
  return r
}

// The Son runs the divisions now (the same background run as the daily one). Everything still goes through the authority rules.
export async function sonRunDivisions(biz: string, by: string) {
  const { startBackgroundRun } = await import('@/lib/ai-run')
  const r = await startBackgroundRun({ force: true, businessId: biz })
  if (r.ok) await log(biz, 'son', 'The Son started a run of the divisions now', by)
  return r
}

// The Holy Ghost reads the patterns now instead of waiting for the hourly sweep.
export async function ghostReadNow(biz: string, by: string) {
  const { sweepBusiness } = await import('@/lib/trinity')
  const r = await sweepBusiness(biz)
  await log(biz, 'trinity', 'The Holy Ghost read the patterns now', by)
  return r
}
