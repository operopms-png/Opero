// Tells the browser which name of the AI to show: 'trinity' for NOVOURQ staff, 'cloud' for everyone else.
import { NextRequest, NextResponse } from 'next/server'
import { getCaller } from '@/lib/mailbox'
import { isStaffCaller } from '@/lib/ai-brand-server'

export async function GET(req: NextRequest) {
  const c = await getCaller(req)
  if (!c) return NextResponse.json({ mode: 'cloud' })
  return NextResponse.json({ mode: (await isStaffCaller(c)) ? 'trinity' : 'cloud' })
}
