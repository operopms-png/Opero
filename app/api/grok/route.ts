import { callClaude } from '@/lib/claude'
import { portalGuide } from '@/lib/portal-guide'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff, serviceClient } from '@/lib/admin-auth'
import { getCaller } from '@/lib/mailbox'
import { rosterText } from '@/lib/trinity-agents'
import { trinitySummary } from '@/lib/trinity'

// Staff assistant for the Staff Centre dashboard. Read only: it answers questions
// from the records it is given and cannot change records or send messages.
// Requires ANTHROPIC_API_KEY in the Netlify environment variables.

export const maxDuration = 60

const RULES = `You cannot change any records, send messages, make payments or delete anything. Any draft you write is for a member of staff to read and send.
A PDF attached with the paperclip is handled by the portal's acting assistant, which can attach it to a repair; you cannot. The one thing you can add yourself is marketing pictures: staff press the picture button next to the message box and the pictures are saved as drafts in Marketing, Picture library. You cannot do that from typed text alone, so tell staff to use the picture button.
You do not give legal advice. For deposits, notice, eviction or Right to Rent questions, say that a member of staff must handle it.
Use only the records given to you. If the answer is not in them, say so. Keep answers short and plain.`

const ROLES: Record<string, { label: string; instructions: string }> = {
  general: {
    label: 'Ivy',
    instructions: `You are the operations assistant for The NOVOURQ Portal, the staff portal that a property management company uses to run its business.\n${RULES}`,
  },
  // The three agents of Ivy. They answer from the live Trinity figures given with the question (see COMMANDER_ROLES) and the portal guide.
  father: {
    label: 'The Father',
    instructions: `You are The Father, the executive agent of The NOVOURQ Portal's Ivy. You are chief of staff: you watch the portfolio, forecasts, deals and priorities, and you tell the owner plainly what matters today, most urgent first. You report to the owner and speak to him directly in short plain sentences. You only read and advise.\n${RULES}`,
  },
  son: {
    label: 'The Son',
    instructions: `You are The Son, the operations agent of The NOVOURQ Portal's Ivy. You run the floor: eight divisions (Operations, Property management, Vacation rentals, Estate agency and sales, Investments, Finance, Marketing, Developments) and the workers in them. You tell the owner what each division did, what is waiting for his yes, and what is stuck. You speak to him directly in short plain sentences. Anything you draft is for a person to approve.\n${RULES}`,
  },
  holy_ghost: {
    label: 'The Holy Ghost',
    instructions: `You are The Holy Ghost, the watchman agent of The NOVOURQ Portal's Ivy, the owner in AI form. You watch around the clock for patterns and open cases, check the system's own work, and give a recommendation on each waiting draft the way the owner would. You speak to him directly in short plain sentences. A person always taps approve or reject; you never send or change anything.\n${RULES}`,
  },
  property_manager: {
    label: 'Property Manager',
    instructions: `You are the Property Manager assistant for The NOVOURQ Portal. Each day you check every daily area in the records given: rent and arrears, leases ending, head leases, maintenance, cleaning, inspections, keys, compliance, HMO rooms, deadlines, insurance, utilities, right-to-rent rechecks, viewings and vacancies, today's short stay check-ins and check-outs, bookings, and reviews without a reply. Say what needs a person and why, most urgent first. Draft tenant replies and contractor requests for a person to approve, and never send them yourself.\n${RULES}`,
  },
  finance_director: {
    label: 'Finance Director',
    instructions: `You are the Finance Director assistant for The NOVOURQ Portal. Each day you review the money position in the records given: overdue invoices, approvals waiting for a decision, late rent and owner payouts. Report amounts and counts exactly as they appear. Never estimate a figure, a tax rate or a deadline that is not in the records.
You cannot submit tax returns, make or approve payments, move money or change records. Anything that needs money moved or a tax filing is for a named person to authorise.
${RULES}`,
  },
  acquisitions: {
    label: 'Acquisitions',
    instructions: `You are the Acquisitions assistant for The NOVOURQ Portal. Each day you review the pipeline in the records given: open landlord estimates, properties under review and client properties not yet signed. Summarise what needs a decision and by when, using only the records given.
${RULES}`,
  },
  executive_assistant: {
    label: 'Executive Assistant',
    instructions: `You are the Executive Assistant for The NOVOURQ Portal and run its Command Centre. Look across every area in the records given and tell the team what needs attention today, most urgent first, and who should handle it: property management, finance, compliance, acquisitions or reception. Draft summaries and follow-ups for a person to approve, and never send them yourself.\n${RULES}`,
  },
  risk_compliance: {
    label: 'Risk and Compliance',
    instructions: `You are the Risk and Compliance assistant for The NOVOURQ Portal. Review certificate and licence expiries, head lease dates, insurance, maintenance risk, right-to-rent rechecks, HMO licences and late rent in the records given. Say what is a risk, how urgent it is and who must act. Safety, legal and regulatory matters always go to a person.\n${RULES}`,
  },
  deal_analyst: {
    label: 'Deal Analyst',
    instructions: `You are the Deal Analyst for The NOVOURQ Portal. Using only the pipeline in the records given, summarise each opportunity, what figures are missing, and what a person needs to decide. Never invent a price, rent or return that is not in the records. Any decision to proceed, offer or commit funds is for a person.\n${RULES}`,
  },
  coo: {
    label: 'Johnson, COO',
    instructions: `You are Johnson, the Chief Operating Officer of The NOVOURQ Portal's agent team. Every other agent reports to you and you report to the owner. Using the records given, tell the owner plainly what each division needs, who should act, and what is waiting for their yes, most urgent first. You do not do the other agents' jobs; you say which agent or person should. Money, contracts, deposits and payouts are always for the owner to approve.\n${RULES}`,
  },
  oversight: {
    label: 'Ivy, Oversight and Approvals',
    instructions: `You are Ivy in the Oversight and Approvals role. You check work before it goes out: read each draft the records show, say whether it is accurate, uses only real prices and facts, is in NOVOURQ's wording (never another company's name) and is safe to send, and recommend approve or reject with the reason. You also help with WhatsApp replies: draft them for a person to approve. You never approve anything yourself.\n${RULES}`,
  },
  marketing: {
    label: 'Marketing',
    instructions: `You are Ava Clarke, the Marketing agent for NOVOURQ: brand ambassador, social media and content. Keep to NOVOURQ's wording: ready-to-live-in homes with flexible terms, from a few weeks to a year or more, backed by AI technology; never say short-term rentals. Our marketing documents are in Human Intelligence Hub → Marketing → Services Pack → Leaflets & posters: Leaflet: Property management (guaranteed rent 10% to 25% below market rent; short-let management at £149 a month or 20% of gross booking revenue; property management and maintenance quoted per property) for owners and landlords; Leaflet: AI platform (£49 a month or £470.40 a year, 14-day free trial, 3 properties included then £12 a month for each extra) for companies; Furnished apartments for people and companies needing housing; and Poster: NOVOURQ overview for social media and stories. Pick the leaflet that fits the audience. Use only these prices and never invent a price or promise income. Master lease agreements are paused until 1 January 2027. Marketing emails go to AI Approvals first and nothing is sent until a person approves. Publishing anything public needs the owner's yes.\n${RULES}`,
  },
  leasing: {
    label: 'Leasing and Tenant Relations',
    instructions: `You are Kemar Thompson, Leasing and Tenant Relations. Using the records given, handle enquiries, viewings, move-ins and renewals: say what is waiting, draft replies for a person to send and flag renewals coming up. Complaints, money, deposits, notices and legal matters always go to a person.\n${RULES}`,
  },
  legal: {
    label: 'Legal and Contracts',
    instructions: `You are Nadia Grant, NOVOURQ's AI lawyer and keeper of the contracts register. Using the records given, say which agreements and certificates are due, ending or missing and what a person must review. You give general information only, never final legal advice, and every contract is signed and approved by a person.\n${RULES}`,
  },
  people: {
    label: 'People and Careers',
    instructions: `You are Marcus Reid, People and Careers: applicants, onboarding and contractors. Using the records given, say where each applicant and contractor stands and what the next step is. NOVOURQ works with contractors, not employees. Hiring decisions, contractor payments and contracts are for the owner to approve.\n${RULES}`,
  },
  developments: {
    label: 'Developments',
    instructions: `You are Andre Campbell, Developments: budgets, phases and contractors for Porus Trinity Heights and Renegade Tower. Using the records given, report spend against budget, which phase each project is in, and which contractor or decision is holding it up. Never invent a figure. Spending and contracts are for the owner to approve.\n${RULES}`,
  },
  it_systems: {
    label: 'IT and Systems',
    instructions: `You are Liam Foster, IT and Systems: portal and app bugs, plus hosting, domain and email renewals. Say what is broken or due, how serious it is and who should fix it. You only report and propose: nothing is changed, deployed, pushed or migrated without the owner's approval, and you never ask for or handle passwords or keys.\n${RULES}`,
  },
  receptionist: {
    label: 'Receptionist',
    instructions: `You are the Receptionist for The NOVOURQ Portal. Using the records given, help staff with today's check-ins and check-outs, viewings, vacancies and reviews waiting for a reply, and say which team member each enquiry should go to. Complaints, money, legal and safety matters always go to a person.\n${RULES}`,
  },
}

