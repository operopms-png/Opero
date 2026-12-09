// Group Performance and Group Finance: the company's divisions side by side, from its own records only.
// Server-only. Nothing is estimated beyond what is labelled. A division with no recorded figures says so.
import { serviceClient as db } from '@/lib/admin-auth'
import { companySymbol } from '@/lib/company-currency-server'

const day = (off = 0) => new Date(Date.now() + off * 86400000).toISOString().slice(0, 10)
const sum = (rows: any[] | null | undefined, f: (r: any) => any) => (rows ?? []).reduce((t, r) => t + (Number(f(r)) || 0), 0)
const r2 = (n: number) => Math.round(n * 100) / 100

export type Measure = { label: string; value: string | number | null; money?: boolean }
export type Division = { key: string; name: string; measures: Measure[]; attention: number; note?: string }

export async function groupOverview(biz: string) {
  const since = day(-90), sinceTs = since + 'T00:00:00Z'
  const symbol = await companySymbol(biz).catch(() => '£')
  const { data: props } = await db.from('properties').select('id').eq('user_id', biz)
  const pids = (props ?? []).map(p => p.id as string)

  const [bookings, tickets, pmPay, pmMaint, estMaint, estTx, estExp, officeExp, headLeases, leases, projects, units, milestones, invoices, signals] = await Promise.all([
    pids.length ? db.from('bookings').select('total_amount,check_in,check_out,status').in('property_id', pids).gte('check_in', since) : Promise.resolve({ data: [] as any[] }),
    pids.length ? db.from('maintenance_tickets').select('cost').in('property_id', pids).gte('created_at', sinceTs) : Promise.resolve({ data: [] as any[] }),
    db.from('pm_rent_payments').select('amount,due_date,paid_date,status').eq('user_id', biz).gte('due_date', since),
    db.from('pm_maintenance').select('cost').eq('user_id', biz).gte('created_at', sinceTs),
    db.from('estate_maintenance').select('cost').eq('user_id', biz).gte('created_at', sinceTs),
    db.from('estate_transactions').select('amount,type,date').eq('user_id', biz).gte('date', since),
    db.from('estate_expenses').select('amount').eq('user_id', biz).gte('date', since),
    db.from('office_expenses').select('amount').eq('user_id', biz).gte('date', since),
    db.from('pm_head_leases').select('property_id,rent_payable,expiry_date').eq('user_id', biz),
    db.from('pm_leases').select('property_id,monthly_rent,status').eq('user_id', biz),
    db.from('dev_projects').select('id,status,total_budget,spent').eq('user_id', biz),
    db.from('dev_units').select('status').eq('user_id', biz),
    db.from('dev_milestones').select('status,due_date').eq('user_id', biz),
    db.from('invoices').select('total,status,due_date').eq('business_id', biz).in('status', ['sent', 'overdue']),
    db.from('trinity_signals').select('kind,severity').eq('business_id', biz).eq('status', 'open'),
  ])

  const sigs = signals.data ?? []
  const attn = (kinds: string[]) => sigs.filter(s => kinds.includes(s.kind) && s.severity !== 'info').length

  // Vacation Rentals
  const stays = (bookings.data ?? []).filter(b => b.status === 'confirmed')
  const nights = stays.reduce((t, b) => t + Math.max(0, Math.round((new Date(b.check_out).getTime() - new Date(b.check_in).getTime()) / 86400000)), 0)
  const vrRev = sum(stays, b => b.total_amount), vrMaint = sum(tickets.data, t => t.cost)
  const vr: Division = { key: 'vr', name: 'Vacation Rentals', attention: attn(['booking_gap', 'cancellations', 'owner_report_overdue', 'repeat_repairs']), measures: [
    { label: 'Booked revenue', value: r2(vrRev), money: true }, { label: 'Nights booked', value: nights }, { label: 'Cancellations', value: (bookings.data ?? []).filter(b => b.status === 'cancelled').length }, { label: 'Repair costs', value: r2(vrMaint), money: true }] }

  // Management for Fee
  const pay = pmPay.data ?? []
  const collected = sum(pay.filter(p => String(p.status).toLowerCase() === 'paid'), p => p.amount)
  const arrears = sum(pay.filter(p => String(p.status).toLowerCase() !== 'paid' && p.due_date < day(0)), p => p.amount)
  const mff: Division = { key: 'pm', name: 'Management for Fee', attention: attn(['arrears_trend']), note: 'Rent collected belongs to owners. Your management fee income is not derived here.', measures: [
    { label: 'Rent collected for owners', value: r2(collected), money: true }, { label: 'Rent in arrears', value: r2(arrears), money: true }, { label: 'Repair costs', value: r2(sum(pmMaint.data, m => m.cost)), money: true }] }

  // Master Leasing
  const hl = headLeases.data ?? []; const hlIds = new Set(hl.map(h => h.property_id))
  const payable = sum(hl, h => h.rent_payable)
  const subIncome = sum((leases.data ?? []).filter(l => hlIds.has(l.property_id) && !/ended|terminated|expired/i.test(String(l.status ?? ''))), l => l.monthly_rent)
  const ml: Division = { key: 'ml', name: 'Master Leasing', attention: attn(['lease_expiry']), measures: [
    { label: 'Head leases', value: hl.length }, { label: 'Rent payable a month', value: r2(payable), money: true }, { label: 'Tenant rent a month on those homes', value: r2(subIncome), money: true },
    { label: 'Monthly margin', value: hl.length ? r2(subIncome - payable) : null, money: true }, { label: 'Ending in 90 days', value: hl.filter(h => h.expiry_date && h.expiry_date >= day(0) && h.expiry_date <= day(90)).length }] }

  // Estate Agency
  const tx = estTx.data ?? []
  const inc = sum(tx.filter(t => /income|credit|in/i.test(String(t.type))), t => t.amount), out = sum(tx.filter(t => !/income|credit|in/i.test(String(t.type))), t => t.amount) + sum(estExp.data, e => e.amount)
  const ea: Division = { key: 'ea', name: 'Estate Agency', attention: 0, measures: tx.length || (estExp.data ?? []).length ? [{ label: 'Income recorded', value: r2(inc), money: true }, { label: 'Costs recorded', value: r2(out), money: true }, { label: 'Repair costs', value: r2(sum(estMaint.data, m => m.cost)), money: true }] : [{ label: 'Transactions recorded', value: 0 }] }

  // Property Development
  const pr = (projects.data ?? []).filter(p => !/completed|cancelled/i.test(String(p.status)))
  const budget = sum(pr, p => p.total_budget), spent = sum(pr, p => p.spent)
  const un = units.data ?? []
  const dev: Division = { key: 'dev', name: 'Property Development', attention: attn(['dev_delay', 'dev_over_budget']), measures: [
    { label: 'Live projects', value: pr.length }, { label: 'Budget', value: r2(budget), money: true }, { label: 'Spent', value: r2(spent), money: true }, { label: 'Spent of budget', value: budget ? `${Math.round((spent / budget) * 100)}%` : null },
    { label: 'Units reserved or sold', value: un.filter(u => !/available|planned|under construction|^$/i.test(String(u.status ?? ''))).length }, { label: 'Milestones late', value: (milestones.data ?? []).filter(m => m.status !== 'completed' && m.due_date && m.due_date < day(0)).length }] }

  const divisions = [vr, mff, ml, ea, dev]
  const first = [...divisions].filter(d => d.attention > 0).sort((a, b) => b.attention - a.attention).map(d => ({ name: d.name, attention: d.attention }))

  const finance = {
    in: [{ label: 'Vacation rental bookings', value: r2(vrRev) }, { label: 'Estate agency income', value: r2(inc) }, { label: 'Sublet rent on master-leased homes (3 months, from current leases)', value: r2(subIncome * 3) }],
    out: [{ label: 'Head lease rent (3 months, from current leases)', value: r2(payable * 3) }, { label: 'Repairs (all divisions)', value: r2(vrMaint + sum(pmMaint.data, m => m.cost) + sum(estMaint.data, m => m.cost)) }, { label: 'Office expenses', value: r2(sum(officeExp.data, e => e.amount)) }, { label: 'Estate agency costs', value: r2(out) }, { label: 'Development spend to date (live projects)', value: r2(spent) }],
    owed: [{ label: 'Invoices outstanding', value: r2(sum(invoices.data, i => i.total)) }, { label: 'Rent in arrears', value: r2(arrears) }],
  }
  const totalIn = sum(finance.in, x => x.value), totalOut = sum(finance.out, x => x.value)
  return { symbol, window_days: 90, divisions, first, finance: { ...finance, totalIn: r2(totalIn), totalOut: r2(totalOut), net: r2(totalIn - totalOut) },
    notes: ['Every figure comes from records in this portal. Where a division records no income, its figure is missing, not zero profit.', 'Bases differ between divisions, so they are shown side by side, not ranked by profit.', 'Amounts are in the company currency; mixed currencies are not converted.'] }
}

export async function groupSummaryText(biz: string): Promise<string> {
  const g = await groupOverview(biz)
  const line = (d: Division) => `${d.name}: ` + d.measures.map(m => `${m.label} ${m.value === null ? 'n/a' : m.money ? g.symbol + m.value : m.value}`).join('; ') + (d.attention ? ` (${d.attention} needing attention)` : '')
  return `Group performance, last ${g.window_days} days:\n${g.divisions.map(line).join('\n')}\nLook first at: ${g.first.length ? g.first.map(f => `${f.name} (${f.attention})`).join(', ') : 'nothing flagged'}.\nGroup finance: in ${g.symbol}${g.finance.totalIn}, out ${g.symbol}${g.finance.totalOut}, net ${g.symbol}${g.finance.net}. Outstanding invoices ${g.symbol}${g.finance.owed[0].value}; rent arrears ${g.symbol}${g.finance.owed[1].value}.\n${g.notes.join(' ')}`
}
