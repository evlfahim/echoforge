# EchoForge

Browser idle/survival game: every echo you send into a dark cavern reveals hidden heat and pressure.

## Run
- `npm install`
- `npm run dev` — dev server
- `npm run build` — production build (`dist/`)
- `npm test` — run Vitest suite

Core game logic lives in `src/core/` (pure TypeScript, no DOM/audio). The browser UI is a thin shell over it.
