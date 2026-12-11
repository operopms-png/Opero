import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { companySymbol } from '@/lib/company-currency-server'
import { projectPayables } from '@/lib/dev-payables'

// Dashboard → Developments box. One card per development project of the caller's own company, from the same rows the
// Developments tab uses (dev_projects, dev_milestones, dev_units, dev_rooms), so the two always agree. Read-only.
export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const biz = c.businessId
  const [{ data: projects }, { data: steps }, { data: units }, { data: rooms }, { data: lines }, { data: exps }, { data: office }, symbol] = await Promise.all([
    db.from('dev_projects').select('id,name,location,status,total_budget,spent,image_url,created_at').eq('user_id', biz).order('created_at'),
    db.from('dev_milestones').select('project_id,status').eq('user_id', biz),
    db.from('dev_units').select('project_id').eq('user_id', biz),
    db.from('dev_rooms').select('project_id,kind').eq('user_id', biz),
    db.from('dev_budget_items').select('id,project_id,budgeted,actual').eq('user_id', biz),
    db.from('dev_expenses').select('project_id,budget_item_id,amount').eq('user_id', biz),
    db.from('office_expenses').select('property_name,amount').eq('user_id', biz).not('property_name', 'is', null),
    companySymbol(biz),
  ])
  const n = (rows: any[] | null, id: string, f?: (r: any) => boolean) => (rows ?? []).filter((r: any) => r.project_id === id && (!f || f(r))).length
  // Same sums as the Developments tab: Spent = Expenses-tab costs tagged to the project + budget-line figures typed in + every payment logged on it, each counted once. Outstanding = agreed less paid, per budget line.
  const num = (v: any) => parseFloat(v) || 0
  const spentOf = (p: any) => (office ?? []).filter((e: any) => e.property_name === p.name).reduce((s: number, e: any) => s + num(e.amount), 0) + (lines ?? []).filter((b: any) => b.project_id === p.id).reduce((s: number, b: any) => s + num(b.actual), 0) + (exps ?? []).filter((e: any) => e.project_id === p.id).reduce((s: number, e: any) => s + num(e.amount), 0)
  const payOf = (p: any) => projectPayables((lines ?? []).filter((b: any) => b.project_id === p.id), exps ?? [])
  return NextResponse.json({
    symbol,
    projects: (projects ?? []).map((p: any) => ({
      id: p.id, name: p.name, location: p.location, status: p.status, image_url: p.image_url,
      budget: Number(p.total_budget) || 0, spent: spentOf(p), outstanding: payOf(p).outstanding, agreed: payOf(p).agreed,
      steps: n(steps, p.id), done: n(steps, p.id, r => r.status === 'completed'), units: n(units, p.id), rooms: n(rooms, p.id), bedrooms: n(rooms, p.id, r => r.kind === 'Bedroom'),
    })),
  })
}
