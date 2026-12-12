'use client'
import { cur } from '@/lib/company-currency'
import { useEffect, useState } from 'react'
import TabBanner from '@/components/TabBanner'
import WeatherWidget from '@/components/WeatherWidget'
import { supabase, getAccountId } from '../../lib/supabase'
import { downloadCsv } from '@/lib/export-csv'
import CompanyDocsPanel from '@/components/CompanyDocsPanel'
import FeasibilityTab from '@/components/dev/FeasibilityTab'
import InvestmentLadder from '@/components/dev/InvestmentLadder'
import PhaseTracker from '@/components/dev/PhaseTracker'
import RoomsPanel from '@/components/dev/RoomsPanel'
import ModuleTabStrip from '@/components/ModuleTabStrip'
import RecordTab from '@/components/pm/RecordTab'
import { DEV_PIPELINE, DEV_LAND, DEV_PLANNING, DEV_DESIGNS, DEV_WORK_PACKAGES, DEV_TENDERS, DEV_FUNDING, DEV_RISKS, DEV_PROCUREMENT, DEV_TEAM, DEV_HANDOVER, DEV_SITE_ASSESSMENTS, DEV_STOCK, DEV_SCHEDULES, DEV_INSURANCE } from '@/lib/dev-record-tabs'
import { CashFlowProfit, BuildToRent, DevReports, DevGlance } from '@/components/dev/DevTools'
import { linePayable, projectPayables, STATE_LABEL } from '@/lib/dev-payables'
import VendorsView from '@/components/vendors/VendorsView'
import ServiceView from '@/components/vendors/ServiceView'
import VirtualStaging from '@/components/VirtualStaging'

const TABS = ['Dashboard','Projects','Rooms','Checklist','Budget','Investors','Documents','Company SOPs','Contract Templates','Expenses','Banking','Reports','Milestones','Feasibility','Investment Ladder','Pipeline','Land & Sites','Planning & Approvals','Design','Project Team','Construction Schedule','Procurement','Handover','Build-to-Rent','Tenders & Agreements','Risk Register','Project Finance','Cash Flow & Profit','Development Reports','Site Assessments','Stock & Materials','Team Schedule','Insurance & Regulations']
const DEV_SHARED_TOOLS: Record<string,string> = {
  'Tasks':'/staff-centre/tasks','Approvals':'/staff-centre/approvals','Calendar':'/staff-centre/calendar','CRM':'/staff-centre/crm',
  'Inbox':'/staff-centre/inbox','Email':'/staff-centre/email','Workflows':'/staff-centre/ai-command-centre/workflows','AI Assistant':'/staff-centre/ai-command-centre',
  'Portal Access':'/staff-centre/portal-access','Activity Log':'/staff-centre/activity-log','Signed Documents':'/staff-centre/documents',
  'WhatsApp & SMS':'/staff-centre/inbox','Meetings':'/staff-centre/meetings','Team Management':'/settings','Integrations':'/integrations',
}
const DEV_NAV_GROUPS = [
  { label: 'OVERVIEW', items: ['Dashboard'] },
  { label: 'PIPELINE', items: ['Pipeline','Land & Sites','Site Assessments'] },
  { label: 'PROJECTS', items: ['Projects','Units','Rooms','Checklist','Milestones','Feasibility','Investment Ladder','Planning & Approvals','Design','Project Team','Team Schedule'] },
  { label: 'CONSTRUCTION', items: ['Construction Schedule','Procurement','Handover','Build-to-Rent','Stock & Materials'] },
  { label: 'OPERATIONS', items: ['Contractors','Service','Snagging','Tenders & Agreements'] },
  { label: 'COMPLIANCE', items: ['Compliance','Health & Safety','Risk Register','Insurance & Regulations'] },
  { label: 'FINANCE', items: ['Budget','Investors','Expenses','Banking','Project Finance','Cash Flow & Profit'] },
  { label: 'DOCUMENTS', items: ['Documents'] },
  { label: 'COMPANY', items: ['Company SOPs','Contract Templates'] },
  { label: 'REPORTS', items: ['Reports','Development Reports'] },
  { label: 'SHARED TOOLS', items: Object.keys(DEV_SHARED_TOOLS) },
]

const CHECKLIST_TEMPLATE = [
  { phase: 'Pre-construction', tasks: ['Land title confirmed','Architectural drawings approved','Planning permission granted','Soil survey completed'] },
  { phase: 'Financing', tasks: ['Budget approved','Funding secured'] },
  { phase: 'Site prep', tasks: ['Site cleared','Groundworks and foundation poured'] },
  { phase: 'Structural', tasks: ['Blockwork complete','Roof structure complete','Structural inspection signed off'] },
  { phase: 'MEP', tasks: ['Electrical rough-in','Plumbing rough-in','HVAC installed'] },
  { phase: 'Interior', tasks: ['Insulation and plastering','Flooring laid','Fixtures installed','Painting complete'] },
  { phase: 'Exterior', tasks: ['Windows and doors fitted','Render/cladding complete','Landscaping done'] },
  { phase: 'Final', tasks: ['Snagging list cleared','Certificate of occupancy issued','Handover complete'] },
]
const PRICE_CURRENCIES = [{ code:'USD', symbol:'US$' }, { code:'GBP', symbol:'£' }, { code:'JMD', symbol:'J$' }, { code:'EUR', symbol:'€' }, { code:'CAD', symbol:'C$' }, { code:'AED', symbol:'AED ' }]
const priceSymbol = (code?: string | null) => code ? (PRICE_CURRENCIES.find(c => c.code === code)?.symbol ?? code + ' ') : cur()
const fmtPrice = (u: any) => (u.price == null || u.price === '' || Number(u.price) === 0) ? 'Price TBC' : `${priceSymbol(u.price_currency)}${Number(u.price).toLocaleString()}`
const UNIT_STATUSES = ['Planned','Under construction','Available','Reserved','Exchanged','Completed']
const lbl: React.CSSProperties = { display:'block', fontSize:13, fontWeight:500, color:'#344054', marginBottom:5 }
const inp: React.CSSProperties = { width:'100%', padding:'10px 12px', borderRadius:8, border:'1px solid #D0D5DD', fontSize:14, fontFamily:'inherit', boxSizing:'border-box' }

async function uploadFile(file: File, folder: string): Promise<string | null> {
  const ext = file.name.split('.').pop()
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const { error } = await supabase.storage.from('pm-files').upload(path, file)
  if (error) { console.error(error); return null }
  const { data } = supabase.storage.from('pm-files').getPublicUrl(path)
  return data.publicUrl
}

function FileUpload({ label, value, onChange, folder, imageOnly }: { label: string; value: string; onChange: (url: string) => void; folder: string; imageOnly?: boolean }) {
  const [uploading, setUploading] = useState(false)
  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const url = await uploadFile(file, folder)
    if (url) onChange(url)
    setUploading(false)
  }
  return (
    <div>
      <label style={lbl}>{label}</label>
      <div style={{ display:'flex', gap:8, alignItems:'center' }}>
        <label style={{ flex:1, padding:'10px 12px', borderRadius:8, border:'2px dashed #D0D5DD', fontSize:13, color:'#667085', cursor:'pointer', display:'flex', alignItems:'center', gap:8, background:'#F9FAFB' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          {uploading ? 'Uploading…' : value ? (imageOnly ? 'Replace image' : 'Replace file') : (imageOnly ? 'Upload image (JPG, PNG)' : 'Upload file (PDF, JPG, PNG)')}
          <input type="file" accept={imageOnly ? '.jpg,.jpeg,.png,.webp' : '.pdf,.jpg,.jpeg,.png'} onChange={handle} style={{ display:'none' }} />
        </label>
        {value && <a href={value} target="_blank" rel="noreferrer" style={{ fontSize:12, color:'#2F6DB5', fontWeight:500, textDecoration:'none', whiteSpace:'nowrap' }}>View file</a>}
      </div>
      {value && <div style={{ fontSize:11, color:'#10B981', marginTop:4 }}>✓ File uploaded</div>}
    </div>
  )
}

function Modal({ title, onClose, children }: any) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:50 }} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{ background:'#fff', borderRadius:16, padding:32, width:'100%', maxWidth:520, margin:'0 16px', maxHeight:'90vh', overflowY:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:24 }}>
          <h2 style={{ fontSize:18, fontWeight:600, margin:0 }}>{title}</h2>
          <button onClick={onClose} style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'#667085' }}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

const STATUS_COLORS: Record<string,{bg:string,color:string}> = {
  planning: { bg:'#EAF3FC', color:'#2F6DB5' },
  active: { bg:'#D1FAE5', color:'#059669' },
  on_hold: { bg:'#FEF3C7', color:'#D97706' },
  completed: { bg:'#F3F4F6', color:'#6B7280' },
  proposed: { bg:'#EDE9FE', color:'#6D28D9' },
  approved: { bg:'#CFFAFE', color:'#0E7490' },
  archived: { bg:'#F3F4F6', color:'#98A2B3' },
  pending: { bg:'#FEF3C7', color:'#D97706' },
  paid: { bg:'#D1FAE5', color:'#059669' },
  over_budget: { bg:'#FEE2E2', color:'#DC2626' },
}


