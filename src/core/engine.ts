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
  const dmg = (heat * 6 + pressure * 5) * dt * (1 - Math.min(0.8, state.sentry.armor * 0.05))
  state.sentry.hp -= dmg
  if (state.sentry.hp <= 0) {
    state.sentry.hp = 0
    state.deaths += 1
    // respawn: reset hp, advance depth, regenerate cavern
    state.depth += 1
    state.cavern = generateCavern(state.seed, state.depth)
    state.sentry.hp = state.sentry.maxHp
    state.sentryPos = { x: 0.5, y: 0.5 }
    state.sentry.energy = state.sentry.maxEnergy
  }
}

export function pulse(state: GameState): { heat: number; pressure: number; revealed: number } {
  const cost = 12
  if (state.sentry.energy < cost) return { heat: 0, pressure: 0, revealed: 0 }
  state.sentry.energy -= cost
  state.pulsesFired += 1
  state.lastPulseAt = state.time
  const { heat, pressure } = hazardsAtSentry(state)
  const revealed = state.cavern.zones.length
  // small coin trickle per pulse
  state.echoCoins += 1 * state.sentry.pulsePower
  return { heat, pressure, revealed }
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
  return s
}
