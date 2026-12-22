# deck-tester

Offline Commander (4-player) deck tester with AI opponents. Engine in TypeScript, batch simulator in Node, mobile-first Svelte PWA later. Full plan: `docs/PLAN.md`.

## Commands

- `npm test` runs Vitest (unit, scenario, data, UI-module and fuzz tests)
- `npm run typecheck` runs `tsc --noEmit`; `npm run check` also checks `.svelte` files
- `npm run sim -- 200 1` runs 200 headless games from base seed 1 (`--decks`, `--bots`, `--list`)
- `npm run data:fetch` then `npm run data:build` regenerate `public/data/` from MTGJSON
- `npm run build` builds the PWA; `npm run test:e2e` runs the phone-profile browser tests against the build

## Rules for working here

- The engine (`src/engine`) is a pure function of state: `applyAction(state, action)` returns a NEW state. No DOM, no network, no `Math.random`, no clock. All randomness comes from the seeded RNG stored in the state.
- Same seed + same decks + same actions must always give the same game. Keep `replayGame` equality tests passing.
- Card definitions are immutable and shared between state copies. Only mutable fields are copied in `cloneState`.
- Every new mechanic gets a scenario test, and the fuzz test (`checkInvariants` after every action) must stay green.
- Unknown cards must fall back to a vanilla body and be flagged, never crash a game.
- UI is mobile-first and portrait (Arena-style table in a phone-width column, touch only; the side-action landscape table applies only to short landscape screens, 740x360 and up), installable PWA, works offline. UI holds no rules.
- Never bundle card images. Players fetch their own from Scryfall with caching and rate limiting.
- Open a pull request for every set of changes (base `phase-1-core-engine`), not only when asked. PR #1 is merged and later work goes in new PRs. End PR descriptions with the Claude Code attribution lines.
- Versioning: the app version (`package.json` "version", shown on the landing page and in the game menu as `v0.N.0`) is `0.<PR number>.0`. Every PR bumps it to its own number, so each merged PR increments it: check the next PR number (`gh api 'repos/e-cervantes/deck-tester/issues?state=all&per_page=1' --jq '.[0].number'` plus one) before committing.
- Before every commit, scan the staged changes for secrets (API keys, tokens, passwords, private keys, `.env` files) and for personal details such as the user's email. Do not commit if anything is found.

## Status

All six phases of docs/PLAN.md are built (engine with stack/triggers/commander, data compiler and 178 precons (decks with the same cards, Collector's Editions and Commander Anthology reprints, are listed once by `scripts/build-data.ts`), bots level 0-2, batch simulator, offline PWA). Real precons are only 12-46% implemented (median 23%; the five Foundations Commander decks are being finished first: all five are now 100% (non-basic cards), so every precon is unlocked in the app; the Final Fantasy decks Limit Break and Counter Blitz are also 100%; the lock logic stays in FOCUS_DECK_IDS in src/data/library.ts), so the app also ships fully supported Practice decks. See "Known limitations" in docs/PLAN.md before changing rules behaviour. Engine has type lords (CardFilter), cost reducers, counted values, cast and combat-damage triggers, monarch, investigate, single-X spells, choose-one and choose-two modes, life-gain triggers and replacement, stat/keyword Auras and Equipment, planeswalker loyalty abilities (not attackable). Also built: exile-and-play effects, extra combats, Myriad, Sagas, temporary copies, discover, player-chosen discards (`GameState.discards` queue, `Discard` and `DeclineDiscard` for optional ones) and modes of "choose one" triggers (`GameState.modeAsks`, `ChooseMode`), and `explainUnavailable` (why a card cannot be played, shown in the card sheet). Human players see their opening hand and choose Keep or Mulligan (`GameState.mulligan`, `chooseMulligan`; first mulligan free, then `PutBack` N-1 cards). Players also choose trigger targets (`GameState.targetAsks`, `ChooseTarget`), crew sets and the creature that bites; control change (`realOwner`) and ninjutsu exist. Players choose what to sacrifice to "each player sacrifices a creature of their choice" (`GameState.sacrifices`, `SacrificeChoice`). Casters choose the creatures an alternative cost taps (Sephara: `GameState.tapAsks`, `TapChoice`). Grasp of Fate's controller picks what to exile from each opponent (`GameState.holdAsks`, `HoldChoice`; held cards have `heldBy` and are drawn under their holder). Decimate's caster chooses each target on casting (`GameState.pickAsks`, `PickTarget`, stored in `StackItem.picks`). Land searches (`ramp`: Evolving Wilds, Cultivate) let the player choose each land by name or find nothing (`GameState.searchAsks`, `SearchChoice`). Players can tap mana sources by hand (`TapMana`, kept out of `legalActions` and listed by `manaActions`; the mana goes to `Player.pool`, is spent first and empties when the step changes). Smaller X values are also kept out of `legalActions` (which offers the largest X) and listed by `xActions`. "You may" targeted triggers (`mayTarget`) can be declined with `DeclineTarget`. Still automatic: colour choices and "greatest power" sacrifices. Up-to choices (`GameState.upToAsks`, `UpToChoice`) also cover moving counters, fights, sacrifices, vows, cards from hand or graveyard, and entering as or becoming a copy (Altered Ego, Kimahri: `becomeCopy`, which `baseDef` undoes when it leaves). Not built: level 3 lookahead bots, transform/adventure/modal double-faced cards, copies of spells.
