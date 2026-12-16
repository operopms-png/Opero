// Cyber Center (Platform Owner): NOVOURQ CYBER's own security events, traffic and signed-scope register.
// PLATFORM OWNER VIEW ONLY. Server-only. Every route and tool that returns this must check isPlatformOwnerEmail.
// The data is the owner's own business (business_id = the owner's login). Events arrive from monitoring tools through
// /api/cyber/ingest, from the AI agents, or are added by hand. Nothing here ever blocks traffic by itself: marking
// an event Blocked records the decision, and a connected firewall or the monitoring tool does the actual blocking.
import { serviceClient as db } from '@/lib/admin-auth'
import { KIND_LABEL, countryPoint, type CyberDash, type CyberEvent, type CyberTarget } from '@/lib/cyber-geo'
import { aiAlert } from '@/lib/push'
import { engagementsFull } from '@/lib/cyber-engage'
import { ROADMAP } from '@/lib/cyber-business'
import { ALL_REGISTERS, posture, type RegItem } from '@/lib/cyber-programme'

const DAY = 86400000
const SEVERITIES = ['low', 'medium', 'high', 'critical']
const STATUSES = ['open', 'resolved', 'blocked', 'ignored']
const n = (v: any) => Number(v) || 0
const s = (v: any, max: number) => String(v ?? '').trim().slice(0, max)

export function isMissingTable(err: any) {
  const m = String(err?.message ?? '') + String(err?.code ?? '')
  return /42P01|does not exist|schema cache|Could not find the table/i.test(m)
}

// Turn anything an agent or tool sends into a clean row. Unknown kinds become "other"; countries become map positions.
export function normaliseEvent(raw: any, biz: string, source: string) {
  const kind = s(raw?.kind, 40).toLowerCase().replace(/[\s-]+/g, '_')
  const sev = s(raw?.severity, 10).toLowerCase()
  const st = s(raw?.status, 10).toLowerCase()
  const src = s(raw?.src_country, 2).toUpperCase(), dst = s(raw?.dst_country, 2).toUpperCase()
  const sp = countryPoint(src), dp = countryPoint(dst)
  const num = (v: any) => (v === null || v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v))
  const when = raw?.occurred_at ? new Date(raw.occurred_at) : new Date()
  const k = KIND_LABEL[kind] ? kind : 'other'
  return {
    business_id: biz, kind: k, severity: SEVERITIES.includes(sev) ? sev : 'low', status: STATUSES.includes(st) ? st : 'open',
    title: s(raw?.title, 200) || KIND_LABEL[k], detail: s(raw?.detail, 1000) || null, client: s(raw?.client, 120) || null, asset: s(raw?.asset, 160) || null,
    src_ip: s(raw?.src_ip, 64) || null, src_country: src || null, src_lat: num(raw?.src_lat) ?? sp?.lat ?? null, src_lon: num(raw?.src_lon) ?? sp?.lon ?? null,
    dst_country: dst || null, dst_lat: num(raw?.dst_lat) ?? dp?.lat ?? null, dst_lon: num(raw?.dst_lon) ?? dp?.lon ?? null,
    count: Math.max(1, Math.min(100000000, Math.round(n(raw?.count) || 1))),
    source: s(source, 40) || 'manual', occurred_at: isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString(),
  }
}

type Totals = { blocked: number; open: number; attacks: number; failedLogins: number }
const zero = (): Totals => ({ blocked: 0, open: 0, attacks: 0, failedLogins: 0 })
function tally(rows: any[]): Totals {
  const t = zero()
  for (const r of rows) {
    t.attacks += n(r.count)
    if (r.status === 'blocked') t.blocked += n(r.count)
    if (r.status === 'open' && (r.severity === 'medium' || r.severity === 'high' || r.severity === 'critical')) t.open += 1
    if (r.kind === 'brute_force' || r.kind === 'failed_login') t.failedLogins += n(r.count)
  }
  return t
}

