import { makeRng, range } from './rng'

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
}

export function generateCavern(seed: string | number, depth: number): Cavern {
  const rng = makeRng(`${seed}:depth:${depth}`)
  const width = 100
  const height = 100
  const zoneCount = Math.min(3 + depth, 12)
  const zones: CavernZone[] = []
  for (let i = 0; i < zoneCount; i++) {
    const type: ZoneType = rng() < 0.5 ? 'heat' : 'pressure'
    zones.push({
      id: i,
      type,
      x: range(rng, 0.12, 0.88),
      y: range(rng, 0.12, 0.88),
      radius: range(rng, 0.08, 0.2),
      intensity: Math.min(1, range(rng, 0.3, 0.55) + depth * 0.06),
    })
  }
  return { seed, depth, width, height, zones }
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
