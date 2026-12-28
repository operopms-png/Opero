export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { requireUser, serviceClient as db } from '@/lib/admin-auth'
import { viewerFor } from '@/lib/maintenance-feed'
import { MAINT_TABLE, type RepairKind } from '@/lib/repairs'

// The landlord's own yes to a quote staff have picked (Staff Centre -> Operations -> Repairs). A person only —
// the AI never calls this, and staff cannot call it for the landlord.
//   POST {source, id}
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function POST(req: NextRequest) {
  const uid = await requireUser(req); if (!uid) return bad('Not signed in', 401)
  const v = await viewerFor('landlord', { uid }); if (!v) return bad('Not a landlord portal', 403)
  const b = await req.json().catch(() => null); if (!b?.source || !b?.id) return bad('Missing details')
  const table = MAINT_TABLE[b.source as RepairKind]; if (!table) return bad('Unknown ticket type')
  const { data: job } = await db.from(table).select('id,property_id,selected_quote_id,user_id').eq('id', b.id).eq('user_id', v.businessId).maybeSingle()
  if (!job) return bad('Not found', 404)
  if (!job.selected_quote_id) return bad('There is no quote waiting for your approval on this job')
  const owns = v.pairs.some(p => p.pm === job.property_id || p.estate === job.property_id)
  if (!owns) return bad('Not your property', 403)
  const { error } = await db.from(table).update({ quote_approved_at: new Date().toISOString(), quote_approved_by: v.name }).eq('id', job.id).eq('user_id', v.businessId)
  if (error) return bad(error.message, 500)
  return NextResponse.json({ ok: true })
}
