// NOVOURQ CYBER business plan numbers in one place: the service price list, the growth milestones and the accreditation roadmap.
// Prices are STARTING prices for quotes, not fixed: final quotes depend on size, locations and third-party licence costs.
export type Service = { id: string; name: string; kind: 'monitoring' | 'pentest' | 'consultancy' | 'compliance' | 'other'; fee: number; billing: 'one_off' | 'monthly' }
export const CATALOGUE: Service[] = [
  { id: 'basic', name: 'Basic security assessment', kind: 'consultancy', fee: 250, billing: 'one_off' },
  { id: 'web', name: 'Website vulnerability assessment', kind: 'pentest', fee: 450, billing: 'one_off' },
  { id: 'ext', name: 'External penetration test', kind: 'pentest', fee: 1500, billing: 'one_off' },
  { id: 'int', name: 'Internal network assessment', kind: 'pentest', fee: 1500, billing: 'one_off' },
  { id: 'cloud', name: 'Cloud security assessment', kind: 'pentest', fee: 750, billing: 'one_off' },
  { id: 'workshop', name: 'Employee security workshop', kind: 'consultancy', fee: 350, billing: 'one_off' },
  { id: 'enterprise', name: 'Enterprise managed security (from)', kind: 'monitoring', fee: 1250, billing: 'monthly' },
]
export const MILESTONES: { label: string; target: number; metric: 'paying' | 'recurring' | 'mrr' | 'clients'; money?: boolean }[] = [
  { label: 'First paying customer', target: 1, metric: 'paying' },
  { label: 'First recurring customers', target: 5, metric: 'recurring' },
  { label: 'Monthly recurring revenue', target: 2000, metric: 'mrr', money: true },
  { label: 'Established customer base', target: 15, metric: 'clients' },
  { label: 'Monthly recurring revenue', target: 8000, metric: 'mrr', money: true },
]
export const ROADMAP: { title: string; note: string }[] = [
  { title: 'Cyber Essentials (early priority)', note: 'A recognised UK baseline for our own business security, covering five core technical controls.' },
  { title: 'Cyber Essentials Plus', note: 'Independent technical verification of the Cyber Essentials controls.' },
  { title: 'ISO/IEC 27001 readiness', note: 'International information security standard. Consider when the customer base and internal processes mature.' },
  { title: 'CREST membership/accreditation', note: 'Investigate when we have an experienced penetration-testing team and want to compete for more demanding work.' },
]
