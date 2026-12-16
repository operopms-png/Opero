// My Money (Platform Owner): the sums, shared by the page and the AI so they always agree.
// Pure functions only (no database), so the browser can use them too. Debt payoff figures are ESTIMATES:
// they assume the rate stays the same and interest is added monthly (APR / 12).
export type Cur = 'GBP' | 'USD' | 'JMD' | 'EUR' | 'AED' | 'CAD'
export type Rates = Record<Cur, number> // units per £1
export const SYM: Record<Cur, string> = { GBP: '£', USD: '$', JMD: 'J$', EUR: '€', AED: 'AED ', CAD: 'C$' }
export const CATEGORIES = ['Housing', 'Bills', 'Food', 'Transport', 'Shopping', 'Subscriptions', 'Health', 'Travel', 'Entertainment', 'Business', 'Other']
export type Spend = { id: string; spent_on: string; amount: number; currency: string; category: string; merchant: string | null; note: string | null; source?: string | null; import_batch?: string | null; import_key?: string | null }
export type Debt = { id: string; name: string; lender: string | null; original_amount: number; balance: number; apr: number; min_payment: number; due_day: number | null; currency: string; note: string | null; closed_at: string | null }
export type Pay = { id: string; debt_id: string; paid_on: string; amount: number; note: string | null }
export type Goal = { id: string; name: string; target_amount: number | null; currency: string; target_date: string | null; note: string | null; closed_at: string | null }
export type Entry = { id: string; goal_id: string; entry_date: string; amount: number; note: string | null }

export const curOk = (c: any): Cur => (['GBP', 'USD', 'JMD', 'EUR', 'AED', 'CAD'].includes(c) ? c : 'GBP')
export const conv = (v: number, from: string, to: string, r: Rates) => (Number(v) || 0) / (r[curOk(from)] || 1) * (r[curOk(to)] || 1)
export const money = (v: number, cur: string) => {
  const c = curOk(cur), n = Math.abs(v)
  return (v < 0 ? '-' : '') + SYM[c] + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
}
export const mk = (d: string) => String(d).slice(0, 7)
export const addMonths = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7) }

export function spendingSummary(rows: Spend[], month: string, base: string, r: Rates, budget: number | null, debtPaid: { paid_on: string; amount: number; cur: string }[] = []) {
  const inMonth = (m: string) => rows.filter(x => mk(x.spent_on) === m)
  const tot = (xs: Spend[]) => xs.reduce((s, x) => s + conv(x.amount, x.currency, base, r), 0)
  const debtIn = (m: string) => debtPaid.filter(p => mk(p.paid_on) === m).reduce((s, p) => s + conv(p.amount, p.cur, base, r), 0)
  const cur = inMonth(month), prev = inMonth(addMonths(month, -1))
  const byCat: Record<string, number> = {}
  for (const x of cur) byCat[x.category || 'Other'] = (byCat[x.category || 'Other'] || 0) + conv(x.amount, x.currency, base, r)
  const spent = tot(cur), debts = debtIn(month), spentPrev = tot(prev), debtsPrev = debtIn(addMonths(month, -1))
  const trend = [-5, -4, -3, -2, -1, 0].map(n => { const m = addMonths(month, n); return { month: m, spending: tot(inMonth(m)), debts: debtIn(m) } })
  const now = new Date(), isNow = mk(now.toISOString()) === month
  const days = isNow ? now.getDate() : new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
  const top = [...cur].sort((a, b) => conv(b.amount, b.currency, base, r) - conv(a.amount, a.currency, base, r)).slice(0, 5)
  return { spent, debts, out: spent + debts, prevOut: spentPrev + debtsPrev, change: spentPrev + debtsPrev ? ((spent + debts) / (spentPrev + debtsPrev) - 1) * 100 : null, byCat, perDay: days ? spent / days : 0, count: cur.length, top, trend, budgetLeft: budget == null ? null : budget - spent, budget }
}

export function debtSummary(debts: Debt[], base: string, r: Rates) {
  const act = debts.filter(d => !d.closed_at && d.balance > 0)
  const bal = act.reduce((s, d) => s + conv(d.balance, d.currency, base, r), 0)
  const orig = debts.reduce((s, d) => s + conv(d.original_amount, d.currency, base, r), 0)
  const min = act.reduce((s, d) => s + conv(d.min_payment, d.currency, base, r), 0)
  const wapr = bal ? act.reduce((s, d) => s + d.apr * conv(d.balance, d.currency, base, r), 0) / bal : 0
  return { count: act.length, balance: bal, original: orig, paidOff: Math.max(0, orig - bal), minPayments: min, avgApr: wapr }
}

export type Plan = { months: number | null; interest: number; debtFree: string | null; order: { id: string; name: string; month: number }[]; capped: boolean; stuck: boolean }
// strategy: avalanche = highest rate first (least interest), snowball = smallest balance first (quick wins)
export function payoffPlan(debts: Debt[], extra: number, strategy: 'avalanche' | 'snowball', base: string, r: Rates, startMonth: string): Plan {
  const d = debts.filter(x => !x.closed_at && x.balance > 0).map(x => ({ id: x.id, name: x.name, bal: conv(x.balance, x.currency, base, r), apr: x.apr, min: conv(x.min_payment, x.currency, base, r) }))
  if (!d.length) return { months: 0, interest: 0, debtFree: startMonth, order: [], capped: false, stuck: false }
  const order: Plan['order'] = []; let interest = 0, m = 0
  const pool = d.reduce((s, x) => s + x.min, 0) + Math.max(0, extra)
  if (pool <= 0) return { months: null, interest: 0, debtFree: null, order: [], capped: false, stuck: true }
  while (d.some(x => x.bal > 0.005) && m < 600) {
    m++
    for (const x of d) if (x.bal > 0) { const i = x.bal * x.apr / 1200; x.bal += i; interest += i }
    let left = pool
    const live = d.filter(x => x.bal > 0.005)
    for (const x of live) { const p = Math.min(x.bal, x.min); x.bal -= p; left -= p }
    const pri = [...live].sort((a, b) => strategy === 'avalanche' ? b.apr - a.apr || a.bal - b.bal : a.bal - b.bal)
    for (const x of pri) { if (left <= 0) break; const p = Math.min(x.bal, left); x.bal -= p; left -= p }
    for (const x of d) if (x.bal <= 0.005 && x.bal > -1 && !order.some(o => o.id === x.id)) { x.bal = 0; order.push({ id: x.id, name: x.name, month: m }) }
  }
  const stuck = d.some(x => x.bal > 0.005)
  return { months: stuck ? null : m, interest, debtFree: stuck ? null : addMonths(startMonth, m), order, capped: m >= 600, stuck }
}

export function savingsSummary(goals: Goal[], entries: Entry[], base: string, r: Rates) {
  const per = goals.filter(g => !g.closed_at).map(g => {
    const saved = entries.filter(e => e.goal_id === g.id).reduce((s, e) => s + Number(e.amount), 0)
    const pct = g.target_amount ? Math.max(0, Math.min(100, saved / Number(g.target_amount) * 100)) : null
    return { ...g, saved, pct }
  })
  const total = per.reduce((s, g) => s + conv(g.saved, g.currency, base, r), 0)
  const now = new Date()
  const last3 = [0, 1, 2].map(n => addMonths(mk(now.toISOString()), -n))
  const rate = entries.filter(e => last3.includes(mk(e.entry_date))).reduce((s, e) => { const g = goals.find(x => x.id === e.goal_id); return s + conv(Number(e.amount), g?.currency || base, base, r) }, 0) / 3
  return { goals: per, total, monthlyRate: rate }
}
