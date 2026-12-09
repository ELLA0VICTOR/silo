// silo CLI.
//   npm run silo -- preflight --from <sender> [--sponsor <addr>] [--to <addr>] [--data 0x..] [--value wei] [--gas N] [--payer-data 0x..] [--priority wei] [--json]
//   npm run silo -- attribute <txHash> [<txHash> ...] [--json]
// Set PHAROS_RPC to use a dedicated endpoint.
import { formatEther, getAddress, type Address, type Hash, type Hex } from 'viem'
import { CONTRACTS, ATLANTIC_CHAIN_ID, createAtlanticClient } from './chain.ts'
import { preflight, type Severity } from './preflight.ts'
import { attribute } from './attribute.ts'
import { toJson } from './json.ts'
import type { SponsoredTx } from './sponsored.ts'

const client = createAtlanticClient()
const [command, ...rest] = process.argv.slice(2)
const flag = (name: string): string | undefined => {
  const index = rest.indexOf(`--${name}`)
  return index === -1 ? undefined : rest[index + 1]
}
const json = rest.includes('--json')
const mark: Record<Severity, string> = { PASS: 'ok  ', WARN: 'warn', BLOCK: 'STOP' }

if (command === 'preflight') {
  const from = flag('from')
  if (!from) throw new Error('--from <sender address> is required')
  const sender = getAddress(from)
  const block = await client.getBlock()
  const priority = BigInt(flag('priority') ?? '0')
  const tx: SponsoredTx = {
    chainId: BigInt(ATLANTIC_CHAIN_ID),
    nonce: BigInt(await client.getTransactionCount({ address: sender })),
    to: getAddress(flag('to') ?? sender), value: BigInt(flag('value') ?? '0'), data: (flag('data') ?? '0x') as Hex,
    gasLimit: BigInt(flag('gas') ?? '200000'),
    maxPriorityFeePerGas: priority,
    maxFeePerGas: (block.baseFeePerGas ?? 0n) * 2n + priority,
    accessList: [], payer: getAddress(flag('sponsor') ?? CONTRACTS.faucetSponsor) as Address, payerData: (flag('payer-data') ?? '0x') as Hex,
  }
  const report = await preflight(client, tx, sender)
  if (json) {
    console.log(toJson(report))
  } else {
    console.log(`${report.verdict}  sender ${sender} -> sponsor ${tx.payer}  (block ${report.block}, base fee ${report.baseFee} wei)`)
    console.log(`reserves ${formatEther(report.reservedWei)} PHRS at ${report.effectiveGasPrice} wei/gas${report.recommendedGasLimit ? `; recommended gasLimit ${report.recommendedGasLimit}` : ''}`)
    for (const check of report.checks) console.log(`  [${mark[check.severity]}] ${check.code}: ${check.message}`)
  }
  process.exitCode = report.verdict === 'BLOCK' ? 2 : 0
} else if (command === 'attribute') {
  const hashes = rest.filter((arg) => arg.startsWith('0x')) as Hash[]
  for (const hash of hashes) {
    const result = await attribute(client, hash)
    console.log(json ? toJson(result) : `${hash}\n  ${result.summary}`)
  }
} else {
  console.log('Commands: preflight --from <sender> [...], attribute <txHash...>. See the header of core/cli.ts.')
}
