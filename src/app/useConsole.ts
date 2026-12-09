// The console's state machine. Every write goes through core/send.ts (preflight, sign 0x53, broadcast, attribute),
// one at a time per wallet. When the sponsor would refuse, nothing is sent: the fallback asks the user to wait,
// pay this one themselves, or cancel. Autopilot only ever picks writes from core/closeout.ts's planner.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseAbi, type Hash } from 'viem'
import { CONTRACTS, createAtlanticClient } from '../../core/chain.ts'
import { activation, balances, calls, loadCloseout, lockedAmount, planNext, type Activation, type Balances, type CloseoutJob } from '../../core/closeout.ts'
import { sellerPayment, signPaymentAuthorization } from '../../core/jobs.ts'
import { estimateSelfPayCost, QUOTA_CODES, sendSelfPaid, sendSponsored, type SendStage, type SponsoredCall } from '../../core/send.ts'
import { walletUsage, type WalletUsage } from '../../core/limits.ts'
import { sponsorName } from '../../core/sponsors.ts'
import type { Wallet } from './wallets.ts'

const client = createAtlanticClient()
const periodAbi = parseAbi(['function currentPeriod() view returns (uint256)', 'function periodSeconds() view returns (uint256)'])

/** A deliberately oversized gas limit that drains the daily allowance in a few writes, for demonstrating item 4. */
export const DEMO_GAS_LIMIT = 1_500_000n

export type Outcome = 'sponsored' | 'self-paid' | 'not-sent' | 'reverted' | 'cancelled' | 'error' | 'info'
export interface Entry { id: number; at: number; label: string; outcome: Outcome; hash?: Hash; detail?: string; jobId?: string }
export interface Busy { label: string; stage: SendStage; jobId?: string }
/** allowance: the sponsor's own quota would refuse. limit: Silo's per-wallet daily write limit is reached. */
export interface Fallback { label: string; call: SponsoredCall; jobId?: string; reasons: string[]; cost?: bigint; kind: 'allowance' | 'limit' }
export interface Snapshot { activation: Activation | null; balances: Balances | null; jobs: CloseoutJob[]; agentId: bigint; now: number; resetAt: number | null; usage: WalletUsage | null }

const empty: Snapshot = { activation: null, balances: null, jobs: [], agentId: 0n, now: 0, resetAt: null, usage: null }

