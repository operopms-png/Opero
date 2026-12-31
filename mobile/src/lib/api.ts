import { supabase } from './supabase'
import { API_URL } from './config'

export type Role = 'guest' | 'tenant' | 'owner' | 'partner' | 'cohost' | 'business' | 'staff'
export const ROLE_LABEL: Record<Role, string> = { guest: 'Guest', tenant: 'Tenant', owner: 'Property owner', partner: 'Partner', cohost: 'Co-host', business: 'Business (Ivy)', staff: 'Staff' }

// The company the person is acting for (set when they switch companies in Account).
export let companyNow = ''
export const setCompanyNow = (c: string) => { companyNow = c }

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  const t = data.session?.access_token
  return t ? { Authorization: `Bearer ${t}` } : {}
}

async function call<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(API_URL + path, { ...init, headers: { 'Content-Type': 'application/json', ...(await authHeader()), ...(init.headers as any) } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.')
  return body as T
}

export const api = {
  home: (role?: Role, company?: string) => call(`/api/app?${[role ? `role=${role}` : '', company ? `company=${encodeURIComponent(company)}` : ''].filter(Boolean).join('&')}`),
  post: (body: any) => call('/api/app', { method: 'POST', body: JSON.stringify({ ...body, company: companyNow }) }),
  sendCode: (email: string) => call('/api/app/otp', { method: 'POST', body: JSON.stringify({ action: 'send', email }) }),
  verifyCode: (email: string, code: string) => call<{ token_hash: string }>('/api/app/otp', { method: 'POST', body: JSON.stringify({ action: 'verify', email, code }) }),
}
