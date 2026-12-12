'use client'
// Cyber Center → Client engagements: each client NOVOURQ CYBER works for. Signed scope, type of work, fee and billing (draft invoices go into
// Finance → Invoices), findings with fixes, work items, and a private read-only report link for the client. Nothing is tested without a signed scope.
import React, { useState } from 'react'
import { CYBER as K } from './Globe'
import type { CyberEngagement, EngItem } from '../../lib/cyber-geo'
import { ownerFetch } from '../../lib/platform-fetch'
import { CATALOGUE } from '../../lib/cyber-business'

const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + K.line, borderRadius: 12, boxShadow: '0 1px 2px rgba(31,58,95,0.04), 0 6px 18px rgba(31,58,95,0.05)' }
const dateFix: React.CSSProperties = { WebkitAppearance: 'none', appearance: 'none', height: 36, display: 'block', minWidth: 0, width: '100%', maxWidth: '100%', textAlign: 'left' }
const inp: React.CSSProperties = { minWidth: 0, maxWidth: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid ' + K.line, fontFamily: 'inherit', fontSize: 13, background: '#fff', color: K.ink, boxSizing: 'border-box', width: '100%' }
const KIND: Record<string, string> = { monitoring: 'Managed monitoring', pentest: 'Penetration test', consultancy: 'Consultancy', compliance: 'Compliance support', other: 'Other' }
const sevC = (s: string | null) => s === 'critical' || s === 'high' ? K.red : s === 'medium' ? K.amber : K.muted
const money = (n: number, c: string) => (c === 'GBP' ? '£' : c + ' ') + n.toLocaleString('en-GB', { maximumFractionDigits: 0 })
const NEXT: Record<string, string> = { open: 'fixed', fixed: 'accepted', accepted: 'open' }
const WNEXT: Record<string, string> = { open: 'in_progress', in_progress: 'done', done: 'open' }
const LAB: Record<string, string> = { open: 'Open', fixed: 'Fixed', accepted: 'Accepted', in_progress: 'In progress', done: 'Done' }
const pill = (st: string): React.CSSProperties => { const g = st === 'fixed' || st === 'done'; const b = st === 'in_progress'; const c = g ? K.green : b ? K.accent : st === 'accepted' ? K.muted : K.amber; return { fontFamily: MONO, fontSize: 11.5, padding: '2px 10px', borderRadius: 999, border: '1px solid ' + c + '33', background: g ? '#E6F6EE' : b ? '#EAF2FD' : st === 'accepted' ? '#EEF2F7' : '#FFF3E3', color: c, cursor: 'pointer' } }

export function Engagements({ engagements, items, demo, busy, origin, act, onChanged }: { engagements: CyberEngagement[]; items: EngItem[]; demo: boolean; busy: boolean; origin: string; act: (b: any) => Promise<boolean | undefined> | Promise<any>; onChanged?: () => void }) {
  const [pe, setPe] = useState('')
  const [cred, setCred] = useState<{ id: string; email: string; password?: string } | null>(null)
  const [open, setOpen] = useState<string>(engagements[0]?.id ?? '')
  const [nf, setNf] = useState({ client: '', scope: '', kind: 'monitoring', fee: '', billing: 'one_off', signed_at: '', expires_at: '' })
  const [fi, setFi] = useState({ title: '', severity: 'medium', remediation: '' })
  const [wi, setWi] = useState({ title: '', due: '' })
  const [msg, setMsg] = useState('')
  const off = demo || busy
  const act2 = async (b: any, ok?: string) => { setMsg(''); const r: any = await act(b); if (ok && r) setMsg(ok) }
  const active = engagements.filter(e => e.status === 'active')
  const mrr = active.filter(e => e.billing === 'monthly' && e.fee).reduce((a, e) => a + (e.fee ?? 0), 0)
  const invoiced = engagements.reduce((a, e) => a + e.invoiced, 0), paid = engagements.reduce((a, e) => a + e.paid, 0)
  const cur = engagements[0]?.currency ?? 'GBP'
  const openFindings = items.filter(i => i.kind === 'finding' && i.status === 'open').length

  return (
    <div id="cyber-engagements" style={{ ...card, padding: '16px 18px', marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontFamily: MONO, fontSize: 14, color: K.ink, fontWeight: 500 }}>Client Portal: engagements and client reports</div>
          <div style={{ fontSize: 12.5, color: K.muted, maxWidth: 700, lineHeight: 1.55, marginTop: 3 }}>Each client we work for. Nothing is scanned or tested for a client until their signed scope is here. Clients are linked to the CRM, billing goes through Finance → Invoices as drafts for you to send, and each client can have a private, read-only report link.</div>
        </div>
        <div style={{ display: 'flex', gap: 18, fontFamily: MONO, fontSize: 12, color: K.muted }}>
          <span>{active.length} active</span><span>{mrr ? money(mrr, cur) + ' a month' : 'no monthly fees'}</span><span>{money(invoiced, cur)} invoiced</span><span>{money(paid, cur)} paid</span><span>{openFindings} open findings</span>
        </div>
      </div>
      {msg && <div style={{ fontSize: 12.5, color: K.muted, marginTop: 8 }}>{msg}</div>}
      {demo && <div style={{ fontSize: 12.5, color: K.faint, marginTop: 8 }}>Preview only: buttons are switched off in the example.</div>}
      {engagements.length === 0 && <div style={{ fontSize: 13, color: K.faint, margin: '12px 0' }}>No clients yet. Add the first below once they have signed.</div>}

      <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
        {engagements.map(e => {
          const its = items.filter(i => i.engagement_id === e.id), fnd = its.filter(i => i.kind === 'finding'), wrk = its.filter(i => i.kind === 'work')
          const link = e.report_on && e.report_token ? `${origin}/cyber-report/${e.report_token}` : ''
          return (
            <div key={e.id} style={{ border: '1px solid ' + K.line, borderRadius: 10, padding: '12px 14px', opacity: e.status === 'active' ? 1 : 0.6 }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap', cursor: 'pointer' }} onClick={() => setOpen(open === e.id ? '' : e.id)}>
                <span style={{ fontWeight: 600, color: K.ink, fontSize: 14.5 }}>{e.client}</span>
                <span style={{ fontFamily: MONO, fontSize: 11.5, color: K.accent }}>{KIND[e.kind] ?? e.kind}</span>
                <span style={{ fontFamily: MONO, fontSize: 11.5, color: K.muted }}>{e.fee ? money(e.fee, e.currency) + (e.billing === 'monthly' ? ' a month' : ' one-off') : 'no fee set'}</span>
                <span style={{ flex: 1 }} />
                <span style={{ fontFamily: MONO, fontSize: 11.5, color: K.muted }}>{fnd.filter(f => f.status === 'open').length} open findings · {wrk.filter(w => w.status !== 'done').length} open work</span>
                <span style={{ fontFamily: MONO, fontSize: 11.5, color: e.status === 'active' ? K.green : K.faint }}>{e.status}</span>
              </div>
              <div style={{ fontSize: 12.5, color: K.muted, marginTop: 3, overflowWrap: 'anywhere' }}>{e.scope}</div>
              <div style={{ fontFamily: MONO, fontSize: 11.5, color: K.faint, marginTop: 3 }}>{e.signed_at ? 'Signed ' + e.signed_at : 'Not signed'}{e.expires_at ? ' · expires ' + e.expires_at : ''}{e.crm_contact_id ? ' · in CRM' : ''}{e.invoices ? ` · ${e.invoices} invoice(s): ${money(e.invoiced, e.currency)} raised, ${money(e.paid, e.currency)} paid` : ''}</div>
              {open === e.id && (
                <div style={{ marginTop: 12, borderTop: '1px solid ' + K.line, paddingTop: 12 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                    <button disabled={off || !e.fee} title={e.fee ? 'Creates a draft in Finance → Invoices. Nothing is sent.' : 'Set a fee first'} onClick={() => act2({ action: 'eng_invoice', id: e.id }, 'Draft invoice created in Finance → Invoices. Open it there to check and send.')} style={btn(off || !e.fee)}>Create draft invoice</button>
                    <button disabled={off} onClick={() => act2({ action: 'eng_report', id: e.id, on: !e.report_on })} style={btn(off)}>{e.report_on ? 'Turn client report link off' : 'Create client report link'}</button>
                    {e.status === 'active' && <button disabled={off} onClick={() => act2({ action: 'end_engagement', id: e.id })} style={{ ...btn(off), color: K.muted }}>End engagement</button>}
                  </div>
                  <div style={{ border: '1px solid ' + K.line, borderRadius: 8, padding: '10px 12px', marginBottom: 12, background: '#FAFCFF' }}>
                    <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, marginBottom: 6 }}>Client login</div>
                    {e.portal_email ? (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, color: K.muted }}>
                        <span>Signs in as <b style={{ color: K.ink }}>{e.portal_email}</b> at <span style={{ fontFamily: MONO }}>{origin}/login</span></span>
                        <a href={`/cyber-portal?engagement=${e.id}`} target="_blank" rel="noreferrer" style={{ color: K.accent, fontFamily: MONO, fontSize: 12.5 }}>Open as the client sees it</a>
                        <button disabled={off} onClick={async () => { if (!window.confirm('Remove this client\'s login? They will no longer be able to sign in.')) return; await act2({ action: 'eng_portal_revoke', id: e.id }, 'Login removed.'); setCred(null); onChanged?.() }} style={{ ...btn(off), color: K.red, marginLeft: 'auto' }}>Remove login</button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input style={{ ...inp, maxWidth: 260 }} placeholder="Client's email" value={open === e.id ? pe : ''} onChange={x => setPe(x.target.value)} />
                        <button disabled={off || !pe.includes('@')} onClick={async () => { const r = await ownerFetch('/api/platform/cyber', { method: 'POST', body: JSON.stringify({ action: 'eng_portal_invite', id: e.id, email: pe }) }); if (r.ok) { setCred({ id: e.id, email: r.data.email, password: r.data.password }); setPe(''); onChanged?.() } else setMsg(r.data?.error || 'Could not create the login') }} style={btn(off || !pe.includes('@'), true)}>Give portal login</button>
                        <a href={`/cyber-portal?engagement=${e.id}`} target="_blank" rel="noreferrer" style={{ color: K.accent, fontFamily: MONO, fontSize: 12.5, alignSelf: 'center' }}>Preview client portal</a>
                      </div>
                    )}
                    {cred && cred.id === e.id && <div style={{ fontFamily: MONO, fontSize: 12, color: K.ink, background: '#F3F8FE', border: '1px solid ' + K.line, borderRadius: 8, padding: '8px 10px', marginTop: 8, wordBreak: 'break-all' }}>Send the client: sign in at {origin}/login with {cred.email}{cred.password ? ` and password ${cred.password}` : ''}. {cred.password ? 'This password is shown only once; they can change it with Forgot password.' : ''}</div>}
                  </div>
                  {link && <div style={{ fontFamily: MONO, fontSize: 12, color: K.ink, background: '#F3F8FE', border: '1px solid ' + K.line, borderRadius: 8, padding: '8px 10px', marginBottom: 12, wordBreak: 'break-all' }}>Client link (read only, anyone with it can see this report): {link}</div>}

                  <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, marginBottom: 6 }}>Findings and fixes</div>
                  {!fnd.length && <div style={{ fontSize: 12.5, color: K.faint, marginBottom: 6 }}>No findings yet.</div>}
                  {fnd.map(i => (
                    <div key={i.id} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid #EDF2F9', alignItems: 'flex-start' }}>
                      <span style={{ fontFamily: MONO, fontSize: 11.5, color: sevC(i.severity), width: 56, textTransform: 'capitalize' }}>{i.severity}</span>
                      <div style={{ flex: 1, fontSize: 13, color: K.ink }}>{i.title}{i.remediation && <div style={{ fontSize: 12, color: K.muted }}>Fix: {i.remediation}</div>}</div>
                      <button disabled={off} onClick={() => act2({ action: 'eng_item_set', id: i.id, status: NEXT[i.status] })} style={pill(i.status)}>{LAB[i.status] ?? i.status}</button>
                      <button disabled={off} aria-label="Remove" onClick={() => act2({ action: 'eng_item_delete', id: i.id })} style={{ border: 'none', background: 'none', color: K.faint, cursor: 'pointer', fontSize: 15 }}>×</button>
                    </div>
                  ))}
                  <form onSubmit={ev => { ev.preventDefault(); if (!fi.title.trim() || off) return; act2({ action: 'eng_item_add', engagement_id: e.id, kind: 'finding', ...fi }); setFi({ ...fi, title: '', remediation: '' }) }} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8, margin: '8px 0 14px' }}>
                    <input style={inp} placeholder="Finding, e.g. Admin login has no two-step sign-in" value={fi.title} onChange={x => setFi({ ...fi, title: x.target.value })} />
                    <select style={inp} value={fi.severity} onChange={x => setFi({ ...fi, severity: x.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select>
                    <input style={inp} placeholder="How it gets fixed" value={fi.remediation} onChange={x => setFi({ ...fi, remediation: x.target.value })} />
                    <button type="submit" disabled={off} style={btn(off)}>Add finding</button>
                  </form>

                  <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, marginBottom: 6 }}>Work and projects</div>
                  {!wrk.length && <div style={{ fontSize: 12.5, color: K.faint, marginBottom: 6 }}>No work recorded yet.</div>}
                  {wrk.map(i => (
                    <div key={i.id} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid #EDF2F9', alignItems: 'center' }}>
                      <div style={{ flex: 1, fontSize: 13, color: K.ink }}>{i.title}</div>
                      {i.due && i.status !== 'done' && <span style={{ fontFamily: MONO, fontSize: 11.5, color: i.due < new Date().toISOString().slice(0, 10) ? K.red : K.muted }}>due {i.due}</span>}
                      <button disabled={off} onClick={() => act2({ action: 'eng_item_set', id: i.id, status: WNEXT[i.status] })} style={pill(i.status)}>{LAB[i.status] ?? i.status}</button>
                      <button disabled={off} aria-label="Remove" onClick={() => act2({ action: 'eng_item_delete', id: i.id })} style={{ border: 'none', background: 'none', color: K.faint, cursor: 'pointer', fontSize: 15 }}>×</button>
                    </div>
                  ))}
                  <form onSubmit={ev => { ev.preventDefault(); if (!wi.title.trim() || off) return; act2({ action: 'eng_item_add', engagement_id: e.id, kind: 'work', ...wi }); setWi({ title: '', due: '' }) }} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8, marginTop: 8 }}>
                    <input style={inp} placeholder="Work item, e.g. External scan of their website" value={wi.title} onChange={x => setWi({ ...wi, title: x.target.value })} />
                    <input style={{ ...inp, ...dateFix }} type="date" title="Due" value={wi.due} onChange={x => setWi({ ...wi, due: x.target.value })} />
                    <button type="submit" disabled={off} style={btn(off)}>Add work</button>
                  </form>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div style={{ fontFamily: MONO, fontSize: 12.5, color: K.ink, margin: '16px 0 6px' }}>Add a client</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8 }}>
        <select style={inp} defaultValue="" onChange={e => { const sv = CATALOGUE.find(x => x.id === e.target.value); if (sv) setNf({ ...nf, kind: sv.kind, fee: String(sv.fee), billing: sv.billing }) }}><option value="">Service (fills the fee)</option>{CATALOGUE.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <input style={inp} placeholder="Client" value={nf.client} onChange={e => setNf({ ...nf, client: e.target.value })} />
        <input style={inp} placeholder="Scope: domains, IP ranges, systems" value={nf.scope} onChange={e => setNf({ ...nf, scope: e.target.value })} />
        <select style={inp} value={nf.kind} onChange={e => setNf({ ...nf, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input style={inp} type="number" min="0" placeholder="Fee" value={nf.fee} onChange={e => setNf({ ...nf, fee: e.target.value })} />
        <select style={inp} value={nf.billing} onChange={e => setNf({ ...nf, billing: e.target.value })}><option value="one_off">One-off</option><option value="monthly">Monthly</option></select>
        <label style={{ fontSize: 11.5, color: K.muted, display: 'grid', gap: 3, minWidth: 0 }}>Date signed<input style={{ ...inp, ...dateFix }} type="date" value={nf.signed_at} onChange={e => setNf({ ...nf, signed_at: e.target.value })} /></label>
        <label style={{ fontSize: 11.5, color: K.muted, display: 'grid', gap: 3, minWidth: 0 }}>Expires<input style={{ ...inp, ...dateFix }} type="date" value={nf.expires_at} onChange={e => setNf({ ...nf, expires_at: e.target.value })} /></label>
        <button disabled={off || !nf.client.trim() || !nf.scope.trim()} onClick={async () => { const r: any = await act({ action: 'engagement', ...nf }); if (r) setNf({ client: '', scope: '', kind: 'monitoring', fee: '', billing: 'one_off', signed_at: '', expires_at: '' }) }} style={btn(off || !nf.client.trim() || !nf.scope.trim(), true)}>Add client</button>
      </div>
    </div>
  )
}
const btn = (disabled: boolean, primary = false): React.CSSProperties => ({ padding: '8px 14px', borderRadius: 8, border: primary ? 'none' : '1px solid ' + K.line, background: primary ? K.accent : '#fff', color: primary ? '#fff' : K.ink, fontFamily: MONO, fontSize: 12.5, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.55 : 1 })
