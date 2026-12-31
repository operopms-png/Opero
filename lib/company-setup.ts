// Company Setup: step-by-step plans, per company. Used by the page's API, The Holy Trinity (Ask AI)
// and The Holy Ghost, so all three create and update the same records. Server-only.
import { serviceClient as db } from '@/lib/admin-auth'
import { hasScTab } from '@/lib/staff-access'
import { isPlatformOwnerEmail } from '@/lib/platform-owner'
import type { Caller } from '@/lib/mailbox'

type Step = { title: string; details: string }
type Template = { title: string; summary: string; steps: Step[] }
type Result = { ok: true; summary: string; plan?: any } | { ok: false; error: string }

const STATUS_NAME: Record<string, string> = { todo: 'To do', doing: 'In progress', done: 'Done' }

// The ready-made plans are NOVOURQ's own: only the platform owner can start them. Clients name their own plans.
// Starting points only. Rules, fees and tax change: check them with an adviser.
export const TEMPLATES: Record<string, Template> = {
  'us-parent': {
    title: 'Register NOVOURQ Group in the USA',
    summary: 'A starting plan for setting up a US parent company from the UK. Check the structure, tax and filings with a US/UK cross-border tax adviser before you file anything.',
    steps: [
      { title: 'Choose the company structure', details: 'Corporation (Delaware C Corporation) or LLC. Decide who owns it and what it will do, such as owning NOVOURQ Jamaica and future subsidiaries. Get adviser sign-off before you file.' },
      { title: 'Check the company name is available', details: 'Check that the name, for example NOVOURQ Group, Inc., is free in Delaware.' },
      { title: 'Choose a registered agent', details: 'A registered agent in the state is mandatory. They receive official legal letters for the company.' },
      { title: 'File the Certificate of Incorporation', details: 'Filed with the Delaware Division of Corporations. This creates the company.' },
      { title: 'Issue shares and record ownership', details: 'Set the share structure and who owns what. Keep the share records.' },
      { title: 'Apply for an EIN', details: 'The US tax number, free directly from the IRS. Non-US owners usually apply by fax or phone.' },
      { title: 'Open a US business bank account', details: 'Needs the incorporation documents, passport, proof of address and ownership details. Requirements vary by bank.' },
      { title: 'Set up accounting, tax and annual filings', details: 'Annual state franchise tax and filing fees, US tax filings and UK tax reporting. Appoint an accountant who handles both countries.' },
      { title: 'Keep separate business records', details: 'Keep company finances separate from personal ones and keep real business records.' },
    ],
  },
  'app-store': {
    title: 'NOVOURQ app on the App Store',
    summary: 'Everything between now and the NOVOURQ app being on the Apple App Store. The app itself is built (the mobile folder); what is left is the company, the Apple account, the build and the store page. Passwords and Apple sign-ins are never stored here: you type them yourself.',
    steps: [
      { title: 'Register NOVOURQ as a company', details: 'Apple only publishes under a company name if the company exists. This follows the Register NOVOURQ Group in the USA plan. Until it is done, nothing below can be finished.' },
      { title: 'Get a D-U-N-S number', details: 'Free from Dun & Bradstreet (Apple has a lookup page for it). Apple needs it for an organisation account. It can take days to weeks, so ask as soon as the company exists.' },
      { title: 'Join the Apple Developer Program as an organisation', details: 'About $99 a year. You pay and sign in yourself. Apple may phone to check the company is real.' },
      { title: 'Make a free Expo account at expo.dev', details: 'Expo is the service that builds the app in the cloud. You sign up yourself.' },
      { title: 'Turn on Sign in with Apple in Supabase', details: 'Supabase, Authentication, Providers, Apple: enable it and add com.thenovourq.app as a client ID. Apple requires Sign in with Apple when an app offers other sign-ins.' },
      { title: 'Build the app', details: 'Needs a computer for about 30 minutes: someone runs the four commands in the mobile folder README (install, Expo login and init, build for iOS, submit). You sign in to Expo and Apple yourself when asked.' },
      { title: 'Prepare the App Store page', details: 'Screenshots with NOVOURQ booking references, the description and keywords, a support link and the privacy policy link (app.thenovourq.com/privacy).' },
      { title: 'Set up demo logins for Apple\'s reviewer', details: 'One login for each kind of account (guest, tenant, owner, partner, co-host, business, staff) with sample data. Type them into App Store Connect, App Review yourself. Never write the passwords in the portal.' },
      { title: 'Send the build to Apple', details: 'Submit the build, then answer the privacy questions in App Store Connect. The app has Delete my account and a privacy link, which Apple asks for.' },
      { title: 'Wait for Apple review and answer any questions', details: 'Usually 1 to 2 days. If Apple rejects it, they say why: fix it and send it again.' },
      { title: 'Test every account type on a real phone', details: 'Use Settings, App Access to check which area each email opens, then sign in to the app with one email for each type.' },
      { title: 'Launch: switch the pictures to App Store', details: 'Replace the Coming soon line on the marketing pictures with the App Store badge and link. Updates after launch: design and text changes go out over the air with no review; new permissions or a new icon need a new Apple review.' },
    ],
  },
  thailand: {
    title: 'Thailand setup',
    summary: 'Test the market with a Thai operator before forming a Thai company. Figures and rules were checked in December 2026. Confirm them with a Thai lawyer before you spend money.',
    steps: [
      { title: 'Shortlist Thai property managers', details: 'Start with Chiang Mai and Bangkok. Keep each firm in the CRM so it is recorded once.' },
      { title: 'Contact them and log replies', details: 'Record who answered, what they manage and whether they want software, referrals or a partnership.' },
      { title: 'Have a Thai lawyer check the arrangement', details: 'Before signing anything. Ask what a foreign company may supply to a Thai operator.' },
      { title: 'Register your brand in Thailand', details: 'Register the name and logo in your own name or your company\'s, not a partner\'s.' },
      { title: 'Agree software or referral terms', details: 'Fee, payment, ownership of data and how either side can end it.' },
      { title: 'Run a first test property or referral', details: 'Check income, costs and service before committing more.' },
      { title: 'Ask an accountant about tax', details: 'Money earned in Thailand can still be taxable where you are resident.' },
      { title: 'Decide on a Thai company', details: 'A company with up to 49% foreign ownership needs Thai investors who put in their own money. Nominee shareholders are illegal. 100% foreign ownership of a service business generally needs a Foreign Business Licence and at least THB 3 million capital.' },
    ],
  },
}

