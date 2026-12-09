// The one path every Silo write takes: preflight, sign a native 0x53, broadcast, confirm, attribute.
// It refuses to broadcast anything the preflight predicts will be rejected or revert, and re-predicts at signing.
import { createWalletClient, http, type Address, type Hash, type Hex, type LocalAccount, type PublicClient } from 'viem'
import { atlantic, ATLANTIC_CHAIN_ID, CONTRACTS, rpc, rpcUrl } from './chain.ts'
import { attribute, type Attribution } from './attribute.ts'
import { preflight, type PreflightReport } from './preflight.ts'
import { signSponsored, sponsorAbi, type SponsoredTx } from './sponsored.ts'
import { walletUsage, WRITES_PER_DAY } from './limits.ts'
import { chooseSponsor } from './sponsors.ts'

/** Block codes that mean "sponsorship is unavailable right now" (offer Wait / Self-pay / Cancel), not "this write is broken". */
export const QUOTA_CODES = new Set(['SPONSOR_WILL_REJECT', 'OVER_ALLOWANCE', 'SPONSOR_CALL_FAILED', 'WALLET_LIMIT'])

export interface SponsoredCall { to: Address; data: Hex; value?: bigint }

export interface SendOptions {
  sponsor?: Address
  /** Fixed gas limit. Default: the preflight's recommended limit (estimate-tight, allowance-aware). */
  gasLimit?: bigint
  priorityFee?: bigint
  /** Progress callback for UIs: each step the send passes through. */
  onStage?: (stage: SendStage) => void
  /**
   * Evidence mode (boundary verification only): broadcast even when preflight predicts a refusal or a revert, so
   * the chain's real behaviour is recorded. The prediction is still returned for comparison. Never used by the app.
   */
  force?: boolean
  /** Silo's per-wallet cap on sponsored writes in a rolling 24 hours (core/limits.ts). Not applied in evidence mode. */
  writesPerDay?: number
}

const FORCED_GAS = 200_000n

export type SendStage = 'preflight' | 'signing' | 'broadcast' | 'confirming'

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

const PROBE_GAS = 1_000_000n

/**
 * Gas limit for the sizing pass, bounded by what the sponsor will accept:
 *   - FaucetSponsor: allowanceOf / effective price (it debits gasLimit × effective price);
 *   - ChallengeSponsor: remainingBudgetWei / maxFeePerGas (it reserves gasLimit × maxFeePerGas), and maxGasLimitPerTx.
 * `allowanceBound` is true when the remaining allowance, not a fixed cap, is what limited the probe.
 */
async function probeGas(client: PublicClient, from: Address, options: SendOptions): Promise<{ gas: bigint; allowanceBound: boolean }> {
  if (options.gasLimit) return { gas: options.gasLimit, allowanceBound: false }
  const sponsor = options.sponsor ?? CONTRACTS.faucetSponsor
  const read = <T,>(fn: () => Promise<T>) => fn().catch(() => null)
  const [allowance, budget, cap, block] = await Promise.all([
    read(() => client.readContract({ address: sponsor, abi: sponsorAbi, functionName: 'allowanceOf', args: [from] })),
    read(() => client.readContract({ address: sponsor, abi: sponsorAbi, functionName: 'remainingBudgetWei', args: [from] })),
    read(() => client.readContract({ address: sponsor, abi: sponsorAbi, functionName: 'maxGasLimitPerTx' })),
    client.getBlock(),
  ])
  const baseFee = block.baseFeePerGas ?? 1_000_000_000n
  const priority = options.priorityFee ?? 0n
  const gas = cap !== null && BigInt(cap) < PROBE_GAS ? BigInt(cap) : PROBE_GAS
  let affordable: bigint | null = null
  if (allowance !== null) affordable = allowance / (baseFee + priority)
  else if (budget !== null) affordable = budget / (baseFee * 2n + priority) // matches buildSponsoredTx's maxFeePerGas
  if (affordable !== null && affordable < gas) return { gas: affordable > 21_000n ? affordable : 21_000n, allowanceBound: true }
  return { gas, allowanceBound: false }
}

