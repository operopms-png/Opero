// NOVOURQ CYBER security programme: the standard security templates, as ONE set of registers plus a posture score.
// Anything the Cyber Center already does is marked "built in" and linked, never rebuilt as a second copy.
export type RegStatus = 'open' | 'in_progress' | 'done'
export type RegItem = { id: string; register: string; title: string; status: RegStatus; rating: 'low' | 'medium' | 'high' | null; owner: string | null; due: string | null; notes: string | null }
export type Register = { id: string; label: string; blurb: string; titleHint: string }
export type BuiltIn = { label: string; where: string; href?: string }
export type Also = { id: string; label: string } // a line on the original sheet that is the same list as another register, shown as a link, not a second copy
export type Domain = { n: string; label: string; builtIn: BuiltIn[]; registers: Register[]; also: Also[] }

export const DOMAINS: Domain[] = [
  { n: '01', label: 'Network security', also: [{ id: 'assets', label: 'Network device inventory' }],
    builtIn: [{ label: 'Network Security Dashboard', where: 'Network Traffic, above' }, { label: 'Network Vulnerability Patch Exposure', where: 'Our own protection, above' }],
    registers: [
      { id: 'ddos', label: 'DDoS readiness plan', blurb: 'Steps and owners if a flood of traffic hits us.', titleHint: 'e.g. Cloudflare under-attack mode switch-on steps' },
      { id: 'firewall', label: 'Firewall rule review', blurb: 'Each rule, why it exists and when it was last re-checked.', titleHint: 'e.g. Allow 443 from anywhere to web servers' },
      { id: 'ipcontrol', label: 'IP allow and block list', blurb: 'Addresses we always allow or always block, and why.', titleHint: 'e.g. 203.0.113.9 blocked: repeated login guessing' },
      { id: 'segmentation', label: 'Zero-trust access matrix', blurb: 'Who and what may talk to which system. Everything else is denied.', titleHint: 'e.g. Staff laptops to finance database: denied' },
    ] },
  { n: '02', label: 'Data security', also: [{ id: 'access', label: 'Sensitive data access review' }],
    builtIn: [{ label: 'Certificates and licences', where: 'Compliance', href: '/staff-centre/compliance' }],
    registers: [
      { id: 'data', label: 'Data inventory, classification and retention', blurb: 'What data we hold, how sensitive it is, how long we keep it and how it is destroyed.', titleHint: 'e.g. Guest passport scans: restricted, delete 12 months after checkout' },
      { id: 'keys', label: 'Encryption key register', blurb: 'Every key and secret: where it lives, who owns it, when it rotates.', titleHint: 'e.g. Supabase service key, rotate every 90 days' },
      { id: 'access', label: 'Access reviews and exceptions', blurb: 'Who can reach sensitive data, systems and cloud accounts, reviewed on a schedule.', titleHint: 'e.g. Review who is admin in Supabase' },
    ] },
  { n: '03', label: 'Endpoint security', also: [],
    builtIn: [{ label: 'Malware and EDR alert triage', where: 'Security Events Log, above' }, { label: 'Endpoint patch compliance', where: 'Our own protection, above' }],
    registers: [
      { id: 'assets', label: 'Asset and device inventory', blurb: 'Every laptop, phone, server, network device and cloud account we own. One list for all of them.', titleHint: 'e.g. Office router, Jamaica' },
      { id: 'isolation', label: 'Endpoint isolation impact', blurb: 'What breaks if we cut a device off, so isolation is a calm decision.', titleHint: 'e.g. Reception PC: front desk loses booking calendar' },
    ] },
  { n: '04', label: 'Governance, risk and compliance', also: [],
    builtIn: [],
    registers: [
      { id: 'risk', label: 'Risk register and treatment plan', blurb: 'Each risk, how bad it is, and what we are doing about it.', titleHint: 'e.g. Staff phished into giving portal login' },
      { id: 'audit', label: 'Audit findings remediation', blurb: 'Every finding from an audit or test, tracked until closed.', titleHint: 'e.g. Missing HSTS header on website' },
      { id: 'controls', label: 'Control framework mapping', blurb: 'Which control satisfies which requirement (ISO 27001, Cyber Essentials, GDPR).', titleHint: 'e.g. A.8.8 Vulnerability management: hourly scan' },
      { id: 'policies', label: 'Policies and compliance requirements', blurb: 'Each policy or legal duty, who owns it and whether we meet it.', titleHint: 'e.g. UK GDPR: record of processing activities' },
    ] },
  { n: '05', label: 'Application security', also: [{ id: 'risk', label: 'Application security risk assessment' }],
    builtIn: [{ label: 'Application dashboard and web vulnerability tracker', where: 'Our own protection, above' }],
    registers: [
      { id: 'apitest', label: 'API security testing', blurb: 'Each API tested, what was found and whether it is fixed.', titleHint: 'e.g. /api/ask-ai authorisation test' },
      { id: 'appenc', label: 'Application data encryption checklist', blurb: 'Each app or system that stores data and whether that data is encrypted at rest and in transit.', titleHint: 'e.g. Portal database: encrypted at rest and in transit' },
      { id: 'sdlc', label: 'Secure build and threat modelling', blurb: 'Security checks before code ships, and how each new feature could be abused.', titleHint: 'e.g. Threat model: guest booking link' },
    ] },
  { n: '06', label: 'Security operations', also: [],
    builtIn: [{ label: 'Alert investigation log', where: 'Security Events Log, above' }, { label: 'SOC performance metrics', where: 'Headline numbers, above' }],
    registers: [
      { id: 'mitre', label: 'MITRE ATT&CK detection coverage', blurb: 'Which attacker techniques we can currently detect.', titleHint: 'e.g. T1110 Brute force: detected by login monitor' },
      { id: 'intel', label: 'Threat intelligence indicators', blurb: 'Bad addresses, domains and senders we have been told about.', titleHint: 'e.g. microsoft-login-secure.example: phishing domain' },
    ] },
  { n: '07', label: 'Cloud security', also: [{ id: 'assets', label: 'Cloud asset inventory' }, { id: 'access', label: 'Cloud IAM access review' }, { id: 'keys', label: 'Cloud data protection and encryption' }, { id: 'policies', label: 'Cloud shared responsibility compliance' }],
    builtIn: [],
    registers: [
      { id: 'cloudcfg', label: 'Cloud settings and shared responsibility', blurb: 'Risky settings in Supabase, Netlify and others, and what the provider covers versus us.', titleHint: 'e.g. Supabase: confirm RLS on every table' },
      { id: 'cloudctl', label: 'Cloud security control assessment', blurb: 'Each cloud provider checked against the controls we expect, with the result.', titleHint: 'e.g. Netlify: two-step login on for every user' },
      { id: 'backup', label: 'Backup and recovery testing', blurb: 'Proof we can restore, with date and result.', titleHint: 'e.g. Restore the database to a test project' },
    ] },
  { n: '08', label: 'Information security', also: [{ id: 'risk', label: 'ISMS risk assessment and treatment' }, { id: 'access', label: 'Access control review exceptions' }, { id: 'policies', label: 'Information security policy compliance' }],
    builtIn: [{ label: 'Security awareness training', where: 'Staff Training', href: '/staff-centre/training' }, { label: 'Security KPI dashboard', where: 'Posture and headline numbers, above' }],
    registers: [
      { id: 'breach', label: 'Breach notification log', blurb: 'Any loss of personal data, who was told and when. UK law allows 72 hours to tell the regulator.', titleHint: 'e.g. Guest email sent to wrong person' },
    ] },
]
export const ALL_REGISTERS: Register[] = DOMAINS.flatMap(d => d.registers)

