// Public "one link for everything" page. Landlords, tenants, representatives, a meeting and WhatsApp in one place; tap a heading and it opens.
// The token is the company's usual link token (the same one the landlords and representatives pages use), so every company gets its own page.
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'NOVOURQ', description: 'Landlords, tenants, representatives, meetings and WhatsApp.' }

const NAVY = '#16233F'
const BLUE = '#2F6DB5'
// The company WhatsApp number (digits only, no plus). One per company is a later step.
const WHATSAPP = '19832023636'

const box: React.CSSProperties = { background: '#fff', borderRadius: 10, boxShadow: '0 1px 3px rgba(16,24,40,.08)', border: '1px solid #DDE3EE', marginBottom: 12 }
const sum: React.CSSProperties = { padding: '18px 20px', fontWeight: 700, fontSize: 17, cursor: 'pointer', listStyle: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }
const body: React.CSSProperties = { padding: '0 20px 18px', fontSize: 14, color: '#475467', lineHeight: 1.55 }
const btn: React.CSSProperties = { display: 'block', textAlign: 'center', background: BLUE, color: '#fff', textDecoration: 'none', fontWeight: 600, fontSize: 15, padding: '12px 14px', borderRadius: 8, marginTop: 12 }

function Section({ title, text, label, href, open }: { title: string; text: string; label: string; href: string; open?: boolean }) {
  return (
    <details style={box} open={open}>
      <summary style={sum}><span>{title}</span><span style={{ color: BLUE, fontSize: 20 }}>+</span></summary>
      <div style={body}>
        <div>{text}</div>
        <a href={href} style={btn}>{label}</a>
      </div>
    </details>
  )
}

export default async function HelloPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return (
    <div style={{ minHeight: '100vh', background: '#F2F5F9', fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif", color: NAVY }}>
      <div style={{ background: NAVY, color: '#fff', padding: '28px 16px 64px', textAlign: 'center' }}>
        <div style={{ letterSpacing: 4, fontWeight: 700, fontSize: 15 }}>NOVOURQ</div>
        <h1 style={{ margin: '12px 0 6px', fontSize: 24, fontWeight: 700 }}>Welcome to NOVOURQ</h1>
        <div style={{ opacity: .85, fontSize: 14, maxWidth: 440, margin: '0 auto', lineHeight: 1.5 }}>We believe progress is built together. We invest in real estate, cyber security, places, platforms and people.</div>
      </div>
      <div style={{ maxWidth: 560, margin: '-38px auto 0', padding: '0 16px 40px' }}>
        <Section title="Landlords" text="Existing landlords sign in to your owners portal. New landlords can enquire about Guaranteed Rent, Short Let Partnership or property management." label="Open the landlords page" href={`/landlords/${token}`} />
        <Section title="Tenants" text="Existing tenants use the tenants portal, and anyone looking for a home can view our properties." label="Open the tenants page" href="/tenants" />
        <Section title="Representatives of NOVOURQ" text="Staff and agents sign in here. New agents looking for a career at NOVOURQ can sign up." label="Open the representatives page" href={`/representatives/${token}`} />
        <Section title="Book a meeting" text="Choose a time that suits you using our online booking system." label="Book a meeting" href="/meeting" />
        <div style={box}>
          <div style={{ padding: '18px 20px' }}>
            <div style={{ fontWeight: 700, fontSize: 17 }}>Message us on WhatsApp</div>
            <div style={{ fontSize: 14, color: '#475467', marginTop: 4, lineHeight: 1.55 }}>Ask a question or report a repair. Our assistant Ivy replies.</div>
            <a href={`https://wa.me/${WHATSAPP}`} style={{ ...btn, background: '#1F9D55' }}>Open WhatsApp</a>
          </div>
        </div>
        <div style={{ textAlign: 'center', marginTop: 18 }}><a href="https://www.thenovourq.com" style={{ color: BLUE, fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>www.thenovourq.com</a></div>
      </div>
    </div>
  )
}
