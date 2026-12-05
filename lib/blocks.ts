// Block Availability (Real Estate Intelligence): whole apartment blocks NOVOURQ could take under a master lease, by country.
// Server-only. Nothing here knows live unit availability: a person records what the owner or agent says. The Block Finder searches
// the public web and adds finds as Unverified drafts with the link they came from; a person checks the source before acting.
// A block is one record: Create lead puts one contact and one deal in the CRM (once) and links them back here.
import { serviceClient as db } from '@/lib/admin-auth'
import { callClaudeWithSearch } from '@/lib/claude'
import { addCrmLead } from '@/lib/crm-lead'
import type { Caller } from '@/lib/mailbox'

export const BLOCK_COUNTRIES = ['Jamaica', 'United Kingdom', 'United States']
export const BLOCK_STATUS = ['Draft', 'Available', 'In talks', 'Paused until Jan', 'Passed', 'Signed']
export const UNIT_STATUS = ['Free', 'Reserved', 'Occupied']
const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$' }
const cur = (c: string) => (c === 'Jamaica' ? 'JMD' : c === 'United States' ? 'USD' : 'GBP')

export async function listBlocks(biz: string) {
  const [{ data: blocks }, { data: units }] = await Promise.all([
    db.from('block_listings').select('*').eq('business_id', biz).order('updated_at', { ascending: false }).limit(500),
    db.from('block_units').select('id,block_id,label,beds,status,rent').eq('business_id', biz).limit(5000),
  ])
  return { blocks: blocks ?? [], units: units ?? [] }
}

export async function blocksSummary(biz: string): Promise<string> {
  const { blocks, units } = await listBlocks(biz)
  if (!blocks.length) return ''
  const by: Record<string, number> = {}
  for (const b of blocks as any[]) by[`${b.country}: ${b.status}`] = (by[`${b.country}: ${b.status}`] ?? 0) + 1
  return '## Block Availability (Real Estate Intelligence, Block Availability; whole blocks for a master lease, unit status recorded by staff, never live)\n' +
    Object.entries(by).map(([k, n]) => `- ${k}: ${n}`).join('\n') + '\n' +
    (blocks as any[]).slice(0, 25).map(b => {
      const u = (units as any[]).filter(x => x.block_id === b.id)
      return `- ${b.name} (${b.country}${b.region ? ', ' + b.region : ''}): ${b.units ?? '?'} units${u.length ? `, ${u.filter(x => x.status === 'Free').length} free of ${u.length} recorded` : ''}, ${b.status}${b.rent_asked ? `, rent asked ${SYM[b.currency] ?? ''}${Number(b.rent_asked).toLocaleString('en-GB')}` : ''}${b.verification_note ? '' : ''}`
    }).join('\n')
}

type Save = { id?: string; name?: string; country?: string; region?: string; area?: string; address?: string; units?: number; rent_asked?: number; term_years?: number; bed_mix?: string; furnished?: boolean; owner_name?: string; owner_contact?: string; status?: string; next_step?: string; notes?: string; source_url?: string; source_name?: string }
const FIELDS = ['name', 'country', 'region', 'area', 'address', 'units', 'rent_asked', 'term_years', 'bed_mix', 'furnished', 'owner_name', 'owner_contact', 'status', 'next_step', 'notes', 'source_url', 'source_name'] as const

