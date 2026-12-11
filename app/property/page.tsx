'use client'
// Property: estate agency, developments, vacation rentals and property management in one place.
// Every page is listed once under a function heading. The chips show which area holds the
// records and open that area's version of the page.
import { useEffect, useMemo, useState } from 'react'
import { supabase, getAccountId } from '@/lib/supabase'
import { staffApi } from '@/lib/staff-api'
import GlanceTiles from '@/components/property/GlanceTiles'
import Link from 'next/link'
import { useRole, ROLE_MODULES } from '@/lib/useRole'

type Mod = 'pm' | 'ea' | 'str' | 'dev' | 'hotel' | 'community'
type Target = { mod: Mod; tab: string }
type Item = { name: string; targets: Target[]; shared?: boolean; href?: string }
const AREA: Record<Mod, string> = { pm: 'Property Management', ea: 'Estate Agency', str: 'Vacation Rentals', dev: 'Developments', hotel: 'Hotels', community: 'Gated Communities' }
const SHORT: Record<Mod, string> = { pm: 'Property Mgmt', ea: 'Estate Agency', str: 'Vacation', dev: 'Developments', hotel: 'Hotels', community: 'Gated Comm.' }
// What each area means, shown on the chips so nobody has to guess which one to open.
const MEANS: Record<Mod, string> = { pm: 'We manage the property for the landlord', ea: 'We let or sell the property for the landlord', str: 'Guest bookings and short stays', dev: 'Building and selling new projects', hotel: 'Rooms, reservations and guests', community: 'Homes, residents, visitors and repairs' }
const HREF = (t: Target) => t.mod === 'hotel' ? `/hotel?tab=${encodeURIComponent(t.tab)}` : t.mod === 'community' ? `/community?tab=${encodeURIComponent(t.tab)}` : t.mod === 'pm' ? `/pm?tab=${encodeURIComponent(t.tab)}` : t.mod === 'ea' ? `/estate?section=${encodeURIComponent(t.tab)}` : t.mod === 'str' ? `/str?tab=${encodeURIComponent(t.tab)}` : `/dev?tab=${encodeURIComponent(t.tab)}`
const pm = (tab: string): Target => ({ mod: 'pm', tab })
const ea = (tab: string): Target => ({ mod: 'ea', tab })
const str = (tab: string): Target => ({ mod: 'str', tab })
const dev = (tab: string): Target => ({ mod: 'dev', tab })
const hotel = (tab: string): Target => ({ mod: 'hotel', tab })
const community = (tab: string): Target => ({ mod: 'community', tab })

// Where do I go? Plain tasks that open the right page. Where the answer depends on the type of property, each area is offered.
const TASKS: { task: string; targets: Target[]; href?: string }[] = [
  { task: 'Add a tenant', targets: [pm('Tenants'), ea('Tenants'), community('Homeowner & Resident Management')] },
  { task: 'Check a tenant’s ID and income', targets: [pm('Tenant Checks'), ea('Tenant Checks')] },
  { task: 'Add a landlord', targets: [pm('Landlords'), ea('Landlords')] },
  { task: 'Add a property', targets: [pm('Properties'), ea('Properties'), str('Properties'), dev('Projects'), hotel('Room Inventory'), community('Property & Unit Management')] },
  { task: 'Add a guest booking', targets: [str('Bookings'), hotel('Reservations & Bookings')] },
  { task: 'Chase rent', targets: [pm('Rent'), ea('Rent Collection')] },
  { task: 'Log a repair', targets: [pm('Maintenance'), ea('Maintenance'), str('Maintenance'), community('Maintenance & Repairs')] },
  { task: 'Book a viewing', targets: [pm('Viewings'), ea('Viewings')] },
  { task: 'Start a development project', targets: [dev('Projects')] },
  { task: 'Track a project budget', targets: [dev('Budget')] },
  { task: 'Check a guest in or out', targets: [hotel('Reservations & Bookings')] },
  { task: 'Log a gate visitor', targets: [community('Visitor Management')] },
  { task: 'Send a landlord or tenant their link', targets: [], href: '/staff-centre/documents' },
]

