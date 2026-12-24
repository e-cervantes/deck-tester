# UI handoff (engine → UI)

~~Strikethrough~~ marks completed mobile work through Phase 19. Test instructions and regression saves remain active.

## Open mobile work

- Review Ward, end-combat prompts and the legend rule in section 13.
- Review the choices in sections 14, 15 and 16 on mobile. The engine now exposes the choices listed in sections 6, 9 and 10, and the last engine picks from claude-todo.md (section 16).

## ~~Phase 19 · Mobile Equip prices, copies and counter names~~

- ~~Each legal Equip target shows the engine quote. Selecting another target updates the confirm button.~~
- ~~Spell and ability copies are marked on the stack and in the card sheet. The target sheet identifies the original target.~~
- ~~Battlefield chips and details identify named counters. Station keeps its progress fraction.~~

Regression saves use the same fully supported deck in all seats. Limit Break (seed 8, actions 134 and 216) offers free Equip and mixed prices. The Fantastic Four shows Deep Analysis (3, 368), Recurring Insight (10, 576) and Mister Fantastic (26, 300, activate to copy Namor twice). We Are the Borg (4, 206), Draconic Destruction (12, 152) and Calling All Angels (10, 322) cover quest, gold and page counters.

## ~~Phase 18 · Mobile priority windows and stops~~

- ~~The footer and turn sheet identify Upkeep, Draw step, Attackers declared, Blockers declared and End step. Tap the turn or open Menu, then expand Priority stops.~~
- ~~Each switch pauses on any player’s turn when the engine offers a response with an empty stack. Off preserves the usual automatic passes. Changing a switch affects future passes. Use Pass priority to leave the current window. Preferences are local to this browser.~~
- Reign of Dragons seed 1 at action 30 covers end, upkeep and draw with Lightning Bolt. Seed 3 at action 210 covers both combat windows with an activated ability. Use `HUMAN_STOPS=1` with `npm run test:human` to enable all five stops through the menu.

## ~~Phase 17 · Planeswalker attacks~~

- ~~Drag to the planeswalker tile or to the player portrait. All attack offers each defender separately. The tile shows loyalty and combat review identifies the chosen defender.~~
- Draconic Destruction in all four seats. Seed 12 at action 214 targets Bot 3’s Sarkhan, the Dragonspeaker. Seed 15 at action 220 targets Bot 2 while Sarkhan is present. Test cancel, undo, All attack and Done attacking.

## ~~Phase 16 · Mobile graveyard and exile~~

- ~~Tap a graveyard or exile count to browse that zone, newest first. Switch zones or search visible cards by name or type. Face-down cards stay anonymous and cannot be inspected.~~
- ~~Close a card to return to the same zone, search and scroll position.~~
- Doom Prevails seed 12 at action 476 covers six graveyard cards and one exiled card. Search for land, inspect Terramorphic Expanse and close it. Rotate offline and switch to exile.

## ~~Phase 15 · Mobile card inspection~~

- ~~The card sheet shows the type and mana cost above full-width rules. Tap Card text to collapse or reopen it.~~
- ~~Typhoid Mary’s card sheet shows whether the controller has discarded this turn and who chooses the attack mode.~~
- Doom Prevails seed 12 at actions 322 and 476 covers both states. Inspect Typhoid Mary in hand and on the battlefield, then rotate offline.

## ~~Phase 14 · Mobile combat feedback~~

- ~~Gold trails point from visible attackers to defending seats. Cyan lines connect visible blockers (circle) to attackers (diamond). Tap Review for all matchups, including cards off screen.~~
- ~~Damage numbers show the increase in marked damage on surviving combatants. Instant speed and reduced motion keep static block lines and skip trails and damage popups. Replays omit these effects.~~
- Reign of Dragons seed 2 at action 131 covers the attack, block, rotation and one damage to Dragonlord’s Servant. The Menace phone test covers undo with instant speed.

## ~~Phase 13 · Mobile battlefield polish~~

- ~~Creatures and planeswalkers, artifacts and enchantments, and lands keep separate rows and full 5:7 printings. Crowded rows scroll horizontally with a position indicator. Short landscape screens retain the row switcher.~~
- ~~The upper markers show stacked copies, shields, commander status and a curved arrow for tapped cards. The lower strip keeps counters and current stats apart. Station progress moves with its card. Accessible card names include the visible state.~~
- The crowded phone regression uses `effectSave(9, 515, 'CounterBlitzFinalFantasyX_FIC')`. Check Rampant Rejuvenator’s +4 and 4/4 separately, then swipe to Tireless Tracker. Reign of Dragons seed 18 at action 211 covers all three rows and rotation.

## ~~Phase 12 · Mobile spell choices~~

