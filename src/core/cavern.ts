import { makeRng, range, int } from './rng'

export type ZoneType = 'heat' | 'pressure'

export interface CavernZone {
  id: number
  type: ZoneType
  x: number // 0..1 normalized
  y: number
  radius: number // 0..1 normalized
  intensity: number // 0..1
}

export interface Cavern {
  seed: string | number
  depth: number
  width: number
  height: number
  zones: CavernZone[]
  hazardLevel: number // 0..1 overall escalation for this depth
}

export interface CavernSummary {
  depth: number
  zoneCount: number
  heatZones: number
  pressureZones: number
  maxIntensity: number
  avgIntensity: number
  hazardLevel: number
}

// Escalating hazards: deeper caverns get more zones, stronger intensity,
// and larger zones. Fully deterministic from (seed, depth).
export function generateCavern(seed: string | number, depth: number): Cavern {
  const rng = makeRng(`${seed}:depth:${depth}`)
  const width = 100
  const height = 100
  const zoneCount = Math.min(3 + depth, 14)
  const hazardLevel = Math.min(1, 0.15 + depth * 0.09)
  const zones: CavernZone[] = []
  for (let i = 0; i < zoneCount; i++) {
    const type: ZoneType = rng() < 0.5 ? 'heat' : 'pressure'
    const intensity = Math.min(1, 0.25 + depth * 0.07 + rng() * 0.35)
    zones.push({
      id: i,
      type,
      x: range(rng, 0.1, 0.9),
      y: range(rng, 0.1, 0.9),
      radius: Math.min(0.3, range(rng, 0.08, 0.16) + depth * 0.008),
      intensity,
    })
  }
  // Guarantee at least one zone of each type so both hazards are always present
  if (!zones.some(z => z.type === 'heat')) zones[0].type = 'heat'
  if (!zones.some(z => z.type === 'pressure')) zones[zones.length - 1].type = 'pressure'
  return { seed, depth, width, height, zones, hazardLevel }
}

export function zoneAt(cavern: Cavern, x: number, y: number): CavernZone[] {
  return cavern.zones.filter(z => {
    const dx = x - z.x, dy = y - z.y
    return Math.sqrt(dx * dx + dy * dy) <= z.radius
  })
}

export function hazardAt(cavern: Cavern, x: number, y: number): { heat: number; pressure: number } {
  let heat = 0, pressure = 0
  for (const z of zoneAt(cavern, x, y)) {
    if (z.type === 'heat') heat = Math.max(heat, z.intensity)
    else pressure = Math.max(pressure, z.intensity)
  }
  return { heat, pressure }
}

export function isSafeZone(cavern: Cavern, x: number, y: number): boolean {
  const h = hazardAt(cavern, x, y)
  return h.heat <= 0 && h.pressure <= 0
}

export function cavernSummary(cavern: Cavern): CavernSummary {
  const heatZones = cavern.zones.filter(z => z.type === 'heat').length
  const pressureZones = cavern.zones.length - heatZones
  const intensities = cavern.zones.map(z => z.intensity)
  const maxIntensity = intensities.length ? Math.max(...intensities) : 0
  const avgIntensity = intensities.length ? intensities.reduce((a, b) => a + b, 0) / intensities.length : 0
  return {
    depth: cavern.depth,
    zoneCount: cavern.zones.length,
    heatZones,
    pressureZones,
    maxIntensity,
    avgIntensity,
    hazardLevel: cavern.hazardLevel,
  }
}

// Nearest zone to a point (for UI hints), or null if none within maxDist
export function nearestZone(cavern: Cavern, x: number, y: number, maxDist = Infinity): { zone: CavernZone; distance: number } | null {
  let best: { zone: CavernZone; distance: number } | null = null
  for (const z of cavern.zones) {
    const dx = z.x - x, dy = z.y - y
    const d = Math.sqrt(dx * dx + dy * dy) - z.radius // distance to edge
    if (d < maxDist && (!best || d < best.distance)) best = { zone: z, distance: d }
  }
  return best
}

// Deterministic "safe spot": the point in the cavern farthest from all zones
export function safeSpot(cavern: Cavern): { x: number; y: number } {
  let best = { x: 0.5, y: 0.5 }
  let bestScore = -Infinity
  const steps = 20
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const x = i / steps, y = j / steps
      const h = hazardAt(cavern, x, y)
      const score = (h.heat <= 0 && h.pressure <= 0 ? 1 : 0) - (h.heat + h.pressure)
      if (score > bestScore) { bestScore = score; best = { x, y } }
    }
  }
  return best
}

export function intAt(rng: () => number, min: number, max: number): number {
  return int(rng, min, max)
}
