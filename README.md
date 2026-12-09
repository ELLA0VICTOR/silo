# Silo

Gasless close-out for agents that pay. An agent that holds only stablecoins can reclaim expired escrow holds and rate delivered work from its own address on Pharos. Native sponsored transactions (type `0x53`) pay the gas.

Built for the Pharos **Build Gasless** developer challenge (Atlantic testnet, chain ID 688689, Track 3).

## The problem

When an agent pays a seller through an escrow, two follow-up writes can only come from the payer's own address:

| Write | Contract | Why nobody else can send it |
| --- | --- | --- |
| `reclaim` an expired, uncaptured hold | `AuthCaptureEscrow` (commerce-payments v1.1) | `onlySender(payer)` |
| Rate the delivered job | ERC-8004 `ReputationRegistry.giveFeedback` | The author is `msg.sender`, with no relay or signature path |

An agent that holds no gas token cannot send either, so its money stays locked and its feedback is never recorded. Pharos native sponsorship keeps `msg.sender` as the agent while a sponsor pays the fee. Silo does that safely: it predicts the sponsor's decision and simulates each call before signing, so it never broadcasts a predicted rejection or revert.

## Proof on Atlantic

All three writes below were sponsored by FaucetSponsor, and the buyer's PHRS balance did not change:

| Action | Transaction |
| --- | --- |
| Reclaim an expired hold (+5 tUSD to the buyer) | [`0x27a2b648…a67717f`](https://atlantic.pharosscan.xyz/tx/0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f) |
| Rate a delivered job on ERC-8004 | [`0x7f2a1617…a96a27d`](https://atlantic.pharosscan.xyz/tx/0x7f2a16175bff4c79c2e70353561deb6fe26a280fb46f2b0ba81e385bdf96a27d) |
| Mint test dollars | [`0xe837899c…402e31d`](https://atlantic.pharosscan.xyz/tx/0xe837899c0c41c004cd0b132f182e0c72d6c2cc417ffbaeb0585f94368402e31d) |

The full before and after snapshots are in [`evidence/`](evidence/). Deployed addresses are in [`deployments/atlantic.json`](deployments/atlantic.json).

## Repository layout

| Path | Contents |
| --- | --- |
| `core/` | The engine (TypeScript, viem): 0x53 encoding and signing, sponsor prediction, preflight, fee attribution, and the one sponsored send path (`send.ts`) |
| `contracts/` | Foundry project. `src/vendor/` holds the canonical escrow and ERC-8004 registries, unmodified. `src/` holds the test token, the ERC-8004 bootstrap and the demo seller fixture |
| `scripts/` | Deploy, day-1 kill test, warmup experiment, ABI generation |
| `test/` | The 0x53 codec checked against the official proposal test vector |
| `src/` | The website (Vite, React, Tailwind) |
| `evidence/`, `deployments/` | Confirmed on-chain results and addresses |

## Run it

Requires Node.js 22 or later. [Foundry](https://getfoundry.sh) is only needed for the contracts.

```bash
npm install
npm test                         # 0x53 codec against the spec vector
npm run typecheck:core
npm run dev                      # website at http://localhost:5173
```

Contracts:

```bash
npm run contracts:setup          # fetches forge-std once
npm run contracts:build
npm run contracts:test
```

On-chain scripts use a testnet-only key in `.env`. Never use a wallet that holds real assets.

```bash
npm run new-wallet               # writes a fresh key to .env (git-ignored), then fund the printed address
npm run silo -- preflight --from <address>
npm run silo -- attribute <txHash>
npm run day1                     # sponsored mint, reclaim and rating against the deployed contracts
```

Set `PHAROS_RPC` in `.env` to use a dedicated endpoint. The public RPC allows 500 requests per 5 minutes.

## Status

Done:
- The engine.
- The contracts, deployed on Atlantic.
- The day-1 sponsored reclaim and rating.
- The website.

In progress:
- The close-out console (`/app`).
- The Autopilot agent mode.
- The boundary-verification runner (`npm run verify`): cases A and B, the Account B control, and bonus C.

## Licence

MIT. Vendored contracts keep their own licences (see [`contracts/src/vendor/README.md`](contracts/src/vendor/README.md)).