export async function saveBlock(c: Caller, i: Save): Promise<{ ok: true; id: string; summary: string } | { ok: false; error: string }> {
  const row: Record<string, any> = {}
  for (const f of FIELDS) { const v = (i as any)[f]; if (v !== undefined) row[f] = v === '' ? null : v }
  if (row.country && !BLOCK_COUNTRIES.includes(row.country)) return { ok: false, error: `Country must be one of ${BLOCK_COUNTRIES.join(', ')}.` }
  if (row.status && !BLOCK_STATUS.includes(row.status)) return { ok: false, error: `Status must be one of ${BLOCK_STATUS.join(', ')}.` }
  for (const f of ['units', 'rent_asked', 'term_years']) if (row[f] != null && !Number.isFinite(Number(row[f]))) return { ok: false, error: `${f} must be a number.` }
  if (i.id) {
    if (row.status === 'Signed') row.signed_at = new Date().toISOString()
    const { error } = await db.from('block_listings').update({ ...row, updated_at: new Date().toISOString() }).eq('id', i.id).eq('business_id', c.businessId)
    return error ? { ok: false, error: error.message } : { ok: true, id: i.id, summary: `Block updated` }
  }
  if (!row.name) return { ok: false, error: 'Give the block a name.' }
  row.country = row.country || 'Jamaica'; row.currency = cur(row.country); row.status = row.status || 'Available'
  row.dedupe_key = `${String(row.name).toLowerCase().replace(/[^a-z0-9]/g, '')}|${String(row.address || row.area || '').toLowerCase().replace(/[^a-z0-9]/g, '')}`
  const { data: dup } = await db.from('block_listings').select('id').eq('business_id', c.businessId).eq('dedupe_key', row.dedupe_key).limit(1)
  if (dup?.length) return { ok: false, error: 'That block is already in the list.' }
  const { data, error } = await db.from('block_listings').insert({ business_id: c.businessId, created_by: c.name || c.email, ...row }).select('id').single()
  return error || !data ? { ok: false, error: error?.message || 'Could not save' } : { ok: true, id: data.id, summary: `${row.name} added to Block Availability` }
}

export async function saveUnit(c: Caller, i: { id?: string; block_id: string; label?: string; beds?: number; status?: string; rent?: number }) {
  const { data: b } = await db.from('block_listings').select('id').eq('id', i.block_id).eq('business_id', c.businessId).maybeSingle()
  if (!b) return { ok: false as const, error: 'Block not found.' }
  if (i.status && !UNIT_STATUS.includes(i.status)) return { ok: false as const, error: `Unit status must be one of ${UNIT_STATUS.join(', ')}.` }
  const row = { label: i.label ?? null, beds: i.beds ?? null, status: i.status || 'Free', rent: i.rent ?? null, updated_at: new Date().toISOString() }
  const q = i.id ? db.from('block_units').update(row).eq('id', i.id).eq('business_id', c.businessId) : db.from('block_units').insert({ business_id: c.businessId, block_id: i.block_id, ...row })
  const { error } = await q
  return error ? { ok: false as const, error: error.message } : { ok: true as const }
}

// One contact and one deal for the owner of a block, made once; running it again returns the same link.
export async function createBlockLead(c: Caller, id: string): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const { data: b } = await db.from('block_listings').select('*').eq('id', id).eq('business_id', c.businessId).maybeSingle()
  if (!b) return { ok: false, error: 'Block not found.' }
  if (b.crm_contact_id) return { ok: true, summary: `${b.name} already has a CRM lead` }
  const email = /@/.test(String(b.owner_contact || '')) ? String(b.owner_contact) : null
  const phone = !email ? String(b.owner_contact || '') || null : null
  const cid = await addCrmLead({ businessId: c.businessId, name: b.owner_name || `Owner of ${b.name}`, email, phone, source: 'Block Availability', module: 'estate', type: 'Landlord', notes: `Block: ${b.name}, ${[b.address, b.region, b.country].filter(Boolean).join(', ')}. ${b.units ?? '?'} units. ${b.notes || ''}`, dealName: `Master lease: ${b.name}` })
  if (!cid) return { ok: false, error: 'Could not create the CRM lead.' }
  await db.from('block_listings').update({ crm_contact_id: cid, status: b.status === 'Draft' ? 'Available' : b.status, updated_at: new Date().toISOString() }).eq('id', id)
  return { ok: true, summary: `${b.name}: lead created in CRM` }
}

