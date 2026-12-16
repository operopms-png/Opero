// My Money -> Email receipts. Reads order emails from the OWNER'S OWN private mailbox (a mailbox of kind 'private' whose Access
// names the owner) and logs each order once in owner_spending. It never reads a shared or staff mailbox, never touches company
// Finance, and only runs when the owner has switched it on. Amazon has its exact reader; eBay, Etsy, AliExpress and any store the
// owner adds are read by the cautious store reader. Looks back 90 days, then picks up each new receipt as the mailbox syncs.
import { serviceClient as db } from '@/lib/admin-auth'
import { parseAmazon } from '@/lib/amazon-parse'
import { parseStore, STORE_PRESETS, fromDomain, validDomain, cleanDomain } from '@/lib/store-parse'
import { categorise } from '@/lib/owner-money-import'
import { curOk } from '@/lib/owner-money-calc'
import { importFromSenders } from '@/lib/mailbox'

const BATCH = 60, LOOKBACK_DAYS = 90, DAY = 864e5
export type OwnerStore = { name: string; domains: string[] }
type Msg = { id: string; from_email: string | null; subject: string | null; body_text: string | null; body_html: string | null; date: string | null }
const COLS = 'id,from_email,subject,body_text,body_html,date'
const dayOf = (iso: string) => new Date(iso).toISOString().slice(0, 10)
const lc = (e: string) => String(e || '').trim().toLowerCase()

export function storesFrom(extra: any): OwnerStore[] {
  const own = (Array.isArray(extra) ? extra : []).map((s: any) => ({ name: String(s?.name || '').slice(0, 40), domains: (Array.isArray(s?.domains) ? s.domains : []).map(cleanDomain).filter(validDomain) })).filter((s: OwnerStore) => s.name && s.domains.length)
  const names = new Set(own.map((s: OwnerStore) => s.name.toLowerCase()))
  return [...STORE_PRESETS.filter(p => !names.has(p.name.toLowerCase())), ...own]
}

async function settingsOf(email: string) {
  const { data } = await db.from('owner_money_settings').select('*').eq('owner_email', email).maybeSingle()
  return data as any | null
}
async function ownerMailboxes(email: string) {
  const { data } = await db.from('mailboxes').select('id,email,status').eq('kind', 'private').overlaps('access', [email, lc(email)])
  return (data ?? []) as { id: string; email: string; status: string }[]
}

