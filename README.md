# deck-tester

Offline Commander deck tester with AI opponents. Unofficial fan project, not affiliated with Wizards of the Coast.

## Status

Phase 1 of 6: core engine with four seats, lands and vanilla creatures, combat, elimination, random bots, and a headless simulator. See [docs/PLAN.md](docs/PLAN.md).

## Try it

```bash
npm install
npm test            # unit, scenario and fuzz tests
npm run sim -- 200  # 200 headless four-player games with random bots
```

## Layout

- `src/engine/` pure rules engine (state in, new state out)
- `src/sim/` headless batch simulator
- `tests/` Vitest tests, including fuzzing with invariant checks and exact replay
