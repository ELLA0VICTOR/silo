// Connect a normal browser wallet (MetaMask, Rabby, OKX, Bitget, any EIP-1193 provider) as the agent's OWNER.
//
// Browser wallets cannot sign Pharos type-0x53 transactions (they only sign standard types and refuse raw-hash
// signing), so the owner never signs 0x53 itself. Instead the owner signs one free message, and Silo derives the
// agent's own key from that signature. The same wallet always produces the same signature, so reconnecting on any
// device restores the same agent: nothing is stored, backed up or pasted. The owner's wallet is used for normal
// transactions only (the one-time activation transfer).
import { createWalletClient, custom, keccak256, parseEther, type Address, type EIP1193Provider, type Hash, type WalletClient } from 'viem'
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'
import { atlantic } from '../../core/chain.ts'

export interface Owner { address: Address; client: WalletClient }

export const injectedProvider = (): EIP1193Provider | undefined =>
  typeof window === 'undefined' ? undefined : (window as unknown as { ethereum?: EIP1193Provider }).ethereum

const errorCode = (error: unknown): number | undefined => {
  const e = error as { code?: number; cause?: { code?: number } }
  return e?.code ?? e?.cause?.code
}

/** Ask the wallet for an account and make sure it is on Pharos Atlantic (adding the network if needed). */
export async function connectOwner(): Promise<Owner> {
  const provider = injectedProvider()
  if (!provider) throw new Error('NO_WALLET')
  const client = createWalletClient({ chain: atlantic, transport: custom(provider) })
  const [address] = await client.requestAddresses()
  try {
    await client.switchChain({ id: atlantic.id })
  } catch (error) {
    if (errorCode(error) === 4001) throw error
    await client.addChain({ chain: atlantic })
    await client.switchChain({ id: atlantic.id })
  }
  return { address, client }
}

export const agentMessage = (owner: Address) =>
  `Silo agent wallet\n\nSign to create or restore the gasless agent wallet Silo uses for ${owner} on Pharos Atlantic (chain 688689).\n\nThis is free. It does not send a transaction or give Silo access to this wallet.\n\nVersion: 1`

/** Derive the agent key from the owner's signature over a fixed message. Deterministic per owner wallet. */
export async function deriveAgent(owner: Owner): Promise<PrivateKeyAccount> {
  const signature = await owner.client.signMessage({ account: owner.address, message: agentMessage(owner.address) })
  let key = keccak256(signature)
  for (;;) {
    try {
      return privateKeyToAccount(key)
    } catch {
      key = keccak256(key) // out of the curve's range: astronomically rare, rehash deterministically
    }
  }
}

/** The one transaction the owner pays for: a normal transfer that activates the agent address on Pharos. */
export async function fundAgent(owner: Owner, agent: Address, amount = '0.001'): Promise<Hash> {
  await owner.client.switchChain({ id: atlantic.id }).catch(() => undefined)
  return owner.client.sendTransaction({ account: owner.address, chain: atlantic, to: agent, value: parseEther(amount) })
}

export const isUserRejection = (error: unknown) => errorCode(error) === 4001 || /reject|denied|cancel/i.test(String((error as Error)?.message))
