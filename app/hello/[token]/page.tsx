// Public "one link for everything" page. Landlords, tenants, representatives, a meeting and WhatsApp in one place; tap a heading and it opens.
// The token is the company's usual link token (the same one the landlords and representatives pages use), so every company gets its own page.
import type { Metadata } from 'next'
import { getListings, money, bedLabel, titleCase } from '@/lib/listings'

// The property list is read live, so new homes appear here without a new deploy.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'NOVOURQ', description: 'Landlords, tenants, representatives, meetings and WhatsApp.' }

const NAVY = '#101C36'
const INK = '#1D2939'
const MUTED = '#667085'
const LINE = '#E4E7EC'
const SERIF = "Georgia, 'Times New Roman', serif"
// The company WhatsApp number (digits only, no plus). One per company is a later step.
const WHATSAPP = '19832023636'

const CSS = `
.hb details{border-top:1px solid ${LINE}}
.hb details:last-of-type{border-bottom:1px solid ${LINE}}
.hb summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:16px;padding:22px 4px}
.hb summary::-webkit-details-marker{display:none}
.hb .n{font-size:12px;letter-spacing:2px;color:#98A2B3;font-weight:600;min-width:22px}
.hb .t{flex:1;font-size:17px;font-weight:600;color:${NAVY}}
.hb .c{width:9px;height:9px;border-right:2px solid ${NAVY};border-bottom:2px solid ${NAVY};transform:rotate(45deg);transition:transform .2s;margin-right:6px}
.hb details[open] .c{transform:rotate(-135deg)}
.hb .go{display:block;text-align:center;text-decoration:none;font-weight:600;font-size:14px;letter-spacing:.4px;padding:14px 16px;border-radius:4px;background:${NAVY};color:#fff}
.hb .go.o{background:#fff;color:${NAVY};border:1.5px solid ${NAVY}}
`

function Section({ n, title, text, label, href, open, children }: { n: string; title: string; text: string; label: string; href: string; open?: boolean; children?: React.ReactNode }) {
  return (
    <details open={open}>
      <summary><span className="n">{n}</span><span className="t">{title}</span><span className="c" /></summary>
      <div style={{ padding: '0 4px 24px 42px' }}>
        <div style={{ fontSize: 14.5, color: MUTED, lineHeight: 1.65, marginBottom: 16 }}>{text}</div>
        {children}
        <a className="go" href={href}>{label}</a>
      </div>
    </details>
  )
}

