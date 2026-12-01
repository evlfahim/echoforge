# Changelog

## 0.1.0

Initial release.

- Echo pulse mechanic: pulses reveal heat/pressure zones as sonar rings; cost energy; cooldown enforced on manual pulses
- Hidden heat & pressure fields: invisible thermal/pressure pockets damage or heal the sentry
- Sentry survival loop: auto-defend, HP, death/respawn, armor mitigation
- Idle progression: offline earnings and loot (capped at 8h), collected on return
- Gear/upgrades: echo frequency, pulse power, armor; escalating costs
- Procedural caverns: seeded layouts with escalating hazards
- Auto-echo mode; localStorage save/load plus JSON export/import
- Sound-reactive UI: animated rings and waveform; Web Audio pulse tones, hazard warnings, loot chimes, mute toggle
- Pure TypeScript core (`src/core/`) with no DOM/audio imports; thin browser shell (`src/ui/`)
