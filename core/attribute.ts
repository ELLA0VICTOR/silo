// Fee attribution for Pharos 0x53 transactions, from balances rather than the receipt's payer field.
// On Atlantic receipt.payer echoes the payer the transaction named, even when the sponsor rejected it and
// the sender paid. Who actually paid is read from the sender's balance across the block.
import { formatEther, hexToBigInt, type Address, type Hash, type Hex, type PublicClient } from 'viem'
import { rpc } from './chain.ts'

export type AttributionClass =
  | 'NOT_FOUND' | 'SELF_PAID' | 'AMBIGUOUS_SAME_BLOCK' | 'SPONSORED_SUCCESS' | 'SPONSORED_APP_REVERT'
  | 'SPONSORSHIP_REJECTED_SENDER_PAID' | 'UNRECONCILED'

interface RawTx { from: Address; value: Hex; type?: Hex; payer?: Address }
interface RawReceipt {
  status: Hex; type?: Hex; blockNumber: Hex; gasUsed: Hex; effectiveGasPrice: Hex; payer?: Address
  logs: { address: Address }[]
}

export interface Attribution {
  hash: Hash
  class: AttributionClass
  paidBy: Address | null
  sender?: Address
  namedPayer?: Address | null
  receiptPayer?: Address | null
  status?: Hex
  block?: bigint
  gasUsed?: bigint
  effectiveGasPrice?: bigint
  feeWei?: bigint
  senderBalanceBefore?: bigint
  senderBalanceAfter?: bigint
  senderPaidGasWei?: bigint
  sponsorAuthorizationLogs?: number
  flags: string[]
  summary: string
}

const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase()

export async function attribute(client: PublicClient, hash: Hash): Promise<Attribution> {
  const [tx, receipt] = await Promise.all([
    rpc<RawTx | null>(client, 'eth_getTransactionByHash', [hash]),
    rpc<RawReceipt | null>(client, 'eth_getTransactionReceipt', [hash]),
  ])
  if (!tx || !receipt) return { hash, class: 'NOT_FOUND', paidBy: null, flags: [], summary: 'NOT_FOUND: no transaction or receipt' }

  const blockNumber = hexToBigInt(receipt.blockNumber)
  const sender = tx.from
  const gasUsed = hexToBigInt(receipt.gasUsed)
  const price = hexToBigInt(receipt.effectiveGasPrice)
  const fee = gasUsed * price
  const value = receipt.status === '0x1' ? hexToBigInt(tx.value) : 0n
  const sponsored = (receipt.type || tx.type) === '0x53'
  const namedPayer = tx.payer ?? null

  const [before, after, block] = await Promise.all([
    client.getBalance({ address: sender, blockNumber: blockNumber - 1n }),
    client.getBalance({ address: sender, blockNumber }),
    client.getBlock({ blockNumber, includeTransactions: true }),
  ])
  const senderPaidGas = before - after - value
  // Other transactions from the same sender in this block would mix into the balance change.
  const sameSender = block.transactions.filter((t) => same(t.from, sender)).length
  const sponsorLogs = namedPayer ? receipt.logs.filter((l) => same(l.address, namedPayer)) : []

  let cls: AttributionClass
  let paidBy: Address | null
  if (!sponsored) {
    cls = 'SELF_PAID'
    paidBy = sender
  } else if (sameSender > 1) {
    cls = 'AMBIGUOUS_SAME_BLOCK'
    paidBy = null
  } else if (senderPaidGas === 0n) {
    cls = receipt.status === '0x1' ? 'SPONSORED_SUCCESS' : 'SPONSORED_APP_REVERT'
    paidBy = namedPayer
  } else if (senderPaidGas === fee) {
    cls = 'SPONSORSHIP_REJECTED_SENDER_PAID'
    paidBy = sender
  } else {
    cls = 'UNRECONCILED'
    paidBy = null
  }

  const flags: string[] = []
  if (sponsored && receipt.payer && paidBy && !same(receipt.payer, paidBy)) {
    flags.push(`receipt.payer says ${receipt.payer} but the sender's balance shows the sender paid`)
  }
  if (cls === 'SPONSORED_APP_REVERT') flags.push('application revert: sponsor paid and quota was consumed with no effect')

  return {
    hash, class: cls, paidBy, sender, namedPayer, receiptPayer: receipt.payer ?? null,
    status: receipt.status, block: blockNumber, gasUsed, effectiveGasPrice: price, feeWei: fee,
    senderBalanceBefore: before, senderBalanceAfter: after, senderPaidGasWei: senderPaidGas,
    sponsorAuthorizationLogs: sponsorLogs.length, flags,
    summary: `${cls}: fee ${formatEther(fee)} PHRS paid by ${paidBy ?? 'unknown'}${flags.length ? ` (${flags.join('; ')})` : ''}`,
  }
}
