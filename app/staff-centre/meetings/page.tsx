'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { BRAND } from '@/lib/crm-board'
import { MEETINGS_BOARD, type BoardStore } from '@/lib/marketing-boards'
import MkBoardView from '@/components/marketing/MkBoardView'
import MkPanel from '@/components/marketing/MkPanel'

// Staff Centre → Meetings: scheduling links as a CRM-style board.
// Pick a length (15/30/60 min), copy the link, send it; when they pick a time it shows as Booked.
// Plus one shareable booking page (/meeting): client requests land here as "New request".
async function api(method: string, body?: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/meetings', { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) throw new Error(data.error || 'Something went wrong')
  return data
}

function useMeetings(): BoardStore & { loading: boolean; error: string | null } {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [list, setList] = useState<any[]>([])
  const ref = useRef(list); ref.current = list

  useEffect(() => { api('GET').then(d => setList(d.meetings ?? [])).catch(e => setError(e.message)).finally(() => setLoading(false)) }, [])

  const update = useCallback(async (_k: string, id: string, patch: Record<string, any>) => {
    const prev = ref.current
    setList(l => l.map(m => m.id === id ? { ...m, ...patch } : m))
    try { await api('PATCH', { id, ...patch }) } catch (e: any) { alert(e.message); setList(prev) }
  }, [])
  const add = useCallback(async (_k: string, values: Record<string, any>) => {
    const duration = [15, 30, 60].includes(Number(values.duration_minutes)) ? Number(values.duration_minutes) : 30
    try {
      const d = await api('POST', { title: values.title ?? `${duration} min meeting`, duration_minutes: duration })
      setList(l => [d.meeting, ...l])
      return d.meeting
    } catch (e: any) { alert(e.message); return null }
  }, [])
  const remove = useCallback(async (_k: string, ids: string[]) => {
    try { await api('DELETE', { ids }); setList(l => l.filter(m => !ids.includes(m.id))) } catch (e: any) { alert(e.message) }
  }, [])
  const duplicate = useCallback(async (_k: string, ids: string[]) => {
    for (const m of ref.current.filter(x => ids.includes(x.id))) {
      try { const d = await api('POST', { title: `${m.title} (copy)`, duration_minutes: m.duration_minutes }); setList(l => [d.meeting, ...l]) } catch (e: any) { alert(e.message); return }
    }
  }, [])
  return { loading, error, rows: { meetings: list }, replies: {}, events: [], people: [], stats: {}, sendingId: null, update, add, remove, duplicate, sendEmail: async () => {} }
}

