// Runs once a day: checks the public list of weaknesses attackers are using now and notes the ones that touch our software.
import { schedule } from '@netlify/functions'
import { ownerBusinessId } from '../../lib/cyber'
import { runIntelFeed } from '../../lib/cyber-intel'

export const handler = schedule('41 6 * * *', async () => {
  const biz = await ownerBusinessId()
  if (!biz) return { statusCode: 200 }
  const r = await runIntelFeed(biz)
  console.log('[cyber-intel]', r.error ?? `${r.checked} entries checked, ${r.added} new`)
  return { statusCode: 200 }
})
