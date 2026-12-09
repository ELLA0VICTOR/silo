// Day-1 kill test for the Buyer Close-out use case, on Pharos Atlantic.
// 1. Sponsored 0x53: the buyer mints test dollars.
// 2. Seller fixture (self-paid, labelled): escrow two jobs, deliver one, go offline.
// 3. Sponsored 0x53: the buyer reclaims the expired hold, which only the payer's own address can do.
// 4. Sponsored 0x53: the buyer rates the delivered job on ERC-8004, where the author is msg.sender.
// Every sponsored write goes through core/send.ts (preflight, sign, broadcast, attribute).
// Usage: npm run day1
import { mkdirSync, writeFileSync } from 'node:fs'
import { createWalletClient, encodeFunctionData, formatEther, formatUnits, http, keccak256, toHex, type Hash } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { atlantic, createAtlanticClient, CONTRACTS, DEFAULT_RPC, txUrl } from '../core/chain.ts'
import { DEPLOYMENT, authCaptureEscrowAbi, demoSellerAbi, reputationRegistryAbi, testUsdAbi } from '../core/generated.ts'
import { jobsOf, paymentHash, sellerPayment, signPaymentAuthorization } from '../core/jobs.ts'
import { toJson } from '../core/json.ts'
import { sendSponsored, type SponsoredCall } from '../core/send.ts'
import { sponsorAbi } from '../core/sponsored.ts'

const key = process.env.WARMUP_PRIVATE_KEY as `0x${string}` | undefined
if (!key) throw new Error('WARMUP_PRIVATE_KEY missing from .env')
const buyer = privateKeyToAccount(key)
const client = createAtlanticClient()
const fixture = createWalletClient({ account: buyer, chain: atlantic, transport: http(process.env.PHAROS_RPC || DEFAULT_RPC) })
const evidence: Record<string, unknown> = { startedAt: new Date().toISOString(), buyer: buyer.address, deployment: DEPLOYMENT, steps: [] as unknown[] }
const steps = evidence.steps as unknown[]

async function snapshot(label: string) {
  const [phrs, usd, allowance] = await Promise.all([
    client.getBalance({ address: buyer.address }),
    client.readContract({ address: DEPLOYMENT.testUsd, abi: testUsdAbi, functionName: 'balanceOf', args: [buyer.address] }),
    client.readContract({ address: CONTRACTS.faucetSponsor, abi: sponsorAbi, functionName: 'allowanceOf', args: [buyer.address] }),
  ])
  console.log(`  [${label}] PHRS ${formatEther(phrs)} | tUSD ${formatUnits(usd, 6)} | sponsor allowance ${formatEther(allowance)} PHRS`)
  return { label, phrs, usd, allowance }
}

async function sponsored(name: string, call: SponsoredCall) {
  console.log(`\n> sponsored: ${name}`)
  const before = await snapshot('before')
  const result = await sendSponsored(client, buyer, call)
  if (!result.sent) {
    console.log(`  BLOCKED before broadcast: ${result.report.checks.filter((c) => c.severity === 'BLOCK').map((c) => c.code).join(', ')}`)
    steps.push({ name, sent: false, report: result.report, before })
    throw new Error(`${name} was blocked by preflight`)
  }
  const after = await snapshot('after')
  console.log(`  ${result.status} ${txUrl(result.hash)}`)
  console.log(`  ${result.attribution.summary}`)
  console.log(`  buyer PHRS change: ${formatEther(after.phrs - before.phrs)} | tUSD change: ${formatUnits(after.usd - before.usd, 6)}`)
  steps.push({ name, sent: true, hash: result.hash, status: result.status, gasLimit: result.report.recommendedGasLimit, attribution: result.attribution, before, after })
  return result
}