export default function MeetingsPage() {
  const store = useMeetings()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div style={{ display: 'flex', height: 'calc(100vh - var(--hub-h, 0px))', width: '100%', contain: 'inline-size', fontFamily: 'Figtree, Inter, -apple-system, sans-serif', color: BRAND.ink, background: '#fff' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap');
        .crm-hover-show { opacity: 0; transition: opacity .1s }
        .crm-row:hover .crm-hover-show, .crm-colhead:hover .crm-hover-show { opacity: 1 }
        .crm-row:hover, .crm-row:hover .crm-sticky { background: ${BRAND.hover} !important }
        .crm-nav:hover { background: ${BRAND.hover} }
        .crm-tb:hover { background: ${BRAND.hover} }
      `}</style>
      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {store.loading ? <div style={{ padding: 60, color: BRAND.muted, textAlign: 'center' }}>Loading meetings…</div>
          : store.error ? <div style={{ padding: 60, color: '#DF2F4A' }}>Couldn’t load meetings: {store.error}</div>
          : <MkBoardView mk={store} board={MEETINGS_BOARD} onOpen={setOpen}
              headerRight={<div style={{ display: 'flex', alignItems: 'center' }}><BookingLink /><CalendarLink /></div>} />}
      </main>
      {open && <MkPanel key={open} mk={store} board={MEETINGS_BOARD} id={open} onClose={() => setOpen(null)} onOpenOther={(_b, id) => setOpen(id)} />}
    </div>
  )
}

// The one link to share with clients (email footer, website, WhatsApp, socials).
function BookingLink() {
  const [copied, setCopied] = useState(false)
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => { (async () => { const { data: { session } } = await supabase.auth.getSession(); const r = await fetch('/api/meeting-link', { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } }); const d = await r.json().catch(() => ({})); if (d.code) setCode(d.code) })() }, [])
  const path = code ? `/meeting?code=${code}` : '/meeting'
  const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 8 }}>
      <span style={{ fontSize: 12.5, color: BRAND.muted }}>Client booking link:</span>
      <code style={{ fontSize: 12.5, background: '#F6F7FB', border: `1px solid ${BRAND.border}`, borderRadius: 4, padding: '3px 8px', color: BRAND.ink }}>{url.replace(/^https?:\/\//, '')}</code>
      <button onClick={() => { navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
        style={{ border: 'none', background: BRAND.goldDark, color: '#fff', borderRadius: 4, padding: '5px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{copied ? 'Copied ✓' : 'Copy'}</button>
      <a href={path} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: BRAND.goldDark, textDecoration: 'none' }}>Open ↗</a>
    </div>
  )
}

// Private calendar link: subscribe to it in Google Calendar or Outlook (or any calendar app) and every booked
// meeting shows there, then on a calendar display such as the Veidoo that syncs with that account.
// Read-only; "Reset link" replaces the address so a link that was shared by mistake stops working.
function CalendarLink() {
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'google' | 'outlook' | 'display'>('google')
  const call = useCallback(async (method: 'GET' | 'POST') => {
    const { data: { session } } = await supabase.auth.getSession()
    const r = await fetch('/api/calendar/feed-link', { method, headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.token) throw new Error(d.error || 'Something went wrong')
    return d.token as string
  }, [])
  useEffect(() => { if (open && !token) call('GET').then(setToken).catch(e => setErr(e.message)) }, [open, token, call])
  const url = token && typeof window !== 'undefined' ? `${window.location.origin}/api/calendar/feed/${token}.ics` : ''
  const steps: Record<string, string[]> = {
    google: ['Copy the link above.', 'Open Google Calendar on a computer. Next to Other calendars press +, then From URL.', 'Paste the link and press Add calendar.', 'Google refreshes subscribed calendars on its own, which can take several hours, so a new meeting may not show straight away.'],
    outlook: ['Copy the link above.', 'In Outlook on the web open Calendar, then Add calendar, then Subscribe from web.', 'Paste the link, name it and press Import.', 'Outlook refreshes on its own, usually within a few hours.'],
    display: [
      'Set up once: add the link above to Google Calendar or Outlook (the other two tabs), and wait for the Portal meetings calendar to appear there.',
      'Plug in the digital calendar and connect it to your Wi-Fi. The Veidoo works on a 2.4GHz network only, so if your router has separate 2.4GHz and 5GHz networks, choose the 2.4GHz one.',
      'On your phone download the display\'s own app (for the Veidoo, the Veidoo app), log in or create an account and add the display to it.',
      'In that app choose Calendar Sync (on the Veidoo, the Sync More list), pick Google Calendar or Outlook and sign in with the same account you used in step 1. Then start the calendar selection to add it.',
      'Make sure the Portal meetings calendar is ticked so it is shown. If the app also offers URL Calendar, you can paste the portal link there instead.',
      'Using it: book meetings in the portal as usual. They show on the display on its next sync, which can be several hours later. Press an event to see who it is with and the topic.',
      'It is read-only and one-way: meetings added on the display do not come back here, and a cancelled meeting disappears. Menu names can differ between displays, so follow the display\'s own instructions for linking an account.',
    ],
  }
  return (
    <div style={{ position: 'relative', marginRight: 8 }}>
      <button onClick={() => setOpen(o => !o)} style={{ border: `1px solid ${BRAND.goldDark}`, background: open ? BRAND.goldDark : '#fff', color: open ? '#fff' : BRAND.goldDark, borderRadius: 4, padding: '5px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Calendar link</button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 460, maxWidth: '90vw', maxHeight: '80vh', overflowY: 'auto', background: '#fff', border: `1px solid ${BRAND.border}`, borderRadius: 10, boxShadow: '0 8px 28px rgba(15,42,74,.16)', padding: 18, zIndex: 50, textAlign: 'left' }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>Calendar link</div>
          <div style={{ fontSize: 12.5, color: BRAND.ink, lineHeight: 1.55, marginBottom: 10 }}>This is a private address for your booked meetings. Add it to Google Calendar or Outlook and every booked meeting shows there, then on a digital calendar such as the Veidoo that syncs with that account. It is read-only: meetings are never changed from the calendar. Cancelled meetings disappear from it.</div>
          {err ? <div style={{ color: '#DF2F4A', fontSize: 12.5 }}>{err}</div> : !token ? <div style={{ fontSize: 12.5, color: BRAND.muted }}>Creating your link…</div> : (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <code style={{ flex: 1, minWidth: 0, fontSize: 11.5, background: '#F6F7FB', border: `1px solid ${BRAND.border}`, borderRadius: 4, padding: '6px 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</code>
                <button onClick={async () => { try { await navigator.clipboard.writeText(url) } catch {} setCopied(true); setTimeout(() => setCopied(false), 1500) }}
                  style={{ border: 'none', background: BRAND.goldDark, color: '#fff', borderRadius: 4, padding: '6px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{copied ? 'Copied' : 'Copy'}</button>
              </div>
              <div style={{ display: 'flex', gap: 4, margin: '14px 0 8px' }}>
                {([['google', 'Google Calendar'], ['outlook', 'Outlook'], ['display', 'Calendar display']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setTab(k)} style={{ border: 'none', borderRadius: 4, padding: '4px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', background: tab === k ? BRAND.ink : '#F6F7FB', color: tab === k ? '#fff' : BRAND.muted }}>{l}</button>
                ))}
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6, color: BRAND.ink }}>{steps[tab].map((t, i) => <li key={i}>{t}</li>)}</ol>
              <div style={{ marginTop: 12, fontSize: 11.5, color: BRAND.muted, background: '#F6F7FB', borderRadius: 6, padding: '8px 10px', lineHeight: 1.5 }}>Anyone with this link can see your meeting titles, times, attendee names and topics (never emails, phone numbers or notes). If it is shared by mistake, reset it.</div>
              <div style={{ marginTop: 10 }}>
                {!confirmReset
                  ? <button onClick={() => setConfirmReset(true)} style={{ border: `1px solid ${BRAND.border}`, background: '#fff', color: BRAND.ink, borderRadius: 4, padding: '5px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Reset link</button>
                  : <span style={{ fontSize: 12.5 }}>The old link stops working and you will need to add the new one again.{' '}
                      <button disabled={busy} onClick={async () => { setBusy(true); try { setToken(await call('POST')); setConfirmReset(false) } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }} style={{ border: 'none', background: '#DF2F4A', color: '#fff', borderRadius: 4, padding: '4px 10px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{busy ? 'Resetting…' : 'Yes, reset'}</button>{' '}
                      <button onClick={() => setConfirmReset(false)} style={{ border: 'none', background: 'none', color: BRAND.muted, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button></span>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
