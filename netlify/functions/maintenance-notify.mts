// Runs every 5 minutes: emails tenants, landlords and linked partners when a repair is reported, started or fixed,
// and drafts a request to the nearest contractor for each new repair (a text to their phone, or an email). The draft
// waits in AI Approvals; nothing is sent to the contractor until a person presses Approve.
import { schedule } from '@netlify/functions'
import { runMaintenanceNotify } from '../../lib/maintenance-notify'

export const handler = schedule('*/5 * * * *', async () => {
  const r = await runMaintenanceNotify()
  console.log('[maintenance-notify]', JSON.stringify(r))
  try {
    const { proposePmContractorRequests } = await import('../../lib/ai-contractors')
    const d = await proposePmContractorRequests({ hours: 24, quiet: true })
    if (d.queued || d.errors.length) console.log('[maintenance-notify] contractor requests', JSON.stringify(d))
  } catch (e: any) { console.error('[maintenance-notify] contractor requests failed:', e?.message) }
  return { statusCode: r.errors.length ? 500 : 200 }
})
