import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { trinitySettings } from '@/lib/ai-authority'
import { recommendations, scorecard, sweepBusiness } from '@/lib/trinity'

// Staff Centre -> The Holy Trinity -> Command.
//   GET                                   -> Pause All state, caps, today's automatic count, signals, cases, lessons, recommendations
//   POST { action: 'pause', paused }      -> admin: Pause All on/off
//   POST { action: 'caps', auto, analyst }-> admin: daily caps
//   POST { action: 'dismiss_signal'|'dismiss_lesson'|'close_case', id }
//   POST { action: 'sweep' }              -> admin: read the patterns now instead of waiting for the hour
export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const biz = c.businessId
  const start = new Date(); start.setUTCHours(0, 0, 0, 0)
  const [s, set, sig, cases, les, auto, recs, score] = await Promise.all([
    trinitySettings(biz),
    db.from('trinity_settings').select('paused_by,paused_at').eq('business_id', biz).maybeSingle(),
    db.from('trinity_signals').select('id,kind,title,detail,severity,evidence,first_seen,last_seen').eq('business_id', biz).eq('status', 'open').order('last_seen', { ascending: false }).limit(60),
    db.from('trinity_cases').select('id,title,agent_key,steps,status,created_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(30),
    db.from('trinity_lessons').select('id,agent_key,lesson,evidence,created_at').eq('business_id', biz).eq('active', true).order('created_at', { ascending: false }).limit(40),
    db.from('ai_pending_actions').select('id', { count: 'exact', head: true }).eq('user_id', biz).eq('decision_note', 'Sent automatically').gte('decided_at', start.toISOString()),
    recommendations(biz),
    scorecard(biz),
  ])
  return NextResponse.json({ ...s, pausedBy: set.data?.paused_by ?? null, pausedAt: set.data?.paused_at ?? null, autoToday: auto.count ?? 0, signals: sig.data ?? [], cases: cases.data ?? [], lessons: les.data ?? [], recommendations: recs, scorecard: score, isAdmin: !!c.isAdmin })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const biz = c.businessId; const who = `${c.name || 'Admin'} (${c.email})`
  const log = (action: string) => db.from('ai_activity_log').insert({ user_id: biz, agent_key: 'trinity', action, authorised_by: who })
  const adminOnly = () => (c.isAdmin ? null : NextResponse.json({ error: 'Only an account admin can change this.' }, { status: 403 }))
  if (b.action === 'pause') {
    const no = adminOnly(); if (no) return no
    const paused = !!b.paused
    const { error } = await db.from('trinity_settings').upsert({ business_id: biz, paused, paused_by: paused ? who : null, paused_at: paused ? new Date().toISOString() : null, updated_at: new Date().toISOString() }, { onConflict: 'business_id' })
    if (error) return NextResponse.json({ error: 'Could not save that. Please try again.' }, { status: 500 })
    await log(paused ? 'Pause All switched on. Nothing runs on its own until resumed.' : 'Pause All switched off. The Holy Trinity is running again.')
    return NextResponse.json({ ok: true })
  }
  if (b.action === 'caps') {
    const no = adminOnly(); if (no) return no
    const auto = Math.max(0, Math.min(500, Math.floor(Number(b.auto)))); const analyst = Math.max(0, Math.min(200, Math.floor(Number(b.analyst))))
    if (!Number.isFinite(auto) || !Number.isFinite(analyst)) return NextResponse.json({ error: 'Enter whole numbers.' }, { status: 400 })
    const { error } = await db.from('trinity_settings').upsert({ business_id: biz, auto_daily_cap: auto, analyst_daily_cap: analyst, updated_at: new Date().toISOString() }, { onConflict: 'business_id' })
    if (error) return NextResponse.json({ error: 'Could not save that. Please try again.' }, { status: 500 })
    await log(`Daily caps set: ${auto} automatic actions, ${analyst} analyst reads`)
    return NextResponse.json({ ok: true })
  }
  const tbl = { dismiss_signal: 'trinity_signals', dismiss_lesson: 'trinity_lessons', close_case: 'trinity_cases' }[b.action as string]
  if (tbl && typeof b.id === 'string') {
    const patch = b.action === 'dismiss_signal' ? { status: 'dismissed', dismissed_by: who } : b.action === 'dismiss_lesson' ? { active: false } : { status: 'closed', closed_at: new Date().toISOString(), outcome: `Closed by ${who}` }
    await db.from(tbl).update(patch).eq('id', b.id).eq('business_id', biz)
    await log(`${b.action.replace('_', ' ')} by ${c.name || c.email}`)
    return NextResponse.json({ ok: true })
  }
  if (b.action === 'sweep') {
    const no = adminOnly(); if (no) return no
    return NextResponse.json({ ok: true, result: await sweepBusiness(biz) })
  }
  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}
