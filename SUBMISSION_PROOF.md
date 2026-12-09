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

## 2. Boundary verification

Command: `npm run verify -- --send` (the dry run, `npm run verify`, predicts every step without sending).
Reports are written to `evidence/verify-*.json` and `evidence/verify-*.md`.

| Case | Steps | Status |
| --- | --- | --- |
| A. Identity and call isolation | C spoofs A through `payerData` (address and replayed signature); A off-target, wrong selector, non-zero value, gas above cap; snapshots show A and B untouched | Runner ready; dry run completed; waiting for TargetedSponsor to be enabled for the pack |
| B. Fee attribution and quota accounting | `run(1)` success, `run(0)` app revert, self-paid direct `willPay`, a refused request; attribution per transaction | Same |
| Account B control | Clean sponsored `run(1)` from B with before and after snapshots | Same |
| C. Bonus: concurrent requests | Both accounts sign, then submit together; order from `(blockNumber, transactionIndex)`; approvals counted from sender balances; pass when at most one is approved | Runner ready; waiting for the micro-pool address |

Results and transaction hashes are added here after the evidence run.

## 3. Confirmed transactions (Atlantic)

### Track 3 flow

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
npm test                              # 10 tests: 0x53 spec vector and close-out logic
npm run contracts:setup && npm run contracts:test
npm run agent -- --sandbox --watch    # with a funded testnet key in .env
npm run verify                        # dry run with the assigned pack in cohort_100.env
```
