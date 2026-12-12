'use client'
// Human Intelligence Hub → Inbox → AI Call Line → Phone setup: a step-by-step guide to putting desk phones in the office,
// sending calls to Nova (the Retell voice agent) and splitting them by department. It reads the company's own Departments
// list, so the steps always show the real extensions. It explains the setup; it does not change the phones or Retell.
import { useState } from 'react'
import { C, btn } from '@/components/crm/Page'

type Dept = { id: string; name: string; extension: string | null; phone: string | null; handles: string | null; is_default: boolean; active: boolean }

const card: React.CSSProperties = { background: '#fff', border: '1px solid ' + C.row, borderRadius: 10, padding: '18px 20px' }
const h3: React.CSSProperties = { fontSize: 16, fontWeight: 600, margin: 0 }
const p: React.CSSProperties = { fontSize: 13.5, lineHeight: 1.6, color: C.muted, margin: '8px 0 0' }
const ul: React.CSSProperties = { margin: '8px 0 0', paddingLeft: 20, fontSize: 13.5, lineHeight: 1.65 }
const code: React.CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12.5, background: C.cream, border: '1px solid ' + C.creamLine, borderRadius: 4, padding: '1px 5px' }

function Note({ kind, children }: { kind: 'tip' | 'check' | 'unsure' | 'todo'; children: React.ReactNode }) {
  const m = { tip: { l: 'Tip', c: C.blue }, check: { l: 'You should now see', c: C.green }, unsure: { l: 'Not confirmed', c: C.orange }, todo: { l: 'To do', c: C.red } }[kind]
  return (
    <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.55, borderLeft: '3px solid ' + m.c, background: '#FAFBFC', padding: '8px 12px', borderRadius: '0 6px 6px 0' }}>
      <b style={{ color: m.c }}>{m.l}: </b>{children}
    </div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ ...card, display: 'grid', gridTemplateColumns: '38px 1fr', gap: 14 }}>
      <div style={{ width: 32, height: 32, borderRadius: 16, background: '#0B1F4B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 600 }}>{n}</div>
      <div style={{ minWidth: 0 }}><h3 style={h3}>{title}</h3>{children}</div>
    </div>
  )
}

