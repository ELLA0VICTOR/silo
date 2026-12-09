// Read-only account and quota snapshot for the challenge accounts (submission item 4: "initial account and quota
// snapshots"). Derives addresses from a key file locally; keys are never printed or written. Sends no transactions.
// Usage: npm run snapshot -- [path/to/pack.env] [label]     default: cohort_100.env, "initial"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { formatEther, formatUnits, numberToHex, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { CONTRACTS, createAtlanticClient, rpc } from '../core/chain.ts'
import { DEPLOYMENT, testUsdAbi } from '../core/generated.ts'
import { toJson } from '../core/json.ts'
import { sponsorAbi } from '../core/sponsored.ts'

const [file = 'cohort_100.env', label = 'initial'] = process.argv.slice(2)
if (!existsSync(file)) throw new Error(`${file} not found. Put the Pharos A/B/C pack in the repo root (it is git-ignored).`)
const client = createAtlanticClient()

const accounts: { name: string; address: Address }[] = []
for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const match = line.trim().match(/^([A-Za-z0-9_]+)\s*=\s*["']?(0x[0-9a-fA-F]{64})/)
  if (match) accounts.push({ name: match[1].replace(/^PRIVATE_KEY_/i, 'Account '), address: privateKeyToAccount(match[2] as Hex).address })
}
if (accounts.length === 0) throw new Error(`No keys found in ${file}`)

// TargetedSponsor has no allowanceOf. These view selectors exist in its bytecode; record what each returns per
// account so the quota interface can be identified without guessing (raw words, decoded once confirmed).
const TARGETED_PROBES: Hex[] = ['0x3a4c651f', '0x89a005be', '0xcc17faa0', '0xccaeb30b', '0xe80a1b3f']

const block = await client.getBlock()
const snapshot = {
  label, takenAt: new Date().toISOString(), chainId: 688689,
  block: { number: block.number, timestamp: Number(block.timestamp), baseFeePerGas: block.baseFeePerGas },
  sponsors: { faucet: CONTRACTS.faucetSponsor, targeted: CONTRACTS.targetedSponsor, challenge: CONTRACTS.challengeSponsor },
  accounts: [] as unknown[],
}

for (const { name, address } of accounts) {
  const at = numberToHex(block.number)
  const [proof, code, faucetAllowance, sponsoredTarget, usd, probes, challengeBudget] = await Promise.all([
    rpc<{ isExist?: boolean; balance: Hex; nonce: Hex }>(client, 'eth_getProof', [address, [], at]),
    client.getCode({ address, blockNumber: block.number }),
    client.readContract({ address: CONTRACTS.faucetSponsor, abi: sponsorAbi, functionName: 'allowanceOf', args: [address], blockNumber: block.number }).catch(() => null),
    client.readContract({ address: CONTRACTS.targetedSponsor, abi: sponsorAbi, functionName: 'sponsoredTarget', args: [address], blockNumber: block.number }).catch(() => null),
    client.readContract({ address: DEPLOYMENT.testUsd, abi: testUsdAbi, functionName: 'balanceOf', args: [address], blockNumber: block.number }),
    Promise.all(TARGETED_PROBES.map(async (selector) => {
      const data = `${selector}${address.slice(2).toLowerCase().padStart(64, '0')}` as Hex
      try {
        return { selector, result: await rpc<Hex>(client, 'eth_call', [{ to: CONTRACTS.targetedSponsor, data }, at]) }
      } catch (error) {
        return { selector, reverted: String((error as Error).message).split('\n')[0] }
      }
    })),
    client.readContract({ address: CONTRACTS.challengeSponsor, abi: sponsorAbi, functionName: 'remainingBudgetWei', args: [address], blockNumber: block.number }).catch(() => null),
  ])
  const balance = BigInt(proof.balance)
  const entry = {
    name, address,
    activated: proof.isExist ?? balance > 0n,
    nonce: Number(BigInt(proof.nonce)),
    phrsWei: balance,
    codeLength: code ? (code.length - 2) / 2 : 0,
    faucetSponsorAllowanceWei: faucetAllowance,
    targetedSponsor: { sponsoredTarget, probes },
    challengeSponsorBudgetWei: challengeBudget,
    testUsd: usd,
  }
  snapshot.accounts.push(entry)
  console.log(`${name.padEnd(10)} ${address}  activated=${entry.activated}  nonce=${entry.nonce}  PHRS=${formatEther(balance)}  faucetAllowance=${faucetAllowance === null ? 'n/a' : formatEther(faucetAllowance)}  challengeBudget=${challengeBudget === null ? 'n/a' : formatEther(challengeBudget)}  tUSD=${formatUnits(usd, 6)}`)
}

mkdirSync('evidence', { recursive: true })
const out = `evidence/snapshot-${label}-${Date.now()}.json`
writeFileSync(out, toJson(snapshot))
console.log(`\nBlock ${block.number} (${new Date(Number(block.timestamp) * 1000).toISOString()}). Saved to ${out}`)