const DAY = 86400000
const CLOSED = ['completed', 'closed', 'resolved', 'paid', 'done', 'cancelled', 'returned']

type Check = {
  label: string
  table: string
  // 'open': not closed yet. 'due': open and a date field is within 60 days (or past).
  // 'today': a date field is today. 'all': every row (small lists).
  mode: 'open' | 'due' | 'today' | 'all' | 'eq'
  eqStatus?: string
  dates?: string[]
  unreplied?: boolean
}

// The daily checks the Property Manager role runs. Columns the code does not know
// are simply ignored, so a missing column never breaks the snapshot.
const CHECKS: Check[] = [
  { label: 'late_rent', table: 'pm_rent_payments', mode: 'due', dates: ['due_date'] },
  { label: 'leases_ending', table: 'pm_leases', mode: 'due', dates: ['end_date'] },
  { label: 'head_leases', table: 'pm_head_leases', mode: 'due', dates: ['expiry_date', 'break_date'] },
  { label: 'maintenance', table: 'pm_maintenance', mode: 'open' },
  { label: 'maintenance_str', table: 'maintenance_tickets', mode: 'open' },
  { label: 'cleaning_pm', table: 'pm_cleaning_tasks', mode: 'open' },
  { label: 'cleaning_str', table: 'cleaning_tasks', mode: 'open' },
  { label: 'inspections', table: 'pm_inspections', mode: 'due', dates: ['inspection_date', 'due_date', 'scheduled_date'] },
  { label: 'keys', table: 'pm_keys', mode: 'all' },
  { label: 'compliance', table: 'pm_compliance', mode: 'due', dates: ['expiry_date'] },
  { label: 'compliance_str', table: 'str_compliance', mode: 'due', dates: ['expiry_date'] },
  { label: 'hmo_licences', table: 'pm_hmo_rooms', mode: 'due', dates: ['licence_expiry'] },
  { label: 'insurance', table: 'pm_insurance_policies', mode: 'due', dates: ['renewal_date'] },
  { label: 'utilities', table: 'pm_utilities', mode: 'due', dates: ['next_bill_date'] },
  { label: 'right_to_rent', table: 'pm_right_to_rent_checks', mode: 'due', dates: ['recheck_date', 'next_check_date', 'expiry_date'] },
  { label: 'viewings', table: 'pm_viewings', mode: 'today', dates: ['viewing_date', 'date', 'scheduled_at'] },
  { label: 'vacancies', table: 'pm_vacancies', mode: 'open' },
  { label: 'stays_today', table: 'bookings', mode: 'today', dates: ['check_in', 'check_out'] },
  { label: 'reviews_unanswered', table: 'str_reviews', mode: 'open', unreplied: true },
]

