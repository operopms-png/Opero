'use client'
import type { CSSProperties } from 'react'
import { useCompanyBrand, type BrandBy } from '@/lib/use-company-brand'

// The signed-in company's own logo and name (Settings → Invoice settings). Pass businessId on pages a tenant or owner sees.
export function CompanyLogo({ style, businessId, by }: { style?: CSSProperties; businessId?: string | null; by?: BrandBy }) {
  const b = useCompanyBrand(businessId, by)
  if (b.logo) return <img src={b.logo} alt={b.name} style={style} />
  const w = (style?.width as number | string) ?? 20, h = (style?.height as number | string) ?? 20
  return <span aria-hidden style={{ ...style, width: w, height: h, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#EAF3FC', color: '#1D4E89', fontWeight: 700, fontSize: typeof h === 'number' ? Math.max(10, Math.round(h * 0.45)) : 12, overflow: 'hidden' }}>{(b.name || '').trim().charAt(0).toUpperCase()}</span>
}

export function CompanyName({ suffix = '', businessId, by }: { suffix?: string; businessId?: string | null; by?: BrandBy }) {
  const b = useCompanyBrand(businessId, by)
  return <>{b.name ? b.name + suffix : suffix.trim()}</>
}
