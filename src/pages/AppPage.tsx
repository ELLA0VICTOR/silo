import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { createWalletClient, http, parseEther } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { FiArrowLeft, FiArrowUpRight, FiChevronDown, FiDroplet, FiKey, FiLogOut, FiPlus, FiRefreshCw } from 'react-icons/fi'
import { atlantic, createAtlanticClient, rpcUrl } from '../../core/chain.ts'
import { Logo } from '../components/Logo.tsx'
import { ConnectDialog } from '../app/ConnectDialog.tsx'
import { clearSession, fundAgent, loadSession, onAccountsChanged, restoreOwner, saveSession, type Owner } from '../app/injected.ts'
import { ActivityPanel, AutopilotPanel, FallbackDialog, InboxPanel, SandboxPanel, SummaryCard } from '../app/panels.tsx'
import { Spinner } from '../app/ui.tsx'
import { useConsole } from '../app/useConsole.ts'
import { agentWallet, DEMO_WALLET, shortAddress, type Wallet } from '../app/wallets.ts'
import { PHAROS_FAUCET_URL } from '../site.ts'

const reader = createAtlanticClient()

function WalletMenu({ wallets, active, onSelect, onLoad, onForget }: {
  wallets: Wallet[]; active: Wallet; onSelect: (id: string) => void; onLoad: () => void; onForget: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="inline-flex max-w-[46vw] items-center gap-2 rounded-[12px] border border-white/[.12] bg-[#0a0a0b] px-3 py-2 text-[13.5px] font-[620] text-paper transition-colors hover:border-white/25 sm:max-w-none sm:gap-2.5 sm:px-3.5 sm:text-[14px]">
        {active.account && <FiKey size={13} className="shrink-0 text-mint" />}
        <span className="truncate">{active.label}</span>
        <span className="hidden font-mono text-[12.5px] font-normal text-dim sm:inline">{shortAddress(active.address)}</span>
        <FiChevronDown className="shrink-0 text-dim" />
      </button>
      {open && (
        <>
          <button aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-[300px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[16px] border border-white/[.12] bg-[#0c0c0d] shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
            {wallets.map((wallet) => (
              <button key={wallet.id} onClick={() => { onSelect(wallet.id); setOpen(false) }}
                className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14px] hover:bg-white/[.04] ${wallet.id === active.id ? 'text-paper' : 'text-mute'}`}>
                <span className="flex items-center gap-2">{wallet.account && <FiKey size={12} className="text-mint" />}{wallet.label}</span>
                <span className="font-mono text-[12px] text-dim">{shortAddress(wallet.address)}</span>
              </button>
            ))}
            <a href={PHAROS_FAUCET_URL} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}
              className="flex items-center justify-between gap-3 border-t border-white/[.08] px-4 py-3 text-[13.5px] text-mute hover:bg-white/[.04] hover:text-paper">
              <span className="flex items-center gap-2"><FiDroplet size={14} /> Get test PHRS</span>
              <span className="flex items-center gap-1 text-[12px] text-dim">Pharos faucet <FiArrowUpRight size={12} /></span>
            </a>
            <div className="flex border-t border-white/[.08]">
              <button onClick={() => { onLoad(); setOpen(false) }} className="flex flex-1 items-center gap-2 px-4 py-3 text-[13.5px] text-mute hover:text-paper"><FiPlus size={14} /> Connect wallet</button>
              {wallets.some((wallet) => wallet.account) && (
                <button onClick={() => { onForget(); setOpen(false) }} className="flex items-center gap-2 px-4 py-3 text-[13.5px] text-mute hover:text-rose"><FiLogOut size={14} /> Disconnect</button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default function AppPage() {
  const [wallets, setWallets] = useState<Wallet[]>([DEMO_WALLET])
  const [activeId, setActiveId] = useState(DEMO_WALLET.id)
  const [loadOpen, setLoadOpen] = useState(false)
  const [owner, setOwner] = useState<Owner | null>(null)
  const [activating, setActivating] = useState(false)
  const active = wallets.find((wallet) => wallet.id === activeId) ?? DEMO_WALLET
  const state = useConsole(active)

  useEffect(() => {
    document.title = 'Silo · App'
  }, [])

  // Restore the agent session after a reload, and silently reconnect the owner wallet if it is still authorised.
  useEffect(() => {
    const session = loadSession()
    if (!session) return
    const agent = agentWallet(privateKeyToAccount(session.key), session.owner)
    setWallets((list) => (list.some((w) => w.id === agent.id) ? list : [...list, agent]))
    setActiveId(agent.id)
    void restoreOwner(session.owner).then((restored) => { if (restored) setOwner(restored) })
  }, [])

  // If the user switches account or disconnects in their wallet, stop treating it as this agent's owner.
  useEffect(() => onAccountsChanged((accounts) => {
    setOwner((current) => {
      if (!current) return current
      const same = accounts.find((a) => a.toLowerCase() === current.address.toLowerCase())
      return same ? current : null
    })
  }), [])

  const addWallets = useCallback((incoming: Wallet[]) => {
    setWallets((list) => [...list, ...incoming.filter((wallet) => !list.some((existing) => existing.id === wallet.id))])
    if (incoming[0]) setActiveId(incoming[0].id)
    setLoadOpen(false)
  }, [])

  // One-time activation for a fresh key: an ordinary transfer from another loaded wallet that holds PHRS.
  const funder = wallets.find((wallet) => wallet.account && wallet.id !== activeId && !wallet.generated)
  const ownsActive = Boolean(active.owner && owner && owner.address.toLowerCase() === active.owner.toLowerCase())
  const activate = useCallback(async () => {
    setActivating(true)
    try {
      let hash: `0x${string}`
      let from: string
      if (ownsActive && owner) {
        hash = await fundAgent(owner, active.address)
        from = 'your wallet'
      } else if (funder?.account) {
        const account = funder.account
        const client = createWalletClient({ account, chain: atlantic, transport: http(rpcUrl()) })
        hash = await client.sendTransaction({ account, to: active.address, value: parseEther('0.001') })
        from = funder.label
      } else {
        return
      }
      await reader.waitForTransactionReceipt({ hash, timeout: 90_000 })
      state.log({ label: 'Activate once', outcome: 'info', hash, detail: `0.001 PHRS from ${from}, an ordinary transfer: the only time this address needs gas` })
      await state.refresh()
    } catch (error) {
      state.log({ label: 'Activate once', outcome: 'cancelled', detail: (error as Error).message.split('\n')[0] })
    } finally {
      setActivating(false)
    }
  }, [active, funder, owner, ownsActive, state])

  return (
    <div className="min-h-screen bg-ink">
      <header className="sticky top-0 z-40 border-b border-white/[.07] bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[64px] max-w-[1240px] items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link to="/" aria-label="Back to the home page" title="Back to home"
              className="group grid h-9 w-9 place-items-center rounded-full border border-white/[.1] bg-white/[.03] text-mute transition-colors duration-200 hover:border-white/25 hover:bg-white/[.07] hover:text-paper">
              <FiArrowLeft size={15} className="transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
            <Link to="/" aria-label="Silo home"><Logo /></Link>
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <WalletMenu wallets={wallets} active={active} onSelect={setActiveId} onLoad={() => setLoadOpen(true)}
              onForget={() => { clearSession(); setWallets([DEMO_WALLET]); setActiveId(DEMO_WALLET.id); setOwner(null) }} />
            {state.readOnly && (
              <button onClick={() => setLoadOpen(true)} className="shrink-0 rounded-[12px] bg-white px-3.5 py-2 text-[13.5px] font-[620] text-[#09090b] shadow-[0_0_24px_rgba(255,255,255,0.1)] sm:px-4 sm:text-[14px]">
                <span className="sm:hidden">Connect</span><span className="hidden sm:inline">Connect wallet</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] space-y-4 px-4 py-5 sm:space-y-5 sm:px-6 sm:py-8">
        {state.readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-violet/20 bg-violet/[0.04] px-5 py-3.5">
            <p className="text-[13px] leading-relaxed text-paper/90 sm:text-[13.5px]">
              You're viewing the demo agent read-only: real payments it escrowed, reclaimed and rated on Atlantic.
            </p>
            <button onClick={() => setLoadOpen(true)} className="text-[13.5px] font-[620] text-paper underline decoration-white/30 underline-offset-4 hover:decoration-white">Connect your wallet to act</button>
          </div>
        )}

        {state.error && (
          <p className="flex items-center justify-between rounded-[14px] border border-rose/25 bg-rose/[0.05] px-4 py-3 text-[13.5px] text-rose">
            {state.error}
            <button onClick={() => void state.refresh()} className="inline-flex items-center gap-1.5 text-paper"><FiRefreshCw size={13} /> Retry</button>
          </p>
        )}

        <SummaryCard wallet={active} state={state} canActivate={(ownsActive || Boolean(funder)) && !activating} activateFromOwner={ownsActive} onActivate={() => void activate()} />

        <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            {state.loading && !state.snapshot.activation
              ? <div className="grid h-72 place-items-center rounded-[24px] border border-white/[.08] text-mute"><Spinner size={20} /></div>
              : <InboxPanel key={active.id} state={state} />}
          </div>
          <div className="space-y-4 sm:space-y-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <AutopilotPanel state={state} />
            <SandboxPanel state={state} />
          </div>
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <ActivityPanel state={state} wallet={active} />
          </div>
        </div>
      </main>

      {loadOpen && <ConnectDialog owner={owner} onOwner={setOwner} onAgent={(wallet, key) => { if (wallet.owner) saveSession({ owner: wallet.owner, key }); addWallets([wallet]) }} onImport={addWallets} onClose={() => setLoadOpen(false)} />}
      <FallbackDialog state={state} />
    </div>
  )
}