const GROUPS: { name: string; note: string; items: Item[] }[] = [
  { name: 'Overview', note: 'Dashboards for each area', items: [
    { name: 'Dashboard', targets: [pm('Dashboard'), ea('Dashboard'), str('Home'), dev('Dashboard'), hotel('Executive Dashboard'), community('Dashboard')] },
    { name: 'Map', targets: [pm('Properties')], href: '/property/map' },
    { name: 'Market rents', targets: [], href: '/property/market-rents' },
    { name: 'Market news', targets: [], href: '/property/news' },
    { name: 'Areas', targets: [], href: '/property/areas' },
    { name: 'Property Intelligence (Jamaica)', targets: [], href: '/property/intelligence' },
    { name: 'Block availability', targets: [], href: '/property/blocks' },
  ] },
  { name: 'Portfolio', note: 'Properties, people and tenancies', items: [
    { name: 'Properties', targets: [pm('Properties'), ea('Properties'), str('Properties')] },
    { name: 'Units', targets: [pm('Units'), ea('Units')] },
    { name: 'Buildings', targets: [pm('Buildings'), ea('Buildings')] },
    { name: 'Landlords', targets: [pm('Landlords'), ea('Landlords')] },
    { name: 'Management agreements', targets: [pm('Management Agreements')] },
    { name: 'Tenants', targets: [pm('Tenants'), ea('Tenants')] },
    { name: 'Leases and tenancies', targets: [pm('Leases'), ea('Tenancies')] },
    { name: 'Tenant applications', targets: [pm('Tenant Applications'), ea('Rental Applications')] },
    { name: 'Tenant history', targets: [pm('Tenant History')] },
    { name: 'Break clauses', targets: [pm('Break Clauses')] },
    { name: 'Head leases', targets: [pm('Head Leases')] },
    { name: 'HMO rooms', targets: [pm('HMO Rooms')] },
  ] },
  { name: 'Lettings and sales', note: 'Marketing and moving people in', items: [
    { name: 'Vacancies', targets: [pm('Vacancies'), ea('Vacancies')] },
    { name: 'Viewings', targets: [pm('Viewings'), ea('Viewings')] },
    { name: 'Offers', targets: [ea('Offers')] },
    { name: 'Sales progression', targets: [ea('Sales Progression')] },
    { name: 'Renewals and notices', targets: [pm('Renewals & Notices')] },
    { name: 'Rent reviews', targets: [pm('Rent Reviews')] },
    { name: 'Referrals', targets: [pm('Referrals')] },
    { name: 'Landlord feedback', targets: [pm('Landlord Feedback')] },
    { name: 'Tenant feedback', targets: [pm('Tenant Feedback')] },
    { name: 'Furniture', targets: [pm('Furniture')] },
  ] },
  { name: 'Clients & Relationships', note: 'Everyone you deal with', items: [
    { name: 'Buyers', targets: [ea('Buyers')] },
    { name: 'Sellers', targets: [ea('Sellers')] },
    { name: 'Applicants', targets: [ea('Applicants')] },
    { name: 'Corporate clients', targets: [ea('Corporate Clients')] },
    { name: 'Contact history', targets: [ea('Contact History')] },
    { name: 'CRM', targets: [], href: '/staff-centre/crm', shared: true },
    { name: 'Landlord leads', targets: [], href: '/staff-centre/landlord-leads', shared: true },
    { name: 'Owners and tenants', targets: [], href: '/staff-centre/everyone', shared: true },
    { name: 'Onboarding tracker', targets: [], href: '/staff-centre/onboarding-tracker', shared: true },
    { name: 'Tenant onboarding', targets: [], href: '/staff-centre/tenant-onboarding', shared: true },
    { name: 'Partners', targets: [], href: '/staff-centre/partners', shared: true },
    { name: 'Investors', targets: [], href: '/staff-centre/investors', shared: true },
    { name: 'Client properties', targets: [], href: '/staff-centre/client-properties', shared: true },
  ] },
  { name: 'Vacation Rentals', note: 'Guests and bookings', items: [
    { name: 'Bookings', targets: [str('Bookings')] },
    { name: 'Reviews', targets: [pm('Reviews')] },
    { name: 'Guest comms', targets: [str('Guest Comms')] },
    { name: 'Channels', targets: [pm('Channels')] },
    { name: 'Analytics', targets: [str('Analytics')] },
    { name: 'Dynamic Dossier', targets: [str('Dynamic Dossier')] },
    { name: 'Guests', targets: [str('Guests')] },
    { name: 'Direct Bookings', targets: [str('Direct Bookings')] },
    { name: 'Guest Requests', targets: [str('Guest Requests')] },
    { name: 'Inventory', targets: [str('Inventory')] },
    { name: 'Linen & Laundry', targets: [str('Linen & Laundry')] },
    { name: 'Vacation Rental Inspections', targets: [str('Inspections')] },
    { name: 'Pricing Rules', targets: [str('Pricing Rules')] },
    { name: 'Owner Agreements', targets: [str('Owner Agreements')] },
    { name: 'Integrations', targets: [str('Integrations')] },
  ] },
  { name: 'Developments', note: 'Projects from plan to sale', items: [
    { name: 'Projects', targets: [dev('Projects')] },
    { name: 'Checklist', targets: [dev('Checklist')] },
    { name: 'Budget', targets: [dev('Budget')] },
    { name: 'Investors', targets: [dev('Investors')] },
    { name: 'Milestones', targets: [dev('Milestones')] },
    { name: 'Feasibility', targets: [dev('Feasibility')] },
    { name: 'Pipeline', targets: [dev('Pipeline')] },
    { name: 'Land & Sites', targets: [dev('Land & Sites')] },
    { name: 'Planning & Approvals', targets: [dev('Planning & Approvals')] },
    { name: 'Design', targets: [dev('Design')] },
    { name: 'Project Team', targets: [dev('Project Team')] },
    { name: 'Construction Schedule', targets: [dev('Construction Schedule')] },
    { name: 'Procurement', targets: [dev('Procurement')] },
    { name: 'Handover', targets: [dev('Handover')] },
    { name: 'Build-to-Rent', targets: [dev('Build-to-Rent')] },
    { name: 'Tenders & Agreements', targets: [dev('Tenders & Agreements')] },
    { name: 'Risk Register', targets: [dev('Risk Register')] },
    { name: 'Project Finance', targets: [dev('Project Finance')] },
    { name: 'Cash Flow & Profit', targets: [dev('Cash Flow & Profit')] },
    { name: 'Development Reports', targets: [dev('Development Reports')] },
    { name: 'Site Assessments', targets: [dev('Site Assessments')] },
    { name: 'Stock & Materials', targets: [dev('Stock & Materials')] },
    { name: 'Team Schedule', targets: [dev('Team Schedule')] },
    { name: 'Insurance & Regulations', targets: [dev('Insurance & Regulations')] },
  ] },
  { name: 'Compliance', note: 'Certificates, checks and deposits', items: [
    { name: 'Compliance', targets: [pm('Compliance'), ea('Compliance')] },
    { name: 'Tenant checks', targets: [pm('Tenant Checks'), ea('Tenant Checks')] },
    { name: 'Client checks', targets: [ea('Client Checks')] },
    { name: 'Deposits', targets: [pm('Deposits')] },
    { name: 'Insurance', targets: [pm('Insurance')] },
    { name: 'Legal and disputes', targets: [pm('Legal & Disputes')] },
    { name: 'Deadlines', targets: [pm('Deadlines')] },
    { name: 'Inventories', targets: [pm('Inventories'), ea('Inventories')] },
  ] },
  { name: 'Operations', note: 'Keeping homes running', items: [
    { name: 'Maintenance', targets: [pm('Maintenance'), str('Maintenance'), ea('Maintenance')] },
    { name: 'Planned maintenance', targets: [pm('Planned Maintenance')] },
    { name: 'Contractors', targets: [pm('Maintenance')], href: '/pm/vendors' },
    { name: 'Emergency contacts', targets: [pm('Emergency Contacts')] },
    { name: 'Cleaning', targets: [pm('Cleaning'), str('Cleaning'), ea('Cleaning')] },
    { name: 'Cleaning and upkeep', targets: [pm('Cleaning & Upkeep')] },
    { name: 'Meter readings', targets: [pm('Meter Readings')] },
    { name: 'Supplier agreements', targets: [pm('Supplier Agreements')] },
    { name: 'Inspections', targets: [pm('Inspections')] },
    { name: 'Keys', targets: [pm('Keys')] },
    { name: 'Utilities', targets: [pm('Utilities')] },
    { name: 'Team', targets: [str('Team')] },
  ] },
  { name: 'Finance', note: 'Money in and out', items: [
    { name: 'Finance', targets: [pm('Finance'), ea('Finance')] },
    { name: 'Rent', targets: [pm('Rent'), ea('Rent Collection')] },
    { name: 'Rent reconciliation', targets: [pm('Rent Reconciliation')] },
    { name: 'Management fees', targets: [pm('Management Fees')] },
    { name: 'Budgets', targets: [pm('Budgets')] },
    { name: 'Commissions', targets: [ea('Commissions')] },
    { name: 'Expenses', targets: [pm('Expenses'), str('Expenses'), dev('Expenses'), ea('Expenses')] },
    { name: 'Banking', targets: [pm('Banking'), str('Banking'), dev('Banking'), ea('Banking')] },
    { name: 'Loans and mortgages', targets: [pm('Loans & Mortgages'), ea('Loans & Mortgages')] },
    { name: 'Service charges and ground rent', targets: [pm('Service Charges')] },
    { name: 'Valuations', targets: [pm('Valuations')] },
    { name: 'Exchange rates', targets: [pm('Exchange Rates')] },
  ] },
  { name: 'Reports', note: 'What the numbers say', items: [
    { name: 'Landlord reports', targets: [pm('Landlord Reports'), ea('Landlord Reports')] },
    { name: 'Reports', targets: [pm('Reports'), str('Reports'), dev('Reports'), ea('Reports')] },
    { name: 'Accounting export', targets: [pm('Accounting Export')] },
    { name: 'Unit profit', targets: [pm('Unit Profit')] },
    { name: 'Performance reports', targets: [pm('Performance Reports')] },
    { name: 'Sales reports', targets: [ea('Sales Reports')] },
    { name: 'Marketing analytics', targets: [ea('Marketing Analytics')] },
    { name: 'Lettings reports', targets: [ea('Lettings Reports')] },
    { name: 'Property performance', targets: [ea('Property Performance')] },
  ] },
  { name: 'Documents', note: 'Records and company files', items: [
    { name: 'Documents', targets: [pm('Documents'), dev('Documents'), ea('Documents')] },
    { name: 'Company SOPs', targets: [pm('Company SOPs')], shared: true },
    { name: 'Contract templates', targets: [pm('Contract Templates')], shared: true },
    { name: 'Audit log', targets: [pm('Audit Log')] },
    { name: 'Messages', targets: [pm('Messages')] },
  ] },
]

