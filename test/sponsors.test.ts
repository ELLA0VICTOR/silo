// Sponsor routing: TargetedSponsor for allowlisted targets, FaucetSponsor otherwise.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PublicClient } from 'viem'
import { CONTRACTS } from '../core/chain.ts'
import { chooseSponsor, sponsorName } from '../core/sponsors.ts'

const ALLOWED = '0x72decea30f89e6a694e7c2c8f05c5240bc4803fc'
const OTHER = '0x7bb8b52a1f942d0a83ac813e1d58ca8fa4df14ec'
const ZERO = '0x0000000000000000000000000000000000000000'
// TargetedSponsor.sponsoredTarget(target) returns the target when allowlisted, zero otherwise.
const chain = { readContract: async ({ args }: { args: [string] }) => (args[0].toLowerCase() === ALLOWED ? args[0] : ZERO) } as unknown as PublicClient

test('allowlisted target goes to TargetedSponsor', async () => {
  assert.equal(await chooseSponsor(chain, ALLOWED), CONTRACTS.targetedSponsor)
})

test('other targets stay on FaucetSponsor', async () => {
  assert.equal(await chooseSponsor(chain, OTHER), CONTRACTS.faucetSponsor)
})

test('a failed lookup falls back to FaucetSponsor', async () => {
  const broken = { readContract: async () => { throw new Error('rpc down') } } as unknown as PublicClient
  assert.equal(await chooseSponsor(broken, '0x0000000000000000000000000000000000000abc'), CONTRACTS.faucetSponsor)
})

test('sponsor names', () => {
  assert.equal(sponsorName(CONTRACTS.targetedSponsor), 'TargetedSponsor')
  assert.equal(sponsorName(CONTRACTS.faucetSponsor), 'FaucetSponsor')
})
