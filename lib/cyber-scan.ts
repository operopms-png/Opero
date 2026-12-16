// Cyber Center self-protection: NOVOURQ CYBER tests the company's own website and portal, with no one involved.
// PLATFORM OWNER ONLY. Server-only. It only ever looks at the owner's own sites (the targets list) with ordinary
// requests: page headers, the certificate, public DNS records, a short list of files that should never be public,
// the portal's code libraries against the public OSV database, and the owner's own inbox for scams.
// Nothing here attacks or changes anything. New problems become one Cyber Center event and one portal alert each.
import { serviceClient as db } from '@/lib/admin-auth'
import { SITE_URL } from '@/lib/brand'
import { aiAlert } from '@/lib/push'
import { callClaude } from '@/lib/claude'
import { cyberLogEvent } from '@/lib/cyber'
import { createHash } from 'crypto'

export type Sev = 'low' | 'medium' | 'high' | 'critical'
export type Finding = { id: string; fp: string; severity: Sev; title: string; detail: string; what: string; why: string; fix: string; since: string; ai_note?: string }
const W: Record<Sev, number> = { low: 3, medium: 10, high: 20, critical: 35 }
const RANK: Record<Sev, number> = { critical: 0, high: 1, medium: 2, low: 3 }

// Plain-English teaching text for every check, shown under each finding so the owner can learn what it means.
const LEARN: Record<string, { what: string; why: string; fix: string }> = {
  down: { what: 'The site did not answer, or answered with a server error.', why: 'Customers cannot reach it, and an outage can be the first sign of an attack or a broken deploy.', fix: 'Check the latest Netlify deploy and its function logs; roll back to the last good deploy if the new one broke it.' },
  slow: { what: 'The page took more than four seconds to answer.', why: 'Slow pages lose customers and can signal an overloaded server or a flood of junk traffic.', fix: 'Watch whether it repeats. If it does, look at Netlify analytics for traffic spikes and at slow database calls.' },
  scanner_blocked: { what: 'The site asked our scanner to prove it is human (a Cloudflare challenge), so the page checks could not run.', why: 'The protection is working, but it also blinds our own self-check, so real problems could go unseen.', fix: 'In Cloudflare, add a firewall rule that skips challenges when the request header x-novourq-scan equals the value shown in this finding.' },
  tls_invalid: { what: 'The HTTPS certificate is not accepted as valid.', why: 'Browsers show a scary warning, and an attacker could be intercepting visitors.', fix: 'Renew or reissue the certificate (Netlify and Cloudflare do this automatically once the domain settings are correct).' },
  tls_expiry: { what: 'The HTTPS certificate is close to expiring.', why: 'When it expires, every visitor gets a full-page security warning and stops trusting the site.', fix: 'Normally automatic. If it is not renewing, recheck the domain\'s DNS and certificate settings in Netlify or Cloudflare.' },
  no_https_redirect: { what: 'Visiting the plain http:// address does not send people to https://.', why: 'Anyone on public Wi-Fi could read or change what they see before the secure version loads.', fix: 'Turn on "Force HTTPS" in Netlify domain settings, or "Always Use HTTPS" in Cloudflare.' },
  hsts: { what: 'The Strict-Transport-Security header is missing.', why: 'It tells browsers to only ever use the secure version of the site; without it, a first visit can be downgraded and spied on.', fix: 'Add the header (the portal now sends it). For the website, add it in Netlify or Cloudflare headers.' },
  csp: { what: 'There is no Content-Security-Policy header.', why: 'It limits which scripts may run on the page, so a hacker who injects a script cannot easily steal data.', fix: 'Add a policy gradually: start in report-only mode, list the scripts you really use, then enforce. A wrong policy can break the site, so this needs care.' },
  xfo: { what: 'The page can be shown inside someone else\'s frame (no X-Frame-Options or frame-ancestors).', why: 'Attackers can overlay it in a disguised page and trick people into clicking (clickjacking).', fix: 'Add X-Frame-Options: SAMEORIGIN, unless pages are meant to be embedded on other sites, as booking widgets may be.' },
  nosniff: { what: 'The X-Content-Type-Options header is missing.', why: 'Browsers may guess a file\'s type and run an uploaded file as a script.', fix: 'Add X-Content-Type-Options: nosniff (the portal now sends it).' },
  referrer: { what: 'No Referrer-Policy header.', why: 'Full page addresses, which can include private ids, can leak to other sites when people click links.', fix: 'Add Referrer-Policy: strict-origin-when-cross-origin (the portal now sends it).' },
  banner: { what: 'The server announces what software and version it runs.', why: 'It helps attackers pick a known weakness for that exact version.', fix: 'Remove the X-Powered-By header and hide version numbers in the Server header.' },
  cookie: { what: 'A cookie is set without the Secure or HttpOnly flag.', why: 'Without them, scripts or unsecured connections can steal it, including login cookies.', fix: 'Set Secure and HttpOnly on every cookie that is not needed by browser scripts.' },
  mixed: { what: 'A secure page loads some content over plain http.', why: 'That content can be swapped by an attacker on the network, even though the page looks secure.', fix: 'Change those http:// links to https://.' },
  exposed: { what: 'A file that should never be public can be downloaded from the site.', why: 'Files like .env or .git often hold passwords and keys; attackers scan for them constantly.', fix: 'Remove the file from the published site right away, then change every key or password that was inside it.' },
  script_new_host: { what: 'The page now loads a script from a website it did not use before.', why: 'This is how attackers skim card details and hijack pages: they slip in one extra script.', fix: 'Check you added it on purpose (a new chat widget, analytics, a font). If not, treat it as a hack: remove it, change passwords and review recent deploys and who has access.' },
  dmarc_missing: { what: 'The domain has no DMARC record.', why: 'Without it, scammers can send emails that look like they come from your domain, and mail providers will not block them.', fix: 'Add a TXT record at _dmarc.yourdomain: v=DMARC1; p=quarantine; rua=mailto:you@yourdomain (start with p=none if unsure).' },
  dmarc_weak: { what: 'The DMARC record only monitors (p=none) and blocks nothing.', why: 'Fake emails pretending to be you still get delivered.', fix: 'After a few weeks of clean reports, change p=none to p=quarantine, then p=reject.' },
  spf_missing: { what: 'The domain has no SPF record.', why: 'Receivers cannot tell which servers may send email for you, so forged mail is easier.', fix: 'Add a TXT record listing your email services, for example: v=spf1 include:_spf.google.com include:amazonses.com ~all' },
  spf_weak: { what: 'The SPF record allows any server to send as you (+all or ?all).', why: 'It protects nothing; anyone can pass the check.', fix: 'End the record with ~all or -all.' },
  dep: { what: 'A code library the portal uses has a publicly known security weakness.', why: 'Attackers read the same public lists and try those weaknesses on sites that have not updated.', fix: 'Update the library to the fixed version shown, run the checks, then deploy. High and critical ones first.' },
  scam: { what: 'An email in your inbox has several scam or phishing signs.', why: 'Fake invoices, bank-detail changes and fake login pages are how most businesses lose money.', fix: 'Do not click links or open attachments. Check the sender by phone using a number you already trust. Delete it, or mark it as spam.' },
}
const learn = (id: string) => LEARN[id.split(':')[0]] ?? { what: '', why: '', fix: '' }
function mk(id: string, severity: Sev, title: string, detail: string, extra: Partial<Finding> = {}): Omit<Finding, 'since'> {
  const l = learn(id)
  return { id, fp: extra.fp ?? id, severity, title, detail, what: l.what, why: l.why, fix: extra.fix ?? l.fix, ...(extra.ai_note ? { ai_note: extra.ai_note } : {}) }
}