const GLABEL: Record<string, string> = { 'Developments': 'Projects from plan to sale', 'Clients & Relationships': 'Clients' }
const glabel = (m: Mod, n: string) => m === 'str' && n === 'Vacation Rentals' ? 'Bookings and guests' : GLABEL[n] ?? n
const MARKET = ['Map', 'Market rents', 'Market news', 'Areas', 'Property Intelligence (Jamaica)', 'Block availability']
const C = { ink: '#10234d', text: '#34456b', muted: '#6b7a9f', blue: '#2f5bd6', soft: '#eaf0fd', line: '#e4e9f4' }
const shadow = '0 1px 2px rgba(16,35,77,.04)'

export default function PropertyHub() {
  const { role, modules: teamModules } = useRole()
  const roleModules = teamModules ?? ROLE_MODULES[role] ?? []
  const [cat, setCat] = useState(0)
  const [jobsOpen, setJobsOpen] = useState(false)
  const [q, setQ] = useState('')
  // First-login checklist: shown until the client has a property, a landlord and a tenant, or they hide it.
  const [counts, setCounts] = useState<{ props: number; landlords: number; tenants: number; currency: boolean } | null>(null)
  const [hideList, setHideList] = useState(true)
  useEffect(() => {
    try { setHideList(localStorage.getItem('rei-checklist-hidden') === '1') } catch { setHideList(false) }
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const id = await getAccountId(user)
      const n = async (t: string, ended = false) => { let q = supabase.from(t).select('id', { count: 'exact', head: true }).eq('user_id', id); if (ended) q = q.is('ended_at', null); const { count } = await q; return count ?? 0 }
      const [a, b, c, d, e, f] = await Promise.all([n('pm_properties', true), n('estate_properties', true), n('properties', true), n('pm_landlords'), n('estate_landlords'), n('pm_tenants')])
      const g = await n('estate_tenants')
      const chosen = await staffApi<{ chosen: boolean }>('/api/company-currency').then(r => r.chosen).catch(() => true)
      setCounts({ props: a + b + c, landlords: d + e, tenants: f + g, currency: chosen })
    })
  }, [])
  const term = q.trim().toLowerCase()
  // Hotels and Gated Communities open for anyone with Real Estate Intelligence access, on their own company data.
  const has = (m: Mod) => m === 'hotel' || m === 'community' ? roleModules.some(x => ['str', 'pm', 'dev', 'ea'].includes(x)) : roleModules.includes(m)

  // Only show the areas this person can open; hide a page with none left.
  const groups = useMemo(() => GROUPS.map(g => ({
    ...g,
    items: g.items.map(i => ({ ...i, targets: i.targets.filter(t => has(t.mod)), open: !i.targets.length && !!i.href })).filter(i => i.targets.length || i.open),
  })).filter(g => g.items.length), [roleModules.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const found = term ? groups.flatMap(g => g.items).filter(i => i.name.toLowerCase().includes(term)) : []
  const active = groups[Math.min(cat, Math.max(0, groups.length - 1))]
  // Areas as cards: what is inside each, and everything that is shared across areas in its own box.
  const isShared = (i: { name: string; shared?: boolean; targets: Target[]; href?: string }) => !!i.shared || i.name === 'Map' || (!i.targets.length && !!i.href)
  const areaMods = (['pm', 'ea', 'str', 'dev', 'hotel', 'community'] as Mod[]).filter(has)
  const areaGroups = (m: Mod) => groups.map(g => ({ name: g.name, items: g.items.filter(i => !isShared(i) && i.targets.some(t => t.mod === m)) })).filter(g => g.items.length)
  const dashHref = (m: Mod) => { const t = groups.flatMap(g => g.items).find(i => i.name === 'Dashboard')?.targets.find(t => t.mod === m); return t ? HREF(t) : null }
  const sharedItems = groups.flatMap(g => g.items).filter(isShared)

  const row = (i: Item) => (
    <div key={i.name} className="prop-row" style={{ display: 'grid', gridTemplateColumns: '190px minmax(0,1fr)', gap: 12, alignItems: 'center', padding: '17px 0', borderTop: `1px solid ${C.line}` }}>
      <b style={{ color: C.ink, fontSize: 15, fontWeight: 600 }}>{i.name}</b>
      <div style={{ display: 'flex', gap: '6px 22px', flexWrap: 'wrap' }}>
        {i.href
          ? <Link href={i.href} style={link}>{i.name === 'Map' ? 'Open map' : 'Open'}</Link>
          : i.shared
          ? <Link href={HREF(i.targets[0])} style={link}>All areas</Link>
          : i.targets.map(t => <Link key={t.mod} href={HREF(t)} title={MEANS[t.mod]} style={link}>{AREA[t.mod]}</Link>)}
      </div>
    </div>
  )

  return (
    <div style={{ background: '#f6f8fc', minHeight: '100vh', padding: '28px 32px 56px', fontFamily: "'Figtree', system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        {counts && !hideList && !(counts.props && counts.landlords && counts.tenants && counts.currency) && (() => {
          const first = (ts: Target[]) => ts.find(t => has(t.mod))
          const steps = [
            { done: counts.currency, label: 'Choose your currency', sub: 'So rent, invoices and portals show your symbol.', t: undefined as Target | undefined, href: '/settings?section=Currency' },
            { done: counts.props > 0, label: 'Add your first property', sub: 'Every record builds on a property.', t: first([pm('Properties'), ea('Properties'), str('Properties')]) },
            { done: counts.landlords > 0, label: 'Add the landlord who owns it', sub: 'Or send them a link and they add themselves.', t: first([pm('Landlords'), ea('Landlords')]) },
            { done: counts.tenants > 0, label: 'Add a tenant', sub: 'Or send them a link to fill in their details and upload their ID.', t: first([pm('Tenants'), ea('Tenants')]) },
          ].filter(x => x.t || x.href)
          const done = steps.filter(x => x.done).length
          return (
            <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '16px 20px', marginBottom: 18, boxShadow: shadow }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <b style={{ color: C.ink, fontSize: 16, fontWeight: 700 }}>Get started: {done} of {steps.length} done</b>
                <button type="button" onClick={() => { setHideList(true); try { localStorage.setItem('rei-checklist-hidden', '1') } catch { /* hidden for this visit */ } }} style={{ font: 'inherit', fontSize: 13, color: C.muted, background: 'none', border: 0, cursor: 'pointer' }}>Hide</button>
              </div>
              <div style={{ height: 6, background: C.soft, borderRadius: 3, margin: '10px 0 8px' }}><div style={{ height: 6, width: `${steps.length ? done / steps.length * 100 : 0}%`, background: C.blue, borderRadius: 3 }} /></div>
              {steps.map(x => (
                <div key={x.label} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderTop: `1px solid ${C.line}` }}>
                  <span aria-hidden style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, background: x.done ? C.blue : '#fff', color: '#fff', border: `1.5px solid ${x.done ? C.blue : C.line}` }}>{x.done ? '✓' : ''}</span>
                  <div style={{ flex: 1, minWidth: 0 }}><div style={{ color: C.ink, fontSize: 14.5, fontWeight: 600, textDecoration: x.done ? 'line-through' : 'none' }}>{x.label}</div><div style={{ fontSize: 12.5, color: C.muted }}>{x.sub}</div></div>
                  {!x.done && (x.href || x.t) && <Link href={x.href ?? HREF(x.t!)} style={chip}>Open</Link>}
                </div>
              ))}
              <div style={{ fontSize: 12.5, color: C.muted, paddingTop: 10, borderTop: `1px solid ${C.line}` }}>Need a hand? Settings → Guide has a step-by-step for every page.</div>
            </div>
          )
        })()}
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: `1px solid ${C.line}`, borderRadius: 12, padding: '0 16px', marginBottom: 18, boxShadow: shadow }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input value={q} onChange={e => setQ(e.target.value)} type="search" placeholder="Search any page, such as maintenance or viewings" aria-label="Search pages"
            style={{ flex: 1, minWidth: 0, fontFamily: 'inherit', fontSize: 15, color: C.ink, background: 'none', border: 0, padding: '15px 0', outline: 0 }} />
        </label>
        {term ? (
          <section style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '22px 24px', minWidth: 0, boxShadow: shadow, marginBottom: 18 }}>
            <h2 style={{ margin: 0, fontSize: 21, color: C.ink }}>Results</h2>
            <p style={{ margin: '3px 0 14px', fontSize: 14, color: C.muted }}>{found.length} page{found.length === 1 ? '' : 's'} match</p>
            {found.map(row)}
          </section>
        ) : (
          <>
            <div style={{ fontSize: 12, letterSpacing: '.1em', textTransform: 'uppercase', color: '#34508a', fontWeight: 700, margin: '0 2px 10px' }}>Your areas</div>
            {areaMods.length === 0 && <p style={{ fontSize: 14, color: C.muted }}>No Real Estate Intelligence pages are available for your role.</p>}
            <div className="prop-areas" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, marginBottom: 18 }}>
              {areaMods.map(m => {
                const gs = areaGroups(m), total = gs.reduce((s, g) => s + g.items.length, 0), dash = dashHref(m)
                return (
                  <div key={m} className="prop-area" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: '0 6px 20px rgba(47,91,214,.08)', overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <Link href={dash ?? '#'} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
                      <div style={{ padding: '14px 18px', borderBottom: '1px solid #C9DEF3', background: 'linear-gradient(135deg,#EAF3FC,#C9DEF3)' }}>
                        <b style={{ display: 'block', fontSize: 15.5, color: '#1D4E89' }}>{AREA[m]}</b>
                        <small style={{ display: 'block', fontSize: 12, color: '#4A6F98', marginTop: 2 }}>{MEANS[m]}</small>
                      </div>
                      <div style={{ padding: '14px 18px', minHeight: 96 }}>
                        <div style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>{total > 1 ? `${total} pages` : 'Has its own dashboard and tabs'}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {total > 1 ? gs.map(g => <span key={g.name} style={{ fontSize: 12, background: C.soft, color: C.blue, padding: '4px 9px', borderRadius: 7, fontWeight: 600 }}>{glabel(m, g.name)}<span style={{ color: C.muted, fontWeight: 500, marginLeft: 4 }}>{g.items.length}</span></span>) : <span style={{ fontSize: 12, background: C.soft, color: C.blue, padding: '4px 9px', borderRadius: 7, fontWeight: 600 }}>Dashboard</span>}
                        </div>
                      </div>
                    </Link>
                    {dash && <Link href={dash} style={{ margin: '0 18px 16px', padding: '9px 12px', borderRadius: 9, background: '#1D4E89', color: '#fff', textAlign: 'center', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>Open {AREA[m]}</Link>}
                  </div>
                )
              })}
            </div>
            {sharedItems.length > 0 && (
              <>
                <div style={{ fontSize: 12, letterSpacing: '.1em', textTransform: 'uppercase', color: '#34508a', fontWeight: 700, margin: '8px 2px 10px' }}>Shared</div>
                <section aria-label="Shared across every area" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: '0 6px 20px rgba(47,91,214,.08)', overflow: 'hidden', marginBottom: 18 }}>
                  <div style={{ padding: '16px 22px', borderBottom: '1px solid #C9DEF3', background: 'linear-gradient(135deg,#EAF3FC,#C9DEF3)' }}>
                    <b style={{ display: 'block', fontSize: 15.5, color: '#1D4E89' }}>Shared across every area</b>
                    <small style={{ display: 'block', fontSize: 12, color: '#4A6F98', marginTop: 2 }}>One set of records used by all your areas. Nothing here belongs to just one area.</small>
                  </div>
                  <div className="prop-shared" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
                    {[['Market and places', sharedItems.filter(i => MARKET.includes(i.name))], ['People and company', sharedItems.filter(i => !MARKET.includes(i.name))]].map(([h, its]: any) => its.length > 0 && (
                      <div key={h} style={{ padding: '16px 22px', borderTop: '0' }}>
                        <div style={{ fontSize: 12, letterSpacing: '.08em', textTransform: 'uppercase', color: C.muted, fontWeight: 700, marginBottom: 10 }}>{h}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {its.map((i: any) => <Link key={i.name} href={i.href ?? HREF(i.targets[0])} style={{ fontSize: 14, color: C.text, border: `1px solid ${C.line}`, borderRadius: 9, padding: '7px 12px', background: '#fafcff', textDecoration: 'none' }}>{i.name}</Link>)}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
            <div style={{ fontSize: 12, letterSpacing: '.1em', textTransform: 'uppercase', color: '#34508a', fontWeight: 700, margin: '8px 2px 10px' }}>Browse every page</div>
              <p className="prop-hint" style={{ display: 'none', margin: '0 2px 8px', fontSize: 12.5, color: C.muted }}>Swipe sideways for all {groups.length} areas, including Operations and Finance</p>
              <div className="prop-grid" style={{ display: 'grid', gridTemplateColumns: '240px minmax(0,1fr)', gap: 18, alignItems: 'start', marginBottom: 18 }}>
                <nav aria-label="Real Estate Intelligence areas" className="prop-cats" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: 8, display: 'flex', flexDirection: 'column', gap: 2, boxShadow: shadow }}>
                  {groups.map((g, i) => {
                    const on = !term && g === active
                    return (
                      <button key={g.name} type="button" aria-pressed={on} onClick={() => { setCat(i); setQ('') }}
                        style={{ font: 'inherit', textAlign: 'left', border: 0, background: on ? C.soft : 'none', color: C.ink, padding: '11px 14px', borderRadius: 10, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        <b style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{g.name}</b>
                        <small style={{ display: 'block', fontSize: 12.5, color: C.muted, marginTop: 2 }}>{g.items.length} pages</small>
                      </button>
                    )
                  })}
                </nav>
                <section style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '22px 24px', minWidth: 0, boxShadow: shadow }}>
                  {term ? (
                    <div>
                      <h2 style={{ margin: 0, fontSize: 21, color: C.ink }}>Results</h2>
                      <p style={{ margin: '3px 0 14px', fontSize: 14, color: C.muted }}>{found.length} page{found.length === 1 ? '' : 's'} match</p>
                      {found.map(row)}
                    </div>
                  ) : active ? (
                    <div>
                      <h2 style={{ margin: 0, fontSize: 21, color: C.ink }}>{active.name}</h2>
                      <p style={{ margin: '3px 0 14px', fontSize: 14, color: C.muted }}>{active.note}</p>
                      {active.items.map(row)}
                    </div>
                  ) : <p style={{ fontSize: 14, color: C.muted }}>No Real Estate Intelligence pages are available for your role.</p>}
                </section>
              </div>
          </>
        )}
        <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '16px 20px', marginBottom: 18, boxShadow: shadow }}>
          <button type="button" aria-expanded={jobsOpen} onClick={() => setJobsOpen(o => !o)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 12, boxSizing: 'border-box' }}>
            <span><b style={{ color: C.ink, fontSize: 16, fontWeight: 700 }}>Where do I go?</b><span style={{ marginLeft: 10, fontSize: 13.5, color: C.muted }}>Pick a job and it opens the right page</span></span>
            <span style={{ color: C.blue, fontSize: 13.5, fontWeight: 700 }}>{jobsOpen ? 'Hide ▴' : 'Show ▾'}</span>
          </button>
          {jobsOpen && <>
          <p style={{ margin: '10px 0 12px', fontSize: 13.5, color: C.muted }}>Pick a job, then the area it is for: {(['pm', 'ea', 'str', 'dev', 'hotel', 'community'] as Mod[]).filter(has).map(m => AREA[m]).join(', ')}. Hover over an area to see what it means.</p>
          <div className="prop-tasks" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 10 }}>
            {TASKS.map(t => {
              const ts = t.targets.filter(x => has(x.mod))
              if (!t.href && !ts.length) return null
              return (
                <div key={t.task} className="prop-task" style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px' }}>
                  <b style={{ display: 'block', color: C.ink, fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{t.task}</b>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {t.href ? <Link href={t.href} style={chip}>Open</Link> : ts.map(x => <Link key={x.mod + x.tab} href={HREF(x)} title={MEANS[x.mod]} style={chip}>{ts.length > 1 ? <><span className="lg">{AREA[x.mod]}</span><span className="sm">{SHORT[x.mod]}</span></> : 'Open'}</Link>)}
                  </div>
                </div>
              )
            })}
          </div>
          </>}
        </div>
        <GlanceTiles show={{ str: has('str'), pm: has('pm'), ea: has('ea'), dev: has('dev') }} />
      </div>
      <style>{`.prop-task .sm{ display: none } @media (max-width: 760px){ .prop-tasks{ grid-template-columns: 1fr 1fr !important; gap: 8px !important } .prop-task{ padding: 9px 10px !important } .prop-task b{ font-size: 13px !important } .prop-task a{ font-size: 11.5px !important; padding: 4px 7px !important } .prop-task .lg{ display: none } .prop-task .sm{ display: inline } .prop-grid{ grid-template-columns: 1fr !important } .prop-cats{ flex-direction: row !important; flex-wrap: wrap !important; gap: 6px !important } .prop-cats button{ flex: 1 1 calc(50% - 6px); min-width: 0 } .prop-row{ grid-template-columns: 1fr !important; gap: 6px !important } }`}</style>
    </div>
  )
}

const chip: React.CSSProperties = { background: '#eaf0fd', color: '#2f5bd6', fontSize: 13, fontWeight: 600, padding: '4px 10px', borderRadius: 8, textDecoration: 'none' }
const link: React.CSSProperties = { color: '#34456b', fontSize: 14.5, textDecoration: 'none' }
