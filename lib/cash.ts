// Cash Safety: a 13-week look ahead at the company's cash, with early warning and a ranked list of ways out.
// PLATFORM OWNER VIEW ONLY. Server-only. Every route and tool that returns this must check isPlatformOwnerEmail.
// It never moves money. Figures come from the company's own records plus one number the owner types in
// (opening cash), because the portal has no bank balance feed. Nothing is estimated beyond what is labelled.
import { serviceClient as db } from '@/lib/admin-auth'
import { companySymbol } from '@/lib/company-currency-server'
import { isPlatformOwnerEmail } from '@/lib/platform-owner'

const DAY = 86400000
const iso = (d: Date) => d.toISOString().slice(0, 10)
const n = (v: any) => Number(v) || 0
const r0 = (v: number) => Math.round(v)
const paid = (s: any) => String(s ?? '').toLowerCase() === 'paid'

export async function cashSettings(biz: string) {
  const { data } = await db.from('cash_safety_settings').select('opening_cash,opening_date,min_runway_weeks,min_buffer,last_alert_at').eq('business_id', biz).maybeSingle()
  return { opening_cash: data?.opening_cash === null || data?.opening_cash === undefined ? null : n(data.opening_cash), opening_date: data?.opening_date ?? null, min_runway_weeks: data?.min_runway_weeks ?? 8, min_buffer: n(data?.min_buffer), last_alert_at: data?.last_alert_at ?? null }
}

