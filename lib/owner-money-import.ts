// My Money: reads a bank or credit-card statement CSV with no setup. It finds the date, description and amount
// columns by itself (UK banks, Jamaican banks, card issuers), works out which way "spending" runs, skips money in,
// transfers and card payments, tidies the merchant name and picks a category. Pure functions only (no database,
// no network), so the preview and the import always agree. The uploaded file itself is never stored.
import { CATEGORIES, curOk } from './owner-money-calc'

export type ImportRow = { date: string; amount: number; currency: string; merchant: string; category: string; note: string | null; key: string }
export type ImportSkipped = { moneyIn: number; payments: number; transfers: number; zero: number; unreadable: number }
export type ImportResult = {
  rows: ImportRow[]
  skipped: ImportSkipped
  read: string // plain-English line: which columns were used and which way spending runs
  direction: 'negative' | 'positive' | 'columns'
  warnings: string[]
  error?: string
}

// ---------- CSV ----------
export function parseCsv(input: string): string[][] {
  const t = String(input || '').replace(/^﻿/, '')
  const lines = t.split(/\r?\n/).filter(l => l.trim()).slice(0, 8)
  const count = (c: string) => lines.reduce((s, l) => s + (l.split(c).length - 1), 0)
  const delim = ([',', ';', '\t', '|'] as const).map(c => [c, count(c)] as const).sort((a, b) => b[1] - a[1])[0][0]
  const out: string[][] = []
  let row: string[] = [], cur = '', q = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += ch }
    else if (ch === '"' && cur === '') q = true
    else if (ch === delim) { row.push(cur); cur = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++
      row.push(cur); cur = ''
      if (row.some(c => c.trim() !== '')) out.push(row)
      row = []
    } else cur += ch
  }
  row.push(cur)
  if (row.some(c => c.trim() !== '')) out.push(row)
  return out.map(r => r.map(c => c.trim()))
}

// ---------- dates ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
function ymd(y: number, m: number, d: number): string | null {
  if (!(y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1) return null
  return dt.toISOString().slice(0, 10)
}
function parseDate(s: string, order: 'dmy' | 'mdy'): string | null {
  const t = String(s || '').trim(); if (!t) return null
  let m = t.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/); if (m) return ymd(+m[1], +m[2], +m[3])
  m = t.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2}|\d{4})\b/)
  if (m) { const a = +m[1], b = +m[2]; let y = +m[3]; if (y < 100) y += 2000; return order === 'dmy' ? ymd(y, b, a) : ymd(y, a, b) }
  m = t.match(/^(\d{1,2})[ \-\/.]([A-Za-z]{3,9})[ \-\/.,]*(\d{2}|\d{4})\b/)
  if (m) { const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; let y = +m[3]; if (y < 100) y += 2000; if (mo) return ymd(y, mo, +m[1]) }
  m = t.match(/^([A-Za-z]{3,9})[ \-\/.]+(\d{1,2})[ ,\-\/.]+(\d{4})\b/)
  if (m) { const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; if (mo) return ymd(+m[3], mo, +m[2]) }
  return null
}
function dateOrder(cells: string[]): 'dmy' | 'mdy' {
  let first12 = false, second12 = false
  for (const c of cells) {
    const m = String(c).trim().match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ]\d{2,4}\b/); if (!m) continue
    if (+m[1] > 12) first12 = true
    if (+m[2] > 12) second12 = true
  }
  return second12 && !first12 ? 'mdy' : 'dmy' // UK order unless the data says otherwise
}

// ---------- amounts ----------
function parseAmt(s: string): number | null {
  let t = String(s ?? '').trim(); if (!t) return null
  let neg = false
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1) }
  t = t.replace(/[A-Za-z£$€\s]/g, '')
  if (/^-?\d+,\d{2}$/.test(t)) t = t.replace(',', '.') // 12,50
  t = t.replace(/,/g, '')
  if (/-$/.test(t)) { neg = true; t = t.slice(0, -1) }
  if (t === '' || t === '-' || t === '.') return null
  const n = Number(t); if (!Number.isFinite(n)) return null
  return neg ? -Math.abs(n) : n
}

