import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { BeamCanvas } from '../components/BeamCanvas.tsx'
import { Reveal } from '../components/Reveal.tsx'

function SolidUnderline() {
  return (
    <span aria-hidden="true" className="silo-hero-mark pointer-events-none flex items-center">
      <span className="underline-grow h-[2px] flex-1 bg-accent" />
      <span className="underline-dot -ml-px size-[6px] rounded-full bg-accent ring-[3px] ring-accent/15" />
    </span>
  )
}

/** Dashed rule with a blinking text cursor at its end, as if the line is still being typed. */
function DashedUnderline() {
  return (
    <span aria-hidden="true" className="silo-hero-mark pointer-events-none">
      <span className="underline-grow-early block border-t border-dashed border-white/40" />
      <span className="caret silo-hero-caret bg-paper" />
    </span>
  )
}

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true">
      <path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
    </svg>
  )
}

export function Hero() {
  const copyRef = useRef<HTMLDivElement>(null)

  return (
    <section className="silo-hero relative isolate overflow-hidden bg-ink">
      <BeamCanvas copyRef={copyRef} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-ink" />

      <div className="relative mx-auto w-full max-w-[1240px] px-4 text-center sm:px-6">
        <div ref={copyRef}>
          <Reveal>
            <h1 className="silo-hero-title display mx-auto max-w-[64rem] text-paper">
              <span className="block">Every <span className="relative inline-block whitespace-nowrap">paid job,<DashedUnderline /></span></span>
              {' '}
              <span className="silo-hero-line block">closed out <span className="relative inline-block whitespace-nowrap">gasless.<SolidUnderline /></span></span>
            </h1>
          </Reveal>
          <Reveal delay={140}>
            <p className="silo-hero-intro mx-auto max-w-[43rem] text-[#b6b6be]">
              Reclaim expired escrow holds and rate delivered work from your agent's own address, with Pharos sponsorship paying the gas.
            </p>
          </Reveal>
        </div>
        <Reveal delay={260} className="silo-hero-action flex justify-center">
          <Link to="/app" className="group inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-[18px] py-2.5 text-sm font-[620] text-[#09090b] shadow-[0_0_30px_rgba(255,255,255,0.13)] transition-transform duration-300 hover:-translate-y-0.5">
            Launch app <Chevron />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
