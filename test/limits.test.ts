// Silo's per-wallet write limit: counted from the on-chain nonce over a rolling 24 hours.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PublicClient } from 'viem'
import { walletUsage, WRITES_PER_DAY } from '../core/limits.ts'
import { QUOTA_CODES } from '../core/send.ts'

// A fake chain: one block per second, so 24 hours is 86,400 blocks; the wallet's nonce depends on the block asked for.
function fakeChain(latest: bigint, nonceAt: (block: bigint | 'pending') => number) {
  return {
    getBlock: async (args?: { blockNumber?: bigint }) => {
      const number = args?.blockNumber ?? latest
      return { number, timestamp: number }
    },
    getTransactionCount: async (args: { blockNumber?: bigint; blockTag?: string }) => nonceAt(args.blockNumber ?? 'pending'),
  } as unknown as PublicClient
}
const wallet = '0x0000000000000000000000000000000000000001'

test('counts writes in the last 24 hours from the nonce difference', async () => {
  const usage = await walletUsage(fakeChain(1_000_000n, (b) => (b === 'pending' ? 57 : 50)), wallet)
  assert.equal(usage.used, 7)
  assert.equal(usage.remaining, WRITES_PER_DAY - 7)
  assert.equal(usage.sinceBlock, 1_000_000n - 86_400n)
})

test('reports zero remaining at the limit, and never goes negative', async () => {
  const usage = await walletUsage(fakeChain(1_000_000n, (b) => (b === 'pending' ? 100 : 10)), wallet, 40)
  assert.equal(usage.used, 90)
  assert.equal(usage.remaining, 0)
})

test('the limit is treated like an exhausted allowance (Wait / Self-pay / Cancel), not a broken write', () => {
  assert.ok(QUOTA_CODES.has('WALLET_LIMIT'))
})
