// Preflight guard for Pharos 0x53 sponsored transactions.
// Catches, before broadcast: sponsor rejection (including the base-fee-0 false approval), application
// reverts that would still burn sponsor quota, and gas limits that are too small or that waste allowance.
import { encodeFunctionData, formatEther, hexToBigInt, numberToHex, type Address, type Hex, type PublicClient } from 'viem'
import { errorMessage, rpc } from './chain.ts'
import { CHALLENGE_DECISIONS, effectiveGasPrice, paymentContext, predictWillPay, sponsorAbi, type SponsoredTx, type WillPayPrediction } from './sponsored.ts'

export type Severity = 'PASS' | 'WARN' | 'BLOCK'
export type CheckCode =
  | 'MAX_FEE_BELOW_BASE_FEE' | 'SPONSOR_WILL_PAY' | 'SPONSOR_WILL_REJECT' | 'SPONSOR_CALL_FAILED' | 'NAIVE_FALSE_APPROVAL'
  | 'OVER_ALLOWANCE' | 'WITHIN_ALLOWANCE' | 'BODY_OK' | 'BODY_WILL_REVERT'
  | 'GAS_TOO_LOW' | 'GAS_TIGHT' | 'GAS_OVERSIZED' | 'GAS_SIZE_OK'
  | 'POLICY_APPROVED' | 'POLICY_DECLINED' | 'WALLET_LIMIT'

export interface Check { code: CheckCode; severity: Severity; message: string; details?: Record<string, string> }

export interface PreflightReport {
  verdict: Severity
  sender: Address
  sponsor: Address
  block: bigint
  baseFee: bigint
  effectiveGasPrice: bigint
  reservedWei: bigint
  recommendedGasLimit: bigint | null
  prediction: { faithful: WillPayPrediction; naive: WillPayPrediction }
  /** The sponsor's own reason, when it exposes a read-only preview (ChallengeSponsor.checkPayment). */
  policy: { decision: string; reserveWei: bigint; remainingWei: bigint } | null
  checks: Check[]
}

const RICH = numberToHex(10n ** 24n)

// Calldata gas for payer_data, which the spec charges at ordinary calldata byte rates.
export function payerDataGas(payerData: Hex = '0x'): bigint {
  // Browser-safe: count zero and non-zero bytes straight from the hex string.
  let gas = 0
  for (let i = 2; i + 1 < payerData.length; i += 2) gas += payerData.slice(i, i + 2) === '00' ? 4 : 16
  return BigInt(gas)
}

async function optional<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read()
  } catch {
    return null
  }
}

