import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { createWalletClient, http, parseEther } from 'viem'
import { FiArrowLeft, FiChevronDown, FiKey, FiLogOut, FiPlus, FiRefreshCw, FiX } from 'react-icons/fi'
import { atlantic, createAtlanticClient, rpcUrl } from '../../core/chain.ts'
import { Logo } from '../components/Logo.tsx'
import { ImportWallet } from '../app/ImportWallet.tsx'
import { ActivityPanel, AutopilotPanel, FallbackDialog, InboxPanel, SandboxPanel, SummaryCard } from '../app/panels.tsx'
import { Spinner } from '../app/ui.tsx'
import { useConsole } from '../app/useConsole.ts'
import { DEMO_WALLET, shortAddress, type Wallet } from '../app/wallets.ts'

const reader = createAtlanticClient()

function WalletMenu({ wallets, active, onSelect, onLoad, onForget }: {
  wallets: Wallet[]; active: Wallet; onSelect: (id: string) => void; onLoad: () => void; onForget: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-2.5 rounded-[12px] border border-white/[.12] bg-[#0a0a0b] px-3.5 py-2 text-[14px] font-[620] text-paper transition-colors hover:border-white/25">
        {active.account && <FiKey size={13} className="text-mint" />}
        {active.label}
        <span className="hidden font-mono text-[12.5px] font-normal text-dim sm:inline">{shortAddress(active.address)}</span>
        <FiChevronDown className="text-dim" />
      </button>
      {open && (
        <>
          <button aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-[300px] overflow-hidden rounded-[16px] border border-white/[.12] bg-[#0c0c0d] shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
            {wallets.map((wallet) => (
              <button key={wallet.id} onClick={() => { onSelect(wallet.id); setOpen(false) }}
                className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14px] hover:bg-white/[.04] ${wallet.id === active.id ? 'text-paper' : 'text-mute'}`}>
                <span className="flex items-center gap-2">{wallet.account && <FiKey size={12} className="text-mint" />}{wallet.label}</span>
                <span className="font-mono text-[12px] text-dim">{shortAddress(wallet.address)}</span>
              </button>
            ))}
            <div className="flex border-t border-white/[.08]">
              <button onClick={() => { onLoad(); setOpen(false) }} className="flex flex-1 items-center gap-2 px-4 py-3 text-[13.5px] text-mute hover:text-paper"><FiPlus size={14} /> Load a wallet</button>
              {wallets.some((wallet) => wallet.account) && (
                <button onClick={() => { onForget(); setOpen(false) }} className="flex items-center gap-2 px-4 py-3 text-[13.5px] text-mute hover:text-rose"><FiLogOut size={14} /> Forget keys</button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function LoadWalletDialog({ onAdd, onClose }: { onAdd: (wallets: Wallet[]) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 px-4 py-10 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="load-title">
      <div className="fade-swap relative w-full max-w-[600px] rounded-[28px] border border-white/[.12] bg-[#0c0c0d] p-7 shadow-[0_40px_120px_rgba(0,0,0,0.7)]">
        <button onClick={onClose} aria-label="Close" className="absolute top-5 right-5 grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-white/[.06] hover:text-paper"><FiX /></button>
        <p className="kicker">Load a wallet</p>
        <h2 id="load-title" className="heading mt-3 text-[30px]">Act as your agent</h2>
        <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-mute">With a key loaded, Silo can reclaim, rate and run Autopilot for that address, with the sponsor paying every fee.</p>
        <div className="mt-6"><ImportWallet onAdd={onAdd} compact /></div>
      </div>
    </div>
  )
}

export default function AppPage() {
  const [wallets, setWallets] = useState<Wallet[]>([DEMO_WALLET])
  const [activeId, setActiveId] = useState(DEMO_WALLET.id)
  const [loadOpen, setLoadOpen] = useState(false)
  const [activating, setActivating] = useState(false)
  const active = wallets.find((wallet) => wallet.id === activeId) ?? DEMO_WALLET
  const state = useConsole(active)

  useEffect(() => {
    document.title = 'Silo · Console'
  }, [])

  const addWallets = useCallback((incoming: Wallet[]) => {
    setWallets((list) => [...list, ...incoming.filter((wallet) => !list.some((existing) => existing.id === wallet.id))])
    if (incoming[0]) setActiveId(incoming[0].id)
    setLoadOpen(false)
  }, [])

  // One-time activation for a fresh key: an ordinary transfer from another loaded wallet that holds PHRS.
  const funder = wallets.find((wallet) => wallet.account && wallet.id !== activeId && !wallet.generated)
  const activate = useCallback(async () => {
    const account = funder?.account
    if (!account) return
    setActivating(true)
    try {
      const client = createWalletClient({ account, chain: atlantic, transport: http(rpcUrl()) })
      const hash = await client.sendTransaction({ account, to: active.address, value: parseEther('0.001') })
      await reader.waitForTransactionReceipt({ hash, timeout: 90_000 })
      await state.refresh()
    } finally {
      setActivating(false)
    }
  }, [active, funder, state])

  return (
    <div className="min-h-screen bg-ink">
      <header className="sticky top-0 z-40 border-b border-white/[.07] bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-4">
            <Link to="/" aria-label="Back to the home page" title="Back to home"
              className="group grid h-9 w-9 place-items-center rounded-full border border-white/[.1] bg-white/[.03] text-mute transition-colors duration-200 hover:border-white/25 hover:bg-white/[.07] hover:text-paper">
              <FiArrowLeft size={15} className="transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
            <Link to="/" aria-label="Silo home"><Logo /></Link>
            <span className="hidden h-5 w-px bg-white/[.12] sm:block" />
            <span className="hidden text-[14.5px] font-[520] text-[#a9a9b1] sm:block">Console</span>
          </div>
          <div className="flex items-center gap-3">
            <WalletMenu wallets={wallets} active={active} onSelect={setActiveId} onLoad={() => setLoadOpen(true)}
              onForget={() => { setWallets([DEMO_WALLET]); setActiveId(DEMO_WALLET.id) }} />
            {state.readOnly && (
              <button onClick={() => setLoadOpen(true)} className="hidden rounded-[12px] bg-white px-4 py-2 text-[14px] font-[620] text-[#09090b] shadow-[0_0_24px_rgba(255,255,255,0.1)] sm:block">Load a wallet</button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] space-y-5 px-6 py-8">
        {state.readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-violet/20 bg-violet/[0.04] px-5 py-3.5">
            <p className="text-[13.5px] text-paper/90">
              You're viewing the demo agent read-only: real payments it escrowed, reclaimed and rated on Atlantic.
            </p>
            <button onClick={() => setLoadOpen(true)} className="text-[13.5px] font-[620] text-paper underline decoration-white/30 underline-offset-4 hover:decoration-white">Load a wallet to act</button>
          </div>
        )}

        {state.error && (
          <p className="flex items-center justify-between rounded-[14px] border border-rose/25 bg-rose/[0.05] px-4 py-3 text-[13.5px] text-rose">
            {state.error}
            <button onClick={() => void state.refresh()} className="inline-flex items-center gap-1.5 text-paper"><FiRefreshCw size={13} /> Retry</button>
          </p>
        )}

        <SummaryCard wallet={active} state={state} canActivate={Boolean(funder) && !activating} onActivate={() => void activate()} />

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            {state.loading && !state.snapshot.activation
              ? <div className="grid h-72 place-items-center rounded-[24px] border border-white/[.08] text-mute"><Spinner size={20} /></div>
              : <InboxPanel key={active.id} state={state} />}
            <ActivityPanel state={state} wallet={active} />
          </div>
          <div className="space-y-5">
            <AutopilotPanel state={state} />
            <SandboxPanel state={state} />
          </div>
        </div>
      </main>

      {loadOpen && <LoadWalletDialog onAdd={addWallets} onClose={() => setLoadOpen(false)} />}
      <FallbackDialog state={state} />
    </div>
  )
}
