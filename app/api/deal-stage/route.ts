import { NextRequest, NextResponse } from 'next/server'
import { requireUser, serviceClient } from '@/lib/admin-auth'
import { onStageChange } from '@/lib/deal-automation'
import { ALL_STAGES } from '@/lib/deal-stages'

// Saved Deals: move a deal to a stage (the portal then makes the task and email draft for that stage), or save the lawyer and planner emails.
//   POST {dealId, stage}                       -> { success, task, email }
//   POST {dealId, lawyerEmail?, plannerEmail?} -> { success }
export async function POST(req: NextRequest) {
  const uid = await requireUser(req)
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (!b.dealId) return NextResponse.json({ error: 'dealId is required' }, { status: 400 })
  const { data: deal } = await serviceClient.from('investment_deals').select('id,data').eq('id', b.dealId).eq('user_id', uid).maybeSingle()
  if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 })
  if (b.lawyerEmail !== undefined || b.plannerEmail !== undefined) {
    const ok = (v: unknown) => { const s = String(v ?? '').trim().slice(0, 200); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '' }
    const data = { ...(deal.data ?? {}), ...(b.lawyerEmail !== undefined ? { lawyerEmail: ok(b.lawyerEmail) } : {}), ...(b.plannerEmail !== undefined ? { plannerEmail: ok(b.plannerEmail) } : {}) }
    const { error } = await serviceClient.from('investment_deals').update({ data }).eq('id', deal.id).eq('user_id', uid)
    return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ success: true })
  }
  if (!ALL_STAGES.includes(String(b.stage))) return NextResponse.json({ error: 'Unknown stage' }, { status: 400 })
  const { error } = await serviceClient.from('investment_deals').update({ stage: b.stage, stage_updated_at: new Date().toISOString() }).eq('id', deal.id).eq('user_id', uid)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const r = await onStageChange(uid, deal.id, String(b.stage)).catch(() => ({ task: false, email: false }))
  return NextResponse.json({ success: true, ...r })
}
