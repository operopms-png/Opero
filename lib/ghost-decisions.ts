// The Holy Ghost is the owner in AI form. For each draft waiting in Approvals it decides what the owner would decide and says why, so the owner
// only taps (server only). It never sends anything: it writes a recommendation (ghost_call, ghost_reason) on the waiting row, and a person still
// approves or rejects. The call comes from the owner's own past decisions on that kind of draft; with none to go on it says it is unsure.
// Locked items (money, contracts, deposits, payouts) are recommended like any other but only a person can send them, as before.
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaude } from '@/lib/claude'
import { trinitySettings } from '@/lib/ai-authority'

type Call = 'approve' | 'reject' | 'unsure'
const AUTO = 'Sent automatically'
const NEEDS_EYES = new Set(['rate_change', 'lease_update', 'import_records'])
const MAX_AI_PER_RUN = 8

// Items a bulk tap may act on: never rate changes, lease updates or imports (they need checking by eye), never an "unsure".
export const bulkSafe = (r: { action_type?: string; ghost_call?: string | null }) => !NEEDS_EYES.has(String(r.action_type)) && (r.ghost_call === 'approve' || r.ghost_call === 'reject')

const parse = (t: string): { call: Call; reason: string } | null => {
  const m = t.match(/\{[\s\S]*\}/); if (!m) return null
  try { const j = JSON.parse(m[0]); const call = ['approve', 'reject', 'unsure'].includes(j.call) ? j.call as Call : null; return call ? { call, reason: String(j.reason ?? '').slice(0, 240) } : null } catch { return null }
}

export async function decideWaiting(biz: string): Promise<{ decided: number; ai: number; skipped?: string }> {
  if ((await trinitySettings(biz)).paused) return { decided: 0, ai: 0, skipped: 'paused' }
  const since = new Date(Date.now() - 120 * 86400000).toISOString()
  const [wait, hist] = await Promise.all([
    db.from('ai_pending_actions').select('id,agent_key,action_type,title,draft_body').eq('user_id', biz).eq('status', 'pending').is('ghost_call', null).order('created_at', { ascending: false }).limit(30),
    db.from('ai_pending_actions').select('agent_key,action_type,title,status,decision_note,final_body,draft_body').eq('user_id', biz).in('status', ['approved', 'executed', 'rejected', 'failed']).gte('created_at', since).order('created_at', { ascending: false }).limit(600),
  ])
  const human = ((hist.data ?? []) as any[]).filter(r => r.decision_note !== AUTO) // the owner's own decisions, not the ones sent automatically
  const byKey = new Map<string, any[]>()
  for (const r of human) { const k = `${r.agent_key}|${r.action_type}`; (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(r) }
  let decided = 0, ai = 0
  for (const w of (wait.data ?? []) as any[]) {
    const past = byKey.get(`${w.agent_key}|${w.action_type}`) ?? []
    const ok = past.filter(r => r.status !== 'rejected').length, no = past.filter(r => r.status === 'rejected').length, n = ok + no
    let out: { call: Call; reason: string }
    if (n >= 5 && ok / n >= 0.9) out = { call: 'approve', reason: `You approved ${ok} of your last ${n} like this.` }
    else if (n >= 5 && no / n >= 0.9) out = { call: 'reject', reason: `You rejected ${no} of your last ${n} like this.` }
    else if (n === 0) out = { call: 'unsure', reason: 'No past decisions on this kind of draft yet, so this one is yours to call.' }
    else if (ai >= MAX_AI_PER_RUN) continue
    else {
      ai++
      const examples = past.slice(0, 6).map(r => `- ${r.status === 'rejected' ? 'REJECTED' : 'APPROVED'}: ${String(r.title).slice(0, 90)}${r.decision_note ? ` (note: ${String(r.decision_note).slice(0, 100)})` : ''}`).join('\n')
      const sys = `You are the owner of a property business, deciding on a draft your AI team wrote. Decide the way the owner would, using only their past decisions on this kind of draft. Return only JSON: {"call":"approve"|"reject"|"unsure","reason":"one short sentence the owner can read"}. Use "unsure" when the past decisions do not clearly point one way. Never invent facts about the draft.`
      const r = await callClaude(sys, `Past decisions on this kind of draft (${ok} approved, ${no} rejected):\n${examples}\n\nThe draft waiting now:\nTitle: ${String(w.title).slice(0, 160)}\n${String(w.draft_body ?? '').slice(0, 800)}`, 300)
      out = (r.text && parse(r.text)) || { call: 'unsure', reason: 'Could not decide this one.' }
    }
    const { error } = await db.from('ai_pending_actions').update({ ghost_call: out.call, ghost_reason: out.reason, ghost_at: new Date().toISOString() }).eq('id', w.id).eq('user_id', biz).eq('status', 'pending')
    if (!error) decided++
  }
  return { decided, ai }
}

// How often the owner did what the Holy Ghost recommended, last 30 days. "Unsure" calls are left out.
export async function ghostAgreement(biz: string): Promise<{ decided: number; agreed: number; pct: number | null }> {
  const since = new Date(Date.now() - 30 * 86400000).toISOString()
  const { data } = await db.from('ai_pending_actions').select('ghost_call,status,decision_note').eq('user_id', biz).in('ghost_call', ['approve', 'reject']).in('status', ['approved', 'executed', 'rejected']).gte('ghost_at', since).limit(1000)
  const rows = ((data ?? []) as any[]).filter(r => r.decision_note !== AUTO)
  const agreed = rows.filter(r => (r.ghost_call === 'approve') === (r.status !== 'rejected')).length
  return { decided: rows.length, agreed, pct: rows.length ? Math.round((agreed / rows.length) * 100) : null }
}

export async function ghostCallsText(biz: string): Promise<string> {
  const { data } = await db.from('ai_pending_actions').select('title,agent_key,ghost_call,ghost_reason').eq('user_id', biz).eq('status', 'pending').not('ghost_call', 'is', null).order('created_at', { ascending: false }).limit(15)
  const ag = await ghostAgreement(biz).catch(() => null)
  const lines = ((data ?? []) as any[]).map(r => `- [${r.ghost_call}] ${r.title}: ${r.ghost_reason}`)
  if (!lines.length && !ag?.decided) return ''
  return `The Holy Ghost decides on waiting drafts the way the owner would (a person still taps to send).${ag?.pct != null ? ` It matched the owner's own decision ${ag.pct}% of the time over ${ag.decided} decisions in the last 30 days.` : ''}${lines.length ? '\nIts calls on drafts waiting now:\n' + lines.join('\n') : ''}`
}
