'use client'
// Back button on every portal page except the home dashboard. Goes to the page you came from; if there is none, to the dashboard.
// On a phone it sits beside the menu button; on a computer it sits at the top right.
import { usePathname, useRouter } from 'next/navigation'

const HOME = ['/', '/dashboard', '/staff-centre/oversight', '/login', '/reset-password']

export default function BackButton() {
  const pathname = usePathname() || '/'
  const router = useRouter()
  if (HOME.includes(pathname)) return null
  const go = () => { if (typeof window !== 'undefined' && window.history.length > 1) router.back(); else router.push('/staff-centre/oversight') }
  return (
    <>
      <style>{`
        .portal-back{position:fixed;top:14px;z-index:44;height:40px;padding:0 14px 0 10px;border-radius:8px;background:#fff;border:1px solid #EAECF0;box-shadow:0 1px 3px rgba(16,24,40,.08);display:flex;align-items:center;gap:6px;font:600 13px Inter,sans-serif;color:#1D4E89;cursor:pointer}
        @media(max-width:768px){.portal-back{left:62px}}
        @media(min-width:769px){.portal-back{right:16px}}
      `}</style>
      <button className="portal-back" onClick={go} aria-label="Go back">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1D4E89" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
        Back
      </button>
    </>
  )
}
