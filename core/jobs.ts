// x402-style escrowed jobs on the canonical AuthCaptureEscrow: building payments, the buyer's EIP-3009
// authorization, and reading every job a payer has open with the seller.
import { type Address, type Hex, type LocalAccount, type PublicClient } from 'viem'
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

export const paymentHash = (client: PublicClient, info: PaymentInfo) =>
  client.readContract({ address: DEPLOYMENT.authCaptureEscrow, abi: authCaptureEscrowAbi, functionName: 'getHash', args: [info] })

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

/** All jobs a payer has with the seller, with live escrow state. Free reads only. */
export async function jobsOf(client: PublicClient, payer: Address): Promise<JobView[]> {
  const ids = await client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'jobsOf', args: [payer] })
  return Promise.all(ids.map(async (id) => {
    const job = await client.readContract({ address: DEPLOYMENT.demoSeller, abi: demoSellerAbi, functionName: 'getJob', args: [id] })
    const info = job.info as unknown as PaymentInfo
    const hash = await paymentHash(client, info)
    const [, capturable, refundable] = await client.readContract({
      address: DEPLOYMENT.authCaptureEscrow, abi: authCaptureEscrowAbi, functionName: 'paymentState', args: [hash],
    })
    return { id, info, amount: job.amount, description: job.description, delivered: job.delivered, resultHash: job.resultHash, paymentHash: hash, capturable, refundable }
  }))
}