const UA = 'NOVOURQ-CYBER-SelfScan/1.0 (monitoring our own site)'
export const scanToken = () => createHash('sha256').update((process.env.CYBER_INGEST_KEY || 'novourq') + 'scan').digest('hex').slice(0, 24)
async function get(url: string, init: RequestInit = {}, ms = 12000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms)
  try { return await fetch(url, { ...init, signal: ctl.signal, headers: { 'user-agent': UA, 'x-novourq-scan': scanToken(), ...(init.headers ?? {}) } }) } finally { clearTimeout(t) }
}

async function tlsInfo(host: string): Promise<{ authorized: boolean; error?: string; daysLeft?: number } | null> {
  try {
    const tls = await import('tls')
    return await new Promise(res => {
      const s = tls.connect({ host, port: 443, servername: host, timeout: 8000 }, () => {
        const c = s.getPeerCertificate()
        const days = c?.valid_to ? Math.floor((new Date(c.valid_to).getTime() - Date.now()) / 864e5) : undefined
        res({ authorized: s.authorized, error: s.authorizationError ? String(s.authorizationError) : undefined, daysLeft: days }); s.end()
      })
      s.on('error', () => res(null)); s.on('timeout', () => { res(null); s.destroy() })
    })
  } catch { return null }
}

const FILES: { p: string; test: (body: string, ct: string) => boolean }[] = [
  { p: '/.env', test: b => /^[A-Z][A-Z0-9_]*=/m.test(b) },
  { p: '/.git/config', test: b => /\[core\]/.test(b) },
  { p: '/.git/HEAD', test: b => /^ref:/.test(b) },
  { p: '/.npmrc', test: b => /(_authToken|registry)=/.test(b) },
  { p: '/.DS_Store', test: b => b.startsWith('Bud1') },
  { p: '/package.json', test: (b, ct) => /json/.test(ct) && /"(dependencies|scripts)"/.test(b) },
  { p: '/backup.zip', test: (b, ct) => /zip|octet/.test(ct) },
  { p: '/db.sql', test: (b, ct) => !/html/.test(ct) && /(CREATE TABLE|INSERT INTO)/i.test(b) },
  { p: '/phpinfo.php', test: b => /phpinfo\(\)|PHP Version/.test(b) },
  { p: '/server-status', test: (b, ct) => !/json/.test(ct) && /Apache Server Status/i.test(b) },
]

