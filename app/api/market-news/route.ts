import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { listCountries, addCountry, removeCountry, countryNews } from '@/lib/market-news'

// Real Estate Intelligence → Market news. Per company.
// GET ?country=Jamaica -> the lead story and six sections of headlines for that country (feeds are cached for an hour).
// GET (no country)     -> { countries } the four starting countries plus any this company has added.
// POST {action:'add', name} | {action:'remove', id}.
export const maxDuration = 30
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })

export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  const countries = await listCountries(c.businessId)
  const want = req.nextUrl.searchParams.get('country')
  if (!want) return NextResponse.json({ countries })
  // Only a country on this company's list can be looked up, so the route cannot be used to search for anything else.
  const hit = countries.find(x => x.name.toLowerCase() === want.trim().toLowerCase())
  if (!hit) return bad('That country is not in your list. Add it first.', 404)
  return NextResponse.json({ countries, news: await countryNews(hit.name) })
}

export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  if (b.action === 'add') { const r = await addCountry(c, { name: b.name }); return r.ok ? NextResponse.json(r) : bad(r.error) }
  if (b.action === 'remove') { const r = await removeCountry(c, { id: b.id }); return r.ok ? NextResponse.json(r) : bad(r.error) }
  return bad('Unknown action')
}
