// My Money (Platform Owner): server side. Everything is keyed to the owner's sign-in email and is only
// reached through requireOwner (the API route) or the owner-only AI checks. Never counted in any company's Finance.
import { serviceClient as db } from '@/lib/admin-auth'
import { ratesPerGBP } from '@/lib/currency'
import { parseStatement } from '@/lib/owner-money-import'
import { curOk, money, mk, debtSummary, payoffPlan, savingsSummary, spendingSummary, CATEGORIES, type Debt, type Entry, type Goal, type Pay, type Spend } from '@/lib/owner-money-calc'

const num = (v: any) => { const n = Number(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : NaN }
const day = (v: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : new Date().toISOString().slice(0, 10))
const cat = (v: any) => CATEGORIES.find(c => c.toLowerCase() === String(v ?? '').trim().toLowerCase()) || 'Other'
const shiftDay = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10)
const clip = (v: any, n = 200) => String(v ?? '').trim().slice(0, n) || null

export async function loadMoney(email: string) {
  const [s, st, d, p, g, e] = await Promise.all([
    db.from('owner_spending').select('*').eq('owner_email', email).order('spent_on', { ascending: false }).limit(3000),
    db.from('owner_money_settings').select('*').eq('owner_email', email).maybeSingle(),
    db.from('owner_debts').select('*').eq('owner_email', email).order('created_at'),
    db.from('owner_debt_payments').select('*').eq('owner_email', email).order('paid_on', { ascending: false }).limit(3000),
    db.from('owner_savings_goals').select('*').eq('owner_email', email).order('created_at'),
    db.from('owner_savings_entries').select('*').eq('owner_email', email).order('entry_date', { ascending: false }).limit(3000),
  ])
  const n = (rows: any[] | null, keys: string[]) => (rows ?? []).map(r => { const o = { ...r }; for (const k of keys) if (o[k] != null) o[k] = Number(o[k]); return o })
  return {
    settings: { base_currency: curOk(st.data?.base_currency), monthly_budget: st.data?.monthly_budget == null ? null : Number(st.data.monthly_budget) },
    spending: n(s.data, ['amount']) as Spend[], debts: n(d.data, ['original_amount', 'balance', 'apr', 'min_payment']) as Debt[],
    payments: n(p.data, ['amount']) as Pay[], goals: n(g.data, ['target_amount']) as Goal[], entries: n(e.data, ['amount']) as Entry[],
  }
}

type R = { ok?: true; error?: string; id?: string; text?: string }
const fail = (error: string): R => ({ error })

