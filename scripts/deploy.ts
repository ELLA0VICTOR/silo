// Deploys Silo's app contracts to Pharos Atlantic from the warmup key (ordinary self-paid transactions).
// Resumable: finished steps are read back from deployments/atlantic.json and skipped.
// Usage: npm run deploy -- --dry   (estimate gas and cost only)
//        npm run deploy            (deploy)
// Requires `npm run contracts:build` first.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  createWalletClient, encodeDeployData, encodeFunctionData, formatEther, http, type Abi, type Address, type Hash, type Hex,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { atlantic, createAtlanticClient, DEFAULT_RPC } from '../core/chain.ts'
import { toJson } from '../core/json.ts'

const MULTICALL3: Address = '0xcA11bde05977b3631167028862bE2a173976CA11'
const SELLER_URI = 'https://github.com/silo-pharos/silo#demo-seller'
const FILE = 'deployments/atlantic.json'
const DRY = process.argv.includes('--dry')

const key = process.env.WARMUP_PRIVATE_KEY as Hex | undefined
if (!key) throw new Error('WARMUP_PRIVATE_KEY missing from .env')
const account = privateKeyToAccount(key)
const client = createAtlanticClient()
const wallet = createWalletClient({ account, chain: atlantic, transport: http(process.env.PHAROS_RPC || DEFAULT_RPC) })

function artifact(file: string, name = file): { abi: Abi; bytecode: Hex } {
  const path = `contracts/out/${file}.sol/${name}.json`
  if (!existsSync(path)) throw new Error(`Missing ${path}. Run npm run contracts:build first.`)
  const json = JSON.parse(readFileSync(path, 'utf8'))
  return { abi: json.abi, bytecode: json.bytecode.object }
}

interface Step { hash: Hash; gasUsed: string; block: string; address?: Address }
type Record_ = { chainId: number; deployer: Address; steps: Record<string, Step> }
const record: Record_ = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, 'utf8'))
  : { chainId: atlantic.id, deployer: account.address, steps: {} }
const save = () => { mkdirSync('deployments', { recursive: true }); writeFileSync(FILE, toJson(record)) }

let estimatedGas = 0n
// fallbackGas is only used by --dry for steps that call contracts not yet deployed.
async function send(name: string, tx: { to?: Address; data: Hex }, fallbackGas = 200_000n): Promise<Step> {
  if (record.steps[name]) {
    console.log(`= ${name} (done) ${record.steps[name].address ?? record.steps[name].hash}`)
    return record.steps[name]
  }
  let gas: bigint
  try {
    gas = await client.estimateGas({ account: account.address, to: tx.to, data: tx.data })
  } catch (error) {
    if (!DRY) throw error
    gas = fallbackGas
    console.log(`~ ${name}: depends on earlier deploys, assuming ${gas} gas`)
  }
  if (DRY) {
    estimatedGas += gas
    console.log(`~ ${name}: ~${gas} gas`)
    return { hash: '0x' as Hash, gasUsed: gas.toString(), block: '0', address: `0x${'00'.repeat(19)}${(Object.keys(record.steps).length + 1).toString(16).padStart(2, '0')}` as Address }
  }
  const block = await client.getBlock()
  const hash = await wallet.sendTransaction({
    to: tx.to, data: tx.data, gas: (gas * 12n) / 10n,
    maxPriorityFeePerGas: 0n, maxFeePerGas: (block.baseFeePerGas ?? 1_000_000_000n) * 2n,
  })
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 })
  if (receipt.status !== 'success') throw new Error(`${name} reverted: ${hash}`)
  const step: Step = { hash, gasUsed: receipt.gasUsed.toString(), block: receipt.blockNumber.toString(), ...(receipt.contractAddress ? { address: receipt.contractAddress } : {}) }
  record.steps[name] = step
  save()
  console.log(`+ ${name}: ${step.address ?? ''} gas ${step.gasUsed} tx ${hash}`)
  return step
}

const deploy = (name: string, file: string, args: unknown[] = [], fallbackGas?: bigint) => {
  const { abi, bytecode } = artifact(file)
  return send(name, { data: encodeDeployData({ abi, bytecode, args }) }, fallbackGas)
}

const balance = await client.getBalance({ address: account.address })
console.log(`${DRY ? 'DRY RUN' : 'DEPLOY'} from ${account.address}, balance ${formatEther(balance)} PHRS`)

const escrow = (await deploy('AuthCaptureEscrow', 'AuthCaptureEscrow')).address!
const collector = (await deploy('ERC3009PaymentCollector', 'ERC3009PaymentCollector', [escrow, MULTICALL3])).address!
await deploy('TestUSD', 'TestUSD')
const boot = (await deploy('Erc8004Bootstrap', 'Erc8004Bootstrap')).address!
const identityImpl = (await deploy('IdentityRegistryImpl', 'IdentityRegistryUpgradeable')).address!
const reputationImpl = (await deploy('ReputationRegistryImpl', 'ReputationRegistryUpgradeable')).address!

const bootAbi = artifact('Erc8004Bootstrap').abi
const identityAbi = artifact('IdentityRegistryUpgradeable').abi
const reputationAbi = artifact('ReputationRegistryUpgradeable').abi
const zero: Address = '0x0000000000000000000000000000000000000000'

const identity = (await deploy('IdentityRegistry', 'ERC1967Proxy', [
  boot, encodeFunctionData({ abi: bootAbi, functionName: 'initialize', args: [zero, account.address] }),
])).address!
await send('IdentityRegistry.upgrade', {
  to: identity,
  data: encodeFunctionData({ abi: identityAbi, functionName: 'upgradeToAndCall', args: [identityImpl, encodeFunctionData({ abi: identityAbi, functionName: 'initialize' })] }),
})
const reputation = (await deploy('ReputationRegistry', 'ERC1967Proxy', [
  boot, encodeFunctionData({ abi: bootAbi, functionName: 'initialize', args: [identity, account.address] }),
])).address!
await send('ReputationRegistry.upgrade', {
  to: reputation,
  data: encodeFunctionData({ abi: reputationAbi, functionName: 'upgradeToAndCall', args: [reputationImpl, encodeFunctionData({ abi: reputationAbi, functionName: 'initialize', args: [identity] })] }),
})
await deploy('DemoSeller', 'DemoSeller', [escrow, collector, identity, SELLER_URI], 1_800_000n)

if (DRY) {
  const price = (await client.getBlock()).baseFeePerGas ?? 1_000_000_000n
  console.log(`\nEstimated total ~${estimatedGas} gas ≈ ${formatEther(estimatedGas * price)} PHRS at ${price} wei/gas (balance ${formatEther(balance)} PHRS)`)
} else {
  console.log(`\nDeployed. Addresses saved to ${FILE}. Balance now ${formatEther(await client.getBalance({ address: account.address }))} PHRS`)
}
