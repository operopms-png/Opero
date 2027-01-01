// Does the daily Competitor Intelligence research for the platform owner's business (background functions may run up to 15 minutes).
import { ownerBusinessId } from '../../lib/cyber'
import { compResearchAll } from '../../lib/competitors'

export default async (req: Request) => {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('Forbidden', { status: 403 })
  const biz = await ownerBusinessId()
  if (!biz) { console.log('[competitor-research] platform owner not found'); return new Response('ok') }
  console.log('[competitor-research]', JSON.stringify(await compResearchAll(biz)))
  return new Response('ok')
}