export function useConsole(wallet: Wallet | null) {
  const [snapshot, setSnapshot] = useState<Snapshot>(empty)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy | null>(null)
  const [activity, setActivity] = useState<Entry[]>([])
  const [fallback, setFallback] = useState<Fallback | null>(null)
  const [autopilot, setAutopilot] = useState(false)
  const [demoGas, setDemoGas] = useState(false)
  const [paidWei, setPaidWei] = useState(0n)
  const walletRef = useRef(wallet)
  walletRef.current = wallet
  const inFlight = useRef(false)
  const skip = useRef(new Set<string>())
  const nextId = useRef(1)

  const log = useCallback((entry: Omit<Entry, 'id' | 'at'>) => {
    setActivity((list) => [{ ...entry, id: nextId.current++, at: Date.now() }, ...list].slice(0, 80))
  }, [])

  const refresh = useCallback(async () => {
    if (!wallet) return
    const address = wallet.address
    const requested = wallet
    try {
      const [act, bal, closeout, period, seconds, usage] = await Promise.all([
        activation(client, address),
        balances(client, address),
        loadCloseout(client, address),
        client.readContract({ address: CONTRACTS.faucetSponsor, abi: periodAbi, functionName: 'currentPeriod' }).catch(() => null),
        client.readContract({ address: CONTRACTS.faucetSponsor, abi: periodAbi, functionName: 'periodSeconds' }).catch(() => null),
        walletUsage(client, address).catch(() => null),
      ])
      // A refresh for a wallet the user has since switched away from must not land on the new one.
      if (walletRef.current !== requested) return
      setSnapshot({
        activation: act, balances: bal, jobs: closeout.jobs, agentId: closeout.agentId, now: closeout.now,
        resetAt: period !== null && seconds ? Number((period + 1n) * seconds) : null,
        usage,
      })
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message.split('\n')[0] : String(e))
    } finally {
      setLoading(false)
    }
  }, [wallet])

  // Reset per wallet, then poll. Reads are batched into Multicall3, so one refresh is a handful of RPC requests.
  useEffect(() => {
    setSnapshot(empty)
    setActivity([])
    setFallback(null)
    setAutopilot(false)
    setPaidWei(0n)
    skip.current.clear()
    if (!wallet) return
    setLoading(true)
    void refresh()
    const timer = setInterval(() => void refresh(), 6000)
    return () => clearInterval(timer)
  }, [wallet, refresh])

  // Tick the chain clock between polls so countdowns move every second.
  useEffect(() => {
    const timer = setInterval(() => setSnapshot((s) => (s.now ? { ...s, now: s.now + 1 } : s)), 1000)
    return () => clearInterval(timer)
  }, [])

  /** One sponsored write. Returns true if it was sent and succeeded. */
  const runSponsored = useCallback(async (label: string, call: SponsoredCall, jobId?: string): Promise<boolean> => {
    if (!wallet?.account || inFlight.current) return false
    const account = wallet.account
    inFlight.current = true
    try {
      setBusy({ label, stage: 'preflight', jobId })
      const result = await sendSponsored(client, account, call, {
        gasLimit: demoGas ? DEMO_GAS_LIMIT : undefined,
        onStage: (stage) => setBusy({ label, stage, jobId }),
      })
      if (!result.sent) {
        const blocking = result.report.checks.filter((check) => check.severity === 'BLOCK')
        const reasons = blocking.map((check) => check.message)
        if (blocking.some((check) => QUOTA_CODES.has(check.code))) {
          setAutopilot(false)
          const kind = blocking.some((check) => check.code === 'WALLET_LIMIT') ? 'limit' : 'allowance'
          setFallback({ label, call, jobId, reasons, kind })
          log({ label, outcome: 'not-sent', jobId, detail: kind === 'limit' ? "Silo's daily write limit for this wallet is reached. Nothing was broadcast." : 'Sponsor would refuse: allowance exhausted. Nothing was broadcast.' })
        } else {
          if (jobId) skip.current.add(jobId)
          log({ label, outcome: 'not-sent', jobId, detail: reasons[0] ?? 'Blocked by preflight' })
        }
        return false
      }
      const sponsorPaid = result.attribution.class === 'SPONSORED_SUCCESS' || result.attribution.class === 'SPONSORED_APP_REVERT'
      if (!sponsorPaid && result.attribution.senderPaidGasWei) setPaidWei((sum) => sum + result.attribution.senderPaidGasWei!)
      const signedGas = demoGas ? DEMO_GAS_LIMIT : result.report.recommendedGasLimit
      log({
        label, jobId, hash: result.hash,
        outcome: result.status === 'success' && sponsorPaid ? 'sponsored' : 'reverted',
        detail: `${sponsorPaid ? (sponsorName(result.report.sponsor) === 'TargetedSponsor' ? 'Pharos TargetedSponsor paid' : 'FaucetSponsor paid') : result.attribution.class} · ${signedGas?.toLocaleString() ?? ''} gas limit${demoGas ? ' (demo)' : ''}`,
      })
      return result.status === 'success'
    } catch (e) {
      log({ label, jobId, outcome: 'error', detail: e instanceof Error ? e.message.split('\n')[0] : String(e) })
      return false
    } finally {
      // Refresh before releasing: Autopilot plans its next write from the post-receipt state, never a stale list.
      await refresh()
      inFlight.current = false
      setBusy(null)
    }
  }, [wallet, demoGas, log, refresh])

  const reclaim = useCallback((job: CloseoutJob) => runSponsored(`Reclaim job #${job.id}`, calls.reclaim(job), String(job.id)), [runSponsored])
  const rate = useCallback((job: CloseoutJob, score: number) =>
    runSponsored(`Rate job #${job.id} · ${score}/100`, calls.rate(job, snapshot.agentId, score), String(job.id)), [runSponsored, snapshot.agentId])
  const deliver = useCallback((job: CloseoutJob) => runSponsored(`Seller delivers job #${job.id} (simulated)`, calls.deliver(job), String(job.id)), [runSponsored])

  /** Fixture: escrow three paid jobs with short holds, so the close-out can be shown end to end. */
  const openDemoJobs = useCallback(async () => {
    if (!wallet?.account) return
    const account = wallet.account
    const address = wallet.address
    if ((snapshot.balances?.usd ?? 0n) < 10_000_000n) {
      const ok = await runSponsored('Mint 50 test dollars', calls.mint(address, 50_000_000n))
      if (!ok) return
    }
    const now = Number((await client.getBlock()).timestamp)
    const plan = [
      { amount: 4_000_000n, hold: 60, text: 'Translate product catalog' },
      { amount: 2_500_000n, hold: 75, text: 'Label 900 images' },
      { amount: 3_000_000n, hold: 900, text: 'Summarize 40 SEC filings' },
    ]
    for (const [i, job] of plan.entries()) {
      const info = sellerPayment(address, job.amount, now, job.hold, BigInt(now) * 100n + BigInt(i))
      const signature = await signPaymentAuthorization(client, account, info)
      const ok = await runSponsored(`Escrow "${job.text}"`, calls.openJob(info, signature, job.text))
      if (!ok) return
    }
  }, [wallet, snapshot.balances, runSponsored])

  // Autopilot: whenever idle, take the planner's next write. Stops itself on the quota fallback.
  useEffect(() => {
    if (!autopilot || busy || fallback || !wallet?.account) return
    const plan = planNext(snapshot.jobs, skip.current)
    if (!plan) return
    const timer = setTimeout(() => {
      if (plan.action === 'reclaim') void reclaim(plan.job)
      else void rate(plan.job, 90)
    }, 900)
    return () => clearTimeout(timer)
  }, [autopilot, busy, fallback, wallet, snapshot.jobs, reclaim, rate])

  const fallbackActions = {
    wait: () => {
      if (!fallback) return
      log({ label: fallback.label, outcome: 'info', jobId: fallback.jobId, detail: 'Waiting for the sponsor allowance to reset. Nothing was sent.' })
      setFallback(null)
    },
    cancel: () => {
      if (!fallback) return
      if (fallback.jobId) skip.current.add(fallback.jobId)
      log({ label: fallback.label, outcome: 'cancelled', jobId: fallback.jobId, detail: 'Cancelled by the user. Nothing was sent.' })
      setFallback(null)
    },
    quote: async () => {
      if (!fallback || !wallet) return
      try {
        const cost = await estimateSelfPayCost(client, wallet.address, fallback.call)
        setFallback({ ...fallback, cost })
      } catch (e) {
        setFallback({ ...fallback, reasons: [...fallback.reasons, `Self-pay is not possible: ${e instanceof Error ? e.message.split('\n')[0] : e}`] })
      }
    },
    selfPay: async () => {
      if (!fallback || !wallet?.account || inFlight.current) return
      const account = wallet.account
      const current = fallback
      setFallback(null)
      inFlight.current = true
      try {
        setBusy({ label: current.label, stage: 'preflight', jobId: current.jobId })
        const result = await sendSelfPaid(client, account, current.call, { onStage: (stage) => setBusy({ label: current.label, stage, jobId: current.jobId }) })
        if (result.attribution.feeWei) setPaidWei((sum) => sum + result.attribution.feeWei!)
        log({ label: current.label, jobId: current.jobId, hash: result.hash, outcome: result.status === 'success' ? 'self-paid' : 'reverted', detail: `You paid with consent · ${result.attribution.feeWei?.toLocaleString() ?? '?'} wei` })
      } catch (e) {
        log({ label: current.label, jobId: current.jobId, outcome: 'error', detail: e instanceof Error ? e.message.split('\n')[0] : String(e) })
      } finally {
        await refresh()
        inFlight.current = false
        setBusy(null)
      }
    },
  }

  const stats = useMemo(() => {
    const jobs = snapshot.jobs
    const recovered = activity.filter((e) => e.outcome !== 'not-sent' && e.label.startsWith('Reclaim') && (e.outcome === 'sponsored' || e.outcome === 'self-paid')).length
    return {
      locked: lockedAmount(jobs),
      open: jobs.filter((job) => job.state === 'expired' || job.state === 'delivered').length,
      held: jobs.filter((job) => job.state === 'held'),
      recovered,
      reclaimedTotal: jobs.filter((job) => job.state === 'reclaimed').reduce((sum, job) => sum + job.amount, 0n),
      ratedCount: jobs.filter((job) => job.state === 'rated').length,
      needsAction: jobs.filter((job) => job.state === 'expired' || job.state === 'delivered'),
      closed: jobs.filter((job) => job.state === 'reclaimed' || job.state === 'rated'),
      gasSpent: paidWei,
      next: planNext(jobs, skip.current),
    }
  }, [snapshot, activity, paidWei])

  return {
    snapshot, loading, error, busy, activity, fallback, autopilot, demoGas, stats, readOnly: !wallet?.account,
    setAutopilot, setDemoGas, refresh, reclaim, rate, deliver, openDemoJobs, fallbackActions, log,
  }
}

export type ConsoleState = ReturnType<typeof useConsole>
