// My Money → Debts → Find debts in my email. Reads the OWNER'S OWN private mailbox (kind 'private', Access names the owner), looks back
// 3 years for statements, balances, amounts due and arrears notices, reads each one with fixed rules (no AI credit needed), and PROPOSES every debt it finds in
// AI Approvals. Nothing reaches the Debt tracker until the owner approves it. Emails already read are remembered (owner_mail_seen,
// key 'debt:<id>') so a re-scan never reads one twice, and a lender already in My Money or already proposed is never proposed again.
import { serviceClient as db } from '@/lib/admin-auth'
import { importFromSenders } from '@/lib/mailbox'
import { queueAiAction } from '@/lib/ai-approvals'
import { curOk, money } from '@/lib/owner-money-calc'

const LOOKBACK_DAYS = 1095, BATCH = 25
const lc = (s: string) => String(s || '').trim().toLowerCase()
const TERMS = ['statement', 'balance', 'amount due', 'payment due', 'minimum payment', 'arrears', 'final notice', 'overdue', 'missed payment', 'loan', 'credit card', 'repayment', 'direct debit failed', 'debt', 'default notice']
const WORDS = /statement|balance|amount due|payment due|minimum payment|arrears|final notice|overdue|missed payment|loan|credit card|repayment|debt|default/i

const CURS: Record<string, string> = { '£': 'GBP', '$': 'USD', '€': 'EUR', 'J$': 'JMD', 'JMD': 'JMD', 'GBP': 'GBP', 'USD': 'USD', 'EUR': 'EUR', 'AED': 'AED' }
const NUM = '(?:J\\$|£|\\$|€|GBP|USD|EUR|JMD|AED)\\s?([0-9]{1,3}(?:,[0-9]{3})*(?:\\.[0-9]{2})?|[0-9]+(?:\\.[0-9]{2})?)'
const amt = (re: RegExp, t: string) => { const m = t.match(re); return m ? Number(String(m[1]).replace(/,/g, '')) : null }
const SKIP = /receipt|order confirm|your order|shipping|dispatch|delivered|newsletter|offer|sale|% off|win |webinar|unsubscribe|invoice (?:from|for your)|refund/i
const FREE = /gmail|googlemail|yahoo|hotmail|outlook|icloud|mail\.com|aol/i
// Fixed-rule reader: one email in, a debt out (or null). Never guesses a number that is not in the email.
function parseDebt(m: { from: string | null; subject: string | null; body: string; date: string | null }) {
  const text = `${m.subject || ''}. ${m.body}`
  if (SKIP.test(m.subject || '')) return null
  const balance = amt(new RegExp('(?:current balance|statement balance|outstanding balance|balance owed|total balance|amount (?:you )?owe|arrears of|balance)[^0-9£$€]{0,40}' + NUM, 'i'), text) ?? amt(new RegExp('(?:amount due|total due|you owe)[^0-9£$€]{0,30}' + NUM, 'i'), text)
  if (!balance || balance <= 0) return null
  const min = amt(new RegExp('(?:minimum payment|minimum due|min\\.? payment)[^0-9£$€]{0,30}' + NUM, 'i'), text)
  const apr = amt(/(?:APR|interest rate)[^0-9]{0,20}([0-9]{1,2}(?:\.[0-9]{1,2})?)\s?%/i, text)
  const dd = text.match(/(?:payment due|due (?:on|date))[^0-9]{0,25}(\d{1,2})(?:st|nd|rd|th)?\b/i)
  const cm = text.match(/(J\$|£|\$|€|GBP|USD|EUR|JMD|AED)\s?[0-9]/)
  const fromName = String(m.from || '').match(/^\s*"?([^"<@]+?)"?\s*</)?.[1]?.trim()
  const dom = String(m.from || '').match(/@([a-z0-9.-]+)/i)?.[1]?.toLowerCase()
  const domName = dom && !FREE.test(dom) ? dom.split('.').filter(x => !['com', 'co', 'uk', 'org', 'net', 'mail', 'email', 'info', 'noreply'].includes(x)).pop() : ''
  const lender = (fromName && !/no.?reply|notification|customer|service|team/i.test(fromName) ? fromName : (domName ? domName[0].toUpperCase() + domName.slice(1) : '')) || ''
  if (!lender) return null
  return { debt: true, lender: lender.slice(0, 80), what: `Email: ${String(m.subject || '').slice(0, 100)}`, balance, min_payment: min, due_day: dd && Number(dd[1]) >= 1 && Number(dd[1]) <= 31 ? Number(dd[1]) : null, apr, currency: CURS[cm?.[1] || ''] || 'GBP' }
}

async function ownerBoxes(email: string) {
  const { data } = await db.from('mailboxes').select('id,email,status').eq('kind', 'private').overlaps('access', [email, lc(email)])
  return (data ?? []).filter((b: any) => b.status === 'connected') as { id: string; email: string }[]
}

