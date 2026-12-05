// Social accounts: posting, comments and numbers for Facebook Pages, Instagram business accounts and LinkedIn. Server-only.
// Each company connects its OWN accounts (Settings → Marketing → Connected accounts). The access token is stored encrypted
// (lib/secret-store) in social_accounts, which no browser can read.
// What goes out is always approved first: posts go through AI Approvals (social_post), replies through AI Approvals (social_reply).
// Honest limits:
//  - Instagram posts need a picture (image_url); with none, the post stays Scheduled with a note and can be posted by hand.
//  - LinkedIn: text posts only. Comments and numbers are not read (LinkedIn needs partner approval for those).
//  - Instagram and Facebook direct messages are not read here; Instagram DMs already reach the CRM through ManyChat.
import { serviceClient as db } from '@/lib/admin-auth'
import { open, seal } from '@/lib/secret-store'

const GRAPH = 'https://graph.facebook.com/v21.0'
export type Platform = 'facebook' | 'instagram' | 'linkedin'
export const PLATFORMS: Platform[] = ['facebook', 'instagram', 'linkedin']
export const platformKey = (p: string): Platform | null => { const t = String(p || '').toLowerCase(); return (PLATFORMS as string[]).includes(t) ? (t as Platform) : null }

export type Account = { platform: Platform; external_id: string; token: string; account_name: string | null }

export async function listAccounts(businessId: string): Promise<{ platform: Platform; account_name: string | null; external_id: string; status: string; last_error: string | null; connected_at: string }[]> {
  const { data } = await db.from('social_accounts').select('platform,account_name,external_id,status,last_error,connected_at').eq('business_id', businessId)
  return (data ?? []) as any
}

export async function getAccount(businessId: string, platform: Platform): Promise<Account | null> {
  const { data } = await db.from('social_accounts').select('platform,external_id,access_token,account_name').eq('business_id', businessId).eq('platform', platform).eq('status', 'connected').maybeSingle()
  if (!data) return null
  const token = open(data.access_token)
  return token ? { platform, external_id: data.external_id, token, account_name: data.account_name } : null
}

export async function saveAccount(businessId: string, platform: Platform, externalId: string, token: string, name?: string) {
  const { error } = await db.from('social_accounts').upsert({ business_id: businessId, platform, external_id: externalId.trim(), access_token: seal(token.trim()), account_name: name?.trim() || null, status: 'connected', last_error: null, updated_at: new Date().toISOString() }, { onConflict: 'business_id,platform' })
  return error ? { error: error.message } : { ok: true }
}
export async function removeAccount(businessId: string, platform: Platform) {
  const { error } = await db.from('social_accounts').delete().eq('business_id', businessId).eq('platform', platform)
  return error ? { error: error.message } : { ok: true }
}
async function markError(businessId: string, platform: Platform, msg: string) {
  await db.from('social_accounts').update({ last_error: msg.slice(0, 300), updated_at: new Date().toISOString() }).eq('business_id', businessId).eq('platform', platform)
}

async function graph(path: string, token: string, init?: { method?: string; params?: Record<string, string> }) {
  const params = new URLSearchParams({ ...(init?.params ?? {}), access_token: token })
  const url = `${GRAPH}/${path}${init?.method === 'POST' ? '' : '?' + params.toString()}`
  const res = await fetch(url, init?.method === 'POST' ? { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: params } : undefined)
  const j: any = await res.json().catch(() => ({}))
  if (!res.ok || j?.error) throw new Error(j?.error?.message || `Request failed (${res.status})`)
  return j
}

