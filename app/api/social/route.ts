import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { listAccounts, saveAccount, removeAccount, syncComments, syncMetrics, platformKey } from '@/lib/social'

// Social accounts, comments and numbers for the caller's own company. Per company; view-only logins cannot change anything.
// GET  -> { accounts, inbox, metrics, learning }
// POST {action:'connect', platform, external_id, token, name?} | {action:'disconnect', platform} | {action:'sync'}
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const biz = c.businessId
  const [accounts, { data: inbox }, { data: metrics }, { data: learn }] = await Promise.all([
    listAccounts(biz),
    db.from('social_inbox').select('id,platform,author,body,sentiment,status,created_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(40),
    db.from('social_post_metrics').select('platform,external_post_id,social_id,reach,likes,comments,shares,clicks,negative_comments,fetched_at').eq('business_id', biz).order('fetched_at', { ascending: false }).limit(30),
    db.from('ai_learnings').select('week_start,summary').eq('business_id', biz).eq('kind', 'closed_loop').order('week_start', { ascending: false }).limit(1),
  ])
  return NextResponse.json({ accounts, inbox: inbox ?? [], metrics: metrics ?? [], learning: learn?.[0] ?? null })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  if (b.action === 'connect') {
    const platform = platformKey(b.platform)
    if (!platform) return bad('Choose Facebook, Instagram or LinkedIn')
    if (!String(b.external_id || '').trim() || !String(b.token || '').trim()) return bad('Enter the account id and its access token')
    const r = await saveAccount(c.businessId , platform, String(b.external_id), String(b.token), b.name ? String(b.name).slice(0, 80) : undefined)
    return (r as any).error ? bad((r as any).error, 500) : NextResponse.json({ ok: true })
  }
  if (b.action === 'disconnect') {
    const platform = platformKey(b.platform)
    if (!platform) return bad('Unknown platform')
    const r = await removeAccount(c.businessId , platform)
    return (r as any).error ? bad((r as any).error, 500) : NextResponse.json({ ok: true })
  }
  if (b.action === 'sync') {
    const [a, m] = await Promise.all([syncComments(c.businessId), syncMetrics(c.businessId)])
    return NextResponse.json({ ok: true, comments: a.added, metrics: m.updated, errors: [...a.errors, ...m.errors] })
  }
  return bad('Unknown action')
}
