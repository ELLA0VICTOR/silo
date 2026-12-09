import { FiArrowUpRight } from 'react-icons/fi'
import { Reveal } from '../components/Reveal.tsx'
import { addressLink, CONTRACT_LIST, PROOF, short, txLink, type ProofOutcome } from '../site.ts'

const OUTCOME: Record<ProofOutcome, { label: string; className: string }> = {
  sponsored: { label: 'Sponsored', className: 'bg-mint/10 text-mint' },
  'sender-paid': { label: 'Sender paid', className: 'bg-rose/10 text-rose' },
  fixture: { label: 'Fixture', className: 'bg-line-2/70 text-mute' },
}

export function Proof() {
  return (
    <section id="proof" className="mx-auto max-w-[1280px] scroll-mt-24 px-6 py-24 lg:px-10">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
        <Reveal>
          <p className="kicker">Proof on Atlantic</p>
          <h2 className="heading mt-5 text-[clamp(2.4rem,4.4vw,3.9rem)]">Receipts, not promises.</h2>
        </Reveal>
        <Reveal delay={100}>
          <p className="max-w-[34rem] text-[18px] leading-relaxed text-mute lg:ml-auto">
            Every claim on this page is a confirmed transaction. Who paid is read from the sender's balance before and after,
            never from the receipt's payer field, which names the sponsor even when the sender was charged.
          </p>
        </Reveal>
      </div>

      <Reveal delay={160} className="mt-14">
        <div className="overflow-hidden rounded-[28px] border border-line bg-panel">
          <div className="hidden grid-cols-[1.3fr_120px_150px_1.4fr_36px] border-b border-line px-7 py-4 font-mono text-[11.5px] tracking-[0.14em] text-dim uppercase md:grid">
            <span>Transaction</span><span>Outcome</span><span>Gas paid by</span><span>Evidence</span><span />
          </div>
          {PROOF.map((row) => (
            <a key={row.hash} href={txLink(row.hash)} target="_blank" rel="noreferrer"
              className="group grid gap-2 border-b border-line px-7 py-5 transition-colors duration-300 last:border-0 hover:bg-panel-2 md:grid-cols-[1.3fr_120px_150px_1.4fr_36px] md:items-center md:gap-0">
              <span>
                <span className="block text-[16px] font-semibold text-paper">{row.label}</span>
                <span className="font-mono text-[12.5px] text-dim">{short(row.hash, 10, 6)}</span>
              </span>
              <span><span className={`inline-flex rounded-md px-2 py-1 font-mono text-[11.5px] font-medium uppercase ${OUTCOME[row.outcome].className}`}>{OUTCOME[row.outcome].label}</span></span>
              <span className="font-mono text-[13.5px] text-paper/85">{row.paidBy}</span>
              <span className="text-[14.5px] text-mute">{row.detail}</span>
              <FiArrowUpRight className="hidden text-dim transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-paper md:block" />
            </a>
          ))}
        </div>
      </Reveal>

      <Reveal delay={120} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CONTRACT_LIST.map((contract) => (
          <a key={contract.name} href={addressLink(contract.address)} target="_blank" rel="noreferrer"
            className="group flex items-center justify-between rounded-2xl border border-line bg-panel/60 px-5 py-4 transition-colors duration-300 hover:border-line-2">
            <span>
              <span className="block text-[15px] font-semibold">{contract.name}</span>
              <span className="font-mono text-[12px] text-dim">{contract.note} · {short(contract.address)}</span>
            </span>
            <FiArrowUpRight className="text-dim transition-colors group-hover:text-paper" />
          </a>
        ))}
      </Reveal>
    </section>
  )
}
