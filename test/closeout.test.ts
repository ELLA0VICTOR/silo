// Unit tests for the close-out logic shared by the app and the agent: payment IDs, job states, the planner and
// wallet-pack parsing. No network access.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Address, Hex } from 'viem'
import { classify, lockedAmount, planNext, ratingTag, type CloseoutJob } from '../core/closeout.ts'
import { paymentHashLocal, type PaymentInfo } from '../core/jobs.ts'
import { payerDataGas } from '../core/preflight.ts'
import { parseKeyFile } from '../src/app/wallets.ts'

// A real payment escrowed on Atlantic (DemoSeller job #6) and the ID AuthCaptureEscrow.getHash returned for it.
const ON_CHAIN: { info: PaymentInfo; hash: Hex } = {
  info: {
    operator: '0x7bB8b52A1F942d0a83Ac813E1d58Ca8Fa4Df14Ec', payer: '0x1B5C7b483471c687eDa994730c2d352819e17200',
    receiver: '0x7bB8b52A1F942d0a83Ac813E1d58Ca8Fa4Df14Ec', token: '0x69d25aCc7cc5D5A0DFd06618D8a2aA86B85EdE40',
    maxAmount: 4_000_000n, preApprovalExpiry: 1796824382, authorizationExpiry: 1796824382, refundExpiry: 1796827982,
    minFeeBps: 0, maxFeeBps: 0, feeReceiver: '0x0000000000000000000000000000000000000000', salt: 179682432200n,
  },
  hash: '0xb075d05173003646dbac604effbffc73e237edf6653c98c3c34153a6311d869e',
}

test('payment IDs computed locally match AuthCaptureEscrow.getHash on Atlantic', () => {
  assert.equal(paymentHashLocal(ON_CHAIN.info), ON_CHAIN.hash)
  assert.notEqual(paymentHashLocal({ ...ON_CHAIN.info, salt: 1n }), ON_CHAIN.hash, 'any field change gives a different ID')
})

const NOW = 1_800_000_000
function job(id: number, overrides: Partial<CloseoutJob> = {}): CloseoutJob {
  const base = {
    id: BigInt(id), info: { ...ON_CHAIN.info, authorizationExpiry: NOW + 60 }, amount: 1_000_000n, description: `job ${id}`,
    delivered: false, resultHash: '0x' as Hex, paymentHash: '0x' as Hex, capturable: 1_000_000n, refundable: 0n, rated: false,
  }
  const merged = { ...base, ...overrides }
  return { ...merged, ...classify(merged, NOW) } as CloseoutJob
}

test('jobs are classified from escrow state and the chain clock', () => {
  assert.equal(job(1).state, 'held')
  assert.equal(job(1).secondsLeft, 60)
  assert.equal(job(2, { info: { ...ON_CHAIN.info, authorizationExpiry: NOW - 1 } }).state, 'expired')
  assert.equal(job(3, { info: { ...ON_CHAIN.info, authorizationExpiry: NOW } }).state, 'expired', 'reclaim is allowed at the expiry second')
  assert.equal(job(4, { delivered: true, capturable: 0n, refundable: 1_000_000n }).state, 'delivered')
  assert.equal(job(5, { delivered: true, capturable: 0n, rated: true }).state, 'rated')
  assert.equal(job(6, { capturable: 0n, info: { ...ON_CHAIN.info, authorizationExpiry: NOW - 10 } }).state, 'reclaimed')
})

test('the planner reclaims the largest expired hold first, then rates, and never touches held or closed jobs', () => {
  const expiredAt = { ...ON_CHAIN.info, authorizationExpiry: NOW - 5 }
  const jobs = [
    job(1), // held
    job(2, { info: expiredAt, capturable: 2_000_000n }),
    job(3, { info: expiredAt, capturable: 5_000_000n }),
    job(4, { delivered: true, capturable: 0n }),
    job(5, { capturable: 0n, info: expiredAt }), // reclaimed
  ]
  assert.equal(planNext(jobs)?.job.id, 3n)
  assert.equal(planNext(jobs)?.action, 'reclaim')
  assert.equal(planNext(jobs, new Set(['3']))?.job.id, 2n, 'skipped jobs are not retried')
  assert.equal(planNext(jobs, new Set(['3', '2']))?.action, 'rate')
  assert.equal(planNext([job(1), job(5, { capturable: 0n, info: expiredAt })]), null, 'nothing to send while holds are live')
})

test('locked amount counts held and expired holds only', () => {
  const expiredAt = { ...ON_CHAIN.info, authorizationExpiry: NOW - 5 }
  assert.equal(lockedAmount([job(1), job(2, { info: expiredAt, capturable: 3_000_000n }), job(3, { delivered: true, capturable: 0n })]), 4_000_000n)
})

test('ratings are tagged per job so each job is rated at most once', () => {
  assert.equal(ratingTag(7n), 'job-7')
})

test('payer_data gas is charged per byte like calldata', () => {
  assert.equal(payerDataGas('0x'), 0n)
  assert.equal(payerDataGas('0x00ff'), 20n)
})

test('wallet packs are parsed without exposing anything but accounts', () => {
  // Hardhat's public development key: never holds value.
  const dev = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
  const wallets = parseKeyFile(`# A: comment\nPRIVATE_KEY_A=${dev}\nWARMUP_PRIVATE_KEY="${dev}"\nNOT_A_KEY=hello\n`)
  assert.deepEqual(wallets.map((w) => w.label), ['Account A', 'Warmup'])
  assert.equal(wallets[0].address, '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address)
})
