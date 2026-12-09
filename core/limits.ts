// Silo's own per-wallet limit on sponsored writes.
//
// A sponsor that pays for every caller of an allowlisted contract (TargetedSponsor) has no per-wallet quota of its
// own, and Pharos asks apps to bring their own limits. Silo caps each wallet at WRITES_PER_DAY writes in any rolling
// 24 hours. The count comes from the chain itself (the wallet's nonce now minus its nonce one day ago), so it holds
// across devices, reloads, the web app and the CLI agent, with no server or local storage to reset.
import type { Address, PublicClient } from 'viem'

export const WRITES_PER_DAY = 60
const DAY_SECONDS = 86_400n
const SAMPLE_BLOCKS = 20_000n

export interface WalletUsage {
  used: number
  limit: number
  remaining: number
  /** Block from which the rolling 24-hour window is counted. */
  sinceBlock: bigint
}

let rate: { blocksPerDay: bigint; at: number } | null = null

/** Blocks in 24 hours, measured from recent block timestamps (re-measured every 10 minutes). */
async function blocksPerDay(client: PublicClient): Promise<{ latest: bigint; perDay: bigint }> {
  const latest = await client.getBlock()
  if (!rate || Date.now() - rate.at > 600_000) {
    const past = await client.getBlock({ blockNumber: latest.number - SAMPLE_BLOCKS })
    const seconds = latest.timestamp - past.timestamp
    rate = { blocksPerDay: seconds > 0n ? (SAMPLE_BLOCKS * DAY_SECONDS) / seconds : DAY_SECONDS, at: Date.now() }
  }
  return { latest: latest.number, perDay: rate.blocksPerDay }
}

/** Writes this wallet sent in the last 24 hours, from its on-chain nonce. */
export async function walletUsage(client: PublicClient, address: Address, limit = WRITES_PER_DAY): Promise<WalletUsage> {
  const { latest, perDay } = await blocksPerDay(client)
  const sinceBlock = latest > perDay ? latest - perDay : 0n
  const [now, then] = await Promise.all([
    client.getTransactionCount({ address, blockTag: 'pending' }),
    client.getTransactionCount({ address, blockNumber: sinceBlock }),
  ])
  const used = Math.max(0, now - then)
  return { used, limit, remaining: Math.max(0, limit - used), sinceBlock }
}
