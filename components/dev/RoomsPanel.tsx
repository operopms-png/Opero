'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { cur } from '@/lib/company-currency'
import VirtualStaging from '@/components/VirtualStaging'

// Real Estate Intelligence -> Developments -> Projects -> Rooms.
// The rooms of a project (dev_rooms), each with its own spend and its own construction diagrams.
// Spend per room is NOT a second copy: it is the project's own expenses (dev_expenses) tagged with a room_id, so it
// counts once in the project's Spent, the Checklist step it belongs to, the Dashboard and the KPI numbers.
// Diagrams are the project's Documents (dev_documents) tagged with a room_id, so they also show in Documents.

const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 500, color: '#344054', marginBottom: 4 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }
const card: React.CSSProperties = { background: '#fff', borderRadius: 14, border: '1px solid #E4E7EC', boxShadow: '0 1px 3px rgba(16,24,40,.06)' }
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2F6DB5' }
const btn = (bg: string, color = '#fff', border = 'none'): React.CSSProperties => ({ fontSize: 12, fontWeight: 600, color, background: bg, border, borderRadius: 6, padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit' })
const money = (n: number) => `${cur()}${Math.round(n).toLocaleString()}`
const num = (v: any) => parseFloat(v) || 0
const KINDS = ['Bedroom', 'Bathroom', 'Kitchen', 'Living room', 'Dining room', 'Hallway', 'Garage', 'Other']
const FLOORS = ['Downstairs', 'Upstairs', 'Extension', 'Outside', 'Other']
const isImg = (u: string) => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u || '')

export default function RoomsPanel({ projects, projectId, setProjectId, rooms, expenses, documents, milestones, budgetItems, accountId, reload }: {
  projects: any[]; projectId: string; setProjectId: (id: string) => void
  rooms: any[]; expenses: any[]; documents: any[]; milestones: any[]; budgetItems?: any[]
  accountId?: string; reload: () => Promise<void> | void
}) {
  const [showAdd, setShowAdd] = useState(false)
  const [nr, setNr] = useState<any>({ kind: 'Bedroom', floor: 'Downstairs' })
  const [editId, setEditId] = useState<string | null>(null)
  const [ed, setEd] = useState<any>({})
  const [expFor, setExpFor] = useState<string | null>(null)
  const [exp, setExp] = useState<any>({})
  const [allFor, setAllFor] = useState<string | null>(null)
  const [dgFor, setDgFor] = useState<string | null>(null)
  const [stageFor, setStageFor] = useState<string | null>(null)
  const [dgName, setDgName] = useState('')
  const [busy, setBusy] = useState('')
  const [showUntagged, setShowUntagged] = useState(false)
  const [delId, setDelId] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const project = projects.find(p => p.id === projectId)
  const pRooms = rooms.filter(r => r.project_id === projectId).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const pExp = expenses.filter(e => e.project_id === projectId)
  const tagged = pExp.filter(e => e.room_id)
  const untagged = pExp.filter(e => !e.room_id)
  const steps = milestones.filter(m => m.project_id === projectId && m.phase)
    .sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9))
  const pDocs = documents.filter(d => d.project_id === projectId && d.room_id)
  const roomSpent = (id: string) => tagged.filter(e => e.room_id === id).reduce((s, e) => s + num(e.amount), 0)
  const totalRoomSpent = tagged.reduce((s, e) => s + num(e.amount), 0)
  const totalRoomBudget = pRooms.reduce((s, r) => s + num(r.budget), 0)
  const bedrooms = pRooms.filter(r => r.kind === 'Bedroom').length

  async function run(p: PromiseLike<{ error: any }>) {
    const { error } = await p
    if (error) { setErr(error.message); return false }
    setErr(''); await reload(); return true
  }

  const addRoom = async () => {
    if (!accountId || !projectId || !nr.name?.trim()) return
    const last = Math.max(0, ...pRooms.map(r => r.sort_order ?? 0))
    const ok = await run(supabase.from('dev_rooms').insert({
      user_id: accountId, project_id: projectId, name: nr.name.trim(), kind: nr.kind || 'Bedroom', floor: nr.floor || null,
      budget: nr.budget ? num(nr.budget) : null, notes: nr.notes || null, sort_order: last + 1,
    }))
    if (ok) { setNr({ kind: 'Bedroom', floor: 'Downstairs' }); setShowAdd(false) }
  }
  const saveRoom = async (id: string) => {
    if (!ed.name?.trim()) return
    const ok = await run(supabase.from('dev_rooms').update({
      name: ed.name.trim(), kind: ed.kind, floor: ed.floor || null, budget: ed.budget === '' || ed.budget == null ? null : num(ed.budget), notes: ed.notes || null,
    }).eq('id', id))
    if (ok) setEditId(null)
  }
  const delRoom = async (id: string) => { if (await run(supabase.from('dev_rooms').delete().eq('id', id))) setDelId(null) }

  const addExpense = async (room: any) => {
    if (!accountId || !exp.amount) return
    const step = steps.find(s => s.id === exp.milestone_id)
    const ok = await run(supabase.from('dev_expenses').insert({
      user_id: accountId, project_id: projectId, room_id: room.id,
      milestone_id: step?.id ?? null, phase: step?.phase ?? null, budget_item_id: exp.budget_item_id || null,
      description: (exp.description || `${room.name} work`).trim(), amount: num(exp.amount),
      spent_on: exp.spent_on || new Date().toISOString().slice(0, 10), from_savings: exp.from_savings !== false,
    }))
    if (ok) { setExpFor(null); setExp({}) }
  }
  const tagExpense = (id: string, roomId: string) => run(supabase.from('dev_expenses').update({ room_id: roomId || null }).eq('id', id))

  const uploadDiagram = async (room: any, file: File) => {
    if (!accountId) return
    setBusy(room.id); setErr('')
    const ext = file.name.split('.').pop()
    const path = `dev-rooms/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const { error } = await supabase.storage.from('pm-files').upload(path, file)
    if (error) { setErr(error.message); setBusy(''); return }
    const { data } = supabase.storage.from('pm-files').getPublicUrl(path)
    const label = (dgName.trim() || file.name.replace(/\.[^.]+$/, ''))
    await run(supabase.from('dev_documents').insert({
      user_id: accountId, project_id: projectId, room_id: room.id, name: `${room.name}: ${label}`, type: 'other', url: data.publicUrl,
    }))
    setDgName(''); setDgFor(null); setBusy('')
  }
  const delDiagram = (id: string) => run(supabase.from('dev_documents').delete().eq('id', id))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header + project selector */}
      <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
        <div style={{ background: 'linear-gradient(135deg,#EAF3FC,#DCEBFA)', padding: '16px 20px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid #CFE1F5' }}>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <div style={eyebrow}>Rooms</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: '#101828', marginTop: 2 }}>{project ? project.name : 'Choose a project'}</div>
            <div style={{ fontSize: 12.5, color: '#475467', marginTop: 2 }}>Each room has its own spending and its own construction diagrams. Spending here is the project&apos;s own expenses, so nothing is counted twice.</div>
          </div>
          <select value={projectId || ''} onChange={e => setProjectId(e.target.value || 'all')} style={{ ...inp, width: 'auto', minWidth: 220, cursor: 'pointer', fontWeight: 600 }}>
            <option value="">Choose a project…</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>

        {project && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
            {[
              { l: 'Rooms', v: String(pRooms.length), s: bedrooms ? `${bedrooms} bedroom${bedrooms === 1 ? '' : 's'}` : 'none yet' },
              { l: 'Spent on rooms', v: money(totalRoomSpent), s: totalRoomBudget ? `of ${money(totalRoomBudget)} room budgets` : 'no room budgets set' },
              { l: 'Not on a room', v: money(untagged.reduce((s, e) => s + num(e.amount), 0)), s: `${untagged.length} expense${untagged.length === 1 ? '' : 's'}` },
              { l: 'Diagrams', v: String(pDocs.length), s: 'kept with their rooms' },
            ].map((k, i) => (
              <div key={k.l} style={{ padding: '14px 20px', borderLeft: i ? '1px solid #EAECF0' : 'none' }}>
                <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: '#667085' }}>{k.l}</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#101828', marginTop: 2 }}>{k.v}</div>
                <div style={{ fontSize: 12, color: '#667085' }}>{k.s}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {err && <div style={{ background: '#FEF3F2', border: '1px solid #FECDCA', color: '#B42318', borderRadius: 8, padding: '8px 12px', fontSize: 13 }}>{err}</div>}

      {!project && <div style={{ ...card, padding: 28, textAlign: 'center', color: '#667085', fontSize: 14 }}>Pick a project above to see its rooms.</div>}

      {project && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 13, color: '#667085' }}>{pRooms.length ? `${pRooms.length} room${pRooms.length === 1 ? '' : 's'} in ${project.name}` : `No rooms in ${project.name} yet`}</div>
            <button onClick={() => setShowAdd(!showAdd)} style={btn('#2F6DB5')}>{showAdd ? 'Close' : '+ Add room'}</button>
          </div>

          {showAdd && (
            <div style={{ ...card, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, alignItems: 'end' }}>
              <div><label style={lbl}>Room name *</label><input style={inp} value={nr.name ?? ''} onChange={e => setNr({ ...nr, name: e.target.value })} placeholder="e.g. Guest bedroom" /></div>
              <div><label style={lbl}>Type</label><select style={inp} value={nr.kind} onChange={e => setNr({ ...nr, kind: e.target.value })}>{KINDS.map(k => <option key={k}>{k}</option>)}</select></div>
              <div><label style={lbl}>Floor</label><select style={inp} value={nr.floor} onChange={e => setNr({ ...nr, floor: e.target.value })}>{FLOORS.map(k => <option key={k}>{k}</option>)}</select></div>
              <div><label style={lbl}>Budget for this room ({cur()})</label><input style={inp} inputMode="decimal" value={nr.budget ?? ''} onChange={e => setNr({ ...nr, budget: e.target.value })} placeholder="optional" /></div>
              <button onClick={addRoom} disabled={!nr.name?.trim()} style={{ ...btn('#2F6DB5'), padding: '9px 14px', opacity: nr.name?.trim() ? 1 : .5 }}>Save room</button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', gap: 16 }}>
            {pRooms.map(r => {
              const spent = roomSpent(r.id)
              const bud = num(r.budget)
              const pct = bud > 0 ? Math.min(100, Math.round(spent / bud * 100)) : 0
              const over = bud > 0 && spent > bud
              const rExp = tagged.filter(e => e.room_id === r.id)
              const shown = allFor === r.id ? rExp : rExp.slice(0, 3)
              const rDocs = pDocs.filter(d => d.room_id === r.id)
              return (
                <div key={r.id} style={{ ...card, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ padding: '14px 16px', borderBottom: '1px solid #EAECF0', display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                    {editId === r.id ? (
                      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <input style={{ ...inp, gridColumn: '1 / -1' }} value={ed.name ?? ''} onChange={e => setEd({ ...ed, name: e.target.value })} />
                        <select style={inp} value={ed.kind} onChange={e => setEd({ ...ed, kind: e.target.value })}>{KINDS.map(k => <option key={k}>{k}</option>)}</select>
                        <select style={inp} value={ed.floor ?? ''} onChange={e => setEd({ ...ed, floor: e.target.value })}>{FLOORS.map(k => <option key={k}>{k}</option>)}</select>
                        <input style={inp} inputMode="decimal" placeholder={`Budget (${cur()})`} value={ed.budget ?? ''} onChange={e => setEd({ ...ed, budget: e.target.value })} />
                        <input style={inp} placeholder="Notes" value={ed.notes ?? ''} onChange={e => setEd({ ...ed, notes: e.target.value })} />
                        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                          <button onClick={() => saveRoom(r.id)} style={btn('#2F6DB5')}>Save</button>
                          <button onClick={() => setEditId(null)} style={btn('#fff', '#344054', '1px solid #D0D5DD')}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 16, fontWeight: 700, color: '#101828' }}>{r.name}</div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#EAF3FC', color: '#2F6DB5' }}>{r.kind}</span>
                            {r.floor && <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: '#F2F4F7', color: '#475467' }}>{r.floor}</span>}
                          </div>
                          {r.notes && <div style={{ fontSize: 12.5, color: '#667085', marginTop: 6 }}>{r.notes}</div>}
                        </div>
                        <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
                          <button onClick={() => { setEditId(r.id); setEd({ name: r.name, kind: r.kind, floor: r.floor ?? '', budget: r.budget ?? '', notes: r.notes ?? '' }) }} style={{ fontSize: 12, color: '#2F6DB5', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>Edit</button>
                          {delId === r.id
                            ? <><button onClick={() => delRoom(r.id)} style={{ fontSize: 12, color: '#B42318', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Confirm</button><button onClick={() => setDelId(null)} style={{ fontSize: 12, color: '#667085', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>Keep</button></>
                            : <button onClick={() => setDelId(r.id)} style={{ fontSize: 12, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>Delete</button>}
                        </div>
                      </>
                    )}
                  </div>
                  {delId === r.id && <div style={{ padding: '8px 16px', background: '#FFFAEB', fontSize: 12, color: '#B54708' }}>Deleting the room keeps its expenses and diagrams in the project. They just stop belonging to a room.</div>}

                  {/* Spend */}
                  <div style={{ padding: '14px 16px', borderBottom: '1px solid #EAECF0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                      <div style={eyebrow}>Spend</div>
                      <button onClick={() => { setExpFor(expFor === r.id ? null : r.id); setExp({}) }} style={btn('#EAF3FC', '#2F6DB5', '1px solid #CFE1F5')}>{expFor === r.id ? 'Close' : '+ Add expense'}</button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
                      <span style={{ fontSize: 24, fontWeight: 700, color: over ? '#B42318' : '#101828' }}>{money(spent)}</span>
                      <span style={{ fontSize: 12.5, color: '#667085' }}>{bud > 0 ? `of ${money(bud)} budget${over ? ' (over)' : ''}` : 'no budget set, press Edit to add one'}</span>
                    </div>
                    {bud > 0 && <div style={{ height: 6, background: '#EAECF0', borderRadius: 4, marginTop: 8, overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: over ? '#F04438' : '#2F6DB5' }} /></div>}

                    {expFor === r.id && (
                      <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: '#F9FAFB', border: '1px solid #EAECF0', borderRadius: 10, padding: 12 }}>
                        <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>What was it for?</label><input style={inp} value={exp.description ?? ''} onChange={e => setExp({ ...exp, description: e.target.value })} placeholder="e.g. Blocks, tiles, labour" /></div>
                        <div><label style={lbl}>Amount ({cur()}) *</label><input style={inp} inputMode="decimal" value={exp.amount ?? ''} onChange={e => setExp({ ...exp, amount: e.target.value })} /></div>
                        <div><label style={lbl}>Date</label><input type="date" style={inp} value={exp.spent_on ?? ''} onChange={e => setExp({ ...exp, spent_on: e.target.value })} /></div>
                        {steps.length > 0 && (
                          <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Checklist step (optional, keeps the phases in step)</label>
                            <select style={inp} value={exp.milestone_id ?? ''} onChange={e => setExp({ ...exp, milestone_id: e.target.value })}>
                              <option value="">Not tied to a step</option>
                              {steps.map(s => <option key={s.id} value={s.id}>{s.step_no ? `${s.step_no} ` : ''}{s.name}</option>)}
                            </select>
                          </div>
                        )}
                        {(budgetItems || []).some(b => b.project_id === projectId) && (
                          <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Pays budget line (optional)</label>
                            <select style={inp} value={exp.budget_item_id ?? ''} onChange={e => setExp({ ...exp, budget_item_id: e.target.value })}>
                              <option value="">Not on a budget line</option>
                              {(budgetItems || []).filter(b => b.project_id === projectId).map(b => <option key={b.id} value={b.id}>{b.name.length > 60 ? b.name.slice(0, 60) + '…' : b.name}</option>)}
                            </select>
                          </div>
                        )}
                        <label style={{ gridColumn: '1 / -1', fontSize: 12.5, color: '#344054', display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input type="checkbox" checked={exp.from_savings !== false} onChange={e => setExp({ ...exp, from_savings: e.target.checked })} /> Paid from the project savings
                        </label>
                        <div style={{ gridColumn: '1 / -1' }}><button onClick={() => addExpense(r)} disabled={!exp.amount} style={{ ...btn('#2F6DB5'), opacity: exp.amount ? 1 : .5 }}>Save expense</button></div>
                      </div>
                    )}

                    {rExp.length > 0 && (
                      <div style={{ marginTop: 10 }}>
                        {shown.map(e => (
                          <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, padding: '5px 0', borderTop: '1px solid #F2F4F7' }}>
                            <span style={{ color: '#344054', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.description}</span>
                            <span style={{ color: '#667085', whiteSpace: 'nowrap' }}>{e.spent_on ? new Date(e.spent_on).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''} · <b style={{ color: '#101828' }}>{money(num(e.amount))}</b></span>
                          </div>
                        ))}
                        {rExp.length > 3 && <button onClick={() => setAllFor(allFor === r.id ? null : r.id)} style={{ fontSize: 12, color: '#2F6DB5', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0 0', fontFamily: 'inherit' }}>{allFor === r.id ? 'Show fewer' : `Show all ${rExp.length}`}</button>}
                      </div>
                    )}
                  </div>

                  {/* Virtual Staging: how this room could be furnished */}
                  <div style={{ padding: '0 16px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                      <div style={eyebrow}>Virtual Staging</div>
                      <button onClick={() => setStageFor(stageFor === r.id ? null : r.id)} style={btn('#EAF3FC', '#2F6DB5', '1px solid #CFE1F5')}>{stageFor === r.id ? 'Close' : 'Furnish this room'}</button>
                    </div>
                    {stageFor === r.id && <VirtualStaging refType="dev_room" refId={r.id} refLabel={`${project?.name ?? ''} · ${r.name}`.trim()} photos={rDocs.filter(d => isImg(d.url)).map(d => d.url)} defaultRoom={['Bedroom', 'Kitchen', 'Living room', 'Dining room', 'Bathroom'].includes(r.kind) ? r.kind : 'Living room'} />}
                  </div>

                  {/* Diagrams */}
                  <div style={{ padding: '14px 16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                      <div style={eyebrow}>Construction diagrams</div>
                      <button onClick={() => { setDgFor(dgFor === r.id ? null : r.id); setDgName('') }} style={btn('#EAF3FC', '#2F6DB5', '1px solid #CFE1F5')}>{dgFor === r.id ? 'Close' : '+ Add diagram'}</button>
                    </div>
                    {dgFor === r.id && (
                      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8, background: '#F9FAFB', border: '1px solid #EAECF0', borderRadius: 10, padding: 12 }}>
                        <div><label style={lbl}>Name (optional)</label><input style={inp} value={dgName} onChange={e => setDgName(e.target.value)} placeholder="e.g. Electrical layout, Floor plan" /></div>
                        <label style={{ padding: '10px 12px', borderRadius: 8, border: '2px dashed #D0D5DD', fontSize: 13, color: '#667085', cursor: 'pointer', background: '#fff', textAlign: 'center' }}>
                          {busy === r.id ? 'Uploading…' : 'Choose a file to upload (PDF, JPG, PNG)'}
                          <input type="file" accept=".pdf,.jpg,.jpeg,.png" style={{ display: 'none' }} disabled={busy === r.id}
                            onChange={e => { const f = e.target.files?.[0]; if (f) uploadDiagram(r, f); e.target.value = '' }} />
                        </label>
                      </div>
                    )}
                    {rDocs.length === 0 && dgFor !== r.id && <div style={{ fontSize: 12.5, color: '#98A2B3', marginTop: 8 }}>No diagrams for this room yet.</div>}
                    {rDocs.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(130px,1fr))', gap: 10, marginTop: 10 }}>
                        {rDocs.map(d => (
                          <div key={d.id} style={{ border: '1px solid #EAECF0', borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
                            <a href={d.url} target="_blank" rel="noreferrer" style={{ display: 'block', height: 84, background: '#F2F4F7', textDecoration: 'none' }}>
                              {isImg(d.url)
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={d.url} alt={d.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2F6DB5', fontWeight: 700, fontSize: 13, letterSpacing: '.06em' }}>PDF</div>}
                            </a>
                            <div style={{ padding: '6px 8px' }}>
                              <div style={{ fontSize: 11.5, color: '#344054', lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{d.name.replace(`${r.name}: `, '')}</div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                                <a href={d.url} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: '#2F6DB5', textDecoration: 'none', fontWeight: 600 }}>View</a>
                                <button onClick={() => { if (confirm('Delete this diagram?')) delDiagram(d.id) }} style={{ fontSize: 11.5, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>Delete</button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Existing expenses that are not on a room yet */}
          {pRooms.length > 0 && untagged.length > 0 && (
            <div style={{ ...card, padding: 0 }}>
              <button onClick={() => setShowUntagged(!showUntagged)} style={{ width: '100%', background: 'none', border: 'none', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#101828' }}>Expenses not on a room <span style={{ color: '#667085', fontWeight: 500 }}>({untagged.length}, {money(untagged.reduce((s, e) => s + num(e.amount), 0))})</span></span>
                <span style={{ fontSize: 12, color: '#2F6DB5', fontWeight: 600 }}>{showUntagged ? 'Hide ▴' : 'Put them on a room ▾'}</span>
              </button>
              {showUntagged && (
                <div style={{ padding: '0 18px 14px' }}>
                  {untagged.map(e => (
                    <div key={e.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderTop: '1px solid #F2F4F7', flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 200px', fontSize: 13, color: '#344054', minWidth: 0 }}>{e.description}{e.phase ? <span style={{ color: '#98A2B3' }}> · {e.phase}</span> : null}</span>
                      <b style={{ fontSize: 13, color: '#101828' }}>{money(num(e.amount))}</b>
                      <select style={{ ...inp, width: 'auto', minWidth: 160 }} value="" onChange={ev => tagExpense(e.id, ev.target.value)}>
                        <option value="">Choose a room…</option>
                        {pRooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
