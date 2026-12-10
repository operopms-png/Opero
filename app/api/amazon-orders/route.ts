import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { hasScTab } from '@/lib/staff-access'
import { ingestAmazonForBusiness } from '@/lib/amazon-orders'
import { cleanDomain, validDomain } from '@/lib/store-parse'

// Finance → Online Spending (Amazon is built in; each company adds its own other stores).
//   GET                                    -> { orders, accounts, more }  (rescans the shared mailboxes first, so it is never stale)
//   POST {action:'ignore', id, ignored}    mark an order "Don't count" (already logged elsewhere, or not company spend)
//   POST {action:'add_account', name, domains}   add a store by the email domain(s) its order emails come from
//   POST {action:'remove_account', id}           remove a store and the orders read for it
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  if (!(await hasScTab(c, 'finance'))) return bad('Finance access needed', 403)
  const scan = await ingestAmazonForBusiness(c.businessId).catch(e => { console.error('[orders] rescan failed', e); return { added: 0, more: false } })
  const [{ data, error }, { data: accounts }] = await Promise.all([
    db.from('amazon_orders').select('id,store,order_no,status,items,item_count,total,currency,ordered_at,last_event_at,mailbox,ignored').eq('business_id', c.businessId).order('ordered_at', { ascending: false }).limit(500),
    db.from('store_accounts').select('id,name,domains').eq('business_id', c.businessId).eq('enabled', true).order('created_at'),
  ])
  if (error) return bad(error.message, 500)
  return NextResponse.json({ orders: data ?? [], accounts: accounts ?? [], more: scan.more })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  if (!(await hasScTab(c, 'finance'))) return bad('Finance access needed', 403)
  const b = await req.json().catch(() => ({}))

  if (b.action === 'ignore') {
    const { error } = await db.from('amazon_orders').update({ ignored: !!b.ignored, updated_at: new Date().toISOString() }).eq('id', String(b.id || '')).eq('business_id', c.businessId)
    if (error) return bad(error.message, 500)
    return NextResponse.json({ ok: true })
  }

  if (b.action === 'add_account') {
    const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    if (!name) return bad('Give the store a name.')
    if (/^amazon$/i.test(name)) return bad('Amazon is already built in.')
    const raw = Array.isArray(b.domains) ? b.domains : String(b.domains || '').split(/[,\s]+/)
    const domains = [...new Set(raw.map((d: string) => cleanDomain(d)).filter(Boolean))] as string[]
    if (!domains.length) return bad('Add the email domain the store sends from, for example ebay.co.uk.')
    const badDom = domains.find(d => !validDomain(d))
    if (badDom) return bad(`“${badDom}” isn’t a domain. Use something like ebay.co.uk.`)
    if (domains.length > 6) return bad('Up to 6 domains per store.')
    const { count } = await db.from('store_accounts').select('id', { count: 'exact', head: true }).eq('business_id', c.businessId)
    if ((count ?? 0) >= 25) return bad('You have reached 25 stores.')
    const { error } = await db.from('store_accounts').insert({ business_id: c.businessId, name, domains })
    if (error) return bad(/duplicate|unique/i.test(error.message) ? `${name} is already added.` : error.message, /duplicate|unique/i.test(error.message) ? 409 : 500)
    return NextResponse.json({ ok: true })
  }

  if (b.action === 'remove_account') {
    const { data: acct } = await db.from('store_accounts').select('id,name').eq('id', String(b.id || '')).eq('business_id', c.businessId).maybeSingle()
    if (!acct) return bad('Store not found', 404)
    const { data: orders } = await db.from('amazon_orders').select('order_no').eq('business_id', c.businessId).eq('store', acct.name)
    const nos = (orders ?? []).map(o => o.order_no)
    if (nos.length) {
      await db.from('amazon_order_events').delete().eq('business_id', c.businessId).in('order_no', nos)
      await db.from('amazon_orders').delete().eq('business_id', c.businessId).eq('store', acct.name)
    }
    await db.from('store_accounts').delete().eq('id', acct.id).eq('business_id', c.businessId)
    return NextResponse.json({ ok: true })
  }

  return bad('Unknown action')
}
