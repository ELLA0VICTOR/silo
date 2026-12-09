// Pharos Atlantic connection details and a raw JSON-RPC helper for calls viem does not type
// (eth_call with state overrides, Pharos-specific receipt fields).
import { createPublicClient, defineChain, http, type Address, type PublicClient } from 'viem'

export const ATLANTIC_CHAIN_ID = 688689
export const DEFAULT_RPC = 'https://atlantic.dplabs-internal.com'
export const EXPLORER = 'https://atlantic.pharosscan.xyz'

export const CONTRACTS = {
  faucetSponsor: '0x0873E89858D3B08da1B7Bd63a8846a12FfdB1356',
  targetedSponsor: '0x78e4F60a08118F57b63f063bAC296cC38a4adA66',
  // Step 2: the A/B/C quota exercises run against ChallengeSponsor -> ReferenceApp.run(uint256).
  challengeSponsor: '0xfa219F1493D5ee63cEbC266327E40F0A299D431B',
  referenceApp: '0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983',
  sponsorRegistry: '0x6971878D08a820dCd2ac83a879752788aDE4F6C5',
} as const satisfies Record<string, Address>

export const atlantic = defineChain({
  id: ATLANTIC_CHAIN_ID,
  name: 'Pharos Atlantic Testnet',
  nativeCurrency: { name: 'PHRS', symbol: 'PHRS', decimals: 18 },
  rpcUrls: { default: { http: [DEFAULT_RPC] } },
  blockExplorers: { default: { name: 'PharosScan', url: EXPLORER } },
  contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } },
})

// Works in Node (reads PHAROS_RPC) and in the browser (no process object).
const envRpc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PHAROS_RPC

/** Reads are folded into Multicall3 and JSON-RPC batches, which keeps polling under the public RPC's rate limit. */
export function createAtlanticClient(rpcUrl = envRpc || DEFAULT_RPC): PublicClient {
  return createPublicClient({
    chain: atlantic,
    batch: { multicall: { wait: 30 } },
    transport: http(rpcUrl, { retryCount: 3, batch: { wait: 30 } }),
  }) as PublicClient
}

export const rpcUrl = () => envRpc || DEFAULT_RPC

export async function rpc<T = unknown>(client: PublicClient, method: string, params: unknown[]): Promise<T> {
  const request = client.request as unknown as (args: { method: string; params: unknown[] }) => Promise<T>
  return request({ method, params })
}

export function errorMessage(error: unknown): string {
  const e = error as { details?: string; shortMessage?: string; message?: string }
  return String(e?.details || e?.shortMessage || e?.message || error).split('\n')[0]
}

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`
