// Boundary verification for Build Gasless on Pharos (required for every track).
//
//   Case A  Identity and call isolation: invalid requests are blocked without consuming A's or B's quota.
//   Case B  Fee attribution and quota accounting: success, app revert, self-paid willPay call, rejected request.
//   Control A clean sponsored transaction from Account B, with before and after snapshots.
//   Case C  Bonus: two authorized accounts race for one remaining micro-pool slot; in-block order from receipts;
//           at most one approved, proven from balances (not receipt status).
//
// Default is a DRY RUN: every step is preflighted and its outcome predicted; nothing is broadcast.
// Evidence mode (--send) broadcasts every step, including requests predicted to be refused or to revert, because
// the rules ask for on-chain receipts of exactly those cases. It is the only place Silo does that.
//
// Usage:
//   npm run verify                                    # dry run, all cases, keys from cohort_100.env
//   npm run verify -- --send                          # evidence mode: broadcast and record receipts
//   npm run verify -- --only A,B,control              # subset of cases
//   npm run verify -- --app 0x… --sponsor 0x…         # override the reference app / sponsor
//   npm run verify -- --only C --pool 0x… --race A,B --send
// Keys: PRIVATE_KEY_A/B/C in the pack file (--env, default cohort_100.env). Never printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { encodeFunctionData, formatEther, getAddress, numberToHex, pad, parseAbi, type Address, type Hash, type Hex, type LocalAccount } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { CONTRACTS, createAtlanticClient, errorMessage, rpc, txUrl } from '../core/chain.ts'
import { attribute, type Attribution } from '../core/attribute.ts'
import { toJson } from '../core/json.ts'
import { preflight } from '../core/preflight.ts'
import { buildSponsoredTx, sendSelfPaid, sendSponsored, signOnly, waitForReceipt, type SponsoredCall } from '../core/send.ts'
import { paymentContext, senderDigest, signSponsored, sponsorAbi } from '../core/sponsored.ts'

// ---------- options ----------
const argv = process.argv.slice(2)
const option = (name: string, fallback = '') => { const i = argv.indexOf(`--${name}`); return i === -1 ? fallback : argv[i + 1] }
const SEND = argv.includes('--send')
const ENV_FILE = option('env', 'cohort_100.env')
const ONLY = new Set(option('only', 'A,B,control,C').split(',').map((s) => s.trim().toLowerCase()))
const SPONSOR = getAddress(option('sponsor', process.env.TARGETED_SPONSOR || CONTRACTS.targetedSponsor))
const POOL = option('pool', process.env.MICRO_POOL_SPONSOR || '')
const RACE = option('race', 'A,B').split(',').map((s) => s.trim().toUpperCase())
const client = createAtlanticClient()
const appAbi = parseAbi(['function run(uint256 value)'])

