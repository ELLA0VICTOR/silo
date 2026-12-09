import { Link } from 'react-router-dom'
import type { IconType } from 'react-icons'
import { FiArrowRight, FiArrowUpRight, FiCpu, FiLink, FiMonitor } from 'react-icons/fi'
import { Reveal } from '../components/Reveal.tsx'
import { PHAROS_FAUCET_URL } from '../site.ts'

const STEPS: { Icon: IconType; title: string; body: string; note: string }[] = [
  {
    Icon: FiMonitor, title: 'Open the app',
    body: 'It starts on a live demo agent: real payments it escrowed, reclaimed and rated on Atlantic. No wallet needed to look around.',
    note: 'no install · no sign-up',
  },
  {
    Icon: FiLink, title: 'Connect your wallet',
    body: 'Sign one free message and Silo creates your agent wallet. If it is new, your wallet activates it once with 0.001 PHRS.',
    note: 'any browser wallet · no keys pasted',
  },
  {
    Icon: FiCpu, title: 'Pay for 3 jobs, turn on Autopilot',
    body: 'The sandbox escrows three payments with a test seller. Autopilot reclaims what expires and rates what was delivered.',
    note: 'every write sponsored · gas you paid: 0',
  },
]

export function TryIt() {
  return (
    <section id="try" className="mx-auto max-w-[1280px] scroll-mt-24 px-6 py-24 lg:px-10">
      <Reveal className="max-w-[44rem]">
        <p className="kicker">Try it</p>
        <h2 className="heading mt-5 text-[clamp(2.4rem,4.4vw,3.9rem)]">Three steps.<br /><span className="text-mute">About two minutes.</span></h2>
      </Reveal>
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {STEPS.map(({ Icon, title, body, note }, i) => (
          <Reveal key={title} delay={i * 140}>
            <article className="group relative flex h-full flex-col rounded-[28px] border border-line bg-panel p-8 transition-colors duration-500 hover:border-line-2">
              <div className="flex items-center justify-between">
                <span className="grid h-[46px] w-[46px] place-items-center rounded-2xl border border-line-2 bg-panel-2 text-paper transition-transform duration-500 group-hover:-translate-y-0.5"><Icon size={20} /></span>
                <span className="font-mono text-[13px] text-dim">0{i + 1}</span>
              </div>
              <h3 className="mt-8 text-[22px] font-bold tracking-[-0.02em]">{title}</h3>
              <p className="mt-3 pb-8 text-[16px] leading-relaxed text-mute">{body}</p>
              <p className="mt-auto border-t border-line pt-5 font-mono text-[12.5px] text-dim">{note}</p>
            </article>
          </Reveal>
        ))}
      </div>
      <Reveal delay={200} className="mt-8 flex flex-wrap items-center gap-3">
        <Link to="/app" className="group inline-flex items-center gap-2 rounded-[13px] bg-white px-6 py-3.5 text-[15.5px] font-[620] text-[#09090b] shadow-[0_0_40px_rgba(255,255,255,0.14)] transition-transform duration-300 hover:-translate-y-0.5">
          Open the app <FiArrowRight className="transition-transform duration-300 group-hover:translate-x-0.5" />
        </Link>
        <a href={PHAROS_FAUCET_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-[13px] border border-white/[.14] px-6 py-3.5 text-[15.5px] font-[620] text-paper transition-colors duration-200 hover:border-white/30">
          Get test PHRS <FiArrowUpRight />
        </a>
        <span className="text-[13.5px] text-dim">Reviewers: the read-only demo needs nothing; a fresh account needs only test PHRS from the Pharos faucet.</span>
      </Reveal>
    </section>
  )
}
