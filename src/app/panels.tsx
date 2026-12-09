import { useState } from 'react'
import { FiAlertTriangle, FiArrowUpRight, FiBox, FiCheck, FiCopy, FiCpu, FiPackage, FiRotateCcw, FiStar, FiTruck, FiX } from 'react-icons/fi'
import type { CloseoutJob } from '../../core/closeout.ts'
import { EXPLORER } from '../../core/chain.ts'
import { DEMO_GAS_LIMIT, type ConsoleState, type Entry } from './useConsole.ts'
import { shortAddress, type Wallet } from './wallets.ts'
import { PHAROS_FAUCET_URL } from '../site.ts'
import { countdown, phrs, Pill, Spinner, usd, type Tone } from './ui.tsx'

const STAGE_LABEL = { preflight: 'Checking with the sponsor', signing: 'Signing 0x53', broadcast: 'Broadcasting', confirming: 'Confirming on Atlantic' } as const

function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-[24px] border border-white/[.08] bg-[#0a0a0b] ${className}`}>{children}</section>
}

function PanelHead({ kicker, title, right }: { kicker: string; title: string; right?: React.ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-4 px-4 pt-4 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4">
      <div>
        <p className="text-[10.5px] font-[680] tracking-[0.1em] text-[#8a8a93] uppercase">{kicker}</p>
        <h2 className="mt-0.5 text-[17px] font-[620] tracking-[-0.01em] text-paper">{title}</h2>
      </div>
      {right}
    </header>
  )
}

/* ---------- Summary ---------- */

export function SummaryCard({ wallet, state, onActivate, canActivate, activateFromOwner = false }: { wallet: Wallet; state: ConsoleState; onActivate: () => void; canActivate: boolean; activateFromOwner?: boolean }) {
  const { activation, balances, resetAt, now, usage } = state.snapshot
  const { stats } = state
  const [copied, setCopied] = useState(false)
  const remaining = balances ? Number(balances.allowance) / Number(balances.allowanceCap) : 0
  const writesLeft = balances ? Number(balances.allowance / 120_000_000_000_000n) : 0
  const copy = async () => {
    await navigator.clipboard.writeText(wallet.address)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <Panel className="relative overflow-hidden">
      <div className="relative grid grid-cols-3 gap-x-3 gap-y-5 p-4 sm:p-6 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:items-center lg:gap-0">
        <div className="col-span-3 lg:col-span-1 lg:pr-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[20px] font-[620] tracking-[-0.02em] text-paper sm:text-[22px]">{wallet.label}</h1>
            {state.readOnly
              ? <Pill tone="violet">Read-only</Pill>
              : activation && (activation.exists ? <Pill tone="mint">Activated</Pill> : <Pill tone="warn">Not activated</Pill>)}
          </div>
          <button onClick={copy} className="mt-2 inline-flex items-center gap-2 font-mono text-[12.5px] text-mute transition-colors hover:text-paper">
            {shortAddress(wallet.address)} {copied ? <FiCheck className="text-mint" size={12} /> : <FiCopy size={12} />}
          </button>
          {wallet.owner && <p className="mt-1 text-[12px] text-dim">Owned by <span className="font-mono">{shortAddress(wallet.owner)}</span> · signs gasless 0x53</p>}
        </div>
        {[
          { label: 'Locked', value: usd(stats.locked), unit: 'tUSD' },
          { label: 'Recovered', value: usd(stats.reclaimedTotal), unit: 'tUSD' },
          { label: 'Gas you paid', value: phrs(stats.gasSpent > 0n ? stats.gasSpent : 0n, 4), unit: 'PHRS' },
        ].map((item) => (
          <div key={item.label} className="min-w-0 lg:border-l lg:border-white/[.07] lg:px-6">
            <p className="truncate text-[10px] font-[680] tracking-[0.08em] text-dim uppercase sm:text-[11px]">{item.label}</p>
            <p className="mt-1 font-mono text-[18px] tracking-tight text-paper sm:mt-1.5 sm:text-[26px]">{item.value} <span className="block text-[11px] text-dim sm:inline sm:text-[13px]">{item.unit}</span></p>
          </div>
        ))}
      </div>
      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[.07] px-4 py-3.5 sm:px-6">
        <span className="text-[11px] font-[680] tracking-[0.08em] text-dim uppercase">Sponsor allowance</span>
        <div className="h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-white/[.07]">
          <div className="h-full rounded-full bg-mint transition-[width] duration-700" style={{ width: `${Math.max(0, remaining * 100)}%` }} />
        </div>
        <span className="font-mono text-[12px] text-mute">{balances ? `${phrs(balances.allowance, 4)} / 0.01 PHRS` : '…'}</span>
        <span className="text-[12px] text-dim">≈ {writesLeft} writes left{resetAt && now ? ` · resets in ${countdown(resetAt - now)}` : ''}</span>
        {usage && <span className="text-[12px] text-dim" title="Silo's own cap per wallet, counted on-chain over the last 24 hours">· Silo limit <span className="font-mono text-mute">{usage.used}/{usage.limit}</span> writes today</span>}
      </div>
      {activation && !activation.exists && !state.readOnly && (
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/[.07] bg-warn/[0.04] px-4 py-4 sm:px-6">
          <p className="max-w-[60ch] text-[13.5px] text-paper/90">
            <span className="font-[620]">Activate once.</span> <span className="text-mute">This address doesn't exist on Pharos yet. One incoming transfer of any size activates it; after that every write here is sponsored.</span>
          </p>
          {canActivate
            ? (
              <span className="flex flex-wrap items-center gap-3">
                <button onClick={onActivate} className="rounded-[11px] bg-white px-4 py-2 text-[13.5px] font-[620] text-[#09090b]">{activateFromOwner ? 'Activate from your wallet · 0.001 PHRS' : 'Activate with 0.001 PHRS'}</button>
                <a href={PHAROS_FAUCET_URL} target="_blank" rel="noreferrer" className="text-[12.5px] text-mute underline decoration-white/25 underline-offset-4 hover:text-paper">No PHRS? Pharos faucet</a>
              </span>
            )
            : (
              <span className="text-[12.5px] text-dim">
                Send any PHRS to {shortAddress(wallet.address)} (get some from the <a href={PHAROS_FAUCET_URL} target="_blank" rel="noreferrer" className="text-mute underline underline-offset-4 hover:text-paper">Pharos faucet</a>); Silo re-checks every few seconds.
              </span>
            )}
        </div>
      )}
    </Panel>
  )
}

