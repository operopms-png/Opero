// Encrypts integration secrets before they are saved. Server-only.
// New values use AES-256-GCM with INTEGRATION_SECRET_KEY and the prefix "enc2:".
// Older values stay readable:
//   "enc:"  Smoobu and social tokens sealed with the mailbox key
//   "v1:"   Twilio, Meta WhatsApp and other mailbox-key values
//   anything else is treated as legacy plain text
// open() returns the plain value. sealIfPlain() and the one-off migration
// re-save older values as enc2.
import crypto from 'crypto'
import { decrypt as legacyDecrypt } from '@/lib/mailbox'

const PREFIX = 'enc:'
const PREFIX2 = 'enc2:'

function integrationKey() {
  const raw = process.env.INTEGRATION_SECRET_KEY || ''
  if (raw.length < 32) throw new Error('INTEGRATION_SECRET_KEY is not configured')
  return crypto.createHash('sha256').update('novourq-integration-v2:' + raw).digest()
}

function encrypt2(plain: string) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', integrationKey(), iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return PREFIX2 + ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':')
}

function decrypt2(blob: string) {
  const [v, iv, tag, data] = blob.slice(PREFIX2.length).split(':')
  if (v !== 'v1') throw new Error('Unknown secret format')
  const d = crypto.createDecipheriv('aes-256-gcm', integrationKey(), Buffer.from(iv, 'base64'))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')
}

export const isSealed = (v: unknown) => typeof v === 'string' && (v.startsWith(PREFIX) || v.startsWith(PREFIX2))
export const isCurrentSeal = (v: unknown) => typeof v === 'string' && v.startsWith(PREFIX2)
export const seal = (plain: string) => encrypt2(plain)

export const open = (v: string | null | undefined) => {
  if (v == null || v === '') return v == null ? null : v
  if (v.startsWith(PREFIX2)) return decrypt2(v)
  if (v.startsWith(PREFIX)) return legacyDecrypt(v.slice(PREFIX.length))
  if (v.startsWith('v1:')) return legacyDecrypt(v)
  return v
}

/** HMAC of a lookup secret (WhatsApp bridge secret, Smoobu webhook token). The plain value is not stored. */
export function hashSecret(secret: string) {
  return crypto.createHmac('sha256', integrationKey()).update(secret).digest('hex')
}

export function newSecret() {
  return crypto.randomBytes(32).toString('hex')
}

/** Re-save plain or legacy Smoobu values for this account as enc2. Safe to call every time. */
export async function sealIfPlain(db: any, userId: string, row: { smoobu_api_key?: string | null; smoobu_api_secret?: string | null }) {
  const patch: Record<string, string> = {}
  for (const col of ['smoobu_api_key', 'smoobu_api_secret'] as const) {
    const v = row[col]
    if (v && !isCurrentSeal(v)) {
      const plain = open(v)
      if (plain) patch[col] = seal(plain)
    }
  }
  if (Object.keys(patch).length) await db.from('integrations').update(patch).eq('user_id', userId)
}
