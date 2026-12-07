// Runs every 30 minutes. The logic is in lib/commerce-sync.ts; this file only wires it to Netlify's scheduler.
// For a manual run use app/api/cron/commerce-sync/route.ts, which runs the same pass.
import { schedule } from '@netlify/functions'
import { runCommerceSync } from '../../lib/commerce-sync'

export const handler = schedule('*/30 * * * *', async () => {
  const r = await runCommerceSync()
  console.log('[commerce-sync]', r.summary)
  return { statusCode: r.ok ? 200 : 500 }
})