/* ---------- Inbox ---------- */

type Tab = 'all' | 'action' | 'waiting' | 'closed'
const STATE_PILL: Record<CloseoutJob['state'], { tone: Tone; label: string }> = {
  held: { tone: 'warn', label: 'Held' }, expired: { tone: 'rose', label: 'Expired' }, delivered: { tone: 'sky', label: 'Delivered' },
  rated: { tone: 'mint', label: 'Rated' }, reclaimed: { tone: 'dim', label: 'Reclaimed' },
}

function ago(seconds: number) {
  return seconds < 60 ? `${seconds}s ago` : seconds < 3600 ? `${Math.floor(seconds / 60)}m ago` : `${Math.floor(seconds / 3600)}h ago`
}

function Stars({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled: boolean }) {
  return (
    <span className="flex" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} of 5`} disabled={disabled} onClick={() => onChange(n)} className="p-[3px] disabled:opacity-40">
          <FiStar size={14} className={n <= value ? 'fill-paper text-paper' : 'text-dim'} />
        </button>
      ))}
    </span>
  )
}

function JobRow({ job, state }: { job: CloseoutJob; state: ConsoleState }) {
  const [score, setScore] = useState(4)
  const { now } = state.snapshot
  const working = state.busy?.jobId === String(job.id) ? state.busy : null
  const locked = Boolean(state.busy) || state.readOnly
  const pill = STATE_PILL[job.state]
  const meta = {
    held: `Seller has ${countdown(job.info.authorizationExpiry - now)} to deliver`,
    expired: `Expired ${ago(now - job.info.authorizationExpiry)} · only your address can reclaim it`,
    delivered: 'Delivered and paid · rate the seller',
    rated: 'Rated on ERC-8004 from your address',
    reclaimed: 'Refunded to your wallet',
  }[job.state]
  const actionClass = 'inline-flex items-center gap-1.5 rounded-[11px] px-3.5 py-2 text-[13px] font-[620] transition-colors disabled:opacity-35'

  return (
    <li className={`grid grid-cols-[36px_minmax(0,1fr)] items-center gap-x-3 gap-y-3 px-4 py-3.5 transition-colors sm:grid-cols-[40px_minmax(0,1fr)_96px_92px_176px] sm:gap-x-4 sm:px-6 sm:py-4 ${working ? 'bg-white/[.03]' : 'hover:bg-white/[.015]'}`}>
      <span className="grid h-9 w-9 place-items-center self-start rounded-[11px] border border-white/[.08] bg-[#121214] text-[#c9bdf0] sm:h-10 sm:w-10 sm:self-center sm:rounded-[12px]"><FiBox size={15} /></span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] text-paper">{job.description}</span>
        <span className="mt-0.5 block truncate text-[12.5px] text-dim">
          {working ? <span className="inline-flex items-center gap-1.5 text-mute"><Spinner size={11} />{STAGE_LABEL[working.stage]}</span> : <>Job #{String(job.id)} · {meta}</>}
        </span>
        <span className="mt-2 flex items-center gap-2 sm:hidden"><span className="font-mono text-[13px] text-paper">{usd(job.amount)} tUSD</span><Pill tone={pill.tone}>{pill.label}</Pill></span>
      </span>
      <span className="hidden text-right font-mono text-[14px] text-paper sm:block">{usd(job.amount)}</span>
      <span className="hidden sm:block"><Pill tone={pill.tone}>{pill.label}</Pill></span>
      <span className={`col-span-2 flex justify-end sm:col-span-1 ${job.state === 'reclaimed' || job.state === 'rated' || job.state === 'held' ? 'hidden sm:flex' : ''}`}>
        {job.state === 'expired' && (
          <button disabled={locked} onClick={() => void state.reclaim(job)} className={`${actionClass} bg-white text-[#09090b]`}><FiRotateCcw size={13} /> Reclaim</button>
        )}
        {job.state === 'delivered' && (
          <span className="flex items-center gap-2">
            <Stars value={score} onChange={setScore} disabled={locked} />
            <button disabled={locked} onClick={() => void state.rate(job, score * 20)} className={`${actionClass} bg-white text-[#09090b]`}>Rate</button>
          </span>
        )}
        {job.state === 'held' && <span className="text-[12.5px] text-dim">Waiting on seller</span>}
        {(job.state === 'reclaimed' || job.state === 'rated') && <span className="inline-flex items-center gap-1.5 text-[12.5px] text-dim"><FiCheck size={13} /> Done</span>}
      </span>
    </li>
  )
}

