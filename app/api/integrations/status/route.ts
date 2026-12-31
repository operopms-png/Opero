export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { serviceClient as db } from '@/lib/admin-auth'

// Returns integration settings for the caller's company.
// Secret columns are replaced with "saved" or null. The plain values never leave the server.
const SECRET_COLUMNS = [
  'pricelabs_api_key',
  'smoobu_api_key',
  'smoobu_api_secret',
  'smoobu_webhook_token',
  'xero_access_token',
  'xero_refresh_token',
]

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const { data, error } = await db.from('integrations').select('*').eq('user_id', c.businessId).maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not load integrations' }, { status: 500 })
  if (!data) return NextResponse.json({ data: null })
  const safe: Record<string, unknown> = { ...data }
  for (const k of SECRET_COLUMNS) {
    if (k in safe) safe[k] = safe[k] ? 'saved' : null
  }
  delete safe.smoobu_webhook_token_hash
  return NextResponse.json({ data: safe })
}
