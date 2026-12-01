import { describe, it, expect } from 'vitest'
import { createGame, tick, pulse, autoEchoTick, moveSentry, serialize, deserialize, setAutoEcho, applyOfflineProgress, buyUpgrade, upgradeCost, pulseRadius } from './engine'
import { generateCavern, hazardAt } from './cavern'
import { makeRng, hashSeed } from './rng'

describe('rng', () => {
  it('is deterministic', () => {
    const a = makeRng('seed'), b = makeRng('seed')
    for (let i = 0; i < 10; i++) expect(a()).toBe(b())
  })
  it('differs across seeds', () => {
    expect(hashSeed('a')).not.toBe(hashSeed('b'))
  })
})

describe('cavern', () => {
  it('generates deterministic zones', () => {
    const c1 = generateCavern('s', 1), c2 = generateCavern('s', 1)
    expect(c1.zones).toEqual(c2.zones)
    expect(c1.zones.length).toBeGreaterThan(0)
  })
  it('hazardAt returns heat/pressure', () => {
    const c = generateCavern('s', 1)
    const z = c.zones[0]
    const h = hazardAt(c, z.x, z.y)
    expect(h.heat + h.pressure).toBeGreaterThan(0)
  })
})

describe('engine', () => {
  it('creates a game', () => {
    const s = createGame('test')
    expect(s.sentry.hp).toBe(100)
    expect(s.cavern.zones.length).toBeGreaterThan(0)
  })
  it('tick drains energy-regen and applies damage', () => {
    const s = createGame('test')
    const hp0 = s.sentry.hp
    tick(s, 1)
    expect(s.time).toBe(1)
    expect(s.sentry.energy).toBeGreaterThan(0)
    expect(s.sentry.hp).toBeLessThanOrEqual(hp0)
  })
  it('pulse costs energy and returns readings', () => {
    const s = createGame('test')
    const e0 = s.sentry.energy
    const r = pulse(s)
    expect(s.sentry.energy).toBe(e0 - 12)
    expect(r.revealed).toBeGreaterThan(0)
  })
  it('pulse fails when energy low', () => {
    const s = createGame('test')
    s.sentry.energy = 0
    const r = pulse(s)
    expect(r.revealed).toBe(0)
  })
  it('auto-echo fires when enabled', () => {
    const s = createGame('test')
    s.autoEcho = true
    const fired = autoEchoTick(s)
    expect(fired).toBe(true)
  })
  it('moveSentry clamps', () => {
    const s = createGame('test')
    moveSentry(s, 2, -1)
    expect(s.sentryPos).toEqual({ x: 1, y: 0 })
  })
  it('serialize/deserialize roundtrip', () => {
    const s = createGame('test')
    tick(s, 1)
    const s2 = deserialize(serialize(s))
    expect(s2.time).toBe(s.time)
    expect(s2.cavern.zones).toEqual(s.cavern.zones)
  })
  it('death triggers respawn and depth increment', () => {
    const s = createGame('test')
    s.sentry.hp = 0.01
    // force hazard damage by placing sentry in a zone
    const z = s.cavern.zones[0]
    s.sentryPos = { x: z.x, y: z.y }
    tick(s, 10)
    expect(s.deaths).toBeGreaterThanOrEqual(1)
    expect(s.depth).toBeGreaterThan(1)
  })
})

describe('pulse mechanic', () => {
  it('reveals zones within radius and tracks revealedZones', () => {
    const s = createGame('test')
    const r = pulse(s)
    expect(r.zones.length).toBeGreaterThan(0)
    expect(r.revealed).toBeGreaterThan(0)
    expect(s.revealedZones.length).toBe(r.revealed)
    s.time += 2
    const r2 = pulse(s)
    expect(r2.revealed).toBe(0) // already revealed
    expect(r2.zones.length).toBeGreaterThan(0)
  })
  it('pulse radius scales with pulsePower', () => {
    const s = createGame('test')
    const r1 = pulse(s)
    s.time += 2
    s.sentry.pulsePower = 5
    const r2 = pulse(s)
    expect(r2.radius).toBeGreaterThan(r1.radius)
  })
  it('revealedZones resets on death/respawn', () => {
    const s = createGame('test')
    pulse(s)
    expect(s.revealedZones.length).toBeGreaterThan(0)
    s.sentry.hp = 0.01
    const z = s.cavern.zones[0]
    s.sentryPos = { x: z.x, y: z.y }
    tick(s, 10)
    expect(s.revealedZones).toEqual([])
  })
})

