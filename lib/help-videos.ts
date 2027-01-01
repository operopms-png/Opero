// Help Centre video walkthroughs (app/help/page.tsx). Each video is a file in public/help:
// <id>.mp4 and a cover image <id>.jpg. To add one, drop both files there and add a line here.
export type HelpVideo = { id: string; title: string; blurb: string; length: string }

export const HELP_VIDEOS: HelpVideo[] = [
  { id: 'getting-started', title: 'Getting started', blurb: 'The left menu, what each area is for and where to begin.', length: '0:38' },
  { id: 'real-estate-intelligence', title: 'Real Estate Intelligence', blurb: 'Properties, tenants, leases, rent, maintenance and compliance, and how the tabs work.', length: '0:40' },
  { id: 'novourq-cloud-ai', title: 'Ivy', blurb: 'What the AI does for you, how to switch skills on, and what always waits for your approval.', length: '0:35' },
  { id: 'human-intelligence-hub', title: 'Human Intelligence Hub', blurb: 'Your customers, team and finances in four groups, the Where do I go? card, At a glance tiles and a search across every page.', length: '0:50' },
  { id: 'map-and-3d', title: 'Map, floors and 3D walk-through', blurb: 'Every property on a map, flats by floor, floor plans and the 3D tour, plus showcasing a development.', length: '0:42' },
  { id: 'settings', title: 'Settings', blurb: 'Your account, team access, payments, AI authority, voice and privacy.', length: '0:37' },
  { id: 'packs-and-onboarding', title: 'Packs, links and onboarding', blurb: 'Services Pack, landlord and tenant onboarding, AI-read tenant checks and virtual viewings.', length: '0:50' },
  { id: 'agent-programme', title: 'Agent programme', blurb: 'Agent sign-up, creating logins, recording earnings, the agent portal and leaderboards.', length: '0:55' },
  { id: 'website-links-careers', title: 'Website links and careers', blurb: 'Which link to send, the careers page with CV upload, the enquiry form and website pricing.', length: '0:45' },
  { id: 'plan-and-currency', title: 'Your plan and currency', blurb: 'Your plan and free trial, properties included, and your own currency and time zone.', length: '0:37' },
  { id: 'cohosts-crew-hr', title: 'Co-hosts, crew and HR', blurb: 'Co-hosts, cleaner and maintenance portals, HR documents and bank accounts for documents.', length: '0:40' },
  { id: 'hotels', title: 'Hotels', blurb: 'The hotel dashboard, rooms, reservations with check in and out, and your guest list.', length: '0:33' },
  { id: 'gated-communities', title: 'Gated Communities', blurb: 'Homes, residents, visitors at the gate, repairs and complaints for a gated community.', length: '0:34' },
  { id: 'ai-office', title: 'AI Office', blurb: 'A 3D office showing what each part of your AI team is doing and what waits for your approval.', length: '0:22' },
  { id: 'notices-and-texts', title: 'Notices and texts', blurb: 'Post building notices, let Ava draft them, and text customers from your own company number.', length: '0:28' },
  { id: 'phone', title: 'Using NOVOURQ on your phone', blurb: 'Menus, wide tables and getting help on a small screen.', length: '0:31' },
  { id: 'inbox-whatsapp', title: 'Inbox and WhatsApp', blurb: 'Conversations, email, Airbnb, website chats and WhatsApp.', length: '0:34' },
  { id: 'crm-landlord-leads', title: 'CRM and Landlord Leads', blurb: 'CRM boards, search and export, and your landlord checker link.', length: '0:20' },
  { id: 'marketing', title: 'Marketing', blurb: 'Enquiry link, Services Pack, Pack Builder and listings.', length: '0:27' },
  { id: 'finance', title: 'Finance', blurb: 'Overview, payouts, arrears, reminders, invoices and approvals.', length: '0:36' },
  { id: 'reports', title: 'Reports', blurb: 'Profit and loss, unit profit, landlord reports and accounting export.', length: '0:28' },
  { id: 'calendar-tasks', title: 'Calendar, meetings and tasks', blurb: 'Staff calendar, your booking link and the task board.', length: '0:25' },
  { id: 'short-stays', title: 'Short stays', blurb: 'Bookings, check-ins, cleaning, guest messages and channels.', length: '0:36' },
  { id: 'long-lets', title: 'Long lets, tenants and rent', blurb: 'Properties, tenants, leases, rent, repairs and compliance.', length: '0:34' },
  { id: 'sales', title: 'Sales', blurb: 'Buyers, sellers, offers, sale progress, checks and commission.', length: '0:35' },
  { id: 'developments', title: 'Developments', blurb: 'Pipeline, projects, budget, purchases, snags and handover.', length: '0:34' },
  { id: 'portals', title: 'Owner and tenant portals', blurb: 'Inviting owners and tenants, their documents and feedback.', length: '0:31' },
]
