// Lead routing, social comment replies, social "interrupt" alerts and the weekly learning loop. Server-only.
// Everything here reads the same tables the portal already shows (crm_deals, client_properties, marketing_socials,
// social_inbox, social_post_metrics) and writes only tasks, drafts waiting in AI Approvals, and ai_learnings.
// Nothing goes out publicly without a person approving it in AI Approvals.
import { callClaude } from './claude'
import { queueAiAction } from './ai-approvals'
import { svc, freshCounts, enabledBusinesses, companyName, dayStr, aiTaskBy } from './ai-proposal-utils'
import { styleInstructions } from './ai-style'
import { scoreDeals } from './lead-score'
import { syncComments, syncMetrics, listAccounts } from './social'
import { sourceLabel } from './lead-source'

type Db = ReturnType<typeof svc>
type Found = { title: string; lines: string[]; dueInDays?: number } | null

const WON = /won|signed|complete/i
const LOST = /lost|reject|declin|cancel/i

// ---- watcher: score every open deal each morning and hand the hot ones to the team (same task list as other watchers) ----
export async function findHotLeads(_db: Db, biz: string): Promise<Found> {
  const r = await scoreDeals(biz)
  if (!r.hot.length) return null
  return {
    title: `${r.hot.length} hot lead${r.hot.length === 1 ? '' : 's'}: call these first`,
    lines: r.hot.slice(0, 10).map(d => `${d.name} (score ${d.score}, ${sourceLabel(d.lead_source)}, stage ${d.stage ?? 'new'}): ${d.reasons.slice(0, 3).join(', ')}`),
    dueInDays: 0,
  }
}

// ---- watcher: negative comment spike ----
export async function findNegativeSpike(db: Db, biz: string): Promise<Found> {
  const accs = await listAccounts(biz)
  if (!accs.length) return null
  await syncComments(biz).catch(() => {})
  const since = new Date(Date.now() - 86400000).toISOString()
  const { data } = await db.from('social_inbox').select('platform,author,body,post_external_id').eq('business_id', biz).eq('sentiment', 'negative').gte('created_at', since).neq('status', 'ignored').limit(30)
  const rows = data ?? []
  const byPost = new Map<string, number>()
  for (const r of rows) byPost.set(`${r.platform}:${r.post_external_id}`, (byPost.get(`${r.platform}:${r.post_external_id}`) ?? 0) + 1)
  const spike = [...byPost.values()].some(n => n >= 3) || rows.length >= 4
  if (!spike && !rows.length) return null
  return {
    title: spike ? `Negative comments are building: ${rows.length} in the last day` : `${rows.length} negative comment${rows.length === 1 ? '' : 's'} to look at`,
    lines: [...rows.slice(0, 8).map((r: any) => `${r.platform}, ${r.author || 'someone'}: "${String(r.body).slice(0, 140)}"`), 'Draft replies are waiting in AI Approvals. Nothing is posted until you approve it.'],
    dueInDays: spike ? 0 : 1,
  }
}

// ---- watcher: a post blew up, or posts get clicks but no deals ----
export async function findPostSignals(db: Db, biz: string): Promise<Found> {
  const accs = await listAccounts(biz)
  if (!accs.length) return null
  await syncMetrics(biz).catch(() => {})
  const { data: m } = await db.from('social_post_metrics').select('platform,external_post_id,reach,prev_reach,likes,comments,shares,clicks,social_id').eq('business_id', biz).gte('fetched_at', new Date(Date.now() - 2 * 86400000).toISOString()).limit(60)
  const rows = m ?? []
  if (!rows.length) return null
  const caps = new Map<string, string>()
  const ids = rows.map((r: any) => r.social_id).filter(Boolean)
  if (ids.length) { const { data: p } = await db.from('marketing_socials').select('id,caption').in('id', ids); for (const x of p ?? []) caps.set(x.id, String(x.caption).slice(0, 60)) }
  const avg = rows.reduce((s: number, r: any) => s + (r.reach || 0), 0) / rows.length
  const lines: string[] = []
  for (const r of rows as any[]) {
    const name = caps.get(r.social_id) ?? r.external_post_id
    const grew = r.prev_reach > 0 ? r.reach >= r.prev_reach * 2 : r.reach >= Math.max(500, avg * 3)
    if (r.reach >= 200 && grew) lines.push(`Post is taking off on ${r.platform}: "${name}" reached ${r.reach} (${r.likes} likes, ${r.comments} comments, ${r.shares} shares). Reply to comments now and consider boosting it.`)
  }
  // Clicks but no deals: link clicks this week against deals that arrived from the same channel in the same week.
  const clicks: Record<string, number> = {}
  for (const r of rows as any[]) if (r.clicks > 0) clicks[r.platform] = (clicks[r.platform] ?? 0) + r.clicks
  for (const [platform, n] of Object.entries(clicks)) {
    if (n < 20) continue
    const { count } = await db.from('crm_deals').select('id', { count: 'exact', head: true }).eq('user_id', biz).eq('lead_source', platform).gte('created_at', dayStr(-7))
    if (!count) lines.push(`${platform} posts got ${n} link clicks in the last week but no new leads came in from ${sourceLabel(platform)}. Check the link goes somewhere that asks for their details.`)
  }
  return lines.length ? { title: 'Social media: something to act on', lines, dueInDays: 0 } : null
}

