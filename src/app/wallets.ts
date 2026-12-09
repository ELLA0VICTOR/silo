// Test wallets for the console. Keys are parsed in the browser and held in memory only: never stored, never sent
// anywhere, never bundled. Closing or reloading the tab forgets them.
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'
import type { Address, Hex } from 'viem'

/** A wallet the console can show. Without an account it is read-only: every action is disabled. */
/** owner: the connected browser wallet this agent belongs to (agent wallets only). */
export interface Wallet { id: string; label: string; address: Address; account?: PrivateKeyAccount; generated?: boolean; owner?: Address }

const KEY = /^(0x)?[0-9a-fA-F]{64}$/

function labelFor(name: string): string {
  const pack = name.match(/^PRIVATE_KEY_([A-Z0-9]+)$/i)
  if (pack) return `Account ${pack[1].toUpperCase()}`
  if (/^WARMUP/i.test(name)) return 'Warmup'
  return name.replace(/_?PRIVATE_KEY_?/i, '').replace(/_/g, ' ').trim() || 'Imported'
}

const toWallet = (label: string, key: string, generated = false): Wallet => {
  const account = privateKeyToAccount((key.startsWith('0x') ? key : `0x${key}`) as Hex)
  return { id: account.address.toLowerCase(), label, address: account.address, account, generated }
}

/** Reads NAME=0x… lines from an env-style file (the Pharos A/B/C pack, or Silo's .env). Comments are ignored. */
export function parseKeyFile(text: string): Wallet[] {
  const wallets: Wallet[] = []
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(/^([A-Za-z0-9_]+)\s*=\s*["']?([^"'\s#]+)/)
    if (match && KEY.test(match[2])) wallets.push(toWallet(labelFor(match[1]), match[2]))
  }
  return wallets
}

export function walletFromKey(key: string, label = 'Imported'): Wallet | null {
  const trimmed = key.trim()
  return KEY.test(trimmed) ? toWallet(label, trimmed) : null
}

/** A brand-new session key: not activated on Pharos until it receives a first transfer. */
export function newSessionWallet(): Wallet {
  return toWallet('Session key', generatePrivateKey(), true)
}

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

/** Read-only view of the demo agent: the wallet that already closed out real jobs on Atlantic. */
export const DEMO_WALLET: Wallet = { id: 'demo-0x1b5c7b483471c687eda994730c2d352819e17200', label: 'Demo agent', address: '0x1B5C7b483471c687eDa994730c2d352819e17200' }

export function agentWallet(account: PrivateKeyAccount, owner: Address): Wallet {
  return { id: `agent-${account.address.toLowerCase()}`, label: 'Your agent', address: account.address, account, owner }
}
