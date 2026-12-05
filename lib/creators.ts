// Creators (streamers and players NOVOURQ manages): types, lists and the money maths. Client-safe (no server imports).
// Money only counts when it has been RECEIVED: a sponsorship counts once its status is Paid; platform income counts for the
// month it is entered. NOVOURQ's share of a deal is the deal's own % if set, otherwise the creator's deal split. Platform
// income uses the creator's income split. Each creator has one currency, so totals are never mixed across currencies.

export const CREATOR_STATUS = ['Onboarding', 'Active', 'Paused', 'Left']
export const PLATFORMS = ['Twitch', 'YouTube', 'TikTok', 'Kick', 'Instagram', 'Facebook Gaming']
export const DEAL_STATUS = ['Pitched', 'Negotiating', 'Agreed', 'Delivered', 'Paid', 'Declined']
export const DEAL_TYPE = ['Sponsorship', 'Product placement', 'Tournament prize', 'Appearance', 'Affiliate', 'Other']
export const INCOME_SOURCE = ['Twitch', 'YouTube', 'TikTok', 'Kick', 'Donations', 'Subscriptions', 'Merchandise', 'Other']
export const CONTENT_KIND = ['Stream', 'Video', 'Short', 'Tournament', 'Event']
export const CONTENT_STATUS = ['Planned', 'Live', 'Done', 'Cancelled']
export const CURRENCIES = ['GBP', 'JMD', 'USD', 'EUR', 'CAD', 'AED']

export type Creator = {
  id: string; business_id: string; name: string; handle: string | null; main_platform: string | null; games: string | null; status: string
  signed_on: string | null; term_end: string | null; deal_split_pct: number | null; income_split_pct: number | null; currency: string | null
  contract_notes: string | null; notes: string | null; created_at?: string
}
export type CreatorDeal = {
  id: string; creator_id: string; brand: string | null; deal_type: string | null; amount: number | null; currency: string | null; status: string
  share_pct: number | null; due_date: string | null; paid_on: string | null; notes: string | null
}
export type CreatorIncome = { id: string; creator_id: string; month: string | null; source: string | null; amount: number | null; currency: string | null; notes: string | null }
export type CreatorContent = { id: string; creator_id: string; title: string | null; kind: string | null; platform: string | null; scheduled_for: string | null; status: string }

const n = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const pct = (v: any, fallback: number) => (v === null || v === undefined || v === '' ? fallback : Math.min(100, Math.max(0, n(v))))

// NOVOURQ's share of one deal in the creator's currency (0 until the deal is Paid).
export function dealShare(d: CreatorDeal, c: Pick<Creator, 'deal_split_pct'>) {
  if (d.status !== 'Paid') return 0
  return n(d.amount) * pct(d.share_pct, pct(c.deal_split_pct, 25)) / 100
}

export function creatorMoney(c: Creator, deals: CreatorDeal[], income: CreatorIncome[]) {
  const mine = deals.filter(d => d.creator_id === c.id)
  const inc = income.filter(i => i.creator_id === c.id)
  const paid = mine.filter(d => d.status === 'Paid')
  const dealsReceived = paid.reduce((a, d) => a + n(d.amount), 0)
  const dealsOurShare = paid.reduce((a, d) => a + dealShare(d, c), 0)
  const incomeTotal = inc.reduce((a, i) => a + n(i.amount), 0)
  const incomeOurShare = incomeTotal * pct(c.income_split_pct, 0) / 100
  const ourShare = dealsOurShare + incomeOurShare
  const grossReceived = dealsReceived + incomeTotal
  // Delivered but not yet paid: money NOVOURQ is chasing, and its share of it.
  const owed = mine.filter(d => d.status === 'Delivered').reduce((a, d) => a + n(d.amount), 0)
  const owedOurShare = mine.filter(d => d.status === 'Delivered').reduce((a, d) => a + n(d.amount) * pct(d.share_pct, pct(c.deal_split_pct, 25)) / 100, 0)
  // Agreed, Pitched or Negotiating: not money yet.
  const inPlay = mine.filter(d => ['Pitched', 'Negotiating', 'Agreed'].includes(d.status)).reduce((a, d) => a + n(d.amount), 0)
  return { dealsReceived, dealsOurShare, incomeTotal, incomeOurShare, ourShare, grossReceived, toCreator: grossReceived - ourShare, owed, owedOurShare, inPlay }
}

// NOVOURQ's share received in one calendar month (YYYY-MM), for the month-by-month view.
export function ourShareInMonth(c: Creator, deals: CreatorDeal[], income: CreatorIncome[], ym: string) {
  const d = deals.filter(x => x.creator_id === c.id && x.status === 'Paid' && String(x.paid_on ?? '').startsWith(ym)).reduce((a, x) => a + dealShare(x, c), 0)
  const i = income.filter(x => x.creator_id === c.id && String(x.month ?? '').startsWith(ym)).reduce((a, x) => a + n(x.amount), 0) * pct(c.income_split_pct, 0) / 100
  return d + i
}

const SYM: Record<string, string> = { GBP: '£', JMD: 'J$', USD: '$', EUR: '€', AED: 'AED ', CAD: 'C$' }
export const cash = (v: number, cur?: string | null) => `${v < 0 ? '-' : ''}${SYM[cur || 'GBP'] ?? ''}${Math.round(Math.abs(v)).toLocaleString('en-GB')}`
