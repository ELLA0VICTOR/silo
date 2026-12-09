// Buyer close-out: everything the app and the agent share. Free reads load a payer's jobs, a pure classifier
// decides each job's state, and a deterministic planner picks the next write. No model is involved in what gets
// sent: the agent can only choose among the writes this file allows, and every write still goes through preflight.
import { encodeFunctionData, keccak256, toHex, type Address, type Hex, type PublicClient } from 'viem'
import { CONTRACTS, rpc } from './chain.ts'
import { DEPLOYMENT, authCaptureEscrowAbi, demoSellerAbi, reputationRegistryAbi, testUsdAbi } from './generated.ts'
import { paymentHashLocal, type JobView, type PaymentInfo } from './jobs.ts'
import { sponsorAbi } from './sponsored.ts'
import type { SponsoredCall } from './send.ts'

export type JobState = 'held' | 'expired' | 'delivered' | 'rated' | 'reclaimed'
export type JobAction = 'reclaim' | 'rate' | 'deliver'
export interface CloseoutJob extends JobView { rated: boolean; state: JobState; secondsLeft: number }

export interface Activation { exists: boolean; balance: bigint; nonce: number }

/** Activation is account existence in state (eth_getProof.isExist), not nonce > 0. */
export async function activation(client: PublicClient, address: Address): Promise<Activation> {
  const proof = await rpc<{ isExist?: boolean; balance: Hex; nonce: Hex }>(client, 'eth_getProof', [address, [], 'latest'])
  return { exists: proof.isExist ?? BigInt(proof.balance) > 0n, balance: BigInt(proof.balance), nonce: Number(BigInt(proof.nonce)) }
}

export const ratingTag = (jobId: bigint) => `job-${jobId}`

export function classify(job: JobView & { rated: boolean }, now: number): Omit<CloseoutJob, keyof JobView | 'rated'> {
  const secondsLeft = Math.max(0, job.info.authorizationExpiry - now)
  if (job.delivered) return { state: job.rated ? 'rated' : 'delivered', secondsLeft }
  if (job.capturable > 0n) return { state: secondsLeft > 0 ? 'held' : 'expired', secondsLeft }
  return { state: 'reclaimed', secondsLeft }
}

/**
 * A payer's jobs in three batched rounds: (job ids, seller identity, clock) -> (job records, rating checks) ->
 * (escrow state). Payment IDs are computed locally, identical to AuthCaptureEscrow.getHash.
 */
export async function loadCloseout(client: PublicClient, payer: Address): Promise<{ jobs: CloseoutJob[]; agentId: bigint; now: number }> {
  const [ids, agentId, block] = await Promise.all([
    client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'jobsOf', args: [payer] }),
    client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'agentId' }),
    client.getBlock(),
  ])
  const [records, summaries] = await Promise.all([
    Promise.all(ids.map((id) => client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'getJob', args: [id] }))),
    Promise.all(ids.map((id) => client.readContract({ address: DEPLOYMENT.reputationRegistry, abi: reputationRegistryAbi, functionName: 'getSummary', args: [agentId, [payer], 'x402', ratingTag(id)] }))),
  ])
  const infos = records.map((job) => job.info as unknown as PaymentInfo)
  const hashes = infos.map((info) => paymentHashLocal(info))
  const states = await Promise.all(hashes.map((hash) => client.readContract({ address: DEPLOYMENT.authCaptureEscrow, abi: authCaptureEscrowAbi, functionName: 'paymentState', args: [hash] })))
  const now = Number(block.timestamp)
  const jobs = records.map((job, i): CloseoutJob => {
    const [, capturable, refundable] = states[i]
    const view: JobView = { id: ids[i], info: infos[i], amount: job.amount, description: job.description, delivered: job.delivered, resultHash: job.resultHash, paymentHash: hashes[i], capturable, refundable }
    const rated = job.delivered && summaries[i][0] > 0n
    return { ...view, rated, ...classify({ ...view, rated }, now) }
  })
  return { jobs: jobs.reverse(), agentId, now }
}

export interface Balances { phrs: bigint; usd: bigint; allowance: bigint; allowanceCap: bigint }

/** PHRS, test dollars, and the sender's remaining FaucetSponsor allowance for today. */
export async function balances(client: PublicClient, address: Address): Promise<Balances> {
  const [phrs, usd, allowance] = await Promise.all([
    client.getBalance({ address }),
    client.readContract({ address: DEPLOYMENT.testUsd, abi: testUsdAbi, functionName: 'balanceOf', args: [address] }),
    client.readContract({ address: CONTRACTS.faucetSponsor, abi: sponsorAbi, functionName: 'allowanceOf', args: [address] }),
  ])
  return { phrs, usd, allowance, allowanceCap: 10_000_000_000_000_000n }
}

// The only writes Silo will ever make for a buyer.
export const calls = {
  reclaim: (job: CloseoutJob): SponsoredCall => ({
    to: DEPLOYMENT.authCaptureEscrow,
    data: encodeFunctionData({ abi: authCaptureEscrowAbi, functionName: 'reclaim', args: [job.info] }),
  }),
  /** score is 0..100; the feedbackHash commits the rating to the exact payment it rates. */
  rate: (job: CloseoutJob, agentId: bigint, score: number): SponsoredCall => ({
    to: DEPLOYMENT.reputationRegistry,
    data: encodeFunctionData({
      abi: reputationRegistryAbi, functionName: 'giveFeedback',
      args: [agentId, BigInt(score), 0, 'x402', ratingTag(job.id), '', '', job.paymentHash],
    }),
  }),
  /** Fixture: simulate the seller delivering, which captures the payment. */
  deliver: (job: CloseoutJob): SponsoredCall => ({
    to: DEPLOYMENT.demoSeller,
    data: encodeFunctionData({ abi: demoSellerAbi, functionName: 'deliver', args: [job.id, keccak256(toHex(`delivered:${job.id}`))] }),
  }),
  openJob: (info: PaymentInfo, signature: Hex, description: string): SponsoredCall => ({
    to: DEPLOYMENT.demoSeller,
    data: encodeFunctionData({ abi: demoSellerAbi, functionName: 'openJob', args: [info, info.maxAmount, signature, description] }),
  }),
  mint: (to: Address, amount: bigint): SponsoredCall => ({
    to: DEPLOYMENT.testUsd,
    data: encodeFunctionData({ abi: testUsdAbi, functionName: 'mint', args: [to, amount] }),
  }),
}

export interface Plan { action: 'reclaim' | 'rate'; job: CloseoutJob }

/**
 * Autopilot's planner: money first (reclaim expired holds, largest first), then ratings for delivered work.
 * Held jobs are scheduled, never forced; closed jobs are skipped because their writes would revert.
 */
export function planNext(jobs: CloseoutJob[], skip: Set<string> = new Set()): Plan | null {
  const open = jobs.filter((job) => !skip.has(String(job.id)))
  const expired = open.filter((job) => job.state === 'expired').sort((a, b) => (b.capturable > a.capturable ? 1 : -1))
  if (expired[0]) return { action: 'reclaim', job: expired[0] }
  const unrated = open.find((job) => job.state === 'delivered')
  if (unrated) return { action: 'rate', job: unrated }
  return null
}

/** Tokens still locked across held and expired jobs. */
export const lockedAmount = (jobs: CloseoutJob[]) =>
  jobs.filter((job) => job.state === 'held' || job.state === 'expired').reduce((sum, job) => sum + job.capturable, 0n)
