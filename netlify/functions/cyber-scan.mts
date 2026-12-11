// Runs every hour: NOVOURQ CYBER scans the company's own website and portal, checks the inbox for scams,
// and raises one portal alert per new problem. No one needs to do anything.
import { schedule } from '@netlify/functions'
import { ownerBusinessId } from '../../lib/cyber'
import { runSelfScan } from '../../lib/cyber-scan'

export const handler = schedule('7 * * * *', async () => {
  const biz = await ownerBusinessId()
  if (!biz) { console.log('[cyber-scan] platform owner not found'); return { statusCode: 200 } }
  const r: any = await runSelfScan(biz)
  console.log('[cyber-scan]', r.error ?? `scanned ${r.results?.length ?? 0} sites, ${r.newAlerts} new alert(s)`)
  return { statusCode: 200 }
})