export async function cashSafety(biz: string) {
  const st = await cashSettings(biz)
  const symbol = await companySymbol(biz).catch(() => '£')
  const today = new Date(); today.setUTCHours(0, 0, 0, 0)
  const end = new Date(today.getTime() + 91 * DAY)
  const wk = (d: string) => { const t = new Date(d + 'T00:00:00Z').getTime(); const i = Math.floor((t - today.getTime()) / (7 * DAY)); return i >= 0 && i < 13 ? i : -1 }
  const inn = Array(13).fill(0), out = Array(13).fill(0)
  const parts: Record<string, number> = {}
  const add = (arr: number[], i: number, amt: number, label: string) => { if (i < 0 || !amt) return; arr[i] += amt; parts[label] = (parts[label] ?? 0) + amt }

  const { data: props } = await db.from('properties').select('id').eq('user_id', biz)
  const pids = (props ?? []).map(p => p.id as string)
  const [hl, pay, bk, inv, mort, rec, pmM, estM, tix, projs] = await Promise.all([
    db.from('pm_head_leases').select('id,property_id,landlord_name,rent_payable,start_date,expiry_date').eq('user_id', biz),
    db.from('pm_rent_payments').select('property_id,tenant_id,amount,due_date,status').eq('user_id', biz).lte('due_date', iso(end)),
    pids.length ? db.from('bookings').select('total_amount,check_in').in('property_id', pids).eq('status', 'confirmed').gte('check_in', iso(today)).lte('check_in', iso(end)) : Promise.resolve({ data: [] as any[] }),
    db.from('invoices').select('total,due_date,status').eq('business_id', biz).in('status', ['sent', 'overdue']),
    db.from('pm_mortgages').select('monthly_payment,end_date').eq('user_id', biz),
    db.from('office_expenses').select('description,amount,date').eq('user_id', biz).eq('is_recurring', true).order('date', { ascending: false }),
    db.from('pm_maintenance').select('cost').eq('user_id', biz).gte('created_at', new Date(today.getTime() - 90 * DAY).toISOString()),
    db.from('estate_maintenance').select('cost').eq('user_id', biz).gte('created_at', new Date(today.getTime() - 90 * DAY).toISOString()),
    pids.length ? db.from('maintenance_tickets').select('cost').in('property_id', pids).gte('created_at', new Date(today.getTime() - 90 * DAY).toISOString()) : Promise.resolve({ data: [] as any[] }),
    db.from('dev_projects').select('name,status,total_budget,spent').eq('user_id', biz),
  ])
  const heads = (hl.data ?? []).filter(h => !h.expiry_date || h.expiry_date >= iso(today))
  const headProps = new Set((hl.data ?? []).map(h => h.property_id))

  // In: unpaid rent on master-leased homes (rent on managed homes belongs to owners), confirmed bookings at check-in, invoices at due date.
  const unpaid = (pay.data ?? []).filter(p => !paid(p.status) && headProps.has(p.property_id))
  for (const p of unpaid) if (p.due_date >= iso(today)) add(inn, wk(p.due_date), n(p.amount), 'Sublet rent due')
  for (const b of bk.data ?? []) add(inn, wk(b.check_in), n(b.total_amount), 'Booked stays')
  const overdueInv = (inv.data ?? []).filter(i => i.due_date && i.due_date < iso(today))
  for (const i of inv.data ?? []) if (i.due_date && i.due_date >= iso(today)) add(inn, wk(i.due_date), n(i.total), 'Invoices due')

  // Out: head lease rent, mortgages and recurring office costs monthly on their day; repairs at the 90-day weekly average.
  const monthly = (amt: number, dom: number, label: string, until?: string | null) => {
    for (let t = today.getTime(); t < end.getTime(); t += DAY) { const d = new Date(t); if (d.getUTCDate() === Math.min(dom, 28) && (!until || iso(d) <= until)) add(out, wk(iso(d)), amt, label) }
  }
  for (const h of heads) monthly(n(h.rent_payable), h.start_date ? new Date(h.start_date).getUTCDate() : 1, 'Head lease rent', h.expiry_date)
  for (const m of mort.data ?? []) monthly(n(m.monthly_payment), 1, 'Mortgages', m.end_date)
  const seen = new Set<string>(); const recurring: { name: string; monthly: number }[] = []
  for (const r of rec.data ?? []) { const k = String(r.description ?? '').trim().toLowerCase(); if (seen.has(k) || !r.date) continue; seen.add(k); recurring.push({ name: r.description || 'Recurring cost', monthly: n(r.amount) }); monthly(n(r.amount), new Date(r.date).getUTCDate(), 'Recurring office costs') }
  const repairs = [...(pmM.data ?? []), ...(estM.data ?? []), ...(tix.data ?? [])].reduce((t, x) => t + n(x.cost), 0)
  for (let i = 0; i < 13; i++) add(out, i, repairs / 13, 'Repairs (90-day average)')

  const hasOpening = st.opening_cash !== null
  let bal = st.opening_cash ?? 0
  const weeks = inn.map((_, i) => { bal += inn[i] - out[i]; return { week: i + 1, start: iso(new Date(today.getTime() + i * 7 * DAY)), in: r0(inn[i]), out: r0(out[i]), net: r0(inn[i] - out[i]), balance: hasOpening ? r0(bal) : null } })
  const breach = hasOpening ? weeks.findIndex(w => (w.balance as number) < st.min_buffer) : -1
  const lowest = hasOpening ? Math.min(...weeks.map(w => w.balance as number)) : null
  const status: 'setup' | 'ok' | 'watch' | 'danger' = !hasOpening ? 'setup' : breach === -1 ? 'ok' : breach + 1 <= st.min_runway_weeks ? 'danger' : 'watch'
  const staleDays = st.opening_date ? Math.floor((today.getTime() - new Date(st.opening_date + 'T00:00:00Z').getTime()) / DAY) : null

  // Ways out, ranked: fast money first, then slower levers. Amounts are what the records show, not promises.
  const arrears = (pay.data ?? []).filter(p => !paid(p.status) && p.due_date < iso(today) && headProps.has(p.property_id))
  const live = (projs.data ?? []).filter(p => !/completed|cancelled/i.test(String(p.status)))
  const devLeft = live.reduce((t, p) => t + Math.max(0, n(p.total_budget) - n(p.spent)), 0)
  const headMonthly = heads.reduce((t, h) => t + n(h.rent_payable), 0)
  const recMonthly = recurring.reduce((t, r) => t + r.monthly, 0)
  const levers = [
    { key: 'invoices', speed: 'Days', title: 'Collect overdue invoices', amount: r0(overdueInv.reduce((t, i) => t + n(i.total), 0)), detail: `${overdueInv.length} invoice${overdueInv.length === 1 ? '' : 's'} past due. Chase drafts appear in The Holy Trinity → Approvals.` },
    { key: 'arrears', speed: 'Days', title: 'Collect rent arrears on master-leased homes', amount: r0(arrears.reduce((t, p) => t + n(p.amount), 0)), detail: `${arrears.length} unpaid payment${arrears.length === 1 ? '' : 's'}. A person calls the tenant.` },
    { key: 'recurring', speed: 'Weeks', title: 'Trim or pause recurring office costs', amount: r0(recMonthly), detail: recurring.length ? `A month of: ${recurring.slice(0, 5).map(r => `${r.name} ${symbol}${r0(r.monthly)}`).join(', ')}.` : 'No recurring costs are recorded.' },
    { key: 'dev', speed: 'Weeks', title: 'Pause or phase uncommitted development spend', amount: r0(devLeft), detail: `Budget not yet spent on ${live.length} live project${live.length === 1 ? '' : 's'}. Check what is already contracted before pausing.` },
    { key: 'leases', speed: 'Months', title: 'Renegotiate or exit head leases', amount: r0(headMonthly), detail: `${heads.length} head lease${heads.length === 1 ? '' : 's'} payable a month. Terms are contracts, so a person negotiates.` },
  ].filter(l => l.amount > 0)
  const gap = hasOpening ? Math.max(0, st.min_buffer - (lowest as number)) : null
  const fast = levers.filter(l => l.speed === 'Days').reduce((t, l) => t + l.amount, 0)

  return { symbol, status, settings: st, staleDays, weeks, lowest, breachWeek: breach === -1 ? null : breach + 1, gap, fastLeversTotal: fast, levers,
    sources: Object.entries(parts).map(([label, amount]) => ({ label, amount: r0(amount) })),
    notes: ['Opening cash is the figure you enter, as at the date you give. Update it regularly; the forecast is only as current as that number.', 'Rent counts only for master-leased homes. Rent on managed homes belongs to owners, and management fee income is not recorded separately, so it is left out. This makes the forecast cautious.', 'Bookings count at check-in. Costs not recorded in the portal are not included.', 'It never moves money. Chasing, trimming and renegotiating are your decisions.'] }
}