export function InboxPanel({ state }: { state: ConsoleState }) {
  const { jobs } = state.snapshot
  const { stats } = state
  const waiting = jobs.filter((job) => job.state === 'held')
  // Needs-action first, then waiting, then closed: the order an owner wants to read them in.
  const order: Record<CloseoutJob['state'], number> = { expired: 0, delivered: 1, held: 2, reclaimed: 3, rated: 3 }
  const all = [...jobs].sort((a, b) => order[a.state] - order[b.state] || Number(b.id - a.id))
  const lists: Record<Tab, CloseoutJob[]> = { all, action: stats.needsAction, waiting, closed: stats.closed }
  const [tab, setTab] = useState<Tab>('all')
  const shown = lists[tab]
  const tabs: { id: Tab; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'action', label: 'Needs action' }, { id: 'waiting', label: 'Waiting' }, { id: 'closed', label: 'Closed' }]
  const empty = {
    all: { title: 'No payments yet', body: 'Payments your agent escrows with sellers appear here. Use the sandbox to create some.' },
    action: { title: 'Nothing needs you', body: waiting.length ? 'Held payments appear here the moment their deadline passes.' : 'Expired holds and delivered work show up here.' },
    waiting: { title: 'No payments on hold', body: 'Escrowed payments wait here while the seller still has time to deliver.' },
    closed: { title: 'Nothing closed yet', body: 'Reclaimed refunds and rated jobs are kept here as a record.' },
  }[tab]

  return (
    <Panel>
      <header className="flex flex-col gap-3 px-4 pt-4 pb-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:pt-5 sm:pb-4">
        <div>
          <p className="text-[10.5px] font-[680] tracking-[0.1em] text-[#8a8a93] uppercase">Inbox</p>
          <h2 className="mt-0.5 text-[17px] font-[620] tracking-[-0.01em] text-paper">Your agent's payments</h2>
        </div>
        <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max rounded-[12px] border border-white/[.08] bg-black/40 p-1" role="tablist">
            {tabs.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                className={`rounded-[9px] px-3 py-1.5 text-[13px] font-[620] whitespace-nowrap transition-colors ${tab === t.id ? 'bg-white/[.09] text-paper' : 'text-dim hover:text-mute'}`}>
                {t.label}<span className="ml-1.5 font-mono text-[11.5px] text-dim">{lists[t.id].length}</span>
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="hidden grid-cols-[40px_minmax(0,1fr)_96px_92px_176px] gap-x-4 border-y border-white/[.06] px-6 py-2.5 text-[10.5px] font-[680] tracking-[0.1em] text-dim uppercase sm:grid">
        <span /><span>Payment</span><span className="text-right">tUSD</span><span>Status</span><span className="text-right">Action</span>
      </div>
      {shown.length === 0 ? (
        <div className="px-4 py-14 text-center sm:px-6 sm:py-16">
          <p className="text-[15.5px] font-[620] text-paper">{empty.title}</p>
          <p className="mx-auto mt-1.5 max-w-[42ch] text-[13.5px] leading-relaxed text-dim">{empty.body}</p>
        </div>
      ) : (
        <ul className="divide-y divide-white/[.05] pb-2">{shown.map((job) => <JobRow key={String(job.id)} job={job} state={state} />)}</ul>
      )}
    </Panel>
  )
}

