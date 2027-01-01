'use client'
// Admin Personal → Dashboard (My Day): the owner's one personal page. Tabs: Overview (this page), Money (My Money), Email (My Email), Notes.
// Owner login only.
// Today's meetings, tasks due, a daily routine checklist that resets each day, the money snapshot from My Money, and the latest notes.
// It reads the same records as the rest of the portal (CRM tasks, Meetings, My Money, Notes); only the routine is its own.
// Refreshes itself every 30 seconds.
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { C, CrmPage, CrmHeader, Body, Loading, Empty, Stat, btn, input, EmbedCtx, PersonalCtx } from '../../../../components/crm/Page'
import MoneyPage from '../money/page'
import NotesPage from '../notes/page'
import EmailPage from '../../email/page'
import { ownerFetch } from '../../../../lib/platform-fetch'

type Day = {
  today: string
  tasks: { id: string; title: string; due_date: string | null; priority: string | null; module: string | null }[]
  meetings: { id: string; title: string | null; attendee_name: string | null; topic: string | null; scheduled_at: string }[]
  routine: { id: string; title: string; done: boolean }[]
  debts: { id: string; name: string; balance: number; original: number; apr: number; min: number; due_day: number | null; currency: string }[]
  notes: { id: string; body: string; pinned: boolean }[]
  money: { cur: string; spent: number; budget: number | null; budgetLeft: number | null; debt: number; minPayments: number }
}
const SYM: Record<string, string> = { GBP: '£', USD: '$', JMD: 'J$', EUR: '€', AED: 'AED ', CAD: 'C$' }
const mny = (v: number, cur: string) => (SYM[cur] ?? '') + Math.round(v).toLocaleString('en-GB')
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + C.border, borderRadius: 8, padding: '16px 18px' }
const h3: React.CSSProperties = { fontSize: 14, fontWeight: 600, color: C.ink, margin: '0 0 12px' }
const TABS = [{ k: 'overview', l: 'Overview' }, { k: 'money', l: 'My Money' }, { k: 'email', l: 'My Email' }, { k: 'notes', l: 'Notes' }]
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

