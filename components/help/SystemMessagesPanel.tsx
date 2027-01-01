'use client'
// Help Centre -> System messages: published news and updates from NOVOURQ.
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function SystemMessagesPanel() {
  const [messages, setMessages] = useState<any[] | null>(null)
  useEffect(() => { supabase.from('system_messages').select('*').eq('published', true).order('created_at', { ascending: false }).then(({ data }) => setMessages(data ?? [])) }, [])
  if (!messages) return <div style={{ color: '#98A2B3', fontSize: 13 }}>Loading...</div>
  return (
<div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20}}>
              <div>
                <h2 style={{fontSize:20,fontWeight:700,color:'#323338',margin:'0 0 4px'}}>System Messages</h2>
                <div style={{fontSize:13,color:'#667085'}}>Platform updates, new features and announcements for the portal.</div>
              </div>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              {messages.length===0?(<div style={{background:'#fff',borderRadius:12,border:'1px solid #E4E7EC',padding:40,textAlign:'center',color:'#98A2B3'}}><div style={{fontSize:32,marginBottom:8}}>🔔</div><div style={{fontSize:14,fontWeight:600,color:'#323338',marginBottom:4}}>No messages yet</div><div style={{fontSize:13}}>System announcements will appear here.</div></div>):messages.map(msg=>{
                const colors:any = {success:{bg:'#ECFDF5',border:'#6EE7B7',icon:'✅',tag:'#10B981',tagBg:'#ECFDF5'},info:{bg:'#FBF4E6',border:'#93C5FD',icon:'ℹ️',tag:'#89CFF0',tagBg:'#FBF4E6'},update:{bg:'#FBF4E6',border:'#A5B4FC',icon:'🚀',tag:'#89CFF0',tagBg:'#FBF4E6'},warning:{bg:'#FFFBEB',border:'#89CFF0',icon:'⚠️',tag:'#F59E0B',tagBg:'#FFFBEB'}}
                const c = colors[msg.type]??colors.info
                return(<div key={msg.id} style={{background:c.bg,borderRadius:12,border:'1px solid '+c.border,padding:20,display:'flex',gap:14}}>
                  <span style={{fontSize:24,flexShrink:0}}>{c.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
                      <div style={{fontSize:14,fontWeight:600,color:'#323338'}}>{msg.title}</div>
                      <span style={{fontSize:10,fontWeight:700,background:c.tagBg,color:c.tag,border:'1px solid '+c.border,padding:'2px 8px',borderRadius:20,textTransform:'uppercase'}}>{msg.type}</span>
                    </div>
                    {msg.body&&<div style={{fontSize:13,color:'#344054',lineHeight:1.6}}>{msg.body}</div>}
                    <div style={{fontSize:11,color:'#98A2B3',marginTop:6}}>{new Date(msg.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</div>
                  </div>
                </div>)
              })}
            </div>
          </div>
  )
}
