// What happens by itself around a saved deal's stages (Deal Analyser → Saved Deals). Server-only.
//  1. onStageChange: a staff task for the new stage, plus an email draft in AI Approvals to the lawyer (Legal review) or the planning consultant (Planning check)
//     when their email is on the deal. Nothing is sent until a person approves it.
//  2. dealWatch (daily, Lead scoring / Deal screening agent): rejects deals at Numbers check that return under the minimum, and lists deals stuck in a stage.
import { serviceClient as db } from '@/lib/admin-auth'
import { aiTask, companyName } from './ai-proposal-utils'
import { queueAiAction } from './ai-approvals'
import { STAGE_TASK, MIN_ROI, TRACKS, trackOf, stageOf } from './deal-stages'
import { symOf } from './currency'

const STUCK_DAYS = 7
const label = (d: any) => String(d.address || 'Deal').split(',')[0]

function emailFor(stage: string, d: any, who: string): { to: string; subject: string; body: string } | null {
  const data = d.data ?? {}
  const addr = d.address || 'the property'
  const price = data.price ? ` Price: ${symOf(data)}${Number(data.price).toLocaleString()}.` : ''
  if (stage === 'Legal review' && data.lawyerEmail) return { to: data.lawyerEmail, subject: `Legal review: ${addr}`, body: `Hello,\n\nWe are looking at ${addr} (${TRACKS[trackOf({ ...data, ...d, track: d.track })].label.toLowerCase()}).${price}\n\nPlease review all the legal documents and send us a report listing every risk you find, and anything we could negotiate on. Please also tell us how long it will take.\n\nThank you,\n${who}` }
  if (stage === 'Planning check' && data.plannerEmail) return { to: data.plannerEmail, subject: `Planning check: ${addr}`, body: `Hello,\n\nWe are looking at ${addr}.${price}\n\nCould you tell us whether permitted development (PD) is possible here, and the likely chances of getting planning permission beyond that, including any risks? Please also tell us how long it will take.\n\nThank you,\n${who}` }
  return null
}

export async function onStageChange(biz: string, dealId: string, stage: string): Promise<{ task: boolean; email: boolean }> {
  const { data: d } = await db.from('investment_deals').select('id,address,strategy,track,data').eq('id', dealId).eq('user_id', biz).maybeSingle()
  if (!d) return { task: false, email: false }
  const t = STAGE_TASK[stage]
  const task = t ? await aiTask(biz, `${t.title}: ${label(d)}`, t.notes, t.days) : false
  let email = false
  const who = await companyName(biz)
  const e = emailFor(stage, d, who)
  if (e) {
    const r: any = await queueAiAction({ userId: biz, agentKey: 'deal_screening', actionType: 'email_out', title: e.subject, propertyName: label(d), draftBody: e.body, payload: { to: e.to, subject: e.subject, deal_stage: `${dealId}:${stage}` }, reason: `The deal moved to ${stage}`, dedupe: { key: 'deal_stage', value: `${dealId}:${stage}` } })
    email = !!r && !r.skipped && !r.error
  }
  return { task, email }
}

export async function dealWatch(_db: unknown, biz: string): Promise<{ title: string; lines: string[]; dueInDays?: number } | null> {
  const { data } = await db.from('investment_deals').select('id,address,strategy,stage,track,data,stage_updated_at').eq('user_id', biz).limit(500)
  const lines: string[] = []
  let rejected = 0, stuck = 0
  for (const d of (data ?? []) as any[]) {
    const tr = trackOf({ ...(d.data ?? {}), strategy: d.strategy, track: d.track })
    const st = stageOf(tr, d.stage)
    if (st === 'Completed' || st === 'Rejected') continue
    const roi = Number(d.data?.roi)
    if (tr !== 'sell' && st === 'Numbers check' && d.stage === 'Numbers check' && Number.isFinite(roi) && d.data?.roi !== '' && d.data?.roi != null && roi < MIN_ROI) {
      await db.from('investment_deals').update({ stage: 'Rejected', stage_updated_at: new Date().toISOString(), data: { ...(d.data ?? {}), autoRejected: `Return ${roi.toFixed(1)}% is below the ${MIN_ROI}% minimum` } }).eq('id', d.id)
      lines.push(`Rejected automatically: ${label(d)} (return ${roi.toFixed(1)}%, minimum ${MIN_ROI}%). Change the stage back if you disagree.`); rejected++; continue
    }
    const days = Math.floor((Date.now() - new Date(d.stage_updated_at || 0).getTime()) / 86400000)
    if (days >= STUCK_DAYS) { lines.push(`Stuck ${days} days at ${st}: ${label(d)}. ${STAGE_TASK[st]?.notes ?? 'Move it on or reject it.'}`); stuck++ }
  }
  if (!lines.length) return null
  return { title: `Deals: ${rejected ? `${rejected} rejected under ${MIN_ROI}%` : ''}${rejected && stuck ? ', ' : ''}${stuck ? `${stuck} stuck` : ''}`, lines: lines.slice(0, 12), dueInDays: 1 }
}