export async function syncOwnerReceipts(emailIn: string, opts: { backfill?: boolean } = {}): Promise<{ on: boolean; added: number; alreadyTracked: number; more: boolean; mailboxes: number }> {
  const email = lc(emailIn)
  const st = await settingsOf(email)
  if (!st?.email_receipts) return { on: false, added: 0, alreadyTracked: 0, more: false, mailboxes: 0 }
  const boxes = (await ownerMailboxes(email)).filter(b => b.status === 'connected')
  if (!boxes.length) return { on: true, added: 0, alreadyTracked: 0, more: false, mailboxes: 0 }
  const stores = storesFrom(st.extra_stores)
  const since = new Date(Date.now() - LOOKBACK_DAYS * DAY).toISOString()

  // Switch on / Scan now: first fetch the last 90 days of order mail from each shop. The normal sync keeps only the newest ~60 emails,
  // so without this the older order confirmations are never in the portal to be read. One connection, newest first, nothing stored twice.
  if (opts.backfill) {
    const jobs = [{ from: 'auto-confirm@amazon', max: 60 }, { from: 'order-update@amazon', max: 25 }, ...stores.flatMap(s => s.domains.map(d => ({ from: d, max: 40 })))]
    for (const mb of boxes) {
      try {
        const { data: full } = await db.from('mailboxes').select('*').eq('id', mb.id).maybeSingle()
        if (full) await importFromSenders(full, jobs, LOOKBACK_DAYS)
      } catch (e) { console.error('[my-money] email back-fill failed', e) }
    }
  }

  // Gather unread store emails (oldest first), at most BATCH per call.
  const todo: { m: Msg; store: string }[] = []
  let more = false
  for (const mb of boxes) {
    const pools: { store: string; q: any }[] = [{ store: 'Amazon', q: db.from('mailbox_messages').select(COLS).eq('mailbox_id', mb.id).ilike('from_email', '%amazon.%').gte('date', since).order('date', { ascending: true }).limit(1500) }]
    for (const s of stores) pools.push({ store: s.name, q: db.from('mailbox_messages').select(COLS).eq('mailbox_id', mb.id).or(s.domains.map(d => `from_email.ilike.%${d}`).join(',')).gte('date', since).order('date', { ascending: true }).limit(1500) })
    for (const p of pools) {
      const { data } = await p.q
      const msgs = (data ?? []) as Msg[]
      if (!msgs.length) continue
      const seen = new Set<string>()
      for (let i = 0; i < msgs.length; i += 200) {
        const { data: sn } = await db.from('owner_mail_seen').select('message_id').eq('owner_email', email).in('message_id', msgs.slice(i, i + 200).map(x => x.id))
        for (const x of sn ?? []) seen.add(x.message_id)
      }
      const dom = p.store === 'Amazon' ? null : stores.find(s => s.name === p.store)!.domains
      for (const m of msgs) {
        if (seen.has(m.id) || todo.some(t => t.m.id === m.id)) continue
        if (dom && !fromDomain(m.from_email, dom)) continue
        if (todo.length >= BATCH) { more = true; break }
        todo.push({ m, store: p.store })
      }
    }
  }

  // Spending already in My Money from a statement or typed by hand, so the same purchase is never counted twice.
  const dates = todo.map(t => t.m.date).filter(Boolean).map(d => new Date(d as string).getTime())
  const lo = dates.length ? dayOf(new Date(Math.min(...dates) - 6 * DAY).toISOString()) : null, hi = dates.length ? dayOf(new Date(Math.max(...dates) + 6 * DAY).toISOString()) : null
  const other: { t: number; amount: number; cur: string; used: boolean }[] = []
  if (lo && hi) {
    const { data } = await db.from('owner_spending').select('spent_on,amount,currency,import_key').eq('owner_email', email).gte('spent_on', lo).lte('spent_on', hi).limit(10000)
    for (const x of data ?? []) if (!String(x.import_key ?? '').startsWith('mail:')) other.push({ t: new Date(x.spent_on + 'T00:00:00').getTime(), amount: Number(x.amount), cur: x.currency, used: false })
  }

  const rows: any[] = []; const cancel: string[] = []; let alreadyTracked = 0
  for (const { m, store } of todo) {
    const ev: any = store === 'Amazon' ? parseAmazon(m) : parseStore(m)
    if (!ev) continue
    const key = `mail:${store}:${ev.orderNo}`
    if (ev.kind === 'cancelled') { cancel.push(key); continue }
    // An order counts from its confirmation, or from a shipping or delivery email that carries the order total (older mail may only have those).
    if (!['ordered', 'dispatched', 'out_for_delivery', 'delivered'].includes(ev.kind) || ev.total == null || !(ev.total > 0)) continue
    if (rows.some(r => r.import_key === key)) continue
    const when = dayOf(ev.at), cur = curOk(ev.currency), t = new Date(when + 'T00:00:00').getTime()
    const twin = other.find(o => !o.used && o.cur === cur && Math.abs(o.amount - ev.total) < 0.01 && Math.abs(o.t - t) <= 5 * DAY)
    if (twin) { twin.used = true; alreadyTracked++; continue }
    rows.push({ owner_email: email, spent_on: when, amount: ev.total, currency: cur, category: categorise(`${store} ${ev.items}`), merchant: store, note: `${String(ev.items || '').slice(0, 160)} · order ${ev.orderNo}`.replace(/^ · /, ''), import_key: key, source: 'Email receipt' })
  }
  let added = 0
  if (rows.length) { const { data } = await db.from('owner_spending').upsert(rows, { onConflict: 'owner_email,import_key', ignoreDuplicates: true }).select('id'); added = (data ?? []).length }
  if (cancel.length) await db.from('owner_spending').delete().eq('owner_email', email).in('import_key', cancel)
  for (let i = 0; i < todo.length; i += 300) await db.from('owner_mail_seen').upsert(todo.slice(i, i + 300).map(t => ({ owner_email: email, message_id: t.m.id })), { onConflict: 'owner_email,message_id', ignoreDuplicates: true })
  await db.from('owner_money_settings').update({ email_last_scan: new Date().toISOString() }).eq('owner_email', email)
  return { on: true, added, alreadyTracked, more, mailboxes: boxes.length }
}

