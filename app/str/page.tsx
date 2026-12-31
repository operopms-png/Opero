'use client'
import { cur } from '@/lib/company-currency'
import { usePropertyAllowance, isPropertyLimitError } from '@/lib/property-allowance'
import { useEffect, useState } from 'react'
import TabBanner from '@/components/TabBanner'
import { supabase, getAccountId } from '../../lib/supabase'

async function loadIntegrationStatus() {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/api/integrations/status', { headers: { Authorization: 'Bearer ' + (session?.access_token ?? '') } })
  const j = await r.json().catch(() => ({}))
  return j.data ?? null
}

import WeatherWidget from '@/components/WeatherWidget'
import { useRole, getAllowedTab, getAllowedTabs } from '@/lib/useRole'
import { downloadCsv } from '@/lib/export-csv'
import CompanyDocsPanel from '@/components/CompanyDocsPanel'
import GuestCheckins from '@/components/pm/GuestCheckins'
import DynamicDossier from '@/components/str/DynamicDossier'
import ModuleTabStrip from '@/components/ModuleTabStrip'
import RecordTab from '@/components/pm/RecordTab'
import { STR_REQUESTS, STR_INVENTORY, STR_LAUNDRY, STR_INSPECTIONS, STR_PRICING_RULES, STR_OWNER_AGREEMENTS } from '@/lib/str-record-tabs'
import { GuestsTab, DirectBookings, StrKpis, StrGlance, BookingHistory } from '@/components/str/StrTools'

const TABS = ['Home','Bookings','Guest Check-ins','Properties','Cleaning','Maintenance','Analytics','Integrations','Team','Company SOPs','Contract Templates','Reports','Expenses','Banking','Guest Comms','Dynamic Dossier','Guests','Direct Bookings','Guest Requests','Inventory','Linen & Laundry','Inspections','Pricing Rules','Owner Agreements']
const STR_SHARED_TOOLS: Record<string,string> = {
  'Tasks':'/staff-centre/tasks','Approvals':'/staff-centre/approvals','Calendar':'/staff-centre/calendar','CRM Contacts':'/staff-centre/crm',
  'Inbox':'/staff-centre/inbox','Email':'/staff-centre/email','WhatsApp & SMS':'/staff-centre/inbox','Meetings':'/staff-centre/meetings',
  'Workflows':'/staff-centre/ai-command-centre/workflows','AI Assistant':'/staff-centre/ai-command-centre','Team Management':'/settings','Portal Access':'/staff-centre/portal-access',
  'Activity Log':'/staff-centre/activity-log','Signed Documents':'/staff-centre/documents',
}
const ONBOARDING_STEPS = ['Photos added','Description written','Amenities listed','Pricing set','Calendar connected','Cleaner assigned','Check-in instructions added','Listing live']
const STR_PAGES: Record<string,string> = { 'Contractors':'/str/vendors','Service':'/str/service','CRM':'/str/crm' }
const STR_NAV_GROUPS = [
  { label: 'OVERVIEW', items: ['Home'] },
  { label: 'PORTFOLIO', items: ['Properties','Bookings','Guest Check-ins','Guests','Direct Bookings'] },
  { label: 'OPERATIONS', items: ['Cleaning','Maintenance','Guest Comms','Guest Requests','Inventory','Linen & Laundry','Inspections','Contractors','Service','CRM'] },
  { label: 'COMPLIANCE', items: ['Compliance'] },
  { label: 'REPUTATION', items: ['Reviews'] },
  { label: 'INSIGHTS', items: ['Analytics','Dynamic Dossier','Channels','Integrations','Pricing Rules'] },
  { label: 'TEAM', items: ['Team','Owners','Owner Agreements'] },
  { label: 'COMPANY', items: ['Company SOPs','Contract Templates'] },
  { label: 'FINANCE', items: ['Expenses','Banking'] },
  { label: 'REPORTS', items: ['Reports'] },
  { label: 'SHARED TOOLS', items: Object.keys(STR_SHARED_TOOLS) },
]
const lbl: React.CSSProperties = { display:'block', fontSize:13, fontWeight:500, color:'#344054', marginBottom:5 }
const inp: React.CSSProperties = { width:'100%', padding:'10px 12px', borderRadius:8, border:'1px solid #D0D5DD', fontSize:14, fontFamily:'inherit', boxSizing:'border-box' }
const STR_COMPLIANCE_TYPES = ['STL Licence / Registration','Fire Safety Certificate','Gas Safety Certificate','EPC','PAT Testing','Legionella Risk Assessment','Other']
const STR_BUSINESS_COMPLIANCE_TYPES = ['Public Liability Insurance','Business/Trading Licence','ICO Data Protection Registration','Health & Safety Policy','Other']
function strComplianceStatus(expiryDate?: string) {
  if (!expiryDate) return 'No Expiry'
  const days = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / 86400000)
  if (days < 0) return 'Expired'
  if (days <= 60) return 'Expiring Soon'
  return 'Valid'
}
const strComplianceStatusColor: Record<string,string> = { 'Expired':'#EF4444', 'Expiring Soon':'#F59E0B', 'Valid':'#10B981', 'No Expiry':'#98A2B3' }

async function uploadAttachment(file: File, folder: string): Promise<string | null> {
  const ext = file.name.split('.').pop()
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const { error } = await supabase.storage.from('pm-files').upload(path, file)
  if (error) { console.error(error); return null }
  const { data } = supabase.storage.from('pm-files').getPublicUrl(path)
  return data.publicUrl
}
function isVideoUrl(url: string) { return /\.(mp4|mov|webm|m4v)$/i.test(url) }
function parseMedia(val: string | null | undefined): string[] {
  if (!val) return []
  try { const parsed = JSON.parse(val); if (Array.isArray(parsed)) return parsed.filter(Boolean) } catch {}
  return val.startsWith('http') ? [val] : []
}

function MediaPicker({ label, urls, onChange }: { label: string; urls: string[]; onChange: (urls: string[]) => void }) {
  const [uploading, setUploading] = useState(false)
  return (
    <div>
      <label style={lbl}>{label}</label>
      {urls.length > 0 && (
        <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:8 }}>
          {urls.map((url, i) => (
            <div key={i} style={{ position:'relative' }}>
              {isVideoUrl(url)
                ? <video src={url} style={{ height:70, width:70, objectFit:'cover', borderRadius:6, display:'block' }} controls />
                : <img src={url} alt="" style={{ height:70, width:70, objectFit:'cover', borderRadius:6, display:'block' }} />
              }
              <button onClick={()=>onChange(urls.filter((_,idx)=>idx!==i))} style={{ position:'absolute', top:-6, right:-6, width:18, height:18, borderRadius:'50%', background:'#DC2626', color:'#fff', border:'2px solid #fff', fontSize:11, lineHeight:'14px', cursor:'pointer' }}>×</button>
            </div>
          ))}
        </div>
      )}
      <label style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'7px 12px', border:'1px dashed #D0D5DD', borderRadius:8, cursor:'pointer', fontSize:13, color:'#667085' }}>
        {uploading ? 'Uploading…' : '📎 Add photo/video'}
        <input type="file" accept="image/*,video/*" multiple style={{ display:'none' }} onChange={async e=>{
          const files = Array.from(e.target.files ?? [])
          if (!files.length) return
          setUploading(true)
          const uploaded = await Promise.all(files.map(f=>uploadAttachment(f,'cleaning')))
          onChange([...urls, ...uploaded.filter((u): u is string => !!u)])
          setUploading(false)
          e.target.value = ''
        }} />
      </label>
    </div>
  )
}

