'use client'
import { TrinityIcon } from '@/components/ai/TrinityShield'
import React from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useState, useEffect } from 'react'
import { useRole, ROLE_MODULES, getScTabs, resolveAccess } from '@/lib/useRole'
import NotificationBell from '@/components/NotificationBell'
import { useSidebarCollapse, SIDEBAR_EXPANDED_WIDTH, SIDEBAR_COLLAPSED_WIDTH } from '@/lib/sidebar-context'
import { BRAND_NAME } from '@/lib/brand'
import { useFleetAccess } from '@/lib/fleet-access'
import { staffApi } from '@/lib/staff-api'
import { cur, setCur } from '@/lib/company-currency'
import { STAFF_HUBS, NON_HUMAN_HUBS, HUMAN_HUB_HREF, humanHubTabs, tabMatches } from '@/lib/staffHubs'
import { INTERNAL_NAME, PERSONAL_NAME, INTERNAL_TABS, PERSONAL_TABS } from '@/lib/owner-tabs'

const NAV_GROUPS = [
  {
    label: 'NOVOURQ Ecosystem',
    module: 'staffcentre',
    staffCentre: true,
    items: [
      // Grouped into hubs — see lib/staffHubs.ts (tabs show along the top of each page)
      ...STAFF_HUBS.filter(h => NON_HUMAN_HUBS.includes(h.label)).flatMap(h => {
        const hub = { href: h.tabs[0].href, label: h.label, key: 'staffcentre', icon: h.icon, hubTabs: h.tabs }
        // Real Estate Intelligence (estate agency, developments, short stays, property management) sits between Dashboard and The Holy Trinity
        return h.label === 'Dashboard'
          ? [hub, { href: '/property', label: 'Real Estate Intelligence', key: 'pm', icon: 'building', badge: 'pm', requiresModule: 'pm' }]
          : [hub]
      }),
      // One link; the people-run hubs open from its page (app/staff-centre/human-intelligence)
      { href: HUMAN_HUB_HREF, label: 'Human Intelligence Hub', key: 'staffcentre', icon: 'users', hubTabs: humanHubTabs() },
    ]
  },
]

const PLAN_FEATURES: Record<string, string[]> = {
  starter:      ['dashboard','properties','cleaning','maintenance','turnovers','team','pm','dev','str','estate','invest','ai','ai','staffcentre'],
  growth:       ['dashboard','properties','cleaning','maintenance','turnovers','bookings','owners','analytics','integrations','team','reports','documents','guest-comms','audit','pm','dev','str','estate','invest','ai','ai','staffcentre'],
  professional: ['dashboard','properties','cleaning','maintenance','turnovers','bookings','owners','analytics','integrations','team','reports','documents','guest-comms','audit','pm','dev','str','estate','invest','ai','ai','staffcentre'],
  bundle:       ['dashboard','properties','cleaning','maintenance','turnovers','bookings','owners','analytics','integrations','team','reports','documents','guest-comms','audit','pm','dev','str','estate','invest','ai','ai','staffcentre'],
}

