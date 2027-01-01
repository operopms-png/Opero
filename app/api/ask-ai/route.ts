import { NextRequest, NextResponse } from 'next/server'
import { serviceClient } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { portalContext, systemPrompt, askClaude, type ChatMsg } from '@/lib/ask-ai'
import { isStaffCaller, cloudSystem, cloudReply } from '@/lib/ai-brand-server'

// Ask AI — chats are saved per person.
//   GET  ?kind=general|deal&ref=   -> my chats (titles)
//   GET  ?id=                      -> one of my chats with messages
//   POST {action:'send', id?, kind, ref?, message, use_portal, use_web, deal?}
//   POST {action:'delete', id}

export const maxDuration = 60
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const sp = req.nextUrl.searchParams
  const id = sp.get('id')
  if (id) {
    const { data } = await serviceClient.from('ai_chats').select('*').eq('id', id).eq('business_id', c.businessId).eq('user_email', c.email).maybeSingle()
    if (!data) return bad('Chat not found', 404)
    return NextResponse.json({ chat: data })
  }
  let q = serviceClient.from('ai_chats').select('id,title,kind,ref,updated_at').eq('business_id', c.businessId).eq('user_email', c.email).eq('kind', sp.get('kind') || 'general')
  if (sp.get('ref')) q = q.eq('ref', sp.get('ref')!)
  const { data } = await q.order('updated_at', { ascending: false }).limit(60)
  return NextResponse.json({ chats: data ?? [], isAdmin: c.isAdmin })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return bad('Not signed in', 401)
  const b = await req.json().catch(() => ({}))

  if (b.action === 'delete') {
    await serviceClient.from('ai_chats').delete().eq('id', b.id).eq('business_id', c.businessId).eq('user_email', c.email)
    return NextResponse.json({ ok: true })
  }

  if (b.action === 'send') {
    // Web searches can take 30s+. Send a space every few seconds so the
    // connection isn't dropped for inactivity; the JSON follows at the end
    // (leading whitespace is fine for JSON parsing).
    const enc = new TextEncoder()
    const stream = new ReadableStream({
      async start(ctl) {
        const tick = setInterval(() => { try { ctl.enqueue(enc.encode(' ')) } catch {} }, 4000)
        let out: any
        try { out = await send(c, b) } catch (e: any) { out = { error: e?.message || 'Something went wrong' } }
        clearInterval(tick)
        ctl.enqueue(enc.encode(JSON.stringify(out)))
        ctl.close()
      },
    })
    return new Response(stream, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } })
  }

  return bad('Unknown action')
}

