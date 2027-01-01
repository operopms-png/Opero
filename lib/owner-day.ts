// My Day (Admin Personal): the owner's own day-to-day dashboard. Server side. Owner login only (requireOwner).
// It READS the same sources as the rest of the portal (CRM tasks, meetings, My Money, Notes) so nothing is counted twice,
// and it owns one thing: the daily routine checklist (owner_routine, owner_routine_done), keyed to the owner's sign-in email.
import { serviceClient as db } from '@/lib/admin-auth'
import { ratesPerGBP } from '@/lib/currency'
import { loadMoney } from '@/lib/owner-money'
import { debtSummary, money, mk, spendingSummary } from '@/lib/owner-money-calc'

const clip = (v: any, n = 120) => String(v ?? '').trim().slice(0, n)
const todayStr = () => new Date().toISOString().slice(0, 10)

export async function loadDay(email: string, biz: string) {
  const today = todayStr(), m = mk(today)
  const dayStart = today + 'T00:00:00.000Z', dayEnd = new Date(new Date(dayStart).getTime() + 864e5).toISOString()
  const [tasks, meets, routine, done, notes, mon, rates] = await Promise.all([
    db.from('crm_tasks').select('id,title,due_date,priority,status,module').eq('user_id', biz).neq('status', 'completed').lte('due_date', today).order('due_date').limit(25),
    db.from('meetings').select('id,title,attendee_name,topic,scheduled_at,status').eq('user_id', biz).gte('scheduled_at', dayStart).lt('scheduled_at', dayEnd).order('scheduled_at').limit(20),
    db.from('owner_routine').select('id,title,sort').eq('owner_email', email).order('sort').order('created_at'),
    db.from('owner_routine_done').select('routine_id').eq('owner_email', email).eq('done_on', today),
    db.from('platform_notes').select('id,body,pinned,updated_at').eq('owner_email', email).order('pinned', { ascending: false }).order('updated_at', { ascending: false }).limit(4),
    loadMoney(email), ratesPerGBP(),
  ])
  const sp = spendingSummary(mon.spending, m, mon.settings.base_currency, rates, mon.settings.monthly_budget, [])
  const ds = debtSummary(mon.debts, mon.settings.base_currency, rates)
  const doneIds = new Set((done.data ?? []).map((x: any) => x.routine_id))
  return {
    today,
    tasks: tasks.data ?? [],
    meetings: (meets.data ?? []).filter((x: any) => x.status !== 'cancelled'),
    routine: (routine.data ?? []).map((r: any) => ({ id: r.id, title: r.title, done: doneIds.has(r.id) })),
    notes: (notes.data ?? []).map((n: any) => ({ id: n.id, body: String(n.body ?? '').slice(0, 200), pinned: n.pinned })),
    debts: mon.debts.filter(x => !x.closed_at && x.balance > 0).sort((a, b) => b.apr - a.apr).map(x => ({ id: x.id, name: x.name, balance: x.balance, original: x.original_amount, apr: x.apr, min: x.min_payment, due_day: x.due_day, currency: x.currency })),
    money: { cur: mon.settings.base_currency, spent: sp.out, budget: mon.settings.monthly_budget, budgetLeft: sp.budgetLeft ?? null, debt: ds.balance, minPayments: ds.minPayments },
  }
}

type R = { ok?: true; error?: string; text?: string }
export async function dayAction(email: string, kind: string, f: Record<string, any>): Promise<R> {
  if (kind === 'routine_add') {
    const title = clip(f.title); if (!title) return { error: 'Enter what to add to your daily routine.' }
    const { count } = await db.from('owner_routine').select('id', { count: 'exact', head: true }).eq('owner_email', email)
    if ((count ?? 0) >= 40) return { error: 'Your routine already has 40 items. Remove one first.' }
    const { error } = await db.from('owner_routine').insert({ owner_email: email, title, sort: (count ?? 0) })
    return error ? { error: 'Could not save that. Please try again.' } : { ok: true, text: `${title} added to your daily routine.` }
  }
  if (kind === 'routine_done' || kind === 'routine_undo') {
    let id = clip(f.id, 60)
    if (!id && f.title) { const { data } = await db.from('owner_routine').select('id,title').eq('owner_email', email); id = (data ?? []).find((r: any) => r.title.toLowerCase().includes(clip(f.title).toLowerCase()))?.id ?? '' }
    if (!id) return { error: 'I could not find that routine item.' }
    const own = await db.from('owner_routine').select('id,title').eq('id', id).eq('owner_email', email).maybeSingle()
    if (!own.data) return { error: 'I could not find that routine item.' }
    if (kind === 'routine_undo') await db.from('owner_routine_done').delete().eq('routine_id', id).eq('owner_email', email).eq('done_on', todayStr())
    else await db.from('owner_routine_done').upsert({ routine_id: id, owner_email: email, done_on: todayStr() }, { onConflict: 'routine_id,done_on' })
    return { ok: true, text: kind === 'routine_undo' ? `${own.data.title} unticked.` : `${own.data.title} ticked off for today.` }
  }
  if (kind === 'debt_pay') { // logs a payment through My Money so the balance and payoff plan stay the single source
    const { moneyAction } = await import('@/lib/owner-money')
    const r = await moneyAction(email, 'payment', { debt_id: String(f.id || ''), amount: f.amount })
    return r.error ? { error: r.error } : { ok: true, text: r.text }
  }
  if (kind === 'routine_remove') {
    const { error } = await db.from('owner_routine').delete().eq('id', clip(f.id, 60)).eq('owner_email', email)
    return error ? { error: 'Could not remove that.' } : { ok: true, text: 'Removed from your daily routine.' }
  }
  return { error: 'Unknown My Day action.' }
}

export async function daySummaryText(email: string, biz: string) {
  const d = await loadDay(email, biz)
  const L: string[] = [`Today is ${d.today}.`]
  L.push(d.meetings.length ? 'Meetings today: ' + d.meetings.map((x: any) => `${new Date(x.scheduled_at).toISOString().slice(11, 16)} ${x.attendee_name || x.title || 'meeting'}${x.topic ? ' (' + x.topic + ')' : ''}`).join('; ') : 'No meetings today.')
  L.push(d.tasks.length ? `Tasks due or overdue (${d.tasks.length}): ` + d.tasks.slice(0, 10).map((t: any) => `${t.title} (${t.due_date || 'no date'})`).join('; ') : 'No tasks due or overdue.')
  L.push(d.routine.length ? 'Daily routine: ' + d.routine.map(r => `${r.title} [${r.done ? 'done' : 'not done'}]`).join('; ') : 'No daily routine set up yet.')
  if (d.debts.length) L.push('Debts: ' + d.debts.map(x => `${x.name} ${money(x.balance, x.currency)} left at ${x.apr}%${x.min ? ', minimum ' + money(x.min, x.currency) : ''}${x.due_day ? ', due day ' + x.due_day : ''}`).join('; '))
  L.push(`Money this month: ${money(d.money.spent, d.money.cur)} out${d.money.budget ? ` of a ${money(d.money.budget, d.money.cur)} budget` : ''}; debt still owed ${money(d.money.debt, d.money.cur)}.`)
  return L.join('\n')
}
