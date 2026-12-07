'use client'
// Developments → Investment Ladder: the 7-level property investment ladder, one level opens at a time.
// Reference content (a strategy guide), not company data, so there is nothing to save and every company sees the same ladder.
import { useState } from 'react'

type Level = { n: number; title: string; outcome: string[]; look?: [string, string[]]; potential?: [string, string[]]; before?: string[]; avoid?: string[] }

export const LADDER: Level[] = [
  { n: 1, title: 'One-bed flat into two-bed flat', outcome: ['Reconfigure the layout (e.g. move kitchen)', 'Add a second bedroom and increase value (e.g. £330k → £450k)'] },
  { n: 2, title: 'Two-bed house into three-bed house', outcome: ['Relocate bathroom and reconfigure', 'Add a third bedroom and refinance (e.g. £97.5k → £160k, refi at £120k)'] },
  { n: 3, title: 'One house into two flats', outcome: ['Use separate entrances', 'Two self-contained flats (e.g. £265k + £69k → £410k, £21k per flat)'] },
  { n: 4, title: 'Mixed-use property into four flats', outcome: ['Change of use and reconfiguration', 'Create four one-bed flats (e.g. £600k → £1.12m)'],
    look: ['What to look for', ['Clinics, offices or shops with residential space', 'Locations with strong demand for flats', 'Underused buildings with scope to reconfigure']],
    potential: ['Conversion potential', ['Space for compliant self-contained flats', 'Natural light and practical access to each unit', 'Scope to extend if justified by the numbers']] },
  { n: 5, title: 'Large house into five flats', outcome: ['Major conversion and extension', 'Create five self-contained flats (e.g. £700k → £1.55m)'],
    look: ['What to look for', ['Large houses in established residential areas', 'Strong demand for smaller, affordable homes', 'Generous plots with scope to extend']],
    potential: ['Conversion potential', ['Compare conversion with demolition and rebuild', 'Efficient layouts with good daylight and access', 'Space for parking, bins and outdoor amenity']],
    before: ['Check planning, structure and title restrictions', 'Budget for utilities, fire safety and acoustics', 'Test GDV, finance, contingency and exit options'],
    avoid: ['Overdevelopment of the plot', 'Expensive structural work without enough uplift', 'Relying on optimistic values or build costs'] },
  { n: 6, title: 'Three-bed house into five-bed house', outcome: ['Extend over garage / kitchen', 'Increase value (e.g. £610k → £850k–£900k)'],
    look: ['What to look for', ['Three-bed houses in desirable family areas', 'Attached garage or scope for a side extension', 'Evidence of demand for larger family homes']],
    potential: ['Extension potential', ['Look for neighbouring over-garage extensions', 'Space for two extra bedrooms and suitable access', 'Retain a balanced layout and adequate parking']],
    before: ['Check planning, covenants and structural capacity', 'Obtain current build quotes and five-bed values', 'Test sale and refinance options after all costs'],
    avoid: ['Extensions that exceed the local price ceiling', 'Assuming existing foundations can take the load', 'Buying on projected value alone'] },
  { n: 7, title: 'House with development land', outcome: ['Build one or two additional homes', 'Unlock higher land value'],
    look: ['What to look for', ['Corner plots or houses with large gardens', 'Land with potential for one or two extra homes', 'Strong local demand for the proposed homes']],
    potential: ['Development potential', ['Independent access and practical plot boundaries', 'Enough space for privacy, parking and gardens', 'Retain a marketable original house and garden']],
    before: ['Check planning policy, covenants and access rights', 'Assess trees, drainage, utilities and site constraints', 'Allow for lost house value, build costs and finance'],
    avoid: ['Assuming a large garden guarantees permission', 'Land with no viable independent access', 'Paying for development value before consent'] },
]
const FRAMEWORK = ['Identify demand', 'Buy below market value', 'Refurbish / reconfigure', 'Add value', 'Two exit strategies (Sell, or Refinance & Hold)', 'Recycle capital & scale up']
const NAVY = '#182D5E'