async function send(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, b: any): Promise<any> {
    const message = String(b.message || '').trim().slice(0, 8000)
    if (!message) return { error: 'Type a question first' }
    const kind = b.kind === 'deal' ? 'deal' : 'general'
    let chat: any = null
    if (b.id) {
      const { data } = await serviceClient.from('ai_chats').select('*').eq('id', b.id).eq('business_id', c.businessId).eq('user_email', c.email).maybeSingle()
      chat = data
    }
    const history: ChatMsg[] = Array.isArray(chat?.messages) ? chat.messages : []
    const web = !!b.use_web
    const photos = (Array.isArray(b.images) ? b.images : []).map((u: any) => String(u)).filter((u: string) => u.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pm-files/ask-ai/`) && u.length < 400).slice(0, 12)
    const content = photos.length ? `${message}\n\n[[PHOTOS ${photos.join(' ')}]]` : message
    const messages: ChatMsg[] = [...history, { role: 'user', content, at: new Date().toISOString() }]
    const portal = b.use_portal === false ? null : await portalContext(c).catch(() => null)
    const staff = await isStaffCaller(c)
    const sys = systemPrompt({ c, portal, web, deal: kind === 'deal' ? b.deal : undefined, company: (await (await import('@/lib/company-brand')).getCompanyBrand(c.businessId)).name })
    const r = await askClaude(staff ? sys : cloudSystem(sys), messages, web, c.businessId)
    if (!r.text) return { error: r.error || 'The AI couldn’t answer' }
    if (!staff) r.text = cloudReply(r.text)
    r.text = await queueMarketingFromReply(c, r.text)
    r.text = await queuePartnerFromReply(c, r.text)
    r.text = await queueNoticeFromReply(c, r.text)
    r.text = await queuePackFromReply(c, r.text)
    r.text = await addPackPhotosFromReply(c, r.text)
    r.text = await attachRepairFileFromReply(c, r.text)
    r.text = await addContractorFromReply(c, r.text)
    r.text = await addTaskFromReply(c, r.text)
    r.text = await whatsappAiFromReply(c, r.text)
    r.text = await ivyLineFromReply(c, r.text)
    r.text = await retellIvyFromReply(c, r.text)
    r.text = await recordLandlordPaymentFromReply(c, r.text)
    r.text = await queueWhatsAppFromReply(c, r.text)
    r.text = await roadFromReply(c, r.text)
    r.text = await creatorDealFromReply(c, r.text)
    r.text = await cyberFromReply(c, r.text)
    r.text = await purchaseRequestFromReply(c, r.text)
    r.text = await callDepartmentFromReply(c, r.text)
    r.text = await ownerMoneyFromReply(c, r.text)
    r.text = await ownerDayFromReply(c, r.text)
    r.text = await devMoneyFromReply(c, r.text)
    r.text = await newsCountryFromReply(c, r.text)
    r.text = await companySetupFromReply(c, r.text)
    r.text = await socialPostFromReply(c, r.text)
    r.text = await trinityPauseFromReply(c, r.text)
    r.text = await commanderFromReply(c, r.text)
    r.text = await appAccessFromReply(c, r.text)
    messages.push({ role: 'assistant', content: r.text, at: new Date().toISOString(), web })
    const title = chat?.title && chat.title !== 'New chat' ? chat.title : message.replace(/\s+/g, ' ').slice(0, 70)
    if (chat) {
      await serviceClient.from('ai_chats').update({ messages, title, updated_at: new Date().toISOString() }).eq('id', chat.id)
    } else {
      const { data, error } = await serviceClient.from('ai_chats').insert({ business_id: c.businessId, user_email: c.email, kind, ref: b.ref ? String(b.ref).slice(0, 80) : null, title, messages }).select('*').single()
      if (error) return { error: error.message }
      chat = data
    }
    return { chat: { ...chat, messages, title } }
}

// If the AI added the [[SEND_MARKETING …]] line, put the NOVOURQ marketing email in AI Approvals. A person approves it there;
// nothing is sent from the chat. The line is removed from what the user sees.
async function queueMarketingFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[SEND_MARKETING([^\]]*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[SEND_MARKETING[^\]]*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp(k + '=([^\\s\\]]+)')) || [])[1] || ''
  const aud = ['landlord', 'investor'].includes(arg('audience')) ? arg('audience') : 'all'
  const mode = ['picture', 'link'].includes(arg('mode')) ? arg('mode') : 'both'
  const words = arg('docs').split(',').map(w => w.trim().toLowerCase()).filter(w => w && w !== 'none')
  try {
    const { audience } = await import('@/lib/marketing-send')
    const { generateMessage } = await import('@/lib/marketing-message')
    const { queueAiAction } = await import('@/lib/ai-approvals')
    const people = await audience(c.businessId, aud)
    const { data: docs } = await serviceClient.from('service_docs').select('id,title').eq('business_id', c.businessId).eq('active', true)
    const picked = (docs ?? []).filter(d => words.some(w => String(d.title).toLowerCase().includes(w)))
    const g = generateMessage(aud, (await (await import('@/lib/company-brand')).getCompanyBrand(c.businessId)).name)
    const q = await queueAiAction({
      userId: c.businessId, agentKey: 'marketing', actionType: 'marketing_list',
      title: `Marketing email to ${people.length} opted-in ${people.length === 1 ? 'person' : 'people'}${aud !== 'all' ? ` (${aud})` : ''}`,
      draftBody: g.text, payload: { subject: g.subject, audience: aud, doc_ids: picked.map(d => d.id), mode },
      context: { summary: `Will email ${people.length} opted-in ${aud === 'all' ? 'contacts' : aud + ' contacts'}${picked.length ? ' with ' + picked.map(d => d.title).join(', ') : ''}, each with an unsubscribe link. Requested by ${c.name} in Ask AI.` },
    })
    if ('error' in q && q.error) return clean + `\n\n(I could not queue it: ${q.error})`
    return clean + `\n\nIt is waiting in Ivy → AI Command Centre → AI Approvals. Open it, check the wording and the ${people.length} people, then press Approve to send.`
  } catch (e: any) { return clean + `\n\n(I could not queue it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[UPDATE_PARTNER …]] line, save the new amount invested (admins only, old amount logged).
async function queuePartnerFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[UPDATE_PARTNER([^\]]*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[UPDATE_PARTNER[^\]]*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp(k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { proposePartnerInvestment } = await import('@/lib/ai-partner-investment')
    const r = await proposePartnerInvestment(c, { partner: arg('partner'), amount: arg('amount'), currency: arg('currency'), agentKey: 'ask_ai', via: 'in Ask AI' })
    if (!r.ok) return clean + `\n\n(I could not update it: ${r.error})`
    return clean + `\n\nSaved: ${r.summary}. Check it on the partner's card in Human Intelligence Hub → Partners & Investors → Partners.`
  } catch (e: any) { return clean + `\n\n(I could not queue it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[CREATE_PACK …]] line, queue the investor pack link for approval (nothing goes live until a person approves it, and it is never sent to the investor).
async function queuePackFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[CREATE_PACK([^\]]*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[CREATE_PACK[^\]]*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { proposeInvestorPack } = await import('@/lib/ai-investor-pack')
    const r = await proposeInvestorPack(c, { investor: arg('investor'), investors: arg('investors'), kind: arg('kind'), agentKey: 'ask_ai', via: 'in Ask AI' })
    if (!r.ok) return clean + `\n\n(I could not queue the pack: ${r.error})`
    if (r.already) return clean + `\n\n${r.summary}: Human Intelligence Hub → Clients and sales → Marketing → Pack Builder.`
    return clean + `\n\nQueued: ${r.summary}. It is waiting in Ivy → AI Approvals. When you approve it the link goes live in Pack Builder (Human Intelligence Hub → Clients and sales → Marketing → Pack Builder), where you copy the link or the WhatsApp message and send it yourself.`
  } catch (e: any) { return clean + `\n\n(I could not queue it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[ADD_PACK_PHOTOS …]] line, add the attached photos to the investor pack(s) straight away (photos only, easy to remove).
async function addPackPhotosFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[ADD_PACK_PHOTOS((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[ADD_PACK_PHOTOS(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { addPackPhotos } = await import('@/lib/ai-pack-photos')
    const r = await addPackPhotos(c, { investors: arg('investors'), section: arg('section'), urls: arg('urls') })
    if (!r.ok) return clean + `\n\n(I could not add the photos: ${r.error})`
    return clean + `\n\nAdded ${r.summary}. Check them in Human Intelligence Hub → Clients and sales → Marketing → Pack Builder, where you can remove any photo with the cross.`
  } catch (e: any) { return clean + `\n\n(I could not add the photos: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[RECORD_LANDLORD_PAYMENT …]] line, record the payment to the landlord (admins only), the same record as Landlord Payments in Property Management.
async function recordLandlordPaymentFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[RECORD_LANDLORD_PAYMENT((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[RECORD_LANDLORD_PAYMENT(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { recordLandlordPayment } = await import('@/lib/ai-landlord-payments')
    const r = await recordLandlordPayment(c, { property: arg('property'), amount: arg('amount'), paid_date: arg('paid'), due_date: arg('due'), category: arg('category'), notes: arg('note'), partners: arg('partners'), receipt_url: arg('receipt'), agentKey: 'ask_ai', via: 'in chat' })
    if (!r.ok) return clean + `\n\n(I could not record the payment: ${r.error})`
    return clean + `\n\nRecorded: ${r.summary}. Check it in Human Intelligence Hub → Property Management → Landlord Payments.`
  } catch (e: any) { return clean + `\n\n(I could not record the payment: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[ATTACH_REPAIR_FILE …]] line, attach the file(s) from the chat to that repair straight away (same as the Invoices box on the repair).
async function attachRepairFileFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[ATTACH_REPAIR_FILE((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[ATTACH_REPAIR_FILE(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { attachRepairFile } = await import('@/lib/ai-repair-files')
    const r = await attachRepairFile(c, { property: arg('property'), repair: arg('repair'), urls: arg('urls'), note: arg('note'), partners: arg('partners'), landlord: arg('landlord') })
    if (!r.ok) return clean + `\n\n(I could not attach the file: ${r.error})`
    return clean + `\n\nAttached ${r.summary}. Check or change who sees it in Human Intelligence Hub → Maintenance Board → open the repair → Invoices.`
  } catch (e: any) { return clean + `\n\n(I could not attach the file: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[ADD_TASK …]] line, add the task to Human Intelligence Hub → Tasks (any signed-in staff).
async function addTaskFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[ADD_TASK((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[ADD_TASK(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { addTask } = await import('@/lib/ai-tasks')
    const r = await addTask(c.businessId, { title: arg('title'), date: arg('date'), time: arg('time'), property: arg('property'), assignee: arg('assignee'), notes: arg('notes') })
    if (!r.ok) return clean + `\n\n(I could not add the task: ${r.error})`
    return clean + `\n\nDone: ${r.summary}. Check it in Human Intelligence Hub → Tasks.`
  } catch (e: any) { return clean + `\n\n(I could not add the task: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[ADD_CONTRACTOR …]] line, add the contractor to the Contractors list (admins only). Nothing is sent to them.
async function addContractorFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[ADD_CONTRACTOR((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[ADD_CONTRACTOR(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  if (!(c as any).isAdmin) return clean + '\n\n(Only an admin can add a contractor.)'
  try {
    const { addContractor } = await import('@/lib/ai-contractors')
    const r = await addContractor(c.businessId, { name: arg('name'), phone: arg('phone'), email: arg('email'), type: arg('type'), company: arg('company'), area: arg('area') })
    if (!r.ok) return clean + `\n\n(I could not add the contractor: ${r.error})`
    return clean + `\n\nDone: ${r.summary}. Check it in Human Intelligence Hub → Property Management → Operations → Contractors.`
  } catch (e: any) { return clean + `\n\n(I could not add the contractor: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[WHATSAPP_AI …]] line, switch the AI answering the linked WhatsApp number on or off (admins only).
async function whatsappAiFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[WHATSAPP_AI((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[WHATSAPP_AI(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  if (!c.isAdmin) return clean + '\n\n(Only an admin can change this.)'
  try {
    const { setWhatsAppAi } = await import('@/lib/whatsapp-mirror-ai')
    const st = arg('state').toLowerCase()
    const r = await setWhatsAppAi(c.businessId, { enabled: /^(on|yes|true)/.test(st) ? true : /^(off|no|false)/.test(st) ? false : undefined, when: arg('when') })
    if (!r.ok) return clean + `\n\n(I could not change it: ${r.error})`
    return clean + `\n\nDone: ${r.summary}. Change it in Human Intelligence Hub → Clients and sales → Inbox → WhatsApp.`
  } catch (e: any) { return clean + `\n\n(I could not change it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[IVY_LINE …]] line, set the owner's phone number and PIN for the Ivy phone line (admins only). The PIN is stored hashed.
async function ivyLineFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[IVY_LINE((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[IVY_LINE(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  if (!c.isAdmin) return clean + '\n\n(Only an admin can change this.)'
  try {
    const { setIvyLine } = await import('@/lib/ivy-line')
    const r = await setIvyLine(c.businessId, { phone: arg('phone'), pin: arg('pin'), off: /^(off|no)/i.test(arg('state')) })
    if (!r.ok) return clean + `\n\n(I could not change it: ${r.error})`
    return clean + `\n\nDone: ${r.summary}.`
  } catch (e: any) { return clean + `\n\n(I could not change it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[RETELL_IVY …]] line, turn the Retell phone agent into Ivy with the ivy_line function (admins only).
async function retellIvyFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[RETELL_IVY((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[RETELL_IVY(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const phone = (m[1].match(/phone=(?:"([^"]*)"|([^\s\]]+))/) || []).slice(1).find(Boolean) || ''
  if (!c.isAdmin) return clean + '\n\n(Only an admin can change this.)'
  try {
    const { setupRetellIvy } = await import('@/lib/retell-ivy')
    const r = await setupRetellIvy(phone, process.env.NEXT_PUBLIC_SITE_URL || 'https://app.thenovourq.com')
    return clean + (r.ok ? `\n\nDone: ${r.summary}.` : `\n\n(I could not do it: ${r.error})`)
  } catch (e: any) { return clean + `\n\n(I could not do it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[WHATSAPP_SEND …]] line, queue the WhatsApp message for approval (nothing is sent until a person approves it in AI Approvals).
async function queueWhatsAppFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[WHATSAPP_SEND((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[WHATSAPP_SEND(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { proposeWhatsApp } = await import('@/lib/ai-whatsapp')
    const r = await proposeWhatsApp(c, { to: arg('to'), text: arg('text'), agentKey: 'ask_ai', via: 'in Ask AI' })
    if (!r.ok) return clean + `\n\n(I could not queue the WhatsApp message: ${r.error})`
    return clean + `\n\nQueued: ${r.summary}. It is waiting in Ivy → AI Approvals, where you can edit the wording. It is only sent when you press Approve & send.`
  } catch (e: any) { return clean + `\n\n(I could not queue it: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[POST_NOTICE …]] line, queue the building notice for approval (nothing is posted or emailed until a person approves it).
async function queueNoticeFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[POST_NOTICE((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const clean = text.replace(/\s*\[\[POST_NOTICE(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { proposeBuildingNotice } = await import('@/lib/ai-building-notice')
    const r = await proposeBuildingNotice(c, { title: arg('title'), body: arg('body'), homes: arg('homes'), building: arg('building'), who: arg('who'), email: arg('email') || 'yes', agentKey: 'ask_ai', via: 'in Ask AI' })
    if (!r.ok) return clean + `\n\n(I could not queue the notice: ${r.error})`
    return clean + `\n\nQueued: ${r.summary}. It is waiting in Ivy → AI Approvals and goes out when you approve it.`
  } catch (e: any) { return clean + `\n\n(I could not queue it: ${e?.message || 'something went wrong'})` }
}

// If the AI added [[TELL_FATHER "…"]] or [[SON_RUN]], the Father takes the instruction (tasks and approval drafts only) or the Son runs the divisions (admins only).
async function commanderFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const f = text.match(/\[\[TELL_FATHER\s+"([^"]{1,2000})"\s*\]\]/i), s = /\[\[SON_RUN\s*\]\]/i.test(text)
  if (!f && !s) return text
  let out = text.replace(/\s*\[\[(TELL_FATHER|SON_RUN)[^\]]*\]\]\s*/gi, '\n').trim()
  const who = `${c.name || 'Staff'} (${c.email}) via Ask AI`
  const { fatherInstruct, sonRunDivisions } = await import('@/lib/trinity-agents')
  if (f) { const r = await fatherInstruct(c.businessId, f[1], who); out += 'error' in r ? `\n\n(The Father could not take that: ${r.error})` : `\n\nThe Father has it: ${r.tasks} task(s) and ${r.drafts} draft(s) waiting in Approvals.` }
  if (s) { if (!c.isAdmin) out += '\n\n(Only an account admin can run the divisions.)'; else { const r = await sonRunDivisions(c.businessId, who); out += r.ok ? '\n\nThe Son has started a run of the divisions.' : `\n\n(${r.error})` } }
  return out
}

// If the AI added [[APP_ACCESS email="…"]], look up which NOVOURQ app area that email opens (admins only, read only).
async function appAccessFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[APP_ACCESS\s+email="([^"]{3,200})"\s*\]\]/i)
  if (!m) return text
  const out = text.replace(/\s*\[\[APP_ACCESS[^\]]*\]\]\s*/gi, '\n').trim()
  if (!c.isAdmin) return out + '\n\n(Only an account admin can check app access.)'
  const aa = await import('@/lib/app-access')
  return out + '\n\n' + aa.appAccessText(await aa.checkAppAccess(c.businessId, m[1]))
}

// If the AI added the [[TRINITY_PAUSE on|off]] line, switch Pause All (admins only).
async function trinityPauseFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[TRINITY_PAUSE\s+(on|off)\s*\]\]/i)
  if (!m) return text
  const out = text.replace(/\s*\[\[TRINITY_PAUSE[^\]]*\]\]\s*/g, '\n').trim()
  if (!c.isAdmin) return out + '\n\n(Only an account admin can pause or resume Ivy.)'
  const { setPaused } = await import('@/lib/trinity')
  const on = m[1].toLowerCase() === 'on'
  const r = await setPaused(c.businessId, on, `${c.name || 'Admin'} (${c.email}) via Ask AI`)
  return out + (r.ok ? (on ? '\n\nPaused. Nothing runs on its own until you resume it.' : '\n\nResumed. Ivy is running again.') : `\n\n(${r.error})`)
}

// If the AI added the [[SOCIAL_POST …]] line, queue the post in AI Approvals. Nothing is published until a person approves it.
async function socialPostFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[SOCIAL_POST((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const out = text.replace(/\s*\[\[SOCIAL_POST(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { queueSocialPost } = await import('@/lib/ai-social-loop')
    const r = await queueSocialPost(c.businessId, { platform: arg('platform'), text: arg('text') })
    return out + (r.ok ? `\n\nQueued: ${r.summary}. It is waiting in Ivy → AI Approvals.` : `\n\n(I could not queue it: ${r.error})`)
  } catch (e: any) { return out + `\n\n(I could not queue it: ${e?.message || 'something went wrong'})` }
}

// If the AI added a [[CALL_DEPARTMENT …]] or [[REMOVE_CALL_DEPARTMENT …]] line, edit the company's call departments (AI Call Line → Departments). It only edits the list that tags calls.
async function callDepartmentFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  for (const tag of ['CALL_DEPARTMENT', 'REMOVE_CALL_DEPARTMENT']) {
    const m = out.match(new RegExp('\\[\\[' + tag + '((?:"[^"]*"|[^\\]"])*)\\]\\]'))
    if (!m) continue
    out = out.replace(new RegExp('\\s*\\[\\[' + tag + '(?:"[^"]*"|[^\\]"])*\\]\\]\\s*', 'g'), '\n').trim()
    const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
    try {
      const cd = await import('@/lib/call-departments')
      const r = tag === 'CALL_DEPARTMENT'
        ? await cd.saveDepartment(c, { name: arg('name'), new_name: arg('new_name'), extension: arg('extension'), phone: arg('number'), handles: arg('handles'), make_default: arg('default'), active: arg('active') })
        : await cd.removeDepartment(c, arg('name'))
      out += r.ok ? `\n\nDone: ${r.summary}. See it in Human Intelligence Hub → Inbox → AI Call Line → Departments. Set the same in your phone system and Retell, as I cannot change those.` : `\n\n(I could not change the departments: ${r.error})`
    } catch (e: any) { out += `\n\n(I could not change the departments: ${e?.message || 'something went wrong'})` }
  }
  return out
}

// If the AI added the [[REQUEST_PURCHASE …]] line, raise a Purchase in Finance → Approvals. It never buys anything; the owner approves it.
async function purchaseRequestFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[REQUEST_PURCHASE((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const out = text.replace(/\s*\[\[REQUEST_PURCHASE(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { requestPurchase } = await import('@/lib/purchase-request')
    const r = await requestPurchase(c, { title: arg('title'), amount: arg('amount'), currency: arg('currency'), link: arg('link'), why: arg('why') })
    return out + (r.ok ? `\n\nRaised: ${r.summary}. Approve it in Human Intelligence Hub → Finance → Approvals, then place the order yourself.` : `\n\n(I could not raise the request: ${r.error})`)
  } catch (e: any) { return out + `\n\n(I could not raise the request: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[CREATOR_DEAL …]] line, add the sponsorship deal in Creators (admins, or people given the Foundation Program). It only adds a deal; nothing is paid or sent.
async function creatorDealFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[CREATOR_DEAL((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const out = text.replace(/\s*\[\[CREATOR_DEAL(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const arg = (k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  try {
    const { addCreatorDeal } = await import('@/lib/creators-server')
    const r = await addCreatorDeal(c, { creator: arg('creator'), brand: arg('brand'), amount: Number(arg('amount')) || 0, status: arg('status') || undefined, due_date: arg('due') || undefined })
    return out + (r.ok ? `\n\nSaved: ${r.summary}. Check it in the left menu → NOVOURQ Internal → Foundation Program → Sponsorships.` : `\n\n(I could not add the deal: ${r.error})`)
  } catch (e: any) { return out + `\n\n(I could not add the deal: ${e?.message || 'something went wrong'})` }
}

// If the AI added a [[CYBER_EVENT …]] or [[CYBER_DECIDE …]] line, log it in the Cyber Center straight away. Platform owner only. It only records; nothing is blocked.
async function cyberFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  const arg = (m: RegExpMatchArray, k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  for (const tag of ['CYBER_EVENT', 'CYBER_DECIDE', 'CYBER_SCAN', 'CYBER_ITEM', 'CYBER_CLIENT', 'CYBER_ENG', 'CYBER_INVOICE', 'CYBER_INTEL', 'CYBER_PORTAL', 'CYBER_UNIT']) {
    const m = out.match(new RegExp('\\[\\[' + tag + '((?:"[^"]*"|[^\\]"])*)\\]\\]'))
    if (!m) continue
    out = out.replace(new RegExp('\\s*\\[\\[' + tag + '(?:"[^"]*"|[^\\]"])*\\]\\]\\s*', 'g'), '\n').trim()
    try {
      const { isPlatformOwnerEmail } = await import('@/lib/platform-owner')
      if (!isPlatformOwnerEmail(c.email) || c.uid !== c.businessId) { out += '\n\n(The Cyber Center is for the platform owner only.)'; continue }
      const cy = await import('@/lib/cyber')
      if (tag === 'CYBER_SCAN') {
        const { runSelfScan } = await import('@/lib/cyber-scan')
        const r: any = await runSelfScan(c.uid, { deps: true })
        out += r.error ? `\n\n(${r.error})` : `\n\nScan finished: ${r.newAlerts} new alert(s). ` + (r.results ?? []).map((x: any) => `${x.label} scores ${x.score}/100 with ${x.findings} finding(s)`).join('; ') + '. Details are in left menu → NOVOURQ Internal → Cyber Center, under Our own protection.'
      } else if (tag === 'CYBER_CLIENT' || tag === 'CYBER_ENG' || tag === 'CYBER_INVOICE' || tag === 'CYBER_INTEL') {
        const eg = await import('@/lib/cyber-engage')
        let r: any
        if (tag === 'CYBER_CLIENT') r = await eg.engagementAdd(c.uid, { client: arg(m, 'client'), scope: arg(m, 'scope'), kind: arg(m, 'kind'), fee: arg(m, 'fee'), billing: arg(m, 'billing'), signed_at: arg(m, 'signed_at'), expires_at: arg(m, 'expires_at') })
        else if (tag === 'CYBER_INVOICE') r = await eg.engagementInvoice(c.uid, 'Ivy', arg(m, 'engagement'))
        else if (tag === 'CYBER_INTEL') { const { runIntelFeed } = await import('@/lib/cyber-intel'); r = await runIntelFeed(c.uid) }
        else r = arg(m, 'id') ? await eg.engagementItemSet(c.uid, arg(m, 'id'), arg(m, 'status')) : await eg.engagementItemAdd(c.uid, 'Ivy', { engagement_id: arg(m, 'engagement'), kind: arg(m, 'kind'), title: arg(m, 'title'), severity: arg(m, 'severity'), remediation: arg(m, 'remediation'), detail: arg(m, 'detail'), due: arg(m, 'due') })
        out += r.error ? `\n\n(I could not do that: ${r.error})` : tag === 'CYBER_INVOICE' ? `\n\nDraft invoice ${r.number} is in Finance → Invoices. Nothing was sent.` : tag === 'CYBER_INTEL' ? `\n\nThreat feed checked: ${r.added} new item(s) added to Threat intelligence.` : '\n\nDone. It is in left menu → NOVOURQ Internal → Cyber Center → Client engagements.'
      } else if (tag === 'CYBER_PORTAL') {
        const eg = await import('@/lib/cyber-engage')
        const r: any = arg(m, 'remove') ? await eg.portalRevoke(c.uid, arg(m, 'engagement')) : await eg.portalInvite(c.uid, arg(m, 'engagement'), arg(m, 'email'))
        out += r.error ? `\n\n(I could not do that: ${r.error})` : arg(m, 'remove') ? '\n\nThe client login is removed.' : `\n\nClient login created. Send them: sign in at https://app.thenovourq.com/login with ${r.email}${r.password ? ' and password ' + r.password + ' (shown once; they can change it with Forgot password)' : ''}. They will land in their client portal.`
      } else if (tag === 'CYBER_UNIT') {
        const us = await import('@/lib/cyber-unit')
        const r: any = arg(m, 'add') ? await us.cyberUnitAdd(c.uid, { unit_kind: arg(m, 'add'), unit_ref: arg(m, 'ref'), stay_type: arg(m, 'type') }) : await us.cyberUnitCheckSet(c.uid, arg(m, 'unit'), arg(m, 'check'), arg(m, 'status'))
        out += r.error ? `\n\n(I could not do that: ${r.error})` : arg(m, 'add') ? '\n\nDone. The checklist is in left menu → NOVOURQ Internal → Cyber Center → Properties.' : '\n\nDone. The check is updated in left menu → NOVOURQ Internal → Cyber Center → Properties, and its task is finished.'
      } else if (tag === 'CYBER_ITEM') {
        const r: any = arg(m, 'id') ? await cy.cyberRegisterSet(c.uid, arg(m, 'id'), arg(m, 'status')) : await cy.cyberRegisterAdd(c.uid, 'Ivy', { register: arg(m, 'register'), title: arg(m, 'title'), rating: arg(m, 'rating'), owner: arg(m, 'owner'), due: arg(m, 'due'), notes: arg(m, 'notes') })
        out += r.error ? `\n\n(I could not do that: ${r.error})` : arg(m, 'id') && !r.updated ? '\n\n(No register item matched that.)' : '\n\nDone. It is in left menu → NOVOURQ Internal → Cyber Center → Security programme.'
      } else if (tag === 'CYBER_EVENT') {
        const r = await cy.cyberLogEvent(c.uid, { kind: arg(m, 'kind'), severity: arg(m, 'severity'), title: arg(m, 'title'), detail: arg(m, 'detail'), client: arg(m, 'client'), src_country: arg(m, 'src_country'), dst_country: arg(m, 'dst_country'), src_ip: arg(m, 'src_ip'), count: Number(arg(m, 'count')) || 1 }, 'ai')
        out += r.error ? `\n\n(I could not log that: ${r.error})` : '\n\nLogged in left menu → NOVOURQ Internal → Cyber Center.'
      } else {
        const r = await cy.cyberSetStatus(c.uid, 'Ivy', arg(m, 'status'), { id: arg(m, 'id') })
        out += r.error ? `\n\n(I could not record that: ${r.error})` : r.updated ? `\n\nRecorded as ${arg(m, 'status')} in the Cyber Center. Your firewall or monitoring tool does the actual blocking.` : '\n\n(No open event matched that.)'
      }
    } catch (e: any) { out += `\n\n(I could not do that: ${e?.message || 'something went wrong'})` }
  }
  return out
}

// Platform owner only: [[DAY_ROUTINE_ADD title="…"]] and [[DAY_ROUTINE_DONE title="…"]] change the daily routine in My Day.
async function ownerDayFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  const arg = (m: RegExpMatchArray, k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  const kinds: Record<string, string> = { DAY_ROUTINE_ADD: 'routine_add', DAY_ROUTINE_DONE: 'routine_done', COMPETITOR_ADD: 'competitor_add' }
  for (const tag of Object.keys(kinds)) {
    const m = out.match(new RegExp('\\[\\[' + tag + '((?:"[^"]*"|[^\\]"])*)\\]\\]'))
    if (!m) continue
    out = out.replace(new RegExp('\\s*\\[\\[' + tag + '(?:"[^"]*"|[^\\]"])*\\]\\]\\s*', 'g'), '\n').trim()
    try {
      const { isPlatformOwnerEmail } = await import('@/lib/platform-owner')
      if (!isPlatformOwnerEmail(c.email) || c.uid !== c.businessId) { out += '\n\n(The Dashboard is for the platform owner only.)'; continue }
      if (tag === 'COMPETITOR_ADD') { const { compAction } = await import('@/lib/competitors'); const cr = await compAction(c.businessId, 'add', { name: arg(m, 'name'), website: arg(m, 'website') }); out += cr.error ? `\n\n(I could not do that: ${cr.error})` : `\n\n${cr.text} It is in left menu → NOVOURQ Internal → Competitor Intelligence. Press Research there to gather sourced findings.`; continue }
      const { dayAction } = await import('@/lib/owner-day')
      const r = await dayAction(c.email, kinds[tag], { title: arg(m, 'title') })
      out += r.error ? `\n\n(I could not do that: ${r.error})` : `\n\n${r.text} It is in left menu → Admin Personal → Dashboard.`
    } catch (e: any) { out += `\n\n(I could not do that: ${e?.message || 'something went wrong'})` }
  }
  return out
}

// Platform owner only: [[MONEY_SPEND …]], [[MONEY_DEBT …]], [[MONEY_PAY …]], [[MONEY_GOAL …]], [[MONEY_SAVE …]] record in My Money (the owner's personal spending, debts and savings). It only records; it never moves money.
async function ownerMoneyFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  const arg = (m: RegExpMatchArray, k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  const kinds: Record<string, string> = { MONEY_SPEND: 'spend', MONEY_DEBT: 'debt', MONEY_PAY: 'payment', MONEY_GOAL: 'goal', MONEY_SAVE: 'entry', MONEY_EMAIL: 'email' }
  for (const tag of Object.keys(kinds)) {
    const m = out.match(new RegExp('\\[\\[' + tag + '((?:"[^"]*"|[^\\]"])*)\\]\\]'))
    if (!m) continue
    out = out.replace(new RegExp('\\s*\\[\\[' + tag + '(?:"[^"]*"|[^\\]"])*\\]\\]\\s*', 'g'), '\n').trim()
    try {
      const { isPlatformOwnerEmail } = await import('@/lib/platform-owner')
      if (!isPlatformOwnerEmail(c.email) || c.uid !== c.businessId) { out += '\n\n(My Money is for the platform owner only.)'; continue }
      const { moneyAction } = await import('@/lib/owner-money')
      const f: Record<string, string> = {}
      for (const k of ['amount', 'currency', 'category', 'merchant', 'date', 'note', 'name', 'lender', 'balance', 'original_amount', 'apr', 'min_payment', 'min', 'due_day', 'debt', 'goal', 'target', 'target_date', 'action', 'domain']) f[k] = arg(m, k)
      f.biz = c.businessId
      const r = await moneyAction(c.email, kinds[tag], f)
      out += r.error ? `\n\n(I could not record that: ${r.error})` : `\n\n${r.text || 'Done.'} It is in left menu → Admin Personal → Dashboard → My Money.`
    } catch (e: any) { out += `\n\n(I could not do that: ${e?.message || 'something went wrong'})` }
  }
  return out
}

// If the AI added a [[DEV_SAVING …]], [[DEV_EXPENSE …]] or [[DEV_STEP_DONE …]] line, record it on the development straight away. It only records numbers; nothing is paid.
async function devMoneyFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  const arg = (m: RegExpMatchArray, k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  for (const tag of ['DEV_SAVING', 'DEV_EXPENSE', 'DEV_BUDGET_LINE', 'DEV_ROOM', 'DEV_STEP_DONE', 'DEV_PHASING_SUGGEST', 'DEV_PHASING']) {
    const m = out.match(new RegExp('\\[\\[' + tag + '((?:"[^"]*"|[^\\]"])*)\\]\\]'))
    if (!m) continue
    out = out.replace(new RegExp('\\s*\\[\\[' + tag + '(?:"[^"]*"|[^\\]"])*\\]\\]\\s*', 'g'), '\n').trim()
    try {
      const d = await import('@/lib/dev-money')
      const r = tag === 'DEV_SAVING' ? await d.addDevSaving(c, { project: arg(m, 'project'), amount: Number(arg(m, 'amount')), note: arg(m, 'note') })
        : tag === 'DEV_EXPENSE' ? await d.addDevExpense(c, { project: arg(m, 'project'), step: arg(m, 'step'), room: arg(m, 'room'), line: arg(m, 'line'), amount: Number(arg(m, 'amount')), description: arg(m, 'description'), from_savings: !/^(no|false|0)$/i.test(arg(m, 'from_savings')) })
        : tag === 'DEV_BUDGET_LINE' ? await d.addDevBudgetLine(c, { project: arg(m, 'project'), name: arg(m, 'name'), amount: Number(arg(m, 'amount')), category: arg(m, 'category') })
        : tag === 'DEV_ROOM' ? await d.addDevRoom(c, { project: arg(m, 'project'), name: arg(m, 'name'), kind: arg(m, 'kind'), floor: arg(m, 'floor'), budget: Number(arg(m, 'budget')) })
        : tag === 'DEV_PHASING_SUGGEST' ? await d.suggestDevPhasing(c, { project: arg(m, 'project') })
        : tag === 'DEV_PHASING' ? await d.setDevPhasing(c, { project: arg(m, 'project'), stage: arg(m, 'stage'), amount: Number(arg(m, 'amount')) })
        : await d.completeDevStep(c, { project: arg(m, 'project'), step: arg(m, 'step') })
      out += r.ok ? `\n\nSaved: ${r.summary}. Check it in Real Estate Intelligence → Developments → Projects → ${tag === 'DEV_ROOM' || (tag === 'DEV_EXPENSE' && arg(m, 'room')) ? 'Rooms' : 'Checklist'}.` : `\n\n(I could not save that: ${r.error})`
    } catch (e: any) { out += `\n\n(I could not save that: ${e?.message || 'something went wrong'})` }
  }
  return out
}

// If the AI added a [[SETUP_PLAN …]], [[SETUP_STEP …]] or [[SETUP_STATUS …]] line, update Company Setup. Access is checked in lib/company-setup.
async function companySetupFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  const arg = (m: RegExpMatchArray, k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  for (const tag of ['SETUP_PLAN', 'SETUP_STEP', 'SETUP_STATUS']) {
    const m = out.match(new RegExp('\\[\\[' + tag + '((?:"[^"]*"|[^\\]"])*)\\]\\]'))
    if (!m) continue
    out = out.replace(new RegExp('\\s*\\[\\[' + tag + '(?:"[^"]*"|[^\\]"])*\\]\\]\\s*', 'g'), '\n').trim()
    try {
      const s = await import('@/lib/company-setup')
      const r = tag === 'SETUP_PLAN' ? await s.createPlan(c, { template: arg(m, 'template') })
        : tag === 'SETUP_STEP' ? await s.addStep(c, { plan: arg(m, 'plan'), title: arg(m, 'title') })
        : await s.setStepStatus(c, { plan: arg(m, 'plan'), step: arg(m, 'step'), status: arg(m, 'status') })
      out += r.ok ? `\n\nSaved: ${r.summary}. Check it in Human Intelligence Hub → Company Setup.` : `\n\n(I could not save that: ${r.error})`
    } catch (e: any) { out += `\n\n(I could not save that: ${e?.message || 'something went wrong'})` }
  }
  return out
}

// If the AI added a [[NEWS_COUNTRY name="…"]] line, add that country to the company's Market news list straight away. It only adds a name to a list.
async function newsCountryFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  const m = text.match(/\[\[NEWS_COUNTRY((?:"[^"]*"|[^\]"])*)\]\]/)
  if (!m) return text
  const out = text.replace(/\s*\[\[NEWS_COUNTRY(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
  const name = (m[1].match(/(?:^|\s)name=(?:"([^"]*)"|([^\s\]]+))/) || []).slice(1).find(Boolean) || ''
  try {
    const { addCountry } = await import('@/lib/market-news')
    const r = await addCountry(c, { name })
    return out + (r.ok ? `\n\nSaved: ${r.summary}. Check it in Real Estate Intelligence → Market news.` : `\n\n(I could not add that: ${r.error})`)
  } catch (e: any) { return out + `\n\n(I could not add that: ${e?.message || 'something went wrong'})` }
}

// If the AI added the [[ROAD_GOAL …]] or [[MARK_SIGNED …]] line, save it straight away (admins and co-founders only). Both are easy to undo.
async function roadFromReply(c: NonNullable<Awaited<ReturnType<typeof getCaller>>>, text: string): Promise<string> {
  let out = text
  const arg = (m: RegExpMatchArray, k: string) => (m[1].match(new RegExp('(?:^|\\s)' + k + '=(?:"([^"]*)"|([^\\s\\]]+))')) || []).slice(1).find(Boolean) || ''
  const goal = out.match(/\[\[ROAD_GOAL((?:"[^"]*"|[^\]"])*)\]\]/)
  if (goal) {
    out = out.replace(/\s*\[\[ROAD_GOAL(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
    try {
      const { updateRoadGoal } = await import('@/lib/ai-road')
      const r = await updateRoadGoal(c, { target: arg(goal, 'target'), deadline: arg(goal, 'deadline'), extra: arg(goal, 'extra') })
      out += r.ok ? `\n\nSaved: ${r.summary}. Check it in Dashboard → Road to 100.` : `\n\n(I could not change the goal: ${r.error})`
    } catch (e: any) { out += `\n\n(I could not change the goal: ${e?.message || 'something went wrong'})` }
  }
  const sign = out.match(/\[\[MARK_SIGNED((?:"[^"]*"|[^\]"])*)\]\]/)
  if (sign) {
    out = out.replace(/\s*\[\[MARK_SIGNED(?:"[^"]*"|[^\]"])*\]\]\s*/g, '\n').trim()
    try {
      const { markPropertySigned } = await import('@/lib/ai-road')
      const r = await markPropertySigned(c, arg(sign, 'property'))
      out += r.ok ? `\n\nSaved: ${r.summary}. Check it in Human Intelligence Hub → Client Properties; it counts towards the Road to 100.` : `\n\n(I could not mark it signed: ${r.error})`
    } catch (e: any) { out += `\n\n(I could not mark it signed: ${e?.message || 'something went wrong'})` }
  }
  return out
}