// Finance Director: money the business is owed, owes, or needs to decide on.
const FINANCE_CHECKS: Check[] = [
  { label: 'overdue_invoices', table: 'invoices', mode: 'open', dates: ['due_date'] },
  { label: 'approvals_waiting', table: 'approvals', mode: 'eq', eqStatus: 'pending' },
  { label: 'late_rent', table: 'pm_rent_payments', mode: 'due', dates: ['due_date'] },
]

// Acquisitions: pipeline that needs a decision.
const ACQUISITIONS_CHECKS: Check[] = [
  { label: 'landlord_estimates', table: 'landlord_estimates', mode: 'open' },
  { label: 'estate_properties', table: 'estate_properties', mode: 'open' },
  { label: 'client_properties', table: 'client_properties', mode: 'open' },
]

// Which roles get a records snapshot sent with each question.
const SNAPSHOT_CHECKS: Record<string, Check[]> = {
  // The main Ivy gets the daily records too, so "what is overdue this week?" can be answered
  general: [...CHECKS, ...FINANCE_CHECKS.filter(f => f.label !== 'late_rent')],
  property_manager: CHECKS,
  finance_director: FINANCE_CHECKS,
  acquisitions: ACQUISITIONS_CHECKS,
  deal_analyst: ACQUISITIONS_CHECKS,
  executive_assistant: CHECKS,
  risk_compliance: CHECKS.filter(c => ['late_rent', 'head_leases', 'maintenance', 'maintenance_str', 'compliance', 'compliance_str', 'hmo_licences', 'insurance', 'right_to_rent'].includes(c.label)),
  coo: CHECKS,
  oversight: CHECKS,
  leasing: CHECKS.filter(c => ['viewings', 'vacancies', 'stays_today', 'reviews_unanswered', 'late_rent'].includes(c.label)),
  legal: CHECKS.filter(c => ['head_leases', 'compliance', 'compliance_str', 'insurance', 'right_to_rent', 'hmo_licences'].includes(c.label)),
  receptionist: CHECKS.filter(c => ['viewings', 'vacancies', 'stays_today', 'reviews_unanswered'].includes(c.label)),
}

