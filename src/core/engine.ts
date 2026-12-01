import { generateCavern, hazardAt, type Cavern } from './cavern'

export interface SentryStats {
  hp: number
  maxHp: number
  energy: number
  maxEnergy: number
  armor: number
  echoFrequency: number // pulses per second-ish (cooldown)
  pulsePower: number
}

export interface GameState {
  seed: string | number
  depth: number
  time: number // seconds elapsed
  sentry: SentryStats
  sentryPos: { x: number; y: number }
  cavern: Cavern
  echoCoins: number
  loot: number
  pulsesFired: number
  deaths: number
  autoEcho: boolean
  lastPulseAt: number
  revealedZones: number[] // zone ids revealed by pulses
  invulnerableUntil: number // time until which sentry is invulnerable after respawn
  lastDamage: number // damage dealt in the most recent tick
  lastDamageSource: 'heat' | 'pressure' | 'none'
  totalDamage: number
  respawns: number
  upgrades: Record<UpgradeId, number>
}

export function createGame(seed: string | number): GameState {
  const cavern = generateCavern(seed, 1)
  return {
    seed,
    depth: 1,
    time: 0,
    sentry: {
      hp: 100, maxHp: 100,
      energy: 100, maxEnergy: 100,
      armor: 0,
      echoFrequency: 1,
      pulsePower: 1,
    },
    sentryPos: { x: 0.5, y: 0.5 },
    cavern,
    echoCoins: 0,
    loot: 0,
    pulsesFired: 0,
    deaths: 0,
    autoEcho: false,
    lastPulseAt: -999,
    revealedZones: [],
    invulnerableUntil: 0,
    lastDamage: 0,
    lastDamageSource: 'none',
    totalDamage: 0,
    respawns: 0,
    upgrades: { echoFrequency: 0, pulsePower: 0, armor: 0 },
  }
}

export function hazardsAtSentry(state: GameState) {
  return hazardAt(state.cavern, state.sentryPos.x, state.sentryPos.y)
}

export function tick(state: GameState, dt: number): void {
  state.time += dt
  // energy regen
  state.sentry.energy = Math.min(state.sentry.maxEnergy, state.sentry.energy + 6 * dt)
  // hazard damage
  const { heat, pressure } = hazardsAtSentry(state)
  const invulnerable = state.time < state.invulnerableUntil
  const armorReduction = Math.min(0.8, state.sentry.armor * 0.05)
  const heatDmg = heat * 6 * dt
  const pressureDmg = pressure * 5 * dt
  let dmg = (heatDmg + pressureDmg) * (1 - armorReduction)
  if (invulnerable) dmg = 0
  state.sentry.hp -= dmg
  state.lastDamage = dmg
  state.lastDamageSource = dmg <= 0 ? 'none' : (heatDmg >= pressureDmg ? 'heat' : 'pressure')
  state.totalDamage += dmg
  // slow regen in safe zones
  if (heat <= 0 && pressure <= 0) {
    state.sentry.hp = Math.min(state.sentry.maxHp, state.sentry.hp + 2 * dt)
  }
  if (state.sentry.hp <= 0) {
    state.sentry.hp = 0
    state.deaths += 1
    state.respawns += 1
    // respawn: reset hp, advance depth, regenerate cavern
    state.depth += 1
    state.cavern = generateCavern(state.seed, state.depth)
    state.sentry.hp = state.sentry.maxHp
    state.sentryPos = { x: 0.5, y: 0.5 }
    state.sentry.energy = state.sentry.maxEnergy
    state.revealedZones = []
    state.invulnerableUntil = state.time + 2
    state.lastDamage = 0
    state.lastDamageSource = 'none'
  }
}

export interface PulseReading {
  id: number
  type: 'heat' | 'pressure'
  intensity: number
  distance: number
}

export interface PulseResult {
  heat: number
  pressure: number
  revealed: number // zones newly revealed by this pulse
  zones: PulseReading[] // readings for zones within pulse radius
  radius: number
  cost: number
  reason: 'ok' | 'cooldown' | 'energy'
}

export function pulseRadius(state: GameState): number {
  return 0.22 + state.sentry.pulsePower * 0.06
}

