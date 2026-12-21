// Saved deals by type and stage (Deal Analyser → Saved Deals), for Ask AI and The Holy Ghost. Server-only; read-only.
import { serviceClient as db } from '@/lib/admin-auth'
import { TRACKS, MIN_ROI, trackOf, stageOf } from './deal-stages'

export async function dealPipelineSummary(biz: string): Promise<string> {
  const { data } = await db.from('investment_deals').select('address,strategy,stage,track,data').eq('user_id', biz).order('created_at', { ascending: false }).limit(300)
  const { data: cs } = await db.from('estate_sales').select('status').eq('user_id', biz).limit(300)
  if (!data?.length && !cs?.length) return ''
  const out = [`## Saved deals by type and stage (Human Intelligence Hub → Client Properties → Deal Analyser → Saved Deals). Each deal is a Sublease, Buy with a mortgage, Buy with no mortgage or a Sale of our own property. Gates: numbers check needs a ${MIN_ROI}% minimum return on all the money in, then lawyer's legal review, then planning consultant's permitted development check (buying).`]
  for (const t of Object.keys(TRACKS) as (keyof typeof TRACKS)[]) {
    const mine = (data ?? []).filter((d: any) => trackOf({ ...d, ...(d.data ?? {}), track: d.track }) === t)
    if (!mine.length) continue
    const by: Record<string, string[]> = {}
    for (const d of mine as any[]) { const s = stageOf(t, d.stage); (by[s] ??= []).push(d.address || 'Deal') }
    out.push(`${TRACKS[t].label}: ${mine.length}. ` + Object.entries(by).map(([s, a]) => `${s} (${a.length}${s === 'Completed' || s === 'Rejected' ? '' : ': ' + a.slice(0, 3).join(', ')})`).join('; '))
  }
  if (cs?.length) out.push(`Client sales in Estate Agency: ${cs.length} (${[...new Set(cs.map((c: any) => c.status))].join(', ')}).`)
  return out.join('\n')
}