~~Section 12’s UI requests are covered in v0.54.0. Mobile hand highlights include legal hand activations. Cycling describes the draw, landcycling names the search, and Suspend keeps its separate exile action. Changeling already appears as “Every creature type” in status.~~

- ~~The mode picker reads the combined Escalate cost from `modeOptions`. It shows mana or creatures to tap, the remaining targets and unavailable combinations. The engine supplies all legal cast and payment actions.~~
- ~~Later target sheets show progress and the first target. When the engine asks which creatures to tap, the Escalate sheet lists eligible creatures. Close it to inspect the battlefield and tap Choose in the footer to reopen it.~~
- Phone saves use the named fully supported precon in all seats.

| Interaction | Precon | Seed | Actions |
| --- | --- | ---: | ---: |
| Collective Resistance, modes 1 and 3 | TramplesaurusRex_FDC | 1 | 152 |
| Collective Effort, tap payment | CounterBlitzFinalFantasyX_FIC | 33 | 211 |
| Ash Barrens, basic landcycling | CounterBlitzFinalFantasyX_FIC | 3 | 5 |
| Chronomantic Escape, Suspend | FederationFleet_TRC | 8 | 51 |

## ~~Phase 11 · Mobile combat review~~

- ~~The center strip summarizes attacks without covering battlefield cards. Tap Review to see each attacker, defender and assigned blockers. While spells or triggers are pending, tap the attack count beside the stack.~~
- ~~Individual attacks, All attack and blocks now wait for Done attacking or Done blocking while the engine offers undo. Reloading preserves that decision. Steps without a choice still pass automatically.~~
- ~~The review sheet uses legal Block actions and the engine’s undo list. A single blocker against Menace gets a warning. The UI never estimates damage or bypasses costs.~~
- Regression saves use Reign of Dragons seed 2 at actions 50 and 131 for the last attacker and blocker. Wretched Ranks seed 2 at action 126 covers Menace. Draconic Destruction seed 2 at action 364 covers simultaneous combat and stack review.

## Review · v0.51.0

Codex owns mobile browser UI, UX and browser tests. Claude owns engine rules, card data, bot decisions and engine tests. See [the engine handoff](claude-handoff.md) for requests from Codex. Keep the static PWA offline-capable. Use engine state, queries and legal actions for all decisions.

| Area | Status |
| --- | --- |
| Sections 1–6 | See the v0.42 follow-up below. ~~Typhoid Mary reminder~~ shipped in Phase 15. Additional human choices require engine support. |
| Sections 7 and 11 | ~~Bot continuation, mode confirmation and Pay X were fixed in #41 and #49. #50 fixed Equip confirmation and overlapping stack entries.~~ Keep the regression tests. |
| Section 8 | ~~Mobile now warns about Menace during blocking and calls out a missing second blocker.~~ |
| Section 9 | ~~Most status and cast labels shipped in #46.~~ ~~Copy badges and discounted Equip prices shipped in Phase 19.~~ |
| Section 10 | ~~Mobile now shows Station actions and progress, current creature status, counters, linked counts, delayed moves and player effects. The choice sheet names the new effects and identifies graveyard and exile candidates. Suspend and targeted discard actions have distinct labels.~~ |

**Open mobile work.** Add mobile controls when Claude returns new engine choices. Keep hidden information private.

**Phone regression saves.** Use `effectSave(2, 119, 'FederationFleet_TRC')` for U.S.S. Stargazer and `effectSave(2, 126, 'WretchedRanks_FDC')` for God-Eternal Bontu attacking with Menace. Both use the same precon in all four seats.

## Original handoff and version history

The sections below record requests at the time each engine release shipped. Check the current review before reopening them.

## ~~Phase 6 follow-up (v0.42.0)~~

Sections 1–6 below preserve the original handoff. The following changes are in the UI.

- ~~**My decks** now lists custom decks. Setup defaults use the supported precons.~~
- ~~Battlefield cards use local crops of the cached small printing. Matching basics share a tile by tap state unless they have counters, attachments or a targeted copy. Tap a tile for the individual land controls.~~
- ~~Hold a card to inspect it. Slide along the hand to compare cards. Exile and graveyard plays appear beside the hand. Foretold cards stay in their existing row. Hidden cards use a face-down placeholder.~~
- ~~Cast labels cover mayhem, blitz, adventure, multikicker and exile cost permissions. The UI shows extra exile, battlefield and turn statuses, identifies per-opponent targets, distinguishes damage from life loss, and presents the three Black Market Connections selections using the existing seven engine options.~~
- Future work includes ~~the optional Typhoid Mary reminder~~, additional Sublime Epiphany options if the engine exposes them, and the engine-controlled choices listed in section 6. Keep the v0.41.0 bot continuation fix and tests.
- The touch and mana browser test uses `effectSave(3, 16)` with Reign of Dragons. The human has one Mountain on the battlefield and another in hand. Playing the second creates one stack, and tapping a copy splits it.

