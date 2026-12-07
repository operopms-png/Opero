// Who sees which name for the AI. NOVOURQ's own staff see "The Holy Trinity" (Father, Son, Holy Ghost);
// everyone else (client companies and their teams, partners, investors, visitors) sees the original
// "Novourq Cloud AI" with the baby-blue logo. No imports, so server routes and the browser can both use it.

export const CLOUD_NAME = 'Novourq Cloud AI'

// Longest first, so "The Holy Trinity" is replaced before "Holy Trinity".
const SWAPS: [RegExp, string][] = [
  [/Father, Son and Holy Ghost/g, CLOUD_NAME],
  [/THE HOLY TRINITY/g, 'NOVOURQ CLOUD AI'],
  [/THE HOLY GHOST/g, 'NOVOURQ CLOUD AI'],
  [/[Tt]he Holy Trinity/g, CLOUD_NAME],
  [/Holy Trinity/g, CLOUD_NAME],
  [/[Tt]he Holy Ghost/g, CLOUD_NAME],
  [/Holy Ghost/g, CLOUD_NAME],
  [/The Father\b/g, 'Planner'],
  [/The Son\b/g, 'Operations'],
  [/Shield of the Trinity/g, CLOUD_NAME],
  [/\bTrinity\b/g, CLOUD_NAME],
]

export function toCloudName(text: string): string {
  if (!text) return text
  let out = text
  for (const [re, to] of SWAPS) out = out.replace(re, to)
  return out
}

// Staff = a login inside NOVOURQ's own company (the platform owner's business) that is not a Partner or Viewer.
export function isTrinityStaff(c: { uid: string; businessId: string; email: string; role: string }, ownerId: string | null): boolean {
  if (!ownerId || c.businessId !== ownerId) return false
  const r = (c.role || '').toLowerCase()
  return !(r === 'partner' || r === 'viewer')
}
