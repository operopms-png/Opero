import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { commanderRoster, fatherInstruct, sonRunDivisions, ghostReadNow } from '@/lib/trinity-agents'

// Staff Centre -> The Holy Trinity -> Command: the three commanders (Father, Son, Holy Ghost) over the workers, for the caller's own company.
//   GET                                          -> each commander's workers, last-30-day work, what waits for a person, and what stays locked
//   POST { action: 'father', text }              -> the Father turns an instruction into tasks and approval drafts
//   POST { action: 'son_run' }                   -> admin: the Son runs the divisions now
//   POST { action: 'ghost_read' }                -> admin: the Holy Ghost reads the patterns now
//   POST { action: 'ghost_decide' }              -> the Holy Ghost decides the waiting drafts as the owner would (a person still taps)
export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await commanderRoster(c.businessId))
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await req.json().catch(() => ({})); const who = `${c.name || 'Staff'} (${c.email})`
  if (b.action === 'father') {
    const t = String(b.text ?? '').trim()
    if (!t) return NextResponse.json({ error: 'Type an instruction first.' }, { status: 400 })
    const r = await fatherInstruct(c.businessId, t, who)
    return 'error' in r ? NextResponse.json({ error: r.error }, { status: 502 }) : NextResponse.json({ ok: true, ...r })
  }
  if (b.action === 'ghost_decide') { const { decideWaiting } = await import('@/lib/ghost-decisions'); return NextResponse.json({ ok: true, ...(await decideWaiting(c.businessId)) }) }
  if (!c.isAdmin) return NextResponse.json({ error: 'Only an account admin can do that.' }, { status: 403 })
  if (b.action === 'son_run') { const r = await sonRunDivisions(c.businessId, who); return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error ?? 'Could not start the run.' }, { status: 502 }) }
  if (b.action === 'ghost_read') return NextResponse.json({ ok: true, result: await ghostReadNow(c.businessId, who) })
  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}
