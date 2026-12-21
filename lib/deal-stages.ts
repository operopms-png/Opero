// Pipeline stages for a saved deal. Each deal has a TYPE (track) with its own stages, in order. Rejected sits outside every path.
// The three gates come from the deal check we copied from a UK investor (Invest → Saved deals):
//   1. Numbers check: minimum 25% return on ALL the money in (yours and the bank's), otherwise the deal is off.
//   2. Legal review: the lawyer reads every legal document and reports every risk.
//   3. Planning check: a planning consultant says whether permitted development (PD) is possible, and the chance of planning beyond it.
// The risks found at 2 and 3 are where there is room to negotiate the price.
export type DealTrack = 'sublease' | 'buy_mortgage' | 'buy_cash' | 'sell'

export const MIN_ROI = 25 // percent, shown as a warning at the numbers check; change it here

export const TRACKS: Record<DealTrack, { label: string; stages: string[] }> = {
  sublease: { label: 'Sublease (rent a property, sublet it)', stages: ['Found', 'Numbers check', 'Landlord terms agreed', 'Legal review', 'Lease signed', 'Set up and furnish', 'Completed'] },
  buy_mortgage: { label: 'Buy with a mortgage', stages: ['Found', 'Numbers check', 'Offer accepted', 'Legal review', 'Planning check', 'Mortgage and valuation', 'Exchange', 'Completed'] },
  buy_cash: { label: 'Buy with no mortgage', stages: ['Found', 'Numbers check', 'Offer accepted', 'Legal review', 'Planning check', 'Funds and contracts ready', 'Exchange', 'Completed'] },
  sell: { label: 'Sell a property', stages: ['Valuation and price', 'Listed for sale', 'Offer accepted', 'Legal and conveyancing', 'Exchange', 'Completed'] },
}
export const TRACK_IDS = Object.keys(TRACKS) as DealTrack[]

// What to do at a stage (shown under the stage box)
export const STAGE_HINT: Record<string, string> = {
  'Numbers check': `Needs a ${MIN_ROI}% minimum return on all the money in, yours and the bank's. If it does not make it, the deal is off.`,
  'Legal review': 'Our lawyer reads every legal document and writes a report listing all the risks. Use the risks to negotiate.',
  'Planning check': 'Send the site details to the planning consultant: can we get permitted development (PD), and what are the chances of planning beyond that?',
  'Landlord terms agreed': 'Rent, term, break clause and landlord consent to sublet agreed in writing.',
  'Lease signed': 'Lease signed with landlord consent to sublet.',
  'Mortgage and valuation': 'Mortgage offer received and the lender\'s valuation done.',
  'Funds and contracts ready': 'Proof of funds ready and contracts agreed.',
  'Valuation and price': 'Get a valuation and set the asking price.',
  'Listed for sale': 'Listed on the market. Client sales can be run in Estate Agency → Sales Progression.',
  'Legal and conveyancing': 'Solicitors instructed, contracts, searches and enquiries.',
}

// Old stage names (before there were types) mapped onto the new ones so existing deals keep their place.
const LEGACY: Record<string, string> = { Screened: 'Numbers check', 'Due diligence': 'Legal review' }

// A deal's type: set on the deal, otherwise worked out from how it was analysed (rent-to-rent is a sublease, cash is no mortgage).
export function trackOf(d: { track?: string | null; strategy?: string; financeType?: string; form?: { financeType?: string } }): DealTrack {
  if (d.track && d.track in TRACKS) return d.track as DealTrack
  if (d.strategy === 'sale') return 'sell'
  if (d.strategy === 'r2r' || d.strategy === 'r2hmo' || d.strategy === 'sublease') return 'sublease'
  const ft = d.financeType ?? d.form?.financeType
  return ft === 'cash' ? 'buy_cash' : 'buy_mortgage'
}

export function stageOf(track: DealTrack, stage?: string | null): string {
  const list = TRACKS[track].stages
  const s = stage || list[0]
  if (s === 'Rejected' || list.includes(s)) return s
  if (s === 'Found') return list[0] // a new deal starts at the first stage of its type
  if (s === 'Offer') return list.includes('Offer accepted') ? 'Offer accepted' : list.includes('Landlord terms agreed') ? 'Landlord terms agreed' : list[0]
  const m = LEGACY[s]
  return m && list.includes(m) ? m : list[0]
}

export const stagesFor = (track: DealTrack) => [...TRACKS[track].stages, 'Rejected']
export const FIRST_STAGE = (track: DealTrack) => TRACKS[track].stages[0]

// Every stage name once, for the filter row and colours
export const ALL_STAGES = Array.from(new Set(TRACK_IDS.flatMap(t => TRACKS[t].stages))).concat('Rejected')
export const DEAL_STAGES = ALL_STAGES
export const STAGE_COLOR: Record<string, string> = {
  Found: '#579BFC', 'Valuation and price': '#579BFC', 'Numbers check': '#9D50DD', 'Listed for sale': '#9D50DD', 'Landlord terms agreed': '#FDAB3D', 'Offer accepted': '#FDAB3D',
  'Legal review': '#E2A03F', 'Legal and conveyancing': '#E2A03F', 'Planning check': '#E2A03F', 'Mortgage and valuation': '#E2A03F', 'Funds and contracts ready': '#E2A03F',
  'Lease signed': '#00B5A5', 'Set up and furnish': '#00B5A5', Exchange: '#00B5A5', Completed: '#00C875', Rejected: '#DF2F4A',
}

// Work that starts when a deal reaches a stage: a staff task (title, what to do, days to do it). Created automatically by lib/deal-automation.ts.
export const STAGE_TASK: Record<string, { title: string; notes: string; days: number }> = {
  'Numbers check': { title: 'Check the numbers', notes: `Confirm the return on all the money in, yours and the bank's, is at least ${MIN_ROI}%. If not, reject the deal.`, days: 2 },
  'Landlord terms agreed': { title: 'Agree terms with the landlord', notes: 'Get rent, term, break clause and consent to sublet agreed in writing.', days: 5 },
  'Offer accepted': { title: 'Offer accepted: instruct the solicitor', notes: 'Instruct the solicitor and move to the legal review.', days: 2 },
  'Legal review': { title: 'Get the lawyer\'s risk report', notes: 'The lawyer reads every legal document and lists all the risks. Use the risks to negotiate.', days: 7 },
  'Planning check': { title: 'Planning consultant: permitted development check', notes: 'Ask if permitted development (PD) is possible and the chance of planning beyond it.', days: 7 },
  'Lease signed': { title: 'Sign the lease', notes: 'Lease signed with the landlord\'s consent to sublet.', days: 7 },
  'Set up and furnish': { title: 'Set up and furnish', notes: 'Furnish, photograph and list the property.', days: 14 },
  'Mortgage and valuation': { title: 'Mortgage offer and valuation', notes: 'Chase the mortgage offer and the lender\'s valuation.', days: 14 },
  'Funds and contracts ready': { title: 'Proof of funds and contracts', notes: 'Proof of funds ready and contracts agreed.', days: 7 },
  Exchange: { title: 'Exchange contracts', notes: 'Agree the exchange and completion dates.', days: 7 },
  'Valuation and price': { title: 'Get a valuation and set the price', notes: 'Value the property and set the asking price.', days: 3 },
  'Listed for sale': { title: 'List the property for sale', notes: 'Photos, description and listing live.', days: 3 },
  'Legal and conveyancing': { title: 'Instruct solicitors for the sale', notes: 'Solicitors, contracts, searches and enquiries.', days: 3 },
}
