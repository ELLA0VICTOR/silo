import type { IconType } from 'react-icons'
import { FiKey, FiSend, FiPauseCircle } from 'react-icons/fi'
import { Reveal } from '../components/Reveal.tsx'

const STEPS: { Icon: IconType; title: string; body: string; foot: string }[] = [
  {
    Icon: FiKey, title: 'Activate once',
    body: 'Silo checks whether the agent\'s address exists on Pharos. If not, one small transfer activates it, and that is the last time it needs gas.',
    foot: 'eth_getProof · isExist',
  },
  {
    Icon: FiSend, title: 'Close out gasless',
    body: 'Reclaims and ratings are signed as native 0x53 transactions. The agent stays the sender; the sponsor pays. Each write is checked before it is signed.',
    foot: 'type 0x53 · msg.sender = buyer',
  },
  {
    Icon: FiPauseCircle, title: 'Never stranded',
    body: 'When the sponsor\'s allowance runs out mid-session, nothing fails silently. Silo pauses with the exact amount still locked and lets you choose.',
    foot: 'wait · self-pay · cancel',
  },
]

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-[1280px] scroll-mt-24 px-6 py-24 lg:px-10">
      <Reveal className="max-w-[44rem]">
        <p className="kicker">How it works</p>
        <h2 className="heading mt-5 text-[clamp(2.4rem,4.4vw,3.9rem)]">Activate once.<br /><span className="text-mute">Run gasless after.</span></h2>
      </Reveal>
      <div className="relative mt-16 grid gap-5 md:grid-cols-3">
        <div aria-hidden="true" className="absolute top-[54px] right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-transparent via-line-2 to-transparent md:block" />
        {STEPS.map(({ Icon, title, body, foot }, i) => (
          <Reveal key={title} delay={i * 140}>
            <article className="group relative h-full rounded-[28px] border border-line bg-panel p-8 transition-colors duration-500 hover:border-line-2">
              <div className="flex items-center justify-between">
                <span className="grid h-[46px] w-[46px] place-items-center rounded-2xl border border-line-2 bg-panel-2 text-paper transition-transform duration-500 group-hover:-translate-y-0.5"><Icon size={20} /></span>
                <span className="font-mono text-[13px] text-dim">0{i + 1}</span>
              </div>
              <h3 className="mt-8 text-[24px] font-bold tracking-[-0.02em]">{title}</h3>
              <p className="mt-3 text-[16px] leading-relaxed text-mute">{body}</p>
              <p className="mt-8 border-t border-line pt-5 font-mono text-[12.5px] text-dim">{foot}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
