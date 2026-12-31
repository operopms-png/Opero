'use client'
import { CompanyLogo, CompanyName } from '@/components/CompanyBrand'
import { useEffect, useState } from 'react'
import { ownerFetch } from '@/lib/platform-fetch'
import { BRAND } from '@/lib/crm-board'
import { BOARDS, boardByKey } from '@/lib/marketing-boards'
import { useMarketing, type Mk } from '@/components/marketing/useMarketing'
import MkBoardView from '@/components/marketing/MkBoardView'
import MkPanel from '@/components/marketing/MkPanel'
import MkDashboard from '@/components/marketing/MkDashboard'
import { Modal } from '@/components/crm/Popover'
import SocialPanel from '../../../components/marketing/SocialPanel'
import ScriptsView from '@/components/marketing/ScriptsView'
import VideoLibrary from '@/components/marketing/VideoLibrary'
import MailingListModal from '@/components/marketing/MailingListModal'

type View = { kind: 'home' } | { kind: 'dashboard' } | { kind: 'scripts' } | { kind: 'videos' } | { kind: 'pictures' } | { kind: 'social' } | { kind: 'board'; key: string }

const ICON: Record<string, React.ReactNode> = {
  home: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg>,
  campaigns: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 10v4a1 1 0 001 1h2l5 4V5L6 9H4a1 1 0 00-1 1zM15 9a4 4 0 010 6M18 6a8 8 0 010 12" /></svg>,
  emails: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>,
  social: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" /></svg>,
  ads: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 15l2.5-6L12 15M7.8 13h3.4M15 9v6h1.5a2.5 2.5 0 000-5H15" /></svg>,
  templates: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>,
  scripts: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 4h10a2 2 0 012 2v14l-4-2-3 2-3-2-4 2V6a2 2 0 012-2z" /><path d="M9 9h6M9 13h4" /></svg>,
  dashboard: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M7 16v-3M12 16V8M17 16v-5" /></svg>,
  videos: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="14" height="14" rx="2" /><path d="M17 10l4-2.5v9L17 14" /></svg>,
  pictures: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></svg>,
}
const tb: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', border: 'none', background: 'none', borderRadius: 4, fontSize: 13.5, color: BRAND.ink, cursor: 'pointer', fontFamily: 'inherit' }