describe('survival loop', () => {
  it('tracks lastDamage and source', () => {
    const s = createGame('test')
    const z = s.cavern.zones[0]
    s.sentryPos = { x: z.x, y: z.y }
    tick(s, 0.5)
    expect(s.lastDamage).toBeGreaterThan(0)
    expect(['heat', 'pressure']).toContain(s.lastDamageSource)
    expect(s.totalDamage).toBeGreaterThan(0)
  })
  it('invulnerability after respawn prevents damage', () => {
    const s = createGame('test')
    s.sentry.hp = 0.01
    const z = s.cavern.zones[0]
    s.sentryPos = { x: z.x, y: z.y }
    tick(s, 10) // death + respawn
    expect(s.respawns).toBe(1)
    const hp = s.sentry.hp
    tick(s, 0.5)
    expect(s.sentry.hp).toBe(hp) // invulnerable
  })
  it('safe zones regen HP', () => {
    const s = createGame('test')
    // find a spot with no zones
    let x = 0.5, y = 0.5
    outer: for (let i = 0; i < 100; i++) {
      for (let j = 0; j < 100; j++) {
        const px = i / 100, py = j / 100
        const h = hazardAt(s.cavern, px, py)
        if (h.heat === 0 && h.pressure === 0) { x = px; y = py; break outer }
      }
    }
    s.sentryPos = { x, y }
    s.sentry.hp = 50
    tick(s, 1)
    expect(s.sentry.hp).toBeGreaterThan(50)
  })
  it('armor reduces damage', () => {
    const s = createGame('test')
    const z = s.cavern.zones[0]
    s.sentryPos = { x: z.x, y: z.y }
    const s2 = createGame('test')
    s2.sentryPos = { x: z.x, y: z.y }
    s2.sentry.armor = 10
    tick(s, 1); tick(s2, 1)
    expect(s2.sentry.hp).toBeGreaterThan(s.sentry.hp)
  })
  it('deserialize backfills survival fields', () => {
    const s = createGame('test')
    const j = JSON.parse(serialize(s))
    delete j.invulnerableUntil; delete j.totalDamage; delete j.respawns
    const s2 = deserialize(JSON.stringify(j))
    expect(s2.invulnerableUntil).toBe(0)
    expect(s2.totalDamage).toBe(0)
    expect(s2.respawns).toBe(s2.deaths)
  })
})

describe('idle progression', () => {
  it('offline progress grants coins and loot', () => {
    const s = createGame('test')
    const before = s.echoCoins
    const r = applyOfflineProgress(s, 120)
    expect(r.coins).toBeGreaterThan(0)
    expect(r.loot).toBeGreaterThan(0)
    expect(s.echoCoins).toBe(before + r.coins)
    expect(s.time).toBe(120)
  })
  it('offline progress zero for zero elapsed', () => {
    const s = createGame('test')
    expect(applyOfflineProgress(s, 0)).toEqual({ seconds: 0, coins: 0, loot: 0 })
  })
  it('setAutoEcho toggles', () => {
    const s = createGame('test')
    setAutoEcho(s, true)
    expect(s.autoEcho).toBe(true)
    setAutoEcho(s, false)
    expect(s.autoEcho).toBe(false)
  })
  it('pulse grants coins', () => {
    const s = createGame('test')
    const c0 = s.echoCoins
    pulse(s)
    expect(s.echoCoins).toBeGreaterThan(c0)
  })
})

