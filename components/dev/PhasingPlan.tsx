'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { cur } from '@/lib/company-currency'
import { phasingRows, cashBeforeRent, unassignedSpent, suggestedStages, type Stage } from '@/lib/dev-phasing'

// Real Estate Intelligence -> Developments -> Projects -> Checklist -> Suggested phasing.
// A plan for paying for the build in stages. Only the planned amount per stage is stored (dev_phasing).
// Steps done, status, spent and "funded by savings" are worked out from the Checklist (dev_milestones, dev_expenses,
// dev_savings), so nothing here is counted twice and it moves when the Checklist moves.

const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 500, color: '#344054', marginBottom: 4 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' }
const card: React.CSSProperties = { background: '#fff', borderRadius: 14, border: '1px solid #E4E7EC', boxShadow: '0 1px 3px rgba(16,24,40,.06)' }
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2F6DB5' }
const money = (n: number) => `${cur()}${Math.round(n).toLocaleString()}`
const num = (v: any) => parseFloat(v) || 0
const btn = (bg: string, color = '#fff', border = 'none'): React.CSSProperties => ({ fontSize: 12, fontWeight: 600, color, background: bg, border, borderRadius: 6, padding: '6px 12px', cursor: 'pointer' })

const STATUS: Record<string, { bg: string; fg: string }> = {
  'Not started': { bg: '#F2F4F7', fg: '#475467' },
  'In progress': { bg: '#FEF0C7', fg: '#B54708' },
  'Complete': { bg: '#D1FADF', fg: '#067647' },
  'Held back': { bg: '#EAF3FC', fg: '#2F6DB5' },
}

