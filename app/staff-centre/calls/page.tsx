'use client'
// Staff Centre -> Inbox -> AI Call Line: every call Nova (the Retell voice
// agent) has answered, scoped to this company by business_id (set by the
// webhook from retell_agent_map, see migrations/add-retell-calls-portal.sql).
// List, detail (transcript, recording, extracted fields) and a status the
// team can move from New to Followed up to Closed. Admins connect a Retell
// agent ID or phone number to this company under Connect a number.
// Three tabs: Calls, Departments (the company's own editable list that tags each
// call, see lib/call-departments.ts) and Phone setup (the step-by-step guide for
// desk phones and routing calls by department).
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { C, CrmPage, Body, Stat, Pill, Group, Row, Empty, Modal, btn, input, label } from '@/components/crm/Page'
import PhoneSetup from '@/components/calls/PhoneSetup'

const STATUS: Record<string, { l: string; c: string }> = {
  new: { l: 'New', c: C.red },
  followed_up: { l: 'Followed up', c: C.orange },
  closed: { l: 'Closed', c: C.green },
}
const STATUS_ORDER = ['new', 'followed_up', 'closed'] as const

function when(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
function fmtDuration(s: number | null) {
  if (!s) return '—'
  const m = Math.floor(s / 60), sec = s % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

type DeptForm = { id: string | null; oldName: string; name: string; extension: string; phone: string; handles: string; is_default: boolean; active: boolean }
const blankDept: DeptForm = { id: null, oldName: '', name: '', extension: '', phone: '', handles: '', is_default: false, active: true }

export default function Page() {
  const [view, setView] = useState<'calls' | 'departments' | 'setup'>('calls')
  const [depts, setDepts] = useState<any[]>([])
  const [deptFilter, setDeptFilter] = useState('')
  const [dForm, setDForm] = useState<DeptForm | null>(null)
  const [dNotice, setDNotice] = useState('')
  const [delArm, setDelArm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [businessId, setBusinessId] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [calls, setCalls] = useState<any[]>([])
  const [filter, setFilter] = useState<'new' | 'followed_up' | 'closed' | 'all'>('new')
  const [openCall, setOpenCall] = useState<any | null>(null)
  const [followups, setFollowups] = useState<any[]>([])
  const [mapOpen, setMapOpen] = useState(false)
  const [mappings, setMappings] = useState<any[]>([])
  const [agentIdInput, setAgentIdInput] = useState('')
  const [numberInput, setNumberInput] = useState('')
  const [labelInput, setLabelInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => { init() }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }
    const { data: biz } = await supabase.rpc('current_business_id')
    const bid = (biz as string) || user.id
    setBusinessId(bid)
    const { data: tm } = await supabase.from('team_members').select('role').eq('user_id', bid).eq('email', user.email ?? '').maybeSingle()
    setIsAdmin(bid === user.id || String(tm?.role ?? '').toLowerCase() === 'admin')
    await Promise.all([loadCalls(bid), loadDepts(bid)])
    setLoading(false)
  }

  // Calls and departments refresh themselves, so a new call or a change by The Holy Trinity shows without a reload.
  useEffect(() => {
    if (!businessId) return
    const t = setInterval(() => { loadCalls(businessId); loadDepts(businessId) }, 30000)
    return () => clearInterval(t)
  }, [businessId])

  async function loadDepts(bid: string | null = businessId) {
    if (!bid) return
    const { data } = await supabase.from('call_departments').select('*').eq('business_id', bid).order('sort_order').order('created_at')
    setDepts(data ?? [])
  }

  async function saveDept() {
    if (!businessId || !dForm) return
    const name = dForm.name.trim()
    if (!name) { setDNotice('Give the department a name.'); return }
    const was = dForm.id ? depts.find(d => d.id === dForm.id) : null
    if (was?.is_default && !dForm.is_default) { setDNotice('This is the default for unsure and unanswered calls. Make another department the default instead.'); return }
    setSaving(true); setDNotice('')
    if (dForm.is_default) await supabase.from('call_departments').update({ is_default: false }).eq('business_id', businessId).eq('is_default', true)
    const row = { name, extension: dForm.extension.trim() || null, phone: dForm.phone.trim() || null, handles: dForm.handles.trim() || null, is_default: dForm.is_default, active: dForm.is_default ? true : dForm.active, updated_at: new Date().toISOString() }
    const { error } = dForm.id
      ? await supabase.from('call_departments').update(row).eq('id', dForm.id)
      : await supabase.from('call_departments').insert({ ...row, business_id: businessId, sort_order: depts.length, is_default: dForm.is_default || depts.length === 0 })
    setSaving(false)
    if (error) { setDNotice(/duplicate|unique/i.test(error.message) ? 'There is already a department with that name.' : error.message); return }
    // Renamed: calls already tagged with the old name follow it.
    if (dForm.id && dForm.oldName && dForm.oldName.toLowerCase() !== name.toLowerCase()) {
      await supabase.from('phone_calls').update({ department: name }).eq('business_id', businessId).eq('department', dForm.oldName)
      await loadCalls()
    }
    setDForm(null); setDelArm(false)
    await loadDepts()
  }

  async function removeDept() {
    if (!dForm?.id) return
    const was = depts.find(d => d.id === dForm.id)
    if (was?.is_default) { setDNotice('Make another department the default before removing this one.'); return }
    if (!delArm) { setDelArm(true); return }
    await supabase.from('call_departments').delete().eq('id', dForm.id)
    setDForm(null); setDelArm(false)
    await loadDepts()
  }

  async function setCallDept(callId: string, department: string) {
    const v = department || null
    setCalls(cs => cs.map(c => (c.call_id === callId ? { ...c, department: v } : c)))
    setOpenCall((o: any) => (o && o.call_id === callId ? { ...o, department: v } : o))
    await supabase.from('phone_calls').update({ department: v }).eq('call_id', callId)
  }

  async function loadCalls(bid: string | null = businessId) {
    if (!bid) return
    const { data } = await supabase.from('phone_calls').select('*').eq('business_id', bid).order('created_at', { ascending: false }).limit(300)
    setCalls(data ?? [])
  }

  async function openDetail(c: any) {
    setOpenCall(c)
    setFollowups([])
    const { data } = await supabase.from('call_followups').select('*').eq('call_id', c.call_id).order('created_at', { ascending: false })
    setFollowups(data ?? [])
  }

  async function setStatus(callId: string, status: string) {
    setCalls(cs => cs.map(c => (c.call_id === callId ? { ...c, status } : c)))
    setOpenCall((o: any) => (o && o.call_id === callId ? { ...o, status } : o))
    await supabase.from('phone_calls').update({ status }).eq('call_id', callId)
  }

  async function loadMappings() {
    if (!businessId) return
    const { data } = await supabase.from('retell_agent_map').select('*').eq('business_id', businessId).order('created_at', { ascending: false })
    setMappings(data ?? [])
  }
  async function openMap() { setNotice(''); await loadMappings(); setMapOpen(true) }
  async function addMapping() {
    if (!businessId) return
    if (!agentIdInput.trim() && !numberInput.trim()) { setNotice('Enter a Retell agent ID or a phone number.'); return }
    setSaving(true)
    const { error } = await supabase.from('retell_agent_map').insert({
      business_id: businessId, agent_id: agentIdInput.trim() || null, to_number: numberInput.trim() || null, label: labelInput.trim() || null,
    })
    setSaving(false)
    if (error) { setNotice(error.message); return }
    setAgentIdInput(''); setNumberInput(''); setLabelInput(''); setNotice('')
    await loadMappings()
  }
  async function removeMapping(id: string) {
    await supabase.from('retell_agent_map').delete().eq('id', id)
    await loadMappings()
  }

  if (loading) return <CrmPage><div style={{ padding: 60, color: C.faint }}>Loading…</div></CrmPage>

  const byStatus = filter === 'all' ? calls : calls.filter(c => (c.status || 'new') === filter)
  const shown = deptFilter ? byStatus.filter(c => String(c.department || '').toLowerCase() === deptFilter.toLowerCase()) : byStatus
  const callsFor = (name: string) => calls.filter(c => String(c.department || '').toLowerCase() === name.toLowerCase()).length
  const counts = {
    new: calls.filter(c => (c.status || 'new') === 'new').length,
    followed_up: calls.filter(c => c.status === 'followed_up').length,
    closed: calls.filter(c => c.status === 'closed').length,
  }

  return (
    <CrmPage>
      <Body>
        <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
          {([['calls', 'Calls'], ['departments', 'Departments'], ['setup', 'Phone setup']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setView(k)} style={btn(view === k ? 'gold' : 'ghost', true)}>{l}</button>
          ))}
        </div>

        {view === 'setup' && <PhoneSetup depts={depts} onOpenDepartments={() => setView('departments')} />}

        {view === 'departments' && (
          <div>
            <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.6, marginBottom: 16, maxWidth: 780 }}>
              Your departments. Nova names the department each call is for, and the call is tagged with it on the Calls tab. Add, rename or remove them whenever you like, or ask your AI assistant to do it by chat or by voice. This list does not change the phones or Retell: set the same extensions in your phone system and Retell (see Phone setup).
            </div>
            <div style={{ marginBottom: 14 }}><button onClick={() => { setDNotice(''); setDelArm(false); setDForm({ ...blankDept }) }} style={btn('gold', true)}>Add a department</button></div>
            {depts.length === 0 ? <Empty>No departments yet. Add the first one, for example Reception.</Empty> : (
              <Group title="Departments" color={C.gold} count={depts.length} cols={[
                { k: 'n', l: 'Department', w: 'minmax(150px,1fr)' },
                { k: 'e', l: 'Extension', w: 100 },
                { k: 'p', l: 'Number or SIP', w: 'minmax(110px,0.8fr)' },
                { k: 'h', l: 'Handles', w: 'minmax(200px,1.8fr)' },
                { k: 'c', l: 'Calls', w: 64 },
                { k: 's', l: 'Status', w: 110 },
              ]}>
                {depts.map(d => (
                  <Row key={d.id} onClick={() => { setDNotice(''); setDelArm(false); setDForm({ id: d.id, oldName: d.name, name: d.name, extension: d.extension || '', phone: d.phone || '', handles: d.handles || '', is_default: !!d.is_default, active: d.active !== false }) }} cells={[
                    <span key="n" style={{ fontWeight: 500 }}>{d.name}</span>,
                    <span key="e" style={{ fontSize: 13, color: d.extension ? undefined : C.red }}>{d.extension || 'not set'}</span>,
                    <span key="p" style={{ fontSize: 13 }}>{d.phone || '—'}</span>,
                    <span key="h" style={{ fontSize: 13, color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }} title={d.handles || ''}>{d.handles || '—'}</span>,
                    <span key="c" style={{ fontSize: 13 }}>{callsFor(d.name)}</span>,
                    <Pill key="s" color={d.is_default ? C.gold : d.active === false ? C.grey : C.green} width={100}>{d.is_default ? 'Default' : d.active === false ? 'Off' : 'Active'}</Pill>,
                  ]} />
                ))}
              </Group>
            )}
          </div>
        )}

        {view === 'calls' && (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 20 }}>
          <Stat label="New" value={counts.new} highlight={counts.new > 0} />
          <Stat label="Followed up" value={counts.followed_up} />
          <Stat label="Closed" value={counts.closed} />
          <Stat label="Total calls" value={calls.length} />
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={() => setFilter('new')} style={btn(filter === 'new' ? 'gold' : 'ghost', true)}>New</button>
          <button onClick={() => setFilter('followed_up')} style={btn(filter === 'followed_up' ? 'gold' : 'ghost', true)}>Followed up</button>
          <button onClick={() => setFilter('closed')} style={btn(filter === 'closed' ? 'gold' : 'ghost', true)}>Closed</button>
          <button onClick={() => setFilter('all')} style={btn(filter === 'all' ? 'gold' : 'ghost', true)}>All</button>
          {depts.length > 0 && (
            <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} style={{ ...input, width: 'auto', padding: '6px 10px', fontSize: 13 }} aria-label="Filter by department">
              <option value="">All departments</option>
              {depts.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
            </select>
          )}
          <div style={{ flex: 1 }} />
          {isAdmin && <button onClick={openMap} style={btn('ghost', true)}>Connect a number</button>}
          <button onClick={() => loadCalls()} style={btn('ghost', true)}>Refresh</button>
        </div>

        {shown.length === 0 ? (
          <Empty>
            {calls.length === 0
              ? 'No calls yet. Once Nova is connected to this company (Connect a number, admins), its calls will appear here.'
              : 'Nothing with this status.'}
          </Empty>
        ) : (
          <Group title="Calls" color={C.gold} count={shown.length} cols={[
            { k: 'w', l: 'Time', w: 128 },
            { k: 'c', l: 'Caller', w: 'minmax(160px,1fr)' },
            { k: 'r', l: 'Reason', w: 'minmax(170px,1.4fr)' },
            { k: 't', l: 'Type', w: 110 },
            { k: 'p', l: 'Department', w: 165 },
            { k: 'd', l: 'Duration', w: 86 },
            { k: 's', l: 'Status', w: 130 },
          ]}>
            {shown.map(c => {
              const s = STATUS[c.status as string] ?? STATUS.new
              return (
                <Row key={c.call_id} onClick={() => openDetail(c)} cells={[
                  <span key="w" style={{ fontSize: 13, color: C.muted }}>{when(c.created_at)}</span>,
                  <div key="c" style={{ minWidth: 0, textAlign: 'left', width: '100%' }}>
                    <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.caller_name || c.callback_number || c.from_number || 'Unknown caller'}</div>
                    {c.caller_name && (c.callback_number || c.from_number) && <div style={{ fontSize: 12, color: C.faint }}>{c.callback_number || c.from_number}</div>}
                  </div>,
                  <span key="r" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }} title={c.summary || ''}>{c.reason || c.summary || '—'}</span>,
                  <span key="t" style={{ fontSize: 13 }}>{c.caller_type || '—'}</span>,
                  <span key="p" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{c.department || '—'}</span>,
                  <span key="d" style={{ fontSize: 13 }}>{fmtDuration(c.duration_seconds)}</span>,
                  <span key="s" onClick={e => e.stopPropagation()}><Pill color={s.c} width={120}>{s.l}</Pill></span>,
                ]} />
              )
            })}
          </Group>
        )}
        </>)}
      </Body>

      {openCall && (
        <Modal title={openCall.caller_name || openCall.callback_number || openCall.from_number || 'Call'} onClose={() => setOpenCall(null)} width={700}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            {STATUS_ORDER.map(k => (
              <button key={k} onClick={() => setStatus(openCall.call_id, k)} style={btn((openCall.status || 'new') === k ? 'gold' : 'ghost', true)}>{STATUS[k].l}</button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 18 }}>
            <Stat label="Called" value={when(openCall.created_at)} />
            <Stat label="Duration" value={fmtDuration(openCall.duration_seconds)} />
            <Stat label="Direction" value={openCall.direction || '—'} />
            <Stat label="Sentiment" value={openCall.sentiment || '—'} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 18 }}>
            <div><div style={label}>Caller name</div><div style={{ fontSize: 14 }}>{openCall.caller_name || '—'}</div></div>
            <div><div style={label}>Callback number</div><div style={{ fontSize: 14 }}>{openCall.callback_number || openCall.from_number || '—'}</div></div>
            <div><div style={label}>Caller type</div><div style={{ fontSize: 14 }}>{openCall.caller_type || '—'}</div></div>
            <div><div style={label}>Reason for calling</div><div style={{ fontSize: 14 }}>{openCall.reason || '—'}</div></div>
            <div>
              <div style={label}>Department</div>
              {depts.length > 0 ? (
                <select value={openCall.department || ''} onChange={e => setCallDept(openCall.call_id, e.target.value)} style={{ ...input, padding: '6px 10px', fontSize: 14 }}>
                  <option value="">Not set</option>
                  {openCall.department && !depts.some(d => d.name.toLowerCase() === String(openCall.department).toLowerCase()) && <option value={openCall.department}>{openCall.department}</option>}
                  {depts.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                </select>
              ) : <div style={{ fontSize: 14 }}>{openCall.department || '—'}</div>}
            </div>
          </div>

          {openCall.summary && (
            <div style={{ marginBottom: 18 }}>
              <div style={label}>Summary</div>
              <div style={{ fontSize: 13.5, background: C.cream, border: '1px solid ' + C.creamLine, borderRadius: 6, padding: '10px 12px', lineHeight: 1.5 }}>{openCall.summary}</div>
            </div>
          )}

          <div style={{ marginBottom: 18 }}>
            <div style={label}>Recording</div>
            {openCall.recording_url ? <audio controls src={openCall.recording_url} style={{ width: '100%' }} /> : <div style={{ fontSize: 13.5, color: C.faint }}>No recording for this call.</div>}
          </div>

          <div style={{ marginBottom: followups.length ? 18 : 0 }}>
            <div style={label}>Transcript</div>
            {openCall.transcript ? (
              <div style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', background: '#FAFBFC', border: '1px solid ' + C.row, borderRadius: 6, padding: '12px 14px', maxHeight: 320, overflowY: 'auto' }}>{openCall.transcript}</div>
            ) : <div style={{ fontSize: 13.5, color: C.faint }}>No transcript for this call.</div>}
          </div>

          {openCall.disconnection_reason && (
            <div style={{ fontSize: 12.5, color: C.faint, marginBottom: followups.length ? 18 : 0 }}>Ended: {openCall.disconnection_reason.replace(/_/g, ' ')}</div>
          )}

          {followups.length > 0 && (
            <div>
              <div style={label}>Follow-ups</div>
              {followups.map(f => (
                <div key={f.id} style={{ fontSize: 13, border: '1px solid ' + C.row, borderRadius: 6, padding: '8px 10px', marginBottom: 6 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 3 }}>
                    <Pill color={f.kind === 'message' ? C.blue : f.kind === 'task' ? C.purple : C.grey} width={80}>{f.kind}</Pill>
                    <span style={{ color: C.faint, fontSize: 12 }}>{f.status} · {f.created_by || 'The Holy Trinity'} · {when(f.created_at)}</span>
                  </div>
                  <div>{f.body}</div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {dForm && (
        <Modal title={dForm.id ? 'Edit department' : 'Add a department'} onClose={() => { setDForm(null); setDelArm(false) }} width={520}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><div style={label}>Name</div><input style={input} value={dForm.name} onChange={e => setDForm({ ...dForm, name: e.target.value })} placeholder="e.g. Property Management" /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><div style={label}>Extension</div><input style={input} value={dForm.extension} onChange={e => setDForm({ ...dForm, extension: e.target.value })} placeholder="e.g. 102" /></div>
              <div><div style={label}>Number or SIP address (optional)</div><input style={input} value={dForm.phone} onChange={e => setDForm({ ...dForm, phone: e.target.value })} placeholder="+18765550123" /></div>
            </div>
            <div><div style={label}>What it handles</div><textarea style={{ ...input, minHeight: 74, resize: 'vertical' }} value={dForm.handles} onChange={e => setDForm({ ...dForm, handles: e.target.value })} placeholder="In plain words, so Nova knows which calls to send here" /></div>
            <label style={{ fontSize: 13.5, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={dForm.is_default} onChange={e => setDForm({ ...dForm, is_default: e.target.checked })} />Default: where unsure and unanswered calls go</label>
            {!dForm.is_default && <label style={{ fontSize: 13.5, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={dForm.active} onChange={e => setDForm({ ...dForm, active: e.target.checked })} />Active (off hides it from Nova's list)</label>}
            {dNotice && <div style={{ fontSize: 12.5, color: C.red }}>{dNotice}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={saveDept} disabled={saving} style={{ ...btn('gold'), opacity: saving ? 0.6 : 1 }}>{saving ? 'Saving…' : 'Save'}</button>
              {dForm.id && <button onClick={removeDept} style={btn('danger')}>{delArm ? 'Click again to remove' : 'Remove'}</button>}
            </div>
          </div>
        </Modal>
      )}

      {mapOpen && isAdmin && (
        <Modal title="Connect a number" onClose={() => setMapOpen(false)} width={520}>
          <div style={{ fontSize: 13, color: C.muted, marginBottom: 16, lineHeight: 1.5 }}>
            Link a Retell agent ID or a phone number Nova answers on to this company, so its calls land here and not with another company. Sangsters/NOVOURQ's own Nova line should be connected the same way, to its own company only.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            <div><div style={label}>Retell agent ID</div><input style={input} value={agentIdInput} onChange={e => setAgentIdInput(e.target.value)} placeholder="e.g. oBeDLoLOeuAbiuaMFXRtDOLriTJ5tSxD" /></div>
            <div><div style={label}>Or the phone number Nova answers on</div><input style={input} value={numberInput} onChange={e => setNumberInput(e.target.value)} placeholder="+447700900123" /></div>
            <div><div style={label}>Label (optional)</div><input style={input} value={labelInput} onChange={e => setLabelInput(e.target.value)} placeholder="e.g. Main line" /></div>
            {notice && <div style={{ fontSize: 12.5, color: C.red }}>{notice}</div>}
            <button onClick={addMapping} disabled={saving} style={{ ...btn('gold'), opacity: saving ? 0.6 : 1, alignSelf: 'flex-start' }}>{saving ? 'Saving…' : 'Connect'}</button>
          </div>
          {mappings.length > 0 && (
            <div style={{ borderTop: '1px solid ' + C.row, paddingTop: 12 }}>
              {mappings.map(m => (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', fontSize: 13 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500 }}>{m.label || 'Nova'}</div>
                    <div style={{ color: C.faint, fontSize: 12 }}>{[m.agent_id, m.to_number].filter(Boolean).join(' · ') || '—'}</div>
                  </div>
                  <button onClick={() => removeMapping(m.id)} style={btn('danger', true)}>Remove</button>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </CrmPage>
  )
}
