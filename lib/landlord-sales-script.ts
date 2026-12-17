// One script for selling NOVOURQ short-stay management to a landlord. The fees and terms come from the
// Shortlet Landlord Agreement (lib/landlord-templates.ts), so keep the two in step. Shown in Settings → Guide
// (components/settings/GuidePanel.tsx) and read by The Holy Trinity and The Holy Ghost (lib/portal-guide.ts).
export const LANDLORD_SALES_TITLE = 'Sell management to a landlord (call script)'

export const LANDLORD_SALES_STEPS: string[] = [
  'Finding landlords first: use the checker link (Human Intelligence Hub → CRM → Landlord Leads → Link & embed code) in ads, WhatsApp, flyers and with realtors; give each agent their own link by adding ?src=agent-CODE (their code is in Partners → Agent Programme); and add Airbnb hosts you spot on public listings in Landlord Leads → Host outreach. Each morning the AI leaves a "landlords to call today" task in Tasks.',
  'Where it fits: after the enquiry arrives (Human Intelligence Hub → Clients and sales → CRM → Landlord Leads) and before you send the new client link. Call them the same day. Open their lead first and look at the earnings estimate they were emailed.',
  'Open: "Hi, it is [name] from NOVOURQ. You asked what your property could earn as a short stay. Have you got five minutes?" Then ask: where is the property, how many bedrooms, is it furnished, is it empty now, and do they want to run it themselves or have us do it.',
  'Say what we do: we list the property, answer guests, take bookings, arrange cleaning and turnovers, handle repairs through our in-house team and pay the owner what is left after our fee. The owner sees every booking and payout in their own portal.',
  'Say the two fees: Option A is a fixed £149 a month (about J$31,500 or US$200). Option B is 20% of the gross booking revenue. The owner picks one when they sign. Fixed suits a busy property, 20% suits a property that is still building bookings. The J$ and US$ amounts move with the exchange rate.',
  'Say whose account it is listed on: Option A is our managed business account, which keeps our Superhost status and helps visibility and bookings, and we pay the owner after our fee. Option B is the owner\'s own account, the money goes to them and they pay us our fee.',
  'Say what is not in our fee: guest cleaning fees only pay for cleaning, laundry and turnover, they are not our income. The owner pays for repairs and maintenance, then our team handles the issue. The owner keeps insurance, licensing and working furnishings.',
  'Say the term: six months to start, then 30 days\' written notice to leave. Never promise an income figure. Quote the estimate they were emailed and say it is an estimate, not a guarantee.',
  'Objection "I will do it myself": "You can, but it means answering guests day and night, arranging every clean and chasing repairs. We take all of that, and our Superhost account brings bookings." Offer to book a short meeting with the owner so they can see how it works.',
  'Objection "your fee is too high": ask what they are comparing it with. Offer the fixed £149 option if their property is busy, and the 20% option if they want no cost in a quiet month. Do not change the fee yourself, send it to a manager.',
  'Objection "I am worried about my property or guests": say we inspect before arrival and after departure, our team handles repairs, and the owner sees everything in their portal. Do not promise insurance cover for damage.',
  'Objection "I need to think / ask my family": agree a date to call back, put it in Human Intelligence Hub → CRM as a follow-up, and send the Services Pack (Human Intelligence Hub → Services Pack) so they have it in writing.',
  'Close: "If you are happy with that, I will send you a link now. It takes about ten minutes on your phone: your details, your ID and proof of ownership, then you read and sign the agreement." Then follow Onboard a landlord (staff step by step).',
  'After the call: move the lead along the Pipeline, write what was said in the contact\'s notes, and set a follow-up. If they say yes, send the new client link at once and approve their documents the same day.',
  'Limits: this is a guide to the wording, not a contract. Only the signed agreement binds either side. Any fee, term or promise outside this script needs a manager first.',
]

export const LANDLORD_SALES_TEXT = `Selling management to a landlord, step by step (also in Settings → Guide, ${LANDLORD_SALES_TITLE}):\n${LANDLORD_SALES_STEPS.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