/* ---------- Right rail ---------- */

export function AutopilotPanel({ state }: { state: ConsoleState }) {
  const { autopilot, setAutopilot, demoGas, setDemoGas, stats, busy, readOnly } = state
  const status = busy
    ? busy.label
    : stats.next ? `Next: ${stats.next.action} job #${String(stats.next.job.id)}`
      : stats.held.length ? `Waiting for ${stats.held.length} hold${stats.held.length > 1 ? 's' : ''} to expire` : 'All caught up'
  return (
    <Panel>
      <PanelHead kicker="Agent" title="Autopilot"
        right={
          <button role="switch" aria-checked={autopilot} aria-label="Autopilot" disabled={readOnly} onClick={() => setAutopilot(!autopilot)}
            className={`relative h-7 w-12 rounded-full border transition-colors duration-300 disabled:opacity-35 ${autopilot ? 'border-mint/50 bg-mint/25' : 'border-white/[.14] bg-white/[.06]'}`}>
            <span className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-paper transition-all duration-300 ${autopilot ? 'left-[24px]' : 'left-[3px]'}`} />
          </button>
        } />
      <div className="space-y-4 px-4 pb-5 sm:px-6 sm:pb-6">
        <div className="flex items-center gap-3 rounded-[14px] border border-white/[.07] bg-black/40 px-4 py-3">
          <FiCpu className={autopilot ? 'text-mint' : 'text-dim'} />
          <span className="text-[13.5px] text-paper">{readOnly ? 'Connect your wallet to run Autopilot' : autopilot ? status : 'Off'}</span>
        </div>
        <p className="text-[12.5px] leading-relaxed text-dim">Reclaims expired holds, then rates delivered work, one checked write at a time. Anything that would fail is skipped, never sent.</p>
        <label className={`flex items-start gap-3 rounded-[14px] border border-white/[.07] p-3.5 ${readOnly ? 'opacity-40' : 'cursor-pointer'}`}>
          <input type="checkbox" disabled={readOnly} checked={demoGas} onChange={(event) => setDemoGas(event.target.checked)} className="mt-1 accent-[#facc15]" />
          <span>
            <span className="block text-[13px] font-[620] text-paper">Drain the allowance faster</span>
            <span className="block text-[12px] leading-relaxed text-dim">Signs with {Number(DEMO_GAS_LIMIT).toLocaleString()} gas so the daily allowance runs out in a few writes, to show the fallback.</span>
          </span>
        </label>
      </div>
    </Panel>
  )
}

export function SandboxPanel({ state }: { state: ConsoleState }) {
  const waiting = state.snapshot.jobs.filter((job) => job.state === 'held')
  const busyHere = state.busy && !state.busy.jobId ? state.busy : null
  const locked = Boolean(state.busy) || state.readOnly
  return (
    <Panel className="border-dashed">
      <PanelHead kicker="Testnet sandbox" title="Simulate a seller" />
      <div className="space-y-3 px-4 pb-5 sm:px-6 sm:pb-6">
        <p className="text-[12.5px] leading-relaxed text-dim">No paid services run escrow on Atlantic yet, so this test seller creates the situations Silo handles. It is real on-chain activity, all sponsored.</p>
        <button disabled={locked} onClick={() => void state.openDemoJobs()}
          className="flex w-full items-center justify-between rounded-[14px] border border-white/[.1] px-4 py-3 text-left transition-colors hover:border-white/25 disabled:opacity-40">
          <span>
            <span className="block text-[13.5px] font-[620] text-paper">Pay for 3 jobs</span>
            <span className="block text-[12px] text-dim">Escrows payments; two holds expire in about a minute</span>
          </span>
          {busyHere ? <Spinner /> : <FiPackage className="text-mute" />}
        </button>
        {waiting.map((job) => (
          <button key={String(job.id)} disabled={locked} onClick={() => void state.deliver(job)}
            className="flex w-full items-center justify-between rounded-[14px] border border-white/[.1] px-4 py-3 text-left transition-colors hover:border-white/25 disabled:opacity-40">
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-[620] text-paper">Seller delivers job #{String(job.id)}</span>
              <span className="block truncate text-[12px] text-dim">{job.description}</span>
            </span>
            <FiTruck className="shrink-0 text-mute" />
          </button>
        ))}
        {busyHere && <p className="flex items-center gap-2 text-[12.5px] text-mute"><Spinner size={11} />{busyHere.label} · {STAGE_LABEL[busyHere.stage]}</p>}
      </div>
    </Panel>
  )
}

const OUTCOME: Record<Entry['outcome'], { tone: Tone; label: string }> = {
  sponsored: { tone: 'mint', label: 'Sponsored' }, 'self-paid': { tone: 'warn', label: 'Self-paid' }, 'not-sent': { tone: 'violet', label: 'Not sent' },
  reverted: { tone: 'rose', label: 'Reverted' }, cancelled: { tone: 'dim', label: 'Cancelled' }, error: { tone: 'rose', label: 'Error' }, info: { tone: 'dim', label: 'Info' },
}

export function ActivityPanel({ state, wallet }: { state: ConsoleState; wallet: Wallet }) {
  const exportReport = () => {
    const report = {
      generatedAt: new Date().toISOString(), network: 'pharos-atlantic', chainId: 688689, wallet: wallet.address,
      entries: state.activity.map((entry) => ({ ...entry, at: new Date(entry.at).toISOString(), explorer: entry.hash ? `${EXPLORER}/tx/${entry.hash}` : undefined })),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `silo-session-${Date.now()}.json` }).click()
    URL.revokeObjectURL(url)
  }
  return (
    <Panel>
      <PanelHead kicker="Evidence" title="Activity"
        right={state.activity.length > 0 && <button onClick={exportReport} className="text-[13px] font-[620] text-mute hover:text-paper">Export</button>} />
      {state.activity.length === 0
        ? <p className="px-4 pb-5 text-[12.5px] leading-relaxed text-dim sm:px-6 sm:pb-6">Each write you send appears here with its transaction and who paid the gas.</p>
        : (
          <ol className="max-h-[360px] divide-y divide-white/[.05] overflow-y-auto border-t border-white/[.06]">
            {state.activity.map((entry) => (
              <li key={entry.id} className="fade-swap px-4 py-3 sm:px-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-[13px] text-paper">{entry.label}</span>
                  <Pill tone={OUTCOME[entry.outcome].tone}>{OUTCOME[entry.outcome].label}</Pill>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3 text-[11.5px] text-dim">
                  <span className="truncate">{entry.detail}</span>
                  {entry.hash && <a href={`${EXPLORER}/tx/${entry.hash}`} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 font-mono text-mute hover:text-paper">{entry.hash.slice(0, 8)}<FiArrowUpRight size={11} /></a>}
                </div>
              </li>
            ))}
          </ol>
        )}
    </Panel>
  )
}

/** Shown instead of sending when the sponsor would refuse: the user decides, nothing happens silently. */
export function FallbackDialog({ state }: { state: ConsoleState }) {
  const { fallback, fallbackActions, stats, snapshot } = state
  if (!fallback) return null
  const phrsBalance = snapshot.balances?.phrs ?? 0n
  const canAfford = fallback.cost !== undefined && phrsBalance >= fallback.cost
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="fallback-title">
      <div className="fade-swap w-full max-w-[520px] rounded-[26px] border border-white/[.12] bg-[#0c0c0d] p-6 shadow-[0_40px_120px_rgba(0,0,0,0.7)]">
        <div className="flex items-start gap-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-warn/10 text-warn"><FiAlertTriangle /></span>
          <div>
            <h2 id="fallback-title" className="text-[18px] font-[620] text-paper">{fallback.kind === 'limit' ? 'Daily write limit reached' : 'Sponsorship would be refused'}</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-mute">
              {fallback.kind === 'limit'
                ? <>This wallet has used Silo's {snapshot.usage?.limit ?? ''} sponsored writes for the last 24 hours, so <span className="text-paper">{fallback.label.toLowerCase()}</span> was not sent. The limit keeps one wallet from using up the shared sponsor.</>
                : <>Today's sponsor allowance for this wallet is used up, so <span className="text-paper">{fallback.label.toLowerCase()}</span> was not sent. A refused sponsorship can still land on Pharos and charge you, which is why Silo stops here.</>}
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-[14px] border border-white/[.07] p-3.5">
            <p className="text-[11px] font-[680] tracking-[0.08em] text-dim uppercase">Still locked</p>
            <p className="mt-1 font-mono text-[18px] text-paper">{usd(stats.locked)} tUSD</p>
          </div>
          <div className="rounded-[14px] border border-white/[.07] p-3.5">
            <p className="text-[11px] font-[680] tracking-[0.08em] text-dim uppercase">{fallback.kind === 'limit' ? 'Writes, last 24h' : 'Allowance resets'}</p>
            <p className="mt-1 font-mono text-[18px] text-paper">{fallback.kind === 'limit' ? `${snapshot.usage?.used ?? '…'} / ${snapshot.usage?.limit ?? '…'}` : snapshot.resetAt && snapshot.now ? `in ${countdown(snapshot.resetAt - snapshot.now)}` : 'daily'}</p>
          </div>
        </div>
        {fallback.cost !== undefined && (
          <p className="mt-4 rounded-[14px] border border-warn/25 bg-warn/[0.05] px-4 py-3 text-[13.5px] text-paper/90">
            Paying yourself costs about <span className="font-mono">{phrs(fallback.cost)}</span> PHRS. You have <span className="font-mono">{phrs(phrsBalance)}</span>.{!canAfford && ' Not enough PHRS for this.'}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2 sm:flex-nowrap">
          <button onClick={fallbackActions.cancel} className="inline-flex items-center gap-1.5 rounded-[12px] border border-white/[.14] px-4 py-2.5 text-[14px] font-[620] text-mute hover:text-paper"><FiX size={14} /> Cancel</button>
          {fallback.cost === undefined
            ? <button onClick={() => void fallbackActions.quote()} className="rounded-[12px] border border-white/[.14] px-4 py-2.5 text-[14px] font-[620] text-paper hover:border-white/30">Pay this one myself…</button>
            : <button disabled={!canAfford} onClick={() => void fallbackActions.selfPay()} className="rounded-[12px] border border-warn/40 px-4 py-2.5 text-[14px] font-[620] whitespace-nowrap text-warn disabled:opacity-40">Confirm · pay {phrs(fallback.cost, 4)} PHRS</button>}
          <button onClick={fallbackActions.wait} className="rounded-[12px] bg-white px-4 py-2.5 text-[14px] font-[620] text-[#09090b]">Wait for reset</button>
        </div>
      </div>
    </div>
  )
}
