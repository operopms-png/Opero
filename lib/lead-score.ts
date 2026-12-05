// Lead scoring and routing. Server-only. Scores every OPEN deal in the CRM board from 0 to 100 using what the board already
// holds: where the lead came from, how far along it is, how big it is, how recently anyone touched it and whether there are notes.
// The score is saved on crm_deals.lead_score; 70 and over is "hot". Nothing is sent: hot leads become a task for the team.
import { serviceClient as db } from '@/lib/admin-auth'

export const HOT_AT = 70
const WON = /won|signed|complete/i
const LOST = /lost|reject|declin|cancel/i
const SOURCE_POINTS: Record<string, number> = { referral: 22, phone: 20, whatsapp: 18, 'website chat': 16, website: 16, listings: 14, airbnb: 12, instagram: 12, facebook: 11, linkedin: 12, tiktok: 10, youtube: 10, email: 10, internal: 8, other: 6 }

export type Scored = { id: string; name: string; stage: string | null; lead_source: string | null; value: number | null; score: number; reasons: string[] }

export function scoreOne(d: { name?: string; stage?: string | null; lead_source?: string | null; value?: any; notes?: string | null; updated_at?: string | null; created_at?: string | null }): { score: number; reasons: string[] } {
  const reasons: string[] = []
  let s = 0
  const src = String(d.lead_source ?? 'other').toLowerCase()
  const sp = SOURCE_POINTS[src] ?? 6
  s += sp; if (sp >= 16) reasons.push(`came from ${src}`)
  const st = String(d.stage ?? '').toLowerCase()
  const stagePts = /negotiat|offer|contract|proposal|agree/.test(st) ? 30 : /view|meeting|call|qualified|survey/.test(st) ? 24 : /contact/.test(st) ? 14 : /enquir|lead|new/.test(st) ? 8 : 4
  s += stagePts; if (stagePts >= 24) reasons.push(`stage is ${d.stage}`)
  const v = Number(d.value || 0)
  const vp = v >= 100000 ? 15 : v >= 20000 ? 11 : v >= 5000 ? 7 : v > 0 ? 3 : 0
  s += vp; if (vp >= 11) reasons.push('high value')
  const ref = d.updated_at || d.created_at
  const age = ref ? (Date.now() - new Date(ref).getTime()) / 86400000 : 99
  const rp = age <= 2 ? 25 : age <= 7 ? 16 : age <= 14 ? 8 : age <= 30 ? 0 : -10
  s += rp; if (rp >= 16) reasons.push('recent activity'); if (rp < 0) reasons.push('gone quiet')
  if ((d.notes ?? '').trim().length > 20) { s += 5; reasons.push('has notes') }
  return { score: Math.max(0, Math.min(100, Math.round(s))), reasons }
}

// Scores every open deal for one company, saves the scores, and returns them (hot ones listed separately, best first).
export async function scoreDeals(biz: string): Promise<{ all: Scored[]; hot: Scored[] }> {
  const { data } = await db.from('crm_deals').select('id,name,stage,value,lead_source,lead_score,notes,created_at,updated_at').eq('user_id', biz).limit(2000)
  const open = (data ?? []).filter((d: any) => !WON.test(String(d.stage ?? '')) && !LOST.test(String(d.stage ?? '')))
  const all: Scored[] = []
  for (const d of open as any[]) {
    const r = scoreOne(d)
    all.push({ id: d.id, name: d.name || 'Unnamed lead', stage: d.stage, lead_source: d.lead_source, value: d.value, ...r })
    if (d.lead_score !== r.score) await db.from('crm_deals').update({ lead_score: r.score }).eq('id', d.id).eq('user_id', biz)
  }
  all.sort((a, b) => b.score - a.score)
  return { all, hot: all.filter(x => x.score >= HOT_AT) }
}

// For Ask AI and Voice: a short read-out of the hottest open leads.
export async function leadSummary(biz: string): Promise<string> {
  const { all, hot } = await scoreDeals(biz)
  if (!all.length) return ''
  const top = (hot.length ? hot : all).slice(0, 8)
  return `## Lead scores (CRM board, 0 to 100, ${HOT_AT}+ is hot; scored from source, stage, value, recent activity and notes)\n${all.length} open leads, ${hot.length} hot.\n` + top.map(x => `- ${x.name}: ${x.score}${x.score >= HOT_AT ? ' (hot)' : ''}, ${x.lead_source ?? 'other'}, stage ${x.stage || 'new'}${x.reasons.length ? ' (' + x.reasons.slice(0, 3).join(', ') + ')' : ''}`).join('\n')
}
