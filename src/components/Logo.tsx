import { useId } from 'react'

/**
 * Silo mark: a solid disc with two arrows cut out of it, curving into an "S". The top arrow sweeps right and the
 * bottom one returns left: S for Silo, and funds coming back to the payer. The arrows are a mask, so they show
 * whatever is behind the mark.
 */
export const MARK_PATHS = {
  upper: 'M9.4 16.6v-1.2A4.6 4.6 0 0 1 14 10.8h8.4',
  upperHead: 'M19.8 8.2l2.6 2.6-2.6 2.6',
  lower: 'M22.6 15.4v1.2a4.6 4.6 0 0 1-4.6 4.6H9.6',
  lowerHead: 'M12.2 18.6l-2.6 2.6 2.6 2.6',
}

export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <defs>
        <mask id={id}>
          <circle cx="16" cy="16" r="14.5" fill="#fff" />
          <g fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            {Object.values(MARK_PATHS).map((d) => <path key={d} d={d} />)}
          </g>
        </mask>
      </defs>
      <circle cx="16" cy="16" r="14.5" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[#f5f5f6] ${className}`}>
      <LogoMark />
      <span className="text-[17px] font-[700] tracking-[-0.03em]">Silo</span>
    </span>
  )
}