export async function cashSummaryText(biz: string): Promise<string> {
  const c = await cashSafety(biz); const s = c.symbol
  if (c.status === 'setup') return 'Cash Safety is not set up: no opening cash has been entered yet (left menu → NOVOURQ Internal → Cash Safety).'
  const head = c.status === 'ok' ? 'Cash is safe for the next 13 weeks.' : `Cash falls below the safety buffer in week ${c.breachWeek} (${c.status === 'danger' ? 'DANGER' : 'watch'}).`
  return `Cash Safety (owner only). ${head} Lowest projected balance ${s}${c.lowest}; shortfall against the buffer ${s}${c.gap}. Fast levers total ${s}${c.fastLeversTotal}. Ways out, fastest first:\n${c.levers.map(l => `- ${l.title} (${l.speed}): ${s}${l.amount}. ${l.detail}`).join('\n')}\n${c.notes[0]}`
}

// Daily: email the owner (only) if cash is in danger or a breach is coming. Not stored in shared Trinity tables.
export async function cashWatch(biz: string) {
  let email = ''
  try { email = (await db.auth.admin.getUserById(biz)).data.user?.email ?? '' } catch { return }
  if (!isPlatformOwnerEmail(email)) return
  const c = await cashSafety(biz)
  if (c.status !== 'danger' && c.status !== 'watch') return
  const gapDays = c.status === 'danger' ? 3 : 7
  if (c.settings.last_alert_at && Date.now() - new Date(c.settings.last_alert_at).getTime() < gapDays * DAY) return
  const { sendEmail } = await import('./send-email')
  const { SITE_URL } = await import('./brand')
  const s = c.symbol
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5"><p><b>Cash Safety: ${c.status === 'danger' ? 'danger' : 'watch'}</b></p><p>Projected cash falls below your safety buffer in week ${c.breachWeek}. Lowest projected balance ${s}${c.lowest}; shortfall ${s}${c.gap}.</p><p>Fastest ways out: ${c.levers.filter(l => l.speed === 'Days').map(l => `${l.title} (${s}${l.amount})`).join('; ') || 'none recorded'}.</p><p><a href="${SITE_URL}/staff-centre/cash-safety">Open Cash Safety</a></p></div>`
  await sendEmail(email, `Cash Safety: ${c.status === 'danger' ? 'danger' : 'watch'}, cash below buffer in week ${c.breachWeek}`, html, undefined, (await (await import('./dept-route')).deptRoute(biz, 'finance')).from).catch(() => {})
  await db.from('cash_safety_settings').upsert({ business_id: biz, last_alert_at: new Date().toISOString() }, { onConflict: 'business_id' })
}
