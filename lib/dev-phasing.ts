// Developments -> Checklist -> Suggested phasing.
// One place that works out every phasing number, used by the Checklist screen and by The Holy Trinity / The Holy Ghost,
// so what you see and what the AI says always match. Nothing here is stored except the planned amount per stage
// (dev_phasing); steps done, spent, quoted and "funded by savings" come from dev_milestones, dev_expenses and dev_savings.

export type Stage = {
  id: string; project_id: string; sort_order: number; name: string
  phase_nos: number[]; summary?: string | null; note?: string | null; planned: number | string
}

// The suggestion: shares of the project budget. Phase numbers match the standard 15-phase checklist.
export const DEFAULT_STAGES: { name: string; phase_nos: number[]; share: number; summary: string; note: string }[] = [
  { name: 'Pre-build', phase_nos: [1, 2, 3, 4, 5, 6, 7, 8], share: 10,
    summary: 'Land, surveys, design, approvals, finance and insurance, and choosing the contractor.',
    note: 'Paid before any building starts. Land is the biggest single item.' },
  { name: 'Stage 1: site preparation, foundations, ground and 1st floor', phase_nos: [9, 10, 11], share: 31,
    summary: 'Site preparation, foundations, stair core and services, ground and 1st floor, then letting those flats.',
    note: 'Costs more than a quarter of the build because the foundations, stair core and services are sized for the whole building now.' },
  { name: 'Stage 2: 2nd floor', phase_nos: [12], share: 14,
    summary: 'The 2nd floor, built above the let flats.',
    note: 'Needs a protected stair route and separate access while tenants live below.' },
  { name: 'Stage 3: 3rd floor and rooftop', phase_nos: [13], share: 18,
    summary: 'The 3rd floor, the roof and the rooftop pool, sun deck, bar and lounge.',
    note: 'The rooftop fit-out can run over; get it priced separately.' },
  { name: 'External works and handover', phase_nos: [14, 15], share: 9,
    summary: 'Car park, gardens and hedges, then final accounts, certificates and handover.',
    note: '' },
  { name: 'Contingency and professional fees', phase_nos: [], share: 18,
    summary: 'Held back: about 10% contingency plus quantity surveyor and site supervision.',
    note: 'Not tied to one phase. Release it only when a stage needs it.' },
]

const n = (v: any) => parseFloat(v) || 0
export const phaseNo = (phase?: string | null) => { const m = String(phase || '').match(/^\s*(\d+)/); return m ? parseInt(m[1], 10) : null }

// Stages built from a budget, rounded to the nearest £1,000; the last stage takes the rounding so the total is exact.
export function suggestedStages(budget: number) {
  const total = Math.round(budget)
  let used = 0
  return DEFAULT_STAGES.map((s, i) => {
    const planned = i === DEFAULT_STAGES.length - 1 ? total - used : Math.round(total * s.share / 100 / 1000) * 1000
    used += planned
    return { name: s.name, phase_nos: s.phase_nos, summary: s.summary, note: s.note || null, planned, sort_order: i + 1 }
  })
}

export type StageRow = {
  id: string; name: string; phase_nos: number[]; summary: string; note: string; planned: number; share: number
  cumulative: number; steps: number; stepsDone: number; status: 'Not started' | 'In progress' | 'Complete' | 'Held back'
  spent: number; quoted: number; left: number; fundedPct: number; fundedBy: 'Funded' | 'Part funded' | 'Not funded'
}

export function phasingRows(stages: Stage[], milestones: any[], expenses: any[], saved: number): StageRow[] {
  const sorted = [...stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const total = sorted.reduce((s, x) => s + n(x.planned), 0)
  let cum = 0
  return sorted.map(st => {
    const nos = st.phase_nos || []
    const steps = milestones.filter(m => nos.includes(phaseNo(m.phase) as number))
    const done = steps.filter(m => m.status === 'completed').length
    const planned = n(st.planned)
    cum += planned
    const spent = expenses.filter(e => nos.includes(phaseNo(e.phase) as number)).reduce((s, e) => s + n(e.amount), 0)
    const quoted = steps.reduce((s, m) => s + n(m.quoted_cost), 0)
    const fundedPct = cum <= 0 ? 100 : Math.max(0, Math.min(100, Math.round((saved - (cum - planned)) / (planned || 1) * 100)))
    const status = !nos.length ? 'Held back' : !steps.length ? 'Not started' : done === steps.length ? 'Complete' : done > 0 ? 'In progress' : 'Not started'
    return {
      id: st.id, name: st.name, phase_nos: nos, summary: st.summary || '', note: st.note || '', planned, share: total ? planned / total * 100 : 0,
      cumulative: cum, steps: steps.length, stepsDone: done, status, spent, quoted, left: planned - spent,
      fundedPct, fundedBy: saved >= cum ? 'Funded' : fundedPct > 0 ? 'Part funded' : 'Not funded',
    }
  })
}

// Cash needed before the first rent: everything up to and including the stage that holds phase 11 (letting).
export function cashBeforeRent(stages: Stage[]): { amount: number; stage: string } | null {
  const sorted = [...stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const i = sorted.findIndex(s => (s.phase_nos || []).includes(11))
  if (i < 0) return null
  return { amount: sorted.slice(0, i + 1).reduce((s, x) => s + n(x.planned), 0), stage: sorted[i].name }
}

// Spent on step expenses that no stage covers (so the stage figures plus this always equal the project's step expenses).
export function unassignedSpent(stages: Stage[], expenses: any[]): number {
  const all = new Set<number>(); stages.forEach(s => (s.phase_nos || []).forEach(p => all.add(p)))
  return expenses.filter(e => !all.has(phaseNo(e.phase) as number)).reduce((s, e) => s + n(e.amount), 0)
}