export function pulse(state: GameState): PulseResult {
  const cooldown = 1 / state.sentry.echoFrequency
  if (state.time - state.lastPulseAt < cooldown) {
    return { heat: 0, pressure: 0, revealed: 0, zones: [], radius: 0, cost: 0, reason: 'cooldown' }
  }
  const cost = 12
  if (state.sentry.energy < cost) return { heat: 0, pressure: 0, revealed: 0, zones: [], radius: 0, cost: 0, reason: 'energy' }
  state.sentry.energy -= cost
  state.pulsesFired += 1
  state.lastPulseAt = state.time
  const radius = pulseRadius(state)
  const { heat, pressure } = hazardsAtSentry(state)
  const zones: PulseReading[] = []
  let newly = 0
  for (const z of state.cavern.zones) {
    const dx = z.x - state.sentryPos.x, dy = z.y - state.sentryPos.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d <= radius + z.radius) {
      zones.push({ id: z.id, type: z.type, intensity: z.intensity, distance: d })
      if (!state.revealedZones.includes(z.id)) {
        state.revealedZones.push(z.id)
        newly += 1
      }
    }
  }
  // small coin trickle per pulse
  state.echoCoins += 1 * state.sentry.pulsePower
  // loot drop every 12th pulse (deterministic)
  if (state.pulsesFired % 12 === 0) state.loot += 1
  return { heat, pressure, revealed: newly, zones, radius, cost, reason: 'ok' }
}

export function autoEchoTick(state: GameState): boolean {
  if (!state.autoEcho) return false
  const cooldown = 1 / state.sentry.echoFrequency
  if (state.time - state.lastPulseAt >= cooldown && state.sentry.energy >= 12) {
    pulse(state)
    return true
  }
  return false
}

export function moveSentry(state: GameState, x: number, y: number): void {
  state.sentryPos.x = Math.max(0, Math.min(1, x))
  state.sentryPos.y = Math.max(0, Math.min(1, y))
}

export function serialize(state: GameState): string {
  return JSON.stringify(state)
}

export function deserialize(json: string): GameState {
  const s = JSON.parse(json) as GameState
  if (!s || typeof s !== 'object') throw new Error('Invalid save')
  const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  const pos = (v: unknown, fallback: number): number => {
    const n = num(v, fallback)
    return Math.max(0, Math.min(1, n))
  }
  // sentry stats
  const def = createGame(1).sentry
  const rawSentry = (s.sentry && typeof s.sentry === 'object') ? (s.sentry as Partial<SentryStats>) : {}
  s.sentry = {
    hp: num(rawSentry.hp, def.hp),
    maxHp: Math.max(1, num(rawSentry.maxHp, def.maxHp)),
    energy: num(rawSentry.energy, def.energy),
    maxEnergy: Math.max(1, num(rawSentry.maxEnergy, def.maxEnergy)),
    armor: Math.max(0, num(rawSentry.armor, 0)),
    echoFrequency: Math.max(0.1, num(rawSentry.echoFrequency, 1)),
    pulsePower: Math.max(0, num(rawSentry.pulsePower, 1)),
  }
  s.sentry.hp = Math.min(s.sentry.hp, s.sentry.maxHp)
  s.sentry.energy = Math.min(s.sentry.energy, s.sentry.maxEnergy)
  // sentry pos
  const rawPos = (s.sentryPos && typeof s.sentryPos === 'object') ? (s.sentryPos as { x?: unknown; y?: unknown }) : { x: 0.5, y: 0.5 }
  s.sentryPos = { x: pos(rawPos.x, 0.5), y: pos(rawPos.y, 0.5) }
  // cavern
  const rawCavern = (s.cavern && typeof s.cavern === 'object') ? (s.cavern as Partial<Cavern>) : null
  if (!rawCavern) throw new Error('Invalid save: missing cavern')
  const depth = Math.max(1, Math.floor(num(s.depth, 1)))
  s.depth = depth
  const rawZones = Array.isArray(rawCavern.zones) ? rawCavern.zones : []
  const zones = rawZones
    .filter(z => z && typeof z === 'object')
    .map((z: any, i: number) => ({
      id: num(z.id, i),
      type: z.type === 'heat' || z.type === 'pressure' ? z.type : 'heat' as const,
      x: pos(z.x, 0.5),
      y: pos(z.y, 0.5),
      radius: Math.max(0.01, Math.min(0.5, num(z.radius, 0.1))),
      intensity: Math.max(0, Math.min(1, num(z.intensity, 0.5))),
    }))
  s.cavern = {
    seed: rawCavern.seed ?? s.seed ?? 1,
    depth: Math.max(1, Math.floor(num(rawCavern.depth, depth))),
    width: num(rawCavern.width, 100),
    height: num(rawCavern.height, 100),
    zones,
    hazardLevel: Math.max(0, Math.min(1, num(rawCavern.hazardLevel, Math.min(1, 0.15 + depth * 0.09)))),
  }
  // scalars
  s.seed = s.seed ?? 1
  s.time = Math.max(0, num(s.time, 0))
  s.echoCoins = Math.max(0, num(s.echoCoins, 0))
  s.loot = Math.max(0, Math.floor(num(s.loot, 0)))
  s.pulsesFired = Math.max(0, Math.floor(num(s.pulsesFired, 0)))
  s.deaths = Math.max(0, Math.floor(num(s.deaths, 0)))
  s.autoEcho = s.autoEcho === true
  s.lastPulseAt = num(s.lastPulseAt, -999)
  s.revealedZones = Array.isArray(s.revealedZones) ? s.revealedZones.filter(id => typeof id === 'number' && Number.isFinite(id)) : []
  s.invulnerableUntil = Math.max(0, num(s.invulnerableUntil, 0))
  s.lastDamage = Math.max(0, num(s.lastDamage, 0))
  s.lastDamageSource = s.lastDamageSource === 'heat' || s.lastDamageSource === 'pressure' ? s.lastDamageSource : 'none'
  s.totalDamage = Math.max(0, num(s.totalDamage, 0))
  s.respawns = Math.max(0, Math.floor(num(s.respawns, s.deaths)))
  // upgrades
  const rawUp = (s.upgrades && typeof s.upgrades === 'object') ? (s.upgrades as Partial<Record<UpgradeId, unknown>>) : {}
  s.upgrades = {
    echoFrequency: Math.max(0, Math.floor(num(rawUp.echoFrequency, 0))),
    pulsePower: Math.max(0, Math.floor(num(rawUp.pulsePower, 0))),
    armor: Math.max(0, Math.floor(num(rawUp.armor, 0))),
  }
  return s
}

