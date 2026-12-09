import { useState, type ReactNode } from 'react'
import { FiCheck, FiChevronDown, FiShield, FiX } from 'react-icons/fi'
import { ImportWallet } from './ImportWallet.tsx'
import { connectOwner, deriveAgent, injectedProvider, isUserRejection, type Owner } from './injected.ts'
import { Spinner } from './ui.tsx'
import { agentWallet, shortAddress, type Wallet } from './wallets.ts'
import { PHAROS_FAUCET_URL } from '../site.ts'

function Step({ index, title, body, done, children }: { index: number; title: string; body: string; done: boolean; children: ReactNode }) {
  return (
    <div className={`rounded-[20px] border p-4 transition-colors sm:p-5 ${done ? 'border-mint/25 bg-mint/[0.03]' : 'border-white/[.09] bg-black/30'}`}>
      <div className="flex items-start gap-3.5">
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-[12px] ${done ? 'bg-mint/15 text-mint' : 'bg-white/[.07] text-mute'}`}>
          {done ? <FiCheck size={13} /> : index}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-[620] text-paper">{title}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-dim">{body}</p>
          <div className="mt-3.5">{children}</div>
        </div>
      </div>
    </div>
  )
}

export function ConnectDialog({ owner, onOwner, onAgent, onImport, onClose }: {
  owner: Owner | null
  onOwner: (owner: Owner) => void
  onAgent: (wallet: Wallet, key: `0x${string}`) => void
  onImport: (wallets: Wallet[]) => void
  onClose: () => void
}) {
  const [busy, setBusy] = useState<'connect' | 'agent' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const hasWallet = Boolean(injectedProvider())

  const connect = async () => {
    setBusy('connect')
    setError(null)
    try {
      onOwner(await connectOwner())
    } catch (e) {
      setError(isUserRejection(e) ? 'Connection was cancelled in your wallet.' : `Could not connect: ${(e as Error).message.split('\n')[0]}`)
    } finally {
      setBusy(null)
    }
  }
  const createAgent = async () => {
    if (!owner) return
    setBusy('agent')
    setError(null)
    try {
      const { account, key } = await deriveAgent(owner)
      onAgent(agentWallet(account, owner.address), key)
    } catch (e) {
      setError(isUserRejection(e) ? 'Signature was cancelled. Nothing was created.' : `Could not sign: ${(e as Error).message.split('\n')[0]}`)
    } finally {
      setBusy(null)
    }
  }

  const primary = 'inline-flex items-center gap-2 rounded-[12px] bg-white px-4 py-2.5 text-[14px] font-[620] text-[#09090b] disabled:opacity-40'

  return (
    <div className="fixed inset-0 z-[60] grid place-items-end overflow-y-auto bg-black/70 backdrop-blur-sm sm:place-items-center sm:px-4 sm:py-10" role="dialog" aria-modal="true" aria-labelledby="connect-title">
      <div className="fade-swap relative w-full max-w-[560px] rounded-t-[28px] border border-white/[.12] bg-[#0c0c0d] p-5 shadow-[0_40px_120px_rgba(0,0,0,0.7)] sm:rounded-[28px] sm:p-7">
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-white/[.06] hover:text-paper sm:top-5 sm:right-5"><FiX /></button>
        <p className="kicker">Get started</p>
        <h2 id="connect-title" className="heading mt-3 text-[26px] sm:text-[30px]">Connect your wallet</h2>
        <p className="mt-2 max-w-[44ch] text-[14px] leading-relaxed text-mute">Your wallet owns a separate agent wallet. The agent closes out payments gaslessly; you only pay once, 0.001 PHRS to activate it. Need PHRS? Use the <a href={PHAROS_FAUCET_URL} target="_blank" rel="noreferrer" className="text-paper underline decoration-white/30 underline-offset-4">Pharos faucet</a>.</p>

        <div className="mt-6 space-y-3">
          <Step index={1} title="Connect wallet" done={Boolean(owner)}
            body="Any browser wallet. Silo adds Pharos Atlantic to it if it is missing.">
            {owner
              ? <p className="font-mono text-[13px] text-mint">{shortAddress(owner.address)} connected</p>
              : hasWallet
                ? <button onClick={() => void connect()} disabled={Boolean(busy)} className={primary}>{busy === 'connect' && <Spinner />}Connect wallet</button>
                : (
                  <p className="text-[13px] leading-relaxed text-mute">
                    No browser wallet found. Install <a className="text-paper underline underline-offset-4" href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a> or{' '}
                    <a className="text-paper underline underline-offset-4" href="https://rabby.io" target="_blank" rel="noreferrer">Rabby</a>, or on a phone open this page inside your wallet app's browser.
                  </p>
                )}
          </Step>
          <Step index={2} title="Create your agent wallet" done={false}
            body="Sign one free message. Silo derives the agent's key from it and keeps it in this browser, so a reload keeps you connected. Disconnect removes it; reconnecting the same wallet restores the same agent on any device.">
            <button onClick={() => void createAgent()} disabled={!owner || Boolean(busy)} className={primary}>{busy === 'agent' && <Spinner />}Sign to create agent</button>
          </Step>
        </div>

        {error && <p className="mt-4 text-[13.5px] text-rose">{error}</p>}

        <p className="mt-5 flex items-start gap-2 text-[12.5px] leading-relaxed text-dim">
          <FiShield className="mt-0.5 shrink-0" size={13} />
          Silo never asks for your seed phrase or private key, and your wallet only ever signs a free message and one normal transfer.
        </p>

        <details className="group mt-5 border-t border-white/[.07] pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] text-dim hover:text-mute">
            <FiChevronDown className="transition-transform group-open:rotate-180" size={14} /> Developer: import a testnet key or wallet pack
          </summary>
          <div className="mt-4"><ImportWallet onAdd={onImport} compact /></div>
        </details>
      </div>
    </div>
  )
}