// Posts one approved post. Returns the platform's post id, or an error the person can read.
export async function publishPost(businessId: string, platformName: string, caption: string, imageUrl?: string | null): Promise<{ id: string } | { error: string }> {
  const platform = platformKey(platformName)
  if (!platform) return { error: `${platformName} cannot be posted to from here` }
  const acc = await getAccount(businessId, platform)
  if (!acc) return { error: `${platform} is not connected yet` }
  try {
    if (platform === 'facebook') {
      const j = imageUrl
        ? await graph(`${acc.external_id}/photos`, acc.token, { method: 'POST', params: { url: imageUrl, caption } })
        : await graph(`${acc.external_id}/feed`, acc.token, { method: 'POST', params: { message: caption } })
      return { id: String(j.post_id || j.id) }
    }
    if (platform === 'instagram') {
      if (!imageUrl) return { error: 'Instagram needs a picture. Add one, or post this by hand.' }
      const c = await graph(`${acc.external_id}/media`, acc.token, { method: 'POST', params: { image_url: imageUrl, caption } })
      const p = await graph(`${acc.external_id}/media_publish`, acc.token, { method: 'POST', params: { creation_id: String(c.id) } })
      return { id: String(p.id) }
    }
    const res = await fetch('https://api.linkedin.com/v2/ugcPosts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${acc.token}`, 'Content-Type': 'application/json', 'X-Restli-Protocol-Version': '2.0.0' },
      body: JSON.stringify({ author: acc.external_id, lifecycleState: 'PUBLISHED', specificContent: { 'com.linkedin.ugc.ShareContent': { shareCommentary: { text: caption }, shareMediaCategory: 'NONE' } }, visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' } }),
    })
    const j: any = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j?.message || `LinkedIn refused the post (${res.status})`)
    return { id: String(j.id || res.headers.get('x-restli-id') || '') }
  } catch (e: any) {
    const msg = e?.message || 'Posting failed'
    await markError(businessId, platform, msg)
    return { error: msg }
  }
}

// Posts a reply to a comment (Facebook and Instagram).
export async function sendCommentReply(businessId: string, platformName: string, commentId: string, text: string): Promise<{ ok: true } | { error: string }> {
  const platform = platformKey(platformName)
  if (platform !== 'facebook' && platform !== 'instagram') return { error: 'Replies are only supported on Facebook and Instagram' }
  const acc = await getAccount(businessId, platform)
  if (!acc) return { error: `${platform} is not connected yet` }
  try {
    await graph(`${commentId}/${platform === 'instagram' ? 'replies' : 'comments'}`, acc.token, { method: 'POST', params: { message: text } })
    return { ok: true }
  } catch (e: any) { await markError(businessId, platform, e?.message || 'Reply failed'); return { error: e?.message || 'Reply failed' } }
}

// ---------- reading what happened ----------
const NEG = /\b(scam|fraud|fake|rip.?off|terrible|awful|worst|rude|disgusting|useless|never again|avoid|disappointed|complain|refund|liar|lies|steal|stolen|dirty|horrible|waste)\b/i
const POS = /\b(love|great|amazing|beautiful|perfect|excellent|brilliant|fantastic|thank|thanks|wonderful|stunning|congrat)/i
export const sentimentOf = (t: string): 'negative' | 'positive' | 'neutral' => (NEG.test(t) ? 'negative' : POS.test(t) ? 'positive' : 'neutral')

// Pulls recent comments on the company's own posts into social_inbox (new ones only). Returns how many were new.
export async function syncComments(businessId: string): Promise<{ added: number; errors: string[] }> {
  let added = 0
  const errors: string[] = []
  for (const platform of ['facebook', 'instagram'] as const) {
    const acc = await getAccount(businessId, platform)
    if (!acc) continue
    try {
      const list = platform === 'facebook'
        ? await graph(`${acc.external_id}/feed`, acc.token, { params: { fields: 'id,comments.limit(25){id,message,from,created_time}', limit: '10' } })
        : await graph(`${acc.external_id}/media`, acc.token, { params: { fields: 'id,comments.limit(25){id,text,username,timestamp}', limit: '10' } })
      for (const post of list.data ?? []) {
        for (const cm of post.comments?.data ?? []) {
          const body = String(cm.message ?? cm.text ?? '').trim()
          if (!body) continue
          const author = String(cm.from?.name ?? cm.username ?? '')
          if (author && acc.account_name && author.toLowerCase() === acc.account_name.toLowerCase()) continue
          const { error, data } = await db.from('social_inbox').upsert({ business_id: businessId, platform, kind: 'comment', external_id: String(cm.id), post_external_id: String(post.id), author, body: body.slice(0, 1500), sentiment: sentimentOf(body), created_at: cm.created_time || cm.timestamp || new Date().toISOString() }, { onConflict: 'business_id,platform,external_id', ignoreDuplicates: true }).select('id')
          if (!error && data?.length) added++
        }
      }
    } catch (e: any) { errors.push(`${platform}: ${e?.message || 'failed'}`); await markError(businessId, platform, e?.message || 'failed') }
  }
  return { added, errors }
}

