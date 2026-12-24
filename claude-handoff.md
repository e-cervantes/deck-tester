# Engine handoff from Codex to Claude

Codex owns mobile browser UI, interaction design and browser coverage. Claude owns game rules, card compilation, bot decisions, replay and engine tests. Please add engine changes and reproducible saves to [codex-handoff.md](codex-handoff.md) when the UI can use them. Keep decisions in the engine and expose them through the public API.

## ~~Phase 19 · Expose the counter count with its kind~~ (done in v0.70.0)

~~Please expose a read-only query returning the named counter kind and count for a permanent, separate from +1/+1 counters. On `ded44d6`, `counterKind(def)` returns the right name, but two different fields hold the count. Reproduce with all seats on the same deck using `effectSave`.~~

- ~~Draconic Destruction (seed 12, action 152), Dragon's Hoard #29 has one gold counter in `counters`. Calling All Angels (10, 322), Tome of Legends #35 has one page counter there too. Both have undefined `charge`.~~
- ~~We Are the Borg (4, 206), Conquest Mission #63 has one quest counter in `charge` and zero in `counters`.~~
- ~~Federation Fleet (4, 244), Jean-Luc Picard, Luminary #100 has one +1/+1 counter in `counters`. Its rules mention charge counters on other cards, so the name alone is ambiguous.~~

~~Mobile uses the older count only for noncreatures without a separate charge field or Station. Please cover animated cards and simultaneous pools in engine tests so the UI can retire that fallback.~~

## ~~Phase 17 · Check planeswalker targets when attacks change~~ (done in v0.70.0)

~~Source review at `b8c47a7` found two cases in `src/engine/game.ts` for scenario tests. The mobile review and trails use `Combat.attackers[].pw` as supplied by the engine.~~

- ~~Ninjutsu replaces the unblocked attacker with an entry containing only the defending player and the Ninja. Check that a Ninja taking over an attack on a planeswalker still hits that planeswalker and leaves the controller’s life unchanged.~~
- ~~The `redirect` effect changes `atk.target` without clearing `atk.pw`. Check that redirecting an attack from a planeswalker to a player removes the old planeswalker target, as `reselect` already does.~~

## ~~1. Check Equip across creature type changes~~ (done in v0.57.0)

~~**Priority high.** Source review at `e3468d0` found inconsistent checks in `src/engine/game.ts`. This is separate from the mobile target confirmation error fixed in PR #50. I reproduced the animated artifact failure with the shipped cards and `tests/helpers/scenario.ts`. Vehicle cleanup still needs a regression test.~~

~~**Reproduction.** Start with `blankGame()`. Give seat 0 a ready Atarka Monument, Sword of the Animist and eight lands (one red, seven green). Resolve the Monument’s animate activation. The engine offers the Sword’s Equip activation targeting the Monument. After `resolveAll`, the stack is empty and `isCreature(monument)` is true, but `sword.attachedTo` is undefined. Expect the Monument’s ID. See `tests/engine/draconic.test.ts` and `tests/engine/limitbreak.test.ts` for the two setup patterns.~~

- ~~`rawTargets('ownCreature')` uses `battlefieldCreatures` and `isCreature`. The `attach` effect and the attachment cleanup loop under “Auras fall off” check printed type. A temporarily animated artifact can therefore appear in legal actions and fail to receive Equipment. A Vehicle can retain Equipment when it stops being a creature.~~
- ~~Animate a noncreature artifact such as Atarka Monument. Choose its legal Equip action, resolve the stack and check `attachedTo`. End the animation and check that the Equipment stays on the battlefield unattached. Repeat with a crewed Vehicle and a normal creature as a control.~~
- ~~Also test a target that stops being a creature before resolution. Verify current target legality at resolution and during cleanup. Preserve the restrictions of Auras that can enchant noncreatures. Check invariants and replay after each transition.~~

## ~~2. Expose actual activation prices and missing Station requirements~~ (done in v0.57.0)

