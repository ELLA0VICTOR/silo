// Pharos native sponsored transactions (type 0x53), per PharosNetwork/pharos-proposal sponsored_transaction.md.
// Verified against the proposal's test vector (see test/vector.test.ts).
import {
  concat, encodeFunctionData, fromRlp, getAddress, hexToBigInt, keccak256, numberToHex, parseAbi, parseSignature, toRlp,
  type Address, type Hex, type LocalAccount, type PublicClient,
} from 'viem'
import { errorMessage, rpc } from './chain.ts'

export const TX_TYPE = '0x53'
export const PAYER_AUTHORIZATION_MAGIC = '0x00'
export const WILLPAY_SELECTOR = '0x1e0cf379'

export const sponsorAbi = parseAbi([
  'struct Call { address to; uint256 value; bytes data; }',
  'struct PaymentContext { uint256 chainId; address sender; uint64 nonce; uint64 gasLimit; uint256 maxFeePerGas; uint256 maxPriorityFeePerGas; Call[] calls; bytes payerData; }',
  'function willPay(PaymentContext ctx) returns (bool)',
  'function allowanceOf(address account) view returns (uint256)',
  'function lockedBalance() view returns (uint256)',
  'function sponsoredTarget(address account) view returns (address)',
  // ChallengeSponsor (Step 2): per-sender budget, a fixed per-tx gas cap, and a read-only decision preview.
  'function remainingBudgetWei(address account) view returns (uint256)',
  'function maxGasLimitPerTx() view returns (uint64)',
  'function checkPayment(PaymentContext ctx) view returns (uint8 decision, uint256 reserveWei, uint256 remainingWei)',
])

/** ChallengeSponsor.Decision, in enum order. Index 0 is the only approval. */
export const CHALLENGE_DECISIONS = [
  'Approved', 'Paused', 'WrongChain', 'SenderMismatch', 'NotSingleCall', 'WrongTarget',
  'NonZeroValue', 'WrongSelector', 'GasLimitTooHigh', 'InsufficientBudget',
] as const

export interface SponsoredTx {
  chainId: bigint
  nonce: bigint
  maxPriorityFeePerGas: bigint
  maxFeePerGas: bigint
  gasLimit: bigint
  to: Address | null
  value: bigint
  data: Hex
  accessList?: [Address, Hex[]][]
  payer: Address
  payerData: Hex
}

export interface Signature { r: Hex; s: Hex; yParity: number }

// RLP integers are minimal big-endian: zero encodes as the empty string.
const int = (value: bigint | number): Hex => (BigInt(value) === 0n ? '0x' : numberToHex(BigInt(value)))
const bytes = (value: Hex | undefined): Hex => (value && value !== '0x' ? (value.toLowerCase() as Hex) : '0x')

function unsignedFields(tx: SponsoredTx) {
  return [
    int(tx.chainId), int(tx.nonce), int(tx.maxPriorityFeePerGas), int(tx.maxFeePerGas), int(tx.gasLimit),
    tx.to ? (tx.to.toLowerCase() as Hex) : '0x', int(tx.value), bytes(tx.data), (tx.accessList ?? []) as unknown as Hex[],
    tx.payer.toLowerCase() as Hex, bytes(tx.payerData),
  ]
}

export function senderDigest(tx: SponsoredTx): Hex {
  return keccak256(concat([TX_TYPE, toRlp(unsignedFields(tx) as Hex[])]))
}

// Only used when the payer is an EOA. Contract payers authorize through willPay instead.
export function payerDigest(tx: SponsoredTx, sender: Address): Hex {
  return keccak256(concat([TX_TYPE, PAYER_AUTHORIZATION_MAGIC, toRlp([
    int(tx.chainId), sender.toLowerCase() as Hex, int(tx.nonce), int(tx.maxPriorityFeePerGas), int(tx.maxFeePerGas), int(tx.gasLimit),
  ])]))
}

export function serialize(tx: SponsoredTx, signature: Signature): Hex {
  const { r, s, yParity } = signature
  return concat([TX_TYPE, toRlp([...unsignedFields(tx), int(yParity), int(hexToBigInt(r)), int(hexToBigInt(s))] as Hex[])])
}

