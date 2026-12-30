// Ivy phone line: the owner rings the company number, Retell calls /api/ivy-line, and the call runs the same Ivy as the voice button.
// Safety: Retell signature, the caller's number must be on the list, a spoken PIN is required, 5 wrong PINs lock the line for an hour.
import crypto from 'crypto'
import { serviceClient as db } from '@/lib/admin-auth'
import type { Caller } from '@/lib/mailbox'

const last9 = (p: string) => String(p || '').replace(/\D/g, '').slice(-9)
const hash = (biz: string, pin: string) => crypto.createHash('sha256').update(`${biz}:${pin}:ivy`).digest('hex')

export async function setIvyLine(biz: string, o: { phone?: string; pin?: string; off?: boolean }): Promise<{ ok: boolean; summary?: string; error?: string }> {
  const { data: s } = await db.from('ai_receptionist_settings').select('business_id,ivy_phones').eq('business_id', biz).maybeSingle()
  if (!s) return { ok: false, error: 'Set up the AI Assistant first (Settings → AI Assistant).' }
  const patch: Record<string, unknown> = {}
  if (o.off) { patch.ivy_phones = null; patch.ivy_pin_hash = null }
  else {
    if (o.phone) {
      if (last9(o.phone).length < 9) return { ok: false, error: 'That phone number looks too short.' }
      const cur = String(s.ivy_phones || '').split(',').map(x => x.trim()).filter(Boolean)
      if (!cur.some(x => last9(x) === last9(o.phone!))) cur.push(o.phone.trim())
      patch.ivy_phones = cur.join(',')
    }
    if (o.pin) {
      if (!/^\d{4,8}$/.test(o.pin)) return { ok: false, error: 'The PIN must be 4 to 8 digits.' }
      patch.ivy_pin_hash = hash(biz, o.pin)
    }
  }
  if (!Object.keys(patch).length) return { ok: false, error: 'Give a phone number and/or a PIN.' }
  patch.ivy_fail = {}
  const { error } = await db.from('ai_receptionist_settings').update(patch).eq('business_id', biz)
  if (error) return { ok: false, error: error.message }
  return { ok: true, summary: o.off ? 'Ivy phone line switched off' : 'Ivy phone line updated' }
}

export async function ivyLineCaller(from: string, pin: string): Promise<{ caller?: Caller; error?: string }> {
  const n = last9(from)
  if (n.length < 9) return { error: 'I could not see your number.' }
  const { data: rows } = await db.from('ai_receptionist_settings').select('business_id,ivy_phones,ivy_pin_hash,ivy_fail').not('ivy_phones', 'is', null)
  const s = (rows || []).find(r => String(r.ivy_phones).split(',').some(x => last9(x) === n))
  if (!s || !s.ivy_pin_hash) return { error: 'not_owner' }
  const f: any = s.ivy_fail || {}
  const fresh = f.since && Date.now() - new Date(f.since).getTime() < 3600_000
  if (fresh && (f.count || 0) >= 5) return { error: 'The line is locked for an hour after too many wrong PINs.' }
  if (hash(s.business_id, String(pin || '').replace(/\D/g, '')) !== s.ivy_pin_hash) {
    await db.from('ai_receptionist_settings').update({ ivy_fail: { count: fresh ? (f.count || 0) + 1 : 1, since: fresh ? f.since : new Date().toISOString() } }).eq('business_id', s.business_id)
    return { error: 'That PIN is not right.' }
  }
  if (f.count) await db.from('ai_receptionist_settings').update({ ivy_fail: {} }).eq('business_id', s.business_id)
  const { data: u } = await db.auth.admin.getUserById(s.business_id)
  const email = u?.user?.email || ''
  if (!email) return { error: 'I could not find the owner account.' }
  return { caller: { uid: s.business_id, email, businessId: s.business_id, isAdmin: true, role: 'Owner', name: String(u?.user?.user_metadata?.full_name || 'Jordan') } }
}