function Icon({ name, size = 16, color = 'currentColor' }: { name: string; size?: number; color?: string }) {
  const s = { width: size, height: size, display: 'block', flexShrink: 0 }
  const icons: Record<string, React.ReactElement> = {
    car:      <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 17h14M3 13l2-6h14l2 6v4H3z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/></svg>,
    cart:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>,
    help:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>,
    mail:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/></svg>,
    home:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
    calendar: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
    building: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>,
    trinity:  <TrinityIcon size={size} color={color} strokeWidth={1.7} />,
    sparkles: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v3M12 18v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M3 12h3M18 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12"/></svg>,
    wrench:   <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>,
    refresh:  <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/></svg>,
    users:    <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>,
    chart:    <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>,
    plug:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M9 3v4m6-4v4M3 9h4m10 0h4"/></svg>,
    team:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>,
    taxshield: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z"/><polyline points="8.5 12 11 14.5 15.5 9.5"/></svg>,
    file:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
    folder:   <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>,
    message:  <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>,
    shield:   <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
    logout:   <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
    revenue:  <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>,
    bookmark: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>,
    bell:     <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>,
    search:   <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
    map:      <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>,
    report:   <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="8" y1="9" x2="10" y2="9"/></svg>,
    headset:  <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 18v-6a9 9 0 0118 0v6"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z"/></svg>,
    contacts: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>,
    trendingup: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>,
    calculator: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="8" y2="10"/><line x1="12" y1="10" x2="12" y2="10"/><line x1="16" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="8" y2="14"/><line x1="12" y1="14" x2="12" y2="14"/><line x1="16" y1="14" x2="16" y2="14"/><line x1="8" y1="18" x2="12" y2="18"/><line x1="16" y1="18" x2="16" y2="18"/></svg>,
    phone:    <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.362 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0122 16.92z"/></svg>,
    graduation: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5"/></svg>,
    settings: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
    userplus: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M19 8v6M16 11h6"/></svg>,
    wallet: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7a2 2 0 0 1 2-2h12v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2Z"/><circle cx="16" cy="14.5" r="1.2"/></svg>,
    cyber: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="7.5 12 10 12 11.5 9 13 15 14.5 12 16.5 12"/></svg>,
    audit: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v2H9zM9 11h6M9 15h6"/></svg>,
    notes: <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/><path d="M8 9h8"/></svg>,
    globe:    <svg style={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>,
  }
  return icons[name] ?? <span style={{ width: size, height: size, display: 'block' }} />
}

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [plan, setPlan] = useState('bundle')
  const [modules, setModules] = useState<string[]>(['aipm','invest','str','pm','dev','ea'])
  const [userEmail, setUserEmail] = useState('')
  // Free-trial end date (only while the company's subscription is trialing), for the countdown in the footer.
  const [trialEnd, setTrialEnd] = useState<string | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [search, setSearch] = useState('')
  // The company's currency symbol. Pages read it when they draw, so if it differs from what this browser has kept, keep the new one and reload once.
  useEffect(() => {
    staffApi<{ symbol: string }>('/api/company-currency').then(d => {
      if (d.symbol && d.symbol !== cur()) { setCur(d.symbol); try { if (!sessionStorage.getItem('cur-reloaded')) { sessionStorage.setItem('cur-reloaded', '1'); window.location.reload() } } catch { /* shown after the next page load */ } }
    }).catch(() => {})
  }, [])
  useEffect(() => {
    const read = () => setSearch(window.location.search)
    const h: any = window.history
    if (!h.__operoNav) {
      h.__operoNav = true
      for (const m of ['pushState', 'replaceState'] as const) {
        const orig = h[m].bind(h)
        h[m] = (...args: any[]) => { const r = orig(...args); setTimeout(() => window.dispatchEvent(new Event('opero:nav')), 0); return r }
      }
    }
    read(); window.addEventListener('popstate', read); window.addEventListener('opero:nav', read)
    return () => { window.removeEventListener('popstate', read); window.removeEventListener('opero:nav', read) }
  }, [pathname])
  const { role, hasSettings, modules: teamModules, isPlatformOwner, ownerTabs } = useRole()
  const fleetAccess = useFleetAccess()

  // Red counts on menu items: things waiting for attention in each area
  // (one database call, see sidebar_counts() in Supabase). Partners get none.
  useEffect(() => {
    let alive = true
    async function loadCounts() {
      const { data, error } = await supabase.rpc('sidebar_counts')
      if (alive && !error && data) setCounts(data as Record<string, number>)
    }
    loadCounts()
    const t = setInterval(loadCounts, 60000)
    return () => { alive = false; clearInterval(t) }
  }, [pathname])
  const { collapsed, toggle } = useSidebarCollapse()

  useEffect(() => {
    async function loadPlan() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        setUserEmail(user.email ?? '')
        // Staff and partners use their business's subscription
        const ownerId = (await resolveAccess(user)).businessId
        const { data: sub } = await supabase.from('subscriptions').select('plan, modules, status, trial_end').eq('user_id', ownerId).single()
        // Internal portal: every module is always on, whatever the subscription row says.
        void sub
        setTrialEnd(sub?.status === 'trialing' && sub?.trial_end ? sub.trial_end : null)
      }
    }
    loadPlan()
  }, [])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const features = PLAN_FEATURES[plan] ?? PLAN_FEATURES.starter

  function buildNav(isCollapsed: boolean) {
    return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Logo */}
      <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid #C9DEF3', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/novouq-logo.jpg" alt="NOVOURQ" style={{ width: 28, height: 28, objectFit: 'contain' }} />
          {!isCollapsed && <span style={{ fontSize: 15, fontWeight: 700, color: '#1B2F4B', letterSpacing: '-0.3px' }}>NOVOURQ</span>}
        </div>
        {!isCollapsed && <NotificationBell />}
      </div>
      <button
        onClick={toggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="desktop-sidebar"
        style={{ display: 'flex', alignItems: 'center', justifyContent: isCollapsed ? 'center' : 'flex-end', padding: isCollapsed ? '8px 0' : '6px 14px', border: 'none', background: 'transparent', cursor: 'pointer', color: '#2F6DB5', borderBottom: '1px solid #C9DEF3' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: collapsed ? 'rotate(180deg)' : 'none' }}><polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/></svg>
      </button>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '8px 10px', overflowY: 'auto' }}>
        {NAV_GROUPS.map((group, gi) => {
          const roleModules = teamModules ?? ROLE_MODULES[role] ?? ['str','pm','dev','estate']
          const hasModule = (group as any).staffCentre
            ? modules.length > 0
            : (group as any).roleOnly
            ? roleModules.includes((group as any).module)
            : (modules.includes(group.module) && roleModules.includes(group.module))
          const scTabs = (group as any).staffCentre ? getScTabs(role, teamModules) : []
          // Partners only see what they've been given — no locked/greyed-out items
          const isPartner = role === 'Partner'
          const itemAllowed = (it: any) => it.requiresModule
            ? (modules.includes(it.requiresModule) && roleModules.includes(it.requiresModule))
            : it.scTab ? (hasModule && scTabs.includes(it.scTab)) : hasModule
          if (isPartner && !group.items.some((it: any) => itemAllowed(it) && !String(it.href).startsWith('/settings'))) return null
          return (
            <div key={group.label}>
              {gi > 0 && <div style={{ height: 1, background: '#C9DEF3', margin: '6px 0' }} />}
              {!isCollapsed && !(group as any).hideHeading && (
                <div style={{ fontSize: 10, fontWeight: 700, color: '#2F6DB5', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '6px 10px 4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  {group.label}
                </div>
              )}
              {group.items.map((item: any) => {
                let { href, icon, label, key, requiresModule, scTab, badge, hubTabs } = item
                let badgeCount = badge ? (counts[badge] ?? 0) : 0
                let itemHasModule: boolean, active: boolean
                if (hubTabs) {
                  // A hub: open the first tab this person can see; badge = total of its tabs
                  const allowed = (hubTabs as any[]).filter(t => itemAllowed(t) && !(isPartner && t.href.startsWith('/settings')))
                  itemHasModule = allowed.length > 0
                  if (itemHasModule) { href = allowed[0].href; requiresModule = allowed[0].requiresModule }
                  badgeCount = allowed.reduce((a, t) => a + (t.badge ? (counts[t.badge] ?? 0) : 0), 0)
                  active = (hubTabs as any[]).some(t => tabMatches(t, pathname, search))
                } else {
                  itemHasModule = itemAllowed({ requiresModule, scTab })
                  const [hp, hq] = href.split('?')
                  const cur = new URLSearchParams(search).get('section')
                  active = pathname === hp && (hq ? new URLSearchParams(hq).get('section') === cur : !NAV_GROUPS.some((g: any) => g.items.some((it: any) => { const [p2, q2] = String(it.href).split('?'); return p2 === hp && q2 && new URLSearchParams(q2).get('section') === cur })))
                  if (href === '/property' && ['/pm', '/estate', '/str', '/dev'].some(p => pathname === p || pathname.startsWith(p + '/'))) active = true
                }
                if (isPartner && (!itemHasModule || String(href).startsWith('/settings'))) return null
                const hasAccess = itemHasModule && features.includes(key)
                const linkHref = itemHasModule ? href : (requiresModule ? '/modules' : '#')
                return (
                  <Link key={href + label} href={linkHref}
                    data-active={active ? '1' : undefined}
                    title={isCollapsed ? label : undefined}
                    onClick={(e: any) => { if (!itemHasModule && !requiresModule) e.preventDefault(); else if (itemHasModule && !hasAccess) e.preventDefault(); else setOpen(false) }}
                    style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: active ? 600 : 400, background: active ? '#B9D6F2' : 'transparent', color: !itemHasModule ? '#89CFF0' : !hasAccess ? '#89CFF0' : active ? '#1D4E89' : '#1B2F4B', cursor: itemHasModule && hasAccess ? 'pointer' : 'not-allowed', opacity: !itemHasModule ? 0.5 : 1 }}>
                    <Icon name={icon} size={16} color={!itemHasModule ? '#89CFF0' : !hasAccess ? '#89CFF0' : active ? '#1D4E89' : '#2F6DB5'} />
                    {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>{label}</span>}
                    {itemHasModule && badgeCount > 0 && (
                      isCollapsed
                        ? <span style={{ position: 'absolute', top: 5, left: '50%', marginLeft: 5, width: 8, height: 8, borderRadius: '50%', background: '#EF4444', border: '1.5px solid #EAF3FC' }} />
                        : <span title={`${badgeCount} waiting`} style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: '#EF4444', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>{badgeCount > 99 ? '99+' : badgeCount}</span>
                    )}
                  </Link>
                )
              })}
            </div>
          )
        })}
        {role !== 'Partner' && (() => {
          const on = pathname === '/help' || pathname.startsWith('/help/')
          return (
            <Link href="/help" data-active={on ? '1' : undefined} title={isCollapsed ? 'Help Centre' : undefined} onClick={() => setOpen(false)}
              style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#B9D6F2' : 'transparent', color: on ? '#1D4E89' : '#1B2F4B' }}>
              <Icon name="help" size={16} color={on ? '#1D4E89' : '#2F6DB5'} />
              {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>Help Centre</span>}
            </Link>
          )
        })()}
        {hasSettings && (() => {
          const on = pathname === '/integrations' || pathname.startsWith('/integrations/')
          return (
            <Link href="/integrations" data-active={on ? '1' : undefined} title={isCollapsed ? 'Integrations' : undefined} onClick={() => setOpen(false)}
              style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#B9D6F2' : 'transparent', color: on ? '#1D4E89' : '#1B2F4B' }}>
              <Icon name="plug" size={16} color={on ? '#1D4E89' : '#2F6DB5'} />
              {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>Integrations</span>}
            </Link>
          )
        })()}
        {hasSettings && (() => {
          const on = pathname === '/settings' || pathname.startsWith('/settings/')
          return (
            <Link href="/settings" data-active={on ? '1' : undefined} title={isCollapsed ? 'Settings' : undefined} onClick={() => setOpen(false)}
              style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#B9D6F2' : 'transparent', color: on ? '#1D4E89' : '#1B2F4B' }}>
              <Icon name="settings" size={16} color={on ? '#1D4E89' : '#2F6DB5'} />
              {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>Settings</span>}
            </Link>
          )
        })()}
        {role !== 'Partner' && (isPlatformOwner || ownerTabs.length > 0 || getScTabs(role, teamModules).includes('creators')) && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #C9DEF3' }}>
            {!isCollapsed && <div style={{ fontSize: 10, fontWeight: 700, color: '#2F6DB5', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '4px 10px' }}>{INTERNAL_NAME}</div>}
            {INTERNAL_TABS.filter(t => (isPlatformOwner || ownerTabs.includes(t.key)) && (t.key !== 'fleet' && t.key !== 'commerce' || fleetAccess === 'view' || fleetAccess === 'full')).map(t => {
              const on = pathname === t.href || pathname.startsWith(t.href + '/')
              return (
                <Link key={t.href} href={t.href} data-active={on ? '1' : undefined} title={isCollapsed ? t.label : undefined} onClick={() => setOpen(false)}
                  style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#B9D6F2' : 'transparent', color: on ? '#1D4E89' : '#1B2F4B' }}>
                  <Icon name={t.icon} size={16} color={on ? '#1D4E89' : '#2F6DB5'} />
                  {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>{t.label}</span>}
                </Link>
              )
            })}
            {getScTabs(role, teamModules).includes('creators') && (() => {
              const on = pathname === '/staff-centre/creators' || pathname.startsWith('/staff-centre/creators/')
              return (
                <Link href="/staff-centre/creators" data-active={on ? '1' : undefined} title={isCollapsed ? 'Foundation Program' : undefined} onClick={() => setOpen(false)}
                  style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#B9D6F2' : 'transparent', color: on ? '#1D4E89' : '#1B2F4B' }}>
                  <Icon name="users" size={16} color={on ? '#1D4E89' : '#2F6DB5'} />
                  {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>Foundation Program</span>}
                </Link>
              )
            })()}
          </div>
        )}
        {isPlatformOwner && role !== 'Partner' && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #C9DEF3' }}>
            {!isCollapsed && <div style={{ fontSize: 10, fontWeight: 700, color: '#2F6DB5', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '4px 10px' }}>{PERSONAL_NAME}</div>}
            {PERSONAL_TABS.map(t => {
              const on = pathname === t.href || pathname.startsWith(t.href + '/')
              return (
                <Link key={t.href} href={t.href} data-active={on ? '1' : undefined} title={isCollapsed ? t.label : undefined} onClick={() => setOpen(false)}
                  style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: isCollapsed ? '9px 0' : '7px 10px', justifyContent: isCollapsed ? 'center' : 'flex-start', borderRadius: 7, marginBottom: 1, textDecoration: 'none', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#B9D6F2' : 'transparent', color: on ? '#1D4E89' : '#1B2F4B' }}>
                  <Icon name={t.icon} size={16} color={on ? '#1D4E89' : '#2F6DB5'} />
                  {!isCollapsed && <span style={{ flex: 1, lineHeight: 1 }}>{t.label}</span>}
                </Link>
              )
            })}
          </div>
        )}
      </nav>

      {/* Bottom */}
      <div style={{ padding: '10px', borderTop: '1px solid #C9DEF3' }}>
        {trialEnd && (() => {
          const daysLeft = Math.max(0, Math.ceil((new Date(trialEnd).getTime() - Date.now()) / 86400000))
          const urgent = daysLeft <= 3
          const label = daysLeft === 0 ? 'Trial ends today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left in trial`
          return (
            <div title={`Free trial ends ${new Date(trialEnd).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`}
              style={{ margin: '0 0 8px', padding: isCollapsed ? '6px 0' : '8px 10px', borderRadius: 8, textAlign: 'center', fontSize: isCollapsed ? 11 : 12, fontWeight: 700, background: urgent ? '#FEF3C7' : '#fff', border: `1px solid ${urgent ? '#F5D78A' : '#C9DEF3'}`, color: urgent ? '#B45309' : '#2F6DB5' }}>
              {isCollapsed ? `${daysLeft}d` : label}
            </div>
          )
        })()}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 7, justifyContent: isCollapsed ? 'center' : 'flex-start' }}>
          <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#C9DEF3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#2F6DB5', flexShrink: 0 }} title={isCollapsed ? userEmail : undefined}>
            {userEmail.charAt(0).toUpperCase()}
          </div>
          {!isCollapsed && (
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: '#1B2F4B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userEmail.split('@')[0]}</div>
              <div style={{ fontSize: 11, color: '#2F6DB5' }}>{isPlatformOwner ? 'Platform Owner' : role}</div>
            </div>
          )}
          {!isCollapsed && (
            <button onClick={handleSignOut} title="Sign out" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: '#2F6DB5', display: 'flex' }}>
              <Icon name="logout" size={14} color="#2F6DB5" />
            </button>
          )}
        </div>
      </div>
    </div>
    )
  }
  const nav = buildNav(collapsed)
  const mobileNav = buildNav(false)

  return (
    <>
      <style>{`
        @media(max-width:768px){.desktop-sidebar{display:none!important}.mobile-trigger{display:flex!important}}
        @media(min-width:769px){.mobile-trigger{display:none!important}.mobile-overlay{display:none!important}}
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
        .sidebar-nav a:not([data-active]):hover { background: #DCEBFA !important; }
      `}</style>
      {open && <div className="mobile-overlay" onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 40 }} />}
      <button
        className="mobile-trigger"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        style={{ display: 'none', position: 'fixed', top: 14, left: 14, zIndex: 45, width: 40, height: 40, borderRadius: 8, background: '#fff', border: '1px solid #EAECF0', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 1px 3px rgba(16,24,40,0.08)' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#344054" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
      </button>
      <aside style={{ display: open ? 'block' : 'none', position: 'fixed', top: 0, left: 0, bottom: 0, width: 240, background: '#EAF3FC', zIndex: 50, borderRight: '1px solid #C9DEF3', fontFamily: "'Inter', sans-serif" }}>
        {mobileNav}
      </aside>
      <aside className="sidebar-nav desktop-sidebar" style={{ width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH, height: '100vh', background: '#EAF3FC', borderRight: '1px solid #C9DEF3', position: 'fixed', top: 0, left: 0, zIndex: 40, fontFamily: "'Inter', sans-serif", overflowY: 'auto', transition: 'width 0.15s ease' }}>
        {nav}
      </aside>
    </>
  )
}
