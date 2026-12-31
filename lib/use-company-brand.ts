'use client'
import { useEffect, useState } from 'react'

// The company's own name and logo for page headers. Blank until loaded, never another company's.
// Pass the business id on pages a tenant or owner sees; leave it out for staff pages.
export type BrandBy = { join?: string; property?: string }
export function useCompanyBrand(businessId?: string | null, by?: BrandBy) {
  const [b, setB] = useState<{ name: string; logo: string }>({ name: '', logo: '' })
  useEffect(() => {
    let live = true
    const qs = new URLSearchParams(); if (businessId) qs.set('business', businessId); if (by?.join) qs.set('join', by.join); if (by?.property) qs.set('property', by.property)
    fetch('/api/company-brand' + (qs.toString() ? `?${qs}` : '')).then(r => r.json()).then(d => { if (live) setB({ name: d?.name || '', logo: d?.logo || '' }) }).catch(() => {})
    return () => { live = false }
  }, [businessId, by?.join, by?.property])
  return b
}
