import { useEffect, useRef } from 'react'

/**
 * Hero light beam drawn on canvas.
 * - Light: a crisp-edged wedge from a narrow source just off the left edge, with brighter inner rays near the
 *   source and a soft glow where it enters. Geometry is authored in a 1400x780 space and cover-scaled.
 * - Flow: particles stream out of the source along the beam, fade in, drift toward the headline and fade out
 *   before they reach the far side, then respawn at the source.
 * - Sky: sparse, crisp background stars that drift very slowly.
 * Reduced motion draws one still frame.
 */
const VIEW_W = 1400
const VIEW_H = 780
const APEX: [number, number] = [-120, 390]
const OUTER: [number, number][] = [[-120, 366], [1500, 111], [1500, 660], [-120, 412]]
const RAYS: { points: [number, number][]; alpha: number; blur: number }[] = [
  { points: [[-120, 376], [1500, 209], [1500, 571], [-120, 404]], alpha: 0.65, blur: 7 },
  { points: [[-120, 384], [1500, 291], [1500, 489], [-120, 396]], alpha: 0.5, blur: 4 },
]

type Star = { x: number; y: number; r: number; a: number; vx: number; vy: number; phase: number; tw: number }
type Mote = { x: number; y: number; vx: number; vy: number; r: number; a: number; travelled: number; life: number }

