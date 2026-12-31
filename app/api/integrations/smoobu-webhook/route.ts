export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { serviceClient as db } from '@/lib/admin-auth'
import { hashSecret, newSecret } from '@/lib/secret-store'

// Creates a new Smoobu webhook token. Only the hash is stored.
// The plain token is returned once, so the admin can paste the URL into Smoobu.
export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Not signed in or read-only' }, { status: 401 })
  const token = newSecret()
  const { error } = await db.from('integrations').upsert(
    { user_id: c.businessId, smoobu_webhook_token: null, smoobu_webhook_token_hash: hashSecret(token) },
    { onConflict: 'user_id' },
  )
  if (error) return NextResponse.json({ error: 'Could not create the webhook token' }, { status: 500 })
  return NextResponse.json({ ok: true, token })
}