// Block Finder: searches the public web, adds what it finds as Unverified with the page it came from. Needs the AI key on the server.
export async function runBlockFinder(c: Caller, country: string, focus?: string): Promise<{ ok: true; added: number; found: number } | { ok: false; error: string }> {
  if (!BLOCK_COUNTRIES.includes(country)) return { ok: false, error: 'Choose Jamaica, United Kingdom or United States.' }
  const { data: run } = await db.from('block_runs').insert({ business_id: c.businessId, country, scope: focus || null, status: 'running', started_by: c.name || c.email }).select('id').single()
  const sys = `You research apartment blocks that a short-stay operator could lease as a whole under a master lease. Search the web for real, named blocks in ${country}${focus ? ` (${focus})` : ''}: multi-unit apartment buildings or complexes whose owner or agent is advertising the whole block or several units for let or sale. Reply with ONLY a JSON array (max 8) of objects with keys name, region, area, address, units (number or null), rent_asked (number or null), bed_mix, owner_name, source_url (the exact page), notes. Never invent a block, a figure or a link; leave unknown fields null. If you find nothing real, reply [].`
  const r = await callClaudeWithSearch(sys, `Find blocks in ${country}.`, 2500)
  const finish = async (status: string, found: number, added: number, error?: string) => { if (run) await db.from('block_runs').update({ status, found, added, error: error || null, finished_at: new Date().toISOString(), summary: `${added} added of ${found} found` }).eq('id', run.id) }
  if (r.error || !r.text) { await finish('failed', 0, 0, r.error); return { ok: false, error: r.error || 'No answer' } }
  let list: any[] = []
  try { const m = r.text.match(/\[[\s\S]*\]/); list = m ? JSON.parse(m[0]) : [] } catch { await finish('failed', 0, 0, 'Could not read the result'); return { ok: false, error: 'The search result could not be read. Try again.' } }
  let added = 0
  for (const b of list.slice(0, 8)) {
    if (!b?.name || !b?.source_url) continue
    const s = await saveBlock(c, { name: String(b.name).slice(0, 160), country, region: b.region, area: b.area, address: b.address, units: Number.isFinite(Number(b.units)) ? Number(b.units) : undefined, rent_asked: Number.isFinite(Number(b.rent_asked)) ? Number(b.rent_asked) : undefined, bed_mix: b.bed_mix, owner_name: b.owner_name, source_url: String(b.source_url), source_name: 'Web search', notes: b.notes, status: 'Draft' })
    if (s.ok) { added++; await db.from('block_listings').update({ found_by_ai: true }).eq('id', s.id) }
  }
  await finish('done', list.length, added)
  return { ok: true, added, found: list.length }
}

// A find waiting for review: add it to the list, discard it, or merge it into the block already on the list (same source link).
export async function draftAction(c: Caller, id: string, action: 'add' | 'discard' | 'merge'): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  const { data: d } = await db.from('block_listings').select('id,name,source_url,status').eq('id', id).eq('business_id', c.businessId).maybeSingle()
  if (!d) return { ok: false, error: 'Draft not found.' }
  if (action === 'add') { await db.from('block_listings').update({ status: 'Available', last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id); return { ok: true, summary: `${d.name} added to the list` } }
  if (action === 'merge' && d.source_url) await db.from('block_listings').update({ last_checked_at: new Date().toISOString() }).eq('business_id', c.businessId).eq('source_url', d.source_url).neq('id', id)
  await db.from('block_listings').delete().eq('id', id)
  return { ok: true, summary: action === 'merge' ? `${d.name} merged into the block already listed` : `${d.name} discarded` }
}

// Pasted list: one block per line, "name, parish, units, rent, owner". Skips blocks already on the list.
export async function importBlocks(c: Caller, country: string, text: string): Promise<{ ok: true; added: number; skipped: number } | { ok: false; error: string }> {
  let added = 0, skipped = 0
  for (const line of String(text || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 200)) {
    const [name, region, units, rent, owner] = line.split(',').map(x => x.trim())
    const r = await saveBlock(c, { name, country, region, units: units ? Number(units) : undefined, rent_asked: rent ? Number(rent) : undefined, owner_name: owner })
    if (r.ok) added++; else skipped++
  }
  return { ok: true, added, skipped }
}
