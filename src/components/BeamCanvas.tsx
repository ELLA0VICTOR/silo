import { useEffect, useRef, type RefObject } from 'react'

/**
 * The straight-sided beam opens from the left and fits the hero's visible text.
 * The light is redrawn on resize. Only the star and particle layer animates.
 */
type Star = { x: number; y: number; r: number; a: number; vx: number; vy: number; phase: number; tw: number }
type Mote = { x: number; y: number; vx: number; vy: number; r: number; a: number; travelled: number; life: number }

function seeded(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

export function BeamCanvas({ copyRef }: { copyRef: RefObject<HTMLDivElement | null> }) {
  const beamRef = useRef<HTMLCanvasElement>(null)
  const starRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const beam = beamRef.current
    const sky = starRef.current
    const copy = copyRef.current
    if (!beam || !sky || !copy) return
    const ctx = beam.getContext('2d', { willReadFrequently: true })
    const skyCtx = sky.getContext('2d')
    if (!ctx || !skyCtx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rand = seeded(42)
    let frame = 0
    let stars: Star[] = []
    let motes: Mote[] = []
    let sourceX = 0
    let sourceY = 0
    let targetX = 0
    let spread = 0
    let dpr = 1

    // Spawn a mote at the source, heading out at an angle inside the beam's spread.
    const spawn = (mote?: Mote, progress = 0): Mote => {
      const distance = targetX - sourceX
      const angle = (rand() * 2 - 1) * spread
      const speed = (4 + rand() * 6) * dpr
      const life = (0.48 + rand() * 0.4) * distance
      const m = mote ?? ({} as Mote)
      m.vx = Math.cos(angle) * speed
      m.vy = Math.sin(angle) * speed
      m.travelled = progress * life
      m.x = sourceX + Math.cos(angle) * m.travelled
      m.y = sourceY + Math.sin(angle) * m.travelled + (rand() * 14 - 7) * dpr
      m.r = (0.45 + rand() * 0.65) * dpr
      m.a = 0.42 + rand() * 0.4
      m.life = life
      return m
    }

    const drawLight = (bounds: DOMRect) => {
      const { width: cssW, height: cssH } = bounds
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      for (const c of [beam, sky]) {
        c.width = Math.round(cssW * dpr)
        c.height = Math.round(cssH * dpr)
      }
      const w = beam.width
      const h = beam.height
      const edgeSlope = 0.22
      let leftTop = Infinity
      let leftBottom = -Infinity
      let rightEdge = 0

      for (const block of copy.querySelectorAll('h1, p')) {
        // Ignore the temporary translation applied by the entrance animation.
        const transform = block.parentElement ? getComputedStyle(block.parentElement).transform : 'none'
        const rise = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
        const range = document.createRange()
        while (walker.nextNode()) {
          if (!walker.currentNode.textContent?.trim()) continue
          range.selectNodeContents(walker.currentNode)
          for (const rect of range.getClientRects()) {
            const x = rect.left - bounds.left
            leftTop = Math.min(leftTop, rect.top - bounds.top - rise + x * edgeSlope)
            leftBottom = Math.max(leftBottom, rect.bottom - bounds.top - rise - x * edgeSlope)
            rightEdge = Math.max(rightEdge, rect.right - bounds.left)
          }
        }
      }
      if (!Number.isFinite(leftTop) || !Number.isFinite(leftBottom)) return
      const entryHalf = Math.max((leftBottom - leftTop) / 2 + 7, Math.min(cssW * 0.055, 104)) * dpr
      const halfWidthAt = (x: number) => entryHalf + x * edgeSlope
      sourceX = -Math.min(w * 0.19, entryHalf * 0.8 / edgeSlope)
      sourceY = ((leftTop + leftBottom) / 2 + 2) * dpr
      // Keep a faint tail behind the last glyph when a narrow layout uses more of the width.
      targetX = Math.max(w * (cssW < 640 ? 1.18 : 0.88), (rightEdge + Math.min(140, cssW * 0.14)) * dpr)
      const startHalf = halfWidthAt(sourceX)
      const endHalf = halfWidthAt(targetX)
      spread = Math.atan2(endHalf, targetX - sourceX) * 0.82

      const fade = ctx.createLinearGradient(0, 0, targetX, 0)
      fade.addColorStop(0, 'rgba(255,255,255,0.27)')
      fade.addColorStop(0.14, 'rgba(255,255,255,0.26)')
      fade.addColorStop(0.35, 'rgba(255,255,255,0.19)')
      fade.addColorStop(0.57, 'rgba(255,255,255,0.095)')
      fade.addColorStop(0.75, 'rgba(255,255,255,0.045)')
      fade.addColorStop(0.9, 'rgba(255,255,255,0.016)')
      fade.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.beginPath()
      ctx.moveTo(sourceX, sourceY - startHalf)
      ctx.lineTo(targetX, sourceY - endHalf)
      ctx.lineTo(targetX, sourceY + endHalf)
      ctx.lineTo(sourceX, sourceY + startHalf)
      ctx.closePath()
      ctx.fillStyle = fade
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
        const angle = starRand() * Math.PI * 2
        const speed = (0.8 + starRand() * 2) * dpr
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
      const ctx = skyCtx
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
      const bounds = beam.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return
      drawLight(bounds)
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
    observer.observe(copy)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [copyRef])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={beamRef} className="beam-fade absolute inset-0 h-full w-full" />
      <canvas ref={starRef} className="absolute inset-0 h-full w-full" />
    </div>
  )
}
