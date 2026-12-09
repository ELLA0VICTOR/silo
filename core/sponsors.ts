// Which sponsor pays for a write.
//
// TargetedSponsor pays for ANY sender calling a contract Pharos has allowlisted (it has no per-wallet quota, so Silo
// applies its own limit: core/limits.ts). FaucetSponsor pays for any activated sender within a small daily allowance.
// Silo prefers TargetedSponsor whenever the target is allowlisted and falls back to FaucetSponsor otherwise, so the
// app switches over by itself the moment Pharos approves a contract, with no code change or redeploy.
import { getAddress, type Address, type PublicClient } from 'viem'
import { CONTRACTS } from './chain.ts'
import { sponsorAbi } from './sponsored.ts'

export type SponsorName = 'TargetedSponsor' | 'FaucetSponsor' | 'ChallengeSponsor' | 'Sponsor'

const CACHE_MS = 60_000
const cache = new Map<string, { allowed: boolean; at: number }>()

/** True when TargetedSponsor allowlists `target` (its `sponsoredTarget(target)` returns the target itself). */
export async function isAllowlisted(client: PublicClient, target: Address): Promise<boolean> {
  const key = target.toLowerCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.allowed
  const result = await client
    .readContract({ address: CONTRACTS.targetedSponsor, abi: sponsorAbi, functionName: 'sponsoredTarget', args: [target] })
    .catch(() => null)
  const allowed = result !== null && getAddress(result) === getAddress(target)
  cache.set(key, { allowed, at: Date.now() })
  return allowed
}

/** The sponsor Silo uses for a write to `target`. */
export async function chooseSponsor(client: PublicClient, target: Address): Promise<Address> {
  return (await isAllowlisted(client, target)) ? CONTRACTS.targetedSponsor : CONTRACTS.faucetSponsor
}

export function sponsorName(address: Address): SponsorName {
  const a = address.toLowerCase()
  if (a === CONTRACTS.targetedSponsor.toLowerCase()) return 'TargetedSponsor'
  if (a === CONTRACTS.faucetSponsor.toLowerCase()) return 'FaucetSponsor'
  if (a === CONTRACTS.challengeSponsor.toLowerCase()) return 'ChallengeSponsor'
  return 'Sponsor'
}
