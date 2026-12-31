export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { serviceClient as db } from '@/lib/admin-auth'
import { seal } from '@/lib/secret-store'

// Saves the company's PriceLabs API key encrypted. The browser never writes this column.
export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Not signed in or read-only' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const value = String(b.apiKey || '').trim()
  if (!value) return NextResponse.json({ error: 'Enter your PriceLabs API key' }, { status: 400 })
  const { error } = await db.from('integrations').upsert(
    { user_id: c.businessId, pricelabs_api_key: seal(value) },
    { onConflict: 'user_id' },
  )
  if (error) return NextResponse.json({ error: 'Could not save PriceLabs key' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
