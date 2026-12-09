---
name: silo-closeout
description: Gasless close-out for AI agents that pay through escrow on Pharos. Reclaims expired AuthCaptureEscrow holds and rates delivered work on ERC-8004 from the agent's own address with native 0x53 sponsored transactions, never broadcasting a write that is predicted to be refused or revert. Use when an agent holds only stablecoins and must recover locked payments or leave feedback without holding gas. Triggers on "reclaim escrow pharos", "x402 refund pharos", "agent close-out", "gasless reclaim", "erc-8004 feedback pharos", "sponsored transaction 0x53".
license: MIT
metadata:
  author: silo
  version: "1.0.0"
---

# Silo Close-out (Pharos native sponsorship)

An agent that pays sellers through escrow is left with two writes that **only its own address can send**:

| Write | Contract | Why no relayer can send it |
| --- | --- | --- |
| `reclaim(paymentInfo)` of an expired, uncaptured hold | `AuthCaptureEscrow` (commerce-payments v1.1) | `onlySender(payer)` |
| `giveFeedback(...)` rating delivered work | ERC-8004 `ReputationRegistry` | The author is `msg.sender`; there is no signature path |

If the agent holds no PHRS, it can do neither. Pharos native sponsored transactions (type `0x53`) keep `msg.sender` equal to the agent while a sponsor contract pays the fee. This skill closes out every job that way, safely.

## Pharos Network

| Parameter | Atlantic Testnet |
| --- | --- |
| Chain ID | 688689 |
| Network Identifier | `eip155:688689` |
| RPC URL | https://atlantic.dplabs-internal.com |
| Explorer | https://atlantic.pharosscan.xyz |
| Faucet (test PHRS) | https://port.pharos.xyz/faucet |
| FaucetSponsor (permissionless, 0.01 PHRS per sender per day) | `0x0873E89858D3B08da1B7Bd63a8846a12FfdB1356` |
| Silo deployments (escrow, ERC-8004, test token, demo seller) | [`deployments/atlantic.json`](../../deployments/atlantic.json) |

## When to Use

- An agent paid through `AuthCaptureEscrow` and the seller never captured: recover the funds after `authorizationExpiry`.
- An agent received delivered work and should leave on-chain feedback (ERC-8004) tied to the payment.
- Any agent or dApp that must send writes from an address that holds no gas token.
- You need writes that are checked against the sponsor's real decision before signing, with a defined fallback when sponsorship runs out.

## Rules that keep the agent safe

1. **Activate once.** A sender must exist in state (`eth_getProof(...).isExist`) before its first `0x53`. One incoming transfer of any amount activates it. `nonce > 0` is the wrong test.
2. **Predict faithfully.** Simulate `willPay(PaymentContext)` with a non-zero `gasPrice` and a sender balance override. Without `gasPrice` the node uses base fee 0 and fee-based policies approve calls the real transaction would be refused for.
3. **Never broadcast a predicted refusal.** On Atlantic a refused sponsorship can still be included, and the **sender pays** its gas. Silo stops before signing and hands the decision to the fallback policy.
4. **Never broadcast a predicted revert.** An approved call that reverts still consumes the sponsor's quota.
5. **Size gas tightly.** FaucetSponsor reserves `gasLimit × effectivePrice` against the allowance, not gas used. A 20% buffer wastes a fifth of every reservation.
6. **Attribute from balances.** `receipt.payer` names the sponsor even when the sender was charged; who paid is read from the sender's balance at `block - 1` and `block`.
7. **One write at a time per sender,** re-predicted at the exact gas limit that is signed.

## Quick Start

```bash
git clone https://github.com/ELLA0VICTOR/silo.git && cd silo
npm install
npm run new-wallet        # writes a fresh testnet key to .env (git-ignored) and prints its address
# send that address any amount of PHRS once (activation); get test PHRS at https://port.pharos.xyz/faucet, then:
npm run agent -- --sandbox --watch
```

`--sandbox` creates three escrowed payments with the demo seller (two holds expire after about a minute, one is delivered), then the agent reclaims and rates them. Every step is sponsored.

## Agent (CLI)

```bash
npm run agent                                   # one pass for WARMUP_PRIVATE_KEY in .env
npm run agent -- --watch                        # keep closing out as holds expire
npm run agent -- --env pack.env --key PRIVATE_KEY_A
npm run agent -- --on-exhausted wait            # wait for the daily allowance to reset
npm run agent -- --on-exhausted self-pay --max-self-pay 0.001
npm run agent -- --score 80 --json              # rating to give; JSON lines output
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--env <file>` | `.env` | File holding the key (any `NAME=0x…` line) |
| `--key <NAME>` | `WARMUP_PRIVATE_KEY` | Which variable to use |
| `--watch` | off | Keep running until no hold is left |
| `--sandbox` | off | Create demo jobs first |
| `--on-exhausted` | `stop` | `stop` (exit 3), `wait` (poll every 60 s) or `self-pay` (capped) |
| `--max-self-pay <PHRS>` | `0` | Upper bound for one self-paid write |
| `--score <0-100>` | `90` | Rating for delivered work |
| `--json` | off | One JSON event per line |

Exit codes: `0` done, `2` error or not activated, `3` stopped because the sponsor would refuse (nothing broadcast). Every session is written to `evidence/agent-<timestamp>.json`.

The planner is deterministic: reclaim the largest expired hold first, then rate delivered work; held jobs are scheduled, closed jobs are skipped. No model chooses what is signed.

## Library

```ts
import { privateKeyToAccount } from 'viem/accounts'
import { createAtlanticClient } from './core/chain.ts'
import { calls, loadCloseout, planNext } from './core/closeout.ts'
import { sendSponsored } from './core/send.ts'

const client = createAtlanticClient()
const agent = privateKeyToAccount(process.env.AGENT_KEY as `0x${string}`)

const { jobs, agentId } = await loadCloseout(client, agent.address)
const plan = planNext(jobs)
if (plan) {
  const call = plan.action === 'reclaim' ? calls.reclaim(plan.job) : calls.rate(plan.job, agentId, 90)
  const result = await sendSponsored(client, agent, call)
  if (!result.sent) console.log('not sent:', result.report.checks.filter((c) => c.severity === 'BLOCK'))
  else console.log(result.attribution.summary) // who actually paid, from balances
}
```

| Module | Purpose |
| --- | --- |
| `core/sponsored.ts` | `0x53` RLP encoding, sender and payer digests, signing, faithful `willPay` prediction |
| `core/preflight.ts` | Sponsor decision, allowance, body simulation, gas sizing |
| `core/send.ts` | The only write path: preflight, re-predict, sign, broadcast, attribute; `sendSelfPaid` fallback |
| `core/attribute.ts` | Who paid each fee, from balances |
| `core/closeout.ts` | Jobs, states, allowed writes, planner |
| `core/jobs.ts` | Escrow payments and the payer's EIP-3009 authorization |

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `80004 INVALID_ACCOUNT_ADDRESS` | Sender not activated | Send it any amount of PHRS once ([Pharos faucet](https://port.pharos.xyz/faucet)) |
| Agent exits with code 3 | Daily sponsor allowance used up | Wait for the reset, or `--on-exhausted self-pay` |
| `BODY_WILL_REVERT` on reclaim | Not expired yet, already reclaimed, or captured | Nothing to do; the write is skipped, not sent |
| `Self-feedback not allowed` | The agent owns or operates the rated agent ID | Rate a seller the agent does not control |
