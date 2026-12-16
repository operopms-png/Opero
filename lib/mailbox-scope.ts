// Company-wide readers (AI conversation summary, Cyber Center phishing scan, inbox counts) must never read a PRIVATE mailbox:
// a mailbox of kind 'private' is for the people named in its Access only, admins included. This returns the ids they may read.
import { serviceClient } from '@/lib/admin-auth'
export async function companyMailboxIds(biz: string): Promise<string[]> {
  const { data } = await serviceClient.from('mailboxes').select('id').eq('user_id', biz).neq('kind', 'private')
  return (data ?? []).map((m: any) => m.id as string)
}
