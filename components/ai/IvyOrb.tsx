'use client'
// Ivy's living orb: a soft glowing sphere that breathes when idle, ripples while it listens, spins a ring while it
// thinks and pulses with a halo while it speaks. Pure CSS, respects reduced-motion.
import React from 'react'

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

export default function IvyOrb({ state = 'idle', size = 48 }: { state?: OrbState; size?: number }) {
  return (
    <span className={`ivy-orb ivy-${state}`} style={{ width: size, height: size }} aria-hidden="true">
      <style>{`
        .ivy-orb{position:relative;display:inline-block;flex:none;border-radius:50%}
        .ivy-orb .core{position:absolute;inset:14%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffffff 0%,#9fe8ff 28%,#3a8bff 70%,#1b3fa8 100%);box-shadow:0 0 14px 2px rgba(80,170,255,.55)}
        .ivy-orb .ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(127,228,255,.0)}
        .ivy-orb .halo{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,rgba(90,180,255,.35),rgba(90,180,255,0) 70%)}
        @media (prefers-reduced-motion:no-preference){
          .ivy-idle .core{animation:ivyBreathe 4s ease-in-out infinite}
          .ivy-listening .core{animation:ivyBreathe 1.6s ease-in-out infinite}
          .ivy-listening .ring{animation:ivyRipple 1.6s ease-out infinite;border-color:rgba(127,228,255,.8)}
          .ivy-listening .ring.two{animation-delay:.8s}
          .ivy-thinking .ring.one{border-color:#7fe4ff;border-top-color:transparent;border-bottom-color:transparent;animation:ivySpin 1s linear infinite}
          .ivy-thinking .core{animation:ivyBreathe 2.2s ease-in-out infinite}
          .ivy-speaking .core{animation:ivyTalk .55s ease-in-out infinite}
          .ivy-speaking .halo{animation:ivyHalo .55s ease-in-out infinite}
        }
        @keyframes ivyBreathe{0%,100%{transform:scale(.92)}50%{transform:scale(1.04)}}
        @keyframes ivyRipple{0%{transform:scale(.7);opacity:.9}100%{transform:scale(1.35);opacity:0}}
        @keyframes ivySpin{to{transform:rotate(360deg)}}
        @keyframes ivyTalk{0%,100%{transform:scale(.9)}35%{transform:scale(1.12)}70%{transform:scale(.98)}}
        @keyframes ivyHalo{0%,100%{transform:scale(1);opacity:.5}50%{transform:scale(1.3);opacity:1}}
      `}</style>
      <span className="halo" />
      <span className="ring one" />
      <span className="ring two" />
      <span className="core" />
    </span>
  )
}