## 1. Practice tab
- ~~Generated Practice decks are gone. The data now ships only the 178 precons.~~
- ~~The deck picker's **Practice** tab (`tab-practice` in `src/ui/DeckPicker.svelte`) now only holds decks the player made (`kind: 'practice'`, `custom-` ids), so it is empty for most players.~~
- ~~To do: rename it (for example "My decks"), or hide it, or show a "make a deck" hint when it is empty.~~
- ~~`src/ui/Setup.svelte` still adds `kind === 'practice'` decks to the Shuffle pool. That pool is now empty, so this is harmless and can be cleaned up.~~

## 2. Cast labels (`castLabel` in `src/ui/Game.svelte`, around line 470)
- ~~**Mayhem**: a `Cast` with `gy: 'mayhem'` currently has no label. It should read " with mayhem (cost)", using `def.mayhem` for the cost. It casts a card you discarded this turn from your graveyard.~~
- ~~**Free or any-mana exile casts**: a `Cast` with `gy: 'exile'` reads " from exile". Two cases deserve more:~~
  - ~~When `obj.impulse.free` is set (Extract Power, Glorious Purpose), add "without paying its mana cost".~~
  - ~~When `obj.impulse.anyMana` is set (Klaw), add "(any mana)".~~
- ~~**Multikicker** (Batroc the Leaper: `def.xTimes === 2`): it is offered as an X cost (X = times kicked, {2} each). "Kick X times" reads better than "X".~~

## 3. Cards you may play from another player's exile
- ~~`GameObject.impulse.by` is the player who may play the card, when that player is not its owner. Extract Power and Klaw put such cards in an opponent's exile.~~
- ~~`Cast` and `PlayLand` actions for them already appear in `legalActions` by card id. But the cards sit in the opponent's exile zone sheet, where nobody looks.~~
  - ~~Show them next to your hand, like the foretold-cards lane (Game.svelte around line 827).~~
- ~~These cards are exiled face down. Show the face to `impulse.by` (and the owner) only, and show `FACE_DOWN` to the other players. The same goes for `GameObject.stash` cards on Currency Converter.~~

