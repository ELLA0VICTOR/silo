// Read-only: is each Silo contract allowlisted on Pharos's TargetedSponsor yet?
//   npm run allowlist
// The app needs no change when this flips: every write picks TargetedSponsor for allowlisted targets by itself.
import type { Address } from 'viem'
import { CONTRACTS, createAtlanticClient } from '../core/chain.ts'
import { DEPLOYMENT } from '../core/generated.ts'
import { isAllowlisted } from '../core/sponsors.ts'

const client = createAtlanticClient()
const targets: [string, Address][] = [
  ['AuthCaptureEscrow (reclaim)', DEPLOYMENT.authCaptureEscrow],
  ['ReputationRegistry (rate)', DEPLOYMENT.reputationRegistry],
  ['TestUSD (mint)', DEPLOYMENT.testUsd],
  ['DemoSeller (demo jobs)', DEPLOYMENT.demoSeller],
]
console.log(`TargetedSponsor ${CONTRACTS.targetedSponsor}`)
for (const [label, address] of targets) {
  const allowed = await isAllowlisted(client, address)
  console.log(`  ${allowed ? 'ALLOWLISTED   ' : 'not yet       '} ${label.padEnd(30)} ${address}  -> paid by ${allowed ? 'TargetedSponsor' : 'FaucetSponsor'}`)
}
