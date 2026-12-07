'use client'
// For everyone outside NOVOURQ's own staff, shows the original name "Novourq Cloud AI" wherever the
// portal says The Holy Trinity / Holy Ghost / Father / Son. Staff see the Trinity names untouched.
import { useEffect } from 'react'
import { toCloudName } from '@/lib/ai-brand'
import { startAiBrand, useAiBrand } from '@/lib/use-ai-brand'

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt']
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT', 'CODE'])

function fixNode(n: Node) {
  if (n.nodeType === Node.TEXT_NODE) {
    const p = n.parentElement
    if (p && (SKIP.has(p.tagName) || p.isContentEditable)) return
    const t = n.nodeValue ?? ''
    if (!/Trinity|TRINITY|Holy|HOLY|Father|The Son/.test(t)) return
    const s = toCloudName(t); if (s !== t) n.nodeValue = s
  } else if (n.nodeType === Node.ELEMENT_NODE) {
    const el = n as Element
    if (SKIP.has(el.tagName)) return
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v && /Trinity|Holy|Father|The Son/.test(v)) { const s = toCloudName(v); if (s !== v) el.setAttribute(a, s) } }
    el.childNodes.forEach(fixNode)
  }
}

export default function BrandSwap() {
  const brand = useAiBrand()
  useEffect(() => { startAiBrand() }, [])
  useEffect(() => {
    if (brand !== 'cloud') return
    fixNode(document.body)
    document.title = toCloudName(document.title)
    const mo = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') fixNode(m.target)
        else if (m.type === 'attributes') fixNode(m.target)
        else m.addedNodes.forEach(fixNode)
      }
    })
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
    return () => mo.disconnect()
  }, [brand])
  return null
}