function Modal({ title, onClose, children }: any) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:50 }} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{ background:'#fff', borderRadius:16, padding:32, width:'100%', maxWidth:500, margin:'0 16px', maxHeight:'90vh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:24 }}>
          <h2 style={{ fontSize:18, fontWeight:600, margin:0 }}>{title}</h2>
          <button onClick={onClose} style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'#667085' }}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export default function STRPage() {
  const [tab, setTab] = useState('Home')
  useEffect(() => { const t = new URLSearchParams(window.location.search).get('tab'); if (t && TABS.includes(t)) setTab(t) }, [])
  const { role, propertyIds, loading: roleLoading } = useRole()
  const allowedTab = getAllowedTab(role, 'str')
  const allowedTabs = getAllowedTabs(role, 'str')

  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  useEffect(() => { if (allowedTab) setTab(allowedTab) }, [allowedTab])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState<string|null>(null)
  const [form, setForm] = useState<any>({})
  const [editId, setEditId] = useState<string|null>(null)
  const [saving, setSaving] = useState(false)
  const [stats, setStats] = useState({ properties:0, cleaning:0, maintenance:0, revenue:0 })
  const [extraBlocks, setExtraBlocks] = useState(0)
  const { allowance, refreshAllowance } = usePropertyAllowance()
  const isBundle = allowance.unlimited
  const [pendingSave, setPendingSave] = useState<{ table: string; data: any } | null>(null)
  const [showUpgrade, setShowUpgrade] = useState(false)
  const [upgrading, setUpgrading] = useState(false)
  const propertyLimit = allowance.limit
  const [commTemplates, setCommTemplates] = useState<any[]>([])
  const [activeTemplateKey, setActiveTemplateKey] = useState('welcome')
  const [templateDraft, setTemplateDraft] = useState('')
  const [templateSubjectDraft, setTemplateSubjectDraft] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)

  const DEFAULT_TEMPLATES: Record<string, { label: string; subject: string; body: string }> = {
    welcome: { label: 'Welcome Message', subject: 'Welcome to your stay!', body: "Hi {guest_name},\n\nWelcome! We're excited to host you.\n\nCheck-in: {check_in}\nCheck-out: {check_out}\n\nPlease don't hesitate to reach out if you need anything.\n\nBest regards" },
    checkin: { label: 'Check-in Instructions', subject: 'Your check-in details', body: "Hi {guest_name},\n\nYour check-in is coming up on {check_in}. Here's everything you need:\n\nAddress: \nWiFi: \nLockbox code: \n\nSafe travels!" },
    checkout: { label: 'Check-out Reminder', subject: 'Check-out reminder', body: "Hi {guest_name},\n\nJust a reminder that check-out is on {check_out}. Please leave the keys in the lockbox and lock up on your way out.\n\nThanks for staying with us!" },
    review: { label: 'Review Request', subject: 'How was your stay?', body: "Hi {guest_name},\n\nThanks for staying with us! If you had a great time, we'd really appreciate a review — it means a lot to our small team.\n\nHope to host you again soon!" },
  }

  function selectTemplate(key: string) {
    setActiveTemplateKey(key)
    const saved = commTemplates.find((t:any) => t.template_key === key)
    setTemplateSubjectDraft(saved?.subject ?? DEFAULT_TEMPLATES[key].subject)
    setTemplateDraft(saved?.body ?? DEFAULT_TEMPLATES[key].body)
  }

  async function saveTemplate() {
    setSavingTemplate(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const { error } = await supabase.from('guest_comm_templates').upsert({
      user_id: accountId, template_key: activeTemplateKey, subject: templateSubjectDraft, body: templateDraft, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,template_key' })
    setSavingTemplate(false)
    if (error) { alert(error.message); return }
    await loadAll()
  }

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(templateDraft)
      alert('Copied!')
    } catch {
      alert('Could not copy — select the text and copy manually.')
    }
  }
  const [bookings, setBookings] = useState<any[]>([])
  const [bookFilter, setBookFilter] = useState('all')
  const [historyBooking, setHistoryBooking] = useState<any|null>(null)
  const [properties, setProperties] = useState<any[]>([])
  const [cleaning, setCleaning] = useState<any[]>([])
  const [maintenance, setMaintenance] = useState<any[]>([])
  const [team, setTeam] = useState<any[]>([])
  const [expenses, setExpenses] = useState<any[]>([])
  const [complianceRecords, setComplianceRecords] = useState<any[]>([])
  const [complianceScope, setComplianceScope] = useState<'property'|'business'>('property')
  const [showAddCompliance, setShowAddCompliance] = useState(false)
  const [complianceForm, setComplianceForm] = useState({scope:'property',property_id:'',type:STR_COMPLIANCE_TYPES[0],reference:'',issued_date:'',expiry_date:'',notes:''})
  const [reviews, setReviews] = useState<any[]>([])
  const [showAddReview, setShowAddReview] = useState(false)
  const [reviewForm, setReviewForm] = useState({property_id:'',guest_name:'',platform:'Airbnb',rating:'',review_text:'',review_date:'',response_text:'',responded:false})
  const [editingReviewId, setEditingReviewId] = useState<string|null>(null)
  const [guestMessages, setGuestMessages] = useState<any[]>([])
  const [openBookingThread, setOpenBookingThread] = useState<any>(null)
  const [guestReply, setGuestReply] = useState('')
  const [sendingGuestReply, setSendingGuestReply] = useState(false)
  const [syncingChannels, setSyncingChannels] = useState(false)
  const [lastSyncResult, setLastSyncResult] = useState<any>(null)
  const [syncingSmoobu, setSyncingSmoobu] = useState(false)
  const [lastSmoobuSyncResult, setLastSmoobuSyncResult] = useState<any>(null)
  const [showAddExpense, setShowAddExpense] = useState(false)
  const [expForm, setExpForm] = useState({description:'',vendor:'',category:'Overhead',amount:'',date:'',status:'Unpaid',is_recurring:false,notes:''})
  const [expEditId, setExpEditId] = useState<string|null>(null)
  const [bankEditId, setBankEditId] = useState<string|null>(null)
  const [bankAccounts, setBankAccounts] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [showAddBank, setShowAddBank] = useState(false)
  const [showAddTx, setShowAddTx] = useState(false)
  const [bankForm, setBankForm] = useState({name:'',type:'Current',balance:'',currency:'GBP'})
  const [txForm, setTxForm] = useState({account:'',description:'',amount:'',type:'Income',date:'',category:'Rent',status:'Unreconciled'})
  const [bankingTab, setBankingTab] = useState('Overview')
  const [reportTab, setReportTab] = useState('P&L')
  const [integrationsRow, setIntegrationsRow] = useState<any>(null)
  const [freshWebhook, setFreshWebhook] = useState('')
  const [currentUserId, setCurrentUserId] = useState<string|null>(null)
  const [integrationInputs, setIntegrationInputs] = useState<Record<string,string>>({})
  const [integrationLoading, setIntegrationLoading] = useState<Record<string,boolean>>({})
  const [integrationMessages, setIntegrationMessages] = useState<Record<string,{type:'success'|'error',text:string}>>({})

  useEffect(() => {
    if (roleLoading) return
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.location.href = '/login'; return }
      const accountId = await getAccountId(user)
      setCurrentUserId(accountId)
      await loadAll(accountId)
      setLoading(false)
    }
    load()

    // Handle the redirect back from Xero's OAuth flow, same params
    // /integrations handles.
    const params = new URLSearchParams(window.location.search)
    if (params.get('xero_connected')) {
      setIntegrationMessages(prev => ({ ...prev, xero: { type: 'success', text: 'Xero connected!' } }))
      window.history.replaceState({}, '', window.location.pathname)
    }
    if (params.get('xero_error')) {
      setIntegrationMessages(prev => ({ ...prev, xero: { type: 'error', text: 'Could not connect to Xero. Please try again.' } }))
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [roleLoading, propertyIds])

  useEffect(() => { selectTemplate(activeTemplateKey) }, [commTemplates])

  async function loadAll(uid?: string) {
    const { data: { user } } = await supabase.auth.getUser()
    const userId = uid || (user ? await getAccountId(user) : undefined)
    // properties has a user_id column, but bookings/cleaning_tasks/
    // maintenance_tickets don't — they only relate to the
    // business via property_id, so fetch properties first and filter
    // the rest by that (same fix as the owner-portal).
    const { data: propsData } = await supabase.from('properties').select('*').eq('user_id', userId).is('ended_at', null).order('created_at', { ascending: false })
    const { data: subRow } = await supabase.from('subscriptions').select('str_extra_blocks,plan').eq('user_id', userId).single()
    setExtraBlocks((subRow as any)?.str_extra_blocks ?? 0)
    let restrictedProps = propsData ?? []
    if (propertyIds.length > 0) restrictedProps = restrictedProps.filter((p: any) => propertyIds.includes(p.id))
    const ids = restrictedProps.map((p: any) => p.id)
    const safeIds = ids.length ? ids : ['00000000-0000-0000-0000-000000000000']
    const [b, c, m, tm, ex, ct, bk, tx, ig, comp, revData, gm] = await Promise.all([
      supabase.from('bookings').select('*, properties(name)').in('property_id', safeIds).order('check_in', { ascending: false }),
      supabase.from('cleaning_tasks').select('*, properties(name)').in('property_id', safeIds).order('scheduled_date', { ascending: true }),
      supabase.from('maintenance_tickets').select('*, properties(name)').in('property_id', safeIds).order('created_at', { ascending: false }),
      supabase.from('team_members').select('*').eq('user_id', userId),
      supabase.from('office_expenses').select('*').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('guest_comm_templates').select('*').eq('user_id', userId),
      supabase.from('str_bank_accounts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('str_transactions').select('*').eq('user_id', userId).order('date', { ascending: false }),
      loadIntegrationStatus().then(data => ({ data })),
      supabase.from('str_compliance').select('*, properties(name)').eq('user_id', userId).order('expiry_date', { ascending: true }),
      supabase.from('str_reviews').select('*, properties(name)').eq('user_id', userId).order('review_date', { ascending: false }),
      supabase.from('str_guest_messages').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ])
    setCommTemplates(ct.data ?? [])
    setProperties(restrictedProps)
    setBookings(b.data ?? [])
    setCleaning(c.data ?? [])
    setMaintenance(m.data ?? [])
    setTeam(tm.data ?? [])
    setExpenses(ex.data ?? [])
    setBankAccounts(bk.data ?? [])
    setTransactions(tx.data ?? [])
    setComplianceRecords(comp.data ?? [])
    setReviews(revData.data ?? [])
    setGuestMessages(gm.data ?? [])
    setIntegrationsRow(ig.data ?? null)
    const monthKey = new Date().toISOString().slice(0, 7) // this month only, matching the label and the monthly table
    const rev = (b.data ?? []).filter((x:any) => x.status !== 'cancelled' && String(x.check_in ?? '').startsWith(monthKey)).reduce((s:number, x:any) => s + (Number(x.total_amount) || 0), 0)
    setStats({ properties:restrictedProps.length, cleaning:(c.data??[]).filter((x:any)=>x.status==='pending').length, maintenance:(m.data??[]).filter((x:any)=>x.status==='open').length, revenue:rev })
  }

  function openExpenseEdit(e: any) {
    const f: any = {}
    for (const k of Object.keys(expForm)) f[k] = e[k] ?? (typeof (expForm as any)[k] === 'boolean' ? false : '')
    f.amount = e.amount != null ? String(e.amount) : ''
    setExpForm(f); setExpEditId(e.id); setShowAddExpense(true)
  }

  async function addOfficeExpense() {
    if (!expForm.description || !expForm.amount) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const payload = { ...expForm, amount: parseFloat(expForm.amount) }
    const { error } = expEditId
      ? await supabase.from('office_expenses').update(payload).eq('id', expEditId)
      : await supabase.from('office_expenses').insert({ ...payload, user_id: accountId })
    if (error) { alert(error.message); return }
    await loadAll()
    setExpForm({description:'',vendor:'',category:'Overhead',amount:'',date:'',status:'Unpaid',is_recurring:false,notes:''})
    setExpEditId(null)
    setShowAddExpense(false)
  }

  async function deleteOfficeExpense(id: string) {
    await supabase.from('office_expenses').delete().eq('id', id)
    setExpenses(expenses.filter((x:any)=>x.id!==id))
  }

  function openBankEdit(a: any) {
    setBankForm({ name: a.name ?? '', type: a.type ?? 'Current', balance: a.balance != null ? String(a.balance) : '', currency: a.currency ?? 'GBP' })
    setBankEditId(a.id); setShowAddBank(true)
  }

  async function addBankAccount() {
    if (!bankForm.name) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const bpayload = { ...bankForm, balance: parseFloat(bankForm.balance)||0 }
    const { error } = bankEditId
      ? await supabase.from('str_bank_accounts').update(bpayload).eq('id', bankEditId)
      : await supabase.from('str_bank_accounts').insert({ ...bpayload, user_id: accountId })
    if (error) { alert(error.message); return }
    await loadAll()
    setBankForm({name:'',type:'Current',balance:'',currency:'GBP'})
    setBankEditId(null)
    setShowAddBank(false)
  }

  async function deleteBankAccount(id: string) {
    await supabase.from('str_bank_accounts').delete().eq('id', id)
    await loadAll()
  }

  async function addTransaction() {
    if (!txForm.description || !txForm.amount) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const { error } = await supabase.from('str_transactions').insert({
      account_id: txForm.account || null, description: txForm.description, amount: parseFloat(txForm.amount)||0,
      type: txForm.type, date: txForm.date || null, category: txForm.category, status: 'Unreconciled', user_id: accountId,
    })
    if (error) { alert(error.message); return }
    await loadAll()
    setTxForm({account:'',description:'',amount:'',type:'Income',date:'',category:'Rent',status:'Unreconciled'})
    setShowAddTx(false)
  }

  async function deleteTransaction(id: string) {
    await supabase.from('str_transactions').delete().eq('id', id)
    await loadAll()
  }

  async function setTransactionStatus(id: string, status: string) {
    await supabase.from('str_transactions').update({ status }).eq('id', id)
    setTransactions(transactions.map((x:any)=>x.id===id?{...x,status}:x))
  }

  // Connect/disconnect logic for the Integrations tab -- writes to the
  // same shared `integrations` table the standalone /integrations page
  // uses, so connecting here or there stays in sync rather than being
  // two divergent copies of the same feature.
  async function connectIntegration(id: string, column: string) {
    const value = integrationInputs[id]
    if (!value) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const accountId = await getAccountId(user)
    setIntegrationLoading(prev => ({ ...prev, [id]: true }))
    const extra: any = {}
    // Secret integration keys are saved encrypted through the server. The browser only keeps "saved".
    let error: { message: string } | null = null, shown: any = value
    if (column === 'smoobu_api_key' || column === 'smoobu_api_secret' || column === 'pricelabs_api_key') {
      const { data: { session } } = await supabase.auth.getSession()
      const endpoint = column === 'pricelabs_api_key' ? '/api/integrations/pricelabs-key' : '/api/integrations/smoobu-keys'
      const body = column === 'pricelabs_api_key' ? { apiKey: value } : { column, value }
      const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token ?? '') }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) error = { message: j.error || 'Could not save' }
      else { if (j.smoobu_webhook_token) { extra.smoobu_webhook_token = 'saved'; setFreshWebhook(j.smoobu_webhook_token) } shown = 'saved' }
    } else {
      const res = await supabase.from('integrations').upsert({ user_id: accountId, [column]: value }, { onConflict: 'user_id' })
      error = res.error
    }
    setIntegrationLoading(prev => ({ ...prev, [id]: false }))
    if (error) { setIntegrationMessages(prev => ({ ...prev, [id]: { type: 'error', text: error.message } })); return }
    setIntegrationMessages(prev => ({ ...prev, [id]: { type: 'success', text: 'Connected!' } }))
    setIntegrationsRow((prev: any) => ({ ...prev, [column]: shown, ...extra }))
  }

  async function disconnectIntegration(id: string, column: string) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const accountId = await getAccountId(user)
    if (column === 'pricelabs_api_key' || column === 'smoobu_api_key' || column === 'smoobu_api_secret') {
      const { data: { session } } = await supabase.auth.getSession()
      await fetch('/api/integrations/disconnect', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token ?? '') }, body: JSON.stringify({ column }) })
      if (column === 'smoobu_api_key') setFreshWebhook('')
    } else {
      await supabase.from('integrations').upsert({ user_id: accountId, [column]: null }, { onConflict: 'user_id' })
    }
    setIntegrationsRow((prev: any) => ({ ...prev, [column]: null }))
    setIntegrationInputs(prev => ({ ...prev, [id]: '' }))
  }

  async function disconnectXero() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const accountId = await getAccountId(user)
    const { data: { session } } = await supabase.auth.getSession()
    await fetch('/api/integrations/disconnect', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token ?? '') }, body: JSON.stringify({ column: 'xero' }) })
    setIntegrationsRow((prev: any) => ({ ...prev, xero_access_token: null, xero_tenant_name: null }))
  }

  async function toggleOfficeExpensePaid(id: string, status: string) {
    await supabase.from('office_expenses').update({ status }).eq('id', id)
    setExpenses(expenses.map((x:any)=>x.id===id?{...x,status}:x))
  }

  async function duplicateOfficeExpenseToNextMonth(e: any) {
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    let nextDate = null
    if (e.date) { const d = new Date(e.date); d.setMonth(d.getMonth()+1); nextDate = d.toISOString().slice(0,10) }
    const { error } = await supabase.from('office_expenses').insert({
      user_id: accountId, description: e.description, vendor: e.vendor,
      category: e.category, amount: e.amount, date: nextDate, status: 'Unpaid', is_recurring: true, notes: e.notes,
    })
    if (error) { alert(error.message); return }
    await loadAll()
  }

  // These tables relate to the business via property_id only — they have
  // no user_id column, so save() must not try to write one.
  const NO_USER_ID_TABLES = ['bookings', 'cleaning_tasks', 'maintenance_tickets']

  // assigned_to now stores a team_members.id (uuid) — resolve it back to a name for display
  function teamName(id: string | null | undefined) {
    if (!id) return null
    return team.find((m: any) => m.id === id)?.name ?? null
  }

  async function sendGuestReply() {
    if (!guestReply.trim() || !openBookingThread) return
    setSendingGuestReply(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/guest-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: JSON.stringify({ booking_id: openBookingThread.id, body: guestReply.trim() }),
    })
    const result = await res.json()
    setSendingGuestReply(false)
    if (!res.ok) { alert(result.error || 'Could not send'); return }
    if (result.skipped) { alert(result.message); return }
    setGuestReply('')
    await loadAll()
  }

  async function runChannelSync() {
    setSyncingChannels(true)
    try {
      const res = await fetch('/api/sync-ical')
      const result = await res.json()
      setLastSyncResult(result)
    } catch (e) {
      setLastSyncResult({ error: String(e) })
    }
    setSyncingChannels(false)
    await loadAll()
  }

  async function runSmoobuSyncNow() {
    setSyncingSmoobu(true)
    try {
      const res = await fetch('/api/sync-smoobu')
      const result = await res.json()
      setLastSmoobuSyncResult(result)
    } catch (e) {
      setLastSmoobuSyncResult({ error: String(e) })
    }
    setSyncingSmoobu(false)
    await loadAll()
  }

  async function save(table: string, data: any, skipLimit = false) {
    if (!skipLimit && table === 'properties' && !editId && !isBundle && allowance.used >= propertyLimit) {
      setPendingSave({ table, data }); setModal(null); setShowUpgrade(true); return
    }
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    if (editId) {
      await supabase.from(table).update({ ...data }).eq('id', editId)
    } else {
      const payload = NO_USER_ID_TABLES.includes(table) ? { ...data } : { ...data, user_id: accountId }
      const { error } = await supabase.from(table).insert([payload])
      if (error) {
        if (isPropertyLimitError(error)) { setSaving(false); setPendingSave({ table, data }); setModal(null); setShowUpgrade(true); return }
        alert(error.message); setSaving(false); return
      }
      notifyIfRelevant(table, data, accountId)
    }
    setSaving(false); setModal(null); setForm({}); setEditId(null)
    refreshAllowance()
    await loadAll()
  }

  function notifyIfRelevant(table: string, data: any, userId?: string) {
    if (!userId) return
    const propertyName = properties.find((p:any)=>p.id===data.property_id)?.name
    const configs: Record<string, { type: string; title: string }> = {
      maintenance_tickets: { type: 'maintenance', title: `New maintenance ticket: ${data.title || 'Untitled'}` },
      cleaning_tasks: { type: 'cleaning', title: `New cleaning task scheduled` },
      bookings: { type: 'booking', title: `New booking: ${data.guest_name || 'Guest'}` },
    }
    const cfg = configs[table]
    if (!cfg) return
    supabase.auth.getSession().then(({ data: { session } }) => fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({
      user_id: userId, module: 'str', type: cfg.type, title: cfg.title, property_name: propertyName, property_id: data.property_id, link: '/str',
    }) }).catch(()=>{}))
  }

  async function purchaseBlock() {
    setUpgrading(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const res = await fetch('/api/add-property-block', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token ?? ''}` },
      body: JSON.stringify({ user_id: accountId, module: 'str' }),
    })
    const json = await res.json()
    setUpgrading(false)
    if (!res.ok) { alert(json.error || 'Could not add more properties'); return }
    setShowUpgrade(false)
    await refreshAllowance()
    const queued = pendingSave
    setPendingSave(null)
    if (queued) { await save(queued.table, queued.data, true) } else { await loadAll() }
  }

  async function del(table: string, id: string) {
    if (!confirm('Delete?')) return
    await supabase.from(table).delete().eq('id', id)
    await loadAll()
  }

  function openEdit(modalName: string, record: any) {
    setForm(record); setEditId(record.id); setModal(modalName)
  }

  const today = new Date().toISOString().split('T')[0]

  // Real last-6-months revenue + occupancy, replacing the hardcoded
  // decorative charts that used to sit on Home and Analytics regardless
  // of actual bookings. Revenue/nights are bucketed by check_in month —
  // same simplification the existing P&L/Cash Flow tabs already use
  // elsewhere in this file, so it's consistent rather than a new model.
  const monthlyTrend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - (5 - i))
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const monthBookings = bookings.filter((b: any) => b.status !== 'cancelled' && b.check_in?.startsWith(key))
    const revenue = monthBookings.reduce((s: number, b: any) => s + (Number(b.total_amount) || 0), 0)
    const nights = monthBookings.reduce((s: number, b: any) => {
      if (!b.check_in || !b.check_out) return s
      const n = (new Date(b.check_out).getTime() - new Date(b.check_in).getTime()) / 86400000
      return s + Math.max(0, n)
    }, 0)
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    const availableNights = Math.max(1, properties.length) * daysInMonth
    const occupancyPct = Math.min(100, Math.round((nights / availableNights) * 100))
    return { key, label: d.toLocaleString('default', { month: 'short' }), revenue, nights, occupancyPct }
  })
  const currentOccupancyPct = monthlyTrend[monthlyTrend.length - 1]?.occupancyPct ?? 0

  // Builds an SVG polyline's points attribute from a series of values,
  // scaled into the given viewBox width/height with padding — used for
  // every "real data" line chart below instead of a fixed points string.
  function polylinePoints(values: number[], w: number, h: number, pad = 8) {
    const max = Math.max(1, ...values)
    const stepX = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0
    return values.map((v, i) => `${pad + i * stepX},${h - pad - (v / max) * (h - pad * 2)}`).join(' ')
  }

  // Endpoint for a semicircle gauge arc (center 100,80 radius 80) at a
  // given percentage — 0% = leftmost point, 100% = rightmost point.
  function gaugeArcPath(pct: number) {
    const theta = (180 * (1 - Math.min(100, Math.max(0, pct)) / 100)) * (Math.PI / 180)
    const endX = 100 + 80 * Math.cos(theta)
    const endY = 80 - 80 * Math.sin(theta)
    const largeArc = pct > 50 ? 1 : 0
    return `M 20 80 A 80 80 0 ${largeArc} 1 ${endX.toFixed(1)} ${endY.toFixed(1)}`
  }

  if (loading) return <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:"'Inter',sans-serif", color:'#98A2B3' }}>Loading...</div>

  return (
    <div style={{ minHeight:'100vh', background:'#F7F8FA', fontFamily:"'Inter',sans-serif", display:'flex' }}>
      {/* Sidebar */}
      <div style={{ width:200, background:'#fff', borderRight:'1px solid #E4E7EC', display:'none', flexDirection:'column', flexShrink:0, minHeight:'100vh', overflowY:'auto' }}>
        <div style={{ padding:'16px 16px 12px', borderBottom:'1px solid #E4E7EC', display:'flex', alignItems:'center', gap:8, background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)' }}>
          <div style={{ width:8, height:8, background:'#2F6DB5', borderRadius:'50%' }} />
          <span style={{ fontSize:14, fontWeight:700, color:'#1D4E89' }}>Vacation Rentals</span>
        </div>
        <div style={{ padding:'8px 10px' }}>
          {STR_NAV_GROUPS.map(group=>(
            <div key={group.label}>
              <div style={{ fontSize:10, fontWeight:700, color:'#98A2B3', textTransform:'uppercase', letterSpacing:'0.06em', padding:'10px 10px 4px', marginTop:8 }}>{group.label}</div>
              {group.items.map(t=>{
                const locked = !!(allowedTabs && !allowedTabs.includes(t))
                const badge = t==='Cleaning' ? cleaning.filter((c:any)=>c.status==='pending').length : t==='Maintenance' ? maintenance.filter((m:any)=>m.status==='open').length : 0
                return <button key={t} onClick={()=>{if(locked)return; if(STR_SHARED_TOOLS[t]){window.location.assign(STR_SHARED_TOOLS[t]);return;} if(STR_PAGES[t]){window.location.assign(STR_PAGES[t]);return;} if(t==='Owners'){window.location.href='/owner-portal';return;} setTab(t)}} disabled={locked} title={locked?`Your role only has access to ${allowedTab}`:undefined} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', width:'100%', padding:'8px 12px', borderRadius:6, border:tab===t&&!locked?'1px solid #2F6DB5':'1px solid transparent',background:tab===t&&!locked?'#B9D6F2':'transparent', color:locked?'#C1C9D2':tab===t?'#1D4E89':'#344054', fontSize:13, fontWeight:tab===t&&!locked?600:400, cursor:locked?'not-allowed':'pointer', fontFamily:'inherit', textAlign:'left', marginBottom:2 }}><span>{t}</span>{badge>0&&!locked&&<span style={{background:t==='Maintenance'?'#EF4444':'#F59E0B',color:'#fff',fontSize:10,fontWeight:700,borderRadius:10,padding:'1px 6px'}}>{badge}</span>}{locked&&<span style={{marginLeft:5}}>🔒</span>}</button>
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Main */}
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <div style={{padding:'10px 24px',background:'#F7F8FA',borderBottom:'1px solid #E4E7EC'}}><a href="/property" style={{fontSize:13,fontWeight:600,color:'#2F6DB5',textDecoration:'none'}}>&larr; Real Estate Intelligence</a></div>
        <ModuleTabStrip module="str" current={tab} groups={STR_NAV_GROUPS}
          locked={t=>!STR_SHARED_TOOLS[t] && !STR_PAGES[t] && !!(allowedTabs && !allowedTabs.includes(t))}
          badge={t=>t==='Cleaning'?cleaning.filter((c:any)=>c.status==='pending').length:t==='Maintenance'?maintenance.filter((m:any)=>m.status==='open').length:0}
          onSelect={t=>{ if(STR_SHARED_TOOLS[t]){ window.location.assign(STR_SHARED_TOOLS[t]); return } if(STR_PAGES[t]){ window.location.assign(STR_PAGES[t]); return } if(t==='Owners'){ window.location.href='/owner-portal'; return } setTab(t) }} />
        <div style={{ background:'#fff', borderBottom:'1px solid #E4E7EC', padding:'0 24px', height:56, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <span style={{ fontSize:13, color:'#667085' }}>Home</span>
            {tab!=='Home'&&<><span style={{ color:'#D0D5DD' }}>/</span><span style={{ fontSize:13, fontWeight:600, color:'#323338' }}>{tab}</span></>}
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            {tab==='Properties' && <span style={{ fontSize:12, color:'#98A2B3' }}>{allowance.used} / {isBundle?'Unlimited':propertyLimit} properties{!isBundle&&<span title="3 properties are included. Each extra property is £12 a month."> · 3 included, then £12/mo each</span>}</span>}
            {tab==='Bookings' && <button onClick={()=>{setModal('booking');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ New Booking</button>}
            {tab==='Properties' && (!isBundle && allowance.used >= propertyLimit
              ? <button onClick={()=>setShowUpgrade(true)} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>Add more properties</button>
              : <button onClick={()=>{setModal('property');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Property</button>)}
            {tab==='Cleaning' && <button onClick={()=>{setModal('cleaning');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ New Task</button>}
            {tab==='Maintenance' && <button onClick={()=>{setModal('maintenance');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ New Ticket</button>}
            {tab==='Compliance' && <button onClick={()=>{setEditId(null);setComplianceForm({scope:complianceScope,property_id:'',type:(complianceScope==='property'?STR_COMPLIANCE_TYPES:STR_BUSINESS_COMPLIANCE_TYPES)[0],reference:'',issued_date:'',expiry_date:'',notes:''});setShowAddCompliance(true)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add record</button>}
            {tab==='Reviews' && <button onClick={()=>{setEditingReviewId(null);setReviewForm({property_id:'',guest_name:'',platform:'Airbnb',rating:'',review_text:'',review_date:'',response_text:'',responded:false});setShowAddReview(true)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Log Review</button>}
            {tab==='Team' && <button onClick={()=>{setModal('team');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Member</button>}
          </div>
        </div>

        <TabBanner module="str" name={tab} />

        <div style={{ flex:1, padding:24, overflowY:'auto' }}>

        {tab==='Home' && (
          <div>
            <StrGlance userId={currentUserId||''} bookings={bookings} maintenance={maintenance} reviews={reviews} go={setTab} />
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:16 }}>
              <div style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}><div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>Properties</div><div style={{ fontSize:28, fontWeight:800, color:'#2F6DB5' }}>{stats.properties}</div><div style={{ fontSize:12, color:'#98A2B3', marginTop:4 }}>Total active</div></div>
              <div style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}><div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>Cleaning Tasks</div><div style={{ fontSize:28, fontWeight:800, color:'#10B981' }}>{stats.cleaning}</div><div style={{ fontSize:12, color:'#98A2B3', marginTop:4 }}>Pending today</div></div>
              <div style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}><div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>Maintenance</div><div style={{ fontSize:28, fontWeight:800, color:'#F59E0B' }}>{stats.maintenance}</div><div style={{ fontSize:12, color:'#98A2B3', marginTop:4 }}>Open tickets</div></div>
              <div style={{ background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)', border:'1px solid #C9DEF3', borderRadius:12, padding:'20px 24px' }}><div style={{ fontSize:11, fontWeight:600, color:'#1D4E89', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>Revenue</div><div style={{ fontSize:28, fontWeight:800, color:'#1D4E89' }}>{cur()}{stats.revenue.toLocaleString()}</div><div style={{ fontSize:12, color:'#1D4E89', marginTop:4 }}>This month</div></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}>
                <div style={{ fontSize:14, fontWeight:600, color:'#323338', marginBottom:4 }}>Revenue Trends</div>
                <svg viewBox="0 0 300 80" style={{ width:'100%' }}>
                  <polyline points={polylinePoints(monthlyTrend.map(m=>m.revenue), 300, 65)} fill="none" stroke="#2F6DB5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                  {monthlyTrend.map((m,i)=>(<text key={m.key} x={8+(i*(284/(monthlyTrend.length-1||1)))} y={78} fontSize="8" fill="#98A2B3">{m.label}</text>))}
                </svg>
              </div>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}>
                <div style={{ fontSize:14, fontWeight:600, color:'#323338', marginBottom:4 }}>Occupancy Trends</div>
                <svg viewBox="0 0 300 80" style={{ width:'100%' }}>
                  {monthlyTrend.map((m,i)=>{
                    const x = 10+(i*47)
                    const h = Math.max(2,(m.occupancyPct/100)*60)
                    return <rect key={m.key} x={x} y={75-h} width={30} height={h} rx="3" fill={i===monthlyTrend.length-1?'#2F6DB5':'#89CFF0'}/>
                  })}
                  {monthlyTrend.map((m,i)=>(<text key={m.key} x={15+(i*47)} y={79} fontSize="8" fill="#98A2B3">{m.label}</text>))}
                </svg>
              </div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}>
                <div style={{ fontSize:14, fontWeight:600, color:'#323338', marginBottom:14 }}>Upcoming Check-ins</div>
                {bookings.filter(b=>b.check_in>=today && b.status!=='cancelled').slice(0,5).length===0 ? <div style={{ color:'#98A2B3', fontSize:13 }}>No upcoming check-ins</div> :
                bookings.filter(b=>b.check_in>=today && b.status!=='cancelled').slice(0,5).map(b=>(<div key={b.id} style={{ display:'flex', justifyContent:'space-between', padding:'10px 0', borderBottom:'1px solid #F2F4F7', fontSize:13 }}><div><div style={{ fontWeight:500, color:'#323338' }}>{b.guest_name??'Guest'}</div><div style={{ fontSize:11, color:'#667085' }}>{b.properties?.name} · {b.check_in}</div></div><span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:'#D1FAE5', color:'#059669' }}>Check-in</span></div>))}
              </div>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}>
                <div style={{ fontSize:14, fontWeight:600, color:'#323338', marginBottom:14 }}>Recent Bookings</div>
                {bookings.slice(0,5).length===0 ? <div style={{ color:'#98A2B3', fontSize:13 }}>No bookings yet</div> :
                bookings.slice(0,5).map(b=>(<div key={b.id} style={{ display:'flex', justifyContent:'space-between', padding:'10px 0', borderBottom:'1px solid #F2F4F7', fontSize:13 }}><div><div style={{ fontWeight:500, color:'#323338' }}>{b.guest_name??'Guest'}</div><div style={{ fontSize:11, color:'#667085' }}>{b.properties?.name}</div></div><span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:b.status==='confirmed'?'#D1FAE5':'#F3F4F6', color:b.status==='confirmed'?'#059669':'#6B7280' }}>{b.status}</span></div>))}
              </div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginTop:16 }}>
              <WeatherWidget />
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}>
                <div style={{ fontSize:14, fontWeight:600, color:'#323338', marginBottom:14 }}>Quick Stats</div>
                <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Avg nightly rate</span><span style={{ fontWeight:600, color:'#323338' }}>{cur()}{properties.length>0?Math.round(properties.reduce((s:number,p:any)=>s+(p.nightly_rate??0),0)/properties.length):0}</span></div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Total bookings</span><span style={{ fontWeight:600, color:'#323338' }}>{bookings.length}</span></div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Confirmed</span><span style={{ fontWeight:600, color:'#10B981' }}>{bookings.filter((b:any)=>b.status==='confirmed').length}</span></div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Cancelled</span><span style={{ fontWeight:600, color:'#EF4444' }}>{bookings.filter((b:any)=>b.status==='cancelled').length}</span></div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Cleaning pending</span><span style={{ fontWeight:600, color:'#F59E0B' }}>{cleaning.filter((c:any)=>c.status==='pending').length}</span></div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Open maintenance</span><span style={{ fontWeight:600, color:'#2F6DB5' }}>{maintenance.filter((m:any)=>m.status==='open').length}</span></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab==='Guest Check-ins' && <GuestCheckins />}
        {tab==='Guests' && <GuestsTab userId={currentUserId||''} bookings={bookings} />}
        {tab==='Direct Bookings' && <DirectBookings propertyIds={properties.map((p:any)=>p.id)} properties={properties} />}
        {tab==='Guest Requests' && <RecordTab cfg={STR_REQUESTS} userId={currentUserId||''} properties={properties} />}
        {tab==='Inventory' && <RecordTab cfg={STR_INVENTORY} userId={currentUserId||''} properties={properties} />}
        {tab==='Linen & Laundry' && <RecordTab cfg={STR_LAUNDRY} userId={currentUserId||''} properties={properties} />}
        {tab==='Inspections' && <RecordTab cfg={STR_INSPECTIONS} userId={currentUserId||''} properties={properties} />}
        {tab==='Pricing Rules' && <RecordTab cfg={STR_PRICING_RULES} userId={currentUserId||''} properties={properties} />}
        {tab==='Owner Agreements' && <RecordTab cfg={STR_OWNER_AGREEMENTS} userId={currentUserId||''} properties={properties} />}

        {tab==='Bookings' && (
          <div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:14 }}>
            {[['all','All bookings'],['new','New reservations'],['confirmed','Confirmed'],['pending','Pending'],['cancelled','Cancelled']].map(([k,l])=>{
              const f = (b:any) => k==='all' ? true : k==='new' ? (b.created_at && b.created_at >= new Date(Date.now()-7*864e5).toISOString()) : k==='cancelled' ? String(b.status).toLowerCase().startsWith('cancel') : String(b.status).toLowerCase()===k
              return <button key={k} onClick={()=>setBookFilter(k)} style={{ padding:'6px 12px', borderRadius:20, fontSize:13, fontFamily:'inherit', cursor:'pointer', border:bookFilter===k?'1px solid #2F6DB5':'1px solid #D0D5DD', background:bookFilter===k?'#DCE9F8':'#fff', color:bookFilter===k?'#1D4E89':'#475467', fontWeight:bookFilter===k?600:400 }}>{l} ({bookings.filter(f).length})</button>
            })}
          </div>
          <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', overflow:'hidden' }}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr 100px 130px', padding:'12px 20px', background:'#F9FAFB', borderBottom:'1px solid #E4E7EC', fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase' }}>
              <span>Guest</span><span>Property</span><span>Check In</span><span>Check Out</span><span>Status</span><span></span>
            </div>
            {bookings.length===0 ? <div style={{ textAlign:'center', padding:60, color:'#98A2B3', fontSize:14 }}>No bookings yet</div> :
            bookings.filter((b:any)=>bookFilter==='all' ? true : bookFilter==='new' ? (b.created_at && b.created_at >= new Date(Date.now()-7*864e5).toISOString()) : bookFilter==='cancelled' ? String(b.status).toLowerCase().startsWith('cancel') : String(b.status).toLowerCase()===bookFilter).map(b=>(<div key={b.id} style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr 100px 130px', padding:'14px 20px', borderBottom:'1px solid #F2F4F7', fontSize:13, color:'#344054', alignItems:'center' }}>
              <span style={{ fontWeight:500, color:'#323338' }}>{b.guest_name??'—'}</span>
              <span>{b.properties?.name??'—'}</span>
              <span>{b.check_in??'—'}</span>
              <span>{b.check_out??'—'}</span>
              <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:b.status==='confirmed'?'#D1FAE5':'#F3F4F6', color:b.status==='confirmed'?'#059669':'#6B7280' }}>{b.status}</span>
              <div style={{ display:'flex', gap:6 }}>
                <button onClick={()=>openEdit('booking',b)} style={{ fontSize:11, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'3px 8px', cursor:'pointer' }}>Edit</button>
                <button onClick={()=>setHistoryBooking(b)} style={{ fontSize:11, color:'#475467', background:'none', border:'1px solid #D0D5DD', borderRadius:6, padding:'3px 8px', cursor:'pointer' }}>History</button>
                <button onClick={()=>del('bookings',b.id)} style={{ fontSize:11, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>×</button>
              </div>
            </div>))}
          </div>
          {historyBooking && <BookingHistory userId={currentUserId||''} booking={historyBooking} onClose={()=>setHistoryBooking(null)} />}
          </div>
        )}

        {tab==='Properties' && (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:16 }}>
            {properties.length===0 ? <div style={{ color:'#98A2B3', fontSize:14 }}>No properties yet</div> :
            properties.map(p=>(<div key={p.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}>
              <div style={{ fontWeight:600, fontSize:15, color:'#323338', marginBottom:4 }}>{p.name}</div>
              <div style={{ fontSize:13, color:'#667085', marginBottom:8 }}>{p.address}</div>
              <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:'#D1FAE5', color:'#059669' }}>active</span>
              {p.amenities && <div style={{ fontSize:12, color:'#667085', marginTop:8 }}>{p.amenities}</div>}
              <div style={{ fontSize:12, color:'#98A2B3', marginTop:6 }}>Onboarding: {Object.values(p.onboarding||{}).filter(Boolean).length} of {ONBOARDING_STEPS.length} done</div>
              <div style={{ display:'flex', gap:8, marginTop:12 }}>
                <button onClick={()=>openEdit('property',p)} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                <button onClick={()=>del('properties',p.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer', padding:0 }}>Delete</button>
              </div>
            </div>))}
          </div>
        )}

        {tab==='Cleaning' && (
          <div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:14, marginBottom:20 }}>
              {[{label:'Total Tasks',value:cleaning.length,color:'#323338'},{label:'Pending',value:cleaning.filter(t=>t.status==='pending').length,color:'#F59E0B'},{label:'Completed',value:cleaning.filter(t=>t.status==='completed').length,color:'#10B981'}].map((c:any)=>(
                <div key={c.label} style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}><div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>{c.label}</div><div style={{ fontSize:28, fontWeight:800, color:c.color }}>{c.value}</div></div>
              ))}
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {cleaning.length===0 ? <div style={{ textAlign:'center', padding:60, color:'#98A2B3', fontSize:14 }}>No cleaning tasks yet</div> :
              cleaning.map((t:any)=>{
                const before = parseMedia(t.before_media)
                const after = parseMedia(t.after_media)
                return (<div key={t.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'grid', gridTemplateColumns:'1fr 1fr 1fr auto auto auto auto', alignItems:'center', gap:12 }}>
                <span style={{ fontWeight:500, color:'#323338' }}>{t.properties?.name??'—'}</span>
                <span style={{ fontSize:13, color:'#667085' }}>{t.scheduled_date??'—'}</span>
                <span style={{ fontSize:13, color:'#667085' }}>{teamName(t.assigned_to)??'Unassigned'}</span>
                <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:t.status==='completed'?'#D1FAE5':t.status==='in_progress'?'#FEF3C7':'#DBEAFE', color:t.status==='completed'?'#059669':t.status==='in_progress'?'#D97706':'#2563EB' }}>{t.status??'pending'}</span>
                <div style={{ display:'flex', gap:3 }}>
                  {[...before.slice(0,2), ...after.slice(0,2)].map((url,i)=>(
                    isVideoUrl(url)
                      ? <video key={i} src={url} style={{ height:32, width:32, objectFit:'cover', borderRadius:4, cursor:'pointer' }} onClick={()=>window.open(url,'_blank')} />
                      : <img key={i} src={url} alt="" style={{ height:32, width:32, objectFit:'cover', borderRadius:4, cursor:'pointer' }} onClick={()=>window.open(url,'_blank')} />
                  ))}
                </div>
                <button onClick={()=>openEdit('cleaning',t)} style={{ fontSize:11, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'3px 8px', cursor:'pointer' }}>Edit</button>
                <button onClick={()=>del('cleaning_tasks',t.id)} style={{ fontSize:18, color:'#D1D5DB', background:'none', border:'none', cursor:'pointer' }}>×</button>
              </div>)})}
            </div>
          </div>
        )}

        {tab==='Maintenance' && (
          <div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:20 }}>
              {[{label:'Total',value:maintenance.length,color:'#323338'},{label:'Open',value:maintenance.filter(m=>m.status==='open').length,color:'#2F6DB5'},{label:'In Progress',value:maintenance.filter(m=>m.status==='in_progress').length,color:'#F59E0B'},{label:'Urgent',value:maintenance.filter(m=>m.priority==='urgent').length,color:'#EF4444'}].map((c:any)=>(
                <div key={c.label} style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}><div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>{c.label}</div><div style={{ fontSize:28, fontWeight:800, color:c.color }}>{c.value}</div></div>
              ))}
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {maintenance.length===0 ? <div style={{ textAlign:'center', padding:60, color:'#98A2B3', fontSize:14 }}>No maintenance tickets</div> :
              maintenance.map((m:any)=>{
                const priColor=m.priority==='urgent'?'#EF4444':m.priority==='high'?'#F59E0B':'#2F6DB5'
                const priBg=m.priority==='urgent'?'#FEE2E2':m.priority==='high'?'#FEF3C7':'#EAF3FC'
                return(<div key={m.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'grid', gridTemplateColumns:'1fr auto auto auto auto', alignItems:'center', gap:12 }}>
                  <div><div style={{ fontWeight:600, fontSize:14, color:'#323338', marginBottom:2 }}>{m.title}</div><div style={{ fontSize:12, color:'#667085' }}>{m.properties?.name}{teamName(m.assigned_to)?` · ${teamName(m.assigned_to)}`:''}</div></div>
                  <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:priBg, color:priColor, textTransform:'uppercase' }}>{m.priority}</span>
                  <select value={m.status} onChange={async e=>{await supabase.from('maintenance_tickets').update({status:e.target.value}).eq('id',m.id);loadAll()}} style={{ padding:'6px 10px', borderRadius:8, border:'1px solid #E4E7EC', fontSize:13, fontFamily:'inherit' }}>
                    <option value="open">Open</option><option value="in_progress">In Progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
                  </select>
                  <button onClick={()=>openEdit('maintenance',m)} style={{ fontSize:11, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'3px 8px', cursor:'pointer' }}>Edit</button>
                  <button onClick={()=>del('maintenance_tickets',m.id)} style={{ fontSize:18, color:'#D1D5DB', background:'none', border:'none', cursor:'pointer' }}>×</button>
                </div>)
              })}
            </div>
          </div>
        )}

        {tab==='Team' && (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {team.length===0 ? <div style={{ textAlign:'center', padding:60, color:'#98A2B3', fontSize:14 }}>No team members yet</div> :
            team.map((m:any)=>(<div key={m.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
              <div style={{ width:40, height:40, borderRadius:'50%', background:'#EAF3FC', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:700, fontSize:15, color:'#2F6DB5' }}>{m.name.charAt(0)}</div>
              <div style={{ flex:1 }}><div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{m.name}</div><div style={{ fontSize:12, color:'#667085', textTransform:'capitalize' }}>{m.role}</div></div>
              <button onClick={()=>openEdit('team',m)} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
              <button onClick={()=>del('team_members',m.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Remove</button>
            </div>))}
          </div>
        )}

        {tab==='Company SOPs' && <CompanyDocsPanel category="sop" />}
        {tab==='Contract Templates' && <CompanyDocsPanel category="contract_template" />}

        {tab==='Dynamic Dossier' && <DynamicDossier />}

        {tab==='Analytics' && (
          <div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:14, marginBottom:24 }}>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}><div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8 }}>Total Revenue</div><div style={{ fontSize:24, fontWeight:800, color:'#323338' }}>{cur()}{stats.revenue.toLocaleString()}</div><svg viewBox="0 0 200 50" style={{ width:'100%', marginTop:8 }}><polyline points={polylinePoints(monthlyTrend.map(m=>m.revenue),200,50)} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px' }}><div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8 }}>Total Bookings</div><div style={{ fontSize:24, fontWeight:800, color:'#323338' }}>{bookings.filter(b=>b.status!=='cancelled').length}</div><svg viewBox="0 0 200 50" style={{ width:'100%', marginTop:8 }}><polyline points={polylinePoints(monthlyTrend.map(m=>m.nights),200,50)} fill="none" stroke="#2F6DB5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #FEE2E2', padding:'20px 24px' }}><div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8 }}>Cancellations</div><div style={{ fontSize:24, fontWeight:800, color:'#EF4444' }}>{bookings.filter(b=>b.status==='cancelled').length}</div><svg viewBox="0 0 200 50" style={{ width:'100%', marginTop:8 }}><polyline points={polylinePoints(Array.from({length:6},(_,i)=>bookings.filter((b:any)=>b.status==='cancelled'&&b.check_in?.startsWith(monthlyTrend[i]?.key)).length),200,50)} fill="none" stroke="#FCA5A5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 4"/></svg></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'24px' }}>
                <div style={{ fontSize:15, fontWeight:600, color:'#323338', marginBottom:16 }}>Occupancy</div>
                <svg viewBox="0 0 200 110" style={{ width:'100%', maxWidth:240, display:'block', margin:'0 auto' }}>
                  <path d="M 20 80 A 80 80 0 0 1 180 80" fill="none" stroke="#F3F4F6" strokeWidth="16" strokeLinecap="round"/>
                  <path d={gaugeArcPath(currentOccupancyPct)} fill="none" stroke="#2F6DB5" strokeWidth="16" strokeLinecap="round"/>
                  <text x="18" y="98" fontSize="10" fill="#9CA3AF">0%</text><text x="88" y="18" fontSize="10" fill="#9CA3AF">50%</text><text x="172" y="98" fontSize="10" fill="#9CA3AF">100%</text>
                  <text x="100" y="100" fontSize="18" fontWeight="bold" fill="#2F6DB5" textAnchor="middle">{currentOccupancyPct}%</text>
                </svg>
              </div>
              <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'24px' }}>
                <div style={{ fontSize:15, fontWeight:600, color:'#323338', marginBottom:16 }}>Revenue & Occupancy</div>
                <svg viewBox="0 0 300 120" style={{ width:'100%' }}>
                  <polyline points={polylinePoints(monthlyTrend.map(m=>m.revenue),300,120,10)} fill="none" stroke="#2F6DB5" strokeWidth="2"/>
                  <polyline points={polylinePoints(monthlyTrend.map(m=>m.occupancyPct),300,120,10)} fill="none" stroke="#10B981" strokeWidth="2" strokeDasharray="5 3"/>
                  {monthlyTrend.map((m,i)=>(<text key={m.key} x={10+(i*52)} y={118} fontSize="8" fill="#9CA3AF" textAnchor="middle">{m.label}</text>))}
                </svg>
              </div>
            </div>
          </div>
        )}

        {tab==='Channels' && (() => {
          const CHANNEL_DEFS = [
            { key:'airbnb_ical_url', name:'Airbnb', logo:'🏠', color:'#ff5a5f', bg:'#fff1f2' },
            { key:'vrbo_ical_url', name:'VRBO', logo:'🏡', color:'#1e6ef4', bg:'#EAF3FC' },
            { key:'booking_ical_url', name:'Booking.com', logo:'🌐', color:'#003580', bg:'#EAF3FC' },
          ]
          const threads = bookings.filter((b:any)=>guestMessages.some((m:any)=>m.booking_id===b.id))
            .map((b:any)=>{
              const msgs = guestMessages.filter((m:any)=>m.booking_id===b.id)
              const last = msgs[0]
              return { booking:b, lastMessage:last?.message, lastAt:last?.created_at, unread: last?.sender==='guest' }
            })
            .sort((a:any,b:any)=>new Date(b.lastAt).getTime()-new Date(a.lastAt).getTime())
          const unreadCount = threads.filter((t:any)=>t.unread).length

          return (
          <div>
            <div style={{fontSize:14,fontWeight:700,color:'#323338',marginBottom:12}}>Channel Status</div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:16}}>
              {CHANNEL_DEFS.map(ch=>{
                const connectedCount = properties.filter((p:any)=>p[ch.key]).length
                return (
                  <div key={ch.key} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 20px',display:'flex',alignItems:'center',gap:14}}>
                    <div style={{width:40,height:40,borderRadius:10,background:ch.bg,display:'flex',alignItems:'center',justifyContent:'center',fontSize:20}}>{ch.logo}</div>
                    <div style={{flex:1}}>
                      <div style={{fontSize:13,fontWeight:600,color:'#323338'}}>{ch.name}</div>
                      <div style={{fontSize:12,color:connectedCount>0?'#10B981':'#98A2B3'}}>{connectedCount>0?`${connectedCount} propert${connectedCount===1?'y':'ies'} connected`:'Not connected'}</div>
                    </div>
                  </div>
                )
              })}
              {(()=>{
                const smoobuConnected = !!integrationsRow?.smoobu_api_key
                const smoobuMapped = properties.filter((p:any)=>p.smoobu_apartment_id).length
                return (
                  <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 20px',display:'flex',alignItems:'center',gap:14}}>
                    <div style={{width:40,height:40,borderRadius:10,background:'#E6F5FC',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20}}>🗓️</div>
                    <div style={{flex:1}}>
                      <div style={{fontSize:13,fontWeight:600,color:'#323338'}}>Smoobu</div>
                      <div style={{fontSize:12,color:smoobuConnected&&smoobuMapped>0?'#10B981':'#98A2B3'}}>{!smoobuConnected?'Not connected (see Integrations)':smoobuMapped>0?`${smoobuMapped} propert${smoobuMapped===1?'y':'ies'} mapped`:'Connected, no properties mapped yet'}</div>
                    </div>
                  </div>
                )
              })()}
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:12,marginBottom:8}}>
              {lastSyncResult&&!lastSyncResult.error&&<span style={{fontSize:12,color:'#98A2B3'}}>iCal: {lastSyncResult.synced?.length ?? 0} property/channel pairs checked</span>}
              {lastSyncResult?.error&&<span style={{fontSize:12,color:'#DC2626'}}>iCal sync failed: {lastSyncResult.error}</span>}
              <button onClick={runChannelSync} disabled={syncingChannels} style={{padding:'8px 18px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:syncingChannels?0.6:1}}>{syncingChannels?'Syncing…':'⟳ Sync iCal Now'}</button>
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:12,marginBottom:24}}>
              {lastSmoobuSyncResult&&!lastSmoobuSyncResult.error&&<span style={{fontSize:12,color:'#98A2B3'}}>Smoobu: {lastSmoobuSyncResult.synced?.reduce((s:number,r:any)=>s+(r.bookings??0),0) ?? 0} bookings, {lastSmoobuSyncResult.synced?.reduce((s:number,r:any)=>s+(r.messages??0),0) ?? 0} messages checked</span>}
              {lastSmoobuSyncResult?.error&&<span style={{fontSize:12,color:'#DC2626'}}>Smoobu sync failed: {lastSmoobuSyncResult.error}</span>}
              <button onClick={runSmoobuSyncNow} disabled={syncingSmoobu} style={{padding:'8px 18px',borderRadius:8,border:'none',background:'#0084C7',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:syncingSmoobu?0.6:1}}>{syncingSmoobu?'Syncing…':'⟳ Sync Smoobu Now'}</button>
            </div>
            <div style={{fontSize:11,color:'#98A2B3',marginBottom:24,marginTop:-14}}>iCal runs automatically every 2 hours (booking dates only). Smoobu runs every 30 minutes (real bookings + guest messages that relay into their actual Airbnb/Booking.com chat).</div>

            {lastSmoobuSyncResult?.synced?.some((r:any)=>r.debug)&&(
              <div style={{background:'#FFFBEB',border:'1px solid #89CFF0',borderRadius:10,padding:16,marginBottom:24,fontSize:12,color:'#92400E'}}>
                <div style={{fontWeight:700,marginBottom:8}}>Smoobu sync details (temporary, for debugging)</div>
                {lastSmoobuSyncResult.synced.filter((r:any)=>r.debug).map((r:any,i:number)=>(
                  <div key={i} style={{marginBottom:8}}>
                    <div>Property mapped to Smoobu apartment ID(s): <strong>{r.debug.mappedApartmentIds.join(', ')||'(none)'}</strong></div>
                    <div>Total bookings Smoobu returned: <strong>{r.debug.totalBookingsFromSmoobu}</strong> (Smoobu says total_items: {r.debug.totalItemsAccordingToSmoobu})</div>
                    <div>Apartment ID(s) actually seen in those bookings: <strong>{r.debug.apartmentIdsSeenInResponse.join(', ')||'(none — Smoobu returned zero bookings)'}</strong></div>
                    <div>Message threads Smoobu returned: <strong>{r.debug.totalThreadsFromSmoobu}</strong></div>
                    {r.debug.threadsSkippedNoBooking>0&&<div>Threads skipped (no matching booking, even after direct fetch): <strong>{r.debug.threadsSkippedNoBooking}</strong></div>}
                    {r.debug.threadErrors?.length>0&&<div style={{marginTop:6}}>Sample errors:<br/>{r.debug.threadErrors.map((e:string,j:number)=><span key={j}>— {e}<br/></span>)}</div>}
                  </div>
                ))}
              </div>
            )}

            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:2}}>
              <div style={{fontSize:14,fontWeight:700,color:'#323338'}}>Guest Messages {unreadCount>0&&<span style={{marginLeft:6,background:'#DC2626',color:'#fff',fontSize:11,fontWeight:700,borderRadius:10,padding:'2px 8px'}}>{unreadCount} unread</span>}</div>
              <select onChange={e=>{ if(!e.target.value)return; const b=bookings.find((bk:any)=>bk.id===e.target.value); if(b)setOpenBookingThread(b); e.target.value='' }} style={{...inp,width:220,fontSize:12,padding:'6px 10px'}} defaultValue="">
                <option value="" disabled>+ Message a guest…</option>
                {bookings.filter((b:any)=>b.guest_email).map((b:any)=><option key={b.id} value={b.id}>{b.guest_name||'Guest'} — {b.properties?.name}</option>)}
              </select>
            </div>
            <div style={{fontSize:12,color:'#98A2B3',marginBottom:16}}>Real email to/from each guest's own address — not synced with Airbnb/Booking.com's own in-app messaging, which needs official platform partner access.</div>

            <div style={{display:'flex',gap:16,height:480}}>
              <div style={{width:320,background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,overflowY:'auto' as const}}>
                {threads.length===0?(
                  <div style={{textAlign:'center' as const,padding:40,color:'#98A2B3',fontSize:13}}>No guest messages yet.</div>
                ):threads.map((t:any)=>(
                  <div key={t.booking.id} onClick={()=>setOpenBookingThread(t.booking)} style={{padding:'12px 16px',borderBottom:'1px solid #F2F4F7',cursor:'pointer',background:openBookingThread?.id===t.booking.id?'#EAF3FC':'transparent'}}>
                    <div style={{display:'flex',justifyContent:'space-between'}}>
                      <span style={{fontSize:13,fontWeight:t.unread?700:500,color:'#323338'}}>{t.booking.guest_name||'Guest'}</span>
                      {t.unread&&<div style={{width:7,height:7,borderRadius:'50%',background:'#2F6DB5',marginTop:4}}/>}
                    </div>
                    <div style={{fontSize:11,color:'#667085'}}>{t.booking.properties?.name??'—'}</div>
                    <div style={{fontSize:12,color:t.unread?'#344054':'#98A2B3',whiteSpace:'nowrap' as const,overflow:'hidden',textOverflow:'ellipsis',marginTop:2}}>{t.lastMessage}</div>
                  </div>
                ))}
              </div>
              <div style={{flex:1,background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,display:'flex',flexDirection:'column' as const}}>
                {!openBookingThread?(
                  <div style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center',color:'#98A2B3',fontSize:13}}>Select a conversation</div>
                ):(
                  <>
                    <div style={{padding:'14px 20px',borderBottom:'1px solid #E4E7EC'}}>
                      <div style={{fontSize:14,fontWeight:700,color:'#323338'}}>{openBookingThread.guest_name||'Guest'}</div>
                      <div style={{fontSize:12,color:'#667085'}}>{openBookingThread.properties?.name??'—'} · {openBookingThread.guest_email}</div>
                    </div>
                    <div style={{flex:1,overflowY:'auto' as const,padding:20,display:'flex',flexDirection:'column' as const,gap:10}}>
                      {guestMessages.filter((m:any)=>m.booking_id===openBookingThread.id).slice().reverse().map((m:any)=>{
                        const isOutbound = m.sender==='staff'||m.sender==='ai'
                        return (
                        <div key={m.id} style={{alignSelf:isOutbound?'flex-end':'flex-start',maxWidth:'65%'}}>
                          <div style={{background:m.sender==='ai'?'#EAF3FC':isOutbound?'#2F6DB5':'#F2F4F7',color:m.sender==='ai'?'#2F6DB5':isOutbound?'#fff':'#323338',border:m.sender==='ai'?'1px solid #2F6DB5':'none',borderRadius:12,padding:'10px 14px',fontSize:13}}>{m.message}</div>
                          <div style={{fontSize:10,color:'#98A2B3',marginTop:3,textAlign:isOutbound?'right' as const:'left' as const}}>{m.sender==='ai'?'🤖 AI Receptionist':m.sender==='staff'?'You':openBookingThread.guest_name} · {new Date(m.created_at).toLocaleString()}</div>
                        </div>
                        )
                      })}
                    </div>
                    <div style={{borderTop:'1px solid #E4E7EC',padding:14,display:'flex',gap:10}}>
                      <input value={guestReply} onChange={e=>setGuestReply(e.target.value)} onKeyDown={e=>e.key==='Enter'&&sendGuestReply()} placeholder="Type a reply…" style={{...inp,flex:1}}/>
                      <button onClick={sendGuestReply} disabled={sendingGuestReply||!guestReply.trim()} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:sendingGuestReply||!guestReply.trim()?0.6:1}}>Send</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          )
        })()}

        {tab==='Integrations' && (
          <div>
            <p style={{ color:'#667085', fontSize:14, marginBottom:8 }}>Connect your tools to get the most out of the portal.</p>
            <p style={{ color:'#98A2B3', fontSize:13, marginBottom:20 }}>Looking for Airbnb/VRBO/Booking.com calendar sync, or linking a property to Smoobu? Both are set per-property now — open a property under <strong>Properties</strong> and scroll down, since each listing/apartment has its own iCal link or Smoobu ID.</p>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))', gap:16 }}>
              {[
                { id:'xero', name:'Xero', desc:'Sync contacts and financial data with your Xero accounting. Connect your organisation to keep bookkeeping in sync automatically.', logo:'📗', color:'#13B5EA', bg:'#E8FAFF', oauth:true },
                { id:'pricelabs', name:'PriceLabs', desc:'Dynamic pricing recommendations. Connect your account to see live pricing data for all your properties.', logo:'📊', color:'#1a56db', bg:'#EAF3FC', column:'pricelabs_api_key', placeholder:'Enter your PriceLabs API key', docsUrl:'https://pricelabs.co/users/api_keys', docsLabel:'Get your API key →' },
                { id:'stripe', name:'Stripe', desc:'Process payments and subscriptions. Already configured.', logo:'💳', color:'#635bff', bg:'#f5f3ff', builtIn:true },
                { id:'smoobu', name:'Smoobu', desc:'Pull real bookings and guest messages from your Smoobu account — messages relay into the guest\'s actual Airbnb/Booking.com chat, not just email.', logo:'🗓️', color:'#0084C7', bg:'#E6F5FC', column:'smoobu_api_key', placeholder:'Enter your Smoobu API key', docsUrl:'https://login.smoobu.com/en/settings/api', docsLabel:'Get your API key →' },
                { id:'paypal', name:'PayPal', desc:'Accept PayPal and PayPal.me payments from guests and owners.', logo:'🅿️', color:'#003087', bg:'#EAF3FC', column:'paypal_client_id', placeholder:'Enter your PayPal Client ID', docsUrl:'https://developer.paypal.com/dashboard/', docsLabel:'Get your Client ID →' },
              ].map(int => {
                const isConnected = int.builtIn || (int.oauth ? !!integrationsRow?.xero_access_token : (int.column ? !!integrationsRow?.[int.column] : false))
                return (
                  <div key={int.id} style={{ background:'#fff', border:`1px solid ${isConnected?'#22c55e':'#E4E7EC'}`, borderRadius:12, padding:'1.25rem', display:'flex', flexDirection:'column', gap:10 }}>
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <div style={{ width:40, height:40, background:int.bg, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 }}>{int.logo}</div>
                        <div>
                          <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{int.name}</div>
                          {isConnected && !int.builtIn && <div style={{ fontSize:11, color:'#16a34a', fontWeight:500 }}>● Connected</div>}
                        </div>
                      </div>
                      {isConnected && !int.builtIn && !int.oauth && (
                        <button onClick={()=>disconnectIntegration(int.id, int.column!)} style={{ fontSize:11, color:'#ef4444', background:'none', border:'1px solid #fca5a5', borderRadius:6, padding:'3px 10px', cursor:'pointer' }}>Disconnect</button>
                      )}
                      {isConnected && int.oauth && (
                        <button onClick={()=>disconnectXero()} style={{ fontSize:11, color:'#ef4444', background:'none', border:'1px solid #fca5a5', borderRadius:6, padding:'3px 10px', cursor:'pointer' }}>Disconnect</button>
                      )}
                    </div>
                    <p style={{ fontSize:12, color:'#667085', lineHeight:1.6 }}>{int.desc}</p>
                    {int.oauth ? (
                      isConnected ? (
                        <div style={{ fontSize:12, color:'#16a34a', fontWeight:500 }}>✓ {integrationsRow?.xero_tenant_name ? `Connected to ${integrationsRow.xero_tenant_name}` : 'Connected'}</div>
                      ) : (
                        <a href={`/api/xero/connect?userId=${currentUserId||''}`} style={{ padding:'8px 14px', background:int.color, color:'#fff', border:'none', borderRadius:7, fontSize:12, cursor:'pointer', fontWeight:600, textAlign:'center', textDecoration:'none', display:'inline-block' }}>Connect to Xero</a>
                      )
                    ) : int.builtIn ? (
                      <div style={{ fontSize:12, color:'#16a34a', fontWeight:500 }}>✓ Active on your account</div>
                    ) : isConnected ? (
                      int.id === 'smoobu' ? (
                        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                          <div style={{ fontSize:12, color:'#16a34a', fontWeight:500 }}>✓ Connected — bookings (dates, guest, price) and guest messages</div>
                          {integrationsRow?.smoobu_webhook_last_at ? (
                            <div style={{ fontSize:12, color:'#16a34a' }}>⚡ Instant sync on — last update from Smoobu {new Date(integrationsRow.smoobu_webhook_last_at).toLocaleString('en-GB', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}</div>
                          ) : freshWebhook ? (
                            <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
                              <div style={{ fontSize:11.5, color:'#676879' }}>⚡ Instant sync: waiting for the first update from Smoobu (it arrives with the next booking or message). Until then it syncs every 10 minutes. If nothing arrives, add this in Smoobu under Advanced → API Keys → Webhook URLs:</div>
                              <div style={{ display:'flex', gap:6 }}>
                                <input readOnly value={`${typeof window !== 'undefined' ? window.location.origin : ''}/api/smoobu-webhook?token=${freshWebhook}`} onFocus={e=>e.currentTarget.select()} style={{ flex:1, padding:'6px 8px', borderRadius:4, border:'1px solid #D0D4E4', fontSize:11, fontFamily:'inherit', color:'#323338', background:'#F6F7FB' }} />
                                <button onClick={()=>navigator.clipboard?.writeText(`${window.location.origin}/api/smoobu-webhook?token=${freshWebhook}`)} style={{ padding:'6px 10px', background:'#fff', color:int.color, border:`1px solid ${int.color}`, borderRadius:4, fontSize:11.5, cursor:'pointer', fontWeight:600 }}>Copy</button>
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize:11.5, color:'#676879' }}>Syncs every 10 minutes. The webhook address is not shown again. <button type="button" onClick={async () => { const { data: { session } } = await supabase.auth.getSession(); const r = await fetch('/api/integrations/smoobu-webhook', { method: 'POST', headers: { Authorization: 'Bearer ' + (session?.access_token ?? '') } }); const j = await r.json().catch(() => ({})); if (j.token) setFreshWebhook(j.token) }}>Create a new webhook address</button></div>
                          )}
                          {integrationsRow?.smoobu_api_secret ? (
                            <div style={{ fontSize:12, color:'#16a34a' }}>✓ Secure signing on (ready for Smoobu's 31 Oct change)</div>
                          ) : (
                            <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
                              <div style={{ fontSize:11.5, color:'#B76E00' }}>From 31 Oct Smoobu needs an API secret. In Smoobu go to Advanced → API Keys, create a key, and paste the secret shown here (use that new key above too if it differs).</div>
                              <div style={{ display:'flex', gap:6 }}>
                                <input type="password" autoComplete="off" placeholder="Smoobu API secret" value={integrationInputs['smoobu_secret']||''} onChange={e=>setIntegrationInputs(prev=>({...prev,smoobu_secret:e.target.value}))} style={{ flex:1, padding:'7px 10px', borderRadius:4, border:'1px solid #D0D4E4', fontSize:12, fontFamily:'inherit' }} />
                                <button onClick={()=>connectIntegration('smoobu_secret','smoobu_api_secret')} disabled={!integrationInputs['smoobu_secret']} style={{ padding:'7px 12px', background:int.color, color:'#fff', border:'none', borderRadius:4, fontSize:12, cursor:'pointer', fontWeight:600 }}>Save</button>
                              </div>
                              {integrationMessages['smoobu_secret'] && <div style={{ fontSize:11, color:integrationMessages['smoobu_secret'].type==='success'?'#16a34a':'#ef4444' }}>{integrationMessages['smoobu_secret'].text}</div>}
                            </div>
                          )}
                          <button onClick={async()=>{ setIntegrationMessages(prev=>({...prev,smoobu_sync:{type:'success',text:'Syncing…'}})); const r=await fetch('/api/sync-smoobu').then(x=>x.json()).catch(()=>null); const a=r?.synced?.[0]; setIntegrationMessages(prev=>({...prev,smoobu_sync: !a ? {type:'error',text:'Sync failed — try again.'} : a.error ? {type:'error',text:a.error} : {type:'success',text:`Synced ${a.bookings} bookings and ${a.messages} messages${a.debug?.threadErrors?.length ? ' (some items had problems)' : ''}.`}})) }} style={{ alignSelf:'flex-start', padding:'6px 12px', background:'#fff', color:int.color, border:`1px solid ${int.color}`, borderRadius:4, fontSize:12, cursor:'pointer', fontWeight:600 }}>Sync now</button>
                          {integrationMessages['smoobu_sync'] && <div style={{ fontSize:11.5, color:integrationMessages['smoobu_sync'].type==='success'?'#16a34a':'#ef4444' }}>{integrationMessages['smoobu_sync'].text}</div>}
                        </div>
                      ) : <div style={{ fontSize:12, color:'#16a34a', fontWeight:500 }}>✓ Connected</div>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                        {int.docsUrl && <a href={int.docsUrl} target="_blank" rel="noreferrer" style={{ fontSize:11, color:int.color, textDecoration:'none' }}>{int.docsLabel}</a>}
                        <div style={{ display:'flex', gap:6 }}>
                          <input type="text" placeholder={int.placeholder} value={integrationInputs[int.id]||''} onChange={e=>setIntegrationInputs(prev=>({...prev,[int.id]:e.target.value}))} style={{ flex:1, padding:'7px 10px', borderRadius:7, border:'1px solid #e5e7eb', fontSize:12, fontFamily:'inherit' }}/>
                          <button onClick={()=>connectIntegration(int.id, int.column!)} disabled={integrationLoading[int.id]||!integrationInputs[int.id]} style={{ padding:'7px 14px', background:int.color, color:'#fff', border:'none', borderRadius:7, fontSize:12, cursor:'pointer', fontWeight:500, opacity:integrationLoading[int.id]?0.7:1 }}>{integrationLoading[int.id]?'...':'Connect'}</button>
                        </div>
                        {integrationMessages[int.id] && <div style={{ fontSize:11, color:integrationMessages[int.id].type==='success'?'#16a34a':'#ef4444' }}>{integrationMessages[int.id].text}</div>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab==='Reports' && (
          <div>
            <StrKpis bookings={bookings} properties={properties} expenses={expenses} />
            {/* Net Profit Banner */}
            <div style={{background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)',border:'1px solid #C9DEF3',borderRadius:12,padding:24,marginBottom:20,color:'#1D4E89'}}>
              <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',opacity:0.6,marginBottom:6}}>{new Date().toLocaleString('default',{month:'long',year:'numeric'}).toUpperCase()} · NET PROFIT</div>
              <div style={{fontSize:36,fontWeight:800}}>{cur()}{(stats.revenue - expenses.reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)).toLocaleString()}</div>
              <div style={{fontSize:13,opacity:0.6,marginTop:4}}>{cur()}{stats.revenue.toLocaleString()} income · {cur()}{expenses.reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0).toLocaleString()} costs</div>
            </div>
            {/* Period tabs */}
            <div style={{display:'flex',gap:8,marginBottom:20}}>
              {['P&L','Rent Collection','Cash Flow','Forecast'].map(t=>(
                <button key={t} onClick={()=>setReportTab(t)} style={{padding:'7px 16px',borderRadius:8,border:'none',background:reportTab===t?'#2F6DB5':'#fff',color:reportTab===t?'#fff':'#344054',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',outline:'1px solid '+(reportTab===t?'#323338':'#E4E7EC')}}>{t}</button>
              ))}
            </div>
            {reportTab==='P&L'&&(() => {
              const year = new Date().getFullYear()
              const pnlByMonth = Array.from({length:12},(_,i)=>{
                const monthKey = `${year}-${String(i+1).padStart(2,'0')}`
                const income = bookings.filter((b:any)=>b.status!=='cancelled' && b.check_in?.startsWith(monthKey)).reduce((s:number,b:any)=>s+(Number(b.total_amount)||0),0)
                const costs = expenses.filter((e:any)=>e.date?.startsWith(monthKey)).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
                const llCosts = expenses.filter((e:any)=>e.category==='Property' && e.date?.startsWith(monthKey)).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
                return { income, costs, llCosts }
              })
              const totalExpenses = expenses.reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
              const totalLLCosts = expenses.filter((e:any)=>e.category==='Property').reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
              return (
              <div>
                <div style={{display:'flex',justifyContent:'flex-end',marginBottom:12}}>
                  <button onClick={()=>downloadCsv(`vacation-rentals-pl-${year}.csv`, pnlByMonth.map((row,i)=>({
                    Month: `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][i]} ${year}`,
                    Income: row.income, 'LL Costs': row.llCosts, Expenses: row.costs, 'Net Profit': row.income-row.costs,
                  })))} style={{padding:'7px 14px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:12,fontWeight:600,color:'#344054',cursor:'pointer',fontFamily:'inherit'}}>⬇ Export CSV</button>
                </div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20}}>
                  {[{l:'YTD Income',v:cur()+stats.revenue.toLocaleString(),c:'#323338'},{l:'YTD Costs',v:cur()+totalLLCosts.toLocaleString(),c:'#EF4444'},{l:'YTD Expenses',v:cur()+totalExpenses.toLocaleString(),c:'#F59E0B'},{l:'YTD Net Profit',v:cur()+(stats.revenue-totalExpenses).toLocaleString(),c:'#10B981'}].map((s:any)=>(
                    <div key={s.l} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}>
                      <div style={{fontSize:22,fontWeight:700,color:s.c,marginBottom:4}}>{s.v}</div>
                      <div style={{fontSize:11,color:'#667085',fontWeight:600,textTransform:'uppercase'}}>{s.l}</div>
                    </div>
                  ))}
                </div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                    <span>Month</span><span>Income</span><span>LL Costs</span><span>Expenses</span><span>Net Profit</span>
                  </div>
                  {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m,i)=>(
                    <div key={m} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054'}}>
                      <span>{m} {year}</span>
                      <span style={{color:'#10B981'}}>{cur()}{pnlByMonth[i].income.toLocaleString()}</span>
                      <span style={{color:'#EF4444'}}>{cur()}{pnlByMonth[i].llCosts.toLocaleString()}</span>
                      <span style={{color:'#F59E0B'}}>{cur()}{pnlByMonth[i].costs.toLocaleString()}</span>
                      <span style={{fontWeight:600}}>{cur()}{(pnlByMonth[i].income-pnlByMonth[i].costs).toLocaleString()}</span>
                    </div>
                  ))}
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'12px 20px',background:'#F9FAFB',fontSize:13,fontWeight:700,color:'#323338'}}>
                    <span>TOTAL {year}</span>
                    <span style={{color:'#10B981'}}>{cur()}{stats.revenue.toLocaleString()}</span>
                    <span style={{color:'#EF4444'}}>{cur()}{totalLLCosts.toLocaleString()}</span>
                    <span style={{color:'#F59E0B'}}>{cur()}{totalExpenses.toLocaleString()}</span>
                    <span>{cur()}{(stats.revenue-totalExpenses).toLocaleString()}</span>
                  </div>
                </div>
              </div>
              )
            })()}
            {reportTab==='Rent Collection'&&(
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:32,textAlign:'center',color:'#98A2B3'}}>
                <div style={{fontSize:32,marginBottom:12}}>📊</div>
                <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>Rent Collection Report</div>
                <div style={{fontSize:13}}>Payment history and arrears data will appear here as bookings are recorded.</div>
              </div>
            )}
            {reportTab==='Cash Flow'&&(() => {
              const year = new Date().getFullYear()
              const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
              let cumulative = 0
              const cfData = months.map((m,i)=>{
                const monthKey = `${year}-${String(i+1).padStart(2,'0')}`
                const moneyIn = bookings.filter((b:any)=>b.status!=='cancelled' && b.check_in?.startsWith(monthKey)).reduce((s:number,b:any)=>s+(Number(b.total_amount)||0),0)
                const moneyOut = expenses.filter((e:any)=>e.date?.startsWith(monthKey)).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
                const net = moneyIn - moneyOut
                cumulative += net
                return { m, moneyIn, moneyOut, net, cumulative }
              })
              const maxVal = Math.max(1, ...cfData.map(d=>d.moneyIn))
              return (
              <div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
                  <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:16}}>Cash Flow ({year})</div>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(12,1fr)',gap:4,alignItems:'flex-end',height:120,marginBottom:8}}>
                    {cfData.map(d=>(
                      <div key={d.m} style={{display:'flex',flexDirection:'column',alignItems:'center',gap:4}}>
                        <div style={{width:'100%',background:'#10B98133',borderRadius:'4px 4px 0 0',height:Math.max(4,(d.moneyIn/maxVal)*80),minHeight:4}}/>
                        <div style={{fontSize:10,color:'#98A2B3'}}>{d.m}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                    <span>Month</span><span>Money In</span><span>Money Out</span><span>Net</span><span>Cumulative</span>
                  </div>
                  {cfData.map(d=>(
                    <div key={d.m} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054'}}>
                      <span>{d.m} {year}</span><span style={{color:'#10B981'}}>{cur()}{d.moneyIn.toLocaleString()}</span><span style={{color:'#EF4444'}}>{cur()}{d.moneyOut.toLocaleString()}</span><span>{cur()}{d.net.toLocaleString()}</span><span>{cur()}{d.cumulative.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
              )
            })()}
            {reportTab==='Forecast'&&(
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:32,textAlign:'center',color:'#98A2B3'}}>
                <div style={{fontSize:32,marginBottom:12}}>🔮</div>
                <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>Revenue Forecast</div>
                <div style={{fontSize:13}}>Add bookings and expenses to generate a 12-month forecast.</div>
              </div>
            )}
          </div>
        )}

        {tab==='Expenses' && (
          <div>
            {/* Banner */}
            <div style={{background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)',border:'1px solid #C9DEF3',borderRadius:12,padding:24,marginBottom:20,color:'#1D4E89',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',opacity:0.6,marginBottom:6}}>TOTAL SPENT · ALL TIME</div>
                <div style={{fontSize:36,fontWeight:800}}>{cur()}{expenses.reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0).toLocaleString()}</div>
                <div style={{fontSize:13,opacity:0.6,marginTop:4}}>{expenses.length} records</div>
              </div>
              <button onClick={()=>setShowAddExpense(true)} style={{padding:'10px 20px',borderRadius:8,border:'none',background:'#fff',color:'#323338',fontSize:13,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>+ Add</button>
            </div>
            {/* Category stats */}
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20}}>
              {['Property','Utilities','Staff','Overhead'].map(cat=>(
                <div key={cat} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',marginBottom:8}}>{cat}</div>
                  <div style={{fontSize:22,fontWeight:700,color:'#323338'}}>{cur()}{expenses.filter((e:any)=>e.category===cat).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0).toLocaleString()}</div>
                </div>
              ))}
            </div>
            {/* Add form */}
            {showAddExpense&&(
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
                <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>{expEditId?'Edit expense':'Add expense'}</h3>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                  <div><label style={lbl}>Description *</label><input value={expForm.description} onChange={e=>setExpForm({...expForm,description:e.target.value})} placeholder="e.g. Office rent" style={inp}/></div>
                  <div><label style={lbl}>Vendor</label><input value={expForm.vendor} onChange={e=>setExpForm({...expForm,vendor:e.target.value})} placeholder="e.g. Landlord" style={inp}/></div>
                  <div><label style={lbl}>Category</label><select value={expForm.category} onChange={e=>setExpForm({...expForm,category:e.target.value})} style={inp}>{['Property','Staff','Overhead','Maintenance','Marketing','Insurance','Utilities','Other'].map(c=><option key={c}>{c}</option>)}</select></div>
                  <div><label style={lbl}>Amount ({cur()})</label><input value={expForm.amount} onChange={e=>setExpForm({...expForm,amount:e.target.value})} type="number" placeholder="0.00" style={inp}/></div>
                  <div><label style={lbl}>Date</label><input value={expForm.date} onChange={e=>setExpForm({...expForm,date:e.target.value})} type="date" style={inp}/></div>
                  <div><label style={lbl}>Status</label><select value={expForm.status} onChange={e=>setExpForm({...expForm,status:e.target.value})} style={inp}>{['Paid','Unpaid'].map(s=><option key={s}>{s}</option>)}</select></div>
                  <div style={{display:'flex',alignItems:'center',gap:8,paddingTop:22}}><input type="checkbox" id="is_recurring" checked={expForm.is_recurring} onChange={e=>setExpForm({...expForm,is_recurring:e.target.checked})}/><label htmlFor="is_recurring" style={{fontSize:13,color:'#344054',cursor:'pointer'}}>Recurring monthly bill</label></div>
                  <div style={{gridColumn:'span 2'}}><label style={lbl}>Notes</label><input value={expForm.notes} onChange={e=>setExpForm({...expForm,notes:e.target.value})} placeholder="Optional notes" style={inp}/></div>
                </div>
                <div style={{display:'flex',gap:8}}>
                  <button onClick={addOfficeExpense} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{expEditId?'Save changes':'Add expense'}</button>
                  <button onClick={()=>{setShowAddExpense(false);setExpEditId(null)}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                </div>
              </div>
            )}
            {/* Table */}
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 130px 110px 90px 90px 90px 70px 30px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',gap:8}}>
                <span>Description</span><span>Vendor</span><span>Category</span><span>Amount</span><span>Date</span><span>Status</span><span></span><span></span>
              </div>
              {expenses.length===0?(
                <div style={{textAlign:'center',padding:60,color:'#98A2B3'}}>
                  <div style={{fontSize:32,marginBottom:12}}>🧾</div>
                  <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No expenses yet</div>
                  <div style={{fontSize:13}}>Add your first expense to start tracking costs.</div>
                </div>
              ):expenses.map((e:any)=>(
                <div key={e.id} style={{display:'grid',gridTemplateColumns:'1fr 130px 110px 90px 90px 90px 70px 30px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                  <div>
                    <div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{e.description}{e.is_recurring && <span title="Recurring monthly bill" style={{marginLeft:6,fontSize:11}}>🔁</span>}<button onClick={()=>openExpenseEdit(e)} style={{marginLeft:8,fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'1px 8px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button></div>
                    {e.notes&&<div style={{fontSize:11,color:'#98A2B3'}}>{e.notes}</div>}
                  </div>
                  <span style={{fontSize:12,color:'#344054'}}>{e.vendor||'—'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,background:'#F2F4F7',color:'#344054',display:'inline-block'}}>{e.category}</span>
                  <span style={{fontSize:13,fontWeight:600,color:'#EF4444'}}>{cur()}{parseFloat(e.amount).toLocaleString()}</span>
                  <span style={{fontSize:12,color:'#667085'}}>{e.date||'—'}</span>
                  <select value={e.status} onChange={ev=>toggleOfficeExpensePaid(e.id, ev.target.value)} style={{fontSize:11,fontWeight:600,padding:'3px 6px',borderRadius:4,border:'none',cursor:'pointer',background:e.status==='Paid'?'#ECFDF5':'#FEF3C7',color:e.status==='Paid'?'#10B981':'#F59E0B'}}>
                    <option value="Paid">Paid</option>
                    <option value="Unpaid">Unpaid</option>
                  </select>
                  <button onClick={()=>duplicateOfficeExpenseToNextMonth(e)} title="Duplicate to next month" style={{padding:'4px 8px',borderRadius:6,border:'1px solid #D0D5DD',background:'#fff',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Next mo.</button>
                  <button onClick={()=>deleteOfficeExpense(e.id)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Banking' && (
          <div>
            {/* Banking sub-tabs */}
            <div style={{display:'flex',gap:0,marginBottom:20,background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:4,width:'fit-content'}}>
              {['Overview','Bank Accounts','Transactions','Reconciliation','Cash Flow'].map(t=>(
                <button key={t} onClick={()=>setBankingTab(t)} style={{padding:'7px 14px',borderRadius:7,border:'none',background:bankingTab===t?'#2F6DB5':'transparent',color:bankingTab===t?'#fff':'#344054',fontSize:13,fontWeight:bankingTab===t?600:400,cursor:'pointer',fontFamily:'inherit'}}>{t}</button>
              ))}
            </div>

            {bankingTab==='Overview'&&(
              <div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                    <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',marginBottom:8}}>TOTAL CASH BALANCE</div>
                    <div style={{fontSize:32,fontWeight:800,color:'#323338',marginBottom:4}}>{cur()}{bankAccounts.reduce((s:number,a:any)=>s+(parseFloat(a.balance)||0),0).toLocaleString()}</div>
                    <div style={{fontSize:13,color:'#98A2B3'}}>{bankAccounts.length===0?'No connected accounts':bankAccounts.length+' account(s)'}</div>
                  </div>
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                    <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:12}}>Reconciliation Status</div>
                    <div style={{display:'flex',gap:12}}>
                      {[{l:'Matched',v:transactions.filter((t:any)=>t.status==='Reconciled').length,c:'#10B981'},{l:'To review',v:transactions.filter((t:any)=>t.status==='Unreconciled').length,c:'#F59E0B'},{l:'Ignored',v:0,c:'#98A2B3'}].map((s:any)=>(
                        <div key={s.l} style={{flex:1,textAlign:'center'}}>
                          <div style={{fontSize:20,fontWeight:700,color:s.c}}>{s.v}</div>
                          <div style={{fontSize:11,color:'#667085'}}>{s.l}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                    <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:12}}>Recent Transactions</div>
                    {transactions.length===0?<div style={{textAlign:'center',padding:24,color:'#98A2B3',fontSize:13}}>No transactions yet</div>:transactions.slice(0,5).map((t:any)=>(
                      <div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:'1px solid #F2F4F7'}}>
                        <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{t.description}</div><div style={{fontSize:11,color:'#98A2B3'}}>{t.date}</div></div>
                        <span style={{fontSize:13,fontWeight:600,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                    <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:12}}>Quick Actions</div>
                    {[{l:'Add Bank Account',d:'Connect or manually add an account'},{l:'Add Transaction',d:'Record income or expense'},{l:'Reconcile',d:'Match transactions to records'}].map(a=>(
                      <div key={a.l} onClick={()=>{if(a.l==='Add Bank Account')setShowAddBank(true);if(a.l==='Add Transaction')setShowAddTx(true);if(a.l==='Reconcile')setBankingTab('Reconciliation')}} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0',borderBottom:'1px solid #F2F4F7',cursor:'pointer'}}>
                        <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{a.l}</div><div style={{fontSize:11,color:'#98A2B3'}}>{a.d}</div></div>
                        <span style={{color:'#667085'}}>›</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {bankingTab==='Bank Accounts'&&(
              <div>
                {showAddBank&&(
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
                    <h3 style={{fontSize:15,fontWeight:600,margin:'0 0 16px'}}>{bankEditId?'Edit bank account':'Add bank account'}</h3>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                      <div><label style={lbl}>Account name *</label><input value={bankForm.name} onChange={e=>setBankForm({...bankForm,name:e.target.value})} placeholder="e.g. Barclays Business" style={inp}/></div>
                      <div><label style={lbl}>Type</label><select value={bankForm.type} onChange={e=>setBankForm({...bankForm,type:e.target.value})} style={inp}>{['Current','Savings','Business','Credit'].map(t=><option key={t}>{t}</option>)}</select></div>
                      <div><label style={lbl}>Balance ({cur()})</label><input value={bankForm.balance} onChange={e=>setBankForm({...bankForm,balance:e.target.value})} type="number" placeholder="0.00" style={inp}/></div>
                      <div><label style={lbl}>Currency</label><select value={bankForm.currency} onChange={e=>setBankForm({...bankForm,currency:e.target.value})} style={inp}>{['GBP','USD','EUR','JMD'].map(c=><option key={c}>{c}</option>)}</select></div>
                    </div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={addBankAccount} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{bankEditId?'Save changes':'Add account'}</button>
                      <button onClick={()=>{setShowAddBank(false);setBankEditId(null)}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                    </div>
                  </div>
                )}
                {bankAccounts.length===0?(
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:60,textAlign:'center',color:'#98A2B3'}}>
                    <div style={{fontSize:32,marginBottom:12}}>🏦</div>
                    <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No bank accounts connected</div>
                    <div style={{fontSize:13,marginBottom:16}}>Add a bank account to start tracking transactions.</div>
                    <button onClick={()=>setShowAddBank(true)} style={{padding:'10px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>+ Add Bank Account</button>
                  </div>
                ):(
                  <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16}}>
                    {bankAccounts.map((a:any)=>(
                      <div key={a.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                        <div style={{display:'flex',justifyContent:'space-between',marginBottom:12}}>
                          <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{a.name}</div>
                          <span style={{display:'flex',gap:10,alignItems:'center'}}><button onClick={()=>openBankEdit(a)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'2px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>deleteBankAccount(a.id)} style={{background:'none',border:'none',cursor:'pointer',color:'#EF4444',fontSize:16}}>×</button></span>
                        </div>
                        <div style={{fontSize:28,fontWeight:800,color:'#323338',marginBottom:4}}>{cur()}{parseFloat(a.balance||0).toLocaleString()}</div>
                        <div style={{fontSize:12,color:'#98A2B3'}}>{a.type} · {a.currency}</div>
                      </div>
                    ))}
                    <div onClick={()=>setShowAddBank(true)} style={{background:'#F9FAFB',borderRadius:12,border:'2px dashed #E4E7EC',padding:24,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',color:'#667085',fontSize:13,fontWeight:500}}>+ Add Account</div>
                  </div>
                )}
              </div>
            )}

            {bankingTab==='Transactions'&&(
              <div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:12,marginBottom:16}}>
                  {[{l:'Imported',v:transactions.length},{l:'Matched',v:transactions.filter((t:any)=>t.status==='Reconciled').length},{l:'Needs Review',v:transactions.filter((t:any)=>t.status==='Unreconciled').length},{l:'Reconciled',v:Math.round(transactions.filter((t:any)=>t.status==='Reconciled').length/Math.max(transactions.length,1)*100)+'%'},{l:'Total Amount',v:cur()+transactions.reduce((s:number,t:any)=>s+(t.type==='Income'?parseFloat(t.amount||0):0),0).toLocaleString()}].map((s:any)=>(
                    <div key={s.l} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:16,textAlign:'center'}}>
                      <div style={{fontSize:20,fontWeight:700,color:'#323338',marginBottom:4}}>{s.v}</div>
                      <div style={{fontSize:11,color:'#667085'}}>{s.l}</div>
                    </div>
                  ))}
                </div>
                {showAddTx&&(
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:16}}>
                    <h3 style={{fontSize:15,fontWeight:600,margin:'0 0 16px'}}>Add transaction</h3>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                      <div><label style={lbl}>Description *</label><input value={txForm.description} onChange={e=>setTxForm({...txForm,description:e.target.value})} placeholder="e.g. Rent payment" style={inp}/></div>
                      <div><label style={lbl}>Account</label><select value={txForm.account} onChange={e=>setTxForm({...txForm,account:e.target.value})} style={inp}><option value="">Select account</option>{bankAccounts.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
                      <div><label style={lbl}>Amount ({cur()})</label><input value={txForm.amount} onChange={e=>setTxForm({...txForm,amount:e.target.value})} type="number" placeholder="0.00" style={inp}/></div>
                      <div><label style={lbl}>Type</label><select value={txForm.type} onChange={e=>setTxForm({...txForm,type:e.target.value})} style={inp}>{['Income','Expense'].map(t=><option key={t}>{t}</option>)}</select></div>
                      <div><label style={lbl}>Date</label><input value={txForm.date} onChange={e=>setTxForm({...txForm,date:e.target.value})} type="date" style={inp}/></div>
                      <div><label style={lbl}>Category</label><select value={txForm.category} onChange={e=>setTxForm({...txForm,category:e.target.value})} style={inp}>{['Rent','Maintenance','Utilities','Insurance','Marketing','Other'].map(c=><option key={c}>{c}</option>)}</select></div>
                    </div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={addTransaction} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Add transaction</button>
                      <button onClick={()=>setShowAddTx(false)} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                    </div>
                  </div>
                )}
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #E4E7EC'}}>
                    <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{transactions.length} transactions</div>
                    <button onClick={()=>setShowAddTx(true)} style={{padding:'7px 14px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>+ Add</button>
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 140px 100px 80px 120px 120px 80px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',gap:8}}>
                    <span>Description</span><span>Account</span><span>Amount</span><span>Type</span><span>Category</span><span>Status</span><span></span>
                  </div>
                  {transactions.length===0?<div style={{textAlign:'center',padding:40,color:'#98A2B3',fontSize:13}}>No transactions yet — add one above</div>:transactions.map((t:any)=>(
                    <div key={t.id} style={{display:'grid',gridTemplateColumns:'1fr 140px 100px 80px 120px 120px 80px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                      <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{t.description}</div><div style={{fontSize:11,color:'#98A2B3'}}>{t.date}</div></div>
                      <span style={{fontSize:12,color:'#344054'}}>{bankAccounts.find((a:any)=>a.id===t.account_id)?.name||'—'}</span>
                      <span style={{fontSize:13,fontWeight:600,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span>
                      <span style={{fontSize:11,padding:'3px 8px',borderRadius:4,background:t.type==='Income'?'#ECFDF5':'#FEE2E2',color:t.type==='Income'?'#10B981':'#EF4444',fontWeight:600,display:'inline-block'}}>{t.type}</span>
                      <span style={{fontSize:12,color:'#667085'}}>{t.category}</span>
                      <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,display:'inline-block',background:t.status==='Reconciled'?'#ECFDF5':'#FEF3C7',color:t.status==='Reconciled'?'#10B981':'#F59E0B',cursor:'pointer'}} onClick={()=>setTransactionStatus(t.id, t.status==='Reconciled'?'Unreconciled':'Reconciled')}>{t.status}</span>
                      <button onClick={()=>deleteTransaction(t.id)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {bankingTab==='Reconciliation'&&(
              <div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:20}}>
                  {[{l:'To Review',v:transactions.filter((t:any)=>t.status==='Unreconciled').length,c:'#F59E0B'},{l:'High Confidence',v:0,c:'#10B981'},{l:'Matched',v:transactions.filter((t:any)=>t.status==='Reconciled').length,c:'#323338'}].map((s:any)=>(
                    <div key={s.l} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}>
                      <div style={{fontSize:28,fontWeight:700,color:s.c,marginBottom:4}}>{s.v}</div>
                      <div style={{fontSize:12,color:'#667085'}}>{s.l}</div>
                    </div>
                  ))}
                </div>
                {transactions.filter((t:any)=>t.status==='Unreconciled').length===0?(
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:60,textAlign:'center',color:'#98A2B3'}}>
                    <div style={{fontSize:32,marginBottom:12}}>✅</div>
                    <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>All caught up</div>
                    <div style={{fontSize:13}}>No incoming transactions are waiting for review.</div>
                  </div>
                ):transactions.filter((t:any)=>t.status==='Unreconciled').map((t:any)=>(
                  <div key={t.id} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:16,marginBottom:8,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{t.description}</div><div style={{fontSize:11,color:'#98A2B3'}}>{t.date} · {t.category}</div></div>
                    <div style={{display:'flex',alignItems:'center',gap:12}}>
                      <span style={{fontSize:14,fontWeight:700,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span>
                      <button onClick={()=>setTransactionStatus(t.id, 'Reconciled')} style={{padding:'6px 14px',borderRadius:6,border:'none',background:'#2F6DB5',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>✓ Match</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {bankingTab==='Cash Flow'&&(()=>{
              const year = new Date().getFullYear()
              const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
              const cfData = months.map((m:string,i:number)=>{
                const inflow = transactions.filter((t:any)=>t.type==='Income'&&t.date?.startsWith(year+'-'+(String(i+1).padStart(2,'0')))).reduce((s:number,t:any)=>s+parseFloat(t.amount||0),0)
                const outflow = transactions.filter((t:any)=>t.type==='Expense'&&t.date?.startsWith(year+'-'+(String(i+1).padStart(2,'0')))).reduce((s:number,t:any)=>s+parseFloat(t.amount||0),0)
                return {m, inflow, outflow, net: inflow-outflow}
              })
              const maxVal = Math.max(...cfData.map((d:any)=>Math.max(d.inflow,d.outflow,Math.abs(d.net))),1)
              const W=700,H=180,PAD=32
              const x=(i:number)=>PAD+(i/(months.length-1))*(W-PAD*2)
              const y=(v:number)=>H-PAD-(v/maxVal)*(H-PAD*2)
              const line=(arr:number[])=>arr.map((v,i)=>(i===0?'M':'L')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ')
              let cumulative=0
              return (
                <div>
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16}}>
                      <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>Cash Flow ({year})</div>
                      <div style={{display:'flex',gap:16,alignItems:'center'}}>
                        <div style={{display:'flex',alignItems:'center',gap:6}}><div style={{width:12,height:3,background:'#10B981',borderRadius:2}}></div><span style={{fontSize:12,color:'#667085'}}>Inflows</span></div>
                        <div style={{display:'flex',alignItems:'center',gap:6}}><div style={{width:12,height:3,background:'#EF4444',borderRadius:2}}></div><span style={{fontSize:12,color:'#667085'}}>Outflows</span></div>
                        <div style={{display:'flex',alignItems:'center',gap:6}}><div style={{width:12,height:3,background:'#2F6DB5',borderRadius:2}}></div><span style={{fontSize:12,color:'#667085'}}>Net Cash Flow</span></div>
                      </div>
                    </div>
                    <svg viewBox={'0 0 '+W+' '+H} style={{width:'100%',height:H,overflow:'visible'}}>
                      {[0,0.25,0.5,0.75,1].map((p:number,i:number)=>(
                        <g key={i}>
                          <line x1={PAD} y1={y(maxVal*p)} x2={W-PAD} y2={y(maxVal*p)} stroke='#F2F4F7' strokeWidth='1'/>
                          <text x={PAD-4} y={y(maxVal*p)+4} textAnchor='end' fontSize='9' fill='#98A2B3'>{cur()}{(maxVal*p).toFixed(0)}</text>
                        </g>
                      ))}
                      {months.map((m:string,i:number)=>(
                        <text key={m} x={x(i)} y={H-4} textAnchor='middle' fontSize='9' fill='#98A2B3'>{m}</text>
                      ))}
                      <path d={line(cfData.map((d:any)=>d.inflow))+' L'+x(11)+' '+(H-PAD)+' L'+x(0)+' '+(H-PAD)+' Z'} fill='#10B98115'/>
                      <path d={line(cfData.map((d:any)=>d.inflow))} fill='none' stroke='#10B981' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'/>
                      <path d={line(cfData.map((d:any)=>d.outflow))} fill='none' stroke='#EF4444' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'/>
                      <path d={line(cfData.map((d:any)=>d.net))} fill='none' stroke='#2F6DB5' strokeWidth='2' strokeDasharray='4 3' strokeLinecap='round' strokeLinejoin='round'/>
                      {cfData.map((d:any,i:number)=>(
                        <g key={i}>
                          <circle cx={x(i)} cy={y(d.inflow)} r='3' fill='#10B981'/>
                          <circle cx={x(i)} cy={y(d.outflow)} r='3' fill='#EF4444'/>
                          <circle cx={x(i)} cy={y(d.net)} r='3' fill='#2F6DB5'/>
                        </g>
                      ))}
                    </svg>
                  </div>
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #E4E7EC'}}>
                      <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>Monthly Breakdown</div>
                      <div style={{fontSize:12,color:'#667085'}}>Add transactions to populate</div>
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'120px 1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,gap:8}}>
                      <span>Month</span><span>Money In</span><span>Money Out</span><span>Net</span><span>Cumulative</span>
                    </div>
                    {cfData.map((d:any,i:number)=>{
                      cumulative+=d.net
                      return(
                        <div key={d.m} style={{display:'grid',gridTemplateColumns:'120px 1fr 1fr 1fr 1fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center',gap:8,background:i%2===0?'#fff':'#FAFAFA'}}>
                          <span style={{fontWeight:500,color:'#323338'}}>{d.m} {year}</span>
                          <span style={{color:'#10B981',fontWeight:500}}>{cur()}{d.inflow.toLocaleString()}</span>
                          <span style={{color:'#EF4444',fontWeight:500}}>{cur()}{d.outflow.toLocaleString()}</span>
                          <span style={{fontWeight:600,color:d.net>=0?'#10B981':'#EF4444'}}>{cur()}{d.net.toLocaleString()}</span>
                          <span style={{color:cumulative>=0?'#323338':'#EF4444'}}>{cur()}{cumulative.toLocaleString()}</span>
                        </div>
                      )
                    })}
                    <div style={{display:'grid',gridTemplateColumns:'120px 1fr 1fr 1fr 1fr',padding:'14px 20px',background:'#F9FAFB',fontSize:13,fontWeight:700,color:'#323338',gap:8,borderTop:'2px solid #E4E7EC'}}>
                      <span>TOTAL {year}</span>
                      <span style={{color:'#10B981'}}>{cur()}{cfData.reduce((s:number,d:any)=>s+d.inflow,0).toLocaleString()}</span>
                      <span style={{color:'#EF4444'}}>{cur()}{cfData.reduce((s:number,d:any)=>s+d.outflow,0).toLocaleString()}</span>
                      <span>{cur()}{cfData.reduce((s:number,d:any)=>s+d.net,0).toLocaleString()}</span>
                      <span>—</span>
                    </div>
                  </div>
                  <div style={{marginTop:12,padding:14,background:'#EAF3FC',borderRadius:10,fontSize:12,color:'#2F6DB5'}}>
                    💡 Add transactions in the Transactions tab to populate this chart automatically.
                  </div>
                </div>
              )
            })()}
          </div>
        )}

        {tab==='Compliance' && (<div>
          <div style={{display:'flex',gap:8,marginBottom:20}}>
            {(['property','business'] as const).map(s=>(
              <button key={s} onClick={()=>setComplianceScope(s)} style={{padding:'8px 16px',borderRadius:8,border:complianceScope===s?'1px solid #2F6DB5':'1px solid #D0D5DD',background:complianceScope===s?'#89CFF018':'#fff',color:complianceScope===s?'#2F6DB5':'#344054',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{s==='property'?'Property Compliance':'Business Compliance'}</button>
            ))}
          </div>

          {showAddCompliance&&(<div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
            <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>Add {complianceForm.scope==='property'?'property':'business'} compliance record</h3>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
              <div><label style={lbl}>Scope</label>
                <select value={complianceForm.scope} onChange={e=>setComplianceForm({...complianceForm,scope:e.target.value,property_id:'',type:(e.target.value==='property'?STR_COMPLIANCE_TYPES:STR_BUSINESS_COMPLIANCE_TYPES)[0]})} style={inp}>
                  <option value="property">Property</option>
                  <option value="business">Business</option>
                </select>
              </div>
              {complianceForm.scope==='property'&&<div><label style={lbl}>Property *</label><select value={complianceForm.property_id} onChange={e=>setComplianceForm({...complianceForm,property_id:e.target.value})} style={inp}><option value="">Select property</option>{properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
              <div><label style={lbl}>Certificate / requirement type *</label><select value={complianceForm.type} onChange={e=>setComplianceForm({...complianceForm,type:e.target.value})} style={inp}>{(complianceForm.scope==='property'?STR_COMPLIANCE_TYPES:STR_BUSINESS_COMPLIANCE_TYPES).map(t=><option key={t}>{t}</option>)}</select></div>
              <div><label style={lbl}>Reference / licence number</label><input value={complianceForm.reference} onChange={e=>setComplianceForm({...complianceForm,reference:e.target.value})} placeholder="e.g. licence or scheme reference" style={inp}/></div>
              <div><label style={lbl}>Issued date</label><input value={complianceForm.issued_date} onChange={e=>setComplianceForm({...complianceForm,issued_date:e.target.value})} type="date" style={inp}/></div>
              <div><label style={lbl}>Expiry date</label><input value={complianceForm.expiry_date} onChange={e=>setComplianceForm({...complianceForm,expiry_date:e.target.value})} type="date" style={inp}/></div>
              <div style={{gridColumn:'span 2'}}><label style={lbl}>Notes</label><input value={complianceForm.notes} onChange={e=>setComplianceForm({...complianceForm,notes:e.target.value})} style={inp}/></div>
            </div>
            <div style={{display:'flex',gap:8}}>
              <button onClick={async()=>{
                if(!complianceForm.type)return
                if(complianceForm.scope==='property'&&!complianceForm.property_id)return
                const payload = complianceForm.scope==='business' ? {...complianceForm,property_id:null} : complianceForm
                await save('str_compliance',payload)
                setComplianceForm({scope:complianceScope,property_id:'',type:(complianceScope==='property'?STR_COMPLIANCE_TYPES:STR_BUSINESS_COMPLIANCE_TYPES)[0],reference:'',issued_date:'',expiry_date:'',notes:''})
                setShowAddCompliance(false)
              }} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Add record</button>
              <button onClick={()=>setShowAddCompliance(false)} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
            </div>
          </div>)}

          {(()=>{
            const scoped = complianceRecords.filter((c:any)=>(c.scope??'property')===complianceScope)
            return (<>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:16}}>
                {[
                  {label:'Expired',value:scoped.filter((c:any)=>strComplianceStatus(c.expiry_date)==='Expired').length,color:'#EF4444',bg:'#FEF2F2',border:'#FCA5A5'},
                  {label:'Expiring within 60 days',value:scoped.filter((c:any)=>strComplianceStatus(c.expiry_date)==='Expiring Soon').length,color:'#F59E0B',bg:'#FFFBEB',border:'#89CFF0'},
                  {label:'Valid',value:scoped.filter((c:any)=>strComplianceStatus(c.expiry_date)==='Valid').length,color:'#10B981',bg:'#F0FDF4',border:'#BBF7D0'},
                ].map(s=>(
                  <div key={s.label} style={{padding:16,background:s.bg,borderRadius:10,border:'1px solid '+s.border}}>
                    <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,marginBottom:4}}>{s.label}</div>
                    <div style={{fontSize:28,fontWeight:800,color:s.color}}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                <div style={{display:'grid',gridTemplateColumns:complianceScope==='property'?'1fr 1fr 1fr 1fr 100px 60px':'1.5fr 1fr 1fr 100px 60px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,gap:8}}>
                  {complianceScope==='property'&&<span>Property</span>}
                  <span>Type</span><span>Issued</span><span>Expires</span><span>Status</span><span></span>
                </div>
                {scoped.length===0?(<div style={{textAlign:'center' as const,padding:60,color:'#98A2B3'}}><div style={{fontSize:40,marginBottom:12}}>🛡️</div><div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No {complianceScope} compliance records yet</div><div style={{fontSize:13}}>{complianceScope==='property'?'Track STL licences, fire/gas safety, and EPC per property, with automatic expiry alerts.':'Track what your business needs to legally operate.'}</div></div>):scoped.map((c:any)=>{
                  const status = strComplianceStatus(c.expiry_date)
                  return (
                  <div key={c.id} style={{display:'grid',gridTemplateColumns:complianceScope==='property'?'1fr 1fr 1fr 1fr 100px 60px':'1.5fr 1fr 1fr 100px 60px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                    {complianceScope==='property'&&<span style={{fontSize:13,fontWeight:500,color:'#323338'}}>{c.properties?.name??'—'}</span>}
                    <span style={{fontSize:13,color:'#344054'}}>{c.type}</span>
                    <span style={{fontSize:13,color:'#667085'}}>{c.issued_date||'—'}</span>
                    <span style={{fontSize:13,color:'#667085'}}>{c.expiry_date||'—'}</span>
                    <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:20,background:strComplianceStatusColor[status]+'18',color:strComplianceStatusColor[status],textAlign:'center' as const}}>{status}</span>
                    <button onClick={()=>del('str_compliance',c.id)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
                  </div>
                )})}
              </div>
            </>)
          })()}
        </div>)}

        {tab==='Reviews' && (() => {
          const avgRating = reviews.length ? (reviews.reduce((s:number,r:any)=>s+(parseFloat(r.rating)||0),0)/reviews.length) : 0
          const needsResponse = reviews.filter((r:any)=>!r.responded && parseFloat(r.rating) <= 3)
          const platformColor: Record<string,{bg:string,fg:string}> = {
            'Airbnb': {bg:'#FEF2F2',fg:'#FF5A5F'}, 'Booking.com': {bg:'#EAF3FC',fg:'#003580'}, 'VRBO': {bg:'#F0FDF4',fg:'#1E88E5'}, 'Direct': {bg:'#F3F4F6',fg:'#6B7280'}, 'Other': {bg:'#F3F4F6',fg:'#6B7280'},
          }
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:20}}>
              <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 22px'}}>
                <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,marginBottom:6}}>Average Rating</div>
                <div style={{fontSize:26,fontWeight:800,color:'#323338'}}>{avgRating?avgRating.toFixed(1):'—'} <span style={{fontSize:14,color:'#98A2B3',fontWeight:500}}>/ 5</span></div>
              </div>
              <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 22px'}}>
                <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,marginBottom:6}}>Total Reviews</div>
                <div style={{fontSize:26,fontWeight:800,color:'#323338'}}>{reviews.length}</div>
              </div>
              <div style={{background:'#fff',border:needsResponse.length>0?'1px solid #FEE2E2':'1px solid #E4E7EC',borderRadius:12,padding:'18px 22px'}}>
                <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,marginBottom:6}}>Needs Response</div>
                <div style={{fontSize:26,fontWeight:800,color:needsResponse.length>0?'#DC2626':'#323338'}}>{needsResponse.length}</div>
              </div>
            </div>

            {showAddReview&&(<div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
              <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>{editingReviewId?'Edit Review':'Log Review'}</h3>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                <div><label style={lbl}>Property</label><select value={reviewForm.property_id} onChange={e=>setReviewForm({...reviewForm,property_id:e.target.value})} style={inp}><option value="">Select property</option>{properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                <div><label style={lbl}>Guest Name</label><input value={reviewForm.guest_name} onChange={e=>setReviewForm({...reviewForm,guest_name:e.target.value})} style={inp}/></div>
                <div><label style={lbl}>Platform</label><select value={reviewForm.platform} onChange={e=>setReviewForm({...reviewForm,platform:e.target.value})} style={inp}><option>Airbnb</option><option>Booking.com</option><option>VRBO</option><option>Direct</option><option>Other</option></select></div>
                <div><label style={lbl}>Rating (out of 5)</label><input type="number" min="1" max="5" step="0.5" value={reviewForm.rating} onChange={e=>setReviewForm({...reviewForm,rating:e.target.value})} style={inp}/></div>
                <div><label style={lbl}>Review Date</label><input type="date" value={reviewForm.review_date} onChange={e=>setReviewForm({...reviewForm,review_date:e.target.value})} style={inp}/></div>
                <div><label style={lbl}>Responded?</label><select value={reviewForm.responded?'yes':'no'} onChange={e=>setReviewForm({...reviewForm,responded:e.target.value==='yes'})} style={inp}><option value="no">Not yet</option><option value="yes">Yes</option></select></div>
                <div style={{gridColumn:'span 2'}}><label style={lbl}>What the guest said</label><textarea value={reviewForm.review_text} onChange={e=>setReviewForm({...reviewForm,review_text:e.target.value})} rows={2} style={{...inp,resize:'vertical'}}/></div>
                <div style={{gridColumn:'span 2'}}><label style={lbl}>Your response (if any)</label><textarea value={reviewForm.response_text} onChange={e=>setReviewForm({...reviewForm,response_text:e.target.value})} rows={2} style={{...inp,resize:'vertical'}}/></div>
              </div>
              <div style={{display:'flex',gap:8}}>
                <button onClick={async()=>{
                  if(!reviewForm.guest_name&&!reviewForm.review_text)return
                  const payload = {...reviewForm, rating: reviewForm.rating?parseFloat(reviewForm.rating as any):null, property_id: reviewForm.property_id||null}
                  if(editingReviewId){
                    await supabase.from('str_reviews').update(payload).eq('id',editingReviewId)
                  } else {
                    const {data:{user}} = await supabase.auth.getUser()
                    const accountId = user ? await getAccountId(user) : undefined
                    await supabase.from('str_reviews').insert([{...payload,user_id:accountId}])
                  }
                  setReviewForm({property_id:'',guest_name:'',platform:'Airbnb',rating:'',review_text:'',review_date:'',response_text:'',responded:false})
                  setEditingReviewId(null)
                  setShowAddReview(false)
                  await loadAll()
                }} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{editingReviewId?'Save Changes':'Log Review'}</button>
                <button onClick={()=>{setShowAddReview(false);setEditingReviewId(null)}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
              </div>
            </div>)}

            <div style={{display:'flex',flexDirection:'column' as const,gap:8}}>
              {reviews.length===0?(<div style={{textAlign:'center' as const,padding:60,color:'#98A2B3',background:'#fff',borderRadius:12,border:'1px solid #E4E7EC'}}><div style={{fontSize:36,marginBottom:12}}>⭐</div><div style={{fontSize:14,fontWeight:600,color:'#323338'}}>No reviews logged yet</div></div>):reviews.map((r:any)=>(
                <div key={r.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px'}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:8}}>
                    <div style={{display:'flex',alignItems:'center',gap:10}}>
                      <span style={{fontSize:14,fontWeight:700,color:'#323338'}}>{'★'.repeat(Math.round(r.rating||0))}<span style={{color:'#E4E7EC'}}>{'★'.repeat(5-Math.round(r.rating||0))}</span></span>
                      <span style={{fontSize:13,fontWeight:600,color:'#323338'}}>{r.guest_name||'Guest'}</span>
                      <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:4,background:platformColor[r.platform]?.bg,color:platformColor[r.platform]?.fg}}>{r.platform}</span>
                      {!r.responded&&parseFloat(r.rating)<=3&&<span style={{fontSize:10,fontWeight:700,padding:'2px 8px',borderRadius:4,background:'#FEE2E2',color:'#DC2626'}}>NEEDS RESPONSE</span>}
                    </div>
                    <div style={{display:'flex',gap:6}}>
                      <button onClick={()=>{setEditingReviewId(r.id);setReviewForm({property_id:r.property_id??'',guest_name:r.guest_name??'',platform:r.platform??'Airbnb',rating:r.rating!=null?String(r.rating):'',review_text:r.review_text??'',review_date:r.review_date??'',response_text:r.response_text??'',responded:r.responded??false});setShowAddReview(true)}} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 8px',cursor:'pointer'}}>Edit</button>
                      <button onClick={()=>del('str_reviews',r.id)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',color:'#EF4444'}}>×</button>
                    </div>
                  </div>
                  <div style={{fontSize:12,color:'#667085',marginBottom:4}}>{r.properties?.name??'—'} {r.review_date?`· ${r.review_date}`:''}</div>
                  {r.review_text&&<div style={{fontSize:13,color:'#344054',marginBottom:r.response_text?8:0}}>{r.review_text}</div>}
                  {r.response_text&&<div style={{fontSize:12,color:'#667085',background:'#F9FAFB',borderRadius:8,padding:'8px 12px',borderLeft:'2px solid #2F6DB5'}}><strong>Your response:</strong> {r.response_text}</div>}
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {tab==='Guest Comms' && (
          <div style={{ display:'grid', gridTemplateColumns:'260px 1fr', gap:24 }}>
            <div>
              <div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:12 }}>Templates</div>
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {Object.entries(DEFAULT_TEMPLATES).map(([key,t])=>(
                  <div key={key} onClick={()=>selectTemplate(key)} style={{ padding:'12px 14px', borderRadius:10, border:'1px solid '+(activeTemplateKey===key?'#323338':'#E4E7EC'), background:activeTemplateKey===key?'#2F6DB5':'#fff', cursor:'pointer', fontSize:13, color:activeTemplateKey===key?'#fff':'#344054', fontWeight:activeTemplateKey===key?600:400 }}>{t.label}</div>
                ))}
              </div>
            </div>
            <div style={{ background:'#fff', borderRadius:14, border:'1px solid #E4E7EC', padding:28 }}>
              <div style={{ fontSize:16, fontWeight:600, color:'#323338', marginBottom:4 }}>{DEFAULT_TEMPLATES[activeTemplateKey].label}</div>
              <div style={{ marginBottom:16 }}>
                <label style={lbl}>Subject</label>
                <input value={templateSubjectDraft} onChange={e=>setTemplateSubjectDraft(e.target.value)} style={inp} />
              </div>
              <label style={lbl}>Message</label>
              <textarea value={templateDraft} onChange={e=>setTemplateDraft(e.target.value)} style={{ width:'100%', minHeight:200, padding:14, borderRadius:10, border:'1px solid #D0D5DD', fontSize:14, fontFamily:'inherit', resize:'vertical', boxSizing:'border-box', lineHeight:1.6 }} />
              <div style={{ display:'flex', gap:8, marginTop:12 }}>
                <button onClick={saveTemplate} disabled={savingTemplate} style={{ padding:'10px 20px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:savingTemplate?0.6:1 }}>{savingTemplate?'Saving…':'Save template'}</button>
                <button onClick={copyTemplate} style={{ padding:'10px 20px', borderRadius:8, border:'1px solid #D0D5DD', background:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit' }}>Copy to clipboard</button>
              </div>
            </div>
          </div>
        )}

      </div>

      {modal==='booking' && (
        <Modal title={editId?'Edit Booking':'New Booking'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Guest Name *</label><input style={inp} value={form.guest_name??''} onChange={e=>setForm({...form,guest_name:e.target.value})} placeholder="John Smith"/></div>
            <div><label style={lbl}>Guest Email</label><input type="email" style={inp} value={form.guest_email??''} onChange={e=>setForm({...form,guest_email:e.target.value})} placeholder="john@example.com"/></div>
            <div><label style={lbl}>Property</label><select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}><option value="">Select…</option>{properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Check In</label><input type="date" style={inp} value={form.check_in??''} onChange={e=>setForm({...form,check_in:e.target.value})}/></div>
              <div><label style={lbl}>Check Out</label><input type="date" style={inp} value={form.check_out??''} onChange={e=>setForm({...form,check_out:e.target.value})}/></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Total Amount ({cur()})</label><input type="number" style={inp} value={form.total_amount??''} onChange={e=>setForm({...form,total_amount:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Status</label><select style={{...inp,cursor:'pointer'}} value={form.status??'confirmed'} onChange={e=>setForm({...form,status:e.target.value})}><option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="cancelled">Cancelled</option></select></div>
            </div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('bookings',form)} disabled={saving||!form.guest_name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.guest_name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Booking'}</button>
          </div>
        </Modal>
      )}

      {modal==='property' && (
        <Modal title={editId?'Edit Property':'Add Property'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Property Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Aurévo Seacastle"/></div>
            <div><label style={lbl}>Address</label><input style={inp} value={form.address??''} onChange={e=>setForm({...form,address:e.target.value})} placeholder="123 Main Street"/></div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>City</label><input style={inp} value={form.city??''} onChange={e=>setForm({...form,city:e.target.value})}/></div>
              <div><label style={lbl}>Country</label><input style={inp} value={form.country??''} onChange={e=>setForm({...form,country:e.target.value})}/></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Nightly Rate ({cur()})</label><input type="number" style={inp} value={form.nightly_rate??''} onChange={e=>setForm({...form,nightly_rate:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Max Guests</label><input type="number" style={inp} value={form.max_guests??''} onChange={e=>setForm({...form,max_guests:parseInt(e.target.value)})}/></div>
            </div>
            <div><label style={lbl}>Amenities (comma separated)</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.amenities??''} onChange={e=>setForm({...form,amenities:e.target.value})} placeholder="Pool, WiFi, Air conditioning, Parking"/></div>
            <div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginTop:8 }}>Onboarding checklist</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
              {ONBOARDING_STEPS.map(st=>(<label key={st} style={{display:'flex',gap:8,alignItems:'center',fontSize:13}}><input type="checkbox" checked={!!(form.onboarding||{})[st]} onChange={e=>setForm({...form,onboarding:{...(form.onboarding||{}),[st]:e.target.checked}})}/> {st}</label>))}
            </div>
            <div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginTop:8 }}>AI Guest Agent Knowledge Base</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>WiFi Network Name</label><input style={inp} value={form.wifi_name??''} onChange={e=>setForm({...form,wifi_name:e.target.value})}/></div>
              <div><label style={lbl}>WiFi Password</label><input style={inp} value={form.wifi_password??''} onChange={e=>setForm({...form,wifi_password:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Check-in Instructions</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.checkin_instructions??''} onChange={e=>setForm({...form,checkin_instructions:e.target.value})} placeholder="e.g. Self check-in via lockbox, code sent 24h before arrival"/></div>
            <div><label style={lbl}>Check-out Instructions</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.checkout_instructions??''} onChange={e=>setForm({...form,checkout_instructions:e.target.value})} placeholder="e.g. Check-out by 11am, leave keys in lockbox"/></div>
            <div><label style={lbl}>House Rules</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.house_rules??''} onChange={e=>setForm({...form,house_rules:e.target.value})} placeholder="e.g. No smoking, no parties, quiet hours 10pm-8am"/></div>
            <div style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginTop:8}}>Online check-in</div>
            <label style={{display:'flex',gap:8,alignItems:'center',fontSize:14}}><input type="checkbox" checked={!!form.online_checkin} onChange={e=>setForm({...form,online_checkin:e.target.checked})}/> Email guests a check-in link 3 days before arrival</label>
            <div><label style={lbl}>Security deposit (leave empty for none)</label><input type="number" style={inp} value={form.security_deposit??''} onChange={e=>setForm({...form,security_deposit:e.target.value})}/></div>
            <div><label style={lbl}>Check-in terms (if empty, the house rules are used)</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.checkin_terms??''} onChange={e=>setForm({...form,checkin_terms:e.target.value})}/></div>
            <div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginTop:8 }}>Channel Sync (iCal)</div>
            <div style={{ fontSize:11, color:'#98A2B3', marginTop:-8 }}>Pulls booking dates in from each platform's iCal export link so this property doesn't get double-booked. One-way only — doesn't push your price or availability out.</div>
            <div><label style={lbl}>Airbnb iCal URL</label><input style={inp} value={form.airbnb_ical_url??''} onChange={e=>setForm({...form,airbnb_ical_url:e.target.value})} placeholder="https://www.airbnb.com/calendar/ical/..."/></div>
            <div><label style={lbl}>VRBO iCal URL</label><input style={inp} value={form.vrbo_ical_url??''} onChange={e=>setForm({...form,vrbo_ical_url:e.target.value})} placeholder="https://www.vrbo.com/icalendar/..."/></div>
            <div><label style={lbl}>Booking.com iCal URL</label><input style={inp} value={form.booking_ical_url??''} onChange={e=>setForm({...form,booking_ical_url:e.target.value})} placeholder="https://admin.booking.com/hotel/hoteladmin/ical..."/></div>
            <div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginTop:8 }}>Smoobu</div>
            <div style={{ fontSize:11, color:'#98A2B3', marginTop:-8 }}>If this property is also managed in Smoobu, link it here for real two-way bookings and guest messaging (relays into the guest's actual Airbnb/Booking.com chat). Find the Apartment ID under Smoobu &gt; Settings &gt; Apartments.</div>
            <div><label style={lbl}>Smoobu Apartment ID</label><input style={inp} value={form.smoobu_apartment_id??''} onChange={e=>setForm({...form,smoobu_apartment_id:e.target.value})} placeholder="e.g. 123456"/></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('properties',{...form,security_deposit:form.security_deposit===''||form.security_deposit==null||isNaN(Number(form.security_deposit))?null:Number(form.security_deposit),online_checkin:!!form.online_checkin})} disabled={saving||!form.name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Property'}</button>
          </div>
        </Modal>
      )}

      {showUpgrade && (
        <Modal title="Add more properties" onClose={()=>setShowUpgrade(false)}>
          <div style={{ fontSize:14, color:'#344054', lineHeight:1.6, marginBottom:20 }}>
            Your plan includes {allowance.limit} properties ({allowance.used} in use). Adding 1 more property is <strong>£12 a month</strong>, added to your NOVOURQ plan and charged pro rata for the rest of this billing period (or from the end of your free trial).
          </div>
          <div style={{ display:'flex', gap:10 }}>
            <button onClick={()=>setShowUpgrade(false)} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={purchaseBlock} disabled={upgrading} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:upgrading?0.6:1 }}>{upgrading?'Adding…':'Add 1 property — £12/mo'}</button>
          </div>
        </Modal>
      )}

      {modal==='cleaning' && (
        <Modal title={editId?'Edit Task':'New Cleaning Task'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Property *</label><select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}><option value="">Select…</option>{properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label style={lbl}>Scheduled Date</label><input type="date" style={inp} value={form.scheduled_date??''} onChange={e=>setForm({...form,scheduled_date:e.target.value})}/></div>
            <div><label style={lbl}>Assigned To</label><select style={{...inp,cursor:'pointer'}} value={form.assigned_to??''} onChange={e=>setForm({...form,assigned_to:e.target.value})}><option value="">Select team member…</option>{team.map(m=><option key={m.id} value={m.id}>{m.name} ({m.role})</option>)}</select></div>
            <div><label style={lbl}>Status</label><select style={{...inp,cursor:'pointer'}} value={form.status??'pending'} onChange={e=>setForm({...form,status:e.target.value})}><option value="pending">Pending</option><option value="in_progress">In Progress</option><option value="completed">Completed</option></select></div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
            <MediaPicker label="Before Photos/Videos" urls={parseMedia(form.before_media)} onChange={urls=>setForm({...form,before_media:JSON.stringify(urls)})} />
            <MediaPicker label="After Photos/Videos" urls={parseMedia(form.after_media)} onChange={urls=>setForm({...form,after_media:JSON.stringify(urls)})} />
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('cleaning_tasks',form)} disabled={saving||!form.property_id} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.property_id?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Task'}</button>
          </div>
        </Modal>
      )}

      {modal==='maintenance' && (
        <Modal title={editId?'Edit Ticket':'New Maintenance Ticket'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Title *</label><input style={inp} value={form.title??''} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Boiler not working"/></div>
            <div><label style={lbl}>Property</label><select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}><option value="">Select…</option>{properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label style={lbl}>Description</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.description??''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Priority</label><select style={{...inp,cursor:'pointer'}} value={form.priority??'medium'} onChange={e=>setForm({...form,priority:e.target.value})}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
              <div><label style={lbl}>Assigned To</label><select style={{...inp,cursor:'pointer'}} value={form.assigned_to??''} onChange={e=>setForm({...form,assigned_to:e.target.value})}><option value="">Select…</option>{team.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
            </div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('maintenance_tickets',form)} disabled={saving||!form.title} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.title?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Create Ticket'}</button>
          </div>
        </Modal>
      )}

      {modal==='team' && (
        <Modal title={editId?'Edit Member':'Add Team Member'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Full Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Jane Smith"/></div>
            <div><label style={lbl}>Email</label><input type="email" style={inp} value={form.email??''} onChange={e=>setForm({...form,email:e.target.value})} placeholder="jane@example.com"/></div>
            <div><label style={lbl}>Phone</label><input style={inp} value={form.phone??''} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+44 7700 000000"/></div>
            <div><label style={lbl}>Role</label><select style={{...inp,cursor:'pointer'}} value={form.role??'Upkeep Team'} onChange={e=>setForm({...form,role:e.target.value})}><option value="Upkeep Team">Upkeep (maintenance &amp; cleaning)</option><option value="manager">Manager</option><option value="inspector">Inspector</option></select></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('team_members',form)} disabled={saving||!form.name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Member'}</button>
          </div>
        </Modal>
      )}

    </div>
    </div>
  )
}
