// Silo agent: headless Autopilot. Closes out a buyer's escrowed jobs on Pharos Atlantic with native 0x53 sponsored
// transactions: reclaims expired holds, then rates delivered work on ERC-8004. Same deterministic planner and send
// path as the app (core/closeout.ts, core/send.ts); no model decides what gets signed.
//
// Usage:
//   npm run agent                                    # one pass with WARMUP_PRIVATE_KEY from .env
//   npm run agent -- --watch                         # keep closing out as holds expire
//   npm run agent -- --sandbox --watch               # create demo jobs first, then close them out
//   npm run agent -- --env cohort_100.env --key PRIVATE_KEY_A
//   npm run agent -- --on-exhausted self-pay --max-self-pay 0.001
//   npm run agent -- --json                          # one JSON event per line
//
// Exit codes: 0 done, 2 error, 3 stopped because the sponsor allowance is exhausted (nothing was broadcast).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { formatEther, formatUnits, parseEther, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createAtlanticClient, txUrl } from '../core/chain.ts'
import { activation, balances, calls, loadCloseout, lockedAmount, planNext, type CloseoutJob } from '../core/closeout.ts'
import { sellerPayment, signPaymentAuthorization } from '../core/jobs.ts'
import { toJson } from '../core/json.ts'
import { sponsorName } from '../core/sponsors.ts'
import { estimateSelfPayCost, QUOTA_CODES, sendSelfPaid, sendSponsored, type SponsoredCall } from '../core/send.ts'

// ---------- options ----------
const argv = process.argv.slice(2)
const flag = (name: string) => argv.includes(`--${name}`)
const option = (name: string, fallback: string) => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? fallback : argv[i + 1]
}
const ENV_FILE = option('env', '.env')
const KEY_NAME = option('key', 'WARMUP_PRIVATE_KEY')
const WATCH = flag('watch')
const SANDBOX = flag('sandbox')
const JSON_OUT = flag('json')
const INTERVAL = Number(option('interval', '15')) * 1000
const ON_EXHAUSTED = option('on-exhausted', 'stop') as 'stop' | 'wait' | 'self-pay'
const MAX_SELF_PAY = parseEther(option('max-self-pay', '0'))
const SCORE = Math.max(0, Math.min(100, Number(option('score', '90'))))

if (flag('help')) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'))
  process.exit(0)
}
if (!['stop', 'wait', 'self-pay'].includes(ON_EXHAUSTED)) throw new Error('--on-exhausted must be stop, wait or self-pay')