function CashFlowTab({transactions}:{transactions:any[]}) {
  const year = new Date().getFullYear()
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const cfData = months.map((m,i)=>{
    const inflow = transactions.filter(t=>t.type==='Income'&&t.date?.startsWith(year+'-'+(String(i+1).padStart(2,'0')))).reduce((s:number,t:any)=>s+parseFloat(t.amount||0),0)
    const outflow = transactions.filter(t=>t.type==='Expense'&&t.date?.startsWith(year+'-'+(String(i+1).padStart(2,'0')))).reduce((s:number,t:any)=>s+parseFloat(t.amount||0),0)
    return {m, inflow, outflow, net: inflow-outflow}
  })
  const maxVal = Math.max(...cfData.map(d=>Math.max(d.inflow,d.outflow,Math.abs(d.net))),1)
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
          {[0,0.25,0.5,0.75,1].map((p,i)=>(
            <g key={i}>
              <line x1={PAD} y1={y(maxVal*p)} x2={W-PAD} y2={y(maxVal*p)} stroke='#F2F4F7' strokeWidth='1'/>
              <text x={PAD-4} y={y(maxVal*p)+4} textAnchor='end' fontSize='9' fill='#98A2B3'>{cur()}{(maxVal*p).toFixed(0)}</text>
            </g>
          ))}
          {months.map((m,i)=>(
            <text key={m} x={x(i)} y={H-4} textAnchor='middle' fontSize='9' fill='#98A2B3'>{m}</text>
          ))}
          <path d={line(cfData.map(d=>d.inflow))+' L'+x(11)+' '+(H-PAD)+' L'+x(0)+' '+(H-PAD)+' Z'} fill='#10B98115'/>
          <path d={line(cfData.map(d=>d.inflow))} fill='none' stroke='#10B981' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'/>
          <path d={line(cfData.map(d=>d.outflow))} fill='none' stroke='#EF4444' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'/>
          <path d={line(cfData.map(d=>d.net))} fill='none' stroke='#2F6DB5' strokeWidth='2' strokeDasharray='4 3' strokeLinecap='round' strokeLinejoin='round'/>
          {cfData.map((d,i)=>(
            <g key={i}>
              <circle cx={x(i)} cy={y(d.inflow)} r='3' fill='#10B981'/>
              <circle cx={x(i)} cy={y(d.outflow)} r='3' fill='#EF4444'/>
              <circle cx={x(i)} cy={y(d.net)} r='3' fill='#2F6DB5'/>
            </g>
          ))}
        </svg>
      </div>
      <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
        <div style={{display:'grid',gridTemplateColumns:'120px 1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,gap:8}}>
          <span>Month</span><span>Money In</span><span>Money Out</span><span>Net</span><span>Cumulative</span>
        </div>
        {cfData.map((d,i)=>{
          cumulative+=d.net
          return(
            <div key={d.m} style={{display:'grid',gridTemplateColumns:'120px 1fr 1fr 1fr 1fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',gap:8,background:i%2===0?'#fff':'#FAFAFA'}}>
              <span style={{fontWeight:500,color:'#323338'}}>{d.m} {year}</span>
              <span style={{color:'#10B981'}}>{cur()}{d.inflow.toLocaleString()}</span>
              <span style={{color:'#EF4444'}}>{cur()}{d.outflow.toLocaleString()}</span>
              <span style={{fontWeight:600,color:d.net>=0?'#10B981':'#EF4444'}}>{cur()}{d.net.toLocaleString()}</span>
              <span>{cur()}{cumulative.toLocaleString()}</span>
            </div>
          )
        })}
        <div style={{display:'grid',gridTemplateColumns:'120px 1fr 1fr 1fr 1fr',padding:'14px 20px',background:'#F9FAFB',fontSize:13,fontWeight:700,color:'#323338',gap:8,borderTop:'2px solid #E4E7EC'}}>
          <span>TOTAL {year}</span>
          <span style={{color:'#10B981'}}>{cur()}{cfData.reduce((s,d)=>s+d.inflow,0).toLocaleString()}</span>
          <span style={{color:'#EF4444'}}>{cur()}{cfData.reduce((s,d)=>s+d.outflow,0).toLocaleString()}</span>
          <span>{cur()}{cfData.reduce((s,d)=>s+d.net,0).toLocaleString()}</span>
          <span>—</span>
        </div>
      </div>
    </div>
  )
}
export default function DevPage() {
  const [tab, setTab] = useState('Dashboard')
  const [stageUnit, setStageUnit] = useState<string | null>(null)
  useEffect(() => { const t = new URLSearchParams(window.location.search).get('tab'); if (t && TABS.includes(t)) setTab(t) }, [])

  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  const [loading, setLoading] = useState(true)
  const [expenses, setExpenses] = useState<any[]>([])
  const [showAddExpense, setShowAddExpense] = useState(false)
  const [expForm, setExpForm] = useState({description:'',vendor:'',category:'Overhead',amount:'',date:'',status:'Unpaid',is_recurring:false,notes:'',property_name:''})
  const [expEditId, setExpEditId] = useState<string|null>(null)
  const [bankEditId, setBankEditId] = useState<string|null>(null)
  const [expensePropertyFilter, setExpensePropertyFilter] = useState('All')
  const [bankAccounts, setBankAccounts] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [showAddBank, setShowAddBank] = useState(false)
  const [showAddTx, setShowAddTx] = useState(false)
  const [bankForm, setBankForm] = useState({name:'',type:'Current',balance:'',currency:'GBP'})
  const [txForm, setTxForm] = useState({account:'',description:'',amount:'',type:'Income',date:'',category:'Rent',status:'Unreconciled'})
  const [bankingTab, setBankingTab] = useState('Overview')
  const [reportTab, setReportTab] = useState('P&L')
  const [modal, setModal] = useState<string|null>(null)
  const [form, setForm] = useState<any>({})
  const [editId, setEditId] = useState<string|null>(null)
  const [saving, setSaving] = useState(false)
  const [projects, setProjects] = useState<any[]>([])
  const [acctId, setAcctId] = useState('')
  const [projFilter, setProjFilter] = useState('all')
  const [units, setUnits] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [openDesc, setOpenDesc] = useState<Record<string, boolean>>({})
  const [compliance, setCompliance] = useState<any[]>([])
  const [snags, setSnags] = useState<any[]>([])
  const [healthSafety, setHealthSafety] = useState<any[]>([])
  const [budgetItems, setBudgetItems] = useState<any[]>([])
  const [investors, setInvestors] = useState<any[]>([])
  const [investorPayments, setInvestorPayments] = useState<any[]>([])
  const [expandedInvestor, setExpandedInvestor] = useState<string|null>(null)
  const [documents, setDocuments] = useState<any[]>([])
  const [milestones, setMilestones] = useState<any[]>([])
  const [devExpenses, setDevExpenses] = useState<any[]>([])
  const [savings, setSavings] = useState<any[]>([])
  const [phasing, setPhasing] = useState<any[]>([])
  const [approvals, setApprovals] = useState<any[]>([])
  const [teamRows, setTeamRows] = useState<any[]>([])
  // One project picked once and shared by every Developments tab (Checklist, Milestones, Units, Planning & Approvals and the record tabs). Remembered in this browser.
  const [devProject, setDevProjectRaw] = useState('')
  const setDevProject = (id: string) => { setDevProjectRaw(id); try { localStorage.setItem('dev-selected-project', id) } catch { /* not kept */ } }
  useEffect(() => { try { const v = localStorage.getItem('dev-selected-project'); if (v) setDevProjectRaw(v) } catch { /* default */ } }, [])
  const [expandedPhase, setExpandedPhase] = useState<string|null>(null)
  const [editTaskId, setEditTaskId] = useState<string|null>(null)
  const [editTaskName, setEditTaskName] = useState('')
  const [newTaskName, setNewTaskName] = useState('')
  const [seeding, setSeeding] = useState(false)

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.location.href = '/login'; return }
      const accountId = await getAccountId(user)
      setAcctId(accountId)
      await loadAll(accountId)
      setLoading(false)
    }
    init()
  }, [])

  useEffect(() => {
    const tick = () => { if (!document.hidden && !modal) loadAll() }
    const id = setInterval(tick, 30000)
    window.addEventListener('focus', tick)
    return () => { clearInterval(id); window.removeEventListener('focus', tick) }
  }, [modal])

  async function loadAll(uid?: string) {
    let userId = uid
    if (!userId) { const {data:{user}} = await supabase.auth.getUser(); userId = user ? await getAccountId(user) : undefined }
    const [p, b, i, ip, d, m, ex, un, cp, sn, hs, ba, dx, sv, ap] = await Promise.all([
      supabase.from('dev_projects').select('*').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_budget_items').select('*, dev_projects(name)').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_investors').select('*, dev_projects(name)').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_investor_payments').select('*').eq('user_id',userId).order('date', { ascending: false }),
      supabase.from('dev_documents').select('*, dev_projects(name)').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_milestones').select('*, dev_projects(name)').eq('user_id',userId).order('due_date', { ascending: true }),
      supabase.from('office_expenses').select('*').eq('user_id',userId).order('date', { ascending: false }),
      supabase.from('dev_units').select('*, dev_projects(name)').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_compliance').select('*, dev_projects(name)').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_snagging').select('*, dev_projects(name), dev_units(unit_number)').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_health_safety').select('*, dev_projects(name)').eq('user_id',userId).order('date', { ascending: false }),
      supabase.from('dev_bank_accounts').select('*').eq('user_id',userId).order('created_at', { ascending: false }),
      supabase.from('dev_expenses').select('*').eq('user_id',userId).order('spent_on', { ascending: false }),
      supabase.from('dev_savings').select('*').eq('user_id',userId).order('saved_on', { ascending: false }),
      supabase.from('dev_planning').select('id,project_id,milestone_id,kind,authority,status').eq('user_id',userId),
    ])
    const [lDes, lSite, lTen, lIns, lHan, lPro, lTeam, lPhasing] = await Promise.all([
      supabase.from('dev_designs').select('id,project_id,milestone_id,item,status').eq('user_id',userId).not('milestone_id','is',null),
      supabase.from('dev_site_assessments').select('id,project_id,milestone_id,kind,status').eq('user_id',userId).not('milestone_id','is',null),
      supabase.from('dev_tenders').select('id,project_id,milestone_id,title,status').eq('user_id',userId).not('milestone_id','is',null),
      supabase.from('dev_insurance').select('id,project_id,milestone_id,title,status').eq('user_id',userId).not('milestone_id','is',null),
      supabase.from('dev_handover').select('id,project_id,milestone_id,unit,kind,status').eq('user_id',userId).not('milestone_id','is',null),
      supabase.from('dev_procurement').select('id,project_id,milestone_id,material,status,quantity,unit_cost').eq('user_id',userId).not('milestone_id','is',null),
      supabase.from('dev_team').select('id,project_id,person_name,role').eq('user_id',userId),
      supabase.from('dev_phasing').select('*').eq('user_id',userId).order('sort_order'),
    ])
    setTeamRows(lTeam.data ?? [])
    setPhasing(lPhasing.data ?? [])
    const linkedAll = [
      ...(ap.data ?? []).map((a:any) => ({ id:'p'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Approval', label:a.authority||a.kind, status:a.status, tab:'Planning & Approvals', done:String(a.status).startsWith('Approved'), bad:a.status==='Refused' })),
      ...(lDes.data ?? []).map((a:any) => ({ id:'d'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Design', label:a.item, status:a.status, tab:'Design', done:a.status==='Approved', bad:false })),
      ...(lSite.data ?? []).map((a:any) => ({ id:'s'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Assessment', label:a.kind, status:a.status, tab:'Site Assessments', done:a.status==='Done', bad:a.status==='Needs follow-up' })),
      ...(lTen.data ?? []).map((a:any) => ({ id:'t'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Tender', label:a.title, status:a.status, tab:'Tenders & Agreements', done:a.status==='Awarded'||a.status==='Signed', bad:a.status==='Rejected'||a.status==='Expired' })),
      ...(lHan.data ?? []).map((a:any) => ({ id:'h'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Handover', label:`${a.kind}${a.unit?' ('+a.unit+')':''}`, status:a.status, tab:'Handover', done:a.status==='Done', bad:false })),
      ...(lPro.data ?? []).map((a:any) => ({ id:'o'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Purchase', label:`${a.material}${(parseFloat(a.quantity)||0)*(parseFloat(a.unit_cost)||0)>0?' · '+cur()+Math.round((parseFloat(a.quantity)||0)*(parseFloat(a.unit_cost)||0)).toLocaleString():''}`, status:a.status, tab:'Procurement', done:a.status==='Delivered', bad:a.status==='Cancelled' })),
      ...(lIns.data ?? []).map((a:any) => ({ id:'i'+a.id, milestone_id:a.milestone_id, project_id:a.project_id, prefix:'Insurance', label:a.title, status:a.status, tab:'Insurance & Regulations', done:a.status==='Active', bad:a.status==='Expired'||a.status==='Cancelled' })),
    ]
    setApprovals(linkedAll)
    setDevExpenses(dx.data ?? [])
    setSavings(sv.data ?? [])
    setBankAccounts(ba.data ?? [])
    setProjects(p.data ?? [])
    setBudgetItems(b.data ?? [])
    setInvestors(i.data ?? [])
    setInvestorPayments(ip.data ?? [])
    setDocuments(d.data ?? [])
    setMilestones(m.data ?? [])
    setExpenses(ex.data ?? [])
    setUnits(un.data ?? [])
    { const rr = await supabase.from('dev_rooms').select('*').eq('user_id',userId).order('sort_order'); setRooms(rr.data ?? []) }
    setCompliance(cp.data ?? [])
    setSnags(sn.data ?? [])
    setHealthSafety(hs.data ?? [])
  }

  function openExpenseEdit(e: any) {
    const f: any = {}
    for (const k of Object.keys(expForm)) f[k] = e[k] ?? (typeof (expForm as any)[k] === 'boolean' ? false : '')
    f.amount = e.amount != null ? String(e.amount) : ''
    setExpForm(f); setExpEditId(e.id); setShowAddExpense(true)
  }

  async function saveBankAccount() {
    if (!bankForm.name) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const bpayload = { ...bankForm, balance: parseFloat(bankForm.balance)||0 }
    const { error } = bankEditId
      ? await supabase.from('dev_bank_accounts').update(bpayload).eq('id', bankEditId)
      : await supabase.from('dev_bank_accounts').insert({ ...bpayload, user_id: accountId })
    if (error) { alert(error.message); return }
    await loadAll()
    setBankForm({name:'',type:'Current',balance:'',currency:'GBP'})
    setBankEditId(null)
    setShowAddBank(false)
  }

  async function deleteBankAccount(id: string) {
    await supabase.from('dev_bank_accounts').delete().eq('id', id)
    setBankAccounts(bankAccounts.filter((x:any)=>x.id!==id))
  }

  function openBankEdit(a: any) {
    setBankForm({ name: a.name ?? '', type: a.type ?? 'Current', balance: a.balance != null ? String(a.balance) : '', currency: a.currency ?? 'GBP' })
    setBankEditId(a.id); setShowAddBank(true)
  }

  async function addExpense() {
    if (!expForm.description || !expForm.amount) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const payload = { ...expForm, amount: parseFloat(expForm.amount) }
    const { error } = expEditId
      ? await supabase.from('office_expenses').update(payload).eq('id', expEditId)
      : await supabase.from('office_expenses').insert({ ...payload, user_id: accountId })
    if (error) { alert(error.message); return }
    await loadAll()
    setExpForm({description:'',vendor:'',category:'Overhead',amount:'',date:'',status:'Unpaid',is_recurring:false,notes:'',property_name:''})
    setExpEditId(null)
    setShowAddExpense(false)
  }

  async function deleteExpense(id: string) {
    await supabase.from('office_expenses').delete().eq('id', id)
    setExpenses(expenses.filter((x:any)=>x.id!==id))
  }

  async function toggleExpensePaid(id: string, status: string) {
    await supabase.from('office_expenses').update({ status }).eq('id', id)
    setExpenses(expenses.map((x:any)=>x.id===id?{...x,status}:x))
  }

  async function duplicateToNextMonth(e: any) {
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    let nextDate = null
    if (e.date) {
      const d = new Date(e.date)
      d.setMonth(d.getMonth() + 1)
      nextDate = d.toISOString().slice(0,10)
    }
    const { error } = await supabase.from('office_expenses').insert({
      user_id: accountId, description: e.description, vendor: e.vendor,
      category: e.category, amount: e.amount, date: nextDate, status: 'Unpaid', is_recurring: true, notes: e.notes, property_name: e.property_name,
    })
    if (error) { alert(error.message); return }
    await loadAll()
  }

  async function seedChecklist(projectId: string) {
    if (!projectId) return
    setSeeding(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const rows = CHECKLIST_TEMPLATE.flatMap(group => group.tasks.map(task => ({
      user_id: accountId, project_id: projectId, phase: group.phase, name: task, status: 'pending',
    })))
    const { error } = await supabase.from('dev_milestones').insert(rows)
    if (error) alert(error.message)
    await loadAll()
    setSeeding(false)
  }

  async function renameChecklistItem(id: string) {
    const name = editTaskName.trim()
    if (!name) return
    await supabase.from('dev_milestones').update({ name }).eq('id', id)
    setMilestones(prev => prev.map(m => m.id === id ? { ...m, name } : m))
    setEditTaskId(null)
  }

  async function deleteChecklistItem(id: string) {
    await supabase.from('dev_milestones').delete().eq('id', id)
    setMilestones(prev => prev.filter(m => m.id !== id))
  }

  async function addChecklistItem(projectId: string, phase: string) {
    const name = newTaskName.trim()
    if (!name) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const { data } = await supabase.from('dev_milestones').insert({ user_id: accountId, project_id: projectId, phase, name, status: 'pending' }).select('*, dev_projects(name)').single()
    if (data) setMilestones(prev => [...prev, data])
    setNewTaskName('')
  }

  async function toggleChecklistItem(id: string, completed: boolean) {
    const newStatus = completed ? 'completed' : 'pending'
    await supabase.from('dev_milestones').update({ status: newStatus }).eq('id', id)
    setMilestones(prev => prev.map(m => m.id === id ? { ...m, status: newStatus } : m))
  }

  async function save(table: string, data: any) {
    // Same fix applied to Estate Agency: an empty <input type="date">
    // produces '', but Postgres needs NULL for an empty DATE/NUMERIC
    // column. Sanitizing here (rather than per-form) covers every
    // save in this file, present and future.
    const sanitized = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? null : v]))
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    if (editId) {
      const { error } = await supabase.from(table).update(sanitized).eq('id', editId)
      if (error) { alert(error.message); setSaving(false); return }
    } else {
      const { error } = await supabase.from(table).insert([{ ...sanitized, user_id: accountId }])
      if (error) { alert(error.message); setSaving(false); return }
    }
    setSaving(false); setModal(null); setForm({}); setEditId(null)
    await loadAll()
  }

  async function del(table: string, id: string) {
    if (table === 'dev_projects') {
      // Investors and documents block the delete at the database. Keep them: unlink them from the project so they stay in their own tabs.
      const [inv, docs] = await Promise.all([
        supabase.from('dev_investors').select('id', { count: 'exact', head: true }).eq('project_id', id),
        supabase.from('dev_documents').select('id', { count: 'exact', head: true }).eq('project_id', id),
      ])
      const ni = inv.count || 0, nd = docs.count || 0
      const extra = ni || nd ? ` Its ${ni} investor record${ni === 1 ? '' : 's'} and ${nd} document${nd === 1 ? '' : 's'} will be kept in the Investors and Documents tabs, no longer linked to a project.` : ''
      if (!confirm(`Delete this project?${extra} This cannot be undone.`)) return
      if (ni) { const r = await supabase.from('dev_investors').update({ project_id: null }).eq('project_id', id); if (r.error) { alert('Could not delete: ' + r.error.message); return } }
      if (nd) { const r = await supabase.from('dev_documents').update({ project_id: null }).eq('project_id', id); if (r.error) { alert('Could not delete: ' + r.error.message); return } }
    } else if (!confirm('Delete?')) return
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) { alert('Could not delete: ' + error.message); return }
    await loadAll()
  }

  function openEdit(modalName: string, record: any) {
    const { dev_projects, ...clean } = record
    setForm(clean); setEditId(record.id); setModal(modalName)
  }

  const effProject = (devProject === 'all' || projects.some(pr => pr.id === devProject)) ? devProject
    : (projects.find(pr => milestones.some(m => m.project_id === pr.id))?.id ?? projects[0]?.id ?? '')
  const checklistProjectId = effProject === 'all' ? '' : effProject
  const setChecklistProjectId = setDevProject
  const totalBudget = budgetItems.reduce((s, b) => s + (b.budgeted ?? 0), 0)
  // Spent = budget-line actuals + expenses logged against phase steps (one real cost is recorded once, in one place)
  const totalSpent = budgetItems.reduce((s, b) => s + (b.actual ?? 0), 0) + devExpenses.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0) + projects.reduce((s, pr) => s + expenses.filter((e:any) => e.property_name === pr.name).reduce((t:number, e:any) => t + (parseFloat(e.amount) || 0), 0), 0)
  const selProj = effProject || 'all'
  useEffect(() => { const pr = projects.find((x:any) => x.id === effProject); setExpensePropertyFilter(f => pr ? pr.name : (effProject === 'all' ? 'All' : f)) }, [effProject, projects]) // eslint-disable-line react-hooks/exhaustive-deps
  const inProj = (r: any) => selProj === 'all' || r.project_id === selProj
  const invShown = investors.filter(inProj)
  const invTotal = invShown.reduce((s, i) => s + (i.investment_amount ?? 0), 0)
  const invPaid = investorPayments.filter(pm => invShown.some(i => i.id === pm.investor_id)).reduce((s, pm) => s + (pm.amount ?? 0), 0)
  const docsShown = documents.filter(inProj)
  const compShown = compliance.filter(inProj)
  const snagsShown = snags.filter(inProj)
  const hsShown = healthSafety.filter(inProj)
  const projectPicker = (rows: any[]) => (
    <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:14 }}>
      <label style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em' }}>Project</label>
      <select value={selProj} onChange={e=>setDevProject(e.target.value)} style={{ padding:'8px 12px', border:'1px solid #D0D5DD', borderRadius:8, fontSize:14, fontFamily:'inherit', background:'#fff', color:'#323338', minWidth:240 }}>
        {projects.map(pr=><option key={pr.id} value={pr.id}>{pr.name} ({rows.filter(r=>r.project_id===pr.id).length})</option>)}
        <option value="all">All projects ({rows.length})</option>
      </select>
    </div>
  )
  function projectSaved(projectId: string) { return savings.filter(x => x.project_id === projectId).reduce((s, x) => s + (parseFloat(x.amount) || 0), 0) }
  function projectPhase(projectId: string) { const it = milestones.filter(m => m.project_id === projectId && m.phase).sort((a:any,b:any)=>(a.sort_order??1e9)-(b.sort_order??1e9)); const n = it.find(m => m.status !== 'completed'); return it.length ? { name: n ? String(n.phase) : 'All phases complete', done: it.filter(m => m.status === 'completed').length, total: it.length } : null }
  function projectBudget(projectId: string) { return budgetItems.filter(b => b.project_id === projectId).reduce((s, b) => s + (b.budgeted ?? 0), 0) }
  function taggedSpent(projectId: string) { const nm = projects.find(pr => pr.id === projectId)?.name; return nm ? expenses.filter((e:any) => e.property_name === nm).reduce((s:number, e:any) => s + (parseFloat(e.amount) || 0), 0) : 0 }
  function projectSpent(projectId: string) { return taggedSpent(projectId) + budgetItems.filter(b => b.project_id === projectId).reduce((s, b) => s + (b.actual ?? 0), 0) + devExpenses.filter(e => e.project_id === projectId).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0) }
  const totalInvestment = investors.reduce((s, i) => s + (i.investment_amount ?? 0), 0)
  const totalPaidBack = investorPayments.reduce((s, p) => s + (p.amount ?? 0), 0)
  function paidBackTo(investorId: string) { return investorPayments.filter(p => p.investor_id === investorId).reduce((s, p) => s + (p.amount ?? 0), 0) }
  function paybackLabel(i: any) {
    if (!i.payback_value) return 'No terms set'
    return i.payback_type === 'fixed' ? `${cur()}${Number(i.payback_value).toLocaleString()} fixed fee, ${i.payback_frequency}` : `${i.payback_value}% payback, ${i.payback_frequency}`
  }
  const activeProjects = projects.filter(p => p.status === 'active').length
  const today = new Date().toISOString().split('T')[0]

  if (loading) return <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:"'Inter',sans-serif", color:'#98A2B3' }}>Loading...</div>

  return (
    <div style={{ minHeight:'100vh', background:'#F7F8FA', fontFamily:"'Inter',sans-serif", display:'flex' }}>
      {/* Sidebar */}
      <div style={{ width:200, background:'#fff', borderRight:'1px solid #E4E7EC', display:'none', flexDirection:'column', flexShrink:0, minHeight:'100vh', overflowY:'auto' }}>
        <div style={{ padding:'16px 16px 12px', borderBottom:'1px solid #E4E7EC', display:'flex', alignItems:'center', gap:8, background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)' }}>
          <div style={{ width:8, height:8, background:'#2F6DB5', borderRadius:'50%' }} />
          <span style={{ fontSize:14, fontWeight:700, color:'#1D4E89' }}>Developments</span>
        </div>
        <div style={{ padding:'8px 10px' }}>
          {DEV_NAV_GROUPS.map(group=>(
            <div key={group.label}>
              <div style={{ fontSize:10, fontWeight:700, color:'#98A2B3', textTransform:'uppercase', letterSpacing:'0.06em', padding:'10px 10px 4px', marginTop:8 }}>{group.label}</div>
              {group.items.map(t=>(
                <button key={t} onClick={()=>{setTab(t)}} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', width:'100%', padding:'8px 12px', borderRadius:6, border:tab===t?'1px solid #2F6DB5':'1px solid transparent',background:tab===t?'#B9D6F2':'transparent', color:tab===t?'#1D4E89':'#344054', fontSize:13, fontWeight:tab===t?600:400, cursor:'pointer', fontFamily:'inherit', textAlign:'left', marginBottom:2 }}>{t}</button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Main */}
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <div style={{padding:'10px 24px',background:'#F7F8FA',borderBottom:'1px solid #E4E7EC'}}><a href="/property" style={{fontSize:13,fontWeight:600,color:'#2F6DB5',textDecoration:'none'}}>&larr; Real Estate Intelligence</a></div>
        <ModuleTabStrip module="dev" current={tab} groups={DEV_NAV_GROUPS}
          onSelect={t=>{ if(DEV_SHARED_TOOLS[t]){ window.location.assign(DEV_SHARED_TOOLS[t]); return } setTab(t) }} />
        <div style={{ background:'#fff', borderBottom:'1px solid #E4E7EC', padding:'0 24px', height:56, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <span style={{ fontSize:13, color:'#667085' }}>Dashboard</span>
            {tab!=='Dashboard'&&<><span style={{ color:'#D0D5DD' }}>/</span><span style={{ fontSize:13, fontWeight:600, color:'#323338' }}>{tab}</span></>}
          </div>
          <div style={{ display:'flex', gap:8 }}>
            {tab==='Projects' && <button onClick={()=>{setModal('project');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ New Project</button>}
            {tab==='Units' && <button onClick={()=>{setModal('unit');setForm({status:'Available',price_currency:'USD'});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Unit</button>}
            {tab==='Compliance' && <button onClick={()=>{setModal('compliance');setForm({status:'Pending'});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Record</button>}
            {tab==='Snagging' && <button onClick={()=>{setModal('snag');setForm({priority:'Medium',status:'Open'});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Report Snag</button>}
            {tab==='Health & Safety' && <button onClick={()=>{setModal('healthsafety');setForm({record_type:'Site Diary'});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Record</button>}
            {tab==='Budget' && <button onClick={()=>{setModal('budget');setForm(effProject&&effProject!=='all'?{project_id:effProject}:{});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Budget Item</button>}
            {tab==='Investors' && <button onClick={()=>{setModal('investor');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Investor</button>}
            {tab==='Documents' && <button onClick={()=>{setModal('document');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Document</button>}
            {tab==='Milestones' && <button onClick={()=>{setModal('milestone');setForm({});setEditId(null)}} style={{ background:'#2F6DB5', color:'#fff', border:'none', borderRadius:8, padding:'9px 18px', fontSize:14, fontWeight:500, cursor:'pointer' }}>+ Add Milestone</button>}
          </div>
        </div>

        <TabBanner module="dev" name={tab} />

        <div style={{ flex:1, padding:24, overflowY:'auto' }}>

        {tab==='Expenses'&&(
          <div>
            <div style={{background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)',border:'1px solid #C9DEF3',borderRadius:12,padding:24,marginBottom:20,color:'#1D4E89',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',opacity:0.6,marginBottom:6}}>TOTAL SPENT · ALL TIME</div>
                <div style={{fontSize:36,fontWeight:800}}>{cur()}{expenses.reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0).toLocaleString()}</div>
                <div style={{fontSize:13,opacity:0.6,marginTop:4}}>{expenses.length} records</div>
              </div>
              <button onClick={()=>setShowAddExpense(true)} style={{padding:'10px 20px',borderRadius:8,border:'none',background:'#fff',color:'#323338',fontSize:13,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>+ Add</button>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20}}>
              {['Property','Utilities','Staff','Overhead'].map(cat=>(
                <div key={cat} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',marginBottom:8}}>{cat}</div>
                  <div style={{fontSize:22,fontWeight:700,color:'#323338'}}>{cur()}{expenses.filter((e:any)=>e.category===cat).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0).toLocaleString()}</div>
                </div>
              ))}
            </div>
            {showAddExpense&&(
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
                <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>{expEditId?'Edit expense':'Add expense'}</h3>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Description *</label><input value={expForm.description} onChange={e=>setExpForm({...expForm,description:e.target.value})} placeholder="e.g. Cleaning supplies" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Vendor</label><input value={expForm.vendor} onChange={e=>setExpForm({...expForm,vendor:e.target.value})} placeholder="e.g. Amazon" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Property / Project</label><select value={expForm.property_name} onChange={e=>setExpForm({...expForm,property_name:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>
                    <option value="">Office / General (not property-specific)</option>
                    {projects.map((p:any)=><option key={p.id} value={p.name}>{p.name}</option>)}
                  </select></div>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Category</label><select value={expForm.category} onChange={e=>setExpForm({...expForm,category:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['Property','Staff','Overhead','Maintenance','Marketing','Insurance','Utilities','Other'].map(c=><option key={c}>{c}</option>)}</select></div>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Amount ({cur()})</label><input value={expForm.amount} onChange={e=>setExpForm({...expForm,amount:e.target.value})} type="number" placeholder="0.00" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Date</label><input value={expForm.date} onChange={e=>setExpForm({...expForm,date:e.target.value})} type="date" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                  <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Status</label><select value={expForm.status} onChange={e=>setExpForm({...expForm,status:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['Paid','Unpaid'].map(s=><option key={s}>{s}</option>)}</select></div>
                  <div style={{display:'flex',alignItems:'center',gap:8,paddingTop:22}}><input type="checkbox" id="is_recurring" checked={expForm.is_recurring} onChange={e=>setExpForm({...expForm,is_recurring:e.target.checked})}/><label htmlFor="is_recurring" style={{fontSize:13,color:'#344054',cursor:'pointer'}}>Recurring monthly bill</label></div>
                </div>
                <div style={{display:'flex',gap:8}}>
                  <button onClick={addExpense} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{expEditId?'Save changes':'Add expense'}</button>
                  <button onClick={()=>{setShowAddExpense(false);setExpEditId(null)}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                </div>
              </div>
            )}
            {/* Filter by project: same drop-down as the other Developments tabs, plus Office / General */}
            <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const,marginBottom:16}}>
              <label style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,letterSpacing:'0.05em'}}>Project</label>
              <select value={expensePropertyFilter} onChange={e=>{ const v=e.target.value; setExpensePropertyFilter(v); const pr=projects.find((x:any)=>x.name===v); if(pr) setDevProject(pr.id); else if(v==='All') setDevProject('all') }} style={{padding:'8px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:14,fontFamily:'inherit',background:'#fff',color:'#323338',minWidth:240}}>
                {projects.map((p:any)=><option key={p.id} value={p.name}>{p.name} ({expenses.filter((e:any)=>e.property_name===p.name).length})</option>)}
                <option value="Office / General">Office / General ({expenses.filter((e:any)=>!e.property_name).length})</option>
                <option value="All">All ({expenses.length})</option>
              </select>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 120px 130px 110px 90px 90px 90px 70px 30px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,gap:8}}>
                <span>Description</span><span>Property</span><span>Vendor</span><span>Category</span><span>Amount</span><span>Date</span><span>Status</span><span></span><span></span>
              </div>
              {expenses.filter((e:any)=>expensePropertyFilter==='All'?true:expensePropertyFilter==='Office / General'?!e.property_name:e.property_name===expensePropertyFilter).length===0?(<div style={{textAlign:'center' as const,padding:60,color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:12}}>🧾</div><div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No expenses yet</div></div>):expenses.filter((e:any)=>expensePropertyFilter==='All'?true:expensePropertyFilter==='Office / General'?!e.property_name:e.property_name===expensePropertyFilter).map((e:any)=>(
                <div key={e.id} style={{display:'grid',gridTemplateColumns:'1fr 120px 130px 110px 90px 90px 90px 70px 30px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                  <span style={{fontSize:13,fontWeight:500,color:'#323338'}}>{e.description}{e.is_recurring && <span title="Recurring monthly bill" style={{marginLeft:6,fontSize:11}}>🔁</span>}<button onClick={()=>openExpenseEdit(e)} style={{marginLeft:8,fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'1px 8px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button></span>
                  <span style={{fontSize:12,color:'#344054'}}>{e.property_name||<span style={{color:'#98A2B3'}}>Office</span>}</span>
                  <span style={{fontSize:12,color:'#344054'}}>{e.vendor||'—'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,background:'#F2F4F7',color:'#344054'}}>{e.category}</span>
                  <span style={{fontSize:13,fontWeight:600,color:'#EF4444'}}>{cur()}{parseFloat(e.amount).toLocaleString()}</span>
                  <span style={{fontSize:12,color:'#667085'}}>{e.date||'—'}</span>
                  <select value={e.status} onChange={ev=>toggleExpensePaid(e.id, ev.target.value)} style={{fontSize:11,fontWeight:600,padding:'3px 6px',borderRadius:4,border:'none',cursor:'pointer',background:e.status==='Paid'?'#ECFDF5':'#FEF3C7',color:e.status==='Paid'?'#10B981':'#F59E0B'}}>
                    <option value="Paid">Paid</option>
                    <option value="Unpaid">Unpaid</option>
                  </select>
                  <button onClick={()=>duplicateToNextMonth(e)} title="Duplicate to next month" style={{padding:'4px 8px',borderRadius:6,border:'1px solid #D0D5DD',background:'#fff',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Next mo.</button>
                  <button onClick={()=>deleteExpense(e.id)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Banking'&&(
          <div>
            <div style={{display:'flex',gap:4,marginBottom:20,background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:4,width:'fit-content'}}>
              {['Overview','Bank Accounts','Transactions','Reconciliation','Cash Flow'].map(t=>(
                <button key={t} onClick={()=>setBankingTab(t)} style={{padding:'7px 14px',borderRadius:7,border:'none',background:bankingTab===t?'#2F6DB5':'transparent',color:bankingTab===t?'#fff':'#344054',fontSize:13,fontWeight:bankingTab===t?600:400,cursor:'pointer',fontFamily:'inherit'}}>{t}</button>
              ))}
            </div>
            {bankingTab==='Overview'&&(
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,marginBottom:8}}>TOTAL CASH BALANCE</div>
                  <div style={{fontSize:32,fontWeight:800,color:'#323338',marginBottom:4}}>{cur()}{bankAccounts.reduce((s:number,a:any)=>s+(parseFloat(a.balance)||0),0).toLocaleString()}</div>
                  <div style={{fontSize:13,color:'#98A2B3'}}>{bankAccounts.length===0?'No connected accounts':bankAccounts.length+' account(s)'}</div>
                </div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}>
                  <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:12}}>Quick Actions</div>
                  {[{l:'Add Bank Account',d:'Connect or manually add'},{l:'Add Transaction',d:'Record income or expense'},{l:'Reconcile',d:'Match transactions'}].map(a=>(
                    <div key={a.l} onClick={()=>{if(a.l==='Add Bank Account')setShowAddBank(true);if(a.l==='Add Transaction')setShowAddTx(true);if(a.l==='Reconcile')setBankingTab('Reconciliation')}} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0',borderBottom:'1px solid #F2F4F7',cursor:'pointer'}}>
                      <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{a.l}</div><div style={{fontSize:11,color:'#98A2B3'}}>{a.d}</div></div>
                      <span style={{color:'#667085'}}>›</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {bankingTab==='Bank Accounts'&&(
              <div>
                {showAddBank&&(
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
                    <h3 style={{fontSize:15,fontWeight:600,margin:'0 0 16px'}}>{bankEditId?'Edit bank account':'Add bank account'}</h3>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Account name *</label><input value={bankForm.name} onChange={e=>setBankForm({...bankForm,name:e.target.value})} placeholder="e.g. Barclays Business" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Type</label><select value={bankForm.type} onChange={e=>setBankForm({...bankForm,type:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['Current','Savings','Business','Credit'].map(t=><option key={t}>{t}</option>)}</select></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Balance ({cur()})</label><input value={bankForm.balance} onChange={e=>setBankForm({...bankForm,balance:e.target.value})} type="number" placeholder="0.00" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Currency</label><select value={bankForm.currency} onChange={e=>setBankForm({...bankForm,currency:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['GBP','USD','EUR','JMD'].map(c=><option key={c}>{c}</option>)}</select></div>
                    </div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={saveBankAccount} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{bankEditId?'Save changes':'Add account'}</button>
                      <button onClick={()=>{setShowAddBank(false);setBankEditId(null)}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                    </div>
                  </div>
                )}
                {bankAccounts.length===0?(<div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:60,textAlign:'center' as const,color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:12}}>🏦</div><div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:16}}>No bank accounts</div><button onClick={()=>setShowAddBank(true)} style={{padding:'10px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>+ Add Bank Account</button></div>):(
                  <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16}}>
                    {bankAccounts.map((a:any)=>(<div key={a.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24}}><div style={{display:'flex',justifyContent:'space-between',marginBottom:12}}><div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{a.name}</div><span style={{display:'flex',gap:10,alignItems:'center'}}><button onClick={()=>openBankEdit(a)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'2px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>deleteBankAccount(a.id)} style={{background:'none',border:'none',cursor:'pointer',color:'#EF4444',fontSize:16}}>×</button></span></div><div style={{fontSize:28,fontWeight:800,color:'#323338',marginBottom:4}}>{cur()}{parseFloat(a.balance||0).toLocaleString()}</div><div style={{fontSize:12,color:'#98A2B3'}}>{a.type} · {a.currency}</div></div>))}
                    <div onClick={()=>setShowAddBank(true)} style={{background:'#F9FAFB',borderRadius:12,border:'2px dashed #E4E7EC',padding:24,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',color:'#667085',fontSize:13}}>+ Add Account</div>
                  </div>
                )}
              </div>
            )}
            {bankingTab==='Transactions'&&(
              <div>
                {showAddTx&&(
                  <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:16}}>
                    <h3 style={{fontSize:15,fontWeight:600,margin:'0 0 16px'}}>Add transaction</h3>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Description *</label><input value={txForm.description} onChange={e=>setTxForm({...txForm,description:e.target.value})} placeholder="e.g. Rent payment" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Amount ({cur()})</label><input value={txForm.amount} onChange={e=>setTxForm({...txForm,amount:e.target.value})} type="number" placeholder="0.00" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Type</label><select value={txForm.type} onChange={e=>setTxForm({...txForm,type:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['Income','Expense'].map(t=><option key={t}>{t}</option>)}</select></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Date</label><input value={txForm.date} onChange={e=>setTxForm({...txForm,date:e.target.value})} type="date" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                    </div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={()=>{if(!txForm.description||!txForm.amount)return;setTransactions([...transactions,{id:Date.now(),...txForm,status:'Unreconciled'}]);setTxForm({account:'',description:'',amount:'',type:'Income',date:'',category:'Rent',status:'Unreconciled'});setShowAddTx(false)}} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Add</button>
                      <button onClick={()=>setShowAddTx(false)} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                    </div>
                  </div>
                )}
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #E4E7EC'}}><div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{transactions.length} transactions</div><button onClick={()=>setShowAddTx(true)} style={{padding:'7px 14px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>+ Add</button></div>
                  {transactions.length===0?<div style={{textAlign:'center' as const,padding:40,color:'#98A2B3',fontSize:13}}>No transactions yet</div>:transactions.map((t:any)=>(
                    <div key={t.id} style={{display:'grid',gridTemplateColumns:'1fr 100px 80px 100px 80px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                      <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{t.description}</div><div style={{fontSize:11,color:'#98A2B3'}}>{t.date}</div></div>
                      <span style={{fontSize:13,fontWeight:600,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span>
                      <span style={{fontSize:11,padding:'3px 8px',borderRadius:4,background:t.type==='Income'?'#ECFDF5':'#FEE2E2',color:t.type==='Income'?'#10B981':'#EF4444',fontWeight:600}}>{t.type}</span>
                      <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,display:'inline-block' as const,background:t.status==='Reconciled'?'#ECFDF5':'#FEF3C7',color:t.status==='Reconciled'?'#10B981':'#F59E0B',cursor:'pointer'}} onClick={()=>setTransactions(transactions.map((x:any)=>x.id===t.id?{...x,status:x.status==='Reconciled'?'Unreconciled':'Reconciled'}:x))}>{t.status}</span>
                      <button onClick={()=>setTransactions(transactions.filter((x:any)=>x.id!==t.id))} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {bankingTab==='Reconciliation'&&(
              <div>
                {transactions.filter((t:any)=>t.status==='Unreconciled').length===0?(<div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:60,textAlign:'center' as const,color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:12}}>✅</div><div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>All caught up</div><div style={{fontSize:13}}>No transactions waiting for review.</div></div>):transactions.filter((t:any)=>t.status==='Unreconciled').map((t:any)=>(
                  <div key={t.id} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:16,marginBottom:8,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{t.description}</div><div style={{fontSize:11,color:'#98A2B3'}}>{t.date}</div></div>
                    <div style={{display:'flex',alignItems:'center',gap:12}}><span style={{fontSize:14,fontWeight:700,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span><button onClick={()=>setTransactions(transactions.map((x:any)=>x.id===t.id?{...x,status:'Reconciled'}:x))} style={{padding:'6px 14px',borderRadius:6,border:'none',background:'#2F6DB5',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>✓ Match</button></div>
                  </div>
                ))}
              </div>
            )}
                        {bankingTab==='Cash Flow'&&(
              <CashFlowTab transactions={transactions} />
            )}

          </div>
        )}

        {tab==='Pipeline'&&<RecordTab cfg={DEV_PIPELINE} userId={acctId} properties={projects} />}
        {tab==='Land & Sites'&&<RecordTab cfg={DEV_LAND} userId={acctId} properties={projects} />}
        {tab==='Planning & Approvals'&&<RecordTab cfg={DEV_PLANNING} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Design'&&<RecordTab cfg={DEV_DESIGNS} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Project Team'&&<RecordTab cfg={DEV_TEAM} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Construction Schedule'&&<RecordTab cfg={DEV_WORK_PACKAGES} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Procurement'&&<RecordTab cfg={DEV_PROCUREMENT} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Handover'&&<RecordTab cfg={DEV_HANDOVER} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Tenders & Agreements'&&<RecordTab cfg={DEV_TENDERS} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Risk Register'&&<RecordTab cfg={DEV_RISKS} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Project Finance'&&<RecordTab cfg={DEV_FUNDING} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Site Assessments'&&<RecordTab cfg={DEV_SITE_ASSESSMENTS} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Stock & Materials'&&<RecordTab cfg={DEV_STOCK} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Team Schedule'&&<RecordTab cfg={DEV_SCHEDULES} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Insurance & Regulations'&&<RecordTab cfg={DEV_INSURANCE} userId={acctId} properties={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Cash Flow & Profit'&&<CashFlowProfit userId={acctId} />}
        {tab==='Build-to-Rent'&&<BuildToRent userId={acctId} projects={projects} projectId={effProject} onProjectId={setDevProject} />}
        {tab==='Development Reports'&&<DevReports userId={acctId} projectId={effProject} onProjectId={setDevProject} />}

        {tab==='Reports'&&(() => {
          // Developments has no per-month data to report against --
          // budget items and investor contributions don't carry a
          // transaction date, only a category/status. A fabricated
          // monthly breakdown (previously hardcoded to £0 every month,
          // including the current one) would just be inventing numbers.
          // This reports on the real dimensions that DO exist instead:
          // budget by category, and investment raised.
          const categories = Array.from(new Set(budgetItems.map((b:any)=>b.category || 'other')))
          const byCategory = categories.map(cat => {
            const items = budgetItems.filter((b:any)=>(b.category||'other')===cat)
            return {
              category: cat,
              budgeted: items.reduce((s:number,b:any)=>s+(parseFloat(b.budgeted)||0),0),
              actual: items.reduce((s:number,b:any)=>s+(parseFloat(b.actual)||0),0),
            }
          }).sort((a,b)=>b.budgeted-a.budgeted)
          return (
          <div>
            <div style={{background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)',border:'1px solid #C9DEF3',borderRadius:12,padding:24,marginBottom:20,color:'#1D4E89'}}>
              <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase' as const,letterSpacing:'0.08em',opacity:0.6,marginBottom:6}}>BUDGET VS ACTUAL · ALL PROJECTS</div>
              <div style={{fontSize:36,fontWeight:800}}>{cur()}{totalSpent.toLocaleString()} <span style={{fontSize:18,opacity:0.6,fontWeight:600}}>of {cur()}{totalBudget.toLocaleString()}</span></div>
              <div style={{fontSize:13,opacity:0.6,marginTop:4}}>{cur()}{totalInvestment.toLocaleString()} raised from {investors.length} investor{investors.length===1?'':'s'}</div>
            </div>

            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
              <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>Budget by Category</div>
              <button onClick={()=>downloadCsv(`developments-budget-${new Date().getFullYear()}.csv`, byCategory.map(c=>({
                Category: c.category, Budgeted: c.budgeted, Actual: c.actual, Variance: c.budgeted-c.actual,
              })))} style={{padding:'7px 14px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:12,fontWeight:600,color:'#344054',cursor:'pointer',fontFamily:'inherit'}}>⬇ Export CSV</button>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden',marginBottom:20}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const}}>
                <span>Category</span><span>Budgeted</span><span>Actual</span><span>Variance</span>
              </div>
              {byCategory.length===0?(
                <div style={{textAlign:'center' as const,padding:40,color:'#98A2B3',fontSize:13}}>No budget items yet.</div>
              ):byCategory.map(c=>(
                <div key={c.category} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',textTransform:'capitalize' as const}}>
                  <span>{c.category.replace('_',' ')}</span>
                  <span>{cur()}{c.budgeted.toLocaleString()}</span>
                  <span style={{color:c.actual>c.budgeted?'#EF4444':'#344054'}}>{cur()}{c.actual.toLocaleString()}</span>
                  <span style={{fontWeight:600,color:c.budgeted-c.actual<0?'#EF4444':'#10B981'}}>{cur()}{(c.budgeted-c.actual).toLocaleString()}</span>
                </div>
              ))}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr',padding:'12px 20px',background:'#F9FAFB',fontSize:13,fontWeight:700,color:'#323338'}}>
                <span>TOTAL</span><span>{cur()}{totalBudget.toLocaleString()}</span><span>{cur()}{totalSpent.toLocaleString()}</span><span>{cur()}{(totalBudget-totalSpent).toLocaleString()}</span>
              </div>
            </div>

            <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:12}}>Investment Summary</div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12}}>
              {[{l:'Total Raised',v:cur()+totalInvestment.toLocaleString(),c:'#10B981'},{l:'Investors',v:investors.length,c:'#323338'},{l:'Active Projects',v:activeProjects,c:'#2F6DB5'}].map((s:any)=>(
                <div key={s.l} style={{background:'#fff',borderRadius:10,border:'1px solid #E4E7EC',padding:18,textAlign:'center' as const}}>
                  <div style={{fontSize:22,fontWeight:700,color:s.c,marginBottom:4}}>{s.v}</div>
                  <div style={{fontSize:11,color:'#667085'}}>{s.l}</div>
                </div>
              ))}
            </div>
          </div>
          )
        })()}


        {/* DASHBOARD */}
        {tab==='Dashboard' && (
          <div>
            <div style={{ background:'linear-gradient(135deg,#EAF3FC 0%,#CFE2FA 100%)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, padding:'26px 30px', marginBottom:18 }}>
              <div style={{ fontSize:11, fontWeight:700, letterSpacing:'0.14em', textTransform:'uppercase', color:'#2f5bd6' }}>Developments · Portfolio</div>
              <div style={{ fontSize:28, fontWeight:800, color:'#0f2150', letterSpacing:'-0.02em', marginTop:4 }}>{new Date().toLocaleDateString('en-GB',{ weekday:'long', day:'numeric', month:'long' })}</div>
              <div style={{ fontSize:13, color:'#5470a8', marginTop:2 }}>{projects.length} project{projects.length===1?'':'s'} · {units.length} unit{units.length===1?'':'s'} · {activeProjects} in construction</div>
            </div>
            <DevGlance userId={acctId} go={setTab} />
            <div style={{ display:'grid', gridTemplateColumns:'minmax(260px,1.1fr) 2fr', gap:14, marginBottom:18 }}>
              <div style={{ background:'linear-gradient(135deg,#2f5bd6,#4a78e8)', borderRadius:16, boxShadow:'0 10px 28px rgba(47,91,214,.28)', padding:'22px 26px', color:'#fff' }}>
                <div style={{ fontSize:12, opacity:.85 }}>Total development budget</div>
                <div style={{ fontSize:36, fontWeight:800, letterSpacing:'-0.02em', margin:'4px 0 10px' }}>{cur()}{totalBudget.toLocaleString()}</div>
                <div style={{ background:'rgba(255,255,255,.28)', borderRadius:100, height:6 }}><div style={{ background:'#fff', borderRadius:100, height:6, width:`${totalBudget>0?Math.min(100,Math.round((totalSpent/totalBudget)*100)):0}%` }} /></div>
                <div style={{ fontSize:12, opacity:.85, marginTop:8 }}>{cur()}{totalSpent.toLocaleString()} spent · {cur()}{totalInvestment.toLocaleString()} raised from {investors.length} investor{investors.length===1?'':'s'}</div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:14 }}>
                {[
                  { l:'Projects', v:String(projects.length), s:`${activeProjects} in construction` },
                  { l:'Units', v:String(units.length), s:`${units.filter((u:any)=>String(u.status).toLowerCase()==='available').length} available` },
                  { l:'Land', v:projects.reduce((a:number,p:any)=>a+(Number(p.land_size_sqft)||0),0).toLocaleString(), s:'sq ft, all projects' },
                  { l:'Building', v:projects.reduce((a:number,p:any)=>a+(Number(p.building_size_sqft)||0),0).toLocaleString(), s:'sq ft, all floors' },
                  { l:'Average unit', v:units.length?Math.round(units.reduce((a:number,u:any)=>a+(Number(u.size_sqft)||0),0)/units.length).toLocaleString():'0', s:'sq ft per apartment' },
                ].map((c:any)=>(
                  <div key={c.l} style={{ background:'rgba(255,255,255,.9)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, boxShadow:'0 6px 20px rgba(47,91,214,.08)', padding:'18px 22px' }}>
                    <div style={{ fontSize:11, fontWeight:700, color:'#5470a8', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:6 }}>{c.l}</div>
                    <div style={{ fontSize:26, fontWeight:800, color:'#0f2150', letterSpacing:'-0.02em' }}>{c.v}</div>
                    <div style={{ fontSize:12, color:'#6b7fae', marginTop:4 }}>{c.s}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Charts */}
            <div style={{ display:'grid', gridTemplateColumns:totalSpent>0?'1fr 1fr':'1fr', gap:16, marginBottom:16 }}>
              {totalSpent>0 && (
              <div style={{ background:'rgba(255,255,255,.9)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, boxShadow:'0 6px 20px rgba(47,91,214,.08)', padding:'20px 24px' }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#2f5bd6', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:8 }}>Budget vs Spent</div>
                <div style={{ display:'flex', gap:16, fontSize:11, color:'#667085', marginBottom:12 }}>
                  <span style={{ display:'flex', alignItems:'center', gap:4 }}><span style={{ width:12, height:2, background:'#2F6DB5', display:'inline-block', borderRadius:2 }}></span>Budget</span>
                  <span style={{ display:'flex', alignItems:'center', gap:4 }}><span style={{ width:12, height:2, background:'#F59E0B', display:'inline-block', borderRadius:2 }}></span>Spent</span>
                </div>
                {(() => {
                  const year = new Date().getFullYear()
                  let cumBudget = 0, cumSpent = 0
                  const monthly = Array.from({length:6},(_,i)=>{
                    const monthKey = `${year}-${String(i+1).padStart(2,'0')}`
                    cumBudget += budgetItems.filter((b:any)=>b.created_at?.startsWith(monthKey)).reduce((s:number,b:any)=>s+(b.budgeted??0),0)
                    cumSpent += budgetItems.filter((b:any)=>b.created_at?.startsWith(monthKey)).reduce((s:number,b:any)=>s+(b.actual??0),0)
                    return { cumBudget, cumSpent }
                  })
                  const maxVal = Math.max(1, ...monthly.map(m=>m.cumBudget), ...monthly.map(m=>m.cumSpent))
                  const toY = (v:number) => 78 - (v/maxVal)*68
                  const budgetPts = monthly.map((m,i)=>`${10+i*56},${toY(m.cumBudget).toFixed(1)}`).join(' ')
                  const spentPts = monthly.map((m,i)=>`${10+i*56},${toY(m.cumSpent).toFixed(1)}`).join(' ')
                  return (
                  <svg viewBox="0 0 300 80" style={{ width:'100%' }}>
                    <polyline points={budgetPts} fill="none" stroke="#2F6DB5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                    <polyline points={spentPts} fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 3"/>
                    {['Jan','Feb','Mar','Apr','May','Jun'].map((m,i)=>(<text key={m} x={10+(i*56)} y={78} fontSize="8" fill="#98A2B3">{m}</text>))}
                  </svg>
                  )
                })()}
              </div>
              )}
              <div style={{ background:'rgba(255,255,255,.9)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, boxShadow:'0 6px 20px rgba(47,91,214,.08)', padding:'20px 24px' }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#2f5bd6', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:8 }}>Project Status</div>
                <div style={{ display:'flex', flexDirection:'column', gap:12, marginTop:8 }}>
                  {[
                    { label:'Proposed', count:projects.filter((p:any)=>p.status==='proposed').length, color:'#6D28D9' },
                    { label:'Planning', count:projects.filter((p:any)=>p.status==='planning').length, color:'#2F6DB5' },
                    { label:'Approved', count:projects.filter((p:any)=>p.status==='approved').length, color:'#0E7490' },
                    { label:'Active', count:projects.filter((p:any)=>p.status==='active').length, color:'#10B981' },
                    { label:'On Hold', count:projects.filter((p:any)=>p.status==='on_hold').length, color:'#F59E0B' },
                    { label:'Completed', count:projects.filter((p:any)=>p.status==='completed').length, color:'#667085' },
                    { label:'Archived', count:projects.filter((p:any)=>p.status==='archived').length, color:'#98A2B3' },
                  ].map((s:any)=>(
                    <div key={s.label} style={{ display:'flex', alignItems:'center', gap:10 }}>
                      <div style={{ fontSize:12, color:'#667085', width:72 }}>{s.label}</div>
                      <div style={{ flex:1, background:'#F2F4F7', borderRadius:100, height:8 }}>
                        <div style={{ background:s.color, borderRadius:100, height:8, width:projects.length>0?`${Math.round((s.count/projects.length)*100)}%`:'0%' }}/>
                      </div>
                      <div style={{ fontSize:12, fontWeight:600, color:'#323338', width:20, textAlign:'right' }}>{s.count}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {(milestones.some((m:any)=>m.status!=='completed')||investors.length>0) && (
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
              <div style={{ background:'rgba(255,255,255,.9)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, boxShadow:'0 6px 20px rgba(47,91,214,.08)', padding:'20px 24px' }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#2f5bd6', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:14 }}>Upcoming Milestones</div>
                {milestones.filter((m:any)=>m.status!=='completed').slice(0,5).length===0 ? <div style={{ color:'#98A2B3', fontSize:13 }}>No upcoming milestones</div> :
                milestones.filter((m:any)=>m.status!=='completed').slice(0,5).map((m:any) => {
                  const overdue = m.due_date && m.due_date < today && m.status !== 'completed'
                  return (
                    <div key={m.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom:'1px solid #F2F4F7', fontSize:13 }}>
                      <div>
                        <div style={{ fontWeight:500, color:'#323338' }}>{m.name}</div>
                        <div style={{ fontSize:11, color:overdue?'#EF4444':'#667085' }}>{m.dev_projects?.name} · {m.due_date}{overdue?' · Overdue':''}</div>
                      </div>
                      <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:overdue?'#FEE2E2':'#EAF3FC', color:overdue?'#DC2626':'#2F6DB5' }}>{m.status}</span>
                    </div>
                  )
                })}
              </div>
              <div style={{ background:'rgba(255,255,255,.9)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, boxShadow:'0 6px 20px rgba(47,91,214,.08)', padding:'20px 24px' }}>
                <div style={{ fontSize:11, fontWeight:700, color:'#2f5bd6', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:14 }}>Investor Summary</div>
                {investors.length===0 ? <div style={{ color:'#98A2B3', fontSize:13 }}>No investors yet</div> :
                investors.slice(0,5).map((i:any) => (
                  <div key={i.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom:'1px solid #F2F4F7', fontSize:13 }}>
                    <div>
                      <div style={{ fontWeight:500, color:'#323338' }}>{i.name}</div>
                      <div style={{ fontSize:11, color:'#667085' }}>{i.dev_projects?.name} · {i.equity_percentage}% equity</div>
                    </div>
                    <span style={{ fontWeight:600, color:'#10B981' }}>{cur()}{(i.investment_amount??0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            )}

            {/* Active project cards */}
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:'#2f5bd6', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:12 }}>Projects</div>
              {projects.length===0 ? (
                <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:40, textAlign:'center', color:'#98A2B3', fontSize:14 }}>No projects yet — click Projects tab to add one.</div>
              ) : (
                <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(360px,1fr))', gap:18, alignItems:'start' }}>
                  {projects.map((p:any) => {
                    const pBudget = projectBudget(p.id), pSpent = projectSpent(p.id)
                    const pct = pBudget > 0 ? Math.round((pSpent / pBudget) * 100) : 0
                    const sc = STATUS_COLORS[p.status] ?? STATUS_COLORS.planning
                    return (
                      <div key={p.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px', overflow:'hidden' }}>
                    {p.image_url && <img src={p.image_url} alt={p.name} style={{ display:'block', width:'calc(100% + 48px)', margin:'-20px -24px 16px', height:230, objectFit:'cover' }} />}
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                          <div style={{ fontWeight:600, fontSize:15, color:'#323338' }}>{p.name}</div>
                          <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:sc.bg, color:sc.color, textTransform:'capitalize' }}>{p.status}</span>
                        </div>
                        <div style={{ fontSize:13, color:'#667085', marginBottom:6 }}>{p.location}</div>
                        {(p.land_size_sqft || p.building_size_sqft) && <div style={{ fontSize:12, color:'#5470a8', marginBottom:12 }}>{p.land_size_sqft ? `Land ${Number(p.land_size_sqft).toLocaleString()} sq ft` : ''}{p.land_size_sqft && p.building_size_sqft ? ' · ' : ''}{p.building_size_sqft ? `Building ${Number(p.building_size_sqft).toLocaleString()} sq ft` : ''}</div>}
                        <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'#667085', marginBottom:6 }}>
                          <span>Budget: {cur()}{pBudget.toLocaleString()}</span>
                          <span>Spent: {cur()}{pSpent.toLocaleString()} ({pct}%)</span>
                        </div>
                        <div style={{ background:'#F2F4F7', borderRadius:100, height:6 }}>
                          <div style={{ background:pct>90?'#EF4444':pct>70?'#F59E0B':'#2F6DB5', borderRadius:100, height:6, width:`${Math.min(100,pct)}%` }} />
                        </div>
                        {(projectSaved(p.id) > 0 || projectPhase(p.id)) && (
                          <div style={{ fontSize:12, color:'#667085', marginTop:10, display:'grid', gap:4 }}>
                            {projectSaved(p.id) > 0 && <div>Saved: <b style={{ color:'#067647' }}>{cur()}{projectSaved(p.id).toLocaleString()}</b>{pBudget>0 ? ` · ${Math.min(100,Math.round(projectSaved(p.id)/pBudget*100))}% funded` : ''}</div>}
                            {projectPhase(p.id) && <div>Phase: <b style={{ color:'#323338' }}>{projectPhase(p.id)!.name}</b> · {projectPhase(p.id)!.done}/{projectPhase(p.id)!.total} steps</div>}
                          </div>
                        )}
                        {p.end_date && <div style={{ fontSize:11, color:'#98A2B3', marginTop:8 }}>Due: {p.end_date}</div>}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginTop:16 }}>
            <WeatherWidget />
            <div style={{ background:'rgba(255,255,255,.9)', border:'1px solid rgba(47,91,214,.14)', borderRadius:16, boxShadow:'0 6px 20px rgba(47,91,214,.08)', padding:'20px 24px' }}>
              <div style={{ fontSize:11, fontWeight:700, color:'#2f5bd6', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:14 }}>Quick Stats</div>
              <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Total Projects</span><span style={{ fontWeight:600, color:'#323338' }}>{projects.length}</span></div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Active</span><span style={{ fontWeight:600, color:'#10B981' }}>{projects.filter((p:any)=>p.status==='active').length}</span></div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Total Budget</span><span style={{ fontWeight:600, color:'#2F6DB5' }}>{cur()}{totalBudget.toLocaleString()}</span></div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Total Spent</span><span style={{ fontWeight:600, color:'#F59E0B' }}>{cur()}{totalSpent.toLocaleString()}</span></div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Investors</span><span style={{ fontWeight:600, color:'#323338' }}>{investors.length}</span></div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:13 }}><span style={{ color:'#667085' }}>Total Investment</span><span style={{ fontWeight:600, color:'#10B981' }}>{cur()}{totalInvestment.toLocaleString()}</span></div>
              </div>
            </div>
          </div>
          </div>
        )}

        {/* PROJECTS */}
        {tab==='Projects' && (
          <div>
            {projects.length===0 ? <div style={{ textAlign:'center', padding:80, color:'#98A2B3', fontSize:14 }}>No projects yet</div> :
            <>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:14 }}>
              {[['all','All projects'],['proposed','Proposed'],['planning','Planning'],['approved','Approved'],['active','Active construction'],['on_hold','On hold'],['completed','Completed'],['archived','Archived']].map(([k,l])=>(
                <button key={k} onClick={()=>setProjFilter(k)} style={{ padding:'6px 12px', borderRadius:20, fontSize:13, fontFamily:'inherit', cursor:'pointer', border:projFilter===k?'1px solid #2F6DB5':'1px solid #D0D5DD', background:projFilter===k?'#DCE9F8':'#fff', color:projFilter===k?'#1D4E89':'#475467', fontWeight:projFilter===k?600:400 }}>{l} ({k==='all'?projects.length:projects.filter(p=>p.status===k).length})</button>
              ))}
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))', gap:16 }}>
              {projects.filter(p=>projFilter==='all'||p.status===projFilter).map(p => {
                const pBudget = projectBudget(p.id), pSpent = projectSpent(p.id)
                const pct = pBudget > 0 ? Math.round((pSpent / pBudget) * 100) : 0
                const sc = STATUS_COLORS[p.status] ?? STATUS_COLORS.planning
                return (
                  <div key={p.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'20px 24px', overflow:'hidden' }}>
                    {p.image_url && <img src={p.image_url} alt={p.name} style={{ display:'block', width:'calc(100% + 48px)', margin:'-20px -24px 16px', height:190, objectFit:'cover' }} />}
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                      <div style={{ fontWeight:600, fontSize:15, color:'#323338' }}>{p.name}</div>
                      <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:sc.bg, color:sc.color, textTransform:'capitalize' }}>{p.status}</span>
                    </div>
                    <div style={{ fontSize:13, color:'#667085', marginBottom:4 }}>{p.location}</div>
                    {p.description && (
                      <div style={{ marginBottom:14 }}>
                        <div style={{ fontSize:13, lineHeight:1.55, color:'#667085', display:openDesc[p.id]?'block':'-webkit-box', WebkitLineClamp:3, WebkitBoxOrient:'vertical', overflow:'hidden', whiteSpace:'pre-line' }}>{p.description}</div>
                        {String(p.description).length > 140 && <button onClick={()=>setOpenDesc(o=>({...o,[p.id]:!o[p.id]}))} style={{ marginTop:4, fontSize:12, color:'#2F6DB5', background:'none', border:'none', padding:0, cursor:'pointer', fontFamily:'inherit' }}>{openDesc[p.id]?'Show less':'Read more'}</button>}
                      </div>
                    )}
                    {(p.land_size_sqft || p.building_size_sqft || units.some(u=>u.project_id===p.id) || rooms.some(r=>r.project_id===p.id)) && (
                      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:1, background:'#E4E7EC', border:'1px solid #E4E7EC', borderRadius:8, overflow:'hidden', marginBottom:14 }}>
                        {[['Land', p.land_size_sqft ? Number(p.land_size_sqft).toLocaleString()+' sq ft' : '—'],['Building', p.building_size_sqft ? Number(p.building_size_sqft).toLocaleString()+' sq ft' : '—'],(units.some(u=>u.project_id===p.id) ? ['Units', String(units.filter(u=>u.project_id===p.id).length)] : rooms.some(r=>r.project_id===p.id&&r.kind==='Bedroom') ? ['Bedrooms', String(rooms.filter(r=>r.project_id===p.id&&r.kind==='Bedroom').length)] : ['Rooms', String(rooms.filter(r=>r.project_id===p.id).length)])].map(([l,v])=>(
                          <div key={l} style={{ background:'#F9FAFB', padding:'8px 10px' }}>
                            <div style={{ fontSize:10, letterSpacing:'.06em', textTransform:'uppercase', color:'#98A2B3', fontWeight:600 }}>{l}</div>
                            <div style={{ fontSize:13, fontWeight:600, color:'#323338', marginTop:2 }}>{v}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'#667085', marginBottom:8 }}>
                      <span>Budget: {cur()}{pBudget.toLocaleString()}</span>
                      <span>Spent: {cur()}{pSpent.toLocaleString()} ({pct}%){(() => { const o = projectPayables(budgetItems.filter(b=>b.project_id===p.id), devExpenses).outstanding; return o > 0 ? <span style={{ color:'#B54708', marginLeft:8 }}>· {cur()}{o.toLocaleString()} outstanding</span> : null })()}</span>
                    </div>
                    <div style={{ background:'#F2F4F7', borderRadius:100, height:6, marginBottom:12 }}>
                      <div style={{ background:pct>90?'#EF4444':pct>70?'#F59E0B':'#2F6DB5', borderRadius:100, height:6, width:`${Math.min(100,pct)}%` }} />
                    </div>
                    {(projectSaved(p.id) > 0 || projectPhase(p.id)) && (
                      <div style={{ fontSize:12, color:'#667085', marginBottom:12, display:'grid', gap:4 }}>
                        {projectSaved(p.id) > 0 && <div>Saved: <b style={{ color:'#067647' }}>{cur()}{projectSaved(p.id).toLocaleString()}</b>{pBudget>0 ? ` (${Math.min(100,Math.round(projectSaved(p.id)/pBudget*100))}% of budget)` : ''}</div>}
                        {projectPhase(p.id) && <div>Phase: <b style={{ color:'#323338' }}>{projectPhase(p.id)!.name}</b> · {projectPhase(p.id)!.done}/{projectPhase(p.id)!.total} steps</div>}
                      </div>
                    )}
                    <div style={{ display:'flex', gap:8 }}>
                      <button onClick={()=>openEdit('project',p)} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                      <button onClick={()=>del('dev_projects',p.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer', padding:0 }}>Delete</button>
                    </div>
                  </div>
                )
              })}
            </div></>}
          </div>
        )}

        {/* BUDGET */}
        {tab==='Budget' && (() => {
          const selB = effProject || 'all'
          const shownB = selB==='all' ? budgetItems : budgetItems.filter(b=>b.project_id===selB)
          const bBudget = shownB.reduce((s,b)=>s+(b.budgeted??0),0)
          const bExpenses = (selB==='all' ? devExpenses : devExpenses.filter(e=>e.project_id===selB)).reduce((s,e)=>s+(parseFloat(e.amount)||0),0)
          const bTagged = selB==='all' ? projects.reduce((s,pr)=>s+taggedSpent(pr.id),0) : taggedSpent(selB)
          const bActual = shownB.reduce((s,b)=>s+(b.actual??0),0) + bExpenses + bTagged
          const bPay = projectPayables(shownB, devExpenses)
          const STATE_COL: any = { planned:'#475467', none:'#B54708', part:'#B54708', paid:'#067647', over:'#B42318' }
          const STATE_BG: any = { planned:'#F2F4F7', none:'#FEF0C7', part:'#FEF0C7', paid:'#D1FADF', over:'#FEE4E2' }
          return (
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:14 }}>
              <label style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em' }}>Project</label>
              <select value={selB} onChange={e=>setDevProject(e.target.value)} style={{ padding:'8px 12px', border:'1px solid #D0D5DD', borderRadius:8, fontSize:14, fontFamily:'inherit', background:'#fff', color:'#323338', minWidth:240 }}>
                {projects.map(pr=><option key={pr.id} value={pr.id}>{pr.name} ({budgetItems.filter(b=>b.project_id===pr.id).length})</option>)}
                <option value="all">All projects ({budgetItems.length})</option>
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:20 }}>
              {[
                { label:'Agreed on these lines', value:`${cur()}${bPay.agreed.toLocaleString()}`, color:'#323338', sub:bPay.planned>0?`+ ${cur()}${bPay.planned.toLocaleString()} more planned, not yet agreed`:'What you have agreed to pay' },
                { label:'Paid so far', value:`${cur()}${bPay.paid.toLocaleString()}`, color:'#10B981', sub:'Payments linked to a line' },
                { label:'Still outstanding', value:`${cur()}${bPay.outstanding.toLocaleString()}`, color:bPay.outstanding>0?'#F59E0B':'#10B981', sub:'Agreed less paid' },
                { label:'Total spent on project', value:`${cur()}${bActual.toLocaleString()}`, color:'#2F6DB5', sub:'Every cost, counted once' },
              ].map((c:any)=>(
                <div key={c.label} style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}>
                  <div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>{c.label}</div>
                  <div style={{ fontSize:26, fontWeight:800, color:c.color }}>{c.value}</div>
                  <div style={{ fontSize:11, color:'#98A2B3', marginTop:4 }}>{c.sub}</div>
                </div>
              ))}
            </div>
            {(bExpenses > 0 || bTagged > 0) && <div style={{ fontSize:12, color:'#667085', marginBottom:12 }}>Total spent includes {bExpenses > 0 ? `${cur()}${bExpenses.toLocaleString()} logged as payments (Checklist, Rooms and + Pay)` : ''}{bExpenses > 0 && bTagged > 0 ? ' and ' : ''}{bTagged > 0 ? `${cur()}${bTagged.toLocaleString()} from the Expenses tab tagged to this project` : ''}.</div>}
            <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', overflow:'hidden' }}>
              <div style={{ display:'grid', gridTemplateColumns:'1.7fr 1fr 100px 96px 96px 104px 108px 128px', padding:'12px 20px', background:'#F9FAFB', borderBottom:'1px solid #E4E7EC', fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase' }}>
                <span>Item</span><span>Project</span><span>Category</span><span>Agreed</span><span>Paid</span><span>Outstanding</span><span>Status</span><span></span>
              </div>
              {shownB.length===0 ? <div style={{ textAlign:'center', padding:60, color:'#98A2B3', fontSize:14 }}>No budget items yet</div> :
              shownB.map(b=>{
                const pay = linePayable(b, devExpenses)
                const pays = devExpenses.filter(e=>e.budget_item_id===b.id).sort((x:any,y:any)=>String(y.spent_on||'').localeCompare(String(x.spent_on||'')))
                return (
                <div key={b.id} style={{ borderBottom:'1px solid #F2F4F7' }}>
                  <div style={{ display:'grid', gridTemplateColumns:'1.7fr 1fr 100px 96px 96px 104px 108px 128px', padding:'14px 20px', fontSize:13, color:'#344054', alignItems:'center' }}>
                    <span style={{ fontWeight:500, color:'#323338', paddingRight:10 }}>{b.name}</span>
                    <span>{b.dev_projects?.name??'—'}</span>
                    <span style={{ textTransform:'capitalize' }}>{String(b.category||'other').replace(/_/g,' ')}</span>
                    <span>{cur()}{pay.agreed.toLocaleString()}</span>
                    <span style={{ color:'#10B981', fontWeight:600 }}>{cur()}{pay.paid.toLocaleString()}</span>
                    <span style={{ color:pay.outstanding>0?'#B54708':'#98A2B3', fontWeight:600 }}>{pay.state==='planned'?'—':`${cur()}${pay.outstanding.toLocaleString()}`}</span>
                    <span><span style={{ fontSize:11, fontWeight:600, padding:'3px 9px', borderRadius:20, background:STATE_BG[pay.state], color:STATE_COL[pay.state], whiteSpace:'nowrap' }}>{STATE_LABEL[pay.state as keyof typeof STATE_LABEL]}</span></span>
                    <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                      <button onClick={()=>{setModal('linepay');setEditId(null);setForm({budget_item_id:b.id,project_id:b.project_id,description:`Payment: ${b.name}`,spent_on:new Date().toISOString().slice(0,10),amount:pay.outstanding>0?pay.outstanding:''})}} style={{ fontSize:11, color:'#fff', background:'#2F6DB5', border:'1px solid #2F6DB5', borderRadius:6, padding:'3px 8px', cursor:'pointer' }}>+ Pay</button>
                      <button onClick={()=>openEdit('budget',b)} style={{ fontSize:11, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'3px 8px', cursor:'pointer' }}>Edit</button>
                      <button onClick={()=>del('dev_budget_items',b.id)} style={{ fontSize:18, color:'#D1D5DB', background:'none', border:'none', cursor:'pointer' }}>×</button>
                    </div>
                  </div>
                  {(pays.length>0 || (b.actual??0)>0) && (
                    <div style={{ padding:'0 20px 12px', display:'flex', flexWrap:'wrap', gap:'4px 18px', fontSize:11.5, color:'#667085' }}>
                      {(b.actual??0)>0 && <span>Paid earlier (typed in): {cur()}{(b.actual??0).toLocaleString()}</span>}
                      {pays.map((e:any)=><span key={e.id}>{e.spent_on||'—'} · {cur()}{(parseFloat(e.amount)||0).toLocaleString()}{e.notes?` · ${e.notes}`:''}</span>)}
                    </div>
                  )}
                </div>
                )
              })}
            </div>
          </div>
          )
        })()}

        {/* INVESTORS */}
        {tab==='Investors' && (
          <div>
            {projectPicker(investors)}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:20 }}>
              {[
                { label:'Total Investors', value:invShown.length },
                { label:'Total Investment', value:`${cur()}${invTotal.toLocaleString()}`, green:true },
                { label:'Paid Back So Far', value:`${cur()}${invPaid.toLocaleString()}` },
                { label:'Avg Investment', value:`${cur()}${invShown.length>0?Math.round(invTotal/invShown.length).toLocaleString():0}` },
              ].map((c:any)=>(
                <div key={c.label} style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}>
                  <div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:6 }}>{c.label}</div>
                  <div style={{ fontSize:26, fontWeight:800, color:c.green?'#10B981':'#323338' }}>{c.value}</div>
                </div>
              ))}
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {invShown.length===0 ? <div style={{ textAlign:'center', padding:80, color:'#98A2B3', fontSize:14 }}>No investors yet</div> :
              invShown.map(i=>{
                const paid = paidBackTo(i.id)
                const payments = investorPayments.filter(p=>p.investor_id===i.id)
                const open = expandedInvestor===i.id
                return (
                <div key={i.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', overflow:'hidden' }}>
                  <div style={{ padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
                    <div style={{ width:44, height:44, borderRadius:'50%', background:'#EDE9FE', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:700, fontSize:16, color:'#2F6DB5', flexShrink:0 }}>{i.name.charAt(0)}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{i.name}</div>
                      <div style={{ fontSize:12, color:'#667085', marginTop:2 }}>{i.email} {i.phone?`· ${i.phone}`:''}</div>
                      <div style={{ fontSize:12, color:'#98A2B3', marginTop:2 }}>{i.dev_projects?.name} · {paybackLabel(i)}</div>
                    </div>
                    <div style={{ textAlign:'right' }}>
                      <div style={{ fontSize:16, fontWeight:700, color:'#10B981' }}>{cur()}{(i.investment_amount??0).toLocaleString()}</div>
                      <div style={{ fontSize:11, color:'#98A2B3', marginTop:2 }}>{cur()}{paid.toLocaleString()} paid back</div>
                      <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:STATUS_COLORS[i.status]?.bg??'#F3F4F6', color:STATUS_COLORS[i.status]?.color??'#6B7280' }}>{i.status}</span>
                    </div>
                    <button onClick={()=>{setForm({investor_id:i.id});setEditId(null);setModal('investor-payment')}} style={{ fontSize:12, color:'#10B981', background:'none', border:'1px solid #10B981', borderRadius:6, padding:'4px 10px', cursor:'pointer', whiteSpace:'nowrap' }}>+ Log Payment</button>
                    <button onClick={()=>setExpandedInvestor(open?null:i.id)} style={{ fontSize:12, color:'#667085', background:'none', border:'1px solid #D0D5DD', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>{open?'Hide':`History (${payments.length})`}</button>
                    <button onClick={()=>openEdit('investor',i)} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                    <button onClick={()=>del('dev_investors',i.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Delete</button>
                  </div>
                  {open && (
                    <div style={{ borderTop:'1px solid #F2F4F7', padding:'12px 20px 16px', background:'#FAFAFB' }}>
                      {payments.length===0 ? <div style={{ fontSize:12, color:'#98A2B3' }}>No payments logged yet.</div> :
                      payments.map(p=>(
                        <div key={p.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', fontSize:13, padding:'6px 0', borderBottom:'1px solid #F2F4F7' }}>
                          <span style={{ color:'#667085' }}>{p.date}{p.note?` · ${p.note}`:''}</span>
                          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                            <span style={{ fontWeight:600, color:'#323338' }}>{cur()}{Number(p.amount).toLocaleString()}</span>
                            <button onClick={()=>del('dev_investor_payments',p.id)} style={{ fontSize:11, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )})}
            </div>
          </div>
        )}

        {/* DOCUMENTS */}
        {tab==='Documents' && (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {projectPicker(documents)}
            {docsShown.length===0 ? <div style={{ textAlign:'center', padding:80, color:'#98A2B3', fontSize:14 }}>No documents yet</div> :
            docsShown.map(d=>(
              <div key={d.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
                <div style={{ width:40, height:40, borderRadius:10, background:'#EDE9FE', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2F6DB5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{d.name}</div>
                  <div style={{ fontSize:12, color:'#667085', marginTop:2, textTransform:'capitalize' }}>{d.type}{d.dev_projects?` · ${d.dev_projects.name}`:''}</div>
                </div>
                {d.project_id && <button onClick={async()=>{ await supabase.from('dev_documents').update({ shared_with_investors: !d.shared_with_investors }).eq('id', d.id); loadAll() }} title="Investors on this project can see shared docsShown in the Development Project Portal" style={{ padding:'7px 12px', borderRadius:8, border:'1px solid #D0D5DD', background: d.shared_with_investors?'#ECFDF3':'#fff', color: d.shared_with_investors?'#067647':'#344054', fontSize:13, cursor:'pointer', fontFamily:'inherit' }}>{d.shared_with_investors?'Shared with investors':'Share with investors'}</button>}
                <a href={d.url} target="_blank" rel="noreferrer" style={{ padding:'7px 14px', borderRadius:8, border:'1px solid #D0D5DD', fontSize:13, fontWeight:500, textDecoration:'none', color:'#344054' }}>View</a>
                <button onClick={()=>del('dev_documents',d.id)} style={{ padding:'7px 12px', borderRadius:8, border:'1px solid #FEE2E2', background:'#FFF5F5', color:'#EF4444', fontSize:13, cursor:'pointer', fontFamily:'inherit' }}>Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab==='Company SOPs' && <CompanyDocsPanel category="sop" />}
        {tab==='Contract Templates' && <CompanyDocsPanel category="contract_template" />}

        {tab==='Feasibility' && <FeasibilityTab />}
        {tab==='Investment Ladder' && <InvestmentLadder />}

        {/* MILESTONES */}
        {tab==='Milestones' && (() => {
          // One project at a time. Default: the first project that has milestones; "All projects" is still on the list.
          const sel = effProject || 'all'
          const shown = milestones.filter(m => sel === 'all' || m.project_id === sel)
            .sort((x:any, y:any) => (x.sort_order ?? 1e9) - (y.sort_order ?? 1e9))
          const doneN = shown.filter(m => m.status === 'completed').length
          return (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:12, flexWrap:'wrap', marginBottom:6 }}>
              <div>
                <label style={lbl}>Project</label>
                <select value={sel} onChange={e=>setDevProject(e.target.value)} style={{...inp,maxWidth:320,cursor:'pointer'}}>
                  {projects.map(pr=><option key={pr.id} value={pr.id}>{pr.name} ({milestones.filter(m=>m.project_id===pr.id).length})</option>)}
                  <option value="all">All projects ({milestones.length})</option>
                </select>
              </div>
              {shown.length>0 && <div style={{ fontSize:13, color:'#667085' }}>{doneN} of {shown.length} complete</div>}
            </div>
            {shown.length===0 ? <div style={{ textAlign:'center', padding:80, color:'#98A2B3', fontSize:14 }}>No milestones for this project yet</div> :
            shown.map(m=>{
              const overdue = m.due_date && m.due_date < today && m.status !== 'completed'
              return (
                <div key={m.id} style={{ background:'#fff', borderRadius:12, border:`1px solid ${overdue?'#FEE2E2':'#E4E7EC'}`, padding:'16px 20px', display:'grid', gridTemplateColumns:'1fr auto auto auto auto', alignItems:'center', gap:16 }}>
                  <div>
                    <div style={{ fontWeight:600, fontSize:14, color:'#323338', marginBottom:2 }}>{m.step_no ? `${m.step_no}  ` : ''}{m.name}</div>
                    <div style={{ fontSize:12, color:'#667085' }}>{sel==='all' ? `${m.dev_projects?.name} · ` : ''}{m.phase ? `${m.phase} · ` : ''}Due: {m.due_date??'—'}{overdue?' · Overdue':''}</div>
                  </div>
                  <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:overdue?'#FEE2E2':STATUS_COLORS[m.status]?.bg??'#EAF3FC', color:overdue?'#DC2626':STATUS_COLORS[m.status]?.color??'#2F6DB5', textTransform:'capitalize' }}>{m.status}</span>
                  <select value={m.status} onChange={async e=>{await supabase.from('dev_milestones').update({status:e.target.value}).eq('id',m.id);loadAll()}} style={{ padding:'6px 10px', borderRadius:8, border:'1px solid #E4E7EC', fontSize:13, fontFamily:'inherit' }}>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <button onClick={()=>openEdit('milestone',m)} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                  <button onClick={()=>del('dev_milestones',m.id)} style={{ fontSize:18, color:'#D1D5DB', background:'none', border:'none', cursor:'pointer' }}>×</button>
                </div>
              )
            })}
          </div>
          )
        })()}

        {tab==='Checklist' && (
          <PhaseTracker projects={projects} projectId={checklistProjectId} setProjectId={setChecklistProjectId}
            milestones={milestones} setMilestones={setMilestones} expenses={devExpenses} savings={savings} approvals={approvals} team={teamRows} phasing={phasing} rooms={rooms} budgetItems={budgetItems} otherSpent={(id:string)=>projectSpent(id) - devExpenses.filter((e:any)=>e.project_id===id).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)}
            budgetOf={projectBudget} accountId={acctId} reload={() => loadAll()} seed={seedChecklist} seeding={seeding} />
        )}

        {tab==='Rooms' && (
          <RoomsPanel projects={projects} projectId={checklistProjectId} setProjectId={setDevProject}
            rooms={rooms} expenses={devExpenses} documents={documents} milestones={milestones} budgetItems={budgetItems} accountId={acctId} reload={() => loadAll()} />
        )}

        {/* UNITS / PLOTS */}
        {tab==='Units' && (() => {
          const UNIT_STATUS_COLORS: Record<string,{bg:string,color:string}> = {
            Planned: { bg:'#F3F4F6', color:'#475467' },
            'Under construction': { bg:'#FFEDD5', color:'#C2410C' },
            Available: { bg:'#D1FAE5', color:'#059669' },
            Reserved: { bg:'#FEF3C7', color:'#D97706' },
            Exchanged: { bg:'#EAF3FC', color:'#2F6DB5' },
            Completed: { bg:'#F3F4F6', color:'#6B7280' },
          }
          // One project at a time. Default: the first project that has units; "All projects" is still on the list.
          const selU = effProject || 'all'
          const shownUnits = units.filter(u => selU === 'all' || u.project_id === selU)
          const soldByCur: Record<string,number> = {}
          shownUnits.filter(u=>u.status==='Completed').forEach(u=>{ const k = priceSymbol(u.price_currency); soldByCur[k] = (soldByCur[k]||0) + (parseFloat(u.price)||0) })
          const soldValue = Object.keys(soldByCur).length ? Object.entries(soldByCur).map(([k,v])=>`${k}${v.toLocaleString()}`).join(' + ') : `${priceSymbol(shownUnits.find(u=>u.price_currency)?.price_currency)}0`
          return (
          <div>
            <p style={{ fontSize:13.5, color:'#667085', margin:'0 0 14px' }}>Showcase: your projects appear on the <a href="/property/map" style={{ color:'#2F6DB5', fontWeight:600 }}>Map</a> as In development. Select one and press View floors to see these units by floor, add each unit's floor plan, and open it in 3D to walk through before it is built.</p>
            <div style={{ marginBottom:16 }}>
              <label style={lbl}>Project</label>
              <select value={selU} onChange={e=>setDevProject(e.target.value)} style={{...inp,maxWidth:320,cursor:'pointer'}}>
                {projects.map(pr=><option key={pr.id} value={pr.id}>{pr.name} ({units.filter(u=>u.project_id===pr.id).length} units)</option>)}
                <option value="all">All projects ({units.length} units)</option>
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))', gap:16, marginBottom:24 }}>
              {[
                { label:selU==='all'?'Total Units':'Units in this project', value:shownUnits.length },
                { label:'Planned / under construction', value:shownUnits.filter(u=>['Planned','Under construction'].includes(u.status)).length },
                { label:'Available', value:shownUnits.filter(u=>u.status==='Available').length, green:true },
                { label:'Reserved / Exchanged', value:shownUnits.filter(u=>['Reserved','Exchanged'].includes(u.status)).length },
                { label:'Completed Sales Value', value:soldValue, green:true },
              ].map((c:any)=>(
                <div key={c.label} style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}>
                  <div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase' as const, letterSpacing:'0.05em', marginBottom:6 }}>{c.label}</div>
                  <div style={{ fontSize:26, fontWeight:800, color:c.green?'#10B981':'#323338' }}>{c.value}</div>
                </div>
              ))}
            </div>
            <div style={{ display:'flex', flexDirection:'column' as const, gap:8 }}>
              {shownUnits.length===0 ? <div style={{ textAlign:'center' as const, padding:80, color:'#98A2B3', fontSize:14 }}>No units yet — add the individual plots/units that make up a project.</div> :
              [...shownUnits].sort((x:any,y:any)=>String(x.unit_number).localeCompare(String(y.unit_number),undefined,{numeric:true})).map((u:any)=>(
                <div key={u.id}>
                <div style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
                  {u.image_url
                    ? <img src={u.image_url} alt={`Unit ${u.unit_number}`} style={{ width:64, height:48, borderRadius:8, objectFit:'cover', flexShrink:0 }} />
                    : <div style={{ width:44, height:44, borderRadius:10, background:'#EDE9FE', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:700, fontSize:14, color:'#2F6DB5', flexShrink:0 }}>{u.unit_number?.slice(0,3)}</div>}
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>Unit {u.unit_number} {u.unit_type?`· ${u.unit_type}`:''}</div>
                    <div style={{ fontSize:12, color:'#667085', marginTop:2 }}>{u.dev_projects?.name??'—'} {u.size_sqft?`· ${u.size_sqft} sqft`:''}</div>
                    {u.buyer_name && <div style={{ fontSize:12, color:'#98A2B3', marginTop:2 }}>Buyer: {u.buyer_name} {u.buyer_solicitor?`· ${u.buyer_solicitor}`:''}</div>}
                  </div>
                  <div style={{ textAlign:'right' as const }}>
                    <div style={{ fontSize:16, fontWeight:700, color:'#323338' }}>{fmtPrice(u)}</div>
                    <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:UNIT_STATUS_COLORS[u.status]?.bg??'#F3F4F6', color:UNIT_STATUS_COLORS[u.status]?.color??'#6B7280' }}>{u.status}</span>
                  </div>
                  <button onClick={()=>{const{dev_projects,...clean}=u;setForm(clean);setEditId(u.id);setModal('unit')}} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                  <button onClick={()=>setStageUnit(stageUnit===u.id?null:u.id)} style={{ fontSize:12, color:'#2F6DB5', background:'#EAF3FC', border:'1px solid #CFE1F5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>{stageUnit===u.id?'Close':'Furnish'}</button>
                  <button onClick={()=>del('dev_units',u.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Delete</button>
                </div>
                {stageUnit===u.id && <VirtualStaging refType="dev_unit" refId={u.id} refLabel={`${u.dev_projects?.name??''} · Unit ${u.unit_number}`.trim()} photos={[u.image_url]} defaultRoom="Whole studio" />}
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {/* COMPLIANCE */}
        {tab==='Compliance' && (() => {
          const COMPLIANCE_STATUS_COLORS: Record<string,{bg:string,color:string}> = {
            Pending: { bg:'#FEF3C7', color:'#D97706' },
            Approved: { bg:'#D1FAE5', color:'#059669' },
            Expired: { bg:'#FEE2E2', color:'#DC2626' },
          }
          const soonCutoff = new Date(); soonCutoff.setDate(soonCutoff.getDate()+30)
          const expiringSoon = compShown.filter((c:any)=>c.expiry_date && new Date(c.expiry_date) <= soonCutoff && new Date(c.expiry_date) >= new Date())
          return (
          <div>
            {projectPicker(compliance)}
            {expiringSoon.length>0 && (
              <div style={{ background:'#FFFBEB', border:'1px solid #89CFF0', borderRadius:10, padding:'12px 16px', marginBottom:16, fontSize:13, color:'#92400E' }}>
                ⚠ {expiringSoon.length} record{expiringSoon.length===1?'':'s'} expiring within 30 days
              </div>
            )}
            <div style={{ display:'flex', flexDirection:'column' as const, gap:8 }}>
              {compShown.length===0 ? <div style={{ textAlign:'center' as const, padding:80, color:'#98A2B3', fontSize:14 }}>No compliance records yet — track planning permission, building control, and warranty status here.</div> :
              compShown.map((c:any)=>(
                <div key={c.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{c.type}</div>
                    <div style={{ fontSize:12, color:'#667085', marginTop:2 }}>{c.dev_projects?.name??'—'} {c.reference_number?`· Ref: ${c.reference_number}`:''}</div>
                    {c.expiry_date && <div style={{ fontSize:12, color:'#98A2B3', marginTop:2 }}>Expires {c.expiry_date}</div>}
                    {c.document_url && <a href={c.document_url} target="_blank" rel="noreferrer" style={{ fontSize:12, color:'#2F6DB5' }}>View document</a>}
                  </div>
                  <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:COMPLIANCE_STATUS_COLORS[c.status]?.bg??'#F3F4F6', color:COMPLIANCE_STATUS_COLORS[c.status]?.color??'#6B7280' }}>{c.status}</span>
                  <button onClick={()=>{const{dev_projects,...clean}=c;setForm(clean);setEditId(c.id);setModal('compliance')}} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                  <button onClick={()=>del('dev_compliance',c.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {/* SNAGGING */}
        {tab==='Contractors' && <VendorsView embedded module="dev" label="Developments" />}
        {tab==='Service' && <ServiceView embedded module="dev" label="DEVELOPMENTS" />}

        {tab==='Snagging' && (() => {
          const SNAG_STATUS_COLORS: Record<string,{bg:string,color:string}> = {
            Open: { bg:'#FEE2E2', color:'#DC2626' },
            'In Progress': { bg:'#FEF3C7', color:'#D97706' },
            Resolved: { bg:'#D1FAE5', color:'#059669' },
          }
          const PRIORITY_COLORS: Record<string,string> = { Low:'#6B7280', Medium:'#D97706', High:'#DC2626' }
          return (
          <div>
            {projectPicker(snags)}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:16, marginBottom:24 }}>
              {[
                { label:'Open', value:snagsShown.filter((s:any)=>s.status==='Open').length },
                { label:'In Progress', value:snagsShown.filter((s:any)=>s.status==='In Progress').length },
                { label:'Resolved', value:snagsShown.filter((s:any)=>s.status==='Resolved').length, green:true },
              ].map((c:any)=>(
                <div key={c.label} style={{ background:'#fff', border:'1px solid #E4E7EC', borderRadius:12, padding:'20px 24px' }}>
                  <div style={{ fontSize:11, fontWeight:600, color:'#667085', textTransform:'uppercase' as const, letterSpacing:'0.05em', marginBottom:6 }}>{c.label}</div>
                  <div style={{ fontSize:26, fontWeight:800, color:c.green?'#10B981':'#323338' }}>{c.value}</div>
                </div>
              ))}
            </div>
            <div style={{ display:'flex', flexDirection:'column' as const, gap:8 }}>
              {snagsShown.length===0 ? <div style={{ textAlign:'center' as const, padding:80, color:'#98A2B3', fontSize:14 }}>No snags reported yet.</div> :
              snagsShown.map((s:any)=>(
                <div key={s.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{s.title} <span style={{ fontSize:11, fontWeight:700, color:PRIORITY_COLORS[s.priority] }}>· {s.priority}</span></div>
                    <div style={{ fontSize:12, color:'#667085', marginTop:2 }}>{s.dev_projects?.name??'—'} {s.dev_units?.unit_number?`· Unit ${s.dev_units.unit_number}`:''} {s.assigned_to?`· Assigned: ${s.assigned_to}`:''}</div>
                    {s.description && <div style={{ fontSize:12, color:'#98A2B3', marginTop:2 }}>{s.description}</div>}
                  </div>
                  <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:20, background:SNAG_STATUS_COLORS[s.status]?.bg??'#F3F4F6', color:SNAG_STATUS_COLORS[s.status]?.color??'#6B7280' }}>{s.status}</span>
                  <button onClick={()=>{const{dev_projects,dev_units,...clean}=s;setForm(clean);setEditId(s.id);setModal('snag')}} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                  <button onClick={()=>del('dev_snagging',s.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {/* HEALTH & SAFETY */}
        {tab==='Health & Safety' && (
          <div>
            {projectPicker(healthSafety)}
            <div style={{ display:'flex', flexDirection:'column' as const, gap:8 }}>
              {hsShown.length===0 ? <div style={{ textAlign:'center' as const, padding:80, color:'#98A2B3', fontSize:14 }}>No records yet — log site diary entries, RAMS, site inductions, and incident reports here.</div> :
              hsShown.map((h:any)=>(
                <div key={h.id} style={{ background:'#fff', borderRadius:12, border:'1px solid #E4E7EC', padding:'16px 20px', display:'flex', alignItems:'center', gap:16 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:600, fontSize:14, color:'#323338' }}>{h.title} <span style={{ fontSize:11, fontWeight:600, color:'#2F6DB5' }}>· {h.record_type}</span></div>
                    <div style={{ fontSize:12, color:'#667085', marginTop:2 }}>{h.dev_projects?.name??'—'} {h.date?`· ${h.date}`:''} {h.logged_by?`· Logged by ${h.logged_by}`:''}</div>
                    {h.record_type==='Site Diary' && (h.weather||h.workers_on_site) && <div style={{ fontSize:12, color:'#98A2B3', marginTop:2 }}>{h.weather?`${h.weather}`:''}{h.weather&&h.workers_on_site?' · ':''}{h.workers_on_site?`${h.workers_on_site} workers on site`:''}</div>}
                    {h.description && <div style={{ fontSize:12, color:'#98A2B3', marginTop:2 }}>{h.description}</div>}
                    {h.document_url && <a href={h.document_url} target="_blank" rel="noreferrer" style={{ fontSize:12, color:'#2F6DB5' }}>View document</a>}
                  </div>
                  <button onClick={()=>{const{dev_projects,...clean}=h;setForm(clean);setEditId(h.id);setModal('healthsafety')}} style={{ fontSize:12, color:'#2F6DB5', background:'none', border:'1px solid #2F6DB5', borderRadius:6, padding:'4px 10px', cursor:'pointer' }}>Edit</button>
                  <button onClick={()=>del('dev_health_safety',h.id)} style={{ fontSize:12, color:'#EF4444', background:'none', border:'none', cursor:'pointer' }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODALS */}
      {modal==='project' && (
        <Modal title={editId?'Edit Project':'New Project'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Project Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Rose Hall Development"/></div>
            <div><label style={lbl}>Description</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.description??''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
            <div><label style={lbl}>Location</label><input style={inp} value={form.location??''} onChange={e=>setForm({...form,location:e.target.value})} placeholder="e.g. Montego Bay, Jamaica"/></div>
            <div>
              {form.image_url && <img src={form.image_url} alt="Main image" style={{ display:'block', width:'100%', height:150, objectFit:'cover', borderRadius:8, marginBottom:8 }} />}
              <FileUpload label="Main image (shown on the card and the Map)" value={form.image_url??''} onChange={url=>setForm({...form,image_url:url})} folder="dev-projects" imageOnly />
              {form.image_url && <button type="button" onClick={()=>setForm({...form,image_url:null})} style={{ marginTop:6, fontSize:12, color:'#B42318', background:'none', border:'none', cursor:'pointer', padding:0 }}>Remove image</button>}
            </div>
            <div><label style={lbl}>Status</label>
              <select style={{...inp,cursor:'pointer'}} value={form.status??'planning'} onChange={e=>setForm({...form,status:e.target.value})}>
                <option value="proposed">Proposed</option>
                <option value="planning">Planning</option>
                <option value="approved">Approved</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Start Date</label><input type="date" style={inp} value={form.start_date??''} onChange={e=>setForm({...form,start_date:e.target.value})}/></div>
              <div><label style={lbl}>End Date</label><input type="date" style={inp} value={form.end_date??''} onChange={e=>setForm({...form,end_date:e.target.value})}/></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Total Budget ({cur()})</label><input type="number" style={inp} value={form.total_budget??''} onChange={e=>setForm({...form,total_budget:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Spent So Far ({cur()})</label><input type="number" style={inp} value={form.spent??''} onChange={e=>setForm({...form,spent:parseFloat(e.target.value)})}/></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Land size (sq ft)</label><input type="number" style={inp} value={form.land_size_sqft??''} onChange={e=>setForm({...form,land_size_sqft:e.target.value?parseFloat(e.target.value):null})} placeholder="e.g. 10890 (quarter acre)"/></div>
              <div><label style={lbl}>Building size (sq ft, total)</label><input type="number" style={inp} value={form.building_size_sqft??''} onChange={e=>setForm({...form,building_size_sqft:e.target.value?parseFloat(e.target.value):null})} placeholder="All floors together"/></div>
            </div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_projects',form)} disabled={saving||!form.name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Create Project'}</button>
          </div>
        </Modal>
      )}

      {modal==='budget' && (
        <Modal title={editId?'Edit Budget Item':'Add Budget Item'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Item Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Foundation Work"/></div>
            <div><label style={lbl}>Project</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Category</label>
              <select style={{...inp,cursor:'pointer'}} value={form.category??'other'} onChange={e=>setForm({...form,category:e.target.value})}>
                <option value="land_acquisition">Land acquisition</option>
                <option value="construction">Construction</option>
                <option value="materials">Materials</option>
                <option value="furniture">Furniture</option>
                <option value="contractor">Contractor</option>
                <option value="mason">Mason</option>
                <option value="plumbing">Plumbing</option>
                <option value="electrical">Electrical</option>
                <option value="labour">Labour (other)</option>
                <option value="professional_fees">Professional Fees</option>
                <option value="permits">Permits</option>
                <option value="contingency">Contingency</option>
                <option value="cost_variation">Cost variation</option>
                <option value="marketing">Marketing</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Agreed amount ({cur()})</label><input type="number" style={inp} value={form.budgeted??''} onChange={e=>setForm({...form,budgeted:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Paid earlier, typed in ({cur()})</label><input type="number" style={inp} value={form.actual??''} onChange={e=>setForm({...form,actual:parseFloat(e.target.value)})}/></div>
            </div>
            <div><label style={lbl}>Status</label>
              <select style={{...inp,cursor:'pointer'}} value={form.status??'pending'} onChange={e=>setForm({...form,status:e.target.value})}>
                <option value="pending">Planned (an estimate, not agreed yet)</option>
                <option value="active">Agreed (you owe it until paid)</option>
                <option value="paid">Paid in full</option>
              </select>
            </div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_budget_items',form)} disabled={saving||!form.name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Item'}</button>
          </div>
        </Modal>
      )}

      {modal==='linepay' && (
        <Modal title="Add payment" onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div style={{ fontSize:13, color:'#344054', background:'#F2F4F7', borderRadius:8, padding:'10px 12px' }}>{form.description}</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Amount paid ({cur()}) *</label><input type="number" style={inp} value={form.amount??''} onChange={e=>setForm({...form,amount:e.target.value})}/></div>
              <div><label style={lbl}>Date paid</label><input type="date" style={inp} value={form.spent_on??''} onChange={e=>setForm({...form,spent_on:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Note (optional)</label><input style={inp} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="e.g. receipt number, J$ amount"/></div>
            <div style={{ fontSize:12, color:'#667085' }}>This counts once: it lowers what is outstanding on this line and adds to the project's Spent.</div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_expenses',{project_id:form.project_id,budget_item_id:form.budget_item_id,description:form.description,amount:parseFloat(form.amount)||0,spent_on:form.spent_on,notes:form.notes,from_savings:false})} disabled={saving||!(parseFloat(form.amount)>0)} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!(parseFloat(form.amount)>0)?0.6:1 }}>{saving?'Saving…':'Save payment'}</button>
          </div>
        </Modal>
      )}

      {modal==='investor' && (
        <Modal title={editId?'Edit Investor':'Add Investor'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Full Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="John Smith"/></div>
            <div><label style={lbl}>Email</label><input type="email" style={inp} value={form.email??''} onChange={e=>setForm({...form,email:e.target.value})} placeholder="john@example.com"/></div>
            <div><label style={lbl}>Phone</label><input style={inp} value={form.phone??''} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+44 7700 000000"/></div>
            <div><label style={lbl}>Project</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Investment Amount ({cur()})</label><input type="number" style={inp} value={form.investment_amount??''} onChange={e=>setForm({...form,investment_amount:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Equity %</label><input type="number" style={inp} value={form.equity_percentage??''} onChange={e=>setForm({...form,equity_percentage:parseFloat(e.target.value)})}/></div>
            </div>
            <div style={{ fontSize:12, fontWeight:600, color:'#667085', textTransform:'uppercase', letterSpacing:'0.04em', marginTop:6 }}>Payback terms</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Payback Type</label>
                <select style={{...inp,cursor:'pointer'}} value={form.payback_type??'percentage'} onChange={e=>setForm({...form,payback_type:e.target.value})}>
                  <option value="percentage">% of profit/return</option>
                  <option value="fixed">Fixed fee</option>
                </select>
              </div>
              <div><label style={lbl}>{form.payback_type==='fixed'?'Fixed Fee ({cur()})':'Percentage (%)'}</label><input type="number" style={inp} value={form.payback_value??''} onChange={e=>setForm({...form,payback_value:parseFloat(e.target.value)})} placeholder={form.payback_type==='fixed'?'e.g. 500':'e.g. 10'}/></div>
            </div>
            <div><label style={lbl}>Frequency</label>
              <select style={{...inp,cursor:'pointer'}} value={form.payback_frequency??'monthly'} onChange={e=>setForm({...form,payback_frequency:e.target.value})}>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annually">Annually</option>
                <option value="on_exit">On exit / sale</option>
              </select>
            </div>
            <div><label style={lbl}>Status</label>
              <select style={{...inp,cursor:'pointer'}} value={form.status??'active'} onChange={e=>setForm({...form,status:e.target.value})}>
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_investors',form)} disabled={saving||!form.name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Investor'}</button>
          </div>
        </Modal>
      )}

      {modal==='investor-payment' && (
        <Modal title="Log Payment to Investor" onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Investor *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.investor_id??''} onChange={e=>setForm({...form,investor_id:e.target.value})}>
                <option value="">Select investor…</option>
                {investors.map(inv=><option key={inv.id} value={inv.id}>{inv.name}</option>)}
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Amount ({cur()}) *</label><input type="number" style={inp} value={form.amount??''} onChange={e=>setForm({...form,amount:parseFloat(e.target.value)})} placeholder="500"/></div>
              <div><label style={lbl}>Date</label><input type="date" style={inp} value={form.date??today} onChange={e=>setForm({...form,date:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Note (optional)</label><input style={inp} value={form.note??''} onChange={e=>setForm({...form,note:e.target.value})} placeholder="e.g. March payback"/></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_investor_payments',form)} disabled={saving||!form.investor_id||!form.amount} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.investor_id||!form.amount?0.6:1 }}>{saving?'Saving…':'Log Payment'}</button>
          </div>
        </Modal>
      )}

      {modal==='document' && (
        <Modal title="Add Document" onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Document Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Planning Permission"/></div>
            <FileUpload label="Upload a file (PDF, drawing, image)" value={form.url??''} onChange={url=>setForm({...form,url})} folder="dev-documents" />
            <div><label style={lbl}>Or paste a link *</label><input type="url" style={inp} value={form.url??''} onChange={e=>setForm({...form,url:e.target.value})} placeholder="https://..."/></div>
            <div><label style={lbl}>Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.type??'other'} onChange={e=>setForm({...form,type:e.target.value})}>
                <option value="planning">Planning Permission</option>
                <option value="contract">Contract</option>
                <option value="survey">Survey</option>
                <option value="financial">Financial</option>
                <option value="legal">Legal</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div><label style={lbl}>Project</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_documents',form)} disabled={saving||!form.name||!form.url} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name||!form.url?0.6:1 }}>{saving?'Saving…':'Add Document'}</button>
          </div>
        </Modal>
      )}

      {modal==='unit' && (
        <Modal title={editId?'Edit Unit':'Add Unit'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Project *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Unit Number *</label><input style={inp} value={form.unit_number??''} onChange={e=>setForm({...form,unit_number:e.target.value})} placeholder="e.g. Unit 14"/></div>
              <div><label style={lbl}>Type</label><input style={inp} value={form.unit_type??''} onChange={e=>setForm({...form,unit_type:e.target.value})} placeholder="e.g. 2-Bed Apartment"/></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Unit size (sq ft)</label><input type="number" style={inp} value={form.size_sqft??''} onChange={e=>setForm({...form,size_sqft:e.target.value?parseFloat(e.target.value):null})}/></div>
              <div><label style={lbl}>Sale price</label>
                <div style={{ display:'flex', gap:6 }}>
                  <select style={{...inp,width:96,cursor:'pointer'}} value={form.price_currency??'USD'} onChange={e=>setForm({...form,price_currency:e.target.value})}>
                    {PRICE_CURRENCIES.map(c=><option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                  <input type="number" style={inp} value={form.price??''} placeholder="Price TBC" onChange={e=>setForm({...form,price:e.target.value?parseFloat(e.target.value):null})}/>
                </div></div>
            </div>
            <div><label style={lbl}>Status</label>
              <select style={{...inp,cursor:'pointer'}} value={form.status??'Available'} onChange={e=>setForm({...form,status:e.target.value})}>
                {UNIT_STATUSES.map(st=><option key={st}>{st}</option>)}
              </select>
            </div>
            {form.status && !['Available','Planned','Under construction'].includes(form.status) && (<>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <div><label style={lbl}>Buyer Name</label><input style={inp} value={form.buyer_name??''} onChange={e=>setForm({...form,buyer_name:e.target.value})}/></div>
                <div><label style={lbl}>Buyer Email</label><input type="email" style={inp} value={form.buyer_email??''} onChange={e=>setForm({...form,buyer_email:e.target.value})}/></div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <div><label style={lbl}>Buyer Solicitor</label><input style={inp} value={form.buyer_solicitor??''} onChange={e=>setForm({...form,buyer_solicitor:e.target.value})}/></div>
                <div><label style={lbl}>Deposit Paid ({cur()})</label><input type="number" style={inp} value={form.deposit_amount??''} onChange={e=>setForm({...form,deposit_amount:e.target.value?parseFloat(e.target.value):null})}/></div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14 }}>
                <div><label style={lbl}>Reserved Date</label><input type="date" style={inp} value={form.reservation_date??''} onChange={e=>setForm({...form,reservation_date:e.target.value})}/></div>
                <div><label style={lbl}>Exchange Date</label><input type="date" style={inp} value={form.exchange_date??''} onChange={e=>setForm({...form,exchange_date:e.target.value})}/></div>
                <div><label style={lbl}>Completion Date</label><input type="date" style={inp} value={form.completion_date??''} onChange={e=>setForm({...form,completion_date:e.target.value})}/></div>
              </div>
            </>)}
            <div>
              {form.image_url && <img src={form.image_url} alt="Unit photo" style={{ display:'block', width:'100%', height:150, objectFit:'cover', borderRadius:8, marginBottom:8 }} />}
              <FileUpload label="Photo or render (shown on the unit row)" value={form.image_url??''} onChange={url=>setForm({...form,image_url:url})} folder="dev-units" imageOnly />
              {form.image_url && <button type="button" onClick={()=>setForm({...form,image_url:null})} style={{ marginTop:6, fontSize:12, color:'#B42318', background:'none', border:'none', cursor:'pointer', padding:0 }}>Remove photo</button>}
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_units',form)} disabled={saving||!form.unit_number||!form.project_id} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.unit_number||!form.project_id?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Unit'}</button>
          </div>
        </Modal>
      )}

      {modal==='compliance' && (
        <Modal title={editId?'Edit Compliance Record':'Add Compliance Record'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Project *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Type *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.type??''} onChange={e=>setForm({...form,type:e.target.value})}>
                <option value="">Select type…</option>
                <option>Planning Permission</option><option>Building Control</option><option>NHBC Warranty</option><option>Fire Safety</option><option>Other</option>
              </select>
            </div>
            <div><label style={lbl}>Reference Number</label><input style={inp} value={form.reference_number??''} onChange={e=>setForm({...form,reference_number:e.target.value})}/></div>
            <div><label style={lbl}>Status</label>
              <select style={{...inp,cursor:'pointer'}} value={form.status??'Pending'} onChange={e=>setForm({...form,status:e.target.value})}>
                <option>Pending</option><option>Approved</option><option>Expired</option>
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Issue Date</label><input type="date" style={inp} value={form.issue_date??''} onChange={e=>setForm({...form,issue_date:e.target.value})}/></div>
              <div><label style={lbl}>Expiry Date</label><input type="date" style={inp} value={form.expiry_date??''} onChange={e=>setForm({...form,expiry_date:e.target.value})}/></div>
            </div>
            <FileUpload label="Document" value={form.document_url??''} onChange={url=>setForm({...form,document_url:url})} folder="dev-compliance" />
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_compliance',form)} disabled={saving||!form.type||!form.project_id} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.type||!form.project_id?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Record'}</button>
          </div>
        </Modal>
      )}

      {modal==='snag' && (
        <Modal title={editId?'Edit Snag':'Report Snag'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Project *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value,unit_id:''})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Unit (optional)</label>
              <select style={{...inp,cursor:'pointer'}} value={form.unit_id??''} onChange={e=>setForm({...form,unit_id:e.target.value})}>
                <option value="">Whole project / not unit-specific</option>
                {units.filter((u:any)=>u.project_id===form.project_id).map((u:any)=><option key={u.id} value={u.id}>Unit {u.unit_number}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Title *</label><input style={inp} value={form.title??''} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Cracked tile in bathroom"/></div>
            <div><label style={lbl}>Description</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.description??''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Priority</label>
                <select style={{...inp,cursor:'pointer'}} value={form.priority??'Medium'} onChange={e=>setForm({...form,priority:e.target.value})}>
                  <option>Low</option><option>Medium</option><option>High</option>
                </select>
              </div>
              <div><label style={lbl}>Status</label>
                <select style={{...inp,cursor:'pointer'}} value={form.status??'Open'} onChange={e=>setForm({...form,status:e.target.value})}>
                  <option>Open</option><option>In Progress</option><option>Resolved</option>
                </select>
              </div>
            </div>
            <div><label style={lbl}>Assigned To</label><input style={inp} value={form.assigned_to??''} onChange={e=>setForm({...form,assigned_to:e.target.value})}/></div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Reported Date</label><input type="date" style={inp} value={form.reported_date??''} onChange={e=>setForm({...form,reported_date:e.target.value})}/></div>
              <div><label style={lbl}>Resolved Date</label><input type="date" style={inp} value={form.resolved_date??''} onChange={e=>setForm({...form,resolved_date:e.target.value})}/></div>
            </div>
            <FileUpload label="Photo" value={form.photo_url??''} onChange={url=>setForm({...form,photo_url:url})} folder="dev-snags" />
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_snagging',form)} disabled={saving||!form.title||!form.project_id} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.title||!form.project_id?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Report Snag'}</button>
          </div>
        </Modal>
      )}

      {modal==='healthsafety' && (
        <Modal title={editId?'Edit Record':'Add Health & Safety Record'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Project *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Record Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.record_type??'Site Diary'} onChange={e=>setForm({...form,record_type:e.target.value})}>
                <option>Site Diary</option><option>RAMS</option><option>Site Induction</option><option>Incident Report</option><option>Toolbox Talk</option>
              </select>
            </div>
            <div><label style={lbl}>Title *</label><input style={inp} value={form.title??''} onChange={e=>setForm({...form,title:e.target.value})} placeholder={form.record_type==='Site Diary'?'e.g. Daily log — 8 Sep':'e.g. Working at Height RAMS'}/></div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Date</label><input type="date" style={inp} value={form.date??''} onChange={e=>setForm({...form,date:e.target.value})}/></div>
              <div><label style={lbl}>Logged By</label><input style={inp} value={form.logged_by??''} onChange={e=>setForm({...form,logged_by:e.target.value})}/></div>
            </div>
            {form.record_type==='Site Diary' && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <div><label style={lbl}>Weather</label><input style={inp} value={form.weather??''} onChange={e=>setForm({...form,weather:e.target.value})} placeholder="e.g. Dry, 18°C"/></div>
                <div><label style={lbl}>Workers on Site</label><input type="number" style={inp} value={form.workers_on_site??''} onChange={e=>setForm({...form,workers_on_site:e.target.value?parseInt(e.target.value):null})}/></div>
              </div>
            )}
            <div><label style={lbl}>Description</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.description??''} onChange={e=>setForm({...form,description:e.target.value})} placeholder={form.record_type==='Site Diary'?'Work completed today, any incidents...':'Details...'}/></div>
            <FileUpload label="Document" value={form.document_url??''} onChange={url=>setForm({...form,document_url:url})} folder="dev-health-safety" />
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_health_safety',form)} disabled={saving||!form.title||!form.project_id} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.title||!form.project_id?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Record'}</button>
          </div>
        </Modal>
      )}

      {modal==='milestone' && (
        <Modal title={editId?'Edit Milestone':'Add Milestone'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div><label style={lbl}>Milestone Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Foundation Complete"/></div>
            <div><label style={lbl}>Project</label>
              <select style={{...inp,cursor:'pointer'}} value={form.project_id??''} onChange={e=>setForm({...form,project_id:e.target.value})}>
                <option value="">Select project…</option>
                {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <div><label style={lbl}>Due Date</label><input type="date" style={inp} value={form.due_date??''} onChange={e=>setForm({...form,due_date:e.target.value})}/></div>
              <div><label style={lbl}>Status</label>
                <select style={{...inp,cursor:'pointer'}} value={form.status??'pending'} onChange={e=>setForm({...form,status:e.target.value})}>
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{ display:'flex', gap:10, marginTop:24 }}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid #E5E7EB', background:'#fff', fontSize:14, cursor:'pointer', fontFamily:'inherit' }}>Cancel</button>
            <button onClick={()=>save('dev_milestones',form)} disabled={saving||!form.name} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:'#2F6DB5', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer', fontFamily:'inherit', opacity:saving||!form.name?0.6:1 }}>{saving?'Saving…':editId?'Save Changes':'Add Milestone'}</button>
          </div>
        </Modal>
      )}

    </div>
    </div>
  )
}
