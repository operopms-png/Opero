'use client'
// NOVOURQ Commerce: eBay dropshipping for NOVOURQ's own company only. Same access as Fleet and Rides (view only, full or none,
// set in Settings → Team Management; the database enforces it too).
import { useEffect, useState } from 'react'
import ModuleTabStrip from '@/components/ModuleTabStrip'
import RecordTab from '@/components/pm/RecordTab'
import CommerceDashboard from '@/components/commerce/CommerceDashboard'
import { ImportResearch, Activity } from '@/components/commerce/CommerceAuto'
import { supabase, getAccountId } from '@/lib/supabase'
import { useFleetAccess } from '@/lib/fleet-access'
import { DEFAULT_RULES, type Rules } from '@/lib/commerce-pricing'
import { COMMERCE_PRODUCTS, COMMERCE_ORDERS, COMMERCE_SUPPLIERS } from '@/lib/commerce-record-tabs'

const GROUPS = [
  { label: 'OVERVIEW', items: ['Dashboard'] },
  { label: 'SELLING', items: ['Products', 'Orders'] },
  { label: 'AUTOMATION', items: ['Import and Research', 'Activity'] },
  { label: 'SOURCING', items: ['Suppliers', 'Pricing Rules'] },
]
const TEXT: Record<string, string> = {
  Dashboard: 'Sales and profit this month, orders waiting to be placed with the supplier, orders that need a person, and products that have gone out of stock or fallen below your minimum profit.',
  Products: 'Everything you sell on eBay: where it comes from (Wholesale or Amazon, switchable per product), what it costs you, what it sells at and the profit after eBay fees.',
  Orders: 'Each eBay sale and its journey: To order, Ordered, Shipped, Delivered. Profit is the sale less eBay fees and the supplier cost.',
  'Import and Research': 'Paste supplier SKUs or Amazon ASINs. Research shows what each would earn on eBay UK today; Import creates the products as drafts with cost, stock, title and images filled in.',
  Activity: 'What the automation has done: prices and stock changes, listings, new orders, supplier orders and tracking sent to eBay.',
  Suppliers: 'The wholesale suppliers you buy from, how to reach them and how long they take to dispatch.',
  'Pricing Rules': 'Your default markup, eBay fee and minimum profit, and the automation switches: pause on no stock, reprice when cost changes, order from suppliers by email.',
}

function Rules_({ userId, rules, readOnly, onSaved }: { userId: string; rules: Rules; readOnly: boolean; onSaved: (r: Rules) => void }) {
  const [f, setF] = useState({ ...rules })
  const [msg, setMsg] = useState('')
  const [sw, setSw] = useState({ auto_pause_out_of_stock: true, auto_reprice: false, auto_order: false, max_auto_order_value: 50 })
  useEffect(() => { supabase.from('commerce_settings').select('auto_pause_out_of_stock,auto_reprice,auto_order,max_auto_order_value').eq('user_id', userId).maybeSingle().then(({ data }) => { if (data) setSw({ auto_pause_out_of_stock: !!data.auto_pause_out_of_stock, auto_reprice: !!data.auto_reprice, auto_order: !!data.auto_order, max_auto_order_value: Number(data.max_auto_order_value) }) }) }, [userId])
  const toggle = (k: 'auto_pause_out_of_stock' | 'auto_reprice' | 'auto_order', label: string) => (
    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: '#344054', lineHeight: 1.4 }}>
      <input type="checkbox" disabled={readOnly} checked={sw[k]} onChange={e => setSw({ ...sw, [k]: e.target.checked })} style={{ marginTop: 3 }} />{label}
    </label>
  )
  const field = (k: keyof Rules, label: string) => (
    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#344054' }}>{label}
      <input type="number" disabled={readOnly} value={f[k]} onChange={e => setF({ ...f, [k]: Number(e.target.value) })}
        style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 11px', border: '1px solid #D0D5DD', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' }} />
    </label>
  )
  async function save() {
    const { error } = await supabase.from('commerce_settings').upsert({ user_id: userId, default_markup_pct: f.default_markup_pct, default_ebay_fee_pct: f.default_ebay_fee_pct, min_profit: f.min_profit, ...sw, updated_at: new Date().toISOString() })
    if (error) { setMsg(error.message); return }
    setMsg('Saved'); onSaved(f)
  }
  return (
    <div style={{ padding: '20px 28px', maxWidth: 460, display: 'grid', gap: 14 }}>
      {field('default_markup_pct', 'Default markup on cost (%)')}
      {field('default_ebay_fee_pct', 'Default eBay fee (% of sell price)')}
      {field('min_profit', 'Minimum profit per sale (£)')}
      {toggle('auto_pause_out_of_stock', 'Pause a listing when the supplier is out of stock, and restore it when it is back')}
      {toggle('auto_reprice', 'Reprice automatically when the supplier cost changes (pauses the listing if profit would fall below the minimum)')}
      {toggle('auto_order', 'Order from suppliers by email when an eBay order arrives (Email suppliers only, never Amazon)')}
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#344054' }}>Largest order to place without asking (£)
        <input type="number" disabled={readOnly} value={sw.max_auto_order_value} onChange={e => setSw({ ...sw, max_auto_order_value: Number(e.target.value) })} style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 11px', border: '1px solid #D0D5DD', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' }} />
      </label>
      {!readOnly && <button onClick={save} style={{ padding: '10px 16px', background: '#1D4E89', color: '#fff', border: 0, borderRadius: 8, fontWeight: 600, cursor: 'pointer', width: 'fit-content' }}>Save rules</button>}
      {msg && <div style={{ fontSize: 13, color: '#475467' }}>{msg}</div>}
    </div>
  )
}

