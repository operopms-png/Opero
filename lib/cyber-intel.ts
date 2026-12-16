// NOVOURQ CYBER threat intelligence: every day, check the US government's list of weaknesses that attackers are actively using
// (CISA Known Exploited Vulnerabilities, public) and note the ones that touch the software we run. Each new one becomes an item in
// the Cyber Center → Security programme → Threat intelligence register and one portal alert. It only reads a public list.
import { serviceClient as db } from '@/lib/admin-auth'
import { aiAlert } from '@/lib/push'

const FEED = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'
// The software we actually depend on. Edit this list when the stack changes.
const STACK = /next\.?js|vercel|node\.?js|nodemailer|supabase|postgres|cloudflare|netlify|react|openssl|google chrome|chromium|apple (ios|iphone|macos|safari)|android|microsoft (exchange|windows|365|outlook)|wordpress/i

export async function runIntelFeed(biz: string): Promise<{ added: number; checked: number; error?: string }> {
  let list: any[] = []
  try {
    const r = await fetch(FEED, { signal: AbortSignal.timeout(20000) })
    if (!r.ok) return { added: 0, checked: 0, error: 'The threat feed did not answer (' + r.status + ')' }
    list = (await r.json()).vulnerabilities ?? []
  } catch (e: any) { return { added: 0, checked: 0, error: 'Could not reach the threat feed' } }
  const cutoff = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10)
  const fresh = list.filter(v => v.dateAdded >= cutoff && STACK.test(`${v.vendorProject} ${v.product}`))
  if (!fresh.length) return { added: 0, checked: list.length }
  const have = await db.from('cyber_register_items').select('title').eq('business_id', biz).eq('register', 'intel').limit(5000)
  if (have.error) return { added: 0, checked: list.length, error: 'The security programme registers are not set up yet' }
  const seen = new Set(((have.data ?? []) as any[]).map(x => String(x.title)))
  let added = 0
  for (const v of fresh.slice(0, 15)) {
    const title = `${v.cveID}: ${v.vendorProject} ${v.product}, being exploited now`
    if ([...seen].some(t => t.startsWith(v.cveID))) continue
    const ins = await db.from('cyber_register_items').insert({ business_id: biz, register: 'intel', title: title.slice(0, 300), status: 'open', rating: 'high', owner: 'Intel', due: v.dueDate || null, notes: `${v.shortDescription ?? ''} Action: ${v.requiredAction ?? ''}`.slice(0, 1900), created_by: 'CISA feed' })
    if (!ins.error) { added++; await aiAlert(biz, `Threat intelligence: ${v.cveID} is being exploited`, `${v.vendorProject} ${v.product}. Open left menu → NOVOURQ Internal → Cyber Center → Security programme → Threat intelligence indicators.`, '/staff-centre/platform/cyber').catch(() => {}) }
  }
  return { added, checked: list.length }
}
