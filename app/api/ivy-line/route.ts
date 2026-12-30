export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// Retell custom function for the Ivy phone line. Body: { name, args: { request, pin }, call: { from_number, call_id } }.
// Only the owner's listed number plus the right PIN gets in; anyone else is refused here and Nova just takes a message.
import { NextRequest, NextResponse } from 'next/server'
import Retell from 'retell-sdk'
import { ivyLineCaller } from '@/lib/ivy-line'
import { runCommand } from '@/lib/voice'

export async function POST(req: NextRequest) {
  const raw = await req.text()
  const ok = await Retell.verify(raw, process.env.RETELL_API_KEY!, req.headers.get('x-retell-signature') ?? '')
  if (!ok) return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  let b: any = {}
  try { b = JSON.parse(raw) } catch { /* empty */ }
  const request = String(b?.args?.request || '').slice(0, 1500)
  const r = await ivyLineCaller(String(b?.call?.from_number || ''), String(b?.args?.pin || ''))
  if (!r.caller) return NextResponse.json({ result: r.error === 'not_owner' ? 'I can only take instructions from the owner. I can take a message instead.' : r.error })
  if (!request.trim()) return NextResponse.json({ result: 'Signed in. What would you like me to do?' })
  try {
    const out = await runCommand(r.caller, request, [], true)
    return NextResponse.json({ result: out.reply || 'Done.' })
  } catch {
    return NextResponse.json({ result: 'Sorry, I could not do that just now.' })
  }
}