export type ScanResult = { ok: boolean; ms: number; findings: Omit<Finding, 'since'>[]; checks: number; state: any }

export async function scanTarget(url: string, state: any = {}): Promise<ScanResult> {
  const f: Omit<Finding, 'since'>[] = []
  let checks = 0
  const host = new URL(url).hostname, https = url.startsWith('https:')
  const t0 = Date.now()
  let res: Response | null = null, html = ''
  try { res = await get(url, { redirect: 'follow' }); html = (res.headers.get('content-type') ?? '').includes('html') ? (await res.text()).slice(0, 600000) : '' } catch { res = null }
  const ms = Date.now() - t0
  checks++
  if (!res || res.status >= 500) { f.push(mk('down:' + host, 'high', `${host} is not answering`, res ? `It returned error ${res.status}.` : 'The request failed or timed out.')); return { ok: false, ms, findings: f, checks, state } }
  checks++
  if (ms > 4000) f.push(mk('slow:' + host, 'low', `${host} is slow`, `The page took ${(ms / 1000).toFixed(1)} seconds to answer.`))
  const challenged = res.status === 403 && /challenge/i.test(res.headers.get('cf-mitigated') ?? '')
  if (challenged) {
    f.push(mk('scanner_blocked:' + host, 'low', `${host} challenged our scanner`, `Cloudflare asked the scanner to prove it is human, so header and page checks were skipped. Skip rule value for header x-novourq-scan: ${scanToken()}`))
  } else {
    const h = res.headers
    if (https) {
      checks++; if (!h.get('strict-transport-security')) f.push(mk('hsts', 'low', `${host}: no HSTS header`, 'Browsers are not told to insist on the secure version.'))
      checks++; if (!h.get('content-security-policy')) f.push(mk('csp', 'low', `${host}: no Content-Security-Policy`, 'No limit on which scripts may run on the page.'))
      checks++; if (!h.get('x-frame-options') && !/frame-ancestors/i.test(h.get('content-security-policy') ?? '')) f.push(mk('xfo', 'low', `${host}: can be framed by other sites`, 'No X-Frame-Options or frame-ancestors rule.'))
      checks++; if ((h.get('x-content-type-options') ?? '').toLowerCase() !== 'nosniff') f.push(mk('nosniff', 'low', `${host}: no nosniff header`, 'Browsers may guess file types.'))
      checks++; if (!h.get('referrer-policy')) f.push(mk('referrer', 'low', `${host}: no Referrer-Policy`, 'Full page addresses may leak to other sites.'))
    }
    checks++
    const server = h.get('server') ?? '', pw = h.get('x-powered-by')
    if (pw || /\/\d/.test(server)) f.push(mk('banner', 'low', `${host}: reveals its software`, `${pw ? 'X-Powered-By: ' + pw + '. ' : ''}${/\/\d/.test(server) ? 'Server: ' + server : ''}`.trim()))
    checks++
    const cookies: string[] = (h as any).getSetCookie?.() ?? []
    const bad = cookies.filter(c => !/;\s*secure/i.test(c) || !/;\s*httponly/i.test(c)).map(c => c.split('=')[0])
    if (bad.length) f.push(mk('cookie', 'low', `${host}: cookie missing Secure or HttpOnly`, `Cookie: ${bad.slice(0, 3).join(', ')}`))
    if (https && html) { checks++; const mixed = html.match(/(?:src|href)=["']http:\/\/(?!localhost)[^"']+/gi); if (mixed?.length) f.push(mk('mixed', 'low', `${host}: loads content over plain http`, `${mixed.length} link(s), for example ${mixed[0].replace(/^[^"']*["']/, '').slice(0, 80)}`)) }
    // Scripts: a new outside script source is how pages get hijacked, so the first scan sets the baseline and later additions alert.
    if (html) {
      checks++
      const hosts = Array.from(new Set((html.match(/<script[^>]+src=["'](https?:)?\/\/[^"']+/gi) ?? []).map(s => { try { return new URL(s.replace(/^[^"']*["']/, '').replace(/^\/\//, 'https://')).hostname } catch { return '' } }).filter(Boolean)))
      const known: string[] | undefined = state.scriptHosts
      if (known) for (const sh of hosts.filter(x => !known.includes(x))) f.push(mk('script_new_host:' + sh, 'high', `${host} loads a new outside script from ${sh}`, `The page now pulls a script from ${sh}, which it did not before.`, { fp: `script:${host}:${sh}` }))
      state = { ...state, scriptHosts: Array.from(new Set([...(known ?? []), ...hosts])) }
    }
    // Files that should never be public. A site that answers every address with a page is ignored unless the content really matches.
    for (const file of FILES) {
      checks++
      try {
        const r = await get(url.replace(/\/$/, '') + file.p, { redirect: 'manual' }, 8000)
        if (r.status === 200) { const ct = r.headers.get('content-type') ?? ''; const body = (await r.text()).slice(0, 4000); if (file.test(body, ct)) f.push(mk('exposed:' + file.p, 'critical', `${host}${file.p} is publicly readable`, `Anyone can download ${file.p} from the site.`, { fp: `exposed:${host}${file.p}` })) }
      } catch { /* unreachable path is fine */ }
    }
  }
  if (https) {
    checks++
    const tl = await tlsInfo(host)
    if (tl && !tl.authorized) f.push(mk('tls_invalid:' + host, 'high', `${host}: certificate not trusted`, tl.error ?? 'The HTTPS certificate failed validation.'))
    else if (tl?.daysLeft !== undefined && tl.daysLeft <= 21) f.push(mk('tls_expiry:' + host, tl.daysLeft <= 7 ? 'high' : 'medium', `${host}: certificate expires in ${tl.daysLeft} days`, 'It should renew itself, so check that it is.'))
    checks++
    try { const r = await get('http://' + host, { redirect: 'manual' }, 8000); const loc = r.headers.get('location') ?? ''; if (!(r.status >= 300 && r.status < 400 && /^https:/i.test(loc)) && !/challenge/i.test(r.headers.get('cf-mitigated') ?? '')) f.push(mk('no_https_redirect:' + host, 'medium', `${host}: http does not redirect to https`, `The plain http address answered ${r.status} instead of redirecting.`)) } catch { /* port 80 closed is fine */ }
  }
  return { ok: true, ms, findings: f, checks, state }
}

// Email-spoofing protection (SPF and DMARC) for the domains the company sends mail from.
export async function scanMailDomains(domains: string[]): Promise<{ findings: Omit<Finding, 'since'>[]; checks: number }> {
  const f: Omit<Finding, 'since'>[] = []; let checks = 0
  // Public DNS over HTTPS. A failed lookup returns null so a network hiccup is never reported as a missing record.
  const txt = async (name: string): Promise<string[] | null> => {
    try {
      const r = await get(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=TXT`, { headers: { accept: 'application/dns-json' } }, 8000)
      if (!r.ok) return null
      const j: any = await r.json()
      if (j.Status !== 0 && j.Status !== 3) return null
      return (j.Answer ?? []).filter((a: any) => a.type === 16).map((a: any) => String(a.data).replace(/^"|"$/g, '').replace(/"\s*"/g, ''))
    } catch { return null }
  }
  for (const d of domains) {
    checks += 2
    const spfs = await txt(d), dms = await txt('_dmarc.' + d)
    if (spfs === null || dms === null) continue
    const spf = spfs.find(t => /^v=spf1/i.test(t))
    if (!spf) f.push(mk('spf_missing:' + d, 'medium', `${d}: no SPF record`, 'Receivers cannot tell which servers may send mail as this domain.'))
    else if (/(\+all|\?all)\s*$/i.test(spf)) f.push(mk('spf_weak:' + d, 'medium', `${d}: SPF allows anyone`, spf))
    const dm = dms.find(t => /^v=DMARC1/i.test(t))
    if (!dm) f.push(mk('dmarc_missing:' + d, 'medium', `${d}: no DMARC record`, 'Forged emails pretending to be this domain are not blocked.'))
    else if (/p=none/i.test(dm)) f.push(mk('dmarc_weak:' + d, 'low', `${d}: DMARC only monitors`, dm))
  }
  return { findings: f, checks }
}

// The portal's own code libraries against the public OSV vulnerability database (once a day).
export async function scanDependencies(): Promise<{ findings: Omit<Finding, 'since'>[]; checks: number; note?: string }> {
  const f: Omit<Finding, 'since'>[] = []
  try {
    const base = 'https://raw.githubusercontent.com/operopms-png/Opero/main/'
    const [pj, lk] = await Promise.all([get(base + 'package.json').then(r => r.json()), get(base + 'package-lock.json').then(r => r.json())])
    const direct = Object.keys({ ...(pj.dependencies ?? {}), ...(pj.devDependencies ?? {}) })
    const pkgs = direct.map(n => ({ name: n, version: lk.packages?.['node_modules/' + n]?.version as string | undefined })).filter(p => p.version)
    const q = await get('https://api.osv.dev/v1/querybatch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ queries: pkgs.map(p => ({ package: { name: p.name, ecosystem: 'npm' }, version: p.version })) }) }, 25000).then(r => r.json())
    const hits: { p: { name: string; version?: string }; id: string }[] = []
    ;(q.results ?? []).forEach((r: any, i: number) => (r.vulns ?? []).slice(0, 2).forEach((v: any) => hits.push({ p: pkgs[i], id: v.id })))
    const sevOf = (s: string): Sev => /CRIT/i.test(s) ? 'critical' : /HIGH/i.test(s) ? 'high' : /MOD|MED/i.test(s) ? 'medium' : 'low'
    const det = await Promise.all(hits.slice(0, 40).map(async h => { try { return { h, v: await get('https://api.osv.dev/v1/vulns/' + h.id, {}, 10000).then(r => r.json()) } } catch { return null } }))
    for (const d of det) {
      if (!d) continue
      const sev = sevOf(d.v?.database_specific?.severity ?? '')
      const allFixed: string[] = (d.v?.affected ?? []).flatMap((a: any) => (a.ranges ?? []).flatMap((r: any) => (r.events ?? []).map((e: any) => e.fixed))).filter(Boolean)
      const fixed = allFixed.find(x => x.split('.')[0] === String(d.h.p.version).split('.')[0]) ?? allFixed[0] // the fix for the major version we actually run
      f.push(mk('dep:' + d.h.p.name, sev, `${d.h.p.name} ${d.h.p.version} has a known weakness`, `${String(d.v?.summary ?? d.h.id).slice(0, 160)} (${d.h.id}).`, { fp: `dep:${d.h.p.name}:${d.h.id}`, fix: fixed ? `Update ${d.h.p.name} to ${fixed} or newer, run the checks, then deploy.` : undefined }))
    }
    return { findings: f, checks: pkgs.length }
  } catch (e: any) { return { findings: f, checks: 0, note: 'Dependency check could not run: ' + (e?.message ?? 'error') } }
}

// Scam and phishing signs in the owner's own inbox, scored by simple rules the owner can read and learn from.
const BRANDS: Record<string, string[]> = { paypal: ['paypal.com'], microsoft: ['microsoft.com', 'microsoftonline.com', 'outlook.com'], amazon: ['amazon.com', 'amazon.co.uk', 'amazonses.com'], apple: ['apple.com'], google: ['google.com', 'accounts.google.com'], hmrc: ['gov.uk'], dhl: ['dhl.com'], 'royal mail': ['royalmail.com'], netflix: ['netflix.com'], stripe: ['stripe.com'], revolut: ['revolut.com'], netlify: ['netlify.com'], supabase: ['supabase.io', 'supabase.com'], github: ['github.com'], docusign: ['docusign.net', 'docusign.com'], facebook: ['facebook.com', 'facebookmail.com'], meta: ['meta.com', 'facebookmail.com'] }
const SHORT = /(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|cutt\.ly|rebrand\.ly)/i
export function scamScore(m: { from_name?: string | null; from_email?: string | null; reply_to?: string | null; subject?: string | null; body_text?: string | null; body_html?: string | null; attachments?: any }): { score: number; reasons: string[] } {
  const reasons: string[] = []; let score = 0
  const dom = (a?: string | null) => (a ?? '').split('@')[1] ?? ''
  const fd = dom(m.from_email), rd = dom(m.reply_to)
  const text = `${m.subject ?? ''} ${m.body_text ?? ''}`.toLowerCase().slice(0, 20000)
  if (rd && fd && rd !== fd) { score += 2; reasons.push(`Replies go to a different address (${rd}) than it came from (${fd}).`) }
  const name = (m.from_name ?? '').toLowerCase()
  for (const [b, doms] of Object.entries(BRANDS)) if (new RegExp('\\b' + b + '\\b').test(name) && fd && !doms.some(d => fd === d || fd.endsWith('.' + d))) { score += 3; reasons.push(`Claims to be ${b} but is sent from ${fd}.`); break }
  const urgent = ['urgent', 'immediately', 'account suspended', 'will be suspended', 'verify your account', 'within 24 hours', 'final notice', 'unusual activity', 'confirm your identity', 'password expires'].filter(w => text.includes(w))
  if (urgent.length) { score += Math.min(2, urgent.length); reasons.push(`Pressure wording: "${urgent[0]}".`) }
  const money = ['change of bank', 'new bank details', 'updated account details', 'gift card', 'wire transfer', 'western union', 'crypto', 'invoice attached', 'payment overdue'].filter(w => text.includes(w))
  if (money.length) { score += 2; reasons.push(`Money wording: "${money[0]}".`) }
  const hrefs = Array.from((m.body_html ?? '').matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)).slice(0, 60)
  const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
  let flagged = false
  for (const [, href, label] of hrefs) {
    const h = hostOf(href), shown = (label.replace(/<[^>]+>/g, '').match(/([a-z0-9-]+\.)+[a-z]{2,}/i) ?? [])[0]?.toLowerCase().replace(/^www\./, '')
    if (!flagged && h && SHORT.test(h)) { score += 1; reasons.push('Uses a link shortener, which hides where it really goes.'); flagged = true }
    else if (!flagged && h && (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.startsWith('xn--'))) { score += 2; reasons.push(`A link goes to a suspicious address (${h}).`); flagged = true }
    else if (!flagged && h && shown && !h.endsWith(shown) && !shown.endsWith(h)) { score += 2; reasons.push(`A link shows ${shown} but really goes to ${h}.`); flagged = true }
  }
  const atts: any[] = Array.isArray(m.attachments) ? m.attachments : []
  const badAtt = atts.find(a => /\.(html?|exe|scr|js|iso|lnk|vbs|jar)$/i.test(a.filename ?? '') || /\.(pdf|docx?|xlsx?)\.(exe|scr|js|html?)$/i.test(a.filename ?? ''))
  if (badAtt) { score += 3; reasons.push(`Risky attachment type: ${badAtt.filename}.`) }
  return { score, reasons }
}

async function scanInbox(biz: string): Promise<{ added: number; checked: number }> {
  const since = new Date(Date.now() - 36 * 3600000).toISOString()
  const { companyMailboxIds } = await import('./mailbox-scope'); const boxIds = await companyMailboxIds(biz)
  if (!boxIds.length) return { added: 0, checked: 0 }
  const { data } = await db.from('mailbox_messages').select('id,from_name,from_email,reply_to,subject,body_text,body_html,attachments,date').in('mailbox_id', boxIds).eq('folder', 'INBOX').gte('date', since).order('date', { ascending: false }).limit(80)
  let added = 0
  for (const m of (data ?? []) as any[]) {
    const { score, reasons } = scamScore(m)
    if (score < 3) continue
    const fp = 'scam:' + m.id
    const { data: ex } = await db.from('cyber_events').select('id').eq('business_id', biz).eq('fingerprint', fp).limit(1)
    if (ex?.length) continue
    const sev: Sev = score >= 5 ? 'high' : 'medium'
    const title = `Possible scam email: ${String(m.subject ?? '').slice(0, 80)}`
    const r = await cyberLogEvent(biz, { kind: 'phishing', severity: sev, title, detail: `From ${m.from_name ?? ''} <${m.from_email}>. ${reasons.join(' ')}`.slice(0, 900), client: 'NOVOURQ inbox', source: 'scanner', src_country: '' }, 'scanner')
    if (r.id) { await db.from('cyber_events').update({ fingerprint: fp }).eq('id', r.id); added++; await aiAlert(biz, `Security alert: ${title}`, reasons.join(' '), '/staff-centre/platform/cyber') }
  }
  return { added, checked: data?.length ?? 0 }
}

export async function ensureTargets(biz: string) {
  const { data, error } = await db.from('cyber_targets').select('id').eq('business_id', biz).limit(1)
  if (error) return false
  if (!data?.length) await db.from('cyber_targets').insert([{ business_id: biz, label: 'NOVOURQ website', url: 'https://thenovourq.com', kind: 'website' }, { business_id: biz, label: 'NOVOURQ portal', url: SITE_URL, kind: 'portal' }])
  return true
}

const scoreOf = (fs: { severity: Sev }[]) => Math.max(0, 100 - fs.reduce((a, x) => a + W[x.severity], 0))

export async function runSelfScan(biz: string, opts: { deps?: boolean } = {}) {
  if (!(await ensureTargets(biz))) return { error: 'Cyber self-protection tables are not set up. Run migrations/cyber-self-protection.sql.' }
  const { data: targets } = await db.from('cyber_targets').select('*').eq('business_id', biz).eq('active', true)
  const rootOf = (h: string) => h.split('.').slice(-2).join('.')
  const domains = Array.from(new Set([...(targets ?? []).map((t: any) => rootOf(new URL(t.url).hostname)), process.env.EMAIL_DOMAIN || ''].filter(Boolean)))
  const mail = await scanMailDomains(domains)
  let newOnes = 0
  const results: { label: string; score: number; findings: number }[] = []
  for (const t of (targets ?? []) as any[]) {
    const r = await scanTarget(t.url, t.state ?? {})
    let list = [...r.findings]; let checks = r.checks
    if (t.kind === 'website' || (targets as any[]).indexOf(t) === 0) { list = list.concat(mail.findings); checks += mail.checks }
    const depDue = t.kind === 'portal' && (opts.deps || !t.state?.depsAt || Date.now() - new Date(t.state.depsAt).getTime() > 20 * 3600000)
    let state = { ...r.state }
    if (t.kind === 'portal') {
      if (depDue) { const d = await scanDependencies(); list = list.concat(d.findings); checks += d.checks; state = { ...state, depsAt: new Date().toISOString(), depFindings: d.findings } }
      else list = list.concat(t.state?.depFindings ?? [])
    }
    const prev: Finding[] = Array.isArray(t.findings) ? t.findings : []
    const since = new Map(prev.map(p => [p.fp, p]))
    const out: Finding[] = list.map(x => ({ ...x, since: since.get(x.fp)?.since ?? new Date().toISOString(), ai_note: since.get(x.fp)?.ai_note ?? x.ai_note }))
    // New problems: one Cyber Center event and one portal alert each (low ones are shown on the page only).
    let aiLeft = 3
    for (const fnd of out) {
      if (since.has(fnd.fp) || RANK[fnd.severity] > RANK.medium) continue
      const { data: ex } = await db.from('cyber_events').select('id').eq('business_id', biz).eq('fingerprint', fnd.fp).neq('status', 'resolved').limit(1)
      if (ex?.length) continue
      if (aiLeft > 0 && RANK[fnd.severity] <= RANK.high && !fnd.ai_note) {
        aiLeft--
        const a: { text?: string } = await callClaude('You are the security analyst for NOVOURQ, a small company whose portal runs on Next.js on Netlify with Supabase. Explain a finding to the owner, who is not technical. In 3 short sentences: what it means for us, how urgent it is, and the exact first step to fix it. No jargon, no markdown.', `Site: ${t.label} (${t.url})\nFinding: ${fnd.title}\nDetail: ${fnd.detail}\nStandard advice: ${fnd.fix}`, 300).catch(() => ({}))
        if (a.text) fnd.ai_note = a.text.trim()
      }
      const ev = await cyberLogEvent(biz, { kind: fnd.id.startsWith('script_new_host') ? 'malware' : 'vulnerability', severity: fnd.severity, title: fnd.title, detail: `${fnd.detail} ${fnd.fix}`.slice(0, 900), client: t.label, asset: t.url, source: 'scanner' }, 'scanner')
      if (ev.id) await db.from('cyber_events').update({ fingerprint: fnd.fp }).eq('id', ev.id)
      await aiAlert(biz, `Security alert: ${fnd.title}`, `${fnd.detail} ${fnd.ai_note ?? fnd.fix}`, '/staff-centre/platform/cyber')
      newOnes++
    }
    // Problems that have gone: close their events automatically.
    const gone = prev.filter(p => !out.some(o => o.fp === p.fp)).map(p => p.fp)
    if (gone.length) await db.from('cyber_events').update({ status: 'resolved', handled_by: 'Auto: no longer found', handled_at: new Date().toISOString() }).eq('business_id', biz).in('fingerprint', gone).eq('status', 'open')
    out.sort((a, b) => RANK[a.severity] - RANK[b.severity])
    const score = scoreOf(out)
    await db.from('cyber_targets').update({ last_scan_at: new Date().toISOString(), score, findings: out, state: { ...state, passed: Math.max(0, checks - out.length), checks, ms: r.ms } }).eq('id', t.id)
    results.push({ label: t.label, score, findings: out.length })
  }
  const scams = await scanInbox(biz).catch(() => ({ added: 0, checked: 0 }))
  return { ok: true, newAlerts: newOnes + scams.added, inboxChecked: scams.checked, results }
}