// ---- agent: draft replies to new comments (they wait in AI Approvals; never posted unseen) ----
export async function proposeSocialReplies() {
  const db = svc(); const result = freshCounts()
  const businesses = await enabledBusinesses('social_inbox_watch'); result.businesses = businesses.length
  for (const biz of businesses) {
    try {
      if (!(await listAccounts(biz)).length) { result.skipped++; continue }
      const { data } = await db.from('social_inbox').select('id,platform,external_id,author,body,sentiment').eq('business_id', biz).eq('status', 'new').order('created_at', { ascending: false }).limit(5)
      if (!data?.length) { result.skipped++; continue }
      const sign = await companyName(biz)
      const style = await styleInstructions(biz, 'social_inbox_watch')
      for (const c of data as any[]) {
        const system = `You reply to a public comment on a property company's social media post. Warm, brief (under 40 words), specific, no emojis, no promises about price or availability, never argue. For a complaint, acknowledge it and invite them to message or call. Sign as "${sign}" only if it reads naturally.${style}`
        const { text, error } = await callClaude(system, `Comment from ${c.author || 'someone'} on ${c.platform}: ${String(c.body).slice(0, 600)}`, 160)
        if (error || !text) { result.errors.push(`social reply: ${error ?? 'no text'}`); continue }
        const q = await queueAiAction({
          userId: biz, agentKey: 'social_inbox_watch', actionType: 'social_reply',
          title: `Reply to ${c.author || 'a comment'} on ${c.platform}`, draftBody: text.trim(),
          payload: { platform: c.platform, comment_id: c.external_id, inbox_id: c.id },
          context: { summary: `${c.sentiment} comment: "${String(c.body).slice(0, 160)}"` },
          dedupe: { key: 'comment_id', value: c.external_id },
        })
        if ('queued' in q) { result.queued++; await db.from('social_inbox').update({ status: 'drafted', reply_draft: text.trim() }).eq('id', c.id) } else result.skipped++
      }
    } catch (e) { result.errors.push(`social_inbox_watch ${biz}: ${e instanceof Error ? e.message : String(e)}`) }
  }
  return result
}

// ---- the learning loop ----
export type Learning = { week_start: string; summary: string; data: any }

export async function closedLoopFacts(db: Db, biz: string) {
  const since = dayStr(-30)
  const { data: deals } = await db.from('crm_deals').select('id,name,stage,value,lead_source,lead_score,created_at,updated_at').eq('user_id', biz).gte('created_at', dayStr(-90)).limit(2000)
  const all = (deals ?? []) as any[]
  // A signed Client Property tied to a deal counts as that deal won, once (never as a second record).
  const { data: signed } = await db.from('client_properties').select('crm_deal_id,signed_at').eq('business_id', biz).eq('stage', 'signed').not('crm_deal_id', 'is', null).gte('signed_at', since)
  const wonIds = new Set<string>([...all.filter(d => WON.test(String(d.stage ?? '')) && String(d.updated_at ?? '') >= since).map(d => d.id), ...(signed ?? []).map((s: any) => s.crm_deal_id)])
  const recent = all.filter(d => d.created_at >= since)
  const bySource: Record<string, { leads: number; won: number; lost: number; avgScoreWon: number; days: number[] }> = {}
  for (const d of all) {
    const src = d.lead_source || 'other'
    const b = (bySource[src] ??= { leads: 0, won: 0, lost: 0, avgScoreWon: 0, days: [] })
    if (d.created_at >= since) b.leads++
    if (wonIds.has(d.id)) { b.won++; b.avgScoreWon += d.lead_score ?? 0; b.days.push(Math.max(0, Math.round((new Date(d.updated_at).getTime() - new Date(d.created_at).getTime()) / 86400000))) }
    else if (LOST.test(String(d.stage ?? '')) && String(d.updated_at ?? '') >= since) b.lost++
  }
  const sources = Object.entries(bySource).map(([source, b]) => ({ source: sourceLabel(source), leads: b.leads, won: b.won, lost: b.lost, avgScoreOfWon: b.won ? Math.round(b.avgScoreWon / b.won) : null, avgDaysToClose: b.days.length ? Math.round(b.days.reduce((a, c) => a + c, 0) / b.days.length) : null })).filter(s => s.leads || s.won || s.lost).sort((a, b) => b.won - a.won || b.leads - a.leads)
  return { leads30: recent.length, won30: wonIds.size, sources }
}

