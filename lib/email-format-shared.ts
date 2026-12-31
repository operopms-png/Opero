// House email format: every email sent from the portal (staff, AI replies,
// Marketing) gets the same opening, sign-off and branded footer. Admins edit
// it in Email → Mailbox settings → Email format.
// Pure helpers (safe in the browser too, for the compose preview).

export type EmailFormat = {
  greeting: string; closing: string; sign_name: boolean; footer_enabled: boolean
  company: string; tagline: string; contact_email: string; phone: string; website: string
  address_uk: string; whatsapp: string; address_jm: string; company_number: string; rating: string; disclaimer: string
  footer_html: string // custom footer; when set it replaces the built-in layout ({email} = contact email)
}

export const DEFAULT_FORMAT: EmailFormat = {
  greeting: 'Dear {name},',
  closing: 'Kind regards,',
  sign_name: true,
  footer_enabled: true,
  company: 'The NOVOURQ',
  tagline: '',
  contact_email: 'contact.us@thenovourq.com',
  phone: '+1 (218) 274-9564',
  whatsapp: '+1 (983) 202-3636',
  website: 'www.thenovourq.com',
  address_uk: 'NOVOURQ Holdings, 4th Floor, Silverstream House, 45 Fitzroy Street, London W1T 6EB',
  address_jm: '',
  company_number: '',
  rating: '',
  disclaimer: 'This email and any attachments are confidential and intended only for the named recipient. If you received it in error, please let us know and delete it.',
  footer_html: '',
}
export const FORMAT_FIELDS = Object.keys(DEFAULT_FORMAT) as (keyof EmailFormat)[]
export type EmailTemplate = EmailFormat & { id: string; name: string; is_default: boolean }

const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const LOGO = 'https://app.thenovourq.com/logo-192.png'