describe('upgrades', () => {
  it('buys echo frequency and increases frequency', () => {
    const s = createGame('t')
    s.echoCoins = 100
    expect(buyUpgrade(s, 'echoFrequency')).toBe(true)
    expect(s.sentry.echoFrequency).toBeCloseTo(1.25)
    expect(s.upgrades.echoFrequency).toBe(1)
    expect(s.echoCoins).toBe(75)
  })
  it('escalates cost and respects max level', () => {
    const s = createGame('t')
    s.echoCoins = 10000000
    const c1 = upgradeCost(s, 'armor')
    buyUpgrade(s, 'armor')
    const c2 = upgradeCost(s, 'armor')
    expect(c2).toBeGreaterThan(c1)
    for (let i = 0; i < 20; i++) buyUpgrade(s, 'armor')
    expect(upgradeCost(s, 'armor')).toBe(Infinity)
    expect(buyUpgrade(s, 'armor')).toBe(false)
  })
  it('rejects purchase when insufficient coins', () => {
    const s = createGame('t')
    s.echoCoins = 1
    expect(buyUpgrade(s, 'pulsePower')).toBe(false)
    expect(s.upgrades.pulsePower).toBe(0)
  })
  it('pulsePower increases pulse radius', () => {
    const s = createGame('t')
    s.echoCoins = 100
    const r1 = pulseRadius(s)
    buyUpgrade(s, 'pulsePower')
    expect(pulseRadius(s)).toBeGreaterThan(r1)
  })
  it('serialize/deserialize preserves upgrades', () => {
    const s = createGame('t')
    s.echoCoins = 100
    buyUpgrade(s, 'armor')
    const d = deserialize(serialize(s))
    expect(d.upgrades.armor).toBe(1)
    expect(d.sentry.armor).toBe(1)
  })
})

describe('cavern generation (step 7)', () => {
  it('escalates zones and intensity with depth', () => {
    const c1 = generateCavern('s', 1), c5 = generateCavern('s', 5)
    expect(c5.zones.length).toBeGreaterThan(c1.zones.length)
    expect(c5.hazardLevel).toBeGreaterThan(c1.hazardLevel)
    const avg = (c: typeof c1) => c.zones.reduce((a, z) => a + z.intensity, 0) / c.zones.length
    expect(avg(c5)).toBeGreaterThan(avg(c1))
  })
  it('guarantees both heat and pressure zones', () => {
    for (let d = 1; d <= 10; d++) {
      const c = generateCavern('seed', d)
      expect(c.zones.some(z => z.type === 'heat')).toBe(true)
      expect(c.zones.some(z => z.type === 'pressure')).toBe(true)
    }
  })
  it('summary and nearestZone and safeSpot work', async () => {
    const { cavernSummary, nearestZone, safeSpot, isSafeZone } = await import('./cavern')
    const c = generateCavern('s', 3)
    const s = cavernSummary(c)
    expect(s.zoneCount).toBe(c.zones.length)
    expect(s.heatZones + s.pressureZones).toBe(c.zones.length)
    const nz = nearestZone(c, 0.5, 0.5)
    expect(nz).not.toBeNull()
    const spot = safeSpot(c)
    expect(isSafeZone(c, spot.x, spot.y)).toBe(true)
  })
})

describe('save/load', () => {
  it('export/import round-trips state', async () => {
    const { exportSave, importSave } = await import('./save')
    const s = createGame('save-test')
    tick(s, 5); pulse(s); buyUpgrade(s, 'armor')
    const json = exportSave(s, 1234)
    const { state, savedAt } = importSave(json)
    expect(savedAt).toBe(1234)
    expect(state.seed).toBe('save-test')
    expect(state.time).toBe(s.time)
    expect(state.echoCoins).toBe(s.echoCoins)
    expect(state.upgrades.armor).toBe(s.upgrades.armor)
  })
  it('imports legacy bare GameState', async () => {
    const { importSave } = await import('./save')
    const s = createGame('legacy')
    const { state, savedAt } = importSave(JSON.stringify(s))
    expect(savedAt).toBeNull()
    expect(state.seed).toBe('legacy')
  })
  it('rejects invalid saves', async () => {
    const { importSave } = await import('./save')
    expect(() => importSave('not json')).toThrow()
    expect(() => importSave('{}')).toThrow()
  })
  it('storage round-trip via StorageLike', async () => {
    const { saveToStorage, loadFromStorage, clearStorage } = await import('./save')
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } }
    const s = createGame('storage-test')
    saveToStorage(storage, s, 'k', 999)
    const loaded = loadFromStorage(storage, 'k')
    expect(loaded?.state.seed).toBe('storage-test')
    expect(loaded?.savedAt).toBe(999)
    clearStorage(storage, 'k')
    expect(loadFromStorage(storage, 'k')).toBeNull()
  })
  it('loadFromStorage returns null on corrupt data', async () => {
    const { loadFromStorage } = await import('./save')
    const storage = { getItem: () => '{"version":99}', setItem: () => {}, removeItem: () => {} }
    expect(loadFromStorage(storage, 'k')).toBeNull()
  })
})

