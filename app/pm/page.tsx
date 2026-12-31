'use client'
import { cur, codeOf } from '@/lib/company-currency'
import PropertyTasksTag, { usePropertyTasks } from '../../components/PropertyTasksTag'
import UnitSecurityBadge from '../../components/cyber/UnitSecurityBadge'
import { usePropertyAllowance, isPropertyLimitError } from '@/lib/property-allowance'
import LandlordOnboarding from '../../components/landlords/LandlordOnboarding'
import UtilityTracker from '../../components/pm/UtilityTracker'
import RecordTab from '@/components/pm/RecordTab'
import { RENT_REVIEWS, SERVICE_CHARGES, PLANNED_MAINTENANCE, EMERGENCY_CONTACTS, APPLICATIONS, METER_READINGS, UPKEEP, BUDGETS, SUPPLIER_AGREEMENTS } from '@/lib/pm-record-tabs'
import { ManagementAgreements, ManagementFees, TenantHistory, BreakClauses, RentReconciliation, PerformanceReports } from '@/components/pm/PmTools'
import { Stars } from '@/components/portal/FeedbackForm'
import { useEffect, useState, Suspense } from 'react'
import TabBanner from '@/components/TabBanner'
import { useSearchParams } from 'next/navigation'
import WeatherWidget from '@/components/WeatherWidget'
import CompanyDocsPanel from '@/components/CompanyDocsPanel'
import TenantDocuments from '@/components/TenantDocuments'
import { supabase, getAccountId } from '../../lib/supabase'

async function loadIntegrationStatus() {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/api/integrations/status', { headers: { Authorization: 'Bearer ' + (session?.access_token ?? '') } })
  const j = await r.json().catch(() => ({}))
  return j.data ?? null
}

import LandlordStatements from '@/components/reports/LandlordStatements'
import { downloadCsv } from '@/lib/export-csv'
import { useRole, getAllowedTab, getAllowedTabs } from '@/lib/useRole'
import { BedDouble, Bath } from 'lucide-react'
import GuestCheckins from '@/components/pm/GuestCheckins'
import LeaseDocuments from '@/components/pm/LeaseDocuments'
import { ownerFetch } from '@/lib/platform-fetch'
import { SITE_HOST, CONTACT_EMAIL } from '@/lib/brand'
import ModuleTabStrip from '@/components/ModuleTabStrip'
import VendorsView from '@/components/vendors/VendorsView'

// Tabs that already have their own top tab bar: the Property Operations column is hidden on these.
const NO_INNER_MENU = ['Landlords','Tenants','Reports','Unit Profit','Landlord Reports','Accounting Export']
const TABS = ['Dashboard','Short Stays Overview','Bookings','Guest Check-ins','Reviews','Guest Comms','Analytics','Channels','Integrations','Head Leases','HMO Rooms','Keys','Audit Log','Unit Profit','Utilities','Exchange Rates','Deadlines','Insurance','Legal & Disputes','Referrals','Valuations','Rent Reviews','Service Charges','Planned Maintenance','Emergency Contacts','Landlord Feedback','Tenant Feedback','Furniture','Vacancies','Viewings','Loans & Mortgages','Finance','Deposits','Renewals & Notices','Accounting Export','Properties','Units','Buildings','Inventories','Tenant Checks','Landlords','Tenants','Leases','Rent','Maintenance','Cleaning','Inspections','Compliance','Documents','Company SOPs','Contract Templates','Expenses','Banking','Landlord Reports','Reports','Messages','Management Agreements','Tenant Applications','Tenant History','Break Clauses','Meter Readings','Cleaning & Upkeep','Supplier Agreements','Management Fees','Budgets','Rent Reconciliation','Performance Reports']
const PROPERTY_COMPLIANCE_TYPES = ['Gas Safety Certificate','EICR','EPC','Fire Risk Assessment','PAT Testing','Legionella Assessment','HMO Licence','Planning Permission','Building Insurance','Other']
const BUSINESS_COMPLIANCE_TYPES = ['Client Money Protection (CMP)','Redress Scheme Membership (PRS/TPO)','Professional Indemnity Insurance','ICO Data Protection Registration','Anti-Money Laundering (AML) Registration','Business/Trading Licence','Public Liability Insurance','Health & Safety Policy','Other']
const STR_COMPLIANCE_TYPES = ['STL Licence / Registration','Fire Safety Certificate','Gas Safety Certificate','EPC','PAT Testing','Legionella Risk Assessment','Other']
const STR_BUSINESS_COMPLIANCE_TYPES = ['Public Liability Insurance','Business/Trading Licence','ICO Data Protection Registration','Health & Safety Policy','Other']
const STR_GUEST_TEMPLATES: Record<string, { label: string; subject: string; body: string }> = {
  welcome: { label: 'Welcome Message', subject: 'Welcome to your stay!', body: "Hi {guest_name},\n\nWelcome! We're excited to host you.\n\nCheck-in: {check_in}\nCheck-out: {check_out}\n\nPlease don't hesitate to reach out if you need anything.\n\nBest regards" },
  checkin: { label: 'Check-in Instructions', subject: 'Your check-in details', body: "Hi {guest_name},\n\nYour check-in is coming up on {check_in}. Here's everything you need:\n\nAddress: \nWiFi: \nLockbox code: \n\nSafe travels!" },
  checkout: { label: 'Check-out Reminder', subject: 'Check-out reminder', body: "Hi {guest_name},\n\nJust a reminder that check-out is on {check_out}. Please leave the keys in the lockbox and lock up on your way out.\n\nThanks for staying with us!" },
  review: { label: 'Review Request', subject: 'How was your stay?', body: "Hi {guest_name},\n\nThanks for staying with us! If you had a great time, we'd really appreciate a review — it means a lot to our small team.\n\nHope to host you again soon!" },
}

// Short-stay analytics helpers (same maths as the Vacation Rentals Analytics tab).
function shortPolylinePoints(values: number[], w: number, h: number, pad = 8) {
  const max = Math.max(1, ...values)
  const stepX = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0
  return values.map((v, i) => `${pad + i * stepX},${h - pad - (v / max) * (h - pad * 2)}`).join(' ')
}
function shortGaugeArcPath(pct: number) {
  const theta = (180 * (1 - Math.min(100, Math.max(0, pct)) / 100)) * (Math.PI / 180)
  const endX = 100 + 80 * Math.cos(theta)
  const endY = 80 - 80 * Math.sin(theta)
  const largeArc = pct > 50 ? 1 : 0
  return `M 20 80 A 80 80 0 ${largeArc} 1 ${endX.toFixed(1)} ${endY.toFixed(1)}`
}

// Certificate/requirement list depends on whether the record is for a long let or a short stay.
function complianceTypeList(kind: 'long'|'short', scope: string) {
  if (kind === 'short') return scope === 'property' ? STR_COMPLIANCE_TYPES : STR_BUSINESS_COMPLIANCE_TYPES
  return scope === 'property' ? PROPERTY_COMPLIANCE_TYPES : BUSINESS_COMPLIANCE_TYPES
}

function complianceStatus(expiryDate?: string) {
  if (!expiryDate) return 'No Expiry'
  const days = (new Date(expiryDate).getTime() - Date.now()) / 86400000
  if (days < 0) return 'Expired'
  if (days <= 60) return 'Expiring Soon'
  return 'Valid'
}
const complianceStatusColor: Record<string,string> = { 'Expired':'#EF4444', 'Expiring Soon':'#F59E0B', 'Valid':'#10B981', 'No Expiry':'#98A2B3' }

// Shown at the top of every Property Management tab so staff know what it is for.
const TAB_INTROS: Record<string,string> = {
  'Dashboard': 'the portfolio at a glance: properties, occupancy, rent collected, arrears, cleaning, rentals, tenancies, annual rent and the Short Stays summary. Figures come from the records in each tab.',
  'Properties': 'every property we manage, long let or short stay, with its address, currency and status. Use Add property to create one and Edit to change its details.',
  'Units': 'the rentable units inside each property, with their type, rent and whether they are let, vacant or being prepared.',
  'Buildings': 'buildings that hold several units, such as a block of flats, with the unit count for each.',
  'Landlords': 'the owners of the properties we manage, with their contact details and the payment arrangements agreed with them.',
  'Tenants': 'everyone renting a unit, with their contact details, lease and current status.',
  'Leases': 'tenancy agreements for each unit: the tenant, start and end dates, rent and deposit, and whether the lease is signed.',
  'Head Leases': 'the lease we hold from the landlord of a property we sublet. It sets the head rent we pay, the expiry and break dates, and whether the landlord has consented to subletting.',
  'Furniture': 'the furniture list for each unit in a furnished let, with quantities and condition.',
  'Vacancies': 'units that are empty or about to be empty, with the date they become available and the asking rent.',
  'Viewings': 'prospective tenant viewings booked for vacant units, with the date and status of each.',
  'Renewals & Notices': 'lease renewals and notices to end a tenancy, with the dates they fall due.',
  'Short Stays Overview': 'the short stays overview: properties, cleaning and maintenance, this month\'s revenue, upcoming check-ins and recent bookings, with six-month revenue and occupancy trends. Figures come from the Bookings, Cleaning and Maintenance records.',
  'Guest Check-ins': 'online check-in for short lets: which guests have sent their details, ID photo, security deposit card and signed terms, with buttons to send or remind and to charge or release a deposit.',
  'Bookings': 'short stay bookings for each property: guest, dates, status and total amount. Channels such as Airbnb, VRBO and Booking.com are connected on the Channels tab.',
  'Reviews': 'guest reviews from each platform, with the rating, the review text and whether we have responded.',
  'Guest Comms': 'message templates for guests, such as welcome, check-in, check-out and review requests, and the messages sent to guests.',
  'Analytics': 'short stay performance: revenue, bookings, cancellations and occupancy over the last six months.',
  'Channels': 'the booking platforms connected to each property, such as Airbnb, VRBO and Booking.com, and when their calendars were last synced.',
  'Integrations': 'connections to outside services used by the portal. Connect or disconnect each one here.',
  'Compliance': 'certificates and licences for each property and for the business, such as gas safety, EPC and insurance certificates, with their expiry dates. Records expiring within 60 days show as Expiring Soon.',
  'Tenant Checks': 'screening records for each applicant or tenant, with the checks completed and their outcome.',
  'Deposits': 'the deposit register: the amount held for each tenancy, where it is protected and when it is due back.',
  'HMO Rooms': 'the rooms in each house in multiple occupation, with the maximum number of occupants, the licence expiry and the tenant in each room.',
  'Deadlines': 'one list of everything due soon across the portfolio: head lease expiry and break dates, HMO licences, compliance certificates, insurance renewals, tenancy end dates and bill due dates. Items due within 60 days, or already overdue, are shown in red. Dates come from the records in each tab, so update the source record to change a deadline.',
  'Insurance': 'the insurance policies themselves: buildings, contents and public liability cover, with the insurer, policy number, premium and renewal date. Compliance tracks certificates; this tab tracks the policies that landlords and insurers ask to see. Renewals also appear on the Deadlines tab.',
  'Legal & Disputes': 'a record of legal matters: eviction notices, rent arrears claims, deposit disputes and complaints, with the status and the next deadline. This is a register only. It does not give legal advice or send anything to a court.',
  'Referrals': 'people who have referred a landlord, tenant or guest to you, who they referred, how far it got and any reward owed. Rewards are recorded here only. Nothing is paid from this tab.',
  'Management Agreements': 'each landlord agreement: type (full management, let only, rent collection, master lease or guaranteed rent), start and end dates, management fee percentage and terms. Agreements ending within 90 days are flagged.',
  'Tenant Applications': 'people applying to rent a property, with a referencing checklist (employer and landlord references, credit, affordability, right to rent) and an Approve or Reject button.',
  'Tenant History': 'choose a tenant to see their tenancies, rent paid and overdue, and the repairs they reported.',
  'Break Clauses': 'the break date and notice period on each active lease, with the date by which notice must be given.',
  'Meter Readings': 'electricity, water, gas and other meter readings for each property, with the date and who took the reading.',
  'Cleaning & Upkeep': 'cleaning teams, common-area cleaning, waste collection, groundskeeping and quality checks, each with how often, when it is next due and a quality score.',
  'Supplier Agreements': 'contracts with suppliers and contractors: service, rate, end date, insurance expiry and onboarding status.',
  'Management Fees': 'your management fee for a chosen month, worked out from rent collected and each landlord fee percentage, totalled per currency.',
  'Budgets': 'a yearly budget for each property and category, with what has been spent and what is left.',
  'Rent Reconciliation': 'for a chosen month, the rent expected from each active lease against the rent received, marked Matched, Short, Over or Unpaid, plus payments that match no lease.',
  'Performance Reports': 'occupancy, rent arrears, tenant on-time payment, landlord performance and rental yield for the whole portfolio.',
  'Rent Reviews': 'each lease with its next rent review date, the current and proposed rent and where the notice has got to.',
  'Service Charges': 'service charge, ground rent and sinking fund you pay or collect on each property, with due dates and what is paid.',
  'Planned Maintenance': 'recurring jobs such as boiler services, gutters and legionella flushing, with the next due date and who does them.',
  'Emergency Contacts': 'who to call when something urgent happens at a property: plumber, electrician, gas engineer, key holder and out-of-hours numbers.',
  'Valuations': 'the value of each property over time, from valuations by an agent or surveyor or your own estimate, with the change since the last one.',
  'Landlord Feedback': 'ratings and comments that landlords write in the Feedback tab of their owner portal. Mark each one Seen or Actioned so nothing is missed.',
  'Tenant Feedback': 'ratings and comments that tenants write in the Feedback tab of their tenant portal. Mark each one Seen or Actioned so nothing is missed.',
  'Maintenance': 'repair and maintenance tickets for each property, with the issue, the priority and the status until it is closed.',
  'Cleaning': 'cleaning jobs for short stays and changeovers, with the date, the property and the person assigned.',
  'Inspections': 'property inspections: the date, the inspector and any issues found. Inspections are not the same as inventories.',
  'Inventories': 'the inventory for each property: a list of items and their condition, recorded at check-in and check-out.',
  'Keys': 'the key register: where each key set is kept and who holds it. Record where door codes are kept, never the codes themselves.',
  'Utilities': 'one row per bill account on a property: electricity, gas, water, broadband and council tax. It shows who holds each account, the supplier and the next bill date, so unpaid bills are caught early. Store account references only, never passwords or payment card details.',
  'Documents': 'files kept against the business and its properties, such as contracts, certificates and photos.',
  'Company SOPs': 'standard operating procedures for staff. Read the procedure before doing the task it covers.',
  'Contract Templates': 'standard templates for leases, licences and other agreements that staff fill in for each new let.',
  'Audit Log': 'a record of changes made to properties, leases and head leases: what changed, when, and by whom.',
  'Finance': 'the money side of the portfolio: rent and payments received, and the costs recorded against them.',
  'Rent': 'rent payments due and received for each lease. Record each payment against the tenancy it relates to.',
  'Expenses': 'costs paid by the business, such as repairs and supplies, with the date, amount and property each relates to.',
  'Banking': 'the bank accounts used for the business and the transactions recorded against them.',
  'Loans & Mortgages': 'loans and mortgages secured on properties, with the lender, the balance and the monthly payment.',
  'Exchange Rates': 'each property has a currency. Rent and costs are kept in that currency. The rate below converts them into your company currency (Settings → Currency) for totals and for Unit Profit. Enter how many of your company currency one unit of the currency is worth, and update it when the rate changes.',
  'Unit Profit': 'shows whether each unit makes money every month. Rent from the current lease is shown against the head rent paid to the landlord and the running costs (utility bills). Head rent and bills for a property are split evenly across its units. A negative margin means the unit should be reviewed. Head rent is taken as your company currency; property bills are converted using the rates on the Exchange Rates tab.',
  'Landlord Reports': 'statements for each landlord showing the rent collected, the costs and the amount due to them.',
  'Reports': 'portfolio-wide reports on income, costs and occupancy for a chosen period.',
  'Accounting Export': 'export of income and expense records in a format the accountant can use.',
  'Messages': 'messages sent to and from tenants, landlords and staff, kept in one place.',
}

// Sidebar. Each module (Property Management, Developments, Vacation Rentals, Estate
// Agency) is one heading. Property Management holds every property management page,
// grouped under sub-headings; the other three are a single link to their own area.
type PmNavGroup = { label: string; items?: string[]; sub?: { label: string; items: string[] }[] }
// Company-wide pages that Property Management opens instead of keeping a second copy
const PM_SHARED_TOOLS: Record<string,string> = {
  'Tasks':'/staff-centre/tasks','Approvals':'/staff-centre/approvals','Calendar':'/staff-centre/calendar','CRM':'/staff-centre/crm',
  'Landlord Leads':'/staff-centre/landlord-leads','Listings':'/staff-centre/listings','Marketing':'/staff-centre/marketing','Invoices':'/staff-centre/invoices',
  'Inbox':'/staff-centre/inbox','Email':'/staff-centre/email','Arrears':'/staff-centre/finance/arrears','Payment Reminders':'/staff-centre/finance/reminders',
  'Tenant Onboarding':'/staff-centre/tenant-onboarding','Owner Onboarding':'/staff-centre/customer-onboarding','Workflows':'/staff-centre/ai-command-centre/workflows','AI Assistant':'/staff-centre/ai-command-centre',
  'Owners & Tenants':'/staff-centre/everyone','Portal Access':'/staff-centre/portal-access','Activity Log':'/staff-centre/activity-log','Signed Documents':'/staff-centre/documents',
}
const PM_NAV_GROUPS: PmNavGroup[] = [
  { label: 'PROPERTY MANAGEMENT', items: ['Property Management'], sub: [
    { label: 'Portfolio', items: ['Properties','Units','Buildings','Landlords','Management Agreements','Tenants','Tenant Applications','Tenant History','Break Clauses','Leases','Head Leases','Furniture','Vacancies','Viewings','Renewals & Notices','Rent Reviews','Referrals','Landlord Feedback','Tenant Feedback'] },
    { label: 'Compliance', items: ['Compliance','Tenant Checks','Deposits','HMO Rooms','Deadlines','Insurance','Legal & Disputes'] },
    { label: 'Operations', items: ['Maintenance','Planned Maintenance','Contractors','Emergency Contacts','Cleaning','Cleaning & Upkeep','Inspections','Inventories','Keys','Utilities','Meter Readings','Supplier Agreements'] },
    { label: 'Documents', items: ['Documents'] },
    { label: 'Company', items: ['Company SOPs','Contract Templates','Audit Log'] },
    { label: 'Finance', items: ['Finance','Rent','Expenses','Banking','Loans & Mortgages','Valuations','Service Charges','Exchange Rates','Management Fees','Budgets','Rent Reconciliation'] },
    { label: 'Reports', items: ['Landlord Reports','Reports','Accounting Export','Unit Profit','Performance Reports'] },
    { label: 'Comms', items: ['Messages'] },
  ] },
  { label: 'DEVELOPMENTS', items: ['Developments'] },
  { label: 'VACATION RENTALS', items: ['Vacation Rentals'] },
  { label: 'ESTATE AGENCY', items: ['Estate Agency'] },
]

async function uploadFile(file: File, folder: string): Promise<string | null> {
  const ext = file.name.split('.').pop()
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const { error } = await supabase.storage.from('pm-files').upload(path, file)
  if (error) { console.error(error); return null }
  const { data } = supabase.storage.from('pm-files').getPublicUrl(path)
  return data.publicUrl
}

function isVideoUrl(url: string) {
  return /\.(mp4|mov|webm|m4v)$/i.test(url)
}

// attachment_url is stored as either a plain URL (legacy/single) or a
// JSON-encoded array of URLs (multi-attachment). This normalizes both.
function parseAttachments(val: string | null | undefined): string[] {
  if (!val) return []
  try {
    const parsed = JSON.parse(val)
    if (Array.isArray(parsed)) return parsed.filter(Boolean)
  } catch {
    // not JSON — treat as a single legacy URL
  }
  return val.startsWith('http') ? [val] : []
}

function PropertyImagePicker({ urls, onChange }: { urls: string[]; onChange: (urls: string[]) => void }) {
  const [uploading, setUploading] = useState(false)
  return (
    <div>
      {urls.length > 0 && (
        <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:8 }}>
          {urls.map((url, i) => (
            <div key={i} style={{ position:'relative' }}>
              <img src={url} alt="" style={{ height:70, width:70, objectFit:'cover', borderRadius:6, display:'block' }} />
              <button onClick={()=>onChange(urls.filter((_,idx)=>idx!==i))} style={{ position:'absolute', top:-6, right:-6, width:18, height:18, borderRadius:'50%', background:'#DC2626', color:'#fff', border:'2px solid #fff', fontSize:11, lineHeight:'14px', cursor:'pointer' }}>×</button>
            </div>
          ))}
        </div>
      )}
      <label style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'7px 12px', border:'1px dashed #D0D5DD', borderRadius:8, cursor:'pointer', fontSize:13, color:'#667085' }}>
        {uploading ? 'Uploading…' : '📎 Add photos'}
        <input type="file" accept="image/*" multiple style={{ display:'none' }} onChange={async e=>{
          const files = Array.from(e.target.files ?? [])
          if (!files.length) return
          setUploading(true)
          const uploaded = await Promise.all(files.map(f=>uploadFile(f,'pm-properties')))
          onChange([...urls, ...uploaded.filter((u): u is string => !!u)])
          setUploading(false)
          e.target.value = ''
        }} />
      </label>
    </div>
  )
}

function PropertyImageSlideshow({ urls, onClose }: { urls: string[]; onClose: () => void }) {
  const [idx, setIdx] = useState(0)
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100 }} onClick={(e:any)=>e.target===e.currentTarget&&onClose()}>
      <button onClick={onClose} style={{ position:'absolute', top:20, right:24, background:'none', border:'none', color:'#fff', fontSize:28, cursor:'pointer' }}>×</button>
      {urls.length > 1 && <button onClick={()=>setIdx((idx-1+urls.length)%urls.length)} style={{ position:'absolute', left:24, background:'rgba(255,255,255,0.15)', border:'none', color:'#fff', fontSize:22, width:44, height:44, borderRadius:'50%', cursor:'pointer' }}>‹</button>}
      <img src={urls[idx]} alt="" style={{ maxHeight:'80vh', maxWidth:'80vw', objectFit:'contain', borderRadius:8 }} />
      {urls.length > 1 && <button onClick={()=>setIdx((idx+1)%urls.length)} style={{ position:'absolute', right:24, background:'rgba(255,255,255,0.15)', border:'none', color:'#fff', fontSize:22, width:44, height:44, borderRadius:'50%', cursor:'pointer' }}>›</button>}
      {urls.length > 1 && <div style={{ position:'absolute', bottom:24, color:'#fff', fontSize:13 }}>{idx+1} / {urls.length}</div>}
    </div>
  )
}