// ---------- accounts (keys stay in memory) ----------
if (!existsSync(ENV_FILE)) throw new Error(`${ENV_FILE} not found: put the Pharos A/B/C pack in the repo root (it is git-ignored)`)
const accounts: Record<string, LocalAccount> = {}
for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
  const match = line.trim().match(/^PRIVATE_KEY_([A-Z])\s*=\s*["']?(0x[0-9a-fA-F]{64})/)
  if (match) accounts[match[1]] = privateKeyToAccount(match[2] as Hex)
}
for (const name of ['A', 'B', 'C']) if (!accounts[name]) throw new Error(`PRIVATE_KEY_${name} missing from ${ENV_FILE}`)
const A = accounts.A
const B = accounts.B
const C = accounts.C

// ---------- evidence ----------
type Mode = 'sponsored' | 'force' | 'self-paid' | 'race'
interface StepResult {
  case: string; id: string; label: string; from: string; mode: Mode; expectation: string
  prediction: { verdict: string; blocking: string[]; willPay: boolean | null }
  outcome?: string; hash?: Hash; explorer?: string; status?: string; attribution?: Attribution | null; error?: string
}
const results: StepResult[] = []
const snapshots: Record<string, unknown> = {}
const nameOf = (account: LocalAccount) => Object.entries(accounts).find(([, a]) => a.address === account.address)?.[0] ?? account.address
const log = (line: string) => console.log(line)

async function snapshot(label: string) {
  const block = await client.getBlock()
  const at = numberToHex(block.number)
  const rows: Record<string, unknown> = {}
  for (const [name, account] of Object.entries(accounts)) {
    const [proof, target] = await Promise.all([
      rpc<{ isExist?: boolean; balance: Hex; nonce: Hex }>(client, 'eth_getProof', [account.address, [], at]),
      client.readContract({ address: SPONSOR, abi: sponsorAbi, functionName: 'sponsoredTarget', args: [account.address], blockNumber: block.number }).catch(() => null),
    ])
    rows[name] = { address: account.address, phrsWei: BigInt(proof.balance), nonce: Number(BigInt(proof.nonce)), activated: proof.isExist ?? true, sponsoredTarget: target }
  }
  snapshots[label] = { block: block.number, timestamp: Number(block.timestamp), accounts: rows }
  log(`  snapshot "${label}" at block ${block.number}: ${Object.entries(rows).map(([n, r]) => `${n} ${formatEther((r as { phrsWei: bigint }).phrsWei)} PHRS`).join(' · ')}`)
}

// ---------- target discovery ----------
const discovered = await client.readContract({ address: SPONSOR, abi: sponsorAbi, functionName: 'sponsoredTarget', args: [A.address] }).catch(() => null)
const ZERO = '0x0000000000000000000000000000000000000000'
const APP = getAddress(option('app', process.env.REFERENCE_APP || (discovered && discovered !== ZERO ? discovered : ZERO)))
const sponsorshipLive = APP !== ZERO
const run = (value: bigint): SponsoredCall => ({ to: APP, data: encodeFunctionData({ abi: appAbi, functionName: 'run', args: [value] }) })

log(`Boundary verification · ${SEND ? 'EVIDENCE MODE (broadcasting)' : 'DRY RUN (nothing is sent)'}`)
log(`  sponsor ${SPONSOR} · reference app ${sponsorshipLive ? APP : 'unknown: sponsoredTarget(A) is not set yet'}`)
log(`  A ${A.address} · B ${B.address} · C ${C.address}`)
// process.exit() while HTTP sockets close trips a libuv assertion on Windows: set the exit code and skip the work.
const blocked = SEND && !sponsorshipLive
if (blocked) {
  log('\nSponsorship is not live for the pack yet (sponsoredTarget(A) = 0x0). Nothing was sent. Run the dry run, or wait for Pharos to enable it.')
  process.exitCode = 4
}

// ---------- one step ----------
async function step(caseName: string, id: string, label: string, from: LocalAccount, call: SponsoredCall, mode: Mode, expectation: string, extra: { payerData?: Hex; gasLimit?: bigint; sponsor?: Address } = {}) {
  const sponsor = extra.sponsor ?? SPONSOR
  const result: StepResult = { case: caseName, id, label, from: nameOf(from), mode, expectation, prediction: { verdict: 'n/a', blocking: [], willPay: null } }
  try {
    const tx = await buildSponsoredTx(client, from.address, call, { sponsor }, extra.gasLimit ?? 300_000n)
    if (extra.payerData) tx.payerData = extra.payerData
    const report = await preflight(client, tx, from.address)
    result.prediction = { verdict: report.verdict, blocking: report.checks.filter((c) => c.severity === 'BLOCK').map((c) => c.code), willPay: report.prediction.faithful.willPay }
    log(`  [${id}] ${label}\n        from ${result.from} · predicted ${report.verdict}${result.prediction.blocking.length ? ` (${result.prediction.blocking.join(', ')})` : ''} · expected: ${expectation}`)
    if (!SEND) { results.push(result); return result }

    if (mode === 'self-paid') {
      const paid = await sendSelfPaid(client, from, call)
      Object.assign(result, { outcome: 'self-paid', hash: paid.hash, explorer: txUrl(paid.hash), status: paid.status, attribution: paid.attribution })
    } else if (extra.payerData) {
      // A spoofed payerData request: the claimed identity is part of what the sender signs and the sponsor sees.
      const spoof = await buildSponsoredTx(client, from.address, call, { sponsor }, extra.gasLimit ?? report.recommendedGasLimit ?? 300_000n)
      spoof.payerData = extra.payerData
      const signed = await signSponsored(from, spoof)
      await broadcast(result, signed.raw, signed.hash)
    } else {
      const sent = await sendSponsored(client, from, call, { sponsor, force: true, gasLimit: extra.gasLimit })
      if (!sent.sent) Object.assign(result, { outcome: 'not-broadcast', error: sent.report.checks.filter((c) => c.severity === 'BLOCK').map((c) => c.message).join(' | ') })
      else Object.assign(result, { outcome: 'included', hash: sent.hash, explorer: txUrl(sent.hash), status: sent.status, attribution: sent.attribution })
    }
    log(`        -> ${result.outcome}${result.hash ? ` ${result.explorer}` : ''}${result.attribution ? ` · ${result.attribution.class}` : ''}${result.error ? ` · ${result.error}` : ''}`)
  } catch (error) {
    result.outcome = 'refused-by-node'
    result.error = errorMessage(error)
    log(`        -> refused before inclusion: ${result.error}`)
  }
  results.push(result)
  return result
}

async function broadcast(result: StepResult, raw: Hex, hash: Hash) {
  try {
    await rpc(client, 'eth_sendRawTransaction', [raw])
    const receipt = await waitForReceipt(client, hash)
    Object.assign(result, { outcome: 'included', hash, explorer: txUrl(hash), status: receipt.status === '0x1' ? 'success' : 'reverted', attribution: await attribute(client, hash) })
  } catch (error) {
    Object.assign(result, { outcome: 'refused-by-node', error: errorMessage(error) })
  }
}

if (!blocked) {
// ---------- cases ----------
await snapshot('before')

if (ONLY.has('a')) {
  log('\nCase A · identity and call isolation')
  const runOne = run(1n)
  // A1: C presents A's address as its identity in payerData.
  await step('A', 'A1', "C claims A's identity through payerData (A's address)", C, runOne, 'force', 'refused; A and B quota untouched', { payerData: pad(A.address, { size: 32 }) })
  // A2: C replays a signature A made over A's own request.
  const aTx = await buildSponsoredTx(client, A.address, runOne, { sponsor: SPONSOR }, 300_000n)
  const aSignature = await A.sign!({ hash: senderDigest(aTx) })
  await step('A', 'A2', "C replays A's signature as payerData", C, runOne, 'force', 'refused; A and B quota untouched', { payerData: aSignature })
  // A3-A6: A breaks one rule at a time.
  await step('A', 'A3', 'A calls a contract other than its permitted target', A, { to: CONTRACTS.faucetSponsor, data: '0x' }, 'force', 'refused (off-target)')
  await step('A', 'A4', 'A calls a function selector other than run(uint256)', A, { to: APP, data: '0xdeadbeef' }, 'force', 'refused (selector)')
  await step('A', 'A5', 'A attaches an unauthorized non-zero value (1 wei)', A, { ...run(1n), value: 1n }, 'force', 'refused (value)')
  await step('A', 'A6', 'A requests a gas limit far above the cap (5,000,000)', A, run(1n), 'force', 'refused (gas cap)', { gasLimit: 5_000_000n })
  await snapshot('after case A')
}

if (ONLY.has('b')) {
  log('\nCase B · fee attribution and quota accounting')
  await step('B', 'B1', 'A: sponsored run(1), approved and succeeds', A, run(1n), 'sponsored', 'sponsor pays; quota debited')
  await step('B', 'B2', 'A: sponsored run(0), approved but the app reverts', A, run(0n), 'force', 'sponsor still pays; quota still debited (documented rule)')
  const ctxTx = await buildSponsoredTx(client, A.address, run(1n), { sponsor: SPONSOR }, 300_000n)
  await step('B', 'B3', 'A: self-paid direct call to willPay(ctx)', A, {
    to: SPONSOR, data: encodeFunctionData({ abi: sponsorAbi, functionName: 'willPay', args: [paymentContext(ctxTx, A.address)] }),
  }, 'self-paid', 'A pays its own gas; no sponsorship involved')
  await step('B', 'B4', 'A: a request the sponsor refuses (wrong selector), included', A, { to: APP, data: '0xdeadbeef' }, 'force', 'refused; if included, A pays, not the sponsor')
  await snapshot('after case B')
}

if (ONLY.has('control')) {
  log('\nControl · Account B')
  await snapshot('before B control')
  await step('control', 'B-control', 'B: clean sponsored run(1)', B, run(1n), 'sponsored', "sponsor pays; B's quota still usable")
  await snapshot('after B control')
}

if (ONLY.has('c')) {
  log('\nCase C · bonus: concurrent requests for one micro-pool slot')
  if (!/^0x[0-9a-fA-F]{40}$/.test(POOL)) {
    log('  SKIPPED: micro-pool address not provided yet (--pool 0x… or MICRO_POOL_SPONSOR).')
    results.push({ case: 'C', id: 'C', label: 'concurrent requests', from: RACE.join('+'), mode: 'race', expectation: 'at most one approved', prediction: { verdict: 'n/a', blocking: [], willPay: null }, outcome: 'skipped: no micro-pool address' })
  } else {
    const pool = getAddress(POOL)
    const racers = RACE.map((name) => accounts[name]).filter(Boolean)
    const poolTarget = await client.readContract({ address: pool, abi: sponsorAbi, functionName: 'sponsoredTarget', args: [racers[0].address] }).catch(() => null)
    const target = poolTarget && poolTarget !== ZERO ? getAddress(poolTarget) : APP
    const call: SponsoredCall = { to: target, data: encodeFunctionData({ abi: appAbi, functionName: 'run', args: [1n] }) }
    for (const racer of racers) {
      const tx = await buildSponsoredTx(client, racer.address, call, { sponsor: pool }, 300_000n)
      const report = await preflight(client, tx, racer.address)
      log(`  ${nameOf(racer)} alone: predicted ${report.verdict} (willPay=${report.prediction.faithful.willPay}). Both can pass alone; only one slot exists.`)
    }
    if (SEND) {
      // Sign both first, then submit together so they compete for the same block.
      const signed = await Promise.all(racers.map((racer) => signOnly(client, racer, call, 300_000n, { sponsor: pool })))
      const submitted = await Promise.allSettled(signed.map((s) => rpc(client, 'eth_sendRawTransaction', [s.raw])))
      const race = await Promise.all(signed.map(async (s, i) => {
        if (submitted[i].status === 'rejected') return { racer: nameOf(racers[i]), hash: s.hash, refused: errorMessage((submitted[i] as PromiseRejectedResult).reason) }
        const receipt = await waitForReceipt(client, s.hash)
        const attribution = await attribute(client, s.hash)
        return { racer: nameOf(racers[i]), hash: s.hash, block: BigInt((receipt as unknown as { blockNumber: Hex }).blockNumber), index: Number(BigInt((receipt as unknown as { transactionIndex: Hex }).transactionIndex)), status: receipt.status, attribution }
      }))
      const included = race.filter((r) => 'block' in r).sort((x, y) => Number((x.block! - y.block!) || BigInt(x.index! - y.index!)))
      const approved = race.filter((r) => 'attribution' in r && r.attribution?.class === 'SPONSORED_SUCCESS')
      log(`  in-block order: ${included.map((r) => `${r.racer} (block ${r.block}, index ${r.index}, ${r.attribution?.class})`).join(' -> ') || 'none included'}`)
      for (const r of race) if ('refused' in r) log(`  ${r.racer} refused before inclusion: ${r.refused}`)
      log(`  approved (sponsor paid, from balances): ${approved.length} ${approved.length <= 1 ? '<= 1: PASS' : '> 1: FAIL'}`)
      results.push({ case: 'C', id: 'C', label: 'concurrent requests for one slot', from: RACE.join('+'), mode: 'race', expectation: 'at most one approved', prediction: { verdict: 'n/a', blocking: [], willPay: null }, outcome: approved.length <= 1 ? 'pass' : 'fail', error: toJson(race) })
    }
  }
}

// ---------- report ----------
mkdirSync('evidence', { recursive: true })
const stamp = Date.now()
const file = `evidence/verify-${SEND ? 'sent' : 'dryrun'}-${stamp}.json`
writeFileSync(file, toJson({ mode: SEND ? 'evidence' : 'dry-run', sponsor: SPONSOR, referenceApp: APP, pool: POOL || null, accounts: Object.fromEntries(Object.entries(accounts).map(([n, a]) => [n, a.address])), snapshots, results }))
const md = [
  `# Boundary verification (${SEND ? 'evidence mode' : 'dry run'})`, '',
  `Sponsor \`${SPONSOR}\` · reference app \`${APP}\`${POOL ? ` · micro-pool \`${POOL}\`` : ''}`, '',
  '| Case | Step | From | Expected | Predicted | Outcome | Paid by | Tx |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...results.map((r) => `| ${r.case} | ${r.label} | ${r.from} | ${r.expectation} | ${r.prediction.verdict}${r.prediction.blocking.length ? ` (${r.prediction.blocking.join(', ')})` : ''} | ${r.outcome ?? 'not sent'}${r.status ? ` / ${r.status}` : ''} | ${r.attribution?.class ?? ''} | ${r.hash ? `[${r.hash.slice(0, 10)}…](${r.explorer})` : ''} |`),
].join('\n')
writeFileSync(file.replace('.json', '.md'), md + '\n')
log(`\nSaved ${file} and ${file.replace('.json', '.md')}`)
}
