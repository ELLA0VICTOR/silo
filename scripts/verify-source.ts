// Publishes Silo's contract sources on pharosscan (Atlantic), required before asking Pharos to allowlist them
// for TargetedSponsor. Uses the explorer's own verification API (SocialScan), the one its web form calls.
//
//   npm run verify:source            # dry run: checks each local build matches the deployed bytecode
//   npm run verify:source -- --send  # submits every unverified contract, then re-checks its status
//
// Needs Foundry (forge) for the standard-JSON input. No keys and no transactions: verification is off-chain.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Hash, Hex } from 'viem'
import { createAtlanticClient } from '../core/chain.ts'

const API = 'https://api.socialscan.io/pharos-atlantic-testnet/v1/explorer/verify_contract'
const SEND = process.argv.includes('--send')
const onlyAt = process.argv.indexOf('--only')
const ONLY = onlyAt === -1 ? null : new Set(process.argv[onlyAt + 1].split(','))
const CONTRACTS_DIR = 'contracts'
const deployments = JSON.parse(readFileSync('deployments/atlantic.json', 'utf8')).steps as Record<string, { hash: Hash; address?: string }>

// name in deployments/atlantic.json -> source path:contract (relative to contracts/)
const TARGETS: [string, string][] = [
  ['AuthCaptureEscrow', 'src/vendor/commerce-payments/AuthCaptureEscrow.sol:AuthCaptureEscrow'],
  ['ERC3009PaymentCollector', 'src/vendor/commerce-payments/collectors/ERC3009PaymentCollector.sol:ERC3009PaymentCollector'],
  ['TestUSD', 'src/TestUSD.sol:TestUSD'],
  ['DemoSeller', 'src/DemoSeller.sol:DemoSeller'],
  ['Erc8004Bootstrap', 'src/Erc8004Bootstrap.sol:Erc8004Bootstrap'],
  ['IdentityRegistryImpl', 'src/vendor/erc8004/IdentityRegistryUpgradeable.sol:IdentityRegistryUpgradeable'],
  ['ReputationRegistryImpl', 'src/vendor/erc8004/ReputationRegistryUpgradeable.sol:ReputationRegistryUpgradeable'],
  ['IdentityRegistry', '../node_modules/@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy'],
  ['ReputationRegistry', '../node_modules/@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy'],
]

const forge = [join(homedir(), '.foundry', 'bin', 'forge.exe'), join(homedir(), '.foundry', 'bin', 'forge')].find(existsSync) ?? 'forge'
const client = createAtlanticClient()

// The explorer API flaps between 200 and 503 ("no healthy upstream"): retry each call with a pause.
const RETRIES = SEND ? 20 : 2
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function call(path: string, init: RequestInit): Promise<Response | null> {
  for (let i = 0; i < RETRIES; i++) {
    try {
      const res = await fetch(`${API}/${path}`, init)
      if (res.status !== 502 && res.status !== 503 && res.status !== 504) return res
    } catch { /* network error: retry */ }
    await pause(15_000)
  }
  return null
}

/** Verification status, or null when the explorer API stayed unavailable. */
async function check(address: string): Promise<{ already_verified?: boolean; message?: string } | null> {
  const res = await call('check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) })
  return res?.ok ? (await res.json()) as { already_verified?: boolean; message?: string } : null
}

let failures = 0
for (const [name, id] of TARGETS) {
  if (ONLY && !ONLY.has(name)) continue
  const step = deployments[name]
  if (!step?.address) { console.log(`${name}: not in deployments, skipped`); continue }
  const address = step.address
  const status = await check(address)
  if (status === null && SEND) { failures++; console.log(`${name} ${address}: explorer API unavailable, try again later`); continue }
  if (status?.already_verified) { console.log(`${name} ${address}: already verified`); continue }

  // Creation input = artifact creation bytecode ++ ABI-encoded constructor arguments.
  const [file, contract] = id.split(':')
  const artifactPath = join(CONTRACTS_DIR, 'out', file.split('/').pop()!, `${contract}.json`)
  const bytecode = (JSON.parse(readFileSync(artifactPath, 'utf8')).bytecode.object as string).replace(/^0x/, '').toLowerCase()
  const tx = await client.getTransaction({ hash: step.hash })
  const input = (tx.input as Hex).slice(2).toLowerCase()
  if (!input.startsWith(bytecode)) {
    failures++
    console.log(`${name} ${address}: local build does NOT match the deployed creation code (rebuild from the deployed sources first)`)
    continue
  }
  const constructorArgs = input.slice(bytecode.length)

  const rawJson = execFileSync(forge, ['verify-contract', address, id, '--show-standard-json-input', '--chain', '688689'], { cwd: CONTRACTS_DIR, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  // The explorer rejects source names with "../". Foundry records the hoisted node_modules imports as
  // "../node_modules/...", so rename them (and the remappings) to "node_modules/...". Only the metadata hash
  // depends on those names; the executable bytecode is unchanged.
  const jsonInput = JSON.parse(rawJson) as { sources: Record<string, unknown>; settings: { remappings?: string[] } }
  jsonInput.sources = Object.fromEntries(Object.entries(jsonInput.sources).map(([key, value]) => [key.replace(/^(\.\.\/)+/, ''), value]))
  jsonInput.settings.remappings = jsonInput.settings.remappings?.map((r) => r.replace('=../', '='))
  const standardJson = JSON.stringify(jsonInput)
  console.log(`${name} ${address}: build matches · constructor args ${constructorArgs.length / 2} bytes${SEND ? '' : ' · dry run, not submitted'}`)
  if (!SEND) continue

  const form = new FormData()
  form.append('address', address)
  form.append('compiler_type', 'Solidity (Standard-Json-Input)')
  form.append('license_type', 'MIT License (MIT)')
  form.append('evm_version', 'cancun (default for >= v0.8.24)')
  form.append('compiler_version', 'v0.8.28+commit.7893614a')
  form.append('libraries', '[]')
  form.append('optimization', 'yes') // the explorer form sends yes/no
  form.append('constructor_arguments', constructorArgs)
  form.append('optimization_runs', '200')
  // Standard-JSON input goes up as a file, exactly as the explorer's own form sends it.
  form.append('files', new Blob([standardJson], { type: 'application/json' }), `${contract}.json`)
  const res = await call('verify', { method: 'POST', body: form })
  console.log(`  submit -> ${res ? `HTTP ${res.status} ${(await res.text()).slice(0, 300)}` : 'explorer API unavailable'}`)
  await pause(5_000)
  const after = await check(address)
  console.log(`  status -> ${after?.already_verified ? 'VERIFIED' : after?.message ?? 'unknown (API unavailable)'}`)
  if (!after?.already_verified) failures++
  await pause(20_000) // space submissions out: rapid ones get a 403 from the explorer's firewall
}
process.exitCode = failures ? 1 : 0
