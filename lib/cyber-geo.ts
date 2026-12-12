// Cyber Center: shared types and country positions. No imports, so the page and the server can both use it.
import type { RegItem } from './cyber-programme'
export type CyberEvent = {
  id: string; occurred_at: string; kind: string; severity: 'low' | 'medium' | 'high' | 'critical'; status: 'open' | 'resolved' | 'blocked' | 'ignored'
  title: string; detail?: string | null; client?: string | null; asset?: string | null; src_ip?: string | null
  src_country?: string | null; src_lat?: number | null; src_lon?: number | null
  dst_country?: string | null; dst_lat?: number | null; dst_lon?: number | null
  count: number; source?: string
}
export type CyberFinding = { id: string; fp: string; severity: 'low' | 'medium' | 'high' | 'critical'; title: string; detail: string; what: string; why: string; fix: string; since: string; ai_note?: string }
export type CyberTarget = { id: string; label: string; url: string; kind: string; last_scan_at: string | null; score: number | null; findings: CyberFinding[]; passed: number; checks: number }
export type CyberEngagement = { id: string; client: string; scope: string; signed_at: string | null; expires_at: string | null; status: string; kind: string; fee: number | null; billing: string; currency: string; crm_contact_id: string | null; report_token?: string | null; report_on: boolean; portal_email?: string | null; invoiced: number; paid: number; invoices: number }
export type EngItem = { id: string; engagement_id: string; kind: 'finding' | 'work'; title: string; detail: string | null; severity: 'low' | 'medium' | 'high' | 'critical' | null; remediation: string | null; status: string; due: string | null }
export type CyberDash = {
  engItems: EngItem[]
  commandNeedsMigration?: boolean
  items: RegItem[]
  programmeNeedsMigration?: boolean
  targets: CyberTarget[]
  scams: CyberEvent[]
  selfNeedsMigration?: boolean
  needsMigration?: boolean
  days: number
  clients: string[]
  totals: { blocked: number; open: number; attacks: number; failedLogins: number }
  previous: { blocked: number; open: number; attacks: number; failedLogins: number }
  traffic: { t: string; inbound: number; outbound: number }[]
  storage: { used: number; total: number; compression: number | null } | null
  distribution: { country: string; lat: number; lon: number; count: number }[]
  events: CyberEvent[]
  engagements: CyberEngagement[]
  hasData: boolean
}

export const KIND_LABEL: Record<string, string> = {
  brute_force: 'Brute Force', malware: 'Malware', login_anomaly: 'Login Anomaly', port_scan: 'Port Scan', privilege_abuse: 'Privilege Abuse',
  phishing: 'Phishing', ddos: 'DDoS', failed_login: 'Failed Login', vulnerability: 'Vulnerability', other: 'Other',
}

// [latitude, longitude, name] of the middle of each country, enough to place an attack source on the globe.
export const COUNTRIES: Record<string, [number, number, string]> = {
  US: [39.8, -98.6, 'United States'], CA: [56.1, -106.3, 'Canada'], MX: [23.6, -102.5, 'Mexico'], BR: [-14.2, -51.9, 'Brazil'], AR: [-38.4, -63.6, 'Argentina'],
  CL: [-35.7, -71.5, 'Chile'], CO: [4.6, -74.3, 'Colombia'], PE: [-9.2, -75.0, 'Peru'], VE: [6.4, -66.6, 'Venezuela'], JM: [18.1, -77.3, 'Jamaica'],
  CU: [21.5, -77.8, 'Cuba'], DO: [18.7, -70.2, 'Dominican Republic'], HT: [18.9, -72.3, 'Haiti'], TT: [10.7, -61.2, 'Trinidad and Tobago'],
  GB: [54.0, -2.0, 'United Kingdom'], IE: [53.4, -8.2, 'Ireland'], FR: [46.2, 2.2, 'France'], DE: [51.2, 10.5, 'Germany'], ES: [40.5, -3.7, 'Spain'],
  PT: [39.4, -8.2, 'Portugal'], IT: [41.9, 12.6, 'Italy'], NL: [52.1, 5.3, 'Netherlands'], BE: [50.5, 4.5, 'Belgium'], CH: [46.8, 8.2, 'Switzerland'],
  AT: [47.5, 14.6, 'Austria'], SE: [60.1, 18.6, 'Sweden'], NO: [60.5, 8.5, 'Norway'], FI: [61.9, 25.7, 'Finland'], DK: [56.3, 9.5, 'Denmark'],
  PL: [51.9, 19.1, 'Poland'], CZ: [49.8, 15.5, 'Czechia'], UA: [48.4, 31.2, 'Ukraine'], RO: [45.9, 24.97, 'Romania'], GR: [39.1, 21.8, 'Greece'],
  TR: [38.96, 35.2, 'Turkey'], RU: [61.5, 105.3, 'Russia'], BY: [53.7, 27.95, 'Belarus'], IL: [31.0, 34.9, 'Israel'], SA: [23.9, 45.1, 'Saudi Arabia'],
  AE: [23.4, 53.8, 'United Arab Emirates'], IR: [32.4, 53.7, 'Iran'], IQ: [33.2, 43.7, 'Iraq'], EG: [26.8, 30.8, 'Egypt'], ZA: [-30.6, 22.9, 'South Africa'],
  NG: [9.1, 8.7, 'Nigeria'], KE: [-0.02, 37.9, 'Kenya'], ET: [9.1, 40.5, 'Ethiopia'], MA: [31.8, -7.1, 'Morocco'], DZ: [28.0, 1.7, 'Algeria'],
  IN: [20.6, 78.96, 'India'], PK: [30.4, 69.3, 'Pakistan'], BD: [23.7, 90.4, 'Bangladesh'], CN: [35.9, 104.2, 'China'], HK: [22.3, 114.2, 'Hong Kong'],
  JP: [36.2, 138.3, 'Japan'], KR: [35.9, 127.8, 'South Korea'], SG: [1.35, 103.8, 'Singapore'], ID: [-0.8, 113.9, 'Indonesia'], MY: [4.2, 101.98, 'Malaysia'],
  TH: [15.9, 100.99, 'Thailand'], VN: [14.1, 108.3, 'Vietnam'], PH: [12.9, 121.8, 'Philippines'], AU: [-25.3, 133.8, 'Australia'], NZ: [-40.9, 174.9, 'New Zealand'],
  KZ: [48.0, 66.9, 'Kazakhstan'],
}
export function countryPoint(code?: string | null): { lat: number; lon: number; name: string } | null {
  const c = code ? COUNTRIES[code.trim().toUpperCase()] : null
  return c ? { lat: c[0], lon: c[1], name: c[2] } : null
}

