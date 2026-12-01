import { deserialize, serialize, type GameState } from './engine'

export const SAVE_VERSION = 1
export const SAVE_KEY = 'echoforge.save.v1'

export interface SaveEnvelope {
  version: number
  savedAt: number // epoch ms
  state: GameState
}

// Minimal storage interface so the core stays DOM-free (localStorage, in-memory, etc.)
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function exportSave(state: GameState, now: number = Date.now()): string {
  const envelope: SaveEnvelope = { version: SAVE_VERSION, savedAt: now, state: JSON.parse(serialize(state)) }
  return JSON.stringify(envelope)
}

export function importSave(json: string): { state: GameState; savedAt: number | null } {
  const parsed = JSON.parse(json) as Partial<SaveEnvelope> | GameState
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid save')
  // Accept both the envelope format and a bare GameState (legacy)
  if ('state' in parsed && parsed.state) {
    const env = parsed as SaveEnvelope
    if (typeof env.version !== 'number' || !Number.isInteger(env.version) || env.version < 1 || env.version > SAVE_VERSION) throw new Error('Unsupported save version')
    const state = deserialize(JSON.stringify(env.state))
    return { state, savedAt: typeof env.savedAt === 'number' ? env.savedAt : null }
  }
  const state = deserialize(JSON.stringify(parsed))
  return { state, savedAt: null }
}

export function saveToStorage(storage: StorageLike, state: GameState, key: string = SAVE_KEY, now: number = Date.now()): void {
  storage.setItem(key, exportSave(state, now))
}

export function loadFromStorage(storage: StorageLike, key: string = SAVE_KEY): { state: GameState; savedAt: number | null } | null {
  const raw = storage.getItem(key)
  if (!raw) return null
  try {
    return importSave(raw)
  } catch {
    return null
  }
}

export function clearStorage(storage: StorageLike, key: string = SAVE_KEY): void {
  storage.removeItem(key)
}
