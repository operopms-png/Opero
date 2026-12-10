// Finance -> Online Spending. Reads order emails from the company's SHARED mailboxes (never private or staff mailboxes) and keeps one
// row per order. Amazon is built in with its own exact reader; every other store a company adds (eBay, Etsy, AliExpress, Hack5, U7Buy,
// or any store by its email domain) is read by the cautious reader in store-parse.ts. Runs after every mailbox sync and when the page is opened.
import { serviceClient } from '@/lib/admin-auth'
import { parseAmazon, AMAZON_LABEL, type AmazonKind } from '@/lib/amazon-parse'
import { parseStore, fromDomain, validDomain, type StoreEvent } from '@/lib/store-parse'

const sym = (c: string) => ({ GBP: '£', USD: '$', EUR: '€', JMD: 'J$', AED: 'AED ', CAD: 'C$' } as Record<string, string>)[c] ?? `${c} `
export const money = (n: number | null, c = 'GBP') => (n == null ? 'amount not shown' : `${sym(c)}${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)

// At most 40 emails per call, so a first read of a big mailbox never runs out of time; `more` tells the caller to call again.
const BATCH = 40
const DAY = 864e5

type Msg = { id: string; from_email: string | null; subject: string | null; body_text: string | null; body_html: string | null; date: string | null; created_at: string | null }

// Apply one email's event to its order(s): update the order's latest status and ring the bell for a new order or a problem.
async function record(biz: string, store: string, mbEmail: string, m: Msg, ev: StoreEvent, orderNos: string[], notifyFrom: number): Promise<number> {
  const db = serviceClient
  const multi = orderNos.length > 1   // one delivery email for several orders: update the status only, never the items or total
  let n = 0
  for (const orderNo of orderNos) {
    const { error: insErr } = await db.from('amazon_order_events').insert({ business_id: biz, message_id: m.id, order_no: orderNo, kind: ev.kind, at: ev.at })
    if (insErr) continue
    n++
    const { data: cur } = await db.from('amazon_orders').select('*').eq('business_id', biz).eq('store', store).eq('order_no', orderNo).maybeSingle()
    const newer = !cur?.last_event_at || new Date(ev.at) >= new Date(cur.last_event_at)
    // A later "dispatched" or "delivered" must not undo a decline or a cancel that is already the latest word.
    const status: string = !cur ? ev.kind : newer ? ev.kind : cur.status
    const patch: any = {
      status,
      items: multi ? cur?.items ?? null : ev.items || cur?.items || null,
      item_count: multi ? cur?.item_count ?? 1 : ev.itemCount || cur?.item_count || 1,
      total: multi ? cur?.total ?? null : ev.total ?? cur?.total ?? null,
      currency: !multi && ev.total != null ? ev.currency : cur?.currency ?? ev.currency,
      ordered_at: ev.kind === 'ordered' ? ev.at : cur?.ordered_at ?? ev.at,
      last_event_at: newer ? ev.at : cur?.last_event_at,
      mailbox: mbEmail,
      updated_at: new Date().toISOString(),
    }
    if (cur) await db.from('amazon_orders').update(patch).eq('id', cur.id)
    else await db.from('amazon_orders').insert({ business_id: biz, store, order_no: orderNo, ...patch })

    // The bell: only for a new order or a problem, only for an email that arrived after the first read AND is itself recent
    // (so connecting a mailbox with old orders in it never floods the bell).
    const recent = Date.now() - new Date(m.date ?? 0).getTime() < 3 * DAY
    const fresh = recent && new Date(m.created_at ?? m.date ?? 0).getTime() >= notifyFrom
    if (fresh && (ev.kind === 'ordered' || ev.kind === 'payment_declined' || ev.kind === 'cancelled')) {
      const amt = money(patch.total, patch.currency)
      const title = ev.kind === 'ordered' ? `${store} order placed: ${amt}` : ev.kind === 'payment_declined' ? `${store} payment declined: ${amt}` : `${store} order cancelled: ${amt}`
      const msg = `${patch.items || store + ' order'} · order ${orderNo}${ev.kind === 'payment_declined' ? ' · update the payment method so the store can ship it' : ''}`
      await db.from('notifications').insert({ user_id: biz, title: title.slice(0, 300), message: msg.slice(0, 500), type: 'amazon_order', module: 'staffcentre', link: '/staff-centre/finance/amazon', read: false })
    }
  }
  return n
}

// Read every store email in this company's shared mailboxes that has not been read yet, oldest first.
export async function ingestAmazonForBusiness(biz: string): Promise<{ added: number; more: boolean }> {
  const db = serviceClient
  const { data: boxes } = await db.from('mailboxes').select('id,email').eq('user_id', biz).eq('kind', 'shared').eq('status', 'connected')
  if (!boxes?.length) return { added: 0, more: false }

  // First ever read: remember "5 minutes ago" so only emails from then on can ring the bell.
  let { data: st } = await db.from('amazon_ingest_state').select('notify_from').eq('business_id', biz).maybeSingle()
  if (!st) { await db.from('amazon_ingest_state').upsert({ business_id: biz, notify_from: new Date(Date.now() - 5 * 60e3).toISOString() }, { onConflict: 'business_id', ignoreDuplicates: true }); st = (await db.from('amazon_ingest_state').select('notify_from').eq('business_id', biz).maybeSingle()).data }
  const notifyFrom = new Date(st?.notify_from ?? Date.now()).getTime()

  const seen = new Set<string>()
  { const { data: ev } = await db.from('amazon_order_events').select('message_id').eq('business_id', biz).limit(20000); for (const e of ev ?? []) seen.add(e.message_id) }

  // Amazon is always on. The other stores are the ones this company added.
  const { data: accts } = await db.from('store_accounts').select('name,domains').eq('business_id', biz).eq('enabled', true)
  const stores = (accts ?? []).map(a => ({ name: String(a.name), domains: ((a.domains ?? []) as string[]).filter(validDomain) })).filter(s => s.domains.length)

  let added = 0, more = false
  const COLS = 'id,from_email,subject,body_text,body_html,date,created_at'
  for (const mb of boxes) {
    if (more) break
    // Amazon
    const { data: amsgs } = await db.from('mailbox_messages').select(COLS).eq('mailbox_id', mb.id).ilike('from_email', '%amazon.%').order('date', { ascending: true }).limit(3000)
    for (const m of (amsgs ?? []) as Msg[]) {
      if (seen.has(m.id)) continue
      if (added >= BATCH) { more = true; break }
      seen.add(m.id)
      const ev = parseAmazon(m)
      if (!ev) continue
      added += await record(biz, 'Amazon', mb.email, m, ev, ev.orderNos, notifyFrom)
    }
    // The stores this company added
    for (const store of stores) {
      if (more) break
      const or = store.domains.map(d => `from_email.ilike.%${d}`).join(',')
      const { data: smsgs } = await db.from('mailbox_messages').select(COLS).eq('mailbox_id', mb.id).or(or).order('date', { ascending: true }).limit(3000)
      for (const m of (smsgs ?? []) as Msg[]) {
        if (seen.has(m.id)) continue
        if (added >= BATCH) { more = true; break }
        if (!fromDomain(m.from_email, store.domains)) continue
        seen.add(m.id)
        const ev = parseStore(m)
        if (!ev) continue
        added += await record(biz, store.name, mb.email, m, ev, [ev.orderNo], notifyFrom)
      }
    }
  }
  return { added, more }
}

// Same thing for the mailbox that has just synced.
export async function ingestAmazon(mb: { user_id: string; kind?: string | null }) {
  if (!mb?.user_id || mb.kind !== 'shared') return
  await ingestAmazonForBusiness(mb.user_id)
}

export type AmazonRow = { id: string; store: string; order_no: string; status: AmazonKind; items: string | null; item_count: number; total: number | null; currency: string; ordered_at: string | null; last_event_at: string | null; ignored: boolean }

// What counts as money out: accepted orders with a known total. A declined or cancelled order never left the account.
export const counts = (o: Pick<AmazonRow, 'status' | 'total' | 'ignored'>) => !o.ignored && o.total != null && o.status !== 'payment_declined' && o.status !== 'cancelled'

export async function amazonSummary(biz: string): Promise<string> {
  const { data } = await serviceClient.from('amazon_orders').select('store,order_no,status,items,total,currency,ordered_at,ignored').eq('business_id', biz).order('ordered_at', { ascending: false }).limit(60)
  if (!data?.length) return ''
  const month = new Date().toISOString().slice(0, 7)
  const spent = data.filter(o => counts(o as any) && (o.ordered_at ?? '').startsWith(month)).reduce((s, o) => s + Number(o.total), 0)
  const declined = data.filter(o => o.status === 'payment_declined')
  const byStore = Object.entries(data.filter(o => counts(o as any) && (o.ordered_at ?? '').startsWith(month)).reduce((m: Record<string, number>, o) => { m[o.store] = (m[o.store] || 0) + Number(o.total); return m }, {})).map(([s, v]) => `${s} ${money(v)}`).join(', ')
  const lines = data.slice(0, 14).map(o => `${(o.ordered_at ?? '').slice(0, 10)} · ${o.store} · ${money(o.total, o.currency)} · ${AMAZON_LABEL[o.status as AmazonKind] ?? o.status}${o.ignored ? ' (not counted)' : ''} · ${String(o.items ?? '').slice(0, 70)} · ${o.order_no}`)
  return `ONLINE ORDERS (Amazon, and every other store the company added, read from the order emails; Finance → Online Spending): spent this month ${money(spent)}${byStore ? ` (${byStore})` : ''}; ${declined.length} with payment declined.\n${lines.join('\n')}`
}