// Refreshes the numbers for every post this company has posted in the last 30 days.
export async function syncMetrics(businessId: string): Promise<{ updated: number; errors: string[] }> {
  const { data: posts } = await db.from('marketing_socials').select('id,platform,external_post_id').eq('user_id', businessId).not('external_post_id', 'is', null).gte('posted_at', new Date(Date.now() - 30 * 86400000).toISOString()).limit(60)
  let updated = 0
  const errors: string[] = []
  for (const p of posts ?? []) {
    const platform = platformKey(p.platform)
    if (platform !== 'facebook' && platform !== 'instagram') continue
    const acc = await getAccount(businessId, platform)
    if (!acc) continue
    try {
      let m = { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, clicks: 0 }
      if (platform === 'facebook') {
        const j = await graph(String(p.external_post_id), acc.token, { params: { fields: 'shares,comments.summary(true).limit(0),reactions.summary(true).limit(0)' } })
        let ins: any = {}
        try { const i = await graph(`${p.external_post_id}/insights`, acc.token, { params: { metric: 'post_impressions,post_impressions_unique,post_clicks' } }); for (const r of i.data ?? []) ins[r.name] = r.values?.[0]?.value ?? 0 } catch { /* insights need a Page token with read_insights */ }
        m = { impressions: ins.post_impressions ?? 0, reach: ins.post_impressions_unique ?? 0, likes: j.reactions?.summary?.total_count ?? 0, comments: j.comments?.summary?.total_count ?? 0, shares: j.shares?.count ?? 0, clicks: ins.post_clicks ?? 0 }
      } else {
        const j = await graph(String(p.external_post_id), acc.token, { params: { fields: 'like_count,comments_count' } })
        let reach = 0, shares = 0
        try { const i = await graph(`${p.external_post_id}/insights`, acc.token, { params: { metric: 'reach,shares' } }); for (const r of i.data ?? []) { if (r.name === 'reach') reach = r.values?.[0]?.value ?? 0; if (r.name === 'shares') shares = r.values?.[0]?.value ?? 0 } } catch { /* some media types have no insights */ }
        m = { impressions: reach, reach, likes: j.like_count ?? 0, comments: j.comments_count ?? 0, shares, clicks: 0 }
      }
      const { data: prev } = await db.from('social_post_metrics').select('reach').eq('business_id', businessId).eq('platform', platform).eq('external_post_id', p.external_post_id).maybeSingle()
      const { count: neg } = await db.from('social_inbox').select('id', { count: 'exact', head: true }).eq('business_id', businessId).eq('platform', platform).eq('post_external_id', p.external_post_id).eq('sentiment', 'negative')
      await db.from('social_post_metrics').upsert({ business_id: businessId, social_id: p.id, platform, external_post_id: p.external_post_id, ...m, negative_comments: neg ?? 0, prev_reach: prev?.reach ?? 0, fetched_at: new Date().toISOString() }, { onConflict: 'business_id,platform,external_post_id' })
      updated++
    } catch (e: any) { errors.push(`${platform} ${p.external_post_id}: ${e?.message || 'failed'}`) }
  }
  return { updated, errors }
}
