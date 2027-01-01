import { NextRequest, NextResponse } from 'next/server'
import { requireOwner } from '@/lib/platform-owner-auth'
import { loadMoney, moneyAction, moneyEdit, moneyDelete } from '@/lib/owner-money'
import { ratesPerGBP } from '@/lib/currency'

// Platform Owner → My Money: the owner's personal spending, debts and savings. Owner login only; every row
// belongs to the signed-in owner's email.  GET all · POST {kind: spend|debt|payment|goal|entry|settings, ...} ·
// PATCH {kind: spend|debt|goal, id, ...} · DELETE ?kind=spend|debt|payment|goal|entry|import&id= (import = undo a whole statement import by its batch id)
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function GET(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  return NextResponse.json({ ...(await loadMoney(o.email)), rates: await ratesPerGBP() })
}
export async function POST(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  const b = await req.json().catch(() => ({}))
  const r = await moneyAction(o.email, String(b.kind || ''), { ...b, biz: o.businessId })
  return r.error ? bad(r.error) : NextResponse.json(r)
}
export async function PATCH(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  const b = await req.json().catch(() => ({}))
  if (!b.id) return bad('id is required')
  const r = await moneyEdit(o.email, String(b.kind || ''), String(b.id), b)
  return r.error ? bad(r.error) : NextResponse.json(r)
}
export async function DELETE(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  const r = await moneyDelete(o.email, req.nextUrl.searchParams.get('kind') || '', req.nextUrl.searchParams.get('id') || '')
  return r.error ? bad(r.error) : NextResponse.json(r)
}
