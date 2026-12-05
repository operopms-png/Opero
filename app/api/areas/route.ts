import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { listAreas, saveArea, removeArea, markSourceLoaded, FACTORS } from '@/lib/areas'

// GET -> { areas (scored, ranked), parishes, sources, factors }; POST {action:'save', ...area} | {action:'remove', id} | {action:'source', name, loaded_on?, url?}. Per company.
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in', 401)
  return NextResponse.json({ ...(await listAreas(c.businessId)), factors: FACTORS })
}
export async function POST(req: NextRequest) {
  const c = await getCaller(req); if (!c) return bad('Not signed in (or your login is view only)', 401)
  const b = await req.json().catch(() => ({}))
  const r = b.action === 'save' ? await saveArea(c, b) : b.action === 'remove' ? await removeArea(c, b.id) : b.action === 'source' ? await markSourceLoaded(c, b.name, b.loaded_on, b.url) : null
  if (!r) return bad('Unknown action')
  return (r as any).ok ? NextResponse.json(r) : bad((r as any).error)
}
