export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { serviceClient as db } from '@/lib/admin-auth'

const ALLOWED = new Set(['pricelabs_api_key', 'smoobu_api_key', 'smoobu_api_secret', 'xero'])

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Not signed in or read-only' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const column = String(b.column || '')
  if (!ALLOWED.has(column)) return NextResponse.json({ error: 'Unknown integration' }, { status: 400 })
  const patch: Record<string, unknown> = { user_id: c.businessId }
  if (column === 'xero') {
    Object.assign(patch, { xero_access_token: null, xero_refresh_token: null, xero_tenant_id: null, xero_tenant_name: null, xero_token_expires_at: null })
  } else if (column === 'smoobu_api_key') {
    Object.assign(patch, { smoobu_api_key: null, smoobu_api_secret: null, smoobu_webhook_token: null, smoobu_webhook_token_hash: null })
  } else {
    patch[column] = null
  }
  const { error } = await db.from('integrations').upsert(patch, { onConflict: 'user_id' })
  if (error) return NextResponse.json({ error: 'Could not disconnect' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
