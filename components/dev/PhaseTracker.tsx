'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { cur } from '@/lib/company-currency'
import PhasingPlan from '@/components/dev/PhasingPlan'

// Real Estate Intelligence -> Developments -> Projects -> Checklist.
// One list of phases and steps (dev_milestones), with the money tied to it:
// savings deposits (dev_savings) and expenses logged against a step (dev_expenses).
// Spent, saved and the savings balance are always worked out from those rows, never typed twice.

const lbl: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 500, color: '#344054', marginBottom: 5 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' }
const card: React.CSSProperties = { background: '#fff', borderRadius: 14, border: '1px solid #E4E7EC', boxShadow: '0 1px 3px rgba(16,24,40,.06)' }
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2F6DB5' }
const money = (n: number) => `${cur()}${Math.round(n).toLocaleString()}`
const num = (v: any) => parseFloat(v) || 0

export default function PhaseTracker({ projects, projectId, setProjectId, milestones, setMilestones, expenses, savings, approvals, team, phasing, rooms, budgetItems, otherSpent, budgetOf, accountId, reload, seed, seeding }: {
  projects: any[]; projectId: string; setProjectId: (id: string) => void
  milestones: any[]; setMilestones: (f: (p: any[]) => any[]) => void
  expenses: any[]; savings: any[]; approvals: any[]; team?: any[]; phasing?: any[]; rooms?: any[]; budgetItems?: any[]; otherSpent?: (id: string) => number; budgetOf: (id: string) => number
  accountId?: string; reload: () => Promise<void> | void; seed: (id: string) => void; seeding: boolean
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [newTask, setNewTask] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [expFor, setExpFor] = useState<string | null>(null)
  const [exp, setExp] = useState<any>({})
  const [sv, setSv] = useState<any>({})
  const [showSv, setShowSv] = useState(false)
  const [err, setErr] = useState('')

  const items = milestones.filter(m => m.project_id === projectId && m.phase)
    .sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9))
  const pExp = expenses.filter(e => e.project_id === projectId)
  const pBudget = (budgetItems || []).filter(b => b.project_id === projectId)
  const pRooms = (rooms || []).filter(r => r.project_id === projectId).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const pSav = savings.filter(s => s.project_id === projectId)
  const budget = budgetOf(projectId)
  const saved = pSav.reduce((s, x) => s + num(x.amount), 0)
  const otherCosts = otherSpent && projectId ? otherSpent(projectId) : 0
  const spent = pExp.reduce((s, x) => s + num(x.amount), 0) + otherCosts
  const spentFromSavings = pExp.filter(e => e.from_savings).reduce((s, x) => s + num(x.amount), 0)
  const savingsLeft = saved - spentFromSavings
  const funded = budget > 0 ? Math.min(100, Math.round(saved / budget * 100)) : 0
  const phases = Array.from(new Set(items.map(i => i.phase as string)))
  const current = phases.find(p => items.filter(i => i.phase === p).some(i => i.status !== 'completed'))
  const done = items.filter(i => i.status === 'completed').length

  async function run(p: PromiseLike<{ error: any }>) {
    const { error } = await p
    if (error) { setErr(error.message); return false }
    setErr(''); await reload(); return true
  }
  const toggle = async (id: string, c: boolean) => {
    const status = c ? 'completed' : 'pending'
    setMilestones(prev => prev.map(m => m.id === id ? { ...m, status } : m))
    await run(supabase.from('dev_milestones').update({ status }).eq('id', id))
  }
  const saveQuote = async (id: string, v: string) => {
    const quoted_cost = v === '' ? null : num(v)
    setMilestones(prev => prev.map(m => m.id === id ? { ...m, quoted_cost } : m))
    await run(supabase.from('dev_milestones').update({ quoted_cost }).eq('id', id))
  }
  const rename = async (id: string) => {
    const name = editName.trim(); if (!name) return
    setMilestones(prev => prev.map(m => m.id === id ? { ...m, name } : m)); setEditId(null)
    await run(supabase.from('dev_milestones').update({ name }).eq('id', id))
  }
  const remove = async (id: string) => {
    setMilestones(prev => prev.filter(m => m.id !== id))
    await run(supabase.from('dev_milestones').delete().eq('id', id))
  }
  const addStep = async (phase: string) => {
    const name = newTask.trim(); if (!name || !accountId) return
    const last = Math.max(0, ...items.map(i => i.sort_order ?? 0))
    const ok = await run(supabase.from('dev_milestones').insert({ user_id: accountId, project_id: projectId, phase, name, status: 'pending', sort_order: last + 1 }))
    if (ok) setNewTask('')
  }
  const addExpense = async (m: any) => {
    if (!accountId || !exp.amount) return
    const ok = await run(supabase.from('dev_expenses').insert({
      user_id: accountId, project_id: projectId, milestone_id: m.id, phase: m.phase,
      description: (exp.description || m.name).trim(), amount: num(exp.amount),
      spent_on: exp.spent_on || new Date().toISOString().slice(0, 10), from_savings: exp.from_savings !== false,
      room_id: exp.room_id || null, budget_item_id: exp.budget_item_id || null,
    }))
    if (ok) { setExpFor(null); setExp({}) }
  }
  const addSaving = async () => {
    if (!accountId || !sv.amount) return
    const ok = await run(supabase.from('dev_savings').insert({
      user_id: accountId, project_id: projectId, amount: num(sv.amount),
      saved_on: sv.saved_on || new Date().toISOString().slice(0, 10), note: sv.note || null,
    }))
    if (ok) { setSv({}); setShowSv(false) }
  }

  const stat = (label: string, value: string, sub?: string, color = '#101828') => (
    <div style={{ ...card, padding: '16px 18px' }}>
      <div style={eyebrow}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color, marginTop: 6 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>{sub}</div>}
    </div>
  )

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <label style={lbl}>Project</label>
        <select value={projectId} onChange={e => { setProjectId(e.target.value); setOpen(null) }} style={{ ...inp, maxWidth: 320, cursor: 'pointer', padding: '10px 12px', fontSize: 14 }}>
          <option value="">Select a project…</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      {!projectId ? (
        <div style={{ textAlign: 'center', padding: 80, color: '#98A2B3', fontSize: 14 }}>Pick a project to see its phases, savings and expenses.</div>
      ) : (
        <>
          {err && <div style={{ background: '#FEF3F2', color: '#B42318', borderRadius: 8, padding: '8px 12px', fontSize: 13, marginBottom: 12 }}>{err}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 14 }}>
            {stat('Budget', money(budget), 'From the Budget tab')}
            {stat('Saved so far', money(saved), `${funded}% of budget funded`, '#067647')}
            {stat('Spent', money(spent), `${pExp.length} step expense${pExp.length === 1 ? '' : 's'}${otherCosts > 0 ? ` + ${money(otherCosts)} budget lines and Expenses tab` : ''}`, '#B54708')}
            {stat('Savings left', money(savingsLeft), 'Saved minus spent from savings', savingsLeft < 0 ? '#B42318' : '#101828')}
            {stat('Still to find', money(Math.max(0, budget - saved)), 'Budget minus saved')}
          </div>
          <div style={{ height: 8, background: '#F2F4F7', borderRadius: 4, overflow: 'hidden', marginBottom: 20 }}>
            <div style={{ height: '100%', width: `${funded}%`, background: '#12B76A' }} />
          </div>

          <div style={{ ...card, padding: 18, marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showSv || pSav.length ? 12 : 0 }}>
              <div style={eyebrow}>Savings towards the build</div>
              <button onClick={() => setShowSv(!showSv)} style={{ fontSize: 12, fontWeight: 600, color: '#fff', background: '#2F6DB5', border: 'none', borderRadius: 6, padding: '6px 12px', cursor: 'pointer' }}>{showSv ? 'Cancel' : '+ Add savings'}</button>
            </div>
            {showSv && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginBottom: 12 }}>
                <div><label style={lbl}>Amount ({cur()})</label><input type="number" style={inp} value={sv.amount ?? ''} onChange={e => setSv({ ...sv, amount: e.target.value })} /></div>
                <div><label style={lbl}>Date</label><input type="date" style={inp} value={sv.saved_on ?? ''} onChange={e => setSv({ ...sv, saved_on: e.target.value })} /></div>
                <div><label style={lbl}>Note</label><input style={inp} value={sv.note ?? ''} onChange={e => setSv({ ...sv, note: e.target.value })} placeholder="e.g. Monthly transfer" /></div>
                <div style={{ alignSelf: 'end' }}><button onClick={addSaving} disabled={!sv.amount} style={{ width: '100%', padding: '9px', borderRadius: 8, border: 'none', background: '#12B76A', color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>Save</button></div>
              </div>
            )}
            {pSav.length === 0 && !showSv && <div style={{ fontSize: 13, color: '#98A2B3', marginTop: 8 }}>No savings recorded yet. Add what you have set aside to start the build.</div>}
            {pSav.slice().sort((a, b) => String(b.saved_on).localeCompare(String(a.saved_on))).map(s => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, padding: '6px 0', borderTop: '1px solid #F2F4F7' }}>
                <span style={{ color: '#667085', width: 92 }}>{s.saved_on}</span>
                <span style={{ flex: 1, color: '#344054' }}>{s.note || 'Savings'}</span>
                <b style={{ color: '#067647' }}>{money(num(s.amount))}</b>
                <button onClick={() => run(supabase.from('dev_savings').delete().eq('id', s.id))} style={{ fontSize: 16, color: '#D1D5DB', background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
              </div>
            ))}
          </div>

          <PhasingPlan projectId={projectId} accountId={accountId} stages={(phasing || []).filter(s => s.project_id === projectId)} milestones={items} expenses={pExp} saved={saved} budget={budget} reload={reload} />

          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 60 }}>
              <div style={{ color: '#98A2B3', fontSize: 14, marginBottom: 16 }}>No phases yet for this project.</div>
              <button onClick={() => seed(projectId)} disabled={seeding} style={{ background: '#2F6DB5', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>{seeding ? 'Adding…' : 'Start the standard phase checklist'}</button>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13, color: '#667085', flexWrap: 'wrap', gap: 6 }}>
                <span>{done} of {items.length} steps complete{current ? ` · now in ${current}` : ' · all phases complete'}</span>
                <span style={{ color: '#98A2B3' }}>Same list as Milestones. Each expense is counted once, here and on the project.</span>
              </div>
              <div style={{ height: 6, background: '#F2F4F7', borderRadius: 3, marginBottom: 16, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.round(done / items.length * 100)}%`, background: '#2F6DB5' }} />
              </div>

              {phases.map(phase => {
                const pi = items.filter(i => i.phase === phase)
                const pd = pi.filter(i => i.status === 'completed').length
                const complete = pd === pi.length
                const isOpen = open === phase
                const pSpent = pExp.filter(e => pi.some(i => i.id === e.milestone_id)).reduce((s, e) => s + num(e.amount), 0)
                const pQuoted = pi.reduce((s, i) => s + num(i.quoted_cost), 0)
                return (
                  <div key={phase} style={{ border: phase === current ? '1px solid #2F6DB5' : '1px solid #E4E7EC', borderRadius: 12, marginBottom: 8, overflow: 'hidden', background: '#fff' }}>
                    <div onClick={() => setOpen(isOpen ? null : phase)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '12px 16px', cursor: 'pointer', background: phase === current ? '#F5F9FF' : '#FAFBFC', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ color: complete ? '#10B981' : '#98A2B3', fontSize: 16 }}>{complete ? '✓' : '○'}</span>
                        <span style={{ fontSize: 14, fontWeight: 600, color: '#101828' }}>{phase}</span>
                        {phase === current && <span style={{ fontSize: 10, fontWeight: 700, color: '#2F6DB5', background: '#E1ECFA', borderRadius: 20, padding: '2px 8px' }}>CURRENT</span>}
                      </div>
                      <div style={{ display: 'flex', gap: 14, fontSize: 12, color: '#667085' }}>
                        <span>{pQuoted ? `Quoted ${money(pQuoted)}` : 'To be quoted'}</span>
                        <span>Spent {money(pSpent)}</span>
                        <span>{pd}/{pi.length}</span>
                      </div>
                    </div>
                    {isOpen && (
                      <div style={{ padding: '6px 16px 12px' }}>
                        {pi.map(item => {
                          const stepExp = pExp.filter(e => e.milestone_id === item.id)
                          const stepSpent = stepExp.reduce((s, e) => s + num(e.amount), 0)
                          return (
                            <div key={item.id} style={{ padding: '8px 0', borderTop: '1px solid #F2F4F7' }}>
                              {editId === item.id ? (
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <input value={editName} onChange={e => setEditName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') rename(item.id) }} style={{ ...inp, flex: 1 }} autoFocus />
                                  <button onClick={() => rename(item.id)} style={{ fontSize: 12, color: '#fff', background: '#2F6DB5', border: 'none', borderRadius: 6, padding: '5px 12px', cursor: 'pointer' }}>Save</button>
                                  <button onClick={() => setEditId(null)} style={{ fontSize: 12, color: '#344054', background: '#fff', border: '1px solid #D0D5DD', borderRadius: 6, padding: '5px 12px', cursor: 'pointer' }}>Cancel</button>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, flexWrap: 'wrap' }}>
                                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flex: '1 1 260px', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={item.status === 'completed'} onChange={e => toggle(item.id, e.target.checked)} style={{ marginTop: 3 }} />
                                    <span>
                                      <span style={{ color: item.status === 'completed' ? '#98A2B3' : '#101828', textDecoration: item.status === 'completed' ? 'line-through' : 'none' }}>{item.step_no ? `${item.step_no}  ` : ''}{item.name}</span>
                                      {item.owner && <span style={{ display: 'block', fontSize: 11, color: '#98A2B3' }}>{item.owner}{(() => { const o = String(item.owner).toLowerCase(); const names = (team ?? []).filter(m => m.project_id === item.project_id && m.role && o.includes(String(m.role).toLowerCase())).map(m => m.person_name); return names.length ? ' · ' + names.join(', ') : '' })()}</span>}
                                      {approvals.filter(a => a.milestone_id === item.id).map(a => (
                                        <a key={a.id} href={`/dev?tab=${encodeURIComponent(a.tab)}`} onClick={e => e.stopPropagation()} style={{ display: 'inline-block', marginTop: 3, marginRight: 10, fontSize: 11, fontWeight: 600, color: a.done ? '#067647' : a.bad ? '#B42318' : '#2F6DB5', textDecoration: 'none' }}>{a.prefix} · {a.label}: {a.status}</a>
                                      ))}
                                    </span>
                                  </label>
                                  <input type="number" defaultValue={item.quoted_cost ?? ''} key={item.id + ':' + (item.quoted_cost ?? '')} onBlur={e => { if (String(item.quoted_cost ?? '') !== e.target.value) saveQuote(item.id, e.target.value) }} placeholder="Quote" title={`Quoted cost (${cur()})`} style={{ ...inp, width: 110 }} />
                                  <span style={{ width: 84, textAlign: 'right', fontSize: 12, color: stepSpent > 0 && item.quoted_cost && stepSpent > num(item.quoted_cost) ? '#B42318' : '#667085' }}>{stepSpent ? money(stepSpent) : '—'}</span>
                                  <button onClick={() => { setExpFor(expFor === item.id ? null : item.id); setExp({}) }} style={{ fontSize: 11, color: '#2F6DB5', background: 'none', border: '1px solid #2F6DB5', borderRadius: 6, padding: '3px 8px', cursor: 'pointer' }}>+ Expense</button>
                                  <button onClick={() => { setEditId(item.id); setEditName(item.name ?? '') }} style={{ fontSize: 11, color: '#667085', background: 'none', border: '1px solid #D0D5DD', borderRadius: 6, padding: '3px 8px', cursor: 'pointer' }}>Edit</button>
                                  <button onClick={() => remove(item.id)} style={{ fontSize: 16, color: '#D1D5DB', background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
                                </div>
                              )}
                              {expFor === item.id && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8, margin: '8px 0 2px 24px', padding: 10, background: '#F9FAFB', borderRadius: 8 }}>
                                  <div><label style={lbl}>What for</label><input style={inp} value={exp.description ?? ''} onChange={e => setExp({ ...exp, description: e.target.value })} placeholder={item.name} /></div>
                                  <div><label style={lbl}>Amount ({cur()})</label><input type="number" style={inp} value={exp.amount ?? ''} onChange={e => setExp({ ...exp, amount: e.target.value })} /></div>
                                  <div><label style={lbl}>Date</label><input type="date" style={inp} value={exp.spent_on ?? ''} onChange={e => setExp({ ...exp, spent_on: e.target.value })} /></div>
                                  {pRooms.length > 0 && <div><label style={lbl}>Room (optional)</label><select style={inp} value={exp.room_id ?? ''} onChange={e => setExp({ ...exp, room_id: e.target.value })}><option value="">Not on a room</option>{pRooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>}
                                  {pBudget.length > 0 && <div><label style={lbl}>Pays budget line (optional)</label><select style={inp} value={exp.budget_item_id ?? ''} onChange={e => setExp({ ...exp, budget_item_id: e.target.value })}><option value="">Not on a budget line</option>{pBudget.map(b => <option key={b.id} value={b.id}>{b.name.length > 48 ? b.name.slice(0, 48) + '…' : b.name}</option>)}</select></div>}
                                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={exp.from_savings !== false} onChange={e => setExp({ ...exp, from_savings: e.target.checked })} />Paid from savings</label>
                                  <div style={{ alignSelf: 'end' }}><button onClick={() => addExpense(item)} disabled={!exp.amount} style={{ width: '100%', padding: '8px', borderRadius: 8, border: 'none', background: '#2F6DB5', color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>Log expense</button></div>
                                </div>
                              )}
                              {stepExp.map(e => (
                                <div key={e.id} style={{ display: 'flex', gap: 10, fontSize: 12, color: '#667085', margin: '4px 0 0 24px', alignItems: 'center' }}>
                                  <span style={{ width: 88 }}>{e.spent_on}</span><span style={{ flex: 1 }}>{e.description}{e.room_id ? ` · ${(rooms || []).find(r => r.id === e.room_id)?.name ?? 'room'}` : ''}{e.from_savings ? '' : ' (not from savings)'}</span>
                                  <b style={{ color: '#B54708' }}>{money(num(e.amount))}</b>
                                  <button onClick={() => run(supabase.from('dev_expenses').delete().eq('id', e.id))} style={{ fontSize: 14, color: '#D1D5DB', background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
                                </div>
                              ))}
                            </div>
                          )
                        })}
                        <div style={{ display: 'flex', gap: 8, paddingTop: 8 }}>
                          <input value={newTask} onChange={e => setNewTask(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addStep(phase) }} placeholder="Add a step to this phase…" style={{ ...inp, flex: 1 }} />
                          <button onClick={() => addStep(phase)} style={{ fontSize: 12, color: '#fff', background: '#2F6DB5', border: 'none', borderRadius: 6, padding: '5px 14px', cursor: 'pointer' }}>Add</button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </>
      )}
    </div>
  )
}