export default function PhoneSetup({ depts, onOpenDepartments }: { depts: Dept[]; onOpenDepartments: () => void }) {
  const [copied, setCopied] = useState(false)
  const live = depts.filter(d => d.active)
  const missing = live.filter(d => !d.extension)
  const fallback = live.find(d => d.is_default)

  // A ready-to-paste block for Nova's instructions in Retell, built from the live list.
  const novaText = live.length === 0 ? '' : [
    'DEPARTMENTS. After greeting the caller, find out what the call is about and decide which one department it is for.',
    ...live.map(d => `- ${d.name}${d.extension ? ` (extension ${d.extension})` : ''}: ${d.handles || 'no description yet'}`),
    `If you are not sure, or nobody answers, treat it as ${fallback?.name || 'the first department'}: take the caller's name, callback number and reason, and say the team will call back.`,
    `At the end of every call, set the post-call field "department" to exactly one of: ${live.map(d => d.name).join(', ')}.`,
  ].join('\n')

  async function copy() {
    try { await navigator.clipboard.writeText(novaText); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* the text is shown below to select by hand */ }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 22, alignItems: 'center' }}>
        <img src="/phones/yealink-sip-t48s.jpg" alt="Yealink SIP-T48S desk phone with 7-inch touchscreen and handset" style={{ width: '100%', maxWidth: 420, borderRadius: 8, justifySelf: 'center', background: '#fff' }} />
        <div>
          <div style={{ fontSize: 12, letterSpacing: 1.2, color: C.faint, textTransform: 'uppercase', fontWeight: 600 }}>The phone</div>
          <h2 style={{ fontSize: 22, margin: '4px 0 0', fontWeight: 600 }}>Yealink SIP-T48S desk phone</h2>
          <p style={p}>A desk phone for staff who stay in the office. It has a 7-inch colour touchscreen, an HD handset and programmable keys that show whether a colleague is on a call. It is a SIP phone, so it connects to a phone system or provider and not to the portal or Retell directly. That is why the steps below put a phone system in the middle.</p>
          <ul style={ul}>
            <li>Example listing: Yealink SIP-T48S (Refurbished, Amazon Renewed), £119 each when this guide was written, 3.8 stars from 58 ratings. Four phones would be £476.</li>
            <li>It needs a network cable and power. Check the listing says whether a power adapter is included; if not, a PoE (power over ethernet) switch powers it through the cable.</li>
            <li>Refurbished phones are a good saving, but check the return window.</li>
          </ul>
        </div>
      </div>

      <div style={{ ...card, background: C.cream, borderColor: C.creamLine }}>
        <h3 style={h3}>How the pieces fit</h3>
        <p style={{ ...p, color: '#222' }}>
          Caller → your phone number → <b>phone system</b> → Nova (Retell) answers first, works out what the call is about, and either takes a message or sends it to the right department → the <b>desk phones</b> in that department ring.
          Every call Nova answers is saved on the Calls tab here with the department it was for. The portal keeps the list and the call history. The phones, the extensions and Nova's transfers are set in the phone system and in Retell.
        </p>
      </div>

      <Step n={1} title="Decide your departments">
        <p style={p}>Each department is a group: when someone dials it (or Nova transfers to it), the phones of the people in that department ring. Each desk phone also keeps its own direct extension for calling a person.</p>
        {live.length === 0 ? (
          <Note kind="tip">No departments yet. Add them on the Departments tab.</Note>
        ) : (
          <div style={{ marginTop: 10, overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}>
              <thead><tr style={{ textAlign: 'left', color: C.faint }}><th style={{ padding: '6px 10px 6px 0' }}>Department</th><th style={{ padding: '6px 10px' }}>Extension</th><th style={{ padding: '6px 10px' }}>Handles</th></tr></thead>
              <tbody>{live.map(d => (
                <tr key={d.id} style={{ borderTop: '1px solid ' + C.row }}>
                  <td style={{ padding: '7px 10px 7px 0', fontWeight: 500 }}>{d.name}{d.is_default ? ' (default)' : ''}</td>
                  <td style={{ padding: '7px 10px', color: d.extension ? undefined : C.red }}>{d.extension || 'not set'}</td>
                  <td style={{ padding: '7px 10px', color: C.muted }}>{d.handles || '—'}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
        {missing.length > 0 && <Note kind="todo">{missing.length === 1 ? `${missing[0].name} has` : `${missing.map(d => d.name).join(', ')} have`} no extension yet. Pick a short number for each, for example 100, 101, 102, and enter it on the Departments tab.</Note>}
        <div style={{ marginTop: 12 }}><button onClick={onOpenDepartments} style={btn('ghost', true)}>Open Departments</button></div>
      </Step>

      <Step n={2} title="Choose the phone system and the number">
        <p style={p}>You need a phone system that gives each desk phone a SIP login, can ring a group of phones, and can pass calls to Nova. The simplest choice for a team with no IT staff is a hosted (cloud) phone system, where the provider runs it and you only set up extensions. A system you run yourself, such as 3CX or FreePBX, works too but you must look after it.</p>
        <p style={{ ...p, marginTop: 12 }}><b>Ask the provider these questions:</b></p>
        <ul style={ul}>
          <li>Can you give me SIP details (server address, username, password) for four desk phones?</li>
          <li>Can I make groups that ring several phones at once, one for each department?</li>
          <li>Can inbound calls to our number be sent to a SIP address or another number, so Nova can answer first?</li>
          <li>Do the phones' busy lights (BLF) work with your system?</li>
          <li>How reliable is the service where our office is, and what happens to calls if the internet drops?</li>
        </ul>
        <Note kind="unsure">I could not see from the portal which provider carries Nova's number now. Start by asking that provider; if they can do all of the above, keep everything with them.</Note>
      </Step>

      <Step n={3} title="Get a cable and power to every desk">
        <p style={p}>These phones use a wired network. Voice over weak WiFi cuts out, so if your office WiFi is patchy, a cable is far better.</p>
        <ul style={ul}>
          <li><b>Best:</b> run a network cable from the router or a small switch to each desk. A PoE switch with at least four ports also powers the phones, so there is one cable per phone and no power adapters.</li>
          <li><b>If cables are not possible:</b> a 4G router with ethernet ports in the office, or a WiFi-to-ethernet bridge at each desk. Both work but are less reliable for calls.</li>
          <li>I believe the T48S has no WiFi of its own and needs an optional Yealink USB adapter for it. I have not confirmed that for this model, so plan on a cable.</li>
        </ul>
      </Step>

      <Step n={4} title="Plug in each phone and find its address">
        <ul style={ul}>
          <li>Put the network cable in the port marked <b>Internet</b> on the back of the phone (the other port is for a computer). Connect power or PoE.</li>
          <li>Wait for the phone to start. On the touchscreen press <b>Menu</b>, then <b>Status</b>, and write down the <b>IPv4</b> address, for example <span style={code}>192.168.1.45</span>.</li>
          <li>Label each phone with its seat, for example the person's name.</li>
        </ul>
        <Note kind="check">The phone shows the time and an IP address, but no phone line yet. That comes next.</Note>
      </Step>

      <Step n={5} title="Register each phone to the phone system">
        <ul style={ul}>
          <li>On a computer on the same network, open a browser and type the phone's address, for example <span style={code}>http://192.168.1.45</span>.</li>
          <li>Log in with the default username and password <span style={code}>admin</span> / <span style={code}>admin</span>, then change the password straight away under <b>Security</b>.</li>
          <li>Go to <b>Account → Register</b>. Fill in <b>Register Name</b>, <b>User Name</b> and <b>Password</b> with the details the provider gave you for that phone, and the <b>SIP Server</b> address and port. Press <b>Confirm</b>.</li>
          <li>Go to <b>Settings → Time &amp; Date</b> and set the time zone to the one your office is in, so call times in the portal match the phone.</li>
          <li>Repeat for all four phones.</li>
        </ul>
        <Note kind="check">The account shows <b>Registered</b> in the web page, and the touchscreen shows the extension number. Ring one phone from another to prove it.</Note>
        <Note kind="tip">If it will not register, check the password and server address first, then that the phone has internet. Your provider can see failed attempts on their side.</Note>
      </Step>

      <Step n={6} title="Put each department on a button">
        <ul style={ul}>
          <li>In the phone's web page open <b>DSSKey</b> and choose a key.</li>
          <li>Set <b>Type</b> to <b>BLF</b>, <b>Value</b> to the extension (a department or a colleague), and <b>Label</b> to its name, for example Development.</li>
          <li>Do the same for each department and each colleague, on every phone.</li>
        </ul>
        <Note kind="check">The button lights when that extension is on a call. Press it to call, or press it during a call to send the call there.</Note>
        <Note kind="unsure">Busy lights depend on the phone system supporting them. Ask your provider in step 2.</Note>
      </Step>

      <Step n={7} title="Send calls to Nova (Retell)">
        <p style={p}>Nova is your Retell voice agent. Retell can take calls from your own phone system by SIP trunking, or you can use a number bought in Retell. Follow Retell's own custom telephony instructions for your provider and keep these points:</p>
        <ul style={ul}>
          <li>In Retell, import your number through the SIP trunk (Retell's server for this is <span style={code}>sip.retellai.com</span>) and choose Nova as the agent for it.</li>
          <li>In the phone system, send calls to your main number to that Retell SIP address. Decide whether Nova answers first, or the desk phones ring first and Nova answers if nobody picks up.</li>
          <li>Then, here in the portal, an admin opens <b>Human Intelligence Hub → Inbox → AI Call Line → Calls → Connect a number</b> and enters the Retell agent ID or the number Nova answers on. Until this is done, the calls do not appear for your company.</li>
        </ul>
        <Note kind="unsure">I have not tested this with your provider. Retell's community forum has reports of transfers failing on some phone systems, so test it as in step 9 before telling callers to use it.</Note>
      </Step>

      <Step n={8} title="Teach Nova to route by department">
        <ul style={ul}>
          <li>In Retell, open Nova's instructions and paste the block below. It is built from your Departments list.</li>
          <li>In Retell's post-call analysis add a text field called <span style={code}>department</span>. Nova fills it in at the end of each call, and the portal matches it to your list and tags the call.</li>
          <li>For live transfers, add a <b>Transfer Call</b> tool in Retell for each department, with that department's extension or number as the destination.</li>
        </ul>
        {novaText ? (
          <div style={{ marginTop: 12 }}>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.55, background: '#FAFBFC', border: '1px solid ' + C.row, borderRadius: 6, padding: '12px 14px', margin: 0, userSelect: 'all' }}>{novaText}</pre>
            <button onClick={copy} style={{ ...btn('gold', true), marginTop: 8 }}>{copied ? 'Copied' : 'Copy for Nova'}</button>
          </div>
        ) : <Note kind="tip">Add departments first and the block appears here.</Note>}
        <Note kind="tip">The portal only tags the call and keeps the list. Where Nova sends each call is set in Retell, so a change to a department has to be repeated there.</Note>
      </Step>

      <Step n={9} title="Test everything">
        <ul style={ul}>
          <li>From a mobile, ring your main number three times. Ask for a different department each time, then once for something that fits none.</li>
          <li>Check the right phones rang, and that the unclear call went to {fallback?.name || 'your default department'}.</li>
          <li>Open the <b>Calls</b> tab here. Each call should be there with its department, summary, transcript and recording.</li>
          <li>To move a live call between colleagues, press <b>Transfer</b> on the phone, dial the extension, then press <b>Transfer</b> again. Wait for them to answer first if you want to tell them who it is.</li>
          <li>Pull the network cable out of one phone and check calls to its department still reach the others.</li>
        </ul>
      </Step>

      <Step n={10} title="Keep it up to date">
        <p style={p}>When you add or rename a department, change it in three places: the Departments tab here, the phone system (the group and the buttons), and Retell (Nova's instructions and the transfer). You can also ask your AI assistant, by chat or by voice, to add, rename or remove a department here. It can change this list; it cannot change the phone system or Retell.</p>
        <p style={p}>The default department cannot be removed until another one is made the default, so unsure and unanswered calls always have somewhere to go.</p>
      </Step>
    </div>
  )
}
