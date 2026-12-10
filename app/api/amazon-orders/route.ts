import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { hasScTab } from '@/lib/staff-access'
import { ingestAmazonForBusiness } from '@/lib/amazon-orders'

// Finance → Amazon Spending.
//   GET                      -> { orders }   (rescans the shared mailboxes first, so it is never stale)
//   POST {action:'ignore', id, ignored}   mark an order "Don't count" (already logged elsewhere, or not company spend)
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  if (!(await hasScTab(c, 'finance'))) return bad('Finance access needed', 403)
  const scan = await ingestAmazonForBusiness(c.businessId).catch(e => { console.error('[amazon] rescan failed', e); return { added: 0, more: false } })
  const { data, error } = await db.from('amazon_orders').select('id,order_no,status,items,item_count,total,currency,ordered_at,last_event_at,mailbox,ignored')
    .eq('business_id', c.businessId).order('ordered_at', { ascending: false }).limit(500)
  if (error) return bad(error.message, 500)
  return NextResponse.json({ orders: data ?? [], more: scan.more })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  if (!(await hasScTab(c, 'finance'))) return bad('Finance access needed', 403)
  const b = await req.json().catch(() => ({}))
  if (b.action !== 'ignore') return bad('Unknown action')
  const { error } = await db.from('amazon_orders').update({ ignored: !!b.ignored, updated_at: new Date().toISOString() }).eq('id', String(b.id || '')).eq('business_id', c.businessId)
  if (error) return bad(error.message, 500)
  return NextResponse.json({ ok: true })
}
