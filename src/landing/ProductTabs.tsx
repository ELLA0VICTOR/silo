import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { IconType } from 'react-icons'
import { FiArrowRight, FiCheck, FiCopy, FiCpu, FiRotateCcw, FiShield, FiStar, FiX, FiAlertTriangle } from 'react-icons/fi'
import { Reveal } from '../components/Reveal.tsx'

type TabId = 'reclaim' | 'rate' | 'guard' | 'autopilot'

const TABS: { id: TabId; label: string; Icon: IconType; index: string; title: string; body: string }[] = [
  {
    id: 'reclaim', label: 'Reclaim', Icon: FiRotateCcw, index: '01',
    title: 'Get stuck money back.',
    body: 'When a seller goes quiet, the buyer\'s payment sits in escrow. After the deadline only the buyer\'s own address can reclaim it. Silo sends that reclaim for free.',
  },
  {
    id: 'rate', label: 'Rate', Icon: FiStar, index: '02',
    title: 'Every job, on the record.',
    body: 'Delivered work is rated on ERC-8004 from the address that paid, with the rating tied to the payment. No relayer can sign it for you, and the buyer still spends nothing.',
  },
  {
    id: 'guard', label: 'Guard', Icon: FiShield, index: '03',
    title: 'Nothing doomed gets sent.',
    body: 'Before signing, Silo predicts the sponsor\'s decision at the real base fee, simulates the call and sizes gas to the allowance. Predicted rejections and reverts never leave the device.',
  },
  {
    id: 'autopilot', label: 'Autopilot', Icon: FiCpu, index: '04',
    title: 'Close-out runs itself.',
    body: 'The agent sorts every job, queues the writes and sends them one at a time. When the free allowance runs out it stops and asks: wait, pay this one yourself, or cancel.',
  },
]

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-[9px] border border-white/[.09] px-2.5 py-1.5 text-[12px] text-[#a9a9b1]">{children}</span>
}

function CardShell({ icon: Icon, kicker, title, status, children, chips }: { icon: IconType; kicker: string; title: string; status: ReactNode; children: ReactNode; chips: string[] }) {
  return (
    <div className="overflow-hidden rounded-[26px] border border-white/[.09] bg-[#0c0c0d] shadow-[0_40px_100px_rgba(0,0,0,0.55)]">
      <div className="flex items-center justify-between border-b border-white/[.07] px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-[38px] w-[38px] place-items-center rounded-[11px] border border-white/[.09] bg-[#141416] text-[#c9bdf0]"><Icon size={16} /></span>
          <div>
            <p className="text-[10.5px] font-[680] tracking-[0.1em] text-[#8a8a93] uppercase">{kicker}</p>
            <p className="text-[15.5px] font-[620] text-paper">{title}</p>
          </div>
        </div>
        {status}
      </div>
      <div className="p-5">{children}</div>
      <div className="flex flex-wrap gap-2 px-5 pb-5">{chips.map((chip) => <Chip key={chip}>{chip}</Chip>)}</div>
    </div>
  )
}

const Pill = ({ tone, children }: { tone: 'mint' | 'rose' | 'amber' | 'sky' | 'dim'; children: ReactNode }) => {
  const tones = {
    mint: 'bg-mint/10 text-mint', rose: 'bg-rose/10 text-rose', amber: 'bg-warn/10 text-warn', sky: 'bg-sky/10 text-sky', dim: 'bg-line-2/60 text-mute',
  }
  return <span className={`inline-flex rounded-md px-2 py-1 font-mono text-[11.5px] font-medium tracking-wide uppercase ${tones[tone]}`}>{children}</span>
}

