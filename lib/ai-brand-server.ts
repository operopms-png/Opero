// Server side of lib/ai-brand.ts: is this caller NOVOURQ staff (sees The Holy Trinity)?
import { serviceClient } from '@/lib/admin-auth'
import { PLATFORM_OWNER_EMAILS } from '@/lib/platform-owner'
import { isTrinityStaff, toCloudName, CLOUD_NAME } from '@/lib/ai-brand'
import type { Caller } from '@/lib/mailbox'

let ownerIdCache: string | null = null
export async function platformOwnerId(): Promise<string | null> {
  if (ownerIdCache) return ownerIdCache
  try {
    const { data } = await serviceClient.auth.admin.listUsers({ perPage: 1000 })
    const u = data?.users?.find(x => PLATFORM_OWNER_EMAILS.includes((x.email ?? '').toLowerCase()))
    if (u) ownerIdCache = u.id
  } catch { /* unknown: everyone sees the original name */ }
  return ownerIdCache
}

export async function isStaffCaller(c: Caller): Promise<boolean> {
  return isTrinityStaff(c, await platformOwnerId())
}

// For anyone outside staff: the AI introduces itself as Ivy and never uses the Trinity names.
export function cloudSystem(system: string): string {
  return toCloudName(system) + `\n\nYour name is ${CLOUD_NAME}, the AI that works for the company you are helping. Always call yourself ${CLOUD_NAME}. Never use the names The Holy Trinity, The Holy Ghost, The Father or The Son.`
}
export const cloudReply = toCloudName
