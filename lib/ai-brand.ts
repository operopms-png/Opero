// Who sees which name for the AI. Since Dec 2026 everyone sees "Ivy" (NOVOURQ staff used to see "The Holy Trinity"
// (Father, Son, Holy Ghost); client companies, partners, investors and visitors saw
// Dec 2026; it was "Novourq Cloud AI") with the baby-blue logo. No imports, so server routes and the browser can both use it.

export const CLOUD_NAME = 'Ivy'

// Longest first, so "The Holy Trinity" is replaced before "Holy Trinity".
const SWAPS: [RegExp, string][] = [
  [/Father, Son and Holy Ghost/g, CLOUD_NAME],
  [/THE HOLY TRINITY/g, 'IVY'],
  [/THE HOLY GHOST/g, 'IVY'],
  [/[Tt]he Holy Trinity/g, CLOUD_NAME],
  [/Holy Trinity/g, CLOUD_NAME],
  [/[Tt]he Holy Ghost/g, CLOUD_NAME],
  [/Holy Ghost/g, CLOUD_NAME],
  [/The Father\b/g, 'Planner'],
  [/The Son\b/g, 'Operations'],
  [/Shield of the Trinity/g, CLOUD_NAME],
  // Leave real names alone: Porus Trinity Heights and Trinity Imperium are not the AI.
  [/\bTrinity\b(?!\s+(Heights|Imperium))/g, CLOUD_NAME],
]

export function toCloudName(text: string): string {
  if (!text) return text
  let out = text
  for (const [re, to] of SWAPS) out = out.replace(re, to)
  return out
}

// Staff = a login inside NOVOURQ's own company (the platform owner's business) that is not a Partner or Viewer.
// Dec 2026: everyone, NOVOURQ staff included, now sees "Ivy". To bring the Trinity names back for staff, delete the first line below.
export function isTrinityStaff(c: { uid: string; businessId: string; email: string; role: string }, ownerId: string | null): boolean {
  return false
  if (!ownerId || c.businessId !== ownerId) return false
  const r = (c.role || '').toLowerCase()
  return !(r === 'partner' || r === 'viewer')
}
