'use client'
export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import PartnerBroadcast from '../../components/PartnerBroadcast'
import { STAFF_CENTRE_TABS, PARTNER_GRANTABLE_MODULES } from '../../lib/useRole'
import InvestPage from '../invest/page'
import { SITE_HOST } from '@/lib/brand'
import { money } from '../../lib/partner-schedule'
import RepaymentPanel from '../../components/partners/RepaymentPanel'
import LongTermDashboard, { type LongTerm } from '../../components/partners/LongTermDashboard'
import AgentLinks from '../../components/partners/AgentLinks'
import LongTermLink from '../../components/partners/LongTermLink'
import PartnerDocuments from '../../components/partners/PartnerDocuments'
import MaintenanceFeed from '@/components/maintenance/MaintenanceFeed'
import LandlordPaymentsForPartners from '@/components/partners/LandlordPaymentsForPartners'
import { buckets, bucketSum, Kpi, Panel, StackedBars, TrendLine, Funnel, Legend, Seg, Badge, Avatar, agentTier, ST_COL, LT_COL, PERIOD_LABEL, type Period, type Bucket } from '../../components/partners/PartnerCharts'

// Partners
// --------
// Staff see four tabs: Dashboard (investors + agents at a glance),
// Agent Programme (commission agents and the guests/tenants they log),
// Investors (every Vacation Rentals owner, added automatically) and
// Broadcast (group chat with partners for opportunities and updates).
//
// Owners (owner_profiles) sign in here as investor partners and see their
// own Dashboard, Investments, Payouts and Broadcast, with a link into their Owner Portal.
// Investor figures mirror /owner-portal: owner share = 60% of guest revenue,
// capital returned = paid owner_statements, invested = owner_profiles.invested.

const MGMT_FEE = 0.40
// Matches the Staff Centre dashboard: Inter, #F7F8FA page, white #E4E7EC cards, #89CFF0 accent
const ACCENT = '#89CFF0'
const ACCENT_SOFT = '#FBF4E6'
const TEXT = '#323338'
const PAGE_BG = '#F7F8FA'
const TOTAL_STAGES = 10

type StaffTab = 'Dashboard' | 'Agent Programme' | 'Investors' | 'Broadcast'
type InvestorTab = 'Dashboard' | 'Investments' | 'Payouts' | 'Maintenance' | 'Documents' | 'Deal Analyser' | 'Broadcast'
const STAFF_TABS: StaffTab[] = ['Dashboard', 'Agent Programme', 'Investors', 'Broadcast']
const INVESTOR_TABS: InvestorTab[] = ['Dashboard', 'Investments', 'Payouts', 'Maintenance', 'Documents', 'Deal Analyser', 'Broadcast']
const PARTNER_FEE = '£75'

const REFERRAL_STATUSES = ['logged', 'screening', 'approved', 'rejected', 'completed', 'cancelled']
const STATUS_LABEL: Record<string, string> = {
  logged: 'Logged', screening: 'Screening', approved: 'Approved', rejected: 'Rejected',
  completed: 'Stayed / Moved in', cancelled: 'Cancelled',
}
const COMMISSION_LABEL: Record<string, string> = {
  none: 'No commission', pending: 'Pending', payable: 'Payable', paid: 'Paid', clawed_back: 'Clawed back',
}
const CHANNEL_LABEL: Record<string, string> = { direct: 'Direct', airbnb: 'Airbnb', booking_com: 'Booking.com', other: 'Other' }