export default function MyDayPage() {
  const [tab, setTab] = useState('overview')
  const [d, setD] = useState<Day | null>(null)
  const [err, setErr] = useState('')
  const [nw, setNw] = useState('')
  const load = useCallback(async () => {
    const r = await ownerFetch('/api/platform/day')
    if (r.ok) { setD(r.data); setErr('') } else setErr(r.data?.error || 'Could not load your day.')
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])
  const act = async (body: Record<string, any>) => { const r = await ownerFetch('/api/platform/day', { method: 'POST', body: JSON.stringify(body) }); if (!r.ok) setErr(r.data?.error || 'Something went wrong.'); await load() }
  const tick = (id: string, done: boolean) => {
    setD(p => p ? { ...p, routine: p.routine.map(x => x.id === id ? { ...x, done: !done } : x) } : p)
    act({ kind: done ? 'routine_undo' : 'routine_done', id })
  }
  const [pay, setPay] = useState<Record<string, string>>({})
  const payDebt = async (id: string) => { const a = Number(pay[id]); if (!(a > 0)) return; setPay(p => ({ ...p, [id]: '' })); await act({ kind: 'debt_pay', id, amount: a }) }
  const add = async () => { const t = nw.trim(); if (!t) return; setNw(''); await act({ kind: 'routine_add', title: t }) }

  if (!d) return <CrmPage><CrmHeader title="Dashboard" subtitle="Your day at a glance." /><Body>{err ? <Empty>{err}</Empty> : <Loading />}</Body></CrmPage>
  const doneN = d.routine.filter(r => r.done).length
  const late = (t: Day['tasks'][number]) => !!t.due_date && t.due_date < d.today
  const dateLabel = new Date(d.today + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <CrmPage>
      <CrmHeader title={greeting() + ', Jordan'} subtitle={dateLabel + '. Private to your login; nothing here is shown to staff or clients.'} tabs={TABS} tab={tab} onTab={setTab} />
      {tab !== 'overview' ? (
        <EmbedCtx.Provider value={true}><PersonalCtx.Provider value={true}>
          <div style={{ paddingTop: 8 }}>{tab === 'money' ? <MoneyPage /> : tab === 'email' ? <EmailPage /> : <NotesPage />}</div>
        </PersonalCtx.Provider></EmbedCtx.Provider>
      ) : (
      <Body>
        {err && <div style={{ color: C.red, fontSize: 13, marginBottom: 10 }}>{err}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 14 }}>
          <Stat label="Meetings today" value={d.meetings.length} />
          <Stat label="Tasks due or late" value={d.tasks.length} highlight={d.tasks.some(late)} />
          <Stat label="Routine done" value={d.routine.length ? `${doneN} of ${d.routine.length}` : '0'} />
          <Stat label="Spent this month" value={mny(d.money.spent, d.money.cur)} sub={d.money.budget ? `Budget ${mny(d.money.budget, d.money.cur)}` : 'No budget set'} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
          <div style={card}>
            <h3 style={h3}>Today</h3>
            {d.meetings.length === 0 ? <div style={{ fontSize: 13, color: C.muted }}>No meetings today.</div> : d.meetings.map(m => (
              <div key={m.id} style={{ display: 'flex', gap: 10, padding: '6px 0', borderBottom: '1px solid ' + C.row, fontSize: 13 }}>
                <span style={{ color: C.muted, width: 44 }}>{new Date(m.scheduled_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                <span style={{ color: C.ink }}>{m.attendee_name || m.title || 'Meeting'}{m.topic ? ' · ' + m.topic : ''}</span>
              </div>
            ))}
            <div style={{ marginTop: 10 }}><Link href="/staff-centre/calendar" style={{ fontSize: 12, color: C.brown }}>Open Calendar</Link></div>
          </div>
          <div style={card}>
            <h3 style={h3}>Tasks due</h3>
            {d.tasks.length === 0 ? <div style={{ fontSize: 13, color: C.muted }}>Nothing due or late.</div> : d.tasks.slice(0, 8).map(t => (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', borderBottom: '1px solid ' + C.row, fontSize: 13 }}>
                <span style={{ color: C.ink }}>{t.title}</span>
                <span style={{ color: late(t) ? C.red : C.muted, whiteSpace: 'nowrap' }}>{late(t) ? 'Late ' : ''}{t.due_date ? new Date(t.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}</span>
              </div>
            ))}
            <div style={{ marginTop: 10 }}><Link href="/staff-centre/tasks" style={{ fontSize: 12, color: C.brown }}>Open Tasks</Link></div>
          </div>
          <div style={card}>
            <h3 style={h3}>Daily routine</h3>
            {d.routine.map(r => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: '1px solid ' + C.row, fontSize: 13 }}>
                <input type="checkbox" checked={r.done} onChange={() => tick(r.id, r.done)} style={{ width: 18, height: 18 }} />
                <span style={{ flex: 1, color: r.done ? C.faint : C.ink, textDecoration: r.done ? 'line-through' : 'none' }}>{r.title}</span>
                <button onClick={() => act({ kind: 'routine_remove', id: r.id })} title="Remove" style={{ border: 'none', background: 'none', color: C.faint, cursor: 'pointer', fontSize: 16 }}>×</button>
              </div>
            ))}
            {d.routine.length === 0 && <div style={{ fontSize: 13, color: C.muted, marginBottom: 6 }}>Add the things you do every day. They untick themselves each morning.</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <input value={nw} onChange={e => setNw(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="Add to routine" style={{ ...input, flex: 1 }} />
              <button onClick={add} style={btn('gold', true)}>Add</button>
            </div>
          </div>
          <div style={{ ...card, gridColumn: '1 / -1' }}>
            <h3 style={h3}>Debt tracker</h3>
            {d.debts.length === 0 ? <div style={{ fontSize: 13, color: C.muted }}>No debts. Add one in My Money, Debts.</div> : d.debts.map(x => {
              const pct = x.original > 0 ? Math.max(0, Math.min(100, (1 - x.balance / x.original) * 100)) : 0
              const soon = x.due_day != null && ((x.due_day - new Date(d.today + 'T12:00:00').getDate() + 31) % 31) <= 3
              return (
                <div key={x.id} style={{ padding: '10px 0', borderBottom: '1px solid ' + C.row, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <b style={{ color: C.ink }}>{x.name}</b>
                    <span style={{ color: C.ink }}>{mny(x.balance, x.currency)} left of {mny(x.original, x.currency)}</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 4, background: '#EAF3FC', margin: '6px 0' }}><div style={{ height: 8, borderRadius: 4, width: pct + '%', background: C.brown }} /></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ color: soon ? C.red : C.muted }}>{Math.round(pct)}% paid · {x.apr}% interest{x.min ? ' · minimum ' + mny(x.min, x.currency) : ''}{x.due_day ? ' · due day ' + x.due_day + (soon ? ' (soon)' : '') : ''}</span>
                    <span style={{ display: 'flex', gap: 6 }}>
                      <input type="number" inputMode="decimal" value={pay[x.id] ?? ''} onChange={e => setPay(p => ({ ...p, [x.id]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && payDebt(x.id)} placeholder="Paid" style={{ ...input, width: 90 }} />
                      <button onClick={() => payDebt(x.id)} style={btn('gold', true)}>Log payment</button>
                    </span>
                  </div>
                </div>
              )
            })}
            <div style={{ marginTop: 10 }}><Link href="/staff-centre/platform/money" style={{ fontSize: 12, color: C.brown }}>Open My Money for the payoff plan</Link></div>
          </div>
          <div style={card}>
            <h3 style={h3}>Money</h3>
            <div style={{ fontSize: 13, color: C.ink, lineHeight: 1.7 }}>
              Out this month: <b>{mny(d.money.spent, d.money.cur)}</b><br />
              {d.money.budgetLeft != null && <>Left in budget: <b style={{ color: d.money.budgetLeft < 0 ? C.red : C.ink }}>{mny(d.money.budgetLeft, d.money.cur)}</b><br /></>}
              Debt still owed: <b>{mny(d.money.debt, d.money.cur)}</b><br />
              Minimum payments: <b>{mny(d.money.minPayments, d.money.cur)}</b> a month
            </div>
            <div style={{ marginTop: 10 }}><Link href="/staff-centre/platform/money" style={{ fontSize: 12, color: C.brown }}>Open My Money</Link></div>
          </div>
          <div style={card}>
            <h3 style={h3}>Notes</h3>
            {d.notes.length === 0 ? <div style={{ fontSize: 13, color: C.muted }}>No notes yet.</div> : d.notes.map(n => (
              <div key={n.id} style={{ padding: '6px 0', borderBottom: '1px solid ' + C.row, fontSize: 13, color: C.ink, whiteSpace: 'pre-wrap', maxHeight: 54, overflow: 'hidden' }}>{n.pinned ? 'Pinned · ' : ''}{n.body.replace(/[☐☑]\s?/g, '')}</div>
            ))}
            <div style={{ marginTop: 10, display: 'flex', gap: 14 }}>
              <Link href="/staff-centre/platform/notes" style={{ fontSize: 12, color: C.brown }}>Open Notes</Link>
              <Link href="/staff-centre/platform/mail" style={{ fontSize: 12, color: C.brown }}>Open My Email</Link>
            </div>
          </div>
        </div>
      </Body>
      )}
    </CrmPage>
  )
}
