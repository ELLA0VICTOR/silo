// Connect a normal browser wallet (MetaMask, Rabby, OKX, Bitget, any EIP-1193 provider) as the agent's OWNER.
//
// Browser wallets cannot sign Pharos type-0x53 transactions (they only sign standard types and refuse raw-hash
// signing), so the owner never signs 0x53 itself. Instead the owner signs one free message, and Silo derives the
// agent's own key from that signature. The same wallet always produces the same signature, so reconnecting on any
// device restores the same agent: nothing to back up or paste. The agent key is kept in this browser's storage so a
// reload stays connected; Disconnect removes it. The owner's wallet is used for normal transactions only (the
// one-time activation transfer).
import { createWalletClient, custom, getAddress, keccak256, parseEther, type Address, type EIP1193Provider, type Hash, type Hex, type WalletClient } from 'viem'
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'
import { atlantic } from '../../core/chain.ts'

export interface Owner { address: Address; client: WalletClient }

export const injectedProvider = (): EIP1193Provider | undefined =>
  typeof window === 'undefined' ? undefined : (window as unknown as { ethereum?: EIP1193Provider }).ethereum

const errorCode = (error: unknown): number | undefined => {
  const e = error as { code?: number; cause?: { code?: number } }
  return e?.code ?? e?.cause?.code
}

/** Ask the wallet for an account and make sure it is on Pharos Atlantic (adding the network if needed). */
export async function connectOwner(): Promise<Owner> {
  const provider = injectedProvider()
  if (!provider) throw new Error('NO_WALLET')
  const client = createWalletClient({ chain: atlantic, transport: custom(provider) })
  const [address] = await client.requestAddresses()
  try {
    await client.switchChain({ id: atlantic.id })
  } catch (error) {
    if (errorCode(error) === 4001) throw error
    await client.addChain({ chain: atlantic })
    await client.switchChain({ id: atlantic.id })
  }
  return { address, client }
}

export const agentMessage = (owner: Address) =>
  `Silo agent wallet\n\nSign to create or restore the gasless agent wallet Silo uses for ${owner} on Pharos Atlantic (chain 688689).\n\nThis is free. It does not send a transaction or give Silo access to this wallet.\n\nVersion: 1`

/** Derive the agent key from the owner's signature over a fixed message. Deterministic per owner wallet. */
export async function deriveAgent(owner: Owner): Promise<{ account: PrivateKeyAccount; key: Hex }> {
  const signature = await owner.client.signMessage({ account: owner.address, message: agentMessage(owner.address) })
  let key = keccak256(signature)
  for (;;) {
    try {
      return { account: privateKeyToAccount(key), key }
    } catch {
      key = keccak256(key) // out of the curve's range: astronomically rare, rehash deterministically
    }
  }
}

/**
 * Silent reconnect: eth_accounts returns accounts the site is already authorised for, with no popup.
 * Returns null if the wallet no longer exposes the expected owner.
 */
export async function restoreOwner(expected: Address): Promise<Owner | null> {
  const provider = injectedProvider()
  if (!provider) return null
  try {
    const accounts = (await provider.request({ method: 'eth_accounts' })) as string[]
    const match = accounts.map((a) => getAddress(a)).find((a) => a.toLowerCase() === expected.toLowerCase())
    if (!match) return null
    return { address: match, client: createWalletClient({ chain: atlantic, transport: custom(provider) }) }
  } catch {
    return null
  }
}

/** Fires when the user switches or disconnects accounts in their wallet. Returns an unsubscribe function. */
export function onAccountsChanged(handler: (accounts: Address[]) => void): () => void {
  const provider = injectedProvider() as (EIP1193Provider & { on?: (e: string, f: (a: string[]) => void) => void; removeListener?: (e: string, f: (a: string[]) => void) => void }) | undefined
  if (!provider?.on) return () => {}
  const listener = (accounts: string[]) => handler(accounts.map((a) => getAddress(a)))
  provider.on('accountsChanged', listener)
  return () => provider.removeListener?.('accountsChanged', listener)
}

// The agent's session key is kept in this browser so a reload keeps the user connected (the usual pattern for
// app session keys). It is a testnet agent key, never the owner's wallet key; Disconnect deletes it, and the
// same owner signature recreates it on any device.
const SESSION_KEY = 'silo.agent-session.v1'
export interface AgentSession { owner: Address; key: Hex }

export function saveSession(session: AgentSession) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)) } catch { /* storage unavailable: session stays in memory */ }
}
export function loadSession(): AgentSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as AgentSession
    return /^0x[0-9a-fA-F]{64}$/.test(session.key) && /^0x[0-9a-fA-F]{40}$/.test(session.owner) ? session : null
  } catch {
    return null
  }
}
export function clearSession() {
  try { localStorage.removeItem(SESSION_KEY) } catch { /* nothing to clear */ }
}

/** The one transaction the owner pays for: a normal transfer that activates the agent address on Pharos. */
export async function fundAgent(owner: Owner, agent: Address, amount = '0.001'): Promise<Hash> {
  await owner.client.switchChain({ id: atlantic.id }).catch(() => undefined)
  return owner.client.sendTransaction({ account: owner.address, chain: atlantic, to: agent, value: parseEther(amount) })
}

export const isUserRejection = (error: unknown) => errorCode(error) === 4001 || /reject|denied|cancel/i.test(String((error as Error)?.message))