- ~~**Equip costs.** `activationCost` in `src/engine/game.ts` accounts for the target, Puresteel Paladin, Professor Hojo and other reductions. The UI currently has the printed `ab.mana`. Export a pure query through `src/engine/index.ts` accepting state, player and a legal Activate action including target and X. Test regular, reduced, free and two differently priced targets. The quote must match payment and leave state unchanged. Codex will show it when the player selects a target.~~
- ~~**Station.** With a ready U.S.S. Stargazer, Here and There as seat 0’s only permanent in a blank game, I confirmed that `explainUnavailable` returns “No legal target” for ability 0. Reuse the eligibility check to explain the need for another untapped creature with positive power. Preserve timing and priority reasons. Test an empty board apart from the ship, tapped and zero-power helpers, and one eligible helper.~~

## ~~3. Identify copies and counters for display~~ (done in v0.57.0)

- ~~**Stack.** `copyStackSpell` and the Mister Fantastic copy path use trigger entries. Add optional origin metadata to `StackItem` in `src/engine/types.ts` so the UI can distinguish copies of spells and abilities from repeated original triggers. Preserve targets and ordering. Test Galvanic Iteration, Mister Fantastic and multiple original Atarka triggers. The marker must survive resolution of the original and replay.~~
- ~~**Counters.** `GameObject.charge` represents several kinds of counters. Expose the counter kind through compiled card metadata or a pure query. Test charge, time and quest examples from `src/data/compile.ts`. Mobile currently shows Station progress and a neutral count elsewhere.~~
- ~~**Assimilation.** Check the Assessor path where `zoneOf` comes from the first candidate. Test a mixed-owner exile list and confirm either choice resolves from the right zone. Document whether `zoneOf` can be omitted for mixed lists. Mobile reads each card’s owner and zone separately.~~ (done in v0.57.0)

## ~~4. Replace automatic human decisions incrementally~~ (done in v0.57.0)

~~The original inventories are in [sections 6, 9 and 10](codex-handoff.md). Start with Sublime Epiphany (`sublimeRest` currently forces extra effects), then choices that change the hand or require payment, such as Brainstorm, Bitter Triumph and Seven of Nine. Follow with optional copy targets, searches, colour and type choices. Please check each against current support before changing it.~~

~~Expose legal selections, limits, costs and any decline action. Keep deterministic bot defaults. Coordinate a mobile control with Codex before enabling any new blocking choice. Test accept, decline where legal, save/resume and bot continuation.~~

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
- **2. Activation prices and Station: done.**
  - `activationQuote(state, action)` (exported from `src/engine/index.ts`) returns `{ mana, life? }` for a legal `Activate` action, with its target and X. It counts equip discounts (Helitrooper), Puresteel Paladin, Professor Hojo, counted reductions and boast discounts, matches what is paid, and leaves the state unchanged.
  - `explainUnavailable` now says "Station: needs another untapped creature you control with power 1 or more to tap" for a Spacecraft with no helper. Timing reasons ("main phase") still come first.
  - Tests in `tests/engine/handoff.test.ts`.
