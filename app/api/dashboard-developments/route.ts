import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { companySymbol } from '@/lib/company-currency-server'

// Dashboard → Developments box. One card per development project of the caller's own company, from the same rows the
// Developments tab uses (dev_projects, dev_milestones, dev_units, dev_rooms), so the two always agree. Read-only.
export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const biz = c.businessId
  const [{ data: projects }, { data: steps }, { data: units }, { data: rooms }, symbol] = await Promise.all([
    db.from('dev_projects').select('id,name,location,status,total_budget,spent,image_url,created_at').eq('user_id', biz).order('created_at'),
    db.from('dev_milestones').select('project_id,status').eq('user_id', biz),
    db.from('dev_units').select('project_id').eq('user_id', biz),
    db.from('dev_rooms').select('project_id,kind').eq('user_id', biz),
    companySymbol(biz),
  ])
  const n = (rows: any[] | null, id: string, f?: (r: any) => boolean) => (rows ?? []).filter((r: any) => r.project_id === id && (!f || f(r))).length
  return NextResponse.json({
    symbol,
    projects: (projects ?? []).map((p: any) => ({
      id: p.id, name: p.name, location: p.location, status: p.status, image_url: p.image_url,
      budget: Number(p.total_budget) || 0, spent: Number(p.spent) || 0,
      steps: n(steps, p.id), done: n(steps, p.id, r => r.status === 'completed'), units: n(units, p.id), rooms: n(rooms, p.id), bedrooms: n(rooms, p.id, r => r.kind === 'Bedroom'),
    })),
  })
}