export default function MarketingPage() {
  const mk = useMarketing()
  const [view, setViewState] = useState<View>({ kind: 'home' })
  const [panelOpen, setPanelOpen] = useState(true)
  const [open, setOpen] = useState<{ board: string; id: string } | null>(null)
  const [senderModal, setSenderModal] = useState(false)
  const [listModal, setListModal] = useState(false)

  useEffect(() => {
    if (mk.loading) return
    const sp = new URLSearchParams(window.location.search)
    const b = sp.get('board') as string | null
    if (b && boardByKey(b)) setViewState({ kind: 'board', key: b })
    else if (sp.get('view') === 'dashboard') setViewState({ kind: 'dashboard' })
    else if (sp.get('view') === 'scripts') setViewState({ kind: 'scripts' })
    else if (sp.get('view') === 'videos') setViewState({ kind: 'videos' })
    else if (sp.get('view') === 'pictures') setViewState({ kind: 'pictures' })
    else if (sp.get('view') === 'social') setViewState({ kind: 'social' })
  }, [mk.loading])

  const setView = (v: View) => {
    setViewState(v)
    window.history.replaceState(null, '', v.kind === 'board' ? `?board=${v.key}` : v.kind === 'dashboard' ? '?view=dashboard' : v.kind === 'scripts' ? '?view=scripts' : v.kind === 'videos' ? '?view=videos' : v.kind === 'pictures' ? '?view=pictures' : v.kind === 'social' ? '?view=social' : window.location.pathname)
  }
  const openItem = (b: string, id: string) => setOpen({ board: b as string, id })

  if (mk.loading) return <Shell><div style={{ padding: 60, color: BRAND.muted, textAlign: 'center', width: '100%' }}>Loading marketing…</div></Shell>
  if (mk.error) return <Shell><div style={{ padding: 60, color: '#DF2F4A', width: '100%' }}>Couldn’t load marketing: {mk.error}</div></Shell>

  const board = view.kind === 'board' ? boardByKey(view.key) : undefined
  const sender = mk.sendSettings.marketing_from_email ? `${mk.sendSettings.marketing_from_name} <${mk.sendSettings.marketing_from_email}>` : 'NOVOURQ default address'

  return (
    <Shell>
      {panelOpen ? (
        <aside className="mk-ws" style={{ width: 232, flexShrink: 0, borderRight: `1px solid ${BRAND.rowBorder}`, padding: '14px 10px', display: 'flex', flexDirection: 'column', gap: 2, background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px 10px' }}>
            <span style={{ fontSize: 13, color: BRAND.muted }}>Workspace</span>
            <button onClick={() => setPanelOpen(false)} title="Collapse" style={{ border: 'none', background: 'none', cursor: 'pointer', color: BRAND.muted }}>«</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 34, border: `1px solid ${BRAND.border}`, borderRadius: 4, padding: '0 8px', fontSize: 13.5, marginBottom: 12, whiteSpace: 'nowrap' }}>
            <CompanyLogo style={{ width: 20, height: 20, borderRadius: 4, objectFit: 'cover' }} />
            <CompanyName suffix=" Marketing" />
          </div>
          <NavItem icon={ICON.home} label="Workspace home" active={view.kind === 'home'} onClick={() => setView({ kind: 'home' })} />
          {BOARDS.map(b => <NavItem key={b.key} icon={ICON[b.key]} label={b.title} count={mk.rows[b.key].length} active={view.kind === 'board' && view.key === b.key} onClick={() => setView({ kind: 'board', key: b.key })} />)}
          <NavItem icon={ICON.scripts} label="Scripts" active={view.kind === 'scripts'} onClick={() => setView({ kind: 'scripts' })} />
          <NavItem icon={ICON.videos} label="Video library" active={view.kind === 'videos'} onClick={() => setView({ kind: 'videos' })} />
          <NavItem icon={ICON.pictures} label="Picture library" active={view.kind === 'pictures'} onClick={() => setView({ kind: 'pictures' })} />
          <NavItem icon={ICON.pictures} label="Social accounts" active={view.kind === 'social'} onClick={() => setView({ kind: 'social' })} />
          <NavItem icon={ICON.dashboard} label="Marketing dashboard" active={view.kind === 'dashboard'} onClick={() => setView({ kind: 'dashboard' })} />
        </aside>
      ) : (
        <button onClick={() => setPanelOpen(true)} title="Show workspace" style={{ width: 28, flexShrink: 0, border: 'none', borderRight: `1px solid ${BRAND.rowBorder}`, background: '#fff', cursor: 'pointer', color: BRAND.muted }}>»</button>
      )}

      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: '#fff' }}>
        {view.kind === 'scripts' && <ScriptsView />}
        {view.kind === 'videos' && <VideoLibrary kind="video" />}
        {view.kind === 'pictures' && <VideoLibrary kind="picture" />}
        {view.kind === 'social' && <SocialPanel />}
        {view.kind === 'home' && <Home mk={mk} onOpen={k => setView({ kind: 'board', key: k })} onDashboard={() => setView({ kind: 'dashboard' })} onScripts={() => setView({ kind: 'scripts' })} onVideos={() => setView({ kind: 'videos' })} onPictures={() => setView({ kind: 'pictures' })} />}
        {view.kind === 'dashboard' && (
          <div style={{ flex: 1, overflow: 'auto', padding: '18px 24px 40px', background: '#F6F7FB' }}>
            <h1 style={{ fontSize: 26, fontWeight: 500, margin: '0 0 14px' }}>Marketing dashboard</h1>
            <MkDashboard mk={mk} onOpen={openItem} />
          </div>
        )}
        {board && <MkBoardView key={board.key} mk={mk} board={board} onOpen={id => openItem(board.key, id)}
          headerRight={board.key === 'emails' ? (
            <span style={{ fontSize: 12.5, color: BRAND.muted, marginRight: 8 }}>Sending as <b style={{ color: BRAND.ink, fontWeight: 500 }}>{sender}</b> <button onClick={() => setSenderModal(true)} style={{ border: 'none', background: 'none', color: BRAND.goldDark, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 600 }}>{mk.sendSettings.marketing_from_email ? 'Change' : 'Set up'}</button> <button onClick={() => setListModal(true)} style={{ border: `1px solid ${BRAND.goldDark}`, background: 'none', color: BRAND.goldDark, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 600, borderRadius: 4, padding: '4px 10px', marginLeft: 8 }}>Mailing list</button></span>
          ) : undefined} />}
      </main>

      {open && boardByKey(open.board) && <MkPanel key={open.id} mk={mk} board={boardByKey(open.board)!} id={open.id} onClose={() => setOpen(null)} onOpenOther={openItem} />}
      {senderModal && <SenderModal mk={mk} onClose={() => setSenderModal(false)} />}
      {listModal && <MailingListModal mk={mk} onClose={() => setListModal(false)} />}
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', height: 'calc(100vh - var(--hub-h, 0px))', width: '100%', contain: 'inline-size', fontFamily: 'Figtree, Inter, -apple-system, sans-serif', color: BRAND.ink, background: '#fff' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap');
        .crm-hover-show { opacity: 0; transition: opacity .1s }
        .crm-row:hover .crm-hover-show, .crm-colhead:hover .crm-hover-show { opacity: 1 }
        .crm-row:hover, .crm-row:hover .crm-sticky { background: ${BRAND.hover} !important }
        .crm-nav:hover { background: ${BRAND.hover} }
        .crm-tb:hover { background: ${BRAND.hover} }
        @media (max-width: 1100px) { .mk-tiles { grid-template-columns: repeat(3, minmax(0,1fr)) !important } }
        @media (max-width: 900px) { .crm-dash-row { grid-template-columns: 1fr !important } .mk-ws { display: none !important } }
        @media (max-width: 560px) { .mk-tiles { grid-template-columns: repeat(2, minmax(0,1fr)) !important } }
      `}</style>
      {children}
    </div>
  )
}

function NavItem({ icon, label, active, onClick, count }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void; count?: number }) {
  return (
    <button className="crm-nav" onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '7px 10px', border: active ? `1px solid ${BRAND.goldDark}` : '1px solid transparent', borderRadius: 4, background: active ? BRAND.selected : 'none', color: BRAND.ink, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
      <span style={{ color: BRAND.muted, display: 'flex' }}>{icon}</span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {count ? <span style={{ fontSize: 11.5, color: BRAND.muted }}>{count}</span> : null}
    </button>
  )
}

function EnquiryLinkCard() {
  const [d, setD] = useState<{ url: string; active: boolean; isAdmin: boolean } | null>(null)
  const [copied, setCopied] = useState(false)
  const [copied2, setCopied2] = useState(false)
  const [copied3, setCopied3] = useState(false)
  const [copied4, setCopied4] = useState(false)
  const [copied5, setCopied5] = useState(false)
  useEffect(() => { ownerFetch('/api/enquiry-link').then(r => { if (r.data?.url) setD(r.data) }).catch(() => {}) }, [])
  if (!d) return null
  const copy = () => { navigator.clipboard?.writeText(d.url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) }).catch(() => {}) }
  const toggle = async () => { const a = !d.active; setD({ ...d, active: a }); await ownerFetch('/api/enquiry-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: a }) }) }
  return (
    <div style={{ border: `1px solid ${BRAND.rowBorder}`, borderRadius: 8, padding: '14px 16px', marginBottom: 12 }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>Enquiry form link</div>
      <div style={{ fontSize: 12.5, color: BRAND.muted, margin: '2px 0 10px' }}>Send this to landlords and investors. They choose Guaranteed Rent, Short Let Partnership or Estate Property Management and submit. Every enquiry lands in your CRM Pipeline at Enquiry.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input readOnly value={d.url} onFocus={e => e.currentTarget.select()} style={{ flex: '1 1 260px', minWidth: 0, padding: '8px 10px', border: `1px solid ${BRAND.border}`, borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
        <button onClick={copy} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 14px' }}>{copied ? 'Copied' : 'Copy link'}</button>
        <a href={d.url} target="_blank" rel="noreferrer" className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}`, textDecoration: 'none', color: 'inherit' }}>Open</a>
        {d.isAdmin && <button onClick={toggle} className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}` }}>{d.active ? 'Switch off' : 'Switch on'}</button>}
      </div>
      <div style={{ fontSize: 12.5, color: BRAND.muted, margin: '14px 0 6px' }}><b style={{ color: 'inherit' }}>One link for all landlords.</b> Existing landlords sign in to the owners portal and new ones complete the enquiry form, so you only share one link. It uses the same on/off switch.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input readOnly value={d.url.replace('/enquire/', '/landlords/')} onFocus={e => e.currentTarget.select()} style={{ flex: '1 1 260px', minWidth: 0, padding: '8px 10px', border: `1px solid ${BRAND.border}`, borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
        <button onClick={() => navigator.clipboard?.writeText(d.url.replace('/enquire/', '/landlords/')).then(() => { setCopied2(true); setTimeout(() => setCopied2(false), 1800) }).catch(() => {})} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 14px' }}>{copied2 ? 'Copied' : 'Copy link'}</button>
        <a href={d.url.replace('/enquire/', '/landlords/')} target="_blank" rel="noreferrer" className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}`, textDecoration: 'none', color: 'inherit' }}>Open</a>
      </div>
      <div style={{ fontSize: 12.5, color: BRAND.muted, margin: '14px 0 6px' }}><b style={{ color: 'inherit' }}>One link for all tenants.</b> Existing tenants go to the tenants portal and people looking for a home go to your property listings.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input readOnly value={d.url.split('/enquire/')[0] + '/tenants'} onFocus={e => e.currentTarget.select()} style={{ flex: '1 1 260px', minWidth: 0, padding: '8px 10px', border: `1px solid ${BRAND.border}`, borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
        <button onClick={() => navigator.clipboard?.writeText(d.url.split('/enquire/')[0] + '/tenants').then(() => { setCopied3(true); setTimeout(() => setCopied3(false), 1800) }).catch(() => {})} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 14px' }}>{copied3 ? 'Copied' : 'Copy link'}</button>
        <a href={d.url.split('/enquire/')[0] + '/tenants'} target="_blank" rel="noreferrer" className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}`, textDecoration: 'none', color: 'inherit' }}>Open</a>
      </div>
      <div style={{ fontSize: 12.5, color: BRAND.muted, margin: '14px 0 6px' }}><b style={{ color: 'inherit' }}>One link for representatives.</b> Staff sign in to the oversight portal, agents sign in to the agent portal, and new agents sign up, all from one page. It uses the same on/off switch.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input readOnly value={d.url.replace('/enquire/', '/representatives/')} onFocus={e => e.currentTarget.select()} style={{ flex: '1 1 260px', minWidth: 0, padding: '8px 10px', border: `1px solid ${BRAND.border}`, borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
        <button onClick={() => navigator.clipboard?.writeText(d.url.replace('/enquire/', '/representatives/')).then(() => { setCopied4(true); setTimeout(() => setCopied4(false), 1800) }).catch(() => {})} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 14px' }}>{copied4 ? 'Copied' : 'Copy link'}</button>
        <a href={d.url.replace('/enquire/', '/representatives/')} target="_blank" rel="noreferrer" className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}`, textDecoration: 'none', color: 'inherit' }}>Open</a>
      </div>
      <div style={{ fontSize: 12.5, color: BRAND.muted, margin: '14px 0 6px' }}><b style={{ color: 'inherit' }}>One link for everything.</b> One page with Landlords, Tenants, Properties for rent (live), Development projects, Representatives, Book a meeting, the Brochure and WhatsApp. Each one opens when tapped. Best link for your Instagram bio and WhatsApp status.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input readOnly value={d.url.replace('/enquire/', '/hello/')} onFocus={e => e.currentTarget.select()} style={{ flex: '1 1 260px', minWidth: 0, padding: '8px 10px', border: `1px solid ${BRAND.border}`, borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
        <button onClick={() => navigator.clipboard?.writeText(d.url.replace('/enquire/', '/hello/')).then(() => { setCopied5(true); setTimeout(() => setCopied5(false), 1800) }).catch(() => {})} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 14px' }}>{copied5 ? 'Copied' : 'Copy link'}</button>
        <a href={d.url.replace('/enquire/', '/hello/')} target="_blank" rel="noreferrer" className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}`, textDecoration: 'none', color: 'inherit' }}>Open</a>
      </div>
      {!d.active && <div style={{ fontSize: 12.5, color: '#B42318', marginTop: 8 }}>This link is off. Anyone opening it sees that it is not active.</div>}
    </div>
  )
}

function Home({ mk, onOpen, onDashboard, onScripts, onVideos, onPictures }: { mk: Mk; onOpen: (k: string) => void; onDashboard: () => void; onScripts: () => void; onVideos: () => void; onPictures: () => void }) {
  const last = (k: string) => mk.rows[k].reduce((a, r) => Math.max(a, new Date(r.created_at).getTime()), 0)
  const td: React.CSSProperties = { padding: '11px 16px', borderBottom: `1px solid ${BRAND.rowBorder}` }
  return (
    <div style={{ flex: 1, overflow: 'auto' }}>
      <div style={{ height: 130, background: `linear-gradient(135deg, ${BRAND.selected}, #C9DEF3)` }} />
      <div style={{ padding: '0 40px 40px', marginTop: -44 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18 }}>
          <div style={{ width: 88, height: 88, borderRadius: 10, background: '#fff', border: '4px solid #fff', boxShadow: '0 2px 10px rgba(0,0,0,0.12)', overflow: 'hidden', flexShrink: 0 }}>
            <CompanyLogo style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <div style={{ paddingBottom: 6 }}>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 500 }}><CompanyName suffix=" Marketing" /></h1>
            <div style={{ fontSize: 13.5, color: BRAND.muted }}>Campaigns, emails, social posts and ads for every module in one place</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, margin: '26px 0 12px', flexWrap: 'wrap' }}>
          <button onClick={() => onOpen('campaigns')} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 14px' }}>+ New campaign</button>
          <button onClick={() => onOpen('emails')} className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}` }}>{ICON.emails} Write an email</button>
          <button onClick={onDashboard} className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}` }}>{ICON.dashboard} Open dashboard</button>
          <button onClick={onScripts} className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}` }}>{ICON.scripts} Scripts</button>
          <button onClick={onVideos} className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}` }}>{ICON.videos} Video library</button>
          <button onClick={onPictures} className="crm-tb" style={{ ...tb, border: `1px solid ${BRAND.border}` }}>{ICON.pictures} Picture library</button>
        </div>
        <EnquiryLinkCard />
        <div style={{ border: `1px solid ${BRAND.rowBorder}`, borderRadius: 8, overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 520 }}>
            <thead><tr style={{ color: BRAND.muted, textAlign: 'left' }}>{['Board', 'Items', 'In progress', 'Last added'].map(h => <th key={h} style={{ padding: '10px 16px', fontWeight: 500, borderBottom: `1px solid ${BRAND.rowBorder}` }}>{h}</th>)}</tr></thead>
            <tbody>
              {BOARDS.map(b => {
                const rows = mk.rows[b.key]
                const live = b.key === 'templates' ? rows.length : rows.filter(r => ['Active', 'Scheduled'].includes(r.status)).length
                const t = last(b.key)
                return (
                  <tr key={b.key} onClick={() => onOpen(b.key)} className="crm-nav" style={{ cursor: 'pointer' }}>
                    <td style={td}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ color: BRAND.muted, display: 'flex' }}>{ICON[b.key]}</span>{b.title}</span></td>
                    <td style={td}>{rows.length}</td>
                    <td style={td}>{b.key === 'templates' ? '—' : live}</td>
                    <td style={td}>{t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
                  </tr>
                )
              })}
              <tr onClick={onDashboard} className="crm-nav" style={{ cursor: 'pointer' }}>
                <td style={td}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ color: BRAND.muted, display: 'flex' }}>{ICON.dashboard}</span>Marketing dashboard</span></td>
                <td style={td} colSpan={3}><span style={{ color: BRAND.muted }}>Performance across every board</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function SenderModal({ mk, onClose }: { mk: Mk; onClose: () => void }) {
  const [s, setS] = useState(mk.sendSettings)
  const [busy, setBusy] = useState(false)
  const f: React.CSSProperties = { width: '100%', height: 36, border: `1px solid ${BRAND.border}`, borderRadius: 4, padding: '0 10px', fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box', margin: '4px 0 14px' }
  return (
    <Modal onClose={onClose}>
      <div style={{ padding: 24 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 500 }}>Sending address</h2>
        <p style={{ fontSize: 13, color: BRAND.muted, lineHeight: 1.5, margin: '0 0 16px' }}>This address’s domain must be verified in Resend (SPF/DKIM records added to its DNS), or emails will fail or land in spam.</p>
        <label style={{ fontSize: 13, color: BRAND.muted }}>From name</label>
        <input value={s.marketing_from_name} onChange={e => setS({ ...s, marketing_from_name: e.target.value })} placeholder="Your company name" style={f} />
        <label style={{ fontSize: 13, color: BRAND.muted }}>From email</label>
        <input value={s.marketing_from_email} onChange={e => setS({ ...s, marketing_from_email: e.target.value })} placeholder="info@yourcompany.com" style={f} />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{ ...tb, border: `1px solid ${BRAND.border}` }}>Cancel</button>
          <button disabled={busy} onClick={async () => { setBusy(true); const ok = await mk.saveSendSettings(s); setBusy(false); if (ok) onClose() }} style={{ ...tb, background: BRAND.goldDark, color: '#fff', fontWeight: 600, padding: '0 16px', opacity: busy ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </Modal>
  )
}
