// Small shared pieces for the console, in the landing page's visual language.
import type { ReactNode } from 'react'
import { formatUnits } from 'viem'

export function Card({ title, kicker, action, children, className = '' }: { title?: ReactNode; kicker?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[26px] border border-white/[.09] bg-[#0a0a0b] ${className}`}>
      {(title || kicker || action) && (
        <header className="flex items-center justify-between gap-4 border-b border-white/[.07] px-5 py-4">
          <div>
            {kicker && <p className="text-[10.5px] font-[680] tracking-[0.1em] text-[#8a8a93] uppercase">{kicker}</p>}
            {title && <h2 className="text-[16px] font-[620] text-paper">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export type Tone = 'mint' | 'rose' | 'warn' | 'sky' | 'dim' | 'violet'
const tones: Record<Tone, string> = {
  mint: 'bg-mint/10 text-mint', rose: 'bg-rose/10 text-rose', warn: 'bg-warn/10 text-warn',
  sky: 'bg-sky/10 text-sky', dim: 'bg-white/[.06] text-mute', violet: 'bg-violet/10 text-violet',
}
export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] font-medium tracking-wide uppercase ${tones[tone]}`}>{children}</span>
}

export const usd = (value: bigint) => Number(formatUnits(value, 6)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const phrs = (value: bigint, digits = 6) => Number(formatUnits(value, 18)).toFixed(digits)

export function countdown(seconds: number) {
  if (seconds <= 0) return 'now'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h) return `${h}h ${m}m`
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`
  return `${s}s`
}

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
