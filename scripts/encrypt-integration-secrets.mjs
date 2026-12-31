// BUG-002 one-off migration. WRITTEN, NOT RUN.
// Encrypts existing integration secrets with INTEGRATION_SECRET_KEY.
// Usage, only after Jordan approves and after the SQL columns exist:
//   INTEGRATION_SECRET_KEY=... SUPABASE_SERVICE_ROLE_KEY=... NEXT_PUBLIC_SUPABASE_URL=... \
//   node scripts/encrypt-integration-secrets.mjs
// Add --rollback to restore the previous stored form.
// Never prints secret values. Prints only table, column and row counts.
import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const rollback = process.argv.includes('--rollback')
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const service = process.env.SUPABASE_SERVICE_ROLE_KEY
const rawKey = process.env.INTEGRATION_SECRET_KEY || ''
if (!url || !service) throw new Error('Supabase URL or service role key is missing')
if (rawKey.length < 32) throw new Error('INTEGRATION_SECRET_KEY is not configured')

const db = createClient(url, service, { auth: { persistSession: false } })
const integrationKey = crypto.createHash('sha256').update('novourq-integration-v2:' + rawKey).digest()

function mailboxKey() {
  const secret = process.env.MAILBOX_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!secret) throw new Error('No mailbox encryption secret')
  return crypto.createHash('sha256').update('opero-mailbox:' + secret).digest()
}

function encrypt2(plain) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', integrationKey, iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return 'enc2:' + ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':')
}

function decrypt2(blob) {
  const [v, iv, tag, data] = blob.slice('enc2:'.length).split(':')
  if (v !== 'v1') throw new Error('Unknown secret format')
  const d = crypto.createDecipheriv('aes-256-gcm', integrationKey, Buffer.from(iv, 'base64'))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')
}

function legacyDecrypt(blob) {
  const [v, iv, tag, data] = blob.split(':')
  if (v !== 'v1') throw new Error('Unknown legacy format')
  const d = crypto.createDecipheriv('aes-256-gcm', mailboxKey(), Buffer.from(iv, 'base64'))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')
}

function legacyEncrypt(plain) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', mailboxKey(), iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':')
}

function openAny(v) {
  if (v == null || v === '') return null
  if (v.startsWith('enc2:')) return decrypt2(v)
  if (v.startsWith('enc:')) return legacyDecrypt(v.slice(4))
  if (v.startsWith('v1:')) return legacyDecrypt(v)
  return v
}

function hashSecret(secret) {
  return crypto.createHmac('sha256', integrationKey).update(secret).digest('hex')
}

async function resealColumn(table, idCol, column, legacyForm) {
  const { data, error } = await db.from(table).select(idCol + ',' + column)
  if (error) throw new Error(table + '.' + column + ': ' + error.message)
  let changed = 0
  for (const row of data || []) {
    const v = row[column]
    if (!v) continue
    if (!rollback && v.startsWith('enc2:')) continue
    if (rollback && !v.startsWith('enc2:')) continue
    const plain = openAny(v)
    if (!plain) continue
    let next
    if (!rollback) next = encrypt2(plain)
    else if (legacyForm === 'enc') next = 'enc:' + legacyEncrypt(plain)
    else if (legacyForm === 'v1') next = legacyEncrypt(plain)
    else next = plain
    const { error: upErr } = await db.from(table).update({ [column]: next }).eq(idCol, row[idCol])
    if (upErr) throw new Error(table + '.' + column + ' update failed')
    changed++
  }
  console.log(table + '.' + column + ': ' + changed + ' row(s) ' + (rollback ? 'restored' : 'encrypted'))
}

async function migrateWebhook() {
  const { data, error } = await db.from('integrations').select('user_id,smoobu_webhook_token,smoobu_webhook_token_hash,smoobu_webhook_token_enc')
  if (error) throw new Error('webhook read failed: ' + error.message)
  let changed = 0
  for (const row of data || []) {
    if (!rollback) {
      if (!row.smoobu_webhook_token || row.smoobu_webhook_token.startsWith('enc2:')) continue
      const token = row.smoobu_webhook_token
      const { error: upErr } = await db.from('integrations').update({
        smoobu_webhook_token_hash: hashSecret(token),
        smoobu_webhook_token_enc: encrypt2(token),
        smoobu_webhook_token: null,
      }).eq('user_id', row.user_id)
      if (upErr) throw new Error('webhook update failed')
      changed++
    } else if (row.smoobu_webhook_token_enc) {
      const token = openAny(row.smoobu_webhook_token_enc)
      const { error: upErr } = await db.from('integrations').update({
        smoobu_webhook_token: token,
        smoobu_webhook_token_hash: null,
        smoobu_webhook_token_enc: null,
      }).eq('user_id', row.user_id)
      if (upErr) throw new Error('webhook rollback failed')
      changed++
    }
  }
  console.log('integrations.smoobu_webhook_token: ' + changed + ' row(s) ' + (rollback ? 'restored' : 'hashed'))
}