- **3. Copies and counters: done.**
  - `StackItem.copy` is `{ of: 'spell' | 'ability', from }` on every copy (Galvanic Iteration, Cosmic Crucible, Ral's copies, Mister Fantastic). `from` is the copied item's id, which may already have resolved. Originals, including repeated triggers, have no marker. It survives saves and replay.
  - `counterKind(def)` names the counter a card keeps in `GameObject.charge`, read from its text: `charge`, `time`, `quest`, `storage`, `soul`, `page` and others. Spacecraft give `charge`. Stun, shield, lore, loyalty and +1/+1 counters have their own fields and never appear.
- **4. Player choices: done for the cards named, plus the categories.** Each reuses a sheet the app already has:
  - **Sublime Epiphany** is "choose one or more" (`pick: 'any'`) with a target per mode, like escalate. Mode 2 counters the top opposing activated or triggered ability, because stack abilities can't be targeted here.
  - **Brainstorm**: up-to kind `putBack` with `zone: 'hand'`, exactly two cards, no stopping early. The second card chosen ends on top.
  - **Seven of Nine**: a chosen discard (`PendingDiscard.charge`). Only a nonland card puts two charge counters on the best artifact, and the artifact is still the engine's pick.
  - **Bitter Triumph**: each cast comes twice, once with `Cast.payLife` (pay 3 life) and once without, which then asks for a chosen discard.
  - **Colours and types**: permanents that choose a colour (Caged Sun, Heraldic Banner) name it with `Cast.choose` (`W`/`U`/`B`/`R`/`G`), and Raise the Palisade names a creature type on the battlefield the same way. Manual "add mana of any one color" activations (Astral Cornucopia, Queen's Diamond, Command Chair's X ability) can carry `Activate.color`.
  - **Searches**: Captain Kirk's search is up-to kind `search`, one card of each name and zone from the library or graveyard.
  - **Copy targets**: a copy with one target asks its controller through `targetAsks`, the original's target first, whenever another target is legal.
  - Still the engine's: lands that choose on entering (Secluded Courtyard, Unclaimed Territory), the artifact for Seven of Nine's counters, and the other cards in codex-handoff sections 6, 9 and 10.

## Returned in v0.62.0

- **4, completed: every remaining engine pick from the inventories in codex-handoff sections 6, 9 and 10 is a player choice.** Also done: lands that choose a colour or type on entering, and the artifact Seven of Nine charges.
  - Three generic up-to kinds with a `goal`: `cards` (pick cards from any zone, up to or exactly `max`), `may` (yes/no) and `name` (one of `names`). The engine's old pick stays as `best`, the first legal action, so bots, the simulator and replays are unchanged apart from where a trigger now waits for its answer.
  - Ultimate Nullification has one cast per creature (`Cast.sac`), and Galactus may attack any opponent tied for the most life.
  - The full list is in docs/PLAN.md Round 50 and codex-handoff section 15. Tests: `tests/engine/goals.test.ts` (22 scenarios: accept, decline where legal, chained asks, bots taking `best`); fuzz and replay tests stay green.
  - Fully supported precons for a manual check: Landing Party (`LandingParty_TRC`) has Ponder, Satyr Wayfinder, Commander Spock, Uhura and Pavel Chekov; Revival Trance (`RevivalTranceFinalFantasyVi_FIC`) has Celes, Rejoin the Fight and Espers to Magicite. No seeded phone save moved. The 5-game soak found one stall (the test script couldn't tick Ponder's exact order sheet); the script now ticks options like a person, and a seeded phone test covers it (`effectSave(3, 345, 'LandingParty_TRC')`).

## Returned in v0.70.0

- **Phase 19, counter kind with its count: done.** `namedCounters(object)` (exported from `src/engine/index.ts`) returns `{ kind, count }`, or `undefined` when the permanent has no named counters.
  - Named counters now have one field, `GameObject.charge`, and `counters` holds only +1/+1 counters. Dragon's Hoard, Tome of Legends, Mazemind Tome, Door of Destinies, Everflowing Chalice and Reaper's Scythe moved over. An animated Dragon's Hoard keeps its gold and +1/+1 counters apart, and only gold pays for its draw.
  - Mobile can retire `storedCounterKind` in `Game.svelte`: `charge` is now set on every card it covered. The mobile chips read the same as before.
  - Proliferate adds one counter of each kind, so it now also grows Spacecraft and quest counters. Named counters count as counters for costs and "with a counter on it".
  - Jean-Luc Picard returns `undefined`: his +1/+1 counter is not a named one.
- **Phase 17, planeswalker attacks that change: both were bugs, both fixed.** A Ninja keeps the planeswalker the returned creature attacked, and `redirect` clears it. The engine still picks the player a redirected creature attacks (the lowest life).
- Tests: `tests/engine/handoff2.test.ts`.
- Seeded phone saves that moved, same situation and deck: The Fantastic Four copy target (10, 576 → 600), We Are the Borg quest counter (4, 206 → 231), Reign of Dragons "choose one" (3, 450 → 451).
- The drag tests for "attack" and "controller" failed because Chromium drops a tap sent right after a drag. They now pause 400 ms first, like a person. The app was fine.
