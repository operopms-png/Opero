// Which commander (Father, Son or Holy Ghost) a worker belongs to. Pure, so pages and the server share one rule.
export type Commander = 'father' | 'son' | 'ghost'

const FATHER = new Set(['chief', 'portfolio', 'market_forecast', 'goal_planner', 'deal_finder', 'deal_screening', 'ops_intel', 'cashflow_forecast', 'dev_feasibility', 'weekly_report', 'team_weekly', 'templates_review', 'meetings_prep', 'onboarding_help'])
const GHOST = /(_watch|_alerts)$|^risk_alerts$|^unusual_transactions$|^closed_loop$|^trinity$|^keys_check$|^hmo_licence$|^doc_intel$|^tenant_insights$/

// Which commander a worker (agent key in the activity log or approvals queue) belongs to. Anything unlisted is the Son's.
export function commanderOf(agentKey: string | null | undefined): Commander {
  const k = String(agentKey ?? '')
  if (k === 'son') return 'son'
  if (FATHER.has(k)) return 'father'
  if (GHOST.test(k)) return 'ghost'
  return 'son'
}

export const COMMANDERS: Record<Commander, { name: string; role: string; remit: string }> = {
  father: { name: 'The Father', role: 'Executive Intelligence', remit: 'Reads the whole business, ranks what matters today, plans, forecasts and turns your instructions into work for the team.' },
  son: { name: 'The Son', role: 'Operations', remit: 'Runs the eight divisions: guests, cleaning, maintenance, rent and arrears, estate agency, finance admin, marketing and developments.' },
  ghost: { name: 'The Holy Ghost', role: 'Autonomy', remit: 'You in AI form. Watches around the clock, decides waiting drafts the way you would (you tap to confirm), learns from your decisions, checks its own work and speaks through the voice button.' },
}