// Example data for the Preview example button. Drawn in the browser only, never saved.
export function exampleDash(): CyberDash {
  const now = Date.now(), m = 60000
  const mk = (i: number, minAgo: number, kind: string, sev: CyberEvent['severity'], status: CyberEvent['status'], title: string, detail: string, src: string, dst: string, count: number, ip: string, client: string): CyberEvent => {
    const s = countryPoint(src)!, d = countryPoint(dst)!
    return { id: 'x' + i, occurred_at: new Date(now - minAgo * m).toISOString(), kind, severity: sev, status, title, detail, client, src_ip: ip, src_country: src, src_lat: s.lat, src_lon: s.lon, dst_country: dst, dst_lat: d.lat, dst_lon: d.lon, count }
  }
  const events = [
    mk(1, 2, 'brute_force', 'high', 'open', 'Brute Force Detected', '214 failed logins on admin-portal from 3 IPs.', 'BR', 'GB', 214, '185.220.x.x', 'Example client A'),
    mk(2, 11, 'malware', 'medium', 'blocked', 'Malware Quarantined', 'Trojan.GenericKD isolated on WS-FIN-022.', 'RU', 'JM', 1, '91.240.x.x', 'Example client B'),
    mk(3, 38, 'login_anomaly', 'low', 'resolved', 'Login Anomaly', 'Sign-in from a new country, user confirmed.', 'NG', 'GB', 3, '102.89.x.x', 'Example client A'),
    mk(4, 74, 'port_scan', 'medium', 'blocked', 'Port Scan', 'Sequential scan of 1,024 ports blocked at the firewall.', 'CN', 'GB', 1024, '112.85.x.x', 'Example client C'),
    mk(5, 130, 'privilege_abuse', 'high', 'resolved', 'Privilege Abuse', 'Service account used outside its normal hours; password rotated.', 'US', 'AE', 6, '45.33.x.x', 'Example client B'),
    mk(6, 190, 'phishing', 'medium', 'blocked', 'Phishing Blocked', 'Fake Microsoft 365 sign-in page reported by staff.', 'IN', 'GB', 12, '103.21.x.x', 'Example client A'),
    mk(7, 260, 'ddos', 'high', 'blocked', 'DDoS Mitigated', 'Traffic flood absorbed by the edge network.', 'DE', 'JM', 4800, '5.188.x.x', 'Example client C'),
  ]
  const traffic = Array.from({ length: 24 }, (_, h) => ({ t: new Date(now - (23 - h) * 60 * m).toISOString(), inbound: 2.2 + 2.4 * Math.sin(h / 3.2) ** 2 + (h > 17 ? 0.8 : 0), outbound: 1.2 + 1.3 * Math.cos(h / 4.1) ** 2 }))
  const dist = [['US', 3100], ['CN', 2600], ['RU', 2100], ['BR', 1400], ['IN', 1200], ['DE', 900], ['NG', 600], ['TR', 480], ['VN', 400], ['KR', 330]] as [string, number][]
  return {
    days: 1, clients: ['Example client A', 'Example client B', 'Example client C'],
    totals: { blocked: 255, open: 12, attacks: 13102, failedLogins: 3416 },
    previous: { blocked: 327, open: 15, attacks: 14890, failedLogins: 2823 },
    traffic, storage: { used: 2.04, total: 3, compression: 10 },
    distribution: dist.map(([c, n]) => { const p = countryPoint(c)!; return { country: c, lat: p.lat, lon: p.lon, count: n } }),
    engItems: [
      { id: 'xi1', engagement_id: 'xe1', kind: 'finding', title: 'Admin login has no two-step sign-in', detail: 'Anyone with the password can sign in.', severity: 'high', remediation: 'Turn on two-step sign-in for every admin.', status: 'open', due: null },
      { id: 'xi2', engagement_id: 'xe1', kind: 'finding', title: 'Old server software with a known weakness', detail: null, severity: 'medium', remediation: 'Update to the current version.', status: 'fixed', due: null },
      { id: 'xi3', engagement_id: 'xe1', kind: 'work', title: 'External scan of clienta.com', detail: null, severity: null, remediation: null, status: 'done', due: null },
      { id: 'xi4', engagement_id: 'xe1', kind: 'work', title: 'Write and send the findings report', detail: null, severity: null, remediation: null, status: 'in_progress', due: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10) },
    ],
    events, engagements: [{ id: 'xe1', client: 'Example client A', scope: 'clienta.com, portal.clienta.com', signed_at: '2026-12-01', expires_at: '2027-06-01', status: 'active', kind: 'pentest', fee: 2400, billing: 'one_off', currency: 'GBP', crm_contact_id: null, report_on: true, portal_email: 'security@clienta.example', report_token: 'example', invoiced: 2400, paid: 0, invoices: 1 }, { id: 'xe2', client: 'Example client B', scope: 'clientb.co.uk', signed_at: '2026-11-15', expires_at: '2027-11-15', status: 'active', kind: 'monitoring', fee: 450, billing: 'monthly', currency: 'GBP', crm_contact_id: null, report_on: false, invoiced: 900, paid: 900, invoices: 2 }], hasData: true,
    scams: [{ ...events[0], id: 'x-scam', kind: 'phishing', severity: 'high', status: 'open', title: 'Possible scam email: Urgent: your Microsoft 365 password expires', detail: 'From Microsoft Support <alerts@secure-mail-update.xyz>. Claims to be microsoft but is sent from secure-mail-update.xyz. Pressure wording: "password expires". A link shows microsoft.com but really goes to login-check.xyz.', occurred_at: new Date(now - 50 * m).toISOString() }],
    items: [],
    targets: [
      { id: 't1', label: 'NOVOURQ website', url: 'https://thenovourq.com', kind: 'website', last_scan_at: new Date(now - 12 * m).toISOString(), score: 87, passed: 21, checks: 24, findings: [
        { id: 'dmarc_weak:thenovourq.com', fp: 'dmarc_weak:thenovourq.com', severity: 'low', title: 'thenovourq.com: DMARC only monitors', detail: 'v=DMARC1; p=none', what: 'The DMARC record only monitors (p=none) and blocks nothing.', why: 'Fake emails pretending to be you still get delivered.', fix: 'After a few weeks of clean reports, change p=none to p=quarantine, then p=reject.', since: new Date(now - 9 * 864e5).toISOString() },
        { id: 'csp', fp: 'csp', severity: 'low', title: 'thenovourq.com: no Content-Security-Policy', detail: 'No limit on which scripts may run on the page.', what: 'There is no Content-Security-Policy header.', why: 'It limits which scripts may run on the page, so a hacker who injects a script cannot easily steal data.', fix: 'Add a policy gradually: start in report-only mode, list the scripts you really use, then enforce.', since: new Date(now - 9 * 864e5).toISOString() },
        { id: 'tls_expiry:thenovourq.com', fp: 'tls_expiry:thenovourq.com', severity: 'medium', title: 'thenovourq.com: certificate expires in 18 days', detail: 'It should renew itself, so check that it is.', what: 'The HTTPS certificate is close to expiring.', why: 'When it expires, every visitor gets a full-page security warning and stops trusting the site.', fix: "Normally automatic. If it is not renewing, recheck the domain's DNS and certificate settings.", ai_note: 'This is not urgent yet, because these certificates usually renew themselves. Open your hosting dashboard this week and confirm auto-renew is on.', since: new Date(now - 1 * 864e5).toISOString() },
      ] },
      { id: 't2', label: 'NOVOURQ portal', url: 'https://app.thenovourq.com', kind: 'portal', last_scan_at: new Date(now - 12 * m).toISOString(), score: 100, passed: 52, checks: 52, findings: [] },
    ],
  }
}
