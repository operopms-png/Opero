// Runs every hour. The Holy Trinity reads patterns in each company's records, opens cases, and learns from
// what staff approved or rejected. Skips any company that pressed Pause All. See lib/trinity.ts.
import { schedule } from '@netlify/functions'
import { runSweep } from '../../lib/trinity'

export const handler = schedule('0 * * * *', async () => {
  const r = await runSweep()
  console.log('[trinity-sweep]', JSON.stringify(r))
  return { statusCode: 200 }
})
