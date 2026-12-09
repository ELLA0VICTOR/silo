// x402-style escrowed jobs on the canonical AuthCaptureEscrow: building payments, the buyer's EIP-3009
// authorization, and reading every job a payer has open with the seller.
import { encodeAbiParameters, keccak256, toHex, type Address, type Hex, type LocalAccount, type PublicClient } from 'viem'
import { ATLANTIC_CHAIN_ID } from './chain.ts'
import { authCaptureEscrowAbi, DEPLOYMENT, demoSellerAbi } from './generated.ts'

export interface PaymentInfo {
  operator: Address
  payer: Address
  receiver: Address
  token: Address
  maxAmount: bigint
  preApprovalExpiry: number
  authorizationExpiry: number
  refundExpiry: number
  minFeeBps: number
  maxFeeBps: number
  feeReceiver: Address
  salt: bigint
}

const ZERO: Address = '0x0000000000000000000000000000000000000000'

/** A payment to the demo seller, which is both operator and receiver. Times are unix seconds. */
export function sellerPayment(payer: Address, amount: bigint, now: number, holdSeconds: number, salt: bigint): PaymentInfo {
  const authorizationExpiry = now + holdSeconds
  return {
    operator: DEPLOYMENT.demoSeller, payer, receiver: DEPLOYMENT.demoSeller, token: DEPLOYMENT.testUsd,
    maxAmount: amount, preApprovalExpiry: Math.min(now + 300, authorizationExpiry), authorizationExpiry,
    refundExpiry: authorizationExpiry + 3600, minFeeBps: 0, maxFeeBps: 0, feeReceiver: ZERO, salt,
  }
}

const PAYMENT_INFO_TYPEHASH = keccak256(toHex(
  'PaymentInfo(address operator,address payer,address receiver,address token,uint120 maxAmount,uint48 preApprovalExpiry,uint48 authorizationExpiry,uint48 refundExpiry,uint16 minFeeBps,uint16 maxFeeBps,address feeReceiver,uint256 salt)',
))

/** AuthCaptureEscrow.getHash, computed locally: keccak(chainId, escrow, keccak(TYPEHASH, paymentInfo)). No RPC call. */
export function paymentHashLocal(info: PaymentInfo, chainId = ATLANTIC_CHAIN_ID, escrow: Address = DEPLOYMENT.authCaptureEscrow): Hex {
  const inner = keccak256(encodeAbiParameters(
    [{ type: 'bytes32' }, { type: 'address' }, { type: 'address' }, { type: 'address' }, { type: 'address' }, { type: 'uint120' },
      { type: 'uint48' }, { type: 'uint48' }, { type: 'uint48' }, { type: 'uint16' }, { type: 'uint16' }, { type: 'address' }, { type: 'uint256' }],
    [PAYMENT_INFO_TYPEHASH, info.operator, info.payer, info.receiver, info.token, info.maxAmount, info.preApprovalExpiry,
      info.authorizationExpiry, info.refundExpiry, info.minFeeBps, info.maxFeeBps, info.feeReceiver, info.salt],
  ))
  return keccak256(encodeAbiParameters([{ type: 'uint256' }, { type: 'address' }, { type: 'bytes32' }], [BigInt(chainId), escrow, inner]))
}

export const paymentHash = async (_client: PublicClient, info: PaymentInfo) => paymentHashLocal(info)

/** The buyer signs once, off-chain and for free; the canonical ERC3009PaymentCollector redeems it. */
export async function signPaymentAuthorization(client: PublicClient, payer: LocalAccount, info: PaymentInfo): Promise<Hex> {
  const nonce = await paymentHash(client, { ...info, payer: ZERO })
  return payer.signTypedData({
    domain: { name: 'Silo Test USD', version: '1', chainId: ATLANTIC_CHAIN_ID, verifyingContract: DEPLOYMENT.testUsd },
    types: {
      ReceiveWithAuthorization: [
        { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
        { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
      ],
    },
    primaryType: 'ReceiveWithAuthorization',
    message: {
      from: info.payer, to: DEPLOYMENT.erc3009Collector, value: info.maxAmount,
      validAfter: 0n, validBefore: BigInt(info.preApprovalExpiry), nonce,
    },
  })
}

export interface JobView {
  id: bigint
  info: PaymentInfo
  amount: bigint
  description: string
  delivered: boolean
  resultHash: Hex
  paymentHash: Hex
  capturable: bigint
  refundable: bigint
}

/** All jobs a payer has with the seller, with live escrow state. Free reads, folded into two Multicall3 batches. */
export async function jobsOf(client: PublicClient, payer: Address): Promise<JobView[]> {
  const ids = await client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'jobsOf', args: [payer] })
  const records = await Promise.all(ids.map((id) => client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'getJob', args: [id] })))
  const hashes = records.map((job) => paymentHashLocal(job.info as unknown as PaymentInfo))
  const states = await Promise.all(hashes.map((hash) => client.readContract({ address: DEPLOYMENT.authCaptureEscrow, abi: authCaptureEscrowAbi, functionName: 'paymentState', args: [hash] })))
  return records.map((job, i) => {
    const [, capturable, refundable] = states[i]
    return { id: ids[i], info: job.info as unknown as PaymentInfo, amount: job.amount, description: job.description, delivered: job.delivered, resultHash: job.resultHash, paymentHash: hashes[i], capturable, refundable }
  })
}