// ---------- key (read locally, never printed) ----------
if (!existsSync(ENV_FILE)) throw new Error(`${ENV_FILE} not found`)
const keyLine = readFileSync(ENV_FILE, 'utf8').split(/\r?\n/).map((l) => l.trim().match(/^([A-Za-z0-9_]+)\s*=\s*["']?(0x[0-9a-fA-F]{64})/)).find((m) => m?.[1] === KEY_NAME)
if (!keyLine) throw new Error(`${KEY_NAME} not found in ${ENV_FILE}`)
const account = privateKeyToAccount(keyLine[2] as Hex)
const client = createAtlanticClient()

// ---------- output ----------
const events: Record<string, unknown>[] = []
function emit(type: string, message: string, data: Record<string, unknown> = {}) {
  const event = { at: new Date().toISOString(), type, message, ...data }
  events.push(event)
  if (JSON_OUT) console.log(toJson(event).replace(/\n\s*/g, ' '))
  else console.log(`${event.at.slice(11, 19)}  ${type.padEnd(10)} ${message}`)
}
function saveReport(outcome: string) {
  mkdirSync('evidence', { recursive: true })
  const file = `evidence/agent-${Date.now()}.json`
  writeFileSync(file, toJson({ agent: 'silo', network: 'pharos-atlantic', chainId: 688689, wallet: account.address, outcome, events }))
  emit('report', `session saved to ${file}`)
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// ---------- one write, with the fallback policy ----------
async function write(label: string, call: SponsoredCall): Promise<'ok' | 'skipped' | 'exhausted'> {
  for (;;) {
    const result = await sendSponsored(client, account, call)
    if (result.sent) {
      const sponsorPaid = result.attribution.class === 'SPONSORED_SUCCESS'
      emit(sponsorPaid ? 'sponsored' : 'charged', `${label}: ${result.attribution.summary}`, { hash: result.hash, explorer: txUrl(result.hash), gasLimit: result.report.recommendedGasLimit, sponsor: sponsorName(result.report.sponsor) })
      return result.status === 'success' ? 'ok' : 'skipped'
    }
    const blocking = result.report.checks.filter((check) => check.severity === 'BLOCK')
    if (!blocking.some((check) => QUOTA_CODES.has(check.code))) {
      emit('not-sent', `${label}: ${blocking.map((check) => check.code).join(', ')} (predicted to fail, nothing broadcast)`)
      return 'skipped'
    }
    // Sponsorship would be refused. A refused sponsorship can still be included and charge the sender, so stop here.
    const limitHit = blocking.some((check) => check.code === 'WALLET_LIMIT')
    emit('exhausted', `${label}: ${limitHit ? "Silo's daily write limit for this wallet reached" : 'sponsor allowance exhausted'}, nothing broadcast`, { locked: formatUnits(lockedAmount((await loadCloseout(client, account.address)).jobs), 6) })
    if (ON_EXHAUSTED === 'stop') return 'exhausted'
    if (ON_EXHAUSTED === 'self-pay') {
      const cost = await estimateSelfPayCost(client, account.address, call)
      if (cost > MAX_SELF_PAY) {
        emit('exhausted', `self-pay would cost ${formatEther(cost)} PHRS, above --max-self-pay ${formatEther(MAX_SELF_PAY)}`)
        return 'exhausted'
      }
      const paid = await sendSelfPaid(client, account, call)
      emit('self-paid', `${label}: paid ${formatEther(paid.attribution.feeWei ?? 0n)} PHRS from the agent's own balance`, { hash: paid.hash, explorer: txUrl(paid.hash) })
      return paid.status === 'success' ? 'ok' : 'skipped'
    }
    emit('waiting', `waiting for the allowance to reset; re-checking in 60s`)
    await sleep(60_000)
  }
}

// ---------- sandbox: create stuck money to close out ----------
async function sandbox() {
  const { usd } = await balances(client, account.address)
  if (usd < 10_000_000n && (await write('mint 50 test dollars', calls.mint(account.address, 50_000_000n))) !== 'ok') return
  const now = Number((await client.getBlock()).timestamp)
  const jobs = [
    { amount: 4_000_000n, hold: 60, text: 'Translate product catalog' },
    { amount: 2_500_000n, hold: 75, text: 'Label 900 images' },
    { amount: 3_000_000n, hold: 900, text: 'Summarize 40 SEC filings' },
  ]
  for (const [i, job] of jobs.entries()) {
    const info = sellerPayment(account.address, job.amount, now, job.hold, BigInt(now) * 100n + BigInt(i))
    const signature = await signPaymentAuthorization(client, account, info)
    if ((await write(`escrow "${job.text}"`, calls.openJob(info, signature, job.text))) !== 'ok') return
  }
  const { jobs: open } = await loadCloseout(client, account.address)
  const longest = open.find((job) => job.state === 'held' && job.description === 'Summarize 40 SEC filings')
  if (longest) await write(`seller delivers job #${longest.id} (simulated)`, calls.deliver(longest))
}

// ---------- main loop ----------
const act = await activation(client, account.address)
const start = await balances(client, account.address)
emit('start', `agent ${account.address} · activated=${act.exists} · ${formatEther(start.allowance)} of 0.01 PHRS sponsor allowance left today`)
if (!act.exists) {
  emit('error', 'this address is not activated on Pharos: send it any amount of PHRS once, then run again')
  saveReport('not-activated')
  process.exitCode = 2
}
if (act.exists && SANDBOX) await sandbox()

const skip = new Set<string>()
let outcome = act.exists ? 'done' : 'not-activated'
try {
  for (; act.exists;) {
    const { jobs } = await loadCloseout(client, account.address)
    const plan = planNext(jobs, skip)
    if (plan) {
      const job: CloseoutJob = plan.job
      const label = plan.action === 'reclaim' ? `reclaim job #${job.id} (${formatUnits(job.capturable, 6)} tUSD)` : `rate job #${job.id} ${SCORE}/100`
      const result = await write(label, plan.action === 'reclaim' ? calls.reclaim(job) : calls.rate(job, (await loadCloseout(client, account.address)).agentId, SCORE))
      if (result === 'skipped') skip.add(String(job.id))
      if (result === 'exhausted') { outcome = 'exhausted'; break }
      continue
    }
    const held = jobs.filter((job) => job.state === 'held')
    if (!WATCH || held.length === 0) {
      emit('idle', held.length ? `${held.length} hold(s) not yet expired; run with --watch to wait for them` : 'nothing left to close out')
      break
    }
    const next = Math.min(...held.map((job) => job.secondsLeft))
    emit('waiting', `${held.length} hold(s) still within the seller's window; next expires in ${next}s`)
    await sleep(Math.min(INTERVAL, Math.max(3, next + 3) * 1000))
  }
} catch (error) {
  outcome = 'error'
  emit('error', error instanceof Error ? error.message.split('\n')[0] : String(error))
}
const end = await balances(client, account.address)
emit('summary', `agent PHRS ${formatEther(start.phrs)} -> ${formatEther(end.phrs)} · tUSD ${formatUnits(start.usd, 6)} -> ${formatUnits(end.usd, 6)} · allowance left ${formatEther(end.allowance)}`)
if (act.exists) saveReport(outcome)
// Exit code without process.exit(): avoids a libuv assertion on Windows while HTTP sockets close.
process.exitCode = outcome === 'exhausted' ? 3 : outcome === 'done' ? 0 : 2