export default function PhasingPlan({ projectId, accountId, stages, milestones, expenses, saved, budget, reload }: {
  projectId: string; accountId?: string; stages: Stage[]; milestones: any[]; expenses: any[]; saved: number; budget: number
  reload: () => Promise<void> | void
}) {
  const [open, setOpen] = useState(true)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState<any>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const rows = phasingRows(stages, milestones, expenses, saved)
  const total = rows.reduce((s, r) => s + r.planned, 0)
  const diff = total - budget
  const cash = cashBeforeRent(stages)
  const unassigned = unassignedSpent(stages, expenses)

  async function run(p: PromiseLike<{ error: any }>) {
    setBusy(true)
    const { error } = await p
    setBusy(false)
    if (error) { setErr(error.message); return false }
    setErr(''); await reload(); return true
  }
  const suggest = async () => {
    if (!accountId) return
    if (budget <= 0) { setErr('Set a budget for this project on the Budget tab first. The suggestion is a share of it.'); return }
    await run(supabase.from('dev_phasing').insert(suggestedStages(budget).map(s => ({ ...s, user_id: accountId, project_id: projectId }))))
  }
  const reset = async () => {
    if (!accountId) return
    if (!window.confirm(`Replace this plan with the suggested stages, based on the project budget of ${money(budget)}? Your edited amounts will be lost.`)) return
    if (budget <= 0) { setErr('Set a budget for this project on the Budget tab first.'); return }
    const ok = await run(supabase.from('dev_phasing').delete().eq('project_id', projectId))
    if (ok) await run(supabase.from('dev_phasing').insert(suggestedStages(budget).map(s => ({ ...s, user_id: accountId, project_id: projectId }))))
  }
  const savePlanned = (id: string, was: number, v: string) => {
    const planned = Math.max(0, num(v))
    if (planned !== was) run(supabase.from('dev_phasing').update({ planned }).eq('id', id))
  }
  const del = (id: string, name: string) => { if (window.confirm(`Remove the stage "${name}" from the plan?`)) run(supabase.from('dev_phasing').delete().eq('id', id)) }
  const addStage = async () => {
    if (!accountId || !form.name?.trim()) return
    const nos = String(form.phases || '').split(/[,\s]+/).map((x: string) => parseInt(x, 10)).filter((x: number) => x >= 1 && x <= 99)
    const ok = await run(supabase.from('dev_phasing').insert({
      user_id: accountId, project_id: projectId, name: form.name.trim(), phase_nos: Array.from(new Set(nos)),
      planned: Math.max(0, num(form.planned)), summary: form.summary?.trim() || null, sort_order: (stages.reduce((m, s) => Math.max(m, s.sort_order ?? 0), 0)) + 1,
    }))
    if (ok) { setForm({}); setAdding(false) }
  }
  const topUp = async () => {
    if (!accountId || diff <= 0) return
    if (!window.confirm(`Add a budget line of ${money(diff)} (Phasing plan top-up) so the project budget matches the plan total of ${money(total)}?`)) return
    await run(supabase.from('dev_budget_items').insert({ user_id: accountId, project_id: projectId, name: 'Phasing plan top-up', category: 'Phasing plan', budgeted: diff }))
  }

  const stat = (label: string, value: string, sub?: string, color = '#101828') => (
    <div style={{ ...card, padding: '12px 14px', boxShadow: 'none', background: '#FAFBFC' }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#667085' }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color, marginTop: 4 }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: '#667085', marginTop: 2 }}>{sub}</div>}
    </div>
  )

  return (
    <div style={{ ...card, padding: 18, marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={eyebrow}>Suggested phasing</div>
          {rows.length > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#2F6DB5', background: '#E1ECFA', borderRadius: 20, padding: '2px 8px' }}>SUGGESTION</span>}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {rows.length > 0 && <button onClick={() => setAdding(!adding)} style={btn('#fff', '#2F6DB5', '1px solid #2F6DB5')}>{adding ? 'Cancel' : '+ Add stage'}</button>}
          {rows.length > 0 && <button onClick={reset} disabled={busy} style={btn('#fff', '#475467', '1px solid #D0D5DD')}>Reset to suggestion</button>}
          <button onClick={() => setOpen(!open)} style={btn('#fff', '#475467', '1px solid #D0D5DD')}>{open ? 'Hide' : 'Show'}</button>
        </div>
      </div>
      <div style={{ fontSize: 13, color: '#667085', marginTop: 6 }}>
        A way to pay for the build in stages, floor by floor. It is a starting point: change any planned amount and the rest follows. Spent, status and funding come from the Checklist below, so nothing is entered twice.
      </div>
      {err && <div style={{ background: '#FEF3F2', color: '#B42318', borderRadius: 8, padding: '8px 12px', fontSize: 13, marginTop: 10 }}>{err}</div>}

      {open && (rows.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '28px 0 10px' }}>
          <div style={{ color: '#98A2B3', fontSize: 14, marginBottom: 12 }}>No phasing plan for this project yet.</div>
          <button onClick={suggest} disabled={busy} style={btn('#2F6DB5')}>{busy ? 'Adding…' : 'Suggest a phasing plan'}</button>
          <div style={{ fontSize: 12, color: '#98A2B3', marginTop: 8 }}>Splits the project budget ({money(budget)}) across pre-build, three build stages, external works and a contingency.</div>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10, margin: '14px 0' }}>
            {stat('Plan total', money(total), `${rows.length} stages`)}
            {stat('Project budget', money(budget), 'From the Budget tab')}
            {stat(diff > 0 ? 'Plan is over budget by' : diff < 0 ? 'Plan is under budget by' : 'Plan matches budget', diff === 0 ? '—' : money(Math.abs(diff)), undefined, diff > 0 ? '#B54708' : '#101828')}
            {cash && stat('Cash needed before first rent', money(cash.amount), `Up to the end of ${cash.stage.split(':')[0]}`, '#2F6DB5')}
            {stat('Saved so far', money(saved), cash ? `${Math.min(100, Math.round(saved / cash.amount * 100))}% of that cash` : 'From the savings above', '#067647')}
          </div>

          {diff > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', background: '#FFFAEB', border: '1px solid #FEDF89', borderRadius: 10, padding: '10px 14px', marginBottom: 12, fontSize: 13, color: '#93370D' }}>
              <span>The plan is {money(diff)} more than the project budget. Adding the difference to the budget keeps the Dashboard and the Budget tab in line.</span>
              <button onClick={topUp} disabled={busy} style={btn('#B54708')}>Add {money(diff)} to the budget</button>
            </div>
          )}

          {adding && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginBottom: 12, padding: 12, background: '#FAFBFC', borderRadius: 10, border: '1px solid #EAECF0' }}>
              <div><label style={lbl}>Stage name</label><input style={inp} value={form.name ?? ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Stage 4: car park" /></div>
              <div><label style={lbl}>Checklist phases (numbers)</label><input style={inp} value={form.phases ?? ''} onChange={e => setForm({ ...form, phases: e.target.value })} placeholder="e.g. 9, 10" /></div>
              <div><label style={lbl}>Planned ({cur()})</label><input type="number" style={inp} value={form.planned ?? ''} onChange={e => setForm({ ...form, planned: e.target.value })} /></div>
              <div style={{ alignSelf: 'end' }}><button onClick={addStage} disabled={!form.name?.trim() || busy} style={{ ...btn('#12B76A'), width: '100%', padding: 9 }}>Add stage</button></div>
            </div>
          )}

          <div style={{ border: '1px solid #EAECF0', borderRadius: 10, overflow: 'hidden' }}>
            {rows.map((r, i) => (
              <div key={r.id} style={{ padding: '14px 16px', borderTop: i ? '1px solid #EAECF0' : 'none', background: r.status === 'In progress' ? '#F5F9FF' : '#fff' }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: '#EAF3FC', color: '#2F6DB5', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</div>
                  <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#101828' }}>{r.name}</span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: STATUS[r.status].bg, color: STATUS[r.status].fg }}>{r.status.toUpperCase()}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#667085', marginTop: 3 }}>
                      {r.phase_nos.length ? `Checklist phase${r.phase_nos.length > 1 ? 's' : ''} ${r.phase_nos.join(', ')}${r.steps ? ` · ${r.stepsDone} of ${r.steps} steps done` : ''}` : 'Not tied to a checklist phase'}
                    </div>
                    {r.summary && <div style={{ fontSize: 13, color: '#344054', marginTop: 6 }}>{r.summary}</div>}
                    {r.note && <div style={{ fontSize: 12, color: '#667085', marginTop: 4, fontStyle: 'italic' }}>{r.note}</div>}
                  </div>
                  <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 110 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#667085', marginBottom: 3 }}>Planned</div>
                      <input type="number" key={r.id + r.planned} defaultValue={r.planned} onBlur={e => savePlanned(r.id, r.planned, e.target.value)} style={{ ...inp, width: 118, fontWeight: 700, padding: '6px 8px' }} />
                      <div style={{ fontSize: 11.5, color: '#98A2B3', marginTop: 3 }}>{r.share.toFixed(0)}% of the plan</div>
                    </div>
                    <div style={{ minWidth: 90 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#667085', marginBottom: 3 }}>Spent</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: r.phase_nos.length ? '#B54708' : '#98A2B3', paddingTop: 6 }}>{r.phase_nos.length ? money(r.spent) : '—'}</div>
                      {r.phase_nos.length > 0 && <div style={{ fontSize: 11.5, color: r.left < 0 ? '#B42318' : '#98A2B3', marginTop: 3 }}>{r.left < 0 ? `${money(-r.left)} over` : `${money(r.left)} left`}</div>}
                    </div>
                    <div style={{ minWidth: 100 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#667085', marginBottom: 3 }}>Cumulative</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: '#344054', paddingTop: 6 }}>{money(r.cumulative)}</div>
                      <div style={{ fontSize: 11.5, color: '#98A2B3', marginTop: 3 }}>cash needed to here</div>
                    </div>
                    <button onClick={() => del(r.id, r.name)} title="Remove stage" style={{ fontSize: 16, color: '#D1D5DB', background: 'none', border: 'none', cursor: 'pointer', alignSelf: 'center' }}>×</button>
                  </div>
                </div>
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ flex: 1, height: 6, background: '#F2F4F7', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${r.fundedPct}%`, background: r.fundedBy === 'Funded' ? '#12B76A' : '#2F6DB5' }} />
                  </div>
                  <span style={{ fontSize: 11.5, color: '#667085', width: 168, textAlign: 'right' }}>{r.fundedBy === 'Funded' ? 'Covered by savings' : r.fundedBy === 'Part funded' ? `${r.fundedPct}% covered by savings` : 'Not yet covered by savings'}</span>
                </div>
              </div>
            ))}
          </div>
          {unassigned > 0 && <div style={{ fontSize: 12, color: '#667085', marginTop: 8 }}>{money(unassigned)} of step expenses sit on phases that no stage covers.</div>}
          <div style={{ fontSize: 12, color: '#98A2B3', marginTop: 8 }}>
            Savings cover the stages in order: the first {money(saved)} saved goes to stage 1, then stage 2, and so on. This is a planning view; it does not move any money.
          </div>
        </>
      ))}
    </div>
  )
}
