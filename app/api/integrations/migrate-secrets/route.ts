export const dynamic = 'force-dynamic'
export const maxDuration = 60
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { serviceClient as db } from '@/lib/admin-auth'
import { seal, open, hashSecret, isCurrentSeal } from '@/lib/secret-store'

// One-off: encrypts every integration secret already stored. Admin only. Safe to press again (it skips finished rows).
// Returns counts only, never values. Run once after INTEGRATION_SECRET_KEY is set and the SQL has been run.
async function reseal(table: string, idCol: string, column: string, out: Record<string, number>) {
  const { data, error } = await db.from(table).select(`${idCol},${column}`)
  if (error) { out[`${table}.${column}`] = -1; return }
  let n = 0
  for (const row of (data ?? []) as any[]) {
    const v = row[column]
    if (!v || isCurrentSeal(v)) continue
    const plain = open(v); if (!plain) continue
    const { error: e } = await db.from(table).update({ [column]: seal(plain) }).eq(idCol, row[idCol])
    if (!e) n++
  }
  out[`${table}.${column}`] = n
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c || !c.isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  const out: Record<string, number> = {}
  try {
    for (const col of ['pricelabs_api_key', 'smoobu_api_key', 'smoobu_api_secret', 'xero_access_token', 'xero_refresh_token']) await reseal('integrations', 'user_id', col, out)
    await reseal('sms_connections', 'id', 'twilio_auth_token_enc', out)
    await reseal('whatsapp_connections', 'id', 'access_token_enc', out)
    await reseal('whatsapp_connections', 'id', 'twilio_auth_token', out)
    // social_accounts has no id column: key is business_id + platform
    const { data: soc } = await db.from('social_accounts').select('business_id,platform,access_token')
    let ns = 0
    for (const r of (soc ?? []) as any[]) {
      if (!r.access_token || isCurrentSeal(r.access_token)) continue
      const plain = open(r.access_token); if (!plain) continue
      const { error } = await db.from('social_accounts').update({ access_token: seal(plain) }).eq('business_id', r.business_id).eq('platform', r.platform)
      if (!error) ns++
    }
    out['social_accounts.access_token'] = ns
    // Smoobu webhook token: keep a hash for lookups and an encrypted copy; clear the plain one.
    const { data: ig } = await db.from('integrations').select('user_id,smoobu_webhook_token')
    let nw = 0
    for (const r of (ig ?? []) as any[]) {
      if (!r.smoobu_webhook_token) continue
      const { error } = await db.from('integrations').update({ smoobu_webhook_token_hash: hashSecret(r.smoobu_webhook_token), smoobu_webhook_token_enc: seal(r.smoobu_webhook_token), smoobu_webhook_token: null }).eq('user_id', r.user_id)
      if (!error) nw++
    }
    out['integrations.smoobu_webhook_token'] = nw
    // WhatsApp bridge secret: same idea.
    const { data: br } = await db.from('wa_bridges').select('business_id,secret')
    let nb = 0
    for (const r of (br ?? []) as any[]) {
      if (!r.secret) continue
      const { error } = await db.from('wa_bridges').update({ secret_hash: hashSecret(r.secret), secret_enc: seal(r.secret), secret: null }).eq('business_id', r.business_id)
      if (!error) nb++
    }
    out['wa_bridges.secret'] = nb
  } catch (e: any) {
    return NextResponse.json({ error: 'Stopped: ' + String(e?.message || e).slice(0, 120), done: out }, { status: 500 })
  }
  return NextResponse.json({ ok: true, encrypted: out })
}