describe('offline progress (step 11)', () => {
  it('caps elapsed at MAX_OFFLINE_SECONDS', () => {
    const s = createGame('test')
    const r = applyOfflineProgress(s, 100 * 3600)
    expect(r.seconds).toBe(8 * 3600)
  })
  it('simulates survival during offline period', () => {
    const s = createGame('test')
    // place sentry in a hazard zone by forcing pos into a zone
    const r = applyOfflineProgress(s, 60)
    expect(s.time).toBeGreaterThanOrEqual(60)
    expect(r.coins).toBeGreaterThan(0)
  })
  it('advances time via tick simulation', () => {
    const s = createGame('test')
    const t0 = s.time
    applyOfflineProgress(s, 30)
    expect(s.time).toBe(t0 + 30)
  })
})

describe('manual pulse cooldown', () => {
  it('blocks pulses within echoFrequency cooldown', () => {
    const s = createGame('test')
    const r1 = pulse(s)
    expect(r1.reason).toBe('ok')
    const r2 = pulse(s)
    expect(r2.reason).toBe('cooldown')
    expect(r2.cost).toBe(0)
    expect(s.pulsesFired).toBe(1)
    s.time += 1 / s.sentry.echoFrequency + 0.01
    const r3 = pulse(s)
    expect(r3.reason).toBe('ok')
  })
})

describe('deserialize validation', () => {
  it('falls back for malformed sentry stats', () => {
    const s = createGame('test')
    const j = JSON.parse(serialize(s))
    j.sentry = { hp: NaN, maxHp: -5, energy: 99999, maxEnergy: 100, armor: -2, echoFrequency: 0, pulsePower: 'x' }
    const d = deserialize(JSON.stringify(j))
    expect(d.sentry.maxHp).toBe(1)
    expect(d.sentry.energy).toBeLessThanOrEqual(d.sentry.maxEnergy)
    expect(d.sentry.armor).toBe(0)
    expect(d.sentry.echoFrequency).toBeGreaterThanOrEqual(0.1)
    expect(d.sentry.pulsePower).toBe(1)
  })
  it('clamps sentryPos and filters bad zones', () => {
    const s = createGame('test')
    const j = JSON.parse(serialize(s))
    j.sentryPos = { x: 5, y: -1 }
    j.cavern.zones = [{ id: 0, type: 'heat', x: 2, y: 0.5, radius: 0.2, intensity: 3 }, { id: 1, type: 'bogus', x: 0.5, y: 0.5, radius: 0.1, intensity: 0.5 }, null]
    const d = deserialize(JSON.stringify(j))
    expect(d.sentryPos).toEqual({ x: 1, y: 0 })
    expect(d.cavern.zones).toHaveLength(2)
    expect(d.cavern.zones[0].x).toBe(1)
    expect(d.cavern.zones[0].intensity).toBe(1)
    expect(d.cavern.zones[1].type).toBe('heat')
  })
  it('rejects missing cavern', () => {
    const s = createGame('test')
    const j = JSON.parse(serialize(s))
    delete j.cavern
    expect(() => deserialize(JSON.stringify(j))).toThrow()
  })
  it('rejects non-object input', () => {
    expect(() => deserialize('42')).toThrow()
  })
  it('backfills scalars and upgrades', () => {
    const s = createGame('test')
    const j = JSON.parse(serialize(s))
    j.time = -5; j.echoCoins = 'x'; j.loot = 2.7; j.upgrades = { armor: 'x' }
    const d = deserialize(JSON.stringify(j))
    expect(d.time).toBe(0)
    expect(d.echoCoins).toBe(0)
    expect(d.loot).toBe(2)
    expect(d.upgrades.armor).toBe(0)
    expect(d.upgrades.echoFrequency).toBe(0)
  })
})