async function migrateBridge() {
  const { data, error } = await db.from('wa_bridges').select('business_id,secret,secret_hash,secret_enc')
  if (error) throw new Error('bridge read failed: ' + error.message)
  let changed = 0
  for (const row of data || []) {
    if (!rollback) {
      if (!row.secret) continue
      const { error: upErr } = await db.from('wa_bridges').update({
        secret_hash: hashSecret(row.secret),
        secret_enc: encrypt2(row.secret),
        secret: null,
      }).eq('business_id', row.business_id)
      if (upErr) throw new Error('bridge update failed')
      changed++
    } else if (row.secret_enc) {
      const secret = openAny(row.secret_enc)
      const { error: upErr } = await db.from('wa_bridges').update({
        secret,
        secret_hash: null,
        secret_enc: null,
      }).eq('business_id', row.business_id)
      if (upErr) throw new Error('bridge rollback failed')
      changed++
    }
  }
  console.log('wa_bridges.secret: ' + changed + ' row(s) ' + (rollback ? 'restored' : 'hashed and encrypted'))
}


async function resealSocial() {
  const { data, error } = await db.from('social_accounts').select('business_id,platform,access_token')
  if (error) { console.log('social_accounts.access_token: skipped (' + error.message + ')'); return }
  let changed = 0
  for (const row of data || []) {
    const v = row.access_token
    if (!v) continue
    if (!rollback && String(v).startsWith('enc2:')) continue
    if (rollback && !String(v).startsWith('enc2:')) continue
    const plain = openAny(v)
    if (!plain) continue
    const next = rollback ? 'enc:' + legacyEncrypt(plain) : encrypt2(plain)
    const { error: upErr } = await db.from('social_accounts').update({ access_token: next }).eq('business_id', row.business_id).eq('platform', row.platform)
    if (upErr) throw new Error('social_accounts update failed')
    changed++
  }
  console.log('social_accounts.access_token: ' + changed + ' row(s) ' + (rollback ? 'restored' : 'encrypted'))
}

async function resealWhatsApp(column, legacyForm) {
  const { data, error } = await db.from('whatsapp_connections').select('*')
  if (error) { console.log('whatsapp_connections.' + column + ': skipped (' + error.message + ')'); return }
  let changed = 0
  for (const row of data || []) {
    const v = row[column]
    if (!v) continue
    if (!rollback && String(v).startsWith('enc2:')) continue
    if (rollback && !String(v).startsWith('enc2:')) continue
    const plain = openAny(v)
    if (!plain) continue
    let next
    if (!rollback) next = encrypt2(plain)
    else if (legacyForm === 'v1') next = legacyEncrypt(plain)
    else next = plain
    let q = db.from('whatsapp_connections').update({ [column]: next })
    if (row.id) q = q.eq('id', row.id)
    else q = q.eq('business_id', row.business_id)
    const { error: upErr } = await q
    if (upErr) throw new Error('whatsapp_connections update failed')
    changed++
  }
  console.log('whatsapp_connections.' + column + ': ' + changed + ' row(s) ' + (rollback ? 'restored' : 'encrypted'))
}

await resealColumn('integrations', 'user_id', 'pricelabs_api_key', 'plain')
await resealColumn('integrations', 'user_id', 'smoobu_api_key', 'enc')
await resealColumn('integrations', 'user_id', 'smoobu_api_secret', 'enc')
await resealColumn('integrations', 'user_id', 'xero_access_token', 'plain')
await resealColumn('integrations', 'user_id', 'xero_refresh_token', 'plain')
await resealColumn('sms_connections', 'id', 'twilio_auth_token_enc', 'v1')
await resealWhatsApp('access_token_enc', 'v1')
await resealWhatsApp('twilio_auth_token', 'plain')
await resealSocial()
await migrateWebhook()
await migrateBridge()
console.log(rollback ? 'Rollback finished.' : 'Encryption finished.')