export async function createPlan(c: Caller, input: { title?: unknown; summary?: unknown; template?: unknown }): Promise<Result> {
  if (!(await hasScTab(c, 'companysetup'))) return { ok: false, error: 'You do not have access to Company Setup.' }
  if (input.template && !(isPlatformOwnerEmail(c.email) && c.uid === c.businessId)) return { ok: false, error: 'That ready-made plan is not available. Name your own plan instead.' }
  const t = input.template ? TEMPLATES[String(input.template)] : null
  const title = String(input.title || t?.title || '').trim().slice(0, 160)
  if (!title) return { ok: false, error: 'Give the plan a title' }
  const { data: same } = await db.from('company_plans').select('id').eq('user_id', c.businessId).eq('title', title).limit(1)
  if (same?.length) return { ok: false, error: `There is already a plan called ${title}.` }
  const { data: plan, error } = await db.from('company_plans').insert({ user_id: c.businessId, title, summary: String(input.summary || t?.summary || '').slice(0, 1000) || null, created_by: c.name }).select('*').single()
  if (error) return { ok: false, error: error.message }
  if (t) {
    const ins = await db.from('company_plan_steps').insert(t.steps.map((s, i) => ({ user_id: c.businessId, plan_id: plan.id, position: i + 1, title: s.title, details: s.details })))
    if (ins.error) return { ok: false, error: ins.error.message }
  }
  return { ok: true, plan, summary: `Started the plan "${title}"${t ? ` with ${t.steps.length} steps` : ''}` }
}

