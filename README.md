<div align="center">

<img src="docs/assets/logo.svg" width="104" height="104" alt="Silo" />

# Silo

<p>
  <img alt="Node.js 22+" src="https://img.shields.io/badge/NODE.JS-22%2B-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white&labelColor=24292f" />
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TYPESCRIPT-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white&labelColor=24292f" />
  <img alt="React 19" src="https://img.shields.io/badge/REACT-19-61DAFB?style=for-the-badge&logo=react&logoColor=61DAFB&labelColor=24292f" />
  <img alt="Vite 8" src="https://img.shields.io/badge/VITE-8-646CFF?style=for-the-badge&logo=vite&logoColor=white&labelColor=24292f" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/TAILWIND_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4&labelColor=24292f" />
</p>
<p>
  <img alt="Pharos Atlantic" src="https://img.shields.io/badge/PHAROS-ATLANTIC_688689-3DDC97?style=for-the-badge&labelColor=24292f" />
  <img alt="Native 0x53" src="https://img.shields.io/badge/SPONSORED_TX-NATIVE_0x53-F7F7F8?style=for-the-badge&labelColor=24292f" />
  <img alt="viem 2" src="https://img.shields.io/badge/VIEM-2-FFC517?style=for-the-badge&labelColor=24292f" />
  <img alt="Solidity 0.8.28" src="https://img.shields.io/badge/SOLIDITY-0.8.28-8A8A93?style=for-the-badge&logo=solidity&logoColor=white&labelColor=24292f" />
  <img alt="Foundry" src="https://img.shields.io/badge/FOUNDRY-FORGE-DEA584?style=for-the-badge&labelColor=24292f" />
  <img alt="ERC-8004" src="https://img.shields.io/badge/ERC--8004-REPUTATION-BBA9E5?style=for-the-badge&labelColor=24292f" />
  <img alt="License MIT" src="https://img.shields.io/badge/LICENSE-MIT-2DA44E?style=for-the-badge&labelColor=24292f" />
</p>

**Every paid job, closed out gasless.**

An inbox for an AI agent's payments on Pharos.<br />
Reclaim money stuck with sellers who never delivered, rate the ones who did, all from the agent's own address, with native sponsorship paying every fee.

<a href="https://youtu.be/S1rbWC55eXY"><img src="docs/assets/demo-thumb.jpg" width="720" alt="Watch the Silo demo (2:23)" /></a>

<sub>Demo video, 2:23: a fresh wallet connects, activates once, then reclaims, rates and runs Autopilot on Atlantic with zero gas.</sub>