export async function preflight(client: PublicClient, tx: SponsoredTx, sender: Address): Promise<PreflightReport> {
  const checks: Check[] = []
  const add = (code: CheckCode, severity: Severity, message: string, details?: Record<string, string>) =>
    checks.push({ code, severity, message, ...(details ? { details } : {}) })
  const block = await client.getBlock()
  const baseFee = block.baseFeePerGas ?? 0n
  const price = effectiveGasPrice(tx, baseFee)
  const budget = tx.gasLimit * price

  if (tx.maxFeePerGas < baseFee) {
    add('MAX_FEE_BELOW_BASE_FEE', 'BLOCK', `maxFeePerGas ${tx.maxFeePerGas} is below the current base fee ${baseFee}.`)
  }

  // 1. Sponsor authorization, predicted faithfully and naively so the false-approval trap is visible.
  const [faithful, naive] = await Promise.all([
    predictWillPay(client, tx, sender),
    predictWillPay(client, tx, sender, { faithful: false }),
  ])
  if (faithful.willPay === true) {
    add('SPONSOR_WILL_PAY', 'PASS', 'willPay returns true at the current base fee.')
  } else if (faithful.willPay === false) {
    add('SPONSOR_WILL_REJECT', 'BLOCK',
      'willPay returns false. On Atlantic a rejected sponsorship is still included and the SENDER pays its gas (observed on-chain; the proposal says it would never be included).')
  } else {
    add('SPONSOR_CALL_FAILED', 'BLOCK', `willPay could not be evaluated: ${faithful.error ?? 'empty result'}.`)
  }
  if (naive.willPay === true && faithful.willPay === false) {
    add('NAIVE_FALSE_APPROVAL', 'WARN',
      'An eth_call without gasPrice approves this transaction because the node runs it with base fee 0. Tools that simulate that way would wrongly report it as sponsored.')
  }

  // 2. Allowance budget, when the sponsor exposes one.
  //    FaucetSponsor: allowanceOf, reserves gasLimit × effective price.
  //    ChallengeSponsor: remainingBudgetWei, reserves gasLimit × maxFeePerGas, and checkPayment names the reason.
  const allowance = await optional(() => client.readContract({ address: tx.payer, abi: sponsorAbi, functionName: 'allowanceOf', args: [sender] }))
  if (allowance !== null) {
    const detail = { allowanceWei: allowance.toString(), reservedWei: budget.toString() }
    if (budget > allowance) {
      add('OVER_ALLOWANCE', 'BLOCK', `gasLimit × effective price = ${formatEther(budget)} PHRS exceeds the sender's remaining allowance ${formatEther(allowance)} PHRS.`, detail)
    } else {
      add('WITHIN_ALLOWANCE', 'PASS', `Reserves ${formatEther(budget)} of ${formatEther(allowance)} PHRS allowance. The sponsor debits the gas LIMIT, not gas used.`, detail)
    }
  }
  let policy: PreflightReport['policy'] = null
  if (allowance === null) {
    const preview = await optional(() => client.readContract({ address: tx.payer, abi: sponsorAbi, functionName: 'checkPayment', args: [paymentContext(tx, sender)] }))
    if (preview) {
      const [code, reserveWei, remainingWei] = preview
      policy = { decision: CHALLENGE_DECISIONS[code] ?? `Decision(${code})`, reserveWei, remainingWei }
      const detail = { decision: policy.decision, reserveWei: reserveWei.toString(), remainingBudgetWei: remainingWei.toString() }
      if (code === 0) {
        add('POLICY_APPROVED', 'PASS', `Sponsor policy approves. Reserves ${formatEther(reserveWei)} of ${formatEther(remainingWei)} budget (gasLimit × maxFeePerGas).`, detail)
      } else {
        add('POLICY_DECLINED', 'BLOCK', `Sponsor policy declines: ${policy.decision}.`, detail)
      }
    }
  }

  // 3. Body simulation: an app revert passes willPay and still consumes quota and gas.
  let bodyGas: bigint | null = null
  if (tx.to) {
    const call = { from: sender, to: tx.to, data: tx.data || '0x', value: numberToHex(tx.value) }
    const override = { [sender]: { balance: RICH } }
    try {
      await rpc(client, 'eth_call', [call, 'latest', override])
      bodyGas = hexToBigInt(await rpc<Hex>(client, 'eth_estimateGas', [call, 'latest', override]))
      add('BODY_OK', 'PASS', `Target call succeeds in simulation (${bodyGas} gas including the 21,000 base).`)
    } catch (error) {
      add('BODY_WILL_REVERT', 'BLOCK', `Target call reverts in simulation (${errorMessage(error)}). If broadcast, the sponsor still pays and quota is consumed.`)
    }
  }

  // 4. Gas sizing. Authorization gas is deducted from the transaction's own gas limit.
  let authGas: bigint | null = null
  if (faithful.willPay === true) {
    const data = encodeFunctionData({ abi: sponsorAbi, functionName: 'willPay', args: [paymentContext(tx, sender)] })
    const estimate = await optional(() => rpc<Hex>(client, 'eth_estimateGas', [{ from: sender, to: tx.payer, data }, 'latest']))
    if (estimate) authGas = hexToBigInt(estimate) - 21_000n
  }
  let recommended: bigint | null = null
  if (bodyGas !== null && authGas !== null) {
    // Estimates already include their own margins, so add a small fixed cushion instead of a percentage:
    // every unit of headroom is reserved against the sender's allowance.
    recommended = bodyGas + authGas + payerDataGas(tx.payerData) + 5_000n
    const detail = { gasLimit: String(tx.gasLimit), recommended: recommended.toString(), authGasEstimate: authGas.toString(), bodyGasEstimate: bodyGas.toString() }
    if (tx.gasLimit < bodyGas + authGas) {
      add('GAS_TOO_LOW', 'BLOCK', `gasLimit ${tx.gasLimit} is below the estimated ${bodyGas + authGas}. The body would run out of gas and still consume quota.`, detail)
    } else if (tx.gasLimit < recommended) {
      // Measured on Atlantic: authorization used ~4k more gas on-chain than eth_estimateGas reported.
      add('GAS_TIGHT', 'WARN', `gasLimit ${tx.gasLimit} is under the recommended ${recommended}; on-chain authorization has used a few thousand gas more than its estimate.`, detail)
    } else if (tx.gasLimit > recommended * 2n) {
      const wasted = (tx.gasLimit - recommended) * price
      add('GAS_OVERSIZED', 'WARN', `gasLimit ${tx.gasLimit} is over twice the recommended ${recommended}; about ${formatEther(wasted)} PHRS of allowance is reserved for nothing.`, detail)
    } else {
      add('GAS_SIZE_OK', 'PASS', `gasLimit ${tx.gasLimit} covers the estimate (recommended ${recommended}).`, detail)
    }
  }

  const verdict: Severity = checks.some((c) => c.severity === 'BLOCK') ? 'BLOCK' : checks.some((c) => c.severity === 'WARN') ? 'WARN' : 'PASS'
  return {
    verdict, sender, sponsor: tx.payer, block: block.number, baseFee, effectiveGasPrice: price, reservedWei: budget,
    recommendedGasLimit: recommended, prediction: { faithful, naive }, policy, checks,
  }
}