function ReclaimCard() {
  const rows = [
    { job: '#3', what: 'Translate catalog', amount: '5.00', state: <Pill tone="rose">expired</Pill>, action: <span className="text-mint">reclaim</span> },
    { job: '#2', what: 'Summarize filings', amount: '3.00', state: <Pill tone="mint">delivered</Pill>, action: <span className="text-sky">rate</span> },
    { job: '#4', what: 'Label 900 images', amount: '2.50', state: <Pill tone="amber">held</Pill>, action: <span className="text-mute">in 42s</span> },
    { job: '#1', what: 'Price check', amount: '1.00', state: <Pill tone="dim">reclaimed</Pill>, action: <span className="text-dim">skip</span> },
  ]
  return (
    <CardShell icon={FiRotateCcw} kicker="Escrow" title="demo-seller" chips={['tUSD', 'AuthCaptureEscrow v1.1', 'Buyer PHRS: 0']}
      status={<span className="flex items-center gap-2 font-mono text-[12px] font-semibold tracking-[0.12em] text-rose"><span className="h-1.5 w-1.5 rounded-full bg-rose" />OFFLINE</span>}>
      <div className="mb-5 flex items-center justify-between rounded-2xl border border-line-2 bg-ink/60 px-5 py-4 font-mono text-[13.5px] text-mute">
        <span>11.50 tUSD locked across 4 jobs</span><FiCopy className="text-dim" />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line-2">
        <div className="min-w-[470px]">
        <div className="grid grid-cols-[52px_1fr_80px_100px_70px] border-b border-line px-5 py-3 font-mono text-[11px] tracking-[0.12em] text-dim uppercase">
          <span>Job</span><span>Task</span><span>tUSD</span><span>State</span><span>Next</span>
        </div>
        {rows.map((row) => (
          <div key={row.job} className="grid grid-cols-[52px_1fr_80px_100px_70px] items-center border-b border-line px-5 py-3.5 font-mono text-[13px] last:border-0">
            <span className="text-dim">{row.job}</span><span className="truncate pr-3 text-paper/90">{row.what}</span>
            <span className="text-paper/80">{row.amount}</span><span>{row.state}</span><span>{row.action}</span>
          </div>
        ))}
        </div>
      </div>
    </CardShell>
  )
}

function RateCard() {
  return (
    <CardShell icon={FiStar} kicker="ERC-8004 feedback" title="agent #0 · demo-seller" chips={['author = buyer', 'feedbackHash = payment', 'Sponsored']}
      status={<Pill tone="mint">confirmed</Pill>}>
      <div className="space-y-5">
        <div>
          <div className="mb-2 flex items-baseline justify-between"><span className="text-mute">Score</span><span className="text-[34px] font-bold tracking-tight text-paper">90<span className="text-[16px] text-dim"> /100</span></span></div>
          <div className="h-2 overflow-hidden rounded-full bg-line-2"><div className="h-full w-[90%] rounded-full bg-gradient-to-r from-paper/60 to-mint" /></div>
        </div>
        <dl className="grid grid-cols-[110px_1fr] gap-y-3 rounded-2xl border border-line-2 bg-ink/60 p-5 font-mono text-[13px]">
          <dt className="text-dim">tags</dt><dd className="flex gap-2"><Pill tone="sky">x402</Pill><Pill tone="mint">delivered</Pill></dd>
          <dt className="text-dim">author</dt><dd className="text-paper/90">0x1B5C…7200 (buyer)</dd>
          <dt className="text-dim">payment</dt><dd className="truncate text-paper/90">job #2 · 3.00 tUSD captured</dd>
          <dt className="text-dim">gas paid by</dt><dd className="text-mint">FaucetSponsor</dd>
        </dl>
      </div>
    </CardShell>
  )
}

function GuardCard() {
  const checks = [
    { ok: true, code: 'SPONSOR_WILL_PAY', note: 'willPay at base fee 1 gwei' },
    { ok: true, code: 'WITHIN_ALLOWANCE', note: '0.000072 of 0.0098 PHRS' },
    { ok: true, code: 'GAS_SIZE_OK', note: 'limit 71,534, not +20%' },
    { ok: false, code: 'BODY_WILL_REVERT', note: 'job #1 already reclaimed' },
  ]
  return (
    <CardShell icon={FiShield} kicker="Preflight" title="reclaim(job #1)" chips={['Faithful willPay', 'Body simulation', 'Allowance-aware gas']}
      status={<span className="flex items-center gap-2 font-mono text-[12px] font-semibold tracking-[0.12em] text-rose"><FiX />NOT SENT</span>}>
      <ul className="space-y-2.5">
        {checks.map((check) => (
          <li key={check.code} className={`flex items-center justify-between rounded-2xl border px-5 py-3.5 ${check.ok ? 'border-line-2 bg-ink/50' : 'border-rose/30 bg-rose/[0.06]'}`}>
            <span className="flex items-center gap-3 font-mono text-[13px]">
              <span className={`grid h-6 w-6 place-items-center rounded-full ${check.ok ? 'bg-mint/10 text-mint' : 'bg-rose/15 text-rose'}`}>{check.ok ? <FiCheck size={13} /> : <FiX size={13} />}</span>
              <span className="text-paper/90">{check.code}</span>
            </span>
            <span className="hidden text-[13px] text-mute sm:block">{check.note}</span>
          </li>
        ))}
      </ul>
    </CardShell>
  )
}

