'use client'
import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase, getAccountId } from '../../lib/supabase'
import AIStaffSection from '../../components/settings/AIStaffSection'
import { useRole, STAFF_CENTRE_TABS, DEFAULT_SC_TABS } from '@/lib/useRole'
import { TEAM_MODULES } from '@/lib/accessRegistry'
import { BRAND_NAME, SITE_URL, SITE_HOST } from '@/lib/brand'
import { useFleetAccess } from '@/lib/fleet-access'
import { INTERNAL_NAME, INTERNAL_TABS, grantedKeys } from '@/lib/owner-tabs'
import TeamBoard from '@/components/settings/TeamBoard'
import SubmissionsPanel from '@/components/settings/SubmissionsPanel'
import PrivacyPanel from '@/components/settings/PrivacyPanel'
import CurrencyPanel from '@/components/settings/CurrencyPanel'
import PhoneAssistantPanel from '@/components/settings/PhoneAssistantPanel'
import WhatsAppPanel from '@/components/settings/WhatsAppPanel'
import TextsPanel from '@/components/settings/TextsPanel'
import VoicePanel from '@/components/settings/VoicePanel'
import AiAuthorityPanel from '@/components/settings/AiAuthorityPanel'
import AppAccessPanel from '@/components/settings/AppAccessPanel'
const ACCENT = '#89CFF0'
const NAV = [
  {group:'ACCOUNT',items:[
    {s:'My Account',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>},
    {s:'Team Management',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>},
    {s:'Payments',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>},
    {s:'System Messages',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>},
    {s:'Submissions',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>},
    {s:'AI Authority',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>},
    {s:'App Access',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>},
    {s:'Voice',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>},
    {s:'Texts',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 18h6"/></svg>},
    {s:'WhatsApp',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>},
    {s:'Phone Assistant',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="11" y1="18" x2="13" y2="18"/></svg>},
    {s:'Currency',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.4-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5"/></svg>},
    {s:'Privacy & Data',i:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>},
  ]}
]

const ROLES = ['Admin','Co Founder','HR Team','Vacation Rental Team','Property Management Team','Finance Team','Development Team','Upkeep Team','Viewer','Partner']

function SettingsInner() {
  const searchParams = useSearchParams()
  const sectionParam = searchParams.get('section')
  const { role: myRole, hasSettings, loading: roleLoading, isPlatformOwner: iAmOwner } = useRole()
  const [section, setSection] = useState(sectionParam === 'Billing & Subscriptions' ? 'Payments' : (sectionParam === 'Guide' ? 'My Account' : (sectionParam || 'My Account')))
  // The Guide moved to the Help Centre; old links to it still land there
  useEffect(() => { if (sectionParam === 'Guide') window.location.replace('/help') }, [sectionParam])
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [mySub, setMySub] = useState<any>(null)
  const [planAmts, setPlanAmts] = useState<Record<string, Record<string, number>>>({})   // Stripe amounts per plan and currency, for clients billed in US or Jamaican dollars
  useEffect(() => { fetch('/api/public/pricing').then(r => r.json()).then(d => { const m: Record<string, Record<string, number>> = {}; for (const pl of d.plans ?? []) m[pl.key] = pl.options ?? {}; setPlanAmts(m) }).catch(() => {}) }, [])
  const [openingBilling, setOpeningBilling] = useState(false)
  const [team, setTeam] = useState<any[]>([])
  const [allProperties, setAllProperties] = useState<any[]>([])
  const [assignedPropertyIds, setAssignedPropertyIds] = useState<string[]>([])
  const [customModules, setCustomModules] = useState<string[]>([])
  const [viewOnly, setViewOnly] = useState(false)
  const [fleetSel, setFleetSel] = useState('')
  const [internalSel, setInternalSel] = useState<string[]>([])
  const myFleetAccess = useFleetAccess()
  const [showPropertyPicker, setShowPropertyPicker] = useState(false)
  const [editingMemberId, setEditingMemberId] = useState<string|null>(null)
  const [showInvite, setShowInvite] = useState(false)
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('Upkeep Team')
  const [invitePhone, setInvitePhone] = useState('')
  const [inviting, setInviting] = useState(false)
  const [addMode, setAddMode] = useState<'invite'|'create'>('invite')
  const [staffPassword, setStaffPassword] = useState('')
  const [creating, setCreating] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [copied, setCopied] = useState(false)
  const [messages, setMessages] = useState<any[]>([])
  const [connectAccountId, setConnectAccountId] = useState<string|null>(null)
  const [connectOnboarded, setConnectOnboarded] = useState(false)
  const [connectingStripe, setConnectingStripe] = useState(false)
  const [shifts, setShifts] = useState<any[]>([])
  const [scheduleWeekStart, setScheduleWeekStart] = useState(() => {
    const d = new Date()
    const day = d.getDay()
    d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
    d.setHours(0,0,0,0)
    return d
  })
  const [tasks, setTasks] = useState<any[]>([])
  const [showTaskForm, setShowTaskForm] = useState(false)
  const [taskForm, setTaskForm] = useState({title:'',assigned_to:'',status:'On track',due_date:'',notes:''})
  const [savingTask, setSavingTask] = useState(false)

  useEffect(() => {
    if(roleLoading) return
    if(!hasSettings){ window.location.href='/'; return }
  }, [roleLoading, hasSettings])

  useEffect(() => {
    supabase.auth.getUser().then(async ({data:{user}})=>{
      if(!user){window.location.href='/login';return}
      setUser(user)
      const {data:sub} = await supabase.from('subscriptions').select('*').eq('user_id',user.id).single()
      if(sub){
        setMySub(sub)
        setApiKey((sub as any).api_key??'')
        setConnectAccountId((sub as any).stripe_connect_account_id??null)
        setConnectOnboarded(!!(sub as any).stripe_connect_onboarded)
        // Started Stripe setup but not marked done yet: ask Stripe directly
        if ((sub as any).stripe_connect_account_id && !(sub as any).stripe_connect_onboarded) {
          const { data: { session } } = await supabase.auth.getSession()
          fetch('/api/stripe-connect/status', { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
            .then(r => r.json()).then(s => { if (s?.onboarded) setConnectOnboarded(true) }).catch(() => {})
        }
      }
      const {data:msgs} = await supabase.from('system_messages').select('*').eq('published',true).order('created_at',{ascending:false})
      setMessages(msgs??[])
      const teamOwner = await getAccountId(user)
      const {data:teamData} = await supabase.from('team_members').select('*').eq('user_id',teamOwner).order('name')
      setTeam(teamData??[])
      const [strP, pmP, eaP, devP] = await Promise.all([
        supabase.from('properties').select('id,name').eq('user_id',teamOwner).is('ended_at', null),
        supabase.from('pm_properties').select('id,name').eq('user_id',teamOwner).is('ended_at', null),
        supabase.from('estate_properties').select('id,name').eq('user_id',teamOwner).is('ended_at', null),
        supabase.from('dev_projects').select('id,name').eq('user_id',teamOwner),
      ])
      setAllProperties([
        ...(strP.data??[]).map((p:any)=>({...p,module:'Vacation Rentals'})),
        ...(pmP.data??[]).map((p:any)=>({...p,module:'Property Management'})),
        ...(eaP.data??[]).map((p:any)=>({...p,module:'Estate Agency'})),
        ...(devP.data??[]).map((p:any)=>({...p,module:'Developments'})),
      ])
      setLoading(false)
    })
  },[])

  useEffect(() => {
    if (!user) return
    loadShifts()
  }, [user, scheduleWeekStart])

  useEffect(() => {
    if (!user) return
    loadTasks()
  }, [user])

  async function loadShifts() {
    if (!user) return
    const weekEnd = new Date(scheduleWeekStart); weekEnd.setDate(weekEnd.getDate() + 6)
    const fmt = (d: Date) => d.toISOString().slice(0, 10)
    const { data } = await supabase.from('staff_shifts').select('*').eq('user_id', user.id).gte('date', fmt(scheduleWeekStart)).lte('date', fmt(weekEnd))
    setShifts(data ?? [])
  }

  async function setShift(staffId: string, date: string, type: string, startTime?: string, endTime?: string) {
    const { error } = await supabase.from('staff_shifts').upsert(
      { user_id: user.id, staff_id: staffId, date, type, start_time: startTime || null, end_time: endTime || null },
      { onConflict: 'staff_id,date' }
    )
    if (error) { alert(error.message); return }
    await loadShifts()
  }

  async function loadTasks() {
    if (!user) return
    const { data } = await supabase.from('staff_tasks').select('*').eq('user_id', user.id).order('due_date', { ascending: true })
    setTasks(data ?? [])
  }

  async function saveTask() {
    if (!taskForm.title) return
    setSavingTask(true)
    const { error } = await supabase.from('staff_tasks').insert({ ...taskForm, user_id: user.id, assigned_to: taskForm.assigned_to || null, due_date: taskForm.due_date || null })
    setSavingTask(false)
    if (error) { alert(error.message); return }
    setTaskForm({title:'',assigned_to:'',status:'On track',due_date:'',notes:''})
    setShowTaskForm(false)
    await loadTasks()
  }

  async function updateTaskStatus(id: string, status: string) {
    const { error } = await supabase.from('staff_tasks').update({ status }).eq('id', id)
    if (error) { alert(error.message); return }
    setTasks(prev => prev.map((t:any) => t.id === id ? { ...t, status } : t))
  }

  async function deleteTask(id: string) {
    await supabase.from('staff_tasks').delete().eq('id', id)
    setTasks(prev => prev.filter((t:any) => t.id !== id))
  }

  async function authHeaders() {
    const { data: { session } } = await supabase.auth.getSession()
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }
  }

  async function openBilling() {
    setOpeningBilling(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const r = await fetch('/api/billing-portal', { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
      const j = await r.json()
      if (j.url) { window.location.href = j.url; return }
      alert(j.error || 'Could not open billing.')
    } catch { alert('Could not open billing.') }
    setOpeningBilling(false)
  }
  async function connectStripe() {
    setConnectingStripe(true)
    try {
      const res = await fetch('/api/stripe-connect/onboard', { method: 'POST', headers: await authHeaders() })
      const text = await res.text()
      let data: any
      try { data = JSON.parse(text) } catch { throw new Error(`Server returned an unexpected response (status ${res.status}). This usually means Stripe Connect isn't enabled on the account yet — check the server logs.`) }
      if (!res.ok) throw new Error(data.error || 'Could not start Stripe onboarding.')
      window.location.href = data.url
    } catch (err: any) {
      alert(err.message || 'Could not start Stripe onboarding.')
    } finally {
      setConnectingStripe(false)
    }
  }

  const copyKey = () => { navigator.clipboard.writeText(apiKey); setCopied(true); setTimeout(()=>setCopied(false),2000) }

  if(loading) return <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',color:'#98A2B3'}}>Loading...</div>

  return (
    <div className="set-wrap" style={{minHeight:'100vh',background:'#F7F8FA',fontFamily:"'Inter',sans-serif",display:'flex'}}>
      <style>{`
        @media (max-width: 760px) {
          .set-wrap { flex-direction: column !important; }
          .set-side { width: 100% !important; min-height: 0 !important; border-right: 0 !important; border-bottom: 1px solid #E4E7EC !important; padding-top: 0 !important; }
          .set-brand { display: none !important; }
          .set-nav { padding: 8px 12px !important; display: flex !important; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
          .set-nav::-webkit-scrollbar { display: none; }
          .set-group { display: flex !important; gap: 6px; flex-wrap: nowrap; }
          .set-group-label { display: none !important; }
          .set-nav button { width: auto !important; white-space: nowrap; padding: 9px 14px !important; border: 1px solid #E4E7EC !important; border-radius: 99px !important; margin: 0 !important; flex-shrink: 0; font-size: 14px !important; }
          .set-head { padding: 0 16px !important; height: 52px !important; }
          .set-body { padding: 16px !important; }
          .set-body > div { max-width: 100% !important; }
        }
      `}</style>
      <div className="set-side" style={{width:210,background:'#fff',borderRight:'1px solid #F2F4F7',display:'flex',flexDirection:'column',paddingTop:16,flexShrink:0,minHeight:'100vh'}}>
        <div className="set-brand" style={{padding:'0 16px 14px',borderBottom:'1px solid #F2F4F7'}}>
          <div style={{fontSize:11,fontWeight:700,color:'#98A2B3',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:4}}>{BRAND_NAME}</div>
          <div style={{fontSize:14,fontWeight:700,color:'#323338'}}>{section}</div>
        </div>
        <nav className="set-nav" style={{flex:1,padding:'8px 10px'}}>
          {NAV.map(group=>(
            <div key={group.group} className="set-group">
              <div className="set-group-label" style={{fontSize:10,fontWeight:700,color:'#98A2B3',textTransform:'uppercase',letterSpacing:'0.06em',padding:'10px 10px 4px'}}>{group.group}</div>
              {group.items.map(({s,i})=>{
                const locked = false
                return (
                <button key={s} onClick={()=>{if(locked)return; if(s==='Team Chat'){window.location.href='/team-chat';return;} setSection(s)}} disabled={locked} style={{display:'flex',alignItems:'center',gap:8,width:'100%',padding:'7px 10px',borderRadius:7,border:'none',background:section===s?ACCENT+'18':'transparent',color:locked?'#D0D5DD':section===s?ACCENT:'#344054',fontSize:13,fontWeight:section===s?600:400,cursor:locked?'not-allowed':'pointer',fontFamily:'inherit',textAlign:'left',marginBottom:1}}>
                  <span style={{display:'flex',alignItems:'center'}}>{i}</span>{s}
                </button>
                )
              })}
            </div>
          ))}
        </nav>
      </div>
      <div style={{flex:1,minWidth:0,display:'flex',flexDirection:'column'}}>
        <div className="set-head" style={{background:'#fff',borderBottom:'1px solid #E4E7EC',padding:'0 24px',height:60,display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <h1 style={{fontSize:17,fontWeight:600,margin:0,color:'#323338'}}>{section}</h1>
        </div>
        <div className="set-body" style={{flex:1,minWidth:0,padding:24,overflowY:'auto'}}>

          {section==='My Account'&&(<div style={{maxWidth:600}}>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
              <h3 style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:16,margin:'0 0 16px'}}>Profile</h3>
              <div style={{display:'flex',alignItems:'center',gap:16,marginBottom:24}}>
                <div style={{width:56,height:56,borderRadius:'50%',background:ACCENT+'18',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,fontWeight:700,color:ACCENT}}>{user?.email?.charAt(0).toUpperCase()}</div>
                <div>
                  <div style={{fontSize:15,fontWeight:600,color:'#323338'}}>{user?.email?.split('@')[0]}</div>
                  <div style={{fontSize:13,color:'#667085'}}>{user?.email}</div>
                </div>
              </div>
              <div style={{display:'grid',gap:12}}>
                {[{l:'Full name',v:user?.email?.split('@')[0]},{l:'Email address',v:user?.email},{l:'Role',v:'Admin'}].map(f=>(
                  <div key={f.l}>
                    <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>{f.l}</div>
                    <input defaultValue={f.v} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',boxSizing:'border-box',color:'#323338'}}/>
                  </div>
                ))}
              </div>
              <button style={{marginTop:16,padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Save changes</button>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
              <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 4px'}}>API Key</h3>
              <div style={{fontSize:13,color:'#667085',marginBottom:16}}>Use this key to connect the portal with external tools and websites. Keep it private — anyone with this key can add contacts to your account.</div>
              <div style={{display:'flex',gap:8,marginBottom:20}}>
                <input value={apiKey} readOnly style={{flex:1,padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:12,fontFamily:'monospace',outline:'none',background:'#F9FAFB',color:'#344054'}}/>
                <button onClick={copyKey} style={{padding:'9px 16px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054',whiteSpace:'nowrap'}}>{copied?'✓ Copied!':'Copy'}</button>
              </div>
              <div style={{background:'#F9FAFB',borderRadius:8,border:'1px solid #E4E7EC',padding:20}}>
                <div style={{fontSize:13,fontWeight:600,color:'#323338',marginBottom:12}}>How to use</div>
                <div style={{display:'flex',flexDirection:'column',gap:10}}>
                  {[{n:'1',t:'Copy your API key above'},{n:'2',t:'In your website form script, add',code:"api_key: 'YOUR_KEY'"},{n:'3',t:'Enquiries from your website will appear in your STR and PM CRM automatically'},{n:'4',t:'For the source field, pass the form name e.g.',code:"source: 'Contact Form'"}].map(s=>(
                    <div key={s.n} style={{display:'flex',alignItems:'flex-start',gap:10}}>
                      <div style={{width:20,height:20,borderRadius:'50%',background:ACCENT,color:'#fff',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,flexShrink:0}}>{s.n}</div>
                      <div style={{fontSize:13,color:'#344054',lineHeight:1.5}}>
                        {s.t}{s.code&&<><br/><code style={{background:'#E4E7EC',padding:'2px 6px',borderRadius:4,fontSize:12,fontFamily:'monospace',color:ACCENT}}>{s.code}</code></>}
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{marginTop:16,background:'#fff',borderRadius:6,border:'1px solid #E4E7EC',padding:14}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',marginBottom:8,textTransform:'uppercase',letterSpacing:'0.04em'}}>Example fetch call</div>
                  <pre style={{fontSize:11,color:'#344054',fontFamily:'monospace',margin:0,lineHeight:1.6,overflow:'auto'}}>{`fetch('${SITE_URL}/api/crm-enquiry', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'John Smith',
    email: 'john@example.com',
    module: 'str',  // or 'pm' or 'dev'
    type: 'guest',  // or 'landlord'
    source: 'Contact Form',
    api_key: '${apiKey}'
  })
})`}</pre>
                </div>
              </div>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
              <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 8px'}}>Change password</h3>
              <div style={{display:'grid',gap:12}}>
                {['Current password','New password','Confirm new password'].map(f=>(
                  <div key={f}>
                    <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>{f}</div>
                    <input type="password" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',boxSizing:'border-box'}}/>
                  </div>
                ))}
              </div>
              <button style={{marginTop:16,padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Update password</button>
            </div>
          </div>)}

          {section==='Team Management'&&(<div>
            <TeamBoard
              me={{name:user?.email?.split('@')[0]??'You',email:user?.email??''}}
              myRole={myRole}
              team={team}
              roles={ROLES}
              propertyCount={allProperties.length}
              onInvite={()=>{setEditingMemberId(null);setViewOnly(false);setInviteName('');setInviteEmail('');setInvitePhone('');setInviteRole(ROLES[0]);setAssignedPropertyIds([]);setCustomModules([]);setAddMode('invite');setShowInvite(true)}}
              onEdit={(m:any)=>{
                setEditingMemberId(m.id);setInviteName(m.name??'');setInviteEmail(m.email??'');setInvitePhone(m.phone??'')
                setInviteRole(m.role??ROLES[0]);setAssignedPropertyIds(m.property_ids??[]);setCustomModules(m.custom_modules??[]);setViewOnly(m.view_only===true);setFleetSel(m.fleet_access??'');setInternalSel(grantedKeys(m.owner_tabs));setAddMode('invite');setShowInvite(true)
              }}
              onDelete={async (m:any)=>{
                if(!confirm(`Remove ${m.name||m.email} from the team? They won't be able to sign in to the staff side any more.`))return
                const {data:removed,error}=await supabase.from('team_members').delete().eq('id',m.id).select('id')
                if(error){alert(error.message);return}
                // Blocked rows come back with no error and no rows: say so instead of hiding them
                if(!removed||removed.length===0){alert(`${m.name||m.email} was not removed. Your account may not be allowed to remove this person. Ask for help.`);return}
                setTeam(team.filter(t=>t.id!==m.id))
              }}
              onRoleChange={async (m:any, role:string)=>{
                const {error}=await supabase.from('team_members').update({role}).eq('id',m.id)
                if(error){alert(error.message);return}
                setTeam(team.map(t=>t.id===m.id?{...t,role}:t))
              }}
            />
            <AIStaffSection />
            {showInvite&&(<div onMouseDown={e=>{if(e.target===e.currentTarget){setShowInvite(false);setEditingMemberId(null);setCustomModules([])}}} style={{position:'fixed',inset:0,zIndex:900,background:'rgba(41,47,76,0.25)'}}><div style={{position:'absolute',top:0,right:0,bottom:0,width:'min(640px,100vw)',background:'#fff',boxShadow:'-8px 0 30px rgba(0,0,0,0.15)',padding:28,overflowY:'auto',boxSizing:'border-box',fontFamily:"Figtree, Inter, sans-serif"}}>
              <div style={{display:'flex',justifyContent:'flex-end',marginBottom:4}}><button onClick={()=>{setShowInvite(false);setEditingMemberId(null);setCustomModules([])}} style={{border:'none',background:'none',fontSize:22,cursor:'pointer',color:'#676879'}}>×</button></div>
              {!editingMemberId && (
                <div style={{display:'flex',gap:8,marginBottom:16}}>
                  <button onClick={()=>setAddMode('invite')} style={{padding:'6px 14px',borderRadius:20,border:'1px solid '+(addMode==='invite'?ACCENT:'#E4E7EC'),background:addMode==='invite'?ACCENT:'#fff',color:addMode==='invite'?'#fff':'#344054',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Send email invite</button>
                  <button onClick={()=>setAddMode('create')} style={{padding:'6px 14px',borderRadius:20,border:'1px solid '+(addMode==='create'?ACCENT:'#E4E7EC'),background:addMode==='create'?ACCENT:'#fff',color:addMode==='create'?'#fff':'#344054',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Create account directly</button>
                </div>
              )}
              <h3 style={{fontSize:22,fontWeight:600,color:'#323338',margin:'0 0 4px'}}>{editingMemberId?'Edit team member':addMode==='invite'?'Invite team member':'Create staff account'}</h3>
              <div style={{fontSize:12,color:'#667085',marginBottom:16}}>{editingMemberId?'Update their details, role, and assigned properties.':addMode==='invite'?'Sends a real invite email — they set their own password via the link.':"Sets a password now — no email needed. Share the login details with them yourself (text, WhatsApp, in person)."}</div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginBottom:16}}>
                <div>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Full name</div>
                  <input value={inviteName} onChange={e=>setInviteName(e.target.value)} placeholder="Jane Smith" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',boxSizing:'border-box'}}/>
                </div>
                <div>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Email address {editingMemberId&&<span style={{color:'#98A2B3',fontWeight:400}}>(can't be changed here)</span>}</div>
                  <input value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} disabled={!!editingMemberId} placeholder="jane@example.com" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',boxSizing:'border-box',background:editingMemberId?'#F9FAFB':'#fff',color:editingMemberId?'#98A2B3':'#323338'}}/>
                </div>
                <div>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Phone (optional)</div>
                  <input value={invitePhone} onChange={e=>setInvitePhone(e.target.value)} placeholder="+44 7700 900000" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',boxSizing:'border-box'}}/>
                </div>
                {addMode==='create'&&!editingMemberId&&(
                  <div>
                    <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Password</div>
                    <input value={staffPassword} onChange={e=>setStaffPassword(e.target.value)} type="text" placeholder="min. 6 characters" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',boxSizing:'border-box'}}/>
                  </div>
                )}
                <div>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Role</div>
                  <select value={inviteRole} onChange={e=>setInviteRole(e.target.value)} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',outline:'none',background:'#fff',boxSizing:'border-box'}}>
                    {ROLES.map(r=><option key={r}>{r}</option>)}
                  </select>
                </div>
              </div>
              <div style={{marginBottom:16,padding:'12px 14px',border:'1px solid #EAECF0',borderRadius:8,background:'#F9FAFB'}}>
                <label style={{display:'flex',alignItems:'center',gap:8,fontSize:13,fontWeight:600,color:'#344054',cursor:'pointer'}}><input type="checkbox" checked={viewOnly} onChange={e=>setViewOnly(e.target.checked)} />View only</label>
                <div style={{fontSize:11,color:'#667085',marginTop:4}}>They can open every tab you give them but cannot add, edit, delete, upload or mark anything. Messages and replies still work.</div>
              </div>
              {iAmOwner&&editingMemberId&&(
                <div style={{marginBottom:16,padding:'12px 14px',border:'1px solid #EAECF0',borderRadius:8,background:'#F9FAFB'}}>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>{INTERNAL_NAME}</div>
                  <div style={{fontSize:11,color:'#667085',marginBottom:8}}>NOVOURQ's own company pages. Tick only what this person should see. Nothing ticked means none. Admin Personal (My Money) is never shared. Ticks are only kept when you press Save changes at the bottom; refreshing first loses them.</div>
                  <div style={{display:'flex',flexDirection:'column' as const,gap:6}}>
                    {INTERNAL_TABS.map(t=>(
                      <label key={t.key} style={{display:'flex',alignItems:'flex-start',gap:8,fontSize:13,color:'#344054',cursor:'pointer'}}>
                        <input type="checkbox" style={{marginTop:3}} checked={internalSel.includes(t.key)} onChange={e=>setInternalSel(e.target.checked?[...internalSel,t.key]:internalSel.filter(k=>k!==t.key))} />
                        <span><b>{t.label}</b> <span style={{color:'#98A2B3',fontSize:11}}>{t.blurb}</span></span>
                      </label>
                    ))}
                  </div>
                  <div style={{fontSize:11,color:'#98A2B3',marginTop:8}}>Foundation Program: tick it under Custom module access below. Fleets and Rides and Commerce also follow the Fleet and Rides level.</div>
                </div>
              )}
              {myFleetAccess==='full'&&editingMemberId&&(
                <div style={{marginBottom:16}}>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Fleet and Rides</div>
                  <div style={{fontSize:11,color:'#98A2B3',marginBottom:6}}>Your own taxi and ride business. Only your company can see it. View only can look but not change anything; Full access can add and edit; No access hides it.</div>
                  <select value={fleetSel} onChange={e=>setFleetSel(e.target.value)} style={{padding:'8px 10px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,background:'#fff'}}>
                    <option value="">Default (view only; Admin and Co Founder full)</option>
                    <option value="view">View only</option>
                    <option value="full">Full access (can edit)</option>
                    <option value="none">No access</option>
                  </select>
                </div>
              )}
              <div style={{marginBottom:16}}>
                <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Custom module access (optional)</div>
                <div style={{fontSize:11,color:'#98A2B3',marginBottom:6}}>Leave none checked to use whatever their role normally grants. Check specific modules to override it for just this person — e.g. a Property Manager who also needs Vacation Rentals and the Deal Analyser.</div>
                <div style={{display:'flex',flexWrap:'wrap' as const,gap:8}}>
                  {TEAM_MODULES.map(mod=>(
                    <label key={mod.k} style={{display:'flex',alignItems:'center',gap:6,padding:'6px 12px',fontSize:12,cursor:'pointer',border:'1px solid '+(customModules.includes(mod.k)?ACCENT:'#E4E7EC'),borderRadius:20,background:customModules.includes(mod.k)?ACCENT+'10':'#fff',color:customModules.includes(mod.k)?ACCENT:'#344054'}}>
                      <input type="checkbox" checked={customModules.includes(mod.k)} onChange={()=>setCustomModules(prev=>{
                        const checked = prev.includes(mod.k)
                        // Unchecking "Staff Centre" also clears any per-tab
                        // overrides below, so re-checking it later starts
                        // fresh from the default tab set rather than an
                        // orphaned partial list.
                        if(mod.k==='sc'&&checked) return prev.filter(k=>k!==mod.k&&!k.startsWith('sc:'))
                        return checked?prev.filter(k=>k!==mod.k):[...prev,mod.k]
                      })} style={{display:'none'}} />
                      {mod.l}
                    </label>
                  ))}
                  {(()=>{
                    // Partners — a Staff Centre tab, offered as its own chip so it can be
                    // switched on/off directly. On its own it gives Staff Centre → Partners only.
                    const hasSc = customModules.includes('sc')
                    const hasExplicit = customModules.some(k=>k.startsWith('sc:'))
                    const checked = hasSc && (hasExplicit ? customModules.includes('sc:partners') : DEFAULT_SC_TABS.includes('partners'))
                    return (
                      <label style={{display:'flex',alignItems:'center',gap:6,padding:'6px 12px',fontSize:12,cursor:'pointer',border:'1px solid '+(checked?ACCENT:'#E4E7EC'),borderRadius:20,background:checked?ACCENT+'10':'#fff',color:checked?ACCENT:'#344054'}}>
                        <input type="checkbox" checked={checked} onChange={()=>setCustomModules(prev=>{
                          const prevSc = prev.includes('sc')
                          const prevExplicit = prev.some(k=>k.startsWith('sc:'))
                          const baseline = prevExplicit ? prev.filter(k=>k.startsWith('sc:')).map(k=>k.slice(3)) : (prevSc ? DEFAULT_SC_TABS : [])
                          const rest = prev.filter(k=>k!=='sc'&&!k.startsWith('sc:'))
                          const nextTabs = checked ? baseline.filter(k=>k!=='partners') : Array.from(new Set([...baseline,'partners']))
                          return nextTabs.length ? [...rest,'sc',...nextTabs.map(k=>'sc:'+k)] : rest
                        })} style={{display:'none'}} />
                        Partners
                      </label>
                    )
                  })()}
                </div>
                {customModules.includes('sc')&&(
                  <div style={{marginTop:10,padding:12,background:'#F9FAFB',border:'1px solid #E4E7EC',borderRadius:8}}>
                    <div style={{fontSize:11,fontWeight:600,color:'#344054',marginBottom:2}}>Staff Centre — which tabs can they open?</div>
                    <div style={{fontSize:11,color:'#98A2B3',marginBottom:8}}>Every tab is unlocked by default. Untick any tab to lock it for this person — only admins can unlock it again.</div>
                    <div style={{display:'flex',flexWrap:'wrap' as const,gap:6}}>
                      {STAFF_CENTRE_TABS.map(tab=>{
                        const hasExplicit = customModules.some(k=>k.startsWith('sc:'))
                        const checked = hasExplicit ? customModules.includes('sc:'+tab.k) : DEFAULT_SC_TABS.includes(tab.k)
                        return (
                          <label key={tab.k} style={{display:'flex',alignItems:'center',gap:5,padding:'5px 10px',fontSize:11,cursor:'pointer',border:'1px solid '+(checked?ACCENT:'#E4E7EC'),borderRadius:20,background:checked?ACCENT+'10':'#fff',color:checked?ACCENT:'#344054'}}>
                            <input type="checkbox" checked={checked} onChange={()=>setCustomModules(prev=>{
                              const hasExplicit = prev.some(k=>k.startsWith('sc:'))
                              const baseline = hasExplicit ? prev.filter(k=>k.startsWith('sc:')).map(k=>k.slice(3)) : DEFAULT_SC_TABS
                              const nextTabs = baseline.includes(tab.k) ? baseline.filter(k=>k!==tab.k) : [...baseline,tab.k]
                              const rest = prev.filter(k=>!k.startsWith('sc:'))
                              return [...rest,...nextTabs.map(k=>'sc:'+k)]
                            })} style={{display:'none'}} />
                            {tab.l}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
              {allProperties.length>0 && (
                <div style={{marginBottom:16}}>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Assigned properties</div>
                  <div style={{fontSize:11,color:'#98A2B3',marginBottom:6}}>Leave none checked to give access to all properties. Check specific ones to restrict them to only those.</div>
                  <div style={{border:'1px solid #EAECF0',borderRadius:8,maxHeight:160,overflowY:'auto',padding:6}}>
                    {allProperties.map((p:any)=>(
                      <label key={p.id} style={{display:'flex',alignItems:'center',gap:8,padding:'6px 8px',fontSize:13,cursor:'pointer',borderRadius:6}}>
                        <input type="checkbox" checked={assignedPropertyIds.includes(p.id)} onChange={()=>setAssignedPropertyIds(prev=>prev.includes(p.id)?prev.filter(id=>id!==p.id):[...prev,p.id])} />
                        {p.name} <span style={{color:'#98A2B3',fontSize:11}}>({p.module})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div style={{display:'flex',gap:8}}>
                {editingMemberId?(
                  <button onClick={async ()=>{
                    if(!inviteName)return
                    setInviting(true)
                    const {error} = await supabase.from('team_members').update({name:inviteName,phone:invitePhone,role:inviteRole,property_ids:assignedPropertyIds,custom_modules:customModules.length?customModules:null,view_only:viewOnly,...(myFleetAccess==='full'?{fleet_access:fleetSel||null}:{}),...(iAmOwner?{owner_tabs:internalSel.length?internalSel:null}:{})}).eq('id',editingMemberId)
                    setInviting(false)
                    if(error){alert(error.message);return}
                    setTeam(team.map(t=>t.id===editingMemberId?{...t,name:inviteName,phone:invitePhone,role:inviteRole,property_ids:assignedPropertyIds,custom_modules:customModules.length?customModules:null,view_only:viewOnly,...(myFleetAccess==='full'?{fleet_access:fleetSel||null}:{}),...(iAmOwner?{owner_tabs:internalSel.length?internalSel:null}:{})}:t))
                    setEditingMemberId(null);setInviteName('');setInviteEmail('');setInvitePhone('');setAssignedPropertyIds([]);setCustomModules([]);setInternalSel([]);setShowInvite(false)
                  }} disabled={inviting} style={{padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:inviting?0.6:1}}>{inviting?'Saving…':'Save changes'}</button>
                ):addMode==='invite'?(
                  <button onClick={async ()=>{
                    if(!inviteName||!inviteEmail)return
                    setInviting(true)
                    const res = await fetch('/api/invite',{method:'POST',headers:await authHeaders(),body:JSON.stringify({name:inviteName,email:inviteEmail,role:inviteRole,phone:invitePhone,property_ids:assignedPropertyIds,custom_modules:customModules,view_only:viewOnly})})
                    const result = await res.json()
                    setInviting(false)
                    if(!res.ok){alert(result.error||'Could not send invite');return}
                    setTeam([...team,result.member]);setInviteName('');setInviteEmail('');setInvitePhone('');setAssignedPropertyIds([]);setCustomModules([]);setShowInvite(false)
                  }} disabled={inviting} style={{padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:inviting?0.6:1}}>{inviting?'Sending…':'Send invite'}</button>
                ):(
                  <button onClick={async ()=>{
                    if(!inviteName||!inviteEmail||!staffPassword)return
                    setCreating(true)
                    const res = await fetch('/api/create-staff-account',{method:'POST',headers:await authHeaders(),body:JSON.stringify({name:inviteName,email:inviteEmail,role:inviteRole,phone:invitePhone,password:staffPassword,property_ids:assignedPropertyIds,custom_modules:customModules,view_only:viewOnly})})
                    const result = await res.json()
                    setCreating(false)
                    if(!res.ok){alert(result.error||'Could not create account');return}
                    setTeam([...team,result.member]);setInviteName('');setInviteEmail('');setInvitePhone('');setStaffPassword('');setAssignedPropertyIds([]);setCustomModules([]);setShowInvite(false)
                    alert(`Account created. Share these details with ${inviteName}:\n\nEmail: ${inviteEmail}\nPassword: ${staffPassword}\nLogin at: ${SITE_HOST}/login`)
                  }} disabled={creating} style={{padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:creating?0.6:1}}>{creating?'Creating…':'Create account'}</button>
                )}
                <button onClick={()=>{setShowInvite(false);setEditingMemberId(null);setCustomModules([])}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
              </div>
            </div></div>)}
          </div>)}

          {section==='Payments'&&(<div style={{maxWidth:700}}>
            {mySub && (mySub.stripe_customer_id || mySub.billing_period === 'lifetime') && (() => {
              const lifetime = mySub.billing_period === 'lifetime'
              const yearly = mySub.billing_period === 'yearly'
              const planName = lifetime ? 'Lifetime access' : yearly ? 'NOVOURQ Annual' : 'NOVOURQ Monthly'
              const subCur = String(mySub.currency || 'GBP').toUpperCase()
              const planKey = lifetime ? 'lifetime' : yearly ? 'onetime' : 'monthly'
              const gbp = lifetime ? '£175.50 one-time' : yearly ? '£470.40 a year' : '£49 a month'
              const tail = lifetime ? ' one-time' : yearly ? ' a year' : ' a month'
              const other = planAmts[planKey]?.[subCur]
              const price = subCur === 'GBP' ? gbp : other != null ? `${subCur === 'USD' ? 'US$' : subCur === 'JMD' ? 'J$' : subCur + ' '}${other.toLocaleString('en-GB', { maximumFractionDigits: 2 })}${tail}` : `billed in ${subCur}`
              const trialing = mySub.status === 'trialing' && mySub.trial_end
              const daysLeft = trialing ? Math.max(0, Math.ceil((new Date(mySub.trial_end).getTime() - Date.now()) / 86400000)) : 0
              const when = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
              const status = lifetime ? 'Paid in full, no further payments' : (mySub.cancel_at && mySub.status !== 'canceled') ? `Cancels on ${when(mySub.cancel_at)}. You keep full access until then.` : trialing ? `Free trial, ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. First payment on ${when(mySub.trial_end)}` : mySub.status === 'active' ? 'Active' : mySub.status === 'canceled' ? 'Cancelled' : mySub.status === 'past_due' ? 'Payment overdue, please update your card' : (mySub.status || 'Active')
              return (
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
                  <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 4px'}}>Your NOVOURQ plan</h3>
                  <div style={{fontSize:13,color:'#667085',marginBottom:14}}>All modules included: Real Estate Intelligence, The Holy Trinity and the Human Intelligence Hub.</div>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',padding:'12px 14px',borderRadius:8,background:'#F4F8FD',border:'1px solid #C9DEF3'}}>
                    <div>
                      <div style={{fontSize:15,fontWeight:700,color:'#1D4E89'}}>{planName}</div>
                      <div style={{fontSize:13,color:'#344054',marginTop:2}}>{price}</div>
                      <div style={{fontSize:12,color:'#667085',marginTop:4}}>{status}</div>
                    </div>
                    {!lifetime && mySub.stripe_customer_id && (
                      <button onClick={openBilling} disabled={openingBilling} style={{padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:openingBilling?0.6:1}}>{openingBilling?'Opening…':'Manage billing'}</button>
                    )}
                  </div>
                  {!lifetime && <div style={{fontSize:12,color:'#98A2B3',marginTop:10}}>Manage billing opens a secure Stripe page where you can update your card, see invoices, change plan or cancel.</div>}
                </div>
              )
            })()}
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
                <div>
                  <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 4px'}}>Tenant payment setup</h3>
                  <div style={{fontSize:13,color:'#667085'}}>Connect your Stripe account so tenant rent, utility payments and the £75 partner fee go directly to your bank.</div>
                </div>
              </div>
              {connectOnboarded ? (
                <div style={{display:'flex',alignItems:'center',gap:8,padding:'10px 14px',borderRadius:8,background:'#ECFDF5',border:'1px solid #A7F3D0'}}>
                  <span style={{fontSize:13,fontWeight:600,color:'#10B981'}}>✓ Connected — tenant payments route to your account</span>
                </div>
              ) : (
                <div>
                  {connectAccountId && <div style={{fontSize:12,color:'#F59E0B',marginBottom:10}}>Setup started but not finished — payments won't work until this is complete.</div>}
                  <button onClick={connectStripe} disabled={connectingStripe} style={{padding:'9px 20px',borderRadius:8,border:'none',background:ACCENT,color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:connectingStripe?0.6:1}}>{connectingStripe?'Redirecting…':connectAccountId?'Finish Stripe setup':'Connect Stripe account'}</button>
                </div>
              )}
            </div>
          </div>)}

          {section==='Submissions'&&<SubmissionsPanel />}
          {section==='AI Authority'&&<AiAuthorityPanel />}
          {section==='App Access'&&<AppAccessPanel />}
          {section==='Phone Assistant'&&<PhoneAssistantPanel />}
          {section==='WhatsApp'&&<WhatsAppPanel />}
          {section==='Texts'&&<TextsPanel />}
          {section==='Voice'&&<VoicePanel />}
          {section==='Privacy & Data'&&<PrivacyPanel />}
          {section==='Currency'&&<CurrencyPanel />}

          {section==='System Messages'&&(<div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20}}>
              <div>
                <h2 style={{fontSize:20,fontWeight:700,color:'#323338',margin:'0 0 4px'}}>System Messages</h2>
                <div style={{fontSize:13,color:'#667085'}}>Platform updates, new features and announcements for the portal.</div>
              </div>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              {messages.length===0?(<div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:40,textAlign:'center',color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:8}}>🔔</div><div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>No messages yet</div><div style={{fontSize:13}}>System announcements will appear here.</div></div>):messages.map(msg=>{
                const colors:any = {success:{bg:'#ECFDF5',border:'#6EE7B7',icon:'✅',tag:'#10B981',tagBg:'#ECFDF5'},info:{bg:'#FBF4E6',border:'#93C5FD',icon:'ℹ️',tag:'#89CFF0',tagBg:'#FBF4E6'},update:{bg:'#FBF4E6',border:'#A5B4FC',icon:'🚀',tag:'#89CFF0',tagBg:'#FBF4E6'},warning:{bg:'#FFFBEB',border:'#89CFF0',icon:'⚠️',tag:'#F59E0B',tagBg:'#FFFBEB'}}
                const c = colors[msg.type]??colors.info
                return(<div key={msg.id} style={{background:c.bg,borderRadius:12,border:'1px solid '+c.border,padding:20,display:'flex',gap:14}}>
                  <span style={{fontSize:24,flexShrink:0}}>{c.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
                      <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{msg.title}</div>
                      <span style={{fontSize:10,fontWeight:700,background:c.tagBg,color:c.tag,border:'1px solid '+c.border,padding:'2px 8px',borderRadius:20,textTransform:'uppercase'}}>{msg.type}</span>
                    </div>
                    {msg.body&&<div style={{fontSize:13,color:'#344054',lineHeight:1.6}}>{msg.body}</div>}
                    <div style={{fontSize:11,color:'#98A2B3',marginTop:6}}>{new Date(msg.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</div>
                  </div>
                </div>)
              })}
            </div>
          </div>)}

        </div>
      </div>
    </div>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',color:'#98A2B3'}}>Loading...</div>}>
      <SettingsInner />
    </Suspense>
  )
}
// redeploy trigger 2026-08-24T18:32:21Z