// A plan is matched by id, or by part of its title. More than one match is never guessed.
async function findPlan(biz: string, planId?: string, name?: string): Promise<{ plan?: any; error?: string }> {
  const { data } = await db.from('company_plans').select('id,title').eq('user_id', biz)
  const all = data ?? []
  const q = String(name ?? '').trim().toLowerCase()
  const hits = planId ? all.filter(p => p.id === planId) : q ? all.filter(p => p.title.toLowerCase().includes(q)) : []
  if (hits.length === 1) return { plan: hits[0] }
  return { error: `${hits.length ? 'More than one plan matches' : 'Plan not found'}. Plans: ${all.map(p => p.title).join('; ') || 'none yet'}.` }
}

export async function addStep(c: Caller, input: { planId?: string; plan?: string; title?: unknown; details?: unknown }): Promise<Result> {
  if (!(await hasScTab(c, 'companysetup'))) return { ok: false, error: 'You do not have access to Company Setup.' }
  const f = await findPlan(c.businessId, input.planId, input.plan)
  if (!f.plan) return { ok: false, error: f.error! }
  const title = String(input.title ?? '').trim().slice(0, 200)
  if (!title) return { ok: false, error: 'Give the step a title' }
  const { data: last } = await db.from('company_plan_steps').select('position').eq('plan_id', f.plan.id).order('position', { ascending: false }).limit(1)
  const { error } = await db.from('company_plan_steps').insert({ user_id: c.businessId, plan_id: f.plan.id, position: (last?.[0]?.position ?? 0) + 1, title, details: String(input.details ?? '').slice(0, 2000) || null })
  return error ? { ok: false, error: error.message } : { ok: true, summary: `Added "${title}" to ${f.plan.title}` }
}

export async function setStepStatus(c: Caller, input: { plan?: string; step?: unknown; status?: unknown }): Promise<Result> {
  if (!(await hasScTab(c, 'companysetup'))) return { ok: false, error: 'You do not have access to Company Setup.' }
  const status = String(input.status ?? '')
  if (!STATUS_NAME[status]) return { ok: false, error: 'Status must be todo, doing or done' }
  const f = await findPlan(c.businessId, undefined, input.plan)
  if (!f.plan) return { ok: false, error: f.error! }
  const { data: steps } = await db.from('company_plan_steps').select('id,title,position').eq('user_id', c.businessId).eq('plan_id', f.plan.id).order('position', { ascending: true })
  const q = String(input.step ?? '').trim().toLowerCase()
  const n = Number(q)
  const hits = Number.isInteger(n) && n > 0 ? (steps ?? []).slice(n - 1, n) : q ? (steps ?? []).filter(s => s.title.toLowerCase().includes(q)) : []
  if (hits.length !== 1) return { ok: false, error: `Say which step. Steps: ${(steps ?? []).map((s, i) => `${i + 1}. ${s.title}`).join('; ') || 'none yet'}.` }
  const { error } = await db.from('company_plan_steps').update({ status }).eq('id', hits[0].id)
  return error ? { ok: false, error: error.message } : { ok: true, summary: `Marked "${hits[0].title}" as ${STATUS_NAME[status]} in ${f.plan.title}` }
}

export async function setupSummary(c: Caller) {
  if (!(await hasScTab(c, 'companysetup'))) return ''
  const [{ data: plans }, { data: steps }] = await Promise.all([
    db.from('company_plans').select('id,title').eq('user_id', c.businessId).order('created_at', { ascending: false }).limit(20),
    db.from('company_plan_steps').select('plan_id,title,status,owner,due_date,cost').eq('user_id', c.businessId).order('position', { ascending: true }),
  ])
  const body = (plans ?? []).map(p => {
    const own = (steps ?? []).filter(s => s.plan_id === p.id)
    return `### ${p.title} (${own.filter(s => s.status === 'done').length} of ${own.length} done)\n` + own.map((s, i) => `${i + 1}. ${s.title}: ${STATUS_NAME[s.status] ?? s.status}${s.owner ? ', ' + s.owner : ''}${s.due_date ? ', due ' + s.due_date : ''}${s.cost ? ', ' + s.cost : ''}`).join('\n')
  }).join('\n')
  return `## Company Setup (Human Intelligence Hub → Company Setup)\n${body || 'No plans yet.'}`
}