function AutopilotCard() {
  const steps = [
    { tone: 'mint' as const, text: 'Scanned 4 jobs with free reads', meta: '0 gas' },
    { tone: 'mint' as const, text: 'Reclaimed job #3', meta: '+5.00 tUSD' },
    { tone: 'mint' as const, text: 'Rated job #2', meta: 'ERC-8004' },
    { tone: 'dim' as const, text: 'Skipped job #1, already closed', meta: 'not sent' },
    { tone: 'amber' as const, text: 'Allowance spent, 6 writes queued', meta: 'paused' },
  ]
  return (
    <CardShell icon={FiCpu} kicker="Autopilot" title="close-out session" chips={['Serialized sends', 'Resumes from receipts', 'No LLM in the send path']}
      status={<Pill tone="amber">waiting</Pill>}>
      <ol className="relative space-y-4 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-px before:bg-line-2">
        {steps.map((step) => (
          <li key={step.text} className="relative flex items-center justify-between text-[14.5px]">
            <span className={`absolute -left-6 top-1/2 h-[15px] w-[15px] -translate-y-1/2 rounded-full border-2 border-panel ${step.tone === 'mint' ? 'bg-mint' : step.tone === 'amber' ? 'bg-warn' : 'bg-line-2'}`} />
            <span className={step.tone === 'dim' ? 'text-dim' : 'text-paper/90'}>{step.text}</span>
            <span className="font-mono text-[12.5px] text-dim">{step.meta}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex items-center gap-2 rounded-2xl border border-warn/25 bg-warn/[0.06] p-3">
        <FiAlertTriangle className="ml-1 shrink-0 text-warn" />
        <span className="mr-auto text-[13.5px] text-paper/85">3.50 tUSD still locked</span>
        {['Wait', 'Self-pay', 'Cancel'].map((label, i) => (
          <span key={label} className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold ${i === 0 ? 'bg-paper text-ink' : 'border border-line-2 text-mute'}`}>{label}</span>
        ))}
      </div>
    </CardShell>
  )
}

const CARDS: Record<TabId, () => ReactNode> = { reclaim: ReclaimCard, rate: RateCard, guard: GuardCard, autopilot: AutopilotCard }

const FRAME_PAD = 24
const TAB_TOP = 24
const TAB_H = 80
const PANEL_TOP = 128
const R = 40
const C = 64

/** One continuous outline: the active tab's rounded top flows into the panel through concave fillets. */
function outlinePath(width: number, height: number, a: number, b: number) {
  const L = FRAME_PAD
  const Rx = width - FRAME_PAD
  const B = height - FRAME_PAD
  const first = a - L < 2
  const last = Rx - b < 2
  let d = `M ${L} ${B - R}`
  if (first) d += ` L ${L} ${TAB_TOP + R} A ${R} ${R} 0 0 1 ${L + R} ${TAB_TOP}`
  else d += ` L ${L} ${PANEL_TOP + R} A ${R} ${R} 0 0 1 ${L + R} ${PANEL_TOP} L ${a - C} ${PANEL_TOP} A ${C} ${C} 0 0 0 ${a} ${PANEL_TOP - C} A ${R} ${R} 0 0 1 ${a + R} ${TAB_TOP}`
  d += ` L ${b - R} ${TAB_TOP} A ${R} ${R} 0 0 1 ${b} ${TAB_TOP + R}`
  if (last) d += ` L ${Rx} ${B - R}`
  else d += ` A ${C} ${C} 0 0 0 ${b + C} ${PANEL_TOP} L ${Rx - R} ${PANEL_TOP} A ${R} ${R} 0 0 1 ${Rx} ${PANEL_TOP + R} L ${Rx} ${B - R}`
  d += ` A ${R} ${R} 0 0 1 ${Rx - R} ${B} L ${L + R} ${B} A ${R} ${R} 0 0 1 ${L} ${B - R} Z`
  return d
}

export function ProductTabs() {
  const [active, setActive] = useState<TabId>('reclaim')
  const frameRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [geometry, setGeometry] = useState<{ w: number; h: number; a: number; b: number } | null>(null)
  const tab = TABS.find((t) => t.id === active)!
  const Card = CARDS[active]

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => {
      const f = frame.getBoundingClientRect()
      const button = tabRefs.current[active]?.getBoundingClientRect()
      // The connected outline needs room for its fillets; narrow screens use plain pills instead.
      if (!button || f.width < 760) return setGeometry(null)
      setGeometry({ w: f.width, h: f.height, a: button.left - f.left, b: button.right - f.left })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [active])

  const connected = geometry !== null

  return (
    <section id="product" className="scroll-mt-24 bg-ink pt-[clamp(24px,4vw,56px)] pb-[clamp(104px,12vw,170px)]">
      <Reveal className="mx-auto w-[min(calc(100%-48px),1240px)]">
        <div ref={frameRef} className={`relative isolate rounded-[42px] p-6 ${connected ? 'bg-[#030304]' : 'rounded-[30px] border border-white/10 bg-[#0d0d0e] p-[18px]'}`}>
          {connected && (
            <svg className="pointer-events-none absolute inset-0 z-[1] h-full w-full overflow-visible" viewBox={`0 0 ${geometry.w} ${geometry.h}`} preserveAspectRatio="none" aria-hidden="true">
              <path d={outlinePath(geometry.w, geometry.h, geometry.a, geometry.b)} fill="#0a0a0b" stroke="#ffffff29" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="transition-[d] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" />
            </svg>
          )}

          <div role="tablist" aria-label="Silo capabilities" className={`relative z-[2] grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-[clamp(12px,2vw,28px)] ${connected ? 'h-[104px] items-start' : ''}`}>
            {TABS.map(({ id, label, Icon }) => {
              const selected = active === id
              return (
                <button key={id} ref={(node) => { tabRefs.current[id] = node }} type="button" role="tab" aria-selected={selected} onClick={() => setActive(id)}
                  style={{ height: connected ? TAB_H : undefined }}
                  className={`group flex min-w-0 items-center justify-center gap-3 rounded-full px-4 text-[clamp(.93rem,1.3vw,1.05rem)] font-[620] transition-colors duration-200 ${connected ? '' : 'h-[54px]'} ${
                    selected
                      ? `text-white ${connected ? 'border border-transparent' : 'border border-white/[.18] bg-[#202023]'}`
                      : 'border border-white/[.09] bg-[#101012] text-[#9b9ba3] hover:border-white/20 hover:bg-[#19191c] hover:text-[#f5f5f6]'
                  }`}>
                  <Icon size={24} strokeWidth={selected ? 2.2 : 1.7} className="shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              )
            })}
          </div>

          <div className={`relative z-[2] ${connected ? '' : 'mt-4 rounded-[24px] border border-white/10 bg-[#0a0a0b]'}`}>
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[40px]">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_73%_30%,rgb(131_103_199/.10),transparent_35rem)]" />
            </div>
            <article key={active} className="fade-swap relative grid min-h-[600px] items-center gap-x-[clamp(32px,4vw,60px)] gap-y-10 p-[clamp(28px,4.6vw,64px)] lg:grid-cols-[minmax(0,.78fr)_minmax(0,1.22fr)]">
              <div className="max-w-[470px]">
                <p className="kicker">{tab.index} / {tab.label}</p>
                <h2 className="heading mt-[22px] max-w-[13ch] text-[clamp(2.2rem,3.2vw,3.25rem)] text-paper">{tab.title}</h2>
                <p className="mt-6 max-w-[41ch] text-[clamp(1rem,1.2vw,1.1rem)] leading-[1.6] text-mute">{tab.body}</p>
                <Link to="/app" className="group mt-[30px] inline-flex items-center gap-2 rounded-[13px] border border-white/[.14] px-5 py-3 text-[15px] font-[620] text-paper transition-colors duration-200 hover:border-white/30">
                  Explore <FiArrowRight className="transition-transform duration-300 group-hover:translate-x-0.5" />
                </Link>
              </div>
              <Card />
            </article>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