export type PostureArea = { key: string; label: string; plain: string; score: number; lifts: string[] }
export type PostureInput = { items: RegItem[]; scanScores: number[]; lastScanAt: string | null; events30d: number; resolved30d: number; hasScope: boolean }

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const per = (items: RegItem[], reg: string) => items.filter(i => i.register === reg)
const doneShare = (items: RegItem[], reg: string) => { const a = per(items, reg); return a.length ? a.filter(i => i.status === 'done').length / a.length : 0 }

// Five areas scored 0 to 5, the same five the standard NIST framework uses. Each is built from real data in this portal, never typed in by hand.
export function posture(x: PostureInput): PostureArea[] {
  const { items } = x
  const fresh = !!x.lastScanAt && Date.now() - new Date(x.lastScanAt).getTime() < 3 * 3600_000
  const scan = x.scanScores.length ? x.scanScores.reduce((a, b) => a + b, 0) / x.scanScores.length / 100 : 0
  const mk = (key: string, label: string, plain: string, parts: [number, string][]): PostureArea => ({
    key, label, plain, score: Math.round((parts.reduce((a, [v]) => a + clamp(v), 0) / parts.length) * 50) / 10,
    lifts: parts.filter(([v]) => v < 1).map(([, t]) => t),
  })
  return [
    mk('identify', 'Identify', 'Do we know what we have and what could go wrong?', [
      [per(items, 'assets').length / 5, 'Add our devices, servers and accounts to the Asset inventory (5 or more)'],
      [per(items, 'risk').length / 5, 'Log our main risks in the Risk register (5 or more)'],
      [per(items, 'data').length / 3, 'Classify the data we hold in the Data inventory (3 or more)'],
      [x.hasScope ? 1 : 0, 'Record a signed scope for any client we test'],
    ]),
    mk('protect', 'Protect', 'Are the right locks in place?', [
      [scan, 'Raise the website and portal scan scores to 100'],
      [doneShare(items, 'access'), 'Finish the Access reviews'],
      [doneShare(items, 'policies'), 'Bring every policy and legal duty to done'],
      [per(items, 'keys').length / 3, 'List our keys and secrets in the Encryption key register (3 or more)'],
    ]),
    mk('detect', 'Detect', 'Would we notice an attack quickly?', [
      [fresh ? 1 : 0, 'The hourly scan has not run in the last 3 hours'],
      [x.events30d > 0 ? 1 : 0, 'Connect a source so events arrive'],
      [per(items, 'mitre').filter(i => i.status === 'done').length / 5, 'Record 5 attacker techniques we can detect in the ATT&CK coverage'],
      [per(items, 'intel').length / 3, 'Add known bad senders and domains to Threat intelligence (3 or more)'],
    ]),
    mk('respond', 'Respond', 'Do we act well when something happens?', [
      [x.events30d ? x.resolved30d / x.events30d : 1, 'Resolve the open events'],
      [per(items, 'ddos').length ? 1 : 0, 'Write the DDoS readiness plan'],
      [per(items, 'breach').length ? 1 : 0, 'Open the Breach notification log, even if empty of incidents, with our reporting steps'],
      [doneShare(items, 'audit'), 'Close the Audit findings'],
    ]),
    mk('recover', 'Recover', 'Can we get back to normal?', [
      [per(items, 'backup').filter(i => i.status === 'done').length / 2, 'Test a restore and log it twice a year'],
      [doneShare(items, 'cloudcfg'), 'Fix the cloud settings on the list'],
      [per(items, 'isolation').length / 2, 'Record what breaks when each key device is isolated'],
    ]),
  ]
}

