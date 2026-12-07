import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { importProduct, researchProducts, syncNow } from '@/lib/commerce-tools'

// POST {action:'import'|'research'|'sync', ...}. Access is checked inside each action (full access to change, any access to research).
export async function POST(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const r = b.action === 'import' ? await importProduct(c, b)
    : b.action === 'research' ? await researchProducts(c, { source: b.source, items: Array.isArray(b.items) ? b.items : [], supplier_id: b.supplier_id })
    : b.action === 'sync' ? await syncNow(c)
    : ({ ok: false, error: 'Unknown request' } as const)
  return NextResponse.json(r, { status: r.ok ? 200 : 400 })
}
