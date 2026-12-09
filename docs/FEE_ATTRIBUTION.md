# Fee attribution

Who paid for each Silo transaction on Pharos Atlantic, and how it was determined.

## Method

For every transaction Silo records three independent pieces of evidence:

1. **The sender's balance** at block `N-1` and block `N`, net of any value transferred. This is the attribution: if the sender's balance did not move, the sender did not pay.
2. **The receipt**: status, `gasUsed`, `effectiveGasPrice`, type (`0x53`) and `payer`.
3. **Settlement on the sponsor**: the sponsor's own events in the receipt logs and, for FaucetSponsor, the change in `allowanceOf(sender)` before and after.

Shared vault balances are recorded but never used on their own: the vault is shared, so a change there cannot say whose transaction caused it.

`receipt.payer` is reported but not trusted. On Atlantic it names the sponsor the transaction requested even when the sponsor refused and the sender was charged (see the refused case below).

Implementation: [`core/attribute.ts`](../core/attribute.ts). It produces the classes `SPONSORED_SUCCESS`, `SPONSORED_APP_REVERT`, `SPONSORSHIP_REJECTED_SENDER_PAID`, `SELF_PAID`, `AMBIGUOUS_SAME_BLOCK` (another transaction from the same sender in the block) and `UNRECONCILED`.

## Results

| Outcome | Example | Sender balance change | Receipt | Settlement |
| --- | --- | --- | --- | --- |
| Approved, call succeeds | Reclaim of an expired hold [`0x27a2b648…`](https://atlantic.pharosscan.xyz/tx/0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f) | 0 PHRS (+5 tUSD refunded) | status 1, type `0x53`, payer FaucetSponsor | FaucetSponsor allowance debited |
| Approved, call succeeds | ERC-8004 rating [`0x7f2a1617…`](https://atlantic.pharosscan.xyz/tx/0x7f2a16175bff4c79c2e70353561deb6fe26a280fb46f2b0ba81e385bdf96a27d) | 0 PHRS | status 1, type `0x53` | Allowance debited |
| Approved at the last of the allowance | Agent reclaim [`0x4710fb4b…`](https://atlantic.pharosscan.xyz/tx/0x4710fb4b410d5656afe6a799aca154b8b98c8575cba97b923e2d970917c9e147) | 0 PHRS | status 1 | Allowance 0.000203 to 0.000087 PHRS |
| Refused by `willPay`, still included | Over-budget request [`0xfc76e7a2…`](https://atlantic.pharosscan.xyz/tx/0xfc76e7a2ef5031d0f1113218c62bb24df85f87c63e01688025042623aca9759e) | **Sender paid 34,872 gas** | status 0, type `0x53`, **`payer` still FaucetSponsor** | No allowance debit |
| Sponsorship unavailable, user consented to pay | Silo fallback [`0x9e5a10b5…`](https://atlantic.pharosscan.xyz/tx/0x9e5a10b52288203eca84413986a48c25a995ddc341ae994a4f1cc6e469dc38a0) | Sender paid `gasUsed × price` | Ordinary EIP-1559 transaction | None |
| Approved, application reverts | Reference app `run(0)` | Expected 0 | status 0 | Allowance still debited |

The last row is the documented rule ("an application-level revert still consumes sponsor quota and charges gas to the payer"). It is reproduced with the reference app by `npm run verify -- --send` once sponsorship is enabled for the A/B/C accounts.

## What the sponsor charges

FaucetSponsor reserves `gasLimit × effective gas price` against the sender's allowance, not `gasUsed`. On the day-1 mint ([`0xe837899c…`](https://atlantic.pharosscan.xyz/tx/0xe837899c0c41c004cd0b132f182e0c72d6c2cc417ffbaeb0585f94368402e31d)) the allowance fell by 128,545 gas-units of value while the transaction used 88,769. A percentage gas buffer therefore spends allowance on gas that is never used; Silo sizes the limit to the simulation plus a small fixed cushion.

## Expected behaviour, not discrepancies

- A refused sponsorship can be included and charged to the sender. The challenge rules state this; Silo treats it as the main risk to avoid and never broadcasts a request it predicts will be refused.
- `receipt.payer` echoes the requested payer even when the sender was charged. Attribution therefore comes from balances.

Neither is reported as a vulnerability.

## Reproduce

```bash
npm run silo -- attribute 0xfc76e7a2ef5031d0f1113218c62bb24df85f87c63e01688025042623aca9759e
npm run silo -- attribute 0x27a2b64825e5bf0c25bfc6b0505b1a392d5d97331ce32aa93d8c9c938a67717f
```