export function setAutoEcho(state: GameState, on: boolean): void {
  state.autoEcho = on
}

export interface OfflineSummary {
  seconds: number
  coins: number
  loot: number
}

export function offlineCoinRate(state: GameState): number {
  // coins per second while away, scales with depth
  return 0.5 * (1 + (state.depth - 1) * 0.25)
}

export const MAX_OFFLINE_SECONDS = 8 * 3600 // cap offline simulation at 8 hours

export function applyOfflineProgress(state: GameState, elapsed: number): OfflineSummary {
  if (elapsed <= 0) return { seconds: 0, coins: 0, loot: 0 }
  const capped = Math.min(elapsed, MAX_OFFLINE_SECONDS)
  // Simulate survival (hazard damage, regen, deaths/respawns) in 1s steps
  const steps = Math.ceil(capped)
  const step = capped / steps
  for (let i = 0; i < steps; i++) tick(state, step)
  const coins = Math.floor(capped * offlineCoinRate(state))
  const loot = Math.floor(capped / 60)
  state.echoCoins += coins
  state.loot += loot
  return { seconds: capped, coins, loot }
}

export type UpgradeId = 'echoFrequency' | 'pulsePower' | 'armor'

export interface UpgradeDef {
  id: UpgradeId
  name: string
  description: string
  baseCost: number
  costGrowth: number
  maxLevel: number
  perLevel: number
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'echoFrequency', name: 'Echo Frequency', description: 'Pulse cooldown faster', baseCost: 25, costGrowth: 1.6, maxLevel: 20, perLevel: 0.25 },
  { id: 'pulsePower', name: 'Pulse Power', description: 'Bigger pulse radius & more coins', baseCost: 30, costGrowth: 1.6, maxLevel: 20, perLevel: 1 },
  { id: 'armor', name: 'Armor', description: 'Reduce hazard damage', baseCost: 40, costGrowth: 1.7, maxLevel: 20, perLevel: 1 },
]

export function upgradeCost(state: GameState, id: UpgradeId): number {
  const def = UPGRADES.find(u => u.id === id)!
  const level = state.upgrades?.[id] ?? 0
  if (level >= def.maxLevel) return Infinity
  return Math.floor(def.baseCost * Math.pow(def.costGrowth, level))
}

export function buyUpgrade(state: GameState, id: UpgradeId): boolean {
  const def = UPGRADES.find(u => u.id === id)
  if (!def) return false
  if (!state.upgrades) state.upgrades = { echoFrequency: 0, pulsePower: 0, armor: 0 }
  const level = state.upgrades[id]
  if (level >= def.maxLevel) return false
  const cost = upgradeCost(state, id)
  if (state.echoCoins < cost) return false
  state.echoCoins -= cost
  state.upgrades[id] = level + 1
  if (id === 'echoFrequency') state.sentry.echoFrequency = 1 + (level + 1) * def.perLevel
  else if (id === 'pulsePower') state.sentry.pulsePower = 1 + (level + 1) * def.perLevel
  else if (id === 'armor') state.sentry.armor = level + 1
  return true
}