async function selfPaid(name: string, call: { to: `0x${string}`; data: `0x${string}` }): Promise<Hash> {
  const block = await client.getBlock()
  const hash = await fixture.sendTransaction({ ...call, maxPriorityFeePerGas: 0n, maxFeePerGas: (block.baseFeePerGas ?? 1_000_000_000n) * 2n })
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 })
  console.log(`  fixture (self-paid): ${name} ${receipt.status} gas ${receipt.gasUsed} ${txUrl(hash)}`)
  steps.push({ name, fixture: true, selfPaid: true, hash, status: receipt.status, gasUsed: receipt.gasUsed })
  if (receipt.status !== 'success') throw new Error(`${name} reverted`)
  return hash
}

console.log(`Day-1 kill test. Buyer ${buyer.address}`)
await snapshot('start')

// 1. Buyer gets test dollars through a sponsored write.
await sponsored('mint 20 tUSD', {
  to: DEPLOYMENT.testUsd,
  data: encodeFunctionData({ abi: testUsdAbi, functionName: 'mint', args: [buyer.address, 20_000_000n] }),
})

// 2. Seller fixture: two escrowed jobs. A is delivered; B is left to expire after the seller goes offline.
console.log('\n> seller fixture (labelled: simulates the seller; no extra wallets)')
const now = Number((await client.getBlock()).timestamp)
const jobA = sellerPayment(buyer.address, 3_000_000n, now, 1800, BigInt(now) * 10n + 1n)
const jobB = sellerPayment(buyer.address, 5_000_000n, now, 75, BigInt(now) * 10n + 2n)
for (const [label, info, text] of [['job A', jobA, 'Summarize 40 SEC filings'], ['job B', jobB, 'Translate product catalog']] as const) {
  const signature = await signPaymentAuthorization(client, buyer, info)
  await selfPaid(`openJob ${label}`, {
    to: DEPLOYMENT.demoSeller,
    data: encodeFunctionData({ abi: demoSellerAbi, functionName: 'openJob', args: [info, info.maxAmount, signature, text] }),
  })
}
const jobs = await jobsOf(client, buyer.address)
const idA = jobs[jobs.length - 2].id
await selfPaid('deliver job A', {
  to: DEPLOYMENT.demoSeller,
  data: encodeFunctionData({ abi: demoSellerAbi, functionName: 'deliver', args: [idA, keccak256(toHex('filings summary v1'))] }),
})
await selfPaid('seller goes offline', {
  to: DEPLOYMENT.demoSeller, data: encodeFunctionData({ abi: demoSellerAbi, functionName: 'setOnline', args: [false] }),
})
await snapshot('jobs escrowed')

// 3. Wait for job B's hold to expire, then reclaim it from the buyer's own address.
for (;;) {
  const ts = Number((await client.getBlock()).timestamp)
  if (ts > jobB.authorizationExpiry) break
  console.log(`  waiting for job B hold to expire (${jobB.authorizationExpiry - ts}s left)`)
  await new Promise((resolve) => setTimeout(resolve, Math.min(15, jobB.authorizationExpiry - ts + 2) * 1000))
}
await sponsored('reclaim expired hold (job B)', {
  to: DEPLOYMENT.authCaptureEscrow,
  data: encodeFunctionData({ abi: authCaptureEscrowAbi, functionName: 'reclaim', args: [jobB] }),
})

// 4. Rate the delivered job. feedbackHash commits to the escrowed payment it rates.
const agentId = await client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'agentId' })
await sponsored('rate delivered job A on ERC-8004', {
  to: DEPLOYMENT.reputationRegistry,
  data: encodeFunctionData({
    abi: reputationRegistryAbi, functionName: 'giveFeedback',
    args: [agentId, 90n, 0, 'x402', 'delivered', '', '', await paymentHash(client, jobA)],
  }),
})

await snapshot('end')
mkdirSync('evidence', { recursive: true })
const file = `evidence/day1-${Date.now()}.json`
writeFileSync(file, toJson(evidence))
console.log(`\nEvidence written to ${file}`)
