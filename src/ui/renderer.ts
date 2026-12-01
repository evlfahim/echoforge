import type { GameState } from '../core/engine'
import { pulseRadius } from '../core/engine'

export interface PulseRing {
  x: number
  y: number
  t: number // 0..1 progress
  radius: number
}

export interface WaveformPoint {
  t: number
  amp: number
}

export class CavernRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private rings: PulseRing[] = []
  private waveform: WaveformPoint[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D not supported')
    this.ctx = ctx
  }

  addPulse(x: number, y: number, radius: number) {
    this.rings.push({ x, y, t: 0, radius })
    this.waveform.push({ t: 0, amp: 1 })
    if (this.waveform.length > 120) this.waveform.shift()
  }

  resize() {
    const dpr = window.devicePixelRatio || 1
    const rect = this.canvas.getBoundingClientRect()
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr))
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr))
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  render(state: GameState, dt: number) {
    const rect = this.canvas.getBoundingClientRect()
    const w = rect.width, h = rect.height
    const ctx = this.ctx
    ctx.clearRect(0, 0, w, h)

    // background
    const bg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) * 0.7)
    bg.addColorStop(0, '#141b2e')
    bg.addColorStop(1, '#070a12')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // grid
    ctx.strokeStyle = 'rgba(120,140,190,0.06)'
    ctx.lineWidth = 1
    const grid = 10
    for (let i = 1; i < grid; i++) {
      ctx.beginPath(); ctx.moveTo((w / grid) * i, 0); ctx.lineTo((w / grid) * i, h); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, (h / grid) * i); ctx.lineTo(w, (h / grid) * i); ctx.stroke()
    }

    const toX = (nx: number) => nx * w
    const toY = (ny: number) => ny * h

    // zones
    for (const z of state.cavern.zones) {
      const revealed = state.revealedZones.includes(z.id)
      const cx = toX(z.x), cy = toY(z.y), r = z.radius * Math.min(w, h)
      if (revealed) {
        const isHeat = z.type === 'heat'
        const color = isHeat ? '255,110,60' : '90,170,255'
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
        grad.addColorStop(0, `rgba(${color},${0.35 + z.intensity * 0.35})`)
        grad.addColorStop(1, `rgba(${color},0.05)`)
        ctx.fillStyle = grad
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
        ctx.strokeStyle = `rgba(${color},0.8)`
        ctx.lineWidth = 1.5
        ctx.setLineDash([])
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
        // intensity label
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = '10px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(`${isHeat ? 'HEAT' : 'PRES'} ${(z.intensity * 100).toFixed(0)}%`, cx, cy)
      } else {
        // unrevealed: faint dotted hint
        ctx.strokeStyle = 'rgba(160,180,230,0.18)'
        ctx.lineWidth = 1
        ctx.setLineDash([3, 5])
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
        ctx.setLineDash([])
      }
    }

    // pulse rings
    for (const ring of this.rings) {
      ring.t += dt * 1.4
      const rr = ring.radius * Math.min(w, h) * ring.t
      const alpha = Math.max(0, 1 - ring.t)
      ctx.strokeStyle = `rgba(140,230,255,${alpha})`
      ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.arc(toX(ring.x), toY(ring.y), rr, 0, Math.PI * 2); ctx.stroke()
      ctx.strokeStyle = `rgba(140,230,255,${alpha * 0.4})`
      ctx.lineWidth = 6
      ctx.beginPath(); ctx.arc(toX(ring.x), toY(ring.y), rr * 0.85, 0, Math.PI * 2); ctx.stroke()
    }
    this.rings = this.rings.filter(r => r.t < 1)

    // sentry
    const sx = toX(state.sentryPos.x), sy = toY(state.sentryPos.y)
    const invuln = state.time < state.invulnerableUntil
    const pulse = 1 + Math.sin(state.time * 4) * 0.15
    ctx.fillStyle = invuln ? 'rgba(120,255,170,0.9)' : '#ffd166'
    ctx.shadowColor = invuln ? '#78ffaa' : '#ffd166'
    ctx.shadowBlur = 12
    ctx.beginPath(); ctx.arc(sx, sy, 7 * pulse, 0, Math.PI * 2); ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'
    ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(sx, sy, 11 * pulse, 0, Math.PI * 2); ctx.stroke()

    // waveform strip at bottom
    const waveH = 34
    const waveY = h - waveH
    ctx.fillStyle = 'rgba(10,14,24,0.75)'
    ctx.fillRect(0, waveY, w, waveH)
    ctx.strokeStyle = 'rgba(140,230,255,0.25)'
    ctx.beginPath(); ctx.moveTo(0, waveY); ctx.lineTo(w, waveY); ctx.stroke()
    ctx.strokeStyle = '#8ce6ff'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    const n = this.waveform.length
    for (let i = 0; i < n; i++) {
      const p = this.waveform[i]
      p.t += dt
      const x = (i / Math.max(1, n - 1)) * w
      const decay = Math.max(0, 1 - p.t * 0.6)
      const y = waveY + waveH / 2 + Math.sin(p.t * 18 + i) * 10 * p.amp * decay
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    }
    ctx.stroke()
    this.waveform = this.waveform.filter(p => p.t < 1.6)

    // pulse radius hint (faint)
    const pr = pulseRadius(state) * Math.min(w, h)
    ctx.strokeStyle = 'rgba(140,230,255,0.12)'
    ctx.setLineDash([4, 6])
    ctx.beginPath(); ctx.arc(sx, sy, pr, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])
  }
}
