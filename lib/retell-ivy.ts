// Sets up the Retell phone agent as Ivy: renames the agent, adds the Ivy script and the ivy_line function (calls /api/ivy-line).
// Finds the agent from the phone number, keeps the existing prompt and tools, and is safe to run twice.
import Retell from 'retell-sdk'

const MARK = '[IVY LINE]'
const SCRIPT = `${MARK}
You are Ivy, the assistant for NOVOURQ. Say NOVOURQ as "Novo-Q".
If the caller says they are the owner, ask for their PIN. Then pass every request, with the PIN, to the ivy_line function and read the answer back in one or two short sentences.
If the function says you can only take instructions from the owner, do not try again and treat them as any other caller.
For everyone else, answer simple questions, take their name, number and reason for calling, and say the team will call back. Never discuss rent, contracts or anyone else's details.`

export async function setupRetellIvy(phone: string, siteUrl: string): Promise<{ ok: boolean; summary?: string; error?: string }> {
  const key = process.env.RETELL_API_KEY
  if (!key) return { ok: false, error: 'RETELL_API_KEY is not set in Netlify.' }
  const digits = phone.replace(/\D/g, '')
  try {
    const client: any = new Retell({ apiKey: key })
    const nums: any[] = await client.phoneNumber.list()
    const num = nums.find(n => String(n.phone_number || '').replace(/\D/g, '').endsWith(digits.slice(-10)))
    if (!num) return { ok: false, error: 'I could not find that number in Retell.' }
    const agentId = num.inbound_agent_id || num.outbound_agent_id
    if (!agentId) return { ok: false, error: 'That Retell number has no agent attached.' }
    const agent: any = await client.agent.retrieve(agentId)
    const llmId = agent?.response_engine?.llm_id
    if (!llmId) return { ok: false, error: 'That agent does not use a Retell LLM, so I cannot add the function.' }
    const llm: any = await client.llm.retrieve(llmId)
    const prompt = String(llm.general_prompt || '')
    const tools: any[] = Array.isArray(llm.general_tools) ? llm.general_tools : []
    const patch: any = {}
    if (!prompt.includes(MARK)) patch.general_prompt = `${SCRIPT}\n\n--- Earlier script ---\n${prompt}`.slice(0, 30000)
    if (!tools.some(t => t.name === 'ivy_line')) {
      patch.general_tools = [...tools, {
        type: 'custom', name: 'ivy_line', url: `${siteUrl.replace(/\/$/, '')}/api/ivy-line`, timeout_ms: 30000, speak_during_execution: false,
        description: 'Runs an instruction from the verified owner in the NOVOURQ portal. Pass what the owner asked for and the PIN they said.',
        parameters: { type: 'object', properties: { request: { type: 'string', description: 'What the owner asked for, in their words' }, pin: { type: 'string', description: 'The PIN the owner said, digits only' } }, required: ['request', 'pin'] },
      }]
    }
    if (Object.keys(patch).length) await client.llm.update(llmId, patch)
    if (agent.agent_name !== 'Ivy') await client.agent.update(agentId, { agent_name: 'Ivy' })
    return { ok: true, summary: Object.keys(patch).length ? 'Retell agent is now Ivy with the ivy_line function' : 'Retell agent was already set up as Ivy' }
  } catch (e: any) { return { ok: false, error: e?.message || 'Retell refused the change.' } }
}
