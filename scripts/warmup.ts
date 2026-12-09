// Warmup experiment on FaucetSponsor: predict, then (with --send) broadcast one valid and one over-budget 0x53
// transaction and record what actually happened. Without --send it only reads the chain.
// Usage: npm run warmup            (dry run)
//        npm run warmup -- --send  (broadcasts two transactions)
import { mkdirSync, writeFileSync } from 'node:fs'
import { formatEther, type Hash, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { ATLANTIC_CHAIN_ID, CONTRACTS, createAtlanticClient, errorMessage, rpc } from '../core/chain.ts'
import { effectiveGasPrice, predictWillPay, signSponsored, sponsorAbi, type SponsoredTx } from '../core/sponsored.ts'
import { toJson } from '../core/json.ts'

const FAUCET = CONTRACTS.faucetSponsor
const SEND = process.argv.includes('--send')
const client = createAtlanticClient()
const key = process.env.WARMUP_PRIVATE_KEY as Hex | undefined
if (!key) {
  console.error('No WARMUP_PRIVATE_KEY. Run: npm run new-wallet, fund the address, then rerun.')
  process.exit(1)
}
const account = privateKeyToAccount(key)
const me = account.address

interface Snapshot {
  label: string; block: bigint; baseFee: bigint; senderBalance: bigint; senderNonce: number
  allowance: bigint; sponsorLocked: bigint; senderCode: Hex
}
const evidence = { network: 'pharos-atlantic', chainId: ATLANTIC_CHAIN_ID, sponsor: FAUCET, sender: me, startedAt: new Date().toISOString(), cases: [] as unknown[] }

async function snapshot(label: string): Promise<Snapshot> {
  const [block, balance, nonce, allowance, locked, code] = await Promise.all([
    client.getBlock(), client.getBalance({ address: me }), client.getTransactionCount({ address: me }),
    client.readContract({ address: FAUCET, abi: sponsorAbi, functionName: 'allowanceOf', args: [me] }),
    client.readContract({ address: FAUCET, abi: sponsorAbi, functionName: 'lockedBalance' }),
    client.getCode({ address: me }),
  ])
  const snap = { label, block: block.number, baseFee: block.baseFeePerGas ?? 0n, senderBalance: balance, senderNonce: nonce, allowance, sponsorLocked: locked, senderCode: code ?? '0x' }
  console.log(`[${label}] block ${snap.block} | sender ${formatEther(balance)} PHRS, nonce ${nonce} | allowance ${formatEther(allowance)} PHRS | sponsor locked ${formatEther(locked)} PHRS`)
  return snap
}

async function waitForReceipt(hash: Hash, seconds = 60) {
  for (let i = 0; i < seconds / 2; i++) {
    const receipt = await rpc<{ status: Hex; gasUsed: Hex; blockNumber: Hex; type: Hex } | null>(client, 'eth_getTransactionReceipt', [hash]).catch(() => null)
    if (receipt) return receipt
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  return null
}

async function runCase(name: string, build: (snap: Snapshot) => SponsoredTx) {
  const before = await snapshot(`${name}: before`)
  const tx = build(before)
  const faithful = await predictWillPay(client, tx, me)
  const naive = await predictWillPay(client, tx, me, { faithful: false })
  const price = effectiveGasPrice(tx, before.baseFee)
  console.log(`  ${name}: gasLimit ${tx.gasLimit}, effective price ${price} wei -> budget ${formatEther(tx.gasLimit * price)} PHRS`)
  console.log(`  prediction: faithful willPay=${faithful.willPay}${faithful.error ? ` (${faithful.error})` : ''} | naive (no gasPrice) willPay=${naive.willPay}`)
  const record: Record<string, unknown> = { name, tx: { ...tx }, effectiveGasPrice: price, prediction: { faithful, naive }, before }
  if (!SEND) {
    evidence.cases.push(record)
    return
  }
  const { raw, hash } = await signSponsored(account, tx)
  record.raw = raw
  record.localHash = hash
  let refused = false
  try {
    record.sendResult = await rpc(client, 'eth_sendRawTransaction', [raw])
    console.log(`  sent: ${record.sendResult}`)
  } catch (error) {
    refused = true
    record.sendError = errorMessage(error)
    console.log(`  node refused: ${record.sendError}`)
  }
  const receipt = await waitForReceipt(hash, refused ? 10 : 60)
  record.receipt = receipt
  record.onChainTx = await rpc(client, 'eth_getTransactionByHash', [hash]).catch(() => null)
  console.log(receipt
    ? `  receipt: status ${receipt.status}, gasUsed ${BigInt(receipt.gasUsed)}, block ${BigInt(receipt.blockNumber)}, type ${receipt.type}`
    : `  no receipt (${record.onChainTx ? 'tx known to node, not mined' : 'tx unknown to node'})`)
  const after = await snapshot(`${name}: after`)
  record.after = after
  const deltas = {
    senderBalance: after.senderBalance - before.senderBalance, senderNonce: after.senderNonce - before.senderNonce,
    allowance: after.allowance - before.allowance, sponsorLocked: after.sponsorLocked - before.sponsorLocked,
  }
  record.deltas = deltas
  console.log(`  deltas: sender ${formatEther(deltas.senderBalance)} PHRS, nonce +${deltas.senderNonce}, allowance ${formatEther(deltas.allowance)} PHRS, sponsor locked ${formatEther(deltas.sponsorLocked)} PHRS (shared vault, not attribution)`)
  evidence.cases.push(record)
}

const fees = (snap: Snapshot) => ({ maxFeePerGas: snap.baseFee * 2n, maxPriorityFeePerGas: 0n })
const base = (snap: Snapshot) => ({
  chainId: BigInt(ATLANTIC_CHAIN_ID), nonce: BigInt(snap.senderNonce), to: me, value: 0n, data: '0x' as Hex,
  accessList: [], payer: FAUCET, payerData: '0x' as Hex, ...fees(snap),
})

console.log(SEND ? 'MODE: send (broadcasts two transactions)' : 'MODE: dry run (no transactions). Add --send to broadcast.')
await runCase('valid', (snap) => ({ ...base(snap), gasLimit: 200_000n }))
// One gas unit past the sender's remaining allowance at the effective price: willPay should return false.
await runCase('over-budget', (snap) => {
  const price = effectiveGasPrice(fees(snap), snap.baseFee)
  return { ...base(snap), gasLimit: snap.allowance / price + 1n }
})

mkdirSync('evidence', { recursive: true })
const file = `evidence/warmup-${SEND ? 'sent' : 'dryrun'}-${Date.now()}.json`
writeFileSync(file, toJson(evidence))
console.log(`\nEvidence written to ${file}`)