/** Sends one sponsored write. Sends are meant to be serialized by the caller (one in flight per sender). */
export async function sendSponsored(client: PublicClient, account: LocalAccount, call: SponsoredCall, options: SendOptions = {}): Promise<SendResult> {
  // First pass sizes gas; second pass re-predicts with the exact gas limit that will be signed. The sizing pass is
  // capped at what the remaining allowance can cover, so a nearly spent allowance is not refused before the real,
  // smaller limit is known.
  options.onStage?.('preflight')
  // No sponsor given: TargetedSponsor if Pharos allowlists the target, otherwise FaucetSponsor (core/sponsors.ts).
  const autoSponsor = !options.sponsor
  if (autoSponsor) options = { ...options, sponsor: await chooseSponsor(client, call.to) }
  let { gas: sizedAt, allowanceBound } = await probeGas(client, account.address, options)
  let probe = await preflight(client, await buildSponsoredTx(client, account.address, call, options, sizedAt), account.address)
  // An allowlisted target whose sponsor still would not pay this write: fall back to FaucetSponsor rather than stop.
  if (autoSponsor && options.sponsor === CONTRACTS.targetedSponsor && probe.prediction.faithful.willPay !== true) {
    options = { ...options, sponsor: CONTRACTS.faucetSponsor }
    ;({ gas: sizedAt, allowanceBound } = await probeGas(client, account.address, options))
    probe = await preflight(client, await buildSponsoredTx(client, account.address, call, options, sizedAt), account.address)
  }
  // Silo's own per-wallet limit, checked before anything is signed.
  if (!options.force) {
    const usage = await walletUsage(client, account.address, options.writesPerDay ?? WRITES_PER_DAY)
    if (usage.remaining === 0) {
      probe.checks.push({
        code: 'WALLET_LIMIT', severity: 'BLOCK',
        message: `This wallet has sent ${usage.used} writes in the last 24 hours, Silo's limit is ${usage.limit}. Wait, or pay this one yourself.`,
        details: { used: String(usage.used), limit: String(usage.limit), sinceBlock: usage.sinceBlock.toString() },
      })
      probe.verdict = 'BLOCK'
      return { sent: false, reason: 'PREFLIGHT_BLOCKED', report: probe }
    }
  }
  // The call itself is fine but needs more gas than the remaining allowance pays for: that is quota exhaustion,
  // not a broken call, so report it as the sponsor refusing (the caller's fallback policy decides what happens).
  if (!options.force && !options.gasLimit && probe.recommendedGasLimit !== null && probe.recommendedGasLimit > sizedAt && allowanceBound) {
    probe.checks.push({
      code: 'OVER_ALLOWANCE', severity: 'BLOCK',
      message: `This write needs about ${probe.recommendedGasLimit} gas but the remaining sponsor allowance covers only ${sizedAt}.`,
    })
    probe.verdict = 'BLOCK'
    return { sent: false, reason: 'PREFLIGHT_BLOCKED', report: probe }
  }
  const gasLimit = options.gasLimit ?? probe.recommendedGasLimit ?? (options.force ? FORCED_GAS : null)
  if (!options.force && (probe.verdict === 'BLOCK' || gasLimit === null)) return { sent: false, reason: 'PREFLIGHT_BLOCKED', report: probe }
  if (gasLimit === null) return { sent: false, reason: 'PREFLIGHT_BLOCKED', report: probe }

  const tx = await buildSponsoredTx(client, account.address, call, options, gasLimit)
  const report = await preflight(client, tx, account.address)
  if (report.verdict === 'BLOCK' && !options.force) return { sent: false, reason: 'PREFLIGHT_BLOCKED', report }

  options.onStage?.('signing')
  const { raw, hash } = await signSponsored(account, tx)
  options.onStage?.('broadcast')
  await rpc(client, 'eth_sendRawTransaction', [raw])
  options.onStage?.('confirming')
  const receipt = await waitForReceipt(client, hash)
  const attribution = await attribute(client, hash)
  return { sent: true, hash, report, status: receipt.status === '0x1' ? 'success' : 'reverted', attribution }
}

/**
 * Fallback when sponsorship is unavailable and the user explicitly consents to pay: an ordinary EIP-1559
 * transaction from the user's own PHRS. The body is still simulated first, so a predicted revert is never sent.
 */
export async function sendSelfPaid(client: PublicClient, account: LocalAccount, call: SponsoredCall, options: Pick<SendOptions, 'onStage'> = {}) {
  options.onStage?.('preflight')
  const gas = await client.estimateGas({ account: account.address, to: call.to, data: call.data, value: call.value ?? 0n })
  const block = await client.getBlock()
  const wallet = createWalletClient({ account, chain: atlantic, transport: http(rpcUrl()) })
  options.onStage?.('broadcast')
  const hash = await wallet.sendTransaction({
    to: call.to, data: call.data, value: call.value ?? 0n, gas: (gas * 12n) / 10n,
    maxPriorityFeePerGas: 0n, maxFeePerGas: (block.baseFeePerGas ?? 1_000_000_000n) * 2n,
  })
  options.onStage?.('confirming')
  const receipt = await waitForReceipt(client, hash)
  const attribution = await attribute(client, hash)
  return { hash, status: receipt.status === '0x1' ? 'success' as const : 'reverted' as const, attribution }
}

/** What a self-paid send would cost at the current base fee, for the consent prompt. */
export async function estimateSelfPayCost(client: PublicClient, from: Address, call: SponsoredCall) {
  const [gas, block] = await Promise.all([
    client.estimateGas({ account: from, to: call.to, data: call.data, value: call.value ?? 0n }),
    client.getBlock(),
  ])
  return ((gas * 12n) / 10n) * (block.baseFeePerGas ?? 1_000_000_000n)
}

/** Build and sign a sponsored write without broadcasting it (used to submit concurrent requests together). */
export async function signOnly(client: PublicClient, account: LocalAccount, call: SponsoredCall, gasLimit: bigint, options: SendOptions = {}) {
  const tx = await buildSponsoredTx(client, account.address, call, options, gasLimit)
  const signed = await signSponsored(account, tx)
  return { tx, ...signed }
}

export { waitForReceipt }