export async function cyberDashboard(biz: string, days = 1, client = '', trafficHours = 24): Promise<CyberDash> {
  const now = Date.now()
  const since = new Date(now - days * DAY).toISOString()
  const prevSince = new Date(now - 2 * days * DAY).toISOString()
  const empty: CyberDash = { engItems: [], items: [], targets: [], scams: [], days, clients: [], totals: zero(), previous: zero(), traffic: [], storage: null, distribution: [], events: [], engagements: [], hasData: false }
  const ev = await db.from('cyber_events').select('*').eq('business_id', biz).gte('occurred_at', prevSince).order('occurred_at', { ascending: false }).limit(20000)
  if (ev.error) return isMissingTable(ev.error) ? { ...empty, needsMigration: true } : empty
  let rows = (ev.data ?? []) as any[]
  const clients = Array.from(new Set(rows.map(r => r.client).filter(Boolean))).sort() as string[]
  if (client) rows = rows.filter(r => r.client === client)
  const cur = rows.filter(r => r.occurred_at >= since), prev = rows.filter(r => r.occurred_at < since)
  const [mt, st, ef] = await Promise.all([
    db.from('cyber_metrics').select('bucket,inbound_gbps,outbound_gbps').eq('business_id', biz).gte('bucket', new Date(now - trafficHours * 3600000).toISOString()).order('bucket', { ascending: true }).limit(2000),
    db.from('cyber_log_storage').select('used_tb,total_tb,compression_pct').eq('business_id', biz).maybeSingle(),
    engagementsFull(biz),
  ])
  const dist = new Map<string, { country: string; lat: number; lon: number; count: number }>()
  for (const r of cur) {
    const p = countryPoint(r.src_country); const code = String(r.src_country ?? '').toUpperCase()
    if (!code) continue
    const lat = r.src_lat ?? p?.lat, lon = r.src_lon ?? p?.lon
    if (lat === null || lat === undefined || lon === null || lon === undefined) continue
    const d = dist.get(code) ?? { country: code, lat, lon, count: 0 }
    d.count += n(r.count); dist.set(code, d)
  }
  const eng = ef.engagements
  const pr = await db.from('cyber_register_items').select('id,register,title,status,rating,owner,due,notes').eq('business_id', biz).order('created_at', { ascending: true }).limit(5000)
  const items = ((pr.data ?? []) as any[]) as RegItem[]
  const tg = await db.from('cyber_targets').select('id,label,url,kind,last_scan_at,score,findings,state').eq('business_id', biz).order('created_at', { ascending: true })
  const targets: CyberTarget[] = ((tg.data ?? []) as any[]).map(x => ({ id: x.id, label: x.label, url: x.url, kind: x.kind, last_scan_at: x.last_scan_at, score: x.score, findings: x.findings ?? [], passed: n(x.state?.passed), checks: n(x.state?.checks) }))
  return {
    days, clients: Array.from(new Set([...clients, ...eng.map(e => e.client)])).sort(),
    totals: tally(cur), previous: tally(prev),
    traffic: ((mt.data ?? []) as any[]).map(m => ({ t: m.bucket, inbound: n(m.inbound_gbps), outbound: n(m.outbound_gbps) })),
    storage: st.data ? { used: n(st.data.used_tb), total: n(st.data.total_tb), compression: st.data.compression_pct === null ? null : n(st.data.compression_pct) } : null,
    distribution: Array.from(dist.values()).sort((a, b) => b.count - a.count).slice(0, 40),
    events: cur.slice(0, 60) as CyberEvent[], engagements: eng, engItems: ef.engItems, commandNeedsMigration: ef.missing, hasData: rows.length > 0 || targets.length > 0,
    items, programmeNeedsMigration: !!pr.error && isMissingTable(pr.error),
    targets, selfNeedsMigration: !!tg.error && isMissingTable(tg.error), scams: rows.filter(r => r.kind === 'phishing' && r.source === 'scanner').slice(0, 8) as CyberEvent[],
  }
}