const gbp = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`
const normPhone = (p?: string | null) => (p ?? '').replace(/\D/g, '')

function Stat({ label, value, sub, dark }: { label: string; value: string; sub?: string; dark?: boolean }) {
  // Same tile as the Staff Centre dashboard; `dark` marks the key figure in the accent colour
  return (
    <div style={{ background: dark ? 'linear-gradient(135deg,#FBF4E6,#F3E6C8)' : '#fff', border: `1px solid ${dark ? '#EADBB8' : '#E6E9EF'}`, borderRadius: 8, padding: 16 }}>
      <div style={{ fontSize: 12.5, color: dark ? '#89CFF0' : '#676879', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: dark ? '#89CFF0' : TEXT }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: dark ? '#89CFF0' : '#676879', marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

function Pill({ status, label }: { status: string; label?: string }) {
  // CRM-style solid status label
  const map: Record<string, string> = {
    paid: '#00C875', sent: '#FDAB3D', draft: '#C4C4C4', live: '#00C875', active: '#00C875', onboarding: '#FDAB3D',
    logged: '#579BFC', screening: '#FDAB3D', approved: '#89CFF0', rejected: '#DF2F4A', completed: '#00C875', cancelled: '#C4C4C4',
    pending: '#FDAB3D', payable: '#89CFF0', clawed_back: '#DF2F4A', none: '#C4C4C4', paused: '#C4C4C4', duplicate: '#DF2F4A',
  }
  const bg = map[(status ?? '').toLowerCase()] ?? '#C4C4C4'
  return <span style={{ fontSize: 12, fontWeight: 500, padding: '2px 10px', borderRadius: 3, background: bg, color: '#fff', whiteSpace: 'nowrap' }}>{label ?? status ?? '—'}</span>
}

function Bar({ pct }: { pct: number }) {
  return (
    <div style={{ height: 8, background: '#F2F4F7', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ height: 8, width: `${Math.max(0, Math.min(100, pct))}%`, background: ACCENT, borderRadius: 4 }} />
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'block' }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: '#344054', marginBottom: 4 }}>{label}</div>
      {children}
    </label>
  )
}

function nightsBetween(a: string, b: string) {
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000))
}

function calcCommission(agent: any, ref: any): number {
  if (!agent) return 0
  const st = ref.referral_type === 'short_term'
  const type = st ? agent.st_rate_type : agent.lt_rate_type
  const rate = Number(st ? agent.st_rate : agent.lt_rate) || 0
  if (type === 'flat') return rate
  return ((Number(ref.value) || 0) * rate) / 100
}

const EMPTY_AGENT = { name: '', email: '', phone: '', country: '', code: '', st_rate_type: 'percent', st_rate: '10', lt_rate_type: 'percent', lt_rate: '50', payout_method: 'bank', payout_details: '', notes: '', password: '' }
const EMPTY_REFERRAL = { agent_id: '', referral_type: 'short_term', channel: 'direct', person_name: '', person_email: '', person_phone: '', property_id: '', property_label: '', start_date: '', end_date: '', value: '', notes: '', commission: '', paid: false }

export default function PartnersPage() {
  const [loading, setLoading] = useState(true)
  const [isStaff, setIsStaff] = useState(false)
  const [staffTab, setStaffTab] = useState<StaffTab>('Dashboard')
  const [investorTab, setInvestorTab] = useState<InvestorTab>('Dashboard')
  const [businessId, setBusinessId] = useState<string | null>(null)
  const [userId, setUserId] = useState('')
  const [authorName, setAuthorName] = useState('')
  const [saving, setSaving] = useState(false)

  // Investor (owner) data
  const [profile, setProfile] = useState<any>(null)
  const [tickets, setTickets] = useState<any[]>([])
  const [lt, setLt] = useState<LongTerm | null>(null)
  const [term, setTerm] = useState<'short' | 'long'>('short')
  const [linkOwnerId, setLinkOwnerId] = useState<string | null>(null)
  const pgbp = (n: number) => money(n, profile?.currency)
  const [properties, setProperties] = useState<any[]>([])
  const [bookings, setBookings] = useState<any[]>([])
  const [statements, setStatements] = useState<any[]>([])
  const [finance, setFinance] = useState<any[]>([])

  // Staff data
  const [allOwners, setAllOwners] = useState<any[]>([])
  const [allStatements, setAllStatements] = useState<any[]>([])
  const [agents, setAgents] = useState<any[]>([])
  const [referrals, setReferrals] = useState<any[]>([])
  const [bizProperties, setBizProperties] = useState<any[]>([])
  const [agentsMissing, setAgentsMissing] = useState(false)
  const [joinLink, setJoinLink] = useState<any>(null)
  const [joinSlug, setJoinSlug] = useState('')
  const [copied, setCopied] = useState(false)
  const [pendingSignups, setPendingSignups] = useState<any[]>([])
  const [showBankForm, setShowBankForm] = useState(false)
  const [bankForm, setBankForm] = useState<any>({ bank_name: '', bank_account_name: '', bank_sort_code: '', bank_account_number: '', alert_email: '' })

  // Agent Programme UI
  const [period, setPeriod] = useState<Period>('12m')
  const [openRefId, setOpenRefId] = useState<string | null>(null)
  const [showClosed, setShowClosed] = useState(false)
  const [refFilter, setRefFilter] = useState<'all' | 'short_term' | 'long_term'>('all')
  const [showAgentForm, setShowAgentForm] = useState(false)
  const [agentForm, setAgentForm] = useState<any>(EMPTY_AGENT)
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null)
  const [showRefForm, setShowRefForm] = useState(false)
  const [refForm, setRefForm] = useState<any>(EMPTY_REFERRAL)
  const [paying, setPaying] = useState(false)
  const [paidReturn, setPaidReturn] = useState(false)

  // Investor access (what a partner can see beyond Partners)
  const [accessOwnerId, setAccessOwnerId] = useState<string | null>(null)
  const [repayOwnerId, setRepayOwnerId] = useState<string | null>(null)
  const [docsOwnerId, setDocsOwnerId] = useState<string | null>(null)
  const [accessForm, setAccessForm] = useState<string[]>([])
  const [accessViewOnly, setAccessViewOnly] = useState(false)

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.location.href = '/login?redirect=/partners'; return }
      setUserId(user.id)

      const { data: owner } = await supabase.from('owner_profiles').select('*').eq('user_id', user.id).single()
      if (owner) {
        setProfile(owner)
        setAuthorName(owner.name || user.email || 'Partner')
        const ids: string[] = owner.property_ids ?? []
        const safeIds = ids.length ? ids : ['00000000-0000-0000-0000-000000000000']
        const [p, b, s, f, mt] = await Promise.all([
          supabase.from('properties').select('*').in('id', safeIds),
          supabase.from('bookings').select('*').in('property_id', safeIds),
          supabase.from('owner_statements').select('*').eq('owner_id', owner.id).order('period_start', { ascending: false }),
          supabase.from('owner_finance').select('*').eq('owner_id', owner.id),
          supabase.from('maintenance_tickets').select('*').in('property_id', safeIds).order('created_at', { ascending: false }),
        ])
        setTickets(mt.data ?? [])
        const { data: { session } } = await supabase.auth.getSession()
        fetch('/api/partner-longterm', { headers: { Authorization: `Bearer ${session?.access_token}` } }).then(r => r.json()).then(j => { if (j && j.properties) { setLt(j); if (j.properties.length && !(p.data ?? []).length) setTerm('long') } }).catch(() => {})
        setProperties(p.data ?? [])
        setBookings(b.data ?? [])
        setStatements(s.data ?? [])
        setFinance(f.data ?? [])
        // An investor's broadcast is the business that created them (fallback: owner of their linked properties)
        setBusinessId(owner.business_id ?? (p.data ?? [])[0]?.user_id ?? null)
        // Deep link from notifications, e.g. /staff-centre/partners?tab=Broadcast
        const wantInvTab = new URLSearchParams(window.location.search).get('tab')
        if (wantInvTab && (INVESTOR_TABS as string[]).includes(wantInvTab)) setInvestorTab(wantInvTab as InvestorTab)
        setLoading(false)
        return
      }

      // Staff — resolve the business owner's id the same way Sidebar/portals do
      setIsStaff(true)
      const { data: rows } = await supabase.from('team_members').select('user_id, name').eq('email', user.email).order('created_at', { ascending: false }).limit(1)
      const biz = rows?.[0]?.user_id ?? user.id
      const meta = user.user_metadata ?? {}
      setAuthorName(rows?.[0]?.name || [meta.first_name, meta.last_name].filter(Boolean).join(' ') || user.email || 'Team')
      setBusinessId(biz)
      await loadStaff(biz)
      // Deep link from notifications, e.g. /staff-centre/partners?tab=Investors
      const wantTab = new URLSearchParams(window.location.search).get('tab')
      if (wantTab && (STAFF_TABS as string[]).includes(wantTab)) setStaffTab(wantTab as StaffTab)
      setLoading(false)
    }
    init()
  }, [])

  // Partner opens the group chat: clear their "new post" alerts (bell + red count on Partners)
  useEffect(() => {
    if (isStaff || !userId || investorTab !== 'Broadcast') return
    supabase.from('notifications').update({ read: true }).eq('user_id', userId).in('type', ['broadcast', 'opportunity']).eq('read', false).then(() => {})
  }, [isStaff, userId, investorTab])

  // Back from Stripe checkout: wait for the webhook to mark the membership paid
  useEffect(() => {
    if (!profile || profile.partner_paid_at) return
    if (typeof window === 'undefined' || new URLSearchParams(window.location.search).get('paid') !== 'true') return
    setPaidReturn(true)
    let tries = 0
    const t = setInterval(async () => {
      tries++
      const { data } = await supabase.from('owner_profiles').select('partner_paid_at').eq('id', profile.id).single()
      if (data?.partner_paid_at) {
        clearInterval(t)
        setProfile({ ...profile, partner_paid_at: data.partner_paid_at })
        window.history.replaceState(null, '', window.location.pathname)
      } else if (tries >= 20) {
        clearInterval(t)
        setPaidReturn(false)
        alert('Your payment is still being confirmed. Please refresh in a minute, or contact the team if it doesn’t unlock.')
      }
    }, 3000)
    return () => clearInterval(t)
  }, [profile?.id, profile?.partner_paid_at])

  async function loadStaff(biz: string) {
    const [o, s, a, r, p] = await Promise.all([
      supabase.from('owner_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('owner_statements').select('owner_id, owner_amount, status'),
      supabase.from('partner_agents').select('*').eq('user_id', biz).order('created_at', { ascending: false }),
      supabase.from('agent_referrals').select('*').eq('user_id', biz).order('created_at', { ascending: false }),
      supabase.from('properties').select('id, name').eq('user_id', biz).is('ended_at', null).order('name'),
    ])
    setAllOwners(o.data ?? [])
    setAllStatements(s.data ?? [])
    setAgentsMissing(!!a.error)
    setAgents(a.data ?? [])
    setReferrals(r.data ?? [])
    setBizProperties(p.data ?? [])
    const { data: jl } = await supabase.from('partner_join_links').select('*').eq('business_id', biz).maybeSingle()
    setJoinLink(jl ?? null)
    const { data: ps } = await supabase.from('partner_signups').select('*').eq('business_id', biz).eq('status', 'pending').eq('payment_method', 'bank').order('created_at', { ascending: false })
    setPendingSignups(ps ?? [])
  }

  // ---------- Bank transfer sign-ups ----------
  async function signupAction(s: any, action: 'confirm' | 'cancel') {
    const msg = action === 'confirm'
      ? `Confirm you've received ${PARTNER_FEE} with reference ${s.reference}?\n\n${s.name}\n${s.email}\n\nThis unlocks their account and emails them a sign-in link. Your name will be recorded as the person who confirmed it.`
      : `Cancel ${s.name}'s sign-up? Their locked login will be removed.`
    if (!confirm(msg)) return
    setSaving(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/admin/partner-signups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ signup_id: s.id, action }),
    })
    const result = await res.json()
    setSaving(false)
    if (!res.ok) { alert(result.error || 'Something went wrong'); return }
    if (businessId) await loadStaff(businessId)
  }

  function openBankForm() {
    setBankForm({
      bank_name: joinLink?.bank_name ?? '',
      bank_account_name: joinLink?.bank_account_name ?? '',
      bank_sort_code: joinLink?.bank_sort_code ?? '',
      bank_account_number: joinLink?.bank_account_number ?? '',
      alert_email: joinLink?.alert_email ?? '',
    })
    setShowBankForm(true)
  }

  async function saveBankForm() {
    if (!joinLink) return
    const clean = (v: string) => (v ?? '').trim() || null
    const update = {
      bank_name: clean(bankForm.bank_name),
      bank_account_name: clean(bankForm.bank_account_name),
      bank_sort_code: clean(bankForm.bank_sort_code),
      bank_account_number: clean(bankForm.bank_account_number),
      alert_email: clean(bankForm.alert_email),
    }
    if (update.alert_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(update.alert_email)) { alert('Please enter a valid alerts email'); return }
    setSaving(true)
    const { data, error } = await supabase.from('partner_join_links').update(update).eq('id', joinLink.id).select('*').single()
    setSaving(false)
    if (error) { alert(error.message); return }
    setJoinLink(data)
    setShowBankForm(false)
  }

  // ---------- Agent Programme actions ----------
  async function saveAgent() {
    if (!businessId || !agentForm.name.trim()) { alert('Agent name is required'); return }
    setSaving(true)
    const code = (agentForm.code || agentForm.name.replace(/[^a-zA-Z]/g, '').slice(0, 4) + Math.floor(100 + Math.random() * 900)).toUpperCase()
    const payload = {
      user_id: businessId,
      name: agentForm.name.trim(),
      email: agentForm.email || null,
      phone: agentForm.phone || null,
      country: agentForm.country || null,
      code,
      st_rate_type: agentForm.st_rate_type,
      st_rate: Number(agentForm.st_rate) || 0,
      lt_rate_type: agentForm.lt_rate_type,
      lt_rate: Number(agentForm.lt_rate) || 0,
      payout_method: agentForm.payout_method || null,
      payout_details: agentForm.payout_details || null,
      notes: agentForm.notes || null,
    }
    const res = editingAgentId
      ? await supabase.from('partner_agents').update(payload).eq('id', editingAgentId).select('id').single()
      : await supabase.from('partner_agents').insert(payload).select('id').single()
    const error = res.error
    if (error) { setSaving(false); alert(error.message.includes('idx_partner_agents_code') ? 'That agent code is already in use' : error.message); return }
    if (agentForm.password) {
      const { data: { session } } = await supabase.auth.getSession()
      const lr = await fetch('/api/admin/agent-login', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ agent_id: res.data!.id, email: agentForm.email, password: agentForm.password }) })
      const lj = await lr.json().catch(() => ({}))
      if (!lr.ok) { setSaving(false); alert('Agent saved, but the login was not created: ' + (lj.error || 'something went wrong')); await loadStaff(businessId); return }
      alert((lj.created ? 'Login created and agent activated.' : 'Password reset.') + '\n\nSign in at ' + window.location.origin + '/agent-portal\nEmail: ' + agentForm.email + '\nPassword: the one you just typed.')
    }
    setSaving(false)
    setShowAgentForm(false); setEditingAgentId(null); setAgentForm(EMPTY_AGENT)
    await loadStaff(businessId)
  }

  function editAgent(a: any) {
    setAgentForm({ ...EMPTY_AGENT, ...a, st_rate: String(a.st_rate ?? ''), lt_rate: String(a.lt_rate ?? ''), email: a.email ?? '', phone: a.phone ?? '', country: a.country ?? '', payout_details: a.payout_details ?? '', notes: a.notes ?? '', password: '' })
    setEditingAgentId(a.id)
    setShowAgentForm(true)
  }

  async function toggleAgentStatus(a: any) {
    if (!businessId) return
    await supabase.from('partner_agents').update({ status: a.status === 'active' ? 'paused' : 'active' }).eq('id', a.id)
    await loadStaff(businessId)
  }

  async function saveReferral() {
    if (!businessId) return
    if (!refForm.agent_id || !refForm.person_name.trim()) { alert('Agent and guest/tenant name are required'); return }
    setSaving(true)
    const prop = bizProperties.find(p => p.id === refForm.property_id)
    const { error } = await supabase.from('agent_referrals').insert({
      user_id: businessId,
      agent_id: refForm.agent_id,
      referral_type: refForm.referral_type,
      channel: refForm.referral_type === 'short_term' ? refForm.channel : null,
      person_name: refForm.person_name.trim(),
      person_email: refForm.person_email || null,
      person_phone: refForm.person_phone || null,
      property_id: refForm.property_id || null,
      property_label: prop?.name ?? (refForm.property_label || null),
      start_date: refForm.start_date || null,
      end_date: refForm.referral_type === 'short_term' ? (refForm.end_date || null) : null,
      value: refForm.value === '' ? null : Number(refForm.value),
      notes: refForm.notes || null,
      ...(refForm.commission !== '' ? {
        status: 'completed',
        commission_amount: Number(refForm.commission),
        commission_status: refForm.paid ? 'paid' : 'payable',
        ...(refForm.paid ? { paid_at: new Date().toISOString() } : {}),
      } : {}),
    })
    setSaving(false)
    if (error) { alert(error.message); return }
    setShowRefForm(false); setRefForm(EMPTY_REFERRAL)
    await loadStaff(businessId)
  }

  async function setReferralStatus(ref: any, status: string) {
    if (!businessId) return
    const agent = agents.find(a => a.id === ref.agent_id)
    const update: any = { status }
    if (status === 'approved') {
      update.commission_amount = ref.commission_amount ?? calcCommission(agent, ref)
      if (ref.commission_status !== 'paid') update.commission_status = 'pending'
    }
    if (status === 'completed') {
      update.commission_amount = ref.commission_amount ?? calcCommission(agent, ref)
      if (ref.commission_status !== 'paid') update.commission_status = 'payable'
    }
    if (status === 'rejected' || status === 'cancelled') {
      update.commission_status = ref.commission_status === 'paid' ? 'clawed_back' : 'none'
    }
    if (status === 'logged' || status === 'screening') {
      if (ref.commission_status !== 'paid') update.commission_status = 'none'
    }
    const { error } = await supabase.from('agent_referrals').update(update).eq('id', ref.id)
    if (error) { alert(error.message); return }
    await loadStaff(businessId)
  }

  async function updateReferralField(ref: any, field: string, value: any) {
    if (!businessId) return
    const { error } = await supabase.from('agent_referrals').update({ [field]: value }).eq('id', ref.id)
    if (error) { alert(error.message); return }
    await loadStaff(businessId)
  }

  async function markPaid(ref: any) {
    if (!businessId) return
    const reference = prompt('Payout reference (bank/Stripe/Wise reference):') ?? ''
    const { error } = await supabase.from('agent_referrals').update({ commission_status: 'paid', paid_at: new Date().toISOString(), payout_reference: reference || null }).eq('id', ref.id)
    if (error) { alert(error.message); return }
    await loadStaff(businessId)
  }

  // ---------- Partner access ----------
  function openAccess(o: any) {
    setAccessOwnerId(accessOwnerId === o.id ? null : o.id)
    setAccessForm(o.custom_modules ?? [])
    setAccessViewOnly(o.view_only === true)
  }

  function toggleAccess(key: string) {
    setAccessForm(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  }

  async function saveAccess(o: any) {
    if (!businessId) return
    setSaving(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/admin/partner-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ owner_id: o.id, custom_modules: accessForm, view_only: accessViewOnly }),
    })
    const result = await res.json()
    setSaving(false)
    if (!res.ok) { alert(result.error || 'Could not save access'); return }
    setAccessOwnerId(null)
    await loadStaff(businessId)
  }

  function accessSummary(o: any) {
    const cm: string[] = o.custom_modules ?? []
    const mods = PARTNER_GRANTABLE_MODULES.filter(m => cm.includes(m.k)).map(m => m.l)
    const tabs = STAFF_CENTRE_TABS.filter(t => t.k !== 'partners' && cm.includes(`sc:${t.k}`)).map(t => t.l)
    const extra = [...mods, ...tabs]
    return extra.length ? `Partners + ${extra.join(', ')}` : 'Partners only'
  }

  // A referral is a likely duplicate if an EARLIER live referral has the same email or phone — first claim wins.
  function isDuplicate(ref: any) {
    const email = (ref.person_email ?? '').toLowerCase().trim()
    const phone = normPhone(ref.person_phone)
    if (!email && !phone) return false
    return referrals.some(r => r.id !== ref.id
      && !['rejected', 'cancelled'].includes(r.status)
      && new Date(r.created_at) < new Date(ref.created_at)
      && ((email && (r.person_email ?? '').toLowerCase().trim() === email) || (phone && normPhone(r.person_phone) === phone)))
  }

  // ---------- Investor figures ----------
  const active = bookings.filter(b => b.status !== 'cancelled')
  const revenue = active.reduce((s, b) => s + (Number(b.total_amount) || 0), 0)
  const ownerShare = revenue * (1 - MGMT_FEE)
  const expenses = finance.filter(f => Number(f.amount) < 0).reduce((s, f) => s + Math.abs(Number(f.amount) || 0), 0)
  const netProfit = ownerShare - expenses
  const invested = Number(profile?.invested) || 0
  const returned = statements.filter(s => s.status === 'paid').reduce((sum, s) => sum + (Number(s.owner_amount) || 0), 0)
  const upcoming = statements.filter(s => s.status === 'sent').reduce((sum, s) => sum + (Number(s.owner_amount) || 0), 0)
  const outstanding = Math.max(0, invested - returned)
  const paybackPct = invested > 0 ? (returned / invested) * 100 : 0
  const roi = invested > 0 ? (netProfit / invested) * 100 : 0
  const ninetyAgo = new Date(Date.now() - 90 * 86400000).toISOString().split('T')[0]

  function propertyStats(p: any) {
    const pb = active.filter(b => b.property_id === p.id)
    const rev = pb.reduce((s, b) => s + (Number(b.total_amount) || 0), 0)
    const nights = pb.filter(b => b.check_out >= ninetyAgo).reduce((s, b) => s + nightsBetween(b.check_in, b.check_out), 0)
    return { rev, count: pb.length, occ: Math.min(100, Math.round((nights / 90) * 100)), stage: Number(p.staging_stage) || 0, share: rev * (1 - MGMT_FEE) }
  }

  // ---------- Staff figures ----------
  function ownerTotals(o: any) {
    const inv = Number(o.invested) || 0
    const ret = allStatements.filter(s => s.owner_id === o.id && s.status === 'paid').reduce((sum, s) => sum + (Number(s.owner_amount) || 0), 0)
    return { inv, ret, out: Math.max(0, inv - ret), pct: inv > 0 ? (ret / inv) * 100 : 0 }
  }
  // totals only carry a symbol when every partner is in the same currency
  const agg = (n: number) => allOwners.every(o => (o.currency || 'JMD') === (allOwners[0].currency || 'JMD')) ? money(n, allOwners[0]?.currency) : Math.round(n).toLocaleString('en-GB')
  const staffInvested = allOwners.reduce((s, o) => s + ownerTotals(o).inv, 0)
  const staffReturned = allOwners.reduce((s, o) => s + ownerTotals(o).ret, 0)
  const activeAgents = agents.filter(a => a.status === 'active').length
  const openReferrals = referrals.filter(r => ['logged', 'screening', 'approved'].includes(r.status)).length
  const inScreening = referrals.filter(r => r.status === 'screening').length
  const commissionPayable = referrals.filter(r => r.commission_status === 'payable').reduce((s, r) => s + (Number(r.commission_amount) || 0), 0)
  const commissionPending = referrals.filter(r => r.commission_status === 'pending').reduce((s, r) => s + (Number(r.commission_amount) || 0), 0)
  const commissionPaid = referrals.filter(r => r.commission_status === 'paid').reduce((s, r) => s + (Number(r.commission_amount) || 0), 0)
  const agentName = (id: string) => agents.find(a => a.id === id)?.name ?? '—'
  const filteredReferrals = referrals.filter(r => refFilter === 'all' || r.referral_type === refFilter)

  // ---------- Partners dashboard charts (period switch) ----------
  const bs = buckets(period), prevBs = buckets(period, 1)
  const inRange = (w: string | null | undefined, b: Bucket[]) => { if (!w) return false; const t = new Date(w).getTime(); return t >= b[0].start && t < b[b.length - 1].end }
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0)
  const pRefs = referrals.filter(r => inRange(r.created_at, bs))
  const prevRefs = referrals.filter(r => inRange(r.created_at, prevBs))
  const stSeries = bucketSum(bs, referrals.filter(r => r.referral_type === 'short_term'), r => r.created_at)
  const ltSeries = bucketSum(bs, referrals.filter(r => r.referral_type !== 'short_term'), r => r.created_at)
  const loggedSeries = stSeries.map((v, i) => v + ltSeries[i])
  const commAmt = (r: any) => Number(r.commission_amount) || 0
  const paidSeries = bucketSum(bs, referrals.filter(r => r.commission_status === 'paid'), r => r.paid_at, commAmt)
  const paidNow = sum(paidSeries)
  const paidPrev = sum(bucketSum(prevBs, referrals.filter(r => r.commission_status === 'paid'), r => r.paid_at, commAmt))
  const payableSeries = bucketSum(bs, referrals.filter(r => ['payable', 'pending'].includes(r.commission_status)), r => r.created_at, commAmt)
  const agentSeries = bs.map(b => agents.filter(a => a.status === 'active' && new Date(a.created_at).getTime() < b.end).length)
  const agentsJoined = agents.filter(a => inRange(a.created_at, bs)).length
  const convOf = (list: any[]) => list.length ? Math.round((list.filter(r => r.status === 'completed').length / list.length) * 100) : 0
  const convNow = convOf(pRefs), convPrev = convOf(prevRefs)
  const convSeries = bs.map(b => convOf(referrals.filter(r => { const t = new Date(r.created_at).getTime(); return t >= b.start && t < b.end })))
  const capitalSeries = bs.map(b => allOwners.filter(o => new Date(o.created_at).getTime() < b.end).reduce((s, o) => s + (Number(o.invested) || 0), 0))
  const periodWord = period === '30d' ? 'last 30 days' : period === 'quarter' ? 'last quarter' : 'last 12 months'
  const vsPrev = (now: number, prev: number, f: (n: number) => string = n => String(n)) => ({ delta: now - prev, deltaText: now === prev ? 'No change vs prior' : `${f(Math.abs(now - prev))} vs prior` })
  const funnel: [string, number][] = [
    ['Referrals logged', pRefs.length],
    ['Screened', pRefs.filter(r => ['screening', 'approved', 'completed', 'rejected'].includes(r.status)).length],
    ['Approved', pRefs.filter(r => ['approved', 'completed'].includes(r.status)).length],
    ['Stayed / moved in', pRefs.filter(r => r.status === 'completed').length],
    ['Commission paid', pRefs.filter(r => r.commission_status === 'paid').length],
  ]
  const agentStats = agents.map(a => {
    const mine = referrals.filter(r => r.agent_id === a.id)
    const done = mine.filter(r => r.status === 'completed').length
    const closed = mine.filter(r => ['completed', 'rejected', 'cancelled'].includes(r.status)).length
    return {
      a, refs: mine.length, done, conv: closed ? Math.round((done / closed) * 100) : null,
      paid: mine.filter(r => r.commission_status === 'paid').reduce((s, r) => s + commAmt(r), 0),
      owed: mine.filter(r => r.commission_status === 'payable').reduce((s, r) => s + commAmt(r), 0),
      pending: mine.filter(r => r.commission_status === 'pending').reduce((s, r) => s + commAmt(r), 0),
      tier: agentTier(done),
    }
  })
  const topAgents = [...agentStats].sort((x, y) => (y.paid + y.owed) - (x.paid + x.owed) || y.refs - x.refs).slice(0, 5)
  const daysOld = (d: string) => Math.floor((Date.now() - new Date(d).getTime()) / 864e5)
  const attention: { key: string; title: string; sub: string; tag: string; tone: 'amber' | 'blue' | 'red' | 'grey'; go: () => void }[] = [
    ...pendingSignups.filter(s => s.marked_sent_at).map(s => ({ key: 's' + s.id, title: 'Confirm partner payment', sub: `${s.name} · ref ${s.reference}`, tag: 'Check bank', tone: 'amber' as const, go: () => setStaffTab('Investors') })),
    ...referrals.filter(r => r.commission_status === 'payable').map(r => ({ key: 'p' + r.id, title: 'Pay commission', sub: `${agentName(r.agent_id)} · ${gbp(commAmt(r))}`, tag: 'Payable', tone: 'amber' as const, go: () => { setStaffTab('Agent Programme'); setOpenRefId(r.id) } })),
    ...referrals.filter(r => isDuplicate(r) && !['rejected', 'cancelled'].includes(r.status)).map(r => ({ key: 'd' + r.id, title: 'Possible duplicate', sub: `${r.person_name} · ${agentName(r.agent_id)}`, tag: 'Check', tone: 'red' as const, go: () => { setStaffTab('Agent Programme'); setOpenRefId(r.id) } })),
    ...referrals.filter(r => r.status === 'logged' && daysOld(r.created_at) >= 2).map(r => ({ key: 'l' + r.id, title: 'Not screened yet', sub: `${r.person_name} · ${daysOld(r.created_at)} days old`, tag: 'Chase', tone: 'blue' as const, go: () => { setStaffTab('Agent Programme'); setOpenRefId(r.id) } })),
  ]
  const openRef = referrals.find(r => r.id === openRefId) ?? null
  const BOARD: [string, string, (r: any) => boolean][] = [
    ['logged', 'Logged', r => r.status === 'logged'],
    ['screening', 'Screening', r => r.status === 'screening'],
    ['approved', 'Approved', r => r.status === 'approved'],
    ['due', 'Commission due', r => r.status === 'completed' && r.commission_status !== 'paid' && r.commission_status !== 'clawed_back'],
  ]
  const closedRefs = filteredReferrals.filter(r => !BOARD.some(([, , f]) => f(r)))

  // ---------- Partners membership (one-time fee) ----------
  const locked = !isStaff && !!profile && !profile.partner_paid_at
  const inv = !isStaff && !locked

  async function payPartnerFee() {
    setPaying(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/partner-fee', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` } })
    const result = await res.json()
    if (result.url) { window.location.href = result.url; return }
    setPaying(false)
    alert(result.error || 'Could not start payment')
  }

  async function setPartnerPaid(o: any, paid: boolean) {
    if (!businessId) return
    if (!confirm(paid ? `Mark ${o.name ?? 'this partner'}'s ${PARTNER_FEE} membership as paid (or waived)?` : `Remove ${o.name ?? 'this partner'}'s paid membership? They'll be asked to pay again.`)) return
    setSaving(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/admin/update-owner', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ owner_id: o.id, partner_paid: paid }),
    })
    const result = await res.json()
    setSaving(false)
    if (!res.ok) { alert(result.error || 'Could not update'); return }
    await loadStaff(businessId)
  }

  const card: React.CSSProperties = { background: '#fff', border: '1px solid #E6E9EF', borderRadius: 8, padding: 20 }
  const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }
  const formGrid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }
  const input: React.CSSProperties = { width: '100%', padding: '9px 12px', border: '1px solid #D0D4E4', borderRadius: 4, fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }
  const btnGold: React.CSSProperties = { background: ACCENT, color: '#fff', border: 'none', borderRadius: 4, padding: '9px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', textDecoration: 'none', display: 'inline-block', fontFamily: 'inherit' }
  const btnGhost: React.CSSProperties = { background: '#fff', color: '#323338', border: '1px solid #D0D4E4', borderRadius: 4, padding: '8px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }
  const chip = (on: boolean): React.CSSProperties => ({ padding: '10px 4px', margin: '0 8px -1px 0', border: 'none', borderBottom: `2px solid ${on ? ACCENT : 'transparent'}`, background: 'none', color: on ? TEXT : '#676879', fontSize: 14, fontWeight: on ? 600 : 400, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' })
  const btnDark: React.CSSProperties = { ...btnGold, background: '#191815' }
  const panelCard: React.CSSProperties = { background: '#fff', border: '1px solid #ebe7de', borderRadius: 8, minWidth: 0 }
  const tbl: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' }
  const th: React.CSSProperties = { fontSize: 11, letterSpacing: '.06em', textTransform: 'uppercase', color: '#8a857a', fontWeight: 600, textAlign: 'left', padding: '10px 18px', borderBottom: '1px solid #ebe7de', background: '#fcfbf8', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '11px 18px', borderBottom: '1px solid #f2efe8', fontSize: 13, verticalAlign: 'middle', fontVariantNumeric: 'tabular-nums' }

  // One referral on the pipeline board — click to open the full record.
  function refTile(r: any) {
    const st = r.referral_type === 'short_term'
    const amt = r.commission_amount != null ? Number(r.commission_amount) : calcCommission(agents.find(a => a.id === r.agent_id), r)
    const dup = isDuplicate(r)
    return (
      <button key={r.id} onClick={() => setOpenRefId(r.id)} style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', border: `1px solid ${dup ? '#F4B4AE' : '#ebe7de'}`, borderRadius: 6, padding: '10px 12px', marginBottom: 8, cursor: 'pointer', fontFamily: 'inherit', color: '#191815' }}>
        <div style={{ fontWeight: 600, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.person_name}</div>
        <div style={{ fontSize: 12, color: '#8a857a', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.property_label || 'No property'} · {agentName(r.agent_id)}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 6 }}>
          <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
            <Badge tone={st ? 'gold' : 'blue'}>{st ? 'Short-term' : 'Long-term'}</Badge>
            {dup && <Badge tone="red">Duplicate?</Badge>}
            {['rejected', 'cancelled'].includes(r.status) && <Badge tone="grey">{STATUS_LABEL[r.status]}</Badge>}
            {r.commission_status === 'paid' && <Badge tone="green">Paid</Badge>}
          </span>
          <b style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>{amt ? gbp(amt) : '—'}</b>
        </div>
      </button>
    )
  }

  // Full referral record (opened from the board).
  function referralCard(r: any) {
    const dup = isDuplicate(r)
    const st = r.referral_type === 'short_term'
    return (
      <div key={r.id} style={{ ...card, borderColor: dup ? '#FDA29B' : '#E4E7EC', boxShadow: '0 20px 50px rgba(0,0,0,.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{r.person_name}</div>
            <div style={{ fontSize: 12, color: '#667085' }}>
              {st ? `Guest · ${CHANNEL_LABEL[r.channel] ?? 'Direct'}` : r.referral_type === 'property' ? 'Property to lease' : 'Tenant'} · Agent: {agentName(r.agent_id)} · Logged {new Date(r.created_at).toLocaleDateString('en-GB')}
            </div>
            <div style={{ fontSize: 12, color: '#667085' }}>{[r.person_email, r.person_phone].filter(Boolean).join(' · ')}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {dup && <Pill status="duplicate" label="Possible duplicate" />}
            <Pill status={r.status} label={STATUS_LABEL[r.status]} />
            <Pill status={r.commission_status} label={COMMISSION_LABEL[r.commission_status]} />
            <button onClick={() => setOpenRefId(null)} style={{ ...btnGhost, padding: '4px 10px' }}>Close</button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 12, marginBottom: 12 }}>
          <div><div style={{ color: '#667085' }}>Property</div><div style={{ fontWeight: 700 }}>{r.property_label ?? '—'}</div></div>
          <div><div style={{ color: '#667085' }}>{st ? 'Stay' : 'Move-in'}</div><div style={{ fontWeight: 700 }}>{r.start_date ? new Date(r.start_date).toLocaleDateString('en-GB') : '—'}{st && r.end_date ? ` – ${new Date(r.end_date).toLocaleDateString('en-GB')}` : ''}</div></div>
          <div><div style={{ color: '#667085' }}>{st ? 'Booking value' : 'Monthly rent'}</div><div style={{ fontWeight: 700 }}>{r.value != null ? gbp(Number(r.value)) : '—'}</div></div>
          <div>
            <div style={{ color: '#667085' }}>Commission</div>
            <input type="number" defaultValue={r.commission_amount ?? ''} placeholder={gbp(calcCommission(agents.find(a => a.id === r.agent_id), r))}
              onBlur={e => { const v = e.target.value; if (String(r.commission_amount ?? '') !== v) updateReferralField(r, 'commission_amount', v === '' ? null : Number(v)) }}
              style={{ ...input, padding: '5px 8px', width: 110 }} disabled={r.commission_status === 'paid'} />
          </div>
        </div>
        {r.notes && <div style={{ fontSize: 12.5, color: '#55524b', background: '#fbfaf7', border: '1px solid #ebe7de', borderRadius: 6, padding: '8px 10px', marginBottom: 12, whiteSpace: 'pre-wrap' }}>{r.notes}</div>}
        {!st && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: '#667085', marginBottom: 4 }}>Screening notes (ID, income, references, credit, guarantor)</div>
            <textarea defaultValue={r.screening_notes ?? ''} onBlur={e => { if ((r.screening_notes ?? '') !== e.target.value) updateReferralField(r, 'screening_notes', e.target.value || null) }} style={{ ...input, minHeight: 50 }} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={r.status} onChange={e => setReferralStatus(r, e.target.value)} style={{ ...input, width: 190 }}>
            {REFERRAL_STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          {r.commission_status === 'payable' && <button onClick={() => markPaid(r)} style={btnDark}>Mark commission paid</button>}
          {r.commission_status === 'paid' && <span style={{ fontSize: 12, color: '#059669' }}>Paid {r.paid_at ? new Date(r.paid_at).toLocaleDateString('en-GB') : ''}{r.payout_reference ? ` · Ref ${r.payout_reference}` : ''}</span>}
        </div>
      </div>
    )
  }

  if (loading) {
    return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#98A2B3', fontFamily: "'Inter', sans-serif" }}>Loading…</div>
  }

  return (
    <div style={{ minHeight: '100vh', background: '#fff', fontFamily: "Figtree, Inter, -apple-system, sans-serif", color: TEXT }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap');`}</style>

      {/* Header — CRM-style cream band */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '22px 28px', background: 'linear-gradient(135deg,#FBF4E6,#F3E6C8)', borderBottom: '1px solid #EADBB8' }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 500, color: '#89CFF0', margin: '0 0 2px' }}>{isStaff ? 'Partners' : `Welcome, ${profile?.name?.split(' ')[0] ?? 'Partner'}`}</h1>
          <div style={{ fontSize: 13.5, color: '#89CFF0' }}>
            {isStaff ? 'Investors, the Agent Programme and the partners broadcast — all in one place.' : 'Your investment, payouts and partner updates.'}
          </div>
        </div>
        <a href="/owner-portal" style={btnGold}>Owner Portal →</a>
      </div>

      <div style={{ padding: '20px 28px 40px' }}>

        {/* Membership paywall — investors pay once before the portal unlocks */}
        {locked && (
          <div style={{ ...card, maxWidth: 560, padding: 28 }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: ACCENT_SOFT, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>Unlock your Partners portal</div>
            <div style={{ fontSize: 13, color: '#667085', lineHeight: 1.6, marginBottom: 16 }}>
              A one-time membership of <b style={{ color: TEXT }}>{PARTNER_FEE}</b> gives you full access to your investment dashboard, payouts, the Deal Analyser and the partners broadcast for new opportunities.
            </div>
            {paidReturn ? (
              <div style={{ fontSize: 13, color: '#067647', background: '#ECFDF3', border: '1px solid #ABEFC6', borderRadius: 8, padding: 12 }}>Payment received — unlocking your portal…</div>
            ) : (
              <button onClick={payPartnerFee} disabled={paying} style={{ ...btnGold, opacity: paying ? 0.6 : 1 }}>{paying ? 'Opening payment…' : `Pay ${PARTNER_FEE} one-time`}</button>
            )}
            <div style={{ fontSize: 11, color: '#98A2B3', marginTop: 12 }}>Secure card payment. Your Owner Portal stays available either way.</div>
          </div>
        )}

        {/* Bank transfers partners say they've sent: shown on every staff tab except Investors (where the list is) */}
        {isStaff && staffTab !== 'Investors' && pendingSignups.some(s => s.marked_sent_at) && (() => {
          const n = pendingSignups.filter(s => s.marked_sent_at).length
          const first = pendingSignups.find(s => s.marked_sent_at)
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 16px', border: '1px solid #89CFF0', background: '#fdf7e8', borderRadius: 8, marginBottom: 16 }}>
              <span style={{ width: 22, height: 22, borderRadius: '50%', border: '1.5px solid #89CFF0', color: '#89CFF0', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flexShrink: 0 }}>!</span>
              <div style={{ fontSize: 13, flex: 1, minWidth: 220 }}>
                <b>{n} partner payment{n === 1 ? '' : 's'} to check</b> <span style={{ color: '#6b675e' }}>— {n === 1 && first ? `${first.name}, reference ${first.reference}. ` : ''}Check your bank, then confirm to unlock their account.</span>
              </div>
              <button onClick={() => setStaffTab('Investors')} style={btnDark}>Review</button>
            </div>
          )
        })()}

        {/* Tabs */}
        {!locked && <div style={{ display: 'flex', gap: 14, marginBottom: 20, overflowX: 'auto', borderBottom: '1px solid #E6E9EF' }}>
          {isStaff
            ? STAFF_TABS.map(t => {
                const n = t === 'Investors' ? pendingSignups.filter(s => s.marked_sent_at).length : 0
                return (
                  <button key={t} onClick={() => setStaffTab(t)} style={{ ...chip(staffTab === t), display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {t === 'Investors' ? 'Partners' : t}
                    {n > 0 && <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: '#EF4444', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>}
                  </button>
                )
              })
            : INVESTOR_TABS.map(t => <button key={t} onClick={() => setInvestorTab(t)} style={chip(investorTab === t)}>{t}</button>)}
        </div>}

        {/* ======================= STAFF ======================= */}

        {isStaff && (staffTab === 'Dashboard' || staffTab === 'Agent Programme') && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <div style={{ fontSize: 12.5, color: '#8a857a' }}>Showing the {periodWord}</div>
            <Seg value={period} onChange={setPeriod} options={(['30d', 'quarter', '12m'] as Period[]).map(p => [p, PERIOD_LABEL[p]] as [Period, string])} />
          </div>
        )}

        {isStaff && staffTab === 'Dashboard' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, marginBottom: 14 }}>
              <Kpi label="Active agents" value={String(activeAgents)} delta={agentsJoined} deltaText={`${agentsJoined} joined`} data={agentSeries} />
              <Kpi label="Open referrals" value={String(openReferrals)} {...vsPrev(pRefs.length, prevRefs.length)} data={loggedSeries} />
              <Kpi label="Conversion rate" value={`${convNow}%`} {...vsPrev(convNow, convPrev, n => `${n} pts`)} data={convSeries} />
              <Kpi label="Commission payable" value={gbp(commissionPayable)} deltaText={`${gbp(commissionPending)} pending`} data={payableSeries} highlight />
              <Kpi label="Investor capital" value={agg(staffInvested)} deltaText={`${allOwners.length} investor${allOwners.length === 1 ? '' : 's'} · ${agg(staffReturned)} returned`} data={capitalSeries} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 14, marginBottom: 14 }}>
              <div style={{ gridColumn: 'span 1', minWidth: 0 }}>
                <Panel title="Referrals logged" right={<Legend items={[[ST_COL, 'Short-term (guests)'], [LT_COL, 'Long-term (tenants)']]} />}>
                  <StackedBars bs={bs} a={stSeries} b={ltSeries} aName="Guests" bName="Tenants" empty="No referrals logged in this period yet" />
                </Panel>
              </div>
              <Panel title="Commission paid to agents" meta={`${gbp(paidNow)} in the ${periodWord}`}>
                <TrendLine bs={bs} values={paidSeries} fmt={gbp} empty="No commission paid in this period yet" />
              </Panel>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 14 }}>
              <Panel title="Referral pipeline" meta={PERIOD_LABEL[period]}>
                <Funnel stages={funnel} />
              </Panel>
              <Panel title="Agent leaderboard" meta="by commission earned" pad={false}><div style={{ overflowX: 'auto' }}>
                {topAgents.length === 0
                  ? <div style={{ padding: 18, fontSize: 13, color: '#8a857a' }}>No agents yet. Add one in the Agent Programme tab.</div>
                  : <table style={tbl}>
                      <thead><tr><th style={th}>Agent</th><th style={{ ...th, textAlign: 'right', paddingLeft: 8, paddingRight: 8 }} title="Referrals logged">Refs</th><th style={{ ...th, textAlign: 'right', paddingLeft: 8, paddingRight: 8 }} title="Stayed / moved in">Won</th><th style={{ ...th, textAlign: 'right' }}>Earned</th></tr></thead>
                      <tbody>{topAgents.map(s => (
                        <tr key={s.a.id}>
                          <td style={{ ...td, whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center' }}><Avatar name={s.a.name} />{s.a.name}<span style={{ marginLeft: 8 }}><Badge tone={s.tier.tone}>{s.tier.label}</Badge></span></span></td>
                          <td style={{ ...td, textAlign: 'right', paddingLeft: 8, paddingRight: 8 }}>{s.refs}</td>
                          <td style={{ ...td, textAlign: 'right', paddingLeft: 8, paddingRight: 8 }}>{s.done}</td>
                          <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{gbp(s.paid + s.owed)}</td>
                        </tr>
                      ))}</tbody>
                    </table>}
              </div></Panel>
              <Panel title="Needs attention" right={attention.length ? <Badge tone="amber">{attention.length}</Badge> : <Badge tone="green">All clear</Badge>} pad={false}>
                {attention.length === 0 && <div style={{ padding: 18, fontSize: 13, color: '#8a857a' }}>Nothing needs attention right now.</div>}
                {attention.slice(0, 6).map((x, i) => (
                  <button key={x.key} onClick={x.go} style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '12px 18px', border: 'none', borderTop: i ? '1px solid #f2efe8' : 'none', background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, color: '#191815' }}>{x.title}</div>
                      <div style={{ fontSize: 12, color: '#8a857a', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.sub}</div>
                    </div>
                    <Badge tone={x.tone}>{x.tag}</Badge>
                  </button>
                ))}
                {attention.length > 6 && <div style={{ padding: '10px 18px', fontSize: 12, color: '#8a857a', borderTop: '1px solid #f2efe8' }}>+{attention.length - 6} more</div>}
              </Panel>
            </div>
          </>
        )}

        {isStaff && staffTab === 'Agent Programme' && (
          <>
            {agentsMissing && (
              <div style={{ ...card, marginBottom: 16, borderColor: '#FDB022', background: '#FFFAEB', fontSize: 13 }}>
                The Agent Programme tables aren't in the database yet. Run <b>migrations/add-partners-agent-programme.sql</b> in the Supabase SQL Editor.
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 14 }}>
              <Kpi label="Active agents" value={String(activeAgents)} delta={agentsJoined} deltaText={`${agentsJoined} joined`} data={agentSeries} />
              <Kpi label="Open referrals" value={String(openReferrals)} deltaText={`${inScreening} in screening`} data={loggedSeries} />
              <Kpi label="Payable now" value={gbp(commissionPayable)} deltaText={`${gbp(commissionPending)} pending`} data={payableSeries} highlight />
              <Kpi label={`Paid to agents (${PERIOD_LABEL[period].toLowerCase()})`} value={gbp(paidNow)} {...vsPrev(paidNow, paidPrev, gbp)} data={paidSeries} />
            </div>

            {/* ---- Referral pipeline board ---- */}
            <div style={{ ...panelCard, marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '13px 18px', borderBottom: '1px solid #ebe7de' }}>
                <div style={{ fontSize: 14.5, fontWeight: 600 }}>Referral pipeline</div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Seg value={refFilter} onChange={setRefFilter} options={[['all', 'All'], ['short_term', 'Short-term'], ['long_term', 'Long-term']]} />
                  <button onClick={() => { setShowRefForm(!showRefForm); setRefForm(EMPTY_REFERRAL) }} style={btnDark} disabled={agents.length === 0}>{showRefForm ? 'Close' : 'Log guest / tenant'}</button>
                </div>
              </div>
              <div style={{ padding: 18 }}>
                {agents.length === 0 && !agentsMissing && <div style={{ fontSize: 13, color: '#667085', marginBottom: 12 }}>Add an agent first (Agents, below), then log their guests and tenants here.</div>}
                {showRefForm && (
                  <div style={{ ...card, marginBottom: 16, borderColor: ACCENT }}>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Log a guest or tenant</div>
                    <div style={{ ...formGrid, marginBottom: 12 }}>
                      <Field label="Agent *">
                        <select style={input} value={refForm.agent_id} onChange={e => setRefForm({ ...refForm, agent_id: e.target.value })}>
                          <option value="">Select agent</option>
                          {agents.filter(a => a.status === 'active').map(a => <option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}
                        </select>
                      </Field>
                      <Field label="Type *">
                        <select style={input} value={refForm.referral_type} onChange={e => setRefForm({ ...refForm, referral_type: e.target.value })}>
                          <option value="short_term">Short-term guest</option><option value="long_term">Long-term tenant</option>
                        </select>
                      </Field>
                      {refForm.referral_type === 'short_term' && (
                        <Field label="Booking channel">
                          <select style={input} value={refForm.channel} onChange={e => setRefForm({ ...refForm, channel: e.target.value })}>
                            {Object.entries(CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </Field>
                      )}
                      <Field label={refForm.referral_type === 'short_term' ? 'Guest name *' : 'Tenant name *'}><input style={input} value={refForm.person_name} onChange={e => setRefForm({ ...refForm, person_name: e.target.value })} /></Field>
                      <Field label="Email"><input style={input} value={refForm.person_email} onChange={e => setRefForm({ ...refForm, person_email: e.target.value })} /></Field>
                      <Field label="Phone"><input style={input} value={refForm.person_phone} onChange={e => setRefForm({ ...refForm, person_phone: e.target.value })} /></Field>
                      <Field label="Property">
                        <select style={input} value={refForm.property_id} onChange={e => setRefForm({ ...refForm, property_id: e.target.value })}>
                          <option value="">Select property</option>
                          {bizProperties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </Field>
                      <Field label={refForm.referral_type === 'short_term' ? 'Check-in' : 'Move-in date'}><input style={input} type="date" value={refForm.start_date} onChange={e => setRefForm({ ...refForm, start_date: e.target.value })} /></Field>
                      {refForm.referral_type === 'short_term' && <Field label="Check-out"><input style={input} type="date" value={refForm.end_date} onChange={e => setRefForm({ ...refForm, end_date: e.target.value })} /></Field>}
                      <Field label={refForm.referral_type === 'short_term' ? 'Booking value (£)' : 'Monthly rent (£)'}><input style={input} type="number" value={refForm.value} onChange={e => setRefForm({ ...refForm, value: e.target.value })} /></Field>
                    </div>
                    <div style={{ ...formGrid, marginBottom: 12 }}>
                      <Field label="Commission earned (£), optional"><input style={input} type="number" value={refForm.commission} onChange={e => setRefForm({ ...refForm, commission: e.target.value })} placeholder="Leave blank if not earned yet" /></Field>
                      <Field label="Already paid to the agent?"><select style={input} value={refForm.paid ? 'yes' : 'no'} onChange={e => setRefForm({ ...refForm, paid: e.target.value === 'yes' })}><option value="no">Not yet (owed)</option><option value="yes">Yes, paid</option></select></Field>
                    </div>
                    <Field label="Notes"><textarea style={{ ...input, minHeight: 60 }} value={refForm.notes} onChange={e => setRefForm({ ...refForm, notes: e.target.value })} /></Field>
                    <div style={{ marginTop: 14 }}><button onClick={saveReferral} disabled={saving} style={btnDark}>{saving ? 'Saving…' : 'Log referral'}</button></div>
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  {BOARD.map(([k, label, f]) => {
                    const list = filteredReferrals.filter(f)
                    return (
                      <div key={k} style={{ background: '#fbfaf7', border: '1px solid #ebe7de', borderRadius: 8, padding: 10, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 4px 10px', fontSize: 11.5, letterSpacing: '.06em', textTransform: 'uppercase', fontWeight: 600, color: '#55524b' }}><span>{label}</span><span>{list.length}</span></div>
                        <div style={{ maxHeight: 460, overflowY: 'auto' }}>
                          {list.length === 0 && <div style={{ fontSize: 12, color: '#a8a397', padding: '6px 4px 4px' }}>None</div>}
                          {list.map(r => refTile(r))}
                        </div>
                      </div>
                    )
                  })}
                </div>
                {closedRefs.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <button onClick={() => setShowClosed(!showClosed)} style={btnGhost}>{showClosed ? 'Hide' : 'Show'} closed referrals ({closedRefs.length})</button>
                    {showClosed && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8, marginTop: 10 }}>{closedRefs.map(r => refTile(r))}</div>}
                  </div>
                )}
              </div>
            </div>

            {/* ---- Agents table ---- */}
            <div style={panelCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '13px 18px', borderBottom: '1px solid #ebe7de' }}>
                <div style={{ fontSize: 14.5, fontWeight: 600 }}>Agents</div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#8a857a' }}>{activeAgents} active{agents.length - activeAgents ? ` · ${agents.length - activeAgents} paused` : ''}</span>
                  <button onClick={() => { setShowAgentForm(!showAgentForm); setEditingAgentId(null); setAgentForm(EMPTY_AGENT) }} style={btnGhost}>{showAgentForm ? 'Close' : 'Add agent'}</button>
                </div>
              </div>
              <AgentLinks />
              {showAgentForm && (
                <div id="agent-form" style={{ padding: 18, borderBottom: '1px solid #ebe7de', background: '#fcfbf8' }}>
                  <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>{editingAgentId ? 'Edit agent' : 'New agent'}</div>
                  <div style={{ ...formGrid, marginBottom: 12 }}>
                    <Field label="Name *"><input style={input} value={agentForm.name} onChange={e => setAgentForm({ ...agentForm, name: e.target.value })} /></Field>
                    <Field label="Email"><input style={input} value={agentForm.email} onChange={e => setAgentForm({ ...agentForm, email: e.target.value })} /></Field>
                    <Field label="Phone"><input style={input} value={agentForm.phone} onChange={e => setAgentForm({ ...agentForm, phone: e.target.value })} /></Field>
                    <Field label="Country"><input style={input} value={agentForm.country} onChange={e => setAgentForm({ ...agentForm, country: e.target.value })} placeholder="Jamaica / UK / UAE" /></Field>
                    <Field label="Agent code (auto if blank)"><input style={input} value={agentForm.code} onChange={e => setAgentForm({ ...agentForm, code: e.target.value.toUpperCase() })} /></Field>
                  </div>
                  <div style={{ ...formGrid, marginBottom: 12 }}>
                    <Field label="Short-term commission">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <select style={{ ...input, width: 110 }} value={agentForm.st_rate_type} onChange={e => setAgentForm({ ...agentForm, st_rate_type: e.target.value })}><option value="percent">% of booking</option><option value="flat">Flat £</option></select>
                        <input style={input} type="number" value={agentForm.st_rate} onChange={e => setAgentForm({ ...agentForm, st_rate: e.target.value })} />
                      </div>
                    </Field>
                    <Field label="Long-term commission">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <select style={{ ...input, width: 110 }} value={agentForm.lt_rate_type} onChange={e => setAgentForm({ ...agentForm, lt_rate_type: e.target.value })}><option value="percent">% of month's rent</option><option value="flat">Flat £</option></select>
                        <input style={input} type="number" value={agentForm.lt_rate} onChange={e => setAgentForm({ ...agentForm, lt_rate: e.target.value })} />
                      </div>
                    </Field>
                    <Field label="Payout method">
                      <select style={input} value={agentForm.payout_method} onChange={e => setAgentForm({ ...agentForm, payout_method: e.target.value })}>
                        <option value="bank">Bank transfer</option><option value="wise">Wise</option><option value="stripe">Stripe</option><option value="other">Other</option>
                      </select>
                    </Field>
                    <Field label="Payout details"><input style={input} value={agentForm.payout_details} onChange={e => setAgentForm({ ...agentForm, payout_details: e.target.value })} placeholder="Account name / reference" /></Field>
                  </div>
                  <Field label="Notes"><textarea style={{ ...input, minHeight: 60 }} value={agentForm.notes} onChange={e => setAgentForm({ ...agentForm, notes: e.target.value })} /></Field>
                  <div style={{ marginTop: 12, padding: 12, border: '1px solid #ebe7de', borderRadius: 8, background: '#fff' }}>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>Agent portal login {editingAgentId && agents.find(x => x.id === editingAgentId)?.portal_user_id ? <span style={{ color: '#2e7d4f', fontWeight: 600 }}>(has a login)</span> : <span style={{ color: '#8a857a', fontWeight: 400 }}>(no login yet)</span>}</div>
                    <div style={{ fontSize: 12, color: '#8a857a', marginBottom: 8 }}>Type a password (8+ characters) and press Save agent. This creates their login with the email above, activates them, and lets them sign in at the agent portal. For an agent who already has a login, it sets a new password.</div>
                    <input style={input} type="text" autoComplete="off" placeholder="Password for the agent" value={agentForm.password} onChange={e => setAgentForm({ ...agentForm, password: e.target.value })} />
                  </div>
                  <div style={{ marginTop: 14 }}><button onClick={saveAgent} disabled={saving} style={btnDark}>{saving ? 'Saving…' : 'Save agent'}</button></div>
                </div>
              )}
              {agents.length === 0
                ? <div style={{ padding: 18, fontSize: 13, color: '#8a857a' }}>No agents yet. Add your first agent to start logging guests and tenants.</div>
                : <div style={{ overflowX: 'auto' }}>
                    <table style={{ ...tbl, minWidth: 980 }}>
                      <thead><tr>
                        <th style={th}>Agent</th><th style={th}>Area</th><th style={th}>Tier</th><th style={th}>Rates</th>
                        <th style={{ ...th, textAlign: 'right' }}>Referrals</th><th style={{ ...th, width: 170 }}>Conversion</th>
                        <th style={{ ...th, textAlign: 'right' }}>Paid</th><th style={{ ...th, textAlign: 'right' }}>Owed</th><th style={th}>Payout</th><th style={th}></th>
                      </tr></thead>
                      <tbody>{agentStats.map(s => (
                        <tr key={s.a.id} style={{ opacity: s.a.status === 'active' ? 1 : 0.55 }}>
                          <td style={{ ...td, whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}><Avatar name={s.a.name} />
                              <span><span style={{ fontWeight: 600 }}>{s.a.name}</span><span style={{ fontSize: 11.5, color: '#89CFF0', fontWeight: 700, marginLeft: 6 }}>{s.a.code}</span>
                                <div style={{ fontSize: 11.5, color: '#8a857a' }}>{[s.a.email, s.a.phone].filter(Boolean).join(' · ') || '—'}</div></span>
                            </span>
                          </td>
                          <td style={{ ...td, color: '#55524b' }}>{s.a.country || '—'}</td>
                          <td style={td}>{s.a.status === 'active' ? <Badge tone={s.tier.tone}>{s.tier.label}</Badge> : <Badge tone="grey">Paused</Badge>}</td>
                          <td style={{ ...td, fontSize: 12, color: '#55524b', whiteSpace: 'nowrap' }}>ST {s.a.st_rate_type === 'flat' ? gbp(s.a.st_rate) : `${s.a.st_rate}%`} · LT {s.a.lt_rate_type === 'flat' ? gbp(s.a.lt_rate) : `${s.a.lt_rate}%`}</td>
                          <td style={{ ...td, textAlign: 'right' }}>{s.refs}</td>
                          <td style={td}>{s.conv == null ? <span style={{ fontSize: 12, color: '#a8a397' }}>No closed referrals</span> : <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ flex: 1 }}><Bar pct={s.conv} /></div><span style={{ width: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{s.conv}%</span></div>}</td>
                          <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{gbp(s.paid)}</td>
                          <td style={{ ...td, textAlign: 'right' }}>{s.owed ? gbp(s.owed) : '—'}</td>
                          <td style={td}>{s.owed ? <Badge tone="amber">Payable</Badge> : s.pending ? <Badge tone="blue">{gbp(s.pending)} pending</Badge> : <Badge tone="green">Up to date</Badge>}</td>
                          <td style={{ ...td, whiteSpace: 'nowrap', textAlign: 'right' }}>
                            <button onClick={() => { editAgent(s.a); setTimeout(() => document.getElementById('agent-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50) }} style={{ ...btnGhost, padding: '5px 10px' }}>Edit</button>{' '}
                            <button onClick={() => toggleAgentStatus(s.a)} style={{ ...btnGhost, padding: '5px 10px' }}>{s.a.status === 'active' ? 'Pause' : 'Activate'}</button>
                          </td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>}
            </div>

            {/* ---- Referral detail ---- */}
            {openRef && (
              <div onClick={() => setOpenRefId(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(25,24,21,.45)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '6vh 16px', overflowY: 'auto' }}>
                <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 720 }}>
                  {referralCard(openRef)}
                </div>
              </div>
            )}
          </>
        )}

        {isStaff && staffTab === 'Investors' && (
          <>
            <div style={{ ...grid, marginBottom: 20 }}>
              <Stat label="Partners" value={String(allOwners.length)} sub="All Vacation Rentals owners" />
              <Stat label="Capital In" value={agg(staffInvested)} />
              <Stat label="Capital Returned" value={agg(staffReturned)} />
              <Stat label="Outstanding" value={agg(Math.max(0, staffInvested - staffReturned))} dark />
            </div>

            {/* Public sign-up link: new partners pay the one-time membership and get their own login */}
            <div style={{ ...card, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>Partner sign-up link</div>
                <div style={{ fontSize: 13, color: '#667085', marginTop: 2 }}>Share this with new investors. They pay the {PARTNER_FEE} membership and get their own login.</div>
                {joinLink ? (
                  <div style={{ marginTop: 8, fontSize: 13, background: '#F9FAFB', border: '1px solid #EAECF0', borderRadius: 8, padding: '8px 10px', display: 'inline-block', wordBreak: 'break-all' }}>
                    {typeof window !== 'undefined' ? window.location.host : SITE_HOST}/join/{joinLink.slug}
                  </div>
                ) : (
                  <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, color: '#667085' }}>/join/</span>
                    <input value={joinSlug} onChange={e => setJoinSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="your-business" style={{ ...input, width: 180, padding: '7px 10px' }} />
                  </div>
                )}
              </div>
              {joinLink ? (
                <button onClick={async () => {
                  const url = `${window.location.origin}/join/${joinLink.slug}`
                  try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { prompt('Copy this link:', url) }
                }} style={btnGold}>{copied ? 'Copied ✓' : 'Copy link'}</button>
              ) : (
                <button disabled={!joinSlug || saving} onClick={async () => {
                  if (!businessId) return
                  setSaving(true)
                  const { data, error } = await supabase.from('partner_join_links').insert({ business_id: businessId, slug: joinSlug, headline: 'Become a partner', blurb: null }).select('*').single()
                  setSaving(false)
                  if (error) { alert(error.message.includes('duplicate') ? 'That link name is taken — try another.' : error.message); return }
                  setJoinLink(data)
                }} style={{ ...btnGold, opacity: !joinSlug ? 0.6 : 1 }}>Create link</button>
              )}
            </div>

            {joinLink && (
              <div style={{ ...card, marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>Bank transfer</div>
                    <div style={{ fontSize: 13, color: '#667085', marginTop: 2 }}>New partners can pay by bank transfer. They get a unique reference; you confirm the payment here to unlock them.</div>
                    {joinLink.bank_sort_code && joinLink.bank_account_number ? (
                      <div style={{ fontSize: 13, marginTop: 8, color: '#344054' }}>
                        {joinLink.bank_account_name ?? '—'} · {joinLink.bank_name ?? 'Bank'} · {joinLink.bank_sort_code} · {joinLink.bank_account_number}
                      </div>
                    ) : (
                      <div style={{ fontSize: 13, marginTop: 8, color: '#B54708' }}>Not set up: add your bank details to offer bank transfer.</div>
                    )}
                    <div style={{ fontSize: 12, color: '#667085', marginTop: 4 }}>Payment alerts go to: <b style={{ color: '#344054' }}>{joinLink.alert_email || 'your login email'}</b></div>
                  </div>
                  {!showBankForm && <button onClick={openBankForm} style={btnGhost}>Edit</button>}
                </div>
                {showBankForm && (
                  <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                    {[
                      ['bank_name', 'Bank', 'Metro Bank'],
                      ['bank_account_name', 'Account name', 'Your company name'],
                      ['bank_sort_code', 'Sort code', '00-00-00'],
                      ['bank_account_number', 'Account number', '12345678'],
                      ['alert_email', 'Payment alerts email', 'finance@yourcompany.com'],
                    ].map(([k, l, ph]) => (
                      <div key={k}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#344054', marginBottom: 4 }}>{l}</div>
                        <input value={bankForm[k]} onChange={e => setBankForm({ ...bankForm, [k]: e.target.value })} placeholder={ph} style={{ ...input, width: '100%' }} />
                      </div>
                    ))}
                    <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                      <button onClick={saveBankForm} disabled={saving} style={btnGold}>{saving ? 'Saving…' : 'Save'}</button>
                      <button onClick={() => setShowBankForm(false)} style={btnGhost}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {pendingSignups.length > 0 && (
              <div style={{ ...card, marginBottom: 16, borderColor: '#89CFF0' }}>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Bank transfers to check ({pendingSignups.length})</div>
                <div style={{ fontSize: 13, color: '#667085', marginBottom: 12 }}>When the money shows in your bank with the reference, click Confirm. Their account unlocks and they get a sign-in email.</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {pendingSignups.map(s => (
                    <div key={s.id} style={{ border: '1px solid #EAECF0', borderRadius: 10, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{s.name} <span style={{ fontFamily: 'monospace', fontSize: 12, background: '#F2F4F7', borderRadius: 6, padding: '2px 6px', marginLeft: 4 }}>{s.reference}</span></div>
                        <div style={{ fontSize: 12, color: '#667085' }}>{s.email} · {s.phone}</div>
                        <div style={{ fontSize: 12, marginTop: 2, color: s.marked_sent_at ? '#067647' : '#98A2B3' }}>
                          {s.marked_sent_at ? `Says they paid ${new Date(s.marked_sent_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : `Signed up ${new Date(s.created_at).toLocaleDateString('en-GB')}, not marked as sent yet`}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => signupAction(s, 'confirm')} disabled={saving} style={btnGold}>Confirm</button>
                        <button onClick={() => signupAction(s, 'cancel')} disabled={saving} style={btnGhost}>Cancel</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={card}>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Partner accounts</div>
              {allOwners.length === 0 && <div style={{ fontSize: 13, color: '#98A2B3' }}>No partners yet. Owners created in Vacation Rentals appear here automatically.</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {allOwners.map(o => {
                  const t = ownerTotals(o)
                  const n = (o.property_ids ?? []).length
                  return (
                    <div key={o.id} style={{ border: '1px solid #EAECF0', borderRadius: 10, padding: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{o.name ?? 'Unnamed owner'}</div>
                          <div style={{ fontSize: 12, color: '#667085' }}>{o.email ?? '—'} · {n} propert{n === 1 ? 'y' : 'ies'} · {o.user_id ? 'Can sign in' : 'No login yet'}</div>
                          <div style={{ fontSize: 12, color: '#667085' }}>Access: <b style={{ color: '#344054' }}>{accessSummary(o)}</b></div>
                          <div style={{ fontSize: 12, color: '#667085', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                            Membership ({PARTNER_FEE}): {o.partner_paid_at
                              ? <><Pill status="paid" label={`Paid ${new Date(o.partner_paid_at).toLocaleDateString('en-GB')}`} /><span style={{ fontSize: 11, color: '#98A2B3' }}>{/^(pi_|cs_)/.test(o.partner_payment_ref ?? '') ? 'by card' : /^bank:/.test(o.partner_payment_ref ?? '') ? `by bank transfer (${(o.partner_payment_ref as string).slice(5)})` : (o.partner_payment_ref ?? '')}</span><button onClick={() => setPartnerPaid(o, false)} style={{ background: 'none', border: 'none', color: '#98A2B3', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>Undo</button></>
                              : <><Pill status="pending" label="Unpaid" /><button onClick={() => setPartnerPaid(o, true)} style={{ background: 'none', border: 'none', color: ACCENT, fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>Mark paid / waive</button></>}
                          </div>
                          {o.partner_paid_at && (
                            <div style={{ fontSize: 11, color: '#98A2B3', marginTop: 2 }}>
                              {o.partner_confirmed_by
                                ? <>Confirmed by <b style={{ color: '#667085', fontWeight: 600 }}>{o.partner_confirmed_by}</b> on {new Date(o.partner_confirmed_at ?? o.partner_paid_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</>
                                : 'Confirmed before audit tracking started'}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => setLinkOwnerId(linkOwnerId === o.id ? null : o.id)} style={btnGhost}>{linkOwnerId === o.id ? 'Close' : 'Long-term'}</button>
                          <button onClick={() => setDocsOwnerId(docsOwnerId === o.id ? null : o.id)} style={btnGhost}>{docsOwnerId === o.id ? 'Close' : 'Documents'}</button>
                          <button onClick={() => setRepayOwnerId(repayOwnerId === o.id ? null : o.id)} style={btnGhost}>{repayOwnerId === o.id ? 'Close' : 'Investment'}</button>
                          <button onClick={() => openAccess(o)} style={btnGhost}>{accessOwnerId === o.id ? 'Close' : 'Access'}</button>
                          <a href="/owner-portal" style={{ ...btnGold, padding: '7px 12px', fontSize: 12 }}>Manage in Owner Portal</a>
                        </div>
                      </div>
                      {linkOwnerId === o.id && (
                        <div style={{ marginBottom: 12 }}><LongTermLink ownerId={o.id} /></div>
                      )}
                      {docsOwnerId === o.id && (
                        <div style={{ marginBottom: 12 }}><PartnerDocuments ownerId={o.id} /></div>
                      )}
                      {repayOwnerId === o.id && (
                        <div style={{ marginBottom: 12 }}><RepaymentPanel ownerId={o.id} /></div>
                      )}
                      {accessOwnerId === o.id && (
                        <div style={{ background: '#F9FAFB', border: '1px solid #EAECF0', borderRadius: 10, padding: 14, marginBottom: 12 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>What can {o.name?.split(' ')[0] ?? 'this partner'} see?</div>
                          <div style={{ fontSize: 12, color: '#667085', marginBottom: 12 }}>Partners is always on. Tick anything else they should have.</div>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 2 }}><input type="checkbox" checked={accessViewOnly} onChange={e => setAccessViewOnly(e.target.checked)} />View only</label>
                          <div style={{ fontSize: 11, color: '#667085', marginBottom: 12 }}>They can open everything ticked below but cannot change anything. Messages and replies still work. Only applies when you tick something extra.</div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Modules</div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6, marginBottom: 12 }}>
                            {PARTNER_GRANTABLE_MODULES.map(m => (
                              <label key={m.k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                                <input type="checkbox" checked={accessForm.includes(m.k)} onChange={() => toggleAccess(m.k)} />{m.l}
                              </label>
                            ))}
                          </div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Staff Centre</div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6, marginBottom: 14 }}>
                            {STAFF_CENTRE_TABS.map(t => t.k === 'partners' ? (
                              <label key={t.k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#98A2B3' }}>
                                <input type="checkbox" checked disabled />{t.l} (always)
                              </label>
                            ) : (
                              <label key={t.k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                                <input type="checkbox" checked={accessForm.includes(`sc:${t.k}`)} onChange={() => toggleAccess(`sc:${t.k}`)} />{t.l}
                              </label>
                            ))}
                          </div>
                          <button onClick={() => saveAccess(o)} disabled={saving} style={btnGold}>{saving ? 'Saving…' : 'Save access'}</button>
                        </div>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 12, marginBottom: 8 }}>
                        <div><div style={{ color: '#667085' }}>Invested</div><div style={{ fontWeight: 700 }}>{money(t.inv, o.currency)}</div></div>
                        <div><div style={{ color: '#667085' }}>Returned</div><div style={{ fontWeight: 700 }}>{money(t.ret, o.currency)}</div></div>
                        <div><div style={{ color: '#667085' }}>Outstanding</div><div style={{ fontWeight: 700 }}>{money(t.out, o.currency)}</div></div>
                      </div>
                      <Bar pct={t.pct} />
                      <div style={{ fontSize: 11, color: '#667085', marginTop: 4 }}>{t.inv > 0 ? `${t.pct.toFixed(0)}% paid back` : 'Set capital invested in Owner Portal → ROI Per Owner'}</div>
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        )}

        {isStaff && staffTab === 'Broadcast' && (
          <PartnerBroadcast businessId={businessId} userId={userId} authorName={authorName} authorRole="staff" isStaff />
        )}

        {/* ======================= INVESTOR ======================= */}

        {inv && investorTab === 'Deal Analyser' && (
          <div style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 12, overflow: 'hidden' }}>
            <InvestPage />
          </div>
        )}

        {inv && investorTab === 'Broadcast' && (
          <PartnerBroadcast businessId={businessId} userId={userId} authorName={authorName} authorRole="investor" isStaff={false} />
        )}

        {inv && investorTab === 'Dashboard' && (
          <div style={{ display: 'inline-flex', gap: 4, background: '#fff', border: '1px solid #E6E9EF', borderRadius: 20, padding: 3, marginBottom: 14 }}>
            {(['short', 'long'] as const).map(k => <button key={k} onClick={() => setTerm(k)} style={{ border: 0, background: term === k ? '#2F6DB5' : 'transparent', color: term === k ? '#fff' : '#667085', font: 'inherit', fontWeight: 600, fontSize: 13, padding: '6px 14px', borderRadius: 16, cursor: 'pointer' }}>{k === 'short' ? 'Short term' : 'Long term'}</button>)}
          </div>
        )}

        {inv && investorTab === 'Dashboard' && term === 'long' && <LongTermDashboard data={lt} />}

        {inv && investorTab === 'Dashboard' && term === 'short' && (
          <>
            <div style={{ ...grid, marginBottom: 16 }}>
              <Stat label="Capital Invested" value={pgbp(invested)} />
              <Stat label="Capital Returned" value={pgbp(returned)} sub={`${paybackPct.toFixed(0)}% paid back`} />
              <Stat label="Outstanding" value={pgbp(outstanding)} />
              <Stat label="ROI to date" value={`${roi.toFixed(1)}%`} sub="Net profit ÷ capital" dark />
            </div>
            <div style={{ ...card, marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                <span>Payback progress</span><span>{pgbp(returned)} of {pgbp(invested)}</span>
              </div>
              <Bar pct={paybackPct} />
              {upcoming > 0 && <div style={{ fontSize: 12, color: '#D97706', marginTop: 8 }}>{pgbp(upcoming)} in statements sent and awaiting payment</div>}
            </div>
            <div style={{ ...grid, marginBottom: 16 }}>
              <Stat label="Guest Revenue" value={pgbp(revenue)} />
              <Stat label="Your Share (60%)" value={pgbp(ownerShare)} />
              <Stat label="Expenses" value={pgbp(expenses)} />
              <Stat label="Net Profit" value={pgbp(netProfit)} />
            </div>
            <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 700 }}>Full property detail</div>
                <div style={{ fontSize: 13, color: '#667085' }}>Bookings, calendar, maintenance, statements and messages.</div>
              </div>
              <a href="/owner-portal" style={btnGold}>Open Owner Portal →</a>
            </div>
          </>
        )}

        {inv && investorTab === 'Investments' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {Number(profile?.invested) > 0 && (
              <div style={card}>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Your investment and repayments</div>
                <RepaymentPanel />
              </div>
            )}
            {properties.length === 0 && <div style={{ ...card, fontSize: 13, color: '#98A2B3' }}>No properties linked to your account yet.</div>}
            {properties.map(p => {
              const s = propertyStats(p)
              const onboarding = s.stage < TOTAL_STAGES
              return (
                <div key={p.id} style={card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{p.name}</div>
                      <div style={{ fontSize: 12, color: '#667085' }}>{p.address ?? ''}</div>
                    </div>
                    <Pill status={onboarding ? 'onboarding' : 'live'} label={onboarding ? 'Onboarding' : 'Live'} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, fontSize: 12, marginBottom: 12 }}>
                    <div><div style={{ color: '#667085' }}>Guest revenue</div><div style={{ fontWeight: 700, fontSize: 14 }}>{pgbp(s.rev)}</div></div>
                    <div><div style={{ color: '#667085' }}>Your share</div><div style={{ fontWeight: 700, fontSize: 14 }}>{pgbp(s.share)}</div></div>
                    <div><div style={{ color: '#667085' }}>Bookings</div><div style={{ fontWeight: 700, fontSize: 14 }}>{s.count}</div></div>
                    <div><div style={{ color: '#667085' }}>Occupancy (90d)</div><div style={{ fontWeight: 700, fontSize: 14 }}>{s.occ}%</div></div>
                  </div>
                  {onboarding && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#667085', marginBottom: 4 }}>
                        <span>Onboarding</span><span>{s.stage} of {TOTAL_STAGES} steps</span>
                      </div>
                      <Bar pct={(s.stage / TOTAL_STAGES) * 100} />
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {inv && investorTab === 'Maintenance' && (() => {
          const done = (t: any) => ['resolved', 'completed', 'closed', 'done'].includes(String(t.status).toLowerCase())
          const started = (t: any) => !done(t) && ['in_progress', 'in progress', 'assigned', 'scheduled', 'ongoing'].includes(String(t.status).toLowerCase())
          const all = [...tickets].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
          const open = all.filter(t => !done(t)), solved = all.filter(done)
          const pname = (id: string) => properties.find(x => x.id === id)?.name ?? lt?.properties.find(x => x.id === id)?.name ?? 'Property'
          const when = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
          const step = (on: boolean, label: string, last = false) => (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: on ? '#067647' : '#98A2B3', fontWeight: on ? 700 : 500 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: on ? '#067647' : '#D0D5DD', display: 'inline-block' }} />{label}{!last && <span style={{ color: '#D0D5DD', margin: '0 4px' }}>—</span>}
            </span>
          )
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={grid}>
                <Stat label="Open issues" value={String(open.length)} sub="Reported, not yet solved" />
                <Stat label="Solved" value={String(solved.length)} sub="Completed by our team" dark />
              </div>
              <div style={card}>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Maintenance across your properties</div>
                <div style={{ fontSize: 12, color: '#667085', marginBottom: 12 }}>Each issue appears here as soon as it is reported by a guest, tenant or our team, and updates as we work on it.</div>
                {all.length === 0 && !lt?.properties?.length && <div style={{ fontSize: 13, color: '#98A2B3' }}>No issues reported on your properties.</div>}
                {all.length === 0 && !!lt?.properties?.length && <div style={{ fontSize: 13, color: '#98A2B3' }}>No short-stay issues. Long-term property issues are below.</div>}
                {all.map(t => (
                  <div key={t.id} style={{ borderTop: '1px solid #F2F4F7', padding: '12px 0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{t.title || t.issue_type || 'Issue'}</div>
                        <div style={{ fontSize: 12, color: '#667085' }}>{pname(t.property_id)} · Reported {when(t.created_at)}{t.priority ? ` · ${t.priority} priority` : ''}</div>
                        {t.description && <div style={{ fontSize: 12, color: '#475467', marginTop: 4 }}>{t.description}</div>}
                      </div>
                      <Pill status={done(t) ? 'paid' : 'pending'} label={done(t) ? 'Solved' : started(t) ? 'In progress' : 'Reported'} />
                    </div>
                    <div style={{ marginTop: 8 }}>{step(true, 'Reported')}{step(done(t) || started(t), 'In progress')}{step(done(t), 'Solved', true)}</div>
                  </div>
                ))}
              </div>
              {!!lt?.properties?.length && <LandlordPaymentsForPartners />}
              {!!lt?.properties?.length && (
                <div style={card}>
                  <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Long-term properties</div>
                  <div style={{ fontSize: 12, color: '#667085', marginBottom: 12 }}>Issues reported by tenants after you were linked to the property, with every stage, the fix and any invoices.</div>
                  <MaintenanceFeed role="partner" />
                </div>
              )}
            </div>
          )
        })()}

        {inv && investorTab === 'Documents' && (
          <div style={card}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Your documents</div>
            <PartnerDocuments />
          </div>
        )}

        {inv && investorTab === 'Payouts' && (
          <div style={card}>
            <div style={{ ...grid, marginBottom: 16 }}>
              <Stat label="Paid to you" value={pgbp(returned)} />
              <Stat label="Awaiting payment" value={pgbp(upcoming)} />
            </div>
            {statements.length === 0 && <div style={{ fontSize: 13, color: '#98A2B3' }}>No statements yet.</div>}
            {statements.map(s => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderTop: '1px solid #F2F4F7', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{s.property_name ?? 'Statement'}</div>
                  <div style={{ fontSize: 12, color: '#667085' }}>
                    {new Date(s.period_start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {new Date(s.period_end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {' · '}Gross {pgbp(Number(s.gross_revenue) || 0)} · Fee {pgbp(Number(s.management_fee) || 0)} · Expenses {pgbp(Number(s.expenses) || 0)}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontWeight: 800 }}>{pgbp(Number(s.owner_amount) || 0)}</div>
                  <Pill status={s.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