// Called after a private mailbox syncs: scan for each person named in its Access who has switched Email receipts on.
export async function syncReceiptsForMailbox(mb: { kind?: string | null; access?: string[] | null }) {
  if (mb?.kind !== 'private' || !mb.access?.length) return
  const names = [...new Set(mb.access.flatMap(a => [a, lc(a)]))]
  const { data } = await db.from('owner_money_settings').select('owner_email').eq('email_receipts', true).in('owner_email', names)
  for (const r of data ?? []) await syncOwnerReceipts(r.owner_email).catch(e => console.error('[my-money] email scan failed', e))
}

export async function emailStatus(emailIn: string) {
  const email = lc(emailIn)
  const st = await settingsOf(email)
  const boxes = await ownerMailboxes(email)
  const { data: rows } = await db.from('owner_spending').select('amount,currency,spent_on,merchant').eq('owner_email', email).like('import_key', 'mail:%').order('spent_on', { ascending: false }).limit(2000)
  const month = new Date().toISOString().slice(0, 7)
  const mine = (rows ?? []).filter(r => String(r.spent_on).startsWith(month))
  // Per shop, last 90 days: how many orders, what was spent and the date of the latest, so each connected shop shows what is going on.
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10)
  const names = ['Amazon', 'DHgate', 'AliExpress', 'Etsy']
  type Shop = { name: string; orders: number; spent: Record<string, number>; last: string | null; latest: { subject: string; date: string } | null }
  const shops: Record<string, Shop> = {}
  for (const n of names) shops[n] = { name: n, orders: 0, spent: {}, last: null, latest: null }
  for (const r of rows ?? []) {
    const n = String(r.merchant ?? '').trim(); if (!n || String(r.spent_on) < since) continue
    const sh = shops[n] ?? (shops[n] = { name: n, orders: 0, spent: {}, last: null, latest: null })
    sh.orders++; sh.spent[r.currency] = Math.round(((sh.spent[r.currency] || 0) + Number(r.amount)) * 100) / 100
    if (!sh.last || String(r.spent_on) > sh.last) sh.last = String(r.spent_on)
  }
  // Latest email from each of the four shops (shipped, delivered, order update), so the card shows what is going on even when no new order came in.
  const ids = boxes.map(b => b.id)
  if (ids.length) {
    const senders: Record<string, string[]> = { Amazon: ['order-update@amazon', 'shipment-tracking@amazon', 'auto-confirm@amazon'], DHgate: ['dhgate.com'], AliExpress: ['aliexpress.com'], Etsy: ['etsy.com'] }
    await Promise.all(names.map(async n => {
      const { data } = await db.from('mailbox_messages').select('subject,date').in('mailbox_id', ids).or(senders[n].map(d => `from_email.ilike.%${d}%`).join(',')).not('subject', 'ilike', '%off%').order('date', { ascending: false }).limit(1)
      const m = (data ?? [])[0]; if (m?.subject) shops[n].latest = { subject: String(m.subject).slice(0, 90), date: String(m.date) }
    }))
  }
  const totals: Record<string, number> = {}
  for (const r of mine) totals[r.currency] = Math.round(((totals[r.currency] || 0) + Number(r.amount)) * 100) / 100
  return { on: !!st?.email_receipts, mailboxes: boxes.map(b => ({ email: b.email, connected: b.status === 'connected' })), stores: storesFrom(st?.extra_stores), extra: storesFrom(st?.extra_stores).filter(s => !STORE_PRESETS.some(p => p.name.toLowerCase() === s.name.toLowerCase())), lastScan: st?.email_last_scan ?? null, thisMonth: { items: mine.length, totals }, total: (rows ?? []).length, shops: Object.values(shops) }
}

