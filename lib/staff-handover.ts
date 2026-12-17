// Handover for staff and the AI agents: how a landlord goes from enquiry to onboarded Airbnb property without the owner.
// Shown in Settings → Guide and read by The Holy Trinity and The Holy Ghost (lib/portal-guide.ts). The selling words are in
// lib/landlord-sales-script.ts and the automatic lead finders are in the guide entry "Find landlords automatically".
export const HANDOVER_TITLE = 'Handover: landlord to onboarded Airbnb property (staff and AI)'

export const HANDOVER_STEPS: string[] = [
  'Goal: turn a landlord enquiry into a signed, onboarded Airbnb property without waiting for the owner.',
  'Call every new lead the same day using the call script (Settings → Guide, Sell management to a landlord). The daily "landlords to call today" task in Tasks lists who to call.',
  'When they say yes, send a New client link: Human Intelligence Hub → Clients and sales → Owners & Tenants → Documents → New client link. Pick the Shortlet Landlord Agreement. Send it only to that landlord.',
  'The landlord fills in their details, uploads ID, proof of ownership, address and bank details, and signs on their phone.',
  'Approve their documents the same day in Documents → To review. A rejection needs a reason, which is emailed to them. Chase missing documents in Documents → Still missing documents (the system also chases every 3 days, up to 5 times).',
  'By hand: create the Airbnb listing and connect it to Smoobu. The portal cannot create listings or push prices to Airbnb.',
  'Add the property in Vacation Rentals → Properties and finish its Onboarding checklist and Amenities.',
  'Go to Property Management → Landlords → Onboarding, tick the checklist, pick the manager and press Mark as onboarded.',
  'After every call, write what was said in the contact\'s notes and set a follow-up in the CRM.',
  'AI agents: The Holy Trinity and The Holy Ghost can read the call list and Host outreach (ask "who should I call today?"). Anything that goes to a person outside the company is drafted into AI Approvals and waits for a person; nothing is sent on its own.',
  'Always send to a manager: a change to a fee or term, any income promise, contract or legal wording, and anything about money leaving the business. Never promise income: the earnings estimate is an estimate.',
  'Never ask for, store or repeat passwords, app passwords or API keys. Secrets are entered into the portal by the account owner.',
]

export const HANDOVER_TEXT = `${HANDOVER_TITLE}:\n${HANDOVER_STEPS.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
