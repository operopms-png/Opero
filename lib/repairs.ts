// Shared helpers for the Repairs flow (migrations/add-repairs-flow.sql): a tenant reports a repair on WhatsApp,
// Novourq Cloud AI asks follow-up questions and opens a ticket with a job number, gas/fire/flooding/electrical
// danger alerts a person at once, contractors quote, staff pick one, the landlord approves it, then a person
// instructs the contractor, the work is completed and the invoice is paid. Server-only.
import { serviceClient as db } from '@/lib/admin-auth'

export const MAINT_TABLE: Record<'pm' | 'estate', string> = { pm: 'pm_maintenance', estate: 'estate_maintenance' }
export type RepairKind = 'pm' | 'estate'

export const REPAIR_CATEGORIES = ['Gas', 'Fire', 'Flooding', 'Electrical danger', 'Plumbing', 'Heating', 'Appliance', 'Structural', 'Pest', 'Locks & security', 'Other'] as const

// These four always alert a person immediately and are always treated as urgent.
export const DANGER_CATEGORIES = new Set(['Gas', 'Fire', 'Flooding', 'Electrical danger'])

export const SAFETY_TEXT: Record<string, string> = {
  Gas: 'If you can smell gas, leave the property, do not use any switches or naked flames, and call the National Gas Emergency Service on 0800 111 999.',
  Fire: 'If there is a fire or you are at risk, leave the property now and call 999.',
  Flooding: 'If water is near any electrics or sockets, turn off the power at the mains only if it is safe to reach, and avoid the affected area.',
  'Electrical danger': 'Do not touch the switch, socket or appliance involved. Turn off the power at the mains only if it is safe to reach.',
}

const last9 = (p: string) => String(p || '').replace(/[^\d]/g, '').slice(-9)

export type TenantMatch = { kind: RepairKind; tenantId: string; propertyId: string; unitId: string | null; name: string; propertyName: string }

// Who is this WhatsApp number? Only a known PM or Estate Agency tenant is auto-ticketed; anyone else falls
// through to the normal AI receptionist reply.
export async function findTenantByPhone(businessId: string, phone: string): Promise<TenantMatch | null> {
  const tail = last9(phone)
  if (tail.length < 7) return null
  const like = `%${tail.slice(-7)}`
  const [pm, es] = await Promise.all([
    db.from('pm_tenants').select('id,name,property_id,unit_id,phone').eq('user_id', businessId).ilike('phone', like).limit(5),
    db.from('estate_tenants').select('id,name,property_id,phone').eq('user_id', businessId).ilike('phone', like).limit(5),
  ])
  const pmHit = (pm.data ?? []).find((t: any) => last9(t.phone) === tail)
  if (pmHit) {
    const { data: p } = await db.from('pm_properties').select('name').eq('id', pmHit.property_id).maybeSingle()
    return { kind: 'pm', tenantId: pmHit.id, propertyId: pmHit.property_id, unitId: pmHit.unit_id ?? null, name: pmHit.name, propertyName: p?.name ?? 'your property' }
  }
  const esHit = (es.data ?? []).find((t: any) => last9(t.phone) === tail)
  if (esHit) {
    const { data: p } = await db.from('estate_properties').select('name').eq('id', esHit.property_id).maybeSingle()
    return { kind: 'estate', tenantId: esHit.id, propertyId: esHit.property_id, unitId: null, name: esHit.name, propertyName: p?.name ?? 'your property' }
  }
  return null
}

export async function nextJobNo(): Promise<string> {
  const { data } = await db.rpc('next_job_no')
  return (data as string) || `RPR-${Date.now()}`
}

// A ticket already open for this tenant, reported from WhatsApp in the last 2 hours — so a flurry of follow-up
// WhatsApp messages about the same problem does not open a second ticket.
export async function findRecentWhatsAppTicket(kind: RepairKind, tenantId: string): Promise<{ id: string; job_no: string | null } | null> {
  const since = new Date(Date.now() - 2 * 3600e3).toISOString()
  const { data } = await db.from(MAINT_TABLE[kind]).select('id,job_no').eq('tenant_id', tenantId).eq('source', 'whatsapp').gte('created_at', since).neq('status', 'resolved').order('created_at', { ascending: false }).limit(1)
  return data?.[0] ?? null
}

export async function createRepairTicket(input: {
  businessId: string; kind: RepairKind; tenantId: string; propertyId: string; unitId: string | null
  title: string; description: string; category: string; danger: boolean; priority: 'low' | 'medium' | 'high' | 'urgent'; photos: string[]
}): Promise<{ id: string; job_no: string }> {
  const job_no = await nextJobNo()
  const row: any = {
    user_id: input.businessId, property_id: input.propertyId, title: input.title.slice(0, 120), description: input.description.slice(0, 2000),
    priority: input.priority, status: 'open', job_no, category: input.category, source: 'whatsapp', danger: input.danger, photos: input.photos,
    tenant_id: input.tenantId,
  }
  if (input.kind === 'pm') row.unit_id = input.unitId
  const { data, error } = await db.from(MAINT_TABLE[input.kind]).insert(row).select('id,job_no').single()
  if (error) throw error
  return { id: data.id, job_no: data.job_no }
}
