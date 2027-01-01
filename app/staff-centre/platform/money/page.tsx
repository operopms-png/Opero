'use client'
// Platform Owner → My Money: the owner's PERSONAL spending, debts and savings. Owner login only.
// Private to the owner's sign-in (tables owner_*), never counted in any company's Finance figures.
// Tabs: Overview · Spending · Debts (with a payoff plan) · Savings goals. Refreshes itself every 30 seconds.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { C, CrmPage, CrmHeader, Body, Loading, Empty, Stat, Modal, btn, input, label } from '../../../../components/crm/Page'
import { ownerFetch } from '../../../../lib/platform-fetch'
import StatementImport from '../../../../components/money/StatementImport'
import EmailReceipts from '../../../../components/money/EmailReceipts'
import { CATEGORIES, SYM, addMonths, conv, curOk, debtSummary, money, mk, payoffPlan, savingsSummary, spendingSummary, type Debt, type Entry, type Goal, type Pay, type Rates, type Spend } from '../../../../lib/owner-money-calc'

type Data = { settings: { base_currency: string; monthly_budget: number | null }; spending: Spend[]; debts: Debt[]; payments: Pay[]; goals: Goal[]; entries: Entry[]; rates: Rates }
type Field = { k: string; l: string; type?: 'text' | 'number' | 'date' | 'select' | 'area'; options?: string[]; ph?: string; half?: boolean }
const CURS = ['GBP', 'USD', 'JMD', 'EUR', 'AED', 'CAD']
const today = () => new Date().toISOString().slice(0, 10)
const monthName = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + C.border, borderRadius: 8, padding: '16px 18px' }
const h3: React.CSSProperties = { fontSize: 14, fontWeight: 600, color: C.ink, margin: '0 0 12px' }
const grid = (n: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit,minmax(${n}px,1fr))`, gap: 12 })

function Bar({ pct, color = C.brown }: { pct: number; color?: string }) {
  return <div style={{ height: 8, borderRadius: 4, background: '#EAF3FC' }}><div style={{ height: 8, borderRadius: 4, width: Math.max(0, Math.min(100, pct)) + '%', background: color }} /></div>
}

function FormModal({ title, fields, init, onSave, onClose, saveLabel = 'Save', note }: { title: string; fields: Field[]; init: Record<string, any>; onSave: (v: Record<string, any>) => Promise<string | null>; onClose: () => void; saveLabel?: string; note?: string }) {
  const [v, setV] = useState<Record<string, any>>(init)
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); setErr(''); const e = await onSave(v); setBusy(false); if (e) setErr(e); else onClose() }
  return (
    <Modal title={title} onClose={onClose} width={500}>
      {note && <div style={{ fontSize: 13, color: C.muted, marginBottom: 12, lineHeight: 1.5 }}>{note}</div>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        {fields.map(f => (
          <div key={f.k} style={{ flex: f.half ? '1 1 200px' : '1 1 100%' }}>
            <label style={label}>{f.l}</label>
            {f.type === 'select' ? <select style={input} value={v[f.k] ?? ''} onChange={e => setV({ ...v, [f.k]: e.target.value })}>{f.options!.map(o => <option key={o}>{o}</option>)}</select>
              : f.type === 'area' ? <textarea style={{ ...input, minHeight: 60 }} value={v[f.k] ?? ''} onChange={e => setV({ ...v, [f.k]: e.target.value })} />
              : <input style={input} type={f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} step={f.type === 'number' ? 'any' : undefined} placeholder={f.ph} value={v[f.k] ?? ''} onChange={e => setV({ ...v, [f.k]: e.target.value })} />}
          </div>
        ))}
      </div>
      {err && <div style={{ color: C.red, fontSize: 13, marginTop: 12 }}>{err}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
        <button style={btn('ghost')} onClick={onClose}>Cancel</button>
        <button style={{ ...btn('gold'), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={go}>{busy ? 'Saving…' : saveLabel}</button>
      </div>
    </Modal>
  )
}

export default function MoneyPage() {
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState('overview')
  const [month, setMonth] = useState(mk(new Date().toISOString()))
  const [catF, setCatF] = useState('All')
  const [strategy, setStrategy] = useState<'avalanche' | 'snowball'>('avalanche')
  const [extra, setExtra] = useState('')
  const [modal, setModal] = useState<null | { kind: string; row?: any; debt?: Debt; goal?: Goal }>(null)
  const [del, setDel] = useState<string | null>(null)

  const load = useCallback(async () => { const r = await ownerFetch('/api/platform/money'); if (r.ok) setD(r.data); else setErr(r.data?.error || 'Could not load') }, [])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])

  const base = curOk(d?.settings.base_currency)
  const calc = useMemo(() => {
    if (!d) return null
    const dp = d.payments.map(p => ({ paid_on: p.paid_on, amount: p.amount, cur: d.debts.find(x => x.id === p.debt_id)?.currency || base }))
    return {
      sp: spendingSummary(d.spending, month, base, d.rates, d.settings.monthly_budget, dp),
      ds: debtSummary(d.debts, base, d.rates), sv: savingsSummary(d.goals, d.entries, base, d.rates),
      plan: payoffPlan(d.debts, Math.max(0, Number(extra) || 0), strategy, base, d.rates, mk(new Date().toISOString())),
      base0: payoffPlan(d.debts, 0, strategy, base, d.rates, mk(new Date().toISOString())),
    }
  }, [d, month, base, extra, strategy])

  if (err) return <CrmPage><CrmHeader title="My Money" /><Body><Empty>{err}</Empty></Body></CrmPage>
  if (!d || !calc) return <Loading />
  const { sp, ds, sv, plan, base0 } = calc
  const save = (method: string, body: any) => async (v: Record<string, any>) => { const r = await ownerFetch('/api/platform/money', { method, body: JSON.stringify({ ...body, ...v }) }); if (!r.ok) return r.data?.error || 'Could not save'; await load(); return null }
  const [finding, setFinding] = useState(false); const [findMsg, setFindMsg] = useState('')
  const findDebts = async () => { setFinding(true); setFindMsg(''); const r = await ownerFetch('/api/platform/money', { method: 'POST', body: JSON.stringify({ kind: 'debt_email' }) }); setFinding(false); setFindMsg(r.ok ? (r.data?.text || 'Done.') : (r.data?.error || 'Could not search your email.')); load() }
  const remove = async (kind: string, id: string) => { await ownerFetch(`/api/platform/money?kind=${kind}&id=${id}`, { method: 'DELETE' }); setDel(null); load() }
  const M = (v: number) => money(v, base)
  const months = Array.from(new Set([mk(new Date().toISOString()), ...d.spending.map(x => mk(x.spent_on))])).sort().reverse()
  const rows = d.spending.filter(x => mk(x.spent_on) === month && (catF === 'All' || x.category === catF))
  const imports = Object.values(d.spending.reduce((a: Record<string, { id: string; name: string; n: number; last: string }>, x) => { if (x.import_batch) { const e = a[x.import_batch] || (a[x.import_batch] = { id: x.import_batch, name: x.source || 'Statement', n: 0, last: x.spent_on }); e.n++; if (x.spent_on > e.last) e.last = x.spent_on } return a }, {})).sort((p, q) => q.last.localeCompare(p.last)).slice(0, 4)
  const debtName = (id: string) => d.debts.find(x => x.id === id)?.name || 'Debt'
  const maxTrend = Math.max(1, ...sp.trend.map(t => t.spending + t.debts))
  const cats = Object.entries(sp.byCat).sort((a, b) => b[1] - a[1])
  const catMax = Math.max(1, ...cats.map(c => c[1]))
  const DelBtn = ({ id, kind }: { id: string; kind: string }) => del === kind + id
    ? <button style={{ ...btn('danger', true), fontWeight: 600 }} onClick={() => remove(kind, id)}>Sure?</button>
    : <button style={btn('danger', true)} onClick={() => setDel(kind + id)}>Delete</button>

  const spendFields: Field[] = [{ k: 'amount', l: 'Amount', type: 'number', half: true }, { k: 'currency', l: 'Currency', type: 'select', options: CURS, half: true }, { k: 'date', l: 'Date', type: 'date', half: true }, { k: 'category', l: 'Category', type: 'select', options: CATEGORIES, half: true }, { k: 'merchant', l: 'Where (optional)' }, { k: 'note', l: 'Note (optional)' }]
  const debtFields: Field[] = [{ k: 'name', l: 'Name, for example Barclaycard' }, { k: 'lender', l: 'Lender (optional)' }, { k: 'balance', l: 'Still owed', type: 'number', half: true }, { k: 'original_amount', l: 'Original amount', type: 'number', half: true }, { k: 'apr', l: 'Interest rate % a year', type: 'number', half: true }, { k: 'min_payment', l: 'Minimum a month', type: 'number', half: true }, { k: 'due_day', l: 'Due day of month', type: 'number', half: true }, { k: 'currency', l: 'Currency', type: 'select', options: CURS, half: true }, { k: 'note', l: 'Note (optional)' }]

  return (
    <CrmPage>
      <CrmHeader theme="blue" title="My Money" subtitle="Your own spending, debts and savings in one place. Only your login can see this, and none of it is counted in any company's Finance."
        tabs={[{ k: 'overview', l: 'Overview' }, { k: 'spending', l: 'Spending' }, { k: 'debts', l: 'Debts', count: ds.count }, { k: 'savings', l: 'Savings' }]} tab={tab} onTab={setTab}
        actions={<><button style={btn('ghost')} onClick={() => setModal({ kind: 'settings' })}>Currency and budget</button></>} />
      <Body>
        {tab === 'overview' && <>
          <div style={{ ...grid(190), marginBottom: 16 }}>
            <Stat theme="blue" highlight label={`Money out, ${monthName(month)}`} value={M(sp.out)} sub={sp.change == null ? 'Nothing last month to compare' : `${sp.change >= 0 ? 'Up' : 'Down'} ${Math.abs(Math.round(sp.change))}% on last month`} />
            <Stat theme="blue" label="Spending" value={M(sp.spent)} sub={sp.budget == null ? 'No monthly budget set' : sp.budgetLeft! >= 0 ? `${M(sp.budgetLeft!)} left of ${M(sp.budget)}` : `${M(-sp.budgetLeft!)} over ${M(sp.budget)}`} />
            <Stat theme="blue" label="Total debt" value={M(ds.balance)} sub={ds.count ? `${ds.count} debt${ds.count > 1 ? 's' : ''}, minimums ${M(ds.minPayments)} a month` : 'No debts tracked'} />
            <Stat theme="blue" label="Saved" value={M(sv.total)} sub={sv.goals.length ? `About ${M(sv.monthlyRate)} a month lately` : 'No savings goals yet'} />
            <Stat theme="blue" label="Debt-free" value={!ds.count ? '—' : base0.months == null ? 'Add a payment' : monthName(base0.debtFree!)} sub={ds.count && base0.months != null ? `Minimums only, about ${base0.months} months` : undefined} />
          </div>
          <div style={{ ...grid(360), marginBottom: 16 }}>
            <div style={card}><h3 style={h3}>Where it went, {monthName(month)}</h3>
              {cats.length === 0 && sp.debts === 0 ? <div style={{ color: C.faint, fontSize: 13 }}>Nothing logged this month yet.</div> : <>
                {cats.map(([k, v]) => <div key={k} style={{ marginBottom: 9 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{k}</span><b>{M(v)}</b></div><Bar pct={v / catMax * 100} /></div>)}
                {sp.debts > 0 && <div style={{ marginBottom: 9 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>Debt payments</span><b>{M(sp.debts)}</b></div><Bar pct={sp.debts / catMax * 100} color={C.orange} /></div>}</>}
            </div>
            <div style={card}><h3 style={h3}>Last six months</h3>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 130 }}>
                {sp.trend.map(t => <div key={t.month} style={{ flex: 1, textAlign: 'center', cursor: 'pointer' }} onClick={() => setMonth(t.month)} title={`${monthName(t.month)}: spending ${M(t.spending)}, debt payments ${M(t.debts)}`}>
                  <div style={{ height: 100, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                    <div style={{ height: t.debts / maxTrend * 100, background: C.orange, borderRadius: '3px 3px 0 0' }} />
                    <div style={{ height: Math.max(t.spending ? 2 : 0, t.spending / maxTrend * 100), background: t.month === month ? C.brown : '#7FA8D9', borderRadius: t.debts ? 0 : '3px 3px 0 0' }} />
                  </div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{new Date(t.month + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' })}</div></div>)}
              </div>
              <div style={{ fontSize: 11.5, color: C.faint, marginTop: 8 }}>Blue is spending, orange is debt payments. Click a month to look at it.</div>
            </div>
          </div>
          <div style={grid(360)}>
            <div style={card}><h3 style={h3}>Debts</h3>
              {d.debts.filter(x => !x.closed_at).length === 0 ? <div style={{ color: C.faint, fontSize: 13 }}>No debts tracked. Add them under Debts.</div> :
                d.debts.filter(x => !x.closed_at).map(x => <div key={x.id} style={{ marginBottom: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{x.name}</span><b>{money(x.balance, x.currency)}</b></div><Bar pct={x.original_amount ? (1 - x.balance / x.original_amount) * 100 : 0} color={C.green} /><div style={{ fontSize: 11.5, color: C.faint }}>{x.original_amount ? Math.round((1 - x.balance / x.original_amount) * 100) : 0}% paid off</div></div>)}
            </div>
            <div style={card}><h3 style={h3}>Savings goals</h3>
              {sv.goals.length === 0 ? <div style={{ color: C.faint, fontSize: 13 }}>No goals yet. Add one under Savings.</div> :
                sv.goals.map(g => <div key={g.id} style={{ marginBottom: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{g.name}</span><b>{money(g.saved, g.currency)}{g.target_amount ? ` of ${money(Number(g.target_amount), g.currency)}` : ''}</b></div>{g.pct != null && <Bar pct={g.pct} color={C.green} />}</div>)}
            </div>
          </div></>}

        {tab === 'spending' && <>
          <EmailReceipts onChanged={load} />
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
            <select value={month} onChange={e => setMonth(e.target.value)} style={{ ...input, width: 'auto' }}>{months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select>
            <select value={catF} onChange={e => setCatF(e.target.value)} style={{ ...input, width: 'auto' }}>{['All', ...CATEGORIES].map(c => <option key={c}>{c}</option>)}</select>
            <div style={{ flex: 1 }} />
            <span style={{ fontSize: 13, color: C.muted }}>{rows.length} item{rows.length === 1 ? '' : 's'}, {M(rows.reduce((s, x) => s + conv(x.amount, x.currency, base, d.rates), 0))}</span>
            <button style={btn('ghost')} onClick={() => setModal({ kind: 'import' })}>Import statement</button>
            <button style={btn('gold')} onClick={() => setModal({ kind: 'spend', row: { date: today(), currency: base, category: 'Other' } })}>+ Add spending</button>
          </div>
          {imports.length > 0 && <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span>Recent imports:</span>{imports.map(b => <span key={b.id} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', border: '1px solid ' + C.border, borderRadius: 14, padding: '2px 4px 2px 10px', background: '#fff' }}>{b.name}, {b.n} item{b.n === 1 ? '' : 's'}{del === 'import' + b.id ? <button style={{ ...btn('danger', true), fontWeight: 600 }} onClick={() => remove('import', b.id)}>Remove all {b.n}?</button> : <button style={btn('ghost', true)} onClick={() => setDel('import' + b.id)}>Undo</button>}</span>)}
          </div>}
          <div style={{ fontSize: 12, color: C.faint, marginBottom: 10 }}>Debt payments are logged under Debts and are not repeated here.</div>
          {rows.length === 0 ? <Empty>Nothing logged for {monthName(month)}{catF !== 'All' ? ' in ' + catF : ''}.</Empty> : (
            <div style={{ ...card, padding: 0, overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
              <thead><tr style={{ background: '#F5F6F8', textAlign: 'left', color: C.muted, fontSize: 12 }}>{['Date', 'Where', 'Category', 'Note', 'Amount', ''].map((h, i) => <th key={i} style={{ padding: '10px 14px', fontWeight: 600, textAlign: h === 'Amount' ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
              <tbody>{rows.map(x => <tr key={x.id} style={{ borderTop: '1px solid ' + C.row }}>
                <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{new Date(x.spent_on + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
                <td style={{ padding: '10px 14px', fontWeight: 500 }}>{x.merchant || '—'}{String(x.import_key ?? '').startsWith('mail:') ? <div style={{ fontSize: 11.5, color: C.faint, fontWeight: 400 }}>From your email</div> : x.import_batch && x.source ? <div style={{ fontSize: 11.5, color: C.faint, fontWeight: 400 }}>{x.source}</div> : null}</td><td style={{ padding: '10px 14px' }}>{x.category}</td>
                <td style={{ padding: '10px 14px', color: C.muted }}>{x.note || ''}</td>
                <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{money(x.amount, x.currency)}</td>
                <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', textAlign: 'right' }}><button style={btn('ghost', true)} onClick={() => setModal({ kind: 'spend', row: { ...x, date: x.spent_on } })}>Edit</button> <DelBtn id={x.id} kind="spend" /></td>
              </tr>)}</tbody></table></div>)}
        </>}

        {tab === 'debts' && <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 13, color: C.muted }}>{ds.count ? `${M(ds.balance)} owed across ${ds.count} debt${ds.count > 1 ? 's' : ''}. ${M(ds.paidOff)} paid off so far. Average rate ${ds.avgApr.toFixed(1)}%.` : 'No debts tracked yet.'}</div>
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button style={btn('ghost')} disabled={finding} onClick={findDebts}>{finding ? 'Reading your emails...' : 'Find debts in my email'}</button>
              <button style={btn('gold')} onClick={() => setModal({ kind: 'debt', row: { currency: base } })}>+ Add a debt</button>
            </span>
          </div>
          {findMsg && <div style={{ fontSize: 13, color: C.ink, marginBottom: 12 }}>{findMsg}</div>}
          {ds.count > 0 && <div style={{ ...card, marginBottom: 16, background: '#F2F7FE', borderColor: '#C5D9F2' }}>
            <h3 style={h3}>Payoff plan</h3>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
              <div><label style={label}>Order</label><select style={{ ...input, width: 'auto' }} value={strategy} onChange={e => setStrategy(e.target.value as any)}><option value="avalanche">Highest interest first (least interest)</option><option value="snowball">Smallest balance first (quick wins)</option></select></div>
              <div><label style={label}>Extra you can pay each month ({SYM[base]})</label><input style={{ ...input, width: 170 }} inputMode="decimal" placeholder="0" value={extra} onChange={e => setExtra(e.target.value)} /></div>
            </div>
            {plan.months == null ? <div style={{ fontSize: 13.5, color: C.red }}>{plan.stuck && !d.debts.some(x => !x.closed_at && x.min_payment > 0) && !(Number(extra) > 0) ? 'Add a minimum payment to each debt, or an extra monthly amount, to see a plan.' : 'At this payment the interest grows faster than you pay it off. Pay more each month to see a date.'}</div> : <>
              <div style={{ ...grid(170), marginBottom: 10 }}>
                <Stat label="Debt-free" value={monthName(plan.debtFree!)} sub={`About ${plan.months} months`} />
                <Stat label="Interest still to pay" value={M(plan.interest)} sub={Number(extra) > 0 ? `${M(Math.max(0, base0.interest - plan.interest))} less than minimums only` : undefined} />
                <Stat label="Paying each month" value={M(ds.minPayments + Math.max(0, Number(extra) || 0))} />
              </div>
              <div style={{ fontSize: 13, color: C.ink, lineHeight: 1.7 }}>Cleared in this order: {plan.order.map(o => `${o.name} (month ${o.month})`).join(', ')}.</div></>}
            <div style={{ fontSize: 12, color: C.faint, marginTop: 8 }}>An estimate only. It assumes each rate stays the same and interest is added monthly. Check against your statements.</div>
          </div>}
          {d.debts.length === 0 ? <Empty>Add each debt (card, loan, overdraft, money you owe a person) with what you still owe, its interest rate and the minimum payment.</Empty> :
            d.debts.map(x => {
              const pays = d.payments.filter(p => p.debt_id === x.id)
              const pct = x.original_amount ? (1 - x.balance / x.original_amount) * 100 : 0
              return <div key={x.id} style={{ ...card, marginBottom: 12, opacity: x.closed_at ? 0.6 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div><div style={{ fontSize: 16, fontWeight: 600 }}>{x.name}{x.closed_at && <span style={{ color: C.green, fontSize: 12, marginLeft: 8 }}>Cleared</span>}</div>
                    <div style={{ fontSize: 12.5, color: C.muted }}>{[x.lender, `${x.apr}% a year`, x.min_payment ? `minimum ${money(x.min_payment, x.currency)}` : null, x.due_day ? `due day ${x.due_day}` : null].filter(Boolean).join(' · ')}</div></div>
                  <div style={{ textAlign: 'right' }}><div style={{ fontSize: 22, fontWeight: 600 }}>{money(x.balance, x.currency)}</div><div style={{ fontSize: 12, color: C.faint }}>of {money(x.original_amount, x.currency)}</div></div>
                </div>
                <div style={{ margin: '10px 0 4px' }}><Bar pct={pct} color={C.green} /></div>
                <div style={{ fontSize: 12, color: C.faint, marginBottom: 10 }}>{Math.round(pct)}% paid off</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!x.closed_at && <button style={btn('gold', true)} onClick={() => setModal({ kind: 'payment', debt: x, row: { date: today(), amount: x.min_payment || '' } })}>Log a payment</button>}
                  <button style={btn('ghost', true)} onClick={() => setModal({ kind: 'debtEdit', row: { ...x } })}>Edit</button><DelBtn id={x.id} kind="debt" />
                </div>
                {pays.length > 0 && <div style={{ marginTop: 10, borderTop: '1px solid ' + C.row, paddingTop: 8 }}>
                  {pays.slice(0, 4).map(p => <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: C.muted, padding: '2px 0' }}><span>{new Date(p.paid_on + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}{p.note ? ' · ' + p.note : ''}</span><span>{money(p.amount, x.currency)} <DelBtn id={p.id} kind="payment" /></span></div>)}
                  {pays.length > 4 && <div style={{ fontSize: 12, color: C.faint }}>and {pays.length - 4} earlier payment{pays.length - 4 > 1 ? 's' : ''}</div>}</div>}
              </div>
            })}
        </>}

        {tab === 'savings' && <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: 13, color: C.muted }}>{sv.goals.length ? `${M(sv.total)} saved. Averaging ${M(sv.monthlyRate)} a month over the last three months.` : 'No savings goals yet.'}</div>
            <button style={btn('gold')} onClick={() => setModal({ kind: 'goal', row: { currency: base } })}>+ New goal</button>
          </div>
          {sv.goals.length === 0 ? <Empty>Make a goal (for example Emergency fund or Porus extension), give it a target if it has one, then add money to it as you save.</Empty> :
            sv.goals.map(g => {
              const es = d.entries.filter(e => e.goal_id === g.id)
              const left = g.target_amount ? Number(g.target_amount) - g.saved : null
              const mLeft = left && left > 0 && sv.monthlyRate > 0 ? Math.ceil(conv(left, g.currency, base, d.rates) / sv.monthlyRate) : null
              return <div key={g.id} style={{ ...card, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div><div style={{ fontSize: 16, fontWeight: 600 }}>{g.name}</div><div style={{ fontSize: 12.5, color: C.muted }}>{[g.target_amount ? `Target ${money(Number(g.target_amount), g.currency)}` : 'No target', g.target_date ? 'by ' + new Date(g.target_date + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : null, mLeft ? `about ${mLeft} month${mLeft > 1 ? 's' : ''} at your recent pace` : null].filter(Boolean).join(' · ')}</div></div>
                  <div style={{ fontSize: 22, fontWeight: 600 }}>{money(g.saved, g.currency)}</div>
                </div>
                {g.pct != null && <div style={{ margin: '10px 0 4px' }}><Bar pct={g.pct} color={C.green} /><div style={{ fontSize: 12, color: C.faint, marginTop: 4 }}>{Math.round(g.pct)}% of the way</div></div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                  <button style={btn('gold', true)} onClick={() => setModal({ kind: 'entry', goal: g, row: { date: today() } })}>Add or take out money</button>
                  <button style={btn('ghost', true)} onClick={() => setModal({ kind: 'goalEdit', row: { ...g, target: g.target_amount ?? '' } })}>Edit</button><DelBtn id={g.id} kind="goal" />
                </div>
                {es.slice(0, 4).map(e => <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: C.muted, padding: '2px 0' }}><span>{new Date(e.entry_date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}{e.note ? ' · ' + e.note : ''}</span><span style={{ color: e.amount < 0 ? C.red : C.ink }}>{money(e.amount, g.currency)} <DelBtn id={e.id} kind="entry" /></span></div>)}
              </div>
            })}
        </>}
      </Body>

      {modal?.kind === 'settings' && <FormModal title="Currency and monthly budget" init={{ base_currency: d.settings.base_currency, monthly_budget: d.settings.monthly_budget ?? '' }} onClose={() => setModal(null)}
        fields={[{ k: 'base_currency', l: 'Show totals in', type: 'select', options: CURS, half: true }, { k: 'monthly_budget', l: 'Monthly spending budget (optional)', type: 'number', half: true }]} note="Everything you log keeps its own currency and is converted into this one for totals." onSave={save('POST', { kind: 'settings' })} />}
      {modal?.kind === 'import' && <StatementImport base={base} onClose={() => setModal(null)} onChanged={load} />}
      {modal?.kind === 'spend' && <FormModal title={modal.row?.id ? 'Edit spending' : 'Add spending'} init={modal.row} fields={spendFields} onClose={() => setModal(null)} onSave={modal.row?.id ? save('PATCH', { kind: 'spend', id: modal.row.id }) : save('POST', { kind: 'spend' })} />}
      {modal?.kind === 'debt' && <FormModal title="Add a debt" init={modal.row} fields={debtFields} onClose={() => setModal(null)} onSave={save('POST', { kind: 'debt' })} />}
      {modal?.kind === 'debtEdit' && <FormModal title="Edit debt" init={modal.row} fields={debtFields} note="Change the amount still owed here if interest or fees have added to it." onClose={() => setModal(null)} onSave={save('PATCH', { kind: 'debt', id: modal.row.id })} />}
      {modal?.kind === 'payment' && modal.debt && <FormModal title={`Payment to ${modal.debt.name}`} init={modal.row} saveLabel="Log payment" note={`It reduces what you owe (${money(modal.debt.balance, modal.debt.currency)} now) and counts in this month's money out.`} onClose={() => setModal(null)}
        fields={[{ k: 'amount', l: `Amount (${modal.debt.currency})`, type: 'number', half: true }, { k: 'date', l: 'Date', type: 'date', half: true }, { k: 'note', l: 'Note (optional)' }]} onSave={save('POST', { kind: 'payment', debt_id: modal.debt.id })} />}
      {modal?.kind === 'goal' && <FormModal title="New savings goal" init={modal.row} onClose={() => setModal(null)} fields={[{ k: 'name', l: 'Name, for example Emergency fund' }, { k: 'target', l: 'Target (optional)', type: 'number', half: true }, { k: 'currency', l: 'Currency', type: 'select', options: CURS, half: true }, { k: 'target_date', l: 'Aim to reach it by (optional)', type: 'date' }]} onSave={save('POST', { kind: 'goal' })} />}
      {modal?.kind === 'goalEdit' && <FormModal title="Edit goal" init={modal.row} onClose={() => setModal(null)} fields={[{ k: 'name', l: 'Name' }, { k: 'target', l: 'Target', type: 'number', half: true }, { k: 'currency', l: 'Currency', type: 'select', options: CURS, half: true }, { k: 'target_date', l: 'Aim to reach it by', type: 'date' }]} onSave={save('PATCH', { kind: 'goal', id: modal.row.id })} />}
      {modal?.kind === 'entry' && modal.goal && <FormModal title={`Savings: ${modal.goal.name}`} init={modal.row} saveLabel="Save" note="Use a minus sign (for example -50) to take money out." onClose={() => setModal(null)} fields={[{ k: 'amount', l: `Amount (${modal.goal.currency})`, type: 'number', half: true }, { k: 'date', l: 'Date', type: 'date', half: true }, { k: 'note', l: 'Note (optional)' }]} onSave={save('POST', { kind: 'entry', goal_id: modal.goal.id })} />}
    </CrmPage>
  )
}