function FileUpload({ label, value, onChange, folder }: { label: string; value: string; onChange: (url: string) => void; folder: string }) {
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
      <label style={{ display:'block', fontSize:13, fontWeight:500, color:'#344054', marginBottom:5 }}>{label}</label>
      <div style={{ display:'flex', gap:8, alignItems:'center' }}>
        <label style={{ flex:1, padding:'10px 12px', borderRadius:8, border:'2px dashed #D0D5DD', fontSize:13, color:'#667085', cursor:'pointer', display:'flex', alignItems:'center', gap:8, background:'#F9FAFB' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          {uploading ? 'Uploading…' : value ? 'Replace file' : 'Upload file (PDF, JPG, PNG)'}
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={handle} style={{ display:'none' }} />
        </label>
        {value && <a href={value} target="_blank" rel="noreferrer" style={{ fontSize:12, color:'#2F6DB5', fontWeight:500, textDecoration:'none', whiteSpace:'nowrap' }}>View file</a>}
      </div>
      {value && <div style={{ fontSize:11, color:'#10B981', marginTop:4 }}>✓ File uploaded</div>}
    </div>
  )
}
const lbl: React.CSSProperties = { display:'block', fontSize:13, fontWeight:500, color:'#344054', marginBottom:5 }
const inp: React.CSSProperties = { width:'100%', padding:'10px 12px', borderRadius:8, border:'1px solid #D0D5DD', fontSize:14, fontFamily:'inherit', boxSizing:'border-box' }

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
function PMPageInner() {
  const searchParams = useSearchParams()
  const [tab, setTab] = useState('Dashboard')
  const [pmOpen, setPmOpen] = useState(true)
  const { role, propertyIds, loading: roleLoading } = useRole()
  const allowedTab = getAllowedTab(role, 'pm')
  const allowedTabs = getAllowedTabs(role, 'pm')

  useEffect(() => { window.scrollTo(0, 0) }, [tab])

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t && TABS.includes(t)) setTab(t)
  }, [searchParams])
  useEffect(() => { if (allowedTab) setTab(allowedTab) }, [allowedTab])
  const [hasModule, setHasModule] = useState<boolean|null>(null)
  const [properties, setProperties] = useState<any[]>([])
  const [units, setUnits] = useState<any[]>([])
  const [buildings, setBuildings] = useState<any[]>([])
  const [showAddBuilding, setShowAddBuilding] = useState(false)
  const [buildingForm, setBuildingForm] = useState({name:'',address:'',total_units:'',notes:''})
  const [editingBuildingId, setEditingBuildingId] = useState<string|null>(null)
  const [landlords, setLandlords] = useState<any[]>([])
  const [onbLandlordId, setOnbLandlordId] = useState<string|null>(null)
  const [tenants, setTenants] = useState<any[]>([])
  const [leases, setLeases] = useState<any[]>([])
  const [bookings, setBookings] = useState<any[]>([])
  const [strProperties, setStrProperties] = useState<any[]>([])
  const [strReviews, setStrReviews] = useState<any[]>([])
  const [propFilter, setPropFilter] = useState<string>('All')
  const propTasks = usePropertyTasks()
  // "No longer managed": properties that have left the portfolio, kept with their history
  const [formerProps, setFormerProps] = useState<any[]>([])
  const [endFor, setEndFor] = useState<{table:string,id:string,name:string}|null>(null)
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0,10))
  const [endReason, setEndReason] = useState('Owner took it back')
  const [endNote, setEndNote] = useState('')
  const [endBusy, setEndBusy] = useState(false)
  const [strCleaning, setStrCleaning] = useState<any[]>([])
  const [strMaintenance, setStrMaintenance] = useState<any[]>([])
  const [strCompliance, setStrCompliance] = useState<any[]>([])
  const [headLeases, setHeadLeases] = useState<any[]>([])
  const [leaseDocsFor, setLeaseDocsFor] = useState<any|null>(null)
  const [leaseDocCounts, setLeaseDocCounts] = useState<Record<string,number>>({})
  const [tenantChecklistFor, setTenantChecklistFor] = useState<any|null>(null)
  const [tenantDocCounts, setTenantDocCounts] = useState<Record<string,number>>({})
  const loadTenantDocCounts = () => { ownerFetch('/api/lease-docs?subject=tenant&counts=1').then(r => { if (r.ok) setTenantDocCounts(r.data.counts ?? {}) }) }
  useEffect(() => { if (tab==='Tenants') loadTenantDocCounts() }, [tab])
  const [ownerDocsFor, setOwnerDocsFor] = useState<any|null>(null)
  const [ownerDocCounts, setOwnerDocCounts] = useState<Record<string,number>>({})
  const loadOwnerDocCounts = () => { ownerFetch('/api/lease-docs?subject=landlord&counts=1').then(r => { if (r.ok) setOwnerDocCounts(r.data.counts ?? {}) }) }
  useEffect(() => { if (tab==='Landlords') loadOwnerDocCounts() }, [tab])
  const loadLeaseDocCounts = () => { ownerFetch('/api/lease-docs?subject=head_lease&counts=1').then(r => { if (r.ok) setLeaseDocCounts(r.data.counts ?? {}) }) }
  useEffect(() => { if (tab==='Head Leases') loadLeaseDocCounts() }, [tab])
  const [hmoRooms, setHmoRooms] = useState<any[]>([])
  const [keySets, setKeySets] = useState<any[]>([])
  const [auditLogs, setAuditLogs] = useState<any[]>([])
  const [auditFilter, setAuditFilter] = useState<string>('All')
  const [utilities, setUtilities] = useState<any[]>([])
  const [utilView, setUtilView] = useState<'tracker'|'accounts'>('tracker')
  const [insurancePolicies, setInsurancePolicies] = useState<any[]>([])
  const [legalCases, setLegalCases] = useState<any[]>([])
  const [referrals, setReferrals] = useState<any[]>([])
  const [valuations, setValuations] = useState<any[]>([])
  const [acctId, setAcctId] = useState('')
  const [feedback, setFeedback] = useState<any[]>([])
  const [replyFor, setReplyFor] = useState<string|null>(null)
  const [fbThread, setFbThread] = useState<Record<string, any[]>>({})
  const [replyText, setReplyText] = useState('')
  const [replyBusy, setReplyBusy] = useState(false)
  const [fxRates, setFxRates] = useState<any[]>([])
  const [commTemplates, setCommTemplates] = useState<any[]>([])
  const [activeTemplateKey, setActiveTemplateKey] = useState('welcome')
  const [templateDraft, setTemplateDraft] = useState('')
  const [templateSubjectDraft, setTemplateSubjectDraft] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [guestMessages, setGuestMessages] = useState<any[]>([])
  const [openBookingThread, setOpenBookingThread] = useState<any>(null)
  const [guestReply, setGuestReply] = useState('')
  const [sendingGuestReply, setSendingGuestReply] = useState(false)
  const [syncingChannels, setSyncingChannels] = useState(false)
  const [lastSyncResult, setLastSyncResult] = useState<any>(null)
  const [syncingSmoobu, setSyncingSmoobu] = useState(false)
  const [lastSmoobuSyncResult, setLastSmoobuSyncResult] = useState<any>(null)
  const [integrationsRow, setIntegrationsRow] = useState<any>(null)
  const [freshWebhook, setFreshWebhook] = useState('')
  const [currentUserId, setCurrentUserId] = useState<string|null>(null)
  const [integrationInputs, setIntegrationInputs] = useState<Record<string,string>>({})
  const [integrationLoading, setIntegrationLoading] = useState<Record<string,boolean>>({})
  const [integrationMessages, setIntegrationMessages] = useState<Record<string,{type:'success'|'error',text:string}>>({})
  const [complianceKind, setComplianceKind] = useState<'long'|'short'>('long')
  const [rtrChecks, setRtrChecks] = useState<any[]>([])
  const [bankChecks, setBankChecks] = useState<any[]>([])
  const [editingChecksLeaseId, setEditingChecksLeaseId] = useState<string|null>(null)
  const [aiReads, setAiReads] = useState<any[]>([])
  const [rtrForm, setRtrForm] = useState({full_name:'',date_of_birth:'',current_address:'',check_type:'Online',document_type:'',share_code:'',ni_number:'',status:'Unlimited',check_date:'',checked_by:'',recheck_date:'',document_url:'',notes:''})
  const [bankCheckForm, setBankCheckForm] = useState({statement_start:'',statement_end:'',declared_income:'',income_regular:false,no_overdraft:false,no_bounced_payments:false,no_gambling_flags:false,status:'Passed',document_url:'',notes:'',checked_by:'',check_date:'',ai_assessment:'',ai_assessment_generated_at:''})
  const [savingChecks, setSavingChecks] = useState(false)
  const [generatingAssessment, setGeneratingAssessment] = useState(false)
  const [payments, setPayments] = useState<any[]>([])
  const [maintenance, setMaintenance] = useState<any[]>([])
  const [cleaning, setCleaning] = useState<any[]>([])
  const [inspections, setInspections] = useState<any[]>([])
  const [inventories, setInventories] = useState<any[]>([])
  const [pmNews, setPmNews] = useState<any[]>([])
  const [furniture, setFurniture] = useState<any[]>([])
  const [vacancies, setVacancies] = useState<any[]>([])
  const [viewings, setViewings] = useState<any[]>([])
  const [mortgages, setMortgages] = useState<any[]>([])
  const [dashPeriod, setDashPeriod] = useState<'month'|'last'|'year'|'12'>('month')
  const [exportFrom, setExportFrom] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0,10) })
  const [exportTo, setExportTo] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth()+1, 0).toISOString().slice(0,10) })
  const [documents, setDocuments] = useState<any[]>([])
  const [docsTenant, setDocsTenant] = useState<any>(null)
  const [complianceRecords, setComplianceRecords] = useState<any[]>([])
  const [showAddCompliance, setShowAddCompliance] = useState(false)
  const [complianceEditId, setComplianceEditId] = useState<string|null>(null)
  const [complianceScope, setComplianceScope] = useState<'property'|'business'>('property')
  const [complianceForm, setComplianceForm] = useState<any>({scope:'property',property_id:'',type:PROPERTY_COMPLIANCE_TYPES[0],reference:'',issued_date:'',expiry_date:'',notes:''})
  const [loading, setLoading] = useState(true)
  const [extraBlocks, setExtraBlocks] = useState(0)
  const { allowance, refreshAllowance } = usePropertyAllowance()
  const isBundle = allowance.unlimited
  const [pendingSave, setPendingSave] = useState<{ table: string; data: any } | null>(null)
  const [viewingPhotos, setViewingPhotos] = useState<string[]|null>(null)
  const [showUpgrade, setShowUpgrade] = useState(false)
  const [upgrading, setUpgrading] = useState(false)
  const propertyLimit = allowance.limit
  const [expenses, setExpenses] = useState<any[]>([])
  const [showAddExpense, setShowAddExpense] = useState(false)
  const [expForm, setExpForm] = useState({description:'',vendor:'',category:'Overhead',amount:'',date:'',status:'Unpaid',is_recurring:false,notes:''})
  const [expEditId, setExpEditId] = useState<string|null>(null)
  const [bankEditId, setBankEditId] = useState<string|null>(null)
  const [bankAccounts, setBankAccounts] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [showAddBank, setShowAddBank] = useState(false)
  const [landlordPayments, setLandlordPayments] = useState<any[]>([])
  const [showAddLandlordPayment, setShowAddLandlordPayment] = useState(false)
  const [lpForm, setLpForm] = useState({landlord_id:'',property_id:'',category:'Rent Share',amount:'',due_date:'',paid_date:'',notes:'',receipt_url:'',show_partner:false})
  const [editingPaymentId, setEditingPaymentId] = useState<string|null>(null)
  const [msgLandlord, setMsgLandlord] = useState<any>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [newMsg, setNewMsg] = useState('')
  const [sendingMsg, setSendingMsg] = useState(false)
  const [msgAttachments, setMsgAttachments] = useState<string[]>([])
  const [uploadingMsg, setUploadingMsg] = useState(false)
  const [portalLandlord, setPortalLandlord] = useState<any>(null)
  const [portalPassword, setPortalPassword] = useState('')
  const [creatingPortal, setCreatingPortal] = useState(false)
  const [portalTenant, setPortalTenant] = useState<any>(null)
  const [tenantPortalPassword, setTenantPortalPassword] = useState('')
  const [creatingTenantPortal, setCreatingTenantPortal] = useState(false)
  const [showAddTx, setShowAddTx] = useState(false)
  const [bankForm, setBankForm] = useState({name:'',type:'Current',balance:'',currency:'GBP'})
  const [txForm, setTxForm] = useState({account:'',description:'',amount:'',type:'Income',date:'',category:'Rent',status:'Unreconciled'})
  const [bankingTab, setBankingTab] = useState('Overview')
  const [reportTab, setReportTab] = useState('P&L')
  const [modal, setModal] = useState<string|null>(null)
  const [form, setForm] = useState<any>({})
  const [saving, setSaving] = useState(false)
  const [editId, setEditId] = useState<string|null>(null)
  // Closing any form forgets which record was being edited, so the next Add never overwrites it.
  useEffect(() => { if (!modal) setEditId(null) }, [modal])

  // Poll for new landlord messages every 4s while the Messages tab is
  // open, mirroring the same pattern used on the Vacation Rentals
  // owner portal (owner_messages).
  useEffect(() => {
    if (tab !== 'Messages' || !msgLandlord?.id) return
    const interval = setInterval(async () => {
      const { data } = await supabase.from('pm_landlord_messages').select('*').eq('landlord_id', msgLandlord.id).order('created_at', { ascending: true })
      if (data) setMessages(data)
    }, 4000)
    return () => clearInterval(interval)
  }, [tab, msgLandlord?.id])

  useEffect(() => {
    if (roleLoading) return
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.location.href = '/login'; return }
      const accountId = await getAccountId(user)
      const { data: sub } = await supabase.from('subscriptions').select('modules, pm_extra_blocks, plan').eq('user_id', accountId).single()
      const mods = (sub as any)?.modules ?? []
      setHasModule(mods.includes('pm') || mods.includes('dev'))
      setExtraBlocks((sub as any)?.pm_extra_blocks ?? 0)
      await loadAll(accountId)
      setLoading(false)
    }
    init()
  }, [roleLoading, propertyIds])

  async function loadAll(uid?: string) {
    let userId = uid
    if (!userId) { const {data:{user}} = await supabase.auth.getUser(); userId = user ? await getAccountId(user) : undefined }
    if (userId) setAcctId(userId)
    const [p,u,l,t,le,pay,m,ins,docs,ex,cl,lp,comp,bk,tx,rtr,bank,bldg] = await Promise.all([
      supabase.from('pm_properties').select('*').eq('user_id',userId).is('ended_at',null).order('created_at',{ascending:false}),
      supabase.from('pm_units').select('*,pm_properties(name),pm_buildings(name)').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('pm_landlords').select('*').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('pm_tenants').select('*,pm_properties(name),pm_units(unit_number)').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('pm_leases').select('*,pm_tenants(name),pm_units(unit_number),pm_properties(name)').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('pm_rent_payments').select('*,pm_tenants(name),pm_properties(name)').eq('user_id',userId).order('due_date',{ascending:false}),
      supabase.from('pm_maintenance').select('*,pm_properties(name),pm_units(unit_number)').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('pm_inspections').select('*,pm_properties(name),pm_units(unit_number)').eq('user_id',userId).order('scheduled_date',{ascending:true}),
      supabase.from('pm_documents').select('*,pm_properties(name)').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('office_expenses').select('*').eq('user_id',userId).order('date',{ascending:false}),
      supabase.from('pm_cleaning_tasks').select('*,pm_properties(name),pm_units(unit_number)').eq('user_id',userId).order('scheduled_date',{ascending:true}),
      supabase.from('pm_landlord_payments').select('*,pm_landlords(name),pm_properties(name)').eq('user_id',userId).order('due_date',{ascending:false}),
      supabase.from('pm_compliance').select('*,pm_properties(name)').eq('user_id',userId).order('expiry_date',{ascending:true}),
      supabase.from('pm_bank_accounts').select('*').eq('user_id',userId).order('created_at',{ascending:false}),
      supabase.from('pm_transactions').select('*').eq('user_id',userId).order('date',{ascending:false}),
      supabase.from('pm_right_to_rent_checks').select('*').eq('user_id',userId),
      supabase.from('pm_bank_statement_checks').select('*').eq('user_id',userId),
      supabase.from('pm_buildings').select('*').eq('user_id',userId).order('created_at',{ascending:false}),
    ])
    setRtrChecks(rtr.data ?? [])
    setBankChecks(bank.data ?? [])
    setBuildings(bldg.data ?? [])
    // None of these were ever checked for errors before -- a broken
    // relationship (like the pm_cleaning_tasks/pm_units one above) or
    // an RLS issue would fail a query completely, but the page would
    // just silently show an empty list with no indication why. Logging
    // here means that's now visible in the browser console instead of
    // being invisible.
    const results: Record<string, any> = { properties:p, units:u, landlords:l, tenants:t, leases:le, payments:pay, maintenance:m, inspections:ins, documents:docs, expenses:ex, cleaning:cl, landlordPayments:lp, compliance:comp, bankAccounts:bk, transactions:tx }
    for (const [name, res] of Object.entries(results)) {
      if (res.error) console.error(`[PM loadAll] ${name} failed to load:`, res.error.message)
    }
    let restrictedProps = p.data ?? []
    if (propertyIds.length > 0) restrictedProps = restrictedProps.filter((x: any) => propertyIds.includes(x.id))
    const restrictedIds = restrictedProps.map((x: any) => x.id)
    const maintData = propertyIds.length > 0 ? (m.data ?? []).filter((x: any) => restrictedIds.includes(x.property_id)) : (m.data ?? [])
    const cleanData = propertyIds.length > 0 ? (cl.data ?? []).filter((x: any) => restrictedIds.includes(x.property_id)) : (cl.data ?? [])
    setProperties(restrictedProps); setUnits(u.data??[]); setLandlords(l.data??[])
    setTenants(t.data??[]); setLeases(le.data??[]); setPayments(pay.data??[])
    setMaintenance(maintData); setInspections(ins.data??[]); setDocuments(docs.data??[])
    // Short Stays: bookings live in the existing STR tables (no user_id column on bookings)
    Promise.all([supabase.from('pm_properties').select('*').eq('user_id',userId).not('ended_at','is',null),supabase.from('properties').select('*').eq('user_id',userId).not('ended_at','is',null)]).then(([a,b])=>setFormerProps([...(a.data??[]).map((x:any)=>({...x,_t:'pm_properties'})),...(b.data??[]).map((x:any)=>({...x,_t:'properties'}))].sort((x:any,y:any)=>String(y.ended_at).localeCompare(String(x.ended_at)))))
    supabase.from('properties').select('*').eq('user_id',userId).is('ended_at',null).order('created_at',{ascending:false}).then(async({data})=>{
      const list=(data??[]).filter((x:any)=>propertyIds.length===0||propertyIds.includes(x.id))
      setStrProperties(list)
      const ids=list.map((x:any)=>x.id)
      if(ids.length===0){setBookings([]);setStrCleaning([]);setStrMaintenance([]);return}
      const [{data:b},{data:ct},{data:mt}]=await Promise.all([
        supabase.from('bookings').select('*, properties(name)').in('property_id',ids).order('check_in',{ascending:false}),
        supabase.from('cleaning_tasks').select('*, properties(name)').in('property_id',ids).order('scheduled_date',{ascending:true}),
        supabase.from('maintenance_tickets').select('*, properties(name)').in('property_id',ids).order('created_at',{ascending:false}),
      ])
      setBookings(b??[]); setStrCleaning(ct??[]); setStrMaintenance(mt??[])
    })
    supabase.from('str_reviews').select('*, properties(name)').eq('user_id',userId).order('review_date',{ascending:false}).then(({data})=>setStrReviews(data??[]))
    supabase.from('pm_head_leases').select('*,pm_properties(name)').eq('user_id',userId).order('expiry_date',{ascending:true}).then(({data})=>setHeadLeases(data??[]))
    supabase.from('pm_hmo_rooms').select('*,pm_properties(name),pm_tenants(name)').eq('user_id',userId).order('room_name',{ascending:true}).then(({data})=>setHmoRooms(data??[]))
    supabase.from('pm_keys').select('*,pm_properties(name)').eq('user_id',userId).order('created_at',{ascending:false}).then(({data})=>setKeySets(data??[]))
    supabase.from('pm_audit_log').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(200).then(({data})=>setAuditLogs(data??[]))
    supabase.from('pm_utilities').select('*,pm_properties(name)').eq('user_id',userId).order('next_bill_date',{ascending:true}).then(({data})=>setUtilities(data??[]))
    supabase.from('pm_insurance_policies').select('*,pm_properties(name)').eq('user_id',userId).order('renewal_date',{ascending:true}).then(({data})=>setInsurancePolicies(data??[]))
    supabase.from('pm_legal_cases').select('*,pm_properties(name)').eq('user_id',userId).order('next_deadline',{ascending:true,nullsFirst:false}).then(({data})=>setLegalCases(data??[]))
    supabase.from('pm_referrals').select('*,pm_properties(name)').eq('user_id',userId).order('created_at',{ascending:false}).then(({data})=>setReferrals(data??[]))
    supabase.from('pm_valuations').select('*,pm_properties(name,currency)').eq('user_id',userId).order('valuation_date',{ascending:false}).then(({data})=>setValuations(data??[]))
    supabase.from('portal_feedback').select('*').eq('user_id',userId).order('created_at',{ascending:false}).then(async({data})=>{
      setFeedback(data??[])
      if(!data?.length) return
      const { data:{ session } } = await supabase.auth.getSession()
      const r = await fetch('/api/feedback-thread?ids='+data.map((x:any)=>x.id).join(','),{headers:{Authorization:`Bearer ${session?.access_token??''}`}})
      const j = await r.json().catch(()=>({}))
      const m:Record<string,any[]> = {}
      ;(j.messages??[]).forEach((x:any)=>{(m[x.feedback_id]=m[x.feedback_id]||[]).push(x)})
      setFbThread(m)
    })
    supabase.from('pm_fx_rates').select('*').eq('user_id',userId).order('currency',{ascending:true}).then(({data})=>setFxRates(data??[]))
    supabase.from('guest_comm_templates').select('*').eq('user_id',userId).then(({data})=>setCommTemplates(data??[]))
    supabase.from('str_guest_messages').select('*').eq('user_id',userId).order('created_at',{ascending:false}).then(({data})=>setGuestMessages(data??[]))
    loadIntegrationStatus().then(data=>setIntegrationsRow(data))
    setCurrentUserId(userId ?? null)
    supabase.from('str_compliance').select('*, properties(name)').eq('user_id',userId).order('expiry_date',{ascending:true}).then(({data})=>setStrCompliance((data??[]).filter((c:any)=>!c.property_id||propertyIds.length===0||propertyIds.includes(c.property_id))))
    supabase.from('pm_inventories').select('*,pm_properties(name),pm_leases(pm_tenants(name))').eq('user_id',userId).order('inspection_date',{ascending:false}).then(({data})=>setInventories(data??[]))
    fetch('/api/estate-news').then(r=>r.json()).then(d=>setPmNews(d?.news??[])).catch(()=>{})
    supabase.from('pm_vacancies').select('*,pm_properties(name)').eq('user_id',userId).order('available_date',{ascending:true}).then(({data})=>setVacancies(data??[]))
    supabase.from('pm_viewings').select('*,pm_properties(name)').eq('user_id',userId).order('scheduled_at',{ascending:true}).then(({data})=>setViewings(data??[]))
    supabase.from('pm_mortgages').select('*,pm_properties(name)').eq('user_id',userId).order('start_date',{ascending:false}).then(({data})=>setMortgages(data??[]))
    supabase.from('pm_furniture').select('*,pm_properties(name),pm_units(unit_number)').eq('user_id',userId).order('created_at',{ascending:true}).then(({data})=>setFurniture(data??[]))
    setExpenses(ex.data??[]); setCleaning(cleanData); setLandlordPayments(lp.data??[])
    setComplianceRecords(comp.data??[])
    setBankAccounts(bk.data??[]); setTransactions(tx.data??[])
  }

  function openExpenseEdit(e: any) {
    const f: any = {}
    for (const k of Object.keys(expForm)) f[k] = e[k] ?? (typeof (expForm as any)[k] === 'boolean' ? false : '')
    f.amount = e.amount != null ? String(e.amount) : ''
    setExpForm(f); setExpEditId(e.id); setShowAddExpense(true)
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
    setExpForm({description:'',vendor:'',category:'Overhead',amount:'',date:'',status:'Unpaid',is_recurring:false,notes:''})
    setExpEditId(null)
    setShowAddExpense(false)
  }

  async function deleteExpense(id: string) {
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
      ? await supabase.from('pm_bank_accounts').update(bpayload).eq('id', bankEditId)
      : await supabase.from('pm_bank_accounts').insert({ ...bpayload, user_id: accountId })
    if (error) { alert(error.message); return }
    await loadAll()
    setBankForm({name:'',type:'Current',balance:'',currency:'GBP'})
    setBankEditId(null)
    setShowAddBank(false)
  }

  async function deleteBankAccount(id: string) {
    await supabase.from('pm_bank_accounts').delete().eq('id', id)
    await loadAll()
  }

  async function addTransaction() {
    if (!txForm.description || !txForm.amount) return
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const { error } = await supabase.from('pm_transactions').insert({
      account_id: txForm.account || null, description: txForm.description, amount: parseFloat(txForm.amount)||0,
      type: txForm.type, date: txForm.date || null, category: txForm.category, status: 'Unreconciled', user_id: accountId,
    })
    if (error) { alert(error.message); return }
    await loadAll()
    setTxForm({account:'',description:'',amount:'',type:'Income',date:'',category:'Rent',status:'Unreconciled'})
    setShowAddTx(false)
  }

  async function deleteTransaction(id: string) {
    await supabase.from('pm_transactions').delete().eq('id', id)
    await loadAll()
  }

  async function setTransactionStatus(id: string, status: string) {
    await supabase.from('pm_transactions').update({ status }).eq('id', id)
    setTransactions(transactions.map((x:any)=>x.id===id?{...x,status}:x))
  }

  async function toggleExpensePaid(id: string, status: string) {
    await supabase.from('office_expenses').update({ status }).eq('id', id)
    setExpenses(expenses.map((x:any)=>x.id===id?{...x,status}:x))
  }

  async function sendLandlordMessage() {
    if((!newMsg.trim()&&msgAttachments.length===0)||!msgLandlord?.id)return
    setSendingMsg(true)
    const text=newMsg.trim()
    const attachmentJson=msgAttachments.length?JSON.stringify(msgAttachments):''
    setNewMsg('');setMsgAttachments([])
    const {data:{session}}=await supabase.auth.getSession()
    const res=await fetch('/api/admin/send-landlord-message',{
      method:'POST',
      headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},
      body:JSON.stringify({landlord_id:msgLandlord.id,message:text,attachment_url:attachmentJson})
    })
    const result=await res.json()
    setSendingMsg(false)
    if(!res.ok){alert(result.error||'Could not send message');return}
    setMessages(prev=>[...prev,{landlord_id:msgLandlord.id,sender:'staff',message:text,attachment_url:attachmentJson,created_at:new Date().toISOString()}])
  }

  async function duplicateToNextMonth(e: any) {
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

  async function purchaseBlock() {
    setUpgrading(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const res = await fetch('/api/add-property-block', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token ?? ''}` },
      body: JSON.stringify({ user_id: accountId, module: 'pm' }),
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

  async function save(table: string, data: any, skipLimit = false) {
    if (!skipLimit && (table === 'pm_properties' || table === 'properties') && !editId && !isBundle && allowance.used >= propertyLimit) {
      setPendingSave({ table, data }); setModal(null); setShowUpgrade(true); return
    }
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    if (editId) {
      // Records opened for editing carry joined rows (pm_properties, pm_units ...) and read-only columns: send only real fields.
      const patch: Record<string, any> = {}
      for (const [k, v] of Object.entries(data ?? {})) {
        if (['id', 'user_id', 'created_at', 'kind'].includes(k) || k.startsWith('_')) continue
        if (v && typeof v === 'object' && !Array.isArray(v) && (/^(pm_|estate_|str_)/.test(k) || k === 'properties')) continue
        patch[k] = v
      }
      const { error } = await supabase.from(table).update(patch).eq('id', editId)
      if (error) { alert(error.message); setSaving(false); return }
    } else {
      const { error } = await supabase.from(table).insert([{ ...data, user_id: accountId }])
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
      pm_maintenance: { type: 'maintenance', title: `New maintenance ticket: ${data.title || 'Untitled'}` },
      pm_cleaning_tasks: { type: 'cleaning', title: `New cleaning task scheduled` },
    }
    const cfg = configs[table]
    if (!cfg) return
    supabase.auth.getSession().then(({ data: { session } }) => fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({
      user_id: userId, module: 'pm', type: cfg.type, title: cfg.title, property_name: propertyName, property_id: data.property_id, link: '/pm',
    }) }).catch(()=>{}))
  }

  async function saveFxRate() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const { error } = await supabase.from('pm_fx_rates').upsert(
      { user_id: accountId, currency: form.currency, rate_to_gbp: Number(form.rate_to_gbp), updated_at: new Date().toISOString() },
      { onConflict: 'user_id,currency' }
    )
    setSaving(false)
    if (error) { alert(error.message); return }
    setModal(null); setForm({}); setEditId(null)
    await loadAll()
  }

  // Integrations and channel sync handlers (ported unchanged from the Vacation Rentals page).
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

  function selectTemplate(key: string) {
    setActiveTemplateKey(key)
    const saved = commTemplates.find((t:any) => t.template_key === key)
    setTemplateSubjectDraft(saved?.subject ?? STR_GUEST_TEMPLATES[key].subject)
    setTemplateDraft(saved?.body ?? STR_GUEST_TEMPLATES[key].body)
  }

  // Keep the editor in sync once the saved templates arrive.
  useEffect(() => { selectTemplate(activeTemplateKey) }, [commTemplates])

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
      alert('Could not copy. Select the text and copy it manually.')
    }
  }

  // Short-stay cleaning and maintenance tables have no user_id column, so insert without it.
  async function saveShortRecord(table: string, payload: any) {
    setSaving(true)
    const { error } = editId
      ? await supabase.from(table).update(payload).eq('id', editId)
      : await supabase.from(table).insert([payload])
    if (error) { alert(error.message); setSaving(false); return }
    setSaving(false); setModal(null); setForm({})
    await loadAll()
  }

  async function saveBooking() {
    setSaving(true)
    const payload = {
      guest_name: form.guest_name,
      guest_email: form.guest_email || null,
      property_id: form.property_id || null,
      check_in: form.check_in || null,
      check_out: form.check_out || null,
      total_amount: form.total_amount===''||form.total_amount==null||isNaN(Number(form.total_amount)) ? null : Number(form.total_amount),
      status: form.status || 'confirmed',
    }
    const { error } = editId
      ? await supabase.from('bookings').update(payload).eq('id', editId)
      : await supabase.from('bookings').insert([payload])
    if (error) { alert(error.message); setSaving(false); return }
    setSaving(false); setModal(null); setForm({}); setEditId(null)
    await loadAll()
  }

  function openEdit(modalName: string, record: any) {
    setForm(record)
    setEditId(record.id)
    setModal(modalName)
  }

  async function assignPropertiesToLandlord(landlordId: string, selectedPropertyIds: string[]) {
    setSaving(true)
    const toAssign = properties.filter(p => selectedPropertyIds.includes(p.id) && p.owner_id !== landlordId)
    const toUnassign = properties.filter(p => p.owner_id === landlordId && !selectedPropertyIds.includes(p.id))
    await Promise.all([
      ...toAssign.map(p => supabase.from('pm_properties').update({ owner_id: landlordId }).eq('id', p.id)),
      ...toUnassign.map(p => supabase.from('pm_properties').update({ owner_id: null }).eq('id', p.id)),
    ])
    await loadAll()
    setSaving(false)
  }

  async function propEndCall(body: any) {
    const { data:{ session } } = await supabase.auth.getSession()
    const res = await fetch('/api/property-end',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},body:JSON.stringify(body)})
    return { ok: res.ok, data: await res.json().catch(()=>({})) }
  }
  async function endProperty() {
    if(!endFor) return
    setEndBusy(true)
    const r = await propEndCall({ table:endFor.table, id:endFor.id, action:'end', ended_at:endDate, reason:endReason, note:endNote })
    setEndBusy(false)
    if(!r.ok){ alert(r.data?.error??'Could not update the property.'); return }
    const src:any[] = endFor.table==='pm_properties' ? properties : strProperties
    const row = src.find((x:any)=>x.id===endFor.id)
    if(endFor.table==='pm_properties') setProperties((prev:any[])=>prev.filter(x=>x.id!==endFor.id)); else setStrProperties((prev:any[])=>prev.filter(x=>x.id!==endFor.id))
    if(row) setFormerProps(prev=>[{...row,_t:endFor.table,ended_at:endDate,ended_reason:endReason,ended_note:endNote||null},...prev])
    setEndFor(null); setEndNote(''); setEndReason('Owner took it back')
  }
  async function restoreProperty(row:any) {
    const r = await propEndCall({ table:row._t, id:row.id, action:'restore' })
    if(!r.ok){ alert(r.data?.error??'Could not restore the property.'); return }
    setFormerProps(prev=>prev.filter(x=>!(x.id===row.id&&x._t===row._t)))
    const { _t, ended_at, ended_reason, ended_note, ...rest } = row
    const back = { ...rest, ended_at:null, ended_reason:null, ended_note:null }
    if(_t==='pm_properties') setProperties((prev:any[])=>[back,...prev]); else setStrProperties((prev:any[])=>[back,...prev])
  }
  async function del(table: string, id: string, setter: any) {
    if (!confirm('Delete?')) return
    await supabase.from(table).delete().eq('id', id)
    setter((prev: any[]) => prev.filter(x => x.id !== id))
  }

  function useAiReads() {
    const by: Record<string, any> = {}; aiReads.forEach(r => { by[r.category] = r.extracted || {} })
    const id = by.tenant_id, rtr = by.right_to_rent, inc = by.income, bank = by.bank_statement
    setRtrForm(f => ({ ...f,
      full_name: id?.full_name || rtr?.full_name || f.full_name, date_of_birth: id?.date_of_birth || rtr?.date_of_birth || f.date_of_birth,
      current_address: id?.address || f.current_address,
      document_type: rtr?.document_type || id?.document_type || f.document_type,
      ...(rtr?.share_code ? { check_type: 'Online', share_code: rtr.share_code } : {}),
      ...(rtr?.status ? { status: rtr.status } : {}), ...(rtr?.status === 'Time-limited' && rtr?.expiry ? { recheck_date: rtr.expiry } : {}),
    }))
    const income = bank?.monthly_income ?? inc?.monthly_income
    setBankCheckForm(f => ({ ...f,
      statement_start: bank?.statement_start || f.statement_start, statement_end: bank?.statement_end || f.statement_end,
      declared_income: income != null ? String(income) : f.declared_income,
      income_regular: bank?.income_regular === true ? true : f.income_regular,
      no_overdraft: bank?.overdraft_seen === false ? true : f.no_overdraft,
      no_bounced_payments: bank?.bounced_payments_seen === false ? true : f.no_bounced_payments,
      no_gambling_flags: bank?.gambling_seen === false ? true : f.no_gambling_flags,
    }))
    aiReads.forEach(r => ownerFetch('/api/tenant-check-reads', { method: 'POST', body: JSON.stringify({ id: r.id, status: 'used' }) }))
    setAiReads(prev => prev.map(r => ({ ...r, status: 'used' })))
  }

  function openEditChecks(leaseId: string) {
    setAiReads([])
    const tid = leases.find((l:any)=>l.id===leaseId)?.tenant_id
    if (tid) ownerFetch('/api/tenant-check-reads?tenant_id='+tid).then(r=>{ if (r.ok) setAiReads(r.data.reads ?? []) })
    const existingRtr = rtrChecks.find((r:any)=>r.lease_id===leaseId)
    const existingBank = bankChecks.find((b:any)=>b.lease_id===leaseId)
    const lease = leases.find((l:any)=>l.id===leaseId)
    setRtrForm(existingRtr ? {
      full_name:existingRtr.full_name??'', date_of_birth:existingRtr.date_of_birth??'', current_address:existingRtr.current_address??'',
      check_type:existingRtr.check_type??'Online', document_type:existingRtr.document_type??'', share_code:existingRtr.share_code??'',
      ni_number:existingRtr.ni_number??'', status:existingRtr.status??'Unlimited', check_date:existingRtr.check_date??'',
      checked_by:existingRtr.checked_by??'', recheck_date:existingRtr.recheck_date??'', document_url:existingRtr.document_url??'', notes:existingRtr.notes??'',
    } : {full_name:lease?.pm_tenants?.name??'',date_of_birth:'',current_address:'',check_type:'Online',document_type:'',share_code:'',ni_number:'',status:'Unlimited',check_date:'',checked_by:'',recheck_date:'',document_url:'',notes:''})
    setBankCheckForm(existingBank ? {
      statement_start:existingBank.statement_start??'', statement_end:existingBank.statement_end??'', declared_income:existingBank.declared_income!=null?String(existingBank.declared_income):'',
      income_regular:existingBank.income_regular??false, no_overdraft:existingBank.no_overdraft??false, no_bounced_payments:existingBank.no_bounced_payments??false,
      no_gambling_flags:existingBank.no_gambling_flags??false, status:existingBank.status??'Passed', document_url:existingBank.document_url??'', notes:existingBank.notes??'',
      checked_by:existingBank.checked_by??'', check_date:existingBank.check_date??'',
      ai_assessment:existingBank.ai_assessment??'', ai_assessment_generated_at:existingBank.ai_assessment_generated_at??'',
    } : {statement_start:'',statement_end:'',declared_income:'',income_regular:false,no_overdraft:false,no_bounced_payments:false,no_gambling_flags:false,status:'Passed',document_url:'',notes:'',checked_by:'',check_date:'',ai_assessment:'',ai_assessment_generated_at:''})
    setEditingChecksLeaseId(leaseId)
  }

  async function saveChecks(leaseId: string) {
    setSavingChecks(true)
    const { data: { user } } = await supabase.auth.getUser()
    const accountId = user ? await getAccountId(user) : undefined
    const rtrPayload = {
      ...rtrForm,
      date_of_birth: rtrForm.date_of_birth || null,
      check_date: rtrForm.check_date || null,
      recheck_date: rtrForm.recheck_date || null,
      ni_number: rtrForm.check_type === 'Birth Certificate + NI' ? rtrForm.ni_number || null : null,
      share_code: rtrForm.check_type === 'Online' ? rtrForm.share_code || null : null,
      updated_at: new Date().toISOString(),
    }
    const bankPayload = {
      ...bankCheckForm,
      declared_income: bankCheckForm.declared_income ? parseFloat(bankCheckForm.declared_income) : null,
      statement_start: bankCheckForm.statement_start || null,
      statement_end: bankCheckForm.statement_end || null,
      check_date: bankCheckForm.check_date || null,
      updated_at: new Date().toISOString(),
    }
    const [rtrRes, bankRes] = await Promise.all([
      supabase.from('pm_right_to_rent_checks').upsert({ ...rtrPayload, user_id: accountId, lease_id: leaseId }, { onConflict: 'lease_id' }),
      supabase.from('pm_bank_statement_checks').upsert({ ...bankPayload, user_id: accountId, lease_id: leaseId }, { onConflict: 'lease_id' }),
    ])
    setSavingChecks(false)
    if (rtrRes.error) { alert(rtrRes.error.message); return }
    if (bankRes.error) { alert(bankRes.error.message); return }
    setEditingChecksLeaseId(null)
    await loadAll()
  }

  function rentToIncomeRatio(rent: number, income: number) {
    if (!income) return null
    const pct = Math.round((rent / income) * 100)
    return { pct, withinGuideline: pct <= 40 }
  }

  async function generateAssessment(rent: number) {
    setGeneratingAssessment(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/assess-affordability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token??''}` },
      body: JSON.stringify({
        rent, declared_income: bankCheckForm.declared_income,
        income_regular: bankCheckForm.income_regular, no_overdraft: bankCheckForm.no_overdraft,
        no_bounced_payments: bankCheckForm.no_bounced_payments, no_gambling_flags: bankCheckForm.no_gambling_flags,
        notes: bankCheckForm.notes,
      }),
    })
    const result = await res.json()
    setGeneratingAssessment(false)
    if (!res.ok) { alert(result.error || 'Could not generate assessment'); return }
    setBankCheckForm(prev => ({ ...prev, ai_assessment: result.assessment, ai_assessment_generated_at: result.generated_at }))
  }

  const totalCollected = payments.filter(p=>p.status==='paid').reduce((s,p)=>s+(p.amount??0),0)
  const totalDue = payments.filter(p=>p.status==='pending').reduce((s,p)=>s+(p.amount??0),0)
  const arrears = payments.filter(p=>p.status==='overdue').reduce((s,p)=>s+(p.amount??0),0)
  const occupiedUnits = units.filter(u=>u.status==='occupied').length
  const occupancyRate = units.length ? Math.round((occupiedUnits/units.length)*100) : 0
  const nowDate = new Date()
  const inPeriod = (d: string | null | undefined) => {
    if (!d) return false
    const t = new Date(d.length === 10 ? d + 'T00:00:00' : d)
    if (dashPeriod === 'month') return t.getFullYear()===nowDate.getFullYear() && t.getMonth()===nowDate.getMonth()
    if (dashPeriod === 'last') { const lm = new Date(nowDate.getFullYear(), nowDate.getMonth()-1, 1); return t.getFullYear()===lm.getFullYear() && t.getMonth()===lm.getMonth() }
    if (dashPeriod === 'year') return t.getFullYear()===nowDate.getFullYear()
    return t >= new Date(nowDate.getFullYear(), nowDate.getMonth()-11, 1)
  }
  const periodPaid = payments.filter(p=>p.status==='paid' && inPeriod(p.paid_date)).reduce((s,p)=>s+(p.amount??0),0)
  const periodLate = payments.filter(p=>p.status==='overdue' && inPeriod(p.due_date)).reduce((s,p)=>s+(p.amount??0),0)
  const periodExpenses = expenses.filter(e=>inPeriod(e.date)).reduce((s,e)=>s+(e.amount??0),0)
  const activeLeases = leases.filter(l=>l.status==='active')
  const rentedPropertyIds = new Set(activeLeases.map(l=>l.property_id))
  const annualRent = activeLeases.reduce((s,l)=>s+(l.monthly_rent??0),0)*12
  const weekStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate())
  const weekEnd = new Date(weekStart.getTime() + 7*86400000)
  const cleaningsWeek = cleaning.filter((c:any)=>c.status!=='completed' && c.scheduled_date && new Date(c.scheduled_date+'T00:00:00')>=weekStart && new Date(c.scheduled_date+'T00:00:00')<weekEnd)
  const cleaningsUnassigned = cleaningsWeek.filter((c:any)=>!c.assigned_to).length
  const corporateAccounts = new Set(tenants.map((t:any)=>(t.company??'').trim()).filter(Boolean)).size
  const propertiesNoTour = properties.filter((p:any)=>!p.tour_url).length
  const unitsWithFurniture = new Set(furniture.map((f:any)=>f.unit_id))
  const unitsNoFurniture = units.filter((u:any)=>!unitsWithFurniture.has(u.id)).length
  const exportRows = (() => {
    const inRange = (d: string | null | undefined) => !!d && d.slice(0,10) >= exportFrom && d.slice(0,10) <= exportTo
    const rent = payments.filter(p=>p.status==='paid' && inRange(p.paid_date)).map(p=>({date:p.paid_date.slice(0,10), type:'Rent received', description:p.pm_tenants?.name??'Tenant', property:p.pm_properties?.name??'', amount:Number(p.amount??0)}))
    const exp = expenses.filter(e=>inRange(e.date)).map(e=>({date:String(e.date).slice(0,10), type:'Expense', description:[e.vendor,e.description].filter(Boolean).join(' - ')||'Expense', property:e.property_name??'', amount:-Number(e.amount??0)}))
    const lp = landlordPayments.filter(l=>l.paid_date && inRange(l.paid_date)).map(l=>({date:String(l.paid_date).slice(0,10), type:'Landlord payment', description:l.pm_landlords?.name??'Landlord', property:l.pm_properties?.name??'', amount:-Number(l.amount??0)}))
    return [...rent, ...exp, ...lp].sort((a,b)=>a.date.localeCompare(b.date))
  })()
  function downloadAccountsCsv() {
    const esc = (v: any) => `"${String(v??'').replace(/"/g,'""')}"`
    const lines = [['Date','Type','Description','Property','Amount'].map(esc).join(','), ...exportRows.map(r=>[r.date,r.type,r.description,r.property,r.amount.toFixed(2)].map(esc).join(','))]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `accounts_${exportFrom}_to_${exportTo}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  // Real 6-month occupancy trend for the Dashboard chart, replacing a
  // hardcoded static bar shape. Occupancy for a given month = % of units
  // covered by a lease active during that month (start_date on/before
  // month end, end_date null or on/after month start) -- same
  // "bucket by real records" approach used for STR's equivalent fix.
  const occupancyTrend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - (5 - i))
    const monthStart = new Date(d.getFullYear(), d.getMonth(), 1)
    const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0)
    const activeLeaseUnitIds = new Set(
      leases.filter((l: any) => {
        if (!l.start_date) return false
        const start = new Date(l.start_date)
        const end = l.end_date ? new Date(l.end_date) : null
        return start <= monthEnd && (!end || end >= monthStart)
      }).map((l: any) => l.unit_id)
    )
    const occupancyPct = units.length ? Math.round((activeLeaseUnitIds.size / units.length) * 100) : 0
    return { label: d.toLocaleString('default', { month: 'short' }), occupancyPct }
  })
  const in60 = new Date(Date.now()+60*24*60*60*1000).toISOString().split('T')[0]
  const today = new Date().toISOString().split('T')[0]
  const expiringLeases = leases.filter(l=>l.end_date&&l.end_date<=in60&&l.status==='active')
  const openMaintenance = maintenance.filter(m=>m.status==='open'||m.status==='in_progress')

  if (hasModule===null||loading) return <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:"'Inter',sans-serif",color:'#98A2B3'}}>Loading...</div>

  if (!hasModule) return (
    <div style={{minHeight:'100vh',background:'#F7F8FA',fontFamily:"'Inter',sans-serif",display:'flex',alignItems:'center',justifyContent:'center'}}>
      <div style={{textAlign:'center',maxWidth:400}}>
        <div style={{width:64,height:64,background:'#D1FAE5',borderRadius:16,display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 20px'}}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>
        </div>
        <h2 style={{fontSize:22,fontWeight:700,color:'#323338',marginBottom:8}}>Property Management</h2>
        <p style={{fontSize:14,color:'#667085',lineHeight:1.6,marginBottom:24}}>Your NOVOURQ subscription is not active yet. If you have just subscribed, it can take a minute to switch on.</p>
        <button onClick={()=>window.location.reload()} style={{display:'inline-block',background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'11px 24px',fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Refresh</button>
        <p style={{fontSize:13,color:'#98A2B3',marginTop:16}}>Still blocked? Email <a href={`mailto:${CONTACT_EMAIL}`} style={{color:'#2F6DB5'}}>{CONTACT_EMAIL}</a> and we will sort it.</p>
      </div>
    </div>
  )

  return (
    <div style={{minHeight:'100vh',background:'#F7F8FA',fontFamily:"'Inter',sans-serif",display:'flex'}}>
      {/* Sidebar */}
      <div style={{width:200,background:'#fff',borderRight:'1px solid #E4E7EC',display:'none',flexDirection:'column',flexShrink:0,minHeight:'100vh',overflowY:'auto'}}>
        <div style={{padding:'16px 16px 12px',borderBottom:'1px solid #E4E7EC',display:'flex',alignItems:'center',gap:8,background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)'}}>
          <div style={{width:8,height:8,background:'#2F6DB5',borderRadius:'50%'}}/>
          <span style={{fontSize:14,fontWeight:700,color:'#1D4E89'}}>Property Operations</span>
        </div>
        <div style={{padding:'8px 10px'}}>
          {(()=>{
            const renderNavItem = (t:string) => {
              const locked = !!(allowedTabs && !allowedTabs.includes(t))
              const badge = t==='Maintenance' ? maintenance.filter((m:any)=>m.status==='open').length : t==='Cleaning' ? cleaning.filter((c:any)=>c.status==='pending').length : t==='Compliance' ? [...complianceRecords,...strCompliance].filter((c:any)=>complianceStatus(c.expiry_date)!=='Valid'&&complianceStatus(c.expiry_date)!=='No Expiry').length : 0
              return <button key={t} onClick={()=>{ if(t==='Developments'){ window.location.assign('/dev'); return } if(t==='Vacation Rentals'){ window.location.assign('/str'); return } if(t==='Estate Agency'){ window.location.assign('/estate'); return } if(!locked) setTab(t) }} disabled={locked} title={locked?`Your role only has access to ${allowedTab}`:undefined} style={{display:'flex',alignItems:'center',justifyContent:'space-between',width:'100%',padding:'8px 12px',borderRadius:6,border:tab===t&&!locked?'1px solid #2F6DB5':'1px solid transparent',background:tab===t&&!locked?'#B9D6F2':'transparent',color:locked?'#C1C9D2':tab===t?'#1D4E89':'#344054',fontSize:13,fontWeight:tab===t&&!locked?600:400,cursor:locked?'not-allowed':'pointer',fontFamily:'inherit',textAlign:'left',marginBottom:2}}><span>{t}</span>{badge>0&&!locked&&<span style={{background:t==='Maintenance'?'#EF4444':'#F59E0B',color:'#fff',fontSize:10,fontWeight:700,borderRadius:10,padding:'1px 6px'}}>{badge}</span>}{locked&&<span style={{marginLeft:5}}>🔒</span>}</button>
            }
            return PM_NAV_GROUPS.map(group=>(
              <div key={group.label}>
                <div style={{fontSize:10,fontWeight:700,color:'#98A2B3',textTransform:'uppercase',letterSpacing:'0.06em',padding:'10px 10px 4px',marginTop:8}}>{group.label}</div>
                {group.items?.map(t=>{
                  if(t!=='Property Management') return renderNavItem(t)
                  const locked = !!(allowedTabs && !allowedTabs.includes('Dashboard'))
                  const active = tab==='Dashboard'&&!locked
                  return <button key={t} disabled={locked} onClick={()=>setTab('Dashboard')} style={{display:'flex',alignItems:'center',justifyContent:'space-between',width:'100%',padding:'8px 12px',borderRadius:6,border:active?'1px solid #2F6DB5':'1px solid transparent',background:active?'#B9D6F2':'transparent',color:locked?'#C1C9D2':active?'#1D4E89':'#344054',fontSize:13,fontWeight:active?600:400,cursor:locked?'not-allowed':'pointer',fontFamily:'inherit',textAlign:'left',marginBottom:2}}><span>{t}</span></button>
                })}
                {group.sub?.map(s=>(
                  <div key={s.label}>
                    <div style={{fontSize:11,fontWeight:600,color:'#667085',padding:'8px 12px 3px'}}>{s.label}</div>
                    {s.items.map(renderNavItem)}
                  </div>
                ))}
              </div>
            ))
          })()}
        </div>
      </div>

      {/* Main */}
      <div style={{flex:1,display:'flex',flexDirection:'column'}}>
        <div style={{padding:'10px 24px',background:'#F7F8FA',borderBottom:'1px solid #E4E7EC'}}><a href="/property" style={{fontSize:13,fontWeight:600,color:'#2F6DB5',textDecoration:'none'}}>&larr; Real Estate Intelligence</a></div>
        <ModuleTabStrip module="pm" current={tab}
          groups={[{label:'DASHBOARD',items:['Dashboard']},...(PM_NAV_GROUPS[0].sub||[]).map(s=>({label:s.label,items:s.items})),{label:'SHARED TOOLS',items:Object.keys(PM_SHARED_TOOLS)}]}
          locked={t=>!PM_SHARED_TOOLS[t] && !!(allowedTabs && !allowedTabs.includes(t))}
          badge={t=>t==='Maintenance'?maintenance.filter((m:any)=>m.status==='open').length:t==='Cleaning'?cleaning.filter((c:any)=>c.status==='pending').length:0}
          onSelect={t=>{ if(PM_SHARED_TOOLS[t]){ window.location.assign(PM_SHARED_TOOLS[t]); return } setTab(t) }} />
        <div style={{background:'#fff',borderBottom:'1px solid #E4E7EC',padding:'0 24px',height:56,display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <div style={{display:'flex',alignItems:'center',gap:8}}>
            <span style={{fontSize:13,color:'#667085'}}>Dashboard</span>
            {tab==='Properties'&&<span style={{fontSize:12,color:'#98A2B3',marginLeft:8}}>{isBundle?`${properties.length+strProperties.length} properties`:`${allowance.used} / ${propertyLimit} properties`}{!isBundle&&<span title="3 properties are included. Each extra property is £12 a month."> · 3 included, then £12/mo each</span>}</span>}
            {tab!=='Dashboard'&&<><span style={{color:'#D0D5DD'}}>/</span><span style={{fontSize:13,fontWeight:600,color:'#323338'}}>{tab}</span></>}
          </div>
          <div style={{display:'flex',alignItems:'center',gap:12}}>
            {tab==='Properties'&&(!isBundle&&allowance.used >= propertyLimit
              ? <button onClick={()=>setShowUpgrade(true)} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>Add more properties</button>
              : <button onClick={()=>{setModal('propertyType');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Property</button>)}
            {tab==='Landlords'&&<button onClick={()=>{setModal('landlord');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Landlord</button>}
            {tab==='Tenants'&&<button onClick={()=>{setModal('tenant');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Tenant</button>}
            {tab==='Units'&&<button onClick={()=>{setModal('unit');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Unit</button>}
            {tab==='Buildings'&&<button onClick={()=>{setEditingBuildingId(null);setBuildingForm({name:'',address:'',total_units:'',notes:''});setShowAddBuilding(true)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Building</button>}
            {tab==='Head Leases'&&<button onClick={()=>{setModal('headLease');setForm({sublet_consent:'Pending'});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add head lease</button>}
            {tab==='HMO Rooms'&&<button onClick={()=>{setModal('hmoRoom');setForm({max_occupants:'1'});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add room</button>}
            {tab==='Utilities'&&<button onClick={()=>{setModal('utility');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add bill account</button>}
            {tab==='Exchange Rates'&&<button onClick={()=>{setModal('fxRate');setForm({currency:'JMD'});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Set rate</button>}
            {tab==='Insurance'&&<button onClick={()=>{setModal('insurance');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add policy</button>}
            {tab==='Legal & Disputes'&&<button onClick={()=>{setModal('legalCase');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add matter</button>}
            {tab==='Referrals'&&<button onClick={()=>{setModal('referral');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add referral</button>}
            {tab==='Valuations'&&<button onClick={()=>{setModal('valuation');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add valuation</button>}
            {tab==='Keys'&&<button onClick={()=>{setModal('keySet');setForm({});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add key set</button>}
            {tab==='Reviews'&&<button onClick={()=>{setModal('review');setForm({platform:'Airbnb',responded:false});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Log Review</button>}
            {tab==='Bookings'&&<button onClick={()=>{setModal('booking');setForm({status:'confirmed'});setEditId(null)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ New Booking</button>}
            {tab==='Leases'&&<button onClick={()=>{setModal('lease');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Lease</button>}
            {tab==='Rent'&&<button onClick={()=>{setModal('payment');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Record Payment</button>}
            {tab==='Maintenance'&&<button onClick={()=>{setModal('maintenance');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ New Ticket</button>}
            {tab==='Cleaning'&&<button onClick={()=>{setModal('cleaning');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Schedule Cleaning</button>}
            {tab==='Furniture'&&<button onClick={()=>{setModal('furniture');setForm({quantity:1,condition:'Good'})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add furniture</button>}
            {tab==='Vacancies'&&<button onClick={()=>{setModal('vacancy');setForm({type:'Whole property'})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add vacancy</button>}
            {tab==='Viewings'&&<button onClick={()=>{setModal('viewing');setForm({status:'Requested'})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add viewing</button>}
            {tab==='Loans & Mortgages'&&<button onClick={()=>{setModal('mortgage');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add loan</button>}
            {tab==='Inventories'&&<button onClick={()=>{setModal('inventory');setForm({type:'Check-in',status:'Draft'})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add inventory</button>}
            {tab==='Inspections'&&<button onClick={()=>{setModal('inspection');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Schedule</button>}
            {tab==='Compliance'&&<button onClick={()=>{setComplianceEditId(null);setComplianceForm({scope:complianceScope,property_id:'',type:complianceTypeList(complianceKind,complianceScope)[0],reference:'',issued_date:'',expiry_date:'',notes:''});setShowAddCompliance(true)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Record</button>}
            {tab==='Documents'&&<button onClick={()=>{setModal('document');setForm({})}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Document</button>}
            {tab==='Expenses'&&<button onClick={()=>setShowAddExpense(true)} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Expense</button>}
            {tab==='Banking'&&<button onClick={()=>setShowAddBank(true)} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Bank Account</button>}
          </div>
        </div>

        <TabBanner module="pm" name={tab} />

        <div style={{flex:1,padding:24,overflowY:'auto'}}>

        {TAB_INTROS[tab]&&(
          <div style={{background:'#EAF3FC',border:'1px solid #C9DEF3',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13,color:'#1D4E89',lineHeight:1.6}}>
            <strong>What this is for:</strong> {TAB_INTROS[tab]}
          </div>
        )}

        {tab==='Dashboard'&&(
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:16}}>
              {[
                {label:'Total Properties',value:properties.length,sub:`${units.length} units total`},
                {label:'Occupied Units',value:occupiedUnits,sub:`${occupancyRate}% occupancy`,green:true},
                {label:'Rent Collected',value:`${cur()}${periodPaid.toLocaleString()}`,sub:({month:'This month',last:'Last month',year:'This year','12':'Last 12 months'} as any)[dashPeriod],green:true},
                {label:'Arrears',value:`${cur()}${arrears.toLocaleString()}`,sub:`${payments.filter(p=>p.status==='overdue').length} overdue`,red:true},
              ].map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:c.green?'#10B981':c.red?'#EF4444':'#323338',letterSpacing:'-0.02em'}}>{c.value}</div>
                  <div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>{c.sub}</div>
                </div>
              ))}
            </div>
            {(() => {
              const liveB = bookings.filter((b:any)=>b.status!=='cancelled')
              const nowD = new Date()
              const monthKey = `${nowD.getFullYear()}-${String(nowD.getMonth()+1).padStart(2,'0')}`
              const monthB = liveB.filter((b:any)=>b.check_in?.startsWith(monthKey))
              const monthRevenue = monthB.reduce((s:number,b:any)=>s+(Number(b.total_amount)||0),0)
              const monthNights = monthB.reduce((s:number,b:any)=>{ if(!b.check_in||!b.check_out) return s; return s+Math.max(0,(new Date(b.check_out).getTime()-new Date(b.check_in).getTime())/86400000) },0)
              const daysThisMonth = new Date(nowD.getFullYear(), nowD.getMonth()+1, 0).getDate()
              const monthOcc = Math.min(100, Math.round((monthNights/(Math.max(1,strProperties.length)*daysThisMonth))*100))
              const nextIn = liveB.filter((b:any)=>b.check_in>=today).sort((a:any,b:any)=>a.check_in.localeCompare(b.check_in))[0]
              const cleanPending = strCleaning.filter((c:any)=>c.status==='pending').length
              const maintOpen = strMaintenance.filter((m:any)=>m.status==='open').length
              const shortCard = {background:'#FBFDFF',border:'1px solid #E4E7EC',borderLeft:'4px solid #2F6DB5',borderRadius:12,padding:'20px 24px'} as const
              const shortLabel = {fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6} as const
              return (
              <div style={{marginBottom:16}}>
                <div style={{fontSize:12,fontWeight:700,color:'#2F6DB5',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:8}}>Short Stays</div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
                  <div style={shortCard}><div style={shortLabel}>Short stay properties</div><div style={{fontSize:26,fontWeight:800,color:'#2F6DB5',letterSpacing:'-0.02em'}}>{strProperties.length}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>Total active</div></div>
                  <div style={shortCard}><div style={shortLabel}>Revenue this month</div><div style={{fontSize:26,fontWeight:800,color:'#1D4E89',letterSpacing:'-0.02em'}}>{cur()}{monthRevenue.toLocaleString()}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>Occupancy {monthOcc}%</div></div>
                  <div style={shortCard}><div style={shortLabel}>Next check-in</div><div style={{fontSize:20,fontWeight:800,color:'#323338',letterSpacing:'-0.02em'}}>{nextIn?.check_in??'None'}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>{nextIn?.properties?.name??'No upcoming check-ins'}</div></div>
                  <div style={shortCard}><div style={shortLabel}>Cleans and maintenance</div><div style={{fontSize:26,fontWeight:800,color:'#F59E0B',letterSpacing:'-0.02em'}}>{cleanPending} / {maintOpen}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>Pending cleans / open tickets</div></div>
                </div>
              </div>
              )
            })()}
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:16}}>
              {[
                {label:'Cleanings This Week',value:`${cleaningsWeek.length}`,sub:`${cleaningsUnassigned} not assigned`},
                {label:'Rented Properties',value:`${rentedPropertyIds.size} / ${properties.length}`,sub:`${Math.max(properties.length-rentedPropertyIds.size,0)} available`},
                {label:'Tenancies',value:`${activeLeases.length} / ${leases.length}`,sub:`${leases.length-activeLeases.length} not active`},
                {label:'Annual Rent',value:`${cur()}${annualRent.toLocaleString()}`,sub:`${cur()}${Math.round(annualRent/12).toLocaleString()} / month`},
              ].map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:'#1D4E89',letterSpacing:'-0.02em'}}>{c.value}</div>
                  <div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>{c.sub}</div>
                </div>
              ))}
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:16}}>
              {[
                {label:'Corporate Accounts',value:`${corporateAccounts}`,sub:'companies on tenant records'},
                {label:'Listings Without a Tour',value:`${propertiesNoTour}`,sub:`of ${properties.length} properties`},
                {label:'Units Without a Furniture List',value:`${unitsNoFurniture}`,sub:`of ${units.length} units`},
              ].map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:'#1D4E89',letterSpacing:'-0.02em'}}>{c.value}</div>
                  <div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>{c.sub}</div>
                </div>
              ))}
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:24}}>
              {[
                {label:'Monthly Rent Due',value:`${cur()}${totalDue.toLocaleString()}`,dark:true},
                {label:'Expiring Leases',value:expiringLeases.length,sub:'Next 60 days',amber:true},
                {label:'Open Maintenance',value:openMaintenance.length,sub:`${maintenance.filter(m=>m.priority==='urgent').length} urgent`},
                {label:'Inspections Scheduled',value:inspections.filter(i=>i.status==='scheduled').length},
              ].map((c:any)=>(
                <div key={c.label} style={{background:c.dark?'linear-gradient(135deg,#EAF3FC,#C9DEF3)':'#fff',border:'1px solid '+(c.dark?'#C9DEF3':'#E4E7EC'),borderRadius:12,padding:'20px 24px'}}>
                  <div style={{fontSize:11,fontWeight:600,color:c.dark ? '#1D4E89':'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:c.amber?'#F59E0B':c.dark ? '#1D4E89':'#323338',letterSpacing:'-0.02em'}}>{c.value}</div>
                  <div style={{fontSize:12,color:c.dark ? '#1D4E89':'#98A2B3',marginTop:4}}>{c.sub}</div>
                </div>
              ))}
            </div>
            <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:16,marginBottom:16}}>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:16}}>Revenues and Expenses</div>
                <div style={{display:'flex',gap:8,marginBottom:12,borderBottom:'1px solid #E4E7EC',paddingBottom:12}}>
                  {[{k:'month',l:'Current month'},{k:'last',l:'Last month'},{k:'year',l:'Current year'},{k:'12',l:'12 months'}].map(t=>(
                    <button key={t.k} onClick={()=>setDashPeriod(t.k as any)} style={{padding:'4px 10px',borderRadius:4,border:'none',background:dashPeriod===t.k?'#B9D6F2':'transparent',color:dashPeriod===t.k?'#1D4E89':'#667085',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{t.l}</button>
                  ))}
                </div>
                {[
                  {label:'Rent paid',value:periodPaid,color:'#323338'},
                  {label:'Late rent',value:periodLate,color:periodLate>0?'#EF4444':'#323338'},
                  {label:'Expenses',value:periodExpenses,color:'#323338'},
                  {label:'Net profit',value:periodPaid-periodExpenses,color:periodPaid-periodExpenses>=0?'#10B981':'#EF4444'},
                ].map(r=>(
                  <div key={r.label} style={{display:'flex',justifyContent:'space-between',padding:'10px 0',borderBottom:'1px solid #F2F4F7',fontSize:14}}><span style={{color:'#667085'}}>{r.label}</span><span style={{fontWeight:700,color:r.color}}>{cur()}{r.value.toLocaleString()}</span></div>
                ))}
                <div style={{fontSize:11,color:'#98A2B3',marginTop:10}}>Rent paid counts payments with a paid date in the period. Late rent counts overdue payments with a due date in the period.</div>
              </div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:12}}>Real estate news</div>
                {pmNews.length===0?<div style={{fontSize:13,color:'#98A2B3'}}>No news right now</div>:pmNews.slice(0,5).map((n:any,idx:number)=>(
                  <div key={idx} style={{padding:'10px 0',borderBottom:'1px solid #F2F4F7'}}>
                    <div style={{fontSize:10,fontWeight:700,color:'#1D4E89',textTransform:'uppercase',letterSpacing:'0.05em'}}>{n.tag}</div>
                    <div style={{fontSize:13,fontWeight:600,color:'#323338',marginTop:2}}>{n.link?<a href={n.link} target="_blank" rel="noreferrer" style={{color:'inherit',textDecoration:'none'}}>{n.title}</a>:n.title}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>Rent Collection Trends</div>
                <div style={{display:'flex',gap:16,fontSize:11,color:'#667085',marginBottom:12}}>
                  <span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:12,height:2,background:'#10B981',display:'inline-block',borderRadius:2}}></span>Collected</span>
                  <span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:12,height:2,background:'#E4E7EC',display:'inline-block',borderRadius:2}}></span>Due</span>
                </div>
                <svg viewBox="0 0 300 80" style={{width:'100%'}}>
                  {(() => {
                    const year = new Date().getFullYear()
                    let cumRent = 0, cumExpense = 0
                    const monthly = Array.from({length:7},(_,i)=>{
                      const monthKey = `${year}-${String(i+1).padStart(2,'0')}`
                      cumRent += payments.filter((p:any)=>p.status==='paid' && p.due_date?.startsWith(monthKey)).reduce((s:number,p:any)=>s+(parseFloat(p.amount)||0),0)
                      cumExpense += expenses.filter((e:any)=>e.date?.startsWith(monthKey)).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
                      return { cumRent, cumExpense }
                    })
                    const maxVal = Math.max(1, ...monthly.map(m=>m.cumRent), ...monthly.map(m=>m.cumExpense))
                    const toY = (v:number) => 78 - (v/maxVal)*68
                    const rentPts = monthly.map((m,i)=>`${10+i*47},${toY(m.cumRent).toFixed(1)}`).join(' ')
                    const expPts = monthly.map((m,i)=>`${10+i*47},${toY(m.cumExpense).toFixed(1)}`).join(' ')
                    return (<>
                      <polyline points={rentPts} fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                      <polyline points={expPts} fill="none" stroke="#E4E7EC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 3"/>
                    </>)
                  })()}
                  {['Jan','Feb','Mar','Apr','May','Jun'].map((m,i)=>(<text key={m} x={10+(i*56)} y={78} fontSize="8" fill="#98A2B3">{m}</text>))}
                </svg>
              </div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>Occupancy Trends</div>
                <div style={{display:'flex',gap:16,fontSize:11,color:'#667085',marginBottom:12}}>
                  <span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:10,height:10,background:'#89CFF0',display:'inline-block',borderRadius:2}}></span>Previous</span>
                  <span style={{display:'flex',alignItems:'center',gap:4}}><span style={{width:10,height:10,background:'#2F6DB5',display:'inline-block',borderRadius:2}}></span>Current</span>
                </div>
                <svg viewBox="0 0 300 80" style={{width:'100%'}}>
                  {occupancyTrend.map((m,i)=>{
                    const x = 10+(i*47)
                    const h = Math.max(2,(m.occupancyPct/100)*60)
                    return <rect key={m.label+i} x={x} y={75-h} width={30} height={h} rx="3" fill={i===occupancyTrend.length-1?'#2F6DB5':'#89CFF0'}/>
                  })}
                  {occupancyTrend.map((m,i)=>(<text key={m.label+i} x={15+(i*47)} y={79} fontSize="8" fill="#98A2B3">{m.label}</text>))}
                </svg>
              </div>
            </div>
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:14}}>Upcoming Lease Expiries</div>
                {expiringLeases.length===0?<div style={{color:'#98A2B3',fontSize:13}}>No expiring leases in next 60 days</div>:
                expiringLeases.slice(0,5).map(l=>{
                  const days=Math.round((new Date(l.end_date).getTime()-Date.now())/86400000)
                  return(
                    <div key={l.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:'1px solid #F2F4F7'}}>
                      <div>
                        <div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{l.pm_tenants?.name??'—'}</div>
                        <div style={{fontSize:11,color:'#667085'}}>{l.pm_properties?.name} {l.pm_units?.unit_number?`— ${l.pm_units.unit_number}`:''}</div>
                      </div>
                      <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:days<=14?'#FEE2E2':'#FEF3C7',color:days<=14?'#DC2626':'#D97706'}}>{days}d</span>
                    </div>
                  )
                })}
              </div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:14}}>Rent Arrears</div>
                {payments.filter(p=>p.status==='overdue').length===0?<div style={{color:'#98A2B3',fontSize:13}}>No outstanding arrears</div>:
                payments.filter(p=>p.status==='overdue').slice(0,5).map(p=>(
                  <div key={p.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:'1px solid #F2F4F7'}}>
                    <div>
                      <div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{p.pm_tenants?.name??'—'}</div>
                      <div style={{fontSize:11,color:'#667085'}}>{p.pm_properties?.name}</div>
                    </div>
                    <span style={{fontSize:13,fontWeight:700,color:'#EF4444'}}>{cur()}{(p.amount??0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginTop:16}}>
              <WeatherWidget />
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:14}}>Quick Stats</div>
                <div style={{display:'flex',flexDirection:'column',gap:10}}>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:13}}><span style={{color:'#667085'}}>Total Properties</span><span style={{fontWeight:600,color:'#323338'}}>{properties.length}</span></div>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:13}}><span style={{color:'#667085'}}>Total Tenants</span><span style={{fontWeight:600,color:'#323338'}}>{tenants.length}</span></div>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:13}}><span style={{color:'#667085'}}>Active Leases</span><span style={{fontWeight:600,color:'#10B981'}}>{leases.filter((l:any)=>l.status==='active').length}</span></div>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:13}}><span style={{color:'#667085'}}>Open Maintenance</span><span style={{fontWeight:600,color:'#F59E0B'}}>{maintenance.filter((m:any)=>m.status==='open').length}</span></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab==='Properties'&&(() => {
          const longRows = (propFilter==='All'||propFilter==='Long let') ? properties : ['Managed','Master-leased','Third-party'].includes(propFilter) ? properties.filter((p:any)=>(p.management_type||'Managed')===propFilter) : []
          const shortRows = (propFilter==='All'||propFilter==='Short stay') ? strProperties : []
          const cols = '56px 1.3fr 1.3fr 100px 1.2fr 80px 260px'
          const typeBadge = (kind:'long'|'short') => kind==='long'
            ? {label:'Long let', bg:'#EAF3FC', fg:'#1D4E89'}
            : {label:'Short stay', bg:'#ECFDF3', fg:'#067647'}
          return (
          <div>
            <div style={{display:'flex',gap:8,marginBottom:12}}>
              {['All','Long let','Short stay','Managed','Master-leased','Third-party','Former'].map(f=>(
                <button key={f} onClick={()=>setPropFilter(f)} style={{padding:'6px 14px',borderRadius:14,border:propFilter===f?'1px solid #2F6DB5':'1px solid #D0D5DD',background:propFilter===f?'#EAF3FC':'#fff',color:propFilter===f?'#1D4E89':'#344054',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{f}</button>
              ))}
            </div>
            {propFilter==='Former'?(
              formerProps.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No former properties. When a property is no longer managed, mark it from the All list and it moves here with its full history.</div>:
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                <div style={{display:'grid',gridTemplateColumns:'1.3fr 1.3fr 100px 120px 1.2fr 110px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                  <span>Name</span><span>Address</span><span>Type</span><span>No longer ours</span><span>Reason</span><span></span>
                </div>
                {formerProps.map((p:any)=>(
                  <div key={p._t+p.id} style={{display:'grid',gridTemplateColumns:'1.3fr 1.3fr 100px 120px 1.2fr 110px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                    <span style={{fontWeight:500,color:'#323338'}}>{p.name}</span>
                    <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{[p.address,p.city,p.country].filter(Boolean).join(', ')||'—'}</span>
                    <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:p._t==='pm_properties'?'#EAF3FC':'#ECFDF3',color:p._t==='pm_properties'?'#1D4E89':'#067647',justifySelf:'start'}}>{p._t==='pm_properties'?'Long let':'Short stay'}</span>
                    <span>{p.ended_at?new Date(p.ended_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—'}</span>
                    <span title={p.ended_note||''}>{p.ended_reason||'—'}{p.ended_note?<span style={{color:'#98A2B3'}}> · {p.ended_note}</span>:null}</span>
                    <button onClick={()=>restoreProperty(p)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Restore</button>
                  </div>
                ))}
              </div>
            ):longRows.length+shortRows.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No properties yet. Click + Add Property to get started.</div>:
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:cols,padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span></span><span>Name</span><span>Address</span><span>Type</span><span>Detail</span><span>Status</span><span></span>
              </div>
              {longRows.map(p=>{
                const photos = parseAttachments(p.image_urls)
                const badge = typeBadge('long')
                return (
                <div key={'pm-'+p.id} style={{display:'grid',gridTemplateColumns:cols,padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  {photos.length > 0
                    ? <div onClick={()=>setViewingPhotos(photos)} style={{position:'relative',width:40,height:40,cursor:'pointer'}}>
                        <img src={photos[0]} alt="" style={{width:40,height:40,objectFit:'cover',borderRadius:6,display:'block'}}/>
                        {photos.length > 1 && <span style={{position:'absolute',bottom:-2,right:-2,background:'rgba(0,0,0,0.7)',color:'#fff',fontSize:9,fontWeight:600,padding:'1px 4px',borderRadius:4}}>+{photos.length-1}</span>}
                      </div>
                    : <div style={{width:40,height:40,borderRadius:6,background:'#F2F4F7',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16}}>🏠</div>}
                  <span style={{fontWeight:500,color:'#323338'}}>{p.name}<PropertyTasksTag name={p.name} rows={propTasks}/>{p.management_type&&p.management_type!=='Managed'?<span style={{marginLeft:8,fontSize:11,color:'#667085',fontWeight:500}}>{p.management_type}</span>:null}</span>
                  <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{[p.address,p.city,p.country].filter(Boolean).join(', ')||'—'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:badge.bg,color:badge.fg,justifySelf:'start'}}>{badge.label}</span>
                  <span style={{display:'inline-flex',alignItems:'center',gap:10}}><span style={{display:'inline-flex',alignItems:'center',gap:4}}><BedDouble size={13} color="#667085"/>{p.bedrooms||'—'}</span><span style={{display:'inline-flex',alignItems:'center',gap:4}}><Bath size={13} color="#667085"/>{p.bathrooms||'—'}</span><span>{cur()}{(p.monthly_income??0).toLocaleString()}/mo</span></span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:p.status==='active'?'#D1FAE5':'#F3F4F6',color:p.status==='active'?'#059669':'#6B7280',display:'inline-block',width:'fit-content'}}>{p.status}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('property',p)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>setEndFor({table:'pm_properties',id:p.id,name:p.name})} style={{fontSize:12,color:'#B54708',background:'none',border:'1px solid #F5C77E',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>No longer managed</button>
                    <button onClick={()=>del('pm_properties',p.id,setProperties)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>
              )})}
              {shortRows.map((p:any)=>{
                const badge = typeBadge('short')
                const channels = [p.airbnb_ical_url&&'Airbnb iCal', p.vrbo_ical_url&&'VRBO iCal', p.booking_ical_url&&'Booking.com iCal', p.smoobu_apartment_id&&'Smoobu'].filter(Boolean).join(', ')||'No channels linked'
                return (
                <div key={'str-'+p.id} style={{display:'grid',gridTemplateColumns:cols,padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <div style={{width:40,height:40,borderRadius:6,background:'#F2F4F7',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16}}>🏠</div>
                  <span style={{fontWeight:500,color:'#323338'}}>{p.name}<PropertyTasksTag name={p.name} rows={propTasks}/></span>
                  <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{[p.address,p.city,p.country].filter(Boolean).join(', ')||'—'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:badge.bg,color:badge.fg,justifySelf:'start'}}>{badge.label}</span>
                  <span style={{fontSize:12,color:'#667085'}}>{p.nightly_rate?`${cur()}${p.nightly_rate} / night`:'No nightly rate'} · {channels}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:'#F2F4F7',color:'#475467',display:'inline-block',width:'fit-content'}}>—</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('strProperty',{...p,nightly_rate:p.nightly_rate??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>setEndFor({table:'properties',id:p.id,name:p.name})} style={{fontSize:12,color:'#B54708',background:'none',border:'1px solid #F5C77E',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>No longer managed</button>
                    <button onClick={()=>del('properties',p.id,setStrProperties)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>
                )
              })}
            </div>}
          </div>
          )
        })()}

        {tab==='Units'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 90px 90px 80px 70px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
              <span>Unit</span><span>Property</span><span>Building</span><span>Tenant</span><span>Rent/mo</span><span>Lease End</span><span>Status</span><span></span>
            </div>
            {units.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No units yet</div>:
            units.map(u=>(
              <div key={u.id} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 90px 90px 80px 70px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                <span style={{fontWeight:500,color:'#323338'}}>{u.unit_number}<UnitSecurityBadge kind="pm_unit" id={u.id} /></span>
                <span>{u.pm_properties?.name??'—'}</span>
                <span>{u.pm_buildings?.name??'—'}</span>
                <span>{tenants.find(t=>t.unit_id===u.id)?.name??'—'}</span>
                <span>{cur()}{(u.monthly_rent??0).toLocaleString()}</span>
                <span>{u.lease_end??'—'}</span>
                <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:u.status==='occupied'?'#D1FAE5':'#F3F4F6',color:u.status==='occupied'?'#059669':'#6B7280'}}>{u.status}</span>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('unit',{...u,monthly_rent:u.monthly_rent??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_units',u.id,setUnits)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer'}}>Delete</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Buildings'&&(
          <div>
            {showAddBuilding&&(<div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
              <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>{editingBuildingId?'Edit Building':'Add Building'}</h3>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:16}}>
                <div><label style={lbl}>Name *</label><input style={inp} value={buildingForm.name} onChange={e=>setBuildingForm({...buildingForm,name:e.target.value})} placeholder="e.g. Riverside Court"/></div>
                <div><label style={lbl}>Total Units</label><input type="number" style={inp} value={buildingForm.total_units} onChange={e=>setBuildingForm({...buildingForm,total_units:e.target.value})}/></div>
                <div style={{gridColumn:'span 2'}}><label style={lbl}>Address</label><input style={inp} value={buildingForm.address} onChange={e=>setBuildingForm({...buildingForm,address:e.target.value})}/></div>
                <div style={{gridColumn:'span 2'}}><label style={lbl}>Notes</label><input style={inp} value={buildingForm.notes} onChange={e=>setBuildingForm({...buildingForm,notes:e.target.value})}/></div>
              </div>
              <div style={{display:'flex',gap:8}}>
                <button onClick={async()=>{
                  if(!buildingForm.name)return
                  const {data:{user}} = await supabase.auth.getUser()
                  const accountId = user ? await getAccountId(user) : undefined
                  if(editingBuildingId){
                    await supabase.from('pm_buildings').update(buildingForm).eq('id',editingBuildingId)
                  } else {
                    await supabase.from('pm_buildings').insert([{...buildingForm,user_id:accountId}])
                  }
                  setEditingBuildingId(null);setBuildingForm({name:'',address:'',total_units:'',notes:''});setShowAddBuilding(false)
                  await loadAll()
                }} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{editingBuildingId?'Save Changes':'Add Building'}</button>
                <button onClick={()=>{setShowAddBuilding(false);setEditingBuildingId(null)}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
              </div>
            </div>)}
            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              {buildings.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No buildings yet — group units under a physical block to track building-level info.</div>:
              buildings.map((b:any)=>(
                <div key={b.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'flex',alignItems:'center',gap:16}}>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{b.name}</div>
                    <div style={{fontSize:12,color:'#667085',marginTop:2}}>{b.address||'—'}</div>
                  </div>
                  <span style={{fontSize:13,color:'#667085'}}>{units.filter((u:any)=>u.building_id===b.id).length}{b.total_units?` / ${b.total_units}`:''} units</span>
                  <button onClick={()=>{setEditingBuildingId(b.id);setBuildingForm({name:b.name??'',address:b.address??'',total_units:b.total_units!=null?String(b.total_units):'',notes:b.notes??''});setShowAddBuilding(true)}} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                  <button onClick={()=>del('pm_buildings',b.id,setBuildings)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer'}}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {ownerDocsFor&&<LeaseDocuments lease={ownerDocsFor} subject="landlord" onClose={()=>setOwnerDocsFor(null)} onChanged={loadOwnerDocCounts} />}
        {tab==='Landlords'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {landlords.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No landlords yet</div>:
            landlords.map(l=>(
              <div key={l.id}><div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'flex',alignItems:'center',gap:16}}>
                <div style={{width:40,height:40,borderRadius:'50%',background:'#EAF3FC',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:15,color:'#2F6DB5',flexShrink:0}}>{l.name.charAt(0)}</div>
                <div style={{flex:1}}>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{l.name}</div>
                  <div style={{fontSize:12,color:'#667085',marginTop:2}}>{[l.email,l.phone].filter(Boolean).join(' · ')}</div>
                </div>
                <div style={{fontSize:13,color:'#667085'}}>{properties.filter(p=>p.owner_id===l.id).length} properties</div>
                {l.portal_user_id?(
                  <>
                    <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:20,background:'#D1FAE5',color:'#059669'}}>Portal Active</span>
                    <a href={`/pm-owner-portal?landlord_id=${l.id}`} target="_blank" rel="noopener noreferrer" style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer',textDecoration:'none'}}>View Portal</a>
                  </>
                ):(
                  <button onClick={()=>{setPortalLandlord(l);setPortalPassword('')}} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Invite to Portal</button>
                )}
                <button onClick={()=>setOnbLandlordId(onbLandlordId===l.id?null:l.id)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>{onbLandlordId===l.id?'Close':'Onboarding'}</button>
                <button onClick={()=>setOwnerDocsFor(l)} style={{fontSize:12,color:'#fff',background:'#2F6DB5',border:'none',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Documents {ownerDocCounts[l.id]??0}/5</button>
                <button onClick={()=>openEdit('landlord',l)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                <button onClick={()=>del('pm_landlords',l.id,setLandlords)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer'}}>Delete</button>
              </div>
              {onbLandlordId===l.id&&<div style={{marginTop:8}}><LandlordOnboarding landlordId={l.id}/></div>}
              </div>
            ))}
          </div>
        )}

        {tab==='Tenants'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {documents.some((d:any)=>d.tenant_id)&&<div style={{background:'#F2F7FD',border:'1px solid #C9D6E6',borderRadius:10,padding:'10px 14px',fontSize:13,color:'#344054',display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}><span>{documents.filter((d:any)=>d.tenant_id).length} older tenant files are in the open "All files" list. Move them into each tenant's private Documents.</span><button onClick={async()=>{const r=await ownerFetch('/api/migrate-tenant-files',{method:'POST',body:'{}'});if(r.ok){alert(`Moved ${r.data.moved}. ${r.data.failed?r.data.failed+' could not be moved. ':''}${r.data.left?'Press again to move the rest.':''}`);const {data}=await supabase.from('pm_documents').select('*,pm_properties(name)').order('created_at',{ascending:false});setDocuments(data??[]);loadTenantDocCounts()}else alert(r.data?.error||'Could not move files.')}} style={{fontSize:12.5,fontWeight:600,color:'#fff',background:'#2F6DB5',border:'none',borderRadius:6,padding:'6px 12px',cursor:'pointer'}}>Move to private</button></div>}
            {tenants.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No tenants yet</div>:
            tenants.map(t=>(
              <div key={t.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'flex',alignItems:'center',gap:16}}>
                <div style={{width:40,height:40,borderRadius:'50%',background:'#D1FAE5',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:15,color:'#059669',flexShrink:0}}>{t.name.charAt(0)}</div>
                <div style={{flex:1}}>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{t.name}</div>
                  <div style={{fontSize:12,color:'#667085',marginTop:2}}>{[t.email,t.phone].filter(Boolean).join(' · ')}</div>
                  <div style={{fontSize:12,color:'#98A2B3',marginTop:2}}>{t.pm_properties?.name}{t.pm_units?.unit_number?` — Unit ${t.pm_units.unit_number}`:''}</div>
                </div>
                <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:t.status==='active'?'#D1FAE5':'#F3F4F6',color:t.status==='active'?'#059669':'#6B7280'}}>{t.status}</span>
                {t.portal_user_id
                  ? <a href={`/pm-tenant-portal?tenant_id=${t.id}`} target="_blank" rel="noopener noreferrer" style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer',textDecoration:'none'}}>View Portal</a>
                  : <button onClick={()=>{setPortalTenant(t);setTenantPortalPassword('')}} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Invite to Portal</button>}
                <button onClick={()=>setTenantChecklistFor(t)} style={{fontSize:12,color:'#fff',background:'#2F6DB5',border:'none',borderRadius:6,padding:'4px 10px',cursor:'pointer',whiteSpace:'nowrap'}}>Documents {tenantDocCounts[t.id]??0}/5</button>
                <button onClick={()=>setDocsTenant(t)} style={{fontSize:12,color:'#344054',background:'#fff',border:'1px solid #D0D5DD',borderRadius:6,padding:'4px 10px',cursor:'pointer',whiteSpace:'nowrap'}}>All files ({documents.filter((d:any)=>d.tenant_id===t.id).length})</button>
                <button onClick={()=>openEdit('tenant',t)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                <button onClick={()=>del('pm_tenants',t.id,setTenants)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer'}}>Delete</button>
              </div>
            ))}
          </div>
        )}

        {tenantChecklistFor&&<LeaseDocuments lease={tenantChecklistFor} subject="tenant" onClose={()=>setTenantChecklistFor(null)} onChanged={loadTenantDocCounts} />}
        {docsTenant&&<TenantDocuments kind="pm" tenant={docsTenant} onClose={()=>setDocsTenant(null)} onChanged={async()=>{const {data}=await supabase.from('pm_documents').select('*,pm_properties(name)').eq('user_id',docsTenant.user_id).order('created_at',{ascending:false});setDocuments(data??[])}} />}

        {tab==='Reviews'&&(() => {
          const rated = strReviews.filter((r:any)=>r.rating!=null)
          const avg = rated.length ? rated.reduce((s:number,r:any)=>s+Number(r.rating),0)/rated.length : 0
          const needs = strReviews.filter((r:any)=>!r.responded && r.rating!=null && Number(r.rating)<=3)
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
              {[{label:'Average rating',value:avg?`${avg.toFixed(1)} / 5`:'—',color:'#323338'},{label:'Total reviews',value:strReviews.length,color:'#323338'},{label:'Needs response',value:needs.length,color:needs.length?'#DC2626':'#323338'}].map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div><div style={{fontSize:28,fontWeight:800,color:c.color}}>{c.value}</div></div>
              ))}
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 100px 110px 110px 110px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Guest</span><span>Property</span><span>Rating</span><span>Platform</span><span>Date</span><span></span>
              </div>
              {strReviews.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No reviews logged yet</div>:
              strReviews.map((r:any)=>(
                <div key={r.id} style={{borderBottom:'1px solid #F2F4F7'}}>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 100px 110px 110px 110px',padding:'14px 20px',fontSize:13,color:'#344054',alignItems:'center'}}>
                    <span style={{fontWeight:500,color:'#323338'}}>{r.guest_name||'Guest'}</span>
                    <span>{r.properties?.name??'—'}</span>
                    <span>{r.rating!=null?`${r.rating} / 5`:'—'}</span>
                    <span>{r.platform??'—'}</span>
                    <span>{r.review_date??'—'}</span>
                    <div style={{display:'flex',gap:6,alignItems:'center'}}>
                      <button onClick={()=>openEdit('review',{...r,property_id:r.property_id??'',rating:r.rating!=null?String(r.rating):''})} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 8px',cursor:'pointer'}}>Edit</button>
                      <button onClick={()=>del('str_reviews',r.id,setStrReviews)} style={{fontSize:11,color:'#EF4444',background:'none',border:'none',cursor:'pointer'}}>×</button>
                    </div>
                  </div>
                  {(r.review_text||r.response_text||(!r.responded&&r.rating!=null&&Number(r.rating)<=3))&&(
                    <div style={{padding:'0 20px 14px',fontSize:12,color:'#667085'}}>
                      {!r.responded&&r.rating!=null&&Number(r.rating)<=3&&<span style={{fontSize:10,fontWeight:700,padding:'2px 8px',borderRadius:4,background:'#FEE2E2',color:'#DC2626',marginRight:8}}>NEEDS RESPONSE</span>}
                      {r.review_text&&<div style={{marginTop:6,color:'#344054',fontSize:13}}>{r.review_text}</div>}
                      {r.response_text&&<div style={{marginTop:6}}><strong>Your response:</strong> {r.response_text}</div>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {tab==='Analytics'&&(() => {
          const live = bookings.filter((b:any)=>b.status!=='cancelled')
          const totalRevenue = live.reduce((s:number,b:any)=>s+(Number(b.total_amount)||0),0)
          const monthly = Array.from({length:6},(_,i)=>{
            const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-(5-i))
            const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
            const mb = live.filter((b:any)=>b.check_in?.startsWith(key))
            const revenue = mb.reduce((s:number,b:any)=>s+(Number(b.total_amount)||0),0)
            const nights = mb.reduce((s:number,b:any)=>{ if(!b.check_in||!b.check_out) return s; const n=(new Date(b.check_out).getTime()-new Date(b.check_in).getTime())/86400000; return s+Math.max(0,n) },0)
            const daysInMonth = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()
            const available = Math.max(1, strProperties.length) * daysInMonth
            const occupancyPct = Math.min(100, Math.round((nights/available)*100))
            return {key, label: d.toLocaleString('default',{month:'short'}), revenue, nights, occupancyPct}
          })
          const currentOcc = monthly[monthly.length-1]?.occupancyPct ?? 0
          const cancelled = bookings.filter((b:any)=>b.status==='cancelled')
          const cardStyle = {background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'} as const
          const labelStyle = {fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:8} as const
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
              <div style={cardStyle}><div style={labelStyle}>Total revenue</div><div style={{fontSize:24,fontWeight:800,color:'#323338'}}>{cur()}{totalRevenue.toLocaleString()}</div><svg viewBox="0 0 200 50" style={{width:'100%',marginTop:8}}><polyline points={shortPolylinePoints(monthly.map(m=>m.revenue),200,50)} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
              <div style={cardStyle}><div style={labelStyle}>Total bookings</div><div style={{fontSize:24,fontWeight:800,color:'#323338'}}>{live.length}</div><svg viewBox="0 0 200 50" style={{width:'100%',marginTop:8}}><polyline points={shortPolylinePoints(monthly.map(m=>m.nights),200,50)} fill="none" stroke="#2F6DB5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
              <div style={{...cardStyle,border:'1px solid #FEE2E2'}}><div style={labelStyle}>Cancellations</div><div style={{fontSize:24,fontWeight:800,color:'#EF4444'}}>{cancelled.length}</div><svg viewBox="0 0 200 50" style={{width:'100%',marginTop:8}}><polyline points={shortPolylinePoints(monthly.map(m=>cancelled.filter((b:any)=>b.check_in?.startsWith(m.key)).length),200,50)} fill="none" stroke="#FCA5A5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 4"/></svg></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
              <div style={{...cardStyle,padding:24}}>
                <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:16}}>Occupancy</div>
                <svg viewBox="0 0 200 110" style={{width:'100%',maxWidth:240,display:'block',margin:'0 auto'}}>
                  <path d="M 20 80 A 80 80 0 0 1 180 80" fill="none" stroke="#F3F4F6" strokeWidth="16" strokeLinecap="round"/>
                  <path d={shortGaugeArcPath(currentOcc)} fill="none" stroke="#2F6DB5" strokeWidth="16" strokeLinecap="round"/>
                  <text x="18" y="98" fontSize="10" fill="#9CA3AF">0%</text><text x="88" y="18" fontSize="10" fill="#9CA3AF">50%</text><text x="172" y="98" fontSize="10" fill="#9CA3AF">100%</text>
                  <text x="100" y="100" fontSize="18" fontWeight="bold" fill="#2F6DB5" textAnchor="middle">{currentOcc}%</text>
                </svg>
              </div>
              <div style={{...cardStyle,padding:24}}>
                <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:16}}>Revenue and occupancy</div>
                <svg viewBox="0 0 300 120" style={{width:'100%'}}>
                  <polyline points={shortPolylinePoints(monthly.map(m=>m.revenue),300,120,10)} fill="none" stroke="#2F6DB5" strokeWidth="2"/>
                  <polyline points={shortPolylinePoints(monthly.map(m=>m.occupancyPct),300,120,10)} fill="none" stroke="#10B981" strokeWidth="2" strokeDasharray="5 3"/>
                  {monthly.map((m,i)=>(<text key={m.key} x={10+(i*52)} y={118} fontSize="8" fill="#9CA3AF" textAnchor="middle">{m.label}</text>))}
                </svg>
              </div>
            </div>
          </div>
          )
        })()}

        {tab==='Channels'&&(() => {
          const CHANNEL_DEFS = [
            { key:'airbnb_ical_url', name:'Airbnb', initial:'A', color:'#ff5a5f', bg:'#fff1f2' },
            { key:'vrbo_ical_url', name:'VRBO', initial:'V', color:'#1e6ef4', bg:'#EAF3FC' },
            { key:'booking_ical_url', name:'Booking.com', initial:'B', color:'#003580', bg:'#EAF3FC' },
          ]
          const threads = bookings.filter((b:any)=>guestMessages.some((m:any)=>m.booking_id===b.id))
            .map((b:any)=>{
              const msgs = guestMessages.filter((m:any)=>m.booking_id===b.id)
              const last = msgs[0]
              return { booking:b, lastMessage:last?.message, lastAt:last?.created_at, unread: last?.sender==='guest' }
            })
            .sort((a:any,b:any)=>new Date(b.lastAt).getTime()-new Date(a.lastAt).getTime())
          const unreadCount = threads.filter((t:any)=>t.unread).length
          const smoobuConnected = !!integrationsRow?.smoobu_api_key
          const smoobuMapped = strProperties.filter((p:any)=>p.smoobu_apartment_id).length

          return (
          <div>
            <div style={{fontSize:14,fontWeight:700,color:'#323338',marginBottom:12}}>Channel status</div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:16}}>
              {CHANNEL_DEFS.map(ch=>{
                const connectedCount = strProperties.filter((p:any)=>p[ch.key]).length
                return (
                  <div key={ch.key} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 20px',display:'flex',alignItems:'center',gap:14}}>
                    <div style={{width:40,height:40,borderRadius:10,background:ch.bg,color:ch.color,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,fontWeight:700}}>{ch.initial}</div>
                    <div style={{flex:1}}>
                      <div style={{fontSize:13,fontWeight:600,color:'#323338'}}>{ch.name}</div>
                      <div style={{fontSize:12,color:connectedCount>0?'#10B981':'#98A2B3'}}>{connectedCount>0?`${connectedCount} propert${connectedCount===1?'y':'ies'} connected`:'Not connected'}</div>
                    </div>
                  </div>
                )
              })}
              <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 20px',display:'flex',alignItems:'center',gap:14}}>
                <div style={{width:40,height:40,borderRadius:10,background:'#E6F5FC',color:'#0084C7',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,fontWeight:700}}>S</div>
                <div style={{flex:1}}>
                  <div style={{fontSize:13,fontWeight:600,color:'#323338'}}>Smoobu</div>
                  <div style={{fontSize:12,color:smoobuConnected&&smoobuMapped>0?'#10B981':'#98A2B3'}}>{!smoobuConnected?'Not connected (see Integrations)':smoobuMapped>0?`${smoobuMapped} propert${smoobuMapped===1?'y':'ies'} mapped`:'Connected, no properties mapped yet'}</div>
                </div>
              </div>
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:12,marginBottom:8}}>
              {lastSyncResult&&!lastSyncResult.error&&<span style={{fontSize:12,color:'#98A2B3'}}>iCal: {lastSyncResult.synced?.length ?? 0} property/channel pairs checked</span>}
              {lastSyncResult?.error&&<span style={{fontSize:12,color:'#DC2626'}}>iCal sync failed: {lastSyncResult.error}</span>}
              <button onClick={runChannelSync} disabled={syncingChannels} style={{padding:'8px 18px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:syncingChannels?0.6:1}}>{syncingChannels?'Syncing…':'Sync iCal now'}</button>
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:12,marginBottom:24}}>
              {lastSmoobuSyncResult&&!lastSmoobuSyncResult.error&&<span style={{fontSize:12,color:'#98A2B3'}}>Smoobu: {lastSmoobuSyncResult.synced?.reduce((s:number,r:any)=>s+(r.bookings??0),0) ?? 0} bookings, {lastSmoobuSyncResult.synced?.reduce((s:number,r:any)=>s+(r.messages??0),0) ?? 0} messages checked</span>}
              {lastSmoobuSyncResult?.error&&<span style={{fontSize:12,color:'#DC2626'}}>Smoobu sync failed: {lastSmoobuSyncResult.error}</span>}
              <button onClick={runSmoobuSyncNow} disabled={syncingSmoobu} style={{padding:'8px 18px',borderRadius:8,border:'none',background:'#0084C7',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:syncingSmoobu?0.6:1}}>{syncingSmoobu?'Syncing…':'Sync Smoobu now'}</button>
            </div>
            <div style={{fontSize:11,color:'#98A2B3',marginBottom:24,marginTop:-14}}>iCal runs automatically every 2 hours (booking dates only). Smoobu runs every 30 minutes (real bookings and guest messages that relay into their actual Airbnb/Booking.com chat).</div>

            {lastSmoobuSyncResult?.synced?.some((r:any)=>r.debug)&&(
              <div style={{background:'#FFFBEB',border:'1px solid #89CFF0',borderRadius:10,padding:16,marginBottom:24,fontSize:12,color:'#92400E'}}>
                <div style={{fontWeight:700,marginBottom:8}}>Smoobu sync details (temporary, for debugging)</div>
                {lastSmoobuSyncResult.synced.filter((r:any)=>r.debug).map((r:any,i:number)=>(
                  <div key={i} style={{marginBottom:8}}>
                    <div>Property mapped to Smoobu apartment ID(s): <strong>{r.debug.mappedApartmentIds.join(', ')||'(none)'}</strong></div>
                    <div>Total bookings Smoobu returned: <strong>{r.debug.totalBookingsFromSmoobu}</strong> (Smoobu says total_items: {r.debug.totalItemsAccordingToSmoobu})</div>
                    <div>Apartment ID(s) actually seen in those bookings: <strong>{r.debug.apartmentIdsSeenInResponse.join(', ')||'(none, Smoobu returned zero bookings)'}</strong></div>
                    <div>Message threads Smoobu returned: <strong>{r.debug.totalThreadsFromSmoobu}</strong></div>
                    {r.debug.threadsSkippedNoBooking>0&&<div>Threads skipped (no matching booking, even after direct fetch): <strong>{r.debug.threadsSkippedNoBooking}</strong></div>}
                    {r.debug.threadErrors?.length>0&&<div style={{marginTop:6}}>Sample errors:<br/>{r.debug.threadErrors.map((e:string,j:number)=><span key={j}>— {e}<br/></span>)}</div>}
                  </div>
                ))}
              </div>
            )}

            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:2}}>
              <div style={{fontSize:14,fontWeight:700,color:'#323338'}}>Guest messages {unreadCount>0&&<span style={{marginLeft:6,background:'#DC2626',color:'#fff',fontSize:11,fontWeight:700,borderRadius:10,padding:'2px 8px'}}>{unreadCount} unread</span>}</div>
              <select onChange={e=>{ if(!e.target.value)return; const b=bookings.find((bk:any)=>bk.id===e.target.value); if(b)setOpenBookingThread(b); e.target.value='' }} style={{...inp,width:220,fontSize:12,padding:'6px 10px'}} defaultValue="">
                <option value="" disabled>Message a guest…</option>
                {bookings.filter((b:any)=>b.guest_email).map((b:any)=><option key={b.id} value={b.id}>{b.guest_name||'Guest'} — {b.properties?.name}</option>)}
              </select>
            </div>
            <div style={{fontSize:12,color:'#98A2B3',marginBottom:16}}>Real email to and from each guest's own address. Not synced with Airbnb/Booking.com's own in-app messaging, which needs official platform partner access.</div>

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
                          <div style={{fontSize:10,color:'#98A2B3',marginTop:3,textAlign:isOutbound?'right' as const:'left' as const}}>{m.sender==='ai'?'AI receptionist':m.sender==='staff'?'You':openBookingThread.guest_name} · {new Date(m.created_at).toLocaleString()}</div>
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

        {tab==='Integrations'&&(
          <div>
            <p style={{color:'#667085',fontSize:14,marginBottom:8}}>Connect your tools to get the most out of the portal.</p>
            <p style={{color:'#98A2B3',fontSize:13,marginBottom:20}}>Airbnb, VRBO and Booking.com calendar sync, and Smoobu, are set per property. Open a property under Properties and scroll down, since each listing or apartment has its own iCal link or Smoobu ID.</p>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))',gap:16}}>
              {[
                { id:'xero', name:'Xero', desc:'Sync contacts and financial data with your Xero accounting. Connect your organisation to keep bookkeeping in sync automatically.', initial:'X', color:'#13B5EA', bg:'#E8FAFF', oauth:true },
                { id:'pricelabs', name:'PriceLabs', desc:'Dynamic pricing recommendations. Connect your account to see live pricing data for all your properties.', initial:'P', color:'#1a56db', bg:'#EAF3FC', column:'pricelabs_api_key', placeholder:'Enter your PriceLabs API key', docsUrl:'https://pricelabs.co/users/api_keys', docsLabel:'Get your API key →' },
                { id:'stripe', name:'Stripe', desc:'Process payments and subscriptions. Already configured.', initial:'S', color:'#635bff', bg:'#f5f3ff', builtIn:true },
                { id:'smoobu', name:'Smoobu', desc:"Pull real bookings and guest messages from your Smoobu account. Messages relay into the guest's actual Airbnb/Booking.com chat, not just email.", initial:'S', color:'#0084C7', bg:'#E6F5FC', column:'smoobu_api_key', placeholder:'Enter your Smoobu API key', docsUrl:'https://login.smoobu.com/en/settings/api', docsLabel:'Get your API key →' },
                { id:'paypal', name:'PayPal', desc:'Accept PayPal and PayPal.me payments from guests and owners.', initial:'P', color:'#003087', bg:'#EAF3FC', column:'paypal_client_id', placeholder:'Enter your PayPal Client ID', docsUrl:'https://developer.paypal.com/dashboard/', docsLabel:'Get your Client ID →' },
              ].map(int => {
                const isConnected = int.builtIn || (int.oauth ? !!integrationsRow?.xero_access_token : (int.column ? !!integrationsRow?.[int.column] : false))
                return (
                  <div key={int.id} style={{background:'#fff',border:`1px solid ${isConnected?'#22c55e':'#E4E7EC'}`,borderRadius:12,padding:'1.25rem',display:'flex',flexDirection:'column',gap:10}}>
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                      <div style={{display:'flex',alignItems:'center',gap:10}}>
                        <div style={{width:40,height:40,background:int.bg,color:int.color,borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,fontWeight:700}}>{int.initial}</div>
                        <div>
                          <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{int.name}</div>
                          {isConnected && !int.builtIn && <div style={{fontSize:11,color:'#16a34a',fontWeight:500}}>Connected</div>}
                        </div>
                      </div>
                      {isConnected && !int.builtIn && !int.oauth && (
                        <button onClick={()=>disconnectIntegration(int.id, int.column!)} style={{fontSize:11,color:'#ef4444',background:'none',border:'1px solid #fca5a5',borderRadius:6,padding:'3px 10px',cursor:'pointer'}}>Disconnect</button>
                      )}
                      {isConnected && int.oauth && (
                        <button onClick={()=>disconnectXero()} style={{fontSize:11,color:'#ef4444',background:'none',border:'1px solid #fca5a5',borderRadius:6,padding:'3px 10px',cursor:'pointer'}}>Disconnect</button>
                      )}
                    </div>
                    <p style={{fontSize:12,color:'#667085',lineHeight:1.6}}>{int.desc}</p>
                    {int.oauth ? (
                      isConnected ? (
                        <div style={{fontSize:12,color:'#16a34a',fontWeight:500}}>{integrationsRow?.xero_tenant_name ? `Connected to ${integrationsRow.xero_tenant_name}` : 'Connected'}</div>
                      ) : (
                        <a href={`/api/xero/connect?userId=${currentUserId||''}`} style={{padding:'8px 14px',background:int.color,color:'#fff',border:'none',borderRadius:7,fontSize:12,cursor:'pointer',fontWeight:600,textAlign:'center',textDecoration:'none',display:'inline-block'}}>Connect to Xero</a>
                      )
                    ) : int.builtIn ? (
                      <div style={{fontSize:12,color:'#16a34a',fontWeight:500}}>Active on your account</div>
                    ) : isConnected ? (
                      int.id === 'smoobu' ? (
                        <div style={{display:'flex',flexDirection:'column',gap:8}}>
                          <div style={{fontSize:12,color:'#16a34a',fontWeight:500}}>Connected: bookings (dates, guest, price) and guest messages</div>
                          {integrationsRow?.smoobu_webhook_last_at ? (
                            <div style={{fontSize:12,color:'#16a34a'}}>Instant sync on. Last update from Smoobu {new Date(integrationsRow.smoobu_webhook_last_at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</div>
                          ) : freshWebhook ? (
                            <div style={{display:'flex',flexDirection:'column',gap:4}}>
                              <div style={{fontSize:11.5,color:'#676879'}}>Instant sync: waiting for the first update from Smoobu (it arrives with the next booking or message). Until then it syncs every 10 minutes. If nothing arrives, add this in Smoobu under Advanced, API Keys, Webhook URLs:</div>
                              <div style={{display:'flex',gap:6}}>
                                <input readOnly value={`${typeof window !== 'undefined' ? window.location.origin : ''}/api/smoobu-webhook?token=${freshWebhook}`} onFocus={e=>e.currentTarget.select()} style={{flex:1,padding:'6px 8px',borderRadius:4,border:'1px solid #D0D4E4',fontSize:11,fontFamily:'inherit',color:'#323338',background:'#F6F7FB'}}/>
                                <button onClick={()=>navigator.clipboard?.writeText(`${window.location.origin}/api/smoobu-webhook?token=${freshWebhook}`)} style={{padding:'6px 10px',background:'#fff',color:int.color,border:`1px solid ${int.color}`,borderRadius:4,fontSize:11.5,cursor:'pointer',fontWeight:600}}>Copy</button>
                              </div>
                            </div>
                          ) : (
                            <div style={{fontSize:11.5,color:'#676879'}}>Syncs every 10 minutes. The webhook address is not shown again. <button type="button" onClick={async () => { const { data: { session } } = await supabase.auth.getSession(); const r = await fetch('/api/integrations/smoobu-webhook', { method: 'POST', headers: { Authorization: 'Bearer ' + (session?.access_token ?? '') } }); const j = await r.json().catch(() => ({})); if (j.token) setFreshWebhook(j.token) }}>Create a new webhook address</button></div>
                          )}
                          {integrationsRow?.smoobu_api_secret ? (
                            <div style={{fontSize:12,color:'#16a34a'}}>Secure signing on (ready for Smoobu's 31 Oct change)</div>
                          ) : (
                            <div style={{display:'flex',flexDirection:'column',gap:4}}>
                              <div style={{fontSize:11.5,color:'#B76E00'}}>From 31 Oct Smoobu needs an API secret. In Smoobu go to Advanced, API Keys, create a key, and paste the secret shown here (use that new key above too if it differs).</div>
                              <div style={{display:'flex',gap:6}}>
                                <input type="password" autoComplete="off" placeholder="Smoobu API secret" value={integrationInputs['smoobu_secret']||''} onChange={e=>setIntegrationInputs(prev=>({...prev,smoobu_secret:e.target.value}))} style={{flex:1,padding:'7px 10px',borderRadius:4,border:'1px solid #D0D4E4',fontSize:12,fontFamily:'inherit'}}/>
                                <button onClick={()=>connectIntegration('smoobu_secret','smoobu_api_secret')} disabled={!integrationInputs['smoobu_secret']} style={{padding:'7px 12px',background:int.color,color:'#fff',border:'none',borderRadius:4,fontSize:12,cursor:'pointer',fontWeight:600}}>Save</button>
                              </div>
                              {integrationMessages['smoobu_secret'] && <div style={{fontSize:11,color:integrationMessages['smoobu_secret'].type==='success'?'#16a34a':'#ef4444'}}>{integrationMessages['smoobu_secret'].text}</div>}
                            </div>
                          )}
                          <button onClick={async()=>{ setIntegrationMessages(prev=>({...prev,smoobu_sync:{type:'success',text:'Syncing…'}})); const r=await fetch('/api/sync-smoobu').then(x=>x.json()).catch(()=>null); const a=r?.synced?.[0]; setIntegrationMessages(prev=>({...prev,smoobu_sync: !a ? {type:'error',text:'Sync failed. Try again.'} : a.error ? {type:'error',text:a.error} : {type:'success',text:`Synced ${a.bookings} bookings and ${a.messages} messages${a.debug?.threadErrors?.length ? ' (some items had problems)' : ''}.`}})) }} style={{alignSelf:'flex-start',padding:'6px 12px',background:'#fff',color:int.color,border:`1px solid ${int.color}`,borderRadius:4,fontSize:12,cursor:'pointer',fontWeight:600}}>Sync now</button>
                          {integrationMessages['smoobu_sync'] && <div style={{fontSize:11.5,color:integrationMessages['smoobu_sync'].type==='success'?'#16a34a':'#ef4444'}}>{integrationMessages['smoobu_sync'].text}</div>}
                        </div>
                      ) : <div style={{fontSize:12,color:'#16a34a',fontWeight:500}}>Connected</div>
                    ) : (
                      <div style={{display:'flex',flexDirection:'column',gap:6}}>
                        {int.docsUrl && <a href={int.docsUrl} target="_blank" rel="noreferrer" style={{fontSize:11,color:int.color,textDecoration:'none'}}>{int.docsLabel}</a>}
                        <div style={{display:'flex',gap:6}}>
                          <input type="text" placeholder={int.placeholder} value={integrationInputs[int.id]||''} onChange={e=>setIntegrationInputs(prev=>({...prev,[int.id]:e.target.value}))} style={{flex:1,padding:'7px 10px',borderRadius:7,border:'1px solid #e5e7eb',fontSize:12,fontFamily:'inherit'}}/>
                          <button onClick={()=>connectIntegration(int.id, int.column!)} disabled={integrationLoading[int.id]||!integrationInputs[int.id]} style={{padding:'7px 14px',background:int.color,color:'#fff',border:'none',borderRadius:7,fontSize:12,cursor:'pointer',fontWeight:500,opacity:integrationLoading[int.id]?0.7:1}}>{integrationLoading[int.id]?'...':'Connect'}</button>
                        </div>
                        {integrationMessages[int.id] && <div style={{fontSize:11,color:integrationMessages[int.id].type==='success'?'#16a34a':'#ef4444'}}>{integrationMessages[int.id].text}</div>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab==='Guest Comms'&&(
          <div style={{display:'grid',gridTemplateColumns:'260px 1fr',gap:24}}>
            <div>
              <div style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:12}}>Templates</div>
              <div style={{display:'flex',flexDirection:'column',gap:6}}>
                {Object.entries(STR_GUEST_TEMPLATES).map(([key,t])=>(
                  <div key={key} onClick={()=>selectTemplate(key)} style={{padding:'12px 14px',borderRadius:10,border:'1px solid '+(activeTemplateKey===key?'#2F6DB5':'#E4E7EC'),background:activeTemplateKey===key?'#2F6DB5':'#fff',cursor:'pointer',fontSize:13,color:activeTemplateKey===key?'#fff':'#344054',fontWeight:activeTemplateKey===key?600:400}}>{t.label}</div>
                ))}
              </div>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:28}}>
              <div style={{fontSize:16,fontWeight:600,color:'#323338',marginBottom:4}}>{STR_GUEST_TEMPLATES[activeTemplateKey].label}</div>
              <div style={{fontSize:12,color:'#667085',marginBottom:16}}>Short stay guest message. Placeholders such as {'{guest_name}'} are filled in when sent.</div>
              <div style={{marginBottom:16}}>
                <label style={lbl}>Subject</label>
                <input value={templateSubjectDraft} onChange={e=>setTemplateSubjectDraft(e.target.value)} style={inp}/>
              </div>
              <label style={lbl}>Message</label>
              <textarea value={templateDraft} onChange={e=>setTemplateDraft(e.target.value)} style={{width:'100%',minHeight:200,padding:14,borderRadius:10,border:'1px solid #D0D5DD',fontSize:14,fontFamily:'inherit',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}/>
              <div style={{display:'flex',gap:8,marginTop:12}}>
                <button onClick={saveTemplate} disabled={savingTemplate} style={{padding:'10px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:savingTemplate?0.6:1}}>{savingTemplate?'Saving…':'Save template'}</button>
                <button onClick={copyTemplate} style={{padding:'10px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit'}}>Copy to clipboard</button>
              </div>
            </div>
          </div>
        )}

        {leaseDocsFor&&<LeaseDocuments lease={leaseDocsFor} onClose={()=>setLeaseDocsFor(null)} onChanged={loadLeaseDocCounts} />}
        {tab==='Head Leases'&&(() => {
          const daysLeft = (d?: string) => d ? Math.round((new Date(d).getTime()-Date.now())/86400000) : null
          const cols = '1.2fr 1fr 110px 110px 110px 1fr 250px'
          return (
          <div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:cols,padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Property</span><span>Landlord</span><span>Rent payable</span><span>Expires</span><span>Break</span><span>Sublet consent</span><span></span>
              </div>
              {headLeases.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No head leases recorded yet</div>:
              headLeases.map((h:any)=>{
                const left = daysLeft(h.expiry_date)
                return (
                <div key={h.id} style={{display:'grid',gridTemplateColumns:cols,padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{h.pm_properties?.name??'—'}</span>
                  <span>{h.landlord_name??'—'}</span>
                  <span>{h.rent_payable!=null?`${cur()}${Number(h.rent_payable).toLocaleString()} / mo`:'—'}</span>
                  <span style={{color:left!=null&&left<90?'#DC2626':'#344054',fontWeight:left!=null&&left<90?600:400}}>{h.expiry_date??'—'}{left!=null&&left<90?` (${left<0?'expired':`${left} days`})`:''}</span>
                  <span>{h.break_date??'—'}</span>
                  <span>{h.sublet_consent??'—'}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>setLeaseDocsFor(h)} style={{fontSize:12,color:'#fff',background:'#2F6DB5',border:'none',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Documents {leaseDocCounts[h.id]??0}/5</button>
                    <button onClick={()=>openEdit('headLease',{...h,rent_payable:h.rent_payable??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_head_leases',h.id,setHeadLeases)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>
                )
              })}
            </div>
          </div>
          )
        })()}

        {tab==='HMO Rooms'&&(() => {
          const occupied = hmoRooms.filter((r:any)=>r.tenant_id).length
          const cols = '1.2fr 1fr 110px 1.2fr 130px 110px'
          const tiles = [{label:'Rooms',value:hmoRooms.length,color:'#323338'},{label:'Occupied',value:occupied,color:'#2F6DB5'},{label:'Vacant',value:hmoRooms.length-occupied,color:'#F59E0B'}]
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
              {tiles.map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div><div style={{fontSize:28,fontWeight:800,color:c.color}}>{c.value}</div></div>
              ))}
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:cols,padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Property</span><span>Room</span><span>Max occupants</span><span>Tenant</span><span>Licence expires</span><span></span>
              </div>
              {hmoRooms.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No rooms recorded yet</div>:
              hmoRooms.map((r:any)=>(
                <div key={r.id} style={{display:'grid',gridTemplateColumns:cols,padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{r.pm_properties?.name??'—'}</span>
                  <span>{r.room_name}</span>
                  <span>{r.max_occupants}</span>
                  <span>{r.pm_tenants?.name??'Vacant'}</span>
                  <span>{r.licence_expiry??'—'}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('hmoRoom',{...r,tenant_id:r.tenant_id??'',max_occupants:String(r.max_occupants??1)})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_hmo_rooms',r.id,setHmoRooms)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {tab==='Keys'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            <div style={{display:'grid',gridTemplateColumns:'1.2fr 1fr 1fr 1fr 120px 110px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
              <span>Property</span><span>Key set</span><span>Held by</span><span>Kept at</span><span>Last checked</span><span></span>
            </div>
            {keySets.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No key sets recorded yet. Record where codes are kept, not the codes themselves.</div>:
            keySets.map((k:any)=>(
              <div key={k.id} style={{display:'grid',gridTemplateColumns:'1.2fr 1fr 1fr 1fr 120px 110px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                <span style={{fontWeight:500,color:'#323338'}}>{k.pm_properties?.name??'—'}</span>
                <span>{k.key_set}</span>
                <span>{k.held_by??'—'}</span>
                <span>{k.kept_at??'—'}</span>
                <span>{k.last_checked??'—'}</span>
                <div style={{display:'flex',gap:8}}>
                  <button onClick={()=>openEdit('keySet',k)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                  <button onClick={()=>del('pm_keys',k.id,setKeySets)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab==='Audit Log'&&(() => {
          const tables = ['All','pm_properties','pm_leases','pm_head_leases']
          const rows = auditLogs.filter((a:any)=>auditFilter==='All'||a.table_name===auditFilter)
          const changedFields = (a:any) => {
            if(a.action!=='update'||!a.changes?.before||!a.changes?.after) return null
            const keys = Object.keys(a.changes.after).filter(k=>JSON.stringify(a.changes.before[k])!==JSON.stringify(a.changes.after[k]) && !['updated_at'].includes(k))
            return keys.length ? keys.join(', ') : null
          }
          return (
          <div>
            <div style={{display:'flex',gap:8,marginBottom:12}}>
              {tables.map(t=>(
                <button key={t} onClick={()=>setAuditFilter(t)} style={{padding:'6px 14px',borderRadius:14,border:auditFilter===t?'1px solid #2F6DB5':'1px solid #D0D5DD',background:auditFilter===t?'#EAF3FC':'#fff',color:auditFilter===t?'#1D4E89':'#344054',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{t==='All'?'All':t.replace('pm_','').replace(/_/g,' ')}</button>
              ))}
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'170px 110px 1fr 110px 1.4fr',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>When</span><span>Action</span><span>Record</span><span>Table</span><span>Changed</span>
              </div>
              {rows.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No changes recorded yet</div>:
              rows.map((a:any)=>(
                <div key={a.id} style={{display:'grid',gridTemplateColumns:'170px 110px 1fr 110px 1.4fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:12,color:'#344054',alignItems:'center'}}>
                  <span>{new Date(a.created_at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</span>
                  <span style={{textTransform:'capitalize'}}>{a.action}</span>
                  <span style={{fontFamily:'monospace',fontSize:11,color:'#667085'}}>{a.record_id?String(a.record_id).slice(0,8):'—'}</span>
                  <span>{a.table_name.replace('pm_','').replace(/_/g,' ')}</span>
                  <span>{changedFields(a)??(a.action==='insert'?'New record':a.action==='delete'?'Record removed':'—')}</span>
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {tab==='Unit Profit'&&(() => {
          const today = new Date().toISOString().slice(0,10)
          const baseCode = codeOf(cur())
          const rateFor = (ccy?: string) => (!ccy || ccy===baseCode) ? 1 : (fxRates.find((r:any)=>r.currency===ccy)?.rate_to_gbp ?? null)
          const rows = units.map((u:any)=>{
            const prop = properties.find((p:any)=>p.id===u.property_id)
            const rate = rateFor(prop?.currency)
            const lease = leases.find((l:any)=>l.unit_id===u.id && (!l.end_date || l.end_date>=today))
            const sameProp = units.filter((x:any)=>x.property_id===u.property_id).length || 1
            const income = (Number(lease?.monthly_rent)||0)*(rate??1)
            const head = headLeases.filter((h:any)=>h.property_id===u.property_id).reduce((s:number,h:any)=>s+(Number(h.rent_payable)||0),0)/sameProp
            const costs = utilities.filter((x:any)=>x.property_id===u.property_id).reduce((s:number,x:any)=>s+(Number(x.monthly_amount)||0),0)*(rate??1)/sameProp
            return { u, name: prop?.name ?? u.pm_properties?.name ?? '—', income, head, costs, margin: income-head-costs, rateMissing: rate==null }
          })
          const totals = rows.reduce((t:any,r:any)=>({income:t.income+r.income,head:t.head+r.head,costs:t.costs+r.costs,margin:t.margin+r.margin}),{income:0,head:0,costs:0,margin:0})
          const fmt = (n:number) => `${n<0?'-':''}${cur()}${Math.abs(Math.round(n)).toLocaleString()}`
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:16}}>
              {[{label:'Sublet income / mo',value:fmt(totals.income),color:'#323338'},{label:'Head rent / mo',value:fmt(totals.head),color:'#323338'},{label:'Running costs / mo',value:fmt(totals.costs),color:'#323338'},{label:'Margin / mo',value:fmt(totals.margin),color:totals.margin<0?'#DC2626':'#067647'}].map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 22px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div><div style={{fontSize:24,fontWeight:800,color:c.color}}>{c.value}</div></div>
              ))}
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1.4fr 1fr 110px 110px 110px 120px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Unit</span><span>Property</span><span>Sublet income</span><span>Head rent</span><span>Running costs</span><span>Margin</span>
              </div>
              {rows.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No units yet. Add units under Portfolio, then their leases will appear here.</div>:
              rows.map((r:any)=>(
                <div key={r.u.id} style={{display:'grid',gridTemplateColumns:'1.4fr 1fr 110px 110px 110px 120px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{r.u.unit_number??'Unit'}{r.rateMissing?' (no exchange rate set)':''}</span>
                  <span>{r.name}</span>
                  <span>{fmt(r.income)}</span>
                  <span>{fmt(r.head)}</span>
                  <span>{fmt(r.costs)}</span>
                  <span style={{fontWeight:700,color:r.margin<0?'#DC2626':'#067647'}}>{fmt(r.margin)}</span>
                </div>
              ))}
            </div>
          </div>
          )
        })()}

        {tab==='Utilities'&&(
          <div>
            <div style={{display:'flex',gap:8,marginBottom:14}}>{(['tracker','accounts'] as const).map(v=><button key={v} onClick={()=>setUtilView(v)} style={{padding:'7px 16px',borderRadius:20,border:'1px solid '+(utilView===v?'#2F6DB5':'#D0D5DD'),background:utilView===v?'#2F6DB5':'#fff',color:utilView===v?'#fff':'#344054',fontSize:13,fontWeight:600,cursor:'pointer'}}>{v==='tracker'?'Tracker':'Accounts'}</button>)}</div>
            {utilView==='tracker'&&<UtilityTracker staff />}
            {utilView==='accounts'&&<div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1.2fr 1fr 1fr 1fr 110px 120px 110px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Property</span><span>Service</span><span>Account holder</span><span>Supplier</span><span>Monthly</span><span>Next bill</span><span></span>
              </div>
              {utilities.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No bill accounts recorded yet</div>:
              utilities.map((u:any)=>(
                <div key={u.id} style={{display:'grid',gridTemplateColumns:'1.2fr 1fr 1fr 1fr 110px 120px 110px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{u.pm_properties?.name??'—'}</span>
                  <span>{u.service}</span>
                  <span>{u.account_holder??'—'}</span>
                  <span>{u.supplier??'—'}</span>
                  <span>{u.monthly_amount!=null?`${cur()}${Number(u.monthly_amount).toLocaleString()}`:'—'}</span>
                  <span>{u.next_bill_date??'—'}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('utility',{...u,monthly_amount:u.monthly_amount??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_utilities',u.id,setUtilities)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>
              ))}
            </div>}
          </div>
        )}

        {tab==='Exchange Rates'&&(
          <div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 120px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Currency</span><span>1 unit is worth ({codeOf(cur())})</span><span>Last updated</span><span></span>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 120px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                <span style={{fontWeight:500,color:'#323338'}}>{codeOf(cur())}</span><span>1.0000 (base currency)</span><span>—</span><span></span>
              </div>
              {fxRates.length===0?<div style={{textAlign:'center',padding:40,color:'#98A2B3',fontSize:14}}>No rates set yet. JMD properties will show as having no exchange rate until one is added.</div>:
              fxRates.map((r:any)=>(
                <div key={r.id} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 120px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{r.currency}</span>
                  <span>{Number(r.rate_to_gbp).toFixed(4)}</span>
                  <span>{r.updated_at?new Date(r.updated_at).toLocaleDateString('en-GB'):'—'}</span>
                  <div><button onClick={()=>{setModal('fxRate');setForm({currency:r.currency,rate_to_gbp:String(r.rate_to_gbp)});setEditId(r.id)}} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button></div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Deadlines'&&(() => {
          const now = Date.now()
          const items = [
            ...headLeases.flatMap((h:any)=>[{date:h.expiry_date,label:'Head lease expires',prop:h.pm_properties?.name},{date:h.break_date,label:'Head lease break date',prop:h.pm_properties?.name}]),
            ...hmoRooms.filter((r:any)=>r.licence_expiry).map((r:any)=>({date:r.licence_expiry,label:`HMO licence (${r.room_name})`,prop:r.pm_properties?.name})),
            ...complianceRecords.filter((c:any)=>c.expiry_date).map((c:any)=>({date:c.expiry_date,label:c.type,prop:c.pm_properties?.name??'Business'})),
            ...strCompliance.filter((c:any)=>c.expiry_date).map((c:any)=>({date:c.expiry_date,label:c.type,prop:c.properties?.name??'Business'})),
            ...insurancePolicies.filter((p:any)=>p.renewal_date).map((p:any)=>({date:p.renewal_date,label:`${p.policy_type} insurance renewal`,prop:p.pm_properties?.name})),
            ...legalCases.filter((c:any)=>c.next_deadline&&!['Resolved','Closed'].includes(c.status)).map((c:any)=>({date:c.next_deadline,label:`Legal: ${c.title}`,prop:c.pm_properties?.name})),
            ...leases.filter((l:any)=>l.end_date).map((l:any)=>({date:l.end_date,label:'Tenancy ends',prop:l.pm_properties?.name})),
            ...utilities.filter((u:any)=>u.next_bill_date).map((u:any)=>({date:u.next_bill_date,label:`${u.service} bill due`,prop:u.pm_properties?.name})),
          ].filter((x:any)=>x.date).map((x:any)=>({...x,days:Math.round((new Date(x.date).getTime()-now)/86400000)})).sort((a:any,b:any)=>a.days-b.days)
          return (
          <div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'130px 1.4fr 1.2fr 130px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Due</span><span>Item</span><span>Property</span><span>Days left</span>
              </div>
              {items.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>Nothing with a date yet</div>:
              items.map((x:any,i:number)=>{
                const urgent = x.days<60
                return (
                <div key={i} style={{display:'grid',gridTemplateColumns:'130px 1.4fr 1.2fr 130px',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span>{x.date}</span>
                  <span style={{fontWeight:500,color:'#323338'}}>{x.label}</span>
                  <span>{x.prop??'—'}</span>
                  <span style={{fontWeight:700,color:urgent?'#DC2626':'#344054'}}>{x.days<0?`Overdue by ${-x.days}`:`${x.days}`}</span>
                </div>
                )
              })}
            </div>
          </div>
          )
        })()}

        {tab==='Insurance'&&(
          <div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1.2fr 1fr 1fr 1fr 110px 120px 110px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Property</span><span>Type</span><span>Insurer</span><span>Policy no.</span><span>Premium</span><span>Renews</span><span></span>
              </div>
              {insurancePolicies.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No policies recorded yet</div>:
              insurancePolicies.map((p:any)=>(
                <div key={p.id} style={{display:'grid',gridTemplateColumns:'1.2fr 1fr 1fr 1fr 110px 120px 110px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{p.pm_properties?.name??'—'}</span>
                  <span>{p.policy_type}</span>
                  <span>{p.insurer??'—'}</span>
                  <span>{p.policy_number??'—'}</span>
                  <span>{p.premium!=null?`${cur()}${Number(p.premium).toLocaleString()}`:'—'}</span>
                  <span>{p.renewal_date??'—'}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('insurance',{...p,premium:p.premium??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_insurance_policies',p.id,setInsurancePolicies)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Legal & Disputes'&&(
          <div>
            <div style={{fontSize:12,color:'#667085',marginBottom:10}}>A register of legal matters. It does not give legal advice or contact anyone. Take advice from a solicitor before acting.</div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',gridTemplateColumns:'1fr 1.1fr 1.4fr 100px 150px 110px'}}>
                <span>Property</span><span>Type</span><span>Matter</span><span>Status</span><span>Next deadline</span><span></span>
              </div>
              {legalCases.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No legal matters recorded yet</div>:
              legalCases.map((x:any)=>{
                const days=x.next_deadline?Math.round((new Date(x.next_deadline).getTime()-Date.now())/86400000):null
                const live=!['Resolved','Closed'].includes(x.status)
                return (
                <div key={x.id} style={{display:'grid',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center',gridTemplateColumns:'1fr 1.1fr 1.4fr 100px 150px 110px'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{x.pm_properties?.name??'—'}</span>
                  <span>{x.case_type}</span>
                  <span>{x.title}{x.party?<span style={{color:'#98A2B3'}}> · {x.party}</span>:null}</span>
                  <span>{x.status}</span>
                  <span style={{color:live&&days!=null&&days<=14?'#B42318':'#344054',fontWeight:live&&days!=null&&days<=14?600:400}}>{x.next_deadline?`${x.next_deadline}${live&&days!=null?(days<0?` (${-days}d overdue)`:` (${days}d)`):''}`:'—'}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('legalCase',{...x,amount:x.amount??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_legal_cases',x.id,setLegalCases)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>)})}
            </div>
          </div>
        )}

        {tab==='Referrals'&&(
          <div>
            <div style={{fontSize:12,color:'#667085',marginBottom:10}}>Rewards are recorded here only. Nothing is paid from this tab.</div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',gridTemplateColumns:'1.1fr 1.1fr 100px 100px 100px 110px 110px'}}>
                <span>Referred by</span><span>Referred</span><span>Status</span><span>Reward</span><span>Reward</span><span>Date</span><span></span>
              </div>
              {referrals.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No referrals recorded yet</div>:
              referrals.map((x:any)=>(
                <div key={x.id} style={{display:'grid',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center',gridTemplateColumns:'1.1fr 1.1fr 100px 100px 100px 110px 110px'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{x.referrer_name}{x.referrer_type?<span style={{color:'#98A2B3'}}> · {x.referrer_type}</span>:null}</span>
                  <span>{x.referred_name}</span>
                  <span>{x.status}</span>
                  <span>{x.reward_amount!=null?`${cur()}${Number(x.reward_amount).toLocaleString()}`:'—'}</span>
                  <span>{x.reward_status}</span>
                  <span>{x.referral_date??'—'}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('referral',{...x,reward_amount:x.reward_amount??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_referrals',x.id,setReferrals)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>))}
            </div>
          </div>
        )}

        {tab==='Management Agreements'&&<ManagementAgreements userId={acctId}/>}
        {tab==='Management Fees'&&<ManagementFees userId={acctId} properties={properties}/>}
        {tab==='Tenant History'&&<TenantHistory userId={acctId} properties={properties}/>}
        {tab==='Break Clauses'&&<BreakClauses userId={acctId} properties={properties}/>}
        {tab==='Rent Reconciliation'&&<RentReconciliation userId={acctId} properties={properties}/>}
        {tab==='Performance Reports'&&<PerformanceReports userId={acctId} properties={properties}/>}
        {tab==='Tenant Applications'&&<RecordTab cfg={APPLICATIONS} userId={acctId} properties={properties}/>}
        {tab==='Meter Readings'&&<RecordTab cfg={METER_READINGS} userId={acctId} properties={properties}/>}
        {tab==='Cleaning & Upkeep'&&<RecordTab cfg={UPKEEP} userId={acctId} properties={properties}/>}
        {tab==='Budgets'&&<RecordTab cfg={BUDGETS} userId={acctId} properties={properties}/>}
        {tab==='Supplier Agreements'&&<RecordTab cfg={SUPPLIER_AGREEMENTS} userId={acctId} properties={properties}/>}
        {tab==='Rent Reviews'&&<RecordTab cfg={RENT_REVIEWS} userId={acctId} properties={properties}/>}
        {tab==='Service Charges'&&<RecordTab cfg={SERVICE_CHARGES} userId={acctId} properties={properties}/>}
        {tab==='Planned Maintenance'&&<RecordTab cfg={PLANNED_MAINTENANCE} userId={acctId} properties={properties}/>}
        {tab==='Emergency Contacts'&&<RecordTab cfg={EMERGENCY_CONTACTS} userId={acctId} properties={properties}/>}

        {tab==='Valuations'&&(
          <div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',gridTemplateColumns:'1.3fr 110px 130px 130px 1fr 110px'}}>
                <span>Property</span><span>Date</span><span>Value</span><span>Change</span><span>Basis</span><span></span>
              </div>
              {valuations.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No valuations recorded yet</div>:
              valuations.map((x:any)=>{
                const sym=x.pm_properties?.currency==='JMD'?'J$':cur()
                const prev=valuations.filter((v:any)=>v.property_id===x.property_id&&v.valuation_date<x.valuation_date).sort((a:any,b:any)=>b.valuation_date.localeCompare(a.valuation_date))[0]
                const diff=prev?Number(x.value)-Number(prev.value):null
                return (
                <div key={x.id} style={{display:'grid',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center',gridTemplateColumns:'1.3fr 110px 130px 130px 1fr 110px'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{x.pm_properties?.name??'—'}</span>
                  <span>{x.valuation_date}</span>
                  <span style={{fontWeight:600}}>{sym}{Number(x.value).toLocaleString()}</span>
                  <span style={{color:diff==null?'#98A2B3':diff>=0?'#067647':'#B42318'}}>{diff==null?'—':`${diff>=0?'+':'-'}${sym}${Math.abs(diff).toLocaleString()}`}</span>
                  <span>{x.basis??'—'}{x.valued_by?<span style={{color:'#98A2B3'}}> · {x.valued_by}</span>:null}</span>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={()=>openEdit('valuation',{...x,value:x.value??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('pm_valuations',x.id,setValuations)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                  </div>
                </div>)})}
            </div>
          </div>
        )}

        {(tab==='Landlord Feedback'||tab==='Tenant Feedback')&&(() => {
          const src = tab==='Landlord Feedback' ? 'landlord' : 'tenant'
          const list = feedback.filter((f:any)=>f.source===src)
          const avg = list.length ? list.reduce((a:number,f:any)=>a+f.rating,0)/list.length : 0
          const fresh = list.filter((f:any)=>f.status==='New').length
          const setStatus = async (id:string, status:string) => {
            const { error } = await supabase.from('portal_feedback').update({status}).eq('id',id)
            if(error){alert(error.message);return}
            setFeedback((prev:any[])=>prev.map(f=>f.id===id?{...f,status}:f))
          }
          const sendReply = async (id:string) => {
            if(!replyText.trim()) return
            setReplyBusy(true)
            const { data:{ session } } = await supabase.auth.getSession()
            const res = await fetch('/api/feedback-reply',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},body:JSON.stringify({id,reply:replyText})})
            const d = await res.json().catch(()=>({}))
            setReplyBusy(false)
            if(!res.ok){alert(d.error??'Could not send the reply.');return}
            setFeedback((prev:any[])=>prev.map(f=>f.id===id?{...f,reply:replyText.trim(),replied_at:new Date().toISOString(),status:f.status==='New'?'Seen':f.status}:f))
            setFbThread(prev=>({...prev,[id]:[...(prev[id]??[]),{id:'local-'+Date.now(),feedback_id:id,sender:'team',sender_name:'You',body:replyText.trim(),created_at:new Date().toISOString()}]}))
            setReplyFor(null); setReplyText('')
            alert(d.emailed?'Reply saved and emailed. They can also see it in their portal.':'Reply saved. They can see it in their portal. No email address is held, so no email was sent.')
          }
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:12,marginBottom:16}}>
              <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'16px 20px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>Average rating</div><div style={{fontSize:24,fontWeight:700,color:'#10234d',marginTop:4}}>{list.length?avg.toFixed(1):'—'} <span style={{fontSize:13,fontWeight:500,color:'#667085'}}>/ 5</span></div></div>
              <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'16px 20px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>Responses</div><div style={{fontSize:24,fontWeight:700,color:'#10234d',marginTop:4}}>{list.length}</div></div>
              <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'16px 20px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>Not yet seen</div><div style={{fontSize:24,fontWeight:700,color:fresh?'#B42318':'#10234d',marginTop:4}}>{fresh}</div></div>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              {list.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No feedback yet. {src==='landlord'?'Landlords':'Tenants'} leave it in the Feedback tab of their portal.</div>:
              list.map((f:any)=>(
                <div key={f.id} style={{padding:'14px 20px',borderBottom:'1px solid #F2F4F7'}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}>
                    <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
                      <Stars value={f.rating} size={16}/>
                      <span style={{fontSize:13,fontWeight:600,color:'#323338'}}>{f.person_name??'Unnamed'}</span>
                      {f.property_name&&<span style={{fontSize:12,color:'#667085'}}>{f.property_name}</span>}
                      <span style={{fontSize:12,color:'#98A2B3'}}>{f.category}</span>
                    </div>
                    <div style={{display:'flex',alignItems:'center',gap:8}}>
                      <span style={{fontSize:12,color:'#667085'}}>{new Date(f.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>
                      <select value={f.status} onChange={e=>setStatus(f.id,e.target.value)} style={{fontSize:12,padding:'4px 8px',borderRadius:6,border:'1px solid #D0D5DD',background:f.status==='New'?'#FEF3F2':'#fff',cursor:'pointer'}}>
                        <option>New</option><option>Seen</option><option>Actioned</option>
                      </select>
                      <button onClick={()=>del('portal_feedback',f.id,setFeedback)} style={{fontSize:12,color:'#EF4444',background:'none',border:'none',cursor:'pointer',padding:0}}>Delete</button>
                    </div>
                  </div>
                  {f.comment&&<div style={{fontSize:13.5,color:'#344054',marginTop:8,whiteSpace:'pre-wrap'}}>{f.comment}</div>}
                  {(fbThread[f.id]?.length)?(
                    <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:6}}>
                      {fbThread[f.id].map((m:any)=>(
                        <div key={m.id} style={m.sender==='team'?{padding:'10px 12px',background:'#EAF3FC',borderRadius:8,borderLeft:'3px solid #2F6DB5'}:{padding:'10px 12px',background:'#F2F4F7',borderRadius:8,borderLeft:'3px solid #98A2B3'}}>
                          <div style={{fontSize:11.5,fontWeight:700,color:m.sender==='team'?'#1D4E89':'#475467',marginBottom:3}}>{m.sender==='team'?`Your reply${m.sender_name?` · ${m.sender_name}`:''}`:(m.sender_name||f.person_name||'Their reply')} · {new Date(m.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</div>
                          <div style={{fontSize:13.5,color:'#1B2F4B',whiteSpace:'pre-wrap'}}>{m.body}</div>
                        </div>
                      ))}
                    </div>
                  ):(f.reply&&<div style={{marginTop:10,padding:'10px 12px',background:'#EAF3FC',borderRadius:8,borderLeft:'3px solid #2F6DB5'}}><div style={{fontSize:11.5,fontWeight:700,color:'#1D4E89',marginBottom:3}}>Your reply{f.replied_by?` · ${f.replied_by}`:''}{f.replied_at?` · ${new Date(f.replied_at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}`:''}</div><div style={{fontSize:13.5,color:'#1B2F4B',whiteSpace:'pre-wrap'}}>{f.reply}</div></div>)}
                  {replyFor===f.id?(
                    <div style={{marginTop:10}}>
                      <textarea value={replyText} onChange={e=>setReplyText(e.target.value)} rows={3} placeholder="Write your reply. It is shown in their portal and emailed to them." style={{width:'100%',padding:'9px 11px',borderRadius:8,border:'1px solid #D0D5DD',fontSize:13,fontFamily:'inherit',boxSizing:'border-box',resize:'vertical'}}/>
                      <div style={{display:'flex',gap:8,marginTop:6}}>
                        <button onClick={()=>sendReply(f.id)} disabled={replyBusy||!replyText.trim()} style={{padding:'7px 16px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:500,cursor:'pointer',opacity:replyBusy||!replyText.trim()?0.55:1}}>{replyBusy?'Sending…':'Send reply'}</button>
                        <button onClick={()=>{setReplyFor(null);setReplyText('')}} style={{padding:'7px 16px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',color:'#344054',fontSize:13,cursor:'pointer'}}>Cancel</button>
                      </div>
                    </div>
                  ):(
                    <button onClick={()=>{setReplyFor(f.id);setReplyText('')}} style={{marginTop:8,fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer'}}>{(fbThread[f.id]?.length||f.reply)?'Reply again':'Reply'}</button>
                  )}
                </div>
              ))}
            </div>
          </div>)
        })()}

        {tab==='Short Stays Overview'&&(() => {
          const todayStr = new Date().toISOString().split('T')[0]
          const live = bookings.filter((b:any)=>b.status!=='cancelled')
          const months = Array.from({length:6},(_,i)=>{
            const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-(5-i))
            const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
            const mb = live.filter((b:any)=>b.check_in?.startsWith(key))
            const revenue = mb.reduce((s:number,b:any)=>s+(Number(b.total_amount)||0),0)
            const nights = mb.reduce((s:number,b:any)=>{ if(!b.check_in||!b.check_out) return s; return s+Math.max(0,(new Date(b.check_out).getTime()-new Date(b.check_in).getTime())/86400000) },0)
            const days = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()
            const occupancyPct = Math.min(100, Math.round((nights/(Math.max(1,strProperties.length)*days))*100))
            return {key, label: d.toLocaleString('default',{month:'short'}), revenue, occupancyPct}
          })
          const thisMonth = months[months.length-1]
          const upcoming = live.filter((b:any)=>b.check_in>=todayStr).slice(0,5)
          const cleaningPending = strCleaning.filter((c:any)=>c.status==='pending').length
          const maintOpen = strMaintenance.filter((m:any)=>m.status==='open').length
          const avgRate = strProperties.length>0 ? Math.round(strProperties.reduce((s:number,p:any)=>s+(Number(p.nightly_rate)||0),0)/strProperties.length) : 0
          const cardStyle = {background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'} as const
          const kpiLabel = {fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6} as const
          const row = {display:'flex',justifyContent:'space-between',padding:'10px 0',borderBottom:'1px solid #F2F4F7',fontSize:13} as const
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:16}}>
              <div style={cardStyle}><div style={kpiLabel}>Properties</div><div style={{fontSize:28,fontWeight:800,color:'#2F6DB5'}}>{strProperties.length}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>Total active</div></div>
              <div style={cardStyle}><div style={kpiLabel}>Cleaning tasks</div><div style={{fontSize:28,fontWeight:800,color:'#10B981'}}>{cleaningPending}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>Pending</div></div>
              <div style={cardStyle}><div style={kpiLabel}>Maintenance</div><div style={{fontSize:28,fontWeight:800,color:'#F59E0B'}}>{maintOpen}</div><div style={{fontSize:12,color:'#98A2B3',marginTop:4}}>Open tickets</div></div>
              <div style={{...cardStyle,background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)',border:'1px solid #C9DEF3'}}><div style={{...kpiLabel,color:'#1D4E89'}}>Revenue</div><div style={{fontSize:28,fontWeight:800,color:'#1D4E89'}}>{cur()}{thisMonth.revenue.toLocaleString()}</div><div style={{fontSize:12,color:'#1D4E89',marginTop:4}}>This month</div></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
              <div style={cardStyle}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>Revenue trend (6 months)</div>
                <svg viewBox="0 0 300 80" style={{width:'100%'}}>
                  <polyline points={shortPolylinePoints(months.map(m=>m.revenue),300,70,10)} fill="none" stroke="#2F6DB5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:'#98A2B3'}}>{months.map(m=><span key={m.key}>{m.label}</span>)}</div>
              </div>
              <div style={cardStyle}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>Occupancy trend (6 months)</div>
                <svg viewBox="0 0 300 80" style={{width:'100%'}}>
                  {months.map((m,i)=>{ const h=Math.max(2,(m.occupancyPct/100)*60); return <rect key={m.key} x={10+i*47} y={70-h} width={30} height={h} rx="3" fill={i===months.length-1?'#2F6DB5':'#C9DEF3'}/> })}
                </svg>
                <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:'#98A2B3'}}>{months.map(m=><span key={m.key}>{m.label}</span>)}</div>
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
              <div style={cardStyle}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:14}}>Upcoming check-ins</div>
                {upcoming.length===0 ? <div style={{color:'#98A2B3',fontSize:13}}>No upcoming check-ins</div> :
                upcoming.map((b:any)=>(<div key={b.id} style={{...row,justifyContent:'space-between'}}><div><div style={{fontWeight:500,color:'#323338'}}>{b.guest_name??'Guest'}</div><div style={{fontSize:11,color:'#667085'}}>{b.properties?.name} · {b.check_in}</div></div><span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:'#EAF3FC',color:'#1D4E89',alignSelf:'center'}}>Check-in</span></div>))}
              </div>
              <div style={cardStyle}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:14}}>Recent bookings</div>
                {bookings.length===0 ? <div style={{color:'#98A2B3',fontSize:13}}>No bookings yet</div> :
                bookings.slice(0,5).map((b:any)=>(<div key={b.id} style={{...row,justifyContent:'space-between'}}><div><div style={{fontWeight:500,color:'#323338'}}>{b.guest_name??'Guest'}</div><div style={{fontSize:11,color:'#667085'}}>{b.properties?.name}</div></div><span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,alignSelf:'center',background:b.status==='confirmed'?'#EAF3FC':'#F2F4F7',color:b.status==='confirmed'?'#1D4E89':'#475467'}}>{b.status}</span></div>))}
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
              <WeatherWidget />
              <div style={cardStyle}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:14}}>Quick stats</div>
                <div style={{...row,justifyContent:'space-between'}}><span style={{color:'#667085'}}>Average nightly rate</span><span style={{fontWeight:600,color:'#323338'}}>{cur()}{avgRate}</span></div>
                <div style={{...row,justifyContent:'space-between'}}><span style={{color:'#667085'}}>Total bookings</span><span style={{fontWeight:600,color:'#323338'}}>{bookings.length}</span></div>
                <div style={{...row,justifyContent:'space-between'}}><span style={{color:'#667085'}}>Confirmed</span><span style={{fontWeight:600,color:'#10B981'}}>{bookings.filter((b:any)=>b.status==='confirmed').length}</span></div>
                <div style={{...row,justifyContent:'space-between'}}><span style={{color:'#667085'}}>Cancelled</span><span style={{fontWeight:600,color:'#EF4444'}}>{bookings.filter((b:any)=>b.status==='cancelled').length}</span></div>
                <div style={{...row,justifyContent:'space-between',borderBottom:'none'}}><span style={{color:'#667085'}}>Occupancy this month</span><span style={{fontWeight:600,color:'#2F6DB5'}}>{thisMonth.occupancyPct}%</span></div>
              </div>
            </div>
          </div>
          )
        })()}

        {tab==='Guest Check-ins'&&<GuestCheckins />}

        {tab==='Bookings'&&(
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
              {[{label:'Total Bookings',value:bookings.length,color:'#323338'},{label:'Confirmed',value:bookings.filter((b:any)=>b.status==='confirmed').length,color:'#2F6DB5'},{label:'Pending',value:bookings.filter((b:any)=>b.status==='pending').length,color:'#F59E0B'}].map((c:any)=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div><div style={{fontSize:28,fontWeight:800,color:c.color}}>{c.value}</div></div>
              ))}
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 110px 110px 110px 110px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Guest</span><span>Property</span><span>Check in</span><span>Check out</span><span>Status</span><span></span>
              </div>
              {bookings.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No bookings yet</div>:
              bookings.map((b:any)=>(
                <div key={b.id} style={{display:'grid',gridTemplateColumns:'1fr 1fr 110px 110px 110px 110px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{b.guest_name??'—'}</span>
                  <span>{b.properties?.name??'—'}</span>
                  <span>{b.check_in??'—'}</span>
                  <span>{b.check_out??'—'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,justifySelf:'start',background:b.status==='confirmed'?'#EAF3FC':'#F2F4F7',color:b.status==='confirmed'?'#1D4E89':'#475467'}}>{b.status??'—'}</span>
                  <div style={{display:'flex',gap:6}}>
                    <button onClick={()=>openEdit('booking',b)} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 8px',cursor:'pointer'}}>Edit</button>
                    <button onClick={()=>del('bookings',b.id,setBookings)} style={{fontSize:11,color:'#EF4444',background:'none',border:'none',cursor:'pointer'}}>×</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Leases'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 90px 90px 80px 90px 110px 150px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
              <span>Tenant</span><span>Property</span><span>Unit</span><span>Start</span><span>End</span><span>Rent</span><span>Status</span><span>Deposit</span><span>Signature</span>
            </div>
            {leases.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No leases yet</div>:
            leases.map(l=>{
              const daysLeft=l.end_date?Math.round((new Date(l.end_date).getTime()-Date.now())/86400000):null
              const fullySigned=l.tenant_signed_at&&l.landlord_signed_at
              const partiallySigned=l.tenant_signed_at||l.landlord_signed_at
              const deposit=parseFloat(l.deposit)||0
              let depositBadge=null
              if(deposit>0){
                if(l.deposit_protected_date){
                  depositBadge=<span style={{fontSize:10,fontWeight:600,padding:'2px 7px',borderRadius:20,background:'#D1FAE5',color:'#059669'}}>Protected</span>
                } else {
                  const daysSinceStart=l.start_date?Math.round((Date.now()-new Date(l.start_date).getTime())/86400000):0
                  depositBadge=daysSinceStart>30
                    ? <span style={{fontSize:10,fontWeight:600,padding:'2px 7px',borderRadius:20,background:'#FEE2E2',color:'#DC2626'}}>Overdue</span>
                    : <span style={{fontSize:10,fontWeight:600,padding:'2px 7px',borderRadius:20,background:'#FEF3C7',color:'#D97706'}}>{30-daysSinceStart}d left</span>
                }
              }
              return(
                <div key={l.id} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 90px 90px 80px 90px 110px 150px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338',display:'flex',flexDirection:'column',gap:4,alignItems:'flex-start'}}>{l.pm_tenants?.name??'—'}<button onClick={()=>openEdit('lease',{...l,monthly_rent:l.monthly_rent??'',deposit:l.deposit??''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button></span>
                  <span>{l.pm_properties?.name??'—'}</span>
                  <span>{l.pm_units?.unit_number??'—'}</span>
                  <span>{l.start_date??'—'}</span>
                  <span style={{color:daysLeft!==null&&daysLeft<=30?'#EF4444':'inherit'}}>{l.end_date??'—'}</span>
                  <span>{cur()}{(l.monthly_rent??0).toLocaleString()}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:l.status==='active'?'#D1FAE5':'#FEE2E2',color:l.status==='active'?'#059669':'#DC2626'}}>{l.status}</span>
                  <span>{depositBadge??<span style={{fontSize:11,color:'#98A2B3'}}>—</span>}</span>
                  {fullySigned?(
                    <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:'#D1FAE5',color:'#059669',width:'fit-content'}}>Signed</span>
                  ):(
                    <div style={{display:'flex',alignItems:'center',gap:6}}>
                      {partiallySigned&&<span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:'#FEF3C7',color:'#D97706'}}>Partial</span>}
                      <button onClick={()=>{navigator.clipboard.writeText(`${window.location.origin}/sign/${l.sign_token}`);alert('Signing link copied')}} style={{fontSize:11.5,fontWeight:600,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 8px',cursor:'pointer',fontFamily:'inherit'}}>Copy Link</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {tab==='Rent'&&(
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
              {[{label:'Collected',value:`${cur()}${totalCollected.toLocaleString()}`,color:'#10B981'},{label:'Pending',value:`${cur()}${totalDue.toLocaleString()}`,color:'#F59E0B'},{label:'Overdue',value:`${cur()}${arrears.toLocaleString()}`,color:'#EF4444'}].map(c=>(
                <div key={c.label} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'20px 24px'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:c.color}}>{c.value}</div>
                </div>
              ))}
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 80px 90px 90px 100px 90px 80px',padding:'12px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>
                <span>Tenant</span><span>Property</span><span>Type</span><span>Amount</span><span>Due Date</span><span>Method</span><span>Status</span><span></span>
              </div>
              {payments.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No payments recorded</div>:
              payments.map(p=>(
                <div key={p.id} style={{display:'grid',gridTemplateColumns:'1fr 1fr 80px 90px 90px 100px 90px 80px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054',alignItems:'center'}}>
                  <span style={{fontWeight:500,color:'#323338'}}>{p.pm_tenants?.name??'—'}</span>
                  <span>{p.pm_properties?.name??'—'}</span>
                  <span>{p.category??'Rent'}</span>
                  <span>{cur()}{(p.amount??0).toLocaleString()}</span>
                  <span>{p.due_date??'—'}</span>
                  <span style={{textTransform:'capitalize'}}>{(p.method??'').replace('_',' ')}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:p.status==='paid'?'#D1FAE5':p.status==='overdue'?'#FEE2E2':'#FEF3C7',color:p.status==='paid'?'#059669':p.status==='overdue'?'#DC2626':'#D97706'}}>{p.status}</span>
                  {p.status!=='paid'&&<button onClick={async()=>{await supabase.from('pm_rent_payments').update({status:'paid',paid_date:today}).eq('id',p.id);loadAll()}} style={{fontSize:11,fontWeight:600,color:'#10B981',background:'none',border:'1px solid #10B981',borderRadius:6,padding:'3px 8px',cursor:'pointer'}}>Mark Paid</button>}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Contractors'&&<VendorsView embedded module="pm" label="Property Management" vendorTypes={['Cleaner','Maintenance','Plumber','Electrician','Handyman','Landscaper','Other']} />}

        {tab==='Maintenance'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {(()=>{
              const rows = [
                ...maintenance.map((m:any)=>({...m,_kind:'long'})),
                ...strMaintenance.map((m:any)=>({...m,_kind:'short'})),
              ]
              if(rows.length===0) return <div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No maintenance tickets</div>
              return rows.map((m:any)=>{
                const table = m._kind==='short' ? 'maintenance_tickets' : 'pm_maintenance'
                const propName = m._kind==='short' ? m.properties?.name : m.pm_properties?.name
                const priColor=m.priority==='urgent'?'#EF4444':m.priority==='high'?'#F59E0B':'#2F6DB5'
                const priBg=m.priority==='urgent'?'#FEE2E2':m.priority==='high'?'#FEF3C7':'#EAF3FC'
                const typeBg = m._kind==='long'?'#EAF3FC':'#ECFDF3'
                const typeFg = m._kind==='long'?'#1D4E89':'#067647'
                return(
                  <div key={m._kind+m.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'grid',gridTemplateColumns:'1fr auto auto auto auto auto',alignItems:'center',gap:16}}>
                    <div>
                      <div style={{fontWeight:600,fontSize:14,color:'#323338',marginBottom:2}}>{m.title}</div>
                      <div style={{fontSize:12,color:'#667085'}}>{propName??'—'}{m._kind==='long'&&m.assigned_to?` · ${m.assigned_to}`:''}</div>
                    </div>
                    <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:typeBg,color:typeFg}}>{m._kind==='long'?'Long let':'Short stay'}</span>
                    <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:priBg,color:priColor,textTransform:'uppercase'}}>{m.priority}</span>
                    <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:m.status==='open'?'#DBEAFE':m.status==='resolved'?'#D1FAE5':'#FEF3C7',color:m.status==='open'?'#2563EB':m.status==='resolved'?'#059669':'#D97706'}}>{m.status}</span>
                    <select value={m.status} onChange={async e=>{await supabase.from(table).update({status:e.target.value}).eq('id',m.id);loadAll()}} style={{padding:'6px 10px',borderRadius:8,border:'1px solid #E4E7EC',fontSize:13,fontFamily:'inherit'}}>
                      <option value="open">Open</option><option value="in_progress">In Progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
                    </select>
                    <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('maintenance',m._kind==='short'?{id:m.id,kind:'short',title:m.title,description:m.description,priority:m.priority,property_id:m.property_id}:m)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del(table,m.id,m._kind==='short'?setStrMaintenance:setMaintenance)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
                  </div>
                )
              })
            })()}
          </div>
        )}

        {tab==='Cleaning'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {(()=>{
              const rows = [
                ...cleaning.map((c:any)=>({...c,_kind:'long'})),
                ...strCleaning.map((c:any)=>({...c,_kind:'short'})),
              ]
              if(rows.length===0) return <div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No cleaning tasks scheduled</div>
              return rows.map((c:any)=>{
                const isShort = c._kind==='short'
                const table = isShort ? 'cleaning_tasks' : 'pm_cleaning_tasks'
                const propName = isShort ? c.properties?.name : c.pm_properties?.name
                const unitLabel = !isShort && c.pm_units?.unit_number ? ` — Unit ${c.pm_units.unit_number}` : ''
                return (
                <div key={c._kind+c.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'grid',gridTemplateColumns:'1fr auto auto auto auto',alignItems:'center',gap:16}}>
                  <div>
                    <div style={{fontWeight:600,fontSize:14,color:'#323338',marginBottom:2}}>{propName??'—'}{unitLabel}</div>
                    <div style={{fontSize:12,color:'#667085'}}>{c.scheduled_date??'—'}{c.notes?` · ${c.notes}`:''}</div>
                  </div>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:isShort?'#ECFDF3':'#EAF3FC',color:isShort?'#067647':'#1D4E89'}}>{isShort?'Short stay':'Long let'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:c.status==='completed'?'#D1FAE5':c.status==='in_progress'?'#DBEAFE':'#FEF3C7',color:c.status==='completed'?'#059669':c.status==='in_progress'?'#2563EB':'#D97706',textTransform:'capitalize'}}>{c.status}</span>
                  <select value={c.status} onChange={async e=>{await supabase.from(table).update({status:e.target.value}).eq('id',c.id);loadAll()}} style={{padding:'6px 10px',borderRadius:8,border:'1px solid #E4E7EC',fontSize:13,fontFamily:'inherit'}}>
                    <option value="pending">Pending</option><option value="in_progress">In Progress</option><option value="completed">Completed</option>
                  </select>
                  <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('cleaning',isShort?{id:c.id,kind:'short',property_id:c.property_id,scheduled_date:c.scheduled_date,notes:c.notes}:c)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del(table,c.id,isShort?setStrCleaning:setCleaning)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
                </div>
                )
              })
            })()}
          </div>
        )}

        {tab==='Inspections'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {inspections.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No inspections scheduled</div>:
            inspections.map(i=>(
              <div key={i.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'grid',gridTemplateColumns:'1fr auto auto auto',alignItems:'center',gap:16}}>
                <div>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338',marginBottom:2}}>{i.pm_properties?.name??'—'}{i.pm_units?.unit_number?` — Unit ${i.pm_units.unit_number}`:''}</div>
                  <div style={{fontSize:12,color:'#667085',textTransform:'capitalize'}}>{i.type} · {i.scheduled_date??'—'}</div>
                </div>
                <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:i.status==='completed'?'#D1FAE5':i.status==='scheduled'?'#DBEAFE':'#FEF3C7',color:i.status==='completed'?'#059669':i.status==='scheduled'?'#2563EB':'#D97706',textTransform:'capitalize'}}>{i.status}</span>
                <select value={i.status} onChange={async e=>{await supabase.from('pm_inspections').update({status:e.target.value}).eq('id',i.id);loadAll()}} style={{padding:'6px 10px',borderRadius:8,border:'1px solid #E4E7EC',fontSize:13,fontFamily:'inherit'}}>
                  <option value="scheduled">Scheduled</option><option value="in_progress">In Progress</option><option value="completed">Completed</option>
                </select>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('inspection',i)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_inspections',i.id,setInspections)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Finance'&&(
          <div>
            <div style={{display:'flex',gap:8,marginBottom:16}}>
              {[{k:'month',l:'Current month'},{k:'last',l:'Last month'},{k:'year',l:'Current year'},{k:'12',l:'12 months'}].map(t=>(
                <button key={t.k} onClick={()=>setDashPeriod(t.k as any)} style={{padding:'6px 12px',borderRadius:6,border:'1px solid '+(dashPeriod===t.k?'#2F6DB5':'#E4E7EC'),background:dashPeriod===t.k?'#B9D6F2':'#fff',color:dashPeriod===t.k?'#1D4E89':'#344054',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{t.l}</button>
              ))}
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:16}}>
              {[
                {label:'Rent paid',value:`${cur()}${periodPaid.toLocaleString()}`,color:'#1D4E89'},
                {label:'Late rent',value:`${cur()}${periodLate.toLocaleString()}`,color:periodLate>0?'#EF4444':'#323338'},
                {label:'Expenses',value:`${cur()}${periodExpenses.toLocaleString()}`,color:'#323338'},
                {label:'Net profit',value:`${cur()}${(periodPaid-periodExpenses).toLocaleString()}`,color:periodPaid-periodExpenses>=0?'#10B981':'#EF4444'},
              ].map(c=>(
                <div key={c.label} style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px'}}>
                  <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:c.color,letterSpacing:'-0.02em'}}>{c.value}</div>
                </div>
              ))}
            </div>
            <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px',fontSize:13,color:'#667085'}}>
              Rent paid counts payments with a paid date in the period. Late rent counts overdue payments with a due date in the period. Expenses are office expenses dated in the period. Loan repayments are on the Loans &amp; Mortgages tab.
            </div>
          </div>
        )}

        {tab==='Furniture'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            {furniture.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No furniture lists yet. Add each item per unit.</div>:
            furniture.map(f=>(
              <div key={f.id} style={{display:'grid',gridTemplateColumns:'1.2fr 1fr auto auto auto',gap:16,alignItems:'center',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13}}>
                <div><div style={{fontWeight:600,color:'#323338'}}>{f.item}</div><div style={{fontSize:12,color:'#667085'}}>{f.notes??''}</div></div>
                <div style={{color:'#667085',fontSize:12}}>{f.pm_properties?.name??'—'}{f.pm_units?.unit_number?` · Unit ${f.pm_units.unit_number}`:''}</div>
                <div style={{color:'#323338'}}>× {f.quantity}</div>
                <span style={{fontSize:11,fontWeight:600,padding:'3px 9px',borderRadius:10,background:'#EAF3FC',color:'#1D4E89'}}>{f.condition??'—'}</span>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('furniture',f)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_furniture',f.id,setFurniture)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Vacancies'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            {vacancies.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No vacancies yet</div>:
            vacancies.map(v=>(
              <div key={v.id} style={{display:'grid',gridTemplateColumns:'1fr auto auto auto',gap:16,alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #F2F4F7'}}>
                <div>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{v.pm_properties?.name??'—'}{v.room_type?` · ${v.room_type}`:''}</div>
                  <div style={{fontSize:12,color:'#667085'}}>{v.type??''}{v.bedrooms?` · ${v.bedrooms} bed`:''}{v.description?` · ${v.description}`:''}</div>
                </div>
                <div style={{fontSize:13,color:'#323338'}}>{v.rent!=null?`${cur()}${Number(v.rent).toLocaleString()} / month`:'—'}</div>
                <div style={{fontSize:12,color:'#667085'}}>Available {v.available_date??'—'}</div>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('vacancy',v)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_vacancies',v.id,setVacancies)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Viewings'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            {viewings.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No viewings yet</div>:
            viewings.map(v=>(
              <div key={v.id} style={{display:'grid',gridTemplateColumns:'1fr auto auto auto',gap:16,alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #F2F4F7'}}>
                <div>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{v.prospect_name??'—'}</div>
                  <div style={{fontSize:12,color:'#667085'}}>{v.pm_properties?.name??'—'}{v.prospect_phone?` · ${v.prospect_phone}`:''}{v.prospect_email?` · ${v.prospect_email}`:''}</div>
                </div>
                <div style={{fontSize:12,color:'#667085'}}>{v.scheduled_at?new Date(v.scheduled_at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'Not scheduled'}</div>
                <select value={v.status??'Requested'} onChange={async e=>{await supabase.from('pm_viewings').update({status:e.target.value}).eq('id',v.id);loadAll()}} style={{padding:'6px 10px',borderRadius:8,border:'1px solid #E4E7EC',fontSize:13,fontFamily:'inherit'}}>
                  {['Requested','Scheduled','Completed','Cancelled','No Show'].map(s=><option key={s}>{s}</option>)}
                </select>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('viewing',{...v,scheduled_at:v.scheduled_at?String(v.scheduled_at).slice(0,16):''})} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_viewings',v.id,setViewings)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Loans & Mortgages'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
            {mortgages.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No loans or mortgages yet</div>:
            mortgages.map(m=>(
              <div key={m.id} style={{display:'grid',gridTemplateColumns:'1fr auto auto auto',gap:16,alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #F2F4F7'}}>
                <div>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{m.pm_properties?.name??'—'}{m.bank?` · ${m.bank}`:''}</div>
                  <div style={{fontSize:12,color:'#667085'}}>{m.type??''}{m.rate!=null?` · ${m.rate}%`:''}{m.start_date?` · from ${m.start_date}`:''}{m.end_date?` to ${m.end_date}`:''}</div>
                </div>
                <div style={{fontSize:13,color:'#323338'}}>{m.amount!=null?`${cur()}${Number(m.amount).toLocaleString()}`:'—'}</div>
                <div style={{fontSize:13,color:'#323338'}}>{m.monthly_payment!=null?`${cur()}${Number(m.monthly_payment).toLocaleString()} / month`:'—'}</div>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('mortgage',m)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_mortgages',m.id,setMortgages)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Deposits'&&(() => {
          const depRows = leases.filter((l:any)=>Number(l.deposit??0)>0)
          const depIssue = (l:any): string|null => !l.deposit_scheme ? 'No scheme' : !l.deposit_protected_date ? 'Not protected' : !l.prescribed_info_given ? 'Prescribed info missing' : null
          const total = depRows.reduce((s:number,l:any)=>s+Number(l.deposit??0),0)
          const problems = depRows.filter((l:any)=>depIssue(l)).length
          return (
            <div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:16}}>
                <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 22px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>Deposits held</div><div style={{fontSize:24,fontWeight:800,color:'#1D4E89'}}>{cur()}{total.toLocaleString()}</div><div style={{fontSize:12,color:'#98A2B3'}}>{depRows.length} tenancies</div></div>
                <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'18px 22px'}}><div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>Need attention</div><div style={{fontSize:24,fontWeight:800,color:problems?'#EF4444':'#10B981'}}>{problems}</div><div style={{fontSize:12,color:'#98A2B3'}}>missing scheme, protection or prescribed info</div></div>
              </div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                {depRows.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No deposits recorded on leases yet</div>:
                depRows.map((l:any)=>{ const issue = depIssue(l); return (
                  <div key={l.id} style={{display:'grid',gridTemplateColumns:'1.2fr 1fr auto 1fr 1fr auto',gap:14,alignItems:'center',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13}}>
                    <div><div style={{fontWeight:600,color:'#323338'}}>{l.pm_tenants?.name??'Tenant'}</div><div style={{fontSize:12,color:'#667085'}}>{l.pm_properties?.name??''}</div><button onClick={()=>openEdit('lease',{...l,monthly_rent:l.monthly_rent??'',deposit:l.deposit??''})} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'2px 8px',cursor:'pointer',fontFamily:'inherit',marginTop:4}}>Edit lease</button></div>
                    <div style={{color:'#323338'}}>{cur()}{Number(l.deposit).toLocaleString()}</div>
                    <div style={{color:'#667085',fontSize:12}}>{l.deposit_scheme??'—'}{l.deposit_scheme_ref?` · ${l.deposit_scheme_ref}`:''}</div>
                    <div style={{color:'#667085',fontSize:12}}>Protected {l.deposit_protected_date??'—'}</div>
                    <div style={{color:'#667085',fontSize:12}}>Prescribed info {l.prescribed_info_given?(l.prescribed_info_date??'given'):'not given'}</div>
                    <span style={{fontSize:11,fontWeight:600,padding:'3px 9px',borderRadius:10,background:issue?'#FEF3F2':'#ECFDF3',color:issue?'#B42318':'#067647',whiteSpace:'nowrap'}}>{issue??'Complete'}</span>
                  </div>
                )})}
              </div>
            </div>
          )
        })()}

        {tab==='Renewals & Notices'&&(() => {
          const now = new Date()
          const rows = leases
            .filter((l:any)=>l.end_date && l.status==='active')
            .map((l:any)=>({...l, days: Math.round((new Date(l.end_date+'T00:00:00').getTime()-now.getTime())/86400000)}))
            .filter((l:any)=>l.days<=120)
            .sort((a:any,b:any)=>a.days-b.days)
          return (
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              {rows.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>No leases ending in the next 120 days</div>:
              rows.map((l:any)=>(
                <div key={l.id} style={{display:'grid',gridTemplateColumns:'1.2fr 1fr auto auto 1.2fr',gap:14,alignItems:'center',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13}}>
                  <div><div style={{fontWeight:600,color:'#323338'}}>{l.pm_tenants?.name??'Tenant'}</div><div style={{fontSize:12,color:'#667085'}}>{l.pm_properties?.name??''}</div><button onClick={()=>openEdit('lease',{...l,monthly_rent:l.monthly_rent??'',deposit:l.deposit??''})} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'2px 8px',cursor:'pointer',fontFamily:'inherit',marginTop:4}}>Edit lease</button></div>
                  <div style={{color:'#667085',fontSize:12}}>Ends {l.end_date}</div>
                  <span style={{fontSize:11,fontWeight:600,padding:'3px 9px',borderRadius:10,background:l.days<0?'#FEF3F2':l.days<=60?'#FFFAEB':'#EAF3FC',color:l.days<0?'#B42318':l.days<=60?'#B54708':'#1D4E89',whiteSpace:'nowrap'}}>{l.days<0?`Ended ${-l.days}d ago`:`${l.days} days left`}</span>
                  <span style={{fontSize:12,color:'#323338',whiteSpace:'nowrap'}}>{l.renewal_status??'No renewal started'}</span>
                  <div style={{fontSize:12,color:'#667085'}}>{l.renewal_notes??''}</div>
                </div>
              ))}
            </div>
          )
        })()}

        {tab==='Accounting Export'&&(
          <div>
            <div style={{background:'#fff',border:'1px solid #E4E7EC',borderRadius:12,padding:'20px 24px',marginBottom:16,display:'flex',gap:14,alignItems:'flex-end',flexWrap:'wrap'}}>
              <div><label style={lbl}>From</label><input type="date" style={inp} value={exportFrom} onChange={e=>setExportFrom(e.target.value)}/></div>
              <div><label style={lbl}>To</label><input type="date" style={inp} value={exportTo} onChange={e=>setExportTo(e.target.value)}/></div>
              <button onClick={downloadAccountsCsv} disabled={exportRows.length===0} style={{padding:'10px 18px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:exportRows.length===0?0.6:1}}>Download CSV</button>
            </div>
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{padding:'12px 20px',fontSize:12,color:'#667085',borderBottom:'1px solid #E4E7EC'}}>{exportRows.length} lines: rent received, expenses and landlord payments in this period</div>
              {exportRows.length===0?<div style={{textAlign:'center',padding:60,color:'#98A2B3',fontSize:14}}>Nothing in this period</div>:
              exportRows.map((r,i)=>(
                <div key={i} style={{display:'grid',gridTemplateColumns:'100px 1fr 1fr 110px',gap:14,padding:'10px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13}}>
                  <span style={{color:'#667085'}}>{r.date}</span>
                  <span style={{color:'#323338'}}>{r.type} · {r.description}</span>
                  <span style={{color:'#667085'}}>{r.property}</span>
                  <span style={{textAlign:'right',fontWeight:600,color:r.amount<0?'#B42318':'#067647'}}>{cur()}{r.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab==='Inventories'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {inventories.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No inventory reports yet</div>:
            inventories.map(i=>(
              <div key={i.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'grid',gridTemplateColumns:'1fr auto auto auto',alignItems:'center',gap:16}}>
                <div>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338',marginBottom:2}}>{i.pm_properties?.name??'—'}</div>
                  <div style={{fontSize:12,color:'#667085'}}>{i.type} · {i.inspection_date??'—'}{i.pm_leases?.pm_tenants?.name?` · ${i.pm_leases.pm_tenants.name}`:''}</div>
                  {i.condition_summary&&<div style={{fontSize:12,color:'#667085',marginTop:4}}>{i.condition_summary}</div>}
                </div>
                <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:i.status==='Completed'?'#D1FAE5':'#FEF3C7',color:i.status==='Completed'?'#059669':'#D97706'}}>{i.status}</span>
                <select value={i.status} onChange={async e=>{await supabase.from('pm_inventories').update({status:e.target.value}).eq('id',i.id);loadAll()}} style={{padding:'6px 10px',borderRadius:8,border:'1px solid #E4E7EC',fontSize:13,fontFamily:'inherit'}}>
                  <option>Draft</option><option>Completed</option>
                </select>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('inventory',i)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_inventories',i.id,setInventories)} style={{fontSize:18,color:'#D1D5DB',background:'none',border:'none',cursor:'pointer'}}>×</button></span>
              </div>
            ))}
          </div>
        )}

        {tab==='Compliance'&&(
          <div>
            <div style={{display:'flex',gap:8,marginBottom:20}}>
              {(['property','business'] as const).map(s=>(
                <button key={s} onClick={()=>setComplianceScope(s)} style={{padding:'8px 16px',borderRadius:8,border:complianceScope===s?'1px solid #2F6DB5':'1px solid #D0D5DD',background:complianceScope===s?'#89CFF018':'#fff',color:complianceScope===s?'#2F6DB5':'#344054',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{s==='property'?'Property Compliance (from landlords)':'Business Compliance (to operate)'}</button>
              ))}
            </div>

            {showAddCompliance&&(
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
                <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>{complianceEditId?'Edit':'Add'} {complianceForm.scope==='property'?'property':'business'} compliance record</h3>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:16}}>
                  <div><label style={lbl}>Type</label><select value={complianceKind} onChange={e=>{const k=e.target.value as 'long'|'short';setComplianceKind(k);setComplianceForm({...complianceForm,property_id:'',type:complianceTypeList(k,complianceForm.scope)[0]})}} style={inp}><option value="long">Long let</option><option value="short">Short stay</option></select></div>
                  <div><label style={lbl}>Scope</label>
                    <select value={complianceForm.scope} onChange={e=>setComplianceForm({...complianceForm,scope:e.target.value,property_id:'',type:complianceTypeList(complianceKind,e.target.value)[0]})} style={inp}>
                      <option value="property">Property (from landlord)</option>
                      <option value="business">Business (to operate)</option>
                    </select>
                  </div>
                  {complianceForm.scope==='property'&&<div><label style={lbl}>Property *</label>
                    <select value={complianceForm.property_id} onChange={e=>setComplianceForm({...complianceForm,property_id:e.target.value})} style={inp}>
                      <option value="">Select property</option>
                      {(complianceKind==='short'?strProperties:properties).map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>}
                  <div><label style={lbl}>Certificate / requirement type *</label>
                    <select value={complianceForm.type} onChange={e=>setComplianceForm({...complianceForm,type:e.target.value})} style={inp}>
                      {complianceTypeList(complianceKind,complianceForm.scope).map(t=><option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div><label style={lbl}>Reference / provider</label><input style={inp} value={complianceForm.reference} onChange={e=>setComplianceForm({...complianceForm,reference:e.target.value})} placeholder="e.g. issuing engineer or scheme name"/></div>
                  <div><label style={lbl}>Issued date</label><input style={inp} type="date" value={complianceForm.issued_date} onChange={e=>setComplianceForm({...complianceForm,issued_date:e.target.value})}/></div>
                  <div><label style={lbl}>Expiry date</label><input style={inp} type="date" value={complianceForm.expiry_date} onChange={e=>setComplianceForm({...complianceForm,expiry_date:e.target.value})}/></div>
                  <div style={{gridColumn:'span 2'}}><label style={lbl}>Notes</label><input style={inp} value={complianceForm.notes} onChange={e=>setComplianceForm({...complianceForm,notes:e.target.value})}/></div>
                </div>
                <div style={{display:'flex',gap:8}}>
                  <button onClick={async()=>{
                    if(!complianceForm.type) return
                    if(complianceForm.scope==='property'&&!complianceForm.property_id) return
                    const { data: { user } } = await supabase.auth.getUser()
                    const accountId = user ? await getAccountId(user) : undefined
                    const base = complianceForm.scope==='business' ? {...complianceForm,property_id:null} : complianceForm
                    // Keep only the real columns (an opened record also carries id and joined rows)
                    const payload = Object.fromEntries(Object.entries(base).filter(([k,v])=>!['id','user_id','created_at','_kind','properties','pm_properties'].includes(k)&&!(v&&typeof v==='object'&&!Array.isArray(v)))).valueOf() as any
                    for(const k of ['issued_date','expiry_date']) if(payload[k]==='') payload[k]=null
                    const tbl = complianceKind==='short' ? 'str_compliance' : 'pm_compliance'
                    const { error } = complianceEditId
                      ? await supabase.from(tbl).update(payload).eq('id',complianceEditId)
                      : await supabase.from(tbl).insert({...payload,user_id:accountId})
                    if(error){alert(error.message);return}
                    setComplianceEditId(null)
                    setShowAddCompliance(false)
                    await loadAll()
                  }} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{complianceEditId?'Save changes':'Add record'}</button>
                  <button onClick={()=>setShowAddCompliance(false)} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                </div>
              </div>
            )}

            {(()=>{
              const scoped = [
                ...complianceRecords.map((c:any)=>({...c,_kind:'long'})),
                ...strCompliance.map((c:any)=>({...c,_kind:'short'})),
              ].filter((c:any)=>(c.scope??'property')===complianceScope)
              return (<>
                <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:16}}>
                  {[
                    {label:'Expired',value:scoped.filter((c:any)=>complianceStatus(c.expiry_date)==='Expired').length,color:'#EF4444',bg:'#FEF2F2',border:'#FCA5A5'},
                    {label:'Expiring within 60 days',value:scoped.filter((c:any)=>complianceStatus(c.expiry_date)==='Expiring Soon').length,color:'#F59E0B',bg:'#FFFBEB',border:'#89CFF0'},
                    {label:'Valid',value:scoped.filter((c:any)=>complianceStatus(c.expiry_date)==='Valid').length,color:'#10B981',bg:'#F0FDF4',border:'#BBF7D0'},
                  ].map(s=>(
                    <div key={s.label} style={{padding:16,background:s.bg,borderRadius:10,border:'1px solid '+s.border}}>
                      <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase'}}>{s.label}</div>
                      <div style={{fontSize:28,fontWeight:800,color:s.color}}>{s.value}</div>
                    </div>
                  ))}
                </div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'grid',gridTemplateColumns:complianceScope==='property'?'90px 1fr 1fr 1fr 1fr 100px 60px':'90px 1.5fr 1fr 1fr 100px 60px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',gap:8}}>
                    <span>Source</span>{complianceScope==='property'&&<span>Property</span>}
                    <span>Type</span><span>Issued</span><span>Expires</span><span>Status</span><span></span>
                  </div>
                  {scoped.length===0?(
                    <div style={{textAlign:'center',padding:60,color:'#98A2B3'}}>
                      <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No {complianceScope} compliance records yet</div>
                      <div style={{fontSize:13}}>{complianceScope==='property'?'Track certificates you collect from landlords for each property, with automatic expiry alerts.':'Track what your agency needs to legally operate — CMP, redress scheme, insurance, and more.'}</div>
                    </div>
                  ):scoped.map((c:any)=>{
                    const status = complianceStatus(c.expiry_date)
                    return (
                      <div key={c._kind+c.id} style={{display:'grid',gridTemplateColumns:complianceScope==='property'?'90px 1fr 1fr 1fr 1fr 100px 60px':'90px 1.5fr 1fr 1fr 100px 60px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                        <span style={{fontSize:11,fontWeight:600,padding:'2px 8px',borderRadius:20,background:c._kind==='long'?'#EAF3FC':'#ECFDF3',color:c._kind==='long'?'#1D4E89':'#067647',justifySelf:'start'}}>{c._kind==='long'?'Long let':'Short stay'}</span>
                        {complianceScope==='property'&&<span style={{fontSize:13,fontWeight:500,color:'#323338'}}>{(c._kind==='long'?c.pm_properties?.name:c.properties?.name)??'—'}</span>}
                        <span style={{fontSize:13,color:'#344054'}}>{c.type}</span>
                        <span style={{fontSize:13,color:'#667085'}}>{c.issued_date||'—'}</span>
                        <span style={{fontSize:13,color:'#667085'}}>{c.expiry_date||'—'}</span>
                        <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:20,background:complianceStatusColor[status]+'18',color:complianceStatusColor[status],textAlign:'center'}}>{status}</span>
                        <button onClick={()=>{setComplianceKind(c._kind==='long'?'long':'short');setComplianceForm({scope:c.property_id?'property':'business',property_id:c.property_id??'',type:c.type??'',reference:c.reference??'',issued_date:c.issued_date??'',expiry_date:c.expiry_date??'',notes:c.notes??''});setComplianceEditId(c.id);setShowAddCompliance(true)}} style={{padding:'4px 8px',borderRadius:6,border:'1px solid #2F6DB5',background:'#fff',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#2F6DB5',marginRight:6}}>Edit</button><button onClick={()=>del(c._kind==='long'?'pm_compliance':'str_compliance',c.id,c._kind==='long'?setComplianceRecords:setStrCompliance)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
                      </div>
                    )
                  })}
                </div>
              </>)
            })()}
          </div>
        )}

        {tab==='Documents'&&(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {documents.length===0?<div style={{textAlign:'center',padding:80,color:'#98A2B3',fontSize:14}}>No documents yet</div>:
            documents.map(d=>(
              <div key={d.id} style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:'16px 20px',display:'flex',alignItems:'center',gap:16}}>
                <div style={{width:40,height:40,borderRadius:10,background:'#F2F4F7',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#667085" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontWeight:600,fontSize:14,color:'#323338'}}>{d.name}</div>
                  <div style={{fontSize:12,color:'#667085',textTransform:'capitalize',marginTop:2}}>{d.type}{d.pm_properties?` · ${d.pm_properties.name}`:''}</div>
                </div>
                <a href={d.url||d.file_url} target="_blank" rel="noreferrer" style={{padding:'7px 14px',borderRadius:8,border:'1px solid #D0D5DD',fontSize:13,fontWeight:500,textDecoration:'none',color:'#344054'}}>View</a>
                <span style={{display:'flex',gap:8,alignItems:'center'}}><button onClick={()=>openEdit('document',d)} style={{fontSize:12,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 10px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button><button onClick={()=>del('pm_documents',d.id,setDocuments)} style={{padding:'7px 12px',borderRadius:8,border:'1px solid #FEE2E2',background:'#FFF5F5',color:'#EF4444',fontSize:13,cursor:'pointer',fontFamily:'inherit'}}>Delete</button></span>
              </div>
            ))}
          </div>
        )}


        {tab==='Company SOPs'&&<CompanyDocsPanel category="sop" />}
        {tab==='Contract Templates'&&<CompanyDocsPanel category="contract_template" />}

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
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 130px 110px 90px 90px 90px 70px 30px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,gap:8}}>
                <span>Description</span><span>Vendor</span><span>Category</span><span>Amount</span><span>Date</span><span>Status</span><span></span><span></span>
              </div>
              {expenses.length===0?(<div style={{textAlign:'center' as const,padding:60,color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:12}}>🧾</div><div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No expenses yet</div></div>):expenses.map((e:any)=>(
                <div key={e.id} style={{display:'grid',gridTemplateColumns:'1fr 130px 110px 90px 90px 90px 70px 30px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                  <span style={{fontSize:13,fontWeight:500,color:'#323338'}}>{e.description}{e.is_recurring && <span title="Recurring monthly bill" style={{marginLeft:6,fontSize:11}}>🔁</span>}<button onClick={()=>openExpenseEdit(e)} style={{marginLeft:8,fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'1px 8px',cursor:'pointer',fontFamily:'inherit'}}>Edit</button></span>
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
                      <button onClick={addBankAccount} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{bankEditId?'Save changes':'Add account'}</button>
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
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Account</label><select value={txForm.account} onChange={e=>setTxForm({...txForm,account:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}><option value="">Select account</option>{bankAccounts.map((a:any)=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Amount ({cur()})</label><input value={txForm.amount} onChange={e=>setTxForm({...txForm,amount:e.target.value})} type="number" placeholder="0.00" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Type</label><select value={txForm.type} onChange={e=>setTxForm({...txForm,type:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['Income','Expense'].map(t=><option key={t}>{t}</option>)}</select></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Date</label><input value={txForm.date} onChange={e=>setTxForm({...txForm,date:e.target.value})} type="date" style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}/></div>
                      <div><label style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:4,display:'block'}}>Category</label><select value={txForm.category} onChange={e=>setTxForm({...txForm,category:e.target.value})} style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit',boxSizing:'border-box' as const}}>{['Rent','Maintenance','Utilities','Insurance','Marketing','Other'].map(c=><option key={c}>{c}</option>)}</select></div>
                    </div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={addTransaction} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Add</button>
                      <button onClick={()=>setShowAddTx(false)} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                    </div>
                  </div>
                )}
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'14px 20px',borderBottom:'1px solid #E4E7EC'}}><div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{transactions.length} transactions</div><button onClick={()=>setShowAddTx(true)} style={{padding:'7px 14px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>+ Add</button></div>
                  {transactions.length===0?<div style={{textAlign:'center' as const,padding:40,color:'#98A2B3',fontSize:13}}>No transactions yet</div>:transactions.map((t:any)=>(
                    <div key={t.id} style={{display:'grid',gridTemplateColumns:'1fr 110px 100px 80px 100px 80px',padding:'14px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                      <div><div style={{fontSize:13,fontWeight:500,color:'#323338'}}>{t.description}</div><div style={{fontSize:11,color:'#98A2B3'}}>{t.date}</div></div>
                      <span style={{fontSize:12,color:'#344054'}}>{bankAccounts.find((a:any)=>a.id===t.account_id)?.name||'—'}</span>
                      <span style={{fontSize:13,fontWeight:600,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span>
                      <span style={{fontSize:11,padding:'3px 8px',borderRadius:4,background:t.type==='Income'?'#ECFDF5':'#FEE2E2',color:t.type==='Income'?'#10B981':'#EF4444',fontWeight:600}}>{t.type}</span>
                      <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,display:'inline-block' as const,background:t.status==='Reconciled'?'#ECFDF5':'#FEF3C7',color:t.status==='Reconciled'?'#10B981':'#F59E0B',cursor:'pointer'}} onClick={()=>setTransactionStatus(t.id, t.status==='Reconciled'?'Unreconciled':'Reconciled')}>{t.status}</span>
                      <button onClick={()=>deleteTransaction(t.id)} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',fontFamily:'inherit',color:'#EF4444'}}>×</button>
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
                    <div style={{display:'flex',alignItems:'center',gap:12}}><span style={{fontSize:14,fontWeight:700,color:t.type==='Income'?'#10B981':'#EF4444'}}>{t.type==='Income'?'+':'-'}{cur()}{parseFloat(t.amount).toLocaleString()}</span><button onClick={()=>setTransactionStatus(t.id, 'Reconciled')} style={{padding:'6px 14px',borderRadius:6,border:'none',background:'#2F6DB5',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>✓ Match</button></div>
                  </div>
                ))}
              </div>
            )}
                        {bankingTab==='Cash Flow'&&(
              <CashFlowTab transactions={transactions} />
            )}

          </div>
        )}

        {tab==='Reports'&&(() => {
          const year = new Date().getFullYear()
          const thisMonthKey = new Date().toISOString().slice(0,7)
          const pnlByMonth = Array.from({length:12},(_,i)=>{
            const monthKey = `${year}-${String(i+1).padStart(2,'0')}`
            const income = payments.filter((p:any)=>p.status==='paid' && p.due_date?.startsWith(monthKey)).reduce((s:number,p:any)=>s+(parseFloat(p.amount)||0),0)
            const propertyCosts = expenses.filter((e:any)=>e.category==='Property' && e.date?.startsWith(monthKey)).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
            const allExpenses = expenses.filter((e:any)=>e.date?.startsWith(monthKey)).reduce((s:number,e:any)=>s+(parseFloat(e.amount)||0),0)
            return { month: monthKey, income, propertyCosts, allExpenses, net: income-allExpenses }
          })
          const thisMonth = pnlByMonth.find(m=>m.month===thisMonthKey) ?? { income:0, propertyCosts:0, allExpenses:0, net:0 }
          return (
          <div>
            <div style={{background:'linear-gradient(135deg,#EAF3FC,#C9DEF3)',border:'1px solid #C9DEF3',borderRadius:12,padding:24,marginBottom:20,color:'#1D4E89'}}>
              <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase' as const,letterSpacing:'0.08em',opacity:0.6,marginBottom:6}}>NET PROFIT · THIS MONTH</div>
              <div style={{fontSize:36,fontWeight:800}}>{cur()}{thisMonth.net.toLocaleString()}</div>
              <div style={{fontSize:13,opacity:0.6,marginTop:4}}>{cur()}{thisMonth.income.toLocaleString()} income · {cur()}{thisMonth.allExpenses.toLocaleString()} costs</div>
            </div>
            <div style={{display:'flex',gap:8,marginBottom:20,justifyContent:'space-between',alignItems:'center'}}>
              <div style={{display:'flex',gap:8}}>
                {['P&L','Cash Flow','Forecast'].map(t=>(
                  <button key={t} onClick={()=>setReportTab(t)} style={{padding:'7px 16px',borderRadius:8,border:'1px solid '+(reportTab===t?'#323338':'#E4E7EC'),background:reportTab===t?'#2F6DB5':'#fff',color:reportTab===t?'#fff':'#344054',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{t}</button>
                ))}
              </div>
              {reportTab==='P&L'&&<button onClick={()=>downloadCsv(`property-management-pl-${year}.csv`, pnlByMonth.map(row=>({
                Month: row.month, Income: row.income, 'Property Costs': row.propertyCosts, Expenses: row.allExpenses, 'Net Profit': row.net,
              })))} style={{padding:'7px 14px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:12,fontWeight:600,color:'#344054',cursor:'pointer',fontFamily:'inherit'}}>⬇ Export CSV</button>}
            </div>

            {reportTab==='P&L'&&(
            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const}}>
                <span>Month</span><span>Income</span><span>Property Costs</span><span>Expenses</span><span>Net Profit</span>
              </div>
              {pnlByMonth.map((row,i)=>(
                <div key={row.month} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'12px 20px',borderBottom:'1px solid #F2F4F7',fontSize:13,color:'#344054'}}>
                  <span>{['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][i]} {year}</span>
                  <span style={{color:'#10B981'}}>{cur()}{row.income.toLocaleString()}</span>
                  <span style={{color:'#EF4444'}}>{cur()}{row.propertyCosts.toLocaleString()}</span>
                  <span style={{color:'#F59E0B'}}>{cur()}{row.allExpenses.toLocaleString()}</span>
                  <span style={{fontWeight:600}}>{cur()}{row.net.toLocaleString()}</span>
                </div>
              ))}
            </div>
            )}

            {reportTab==='Cash Flow'&&(() => {
              const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
              let cumulative = 0
              const cfData = months.map((m,i) => {
                const monthTx = transactions.filter((t:any) => {
                  if (!t.date) return false
                  const d = new Date(t.date)
                  return d.getMonth() === i && d.getFullYear() === year
                })
                const moneyIn = monthTx.filter((t:any)=>t.type==='Income').reduce((s:number,t:any)=>s+(parseFloat(t.amount)||0),0)
                const moneyOut = monthTx.filter((t:any)=>t.type==='Expense').reduce((s:number,t:any)=>s+(parseFloat(t.amount)||0),0)
                const net = moneyIn - moneyOut
                cumulative += net
                return { m, moneyIn, moneyOut, net, cumulative }
              })
              const maxVal = Math.max(1, ...cfData.map(d=>d.moneyIn))
              return (
              <div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,marginBottom:16}}>
                  <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>Cash Flow ({year})</div>
                  <div style={{fontSize:11,color:'#98A2B3',marginBottom:16}}>Real money in/out, from Banking transactions dated this year.</div>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(12,1fr)',gap:4,alignItems:'flex-end',height:120,marginBottom:8}}>
                    {cfData.map(d=>(
                      <div key={d.m} style={{display:'flex',flexDirection:'column' as const,alignItems:'center',gap:4}}>
                        <div style={{width:'100%',background:'#89CFF033',borderRadius:'4px 4px 0 0',height:Math.max(4,(d.moneyIn/maxVal)*80),minHeight:4}}/>
                        <div style={{fontSize:10,color:'#98A2B3'}}>{d.m}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr 1fr',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const}}>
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
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:32,textAlign:'center' as const,color:'#98A2B3'}}>
                <div style={{fontSize:32,marginBottom:12}}>🔮</div>
                <div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>Revenue Forecast</div>
                <div style={{fontSize:13}}>Add more transaction history to generate a 12-month forecast.</div>
              </div>
            )}
          </div>
          )
        })()}


        {tab==='Owner Reports'&&(
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16,marginBottom:20}}>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #E4E7EC',padding:24}}>
                <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}><span style={{fontSize:16}}>💰</span><span style={{fontSize:12,color:'#667085'}}>Rent Collected</span></div>
                <div style={{fontSize:32,fontWeight:800,color:'#323338',marginBottom:4}}>{cur()}{totalCollected.toLocaleString()}</div>
                <div style={{fontSize:12,color:'#98A2B3'}}>{payments.filter((p:any)=>p.status==='paid').length} payments</div>
                <svg viewBox="0 0 200 50" style={{width:'100%',marginTop:12}}>{(()=>{
                  const sorted=[...payments].filter((p:any)=>p.status==='paid').sort((a:any,b:any)=>(a.due_date||'').localeCompare(b.due_date||''))
                  const n=7, chunk=Math.max(1,Math.ceil(sorted.length/n)); let cum=0
                  const vals=Array.from({length:n},(_,i)=>{cum+=sorted.slice(i*chunk,(i+1)*chunk).reduce((s:number,p:any)=>s+(parseFloat(p.amount)||0),0);return cum})
                  const max=Math.max(1,...vals); const pts=vals.map((v,i)=>`${5+i*31.6},${45-(v/max)*39}`).join(' ')
                  const [lastX,lastY]=pts.split(' ').pop()!.split(',')
                  return (<><polyline points={pts} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><circle cx={lastX} cy={lastY} r="3" fill="#10B981"/></>)
                })()}</svg>
              </div>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #E4E7EC',padding:24}}>
                <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}><span style={{fontSize:16}}>🏠</span><span style={{fontSize:12,color:'#667085'}}>Properties</span></div>
                <div style={{fontSize:32,fontWeight:800,color:'#323338',marginBottom:4}}>{properties.length}</div>
                <div style={{fontSize:12,color:'#98A2B3'}}>{units.length} units</div>
                <svg viewBox="0 0 200 50" style={{width:'100%',marginTop:12}}>{(()=>{
                  const sorted=[...properties].sort((a:any,b:any)=>(a.created_at||'').localeCompare(b.created_at||''))
                  const n=7, chunk=Math.max(1,Math.ceil(sorted.length/n)); let cum=0
                  const vals=Array.from({length:n},(_,i)=>{cum+=sorted.slice(i*chunk,(i+1)*chunk).length;return cum})
                  const max=Math.max(1,...vals); const pts=vals.map((v,i)=>`${5+i*31.6},${45-(v/max)*39}`).join(' ')
                  return <polyline points={pts} fill="none" stroke="#2F6DB5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                })()}</svg>
              </div>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #FEE2E2',padding:24}}>
                <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}><span style={{fontSize:16}}>⚠️</span><span style={{fontSize:12,color:'#667085'}}>Arrears</span></div>
                <div style={{fontSize:32,fontWeight:800,color:'#EF4444',marginBottom:4}}>{cur()}{arrears.toLocaleString()}</div>
                <div style={{fontSize:12,color:'#98A2B3'}}>{payments.filter((p:any)=>p.status==='overdue').length} overdue</div>
                <svg viewBox="0 0 200 50" style={{width:'100%',marginTop:12}}>{(()=>{
                  const sorted=[...payments].filter((p:any)=>p.status==='overdue').sort((a:any,b:any)=>(a.due_date||'').localeCompare(b.due_date||''))
                  const n=7, chunk=Math.max(1,Math.ceil(sorted.length/n)); let cum=0
                  const vals=Array.from({length:n},(_,i)=>{cum+=sorted.slice(i*chunk,(i+1)*chunk).reduce((s:number,p:any)=>s+(parseFloat(p.amount)||0),0);return cum})
                  const max=Math.max(1,...vals); const pts=vals.map((v,i)=>`${5+i*31.6},${25-(v/max)*20}`).join(' ')
                  return <polyline points={pts} fill="none" stroke="#FCA5A5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 3"/>
                })()}</svg>
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:20}}>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #E4E7EC',padding:24,display:'flex',flexDirection:'column',alignItems:'center'}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:20,alignSelf:'flex-start'}}>Collection Rate</div>
                <svg viewBox="0 0 200 120" style={{width:'100%',maxWidth:200}}>
                  <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#F3F4F6" strokeWidth="20" strokeLinecap="round"/>
                  {(()=>{
                    const pct = payments.length>0?Math.round(payments.filter((p:any)=>p.status==='paid').length/payments.length*100):0
                    const theta = (180*(1-Math.min(100,Math.max(0,pct))/100))*(Math.PI/180)
                    const endX = (100+80*Math.cos(theta)).toFixed(1)
                    const endY = (100-80*Math.sin(theta)).toFixed(1)
                    const largeArc = pct>50?1:0
                    return <path d={`M 20 100 A 80 80 0 ${largeArc} 1 ${endX} ${endY}`} fill="none" stroke="#10B981" strokeWidth="20" strokeLinecap="round"/>
                  })()}
                  <text x="100" y="95" fontSize="22" fontWeight="800" fill="#2F6DB5" textAnchor="middle">{payments.length>0?Math.round(payments.filter((p:any)=>p.status==='paid').length/payments.length*100):0}%</text>
                  <text x="100" y="115" fontSize="10" fill="#98A2B3" textAnchor="middle">collection rate</text>
                </svg>
              </div>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #E4E7EC',padding:24}}>
                <div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:16}}>Owner vs Management Split</div>
                <div style={{display:'flex',flexDirection:'column',gap:12}}>
                  <div><div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}><span style={{fontSize:13,color:'#667085'}}>Owner (80%)</span><span style={{fontSize:13,fontWeight:600,color:'#10B981'}}>{cur()}{Math.round(totalCollected*0.8).toLocaleString()}</span></div><div style={{height:8,background:'#F3F4F6',borderRadius:4}}><div style={{height:'100%',background:'#10B981',borderRadius:4,width:'80%'}}></div></div></div>
                  <div><div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}><span style={{fontSize:13,color:'#667085'}}>Management (20%)</span><span style={{fontSize:13,fontWeight:600,color:'#2F6DB5'}}>{cur()}{Math.round(totalCollected*0.2).toLocaleString()}</span></div><div style={{height:8,background:'#F3F4F6',borderRadius:4}}><div style={{height:'100%',background:'#2F6DB5',borderRadius:4,width:'20%'}}></div></div></div>
                </div>
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #E4E7EC',padding:24}}>
                <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,letterSpacing:'0.06em',marginBottom:14}}>Upcoming Payments Due</div>
                {payments.filter((p:any)=>p.status==='pending').length===0?(<div style={{color:'#98A2B3',fontSize:13}}>No pending payments</div>):payments.filter((p:any)=>p.status==='pending').slice(0,4).map((p:any)=>(<div key={p.id} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid #F2F4F7',fontSize:13}}><span style={{color:'#323338',fontWeight:500}}>{p.pm_tenants?.name??'Tenant'}</span><span style={{color:'#F59E0B',fontWeight:600}}>{cur()}{(p.amount??0).toLocaleString()}</span></div>))}
              </div>
              <div style={{background:'#fff',borderRadius:14,border:'1px solid #E4E7EC',padding:24}}>
                <div style={{fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,letterSpacing:'0.06em',marginBottom:14}}>Recent Finance</div>
                {payments.filter((p:any)=>p.status==='paid').slice(0,4).map((p:any)=>(<div key={p.id} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid #F2F4F7',fontSize:13}}><span style={{color:'#323338'}}>{p.pm_tenants?.name??'Tenant'} — rent</span><span style={{color:'#10B981',fontWeight:600}}>+{cur()}{(p.amount??0).toLocaleString()}</span></div>))}
                {payments.filter((p:any)=>p.status==='paid').length===0&&<div style={{color:'#98A2B3',fontSize:13}}>No recent payments</div>}
              </div>
            </div>
          </div>
        )}

        {tab==='Statements'&&(() => {
          const today = new Date().toISOString().slice(0,10)
          const totalPaid = landlordPayments.filter((p:any)=>p.paid_date).reduce((s:number,p:any)=>s+(parseFloat(p.amount)||0),0)
          const overdueCount = landlordPayments.filter((p:any)=>!p.paid_date && p.due_date && p.due_date < today).length
          const onTimeCount = landlordPayments.filter((p:any)=>p.paid_date && p.due_date && p.paid_date <= p.due_date).length
          const lateCount = landlordPayments.filter((p:any)=>p.paid_date && p.due_date && p.paid_date > p.due_date).length
          function statusFor(p:any) {
            if (!p.paid_date) return p.due_date && p.due_date < today ? {label:'Overdue',bg:'#FEE2E2',color:'#EF4444'} : {label:'Pending',bg:'#FEF3C7',color:'#D97706'}
            if (p.due_date && p.paid_date > p.due_date) return {label:'Paid Late',bg:'#FEF3C7',color:'#D97706'}
            return {label:'Paid On Time',bg:'#D1FAE5',color:'#059669'}
          }
          return (
          <div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:20}}>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}><div style={{fontSize:24,fontWeight:700,color:'#323338'}}>{cur()}{totalPaid.toLocaleString()}</div><div style={{fontSize:12,color:'#667085',marginTop:4}}>Total Paid to Landlords</div></div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}><div style={{fontSize:24,fontWeight:700,color:'#059669'}}>{onTimeCount}</div><div style={{fontSize:12,color:'#667085',marginTop:4}}>Paid On Time</div></div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:20,textAlign:'center'}}><div style={{fontSize:24,fontWeight:700,color:'#D97706'}}>{lateCount}</div><div style={{fontSize:12,color:'#667085',marginTop:4}}>Paid Late</div></div>
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #FEE2E2',padding:20,textAlign:'center'}}><div style={{fontSize:24,fontWeight:700,color:'#EF4444'}}>{overdueCount}</div><div style={{fontSize:12,color:'#667085',marginTop:4}}>Overdue</div></div>
            </div>

            <div style={{display:'flex',justifyContent:'flex-end',marginBottom:16}}>
              <button onClick={()=>{setEditingPaymentId(null);setLpForm({landlord_id:'',property_id:'',category:'Rent Share',amount:'',due_date:'',paid_date:'',notes:'',receipt_url:'',show_partner:false});setShowAddLandlordPayment(true)}} style={{background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,padding:'9px 18px',fontSize:14,fontWeight:500,cursor:'pointer'}}>+ Add Payment to Landlord</button>
            </div>

            {showAddLandlordPayment&&(
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #2F6DB5',padding:24,marginBottom:20}}>
                <h3 style={{fontSize:15,fontWeight:600,color:'#323338',margin:'0 0 16px'}}>{editingPaymentId?'Edit Payment':'Add Payment to Landlord'}</h3>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
                  <div><label style={lbl}>Landlord</label><select style={inp} value={lpForm.landlord_id} onChange={e=>setLpForm({...lpForm,landlord_id:e.target.value})}><option value="">Select landlord…</option>{landlords.map((l:any)=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
                  <div><label style={lbl}>Property</label><select style={inp} value={lpForm.property_id} onChange={e=>setLpForm({...lpForm,property_id:e.target.value})}><option value="">Select property…</option>{properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                  <div><label style={lbl}>Category</label><select style={inp} value={lpForm.category} onChange={e=>setLpForm({...lpForm,category:e.target.value})}>{['Rent Share','Utility Bill','Maintenance Reimbursement','Other'].map(c=><option key={c}>{c}</option>)}</select></div>
                  <div><label style={lbl}>Amount ({cur()})</label><input type="number" style={inp} value={lpForm.amount} onChange={e=>setLpForm({...lpForm,amount:e.target.value})} placeholder="0.00"/></div>
                  <div><label style={lbl}>Due Date</label><input type="date" style={inp} value={lpForm.due_date} onChange={e=>setLpForm({...lpForm,due_date:e.target.value})}/></div>
                  <div><label style={lbl}>Paid Date (leave blank if not yet paid)</label><input type="date" style={inp} value={lpForm.paid_date} onChange={e=>setLpForm({...lpForm,paid_date:e.target.value})}/></div>
                  <div style={{gridColumn:'span 2'}}><label style={lbl}>Notes</label><input style={inp} value={lpForm.notes} onChange={e=>setLpForm({...lpForm,notes:e.target.value})} placeholder="Optional"/></div>
                  <div style={{gridColumn:'span 2'}}><FileUpload label="Receipt (photo or PDF)" value={lpForm.receipt_url} onChange={url=>setLpForm({...lpForm,receipt_url:url})} folder="landlord-payment-receipts" /></div>
                  <label style={{gridColumn:'span 2',fontSize:13,color:'#344054',display:'flex',gap:8,alignItems:'center',cursor:'pointer'}}><input type="checkbox" checked={!!lpForm.show_partner} onChange={e=>setLpForm({...lpForm,show_partner:e.target.checked})}/> Show to partners linked to this property (they see the amount, dates and receipt, never the landlord's details)</label>
                </div>
                <div style={{display:'flex',gap:8}}>
                  <button onClick={async ()=>{
                    if(!lpForm.landlord_id||!lpForm.amount)return
                    const {data:{user}}=await supabase.auth.getUser()
                    const accountId = user ? await getAccountId(user) : undefined
                    const payload={...lpForm,amount:parseFloat(lpForm.amount),due_date:lpForm.due_date||null,paid_date:lpForm.paid_date||null,receipt_url:lpForm.receipt_url||null}
                    const {error}=editingPaymentId
                      ? await supabase.from('pm_landlord_payments').update(payload).eq('id',editingPaymentId)
                      : await supabase.from('pm_landlord_payments').insert([{...payload,user_id:accountId}])
                    if(error){alert(error.message);return}
                    setLpForm({landlord_id:'',property_id:'',category:'Rent Share',amount:'',due_date:'',paid_date:'',notes:'',receipt_url:'',show_partner:false});setEditingPaymentId(null);setShowAddLandlordPayment(false);await loadAll()
                  }} style={{padding:'9px 20px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Save</button>
                  <button onClick={()=>{setShowAddLandlordPayment(false);setEditingPaymentId(null);setLpForm({landlord_id:'',property_id:'',category:'Rent Share',amount:'',due_date:'',paid_date:'',notes:'',receipt_url:'',show_partner:false})}} style={{padding:'9px 20px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
                </div>
              </div>
            )}

            <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 110px 90px 90px 90px 120px 60px 90px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase',gap:8}}>
                <span>Landlord</span><span>Property</span><span>Category</span><span>Amount</span><span>Due</span><span>Paid</span><span>Status</span><span>Receipt</span><span></span>
              </div>
              {landlordPayments.length===0?(<div style={{textAlign:'center',padding:60,color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:12}}>💷</div><div style={{fontSize:15,fontWeight:600,color:'#323338',marginBottom:6}}>No landlord payments logged yet</div><div style={{fontSize:13}}>Track rent shares and bills you pay to each landlord.</div></div>):landlordPayments.map((p:any)=>{
                const s=statusFor(p)
                return (
                <div key={p.id} style={{display:'grid',gridTemplateColumns:'1fr 1fr 110px 90px 90px 90px 120px 60px 90px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                  <span style={{fontSize:13,fontWeight:500,color:'#323338'}}>{p.pm_landlords?.name??'—'}</span>
                  <span style={{fontSize:13,color:'#344054'}}>{p.pm_properties?.name??'—'}{p.show_partner&&<span title="Linked partners can see this payment" style={{marginLeft:6,fontSize:10,fontWeight:700,padding:'2px 6px',borderRadius:4,background:'#EAF1FB',color:'#1B2F6E'}}>Partners</span>}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,background:'#F2F4F7',color:'#344054'}}>{p.category}</span>
                  <span style={{fontSize:13,fontWeight:600,color:'#323338'}}>{cur()}{parseFloat(p.amount).toLocaleString()}</span>
                  <span style={{fontSize:12,color:'#667085'}}>{p.due_date??'—'}</span>
                  <span style={{fontSize:12,color:'#667085'}}>{p.paid_date??'—'}</span>
                  <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:4,background:s.bg,color:s.color,display:'inline-block'}}>{s.label}</span>
                  {p.receipt_url?(
                    <a href={p.receipt_url} target="_blank" rel="noopener noreferrer">
                      <img src={p.receipt_url} alt="Receipt" style={{width:32,height:32,objectFit:'cover',borderRadius:6,border:'1px solid #E4E7EC'}} onError={(e:any)=>{e.target.style.display='none';e.target.nextSibling.style.display='inline'}}/>
                      <span style={{display:'none',fontSize:11,color:'#2F6DB5',textDecoration:'underline'}}>View</span>
                    </a>
                  ):<span style={{fontSize:11,color:'#D0D5DD'}}>—</span>}
                  <div style={{display:'flex',gap:6}}>
                    <button onClick={()=>{
                      setLpForm({landlord_id:p.landlord_id??'',property_id:p.property_id??'',category:p.category??'Rent Share',amount:String(p.amount??''),due_date:p.due_date??'',paid_date:p.paid_date??'',notes:p.notes??'',receipt_url:p.receipt_url??'',show_partner:!!p.show_partner})
                      setEditingPaymentId(p.id)
                      setShowAddLandlordPayment(true)
                    }} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'3px 8px',cursor:'pointer'}}>Edit</button>
                    <button onClick={async ()=>{await supabase.from('pm_landlord_payments').delete().eq('id',p.id);await loadAll()}} style={{padding:'4px 8px',borderRadius:6,border:'none',background:'#FEE2E2',fontSize:11,cursor:'pointer',color:'#EF4444'}}>×</button>
                  </div>
                </div>
                )
              })}
            </div>
          </div>
          )
        })()}

        {tab==='Landlord Reports'&&<LandlordStatements mode="pm" />}

        {tab==='Messages'&&(
          <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:24,maxWidth:700}}>
            <div style={{fontSize:16,fontWeight:700,marginBottom:20}}>Messages</div>
            <div style={{marginBottom:16}}>
              <select
                value={msgLandlord?.id??''}
                onChange={async e=>{
                  const ll=landlords.find((l:any)=>l.id===e.target.value)
                  setMsgLandlord(ll??null)
                  if(!ll){setMessages([]);return}
                  const {data}=await supabase.from('pm_landlord_messages').select('*').eq('landlord_id',ll.id).order('created_at',{ascending:true})
                  setMessages(data??[])
                }}
                style={{width:'100%',padding:'9px 12px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit'}}
              >
                <option value="">Select a landlord to message…</option>
                {landlords.map((l:any)=><option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:12,marginBottom:20,maxHeight:400,overflowY:'auto'}}>
              {!msgLandlord
                ? <div style={{textAlign:'center',padding:40,color:'#98A2B3',fontSize:14}}>Pick a landlord above to see the conversation</div>
                : messages.length===0
                ? <div style={{textAlign:'center',padding:40,color:'#98A2B3',fontSize:14}}>No messages yet</div>
                : messages.map((m:any,i:number)=>{
                  const isMine = m.sender==='staff'||m.sender==='ai'
                  return (
                  <div key={i} style={{display:'flex',gap:10,alignItems:'flex-start',justifyContent:isMine?'flex-end':'flex-start'}}>
                    <div style={{maxWidth:'70%',background:isMine?'#2F6DB5':'#F3F4F6',color:isMine?'#fff':'#323338',borderRadius:10,padding:'10px 14px',fontSize:13}}>
                      <div style={{fontSize:10,opacity:0.7,marginBottom:3,textTransform:'uppercase'}}>{m.sender==='ai'?'AI receptionist':isMine?'You':(msgLandlord?.name??'Landlord')}</div>
                      {parseAttachments(m.attachment_url).length>0&&(
                        <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:m.message?8:4}}>
                          {parseAttachments(m.attachment_url).map((url:string,ai:number)=>(
                            isVideoUrl(url)
                              ? <video key={ai} src={url} controls style={{width:220,maxWidth:'100%',borderRadius:8,display:'block'}}/>
                              : <img key={ai} src={url} alt="attachment" style={{width:220,maxWidth:'100%',borderRadius:8,display:'block',cursor:'pointer',objectFit:'cover'}} onClick={()=>window.open(url,'_blank')}/>
                          ))}
                        </div>
                      )}
                      {m.message&&<div>{m.message}</div>}
                      <div style={{fontSize:11,opacity:0.7,marginTop:4}}>{m.created_at?.slice(0,16)}</div>
                    </div>
                  </div>
                  )
                })
              }
            </div>
            {msgLandlord&&(
              <div>
                {msgAttachments.length>0&&(
                  <div style={{marginBottom:8,display:'flex',flexWrap:'wrap',gap:10}}>
                    {msgAttachments.map((url,ai)=>(
                      <div key={ai} style={{position:'relative'}}>
                        {isVideoUrl(url)
                          ? <video src={url} style={{height:90,width:90,objectFit:'cover',borderRadius:6,display:'block'}}/>
                          : <img src={url} alt="preview" style={{height:90,width:90,objectFit:'cover',borderRadius:6,display:'block'}}/>
                        }
                        <button onClick={()=>setMsgAttachments(prev=>prev.filter((_,idx)=>idx!==ai))} style={{position:'absolute',top:-6,right:-6,width:20,height:20,borderRadius:'50%',background:'#EF4444',color:'#fff',border:'2px solid #fff',fontSize:12,lineHeight:'16px',cursor:'pointer'}}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{display:'flex',gap:8}}>
                  <label style={{display:'flex',alignItems:'center',justifyContent:'center',width:42,border:'1px solid #D0D5DD',borderRadius:8,cursor:'pointer',fontSize:16}}>
                    {uploadingMsg?'…':'📎'}
                    <input type="file" accept="image/*,video/*" multiple style={{display:'none'}} onChange={async e=>{
                      const files=Array.from(e.target.files??[])
                      if(!files.length)return
                      setUploadingMsg(true)
                      const urls=await Promise.all(files.map(f=>uploadFile(f,'landlord-messages')))
                      setMsgAttachments(prev=>[...prev,...urls.filter((u):u is string=>!!u)])
                      setUploadingMsg(false)
                      e.target.value=''
                    }}/>
                  </label>
                  <input value={newMsg} onChange={e=>setNewMsg(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')sendLandlordMessage()}} placeholder="Type a message…" style={{flex:1,padding:'10px 14px',border:'1px solid #D0D5DD',borderRadius:8,fontSize:13,fontFamily:'inherit'}}/>
                  <button onClick={sendLandlordMessage} disabled={sendingMsg||uploadingMsg} style={{padding:'10px 20px',background:'#2F6DB5',color:'#fff',border:'none',borderRadius:8,fontSize:13,fontWeight:600,cursor:'pointer',opacity:sendingMsg||uploadingMsg?0.6:1}}>Send</button>
                </div>
              </div>
            )}
          </div>
        )}

        {(tab==='Tenant Checks')&&(() => {
          const CHECK_TYPES = ['Manual','Online','Birth Certificate + NI']
          const rtrStatusColor: Record<string,{bg:string,fg:string}> = {'Unlimited':{bg:'#ECFDF5',fg:'#10B981'},'Time-limited':{bg:'#FFFBEB',fg:'#F59E0B'},'No Right to Rent':{bg:'#FEF2F2',fg:'#EF4444'}}
          const bankStatusColor: Record<string,{bg:string,fg:string}> = {'Passed':{bg:'#ECFDF5',fg:'#10B981'},'Flagged':{bg:'#FFFBEB',fg:'#F59E0B'},'Failed':{bg:'#FEF2F2',fg:'#EF4444'}}
          const editingLease = leases.find((l:any)=>l.id===editingChecksLeaseId)
          const ratio = editingLease ? rentToIncomeRatio(parseFloat(editingLease.monthly_rent)||0, parseFloat(bankCheckForm.declared_income)||0) : null

          return (
          <div>
            <div style={{fontSize:13,color:'#667085',marginBottom:20}}>Right to Rent (Immigration Act 2014) and Bank Statement affordability checks, per lease. Bank statement review is a manual record of what staff checked — it doesn't connect to any bank automatically.</div>

            {!editingChecksLeaseId ? (
              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',overflow:'hidden'}}>
                <div style={{display:'grid',gridTemplateColumns:'1.3fr 1fr 130px 130px 100px',padding:'10px 20px',background:'#F9FAFB',borderBottom:'1px solid #E4E7EC',fontSize:11,fontWeight:600,color:'#667085',textTransform:'uppercase' as const,gap:8}}>
                  <span>Tenant</span><span>Property</span><span>Right to Rent</span><span>Bank Check</span><span></span>
                </div>
                {leases.length===0?(
                  <div style={{textAlign:'center' as const,padding:60,color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:12}}>🛂</div><div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:6}}>No leases yet</div></div>
                ):leases.map((l:any)=>{
                  const rtr = rtrChecks.find((r:any)=>r.lease_id===l.id)
                  const bank = bankChecks.find((b:any)=>b.lease_id===l.id)
                  return (
                    <div key={l.id} style={{display:'grid',gridTemplateColumns:'1.3fr 1fr 130px 130px 100px',padding:'13px 20px',borderBottom:'1px solid #F2F4F7',alignItems:'center',gap:8}}>
                      <span style={{fontSize:13,fontWeight:500,color:'#323338'}}>{l.pm_tenants?.name??'—'}</span>
                      <span style={{fontSize:12,color:'#667085'}}>{l.pm_properties?.name??'—'}</span>
                      {rtr ? <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:20,background:rtrStatusColor[rtr.status]?.bg,color:rtrStatusColor[rtr.status]?.fg,width:'fit-content'}}>{rtr.status}</span> : <span style={{fontSize:12,color:'#98A2B3'}}>Not checked</span>}
                      {bank ? <span style={{fontSize:11,fontWeight:600,padding:'3px 8px',borderRadius:20,background:bankStatusColor[bank.status]?.bg,color:bankStatusColor[bank.status]?.fg,width:'fit-content'}}>{bank.status}</span> : <span style={{fontSize:12,color:'#98A2B3'}}>Not checked</span>}
                      <button onClick={()=>openEditChecks(l.id)} style={{fontSize:11,color:'#2F6DB5',background:'none',border:'1px solid #2F6DB5',borderRadius:6,padding:'4px 10px',cursor:'pointer',fontFamily:'inherit'}}>{rtr||bank?'Edit':'Add Checks'}</button>
                    </div>
                  )
                })}
              </div>
            ) : (
            <div>
              <button onClick={()=>setEditingChecksLeaseId(null)} style={{fontSize:12,color:'#667085',background:'none',border:'none',cursor:'pointer',fontFamily:'inherit',marginBottom:14}}>&larr; Back to list</button>
              <div style={{fontSize:15,fontWeight:700,color:'#323338',marginBottom:2}}>Tenant Checks — {editingLease?.pm_tenants?.name}</div>
              <div style={{fontSize:12,color:'#98A2B3',marginBottom:20}}>{editingLease?.pm_properties?.name}</div>

              {aiReads.length>0&&(
                <div style={{background:'#EAF3FC',border:'1px solid #DCE0FF',borderRadius:12,padding:18,marginBottom:16}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap',marginBottom:10}}>
                    <div style={{fontSize:13,fontWeight:700,color:'#344054'}}>🤖 AI read from the tenant's uploads <span style={{fontWeight:400,color:'#98A2B3'}}>— check it against the documents, you confirm the result</span></div>
                    <button onClick={useAiReads} style={{fontSize:12,fontWeight:600,color:'#fff',background:'#2F6DB5',border:'none',borderRadius:6,padding:'6px 12px',cursor:'pointer',fontFamily:'inherit'}}>{aiReads.every(r=>r.status==='used')?'Fill the form again':'Fill the form from these'}</button>
                  </div>
                  {aiReads.map((r:any)=>{
                    const e = r.extracted || {}
                    const L: Record<string,string> = {tenant_id:'Photo ID',right_to_rent:'Right to rent',income:'Proof of income',bank_statement:'Bank statements'}
                    const bits = [e.full_name&&`Name: ${e.full_name}`, e.document_type&&e.document_type, e.date_of_birth&&`DOB ${e.date_of_birth}`, e.expiry&&`Expires ${e.expiry}`, e.status&&e.status, e.share_code&&`Share code ${e.share_code}`, e.employer&&`Employer: ${e.employer}`, e.monthly_income!=null&&`Income ${cur()}${e.monthly_income}/month`, e.statement_start&&`Statements ${e.statement_start} to ${e.statement_end??'?'}`, e.overdraft_seen===true&&'Overdraft seen', e.bounced_payments_seen===true&&'Bounced payments seen', e.gambling_seen===true&&'Gambling seen', e.income_regular===false&&'Income not regular'].filter(Boolean)
                    return <div key={r.id} style={{fontSize:12,color:'#344054',padding:'5px 0',borderTop:'1px solid #DCE0FF'}}><b>{L[r.category]??r.category}</b> · {bits.length?bits.join(' · '):'Nothing could be read, check the file by hand'}</div>
                  })}
                </div>
              )}

              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:22,marginBottom:16}}>
                <div style={{fontSize:14,fontWeight:700,color:'#323338',marginBottom:16}}>🛂 Right to Rent</div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12,marginBottom:12}}>
                  <div><label style={lbl}>Full Name</label><input style={inp} value={rtrForm.full_name} onChange={e=>setRtrForm({...rtrForm,full_name:e.target.value})}/></div>
                  <div><label style={lbl}>Date of Birth</label><input type="date" style={inp} value={rtrForm.date_of_birth} onChange={e=>setRtrForm({...rtrForm,date_of_birth:e.target.value})}/></div>
                  <div><label style={lbl}>Current Address</label><input style={inp} value={rtrForm.current_address} onChange={e=>setRtrForm({...rtrForm,current_address:e.target.value})}/></div>
                  <div><label style={lbl}>Check Type</label><select style={inp} value={rtrForm.check_type} onChange={e=>setRtrForm({...rtrForm,check_type:e.target.value})}>{CHECK_TYPES.map(c=><option key={c}>{c}</option>)}</select></div>
                  {rtrForm.check_type==='Manual'&&<div><label style={lbl}>Document Type</label><input style={inp} placeholder="e.g. Passport, BRP, Visa" value={rtrForm.document_type} onChange={e=>setRtrForm({...rtrForm,document_type:e.target.value})}/></div>}
                  {rtrForm.check_type==='Online'&&<div><label style={lbl}>Share Code</label><input style={inp} placeholder="e.g. W2G 4Q7 R2X" value={rtrForm.share_code} onChange={e=>setRtrForm({...rtrForm,share_code:e.target.value})}/></div>}
                  {rtrForm.check_type==='Birth Certificate + NI'&&<div><label style={lbl}>National Insurance Number</label><input style={inp} value={rtrForm.ni_number} onChange={e=>setRtrForm({...rtrForm,ni_number:e.target.value})}/></div>}
                  <div><label style={lbl}>Status</label><select style={inp} value={rtrForm.status} onChange={e=>setRtrForm({...rtrForm,status:e.target.value})}><option>Unlimited</option><option>Time-limited</option><option>No Right to Rent</option></select></div>
                  <div><label style={lbl}>Check Date</label><input type="date" style={inp} value={rtrForm.check_date} onChange={e=>setRtrForm({...rtrForm,check_date:e.target.value})}/></div>
                  <div><label style={lbl}>Checked By</label><input style={inp} value={rtrForm.checked_by} onChange={e=>setRtrForm({...rtrForm,checked_by:e.target.value})}/></div>
                  {rtrForm.status==='Time-limited'&&<div><label style={lbl}>Re-check Due Date *</label><input type="date" style={inp} value={rtrForm.recheck_date} onChange={e=>setRtrForm({...rtrForm,recheck_date:e.target.value})}/></div>}
                  <div style={{gridColumn:'span 2'}}><FileUpload label="Document / Check Evidence" value={rtrForm.document_url} onChange={url=>setRtrForm({...rtrForm,document_url:url})} folder="pm-rtr-checks" /></div>
                </div>
                {rtrForm.status==='Time-limited'&&!rtrForm.recheck_date&&<div style={{fontSize:12,color:'#F59E0B',marginBottom:8}}>⚠ Time-limited right to rent requires a re-check date before this permission expires.</div>}
                <div><label style={lbl}>Notes</label><textarea style={{...inp,minHeight:60,resize:'vertical' as const}} value={rtrForm.notes} onChange={e=>setRtrForm({...rtrForm,notes:e.target.value})}/></div>
              </div>

              <div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:22,marginBottom:16}}>
                <div style={{fontSize:14,fontWeight:700,color:'#323338',marginBottom:16}}>🏦 Bank Statement Check</div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12,marginBottom:14}}>
                  <div><label style={lbl}>Statement Start</label><input type="date" style={inp} value={bankCheckForm.statement_start} onChange={e=>setBankCheckForm({...bankCheckForm,statement_start:e.target.value})}/></div>
                  <div><label style={lbl}>Statement End</label><input type="date" style={inp} value={bankCheckForm.statement_end} onChange={e=>setBankCheckForm({...bankCheckForm,statement_end:e.target.value})}/></div>
                  <div><label style={lbl}>Declared Monthly Income ({cur()})</label><input type="number" style={inp} value={bankCheckForm.declared_income} onChange={e=>setBankCheckForm({...bankCheckForm,declared_income:e.target.value})}/></div>
                </div>

                {ratio && (
                  <div style={{marginBottom:16}}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
                      <span style={{fontSize:12,color:'#667085'}}>Rent-to-Income Ratio (rent {cur()}{editingLease?.monthly_rent})</span>
                      <span style={{fontSize:12,fontWeight:600,color:ratio.withinGuideline?'#10B981':'#EF4444'}}>{ratio.pct}% — {ratio.withinGuideline?'within guideline (max ~40%)':'above guideline (max ~40%)'}</span>
                    </div>
                    <div style={{height:8,background:'#F3F4F6',borderRadius:4,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(ratio.pct,100)+'%',background:ratio.withinGuideline?'#10B981':'#EF4444'}}/></div>
                  </div>
                )}

                <div style={{marginBottom:14,background:'#EAF3FC',border:'1px solid #DCE0FF',borderRadius:10,padding:16}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:bankCheckForm.ai_assessment?10:0}}>
                    <div style={{fontSize:12,fontWeight:600,color:'#344054'}}>🤖 AI Affordability Opinion <span style={{fontWeight:400,color:'#98A2B3'}}>— advisory only, not a decision</span></div>
                    <button onClick={()=>generateAssessment(parseFloat(editingLease?.monthly_rent)||0)} disabled={generatingAssessment||!bankCheckForm.declared_income} style={{fontSize:11,fontWeight:600,color:'#fff',background:'#2F6DB5',border:'none',borderRadius:6,padding:'5px 12px',cursor:'pointer',fontFamily:'inherit',opacity:generatingAssessment||!bankCheckForm.declared_income?0.6:1}}>{generatingAssessment?'Thinking…':bankCheckForm.ai_assessment?'Regenerate':'Generate Opinion'}</button>
                  </div>
                  {!bankCheckForm.declared_income&&<div style={{fontSize:11,color:'#98A2B3'}}>Add declared monthly income above first.</div>}
                  {bankCheckForm.ai_assessment&&(
                    <div>
                      <div style={{fontSize:12,color:'#344054',whiteSpace:'pre-wrap' as const,lineHeight:1.6}}>{bankCheckForm.ai_assessment}</div>
                      <div style={{fontSize:10,color:'#98A2B3',marginTop:8}}>Generated {bankCheckForm.ai_assessment_generated_at?new Date(bankCheckForm.ai_assessment_generated_at).toLocaleString():''} — staff makes the final call, this doesn't set Status automatically.</div>
                    </div>
                  )}
                </div>

                <div style={{marginBottom:14}}>
                  <div style={{fontSize:12,fontWeight:600,color:'#344054',marginBottom:8}}>Red Flags Checked</div>
                  <div style={{display:'flex',flexDirection:'column' as const,gap:6}}>
                    {[['income_regular','Income deposits regular and matching declared employer'],['no_overdraft','No unauthorized overdraft usage'],['no_bounced_payments','No bounced payments / returned direct debits'],['no_gambling_flags','No excessive gambling transactions']].map(([key,label])=>(
                      <label key={key} style={{display:'flex',alignItems:'center',gap:8,fontSize:12,color:'#344054',cursor:'pointer'}}>
                        <input type="checkbox" checked={(bankCheckForm as any)[key]} onChange={e=>setBankCheckForm({...bankCheckForm,[key]:e.target.checked})}/>
                        {label}
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12,marginBottom:14}}>
                  <div><label style={lbl}>Status</label><select style={inp} value={bankCheckForm.status} onChange={e=>setBankCheckForm({...bankCheckForm,status:e.target.value})}><option>Passed</option><option>Flagged</option><option>Failed</option></select></div>
                  <div><label style={lbl}>Check Date</label><input type="date" style={inp} value={bankCheckForm.check_date} onChange={e=>setBankCheckForm({...bankCheckForm,check_date:e.target.value})}/></div>
                  <div><label style={lbl}>Checked By</label><input style={inp} value={bankCheckForm.checked_by} onChange={e=>setBankCheckForm({...bankCheckForm,checked_by:e.target.value})}/></div>
                </div>
                <div style={{marginBottom:14}}><FileUpload label="Bank Statement" value={bankCheckForm.document_url} onChange={url=>setBankCheckForm({...bankCheckForm,document_url:url})} folder="pm-bank-checks" /></div>
                <div><label style={lbl}>Notes</label><textarea style={{...inp,minHeight:60,resize:'vertical' as const}} value={bankCheckForm.notes} onChange={e=>setBankCheckForm({...bankCheckForm,notes:e.target.value})}/></div>
              </div>

              <div style={{display:'flex',gap:8}}>
                <button onClick={()=>saveChecks(editingChecksLeaseId)} disabled={savingChecks} style={{padding:'10px 24px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',fontFamily:'inherit',opacity:savingChecks?0.6:1}}>{savingChecks?'Saving…':'Save Checks'}</button>
                <button onClick={()=>setEditingChecksLeaseId(null)} style={{padding:'10px 24px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:13,cursor:'pointer',fontFamily:'inherit',color:'#344054'}}>Cancel</button>
              </div>
            </div>
            )}
          </div>
          )
        })()}
      </div>

      {modal==='propertyType'&&(
        <Modal title="Add property" onClose={()=>{setModal(null);setForm({})}}>
          <div style={{fontSize:14,color:'#344054',marginBottom:16}}>What kind of property is this?</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
            <button onClick={()=>{setForm({});setEditId(null);setModal('property')}} style={{padding:'18px 14px',borderRadius:10,border:'1px solid #2F6DB5',background:'#EAF3FC',color:'#1D4E89',fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit',textAlign:'left'}}>
              Long let<div style={{fontSize:12,fontWeight:400,color:'#344054',marginTop:4}}>Units, landlord, tenant and leases</div>
            </button>
            <button onClick={()=>{setForm({});setEditId(null);setModal('strProperty')}} style={{padding:'18px 14px',borderRadius:10,border:'1px solid #2F6DB5',background:'#ECFDF3',color:'#067647',fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit',textAlign:'left'}}>
              Short stay<div style={{fontSize:12,fontWeight:400,color:'#344054',marginTop:4}}>Nightly rate, channels and guest details</div>
            </button>
          </div>
        </Modal>
      )}

      {modal==='strProperty'&&(
        <Modal title={editId?'Edit Short Stay Property':'Add Short Stay Property'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Aurevo Seacastle"/></div>
            <div><label style={lbl}>Address</label><input style={inp} value={form.address??''} onChange={e=>setForm({...form,address:e.target.value})} placeholder="123 Main Street"/></div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>City</label><input style={inp} value={form.city??''} onChange={e=>setForm({...form,city:e.target.value})}/></div>
              <div><label style={lbl}>Country</label><input style={inp} value={form.country??''} onChange={e=>setForm({...form,country:e.target.value})}/></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Nightly rate ({cur()})</label><input type="number" style={inp} value={form.nightly_rate??''} onChange={e=>setForm({...form,nightly_rate:e.target.value})}/></div>
              <div><label style={lbl}>Max guests</label><input type="number" style={inp} value={form.max_guests??''} onChange={e=>setForm({...form,max_guests:e.target.value})}/></div>
            </div>
            <div style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginTop:8}}>Guest information</div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>WiFi network name</label><input style={inp} value={form.wifi_name??''} onChange={e=>setForm({...form,wifi_name:e.target.value})}/></div>
              <div><label style={lbl}>WiFi password</label><input style={inp} value={form.wifi_password??''} onChange={e=>setForm({...form,wifi_password:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Check-in instructions</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.checkin_instructions??''} onChange={e=>setForm({...form,checkin_instructions:e.target.value})}/></div>
            <div><label style={lbl}>Check-out instructions</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.checkout_instructions??''} onChange={e=>setForm({...form,checkout_instructions:e.target.value})}/></div>
            <div><label style={lbl}>House rules</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.house_rules??''} onChange={e=>setForm({...form,house_rules:e.target.value})}/></div>
            <div style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginTop:8}}>Online check-in</div>
            <label style={{display:'flex',gap:8,alignItems:'center',fontSize:14}}><input type="checkbox" checked={!!form.online_checkin} onChange={e=>setForm({...form,online_checkin:e.target.checked})}/> Email guests a check-in link 3 days before arrival</label>
            <div><label style={lbl}>Security deposit (leave empty for none)</label><input type="number" style={inp} value={form.security_deposit??''} onChange={e=>setForm({...form,security_deposit:e.target.value})}/></div>
            <div><label style={lbl}>Check-in terms (if empty, the house rules are used)</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.checkin_terms??''} onChange={e=>setForm({...form,checkin_terms:e.target.value})}/></div>
            <div style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginTop:8}}>Channel sync (iCal)</div>
            <div><label style={lbl}>Airbnb iCal URL</label><input style={inp} value={form.airbnb_ical_url??''} onChange={e=>setForm({...form,airbnb_ical_url:e.target.value})}/></div>
            <div><label style={lbl}>VRBO iCal URL</label><input style={inp} value={form.vrbo_ical_url??''} onChange={e=>setForm({...form,vrbo_ical_url:e.target.value})}/></div>
            <div><label style={lbl}>Booking.com iCal URL</label><input style={inp} value={form.booking_ical_url??''} onChange={e=>setForm({...form,booking_ical_url:e.target.value})}/></div>
            <div style={{fontSize:12,fontWeight:600,color:'#667085',textTransform:'uppercase',letterSpacing:'0.05em',marginTop:8}}>Smoobu</div>
            <div><label style={lbl}>Smoobu apartment ID</label><input style={inp} value={form.smoobu_apartment_id??''} onChange={e=>setForm({...form,smoobu_apartment_id:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('properties',{...form,security_deposit:form.security_deposit===''||form.security_deposit==null||isNaN(Number(form.security_deposit))?null:Number(form.security_deposit),online_checkin:!!form.online_checkin,nightly_rate:form.nightly_rate===''||form.nightly_rate==null||isNaN(Number(form.nightly_rate))?null:Number(form.nightly_rate),max_guests:form.max_guests===''||form.max_guests==null||isNaN(Number(form.max_guests))?null:parseInt(form.max_guests)})} disabled={saving||!form.name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.name?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add property'}</button>
          </div>
        </Modal>
      )}

      {modal==='property'&&(
        <Modal title={editId?"Edit Property":"Add Property"} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Harbour View Apartments"/></div>
            <div><label style={lbl}>Address</label><input style={inp} value={form.address??''} onChange={e=>setForm({...form,address:e.target.value})} placeholder="123 Main Street"/></div>
            <div><label style={lbl}>Tour link (video or 3D)</label><input style={inp} value={form.tour_url??''} onChange={e=>setForm({...form,tour_url:e.target.value})} placeholder="https://"/></div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>City</label><input style={inp} value={form.city??''} onChange={e=>setForm({...form,city:e.target.value})} placeholder="London"/></div>
              <div><label style={lbl}>Country</label><input style={inp} value={form.country??'United Kingdom'} onChange={e=>setForm({...form,country:e.target.value})}/></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 140px',gap:14}}>
              <div><label style={lbl}>Monthly income (in the property's currency)</label><input type="number" style={inp} value={form.monthly_income??''} onChange={e=>setForm({...form,monthly_income:parseFloat(e.target.value)})} placeholder="0"/></div>
              <div><label style={lbl}>Currency</label><select style={{...inp,cursor:'pointer'}} value={form.currency??'GBP'} onChange={e=>setForm({...form,currency:e.target.value})}>{['GBP','JMD','USD','EUR','AED','CAD'].map(c=><option key={c} value={c}>{c}</option>)}</select></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={{...lbl,display:'inline-flex',alignItems:'center',gap:4}}><BedDouble size={13} color="#667085"/>Bedrooms</label><input style={inp} value={form.bedrooms??''} onChange={e=>setForm({...form,bedrooms:e.target.value})} placeholder="e.g. 2"/></div>
              <div><label style={{...lbl,display:'inline-flex',alignItems:'center',gap:4}}><Bath size={13} color="#667085"/>Bathrooms</label><input style={inp} value={form.bathrooms??''} onChange={e=>setForm({...form,bathrooms:e.target.value})} placeholder="e.g. 1"/></div>
            </div>
            <div>
              <label style={lbl}>Photos</label>
              <PropertyImagePicker urls={parseAttachments(form.image_urls)} onChange={urls=>setForm({...form,image_urls:JSON.stringify(urls)})}/>
            </div>
            <div><label style={lbl}>Property type</label><select style={{...inp,cursor:'pointer'}} value={form.management_type??'Managed'} onChange={e=>setForm({...form,management_type:e.target.value})}>{['Managed','Master-leased','Third-party'].map(o=><option key={o}>{o}</option>)}</select></div>
            <div><label style={lbl}>Landlord / Owner</label>
              <select style={{...inp,cursor:'pointer'}} value={form.owner_id??''} onChange={e=>setForm({...form,owner_id:e.target.value||null})}>
                <option value="">Unassigned</option>
                {landlords.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_properties',form)} disabled={saving||!form.name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.name?0.6:1}}>{saving?'Saving…':editId?'Save Changes':'Add Property'}</button>
          </div>
        </Modal>
      )}

      {showUpgrade && (
        <Modal title="Add more properties" onClose={()=>setShowUpgrade(false)}>
          <div style={{fontSize:14,color:'#344054',lineHeight:1.6,marginBottom:20}}>
            Your plan includes {allowance.limit} properties ({allowance.used} in use). Adding 1 more property is <strong>£12 a month</strong>, added to your NOVOURQ plan and charged pro rata for the rest of this billing period (or from the end of your free trial).
          </div>
          <div style={{display:'flex',gap:10}}>
            <button onClick={()=>setShowUpgrade(false)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={purchaseBlock} disabled={upgrading} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:upgrading?0.6:1}}>{upgrading?'Adding…':'Add 1 property — £12/mo'}</button>
          </div>
        </Modal>
      )}

      {modal==='landlord'&&(
        <Modal title={editId?"Edit Landlord":"Add Landlord"} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Full Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="John Smith"/></div>
            <div><label style={lbl}>Email</label><input type="email" style={inp} value={form.email??''} onChange={e=>setForm({...form,email:e.target.value})} placeholder="john@example.com"/></div>
            <div><label style={lbl}>Phone</label><input style={inp} value={form.phone??''} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+44 7700 000000"/></div>
            <div><label style={lbl}>Address</label><input style={inp} value={form.address??''} onChange={e=>setForm({...form,address:e.target.value})} placeholder="123 Main Street, London"/></div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
            <div><label style={lbl}>ID Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.id_type??''} onChange={e=>setForm({...form,id_type:e.target.value})}>
                <option value="">Select…</option>
                <option value="passport">Passport</option>
                <option value="driving_licence">Driving Licence</option>
                <option value="national_id">National ID</option>
              </select>
            </div>
            <FileUpload label="ID Document" value={form.id_url??''} onChange={url=>setForm({...form,id_url:url})} folder="landlord-ids" />
            {editId && (
              <div style={{borderTop:'1px solid #F2F4F7',paddingTop:14,marginTop:4}}>
                <div style={{fontSize:13,fontWeight:600,color:'#344054',marginBottom:8}}>Assigned Properties</div>
                <div style={{border:'1px solid #EAECF0',borderRadius:8,maxHeight:160,overflowY:'auto',padding:4}}>
                  {properties.length===0 && <div style={{padding:10,fontSize:12,color:'#98A2B3'}}>No properties on file.</div>}
                  {properties.map(p=>{
                    const checked = p.owner_id === editId
                    return (
                      <label key={p.id} style={{display:'flex',alignItems:'center',gap:8,padding:'6px 8px',fontSize:13,cursor:'pointer',borderRadius:6}}>
                        <input type="checkbox" checked={checked} onChange={()=>{
                          const currentIds = properties.filter(x=>x.owner_id===editId).map(x=>x.id)
                          const nextIds = checked ? currentIds.filter(id=>id!==p.id) : [...currentIds,p.id]
                          assignPropertiesToLandlord(editId, nextIds)
                        }} />
                        {p.name}{p.owner_id && p.owner_id!==editId ? <span style={{color:'#98A2B3',fontSize:11}}> (assigned to another landlord)</span> : ''}
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            <div style={{borderTop:'1px solid #F2F4F7',paddingTop:14,marginTop:4}}>
              <div style={{fontSize:13,fontWeight:600,color:'#344054',marginBottom:12}}>Bank Details</div>
              <div style={{display:'flex',flexDirection:'column',gap:12}}>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                  <div><label style={lbl}>Bank Name</label><input style={inp} value={form.bank_name??''} onChange={e=>setForm({...form,bank_name:e.target.value})} placeholder="e.g. Barclays" /></div>
                  <div><label style={lbl}>Account Name</label><input style={inp} value={form.account_name??''} onChange={e=>setForm({...form,account_name:e.target.value})} placeholder="Full name on account" /></div>
                </div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                  <div><label style={lbl}>Account Number</label><input style={inp} value={form.account_number??''} onChange={e=>setForm({...form,account_number:e.target.value})} placeholder="12345678" /></div>
                  <div><label style={lbl}>Sort Code</label><input style={inp} value={form.sort_code??''} onChange={e=>setForm({...form,sort_code:e.target.value})} placeholder="00-00-00" /></div>
                </div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                  <div><label style={lbl}>IBAN</label><input style={inp} value={form.iban??''} onChange={e=>setForm({...form,iban:e.target.value})} placeholder="GB00 XXXX 0000 0000 0000 00" /></div>
                  <div><label style={lbl}>SWIFT / BIC</label><input style={inp} value={form.swift??''} onChange={e=>setForm({...form,swift:e.target.value})} placeholder="BARCGB22" /></div>
                </div>
              </div>
            </div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_landlords',form)} disabled={saving||!form.name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.name?0.6:1}}>{saving?'Saving…':editId?'Save Changes':'Add Landlord'}</button>
          </div>
        </Modal>
      )}

      {modal==='tenant'&&(
        <Modal title={editId?"Edit Tenant":"Add Tenant"} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Full Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Jane Doe"/></div>
            <div><label style={lbl}>Email</label><input type="email" style={inp} value={form.email??''} onChange={e=>setForm({...form,email:e.target.value})} placeholder="jane@example.com"/></div>
            <div><label style={lbl}>Phone</label><input style={inp} value={form.phone??''} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+44 7700 000000"/></div>
            <div><label style={lbl}>Company (optional, for corporate tenants)</label><input style={inp} value={form.company??''} onChange={e=>setForm({...form,company:e.target.value})} placeholder="Sample Co Ltd"/></div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Unit</label>
              <select style={{...inp,cursor:'pointer'}} value={form.unit_id??''} onChange={e=>setForm({...form,unit_id:e.target.value})}>
                <option value="">Select unit…</option>
                {units.filter(u=>!form.property_id||u.property_id===form.property_id).map(u=><option key={u.id} value={u.id}>{u.unit_number}</option>)}
              </select>
            </div>
            <div><label style={lbl}>ID Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.id_type??''} onChange={e=>setForm({...form,id_type:e.target.value})}>
                <option value="">Select…</option>
                <option value="passport">Passport</option>
                <option value="driving_licence">Driving Licence</option>
                <option value="national_id">National ID</option>
              </select>
            </div>
            <FileUpload label="ID Document" value={form.id_url??''} onChange={url=>setForm({...form,id_url:url})} folder="tenant-ids" />
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_tenants',form)} disabled={saving||!form.name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.name?0.6:1}}>{saving?'Saving…':editId?'Save Changes':'Add Tenant'}</button>
          </div>
        </Modal>
      )}

      {modal==='unit'&&(
        <Modal title={editId?"Edit Unit":"Add Unit"} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Building (optional)</label>
              <select style={{...inp,cursor:'pointer'}} value={form.building_id??''} onChange={e=>setForm({...form,building_id:e.target.value})}>
                <option value="">None</option>
                {buildings.map((b:any)=><option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Unit Number *</label><input style={inp} value={form.unit_number??''} onChange={e=>setForm({...form,unit_number:e.target.value})} placeholder="e.g. 1A, Unit 4, Flat 2"/></div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Monthly Rent ({cur()})</label><input type="number" style={inp} value={form.monthly_rent??''} onChange={e=>setForm({...form,monthly_rent:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Deposit ({cur()})</label><input type="number" style={inp} value={form.deposit??''} onChange={e=>setForm({...form,deposit:parseFloat(e.target.value)})}/></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Lease Start</label><input type="date" style={inp} value={form.lease_start??''} onChange={e=>setForm({...form,lease_start:e.target.value})}/></div>
              <div><label style={lbl}>Lease End</label><input type="date" style={inp} value={form.lease_end??''} onChange={e=>setForm({...form,lease_end:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Status</label>
              <select style={{...inp,cursor:'pointer'}} value={form.status??'vacant'} onChange={e=>setForm({...form,status:e.target.value})}>
                <option value="vacant">Vacant</option><option value="occupied">Occupied</option>
              </select>
            </div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_units',form)} disabled={saving||!form.unit_number||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.unit_number||!form.property_id?0.6:1}}>{saving?'Saving…':editId?'Save Changes':'Add Unit'}</button>
          </div>
        </Modal>
      )}

      {modal==='lease'&&(
        <Modal title={editId?"Edit Lease":"Add Lease"} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Tenant *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.tenant_id??''} onChange={e=>setForm({...form,tenant_id:e.target.value})}>
                <option value="">Select tenant…</option>
                {tenants.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Unit</label>
              <select style={{...inp,cursor:'pointer'}} value={form.unit_id??''} onChange={e=>setForm({...form,unit_id:e.target.value})}>
                <option value="">Select unit…</option>
                {units.map(u=><option key={u.id} value={u.id}>{u.unit_number}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Start Date</label><input type="date" style={inp} value={form.start_date??''} onChange={e=>setForm({...form,start_date:e.target.value})}/></div>
              <div><label style={lbl}>End Date</label><input type="date" style={inp} value={form.end_date??''} onChange={e=>setForm({...form,end_date:e.target.value})}/></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Monthly Rent ({cur()})</label><input type="number" style={inp} value={form.monthly_rent??''} onChange={e=>setForm({...form,monthly_rent:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Deposit ({cur()})</label><input type="number" style={inp} value={form.deposit??''} onChange={e=>setForm({...form,deposit:parseFloat(e.target.value)})}/></div>
            </div>
            <FileUpload label="Tenancy Agreement (PDF)" value={form.document_url??''} onChange={url=>setForm({...form,document_url:url})} folder="lease-documents" />

            {parseFloat(form.deposit)>0 && (
              <div style={{background:'#F9FAFB',borderRadius:10,border:'1px solid #E4E7EC',padding:16}}>
                <div style={{fontSize:13,fontWeight:600,color:'#323338',marginBottom:2}}>🛡️ Deposit Protection</div>
                <div style={{fontSize:11,color:'#98A2B3',marginBottom:12}}>Legally required within 30 days of receiving the deposit.</div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:12}}>
                  <div><label style={lbl}>Scheme</label>
                    <select style={{...inp,cursor:'pointer'}} value={form.deposit_scheme??''} onChange={e=>setForm({...form,deposit_scheme:e.target.value})}>
                      <option value="">Not protected yet</option>
                      <option value="DPS">Deposit Protection Service (DPS)</option>
                      <option value="MyDeposits">MyDeposits</option>
                      <option value="TDS">Tenancy Deposit Scheme (TDS)</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div><label style={lbl}>Scheme Reference</label><input style={inp} value={form.deposit_scheme_ref??''} onChange={e=>setForm({...form,deposit_scheme_ref:e.target.value})}/></div>
                  <div><label style={lbl}>Date Protected</label><input type="date" style={inp} value={form.deposit_protected_date??''} onChange={e=>setForm({...form,deposit_protected_date:e.target.value})}/></div>
                  <div><label style={lbl}>Prescribed Info Given</label>
                    <select style={{...inp,cursor:'pointer'}} value={form.prescribed_info_given?'yes':'no'} onChange={e=>setForm({...form,prescribed_info_given:e.target.value==='yes'})}>
                      <option value="no">Not yet</option>
                      <option value="yes">Yes</option>
                    </select>
                  </div>
                  {form.prescribed_info_given&&<div><label style={lbl}>Date Given</label><input type="date" style={inp} value={form.prescribed_info_date??''} onChange={e=>setForm({...form,prescribed_info_date:e.target.value})}/></div>}
                </div>
              </div>
            )}
          </div>
          <div style={{marginTop:14}}><label style={lbl}>Renewal status</label><input style={inp} value={form.renewal_status??''} onChange={e=>setForm({...form,renewal_status:e.target.value})} placeholder="e.g. Offer sent, Agreed, Notice given"/></div>
            <div style={{marginTop:14}}><label style={lbl}>Renewal notes</label><input style={inp} value={form.renewal_notes??''} onChange={e=>setForm({...form,renewal_notes:e.target.value})}/></div>
            <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_leases',form)} disabled={saving||!form.tenant_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.tenant_id?0.6:1}}>{saving?'Saving…':editId?'Save Changes':'Add Lease'}</button>
          </div>
        </Modal>
      )}

      {modal==='payment'&&(
        <Modal title="Record Payment" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Tenant *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.tenant_id??''} onChange={e=>setForm({...form,tenant_id:e.target.value})}>
                <option value="">Select tenant…</option>
                {tenants.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Amount ({cur()}) *</label><input type="number" style={inp} value={form.amount??''} onChange={e=>setForm({...form,amount:parseFloat(e.target.value)})}/></div>
              <div><label style={lbl}>Due Date</label><input type="date" style={inp} value={form.due_date??''} onChange={e=>setForm({...form,due_date:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Category</label>
              <select style={{...inp,cursor:'pointer'}} value={form.category??'Rent'} onChange={e=>setForm({...form,category:e.target.value})}>
                <option value="Rent">Rent</option><option value="Utilities">Utilities</option><option value="Other">Other</option>
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Method</label>
                <select style={{...inp,cursor:'pointer'}} value={form.method??'bank_transfer'} onChange={e=>setForm({...form,method:e.target.value})}>
                  <option value="bank_transfer">Bank Transfer</option><option value="card">Card</option><option value="cash">Cash</option><option value="standing_order">Standing Order</option>
                </select>
              </div>
              <div><label style={lbl}>Status</label>
                <select style={{...inp,cursor:'pointer'}} value={form.status??'pending'} onChange={e=>setForm({...form,status:e.target.value})}>
                  <option value="pending">Pending</option><option value="paid">Paid</option><option value="overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_rent_payments',form)} disabled={saving||!form.tenant_id||!form.amount} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.tenant_id||!form.amount?0.6:1}}>{saving?'Saving…':'Record Payment'}</button>
          </div>
        </Modal>
      )}

      {modal==='maintenance'&&(
        <Modal title={editId?"Edit Maintenance Ticket":"New Maintenance Ticket"} onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.kind??'long'} onChange={e=>setForm({...form,kind:e.target.value,property_id:''})}>
                <option value="long">Long let</option>
                <option value="short">Short stay</option>
              </select>
            </div>
            <div><label style={lbl}>Title *</label><input style={inp} value={form.title??''} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Boiler not working"/></div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {(form.kind==='short'?strProperties:properties).map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Description</label><textarea style={{...inp,resize:'vertical'}} rows={3} value={form.description??''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Priority</label>
                <select style={{...inp,cursor:'pointer'}} value={form.priority??'medium'} onChange={e=>setForm({...form,priority:e.target.value})}>
                  <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
                </select>
              </div>
              <div><label style={lbl}>Assigned To</label><input style={inp} value={form.assigned_to??''} onChange={e=>setForm({...form,assigned_to:e.target.value})} placeholder="Contractor name"/></div>
            </div>
            <FileUpload label="Photo / Document" value={form.photo??''} onChange={url=>setForm({...form,photos:[url]})} folder="maintenance-photos" />
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>{
              const base={title:form.title,description:form.description||null,priority:form.priority??'medium',property_id:form.property_id||null,...(editId?{}:{status:'open'})}
              if(form.kind==='short') saveShortRecord('maintenance_tickets',base)
              else save('pm_maintenance',{...base,assigned_to:form.assigned_to??null,photos:form.photos})
            }} disabled={saving||!form.title} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.title?0.6:1}}>{saving?'Saving…':'Create Ticket'}</button>
          </div>
        </Modal>
      )}

      {modal==='cleaning'&&(
        <Modal title={editId?"Edit Cleaning":"Schedule Cleaning"} onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.kind??'long'} onChange={e=>setForm({...form,kind:e.target.value,property_id:'',unit_id:''})}>
                <option value="long">Long let</option>
                <option value="short">Short stay</option>
              </select>
            </div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {(form.kind==='short'?strProperties:properties).map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            {form.kind!=='short'&&<div><label style={lbl}>Unit</label>
              <select style={{...inp,cursor:'pointer'}} value={form.unit_id??''} onChange={e=>setForm({...form,unit_id:e.target.value})}>
                <option value="">Select unit (optional)…</option>
                {units.filter(u=>u.property_id===form.property_id).map(u=><option key={u.id} value={u.id}>{u.unit_number}</option>)}
              </select>
            </div>}
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Scheduled Date</label><input type="date" style={inp} value={form.scheduled_date??''} onChange={e=>setForm({...form,scheduled_date:e.target.value})}/></div>
              <div><label style={lbl}>Assigned To</label><input style={inp} value={form.assigned_to??''} onChange={e=>setForm({...form,assigned_to:e.target.value})} placeholder="Cleaner name"/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>{
              if(form.kind==='short') saveShortRecord('cleaning_tasks',{property_id:form.property_id,scheduled_date:form.scheduled_date||null,notes:form.notes||null,...(editId?{}:{status:'pending'})})
              else save('pm_cleaning_tasks',{...form,kind:undefined})
            }} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':'Schedule'}</button>
          </div>
        </Modal>
      )}

      {modal==='furniture'&&(
        <Modal title="Add Furniture" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Property *</label>
                <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value,unit_id:''})}>
                  <option value="">Select property…</option>
                  {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Unit</label>
                <select style={{...inp,cursor:'pointer'}} value={form.unit_id??''} onChange={e=>setForm({...form,unit_id:e.target.value})}>
                  <option value="">Whole property</option>
                  {units.filter((u:any)=>!form.property_id||u.property_id===form.property_id).map((u:any)=><option key={u.id} value={u.id}>{u.unit_number}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Item *</label><input style={inp} value={form.item??''} onChange={e=>setForm({...form,item:e.target.value})} placeholder="e.g. Sofa, 3-seater"/></div>
              <div><label style={lbl}>Quantity</label><input type="number" min={1} style={inp} value={form.quantity??1} onChange={e=>setForm({...form,quantity:e.target.value})}/></div>
              <div><label style={lbl}>Condition</label>
                <select style={{...inp,cursor:'pointer'}} value={form.condition??'Good'} onChange={e=>setForm({...form,condition:e.target.value})}>
                  {['Good','Fair','Poor','Replace'].map(c=><option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div><label style={lbl}>Notes</label><input style={inp} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_furniture',{...form,quantity:Number(form.quantity)||1,unit_id:form.unit_id||null})} disabled={saving||!form.property_id||!form.item} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id||!form.item?0.6:1}}>{saving?'Saving…':'Save'}</button>
          </div>
        </Modal>
      )}
      {modal==='review'&&(
        <Modal title={editId?'Edit Review':'Log Review'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Guest name</label><input style={inp} value={form.guest_name??''} onChange={e=>setForm({...form,guest_name:e.target.value})}/></div>
              <div><label style={lbl}>Property</label>
                <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                  <option value="">Select property…</option>
                  {strProperties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Platform</label><select style={{...inp,cursor:'pointer'}} value={form.platform??'Airbnb'} onChange={e=>setForm({...form,platform:e.target.value})}><option>Airbnb</option><option>Booking.com</option><option>VRBO</option><option>Direct</option><option>Other</option></select></div>
              <div><label style={lbl}>Rating (out of 5)</label><input type="number" min="1" max="5" step="0.5" style={inp} value={form.rating??''} onChange={e=>setForm({...form,rating:e.target.value})}/></div>
              <div><label style={lbl}>Review date</label><input type="date" style={inp} value={form.review_date??''} onChange={e=>setForm({...form,review_date:e.target.value})}/></div>
              <div><label style={lbl}>Responded?</label><select style={{...inp,cursor:'pointer'}} value={form.responded?'yes':'no'} onChange={e=>setForm({...form,responded:e.target.value==='yes'})}><option value="no">Not yet</option><option value="yes">Yes</option></select></div>
            </div>
            <div><label style={lbl}>What the guest said</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.review_text??''} onChange={e=>setForm({...form,review_text:e.target.value})}/></div>
            <div><label style={lbl}>Your response</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.response_text??''} onChange={e=>setForm({...form,response_text:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('str_reviews',{guest_name:form.guest_name||null,property_id:form.property_id||null,platform:form.platform||'Airbnb',rating:form.rating===''||form.rating==null||isNaN(Number(form.rating))?null:Number(form.rating),review_date:form.review_date||null,responded:!!form.responded,review_text:form.review_text||null,response_text:form.response_text||null})} disabled={saving||(!form.guest_name&&!form.review_text)} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||(!form.guest_name&&!form.review_text)?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Log review'}</button>
          </div>
        </Modal>
      )}

      {modal==='utility'&&(
        <Modal title={editId?'Edit bill account':'Add bill account'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Service *</label>
                <select style={{...inp,cursor:'pointer'}} value={form.service??''} onChange={e=>setForm({...form,service:e.target.value})}>
                  <option value="">Select…</option><option>Electricity</option><option>Gas</option><option>Water</option><option>Broadband</option><option>Council tax</option><option>Other</option>
                </select>
              </div>
              <div><label style={lbl}>Monthly amount (in the property's currency)</label><input type="number" style={inp} value={form.monthly_amount??''} onChange={e=>setForm({...form,monthly_amount:e.target.value})}/></div>
              <div><label style={lbl}>Account holder</label><input style={inp} value={form.account_holder??''} onChange={e=>setForm({...form,account_holder:e.target.value})} placeholder="e.g. Landlord, or us"/></div>
              <div><label style={lbl}>Supplier</label><datalist id="util-suppliers"><option value="JPS"/><option value="Flow"/><option value="NWC"/><option value="Digicel"/></datalist><input style={inp} list="util-suppliers" value={form.supplier??''} onChange={e=>setForm({...form,supplier:e.target.value})}/></div>
              <div><label style={lbl}>Account reference</label><input style={inp} value={form.account_reference??''} onChange={e=>setForm({...form,account_reference:e.target.value})}/></div>
              <div><label style={lbl}>Next bill date</label><input type="date" style={inp} value={form.next_bill_date??''} onChange={e=>setForm({...form,next_bill_date:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_utilities',{property_id:form.property_id||null,service:form.service,account_holder:form.account_holder||null,supplier:form.supplier||null,account_reference:form.account_reference||null,monthly_amount:form.monthly_amount===''||form.monthly_amount==null||isNaN(Number(form.monthly_amount))?null:Number(form.monthly_amount),next_bill_date:form.next_bill_date||null,notes:form.notes||null})} disabled={saving||!form.property_id||!form.service} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id||!form.service?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add bill account'}</button>
          </div>
        </Modal>
      )}

      {modal==='fxRate'&&(
        <Modal title="Exchange rate" onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Currency</label>
              <select style={{...inp,cursor:'pointer'}} value={form.currency??'JMD'} onChange={e=>setForm({...form,currency:e.target.value})}>
                {['GBP','JMD','USD','EUR','AED','CAD'].filter(c=>c!==codeOf(cur())).map(c=><option key={c}>{c}</option>)}
              </select>
            </div>
            <div><label style={lbl}>1 unit of this currency is worth ({codeOf(cur())}) *</label><input type="number" step="0.0001" style={inp} value={form.rate_to_gbp??''} onChange={e=>setForm({...form,rate_to_gbp:e.target.value})} placeholder="e.g. 0.0048 for JMD"/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={saveFxRate} disabled={saving||!form.rate_to_gbp||Number(form.rate_to_gbp)<=0} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.rate_to_gbp?0.6:1}}>{saving?'Saving…':'Save rate'}</button>
          </div>
        </Modal>
      )}

      {modal==='insurance'&&(
        <Modal title={editId?'Edit policy':'Add insurance policy'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Type *</label>
                <select style={{...inp,cursor:'pointer'}} value={form.policy_type??''} onChange={e=>setForm({...form,policy_type:e.target.value})}>
                  <option value="">Select…</option><option>Buildings</option><option>Contents</option><option>Public liability</option><option>Other</option>
                </select>
              </div>
              <div><label style={lbl}>Insurer</label><input style={inp} value={form.insurer??''} onChange={e=>setForm({...form,insurer:e.target.value})}/></div>
              <div><label style={lbl}>Policy number</label><input style={inp} value={form.policy_number??''} onChange={e=>setForm({...form,policy_number:e.target.value})}/></div>
              <div><label style={lbl}>Premium ({cur()})</label><input type="number" style={inp} value={form.premium??''} onChange={e=>setForm({...form,premium:e.target.value})}/></div>
              <div><label style={lbl}>Renewal date</label><input type="date" style={inp} value={form.renewal_date??''} onChange={e=>setForm({...form,renewal_date:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_insurance_policies',{property_id:form.property_id||null,policy_type:form.policy_type,insurer:form.insurer||null,policy_number:form.policy_number||null,premium:form.premium===''||form.premium==null||isNaN(Number(form.premium))?null:Number(form.premium),renewal_date:form.renewal_date||null,notes:form.notes||null})} disabled={saving||!form.property_id||!form.policy_type} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id||!form.policy_type?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add policy'}</button>
          </div>
        </Modal>
      )}
      {modal==='legalCase'&&(
        <Modal title={editId?'Edit matter':'Add legal matter'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">None</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Type *</label><select style={{...inp,cursor:'pointer'}} value={form.case_type??''} onChange={e=>setForm({...form,case_type:e.target.value})}><option value="">Select…</option><option>Eviction notice</option><option>Rent arrears claim</option><option>Deposit dispute</option><option>Tenant complaint</option><option>Landlord dispute</option><option>Court case</option><option>Other</option></select></div>
              <div><label style={lbl}>Matter *</label><input type="text" style={inp} value={form.title??''} onChange={e=>setForm({...form,title:e.target.value})}/></div>
              <div><label style={lbl}>Other party</label><input type="text" style={inp} value={form.party??''} onChange={e=>setForm({...form,party:e.target.value})}/></div>
              <div><label style={lbl}>Status</label><select style={{...inp,cursor:'pointer'}} value={form.status??''} onChange={e=>setForm({...form,status:e.target.value})}><option value="">Select…</option><option>Open</option><option>Waiting</option><option>Court</option><option>Resolved</option><option>Closed</option></select></div>
              <div><label style={lbl}>Opened</label><input type="date" style={inp} value={form.opened_date??''} onChange={e=>setForm({...form,opened_date:e.target.value})}/></div>
              <div><label style={lbl}>Next deadline</label><input type="date" style={inp} value={form.next_deadline??''} onChange={e=>setForm({...form,next_deadline:e.target.value})}/></div>
              <div><label style={lbl}>Deadline is for</label><input type="text" style={inp} value={form.deadline_note??''} onChange={e=>setForm({...form,deadline_note:e.target.value})}/></div>
              <div><label style={lbl}>Amount ({cur()})</label><input type="number" style={inp} value={form.amount??''} onChange={e=>setForm({...form,amount:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>save('pm_legal_cases',{property_id:form.property_id||null,case_type:form.case_type,title:form.title,party:form.party||null,status:form.status||'Open',opened_date:form.opened_date||null,next_deadline:form.next_deadline||null,deadline_note:form.deadline_note||null,amount:form.amount===''||form.amount==null||isNaN(Number(form.amount))?null:Number(form.amount),notes:form.notes||null})} disabled={saving||!form.case_type||!form.title} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer'}}>{saving?'Saving…':'Save'}</button>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',color:'#344054',fontSize:14,cursor:'pointer'}}>Cancel</button>
          </div>
        </Modal>
      )}
      {modal==='referral'&&(
        <Modal title={editId?'Edit referral':'Add referral'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">None</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Referred by *</label><input type="text" style={inp} value={form.referrer_name??''} onChange={e=>setForm({...form,referrer_name:e.target.value})}/></div>
              <div><label style={lbl}>Referrer is a</label><select style={{...inp,cursor:'pointer'}} value={form.referrer_type??''} onChange={e=>setForm({...form,referrer_type:e.target.value})}><option value="">Select…</option><option>Landlord</option><option>Tenant</option><option>Guest</option><option>Agent</option><option>Contractor</option><option>Other</option></select></div>
              <div><label style={lbl}>Person referred *</label><input type="text" style={inp} value={form.referred_name??''} onChange={e=>setForm({...form,referred_name:e.target.value})}/></div>
              <div><label style={lbl}>Their phone or email</label><input type="text" style={inp} value={form.referred_contact??''} onChange={e=>setForm({...form,referred_contact:e.target.value})}/></div>
              <div><label style={lbl}>Status</label><select style={{...inp,cursor:'pointer'}} value={form.status??''} onChange={e=>setForm({...form,status:e.target.value})}><option value="">Select…</option><option>New</option><option>In progress</option><option>Converted</option><option>Lost</option></select></div>
              <div><label style={lbl}>Date</label><input type="date" style={inp} value={form.referral_date??''} onChange={e=>setForm({...form,referral_date:e.target.value})}/></div>
              <div><label style={lbl}>Reward ({cur()})</label><input type="number" style={inp} value={form.reward_amount??''} onChange={e=>setForm({...form,reward_amount:e.target.value})}/></div>
              <div><label style={lbl}>Reward status</label><select style={{...inp,cursor:'pointer'}} value={form.reward_status??''} onChange={e=>setForm({...form,reward_status:e.target.value})}><option value="">Select…</option><option>Not due</option><option>Due</option><option>Paid</option></select></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>save('pm_referrals',{property_id:form.property_id||null,referrer_name:form.referrer_name,referrer_type:form.referrer_type||null,referred_name:form.referred_name,referred_contact:form.referred_contact||null,status:form.status||'New',reward_amount:form.reward_amount===''||form.reward_amount==null||isNaN(Number(form.reward_amount))?null:Number(form.reward_amount),reward_status:form.reward_status||'Not due',referral_date:form.referral_date||null,notes:form.notes||null})} disabled={saving||!form.referrer_name||!form.referred_name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer'}}>{saving?'Saving…':'Save'}</button>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',color:'#344054',fontSize:14,cursor:'pointer'}}>Cancel</button>
          </div>
        </Modal>
      )}
      {modal==='valuation'&&(
        <Modal title={editId?'Edit valuation':'Add valuation'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Valuation date *</label><input type="date" style={inp} value={form.valuation_date??''} onChange={e=>setForm({...form,valuation_date:e.target.value})}/></div>
              <div><label style={lbl}>Value *</label><input type="number" style={inp} value={form.value??''} onChange={e=>setForm({...form,value:e.target.value})}/></div>
              <div><label style={lbl}>Basis</label><select style={{...inp,cursor:'pointer'}} value={form.basis??''} onChange={e=>setForm({...form,basis:e.target.value})}><option value="">Select…</option><option>Estate agent</option><option>Surveyor</option><option>Bank</option><option>Own estimate</option><option>Sale price</option></select></div>
              <div><label style={lbl}>Valued by</label><input type="text" style={inp} value={form.valued_by??''} onChange={e=>setForm({...form,valued_by:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>save('pm_valuations',{property_id:form.property_id||null,valuation_date:form.valuation_date,value:Number(form.value),basis:form.basis||null,valued_by:form.valued_by||null,notes:form.notes||null})} disabled={saving||!form.property_id||!form.valuation_date||form.value===''||form.value==null||isNaN(Number(form.value))} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer'}}>{saving?'Saving…':'Save'}</button>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',color:'#344054',fontSize:14,cursor:'pointer'}}>Cancel</button>
          </div>
        </Modal>
      )}

      {modal==='headLease'&&(
        <Modal title={editId?'Edit head lease':'Add head lease'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Landlord name</label><input style={inp} value={form.landlord_name??''} onChange={e=>setForm({...form,landlord_name:e.target.value})}/></div>
              <div><label style={lbl}>Rent payable to landlord ({cur()} / mo)</label><input type="number" style={inp} value={form.rent_payable??''} onChange={e=>setForm({...form,rent_payable:e.target.value})}/></div>
              <div><label style={lbl}>Start date</label><input type="date" style={inp} value={form.start_date??''} onChange={e=>setForm({...form,start_date:e.target.value})}/></div>
              <div><label style={lbl}>Expiry date</label><input type="date" style={inp} value={form.expiry_date??''} onChange={e=>setForm({...form,expiry_date:e.target.value})}/></div>
              <div><label style={lbl}>Break date</label><input type="date" style={inp} value={form.break_date??''} onChange={e=>setForm({...form,break_date:e.target.value})}/></div>
              <div><label style={lbl}>Sublet consent</label>
                <select style={{...inp,cursor:'pointer'}} value={form.sublet_consent??'Pending'} onChange={e=>setForm({...form,sublet_consent:e.target.value})}>
                  <option>Pending</option><option>Yes, letter on file</option><option>Yes, verbal only</option><option>No</option>
                </select>
              </div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_head_leases',{property_id:form.property_id||null,landlord_name:form.landlord_name||null,rent_payable:form.rent_payable===''||form.rent_payable==null||isNaN(Number(form.rent_payable))?null:Number(form.rent_payable),start_date:form.start_date||null,expiry_date:form.expiry_date||null,break_date:form.break_date||null,sublet_consent:form.sublet_consent||null,notes:form.notes||null})} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add head lease'}</button>
          </div>
        </Modal>
      )}

      {modal==='hmoRoom'&&(
        <Modal title={editId?'Edit room':'Add HMO room'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Room name *</label><input style={inp} value={form.room_name??''} onChange={e=>setForm({...form,room_name:e.target.value})} placeholder="e.g. Room 1, Ground floor"/></div>
              <div><label style={lbl}>Max occupants</label><input type="number" min="1" style={inp} value={form.max_occupants??'1'} onChange={e=>setForm({...form,max_occupants:e.target.value})}/></div>
              <div><label style={lbl}>Tenant</label>
                <select style={{...inp,cursor:'pointer'}} value={form.tenant_id??''} onChange={e=>setForm({...form,tenant_id:e.target.value})}>
                  <option value="">Vacant</option>
                  {tenants.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Licence expiry</label><input type="date" style={inp} value={form.licence_expiry??''} onChange={e=>setForm({...form,licence_expiry:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_hmo_rooms',{property_id:form.property_id||null,room_name:form.room_name,max_occupants:Math.max(1,parseInt(form.max_occupants)||1),tenant_id:form.tenant_id||null,licence_expiry:form.licence_expiry||null,notes:form.notes||null})} disabled={saving||!form.property_id||!form.room_name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id||!form.room_name?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add room'}</button>
          </div>
        </Modal>
      )}

      {modal==='keySet'&&(
        <Modal title={editId?'Edit key set':'Add key set'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Key set *</label><input style={inp} value={form.key_set??''} onChange={e=>setForm({...form,key_set:e.target.value})} placeholder="e.g. Front door x2"/></div>
              <div><label style={lbl}>Held by</label><input style={inp} value={form.held_by??''} onChange={e=>setForm({...form,held_by:e.target.value})}/></div>
              <div><label style={lbl}>Kept at</label><input style={inp} value={form.kept_at??''} onChange={e=>setForm({...form,kept_at:e.target.value})} placeholder="e.g. Office safe, lockbox"/></div>
              <div><label style={lbl}>Last checked</label><input type="date" style={inp} value={form.last_checked??''} onChange={e=>setForm({...form,last_checked:e.target.value})}/></div>
            </div>
            <div style={{fontSize:11,color:'#98A2B3'}}>Record where codes are kept, not the codes themselves.</div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_keys',{property_id:form.property_id||null,key_set:form.key_set,held_by:form.held_by||null,kept_at:form.kept_at||null,last_checked:form.last_checked||null,notes:form.notes||null})} disabled={saving||!form.property_id||!form.key_set} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id||!form.key_set?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add key set'}</button>
          </div>
        </Modal>
      )}

      {modal==='booking'&&(
        <Modal title={editId?'Edit Booking':'New Booking'} onClose={()=>{setModal(null);setEditId(null);setForm({})}}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Guest name *</label><input style={inp} value={form.guest_name??''} onChange={e=>setForm({...form,guest_name:e.target.value})} placeholder="John Smith"/></div>
            <div><label style={lbl}>Guest email</label><input type="email" style={inp} value={form.guest_email??''} onChange={e=>setForm({...form,guest_email:e.target.value})} placeholder="john@example.com"/></div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {strProperties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Check in</label><input type="date" style={inp} value={form.check_in??''} onChange={e=>setForm({...form,check_in:e.target.value})}/></div>
              <div><label style={lbl}>Check out</label><input type="date" style={inp} value={form.check_out??''} onChange={e=>setForm({...form,check_out:e.target.value})}/></div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Total amount ({cur()})</label><input type="number" style={inp} value={form.total_amount??''} onChange={e=>setForm({...form,total_amount:e.target.value})}/></div>
              <div><label style={lbl}>Status</label><select style={{...inp,cursor:'pointer'}} value={form.status??'confirmed'} onChange={e=>setForm({...form,status:e.target.value})}><option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="cancelled">Cancelled</option></select></div>
            </div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>{setModal(null);setEditId(null);setForm({})}} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={saveBooking} disabled={saving||!form.guest_name} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.guest_name?0.6:1}}>{saving?'Saving…':editId?'Save changes':'Add booking'}</button>
          </div>
        </Modal>
      )}

      {modal==='vacancy'&&(
        <Modal title="Add Vacancy" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Type</label><input style={inp} value={form.type??''} onChange={e=>setForm({...form,type:e.target.value})} placeholder="Whole property / Room"/></div>
              <div><label style={lbl}>Room type</label><input style={inp} value={form.room_type??''} onChange={e=>setForm({...form,room_type:e.target.value})}/></div>
              <div><label style={lbl}>Rent per month ({cur()})</label><input type="number" style={inp} value={form.rent??''} onChange={e=>setForm({...form,rent:e.target.value})}/></div>
              <div><label style={lbl}>Available from</label><input type="date" style={inp} value={form.available_date??''} onChange={e=>setForm({...form,available_date:e.target.value})}/></div>
              <div><label style={lbl}>Bedrooms</label><input style={inp} value={form.bedrooms??''} onChange={e=>setForm({...form,bedrooms:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Description</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.description??''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_vacancies',{...form,rent:form.rent===''||form.rent==null?null:Number(form.rent),available_date:form.available_date||null})} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':'Save'}</button>
          </div>
        </Modal>
      )}
      {modal==='viewing'&&(
        <Modal title="Add Viewing" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Prospect name</label><input style={inp} value={form.prospect_name??''} onChange={e=>setForm({...form,prospect_name:e.target.value})}/></div>
              <div><label style={lbl}>Phone</label><input style={inp} value={form.prospect_phone??''} onChange={e=>setForm({...form,prospect_phone:e.target.value})}/></div>
              <div><label style={lbl}>Email</label><input style={inp} value={form.prospect_email??''} onChange={e=>setForm({...form,prospect_email:e.target.value})}/></div>
              <div><label style={lbl}>Viewing date and time</label><input type="datetime-local" style={inp} value={form.scheduled_at??''} onChange={e=>setForm({...form,scheduled_at:e.target.value})}/></div>
              <div><label style={lbl}>Status</label>
                <select style={{...inp,cursor:'pointer'}} value={form.status??'Requested'} onChange={e=>setForm({...form,status:e.target.value})}>
                  {['Requested','Scheduled','Completed','Cancelled','No Show'].map(s=><option key={s}>{s}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Source</label><input style={inp} value={form.source??''} onChange={e=>setForm({...form,source:e.target.value})} placeholder="e.g. Listing enquiry"/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_viewings',{...form,scheduled_at:form.scheduled_at||null})} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':'Save'}</button>
          </div>
        </Modal>
      )}
      {modal==='mortgage'&&(
        <Modal title="Add Loan or Mortgage" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Bank / lender</label><input style={inp} value={form.bank??''} onChange={e=>setForm({...form,bank:e.target.value})}/></div>
              <div><label style={lbl}>Type</label><input style={inp} value={form.type??''} onChange={e=>setForm({...form,type:e.target.value})} placeholder="Mortgage / Loan"/></div>
              <div><label style={lbl}>Amount ({cur()})</label><input type="number" style={inp} value={form.amount??''} onChange={e=>setForm({...form,amount:e.target.value})}/></div>
              <div><label style={lbl}>Interest rate (%)</label><input type="number" step="0.01" style={inp} value={form.rate??''} onChange={e=>setForm({...form,rate:e.target.value})}/></div>
              <div><label style={lbl}>Start date</label><input type="date" style={inp} value={form.start_date??''} onChange={e=>setForm({...form,start_date:e.target.value})}/></div>
              <div><label style={lbl}>End date</label><input type="date" style={inp} value={form.end_date??''} onChange={e=>setForm({...form,end_date:e.target.value})}/></div>
              <div><label style={lbl}>Term</label><input style={inp} value={form.duration??''} onChange={e=>setForm({...form,duration:e.target.value})} placeholder="e.g. 25 years"/></div>
              <div><label style={lbl}>Monthly payment ({cur()})</label><input type="number" style={inp} value={form.monthly_payment??''} onChange={e=>setForm({...form,monthly_payment:e.target.value})}/></div>
              <div><label style={lbl}>Insurance ({cur()} / month)</label><input type="number" style={inp} value={form.insurance??''} onChange={e=>setForm({...form,insurance:e.target.value})}/></div>
            </div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_mortgages',{...form,amount:form.amount===''||form.amount==null?null:Number(form.amount),rate:form.rate===''||form.rate==null?null:Number(form.rate),monthly_payment:form.monthly_payment===''||form.monthly_payment==null?null:Number(form.monthly_payment),insurance:form.insurance===''||form.insurance==null?null:Number(form.insurance),start_date:form.start_date||null,end_date:form.end_date||null})} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':'Save'}</button>
          </div>
        </Modal>
      )}
      {modal==='inventory'&&(
        <Modal title="Add Inventory" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value,lease_id:''})}>
                <option value="">Select property…</option>
                {properties.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Lease</label>
              <select style={{...inp,cursor:'pointer'}} value={form.lease_id??''} onChange={e=>setForm({...form,lease_id:e.target.value})}>
                <option value="">Select lease…</option>
                {leases.filter((l:any)=>!form.property_id||l.property_id===form.property_id).map((l:any)=><option key={l.id} value={l.id}>{l.pm_tenants?.name??'Tenant'}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Type</label>
                <select style={{...inp,cursor:'pointer'}} value={form.type??'Check-in'} onChange={e=>setForm({...form,type:e.target.value})}>
                  <option>Check-in</option><option>Check-out</option><option>Mid-term Inspection</option>
                </select>
              </div>
              <div><label style={lbl}>Inspection date</label><input type="date" style={inp} value={form.inspection_date??''} onChange={e=>setForm({...form,inspection_date:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Condition summary</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.condition_summary??''} onChange={e=>setForm({...form,condition_summary:e.target.value})}/></div>
            <FileUpload label="Report document" value={form.document_url??''} onChange={url=>setForm({...form,document_url:url})} folder="pm-inventories" />
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_inventories',{...form,lease_id:form.lease_id||null})} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':'Save'}</button>
          </div>
        </Modal>
      )}
      {modal==='inspection'&&(
        <Modal title="Schedule Inspection" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Property *</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">Select property…</option>
                {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Unit</label>
              <select style={{...inp,cursor:'pointer'}} value={form.unit_id??''} onChange={e=>setForm({...form,unit_id:e.target.value})}>
                <option value="">Select unit…</option>
                {units.map(u=><option key={u.id} value={u.id}>{u.unit_number}</option>)}
              </select>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <div><label style={lbl}>Type</label>
                <select style={{...inp,cursor:'pointer'}} value={form.type??'routine'} onChange={e=>setForm({...form,type:e.target.value})}>
                  <option value="routine">Routine</option><option value="move_in">Move In</option><option value="move_out">Move Out</option><option value="compliance">Compliance</option>
                </select>
              </div>
              <div><label style={lbl}>Date</label><input type="date" style={inp} value={form.scheduled_date??''} onChange={e=>setForm({...form,scheduled_date:e.target.value})}/></div>
            </div>
            <div><label style={lbl}>Notes</label><textarea style={{...inp,resize:'vertical'}} rows={2} value={form.notes??''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
            <FileUpload label="Photos / Report" value={form.photo??''} onChange={url=>setForm({...form,photos:[url]})} folder="inspection-photos" />
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_inspections',form)} disabled={saving||!form.property_id} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.property_id?0.6:1}}>{saving?'Saving…':'Schedule'}</button>
          </div>
        </Modal>
      )}

      {modal==='document'&&(
        <Modal title="Add Document" onClose={()=>setModal(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div><label style={lbl}>Document Name *</label><input style={inp} value={form.name??''} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Tenancy Agreement"/></div>
            <FileUpload label="Upload File (PDF, Image) *" value={form.url??''} onChange={url=>setForm({...form,url:url})} folder="pm-documents" />
            <div><label style={lbl}>Type</label>
              <select style={{...inp,cursor:'pointer'}} value={form.type??'other'} onChange={e=>setForm({...form,type:e.target.value})}>
                <option value="lease">Lease</option><option value="id">ID Document</option><option value="inspection">Inspection Report</option><option value="statement">Statement</option><option value="other">Other</option>
              </select>
            </div>
            <div><label style={lbl}>Property</label>
              <select style={{...inp,cursor:'pointer'}} value={form.property_id??''} onChange={e=>setForm({...form,property_id:e.target.value})}>
                <option value="">All properties</option>
                {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setModal(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={()=>save('pm_documents',form)} disabled={saving||!form.name||!form.url} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:saving||!form.name||!form.url?0.6:1}}>{saving?'Saving…':'Add Document'}</button>
          </div>
        </Modal>
      )}

      {portalLandlord&&(
        <Modal title={`Give ${portalLandlord.name} portal access`} onClose={()=>setPortalLandlord(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div style={{fontSize:13,color:'#667085'}}>This creates a login for {portalLandlord.name} so they can see their own properties and payments (with receipts). Press Email invite and they get a link to set their own password, or type a password yourself and share it with them.</div>
            <div><label style={lbl}>Email</label><input style={inp} value={portalLandlord.email??''} onChange={e=>setPortalLandlord({...portalLandlord,email:e.target.value})} placeholder="landlord@example.com"/></div>
            <div><label style={lbl}>Password (only if you are not emailing an invite)</label><input style={inp} value={portalPassword} onChange={e=>setPortalPassword(e.target.value)} placeholder="min. 6 characters"/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setPortalLandlord(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={async ()=>{
              if(!portalLandlord.email)return
              setCreatingPortal(true)
              const {data:{session}}=await supabase.auth.getSession()
              const res=await fetch('/api/create-landlord-account',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},body:JSON.stringify({landlord_id:portalLandlord.id,email:portalLandlord.email})})
              const result=await res.json()
              setCreatingPortal(false)
              if(!res.ok){alert(result.error||'Could not send the invite');return}
              alert(result.emailed===false?'Portal access created but the email could not be sent. Use a password and share it yourself.':`Invite sent to ${portalLandlord.email}. They set their own password from the link.`)
              setPortalLandlord(null);await loadAll()
            }} disabled={creatingPortal||!portalLandlord.email} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#182D5E',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:creatingPortal||!portalLandlord.email?0.6:1}}>{creatingPortal?'Sending…':'Email invite'}</button>
            <button onClick={async ()=>{
              if(!portalLandlord.email||!portalPassword)return
              setCreatingPortal(true)
              const {data:{session}}=await supabase.auth.getSession()
              const res=await fetch('/api/create-landlord-account',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},body:JSON.stringify({landlord_id:portalLandlord.id,email:portalLandlord.email,password:portalPassword})})
              const result=await res.json()
              setCreatingPortal(false)
              if(!res.ok){alert(result.error||'Could not create portal access');return}
              alert(`Portal access created. Share these details with ${portalLandlord.name}:\n\nEmail: ${portalLandlord.email}\nPassword: ${portalPassword}\nLogin at: ${SITE_HOST}/login`)
              setPortalLandlord(null);await loadAll()
            }} disabled={creatingPortal||!portalLandlord.email||!portalPassword} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:creatingPortal||!portalLandlord.email||!portalPassword?0.6:1}}>{creatingPortal?'Creating…':'Create Portal Access'}</button>
          </div>
        </Modal>
      )}

      {portalTenant&&(
        <Modal title={`Give ${portalTenant.name} portal access`} onClose={()=>setPortalTenant(null)}>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            <div style={{fontSize:13,color:'#667085'}}>This creates a login for {portalTenant.name} so they can see their lease, payment history, and submit maintenance requests. Press Email invite and they get a link to set their own password, or type a password yourself and share it with them.</div>
            <div><label style={lbl}>Email</label><input style={inp} value={portalTenant.email??''} onChange={e=>setPortalTenant({...portalTenant,email:e.target.value})} placeholder="tenant@example.com"/></div>
            <div><label style={lbl}>Password (only if you are not emailing an invite)</label><input style={inp} value={tenantPortalPassword} onChange={e=>setTenantPortalPassword(e.target.value)} placeholder="min. 6 characters"/></div>
          </div>
          <div style={{display:'flex',gap:10,marginTop:24}}>
            <button onClick={()=>setPortalTenant(null)} style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid #E5E7EB',background:'#fff',fontSize:14,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
            <button onClick={async ()=>{
              if(!portalTenant.email)return
              setCreatingTenantPortal(true)
              const {data:{session}}=await supabase.auth.getSession()
              const res=await fetch('/api/create-tenant-account',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},body:JSON.stringify({tenant_id:portalTenant.id,email:portalTenant.email})})
              const result=await res.json()
              setCreatingTenantPortal(false)
              if(!res.ok){alert(result.error||'Could not send the invite');return}
              alert(result.emailed===false?'Portal access created but the email could not be sent. Use a password and share it yourself.':`Invite sent to ${portalTenant.email}. They set their own password from the link.`)
              setPortalTenant(null);await loadAll()
            }} disabled={creatingTenantPortal||!portalTenant.email} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#182D5E',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:creatingTenantPortal||!portalTenant.email?0.6:1}}>{creatingTenantPortal?'Sending…':'Email invite'}</button>
            <button onClick={async ()=>{
              if(!portalTenant.email||!tenantPortalPassword)return
              setCreatingTenantPortal(true)
              const {data:{session}}=await supabase.auth.getSession()
              const res=await fetch('/api/create-tenant-account',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},body:JSON.stringify({tenant_id:portalTenant.id,email:portalTenant.email,password:tenantPortalPassword})})
              const result=await res.json()
              setCreatingTenantPortal(false)
              if(!res.ok){alert(result.error||'Could not create portal access');return}
              alert(`Portal access created. Share these details with ${portalTenant.name}:\n\nEmail: ${portalTenant.email}\nPassword: ${tenantPortalPassword}\nLogin at: ${SITE_HOST}/login`)
              setPortalTenant(null);await loadAll()
            }} disabled={creatingTenantPortal||!portalTenant.email||!tenantPortalPassword} style={{flex:1,padding:'10px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:'inherit',opacity:creatingTenantPortal||!portalTenant.email||!tenantPortalPassword?0.6:1}}>{creatingTenantPortal?'Creating…':'Create Portal Access'}</button>
          </div>
        </Modal>
      )}
      {endFor&&(
        <div onClick={()=>setEndFor(null)} style={{position:'fixed',inset:0,background:'rgba(16,24,40,.45)',zIndex:200,display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
          <div onClick={e=>e.stopPropagation()} style={{background:'#fff',borderRadius:14,padding:24,width:'100%',maxWidth:460,fontFamily:'inherit'}}>
            <div style={{fontSize:18,fontWeight:700,color:'#1D4E89'}}>No longer managed</div>
            <div style={{fontSize:14,color:'#344054',margin:'6px 0 14px'}}><b>{endFor.name}</b> moves to Former properties. Its bookings, rent, documents and history are kept. It leaves the active lists, counts, the website and the AI, and you can restore it at any time.</div>
            <label style={{display:'block',fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Date it stopped being ours</label>
            <input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)} style={{width:'100%',padding:'9px 11px',borderRadius:8,border:'1px solid #D0D5DD',fontSize:14,marginBottom:12,boxSizing:'border-box'}}/>
            <label style={{display:'block',fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Reason</label>
            <select value={endReason} onChange={e=>setEndReason(e.target.value)} style={{width:'100%',padding:'9px 11px',borderRadius:8,border:'1px solid #D0D5DD',fontSize:14,marginBottom:12,boxSizing:'border-box',background:'#fff'}}>
              {['Owner took it back','Contract ended','Sold','Lease not renewed','Other'].map(r=><option key={r}>{r}</option>)}
            </select>
            <label style={{display:'block',fontSize:12,fontWeight:600,color:'#344054',marginBottom:4}}>Note (optional)</label>
            <textarea value={endNote} onChange={e=>setEndNote(e.target.value)} rows={3} maxLength={1000} placeholder="Anything worth remembering" style={{width:'100%',padding:'9px 11px',borderRadius:8,border:'1px solid #D0D5DD',fontSize:14,boxSizing:'border-box',resize:'vertical',fontFamily:'inherit'}}/>
            <div style={{fontSize:12,color:'#B54708',marginTop:8}}>Future bookings and open jobs are not cancelled. Reassign or cancel them yourself.</div>
            <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:16}}>
              <button onClick={()=>setEndFor(null)} style={{padding:'9px 18px',borderRadius:8,border:'1px solid #D0D5DD',background:'#fff',fontSize:14,cursor:'pointer'}}>Cancel</button>
              <button onClick={endProperty} disabled={endBusy||!endDate} style={{padding:'9px 18px',borderRadius:8,border:'none',background:'#2F6DB5',color:'#fff',fontSize:14,fontWeight:600,cursor:'pointer',opacity:endBusy?.6:1}}>{endBusy?'Saving…':'Mark as no longer managed'}</button>
            </div>
          </div>
        </div>
      )}
      {viewingPhotos&&<PropertyImageSlideshow urls={viewingPhotos} onClose={()=>setViewingPhotos(null)}/>}
      </div>
    </div>
  )
}

export default function PMPage() {
  return (
    <Suspense fallback={<div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',color:'#98A2B3'}}>Loading...</div>}>
      <PMPageInner />
    </Suspense>
  )
}