export async function moneyAction(email: string, kind: string, f: Record<string, any>): Promise<R> {
  if (kind === 'spend') {
    const amount = num(f.amount); if (!(amount >= 0)) return fail('Enter an amount.')
    const { data, error } = await db.from('owner_spending').insert({ owner_email: email, spent_on: day(f.date ?? f.spent_on), amount, currency: curOk(f.currency), category: cat(f.category), merchant: clip(f.merchant, 120), note: clip(f.note, 400) }).select('id').single()
    return error ? fail('Could not save that. Please try again.') : { ok: true, id: data.id, text: `${money(amount, f.currency)} logged${f.merchant ? ' at ' + f.merchant : ''}.` }
  }
  if (kind === 'debt_email') {
    const { findDebtsInEmail } = await import('@/lib/owner-debt-mail')
    const r = await findDebtsInEmail(email, String(f.biz || ''), { backfill: true })
    if (r.error) return fail(r.error)
    return { ok: true, text: `Read ${r.read} email${r.read === 1 ? '' : 's'} from the last 3 years and found ${r.proposed} debt${r.proposed === 1 ? '' : 's'} to check${r.proposed ? '. They are waiting in Human Intelligence Hub → AI Approvals' : ''}${r.more ? '. More emails are still to read: press Find debts again' : ''}.` }
  }
  if (kind === 'email' && String(f.action || f.do) === 'find_debts') return moneyAction(email, 'debt_email', f)
  if (kind === 'email') {
    const { emailAction } = await import('@/lib/owner-money-mail')
    const r = await emailAction(email, String(f.action || f.do || 'scan'), f)
    return r.error ? fail(r.error) : { ok: true, text: r.text }
  }
  if (kind === 'debt') {
    const name = clip(f.name, 120); const balance = num(f.balance), orig = Number.isFinite(num(f.original_amount)) ? num(f.original_amount) : balance
    if (!name || !(balance >= 0)) return fail('Enter a name and the amount still owed.')
    const { data, error } = await db.from('owner_debts').insert({ owner_email: email, name, lender: clip(f.lender, 120), original_amount: Math.max(orig, balance), balance, apr: Math.max(0, num(f.apr) || 0), min_payment: Math.max(0, num(f.min_payment ?? f.min) || 0), due_day: Math.min(31, Math.max(1, Math.floor(num(f.due_day)))) || null, currency: curOk(f.currency), note: clip(f.note, 400) }).select('id').single()
    return error ? fail('Could not save that. Please try again.') : { ok: true, id: data.id, text: `${name} added (${money(balance, f.currency)} owed).` }
  }
  if (kind === 'payment') {
    const amount = num(f.amount); if (!(amount > 0)) return fail('Enter the amount you paid.')
    let q = db.from('owner_debts').select('*').eq('owner_email', email).is('closed_at', null)
    const { data: debts } = await q
    const want = String(f.debt_id || f.debt || f.name || '').trim().toLowerCase()
    const debt = (debts ?? []).find((x: any) => x.id === want || String(x.name).toLowerCase() === want) || (debts ?? []).find((x: any) => want && String(x.name).toLowerCase().includes(want))
    if (!debt) return fail('I could not find that debt. Check the name under My Money → Debts.')
    const paid = Math.min(amount, Number(debt.balance)), left = Number(debt.balance) - paid
    const { error } = await db.from('owner_debt_payments').insert({ owner_email: email, debt_id: debt.id, paid_on: day(f.date ?? f.paid_on), amount: paid, note: clip(f.note, 400) })
    if (error) return fail('Could not save that. Please try again.')
    await db.from('owner_debts').update({ balance: left, closed_at: left <= 0 ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', debt.id).eq('owner_email', email)
    return { ok: true, text: `${money(paid, debt.currency)} paid off ${debt.name}. ${left <= 0 ? 'It is now cleared.' : money(left, debt.currency) + ' left.'}` }
  }
  if (kind === 'goal') {
    const name = clip(f.name, 120); if (!name) return fail('Enter a name for the goal.')
    const target = num(f.target ?? f.target_amount)
    const { data, error } = await db.from('owner_savings_goals').insert({ owner_email: email, name, target_amount: Number.isFinite(target) ? target : null, currency: curOk(f.currency), target_date: /^\d{4}-\d{2}-\d{2}$/.test(String(f.target_date ?? f.date ?? '')) ? String(f.target_date ?? f.date) : null, note: clip(f.note, 400) }).select('id').single()
    return error ? fail('Could not save that. Please try again.') : { ok: true, id: data.id, text: `Savings goal "${name}" added.` }
  }
  if (kind === 'entry') {
    const amount = num(f.amount); if (!Number.isFinite(amount) || amount === 0) return fail('Enter an amount (use a minus sign to take money out).')
    const { data: goals } = await db.from('owner_savings_goals').select('id,name,currency').eq('owner_email', email).is('closed_at', null)
    const want = String(f.goal_id || f.goal || f.name || '').trim().toLowerCase()
    const goal = (goals ?? []).find((x: any) => x.id === want || String(x.name).toLowerCase() === want) || (goals ?? []).find((x: any) => want && String(x.name).toLowerCase().includes(want))
    if (!goal) return fail('I could not find that savings goal. Check the name under My Money → Savings.')
    const { error } = await db.from('owner_savings_entries').insert({ owner_email: email, goal_id: goal.id, entry_date: day(f.date ?? f.entry_date), amount, note: clip(f.note, 400) })
    return error ? fail('Could not save that. Please try again.') : { ok: true, text: `${money(Math.abs(amount), goal.currency)} ${amount > 0 ? 'added to' : 'taken from'} ${goal.name}.` }
  }
  if (kind === 'settings') {
    const budget = f.monthly_budget === '' || f.monthly_budget == null ? null : num(f.monthly_budget)
    const { error } = await db.from('owner_money_settings').upsert({ owner_email: email, base_currency: curOk(f.base_currency), monthly_budget: Number.isFinite(budget as number) ? budget : null, updated_at: new Date().toISOString() })
    return error ? fail('Could not save that. Please try again.') : { ok: true }
  }
  return fail('Unknown action.')
}

export async function moneyEdit(email: string, kind: string, id: string, f: Record<string, any>): Promise<R> {
  const t = new Date().toISOString()
  const tbl: Record<string, string> = { spend: 'owner_spending', debt: 'owner_debts', goal: 'owner_savings_goals' }
  if (!tbl[kind]) return fail('Unknown action.')
  const p: Record<string, any> = {}
  const set = (k: string, v: any) => { if (v !== undefined) p[k] = v }
  if (kind === 'spend') { if ('amount' in f) { const a = num(f.amount); if (!(a >= 0)) return fail('Enter an amount.'); p.amount = a } ; if ('date' in f) p.spent_on = day(f.date); if ('currency' in f) p.currency = curOk(f.currency); if ('category' in f) p.category = cat(f.category); if ('merchant' in f) p.merchant = clip(f.merchant, 120); if ('note' in f) p.note = clip(f.note, 400) }
  if (kind === 'debt') { if ('name' in f) { const n = clip(f.name, 120); if (!n) return fail('Enter a name.'); p.name = n }; for (const k of ['balance', 'original_amount', 'apr', 'min_payment']) if (k in f) { const v = num(f[k]); if (!(v >= 0)) return fail('Enter a number.'); p[k] = v }; if ('lender' in f) p.lender = clip(f.lender, 120); if ('due_day' in f) p.due_day = f.due_day ? Math.min(31, Math.max(1, Math.floor(num(f.due_day)))) || null : null; if ('currency' in f) p.currency = curOk(f.currency); if ('note' in f) p.note = clip(f.note, 400); if ('closed' in f) p.closed_at = f.closed ? t : null; if (p.balance !== undefined && p.balance > 0 && !('closed' in f)) p.closed_at = null }
  if (kind === 'goal') { if ('name' in f) { const n = clip(f.name, 120); if (!n) return fail('Enter a name.'); p.name = n }; if ('target' in f) { const v = num(f.target); p.target_amount = Number.isFinite(v) ? v : null }; if ('currency' in f) p.currency = curOk(f.currency); if ('target_date' in f) p.target_date = /^\d{4}-\d{2}-\d{2}$/.test(String(f.target_date || '')) ? f.target_date : null; if ('note' in f) p.note = clip(f.note, 400); if ('closed' in f) p.closed_at = f.closed ? t : null }
  set('updated_at', t)
  const { error } = await db.from(tbl[kind]).update(p).eq('id', id).eq('owner_email', email)
  return error ? fail('Could not save that. Please try again.') : { ok: true }
}

export async function moneyDelete(email: string, kind: string, id: string): Promise<R> {
  if (kind === 'payment') { // deleting a payment puts the money back on the debt
    const { data: p } = await db.from('owner_debt_payments').select('*').eq('id', id).eq('owner_email', email).maybeSingle()
    if (!p) return fail('Not found.')
    const { data: d } = await db.from('owner_debts').select('balance,original_amount').eq('id', p.debt_id).eq('owner_email', email).maybeSingle()
    await db.from('owner_debt_payments').delete().eq('id', id).eq('owner_email', email)
    if (d) await db.from('owner_debts').update({ balance: Math.min(Number(d.original_amount), Number(d.balance) + Number(p.amount)), closed_at: null, updated_at: new Date().toISOString() }).eq('id', p.debt_id).eq('owner_email', email)
    return { ok: true }
  }
  if (kind === 'import') { // undo one whole statement import (id = the import's batch id)
    if (!id) return fail('Not found.')
    const { data, error } = await db.from('owner_spending').delete().eq('owner_email', email).eq('import_batch', id).select('id')
    return error ? fail('Could not undo that import.') : { ok: true, text: `${(data ?? []).length} imported items removed.` }
  }
  const tbl: Record<string, string> = { spend: 'owner_spending', debt: 'owner_debts', goal: 'owner_savings_goals', entry: 'owner_savings_entries' }
  if (!tbl[kind]) return fail('Unknown action.')
  const { error } = await db.from(tbl[kind]).delete().eq('id', id).eq('owner_email', email)
  return error ? fail('Could not delete that.') : { ok: true }
}

// Plain-English summary for Ivy and The Holy Ghost (platform owner only)
export async function moneySummaryText(email: string) {
  const d = await loadMoney(email), r = await ratesPerGBP(), b = d.settings.base_currency, m = mk(new Date().toISOString())
  const sp = spendingSummary(d.spending, m, b, r, d.settings.monthly_budget, d.payments.map(p => ({ paid_on: p.paid_on, amount: p.amount, cur: d.debts.find(x => x.id === p.debt_id)?.currency || b })))
  const ds = debtSummary(d.debts, b, r), sv = savingsSummary(d.goals, d.entries, b, r)
  const pl = payoffPlan(d.debts, 0, 'avalanche', b, r, m)
  const L: string[] = [`Amounts in ${b}. These are the owner's PERSONAL figures: not company money, never mix them into Finance.`]
  L.push(`This month: spent ${money(sp.spent, b)} on ${sp.count} items, debt payments ${money(sp.debts, b)}${sp.change == null ? '' : `, ${sp.change >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(sp.change))}% on last month`}${sp.budget == null ? '' : `, budget left ${money(sp.budgetLeft ?? 0, b)}`}.`)
  const cats = Object.entries(sp.byCat).sort((a, c) => c[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${money(v, b)}`).join(', ')
  if (cats) L.push('Biggest categories: ' + cats + '.')
  L.push(`Debts: ${ds.count} active, ${money(ds.balance, b)} owed, minimum payments ${money(ds.minPayments, b)} a month, average rate ${ds.avgApr.toFixed(1)}%.`)
  for (const x of d.debts.filter(x => !x.closed_at)) L.push(`- ${x.name}${x.lender ? ' (' + x.lender + ')' : ''}: ${money(x.balance, x.currency)} left of ${money(x.original_amount, x.currency)}, ${x.apr}% APR, minimum ${money(x.min_payment, x.currency)}${x.due_day ? ', due day ' + x.due_day : ''}.`)
  if (pl.months != null && ds.count) L.push(`Paying only the minimums, debt-free in about ${pl.months} months (${pl.debtFree}), estimated interest ${money(pl.interest, b)}. An estimate: it assumes rates stay the same.`)
  try { const { emailStatus } = await import('@/lib/owner-money-mail'); const es = await emailStatus(email); L.push(es.on ? `Email receipts: ON, reading ${es.mailboxes.length} private mailbox(es); ${es.thisMonth.items} order(s) added from email this month. Shops, last 90 days: ` + es.shops.map((x: any) => (x.orders ? `${x.name} ${x.orders} order(s), ${Object.entries(x.spent).map(([c, v]) => `${v} ${c}`).join(' + ')}, last ${x.last}` : `${x.name} no orders`) + (x.latest ? ` (latest email ${String(x.latest.date).slice(0, 10)}: ${x.latest.subject})` : '')).join('; ') + '.' : 'Email receipts: OFF (left menu → Admin Personal → Dashboard → My Money → Spending → Email receipts reads Amazon, DHgate, AliExpress, Etsy, eBay and other store receipts from your own private Gmail).') } catch {}
  L.push(`Savings: ${money(sv.total, b)} saved across ${sv.goals.length} goal(s), averaging ${money(sv.monthlyRate, b)} a month over the last 3 months.`)
  for (const g of sv.goals) L.push(`- ${g.name}: ${money(g.saved, g.currency)}${g.target_amount ? ' of ' + money(Number(g.target_amount), g.currency) + ' (' + Math.round(g.pct ?? 0) + '%)' : ''}${g.target_date ? ', by ' + g.target_date : ''}.`)
  return L.join('\n')
}


// ---------- Statement import (CSV) ----------
// Preview first (nothing saved), then commit. The uploaded text is parsed and thrown away: only the tidy rows are saved.
// Safe to upload the same statement twice: rows already imported are skipped, and so are rows you had already typed in by hand.
export async function statementImport(email: string, text: string, o: { filename?: string; currency?: string; flip?: boolean; commit?: boolean; label?: string }) {
  if (!text || typeof text !== 'string') return { error: 'Choose a CSV statement to import.' } as any
  if (text.length > 3_000_000) return { error: 'That file is too big. Download a shorter period, for example 12 months, and try again.' } as any
  const base = (await db.from('owner_money_settings').select('base_currency').eq('owner_email', email).maybeSingle()).data?.base_currency
  const res = parseStatement(text, { currency: o.currency || base, flip: !!o.flip })
  if (res.error) return { error: res.error } as any
  if (res.rows.length > 6000) return { error: 'That file has more than 6,000 rows. Download a shorter period and try again.' } as any
  const dates = res.rows.map(x => x.date).sort()
  const from = dates[0], to = dates[dates.length - 1]
  let ex: any[] = []
  if (res.rows.length) {
    const { data } = await db.from('owner_spending').select('import_key, spent_on, amount, currency').eq('owner_email', email).gte('spent_on', shiftDay(from, -5)).lte('spent_on', shiftDay(to, 5)).limit(10000)
    ex = data ?? []
  }
  const haveKey = new Set(ex.filter(x => x.import_key).map(x => x.import_key as string))
  const mailRows = ex.filter(x => String(x.import_key ?? '').startsWith('mail:')).map(x => ({ t: new Date(x.spent_on + 'T00:00:00').getTime(), amount: Number(x.amount), cur: x.currency as string, used: false }))
  const manual = new Map<string, number>()
  for (const x of ex) if (!x.import_key && x.spent_on >= from && x.spent_on <= to) { const k = `${x.spent_on}|${Number(x.amount).toFixed(2)}|${x.currency}`; manual.set(k, (manual.get(k) || 0) + 1) }
  const fresh: typeof res.rows = []; let dupes = 0, handAdded = 0, fromEmail = 0
  for (const x of res.rows) {
    if (haveKey.has(x.key)) { dupes++; continue }
    const mk2 = `${x.date}|${x.amount.toFixed(2)}|${x.currency}`
    if ((manual.get(mk2) || 0) > 0) { manual.set(mk2, (manual.get(mk2) || 0) - 1); handAdded++; continue }
    const tw = mailRows.find(r => !r.used && r.cur === x.currency && Math.abs(r.amount - x.amount) < 0.01 && Math.abs(r.t - new Date(x.date + 'T00:00:00').getTime()) <= 5 * 864e5)
    if (tw) { tw.used = true; fromEmail++; continue }
    fresh.push(x)
  }
  const totals: Record<string, number> = {}; const cats: Record<string, number> = {}
  for (const x of fresh) { totals[x.currency] = Math.round(((totals[x.currency] || 0) + x.amount) * 100) / 100; cats[x.category] = (cats[x.category] || 0) + 1 }
  const out: any = {
    file: o.filename || 'statement.csv', read: res.read, direction: res.direction, warnings: res.warnings, from, to,
    counts: { new: fresh.length, alreadyImported: dupes, alreadyAddedByHand: handAdded, alreadyFromEmail: fromEmail, ...res.skipped },
    totals, categories: cats, sample: fresh.slice(0, 8).map(x => ({ date: x.date, merchant: x.merchant, category: x.category, amount: x.amount, currency: x.currency })),
  }
  if (!o.commit) return out
  if (!fresh.length) return { ...out, inserted: 0 }
  const batch = crypto.randomUUID(); const source = String(o.label || '').trim().slice(0, 80) || String(o.filename || '').slice(0, 80) || null
  let inserted = 0
  for (let i = 0; i < fresh.length; i += 400) {
    const chunk = fresh.slice(i, i + 400).map(x => ({ owner_email: email, spent_on: x.date, amount: x.amount, currency: x.currency, category: x.category, merchant: x.merchant, note: x.note, import_key: x.key, import_batch: batch, source }))
    const { data, error } = await db.from('owner_spending').upsert(chunk, { onConflict: 'owner_email,import_key', ignoreDuplicates: true }).select('id')
    if (error) return { error: 'Could not save the import. Nothing more was added, and you can undo what was.', batch, inserted } as any
    inserted += (data ?? []).length
  }
  return { ...out, inserted, batch }
}