// The security programme in a few lines for the AI: the five scores, and every open register item with its id.
export function programmeText(d: CyberDash): string {
  if (d.programmeNeedsMigration) return 'The security programme registers are not set up yet: migrations/cyber-programme.sql has not been run in Supabase.'
  const areas = posture({ items: d.items, scanScores: d.targets.map(x => x.score ?? 0), lastScanAt: d.targets[0]?.last_scan_at ?? null, events30d: d.events.length, resolved30d: d.events.filter(e => e.status !== 'open').length, hasScope: d.engagements.length > 0 })
  const open = d.items.filter(i => i.status !== 'done').slice(0, 25)
  const label = (id: string) => ALL_REGISTERS.find(r => r.id === id)?.label ?? id
  return 'Security programme (left menu → NOVOURQ Internal → Cyber Center, Security programme). Scores out of 5: ' + areas.map(a => `${a.label} ${a.score.toFixed(1)}`).join(', ') + '. Registers you can add to (use the id): ' + ALL_REGISTERS.map(r => `${r.id}=${r.label}`).join('; ') + '.\n' +
    (open.length ? 'Open register items:\n' + open.map(i => `- [${i.id}] ${label(i.register)}: ${i.title}${i.rating ? ' (' + i.rating + ' risk)' : ''}${i.owner ? ', owner ' + i.owner : ''}${i.due ? ', due ' + i.due : ''}, ${i.status}`).join('\n') : 'No open register items.')
}

// Client engagements for the AI: type, fee, billing, open findings and work, with ids so they can add to them.
export function engagementsText(d: CyberDash): string {
  const act = d.engagements.filter(e => e.status === 'active')
  if (!act.length) return d.commandNeedsMigration ? 'Client engagements are not fully set up: migrations/cyber-command.sql has not been run in Supabase.' : 'No active client engagements.'
  const mrr = act.filter(e => e.billing === 'monthly' && e.fee).reduce((a, e) => a + (e.fee ?? 0), 0), inv = d.engagements.reduce((a, e) => a + e.invoiced, 0), paid = d.engagements.reduce((a, e) => a + e.paid, 0)
  return `Business targets: monthly recurring revenue £${mrr}, annual £${mrr * 12}, ${act.length} active client(s), £${Math.max(0, inv - paid)} invoiced but unpaid. Milestones: first paying customer, 5 recurring customers, £2,000 a month, 15 customers, £8,000 a month. Accreditation roadmap: Cyber Essentials, Cyber Essentials Plus, ISO 27001, CREST (tracked in the policies register).\nClient engagements (left menu → NOVOURQ Internal → Cyber Center, Client engagements):\n` + act.map(e => {
    const its = d.engItems.filter(i => i.engagement_id === e.id), fo = its.filter(i => i.kind === 'finding' && i.status === 'open'), wo = its.filter(i => i.kind === 'work' && i.status !== 'done')
    return `- [${e.id}] ${e.client}: ${e.kind}${e.fee ? ', ' + e.currency + ' ' + e.fee + (e.billing === 'monthly' ? ' a month' : '') : ''}; invoiced ${e.invoiced}, paid ${e.paid}; ${e.portal_email ? 'client portal login ' + e.portal_email : 'no client portal login yet'}; ${fo.length} open finding(s), ${wo.length} open work item(s)${fo.slice(0, 3).map(f => `\n    finding [${f.id}] ${f.severity}: ${f.title}`).join('')}${wo.slice(0, 3).map(w => `\n    work [${w.id}] ${w.title}`).join('')}`
  }).join('\n')
}