function seeded(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

export function BeamCanvas() {
  const beamRef = useRef<HTMLCanvasElement>(null)
  const starRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const beam = beamRef.current
    const sky = starRef.current
    if (!beam || !sky) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rand = seeded(42)
    let frame = 0
    let stars: Star[] = []
    let motes: Mote[] = []
    let map: (p: [number, number]) => readonly [number, number] = (p) => p
    let scale = 1
    let dpr = 1

    // Spawn a mote at the source, heading out at an angle inside the beam's spread.
    const spawn = (mote?: Mote, progress = 0): Mote => {
      const [ax, ay] = map(APEX)
      const [, topY] = map(OUTER[1])
      const [rightX, bottomY] = map(OUTER[2])
      const spread = Math.atan2((bottomY - topY) / 2, rightX - ax) * 0.82
      const angle = (rand() * 2 - 1) * spread
      const speed = (38 + rand() * 70) * dpr
      const life = (0.38 + rand() * 0.4) * (rightX - ax)
      const m = mote ?? ({} as Mote)
      m.vx = Math.cos(angle) * speed
      m.vy = Math.sin(angle) * speed
      m.travelled = progress * life
      m.x = ax + Math.cos(angle) * m.travelled + (rand() * 30 - 15) * scale
      m.y = ay + Math.sin(angle) * m.travelled
      m.r = (0.55 + rand() * 0.65) * dpr
      m.a = 0.5 + rand() * 0.45
      m.life = life
      return m
    }

    const drawLight = (cssW: number, cssH: number) => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      for (const c of [beam, sky]) {
        c.width = Math.round(cssW * dpr)
        c.height = Math.round(cssH * dpr)
      }
      const w = beam.width
      const h = beam.height
      const ctx = beam.getContext('2d')!
      scale = Math.max(w / VIEW_W, h / VIEW_H)
      const offsetX = (w - VIEW_W * scale) / 2 - (cssW >= 768 ? w * 0.1 : 0)
      const offsetY = (h - VIEW_H * scale) / 2
      map = ([x, y]) => [offsetX + x * scale, offsetY + y * scale] as const

      const [x0] = map([-120, 0])
      const [x1] = map([1500, 0])
      const trace = (points: [number, number][]) => {
        ctx.beginPath()
        points.forEach((point, i) => {
          const [x, y] = map(point)
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.closePath()
      }
      ctx.clearRect(0, 0, w, h)

      // Body of the light: crisp edge, fading across the stage.
      ctx.filter = `blur(${1.6 * scale}px)`
      const body = ctx.createLinearGradient(x0, 0, x1, 0)
      body.addColorStop(0, 'rgba(255,255,255,0)')
      body.addColorStop(0.04, 'rgba(255,255,255,0.29)')
      body.addColorStop(0.2, 'rgba(255,255,255,0.25)')
      body.addColorStop(0.5, 'rgba(255,255,255,0.15)')
      body.addColorStop(0.72, 'rgba(255,255,255,0.07)')
      body.addColorStop(0.9, 'rgba(255,255,255,0.02)')
      body.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = body
      trace(OUTER)
      ctx.fill()

      // Brighter inner rays near the source that dissolve into the body.
      for (const ray of RAYS) {
        ctx.filter = `blur(${ray.blur * scale}px)`
        const core = ctx.createLinearGradient(x0, 0, x1, 0)
        core.addColorStop(0, 'rgba(255,255,255,0)')
        core.addColorStop(0.05, `rgba(255,255,255,${0.34 * ray.alpha})`)
        core.addColorStop(0.2, `rgba(255,255,255,${0.16 * ray.alpha})`)
        core.addColorStop(0.42, 'rgba(255,255,255,0.015)')
        core.addColorStop(0.52, 'rgba(255,255,255,0)')
        ctx.fillStyle = core
        trace(ray.points)
        ctx.fill()
      }

      // Soft glow where the light enters the frame.
      ctx.filter = 'none'
      const [sx, sy] = map([0, 390])
      const glowX = Math.max(sx, 0)
      const glow = ctx.createRadialGradient(glowX, sy, 0, glowX, sy, 280 * scale)
      glow.addColorStop(0, 'rgba(255,255,255,0.2)')
      glow.addColorStop(0.45, 'rgba(255,255,255,0.06)')
      glow.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = glow
      trace(OUTER)
      ctx.fill()

      // Faint film grain on the light only.
      const image = ctx.getImageData(0, 0, w, h)
      const data = image.data
      const grain = seeded(1337)
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] !== 0) data[i] = Math.min(255, data[i] * (0.9 + grain() * 0.2))
      }
      ctx.putImageData(image, 0, 0)

      // Sky: sparse stars across the whole hero, drifting slowly.
      const starRand = seeded(7)
      stars = Array.from({ length: Math.round((cssW * cssH) / 7000) }, () => {
        const big = starRand() > 0.9
        const angle = (starRand() - 0.5) * 0.9
        const speed = (2 + starRand() * 5) * dpr
        return {
          x: starRand() * w, y: starRand() * h,
          r: (big ? 0.95 + starRand() * 0.35 : 0.5 + starRand() * 0.35) * dpr,
          a: big ? 0.85 : 0.3 + starRand() * 0.35,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          phase: starRand() * Math.PI * 2, tw: 0.5 + starRand() * 1.2,
        }
      })
      // Flow: start motes at random points along their paths so the beam is alive on first paint.
      const moteCount = Math.round(Math.min(170, Math.max(70, cssW / 9)))
      motes = Array.from({ length: moteCount }, () => spawn(undefined, rand()))
    }

    const paint = (t: number, dt: number) => {
      const ctx = sky.getContext('2d')!
      const w = sky.width
      const h = sky.height
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = '#fff'

      for (const star of stars) {
        star.x += star.vx * dt
        star.y += star.vy * dt
        if (star.x > w + 4) star.x = -4
        if (star.x < -4) star.x = w + 4
        if (star.y > h + 4) star.y = -4
        if (star.y < -4) star.y = h + 4
        ctx.globalAlpha = star.a * (0.7 + 0.3 * Math.sin(star.phase + (t / 1000) * star.tw))
        ctx.beginPath()
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2)
        ctx.fill()
      }

      for (const mote of motes) {
        mote.x += mote.vx * dt
        mote.y += mote.vy * dt
        mote.travelled += Math.hypot(mote.vx, mote.vy) * dt
        const p = mote.travelled / mote.life
        if (p >= 1) {
          spawn(mote)
          continue
        }
        // Fade in leaving the source, hold, then fade out well before the far side.
        const fade = p < 0.12 ? p / 0.12 : p > 0.6 ? Math.max(0, (1 - p) / 0.4) : 1
        ctx.globalAlpha = mote.a * fade
        ctx.beginPath()
        ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const draw = () => {
      const { width, height } = beam.getBoundingClientRect()
      drawLight(width, height)
      paint(0, 0)
    }

    let last = 0
    const loop = (t: number) => {
      if (t - last > 33) {
        paint(t, last ? Math.min((t - last) / 1000, 0.1) : 0)
        last = t
      }
      frame = requestAnimationFrame(loop)
    }

    draw()
    if (!reduced) frame = requestAnimationFrame(loop)
    const observer = new ResizeObserver(draw)
    observer.observe(beam)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={beamRef} className="beam-fade absolute inset-0 h-full w-full" />
      <canvas ref={starRef} className="absolute inset-0 h-full w-full" />
    </div>
  )
}