**[Watch the demo](https://youtu.be/S1rbWC55eXY)** · **[Live demo](https://silo-on-pharos.vercel.app)** · [Open the app](https://silo-on-pharos.vercel.app/app) · [Try it](#try-it) · [How it works](#how-it-works) · [Architecture](#architecture) · [Verification](#boundary-verification) · [Fee attribution](#fee-attribution) · [Proof](#proof-on-atlantic) · [Run it](#run-it)

</div>

---

## Contents

- [What Silo is](#what-silo-is)
- [Try it](#try-it)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Track 3 requirements](#track-3-requirements)
- [Boundary verification](#boundary-verification)
- [Fee attribution](#fee-attribution)
- [Proof on Atlantic](#proof-on-atlantic)
- [Run it](#run-it)
- [Repository structure](#repository-structure)
- [Agent and skill](#agent-and-skill)
- [Design decisions and limits](#design-decisions-and-limits)
- [Security](#security)
- [Submission checklist](#submission-checklist)

---

## What Silo is

Built for **Build Gasless on Pharos**, Track 3 (minimal gasless app or agent loop), on Atlantic testnet (chain ID 688689, baseline v18.0).

AI agents increasingly pay for work themselves (data, translations, labelling) and hold only stablecoins. When payment goes through an escrow, two follow-up writes can **only** come from the agent's own address:

| Situation | Write | Contract | Why no one else can send it |
| --- | --- | --- | --- |
| The seller never delivered and the hold expired | `reclaim(paymentInfo)` | `AuthCaptureEscrow` (commerce-payments v1.1, unmodified) | `onlySender(payer)` |
| The seller delivered | `giveFeedback(...)` | ERC-8004 `ReputationRegistry` (unmodified) | The author is `msg.sender`; there is no relay or signature path |

An agent without gas can do neither, so its money stays locked and its reviews never exist. Silo sends both as **native `0x53` sponsored transactions**: the agent stays `msg.sender`, a sponsor contract pays the fee, and Silo checks every write against the sponsor's real decision before signing, so it **never broadcasts a write it predicts will be refused or revert**.

| Who | What they get |
| --- | --- |
| Agent owners | One inbox: what is locked, what to reclaim, what to rate, and proof of who paid every fee |
| Agents | A headless loop (`npm run agent`) that closes out jobs on its own |
| Pharos developers | A reusable engine and a skill in the `PharosNetwork/examples` format |

---

## Try it

**Watch first (2:23):** **[youtu.be/S1rbWC55eXY](https://youtu.be/S1rbWC55eXY)** shows the whole flow on the live site, with real transactions.

**Fastest path, no keys:** open **[silo-on-pharos.vercel.app/app](https://silo-on-pharos.vercel.app/app)**. It starts on a read-only view of the demo agent, a wallet that really escrowed, reclaimed and rated payments on Atlantic. Nothing to install.

**Act as an agent, with your own browser wallet:**

1. **Connect wallet.** Any browser wallet (MetaMask, Rabby, OKX, Bitget). Silo adds Pharos Atlantic to it if needed.
2. **Sign to create your agent.** One free message. Silo derives a separate **agent wallet** from that signature, inside the page. It is kept in this browser so a reload stays connected; **Disconnect** removes it, and reconnecting the same wallet restores the same agent on any device. Nothing to back up or paste.
3. **Activate once.** If the agent is new, your wallet sends it 0.001 PHRS: a normal transfer, and the only transaction you pay for. Need test PHRS? Use the official [Pharos faucet](https://port.pharos.xyz/faucet).
4. **Testnet sandbox → Pay for 3 jobs**, then **Autopilot on.** The agent reclaims the expired holds and rates the delivered job. Every write is a sponsored `0x53`; "Gas you paid" stays at 0.

Why a separate agent wallet: browser wallets cannot sign Pharos type-`0x53` transactions (they sign only standard transaction types and refuse raw-hash signing). The agent key signs the `0x53` transactions; your wallet only signs a free message and the one activation transfer. Silo never asks for a seed phrase or private key.

To see the fallback, tick *Drain the allowance faster*: when the sponsor would refuse, Silo stops and offers **Wait**, **Pay this one myself** or **Cancel**.

Developers can still import a testnet key or the Pharos A/B/C pack under *Developer* in the connect dialog, for example to act as the assigned boundary accounts.

---

## How it works

Each write runs through one pipeline, shared by the app's Autopilot and the CLI agent.

```mermaid
flowchart LR
    T([Trigger<br/>Autopilot tick or user click]):::trigger --> A[Activation check<br/>eth_getProof isExist]:::read
    A -->|not activated| ACT[Activate once<br/>one incoming transfer]:::warn
    A -->|activated| R[Load jobs<br/>free batched reads]:::read
    R --> C{Classify}:::logic
    C -->|held| W[Schedule<br/>wait for expiry]:::idle
    C -->|reclaimed or rated| S[Skip<br/>a write would revert]:::idle
    C -->|expired| P[Plan<br/>reclaim largest first]:::logic
    C -->|delivered| P2[Plan<br/>rate the seller]:::logic
    P --> F
    P2 --> F
    F[Preflight<br/>faithful willPay, body simulation,<br/>allowance-aware gas]:::guard --> D{Sponsor<br/>will pay?}:::logic
    D -->|call would revert| N[Not sent<br/>logged with reason]:::idle
    D -->|allowance exhausted| FB[Fallback<br/>Wait / Self-pay / Cancel]:::warn
    D -->|yes| G[Sign native 0x53<br/>agent is msg.sender]:::exec
    G --> B[Broadcast<br/>and confirm]:::exec
    B --> AT[Attribute fee<br/>sender balance N-1 vs N]:::evidence
    FB -->|user consents| SP[Self-paid tx]:::warn --> AT
    AT --> L[(Activity log<br/>and evidence JSON)]:::evidence

    classDef trigger fill:#3ddc97,stroke:#3ddc97,color:#0a0a0b
    classDef read fill:#111827,stroke:#3b82f6,color:#e5e7eb
    classDef logic fill:#1c1917,stroke:#a99bff,color:#e5e7eb
    classDef guard fill:#1c1917,stroke:#f7f7f8,color:#f7f7f8
    classDef exec fill:#052e1c,stroke:#3ddc97,color:#e5e7eb
    classDef evidence fill:#111111,stroke:#8a8a93,color:#e5e7eb
    classDef warn fill:#2a2208,stroke:#facc15,color:#fde68a
    classDef idle fill:#0b0b0c,stroke:#3f3f46,color:#a3a3ab
```

1. **Activation** is account existence in state (`eth_getProof(...).isExist`), not `nonce > 0`.
2. **Reads are free**, batched through Multicall3, so the app polls well inside the public RPC's limit of 500 requests per 5 minutes.
3. **The planner is deterministic**: money first (reclaim the largest expired hold), then ratings. No model chooses what is signed.
4. **Preflight** predicts `willPay(PaymentContext)` with a non-zero `gasPrice` and a balance override (without `gasPrice` the node uses base fee 0 and fee-based policies approve calls the real transaction would be refused for), simulates the call body, and sizes gas to the estimate rather than a percentage buffer, because FaucetSponsor reserves `gasLimit × price` against the allowance.
5. **Sign and send** one write at a time per sender, re-predicted at the exact gas limit that is signed.
6. **Attribute** the fee from the sender's balance before and after the block. `receipt.payer` is not trusted: it names the sponsor even when the sender was charged.

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
      direction TB
      APP[Web app<br/>React, Vite, Tailwind]
      CLI[Agent CLI<br/>npm run agent]
      SK[Skill<br/>skills/silo-closeout]
    end
    subgraph Engine[core/ engine, TypeScript and viem]
      direction TB
      CL[closeout.ts<br/>jobs, states, planner]
      JB[jobs.ts<br/>EIP-3009 authorizations]
      SE[send.ts<br/>preflight, sign, send, attribute]
      PF[preflight.ts + sponsored.ts<br/>0x53 codec, willPay prediction]
      AB[attribute.ts<br/>who paid, from balances]
    end
    subgraph Atlantic[Pharos Atlantic]
      direction TB
      FS[FaucetSponsor]
      TS[ChallengeSponsor<br/>+ ReferenceApp]
      ESC[AuthCaptureEscrow v1.1<br/>+ ERC3009PaymentCollector]
      REP[ERC-8004 Reputation<br/>+ Identity]
      USD[TestUSD EIP-3009]
      DS[DemoSeller fixture]
    end
    APP --> CL
    CLI --> CL
    SK -.documents.-> CLI
    CL --> JB
    CL --> SE
    SE --> PF
    SE --> AB
    SE -->|0x53, payer = sponsor| FS
    SE -.boundary runner.-> TS
    SE -->|reclaim| ESC
    SE -->|giveFeedback| REP
    ESC --> USD
    DS --> ESC
```

A reclaim, end to end:

```mermaid
sequenceDiagram
    autonumber
    participant Agent as Agent (holds no PHRS)
    participant Silo as Silo engine
    participant RPC as Atlantic RPC
    participant Sponsor as FaucetSponsor
    participant Escrow as AuthCaptureEscrow
    Silo->>RPC: eth_call willPay(ctx) with gasPrice and balance override
    RPC-->>Silo: true
    Silo->>RPC: simulate reclaim(paymentInfo) and estimate gas
    Silo->>Agent: sign sender digest of the 0x53 transaction
    Silo->>RPC: eth_sendRawTransaction(0x53, payer = FaucetSponsor)
    RPC->>Sponsor: willPay(ctx) during admission
    RPC->>Escrow: reclaim, msg.sender = Agent
    Escrow-->>Agent: refund of the expired hold
    Silo->>RPC: balances at block N-1 and N
    Silo-->>Agent: SPONSORED_SUCCESS, agent PHRS change 0
```

---

## Track 3 requirements

| Requirement | Where | Evidence |
| --- | --- | --- |
| Address activation-status checks | Activation badge in the app; `activation()` in `core/closeout.ts` | Fresh session key shown **Not activated**, then **Activated** ([run log](evidence/app-live-run-exhaustion-and-activation.log)) |
| A clear path through one-time activation | "Activate once" panel: a single transfer from another loaded wallet, or any faucet | Same run: one 0.001 PHRS transfer, then sponsored writes only |
| Signing and submitting native 0x53 sponsored transactions | `core/sponsored.ts`, `core/send.ts`; spec test vector in `test/vector.test.ts` | Over 30 sponsored transactions; see [Proof](#proof-on-atlantic) |
| Handling quota exhaustion during a session | Allowance meter, *Drain the allowance faster*, planner stop, `--on-exhausted` | Allowance ran out mid-session; next write **not sent** ([run log](evidence/app-live-run-exhaustion-and-activation.log), [agent report](evidence/)) |
| Clear fallback or error states when sponsorship is rejected | Fallback dialog: amount still locked, reset time, Wait / Pay myself / Cancel | Consented self-pay `0x9e5a10b5…`, attributed `SELF_PAID` |
| Documentation another developer can follow | This README, [`skills/silo-closeout/SKILL.md`](skills/silo-closeout/SKILL.md) | |

---

## Boundary verification

Run against Step 2's **ChallengeSponsor** [`0xfa21…431B`](https://atlantic.pharosscan.xyz/address/0xfa219F1493D5ee63cEbC266327E40F0A299D431B) and **ReferenceApp** [`0x8C8b…0983`](https://atlantic.pharosscan.xyz/address/0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983), with budgets of A 0.02, B 0.01 and C 0 PROS. Before each send, the runner records Silo's own faithful `willPay` prediction next to the sponsor's own read-only reason (`checkPayment`). They agreed on every step.

| Case | What is shown | Result |
| --- | --- | --- |
| Initial snapshot | A, B and C: activation, nonce, balance, sponsor state | Block 34255346 ([`snapshot-initial`](evidence/)), and again before verification at block 34269207 |
| A. Identity and call isolation | C uses A's address or replays A's signature as `payerData`; A goes off-target, uses the wrong selector, attaches 1 wei, or asks for one gas over the 300k cap | **6/6 refused on-chain, each paid by its sender.** A's budget stayed at exactly 0.02 and B's at 0.01. |
| B. Fee attribution and quota accounting | `run(1)` succeeds; `run(0)` reverts but still spends quota; C calls `willPay` directly as A; a refused request | **Sponsor, sponsor, C, A**: the payer was attributed per transaction. A's budget drop equals the two approved reservations to the wei. |
| Account B control | A clean sponsored `run(1)` from B | [`0xdc605727…`](https://atlantic.pharosscan.xyz/tx/0xdc605727716ecd02f676b980e1572b15a55435c43dd1a8f8d48812ded3ade56d): B paid 0 PROS |
| C. Bonus: concurrent requests | Both accounts sign first, then submit together; in-block order from `(blockNumber, transactionIndex)`; at most one approved, judged from balances, not receipt status | Not run. Pharos confirmed on 12 Dec that there is no hosted race pool and that this bonus is optional. The runner works against any pool sponsor via `--pool`. |

Every hash is in [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md#2-boundary-verification-step-2-against-challengesponsor).

```bash
npm run verify                         # dry run: predicts every step, sends nothing
npm run verify -- --only A,B,control --send   # evidence mode: broadcasts every step and records receipts
npm run verify -- --only C --pool 0x… --send
```

Evidence mode deliberately broadcasts requests that are predicted to be refused or to revert, because the rules ask for receipts of exactly those cases; it is the only place Silo does that. If the sponsor is paused or the A/B budgets are empty, it refuses to broadcast and exits with code 4. Reports go to `evidence/verify-*.json` and `.md`, and the results are collected in [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md).

Expected protocol behaviour, already confirmed on Atlantic, is listed separately from discrepancies in [Fee attribution](#fee-attribution).

---

## Fee attribution

Who paid is read from the **sender's balance** at block `N-1` and `N` (net of value transferred), never from `receipt.payer` and never from the shared vault alone.

| Outcome | Who pays | Quota | Confirmed on Atlantic |
| --- | --- | --- | --- |
| Approved, call succeeds | Sponsor | Debited by `gasLimit × effective price` (not gas used) | Reclaim `0x27a2b648…`: buyer PHRS change 0, +5 tUSD |
| Approved, call reverts | Sponsor | Still debited | Documented rule; reproduced by the boundary runner (`run(0)`) |
| Refused by `willPay`, still included | **Sender** (status 0) | Not debited | `0xfc76e7a2…`: sender paid 34,872 gas; `receipt.payer` still names the sponsor |
| Self-paid with consent (Silo fallback) | Sender | Not used | `0x9e5a10b5…`, attributed `SELF_PAID` |

Full write-up: [docs/FEE_ATTRIBUTION.md](docs/FEE_ATTRIBUTION.md). Classes reported by `core/attribute.ts`: `SPONSORED_SUCCESS`, `SPONSORED_APP_REVERT`, `SPONSORSHIP_REJECTED_SENDER_PAID`, `SELF_PAID`, `AMBIGUOUS_SAME_BLOCK`, `UNRECONCILED`.

Two observations, recorded as expected behaviour rather than vulnerabilities: a refused sponsorship can be included and charged to the sender (stated in the challenge rules), and `receipt.payer` echoes the requested payer even when the sender paid.

---

## Proof on Atlantic

| Action | Transaction | Paid by |
| --- | --- | --- |
| **Agent reclaims expired hold (+4 tUSD), after allowlisting** | [`0x49589a45…`](https://atlantic.pharosscan.xyz/tx/0x49589a4598c8f18de80e2300e6b96905e5b34df052d1d5b6b7b53f721d91e67a) | **Pharos TargetedSponsor** |
| **Agent rates delivered job on ERC-8004, after allowlisting** | [`0xe6349239…`](https://atlantic.pharosscan.xyz/tx/0xe634923902ea0aad5a5d79ae19732319e0523c88da2b0dd036fc9a6c41f24f82) | **Pharos TargetedSponsor** |
| Reclaim expired hold (+5 tUSD) | [`0x27a2b648…a67717f`](https://atlantic.pharosscan.xyz/tx/0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f) | FaucetSponsor |
| Rate delivered job on ERC-8004 | [`0x7f2a1617…a96a27d`](https://atlantic.pharosscan.xyz/tx/0x7f2a16175bff4c79c2e70353561deb6fe26a280fb46f2b0ba81e385bdf96a27d) | FaucetSponsor |
| Self-paid fallback, with consent | [`0x9e5a10b5…69dc38a0`](https://atlantic.pharosscan.xyz/tx/0x9e5a10b52288203eca84413986a48c25a995ddc341ae994a4f1cc6e469dc38a0) | Sender |
| First sponsored transaction at nonce 0 | [`0x2b081969…f4659ef7`](https://atlantic.pharosscan.xyz/tx/0x2b0819690666147ebaffd57188d5ab5c85d8db11f121efa9f4659ef7eab4d608) | FaucetSponsor |
| Refused but included | [`0xfc76e7a2…aca9759e`](https://atlantic.pharosscan.xyz/tx/0xfc76e7a2ef5031d0f1113218c62bb24df85f87c63e01688025042623aca9759e) | Sender (status 0) |
| Account B control (ChallengeSponsor) | [`0xdc605727…`](https://atlantic.pharosscan.xyz/tx/0xdc605727716ecd02f676b980e1572b15a55435c43dd1a8f8d48812ded3ade56d) | ChallengeSponsor |

Pharos allowlisted the escrow, ReputationRegistry and TestUSD on TargetedSponsor. In the full agent run ([`evidence/agent-1796981929034.json`](evidence/agent-1796981929034.json)):
- **3 reclaims and 3 ratings were paid by TargetedSponsor.**
- DemoSeller's demo-job writes stayed on FaucetSponsor, as routed.
- The agent's PHRS balance was 0.013754412 before and after.

All run logs and JSON reports are in [`evidence/`](evidence/).

### Deployed contracts

| Contract | Address | Source |
| --- | --- | --- |
| AuthCaptureEscrow | [`0x72decea3…bc4803fc`](https://atlantic.pharosscan.xyz/address/0x72decea30f89e6a694e7c2c8f05c5240bc4803fc) | commerce-payments v1.1.0, unmodified |
| ERC3009PaymentCollector | [`0x493b0271…db66857c`](https://atlantic.pharosscan.xyz/address/0x493b027138525abcbbfe851ef7c92c59db66857c) | commerce-payments v1.1.0, unmodified |
| ERC-8004 ReputationRegistry | [`0x85a144a4…6eeac53c`](https://atlantic.pharosscan.xyz/address/0x85a144a485493f2850206e4f3cc1a5e63eeac53c) | erc-8004-contracts, unmodified, behind a UUPS proxy |
| ERC-8004 IdentityRegistry | [`0xcc7ccf28…d6e2e668`](https://atlantic.pharosscan.xyz/address/0xcc7ccf288ff3401dc569eca623315d3ed6e2e668) | erc-8004-contracts, unmodified, behind a UUPS proxy |
| TestUSD | [`0x69d25acc…5ede40`](https://atlantic.pharosscan.xyz/address/0x69d25acc7cc5d5a0dfd06618d8a2aa86b85ede40) | `contracts/src/TestUSD.sol` (EIP-3009, open test mint) |
| DemoSeller | [`0x7bb8b52a…df14ec`](https://atlantic.pharosscan.xyz/address/0x7bb8b52a1f942d0a83ac813e1d58ca8fa4df14ec) | `contracts/src/DemoSeller.sol` (testnet fixture) |

Atlantic supports Cancun opcodes (`PUSH0`, `TSTORE`, `MCOPY`), so the canonical contracts deploy unchanged. Every address is also in [`deployments/atlantic.json`](deployments/atlantic.json).

**Source verification.** These are source-verified on pharosscan:
- the escrow
- both ERC-8004 registries and their implementations
- TestUSD

DemoSeller, the collector and the registry bootstrap could not be verified there. Pharosscan's verification firewall rejects any upload containing two ordinary lines of Solidity (HTTP 403, from the website form too):
- OpenZeppelin SafeERC20's `token.allowance(address(this), spender)`
- DemoSeller's `bool public online = true;`

Their source is in this repo. `npm run verify:source` rebuilds every contract and checks it against the deployed creation bytecode, byte for byte.

---

## Run it

Requires Node.js 22 or later. [Foundry](https://getfoundry.sh) is needed only for the contracts.

```bash
git clone https://github.com/ELLA0VICTOR/silo.git
cd silo
npm install
npm run dev                      # app at http://localhost:5173 (landing) and /app
```

| Command | What it does |
| --- | --- |
| `npm test` | 17 tests: the 0x53 spec vector, payment IDs against the escrow, job states, planner, wallet limit, sponsor routing |
| `npm run verify` | Boundary verification: dry run by default, `--send` for evidence mode ([below](#boundary-verification)) |
| `npm run allowlist` | Read-only: which Silo contracts Pharos's TargetedSponsor has allowlisted, and who pays for each |
| `npm run verify:source` | Check every local build against the deployed bytecode; `--send` publishes the source on pharosscan |
| `npm run typecheck:core` | Typecheck the engine and scripts |
| `npm run new-wallet` | Write a fresh testnet key to `.env` (git-ignored) |
| `npm run agent -- --sandbox --watch` | Headless Autopilot: create demo jobs, then close them out |
| `npm run silo -- preflight --from <address>` | Check one sponsored write before sending |
| `npm run silo -- attribute <txHash>` | Who paid a transaction, from balances |
| `npm run snapshot -- <pack.env> <label>` | Read-only account and quota snapshot |
| `npm run contracts:setup` / `contracts:build` / `contracts:test` | Foundry: fetch forge-std, build, run 5 tests |
| `npm run deploy` | Resumable deployment to Atlantic (records every hash) |
| `npm run day1` | The day-1 sponsored mint, reclaim and rating |

Set `PHAROS_RPC` in `.env` for a dedicated endpoint.

---

## Repository structure

```
silo/
├── core/                     Engine (TypeScript, viem), shared by app, agent and scripts
│   ├── chain.ts              Atlantic chain, addresses, batched client, raw RPC helper
│   ├── sponsored.ts          0x53 RLP codec, sender and payer digests, signing, willPay prediction
│   ├── preflight.ts          Sponsor decision, allowance, body simulation, gas sizing
│   ├── send.ts               The only write path; consented self-pay fallback
│   ├── sponsors.ts           Sponsor routing: TargetedSponsor when allowlisted, else FaucetSponsor
│   ├── limits.ts             Per-wallet limit: 60 sponsored writes per rolling 24 hours, from the nonce
│   ├── attribute.ts          Fee attribution from balances
│   ├── closeout.ts           Activation, jobs, states, allowed writes, planner
│   ├── jobs.ts               Escrow payments and EIP-3009 authorizations
│   └── generated.ts          ABIs and deployed addresses (npm run abi)
├── contracts/                Foundry project
│   ├── src/vendor/           commerce-payments v1.1.0 and ERC-8004, byte-for-byte
│   ├── src/                  TestUSD, Erc8004Bootstrap, DemoSeller
│   └── test/CloseOut.t.sol   Reclaim, rating and fixture tests
├── scripts/                  agent, verify, deploy, day1, snapshot, warmup, new-wallet, gen-abi
├── skills/silo-closeout/     SKILL.md in the PharosNetwork/examples format
├── src/                      Web app: landing page (/) and agent inbox (/app)
├── test/                     Spec test vector and close-out logic tests
├── evidence/                 Snapshots, run logs and session reports
├── deployments/              atlantic.json
├── docs/                     FEE_ATTRIBUTION.md, README assets
└── SUBMISSION_PROOF.md       Snapshots, boundary results and confirmed transactions
```

---

## Agent and skill

`npm run agent` is the app's Autopilot without the browser: the same planner, preflight and attribution.

```
14:14:02  start      agent 0x1B5C…7200 · activated=true · 0.000203 of 0.01 PHRS sponsor allowance left today
14:14:22  sponsored  reclaim job #6 (4 tUSD): SPONSORED_SUCCESS: fee 0.000076 PHRS paid by FaucetSponsor
14:15:56  exhausted  reclaim job #7 (2.5 tUSD): sponsor allowance exhausted, nothing broadcast
```

Options: `--watch`, `--sandbox`, `--env`, `--key`, `--on-exhausted stop|wait|self-pay`, `--max-self-pay`, `--score`, `--json`. Exit codes: `0` done, `2` error, `3` stopped on exhaustion. Full reference in [`skills/silo-closeout/SKILL.md`](skills/silo-closeout/SKILL.md), written in the same format as `PharosNetwork/examples/skills/x402-pharos`.

---

## Design decisions and limits

- **Why a sandbox seller.** Pharos's x402 integration uses the `exact` scheme (immediate payment, no escrow), so no live service on Atlantic leaves holds to reclaim. Silo uses the canonical `AuthCaptureEscrow` that the x402 auth-capture scheme specifies, and a clearly labelled test seller to create real on-chain holds.
- **Why TestUSD.** The Atlantic test USDC (`0xE0BE…4ec8`) has no EIP-3009 and a restricted mint, so it cannot fund reproducible escrow payments. TestUSD implements EIP-3009 with an open test mint.
- **Which sponsor pays.** A self-deployed sponsor must hold the registry's water level (about 20 PHRS at 1 gwei), so Silo uses Pharos's sponsors.
  - Before every write, it checks whether TargetedSponsor allowlists the target contract. If so, TargetedSponsor pays; otherwise it falls back to the permissionless FaucetSponsor.
  - The app switches over by itself when Pharos approves a contract. Pharos approved the escrow, ReputationRegistry and TestUSD on 11 Dec, so reclaims, ratings and mints are now paid by TargetedSponsor; DemoSeller's demo writes stay on FaucetSponsor.
  - Each activity entry names the sponsor that paid.
  - The A/B/C boundary verification runs on Step 2's ChallengeSponsor.
- **Silo's own limit.** TargetedSponsor pays for every caller and has no per-wallet quota, so Silo caps each wallet at 60 sponsored writes per rolling 24 hours.
  - The count comes from the wallet's on-chain nonce, so reloads, other devices and the CLI cannot reset it.
  - At the limit, nothing is sent, and the user gets the same Wait / Pay myself / Cancel choice as for an exhausted allowance.
  - The limit binds Silo's app and agent; the contracts themselves are open, as on any public chain.
- **What preflight cannot do.** A prediction can be overtaken by another transaction before inclusion (the bonus race). Silo serialises its own writes, re-predicts at signing, and attributes the outcome afterwards.

---

## Security

- Keys never leave the machine. In the app they are held in memory only; scripts read them from git-ignored files (`.env`, `*.env`) and never print them.
- Use testnet keys only. The A/B/C pack is not committed.
- Every write is preflighted; anything predicted to be refused or to revert is not broadcast.

---

## Submission checklist

| Pharos asked for | Where |
| --- | --- |
| Reusable source code | [`core/`](core/), [`contracts/`](contracts/), [`scripts/agent.ts`](scripts/agent.ts), [`skills/`](skills/) |
| README: what was built, intended use, how to run | This file; live app at [silo-on-pharos.vercel.app](https://silo-on-pharos.vercel.app) |
| Verification scripts and exact commands | `npm run verify` and [Run it](#run-it) |
| Initial account and quota snapshots | [`evidence/snapshot-initial-*.json`](evidence/) |
| Confirmed transaction hashes, including Account B's control | [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md), including Account B's control `0xdc605727…` |
| Brief fee-attribution write-up | [docs/FEE_ATTRIBUTION.md](docs/FEE_ATTRIBUTION.md) |

---

<div align="center">

MIT licensed. Vendored contracts keep their own licences ([`contracts/src/vendor/README.md`](contracts/src/vendor/README.md)).

</div>