export default async function HelloPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const homes = await getListings().catch(() => [])
  const free = homes.filter(h => !h.taken)
  const shown = homes.slice(0, 6)
  return (
    <div className="hb" style={{ minHeight: '100vh', background: '#fff', fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif", color: INK }}>
      <style>{CSS}</style>
      <div style={{ background: NAVY, color: '#fff', padding: '34px 24px 38px', textAlign: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-512.png" alt="NOVOURQ" width={56} height={56} style={{ borderRadius: 10, display: 'block', margin: '0 auto 14px' }} />
        <div style={{ letterSpacing: 6, fontWeight: 600, fontSize: 14 }}>NOVOURQ</div>
        <div style={{ width: 36, height: 1, background: 'rgba(255,255,255,.35)', margin: '18px auto' }} />
        <h1 style={{ margin: '0 0 10px', fontFamily: SERIF, fontWeight: 400, fontSize: 27, letterSpacing: .2 }}>Welcome to NOVOURQ</h1>
        <div style={{ opacity: .8, fontSize: 14, maxWidth: 420, margin: '0 auto', lineHeight: 1.65 }}>We believe progress is built together. We invest in real estate, cyber security, places, platforms and people.</div>
      </div>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '28px 20px 44px' }}>
        <div style={{ fontSize: 11.5, letterSpacing: 2.5, color: '#98A2B3', fontWeight: 600, marginBottom: 10 }}>HOW CAN WE HELP</div>
        <Section n="01" title="Landlords" text="Existing landlords sign in to your owners portal. New landlords can enquire about Guaranteed Rent, Short Let Partnership or property management." label="Open the landlords page" href={`/landlords/${token}`} />
        <Section n="02" title="Tenants" text="Existing tenants use the tenants portal, and anyone looking for a home can view our properties." label="Open the tenants page" href="/tenants" />
        <Section n="03" title="Properties for rent" text={free.length ? `${free.length} ${free.length === 1 ? 'home' : 'homes'} available now. Tap one to see photos and book a viewing.${homes.length > free.length ? ' Homes shown in grey are currently let.' : ''}` : 'See our available homes, with photos and online viewing bookings.'} label="See all properties for rent" href="/homes">
          {shown.length > 0 && (
            <div style={{ marginBottom: 16, borderTop: `1px solid ${LINE}` }}>
              {shown.map(h => (
                <a key={h.id} href={`/homes/${h.slug}`} style={{ ...(h.taken ? { filter: 'grayscale(1)', opacity: 0.6 } : {}), display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 2px', borderBottom: `1px solid ${LINE}`, textDecoration: 'none', color: INK, fontSize: 14 }}>
                  <span style={{ fontWeight: 600, color: NAVY }}>{titleCase(h.name || h.address)}{h.bedrooms ? <span style={{ display: 'block', fontWeight: 400, color: MUTED, fontSize: 13, marginTop: 2 }}>{bedLabel(h.bedrooms)}</span> : null}</span>
                  <span style={{ color: MUTED, whiteSpace: 'nowrap' }}>{h.taken ? 'Currently let' : h.rent != null ? `${money(h.rent, h.currency)} / month` : ''}</span>
                </a>
              ))}
              {homes.length > shown.length && <div style={{ fontSize: 13, color: MUTED, padding: '10px 2px' }}>and {homes.length - shown.length} more</div>}
            </div>
          )}
        </Section>
        <Section n="04" title="Development projects" text="Investors in a NOVOURQ development sign in to see project updates, milestones, shared documents and their own payments. To talk about investing in a project, book a meeting with us." label="Investor sign in" href="/dev-investor-portal">
          <a href="/meeting" style={{ display: 'block', textAlign: 'center', fontSize: 14, fontWeight: 600, color: NAVY, textDecoration: 'none', padding: '0 0 16px' }}>Talk to us about investing</a>
        </Section>
        <Section n="05" title="Representatives of NOVOURQ" text="Staff and agents sign in here. New agents looking for a career at NOVOURQ can sign up." label="Open the representatives page" href={`/representatives/${token}`} />
        <Section n="06" title="Book a meeting" text="Choose a time that suits you using our online booking system." label="Book a meeting" href="/meeting" />
        <Section n="07" title="Brochure" text="Read about NOVOURQ, our services and how we work with landlords and tenants." label="Open the brochure" href="/services/NOVOURQ_Brochure.pdf" />
        <div style={{ marginTop: 30, border: `1px solid ${LINE}`, borderRadius: 6, padding: '22px 22px 22px', background: '#F9FAFB' }}>
          <div style={{ fontWeight: 600, fontSize: 16, color: NAVY }}>Message us on WhatsApp</div>
          <div style={{ fontSize: 14, color: MUTED, margin: '6px 0 16px', lineHeight: 1.6 }}>Ask a question or report a repair. Our assistant Ivy replies.</div>
          <a className="go o" href={`https://wa.me/${WHATSAPP}`}>Open WhatsApp</a>
        </div>
        <div style={{ textAlign: 'center', marginTop: 34 }}>
          <a href="https://www.thenovourq.com" style={{ color: NAVY, fontSize: 14, fontWeight: 600, textDecoration: 'none', letterSpacing: .4 }}>www.thenovourq.com</a>
          <div style={{ fontSize: 11.5, color: '#98A2B3', letterSpacing: 1.2, marginTop: 10 }}>REAL ESTATE &nbsp;·&nbsp; CYBER SECURITY &nbsp;·&nbsp; PLACES &nbsp;·&nbsp; PLATFORMS &nbsp;·&nbsp; PEOPLE</div>
        </div>
      </div>
    </div>
  )
}