export async function findDebtsInEmail(emailIn: string, biz: string, opts: { backfill?: boolean } = {}): Promise<{ error?: string; read: number; proposed: number; more: boolean; mailboxes: number }> {
  const email = lc(emailIn)
  const boxes = await ownerBoxes(email)
  if (!boxes.length) return { error: 'No connected private mailbox of yours was found. Connect your Gmail under Human Intelligence Hub → Inbox → Email → Mailbox settings (Private, only me).', read: 0, proposed: 0, more: false, mailboxes: 0 }
  if (opts.backfill) {
    for (const b of boxes) {
      try { const { data: full } = await db.from('mailboxes').select('*').eq('id', b.id).maybeSingle(); if (full) await importFromSenders(full, TERMS.map(t => ({ subject: t, max: 150 })), LOOKBACK_DAYS) }
      catch (e) { console.error('[my-money] debt email back-fill failed', e) }
    }
  }
  const since = new Date(Date.now() - LOOKBACK_DAYS * 864e5).toISOString()
  const todo: { id: string; from: string | null; subject: string | null; body: string; date: string | null }[] = []
  let more = false
  for (const b of boxes) {
    const { data } = await db.from('mailbox_messages').select('id,from_email,subject,body_text,date').eq('mailbox_id', b.id).gte('date', since)
      .or(TERMS.map(t => `subject.ilike.%${t}%`).join(',')).order('date', { ascending: false }).limit(1500)
    const msgs = (data ?? []).filter((m: any) => WORDS.test(String(m.subject || '')))
    const seen = new Set<string>()
    for (let i = 0; i < msgs.length; i += 200) {
      const keys = msgs.slice(i, i + 200).map((x: any) => 'debt:' + x.id)
      const { data: sn } = await db.from('owner_mail_seen').select('message_id').eq('owner_email', email).in('message_id', keys)
      for (const x of sn ?? []) seen.add(x.message_id)
    }
    for (const m of msgs) {
      if (seen.has('debt:' + m.id)) continue
      if (todo.length >= BATCH) { more = true; break }
      todo.push({ id: m.id, from: m.from_email, subject: m.subject, body: String(m.body_text || '').replace(/\s+/g, ' ').slice(0, 1800), date: m.date })
    }
  }
  if (!todo.length) return { read: 0, proposed: 0, more: false, mailboxes: boxes.length }

  const { data: have } = await db.from('owner_debts').select('name,lender').eq('owner_email', email)
  const known = (have ?? []).flatMap((d: any) => [lc(d.name), lc(d.lender)]).filter(Boolean)
  const { data: pend } = await db.from('ai_pending_actions').select('payload').eq('user_id', biz).eq('action_type', 'owner_debt').in('status', ['pending', 'approved', 'sent'])
  const proposedKeys = new Set((pend ?? []).map((x: any) => lc(x.payload?.lender_key)))
  const found = new Map<string, any>() // newest email per lender wins (todo is newest first)
  let read = 0
  for (const m of todo) {
    read++
    const j: any = parseDebt(m)
    if (!j?.debt || !j.lender || !(Number(j.balance) > 0)) continue
    const key = lc(j.lender)
    if (!found.has(key)) found.set(key, { ...j, key, at: m.date })
  }
  await db.from('owner_mail_seen').upsert(todo.slice(0, read).map(t => ({ owner_email: email, message_id: 'debt:' + t.id })), { onConflict: 'owner_email,message_id', ignoreDuplicates: true })

  let proposed = 0
  for (const j of found.values()) {
    if (proposedKeys.has(j.key) || known.some(k => k.includes(j.key) || j.key.includes(k))) continue
    const cur = curOk(j.currency), bal = Number(j.balance)
    const res = await queueAiAction({
      userId: biz, agentKey: 'owner_debts', actionType: 'owner_debt',
      title: `Add debt: ${j.lender} (${money(bal, cur)})`,
      draftBody: `${j.what || 'Debt found in your email'}\nOwed: ${money(bal, cur)}${j.min_payment ? `\nMinimum payment: ${money(Number(j.min_payment), cur)}` : ''}${j.due_day ? `\nDue day: ${j.due_day}` : ''}${j.apr ? `\nInterest: ${j.apr}%` : ''}\nFrom an email dated ${String(j.at || '').slice(0, 10)}. Approve to add it to your Debt tracker.`,
      payload: { owner_email: email, lender_key: j.key, name: String(j.lender).slice(0, 120), lender: String(j.lender).slice(0, 120), balance: bal, original_amount: bal, apr: Number(j.apr) || 0, min_payment: Number(j.min_payment) || 0, due_day: Number(j.due_day) || null, currency: cur },
      reason: 'Found in your private email by Find debts in my email',
    })
    if ((res as any)?.queued) proposed++
  }
  return { read, proposed, more, mailboxes: boxes.length }
}
