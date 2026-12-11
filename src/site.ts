// Site-wide constants and the real on-chain proof shown on the landing page.
import { DEPLOYMENT } from '../core/generated.ts'

/** Set to the public repository once it exists. */
export const REPO_URL = 'https://github.com/ELLA0VICTOR/silo'
export const SITE_URL = 'https://silo-on-pharos.vercel.app'
/** Official Pharos faucet for test PHRS. */
export const PHAROS_FAUCET_URL = 'https://port.pharos.xyz/faucet'
export const EXPLORER = 'https://atlantic.pharosscan.xyz'
export const FAUCET_SPONSOR = '0x0873E89858D3B08da1B7Bd63a8846a12FfdB1356'

export const txLink = (hash: string) => `${EXPLORER}/tx/${hash}`
export const addressLink = (address: string) => `${EXPLORER}/address/${address}`
export const short = (value: string, head = 6, tail = 4) => `${value.slice(0, head)}…${value.slice(-tail)}`

export type ProofOutcome = 'sponsored' | 'sender-paid' | 'fixture'

/** Confirmed Atlantic transactions from evidence/ (warmup on 8 Dec, day-1 kill test on 10 Dec). */
export const PROOF: { label: string; hash: string; outcome: ProofOutcome; paidBy: string; detail: string }[] = [
  { label: 'Agent reclaims expired hold', hash: '0x49589a4598c8f18de80e2300e6b96905e5b34df052d1d5b6b7b53f721d91e67a', outcome: 'sponsored', paidBy: 'TargetedSponsor', detail: '+4 tUSD · agent PHRS Δ 0 · Pharos allowlisted' },
  { label: 'Agent rates delivered job (ERC-8004)', hash: '0xe634923902ea0aad5a5d79ae19732319e0523c88da2b0dd036fc9a6c41f24f82', outcome: 'sponsored', paidBy: 'TargetedSponsor', detail: 'author = agent · agent PHRS Δ 0 · Pharos allowlisted' },
  { label: 'Reclaim expired hold', hash: '0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f', outcome: 'sponsored', paidBy: 'FaucetSponsor', detail: '+5 tUSD to buyer · buyer PHRS Δ 0' },
  { label: 'Rate delivered job (ERC-8004)', hash: '0x7f2a16175bff4c79c2e70353561deb6fe26a280fb46f2b0ba81e385bdf96a27d', outcome: 'sponsored', paidBy: 'FaucetSponsor', detail: 'author = buyer · buyer PHRS Δ 0' },
  { label: 'Mint test dollars', hash: '0xe837899c0c41c004cd0b132f182e0c72d6c2cc417ffbaeb0585f94368402e31d', outcome: 'sponsored', paidBy: 'FaucetSponsor', detail: '+20 tUSD · buyer PHRS Δ 0' },
  { label: 'First sponsored tx at nonce 0', hash: '0x2b0819690666147ebaffd57188d5ab5c85d8db11f121efa9f4659ef7eab4d608', outcome: 'sponsored', paidBy: 'FaucetSponsor', detail: 'fresh funded address · sender paid 0' },
  { label: 'Account B control (ChallengeSponsor)', hash: '0xdc605727716ecd02f676b980e1572b15a55435c43dd1a8f8d48812ded3ade56d', outcome: 'sponsored', paidBy: 'ChallengeSponsor', detail: 'clean run(1) · B paid 0 PROS · budget −0.000121508' },
  { label: 'C spoofs A via payerData', hash: '0xaa1145872a6041a35b03a2b6ca4560347f7bc686d24f45d4345413b900bfce63', outcome: 'sender-paid', paidBy: 'Sender', detail: "declined (InsufficientBudget) · C paid · A's budget untouched" },
  { label: 'Over-budget request, included', hash: '0xfc76e7a2ef5031d0f1113218c62bb24df85f87c63e01688025042623aca9759e', outcome: 'sender-paid', paidBy: 'Sender', detail: 'status 0 · sender paid 34,872 gas · receipt.payer still names sponsor' },
  { label: 'Seller escrows job (fixture)', hash: '0x0b4b860236d9ca5c9596982a6023953b65a990f9247a1ab996946cf94526a5df', outcome: 'fixture', paidBy: 'Fixture', detail: 'canonical AuthCaptureEscrow.authorize via EIP-3009' },
]

export const CONTRACT_LIST = [
  { name: 'AuthCaptureEscrow', note: 'canonical, v1.1.0', address: DEPLOYMENT.authCaptureEscrow },
  { name: 'ERC3009PaymentCollector', note: 'canonical', address: DEPLOYMENT.erc3009Collector },
  { name: 'ReputationRegistry', note: 'ERC-8004', address: DEPLOYMENT.reputationRegistry },
  { name: 'IdentityRegistry', note: 'ERC-8004', address: DEPLOYMENT.identityRegistry },
  { name: 'TestUSD', note: 'EIP-3009 test token', address: DEPLOYMENT.testUsd },
  { name: 'DemoSeller', note: 'seller fixture', address: DEPLOYMENT.demoSeller },
]
