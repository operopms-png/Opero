// Developments → Budget: what was agreed, what has been paid and what is still owed, per budget line.
// One real payment is ONE dev_expenses row. A row linked to a line (budget_item_id) counts as paid on that line AND in the project's Spent,
// the same row both times, so nothing is counted twice. `actual` on a line is the older hand-typed paid figure and still counts as paid.
// A line only counts as owed once it is agreed: status "Agreed" (active) or "Paid", or anything has been paid on it. A line left on
// "Planned" (pending, nothing paid) is an estimate, so it is not counted as money you owe, which keeps big estimates from looking like debts.
export type Payable = { agreed: number; paid: number; outstanding: number; state: 'planned' | 'none' | 'part' | 'paid' | 'over' }
const num = (v: any) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0 }

export function linePayable(item: any, expenses: any[]): Payable {
  const agreed = num(item?.budgeted)
  const paid = num(item?.actual) + (expenses || []).filter(e => e.budget_item_id === item?.id).reduce((s, e) => s + num(e.amount), 0)
  const committed = item?.status === 'active' || item?.status === 'paid' || paid > 0
  if (!committed) return { agreed, paid: 0, outstanding: 0, state: 'planned' }
  const outstanding = Math.max(0, agreed - paid)
  const state: Payable['state'] = paid <= 0 ? 'none' : agreed > 0 && paid > agreed + 0.005 ? 'over' : outstanding <= 0.005 ? 'paid' : 'part'
  return { agreed, paid, outstanding, state }
}

export function projectPayables(items: any[], expenses: any[]): { agreed: number; paid: number; outstanding: number; planned: number } {
  return (items || []).reduce((t, b) => {
    const p = linePayable(b, expenses)
    return p.state === 'planned'
      ? { ...t, planned: t.planned + p.agreed }
      : { ...t, agreed: t.agreed + p.agreed, paid: t.paid + p.paid, outstanding: t.outstanding + p.outstanding }
  }, { agreed: 0, paid: 0, outstanding: 0, planned: 0 })
}

export const STATE_LABEL: Record<Payable['state'], string> = { planned: 'Planned', none: 'Not paid', part: 'Part paid', paid: 'Paid in full', over: 'Over agreed' }