function Box({ title, items, bad }: { title: string; items: string[]; bad?: boolean }) {
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-2)', minWidth: 0 }}>
      <div style={{ padding: '9px 14px', borderBottom: '1px solid var(--border)', background: 'var(--bg)', borderRadius: '6px 6px 0 0', fontSize: 11, fontWeight: 600, letterSpacing: '.09em', textTransform: 'uppercase', color: 'var(--text-2)' }}>{title}</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map(i => (
          <li key={i} style={{ display: 'grid', gridTemplateColumns: '16px 1fr', gap: 6, fontSize: 13, lineHeight: 1.4, color: 'var(--text-1)' }}>
            <span style={{ color: bad ? 'var(--red)' : 'var(--green)', fontWeight: 700 }}>{bad ? '✕' : '✓'}</span>{i}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function InvestmentLadder() {
  const [open, setOpen] = useState<number>(1)
  const lv = LADDER.find(l => l.n === open)
  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingBottom: 10, marginBottom: 12, borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-3)' }}>The Property Investment Ladder · 7 levels from starter investments to larger developments</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 6 }}>
        {LADDER.map(l => {
          const on = l.n === open
          return (
            <button key={l.n} onClick={() => setOpen(on ? 0 : l.n)} aria-expanded={on}
              style={{ display: 'grid', gridTemplateColumns: '30px 96px 1fr', alignItems: 'center', gap: 14, textAlign: 'left', width: '100%', cursor: 'pointer', font: 'inherit', color: 'var(--text-1)', background: on ? 'var(--bg)' : 'var(--bg-2)', border: '1px solid ' + (on ? NAVY : 'var(--border)'), borderLeft: '3px solid ' + (on ? NAVY : 'var(--border)'), borderRadius: 6, padding: '10px 14px' }}>
              <span style={{ width: 28, height: 28, borderRadius: '50%', background: NAVY, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600 }}>{l.n}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/ladder/level-${l.n}.jpg`} alt="" width={96} height={44} style={{ width: 96, height: 44, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--border)' }} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{l.title}</span>
                <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{l.outcome[l.outcome.length - 1]}</span>
              </span>
            </button>
          )
        })}
      </div>
      {lv && (
        <div style={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderTop: `3px solid ${NAVY}`, borderRadius: 6, padding: 18, margin: '14px 0' }}>
          <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-1)' }}>Level {lv.n}: {lv.title}</div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.1em', color: 'var(--text-3)', margin: '2px 0 14px' }}>OUTCOME</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px', borderRadius: 6, background: 'var(--bg)', border: '1px solid var(--border)', marginBottom: 14, fontSize: 13, color: 'var(--text-1)' }}>
            {lv.outcome.map(o => <div key={o}>{o}</div>)}
          </div>
          {lv.look ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
              <Box title={lv.look[0]} items={lv.look[1]} />
              {lv.potential && <Box title={lv.potential[0]} items={lv.potential[1]} />}
              {lv.before && <Box title="Before making an offer" items={lv.before} />}
              {lv.avoid && <Box title="What I prefer to avoid" items={lv.avoid} bad />}
            </div>
          ) : <div style={{ fontSize: 13, color: 'var(--text-3)' }}>Buying criteria for this level have not been added yet.</div>}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 6px', alignItems: 'center', padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-2)', fontSize: 12 }}>
        <b style={{ fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-3)', marginRight: 8 }}>The framework</b>
        {FRAMEWORK.map((f, i) => <span key={f} style={{ color: 'var(--text-1)', fontWeight: 500 }}>{f}{i < FRAMEWORK.length - 1 && <span style={{ color: 'var(--text-3)', margin: '0 0 0 6px' }}>→</span>}</span>)}
      </div>
    </div>
  )
}
