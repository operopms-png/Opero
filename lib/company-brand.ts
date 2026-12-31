import { serviceClient } from '@/lib/admin-auth'

// A company's own name and logo, from Settings → Invoice settings (the one place every company sets its own).
// Used by pages their staff, owners and tenants see, so one company never shows another's details.
export type CompanyBrand = { name: string; logo: string }

export async function getCompanyBrand(businessId: string): Promise<CompanyBrand> {
  const { data } = await serviceClient.from('invoice_settings').select('company_name, logo_url').eq('business_id', businessId).maybeSingle()
  const name = String(data?.company_name ?? '').trim()
  const logo = String(data?.logo_url ?? '').trim()
  return { name, logo }
}
