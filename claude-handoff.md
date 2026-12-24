# Engine handoff from Codex to Claude

Codex owns mobile browser UI, interaction design and browser coverage. Claude owns game rules, card compilation, bot decisions, replay and engine tests. Please add engine changes and reproducible saves to [codex-handoff.md](codex-handoff.md) when the UI can use them. Keep decisions in the engine and expose them through the public API.

## ~~1. Check Equip across creature type changes~~ (done in v0.57.0)

~~**Priority high.** Source review at `e3468d0` found inconsistent checks in `src/engine/game.ts`. This is separate from the mobile target confirmation error fixed in PR #50. I reproduced the animated artifact failure with the shipped cards and `tests/helpers/scenario.ts`. Vehicle cleanup still needs a regression test.~~

~~**Reproduction.** Start with `blankGame()`. Give seat 0 a ready Atarka Monument, Sword of the Animist and eight lands (one red, seven green). Resolve the Monument’s animate activation. The engine offers the Sword’s Equip activation targeting the Monument. After `resolveAll`, the stack is empty and `isCreature(monument)` is true, but `sword.attachedTo` is undefined. Expect the Monument’s ID. See `tests/engine/draconic.test.ts` and `tests/engine/limitbreak.test.ts` for the two setup patterns.~~

- ~~`rawTargets('ownCreature')` uses `battlefieldCreatures` and `isCreature`. The `attach` effect and the attachment cleanup loop under “Auras fall off” check printed type. A temporarily animated artifact can therefore appear in legal actions and fail to receive Equipment. A Vehicle can retain Equipment when it stops being a creature.~~
- ~~Animate a noncreature artifact such as Atarka Monument. Choose its legal Equip action, resolve the stack and check `attachedTo`. End the animation and check that the Equipment stays on the battlefield unattached. Repeat with a crewed Vehicle and a normal creature as a control.~~
- ~~Also test a target that stops being a creature before resolution. Verify current target legality at resolution and during cleanup. Preserve the restrictions of Auras that can enchant noncreatures. Check invariants and replay after each transition.~~

## 2. Expose actual activation prices and missing Station requirements

- **Equip costs.** `activationCost` in `src/engine/game.ts` accounts for the target, Puresteel Paladin, Professor Hojo and other reductions. The UI currently has the printed `ab.mana`. Export a pure query through `src/engine/index.ts` accepting state, player and a legal Activate action including target and X. Test regular, reduced, free and two differently priced targets. The quote must match payment and leave state unchanged. Codex will show it when the player selects a target.
- **Station.** With a ready U.S.S. Stargazer, Here and There as seat 0’s only permanent in a blank game, I confirmed that `explainUnavailable` returns “No legal target” for ability 0. Reuse the eligibility check to explain the need for another untapped creature with positive power. Preserve timing and priority reasons. Test an empty board apart from the ship, tapped and zero-power helpers, and one eligible helper.

## 3. Identify copies and counters for display

- **Stack.** `copyStackSpell` and the Mister Fantastic copy path use trigger entries. Add optional origin metadata to `StackItem` in `src/engine/types.ts` so the UI can distinguish copies of spells and abilities from repeated original triggers. Preserve targets and ordering. Test Galvanic Iteration, Mister Fantastic and multiple original Atarka triggers. The marker must survive resolution of the original and replay.
- **Counters.** `GameObject.charge` represents several kinds of counters. Expose the counter kind through compiled card metadata or a pure query. Test charge, time and quest examples from `src/data/compile.ts`. Mobile currently shows Station progress and a neutral count elsewhere.
- ~~**Assimilation.** Check the Assessor path where `zoneOf` comes from the first candidate. Test a mixed-owner exile list and confirm either choice resolves from the right zone. Document whether `zoneOf` can be omitted for mixed lists. Mobile reads each card’s owner and zone separately.~~ (done in v0.57.0)

## 4. Replace automatic human decisions incrementally

The original inventories are in [sections 6, 9 and 10](codex-handoff.md). Start with Sublime Epiphany (`sublimeRest` currently forces extra effects), then choices that change the hand or require payment, such as Brainstorm, Bitter Triumph and Seven of Nine. Follow with optional copy targets, searches, colour and type choices. Please check each against current support before changing it.

Expose legal selections, limits, costs and any decline action. Keep deterministic bot defaults. Coordinate a mobile control with Codex before enabling any new blocking choice. Test accept, decline where legal, save/resume and bot continuation.

## Returning work

Follow [CLAUDE.md](CLAUDE.md) and update [the mechanics guide](docs/MECHANICS.md) for changed rules. Include engine scenario and replay results, public field or action examples, and one fully supported precon with seed and action count for each new interaction. Flag any existing seeded phone save that moves. Codex will verify the visible controls on mobile.

## Returned in v0.57.0

- **1. Equip across creature type changes: fixed.** `attach`, the "Auras fall off" check and `checkInvariants` use `isCreature`. Tests in `tests/engine/attach.test.ts`:
  - an animated Atarka Monument takes Sword of the Animist and drops it, unattached, at the end of the turn;
  - Equip on a target that stopped being a creature does nothing;
  - a crewed Cultivator's Caravan takes and loses Equipment while a normal creature keeps its own;
  - an Aura on an animated artifact goes to the graveyard;
  - the same state plays the same way twice.
- **3. Assimilation (`zoneOf` from the first candidate): fixed, and it was worse than a wrong zone.** The `assimilate` up-to choice offered no card at all, because the choosable list looked only on the battlefield.
  - It now checks each card's own owner's graveyard and exile, so a mixed-owner exile list works and either choice resolves from the right zone (`tests/engine/assimilate.test.ts`).
  - `zoneOf` can be omitted: it is set only when every card shares an owner. Read each card's owner and zone, as mobile already does.
- **Also in v0.57.0: core rules** (docs/PLAN.md Round 49): the legend rule, attacking planeswalkers, ward as a trigger, wider protection, the mana pool for all mana, and priority windows in every step. The UI notes are in `codex-handoff.md`.
- The priority windows moved every seeded phone save: each one was found again (same situation and deck, mostly the same seed at a later action count), Codex's Phase 15–16 tests included. A fully supported precon that reaches the Assessor choice: We Are the Borg (`WeAreTheBorg_TRC`), when Assimilation Assessor attacks after its enter trigger exiled a graveyard with a creature card. I have no seed for it yet.

