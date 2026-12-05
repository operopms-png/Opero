// Where a lead came from. The database fills crm_deals.lead_source from the contact's source (normalise_lead_source),
// so every deal carries one of these keys. Client-safe.
export const LEAD_SOURCES = ['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'whatsapp', 'phone', 'airbnb', 'referral', 'website chat', 'listings', 'website', 'email', 'internal', 'other'] as const
const LABEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', whatsapp: 'WhatsApp', phone: 'Phone call', airbnb: 'Airbnb', referral: 'Referral', 'website chat': 'Website chat', listings: 'Listings', website: 'Website form', email: 'Email', internal: 'Added by the team', other: 'Other' }
export const sourceLabel = (s?: string | null) => LABEL[String(s ?? 'other').toLowerCase()] ?? String(s ?? 'Other')
export const isSocialSource = (s?: string | null) => ['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube'].includes(String(s ?? '').toLowerCase())
