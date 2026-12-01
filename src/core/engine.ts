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
}

export function pulseRadius(state: GameState): number {
  return 0.22 + state.sentry.pulsePower * 0.06
}

export function pulse(state: GameState): PulseResult {
  const cost = 12
  if (state.sentry.energy < cost) return { heat: 0, pressure: 0, revealed: 0, zones: [], radius: 0, cost: 0 }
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
  return { heat, pressure, revealed: newly, zones, radius, cost }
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
  if (!s || typeof s !== 'object' || !s.sentry || !s.cavern) throw new Error('Invalid save')
  if (!Array.isArray(s.revealedZones)) s.revealedZones = []
  if (typeof s.invulnerableUntil !== 'number') s.invulnerableUntil = 0
  if (typeof s.lastDamage !== 'number') s.lastDamage = 0
  if (s.lastDamageSource !== 'heat' && s.lastDamageSource !== 'pressure' && s.lastDamageSource !== 'none') s.lastDamageSource = 'none'
  if (typeof s.totalDamage !== 'number') s.totalDamage = 0
  if (typeof s.respawns !== 'number') s.respawns = s.deaths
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

export function applyOfflineProgress(state: GameState, elapsed: number): OfflineSummary {
  if (elapsed <= 0) return { seconds: 0, coins: 0, loot: 0 }
  const coins = Math.floor(elapsed * offlineCoinRate(state))
  const loot = Math.floor(elapsed / 60)
  state.echoCoins += coins
  state.loot += loot
  state.time += elapsed
  return { seconds: elapsed, coins, loot }
}
