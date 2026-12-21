# Build plan

Goal: a Commander-only deck tester that runs offline in a mobile-first web page with three AI opponents, and also runs headless to simulate thousands of games. Free, non-commercial, unofficial.

## Stack

- TypeScript engine with no UI dependencies, shared by browser and Node
- Seeded RNG (mulberry32) so games replay exactly
- Svelte + Vite PWA (service worker, IndexedDB cache), mobile-first
- Node batch runner with worker threads
- Vitest for unit, scenario and fuzz tests; Playwright for browser tests (phone profile first, offline, share links, visual checks)

## Data

- Card data: Scryfall bulk data, trimmed at build time
- Precon lists: MTGJSON deck files (verify coverage), about 186 decks across 50 sets in late 2026 and growing
- Images: fetched on first use from Scryfall, cached, never bundled. `small` for tiles, `normal` for zoom
- In-app buttons: "Update precon list" and "Download cards" (per deck and all decks, with progress and resume)

## Engine

State and zones, turn structure and priority, legal-action generator, stack and triggers, state-based actions, event bus, then the Commander layer (command zone, tax, commander damage, 40 life, four-player order, elimination). Cards are small data entries built from shared effect blocks. Unknown cards fall back to vanilla and are flagged.

## AI

Level 0 random (tests), level 1 heuristic (default), level 2 threat-aware, level 3 optional lookahead. Bots see only visible state and choose from the legal-action list.

## Phases and gates

1. Core engine: random bots finish 2-player games, invariants hold
2. Stack and triggers: scenario tests for stack and trigger order pass
3. Commander and four seats: first 4-player game finishes, commander damage works
4. Data and first precons: first 5 to 10 precons show "fully supported"
5. AI and batch simulator: 1,000-game pod runs and reports win rates
6. Web UI: a human plays a full game with the network off

After v1: more precons, threat-aware AI, drag-and-drop and animation, optional lookahead.

## Sharing

Static hosting, no accounts. Share app (Web Share API), share deck (deck encoded in the URL fragment), share game (decks, seed and actions for exact replay), and a "Report a bug" button that copies a replay link. Keep it free and non-commercial with an unofficial notice, and check the current Wizards Fan Content Policy before sharing widely.

## Risks

Card coverage grows faster than it can be implemented (shared effect blocks, coverage badge per deck); rules bugs in stack and trigger interactions (scenario tests, fuzzing, optional cross-check with Forge); four-player games that stall (turn cap, repeated-state detection); newest precons using mechanics the engine lacks (mark unsupported).