// "Full signature" template: the fuller layout from the NOVOURQ template PDF.
// Selected by template name so Standard keeps the short footer below.
const FULL_SIGNATURE_LAYOUT = (email: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;font-family:Arial,sans-serif;font-size:13px;line-height:1.5;color:#323338;max-width:600px;width:100%"><tr><td style="padding-top:14px;line-height:1.6"><div style="font-weight:bold;color:#1B2F6E">NOVOURQ Holdings</div><div>4th Floor, Silverstream House, 45 Fitzroy Street, London W1T 6EB</div><div style="margin-top:12px">Call: +1 (218) 274-9564</div><div>WhatsApp: <a href="https://wa.me/19832023636" style="color:#1B2F6E;text-decoration:none">+1 (983) 202-3636</a></div><div style="margin-top:12px;font-weight:bold"><a href="https://app.thenovourq.com/meeting" style="color:#1B2F6E;text-decoration:none">Schedule a meeting with us</a></div><div>Website: <a href="https://www.thenovourq.com" style="color:#1B2F6E;text-decoration:none">www.thenovourq.com</a></div><div style="margin-top:12px">Want to make income? Earn competitive commission by connecting clients with the right property opportunities. Our referral program makes it simple to generate income from property sales and Airbnb agent introductions. Contact the team <a href="mailto:career@thenovourq.com" style="color:#1B2F6E;text-decoration:none">career@thenovourq.com</a></div></td></tr><tr><td style="padding-top:18px"><img src="https://app.thenovourq.com/novouq-logo.jpg" width="240" alt="NOVOURQ" style="display:block;border:0"></td></tr><tr><td style="padding-top:14px;color:#9699A6;font-size:10.5px;line-height:1.4">The information contained in this e-mail (including any attachments) is intended only for the personal and confidential use of the recipients named above. If you are not an intended recipient, please notify the sender by replying to this message and then delete the message and any copies from your system. Any use, dissemination, distribution, or reproduction of this message by unintended recipients is not authorised.</td></tr></table>`

// Email-safe (table + inline styles) footer. Shows the company contact email;
// falls back to the sending address if that's left blank.
export function footerHtml(f: EmailFormat, fromEmail: string) {
  if (!f.footer_enabled) return ''
  const email = (f.contact_email || '').trim() || fromEmail
  if ((f as any).name === 'Full signature') return FULL_SIGNATURE_LAYOUT(email)
  if ((f.footer_html || '').trim()) return `<div style="margin-top:22px;font-family:Arial,sans-serif;font-size:13px;line-height:1.5;color:#323338;max-width:600px">${f.footer_html.replace(/\{email\}/g, esc(email))}</div>`
  const site = f.website ? `https://${f.website.replace(/^https?:\/\//, '')}` : ''
  const line = (label: string, val: string, href?: string) => val ? `<tr><td style="padding:1px 10px 1px 0;color:#89CFF0;font-weight:bold;white-space:nowrap;vertical-align:top">${label}</td><td style="padding:1px 0;color:#323338">${href ? `<a href="${href}" style="color:#323338;text-decoration:none">${esc(val)}</a>` : esc(val)}</td></tr>` : ''
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;border-top:3px solid #89CFF0;font-family:Arial,sans-serif;font-size:12px;line-height:1.45;max-width:600px;width:100%">
<tr><td style="padding:14px 14px 0 0;vertical-align:top;width:84px"><img src="${LOGO}" width="72" height="72" alt="${esc(f.company)}" style="display:block;border-radius:8px;border:0"></td>
<td style="padding:14px 0 0;vertical-align:top">
<div style="font-size:16px;font-weight:bold;color:#89CFF0">${esc(f.company)}</div>
${f.tagline ? `<div style="color:#89CFF0;margin:2px 0 8px">${esc(f.tagline)}</div>` : ''}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-size:12px">
${line('Email', email, `mailto:${email}`)}${line('Website', f.website, site)}${line('Call', f.phone, f.phone ? `tel:${f.phone.replace(/[^\d+]/g, '').replace(/^0/, '+44')}` : '')}${line('WhatsApp', f.whatsapp, f.whatsapp ? `https://wa.me/${f.whatsapp.replace(/\D/g, '')}` : '')}${line('London', f.address_uk)}${line('Jamaica', f.address_jm)}
</table>
${f.rating ? `<div style="margin-top:8px;color:#89CFF0;font-weight:bold">★ ${esc(f.rating)}</div>` : ''}
</td></tr>
<tr><td colspan="2" style="padding-top:12px;color:#9699A6;font-size:10.5px;line-height:1.4">${f.company_number ? `${esc(f.company)} · Company number ${esc(f.company_number)}. ` : ''}${esc(f.disclaimer || '')}</td></tr>
</table>`
}

export function footerText(f: EmailFormat, fromEmail: string) {
  if (!f.footer_enabled) return ''
  const email = (f.contact_email || '').trim() || fromEmail
  if ((f.footer_html || '').trim()) return '\n\n--\n' + f.footer_html.replace(/\{email\}/g, email).replace(/<br\s*\/?>|<\/(p|div|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&copy;/g, '©').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  return ['', '--', f.company, f.tagline, `Email: ${email}`, f.website && `Website: ${f.website}`, f.phone && `Call: ${f.phone}`, f.whatsapp && `WhatsApp: ${f.whatsapp}`, f.address_uk && `London: ${f.address_uk}`, f.address_jm && `Jamaica: ${f.address_jm}`, f.rating, f.company_number && `Company number ${f.company_number}`].filter(x => typeof x === 'string').join('\n')
}

const bodyDiv = (html: string) => `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#323338">${html}</div>`
export const textToHtml = (t: string) => esc(t).replace(/\n/g, '<br>')

// Wraps a plain-text body in the house format: body + footer (+ quoted thread).
export function formatEmail(f: EmailFormat, fromEmail: string, bodyText: string, quotedText?: string) {
  const quoted = quotedText ? `<br><div style="color:#676879;border-left:2px solid #D0D4E4;padding-left:10px;margin-top:10px;font-family:Arial,sans-serif;font-size:13px">${textToHtml(quotedText)}</div>` : ''
  return {
    html: bodyDiv(textToHtml(bodyText)) + footerHtml(f, fromEmail) + quoted,
    text: bodyText + footerText(f, fromEmail) + (quotedText ? '\n\n' + quotedText : ''),
  }
}
