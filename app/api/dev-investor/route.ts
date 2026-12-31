import { NextRequest, NextResponse } from 'next/server'
import { serviceClient as db } from '@/lib/admin-auth'

// Development Project Portal for investors. The person signs in; they see only the projects where their
// sign-in email is listed as an investor (Developments, Investors), and only what the company chose to share:
// project facts, milestones and progress, documents ticked "Share with investors", and their own payments.
// Budgets, costs, other investors, risks and notes are never returned.
export async function GET(req: NextRequest) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'Sign in to see your projects.' }, { status: 401 })
  const { data: { user } } = await db.auth.getUser(token)
  const email = user && (user.email_confirmed_at || (user as any).confirmed_at) ? user.email?.trim() : undefined // confirmed emails only
  if (!email) return NextResponse.json({ error: 'Sign in to see your projects.' }, { status: 401 })
  const { data: inv } = await db.from('dev_investors').select('id,user_id,name,project_id,investment_amount,equity_percentage,status').ilike('email', email.replace(/[%_\\]/g, '\\$&')).neq('status', 'withdrawn')
  const mine = (inv ?? []).filter(i => i.project_id)
  if (!mine.length) return NextResponse.json({ projects: [], name: null })
  const pids = [...new Set(mine.map(i => i.project_id as string))]
  const [projs, ms, wp, docs, pay] = await Promise.all([
    db.from('dev_projects').select('id,user_id,name,description,location,status,start_date,end_date,image_url').in('id', pids),
    db.from('dev_milestones').select('project_id,name,due_date,status,phase').in('project_id', pids).order('due_date', { ascending: true }),
    db.from('dev_work_packages').select('project_id,name,percent_complete,status').in('project_id', pids),
    db.from('dev_documents').select('project_id,name,type,url,created_at').in('project_id', pids).eq('shared_with_investors', true).order('created_at', { ascending: false }),
    db.from('dev_investor_payments').select('investor_id,amount,date,note').in('investor_id', mine.map(i => i.id)).order('date', { ascending: false }),
  ])
  // Only the company that owns the investor record may expose that project.
  const owner = new Map(mine.map(i => [i.project_id, i.user_id]))
  const projects = (projs.data ?? []).filter(p => owner.get(p.id) === p.user_id).map(p => {
    const m = (ms.data ?? []).filter(x => x.project_id === p.id), w = (wp.data ?? []).filter(x => x.project_id === p.id)
    const progress = w.length ? Math.round(w.reduce((t, x) => t + (Number(x.percent_complete) || 0), 0) / w.length) : m.length ? Math.round((m.filter(x => x.status === 'completed').length / m.length) * 100) : null
    const me = mine.filter(i => i.project_id === p.id)
    return { id: p.id, name: p.name, description: p.description, location: p.location, status: p.status, start_date: p.start_date, end_date: p.end_date, image_url: p.image_url, progress,
      milestones: m.map(x => ({ name: x.name, due_date: x.due_date, status: x.status, phase: x.phase })), documents: (docs.data ?? []).filter(x => x.project_id === p.id).map(x => ({ name: x.name, type: x.type, url: x.url })),
      my: me.map(i => ({ investment_amount: i.investment_amount, equity_percentage: i.equity_percentage, payments: (pay.data ?? []).filter(x => x.investor_id === i.id).map(x => ({ amount: x.amount, date: x.date, note: x.note })) })) }
  })
  return NextResponse.json({ name: mine[0].name, projects })
}
