'use client'
// Browser side of lib/ai-brand.ts: which name to show, remembered so the page does not flash.
import { useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabase'

export type AiBrand = 'trinity' | 'cloud'
const KEY = 'nvq-ai-brand'
let mode: AiBrand = 'cloud'
let started = false
const subs = new Set<() => void>()
function set(m: AiBrand) { if (m !== mode) { mode = m; subs.forEach(f => f()) } try { localStorage.setItem(KEY, m) } catch { /* private window */ } }

export function startAiBrand() {
  if (started || typeof window === 'undefined') return
  started = true
  try { const v = localStorage.getItem(KEY); if (v === 'trinity') { mode = 'trinity'; subs.forEach(f => f()) } } catch { /* ignore */ }
  const load = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { set('cloud'); return }
    try {
      const r = await fetch('/api/brand-mode', { headers: { Authorization: `Bearer ${session.access_token}` } })
      const j = await r.json(); set(j.mode === 'trinity' ? 'trinity' : 'cloud')
    } catch { /* keep what we have */ }
  }
  load()
  supabase.auth.onAuthStateChange(() => { load() })
}

export function useAiBrand(): AiBrand {
  return useSyncExternalStore(
    cb => { subs.add(cb); return () => { subs.delete(cb) } },
    () => mode,
    () => 'cloud' as AiBrand,
  )
}
export const useIsCloudBrand = () => useAiBrand() === 'cloud'
