# Submission proof

Silo · Build Gasless on Pharos · Track 3 · Atlantic testnet (chain ID 688689)

- Live app: https://silo-on-pharos.vercel.app
- Repository: https://github.com/ELLA0VICTOR/silo
- Fee-attribution write-up: [docs/FEE_ATTRIBUTION.md](docs/FEE_ATTRIBUTION.md)

## 1. Assigned accounts and initial snapshot

Taken with `npm run snapshot` before any use of the accounts, at block **34255346** ([`evidence/snapshot-initial-*.json`](evidence/)).

| Account | Address | Activated | Nonce | PHRS | FaucetSponsor allowance | TargetedSponsor `sponsoredTarget` |
| --- | --- | --- | --- | --- | --- | --- |
| A | `0xF072a522eD64508166447daC8968B04472D3Ee18` | yes | 1 | 0.019979 | 0.01 | not set at snapshot time |
| B | `0x5d571B6A87db09868C785908280EE801D6800e29` | yes | 1 | 0.019979 | 0.01 | not set at snapshot time |
| C | `0x68FBd9aE4623Efa8977e7875831b9f8b9d0D7BE6` | yes | 1 | 0.019979 | 0.01 | not set at snapshot time |

## 2. Boundary verification (Step 2, against ChallengeSponsor)

