// Host outreach: public Airbnb hosts staff want to offer management to. Server-only.
// Staff add a host (listing link plus a few notes copied from the public listing); the AI points out what looks weak and drafts a
// short, polite first message. Nothing is sent from here: staff send it themselves (Airbnb message, email, Instagram or WhatsApp),
// then move the host along. A host who replies becomes a CRM landlord lead, so the call list, follow-ups and scoring pick them up.
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaude } from './claude'
import { companyName } from './ai-proposal-utils'
import { addCrmLead } from './crm-lead'

export const HOST_STATUS = ['new', 'drafted', 'contacted', 'replied', 'converted', 'dropped'] as const

export async function draftHostMessage(biz: string, id: string): Promise<{ ok: true; weakness: string; draft: string } | { ok: false; error: string }> {
  const { data: h } = await db.from('host_prospects').select('*').eq('id', id).eq('business_id', biz).maybeSingle()
  if (!h) return { ok: false, error: 'Host not found' }
  const sign = await companyName(biz)
  const facts = [`Host first name: ${String(h.host_name).split(/\s+/)[0]}`, h.area && `Area: ${h.area}`, h.listing_url && `Listing: ${h.listing_url}`, h.listing_notes && `Notes copied from the public listing: ${String(h.listing_notes).slice(0, 1500)}`, `Where it will be sent: ${h.route}`].filter(Boolean).join('\n')
  const system = `You help ${sign}, a property management company, write a first message to an Airbnb host who might want help running their listing. Use only the facts below; never invent numbers, reviews, income, results or fees. Reply in exactly this format:\nWEAK: one to three short bullet points on what could be improved on the listing, taken only from the notes (if the notes say little, say what to check, such as photos, title, price and reviews).\nMESSAGE: a warm, plain message of 60 to 90 words from ${sign}: say we manage short-stay properties in Jamaica, mention one specific thing you noticed, offer a short call, and end with "If this is not for you, just say and we will not message again." No fee, income or occupancy promises. Do not mention that you are an AI.`
  const { text, error } = await callClaude(system, facts, 500)
  if (error || !text) return { ok: false, error: error || 'No text came back' }
  const m = /WEAK:\s*([\s\S]*?)\n\s*MESSAGE:\s*([\s\S]*)$/i.exec(text.trim())
  const weakness = (m?.[1] ?? '').trim(), draft = (m?.[2] ?? text).trim()
  await db.from('host_prospects').update({ weakness, draft, status: h.status === 'new' ? 'drafted' : h.status, updated_at: new Date().toISOString() }).eq('id', id).eq('business_id', biz)
  return { ok: true, weakness, draft }
}

export async function convertHost(biz: string, id: string, extra: { email?: string; phone?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: h } = await db.from('host_prospects').select('*').eq('id', id).eq('business_id', biz).maybeSingle()
  if (!h) return { ok: false, error: 'Host not found' }
  const email = (extra.email || (/@/.test(h.contact ?? '') ? h.contact : '') || '').trim() || null
  const phone = (extra.phone || (!/@/.test(h.contact ?? '') && /\d{6,}/.test(h.contact ?? '') ? h.contact : '') || '').trim() || null
  const contactId = await addCrmLead({ businessId: biz, name: h.host_name, email, phone, source: 'Host outreach', module: 'str', type: 'Landlord', leadSource: 'Airbnb', dealName: `${h.host_name} — ${h.area || 'Airbnb host'}`.slice(0, 200), notes: [h.listing_url && `Listing: ${h.listing_url}`, h.listing_notes, h.weakness && `Noticed: ${h.weakness}`].filter(Boolean).join('\n') || 'Replied to host outreach' })
  await db.from('host_prospects').update({ status: 'converted', crm_contact_id: contactId, updated_at: new Date().toISOString() }).eq('id', id).eq('business_id', biz)
  return { ok: true }
}

// For Ask AI and The Holy Ghost.
export async function hostSummary(biz: string): Promise<string> {
  const { data } = await db.from('host_prospects').select('host_name,area,status,created_at').eq('business_id', biz).order('created_at', { ascending: false }).limit(200)
  if (!data?.length) return ''
  const n: Record<string, number> = {}; data.forEach((h: any) => { n[h.status] = (n[h.status] || 0) + 1 })
  return `## Host outreach (Landlord Leads → Host outreach: Airbnb hosts we may offer management to; staff send the messages themselves)\n${data.length} hosts: ${Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', ')}.\n` + data.filter((h: any) => h.status === 'replied').slice(0, 6).map((h: any) => `- Replied, needs a call: ${h.host_name}${h.area ? `, ${h.area}` : ''}`).join('\n')
}
