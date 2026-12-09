import { Link } from 'react-router-dom'
import { BeamCanvas } from '../components/BeamCanvas.tsx'
import { Reveal } from '../components/Reveal.tsx'

// Both lines sit just below the descenders (p, j, g), like a ruled baseline under the words.
function SolidUnderline() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute -bottom-[0.2em] left-0 flex w-[calc(100%+0.12em)] items-center">
      <span className="underline-grow h-[2px] flex-1 bg-accent" />
      <span className="underline-dot -ml-px h-[9px] w-[9px] rounded-full bg-accent ring-[5px] ring-accent/15" />
    </span>
  )
}

/** Dashed rule with a blinking text cursor at its end, as if the line is still being typed. */
function DashedUnderline() {
  return (
    <>
      <span aria-hidden="true" className="underline-grow-early pointer-events-none absolute -bottom-[0.2em] left-0 h-0 w-full border-t-2 border-dashed border-white/35" />
      <span aria-hidden="true" className="caret pointer-events-none absolute -right-[0.07em] -bottom-[0.2em] h-[0.5em] w-[0.035em] min-w-[2px] bg-paper" />
    </>
  )
}

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px] transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true">
      <path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
    </svg>
  )
}

export function Hero() {
  // The beam's core runs through the vertical centre of the hero, so the headline starts just above the middle
  // and the light falls across it; the subtext and button sit below, in the dimmer part of the light.
  return (
    <section className="relative isolate min-h-[max(100svh,720px)] overflow-hidden bg-ink pt-[clamp(210px,39vh,400px)] pb-28">
      <BeamCanvas />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-ink" />

      <div className="relative mx-auto w-full max-w-[1240px] px-6 text-center">
        <Reveal>
          <h1 className="display mx-auto max-w-[1050px] text-[clamp(2.9rem,6.6vw,5.94rem)] text-paper">
            Every <span className="relative inline-block">paid job,<DashedUnderline /></span>
            <br />
            closed out <span className="relative inline-block">gasless.<SolidUnderline /></span>
          </h1>
        </Reveal>
        <Reveal delay={140}>
          <p className="mx-auto mt-9 max-w-[720px] text-[clamp(1.05rem,1.49vw,1.34rem)] leading-[1.64] text-mute">
            Reclaim expired escrow holds and rate delivered work from your agent's own address, with Pharos sponsorship paying the gas.
          </p>
        </Reveal>
        <Reveal delay={260} className="mt-9 flex justify-center">
          <Link to="/app" className="group inline-flex items-center gap-1.5 rounded-[13px] bg-white px-6 py-3.5 text-[15.5px] font-[620] text-[#09090b] shadow-[0_0_40px_rgba(255,255,255,0.16)] transition-transform duration-300 hover:-translate-y-0.5">
            Launch app <Chevron />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