export default function CommercePage() {
  const access = useFleetAccess()
  const [tab, setTab] = useState('Dashboard')
  const [acct, setAcct] = useState('')
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [rules, setRules] = useState<Rules>(DEFAULT_RULES)
  useEffect(() => {
    if (!access || access === 'none') return
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const id = await getAccountId(user)
      setAcct(id)
      const [s, r] = await Promise.all([
        supabase.from('commerce_suppliers').select('id,name').eq('user_id', id),
        supabase.from('commerce_settings').select('default_markup_pct,default_ebay_fee_pct,min_profit').eq('user_id', id).maybeSingle(),
      ])
      setSuppliers(s.data ?? [])
      if (r.data) setRules({ default_markup_pct: Number(r.data.default_markup_pct), default_ebay_fee_pct: Number(r.data.default_ebay_fee_pct), min_profit: Number(r.data.min_profit) })
    })()
  }, [access, tab])
  if (access === null) return <div style={{ padding: 24, color: '#667085' }}>Loading…</div>
  if (access === 'none') return <div style={{ padding: 32, color: '#475467' }}>You do not have access to this page. Ask an admin.</div>
  const ro = access === 'view'
  const rt = (cfg: any, parents: any[]) => <RecordTab key={tab} cfg={cfg} userId={acct} properties={parents} readOnly={ro} />
  return (
    <div>
      <ModuleTabStrip module="commerce" current={tab} groups={GROUPS} onSelect={setTab} />
      <div style={{ padding: '22px 28px', background: 'linear-gradient(135deg,#EAF3FC,#C9DEF3)', borderBottom: '1px solid #C9DEF3' }}>
        <h1 style={{ fontSize: 26, fontWeight: 500, color: '#1D4E89', margin: '0 0 2px' }}>{tab}</h1>
        <div style={{ fontSize: 13, color: '#4A6F98', maxWidth: 760, lineHeight: 1.5 }}>{TEXT[tab]}{ro ? ' You have view only access.' : ''}</div>
      </div>
      {tab === 'Dashboard' && <CommerceDashboard userId={acct} rules={rules} go={setTab} />}
      {tab === 'Products' && rt(COMMERCE_PRODUCTS(rules), suppliers)}
      {tab === 'Orders' && rt(COMMERCE_ORDERS, [])}
      {tab === 'Suppliers' && rt(COMMERCE_SUPPLIERS, [])}
      {tab === 'Import and Research' && <ImportResearch suppliers={suppliers} readOnly={ro} />}
      {tab === 'Activity' && acct && <Activity userId={acct} readOnly={ro} />}
      {tab === 'Pricing Rules' && acct && <Rules_ userId={acct} rules={rules} readOnly={ro} onSaved={setRules} />}
    </div>
  )
}