// Mondays: what closed in the last 30 days, from which channel, how fast and at what score. Saved to ai_learnings,
// fed into the next drafts by lib/ai-style.ts, and left as one task for the owner.
export async function proposeClosedLoop() {
  const db = svc(); const result = freshCounts()
  const businesses = await enabledBusinesses('closed_loop'); result.businesses = businesses.length
  const weekStart = dayStr(-((new Date().getUTCDay() + 6) % 7))
  for (const biz of businesses) {
    try {
      const f = await closedLoopFacts(db, biz)
      if (!f.leads30 && !f.won30) { result.skipped++; continue }
      const sign = await companyName(biz)
      const system = `You review a small property business's last 30 days of sales for its owner. Use ONLY the numbers given; never invent figures. Plain text, no emojis, under 140 words: what closed, which channels produce real business (not just volume), what is slow, and 2 or 3 specific things to do more or less of next week. Where there are fewer than 3 closed deals say the sample is small. Sign off with "${sign}".`
      const { text, error } = await callClaude(system, JSON.stringify(f), 420)
      if (error || !text) { result.errors.push(`closed_loop ${biz}: ${error ?? 'no text'}`); continue }
      const { error: e2 } = await db.from('ai_learnings').upsert({ business_id: biz, week_start: weekStart, kind: 'closed_loop', summary: text.trim().slice(0, 1800), data: f }, { onConflict: 'business_id,week_start,kind' })
      if (e2) { result.errors.push(`closed_loop ${biz}: ${e2.message}`); continue }
      await aiTaskBy('closed_loop', biz, 'Weekly: what closed and why', text.trim().slice(0, 480), 2)
      result.queued++
    } catch (e) { result.errors.push(`closed_loop ${biz}: ${e instanceof Error ? e.message : String(e)}`) }
  }
  return result
}

// For Ask AI and Voice: accounts connected, comments waiting and the latest weekly learning. Empty when nothing is connected.
export async function socialSummary(biz: string): Promise<string> {
  const db = svc()
  const accs = await listAccounts(biz)
  if (!accs.length) return ''
  const [{ count: neg }, { count: fresh }, { data: learn }] = await Promise.all([
    db.from('social_inbox').select('id', { count: 'exact', head: true }).eq('business_id', biz).eq('sentiment', 'negative').neq('status', 'ignored').gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    db.from('social_inbox').select('id', { count: 'exact', head: true }).eq('business_id', biz).eq('status', 'new'),
    db.from('ai_learnings').select('summary,week_start').eq('business_id', biz).eq('kind', 'closed_loop').order('week_start', { ascending: false }).limit(1),
  ])
  return `## Social accounts (Marketing, Social accounts)\nConnected: ${accs.map(a => a.platform).join(', ')}. ${fresh ?? 0} new comments waiting, ${neg ?? 0} negative this week. Posts and replies wait in AI Approvals until a person approves them.` +
    (learn?.[0] ? `\nLatest weekly learning (week of ${learn[0].week_start}): ${String(learn[0].summary).slice(0, 700)}` : '')
}

// Queues one social post for approval (used by Ask AI and Voice). It never publishes by itself.
export async function queueSocialPost(biz: string, i: { platform?: string; text: string; image_url?: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const text = String(i.text || '').trim()
  if (!text) return { ok: false, error: 'There is no caption to post.' }
  const platform = ['Facebook', 'Instagram', 'LinkedIn'].find(p => p.toLowerCase() === String(i.platform || '').toLowerCase()) || 'Instagram'
  const q = await queueAiAction({ userId: biz, agentKey: 'marketing_posts', actionType: 'social_post', title: `${platform} post`, draftBody: text.slice(0, 2000), payload: { platform, module: 'estate', image_url: i.image_url || null }, context: { summary: 'Asked for by staff' } })
  return 'queued' in q ? { ok: true, summary: `${platform} post queued for approval` } : { ok: false, error: 'That post is already waiting for approval.' }
}
