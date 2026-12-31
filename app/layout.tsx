'use client'
import GrokPanel from '../components/GrokPanel'
import SessionTracker from '../components/work/SessionTracker'
import type { Metadata } from 'next'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import HubTabs from '@/components/HubTabs'
import PageBanner from '@/components/PageBanner'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import Sidebar from '@/components/Sidebar'
import BackButton from '@/components/BackButton'
import BrandSwap from '@/components/BrandSwap'
import VoiceDictation from '@/components/VoiceDictation'
import { supabase } from '@/lib/supabase'
import { OWNER_ONLY_PATHS } from '@/lib/staffHubs'
import { tabKeyForPath } from '@/lib/owner-tabs'
import { isPlatformOwnerEmail } from '@/lib/platform-owner'
import { resolveAccess, ROLE_SETTINGS, ROLE_MODULES, getScTabs } from '@/lib/useRole'
import { SidebarCollapseProvider, useSidebarCollapse, SIDEBAR_EXPANDED_WIDTH, SIDEBAR_COLLAPSED_WIDTH } from '@/lib/sidebar-context'
import './globals.css'

// Full-screen pages with no staff sidebar: sign-in pages, public pages, and the
// portals used by owners, landlords, tenants and investors (they do their own sign-in)
const PUBLIC_ROUTES = ['/login', '/staff-login', '/reset-password', '/owner-portal', '/pm-owner-portal', '/pm-tenant-portal', '/estate-owner-portal', '/estate-tenant-portal', '/cohost-portal', '/dev-investor-portal', '/staff-dashboard', '/meet', '/join', '/book', '/checkin', '/sign/', '/homes', '/earnings', '/payout', '/invoice/', '/cyber-report/', '/cyber-portal', '/d/', '/s/', '/p/', '/start/', '/enquire/', '/landlords/', '/tenants', '/hello/', '/representatives/', '/careers/', '/earn/', '/agent-portal', '/agent-signup/', '/submit-deal/', '/terms', '/privacy']

// Statuses where Stripe has stopped billing successfully — trial expired
// with no working payment method, a renewal failed, or it was cancelled.
// 'cancelled' (double-l) is kept alongside Stripe's real 'canceled' value
// since an earlier version of the webhook wrote the non-standard spelling.
export const BLOCKED_STATUSES = ['past_due', 'unpaid', 'incomplete_expired', 'canceled', 'cancelled', 'paused'] // no longer enforced

const PATH_MODULE: Record<string, string> = {
  '/str': 'str',
  '/pm': 'pm',
  '/dev': 'dev',
  '/estate': 'ea',
  '/invest': 'invest',
  '/staff-centre': 'sc',
  '/partners': 'sc',
}

