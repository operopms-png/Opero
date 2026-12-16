'use client'
// My Money → Spending → Import statement. Drop in one or more bank or card statement CSVs: the portal finds the
// columns, skips money in, transfers and card payments, tidies names, picks categories and skips anything already
// added. A preview comes first (nothing is saved), then one button imports it, and an Undo stays on screen.
import React, { useRef, useState } from 'react'
import { C, Modal, btn, input, label } from '../crm/Page'
import { ownerFetch } from '../../lib/platform-fetch'
import { money } from '../../lib/owner-money-calc'

const CURS = ['GBP', 'USD', 'JMD', 'EUR', 'AED', 'CAD']
type Prev = { file: string; read: string; direction: string; warnings: string[]; from: string; to: string; counts: Record<string, number>; totals: Record<string, number>; categories: Record<string, number>; sample: { date: string; merchant: string; category: string; amount: number; currency: string }[] }
type Item = { name: string; text: string; flip: boolean; busy: boolean; prev?: Prev; error?: string }
type Done = { file: string; inserted: number; batch?: string; undone?: boolean; error?: string }
const dfmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function StatementImport({ base, onClose, onChanged }: { base: string; onClose: () => void; onChanged: () => void }) {
  const [cur, setCur] = useState(base)
  const [lbl, setLbl] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Done[] | null>(null)
  const [drag, setDrag] = useState(false)
  const pick = useRef<HTMLInputElement>(null)

  const run = async (it: Item, currency: string, commit = false) => {
    const r = await ownerFetch('/api/platform/money/import', { method: 'POST', body: JSON.stringify({ text: it.text, filename: it.name, currency, flip: it.flip, label: lbl || undefined, commit }) })
    return r
  }
  // Read the given items (default all) through the server preview. Items with no text (too big) keep their message.
  const previewAll = async (list: Item[], currency: string, only?: number[]) => {
    const out = [...list]
    for (let i = 0; i < out.length; i++) {
      if (only && !only.includes(i)) continue
      if (!out[i].text) { out[i] = { ...out[i], busy: false }; continue }
      const r = await run(out[i], currency)
      out[i] = r.ok ? { ...out[i], busy: false, prev: r.data, error: undefined } : { ...out[i], busy: false, prev: undefined, error: r.data?.error || 'Could not read that file.' }
      setItems([...out])
    }
    setItems([...out])
  }
  const addFiles = async (files: FileList | File[]) => {
    const fresh: Item[] = []
    for (const f of Array.from(files)) {
      if (f.size > 3_000_000) { fresh.push({ name: f.name, text: '', flip: false, busy: false, error: 'That file is too big. Download a shorter period, for example 12 months.' }); continue }
      fresh.push({ name: f.name, text: await f.text(), flip: false, busy: true })
    }
    const list = [...items, ...fresh]
    setItems(list)
    await previewAll(list, cur, fresh.map((_, k) => items.length + k))
  }
  const flip = async (i: number) => {
    const list = items.map((x, k) => (k === i ? { ...x, flip: !x.flip, busy: true } : x))
    setItems(list); await previewAll(list, cur, [i])
  }
  const changeCur = async (c: string) => { setCur(c); if (items.length) { const list = items.map(x => ({ ...x, busy: !!x.text })); setItems(list); await previewAll(list, c) } }
  const remove = (i: number) => setItems(items.filter((_, k) => k !== i))

  const newTotal = items.reduce((s, x) => s + (x.prev?.counts.new || 0), 0)
  const commit = async () => {
    setBusy(true)
    const res: Done[] = []
    for (const it of items) {
      if (!it.prev || !it.prev.counts.new) continue
      const r = await run(it, cur, true)
      res.push(r.ok ? { file: it.name, inserted: r.data.inserted || 0, batch: r.data.batch } : { file: it.name, inserted: r.data?.inserted || 0, batch: r.data?.batch, error: r.data?.error || 'Could not save that file.' })
    }
    setBusy(false); setDone(res); onChanged()
  }
  const undo = async (b: string) => {
    const r = await ownerFetch(`/api/platform/money?kind=import&id=${b}`, { method: 'DELETE' })
    if (r.ok) { setDone((done || []).map(d => (d.batch === b ? { ...d, undone: true } : d))); onChanged() }
  }

  const card: React.CSSProperties = { border: '1px solid ' + C.border, borderRadius: 8, padding: '12px 14px', background: '#fff' }
  const chip: React.CSSProperties = { fontSize: 12, padding: '2px 8px', borderRadius: 10, background: '#F5F6F8', color: C.muted, whiteSpace: 'nowrap' }

  if (done) return (
    <Modal title="Import finished" onClose={onClose} width={560}>
      <div style={{ display: 'grid', gap: 10 }}>
        {done.length === 0 && <div style={{ fontSize: 14, color: C.muted }}>Nothing new to add. Everything in those files was already in My Money.</div>}
        {done.map((d, i) => (
          <div key={i} style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: C.ink, overflowWrap: 'anywhere' }}>{d.file}</div>
              <div style={{ fontSize: 13, color: d.error ? C.red : C.muted }}>{d.error ? d.error : d.undone ? 'Import undone. Those items are gone again.' : `${d.inserted} item${d.inserted === 1 ? '' : 's'} added to Spending.`}</div>
            </div>
            {d.batch && !d.undone && d.inserted > 0 && <button style={btn('ghost', true)} onClick={() => undo(d.batch!)}>Undo this import</button>}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12.5, color: C.faint, marginTop: 12, lineHeight: 1.5 }}>Your file was read and then dropped. Only the tidy rows are saved, and only your login can see them.</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}><button style={btn('gold')} onClick={onClose}>Done</button></div>
    </Modal>
  )

  return (
    <Modal title="Import a statement" onClose={onClose} width={680}>
      <div style={{ fontSize: 13.5, color: C.muted, lineHeight: 1.55, marginBottom: 14 }}>Download a statement as a <strong>CSV</strong> from your banking app or website (any UK or Jamaican bank, current account or card) and drop it here. I find the columns, skip money coming in, transfers and card payments, tidy the names and pick categories. You see a preview before anything is saved.</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ flex: '1 1 160px' }}><label style={label}>Currency of the statement</label><select style={input} value={cur} onChange={e => changeCur(e.target.value)}>{CURS.map(c => <option key={c}>{c}</option>)}</select></div>
        <div style={{ flex: '2 1 240px' }}><label style={label}>Card or account name (optional)</label><input style={input} placeholder="for example Barclaycard" value={lbl} onChange={e => setLbl(e.target.value)} /></div>
      </div>
      <div
        onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files) }}
        onClick={() => pick.current?.click()}
        style={{ border: '2px dashed ' + (drag ? C.brown : C.border), background: drag ? C.cream : '#FAFBFC', borderRadius: 8, padding: '22px 16px', textAlign: 'center', cursor: 'pointer', marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>Drop statement files here, or press to choose</div>
        <div style={{ fontSize: 12.5, color: C.muted, marginTop: 4 }}>CSV files, as many as you like. Re-uploading the same statement is safe: anything already added is skipped.</div>
        <input ref={pick} type="file" multiple accept=".csv,.txt,text/csv,text/plain" style={{ display: 'none' }} onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = '' }} />
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        {items.map((it, i) => (
          <div key={i} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: C.ink, overflowWrap: 'anywhere' }}>{it.name}</div>
              <button style={btn('ghost', true)} onClick={() => remove(i)}>Remove</button>
            </div>
            {it.busy && <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>Reading…</div>}
            {it.error && !it.busy && <div style={{ fontSize: 13, color: C.red, marginTop: 6 }}>{it.error}</div>}
            {it.prev && !it.busy && <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
                <span style={{ ...chip, background: C.cream, color: C.gold, fontWeight: 600 }}>{it.prev.counts.new} new</span>
                {it.prev.counts.alreadyImported > 0 && <span style={chip}>{it.prev.counts.alreadyImported} already imported</span>}
                {it.prev.counts.alreadyAddedByHand > 0 && <span style={chip}>{it.prev.counts.alreadyAddedByHand} you had added by hand</span>}
                {it.prev.counts.alreadyFromEmail > 0 && <span style={chip}>{it.prev.counts.alreadyFromEmail} already read from your email</span>}
                {it.prev.counts.moneyIn > 0 && <span style={chip}>{it.prev.counts.moneyIn} money in skipped</span>}
                {it.prev.counts.payments > 0 && <span style={chip}>{it.prev.counts.payments} card or loan payments skipped</span>}
                {it.prev.counts.transfers > 0 && <span style={chip}>{it.prev.counts.transfers} transfers skipped</span>}
                {it.prev.counts.unreadable > 0 && <span style={chip}>{it.prev.counts.unreadable} unreadable rows</span>}
              </div>
              {it.prev.counts.new > 0 && <div style={{ fontSize: 13.5, color: C.ink, marginBottom: 6 }}>{Object.entries(it.prev.totals).map(([c, v]) => money(v, c)).join(' and ')} of spending, {dfmt(it.prev.from)} to {dfmt(it.prev.to)}.</div>}
              <div style={{ fontSize: 12.5, color: C.faint, lineHeight: 1.5 }}>{it.prev.read}{it.prev.warnings.length ? ' ' + it.prev.warnings.join(' ') : ''}</div>
              {it.prev.sample.length > 0 && (
                <div style={{ overflowX: 'auto', marginTop: 8 }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}><tbody>
                  {it.prev.sample.map((s, k) => <tr key={k} style={{ borderTop: '1px solid ' + C.row }}>
                    <td style={{ padding: '5px 8px 5px 0', whiteSpace: 'nowrap', color: C.muted }}>{new Date(s.date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
                    <td style={{ padding: '5px 8px', fontWeight: 500 }}>{s.merchant}</td><td style={{ padding: '5px 8px', color: C.muted }}>{s.category}</td>
                    <td style={{ padding: '5px 0 5px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>{money(s.amount, s.currency)}</td></tr>)}
                </tbody></table>{it.prev.counts.new > it.prev.sample.length && <div style={{ fontSize: 12, color: C.faint, marginTop: 4 }}>and {it.prev.counts.new - it.prev.sample.length} more</div>}</div>)}
              <div style={{ marginTop: 8 }}><button style={{ ...btn('ghost', true) }} onClick={() => flip(i)}>Looks the wrong way round? Swap spending and money in</button></div>
            </>}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: C.faint, margin: '14px 0 0', lineHeight: 1.5 }}>Card payments are skipped so one purchase is never counted twice. Log what you pay towards a card under Debts. Importing does not change a card's balance there.</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button style={btn('ghost')} onClick={onClose}>Cancel</button>
        <button style={{ ...btn('gold'), opacity: busy || !newTotal ? 0.5 : 1 }} disabled={busy || !newTotal} onClick={commit}>{busy ? 'Importing…' : newTotal ? `Import ${newTotal} item${newTotal === 1 ? '' : 's'}` : 'Nothing new to import'}</button>
      </div>
    </Modal>
  )
}