export async function emailAction(emailIn: string, action: string, f: Record<string, any>): Promise<{ ok?: true; error?: string; text?: string }> {
  const email = lc(emailIn)
  const st = await settingsOf(email)
  const save = (patch: Record<string, any>) => db.from('owner_money_settings').upsert({ owner_email: email, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'owner_email' })
  if (action === 'on') {
    const boxes = await ownerMailboxes(email)
    if (!boxes.length) return { error: 'Connect your Gmail first: Human Intelligence Hub → Inbox → Email → Mailbox settings, Add mailbox, choose Private (only me), then Sign in with Google.' }
    const { error } = await save({ email_receipts: true }); if (error) return { error: 'Could not switch that on. Please try again.' }
    const r = await syncOwnerReceipts(email, { backfill: true })
    return { ok: true, text: `Email receipts are on. ${r.added} order${r.added === 1 ? '' : 's'} added from the last 90 days${r.alreadyTracked ? `, ${r.alreadyTracked} already in My Money` : ''}${r.more ? '. More are still being read; press Scan now again' : ''}.` }
  }
  if (action === 'off') { const { error } = await save({ email_receipts: false }); return error ? { error: 'Could not switch that off. Please try again.' } : { ok: true, text: 'Email receipts are off. Nothing already added was removed.' } }
  if (action === 'scan') {
    const r = await syncOwnerReceipts(email, { backfill: true })
    if (!r.on) return { error: 'Email receipts are switched off. Switch them on under My Money → Spending → Email receipts.' }
    if (!r.mailboxes) return { error: 'No connected private mailbox of yours was found. Connect your Gmail under Human Intelligence Hub → Inbox → Email → Mailbox settings.' }
    return { ok: true, text: `${r.added} new order${r.added === 1 ? '' : 's'} added${r.alreadyTracked ? `, ${r.alreadyTracked} already in My Money` : ''}${r.more ? '. More are still being read; scan again' : ''}.` }
  }
  if (action === 'add_store') {
    const name = String(f.name || '').trim().slice(0, 40), dom = cleanDomain(String(f.domain || ''))
    if (!name || !validDomain(dom)) return { error: 'Enter the store name and its email domain, for example Temu and temu.com.' }
    const cur = storesFrom(st?.extra_stores).filter(s => !STORE_PRESETS.some(p => p.name.toLowerCase() === s.name.toLowerCase()))
    if (cur.length >= 30) return { error: 'You can add up to 30 stores.' }
    const next = [...cur.filter(s => s.name.toLowerCase() !== name.toLowerCase()), { name, domains: [dom] }]
    const { error } = await save({ extra_stores: next }); return error ? { error: 'Could not save that. Please try again.' } : { ok: true, text: `${name} added. It is read on the next scan.` }
  }
  if (action === 'remove_store') {
    const name = String(f.name || '').trim().toLowerCase()
    const next = storesFrom(st?.extra_stores).filter(s => !STORE_PRESETS.some(p => p.name.toLowerCase() === s.name.toLowerCase())).filter(s => s.name.toLowerCase() !== name)
    const { error } = await save({ extra_stores: next }); return error ? { error: 'Could not save that. Please try again.' } : { ok: true, text: 'Store removed. Orders already added stay in My Money.' }
  }
  return { error: 'Unknown action.' }
}
