// Payout Projector: what an owner could take home each month. Shared by the public page and the server so both give the same figures.
// Three parts: revenue, running costs (our management fee, platform fees, upkeep, per-stay costs) and the payout. An illustration, not a guarantee.
export type Inputs = {
  rate: number; occupancy: number; stay: number; cleaningFee: number           // revenue
  feeMode: 'flat' | 'percent'; feeFlat: number; feePercent: number              // our management fee, in the chosen currency
  platformPct: number; maintenancePct: number                                    // % of revenue
  cleaningCost: number; linen: number; toiletries: number; utilities: number     // per stay (first three) and per month
}
export const DAYS_PER_MONTH = 30.4
export function project(i: Inputs) {
  const nights = DAYS_PER_MONTH * Math.min(100, Math.max(0, i.occupancy)) / 100
  const stays = i.stay > 0 ? nights / i.stay : 0
  const nightly = nights * i.rate, cleaningFees = stays * i.cleaningFee
  const revenue = nightly + cleaningFees
  const fee = i.feeMode === 'percent' ? revenue * i.feePercent / 100 : i.feeFlat
  const platform = revenue * i.platformPct / 100, maintenance = revenue * i.maintenancePct / 100
  const perStay = stays * (i.cleaningCost + i.linen + i.toiletries)
  const costs = fee + platform + maintenance + perStay + i.utilities
  const payout = revenue - costs
  return { nights, stays, nightly, cleaningFees, revenue, fee, platform, maintenance, perStay, utilities: i.utilities, costs, payout, year: payout * 12, keep: revenue > 0 ? payout / revenue * 100 : 0 }
}
export const CURRENCIES = ['USD', 'GBP', 'JMD'] as const
export const PER_GBP: Record<string, number> = { GBP: 1, USD: 1.34, JMD: 210 }
export const SYM: Record<string, string> = { USD: 'US$', GBP: '£', JMD: 'J$' }
export const fmt = (n: number, c: string) => `${n < 0 ? '-' : ''}${SYM[c] ?? ''}${Math.round(Math.abs(n)).toLocaleString('en-GB')}`
