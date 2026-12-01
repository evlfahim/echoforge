# EchoForge

> A browser idle/survival game where every echo you send into a dark cavern reveals hidden heat and pressure, turning sound into a visibility and survival mechanic instead of a passive loot timer.

Task: EchoForge: browser idle/survival where sound echoes reveal hidden heat and pressure; better than generic idle games by making sound and visibility the mechanic #game #web _(idea from Jarvis)_

## Why it is better than what exists
- Couy69/vue-idle-game: generic random-gear idle with no spatial or sensory twist
- tristinbaker/IdleFantasy: broad skill/dungeon idle but no active sensory mechanic
- mikebaldi/Idle-Champions and jamesmgittins/incremancer: single-stat idle loops with no survival tension
- ihtasham42/progress-knight: simple progress bar, no feedback loop between action and world
- zevnda/steam-game-idler: automation/farming focus, not a game with a diegetic mechanic

## Features
- Echo pulse mechanic: player emits a sound pulse that reveals heat/pressure zones as colored sonar rings
- Hidden heat and pressure fields: caverns have invisible thermal and pressure pockets that damage or heal the sentry
- Sentry survival loop: sentry auto-defends, echoes cost energy, heat/pressure drain health
- Idle progression: offline earnings and loot while away, collected on return
- Gear/upgrades: echo frequency, pulse power, and armor upgrades bought with echo-coins
- Procedural caverns: seeded random layouts with escalating heat/pressure hazards
- Auto-echo mode and offline progress with localStorage save/load plus export/import
- Sound-reactive UI: pulses, pings, and warnings rendered as animated rings and waveforms

## Stack
Plain TypeScript + Vite + Canvas/Web Audio API, no paid services, runs fully offline; core game logic in a pure TS module with no DOM/audio dependencies

## Becoming a plugin
Core logic (EchoForgeEngine: state, tick, pulse, upgrades, save/load) is a framework-agnostic TS module with zero DOM/audio imports; the browser UI is a thin shell over it. To wrap as a plugin: expose the engine via a small adapter (e.g. a Web Component or a Node/CLI entry) that imports the core and wires in a renderer and audio driver.

## Steps
- [x] 1. Scaffold Vite + TypeScript project with Vitest; add npm scripts for dev, build, test
- [x] 2. Implement core engine module: cavern state, heat/pressure fields, sentry stats, seeded RNG
- [x] 3. Add echo pulse mechanic: pulse reveals zones, costs energy, returns heat/pressure readings
- [x] 4. Add survival loop: tick-based damage from heat/pressure, sentry HP, death/respawn
- [x] 5. Add idle progression: offline earnings, echo-coins, loot drops, auto-echo mode
- [x] 6. Add gear/upgrades: echo frequency, pulse power, armor; shop with escalating costs
- [x] 7. Add procedural cavern generation with escalating hazards and seeded layouts
- [x] 8. Add localStorage save/load plus export/import of save data
- [x] 9. Build canvas UI: cavern view, sonar rings, waveform, HP/energy bars, upgrade panel
- [x] 10. Wire Web Audio API: pulse tones, hazard warnings, loot chimes (mute toggle)
- [x] 11. Add offline progress calculation on load (elapsed time -> coins/loot)
- [x] 12. Write README: how to run, how to test, how to turn the core into a plugin
- [ ] 13. Enforce echoFrequency cooldown on manual pulses (Space/button), not just auto-echo
- [ ] 14. Unify the save key: make app.ts use SAVE_KEY from save.ts (or vice versa) so UI and core helpers share one key
- [ ] 15. Strengthen deserialize() validation (sentry stats, cavern.zones, sentryPos, version) with safe fallbacks for malformed saves
- [ ] 16. Stop rebuilding the upgrade panel every frame in updateHud(); render only on state change