## 4. New state worth showing
- ~~**Suspended cards**: `Player.suspended?: { id: number; time: number }[]`. The cards are in their owner's exile with `time` counters left, and one comes off at each of that player's upkeeps. Show them in the exile zone with a "Suspended · N" badge, and maybe a small marker near the library.~~
- ~~**Archnemesis**: `GameObject.enchantedPlayer` is the opponent this Aura enchants. Show it on the card ("Enchanting P2"), or show the card beside that opponent's seat.~~
- ~~**Temporary control**: `GameObject.returnTurn2` is the turn when control goes back (Loki's Scepter, Stilt-Man). `realOwner` shows the card is borrowed. A "Returns at end of turn" or "Returns after your next turn" chip would help.~~
- ~~**Kang Dynasty marks**: `Player.dynasty?: { until; ids }`. When one of those creatures deals combat damage to a player, that player draws a card. These creatures are also goaded.~~
- ~~**Unearthed**: `GameObject.unearthed`. The creature is exiled at end of turn or if it would leave. Show an "Unearthed" chip.~~
- ~~**Flash for the next spell of a type**: `Player.flashType?: { turn; type }` (Progenitor's Icon).~~
- ~~**Glorious Purpose**: `GameObject.counters` on that enchantment are plan counters. At 6 the plan goes off.~~

## 5. Choices that reuse existing UIs but need better text
- ~~**Villainous choice** (Damocles Base): an `upToAsks` entry with `what: 'punish'` and `loseDrawFor` set. Today it reads like Demanding Dragon ("sacrifice or take damage"). With `loseDrawFor` it should read: "Sacrifice a nontoken creature, or lose {n} life and {names[loseDrawFor]} draws two cards".~~
- ~~**"For each opponent, up to one target"** (Tri-Sentinel, Age of Ultron I, Kang Dynasty I and II): one `targetAsks` trigger per opponent, asked one after another, and each can be declined.~~
  - ~~The stack item's `ability.targetFilter.controller` is the opponent that ask is for.~~
  - ~~Put the opponent's name in the prompt ("Choose a creature P2 controls, or none").~~
- ~~**Typhoid Mary**: its "choose one" asks via `modeAsks` only if you discarded a card this turn. Otherwise the engine picks at random and logs "option N at random". Nothing to do beyond the existing mode UI, maybe a note in the card sheet.~~
- ~~**Black Market Connections**: "choose one or more" is offered as 7 `modeAsks` options, every non-empty combination of the three modes. A checkbox-style "select modes, then Confirm" UI fits the user's preferred pattern better than 7 long buttons. Map the chosen checkboxes to the option index (bit mask: mode 1 = 1, mode 2 = 2, mode 3 = 4, option index = mask − 1).~~

## 6. From v0.40.0 (PR #40: Revival Trance and Scions & Spellcraft at 100%)
- ~~**New Cast values**: `gy: 'blitz'` (cast with blitz from hand, `def.blitz.cost`) and `gy: 'blitzGy'` (blitz from the graveyard). Label them " with blitz (cost)" and " with blitz from graveyard (cost)". The creature gains haste, is sacrificed at end step and draws a card when it dies.~~
- ~~**Adventures**: a `Cast` with `omen: true` on Murderous Rider, Hypnotic Sprite or Hildibrand Manderville casts the instant half (the omen table holds it: `Swift End`, `Mesmeric Glare`, `Gentleman's Rise`). Label it with the adventure's name and cost instead of "omen". After it resolves, the card is in exile with `impulse.until` set very high: show "On an adventure" and offer its creature cast from the exile lane. Hildibrand's `advGyUntil` means its adventure can be cast from the graveyard until that turn.~~
- ~~**Rebound**: `GameObject.rebound` is set on a card in exile that is cast again at its owner's next upkeep. Show a "Rebound" chip.~~
- ~~**Locke (pray)**: casts from other players' graveyards appear as `Cast` with `gy: 'static'` on a card in an opponent's graveyard. Show those cards next to your hand like the exile lane.~~
- ~~**Archfiend of the Dross keep**: an up-to `keep` ask with `max: 2`. The prompt should say "Choose up to two".~~
- ~~**Fandaniel**: a punish up-to ask with `loseOnly: true` and `n`. It should read "Sacrifice a nontoken creature, or lose {n} life".~~
- ~~**Sublime Epiphany**: offered as two modes (counter a spell, or bounce a nonland permanent); the remaining modes always happen. A checkbox UI could let the player choose all five later.~~ (v0.57.0)
- ~~**New state worth showing**: `GameObject.guarding` (Thancred: the guarded permanent is indestructible), soul counters on Reaper's Scythe (its `counters`), `stash` on Urianger (face-down exiled cards, show to its controller only), `jailedBy` (cards held until the monarch changes), `Player.mogCopyTurn` (Good King Mog: noncreature spells copy a token this turn).~~
- ~~**Engine picks to replace with choices later**: Celes's discard, Shadow and Rejoin, Tragic Arrogance, Gearhulk, Snort and Ruin Grinder's wheel, G'raha Tia's life payment, the Espers pick, Coin of Fate's opponent, Blue Mage's Cane copy, Dig Through Time's two cards.~~ (all player choices since v0.62.0: section 15)

## 7. Fixed in v0.41.0 (PR #41): the game stopped after an up-to choice
- ~~`confirmUpTo` and `confirmDivide` in `src/ui/Game.svelte` applied the choice and called `refresh()`, but never `advance()`. When a bot had to act next (for example after keeping a creature for a bot's Promise of Loyalty), the game stopped until the page was reloaded.~~
- ~~Both now `await refresh()` and then `void advance()`, like `act()`.~~ Any new handler that calls `session.apply` directly must do the same. The browser test "goes on with the bots after an up-to choice is confirmed" covers it.

## 9. From v0.45.0 (PR #45: Wakanda Forever, Avengers Assemble and The Fantastic Four at 100%)
- ~~**New state worth showing**: Vibranium tokens attached to creatures (`attachedTo`), `GameObject.finality` (exiled when it dies), `modesUsed` (Kimoyo: modes already chosen), `hitBy`, `Player.redirect` (damage to that player goes to a creature), `Player.lumpkin` (can't attack that player next turn), `forcedAt` (Silver Surfer: attacks that player each combat), `tauntUntil` (can't block), `portalIds` (cards exiled with Negative Zone Portal), `exileAfterCast` (Power Pack's free spell), `GameState.combatAfterMain` (Seize the Day: another combat after this main phase).~~
- ~~**New Cast and Activate cases**: Conduit casts from the graveyard (`gy: 'static'`), Dragon Man casts from the graveyard and then asks for a discard (`discards` queue), Deep Analysis flashback also costs 3 life, Ultimate Nullification needs a legendary creature, Dismantling Wave cycles from the hand (an `Activate` on a card in hand: label it "Cycle").~~
- ~~**Copies**: copied instants and sorceries (Cosmic Crucible, Galvanic Iteration) and copied triggered abilities (Mister Fantastic) are `trigger` stack items named after the original. The stack panel could say "Copy of …".~~ (`StackItem.copy` since v0.57.0: section 14)
- ~~**Engine picks to replace with choices later**: Heart-Shaped Herb, Wakanda Forever!, T'Chaka, Ancestral Communion, Quinjet's regrow, Photon's colour, Scarlet Witch, West Coast Expansion, Heroic Sacrifice, Raise the Palisade's type, Speed's payment, Invisible Force Field's four permanents (an up-to ask of permanents would fit), Ultimate Nullification's sacrifice, Galactus's opponent among ties, Willie Lumpkin's opponent's draw, "add mana in any combination of colours", copy targets (copies keep the original's targets).~~ (all player choices since v0.62.0: section 15)

## 10. From v0.48.0 (PR #48: Star Trek: Federation Fleet, Klingon Fury, Landing Party and We Are the Borg at 100%)
- ~~**Station**: a Spacecraft's "Station" ability is an `Activate` whose `crew` field holds the one creature it taps. Label it "Station: tap {creature}" instead of "Crew". Show `GameObject.charge` (charge, time or quest counters) on the card, and the threshold `def.station.at` ("artifact creature at 8+"). Abilities that need charge counters say so in `explainUnavailable`.~~
- ~~**New up-to kinds** need their own sentence in the up-to sheet (`src/ui/Game.svelte`, around line 1445): `goad` ("Goad the creatures you choose"), `exile`, `untap`, `tap`, `assimilate` (cards in another player's graveyard or exile: `zoneOf`), `sacThen` ("You may sacrifice a creature. If you do, the rest happens"). `toBattlefield` can carry `tapped`, `bonus` (extra counters) and `farragut` (haste, then to the bottom at the end step). `copy` can now list creature cards in graveyards (Ezri Dax, Voq).~~
- ~~**New state worth showing**: `GameObject.linked` (cards exiled or assimilated with a permanent), `Player.vox` (undaunted for the next artifact creature and Spacecraft spell), `Player.vengeanceTurn`, `Player.noAttackUntil` (Chronomantic Escape), `Player.diedIds`, `GameState.returns` (cards that come back at the next end step) and `GameState.bottoms`.~~
- ~~**Choices shown as modes**: Combat Celebrant's exert and Hive Mind Coprocessor's life payment are "choose one" triggers with a "do nothing" option (`pass`). Reconnaissance Partition's two modes are two separate abilities.~~
- ~~**Engine picks to replace with choices later**: Captain Kirk's search, Commander Spock's free cast, Uhura's spell, Brainstorm's two cards, Ponder's order, Satyr Wayfinder, Pavel Chekov's land or nonland, Botany Bay's exiles, Gift of Perfection's card, Hugh's replicate count, Bitter Triumph's discard or life, Seven of Nine's discard, the colour for Beacon of Kahless, Command Chair, Queen's Diamond and Astral Cornucopia.~~ (all player choices since v0.62.0: section 15)

## 11. From v0.49.0: human-like mobile browser test (`npm run test:human`)
- `tests/e2e/human.e2e.ts` plays whole games through the UI on a 390×780 touch profile. Seat 0 clicks only what a person sees: hand cards, board cards, buttons in open sheets and the footer (never the menu). After each click it reads the app's own save and replays it in Node, so it knows what the engine waits for.
- It reports a **stall** when the engine waits for the human and no visible control moves the game on (after a methodical pass over every button), **bots stopped** when a bot decides and nothing happens for 30 s, and any **page error**. Each failure leaves `test-results/human-<seed>.png`, `.json` (the save) and `.link.txt` (a replay link).
- Please keep it green when changing choice sheets. It relies on: `.sheet[role=dialog]` with an `aria-label` title and a `button[aria-label=Close]`, `[data-testid=hand]`, `[data-testid=board]`, and buttons in the `footer`. Menu and settings buttons are skipped by their labels.
- ~~**Bugs it found (both fixed in v0.49.0, with seeded phone tests):**~~
  1. ~~**"Choose one" triggers can't be confirmed (blocks the game).** In the mode sheet (`src/ui/Game.svelte`, around line 1410) the Confirm handler does `triggerMode = null; act(sel);`. But `sel` is a `{@const}` derived from `triggerMode`, so it is `undefined` by the time `act` runs. The engine then throws "Cannot read properties of undefined (reading 'type')", shown as a toast, and the choice can never be confirmed (reloading brings the same choice back). Every "choose one" trigger of the human is affected (for example Combat Celebrant). Fix: keep the action first, e.g. `const a = sel; if (a) { triggerMode = null; act(a); }`. Reproduce with `HUMAN_SEED=21 HUMAN_GAMES=1 HUMAN_TURNS=40 npm run test:human`.~~
  2. ~~**Pay X pays the default amount, not the chosen one.** The pay X sheet (around line 1454) does `payX = null; act({ type: 'UpToChoice', x: xv })`, and `xv` is derived from `payX`. Read `xv` into a local before resetting `payX`.~~
  - Both have the same cause: in Svelte 5 `{@const}` values are re-read when used, so a handler must not reset the state they depend on before reading them.
- ~~Found while building it: `attackAll` in `src/ui/Game.svelte` applies the attacks and calls `refresh()` but not `advance()`, unlike `act()`. Harmless today (the player then sees "Cancel attacks" and "Done attacking"), but declaring the last attacker one at a time ends the declaration automatically while "Attack with everything" waits. Pick one behaviour.~~

## 8. Testing rules (also in CLAUDE.md)
- E2E tests are human-like and run in the mobile browser (phone touch profile, only what a person sees and taps). `docs/MECHANICS.md` lists every mechanic and the screen that should answer its choice: check it when a screen doesn't match the rules. Its section 1 lists every Magic mechanic on the 100% precons by name, with how it plays in the app. ~~UI gap found there: a menace attacker blocked by one creature is unblocked when blocks are done (the engine drops the block); the block screen should say that two blockers are needed.~~
- E2E and other tests that play real decks use **only fully supported (100%) precons**. Never use generated decks or decks with flagged cards.
- `effectSave(seed, actions)` in `tests/e2e/phone.e2e.ts` replays `ReignOfDragons_FDC` in all four seats. The current saves:

  | Situation | Seed | Actions |
  |---|---|---|
  | Opponent's targeted Lightning Bolt waiting for us (desktop, populated board) | 18 | 211 |
  | Victory (human spells shown: 9) | 11 | 361 |
  | Defeat (human spells shown: 4) | 7 | 423 |
  | Strike arrow; reduced-motion life float | 1 | 114 |
  | Spell arrow (an opponent's Abrade aimed at our side) | 5 | 131 |
  | Our up-to choice (a bot's Promise of Loyalty), then the bots act. Uses `CounterBlitzFinalFantasyX_FIC`, because Reign of Dragons never asks us an up-to choice | 22 | 619 |
| Our "choose one" trigger (Parapet Thrasher): tick a mode, Confirm | 3 | 298 |
| Our Pay X sheet (Flameblast Dragon): lower X to 2, Pay. Uses `DraconicDestruction_SCD` | 192 | 302 |

- Engine or card changes can shift these. When one breaks, find a new seed and action count for the same situation with a 100% deck. Don't switch to an unsupported deck or loosen the assertion.
  - Replay with the same loop as `effectSave`: bots, plus `makeBot(1, 31)` for the human.
  - Check the state at each action count.
  - For effects, also check that the effect happens within the first two or three steps after Continue.
  - A spell arrow needs a spell already on the stack in the save, aimed at something visible: you, your permanents or the opponent shown.

## 12. From v0.52.0: cycling, changeling and escalate

- ~~**Cycling and landcycling** are `Activate` actions on a card in hand with `cycling: true`. The existing label "Cycle · {cost} · Discard this card" fits both. Landcycling then opens the land search sheet. (The same label is also shown for suspend, which is wrong: suspend should say "Suspend".)~~
- ~~**Changeling** is a keyword (`changeling`); the status list shows "Every creature type".~~
- ~~**Escalate and "choose one or more" with several targets:**~~
  - ~~The mode sheet ticks the modes; Cast carries the first target.~~
  - ~~Then `pickAsks` asks each other mode's target with the kind "{target} (mode n)"; the sheet title reads "Collective Resistance — target enchantment (mode 2)".~~
  - ~~The escalate mana is in the set's `extraCost`, but the mode list shows no "(+{G})" per extra mode yet. It should show the escalate cost once more than one mode is ticked.~~
  - ~~Collective Effort's tap cost comes after the targets, as a tap choice.~~

## 13. From v0.57.0: Equipment on animated creatures, assimilate choices

- Equip now attaches to an animated artifact or a crewed Vehicle. When the animation or crew ends, the Equipment stays on the battlefield unattached. An Aura on it goes to the graveyard.
- The `assimilate` up-to choice now offers its cards (before, only "choose nothing"). They are in a graveyard or in exile and can belong to different opponents. `zoneOf` is only set when they share an owner.
- **Legend rule** (`what: 'legend'` up-to ask): choose exactly one card to keep; there is no "choose none" action.
  - I made a small change in `Game.svelte`: the button is disabled until a card is ticked, and `mobilePrompt` has the text, also used on desktop.
  - The title still says "choose up to 1"; "choose one to keep" would read better.
  - It can come up in any step (copies of a commander, myriad tokens of a legend).
- ~~**Attacking planeswalkers** — Mobile drag and combat review use the legal attack’s `pw` field. See Phase 17 for phone saves.~~
- **Ward** (`what: 'ward'` up-to ask): the targeting player sees `xCost` (mana) and/or `wardLife`, and `wardItem` (the stack item that would be countered).
  - I added a minimal sheet ("Pay {cost}" / "Don't pay", testids `ward-pay` and `ward-decline`); please restyle it.
  - Warded permanents are now always offered as targets.
- **Borg Incursion** is now five modes (one per colour) on the existing mode sheet.
- ~~**Priority windows** — See Phase 18 for mobile labels, stops and regression saves.~~
- **New up-to kinds:**
  - `reselect` (Tuvok): pick up to two attacking creatures, like other up-to picks.
  - `endCombat` (Merciful Mandate): a yes/no, `x: 1` = end combat. I added a minimal sheet (testids `endcombat-yes` / `endcombat-no`); please restyle it.


## 14. From v0.57.0: the claude-handoff.md queries and choices

- ~~**Activation prices:** `activationQuote(state, action)` returns `{ mana, life? }` for a legal `Activate` (its target and X included), after every reduction. Show it when the player picks an Equip target: two targets can cost different amounts (Helitrooper).~~
- **Station:** `explainUnavailable` now says a Spacecraft needs another untapped creature with power 1 or more.
- ~~**Copies:** `StackItem.copy` (`{ of: 'spell' | 'ability', from }`) marks copies; the stack panel can say "Copy of …". A copy with one target asks its controller through the usual target sheet (`targetAsks`), keeping the original's target first.~~
- ~~**Counter kinds:** `counterKind(def)` names what `GameObject.charge` holds (`charge`, `time`, `quest`, `soul`, `page`, …) for the counter chip.~~
- **New choices** (all on existing sheets; please check the wording on mobile):
  - Sublime Epiphany is "choose one or more" with a target per mode, like escalate. `Cast.mode` is the mode set minus one (bits: counter spell 1, counter ability 2, bounce 4, copy 8, draw 16).
  - `putBack` up-to kind (Brainstorm): exactly two hand cards, no "Choose none". I disabled Confirm until two are picked and added a prompt in `mobilePrompt`.
  - `search` up-to kind (Captain Kirk): one card from the library or graveyard. The candidates include library cards, so the sheet must render cards outside visible zones. The prompt is in `mobilePrompt`.
  - Bitter Triumph: two casts, `Cast.payLife` ("· pay 3 life") and a plain one ("· discard a card", then the discard sheet). I added both labels to `castLabel`.
  - `Cast.choose` can now be a colour letter (Caged Sun, Heraldic Banner) or, for Raise the Palisade, a creature type on the battlefield. The cast label names colours in words.
  - `Activate.color` on "mana of any one color" abilities (Astral Cornucopia, Queen's Diamond, Command Chair's X ability): one action per colour plus the engine's pick. The label adds "· blue mana". A colour picker would fit better than six buttons.
- Section 6's Sublime Epiphany line and the Brainstorm, Bitter Triumph and Seven of Nine entries in sections 6, 9 and 10 are done.

## 15. From v0.62.0: the last engine picks are player choices

Every "engine pick" in sections 6, 9 and 10 is now asked. Three new up-to kinds carry them; each ask has a `goal` (`UpToGoal` in `src/engine/types.ts`) naming the effect. The engine's old pick is `best` and the first legal action, so bots and `resolveAll` behave as before.

- **`cards`** uses the existing up-to card sheet. `mobilePrompt` (`src/ui/table.ts`) now takes the ask's `goal` and returns one sentence per goal; on desktop the sheet uses it too, since the generic fallback text talked about +1/+1 counters.
  - `exact: true` means exactly `min(max, cards left)`, with no "Choose none": Dig Through Time (2), Coin of Fate (2), Rejoin the Fight, Tragic Arrogance, Ponder's order, Gift of Perfection, Botany Bay's opponents. I disabled Confirm on exact asks until enough cards are ticked.
  - Candidates can be outside the visible zones: library cards (Dig Through Time, Wakanda Forever!, Satyr Wayfinder, Ponder), opponents' graveyards (Blue Mage's Cane, Botany Bay) and another player's exile (Uhura, Espers). The sheet already renders cards by id.
  - Chained asks: Rejoin the Fight asks each opponent in turn (the asker is that opponent: `player`); Tragic Arrogance asks the caster once per player and kind (the candidates show which player). Wakanda Forever! asks for the battlefield card, then the hand card. Coin of Fate asks the activator for two cards, then an opponent for the one going to the bottom.
  - Ponder's order: the first card chosen ends on top. A numbered tick (1, 2, 3) would help.
- **`may`**: a yes/no with `x: 1` for yes and no `x` for no. **New sheet** (`may-yes`, `may-no`); the question and both button texts come from `mayPrompt(ask)` in `src/ui/table.ts`: each player's wheel (Snort, Ruin Grinder: `n` cards, `damage`), Willie Lumpkin's opponent, Commander Spock's land or cast, Ponder's shuffle, Hugh's replicate (asked again while payable), Combustible Gearhulk's opponent, G'raha Tia's `n` life, and every "you may pay" trigger (`payTrigger`, the cost in `xCost`).
- **`name`**: one of `names`, `x` is the index. **New sheet**: an option list with ticks and Confirm (`name-option`, `name-done`); the heading comes from `namePrompt(goal)`. Photon's colour, "any combination of colours" mana (the engine's mix or all one colour), the colour or creature type a land or permanent chooses as it enters (Secluded Courtyard), and Pavel Chekov's draw mode, asked each upkeep (`Player.chekovMode`). Colour names are words; a colour swatch would fit better.
- **Cast variants:** Ultimate Nullification comes once per legendary creature with `Cast.sac` (the creature sacrificed). `castLabel` could add "· sacrifice {name}".
- **Attacks:** Galactus must attack an opponent with the most life, and on a tie any of them (`mustAttackP.or`); only the legal attack targets change.
- Seeded phone saves: none moved. New phone test "orders Ponder's cards" (`effectSave(3, 345, 'LandingParty_TRC')`): the yes/no sheet, then the exact sheet whose Confirm waits for three ticks.
- The 5-game soak stalled on Ponder's order: `rescue` in `tests/e2e/human.e2e.ts` pressed sheet buttons by position, and the first one is a card picture that opens a preview, so nothing was ticked. It now ticks options (`aria-pressed=false`) until a disabled main button enables, then presses it, as a person would. New sheets with a disabled Confirm should keep `aria-pressed` on their options.
- UI touches: the footer prompt (`upto-prompt`) no longer says "creatures" for card, yes/no and option asks; an exact sheet's title and disabled button say "choose 3" / "Choose 3" instead of "up to" / "Choose none".


## 16. From v0.69.0: the last engine picks in claude-todo.md

Each of these is now a player choice through an existing queue or up-to kind, so no new sheet is needed. The engine's old pick comes first (`best`), so bots behave as before. `mobilePrompt` / `namePrompt` in `src/ui/table.ts` have a sentence for each new goal.

- **"Sacrifices a creature with the greatest power"** (Crackling Doom, Papalymo Totolymo, Consumed by Greed): a `sacrifices` entry with `greatest: true`, asked only when two or more creatures tie. `SacrificeChoice` offers only the tied creatures. "Sacrifice a creature with the greatest power" would read better than the generic prompt.
- **Hideaway** (Mosswort Bridge, Spinerock Knoll, Fight Rigging): `cards`, goal `hideaway`, `exact`, max 1, among the top four library cards (`looked`). A hidden instant or sorcery is now cast when played (the engine picks its target).
- **Read ahead** (The Elder Dragon War): `name`, goal `readAhead`, names "Chapter I" to "Chapter III". The Saga has no lore counters until the chapter is chosen.
- **Monstrous Onslaught**: the existing `divide` sheet, `n` = X, with any creature as a candidate (opponents' first).
- **Angel of the Ruins**: after the trigger's target, an `exile` up-to ask (max 1) for the second artifact or enchantment. The Angel itself is a candidate (it is an artifact creature).
- **Master Transmuter**: the artifact returned as the cost is `cards`, goal `returnArtifact` (`exact`, max 1, battlefield cards), answered right after `Activate` and before anyone gets priority. Then the artifact put from hand reuses goal `heroToField` (zone hand, optional).
- **Sai, Master Thopterist**: the two artifacts sacrificed as the cost: `cards`, goal `sacArtifacts`, `exact`, max 2, right after `Activate`. Asked only when there are more artifacts than the cost needs.
- **Myr Battlesphere**: `cards`, goal `battlesphere`, the untapped Myr to tap (optional, any number). The engine's pick is all of them.
- **Sublime Epiphany**'s "counter target activated or triggered ability": `name`, goal `counterAbility`, asked as the spell resolves; `names` are "{source} (yours / seat N)", top of the stack first, and `candidates` hold the stack item ids in the same order. Highlighting the stack item for the focused option would help.
- Already asked before this round (no change): Ram Through's biting creature (`Cast.with`), Summon: Kujata's chapters (`damage` and `noBlock` asks, then a discard), Elder Gargaroth's mode (`modeAsks`).
