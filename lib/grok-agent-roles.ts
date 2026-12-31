// Which Grok role answers for each AI staff member, matched on their job role.
// Shared by the Ask Grok panel and the Agent Pool so both pick the same role.
// Anything not matched uses the general assistant.
export function grokRoleForJob(jobRole: string | null | undefined): string {
  const j = String(jobRole || '').toLowerCase()
  if (j.includes('executive intelligence')) return 'father'
  if (j === 'operations') return 'son'
  if (j.includes('watchman')) return 'holy_ghost'
  if (j.includes('chief operating') || j === 'coo') return 'coo'
  if (j.includes('oversight')) return 'oversight'
  if (j.includes('marketing')) return 'marketing'
  if (j.includes('leasing') || j.includes('tenant relations')) return 'leasing'
  if (j.includes('legal') || j.includes('contracts')) return 'legal'
  if (j.includes('people') || j.includes('careers')) return 'people'
  if (j.includes('development')) return 'developments'
  if (j.includes('it &') || j.includes('systems')) return 'it_systems'
  if (j.includes('operations manager')) return 'executive_assistant'
  if (j.includes('property manager') || j.includes('property management')) return 'property_manager'
  if (j.includes('finance') || j.includes('tax')) return 'finance_director'
  if (j.includes('acquisition')) return 'acquisitions'
  if (j.includes('executive assistant')) return 'executive_assistant'
  if (j.includes('risk') || j.includes('compliance')) return 'risk_compliance'
  if (j.includes('deal analyst')) return 'deal_analyst'
  if (j.includes('receptionist')) return 'receptionist'
  return 'general'
}