// ---------- merchant and category ----------
const PREFIX = /^(card payment to|card purchase|card transaction|debit card purchase|direct debit payment to|direct debit to|direct debit|standing order to|standing order|faster payment to|faster payment|bill payment to|bill payment|online payment to|online payment|payment to|purchase at|purchase|pos|vis|crv|dd|so|fpo|fpi|bgc|dr|deb|cpt|\)\)\))\s+/i
export function cleanMerchant(desc: string): string {
  let s = String(desc || '').replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 2; i++) s = s.replace(PREFIX, '')
  s = s.replace(/\b(on|dated)\s+\d{1,2}[ \-\/][A-Za-z0-9]{2,9}([ \-\/]\d{2,4})?\b.*$/i, '')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/g, '')
    .replace(/\*{2,}\d*|x{3,}\d{2,}|\b\d{12,}\b/gi, '')
    .replace(/\s+(gb|gbr|uk|ltd|limited)\s*$/i, '')
    .replace(/[\s,.\-:;*#]+$/g, '').replace(/^[\s,.\-:;*#]+/g, '').trim()
  if (!s) s = String(desc || '').trim()
  if (s === s.toUpperCase() && /[A-Z]/.test(s)) s = s.toLowerCase().replace(/(^|[\s\-\/&(])([a-z])/g, (_m, p, c) => p + c.toUpperCase())
  return s.slice(0, 60)
}

const RULES: [string, RegExp][] = [
  ['Food', /uber\s*\*?\s*eats|deliveroo|just\s*eat|tesco|sainsbury|asda|morrisons|aldi|lidl|waitrose|co-?op\b|iceland|ocado|m&s\s*food|marks\s*&?\s*spencer.*food|mcdonald|kfc|burger\s*king|greggs|pret\b|starbucks|costa\b|nando|domino|pizza|restaurant|cafe|café|coffee|bakery|supermarket|takeaway|grocer|hi-?lo|megamart|progressive|fontana|wingstop|subway|wagamama|five guys/i],
  ['Subscriptions', /netflix|spotify|disney\s*\+?|disneyplus|prime\s*video|amazon\s*prime|apple\.com\/bill|itunes|icloud|google\s*\*?\s*(one|storage|play|youtube)|youtube\s*(premium|music)|microsoft\s*(365|office)|adobe|openai|chatgpt|anthropic|claude\.ai|notion|dropbox|github|netlify|supabase|vercel|canva|zoom\.us|slack|audible|patreon|now\s*tv|dazn|paramount|subscription|membership/i],
  ['Travel', /airbnb|booking\.com|hotels?\.com|expedia|ryanair|easyjet|british\s*airways|jet2|emirates|flydubai|wizz|airline|airways|airport|trip\.com|jetblue|caribbean\s*air|hotel|hostel|resort|trainline|eurostar|skyscanner|kayak|\btui\b|virgin\s*atlantic/i],
  ['Transport', /\btfl\b|transport\s*for\s*london|uber(?!\s*\*?\s*eats)|\bbolt\b|\bshell\b|\bbp\b|esso|texaco|total\s*energies|rubis|petrol|fuel|parking|\bncp\b|ringgo|justpark|national\s*rail|avanti|lner|gwr|dvla|\bmot\b|halfords|car\s*wash|taxi|toll|oyster|congestion|ulez|tyre/i],
  ['Shopping', /amazon|amzn|ebay|etsy|aliexpress|argos|ikea|b&q|screwfix|wickes|currys|asos|\bnext\b|h&m|zara|primark|john\s*lewis|temu|shein|boohoo|very\.co|tk\s*maxx|sports\s*direct|jd\s*sports|apple\s*store|\bapple\b(?!\.com\/bill)/i],
  ['Health', /pharmacy|boots\b|superdrug|\bnhs\b|dentist|dental|optician|specsavers|vision\s*express|gym|puregym|the\s*gym|david\s*lloyd|doctor|hospital|clinic|\blab\b|physio|chemist|medical/i],
  ['Entertainment', /cinema|odeon|vue\b|cineworld|ticketmaster|eventbrite|steam\b|playstation|xbox|nintendo|\bpub\b|\bbar\b|nightclub|\bclub\b|theatre|concert|bowling|casino|arcade|gaming|ea\s*sports|fifa|ea\.com/i],
  ['Housing', /\brent\b|mortgage|letting|landlord|estate\s*agent|council\s*tax|ground\s*rent|service\s*charge|home\s*insurance|property\s*mgmt|openrent|rightmove|zoopla/i],
  ['Bills', /british\s*gas|\bedf\b|octopus\s*energy|e\.?on\b|scottish\s*power|\bbulb\b|thames\s*water|severn\s*trent|united\s*utilities|anglian\s*water|southern\s*water|yorkshire\s*water|\bee\b|vodafone|\bo2\b|\bthree\b|giffgaff|\bsky\b|\bbt\b|virgin\s*media|tv\s*licen[cs]e|openreach|insurance|\bjps\b|\bnwc\b|\bflow\b|digicel|hmrc|\btax\b|broadband|electric|water\s*bill|utilit/i],
  ['Business', /companies\s*house|godaddy|namecheap|xero|quickbooks|twilio|retell|google\s*ads|meta\s*ads|facebook\s*ads|mailchimp|shopify|stripe|hostinger|cloudflare|linkedin|wise\s*business|accountant|invoice/i],
]
export function categorise(desc: string): string {
  const d = String(desc || '')
  for (const [c, rx] of RULES) if (rx.test(d)) return CATEGORIES.includes(c) ? c : 'Other'
  return 'Other'
}

// Not spending: own-account transfers, and payments to a card or loan (those belong under Debts)
const TRANSFER = /\b(transfer (to|from)|trf (to|from)|tfr|internal transfer|own account|between accounts|to pot|from pot|savings pot|round[- ]?up|moved to|moved from|top[- ]?up from)\b/i
const ISSUER = /(barclaycard|american express|amex|mbna|capital one|vanquis|aqua\b|marbles|tesco bank|virgin money|halifax (card|credit)|lloyds (card|credit)|santander (card|credit)|nationwide (card|credit)|natwest (card|credit)|rbs (card|credit)|sainsbury'?s bank|john lewis finance|klarna|clearpay|zilch|paypal credit|credit card|loan repay|student loans?|slc\b)/i
const PAYWORD = /(payment|pymt|direct debit|\bdd\b|repayment|transfer|standing order|\bso\b|bill pay|faster pay)/i

// ---------- the reader ----------
const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60)
const HEAD_AMT = /amount|debit|credit|paid out|paid in|money (in|out)|value|withdraw|deposit|outgoing|incoming/
const empty = (error: string): ImportResult => ({ rows: [], skipped: { moneyIn: 0, payments: 0, transfers: 0, zero: 0, unreadable: 0 }, read: '', direction: 'negative', warnings: [], error })

export function parseStatement(text: string, opts: { currency?: string; flip?: boolean } = {}): ImportResult {
  const all = parseCsv(text)
  if (all.length < 2) return empty('That file looks empty. Download the statement as a CSV from your bank and try again.')
  const warnings: string[] = []
  let h = -1
  for (let i = 0; i < Math.min(all.length, 25); i++) {
    const r = all[i].map(c => c.toLowerCase())
    if (r.some(c => /date/.test(c)) && r.some(c => HEAD_AMT.test(c))) { h = i; break }
  }
  const head = h >= 0 ? all[h].map(c => c.toLowerCase()) : []
  const body = h >= 0 ? all.slice(h + 1) : all
  const width = Math.max(...body.slice(0, 50).map(r => r.length), head.length)
  const col = (i: number) => (r: string[]) => (i >= 0 ? r[i] ?? '' : '')

  let dateI = -1, descI = -1, nameI = -1, amtI = -1, debI = -1, credI = -1, typeI = -1, curI = -1
  if (h >= 0) {
    const dc = head.map((c, i) => [c, i] as const).filter(([c]) => /date/.test(c) && !/balance|value|settle|process|statement/.test(c))
    dateI = (dc.find(([c]) => /^(transaction |posting |booking |posted |trans\.? )?date$/.test(c)) || dc[0] || [0, -1])[1]
    const find = (rxs: RegExp[], ex?: RegExp) => { for (const rx of rxs) { const i = head.findIndex((c, k) => rx.test(c) && k !== dateI && !(ex && ex.test(c))); if (i >= 0) return i } return -1 }
    descI = find([/^description$/, /transaction description|narrative|details|particulars|payee|merchant|reference|memo/, /^name$/, /name|transaction/], /balance|amount|type|category|account/)
    nameI = head.findIndex((c, k) => /^(name|merchant|payee)$/.test(c) && k !== descI)
    debI = find([/debit amount|money out|paid out|withdrawal|outgoing|^debit$|^out$|debit/], /credit|balance/)
    credI = find([/credit amount|money in|paid in|deposit|incoming|^credit$|^in$|credit/], /debit|balance/)
    amtI = find([/^amount$/, /^(transaction )?amount( \(.*\))?$/, /^value$/, /amount|value/], /balance|fee|original|foreign|local|debit|credit/)
    typeI = head.findIndex(c => /^(type|debit\/credit|credit\/debit|dr\/cr|cr\/dr|indicator|transaction type)$/.test(c))
    curI = head.findIndex(c => /^currency$/.test(c))
  } else {
    // no header row: guess from the data itself
    const sample = body.slice(0, 40)
    const rate = (i: number, f: (s: string) => boolean) => sample.filter(r => f(r[i] ?? '')).length / Math.max(1, sample.length)
    dateI = Array.from({ length: width }, (_, i) => i).sort((a, b) => rate(b, s => !!parseDate(s, 'dmy')) - rate(a, s => !!parseDate(s, 'dmy')))[0]
    const nums = Array.from({ length: width }, (_, i) => i).filter(i => i !== dateI && rate(i, s => parseAmt(s) != null) >= 0.8)
    amtI = nums[0] ?? -1
    const texts = Array.from({ length: width }, (_, i) => i).filter(i => i !== dateI && !nums.includes(i))
    descI = texts.sort((a, b) => sample.reduce((s, r) => s + (r[b] ?? '').length, 0) - sample.reduce((s, r) => s + (r[a] ?? '').length, 0))[0] ?? -1
    warnings.push('I could not find a header row, so I guessed which columns hold the date, description and amount. Check the preview.')
  }
  const split = debI >= 0 && credI >= 0 && debI !== credI
  const mode: 'split' | 'single' | 'debitOnly' = split ? 'split' : amtI >= 0 ? 'single' : debI >= 0 ? 'debitOnly' : 'single'
  if (dateI < 0) return empty('I could not find a date column in that file.')
  if (mode === 'single' && amtI < 0) return empty('I could not find an amount column in that file.')
  if (descI < 0) descI = Array.from({ length: width }, (_, i) => i).find(i => i !== dateI && i !== amtI && i !== debI && i !== credI) ?? -1

  const order = dateOrder(body.map(col(dateI)))
  const typeVals = typeI >= 0 ? body.map(col(typeI)).map(v => v.trim().toLowerCase()).filter(Boolean) : []
  const typeOk = typeI >= 0 && typeVals.length > 0 && typeVals.filter(v => /^(debit|credit|dr|cr|dbit|crdt|d|c)$/.test(v)).length / typeVals.length > 0.6

  // which way does spending run in a single signed column? Whichever sign is more common (purchases outnumber payments and refunds)
  let neg = 0, pos = 0
  if (mode === 'single' && !typeOk) for (const r of body) { const a = parseAmt(col(amtI)(r)); if (a == null || a === 0) continue; a < 0 ? neg++ : pos++ }
  let spendNegative = neg >= pos
  if (opts.flip) spendNegative = !spendNegative
  const direction: ImportResult['direction'] = mode !== 'single' || typeOk ? 'columns' : spendNegative ? 'negative' : 'positive'

  const sk: ImportSkipped = { moneyIn: 0, payments: 0, transfers: 0, zero: 0, unreadable: 0 }
  const rows: ImportRow[] = []; const seen = new Map<string, number>()
  const base = curOk(opts.currency)
  for (const r of body) {
    const date = parseDate(col(dateI)(r), order)
    const descRaw = (col(descI)(r) || '').trim()
    let out: number | null = null // positive number = money out
    if (mode === 'split') {
      const d = parseAmt(col(debI)(r)), c = parseAmt(col(credI)(r))
      if (d != null && d !== 0) out = Math.abs(d)
      else if (c != null && c !== 0) { if (date) sk.moneyIn++; continue }
      else if (d === 0 || c === 0) { if (date) sk.zero++; continue }
    } else if (mode === 'debitOnly') {
      const d = parseAmt(col(debI)(r)); if (d != null) out = Math.abs(d)
    } else {
      const a = parseAmt(col(amtI)(r))
      if (a != null) {
        if (a === 0) { if (date) sk.zero++; continue }
        if (typeOk) { const t = col(typeI)(r).trim().toLowerCase(); const isOut = /^(debit|dr|dbit|d)$/.test(t); if (isOut) out = Math.abs(a); else { sk.moneyIn++; continue } }
        else if ((a < 0) === spendNegative) out = Math.abs(a)
        else { sk.moneyIn++; continue }
      }
    }
    if (!date || out == null || !Number.isFinite(out)) { if (r.some(c => c.trim())) sk.unreadable++; continue }
    if (out === 0) { sk.zero++; continue }
    const desc = descRaw || 'Statement item'
    if (TRANSFER.test(desc)) { sk.transfers++; continue }
    if (ISSUER.test(desc) && PAYWORD.test(desc)) { sk.payments++; continue }
    const nm = nameI >= 0 ? (r[nameI] || '').trim() : ''
    const merchant = cleanMerchant(nm || desc)
    const cur = curI >= 0 && /^(GBP|USD|JMD|EUR|AED|CAD)$/i.test((r[curI] || '').trim()) ? curOk((r[curI] || '').trim().toUpperCase()) : base
    const amount = Math.round(out * 100) / 100
    const k0 = `${date}|${amount.toFixed(2)}|${cur}|${norm(desc)}`
    const occ = (seen.get(k0) || 0) + 1; seen.set(k0, occ)
    const full = nm && desc && nm !== desc ? `${nm}: ${desc}` : desc
    rows.push({ date, amount, currency: cur, merchant, category: categorise(`${nm} ${desc}`), note: full && full !== merchant ? full.slice(0, 300) : null, key: `${k0}#${occ}` })
  }
  if (!rows.length && !sk.moneyIn && !sk.payments && !sk.transfers) return { ...empty('I could not read any transactions from that file. Make sure it is a statement exported as a CSV.'), warnings }

  const nameOf = (i: number) => (i >= 0 ? `"${(h >= 0 ? all[h][i] : 'column ' + (i + 1)) || 'column ' + (i + 1)}"` : '')
  const parts = [`Date from ${nameOf(dateI)}`, descI >= 0 ? `description from ${nameOf(descI)}` : '', mode === 'split' ? `spending from ${nameOf(debI)}, money in from ${nameOf(credI)}` : mode === 'debitOnly' ? `amount from ${nameOf(debI)}` : `amount from ${nameOf(amtI)}`].filter(Boolean)
  const dir = direction === 'columns' ? (typeOk ? ', with the debit/credit column deciding what is spending' : '') : direction === 'negative' ? '. Minus amounts count as spending.' : '. Plus amounts count as spending.'
  if (order === 'mdy') warnings.push('The dates look like month/day/year, and I read them that way.')
  return { rows, skipped: sk, read: parts.join(', ') + dir, direction, warnings }
}