const STAFF_CENTRE_PATH_TAB: Record<string, string> = {
  '/staff-centre/oversight': 'oversight',
  '/staff-centre/creators': 'creators',
  '/staff-centre/data-hub': 'datahub',
  '/staff-centre/company-documents': 'companydocs',
  '/staff-centre/onboarding-tracker': 'companydocs',
  '/staff-centre/scale': 'companydocs',
  '/staff-centre/kpis': 'companydocs',
  '/staff-centre/hr-documents': 'hr',
  '/staff-centre/services-pack': 'marketing',
  '/staff-centre/packs': 'marketing',
  '/staff-centre/whatsapp': 'inbox',
  '/staff-centre/ai-command-centre': 'ai',
  '/staff-centre/ai-approvals': 'ai',
  '/staff-centre/invoices': 'invoices',
  '/staff-centre/approvals': 'approvals',
  '/staff-centre/announcements': 'announcements',
  '/staff-centre/activity-log': 'activitylog',
  '/staff-centre/work-hours': 'activitylog',
  '/staff-centre/partners': 'partners',
  '/partners': 'partners',
  '/staff-centre/investors': 'investors',
  '/staff-centre/portal-access': 'portalaccess',
  '/staff-centre/inbox': 'inbox',
  '/staff-centre/website-chats': 'inbox',
  '/staff-centre/portals': 'portals',
  '/staff-centre/maintenance': 'maintenance',
  '/staff-centre/upkeep': 'maintenance',
  '/staff-centre/crm': 'crm',
  '/staff-centre/marketing': 'marketing',
  '/staff-centre/applications': 'applications',
  '/staff-centre/performance': 'performance',
  '/staff-centre/hr': 'hr',
  '/staff-centre/training': 'training',
  '/staff-centre/calendar': 'calendar',
  '/staff-centre/tasks': 'tasks',
  '/staff-centre/meetings': 'meetings',
  '/staff-centre/listings': 'listings',
  '/staff-centre/smart-home': 'smarthome',
  '/staff-centre/airbnb': 'inbox',
  '/staff-centre/landlord-leads': 'landlordleads',
  '/staff-centre/client-properties': 'clientproperties',
  '/staff-centre/finance': 'finance',
  '/staff-centre/compliance': 'compliance',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isPublicRoute = PUBLIC_ROUTES.some(route => pathname?.startsWith(route))
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    if (isPublicRoute) { setChecked(true); return }
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setChecked(true); return }
      const access = await resolveAccess(user)
      // Staff only: tenants and landlords are sent back to their own portal
      if (access.portalPath) {
        window.location.href = access.portalPath
        return
      }
      const role = access.role
      const customModules = access.customModules
      if (role === 'Upkeep Team') {
        window.location.href = '/staff-dashboard'
        return
      }
      if (pathname?.startsWith('/settings') && !ROLE_SETTINGS[role]) {
        window.location.href = '/'
        return
      }
      // NOVOURQ Internal and Admin Personal pages (lib/owner-tabs.ts): the platform owner opens all of them. Other staff open only the
      // internal tabs the owner has ticked for them; Admin Personal (My Money) is the owner's alone. Everyone else goes home.
      if (OWNER_ONLY_PATHS.some(p => pathname === p || pathname?.startsWith(p + '/')) && !isPlatformOwnerEmail(user.email)) {
        const key = tabKeyForPath(pathname ?? '')
        if (!key || !access.ownerTabs.includes(key)) {
          window.location.href = '/'
          return
        }
      }
      const pathPrefix = Object.keys(PATH_MODULE).find(p => pathname?.startsWith(p))
      const allowedModules = customModules ?? (ROLE_MODULES[role] ?? [])
      // Partners (investors) only reach the pages an admin has granted them;
      // anything else (dashboard, settings, unlisted pages) goes to Partners.
      if (role === 'Partner' && !pathPrefix) {
        window.location.href = '/staff-centre/partners'
        return
      }
      if (pathPrefix) {
        const requiredModule = PATH_MODULE[pathPrefix]
        if (!allowedModules.includes(requiredModule)) {
          const fallbackModule = allowedModules[0]
          const fallbackPath = role === 'Partner'
            ? '/staff-centre/partners'
            : fallbackModule ? Object.keys(PATH_MODULE).find(p => PATH_MODULE[p] === fallbackModule) : null
          window.location.href = fallbackPath || '/settings'
          return
        }
      }
      const scPathPrefix = Object.keys(STAFF_CENTRE_PATH_TAB).find(p => pathname?.startsWith(p))
      if (role === 'Partner' && pathPrefix && PATH_MODULE[pathPrefix] === 'sc' && !scPathPrefix) {
        window.location.href = '/staff-centre/partners'
        return
      }
      if (scPathPrefix) {
        const requiredTab = STAFF_CENTRE_PATH_TAB[scPathPrefix]
        const allowedTabs = getScTabs(role, allowedModules)
        if (!allowedTabs.includes(requiredTab)) {
          const firstAllowedPath = Object.keys(STAFF_CENTRE_PATH_TAB).find(p => STAFF_CENTRE_PATH_TAB[p] === allowedTabs[0])
          window.location.href = firstAllowedPath || '/'
          return
        }
      }
      // Internal portal: no billing gate. Access is controlled by role only.
      setChecked(true)
    })
  }, [pathname, isPublicRoute])

  return (
    <html lang="en">
      <head>
        <title>The NOVOURQ Portal</title>
        <meta name="description" content="NOVOURQ staff, owner, landlord, tenant and partner portal" />
      </head>
      <body style={{ margin: 0, background: '#F7F8FA', display: 'flex' }}>
        <BrandSwap />
        {isPublicRoute ? (
          <main style={{ flex: 1, minWidth: 0, minHeight: '100vh' }}>
            {children}
          </main>
        ) : !checked ? (
          <main style={{ flex: 1, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#98A2B3' }}>Loading...</main>
        ) : (
          <SidebarCollapseProvider>
            <LayoutBody>{children}</LayoutBody>
          </SidebarCollapseProvider>
        )}
      </body>
    </html>
  )
}

function LayoutBody({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebarCollapse()
  const pathname = usePathname()
  // The Holy Trinity sits at the bottom of every page; these pages already have it or are full-screen tools.
  const hasAi = !['/staff-centre/oversight', '/staff-centre/ask-grok', '/staff-centre/ai-command-centre', '/staff-centre/email'].some(p => pathname === p || pathname?.startsWith(p + '/'))
  const width = collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH
  return (
    <>
      <Sidebar />
      <BackButton />
      <SessionTracker />
      <main className="app-main" style={{ marginLeft: width, flex: 1, minHeight: '100vh', transition: 'margin-left 0.15s ease' }}>
        <ViewOnlyBanner />
        <HubTabs />
        <PageBanner />
        {children}
        {hasAi && <div style={{ paddingTop: 24 }}><GrokPanel /></div>}
      </main>
      <VoiceDictation />
    </>
  )
}
