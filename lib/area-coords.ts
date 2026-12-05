// Approximate centre points for well-known places in Jamaica, so an area in Areas can be drawn as a circle on the map.
// These are town centres, not boundaries. An area whose name is not here falls back to its parish centre; if neither matches it is listed as having no map position.
export const PLACES: Record<string, [number, number]> = {
  'montego bay': [18.4762, -77.8939], negril: [18.2683, -78.3493], 'savanna-la-mar': [18.2186, -78.1331], 'savanna la mar': [18.2186, -78.1331],
  'ocho rios': [18.4074, -77.103], 'runaway bay': [18.45, -77.3333], 'discovery bay': [18.4667, -77.4], 'falmouth': [18.4936, -77.6556],
  kingston: [17.9712, -76.7936], 'new kingston': [18.0, -76.7833], 'spanish town': [17.9911, -76.9574], 'portmore': [17.95, -76.8833],
  mandeville: [18.0417, -77.5069], porus: [17.9667, -77.4333], 'may pen': [17.9644, -77.2442], 'black river': [18.0264, -77.8497],
  'port antonio': [18.1767, -76.45], 'santa cruz': [18.0558, -77.7, ], 'lucea': [18.4511, -78.1736], 'morant bay': [17.8814, -76.4094], 'port maria': [18.3667, -76.8918],
}
export const PARISHES: Record<string, [number, number]> = {
  'st james': [18.4, -77.85], hanover: [18.4, -78.13], westmoreland: [18.25, -78.15], 'st elizabeth': [18.05, -77.7], manchester: [18.05, -77.5],
  clarendon: [17.95, -77.25], 'st catherine': [18.0, -77.0], kingston: [17.98, -76.8], 'st andrew': [18.05, -76.75], 'st thomas': [17.95, -76.4],
  portland: [18.15, -76.4], 'st mary': [18.3, -76.95], 'st ann': [18.35, -77.2], trelawny: [18.35, -77.65],
}
export function placeOf(name: string, parish: string): { pos: [number, number]; exact: boolean } | null {
  const n = (name || '').toLowerCase(), p = (parish || '').toLowerCase().replace(/^st\.? /, 'st ')
  for (const k of Object.keys(PLACES)) if (n.includes(k)) return { pos: PLACES[k], exact: true }
  if (PARISHES[p]) return { pos: PARISHES[p], exact: false }
  return null
}
