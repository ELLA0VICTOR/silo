// The one path every Silo write takes: preflight, sign a native 0x53, broadcast, confirm, attribute.
// It refuses to broadcast anything the preflight predicts will be rejected or revert, and re-predicts at signing.
import { type Address, type Hash, type Hex, type LocalAccount, type PublicClient } from 'viem'
import { ATLANTIC_CHAIN_ID, CONTRACTS, rpc } from './chain.ts'
import { attribute, type Attribution } from './attribute.ts'
import { preflight, type PreflightReport } from './preflight.ts'
import { signSponsored, type SponsoredTx } from './sponsored.ts'

export interface SponsoredCall { to: Address; data: Hex; value?: bigint }

export interface SendOptions {
  sponsor?: Address
  /** Fixed gas limit. Default: the preflight's recommended limit (estimate-tight, allowance-aware). */
  gasLimit?: bigint
  priorityFee?: bigint
}

export type SendResult =
  | { sent: false; reason: 'PREFLIGHT_BLOCKED'; report: PreflightReport }
  | { sent: true; hash: Hash; report: PreflightReport; status: 'success' | 'reverted'; attribution: Attribution }

export async function buildSponsoredTx(client: PublicClient, from: Address, call: SponsoredCall, options: SendOptions = {}, gasLimit = 1_000_000n): Promise<SponsoredTx> {
  const [block, nonce] = await Promise.all([client.getBlock(), client.getTransactionCount({ address: from, blockTag: 'pending' })])
  const priority = options.priorityFee ?? 0n
  return {
    chainId: BigInt(ATLANTIC_CHAIN_ID), nonce: BigInt(nonce), to: call.to, value: call.value ?? 0n, data: call.data,
    maxPriorityFeePerGas: priority, maxFeePerGas: (block.baseFeePerGas ?? 1_000_000_000n) * 2n + priority,
    gasLimit, accessList: [], payer: options.sponsor ?? CONTRACTS.faucetSponsor, payerData: '0x',
  }
}

async function waitForReceipt(client: PublicClient, hash: Hash, seconds = 90) {
  for (let i = 0; i < seconds; i += 2) {
    const receipt = await rpc<{ status: Hex } | null>(client, 'eth_getTransactionReceipt', [hash]).catch(() => null)
    if (receipt) return receipt
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new Error(`No receipt for ${hash} after ${seconds}s`)
}

/** Sends one sponsored write. Sends are meant to be serialized by the caller (one in flight per sender). */
export async function sendSponsored(client: PublicClient, account: LocalAccount, call: SponsoredCall, options: SendOptions = {}): Promise<SendResult> {
  // First pass sizes gas; second pass re-predicts with the exact gas limit that will be signed.
  const probe = await preflight(client, await buildSponsoredTx(client, account.address, call, options), account.address)
  const gasLimit = options.gasLimit ?? probe.recommendedGasLimit
  if (probe.verdict === 'BLOCK' || gasLimit === null) return { sent: false, reason: 'PREFLIGHT_BLOCKED', report: probe }

  const tx = await buildSponsoredTx(client, account.address, call, options, gasLimit)
  const report = await preflight(client, tx, account.address)
  if (report.verdict === 'BLOCK') return { sent: false, reason: 'PREFLIGHT_BLOCKED', report }

  const { raw, hash } = await signSponsored(account, tx)
  await rpc(client, 'eth_sendRawTransaction', [raw])
  const receipt = await waitForReceipt(client, hash)
  const attribution = await attribute(client, hash)
  return { sent: true, hash, report, status: receipt.status === '0x1' ? 'success' : 'reverted', attribution }
}
