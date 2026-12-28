export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { MAINT_TABLE, type RepairKind } from '@/lib/repairs'
import { sendEmail } from '@/lib/send-email'

// Staff tell the chosen contractor to go ahead — only once the landlord has approved the quote (checked here
// again, not just in the UI). A plain staff action; the AI never calls this.
//   POST {source, id}
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  const b = await req.json().catch(() => null); if (!b?.source || !b?.id) return bad('Missing details')
  const table = MAINT_TABLE[b.source as RepairKind]; if (!table) return bad('Unknown ticket type')
  const { data: job } = await db.from(table).select('id,title,property_id,selected_quote_id,quote_approved_at,instructed_at').eq('id', b.id).eq('user_id', c.businessId).maybeSingle()
  if (!job) return bad('Not found', 404)
  if (!job.selected_quote_id) return bad('Pick a quote first')
  if (!job.quote_approved_at) return bad('The landlord has not approved this quote yet')
  if (job.instructed_at) return NextResponse.json({ ok: true, already: true })
  const { data: quote } = await db.from('repair_quotes').select('amount,currency,contractor_id').eq('id', job.selected_quote_id).maybeSingle()
  const { data: contractor } = quote?.contractor_id ? await db.from('vendor_contractors').select('name,email').eq('id', quote.contractor_id).maybeSingle() : { data: null }
  if (contractor?.email) {
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#14171f"><p>Hello ${contractor.name},</p><p>Your quote${quote?.amount != null ? ` of ${quote.currency || ''} ${Number(quote.amount).toFixed(2)}` : ''} for <b>${job.title}</b> has been approved. Please go ahead.</p></div>`
    await sendEmail(contractor.email, `Go ahead: ${job.title}`, html).catch(() => {})
  }
  const { error } = await db.from(table).update({ instructed_at: new Date().toISOString() }).eq('id', job.id).eq('user_id', c.businessId)
  if (error) return bad(error.message, 500)
  return NextResponse.json({ ok: true })
}
