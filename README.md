# EchoForge

A browser idle/survival game where every echo you send into a dark cavern reveals hidden heat and pressure — sound is the mechanic, not a passive loot timer.

## Why EchoForge?

Most idle games are a single stat ticking up. EchoForge makes the world itself the feedback loop: your pulses reveal invisible thermal and pressure pockets as sonar rings, hazards damage the sentry, and idle progression keeps you earning while you're away.

| | EchoForge | Generic idle games (e.g. vue-idle-game, progress-knight) | Broader idle/dungeon games (e.g. IdleFantasy, Idle-Champions) |
|---|---|---|---|
| Core mechanic | Sound-as-visibility: pulses reveal heat/pressure zones | Single-stat progress bar | Skill/dungeon loops |
| Spatial/sensory twist | Sonar rings, waveform, cavern layout | None | Minimal |
| Survival tension | Heat/pressure drain HP; armor mitigates | None | Some |
| Active + idle | Both: pulse/move actively, earn offline | Mostly idle | Mostly idle |

## Features

- **Echo pulse mechanic** — emit a pulse that reveals heat/pressure zones as colored sonar rings; pulses cost energy and have a cooldown
- **Hidden heat & pressure fields** — invisible thermal/pressure pockets damage or heal the sentry
- **Sentry survival loop** — auto-defend, HP, death/respawn, armor mitigation
- **Idle progression** — offline earnings and loot (capped at 8h), collected on return
- **Gear/upgrades** — echo frequency, pulse power, armor; escalating costs
- **Procedural caverns** — seeded layouts with escalating hazards
- **Auto-echo mode** and offline progress with localStorage save/load plus JSON export/import
- **Sound-reactive UI** — pulses, pings, and warnings rendered as animated rings and waveforms (Web Audio, mute toggle)

## Install & run

```sh
npm install
npm run dev      # dev server (Vite)
npm run build    # production build (dist/)
npm run preview  # preview the production build
```

## Tests

```sh
npm test           # Vitest suite (core engine, cavern generation, save/load)
npm run test:watch # watch mode
```

## How it plays

- Click / drag to move the sentry; press **Space** or the pulse button to emit an echo pulse.
- Pulses cost energy and reveal heat/pressure zones as sonar rings; hazards drain HP, armor mitigates.
- Earn echo-coins and loot; buy upgrades (echo frequency, pulse power, armor) in the upgrade panel.
- Auto-echo mode and offline progress (capped at 8h) are built in; saves autosave to localStorage and can be exported/imported as JSON.

## Project layout

- `src/core/` — pure TypeScript engine, no DOM/audio imports:
  - `engine.ts` — game state, tick, pulse, upgrades, offline progress, save/serialize
  - `cavern.ts` — seeded procedural cavern generation and hazard queries
  - `rng.ts` — seeded RNG (mulberry32)
  - `save.ts` — versioned save envelope, export/import, DOM-free storage interface
- `src/ui/` — thin browser shell:
  - `renderer.ts` — canvas cavern view (sonar rings, waveform, sentry)
  - `audio.ts` — Web Audio driver (pulse tones, warnings, chimes, mute)
  - `app.ts` — HUD, controls, upgrade panel, autosave
- `src/main.ts` — entry point wiring UI to the engine

## Architecture: core as a plugin

The core (`src/core/`) is framework-agnostic: it imports nothing from the DOM or Web Audio, and all state lives in a plain `GameState` object. To turn it into a plugin:

1. Import the engine from your adapter (e.g. a Web Component, Node CLI, or another framework):
   ```ts
   import { createGame, tick, pulse, buyUpgrade, applyOfflineProgress } from './core/engine'
   import { exportSave, importSave, saveToStorage, loadFromStorage } from './core/save'
   ```
2. Wire a renderer to `GameState` (e.g. draw `state.cavern.zones`, `state.sentryPos`, `state.revealedZones`, `state.sentry`).
3. Wire an audio driver to pulse/hazard/loot events (`PulseResult`, `lastDamageSource`, loot counters).
4. Drive the loop yourself: call `tick(state, dt)` each frame, `pulse(state)` on input, `applyOfflineProgress(state, elapsed)` on load.
5. Persist with `exportSave`/`importSave` (or `saveToStorage`/`loadFromStorage` with any `StorageLike` — localStorage, IndexedDB, in-memory, etc.).

Because the core is pure and deterministic (seeded RNG), it runs identically in Node, a browser, or a plugin host — no DOM, no audio, no globals required.

## Save data

Saves are versioned JSON envelopes (`{ version, savedAt, state }`). `importSave` also accepts legacy bare `GameState` objects. Use the export/import buttons in the UI, or the `save.ts` helpers directly.
