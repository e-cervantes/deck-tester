# deck-tester

Offline Commander (4-player) deck tester with AI opponents. Engine in TypeScript, batch simulator in Node, mobile-first Svelte PWA later. Full plan: `docs/PLAN.md`.

## Commands

- `npm test` runs Vitest (unit, scenario and fuzz tests)
- `npm run typecheck` runs `tsc --noEmit`
- `npm run sim -- 200 1` runs 200 headless games from base seed 1

## Rules for working here

- The engine (`src/engine`) is a pure function of state: `applyAction(state, action)` returns a NEW state. No DOM, no network, no `Math.random`, no clock. All randomness comes from the seeded RNG stored in the state.
- Same seed + same decks + same actions must always give the same game. Keep `replayGame` equality tests passing.
- Card definitions are immutable and shared between state copies. Only mutable fields are copied in `cloneState`.
- Every new mechanic gets a scenario test, and the fuzz test (`checkInvariants` after every action) must stay green.
- Unknown cards must fall back to a vanilla body and be flagged, never crash a game.
- UI is mobile-first (360 px portrait, touch only), installable PWA, works offline. UI holds no rules.
- Never bundle card images. Players fetch their own from Scryfall with caching and rate limiting.

## Status

Phase 1 (core engine) in progress: state, seeded RNG, zones, 4-seat turns, lands and vanilla creatures, combat, elimination, random bot, fuzz and replay tests. Next: phase 2 (stack and triggers).