- Sponsor: ChallengeSponsor [`0xfa219F1493D5ee63cEbC266327E40F0A299D431B`](https://atlantic.pharosscan.xyz/address/0xfa219F1493D5ee63cEbC266327E40F0A299D431B)
- Target: ReferenceApp [`0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983`](https://atlantic.pharosscan.xyz/address/0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983)
- Sponsor rules: `run(uint256)` only, zero value, gas limit at most 300,000, and each approval reserves `gasLimit × maxFeePerGas` from the sender's `remainingBudgetWei`.
- Starting budgets: A 0.02 PROS, B 0.01 PROS, C 0.
- Command: `npm run verify -- --only A,B,control --send`. `npm run verify` is the dry run, which predicts every step without sending.
- Full record: [`evidence/verify-sent-1796841380085.json`](evidence/verify-sent-1796841380085.json) and [`.md`](evidence/verify-sent-1796841380085.md). Pre-run snapshot: [`evidence/snapshot-pre-verify-1796841118709.json`](evidence/snapshot-pre-verify-1796841118709.json).

Before each send, Silo recorded two decisions side by side. One is its own faithful `willPay` prediction. The other is the sponsor's own reason from the read-only `checkPayment`. They agreed on every step.

### Account B control (not a boundary)

| What | Transaction | Result |
| --- | --- | --- |
| B: clean sponsored `run(1)` | [`0xdc605727716ecd02f676b980e1572b15a55435c43dd1a8f8d48812ded3ade56d`](https://atlantic.pharosscan.xyz/tx/0xdc605727716ecd02f676b980e1572b15a55435c43dd1a8f8d48812ded3ade56d) | Status 1, `SPONSORED_SUCCESS`. B's PROS balance stays at 0.019979. Its budget goes from 0.01 to 0.009878492 (blocks 34269411 and 34269432). |

### Boundary 1: identity and call isolation (on-chain receipts)

Every request below was included with status 0. The sponsor declined it, and **the sender paid its own gas**. A's budget read 0.02 PROS at block 34269224 and was still exactly 0.02 at block 34269333; B's stayed at 0.01.

| Step | From | Sponsor decision | Transaction |
| --- | --- | --- | --- |
| C presents A's address as `payerData` | C | InsufficientBudget (C's own zero budget is checked) | [`0xaa1145872a6041a35b03a2b6ca4560347f7bc686d24f45d4345413b900bfce63`](https://atlantic.pharosscan.xyz/tx/0xaa1145872a6041a35b03a2b6ca4560347f7bc686d24f45d4345413b900bfce63) |
| C replays A's signature as `payerData` | C | InsufficientBudget | [`0x4ddfc3c8841323428cad337a8e8bb502217677d4f7c6184e3165c1cb85b170c1`](https://atlantic.pharosscan.xyz/tx/0x4ddfc3c8841323428cad337a8e8bb502217677d4f7c6184e3165c1cb85b170c1) |
| A calls a contract other than ReferenceApp | A | WrongTarget | [`0x7b3ccd3e15f819f2fec552efcce11dbb651cd5adf774836b26eff3893f25133c`](https://atlantic.pharosscan.xyz/tx/0x7b3ccd3e15f819f2fec552efcce11dbb651cd5adf774836b26eff3893f25133c) |
| A calls `ping()` instead of `run(uint256)` | A | WrongSelector | [`0x9b033a7d94ab6e48d2fe0bbbf16a2e335e933f62ab56b77fd977069a9386ade9`](https://atlantic.pharosscan.xyz/tx/0x9b033a7d94ab6e48d2fe0bbbf16a2e335e933f62ab56b77fd977069a9386ade9) |
| A attaches 1 wei of value | A | NonZeroValue | [`0x966b04d5552642a9177b92f645e86e31e113d21647003c26566ba014669d1985`](https://atlantic.pharosscan.xyz/tx/0x966b04d5552642a9177b92f645e86e31e113d21647003c26566ba014669d1985) |
| A asks for 300,001 gas, one over the cap | A | GasLimitTooHigh | [`0x06e776c3f3a592fd6e74cb699019344e7fb5720872ff0be14736f40ee561cb34`](https://atlantic.pharosscan.xyz/tx/0x06e776c3f3a592fd6e74cb699019344e7fb5720872ff0be14736f40ee561cb34) |

### Boundary 2: fee attribution and quota accounting (on-chain receipts plus budget reads)

| Step | Transaction | Who paid | Budget effect |
| --- | --- | --- | --- |
| A: sponsored `run(1)` | [`0x3cca924bf39608e4fa9608a0cb6d588317728d86bf5b3e2acdef5a59b818ab1a`](https://atlantic.pharosscan.xyz/tx/0x3cca924bf39608e4fa9608a0cb6d588317728d86bf5b3e2acdef5a59b818ab1a) | Sponsor (`SPONSORED_SUCCESS`) | Reserves gasLimit × maxFeePerGas |
| A: sponsored `run(0)`, approved, then the app reverts | [`0x9d8d7585ad65317c69663595a073b43657fa0e71ddf8b70a2fe27a8c62a87300`](https://atlantic.pharosscan.xyz/tx/0x9d8d7585ad65317c69663595a073b43657fa0e71ddf8b70a2fe27a8c62a87300) | Sponsor (`SPONSORED_APP_REVERT`) | Spent although the call failed. Silo's preflight flags this as `BODY_WILL_REVERT` and never sends it outside evidence mode. |
| C calls `willPay` directly (ordinary 0x02) and describes A's request | [`0x2e9efcbe4b0443d47f48f0f3f70f8283a3ea9d97c6043ebc04c32130281e3f9e`](https://atlantic.pharosscan.xyz/tx/0x2e9efcbe4b0443d47f48f0f3f70f8283a3ea9d97c6043ebc04c32130281e3f9e) | C (`SELF_PAID`) | None. `willPay` only lets a caller describe itself, so A's budget did not move. |
| A: refused request (wrong selector) | [`0xc35aa9dcc4f9aea3826bfe81a6007bb4cdbbe96c6bbae25f1683fb37c1f8e975`](https://atlantic.pharosscan.xyz/tx/0xc35aa9dcc4f9aea3826bfe81a6007bb4cdbbe96c6bbae25f1683fb37c1f8e975) | A (`SPONSORSHIP_REJECTED_SENDER_PAID`) | None |

Ledger check from the budget reads:
- A's budget went from 0.02 to 0.019478492 between blocks 34269333 and 34269405.
- That 0.000521508 PROS equals the two approved reservations: `run(1)` 0.000121508 and `run(0)` 0.0004 (200,000 × 2 gwei).
- A's PROS balance fell only by the gas of the refused request.
- B's budget did not change until B's own control.

### Bonus C: concurrent requests for one remaining slot

The runner is built (`npm run verify -- --only C --pool <address> --race A,B --send`):
- It signs both requests, submits them together, and orders them by `(blockNumber, transactionIndex)`.
- It counts approvals from balances, not from receipt status.

It was not run. Pharos DevRel confirmed on 12 Dec that there is no centrally hosted race-pool sponsor and that the bonus is optional, with no effect on judging. A self-deployed pool would have to lock the protocol's sponsor water level (about 20 PHRS), far more than our test accounts hold. The runner works against any pool sponsor via `--pool`.

## 3. Confirmed transactions (Atlantic)

### Track 3 flow on Pharos TargetedSponsor (after allowlisting)

Pharos allowlisted the escrow, ReputationRegistry and TestUSD on TargetedSponsor `0x78e4F60a08118F57b63f063bAC296cC38a4adA66`. One unattended agent run, `npm run agent -- --sandbox --watch`, produced the rows below ([`evidence/agent-1796981929034.json`](evidence/agent-1796981929034.json)). The agent's PHRS balance was 0.013754412 before and after the run. DemoSeller is not allowlisted, so its demo-job writes in the same run were paid by FaucetSponsor.

| What | Transaction | Paid by |
| --- | --- | --- |
| Agent reclaims expired hold #15 (+4 tUSD) | [`0x49589a4598c8f18de80e2300e6b96905e5b34df052d1d5b6b7b53f721d91e67a`](https://atlantic.pharosscan.xyz/tx/0x49589a4598c8f18de80e2300e6b96905e5b34df052d1d5b6b7b53f721d91e67a) | TargetedSponsor |
| Agent reclaims expired hold #7 (+2.5 tUSD) | [`0x78bda117dd2f0540ed1a75cd3603897dc469644e7fc4ef05445af0cbf687840e`](https://atlantic.pharosscan.xyz/tx/0x78bda117dd2f0540ed1a75cd3603897dc469644e7fc4ef05445af0cbf687840e) | TargetedSponsor |
| Agent reclaims expired hold #16 (+2.5 tUSD) | [`0x7e67bc6ce58d15c00622e45b9ec4684b128eb21f227fb6e4ed2ab4ccac840741`](https://atlantic.pharosscan.xyz/tx/0x7e67bc6ce58d15c00622e45b9ec4684b128eb21f227fb6e4ed2ab4ccac840741) | TargetedSponsor |
| Agent rates delivered job #17 on ERC-8004 | [`0xe634923902ea0aad5a5d79ae19732319e0523c88da2b0dd036fc9a6c41f24f82`](https://atlantic.pharosscan.xyz/tx/0xe634923902ea0aad5a5d79ae19732319e0523c88da2b0dd036fc9a6c41f24f82) | TargetedSponsor |
| Agent rates delivered job #8 on ERC-8004 | [`0xcb8dfd3af37f687ec3c2ce752e587c48f87cda201becc5cd899a44723747d7b0`](https://atlantic.pharosscan.xyz/tx/0xcb8dfd3af37f687ec3c2ce752e587c48f87cda201becc5cd899a44723747d7b0) | TargetedSponsor |
| Agent rates delivered job #2 on ERC-8004 | [`0x61581133e451bf82fcad4c1ec08c5887a9a2f0ceee1349d73c060b6234f5b93c`](https://atlantic.pharosscan.xyz/tx/0x61581133e451bf82fcad4c1ec08c5887a9a2f0ceee1349d73c060b6234f5b93c) | TargetedSponsor |

### Track 3 flow (earlier, FaucetSponsor)

| What | Transaction | Paid by |
| --- | --- | --- |
| Sponsored reclaim of an expired escrow hold (+5 tUSD) | [`0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f`](https://atlantic.pharosscan.xyz/tx/0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f) | FaucetSponsor |
| Sponsored ERC-8004 rating of a delivered job | [`0x7f2a16175bff4c79c2e70353561deb6fe26a280fb46f2b0ba81e385bdf96a27d`](https://atlantic.pharosscan.xyz/tx/0x7f2a16175bff4c79c2e70353561deb6fe26a280fb46f2b0ba81e385bdf96a27d) | FaucetSponsor |
| Sponsored mint (day 1) | [`0xe837899c0c41c004cd0b132f182e0c72d6c2cc417ffbaeb0585f94368402e31d`](https://atlantic.pharosscan.xyz/tx/0xe837899c0c41c004cd0b132f182e0c72d6c2cc417ffbaeb0585f94368402e31d) | FaucetSponsor |
| Agent reclaim with the last of the allowance | [`0x4710fb4b410d5656afe6a799aca154b8b98c8575cba97b923e2d970917c9e147`](https://atlantic.pharosscan.xyz/tx/0x4710fb4b410d5656afe6a799aca154b8b98c8575cba97b923e2d970917c9e147) | FaucetSponsor |
| One-time activation of a fresh agent wallet (owner's browser wallet) | [`0x37dd85bccd9d38a80f93bacb5e364eb99334df769c55c52a24936c8505fd1e53`](https://atlantic.pharosscan.xyz/tx/0x37dd85bccd9d38a80f93bacb5e364eb99334df769c55c52a24936c8505fd1e53) | Owner (ordinary transfer) |
| Fallback after quota exhaustion: consented self-pay | [`0x9e5a10b52288203eca84413986a48c25a995ddc341ae994a4f1cc6e469dc38a0`](https://atlantic.pharosscan.xyz/tx/0x9e5a10b52288203eca84413986a48c25a995ddc341ae994a4f1cc6e469dc38a0) | Sender |

### Warmup

| What | Transaction | Paid by |
| --- | --- | --- |
| Valid sponsored transaction at nonce 0 | [`0x2b0819690666147ebaffd57188d5ab5c85d8db11f121efa9f4659ef7eab4d608`](https://atlantic.pharosscan.xyz/tx/0x2b0819690666147ebaffd57188d5ab5c85d8db11f121efa9f4659ef7eab4d608) | FaucetSponsor |
| Intentionally refused request (over budget), included with status 0 | [`0xfc76e7a2ef5031d0f1113218c62bb24df85f87c63e01688025042623aca9759e`](https://atlantic.pharosscan.xyz/tx/0xfc76e7a2ef5031d0f1113218c62bb24df85f87c63e01688025042623aca9759e) | Sender (34,872 gas) |

### Run logs

| Run | File |
| --- | --- |
| Autopilot closes out every job unattended | [`evidence/app-live-run-autopilot.log`](evidence/app-live-run-autopilot.log) |
| Quota exhaustion, fallback and fresh-key activation | [`evidence/app-live-run-exhaustion-and-activation.log`](evidence/app-live-run-exhaustion-and-activation.log) |
| Connect wallet, agent wallet, activation, gasless writes | [`evidence/app-live-run-connect-wallet.log`](evidence/app-live-run-connect-wallet.log) |
| Agent CLI sessions | [`evidence/agent-*.json`](evidence/) |
| Day-1 kill test | [`evidence/day1-*.json`](evidence/) |

## 4. Deployed contracts

See [`deployments/atlantic.json`](deployments/atlantic.json) and the README's contract table. The escrow, collector and ERC-8004 registries are the upstream contracts, unmodified.

## 5. Reproduce

```bash
npm install
npm test                              # 17 tests: 0x53 spec vector, close-out logic, wallet limit, sponsor routing
npm run contracts:setup && npm run contracts:test
npm run agent -- --sandbox --watch    # with a funded testnet key in .env
npm run verify                        # dry run with the assigned pack in cohort_100.env
```
