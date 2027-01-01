// Runs daily at 06:10 UTC. It only starts the real run in competitor-research-background, because a scheduled function is cut off after 30 seconds.
import { schedule } from '@netlify/functions'

export const handler = schedule('10 6 * * *', async () => {
  const secret = process.env.CRON_SECRET, base = process.env.URL || process.env.DEPLOY_URL
  if (!secret || !base) { console.error('[competitor-research] CRON_SECRET or site address missing'); return { statusCode: 200 } }
  try {
    const res = await fetch(`${base}/.netlify/functions/competitor-research-background`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': secret }, body: '{}' })
    console.log('[competitor-research] started', res.status)
  } catch (e) { console.error('[competitor-research] could not start', e instanceof Error ? e.message : e) }
  return { statusCode: 200 }
})
