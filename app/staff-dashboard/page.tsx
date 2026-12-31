'use client'
import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase, getAccountId } from '../../lib/supabase'
import { normalizeRole, resolveAccess } from '../../lib/useRole'
import CleanJob from '../../components/crew/CleanJob'
import MaintJob from '../../components/crew/MaintJob'

const ACCENT = '#2F6DB5'

function startOfWeek(d: Date) {
  const date = new Date(d)
  const day = date.getDay()
  const diff = date.getDate() - day + (day === 0 ? -6 : 1) // Monday start
  return new Date(date.setDate(diff))
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function fmtDate(d?: string | null) {
  if (!d) return 'unscheduled'
  const x = new Date(d.length === 10 ? d + 'T00:00:00' : d)
  return isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

// One Upkeep team now covers repairs, maintenance and cleaning. Old ?team=cleaning / ?team=maintenance links land here too.
const TEAMS: Record<string, { role: string; title: string; singular: string }> = {
  upkeep: { role: 'Upkeep Team', title: 'Upkeep Portal', singular: 'team member' },
}

function StaffDashboardInner() {
  const searchParams = useSearchParams()
  const viewingStaffId = searchParams.get('staff_id')
  const teamKey = 'upkeep'
  const [picker, setPicker] = useState<any[] | null>(null)
  const [weekOffset, setWeekOffset] = useState(0)
  const [loading, setLoading] = useState(true)
  const [member, setMember] = useState<any>(null)
  const [isStaffView, setIsStaffView] = useState(false)
  const [items, setItems] = useState<any[]>([])
  const [job, setJob] = useState<any>(null)
  const [shifts, setShifts] = useState<any[]>([])
  const [myTasks, setMyTasks] = useState<any[]>([])
  const [filter, setFilter] = useState<'all' | 'repair' | 'cleaning'>('all')

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { window.location.href = '/login'; return }

      let m: any = null

      if (viewingStaffId) {
        // Admin previewing a specific staff member's dashboard.
        // Only allowed if the logged-in user actually owns that staff
        // member's account (same business) -- prevents anyone guessing
        // a staff_id and peeking into another business's team.
        const accountId = await getAccountId(user)
        const { data } = await supabase.from('team_members').select('*').eq('id', viewingStaffId).eq('user_id', accountId).maybeSingle()
        if (!data) { window.location.href = '/staff-dashboard?team=' + teamKey; return }
        m = data
        setIsStaffView(true)
      } else {
        // Same fix as useRole(): take the most recent matching row, not
        // .single(), so a duplicate team_members row can't break this.
        const { data: rows } = await supabase
          .from('team_members')
          .select('*')
          .eq('email', user.email)
          .order('created_at', { ascending: false })
          .limit(1)
        m = rows?.[0]
        const ownRole = normalizeRole(m?.role)
        if (!m || (ownRole !== 'Upkeep Team')) {
          // Not a cleaner/maintenance login: this is staff looking at the
          // portal, so show the picker (tenants/landlords go to their own portal).
          const access = await resolveAccess(user)
          if (access.portalPath) { window.location.href = access.portalPath; return }
          if (access.role === 'Partner') { window.location.href = '/staff-centre/partners'; return }
          const accountId = await getAccountId(user)
          const { data: team } = await supabase.from('team_members').select('id,name,email,role,phone').eq('user_id', accountId).order('name')
          const list = (team ?? []).filter((t: any) => normalizeRole(t.role) === TEAMS[teamKey].role && t.name?.trim() && t.email?.includes('@'))
          const ws = startOfWeek(new Date()); const we = new Date(ws); we.setDate(we.getDate() + 6)
          const { data: wk } = list.length ? await supabase.from('staff_shifts').select('staff_id,type').in('staff_id', list.map((t: any) => t.id)).gte('date', ymd(ws)).lte('date', ymd(we)) : { data: [] as any[] }
          setPicker(list.map((t: any) => ({ ...t, shiftsThisWeek: (wk ?? []).filter((x: any) => x.staff_id === t.id && x.type === 'Working').length })))
          setLoading(false)
          return
        }
      }

      m.role = normalizeRole(m.role)
      setMember(m)

      const businessId = m.user_id
      const propertyIds: string[] = m.property_ids ?? []

      // Figure out which properties (across STR/PM/Estate) this person
      // can see, then pull the matching tickets/tasks from each module's
      // own tables. Restrict to property_ids if any are assigned;
      // otherwise show everything the business has in that module.
      const [strProps, pmProps, eaProps] = await Promise.all([
        supabase.from('properties').select('id,name').eq('user_id', businessId).is('ended_at', null),
        supabase.from('pm_properties').select('id,name').eq('user_id', businessId).is('ended_at', null),
        supabase.from('estate_properties').select('id,name').eq('user_id', businessId).is('ended_at', null),
      ])
      const filterIds = (list: any[]) => propertyIds.length > 0 ? list.filter(p => propertyIds.includes(p.id)) : list
      const strIds = filterIds(strProps.data ?? []).map(p => p.id)
      const pmIds = filterIds(pmProps.data ?? []).map(p => p.id)
      const eaIds = filterIds(eaProps.data ?? []).map(p => p.id)
      const safe = (ids: string[]) => ids.length ? ids : ['00000000-0000-0000-0000-000000000000']

      const results: any[] = []
      {
        const [str, pm, ea] = await Promise.all([
          supabase.from('maintenance_tickets').select('*, properties(name)').in('property_id', safe(strIds)),
          supabase.from('pm_maintenance').select('*, pm_properties(name)').in('property_id', safe(pmIds)),
          supabase.from('estate_maintenance').select('*, estate_properties(name)').in('property_id', safe(eaIds)),
        ])
        results.push(
          ...(str.data ?? []).map((t: any) => ({ id: t.id, table: 'maintenance_tickets', kind: 'repair', title: t.title ?? t.description ?? 'Maintenance issue', property: t.properties?.name, status: t.status, priority: t.priority })),
          ...(pm.data ?? []).map((t: any) => ({ id: t.id, table: 'pm_maintenance', kind: 'repair', title: t.title ?? 'Maintenance issue', property: t.pm_properties?.name, status: t.status, priority: t.priority })),
          ...(ea.data ?? []).map((t: any) => ({ id: t.id, table: 'estate_maintenance', kind: 'repair', title: t.title ?? 'Maintenance issue', property: t.estate_properties?.name, status: t.status, priority: t.priority })),
        )
      }
      {
        const [str, pm, ea] = await Promise.all([
          supabase.from('cleaning_tasks').select('*, properties(name)').in('property_id', safe(strIds)),
          supabase.from('pm_cleaning_tasks').select('*, pm_properties(name)').in('property_id', safe(pmIds)),
          supabase.from('estate_cleaning_tasks').select('*, estate_properties(name)').in('property_id', safe(eaIds)),
        ])
        results.push(
          ...(str.data ?? []).map((t: any) => ({ id: t.id, table: 'cleaning_tasks', kind: 'cleaning', title: `Cleaning — ${fmtDate(t.scheduled_date)}`, property: t.properties?.name, status: t.status, priority: null })),
          ...(pm.data ?? []).map((t: any) => ({ id: t.id, table: 'pm_cleaning_tasks', kind: 'cleaning', title: `Cleaning — ${fmtDate(t.scheduled_date)}`, property: t.pm_properties?.name, status: t.status, priority: null })),
          ...(ea.data ?? []).map((t: any) => ({ id: t.id, table: 'estate_cleaning_tasks', kind: 'cleaning', title: `Cleaning — ${fmtDate(t.scheduled_date)}`, property: t.estate_properties?.name, status: t.status, priority: null })),
        )
      }
      results.sort((a, b) => (a.status === 'completed' || a.status === 'resolved' || a.status === 'closed' ? 1 : 0) - (b.status === 'completed' || b.status === 'resolved' || b.status === 'closed' ? 1 : 0))
      setItems(results)

      const { data: taskRows } = await supabase
        .from('staff_tasks')
        .select('*')
        .eq('assigned_to', m.id)
        .neq('status', 'Done')
        .order('due_date', { ascending: true })
      setMyTasks(taskRows ?? [])

      setLoading(false)
    })
  }, [viewingStaffId, teamKey])

  useEffect(() => {
    if (!member) return
    const weekStart = startOfWeek(new Date()); weekStart.setDate(weekStart.getDate() + weekOffset * 7)
    const weekEnd = new Date(weekStart); weekEnd.setDate(weekEnd.getDate() + 6)
    supabase.from('staff_shifts').select('*').eq('staff_id', member.id)
      .gte('date', ymd(weekStart)).lte('date', ymd(weekEnd)).order('date', { ascending: true })
      .then(({ data }) => setShifts(data ?? []))
  }, [member, weekOffset])

  async function updateStatus(item: any, status: string) {
    await supabase.from(item.table).update({ status }).eq('id', item.id)
    setItems(prev => prev.map(i => i === item ? { ...i, status } : i))
  }

  async function updateMyTaskStatus(id: string, status: string) {
    await supabase.from('staff_tasks').update({ status }).eq('id', id)
    if (status === 'Done') setMyTasks(prev => prev.filter(t => t.id !== id))
    else setMyTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t))
  }

  if (loading) return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#98A2B3' }}>Loading...</div>

  if (picker) {
    const team = TEAMS[teamKey]
    return (
      <div style={{ minHeight: '100vh', background: '#F7F8FA', fontFamily: "'Inter',sans-serif", padding: '48px 16px' }}>
        <div style={{ maxWidth: 640, margin: '0 auto' }}>
          <a href="/staff-centre/portal-access" style={{ fontSize: 13, color: ACCENT, textDecoration: 'none', fontWeight: 600 }}>← Portal Access</a>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#98A2B3', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '18px 0 6px' }}>{team.title}</div>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 700, color: '#323338' }}>Select a {team.singular} to preview</h1>
          <div style={{ fontSize: 13, color: '#667085', marginBottom: 22 }}>This is the staff view — pick a {team.singular} to see their schedule and jobs exactly as they see it.</div>
          {picker.length === 0 ? (
            <div style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, padding: 40, textAlign: 'center', color: '#98A2B3', fontSize: 14 }}>No one on the {team.role} yet. Add them in Settings → Team Management.</div>
          ) : picker.map((t: any) => (
            <a key={t.id} href={`/staff-dashboard?team=${teamKey}&staff_id=${t.id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, padding: '14px 18px', marginBottom: 10, textDecoration: 'none' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#323338' }}>{t.name}</div>
                <div style={{ fontSize: 12, color: '#98A2B3', marginTop: 2 }}>{t.email}{` · ${t.shiftsThisWeek} shift${t.shiftsThisWeek === 1 ? '' : 's'} this week`}</div>
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: ACCENT, whiteSpace: 'nowrap' }}>Preview →</span>
            </a>
          ))}
        </div>
      </div>
    )
  }

  const weekStartShown = startOfWeek(new Date()); weekStartShown.setDate(weekStartShown.getDate() + weekOffset * 7)
  const exitHref = '/staff-dashboard?team=upkeep'

  const shown = items.filter(i => filter === 'all' || i.kind === filter)
  const open = items.filter(i => i.status === 'open' || i.status === 'pending').length
  const inProgress = items.filter(i => i.status === 'in_progress').length
  const done = items.filter(i => i.status === 'completed' || i.status === 'resolved' || i.status === 'closed').length

  return (
    <div style={{ minHeight: '100vh', background: '#F7F8FA', fontFamily: "'Inter',sans-serif" }}>
      {isStaffView && (
        <div style={{ background: ACCENT, color: '#fff', padding: '8px 28px', fontSize: 12, fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>👁 Staff Preview — Viewing as {member.name}</span>
          <a href={exitHref} style={{ color: '#fff', textDecoration: 'underline' }}>← Back to the list</a>
        </div>
      )}
      <div style={{ background: '#fff', borderBottom: '1px solid #E4E7EC', padding: '0 28px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#98A2B3', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{member.role} Dashboard</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: '#323338' }}>Hi, {member.name}</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {!isStaffView && <a href="/team-chat" style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: ACCENT, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'none' }}>💬 Team Chat</a>}
          {isStaffView ? (
            <a href={exitHref} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #D0D5DD', background: '#fff', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', color: '#344054', textDecoration: 'none' }}>Exit preview</a>
          ) : (
            <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/login' }} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #D0D5DD', background: '#fff', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', color: '#344054' }}>Sign out</button>
          )}
        </div>
      </div>

      <div style={{ padding: 28, maxWidth: 900, margin: '0 auto' }}>
        <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #E4E7EC', overflow: 'hidden', marginBottom: 24 }}>
          <div style={{ padding: '10px 20px', borderBottom: '1px solid #E4E7EC', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' as const }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#323338' }}>{isStaffView ? `${member.name}${/s$/i.test(member.name ?? '') ? "'" : "'s"} schedule` : 'My Schedule'} — {weekOffset === 0 ? 'This Week' : `w/c ${weekStartShown.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`}</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setWeekOffset(w => w - 1)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #D0D5DD', background: '#fff', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', color: '#344054' }}>← Prev</button>
              {weekOffset !== 0 && <button onClick={() => setWeekOffset(0)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #2F6DB5', background: '#EAF3FC', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', color: '#1D4E89' }}>This week</button>}
              <button onClick={() => setWeekOffset(w => w + 1)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #D0D5DD', background: '#fff', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', color: '#344054' }}>Next →</button>
            </div>
          </div>
          <div style={{ display: 'flex', overflowX: 'auto' as const }}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = new Date(weekStartShown)
              d.setDate(d.getDate() + i)
              const dateStr = ymd(d)
              const shift = shifts.find(s => s.date === dateStr)
              const isToday = dateStr === ymd(new Date())
              const type = shift?.type ?? 'Off'
              const colors: Record<string, { bg: string; fg: string }> = {
                Working: { bg: '#ECFDF5', fg: '#10B981' },
                Leave: { bg: '#FFFBEB', fg: '#F59E0B' },
                Off: { bg: '#F2F4F7', fg: '#98A2B3' },
              }
              const c = colors[type] ?? colors.Off
              return (
                <div key={dateStr} style={{ flex: '1 0 110px', padding: '14px 8px', textAlign: 'center' as const, borderRight: '1px solid #F2F4F7', background: isToday ? '#EAF3FC' : '#fff' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: isToday ? ACCENT : '#98A2B3', textTransform: 'uppercase' as const, marginBottom: 8 }}>{d.toLocaleDateString('en-GB', { weekday: 'short' })} {d.getDate()}</div>
                  <div style={{ background: c.bg, color: c.fg, fontSize: 12, fontWeight: 600, padding: '6px 4px', borderRadius: 6 }}>
                    {type === 'Working' && shift?.start_time ? `${shift.start_time.slice(0,5)}–${shift.end_time?.slice(0,5) ?? ''}` : type}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {myTasks.length > 0 && (
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #E4E7EC', overflow: 'hidden', marginBottom: 24 }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #E4E7EC', fontSize: 14, fontWeight: 600, color: '#323338' }}>My Tasks</div>
            {myTasks.map((t: any) => {
              const statusColors: Record<string, { bg: string; fg: string }> = { 'On track': { bg: '#ECFDF5', fg: '#10B981' }, 'At risk': { bg: '#FFFBEB', fg: '#F59E0B' }, 'Off track': { bg: '#FEF2F2', fg: '#EF4444' } }
              const c = statusColors[t.status] ?? statusColors['On track']
              return (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid #F2F4F7' }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500, color: '#323338' }}>{t.title}</div>
                    <div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>{t.due_date ? `Due ${fmtDate(t.due_date)}${t.due_time ? ` at ${t.due_time} UK` : ''}` : 'No due date'}{t.property_name ? ` · ${t.property_name}` : ''}{t.notes ? ` · ${t.notes}` : ''}</div>
                  </div>
                  <select value={t.status} onChange={e => updateMyTaskStatus(t.id, e.target.value)} style={{ background: c.bg, color: c.fg, fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
                    {['On track', 'At risk', 'Off track', 'Done'].map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              )
            })}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16, marginBottom: 24 }}>
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #E4E7EC', padding: 20, textAlign: 'center' }}><div style={{ fontSize: 26, fontWeight: 700, color: '#F59E0B' }}>{open}</div><div style={{ fontSize: 12, color: '#667085', marginTop: 4 }}>Open</div></div>
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #E4E7EC', padding: 20, textAlign: 'center' }}><div style={{ fontSize: 26, fontWeight: 700, color: ACCENT }}>{inProgress}</div><div style={{ fontSize: 12, color: '#667085', marginTop: 4 }}>In Progress</div></div>
          <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #E4E7EC', padding: 20, textAlign: 'center' }}><div style={{ fontSize: 26, fontWeight: 700, color: '#10B981' }}>{done}</div><div style={{ fontSize: 12, color: '#667085', marginTop: 4 }}>Done</div></div>
        </div>

        <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #E4E7EC', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #E4E7EC', fontSize: 14, fontWeight: 600, color: '#323338' }}>Your Tasks</div>
          <div style={{ display: 'flex', gap: 8, padding: '10px 20px', borderBottom: '1px solid #F2F4F7', flexWrap: 'wrap' as const }}>
            {([['all', 'All'], ['repair', 'Repairs & maintenance'], ['cleaning', 'Cleaning']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} style={{ padding: '5px 12px', borderRadius: 20, border: `1px solid ${filter === k ? ACCENT : '#D0D5DD'}`, background: filter === k ? '#EAF3FC' : '#fff', color: filter === k ? ACCENT : '#344054', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{l} ({items.filter(i => k === 'all' || i.kind === k).length})</button>
            ))}
          </div>
          {shown.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 60, color: '#98A2B3' }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>🧰</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#323338', marginBottom: 6 }}>Nothing assigned yet</div>
              <div style={{ fontSize: 13 }}>Ask your manager to assign you properties or tasks.</div>
            </div>
          ) : shown.map((item, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '14px 20px', borderBottom: '1px solid #F2F4F7' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 500, color: '#323338' }}>{item.title} <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20, background: item.kind === 'cleaning' ? '#E0F2FE' : '#FFEDD5', color: item.kind === 'cleaning' ? '#0369A1' : '#C2410C', marginLeft: 6 }}>{item.kind === 'cleaning' ? 'Cleaning' : 'Repair'}</span></div>
                <div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>{item.property ?? '—'}{item.priority ? ` · ${item.priority} priority` : ''}</div>
              </div>
              {<button onClick={() => setJob(item)} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', background: ACCENT, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{['completed', 'resolved', 'closed'].includes(item.status) ? 'View' : 'Open job'}</button>}
              <select value={item.status} onChange={e => updateStatus(item, e.target.value)} style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #E4E7EC', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>
                {item.kind === 'cleaning' ? (
                  <><option value="pending">Pending</option><option value="in_progress">In Progress</option><option value="completed">Completed</option></>
                ) : (
                  <><option value="open">Open</option><option value="in_progress">In Progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option></>
                )}
              </select>
            </div>
          ))}
        </div>
      </div>
      {job && job.kind === 'repair' && <MaintJob item={job} onClose={() => setJob(null)} onChanged={st => setItems(prev => prev.map(i => i.id === job.id && i.table === job.table ? { ...i, status: st } : i))} />}
      {job && job.kind === 'cleaning' && <CleanJob item={job} onClose={() => setJob(null)} onChanged={st => setItems(prev => prev.map(i => i.id === job.id && i.table === job.table ? { ...i, status: st } : i))} />}
    </div>
  )
}

export default function StaffDashboard() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#98A2B3' }}>Loading...</div>}>
      <StaffDashboardInner />
    </Suspense>
  )
}
