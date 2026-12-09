import { Link } from 'react-router-dom'
import { FiGithub, FiTwitter } from 'react-icons/fi'
import { Reveal } from '../components/Reveal.tsx'
import { Logo, LogoMark } from '../components/Logo.tsx'
import { REPO_URL } from '../site.ts'

export function OpenSource() {
  return (
    <section id="docs" className="mx-auto max-w-[1100px] scroll-mt-24 px-6 py-24 lg:px-10">
      <Reveal>
        <div className="soft-grid relative overflow-hidden rounded-[32px] border border-line bg-gradient-to-b from-[#0f0e13] to-panel px-8 py-20 text-center">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[34rem] -translate-x-1/2 rounded-full bg-violet/[0.06] blur-3xl" />
          <Reveal delay={80}><FiGithub size={58} className="mx-auto text-paper" /></Reveal>
          <Reveal delay={160}>
            <p className="mt-7 kicker inline-flex items-center gap-3">
              <span className="h-px w-6 bg-violet" />Built in the open
            </p>
          </Reveal>
          <Reveal delay={240}>
            <h2 className="heading mx-auto mt-5 text-[clamp(2.4rem,4.8vw,4.2rem)]">Fork it. Rerun it.<br />Verify it.</h2>
          </Reveal>
          <Reveal delay={320}>
            <p className="mx-auto mt-6 max-w-[38rem] text-[17px] leading-relaxed text-mute">
              The contracts, engine, agent and verifier are MIT-licensed. One command replays the close-out and the boundary
              cases on Atlantic from a fresh account, and writes the receipts to disk.
            </p>
          </Reveal>
          <Reveal delay={400} className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2.5 rounded-2xl bg-paper px-6 py-3.5 text-[15.5px] font-semibold text-ink transition-transform duration-300 hover:-translate-y-0.5">
              <FiGithub /> View source
            </a>
            <code className="rounded-2xl border border-line-2 bg-ink/70 px-5 py-3.5 font-mono text-[14px] text-mute"><span className="text-accent">$</span> npm run verify</code>
          </Reveal>
        </div>
      </Reveal>
    </section>
  )
}

export function FinalCta() {
  return (
    <section className="relative overflow-hidden py-32">
      <div className="soft-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <div className="pointer-events-none absolute top-1/2 left-1/2 h-72 w-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper/[0.05] blur-3xl" />
      <div className="relative mx-auto max-w-[900px] px-6 text-center">
        <Reveal><LogoMark size={54} className="mx-auto text-paper" /></Reveal>
        <Reveal delay={120}>
          <h2 className="heading mt-8 text-[clamp(2.6rem,5.2vw,4.4rem)]">Agents pay.<br />Silo closes out.</h2>
        </Reveal>
        <Reveal delay={240}>
          <Link to="/app" className="mt-10 inline-flex rounded-2xl bg-paper px-7 py-3.5 text-[16px] font-semibold text-ink shadow-[0_10px_50px_rgba(255,255,255,0.14)] transition-transform duration-300 hover:-translate-y-0.5">
            Launch app
          </Link>
        </Reveal>
      </div>
    </section>
  )
}

const COLUMNS = [
  { title: 'Product', links: [['Reclaim', '#product'], ['Rate', '#product'], ['Guard', '#product'], ['Autopilot', '#product']] },
  { title: 'Resources', links: [['How it works', '#how'], ['Proof', '#proof'], ['Source', REPO_URL]] },
  { title: 'Network', links: [['Pharos', 'https://www.pharos.xyz'], ['PharosScan', 'https://atlantic.pharosscan.xyz'], ['Docs', 'https://docs.pharos.xyz']] },
]

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-6 py-16 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-10">
        <div>
          <Logo />
          <p className="mt-5 max-w-[22rem] text-[14.5px] leading-relaxed text-mute">
            Gasless close-out for agents that pay: reclaim held funds and rate delivered work on Pharos.
          </p>
        </div>
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <p className="text-[14.5px] font-semibold">{column.title}</p>
            <ul className="mt-5 space-y-3.5">
              {column.links.map(([label, href]) => (
                <li key={label}>
                  <a href={href} {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})} className="text-[14px] text-mute transition-colors hover:text-paper">{label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto flex max-w-[1280px] items-center justify-between border-t border-line px-6 py-6 text-[13px] text-dim lg:px-10">
        <span>© 2026 Silo · Built for Pharos Build Gasless</span>
        <span className="flex gap-4">
          <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label="GitHub" className="hover:text-paper"><FiGithub size={16} /></a>
          <a href="https://x.com/pharos_network" target="_blank" rel="noreferrer" aria-label="Pharos on X" className="hover:text-paper"><FiTwitter size={16} /></a>
        </span>
      </div>
    </footer>
  )
}
