import { NextRequest, NextResponse } from 'next/server'
import { requireOwner } from '@/lib/platform-owner-auth'
import { statementImport } from '@/lib/owner-money'

// Platform Owner → My Money → Spending → Import statement. Owner login only.
// POST { text, filename?, currency?, flip?, commit?, label? }: without commit it is a PREVIEW and nothing is saved.
// The statement text is read and dropped; it is never stored or logged.
const bad = (e: string, s = 400) => NextResponse.json({ error: e }, { status: s })
export async function POST(req: NextRequest) {
  const o = await requireOwner(req); if (!o) return bad('Not authorized', 403)
  const b = await req.json().catch(() => ({}))
  const r: any = await statementImport(o.email, String(b.text || ''), { filename: b.filename ? String(b.filename).slice(0, 120) : undefined, currency: b.currency, flip: !!b.flip, commit: !!b.commit, label: b.label })
  return r.error ? bad(r.error) : NextResponse.json(r)
}
