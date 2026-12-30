// Lets The Holy Trinity (Ask AI and The Holy Ghost) record a payment made to a landlord, with its proof, and choose whether
// the property's linked partners can see it. It is the same record as Human Intelligence Hub → Property Management →
// Landlord Payments → Add Payment to Landlord, so the landlord reports and the partner view update with no extra step.
// It only records what the person says they paid. It does not move money. Admins and co-founders only.
import { serviceClient as db } from '@/lib/admin-auth'

type Who = { businessId: string; name: string; email: string; isAdmin: boolean }
const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pm-files/`
const yes = (v: unknown) => /^(y|yes|true|on|1)/.test(String(v ?? '').trim().toLowerCase())
const CATS = ['Rent Share', 'Utility Bill', 'Maintenance Reimbursement', 'Other']

export async function recordLandlordPayment(c: Who, input: { property: unknown; amount: unknown; paid_date?: unknown; due_date?: unknown; category?: unknown; notes?: unknown; partners?: unknown; receipt_url?: unknown; agentKey: string; via: string }): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  if (!c.isAdmin) return { ok: false, error: 'Only an admin can record a payment to a landlord.' }
  const pName = String(input.property || '').replace(/[%_(),]/g, ' ').trim().slice(0, 100)
  const amount = Math.round(Number(String(input.amount).replace(/[^0-9.]/g, '')) * 100) / 100
  if (!pName) return { ok: false, error: 'Say which property the payment is for.' }
  if (!(amount > 0) || amount > 100000000) return { ok: false, error: 'Give the amount paid as a number above zero.' }
  const { data: props } = await db.from('pm_properties').select('id,name,owner_id,currency').eq('user_id', c.businessId).is('ended_at', null).ilike('name', `%${pName}%`).limit(5)
  if (!props?.length) return { ok: false, error: `I could not find a property called "${pName}".` }
  const prop = props.find(p => String(p.name).toLowerCase() === pName.toLowerCase()) ?? (props.length === 1 ? props[0] : null)
  if (!prop) return { ok: false, error: `More than one property matches "${pName}": ${props.map(p => p.name).join('; ')}. Which one?` }
  if (!prop.owner_id) return { ok: false, error: `${prop.name} has no landlord linked. Add the landlord to the property first (Property Management, Properties).` }
  const date = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null
  const paid = date(input.paid_date)
  const category = CATS.find(x => x.toLowerCase() === String(input.category || '').toLowerCase()) ?? 'Rent Share'
  const receipt = String(input.receipt_url || '').startsWith(BASE) ? String(input.receipt_url).slice(0, 400) : null
  const partners = yes(input.partners)
  if (paid) {
    const { data: dup } = await db.from('pm_landlord_payments').select('id').eq('user_id', c.businessId).eq('property_id', prop.id).eq('amount', amount).eq('paid_date', paid).limit(1)
    if (dup?.length) {
      // Already recorded: do not add it twice. If a new receipt or a partner choice was given, update that record instead.
      const patch: Record<string, unknown> = {}
      if (receipt) patch.receipt_url = receipt
      if (input.partners !== undefined && String(input.partners).trim() !== '') patch.show_partner = partners
      if (!Object.keys(patch).length) return { ok: false, error: `A payment of ${amount} on ${paid} is already recorded for ${prop.name}, so I did not add it twice.` }
      const { error: ue } = await db.from('pm_landlord_payments').update(patch).eq('id', dup[0].id).eq('user_id', c.businessId)
      if (ue) return { ok: false, error: ue.message }
      await db.from('ai_activity_log').insert({ user_id: c.businessId, agent_key: input.agentKey, action: `Updated the ${amount} payment to the landlord of ${prop.name}`.slice(0, 300), reason: `Asked for ${input.via} by ${c.name || c.email}.${receipt ? ' New receipt attached.' : ''}${'show_partner' in patch ? (partners ? ' Shown to partners.' : ' Hidden from partners.') : ''}`.slice(0, 500), authorised_by: `${c.name || c.email} asked` })
      return { ok: true, summary: `the existing ${amount} payment for ${prop.name} (paid ${paid}) was updated${receipt ? ' with the new receipt' : ''}${'show_partner' in patch ? (partners ? '; partners can see it' : '; hidden from partners') : ''}` }
    }
  }
  const { error } = await db.from('pm_landlord_payments').insert({ user_id: c.businessId, landlord_id: prop.owner_id, property_id: prop.id, category, amount, due_date: date(input.due_date), paid_date: paid, notes: String(input.notes || '').slice(0, 500) || null, receipt_url: receipt, show_partner: partners })
  if (error) return { ok: false, error: error.message }
  await db.from('ai_activity_log').insert({ user_id: c.businessId, agent_key: input.agentKey, action: `Recorded a ${prop.currency || ''}${amount} ${category.toLowerCase()} payment to the landlord of ${prop.name}`.slice(0, 300), reason: `Asked for ${input.via} by ${c.name || c.email}. ${paid ? 'Paid ' + paid : 'Not marked paid'}; ${partners ? 'shown to partners' : 'not shown to partners'}${receipt ? '; proof attached' : ''}.`.slice(0, 500), authorised_by: `${c.name || c.email} asked` })
  return { ok: true, summary: `${amount} ${category} to the landlord of ${prop.name}${paid ? `, paid ${paid}` : ' (not marked paid)'}; ${partners ? 'partners can see it' : 'not shown to partners'}${receipt ? '; proof attached' : ''}` }
}