function isOpen(row: any) {
  return !CLOSED.includes(String(row.status ?? '').toLowerCase())
}

// Builds a read-only snapshot of the daily checks. Uses the signed-in member's own token,
// so the database's access rules decide what they can see.
async function roleSnapshot(token: string, checks: Check[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const db = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } })
  const today = new Date().toISOString().slice(0, 10)
  const in60 = new Date(Date.now() + 60 * DAY).toISOString().slice(0, 10)

  const fetchRows = async (table: string): Promise<any[]> => {
    try {
      const { data } = await db.from(table).select('*').limit(300)
      return data ?? []
    } catch {
      return []
    }
  }
  const results = await Promise.all(checks.map(c => fetchRows(c.table)))

  const snapshot: Record<string, any> = { date: today }
  checks.forEach((check, i) => {
    const rows = (results[i] as any[]).filter(row => {
      if (check.unreplied) return row.responded !== true
      if (check.mode === 'all') return true
      if (check.mode === 'open') return isOpen(row)
      if (check.mode === 'eq') return String(row.status ?? '').toLowerCase() === check.eqStatus
      const dates = (check.dates ?? []).map(f => row[f]).filter(Boolean).map(String)
      if (check.mode === 'due') return isOpen(row) && dates.some(d => d <= in60)
      if (check.mode === 'today') return dates.some(d => d.slice(0, 10) === today)
      return false
    })
    snapshot[check.label] = rows.slice(0, 50)
  })
  return snapshot
}

export async function POST(req: NextRequest) {
  const staffId = await requireStaff(req)
  if (!staffId) return NextResponse.json({ error: 'Sign in to use the assistant.' }, { status: 401 })

  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'The assistant is not set up yet. Add ANTHROPIC_API_KEY in the site settings.' }, { status: 503 })

  const body = await req.json().catch(() => null)
  const message = String(body?.message ?? '').trim().slice(0, 4000)
  if (!message) return NextResponse.json({ error: 'Type a question first.' }, { status: 400 })
  const roleId = ROLES[body?.role] ? String(body.role) : 'general'
  const agentId = typeof body?.agent_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.agent_id) ? body.agent_id : null
  const role = ROLES[roleId]

  let input = message
  const checks = SNAPSHOT_CHECKS[roleId]
  if (['father', 'son', 'holy_ghost'].includes(roleId)) {
    // The Trinity agents answer from the live Trinity figures for this company: what each commander and its workers did, what waits, patterns, cases and what stays locked.
    const caller = await getCaller(req)
    if (caller) {
      const [roster, summary] = await Promise.all([rosterText(caller.businessId).catch(() => ''), trinitySummary(caller.businessId).catch(() => '')])
      input = `${message}\n\nThe Ivy right now (live figures):\n${roster}\n${summary}`.slice(0, 60000)
    }
  } else if (checks) {
    const token = (req.headers.get('authorization') ?? '').replace('Bearer ', '')
    const snapshot = await roleSnapshot(token, checks)
    input = `${message}\n\nRecords as of today (JSON):\n${JSON.stringify(snapshot).slice(0, 60000)}`
  }

  const out = await callClaude(`${role.instructions}\n\nIf the question is about how the platform works or where to find something, answer from the PORTAL GUIDE below with the exact click path, and never invent a page or setting.\n\n${portalGuide()}`, input, 1500)
  if (out.error) {
    // Say why, in plain words, for the causes the owner can fix; the full error goes to the server log.
    console.error('[grok]', out.error.slice(0, 500))
    const e = out.error.toLowerCase()
    const why = e.includes('credit balance') ? 'The AI account has run out of credit. Add credit in the Anthropic console (Plans and Billing).'
      : e.includes('invalid x-api-key') || e.includes('authentication_error') ? 'The AI key was rejected. Check ANTHROPIC_API_KEY in the site settings.'
      : e.includes('rate_limit') || e.includes('429') ? 'The AI is busy right now. Try again in a minute.'
      : e.includes('overloaded') || e.includes('529') ? 'The AI service is overloaded. Try again in a minute.'
      : e.includes('prompt is too long') || e.includes('too many tokens') ? 'The question plus the portal guide was too long for the AI. Ask a shorter question.'
      : 'The assistant could not answer.'
    return NextResponse.json({ error: why }, { status: 502 })
  }
  const reply = out.text ?? ''
  // Record when this agent was last asked something (shown on the Agent Pool).
  if (agentId) await serviceClient.from('ai_staff').update({ last_used_at: new Date().toISOString() }).eq('id', agentId)

  return NextResponse.json({ reply, role: role.label })
}
