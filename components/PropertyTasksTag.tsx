'use client'
import { useEffect, useState } from 'react'
import { supabase, getAccountId } from '@/lib/supabase'

// Small pill on a property row: how many open tasks (Human Intelligence Hub → Tasks) are for this property, and the next one.
// The same home is in Property Management, Estate Agency and Vacation Rentals, so tasks are matched by property name.
type T = { title: string; due_date: string | null; due_time: string | null; property_name: string | null }
let cache: { at: number; rows: T[] } | null = null

export function usePropertyTasks() {
  const [rows, setRows] = useState<T[]>(cache?.rows ?? [])
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        const acc = await getAccountId(user)
        const { data } = await supabase.from('staff_tasks').select('title,due_date,due_time,property_name').eq('user_id', acc).neq('status', 'Done').not('property_name', 'is', null)
        cache = { at: Date.now(), rows: (data ?? []) as T[] }
        if (live) setRows(cache.rows)
      } catch { /* the tag is optional */ }
    }
    load()
    const id = setInterval(load, 60000)
    return () => { live = false; clearInterval(id) }
  }, [])
  return rows
}

export default function PropertyTasksTag({ name, rows }: { name: string; rows: T[] }) {
  const mine = rows.filter(r => r.property_name && r.property_name.trim().toLowerCase() === (name || '').trim().toLowerCase())
    .sort((a, b) => String(a.due_date ?? '9999').localeCompare(String(b.due_date ?? '9999')))
  if (!mine.length) return null
  const n = mine[0]
  const when = n.due_date ? new Date(n.due_date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + (n.due_time ? ` ${n.due_time} UK` : '') : 'no date'
  return (
    <a href="/staff-centre/tasks" title={mine.map(m => m.title).join('\n')} style={{ marginLeft: 8, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: '#FFF4E5', color: '#B54708', textDecoration: 'none', whiteSpace: 'nowrap' }}>
      {mine.length} open task{mine.length > 1 ? 's' : ''} · next {when}
    </a>
  )
}