export async function signSponsored(account: LocalAccount, tx: SponsoredTx) {
  if (!account.sign) throw new Error('Account cannot sign raw digests')
  const parsed = parseSignature(await account.sign({ hash: senderDigest(tx) }))
  const signature: Signature = { r: parsed.r, s: parsed.s, yParity: parsed.yParity ?? 0 }
  const raw = serialize(tx, signature)
  return { raw, hash: keccak256(raw), signature }
}

export function decode(raw: Hex): SponsoredTx & { signature: Signature } {
  if (!raw.startsWith(TX_TYPE)) throw new Error('Not a 0x53 transaction')
  const f = fromRlp(`0x${raw.slice(4)}`, 'hex') as Hex[]
  if (f.length !== 14) throw new Error(`Expected 14 fields, found ${f.length}`)
  const n = (hex: Hex) => (hex === '0x' ? 0n : hexToBigInt(hex))
  return {
    chainId: n(f[0]), nonce: n(f[1]), maxPriorityFeePerGas: n(f[2]), maxFeePerGas: n(f[3]), gasLimit: n(f[4]),
    to: f[5] === '0x' ? null : getAddress(f[5]), value: n(f[6]), data: f[7],
    accessList: f[8] as unknown as [Address, Hex[]][], payer: getAddress(f[9]), payerData: f[10],
    signature: { yParity: Number(n(f[11])), r: numberToHex(n(f[12]), { size: 32 }), s: numberToHex(n(f[13]), { size: 32 }) },
  }
}

// The context a node passes to willPay for this transaction: exactly one call carrying to, value and data.
export function paymentContext(tx: SponsoredTx, sender: Address) {
  return {
    chainId: tx.chainId, sender, nonce: tx.nonce, gasLimit: tx.gasLimit,
    maxFeePerGas: tx.maxFeePerGas, maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
    calls: [{ to: tx.to ?? '0x0000000000000000000000000000000000000000', value: tx.value, data: tx.data }],
    payerData: tx.payerData,
  } as const
}

// Effective price the transaction pays at this base fee: base + min(priority, maxFee - base).
export function effectiveGasPrice(tx: Pick<SponsoredTx, 'maxFeePerGas' | 'maxPriorityFeePerGas'>, baseFee: bigint): bigint {
  const room = tx.maxFeePerGas - baseFee
  return baseFee + (tx.maxPriorityFeePerGas < room ? tx.maxPriorityFeePerGas : room)
}

export interface WillPayPrediction { block: bigint; willPay: boolean | null; raw?: Hex; error?: string }

// Faithful prediction: eth_call willPay from the sender with a nonzero gasPrice, so BASEFEE reads the real base fee.
// Without gasPrice the node runs the call with base fee 0 and fee-based budget checks pass when the real
// transaction would be rejected. A balance override keeps the call from failing for an unfunded sender.
export async function predictWillPay(
  client: PublicClient, tx: SponsoredTx, sender: Address, { faithful = true } = {},
): Promise<WillPayPrediction> {
  const block = await client.getBlock()
  const baseFee = block.baseFeePerGas ?? 0n
  const data = encodeFunctionData({ abi: sponsorAbi, functionName: 'willPay', args: [paymentContext(tx, sender)] })
  const call: Record<string, string> = { from: sender, to: tx.payer, data, gas: numberToHex(1_000_000n) }
  const params: unknown[] = [call, 'latest']
  if (faithful) {
    const price = effectiveGasPrice(tx, baseFee)
    call.gasPrice = numberToHex(price > baseFee ? price : baseFee)
    params.push({ [sender]: { balance: numberToHex(10n ** 24n) } })
  }
  try {
    const out = await rpc<Hex>(client, 'eth_call', params)
    return { block: block.number, willPay: out === '0x' ? null : hexToBigInt(out) === 1n, raw: out }
  } catch (error) {
    return { block: block.number, willPay: null, error: errorMessage(error) }
  }
}