// A short plain-English picture for The Holy Trinity and The Holy Ghost. Platform owner only.
export async function cyberSummaryText(biz: string): Promise<string> {
  const d = await cyberDashboard(biz, 1)
  if (d.needsMigration) return 'The Cyber Center is not set up yet: the migrations/cyber-center.sql file has not been run in Supabase.'
  if (!d.hasData) return 'The Cyber Center has no events yet. Connect a monitoring tool to /api/cyber/ingest (left menu → NOVOURQ Internal → Cyber Center shows how) or log events by hand.'
  const t = d.totals, p = d.previous
  const chg = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}% vs the day before` : 'no earlier day to compare')
  const open = d.events.filter(e => e.status === 'open').slice(0, 6)
  const posture = d.targets.length ? 'Our own protection (hourly self-scan): ' + d.targets.map(x => `${x.label} scores ${x.score ?? '?'}/100 with ${x.findings.length} open finding(s)${x.findings[0] ? ', top: ' + x.findings[0].title : ''}`).join('; ') + '.' : ''
  const prog = programmeText(d)
  return [
    posture,
    prog,
    `Last 24 hours: ${t.attacks} attacks detected (${chg(t.attacks, p.attacks)}), ${t.blocked} blocked, ${t.failedLogins} failed logins, ${t.open} open incidents.`,
    open.length ? 'Open now:\n' + open.map(e => `- [${e.id}] ${e.severity.toUpperCase()} ${e.title}${e.client ? ' (' + e.client + ')' : ''}${e.src_country ? ', from ' + e.src_country : ''}: ${e.detail ?? ''}`).join('\n') : 'No open events.',
    `Signed scopes on the register: ${d.engagements.filter(e => e.status === 'active').length} active. Nothing may be tested without one.`,
    engagementsText(d),
  ].filter(Boolean).join('\n')
}

export async function cyberLogEvent(biz: string, raw: any, source: string) {
  const row = normaliseEvent(raw, biz, source)
  const { data, error } = await db.from('cyber_events').insert(row).select('id').single()
  return { id: data?.id as string | undefined, error: error?.message }
}

// Record a decision on events: by id, or every open event of one kind. Records only; the firewall does the blocking.
export async function cyberSetStatus(biz: string, who: string, status: string, match: { id?: string; kind?: string }) {
  if (!STATUSES.includes(status) || status === 'open') return { updated: 0, error: 'Status must be resolved, blocked or ignored' }
  let q = db.from('cyber_events').update({ status, handled_by: s(who, 120), handled_at: new Date().toISOString() }).eq('business_id', biz).eq('status', 'open')
  if (match.id) q = q.eq('id', match.id)
  else if (match.kind) q = q.eq('kind', match.kind)
  else return { updated: 0, error: 'Say which event' }
  const { data, error } = await q.select('id')
  return { updated: data?.length ?? 0, error: error?.message }
}

let ownerIdCache = ''
// The platform owner's user id: events from monitoring tools are filed under it.
export async function ownerBusinessId(): Promise<string> {
  if (process.env.CYBER_BUSINESS_ID) return process.env.CYBER_BUSINESS_ID
  if (ownerIdCache) return ownerIdCache
  const { PLATFORM_OWNER_EMAILS } = await import('@/lib/platform-owner')
  for (let page = 1; page <= 10; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 200 })
    const u = data?.users?.find(x => PLATFORM_OWNER_EMAILS.includes((x.email ?? '').toLowerCase()))
    if (u) return (ownerIdCache = u.id)
    if (!data?.users?.length || data.users.length < 200) break
  }
  return ''
}

// A probe or attack on the portal itself (someone calling owner-only data, or guessing the intake key).
// One event per source address per six hours with a running count, and one portal alert for the first.
const noted = new Map<string, number>()
export async function cyberNoteAttack(req: { headers: { get(k: string): string | null } }, kind: 'port_scan' | 'brute_force' | 'privilege_abuse', severity: 'low' | 'medium' | 'high', title: string, detail: string) {
  try {
    const ip = (req.headers.get('x-nf-client-connection-ip') || (req.headers.get('x-forwarded-for') ?? '').split(',')[0] || 'unknown').trim()
    const key = kind + ip, now = Date.now()
    if ((noted.get(key) ?? 0) > now - 600000) return
    noted.set(key, now)
    const biz = await ownerBusinessId(); if (!biz) return
    const fp = `atk:${kind}:${ip}`
    const { data: ex } = await db.from('cyber_events').select('id,count').eq('business_id', biz).eq('fingerprint', fp).gte('occurred_at', new Date(now - 6 * 3600000).toISOString()).limit(1)
    if (ex?.length) { await db.from('cyber_events').update({ count: n(ex[0].count) + 1, occurred_at: new Date().toISOString() }).eq('id', ex[0].id); return }
    let country = ''
    try { country = JSON.parse(Buffer.from(req.headers.get('x-nf-geo') ?? '', 'base64').toString()).country?.code ?? '' } catch { /* no location header */ }
    const r = await cyberLogEvent(biz, { kind, severity, title, detail, client: 'NOVOURQ portal', src_ip: ip, src_country: country, source: 'portal' }, 'portal')
    if (r.id) await db.from('cyber_events').update({ fingerprint: fp }).eq('id', r.id)
    if (severity !== 'low') await aiAlert(biz, `Security alert: ${title}`, detail, '/staff-centre/platform/cyber')
  } catch { /* watching must never break a request */ }
}

// Security programme registers. Owner only; the caller has already checked. Same rules for the page, The Holy Trinity and The Holy Ghost.
const REG_IDS = new Set(ALL_REGISTERS.map(r => r.id))
const RATINGS = ['low', 'medium', 'high']
const REG_STATUS = ['open', 'in_progress', 'done']
export async function cyberRegisterAdd(biz: string, who: string, raw: any) {
  const register = s(raw.register, 40).toLowerCase(), title = s(raw.title, 300)
  if (!REG_IDS.has(register)) return { error: 'Unknown register. Use one of: ' + ALL_REGISTERS.map(r => r.id).join(', ') }
  if (!title) return { error: 'A title is needed' }
  const rating = RATINGS.includes(String(raw.rating)) ? String(raw.rating) : null
  const status = REG_STATUS.includes(String(raw.status)) ? String(raw.status) : 'open'
  const due = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.due ?? '')) ? String(raw.due) : null
  const { data, error } = await db.from('cyber_register_items').insert({ business_id: biz, register, title, status, rating, owner: s(raw.owner, 120) || null, due, notes: s(raw.notes, 2000) || null, created_by: s(who, 120) }).select('id').single()
  return { id: data?.id as string | undefined, error: error?.message }
}
export async function cyberRegisterSet(biz: string, id: string, status: string) {
  if (!REG_STATUS.includes(status)) return { updated: 0, error: 'Status must be open, in_progress or done' }
  const { data, error } = await db.from('cyber_register_items').update({ status, updated_at: new Date().toISOString() }).eq('business_id', biz).eq('id', id).select('id')
  return { updated: data?.length ?? 0, error: error?.message }
}
export async function cyberRegisterDelete(biz: string, id: string) {
  const { error } = await db.from('cyber_register_items').delete().eq('business_id', biz).eq('id', id)
  return { error: error?.message }
}

// Put the accreditation roadmap into the Security programme → Policies and compliance register, once each. Safe to press again.
export async function cyberRoadmapSeed(biz: string, who: string) {
  const have = await db.from('cyber_register_items').select('title').eq('business_id', biz).eq('register', 'policies').limit(2000)
  if (have.error) return { added: 0, error: have.error.message }
  const seen = new Set(((have.data ?? []) as any[]).map(x => String(x.title)))
  let added = 0
  for (const r of ROADMAP) {
    if (seen.has(r.title)) continue
    const ins = await db.from('cyber_register_items').insert({ business_id: biz, register: 'policies', title: r.title, status: 'open', rating: 'medium', owner: 'Comply', notes: r.note, created_by: s(who, 120) })
    if (!ins.error) added++
  }
  return { added, error: undefined as string | undefined }
}