const d = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10)
let k = 0
const it = (register: string, title: string, status: RegStatus, rating: RegItem['rating'], owner: string, due: number | null, notes?: string): RegItem => ({ id: 'ex' + ++k, register, title, status, rating, owner, due: due === null ? null : d(due), notes: notes ?? null })
export function exampleItems(): RegItem[] {
  k = 0
  return [
    it('assets', 'Office router, Jamaica', 'done', null, 'Jordan', null), it('assets', 'Staff laptops (6)', 'done', null, 'Ava', null), it('assets', 'Netlify account', 'done', null, 'Jordan', null), it('assets', 'Supabase project', 'done', null, 'Jordan', null),
    it('risk', 'Staff phished into giving portal login', 'in_progress', 'high', 'Ava', 14, 'Training plus the inbox scam watch'),
    it('risk', 'Outdated code library with a known weakness', 'done', 'high', 'Sentinel', -1, 'Next.js and Nodemailer updated'),
    it('risk', 'Single owner login for the platform', 'open', 'medium', 'Jordan', 30),
    it('data', 'Guest passport scans: restricted, delete 12 months after checkout', 'in_progress', 'high', 'Comply', 21),
    it('keys', 'Supabase service key, rotate every 90 days', 'open', 'high', 'Jordan', 7), it('keys', 'Anthropic API key', 'done', 'medium', 'Jordan', 60),
    it('access', 'Review who is admin in Supabase', 'open', 'medium', 'Jordan', 10), it('access', 'Review staff portal roles', 'done', 'low', 'Ava', -20),
    it('policies', 'UK GDPR: record of processing activities', 'in_progress', 'medium', 'Comply', 30), it('policies', 'Acceptable use policy for staff', 'open', 'low', 'Comply', 45),
    it('audit', 'Missing HSTS header on website', 'open', 'low', 'Sentinel', 5), it('audit', 'DMARC only monitors', 'open', 'low', 'Sentinel', 14),
    it('ddos', 'Cloudflare under-attack mode switch-on steps', 'open', 'medium', 'Sentinel', 20),
    it('mitre', 'T1566 Phishing: detected by inbox scam watch', 'done', null, 'Sentinel', null), it('mitre', 'T1190 Exploit public app: detected by hourly library check', 'done', null, 'Sentinel', null),
    it('intel', 'microsoft-login-secure.example: phishing domain', 'done', 'high', 'Intel', null),
    it('cloudcfg', 'Supabase: confirm RLS on every table', 'open', 'high', 'Jordan', 7), it('cloudctl', 'Netlify: two-step login on for every user', 'open', 'medium', 'Jordan', 14), it('appenc', 'Portal database: encrypted at rest and in transit', 'done', 'low', 'Comply', null),
    it('backup', 'Restore the database to a test project', 'open', 'high', 'Jordan', 30),
    it('breach', 'Reporting steps: tell the ICO within 72 hours', 'done', null, 'Comply', null),
  ]
}
