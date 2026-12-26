# Build plan

Goal: a Commander-only deck tester that runs offline in a mobile-first web page with three AI opponents, and also runs headless to simulate thousands of games. Free, non-commercial, unofficial.

## Stack

- TypeScript engine with no UI dependencies, shared by browser and Node
- Seeded RNG (mulberry32) so games replay exactly
- Svelte + Vite PWA (service worker, IndexedDB cache), mobile-first
- Node batch runner with worker threads
- Vitest for unit, scenario and fuzz tests; Playwright for browser tests (phone profile first, offline, share links, visual checks)

## Data

- Card data: MTGJSON deck files. Each deck file embeds full card data (rules text, costs, types, Scryfall ids), so the 25 MB Scryfall bulk file turned out not to be needed
- Precon lists: 206 Commander decks listed by MTGJSON in December 2026. The 20 Collector's Edition variants and the 8 Commander Anthology reprints (CMA, CM2) have the same cards as other decks, so `data:build` leaves them out and 178 precons ship
- Images: fetched on first use from Scryfall, cached, never bundled. `small` for tiles, `normal` for zoom
- In-app buttons: "Update precon list" (MTGJSON allows browser requests) and "Download images" (for the four chosen decks, with progress; stored in Cache Storage rather than IndexedDB)

## Engine

State and zones, turn structure and priority, legal-action generator, stack and triggers, state-based actions, event bus, then the Commander layer (command zone, tax, commander damage, 40 life, four-player order, elimination). Cards are small data entries built from shared effect blocks. Unknown cards fall back to vanilla and are flagged.

## AI

Level 0 random (tests), level 1 heuristic (default), level 2 threat-aware, level 3 lookahead (Round 55). Bots see only visible state and choose from the legal-action list.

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

## Outcome of the first build (December 2026)

All six gates were met, with these results and deviations:

1. **Core engine**: done. Fuzzing runs hundreds of four-player games with `checkInvariants` after every action.
2. **Stack and triggers**: done, with scenario tests for LIFO order, responses, fizzling, APNAP trigger order, counterspells, ETB, dies, attack, landfall, upkeep and draw triggers.
3. **Commander and four seats**: done (command zone, tax, commander damage 21, 40 life, elimination, turn order).
4. **Data and first precons**: the gate said "5 to 10 precons show fully supported". That was **not achievable honestly**: only about 5% of real precon cards compile to implemented rules, and the best real precon is 30% supported (median 17%, worst 7%). Instead the app shows a coverage percentage per deck, and ships 15 generated **Practice decks** made only of fully supported cards. Raising real-deck coverage needs equipment and auras, modal and X spells, planeswalkers, and a long tail of one-off cards.
5. **AI and batch simulator**: done. A 1,000-game pod runs in about 12 seconds on four workers and prints win rates with 95% intervals; seats rotate so seat bias cancels. In a mirror match the threat-aware bot (level 2) beat the heuristic bot (level 1) 59% to 41%; random bots win about 4%. Level 3 (lookahead) came in Round 55.
6. **Web UI**: done. Phone-profile Playwright tests play several turns by taps, play with the network off after the first visit, cache images with rate limiting, and reopen a shared replay link.

## Known limitations

Engine:
- The differences from the Comprehensive Rules that are still open are in `docs/rules-gaps.md`.
- Triggered abilities ask their controller for a target when there is a choice (bots take the engine's heuristic pick). "Up to N" targets beyond the first, scry and surveil are player choices too (`upToAsks`, `scryAsks`). What the engine still decides is listed in `docs/MECHANICS.md`, section 7.

Data:
- Rules text is compiled with strict patterns; anything unmatched is flagged and ignored. `*` power, multiple X symbols, auras that do more than change stats/keywords/attacking, equipment with extra abilities, vehicles, sagas, meld, day/night and most Rooms are flagged unless their text matches a pattern.

Fan Content Policy: the standard notice is in the app footer and README. The live policy page could not be read from the build sandbox, so verify it before sharing widely.

### Engine features added after the first build

- Single `{X}` in a mana cost: the caster pays X (only the largest affordable X is offered), effects scale with `byX`, permanents can enter with X counters.
- "Choose one" spells: each mode is a separate Cast action.
- Auras and Equipment: `attach`/`grants` on the card, recomputed after every action. Auras go to the graveyard when their creature leaves; Equipment stays unattached. Equip is a sorcery-speed activated ability.
- Planeswalkers: loyalty counters, one loyalty ability per turn, state-based death at 0, damaged by "any target" effects. Creatures can attack them since Round 49 (`Attack.pw`).
- Effect on coverage: only 21 more cards (361 to 382 of 6,586) became fully supported, because the cards that use these features almost all carry other unmatched text. The remaining gap is a long tail of one-off abilities, not these features.

### Foundations Commander decks (round 1)

Target: the five FDC precons (Calling All Angels, Keen Engineering, Reign of Dragons, Tramplesaurus Rex, Wretched Ranks). They share 277 distinct unsupported cards, almost all one-offs.

Added: `CardFilter` (type, subtype, colour, artifact, power, chosen type), type lords and keyword grants through `anthem`/`anthems`, cost reducers and affinity, counted values (`Count`, used for `*/*` creatures, X from the board, devotion), cast, combat-damage and end-step triggers with filters, monarch, investigate and Clues, sweepers, "each opponent sacrifices", can't-block, can't-be-countered, "choose a creature type" (the engine picks the most common type in the deck), more target kinds (artifact, enchantment, permanent...), destroy and exile on any permanent.

Result: fully supported cards 382 to 571 of 6,586; those five decks went from 277 to 208 unsupported distinct cards (26% to 45% of their non-basic cards are implemented). Still unsupported there: Vehicles and Crew, Ward, Living weapon, Hideaway, Gift, "choose two", copy effects, additional costs, alternate costs, and many single-card abilities.

### Foundations Commander decks (round 2): Keen Engineering is 100%

Keen Engineering now has no unsupported card (every non-basic card compiles to real rules). Other four decks: Calling All Angels 44%, Reign of Dragons 34%, Tramplesaurus Rex 38%, Wretched Ranks 49%.

Engine additions: attack tax (Propaganda), must-attack (`mustAttack`), Ward and Improvise, instant-speed windows once attackers are declared and before blocks (Misleading Signpost, Aetherize), extra activation costs (sacrifice or tap N artifacts, pay life, counters, return an artifact, {X}, once each turn, cost reduction), colourless mana bonus, no maximum hand size, flash for artifacts, "you may pay {n}. If you do" triggers, second-draw and one-or-more combat-damage triggers, enters-or-leaves-to-graveyard triggers, equipped-creature attack triggers, set-base-power-and-toughness lords (Graaz), copy of power/toughness/types (Duplicant), and many one-card effects.

Known approximations: Ward is paid when the spell or ability is cast and the target list hides warded permanents the caster cannot pay for. Master Transmuter, Sai and the other "sacrifice or return an artifact" costs pick the cheapest artifact (tokens first). Myr Battlesphere always taps every untapped Myr. Bots only cast Aetherize, and never use Misleading Signpost.

### Foundations Commander decks (round 3): Wretched Ranks is 100%

Wretched Ranks now has no unsupported card. Calling All Angels 44%, Reign of Dragons 34%, Tramplesaurus Rex 38%.

Engine additions: flashback, kicker, gift, casting from the graveyard (Gravecrawler, Zul Ashur), abilities that work from the graveyard (Razorlash Transmogrant), sacrifice-a-creature / discard / tap-N-creatures costs (the sacrificed creature's power becomes X), "attacks you" and "any creature enters" triggers, leaves-to-exile triggers, Kalitas-style death replacement, Ward-pay-life, enters-with-counters, half and summed counts, filtered mass pump and shrink, multi-creature sacrifice, library-third and top-of-library effects.

Known approximations: God-Eternal Bontu only sacrifices lands beyond six and draws that many; Consumed by Greed returns your most expensive creature card instead of letting you target one, and the gift goes to the targeted opponent; sacrifice costs always pick the least valuable creature. Bots never activate the new sacrifice, discard or graveyard abilities (they cast the spells and play the permanents).

### Foundations Commander decks (round 4): Calling All Angels is 100%

Calling All Angels now has no unsupported card. Reign of Dragons 37%, Tramplesaurus Rex 43%. Fully supported cards overall: 839 of 6,586.

Engine additions: life gain as an event (`gainLife`: replacement bonus such as Angel of Vitality, "whenever you gain life", first-time-each-turn), counters-added and is-dealt-damage triggers (damage is detected after state-based actions, so it also covers combat), permanent-leaves-with-counters, creature-attacks, attack-with-two-or-more (yours and other players'), "choose two" modes (`Ability.pick`, every pair is its own Cast mode), enters-with-extra-counters statics (Giada, Metallic Mimic), mana that only pays for matching spells, chosen-colour mana, lands that need five lands, hexproof for players, "can't lose the game", prevent combat damage to a creature, attack tax only while untapped and a block tax, alternative cost by tapping creatures (Sephara), a turn-count cast restriction (Serra Avenger), cost reduction per counter (Herald of War), activation conditions (three same-named lands, a power-4 creature, life above the starting total), remove-a-counter costs, exile-until-leaves (Grasp of Fate), Aura type grants and Aura return-on-death (Angelic Destiny), reanimate-with-counters, proliferate, surveil, Clues with exalted, and optional targets ("up to two").

Known approximations: Angel of the Ruins picks its second target itself (the most expensive other opposing artifact or enchantment); Grasp of Fate exiles each opponent's single best nonland permanent and ignores ward; proliferate only grows your own permanents; Exalted is applied as soon as attackers are declared, not as a trigger; Herald of Eternal Dawn only stops its controller from losing, so a game where nobody can win ends on the turn limit; Metallic Mimic and Heraldic Banner use the engine's automatic choice of type or colour. Bots do not use the new activated abilities (Speaker, Tome, Atlas) beyond the normal draw and token scoring.

### Foundations Commander decks (round 5): Tramplesaurus Rex is 100%

Tramplesaurus Rex now has no unsupported card. Only Reign of Dragons (37%) is left. Fully supported cards overall: 890 of 6,586.

Engine additions: total-power cost reduction (Ghalta), beginning-of-combat triggers (yours or every player's), block triggers, a "choose one" the engine picks on triggers (`pickOne`), stun counters, can't attack or block without a big ally (Rhonas), minimum blocker power, one-blocker-only creatures (Challenger Troll), extra land drops, creatures that tap for mana while summoning sick, mana that grows with a big creature, creatures with counters tapping for {G}, per-turn "fog" for non-Spiders (Arachnogenesis), enters-with-gift on creatures, tokens for the target's controller, split damage, hideaway, reveal-until-a-land, free permanents from hand, Auras that blank a creature (`grants.blank`: loses keywords, triggers, activated and mana abilities, becomes 3/3), "hexproof while untapped", and the greatest mana value among your commanders.

Known approximations: Collective Resistance (escalate) lets you pick only one mode. Hulking Raptor is a mana creature that taps for {G}{G} rather than adding mana at the start of the main phase (attacking with it loses the mana). Rishkar's Expertise, hideaway and Loot put permanents onto the battlefield instead of casting them (no cast triggers; hideaway only hides a permanent card). Ram Through and Monstrous Onslaught use your strongest creature and split the damage themselves instead of asking for targets. Ezuri's Predation makes each Beast fight one creature at once. Elder Gargaroth picks its mode by a simple rule (draw while the hand is small, gain life when low, else a Beast). Kenrith's Transformation does not turn the creature green or give it the Elk type. Unnatural Growth and Surrak's haste are applied as triggers at the start of combat. Bots do not use Scavenger Grounds, Witch's Clinic, Rhonas's pump, Ooze, Loot or Mosswort Bridge.

### Foundations Commander decks (round 6): Reign of Dragons is 100%

All five Foundations Commander decks now have no unsupported card, so every other precon unlocks in the app. Fully supported cards overall: 943 of 6,586.

Engine additions: cards exiled face up that can be played later (`GameObject.impulse`: until this turn or your next turn; lands and spells; Count on Luck, Outpost Siege, Atsushi, Dragonhawk, Parapet Thrasher), casting from the top of the library (Thundermane Dragon), additional combat phases (`GameState.extraCombats`, Hellkite Charger, Scourge of the Throne), dethrone, Myriad token copies, putting a creature onto the battlefield attacking (Minion of the Mighty), Sagas with read ahead (The Elder Dragon War), celebration and until-end-of-turn type and base-stat changes (Goddric, Nogi, Sarkhan), temporary copies (Cursed Mirror), discover and free casts (Hit the Mother Lode, Breaching Dragonstorm), triggers that work from the graveyard (Spit Flame) and effects from it (Anger), targeting punishment (Thunderbreak Regent), the lieutenant bonus, Dragon-only mana (`anyFor`, `only`, `hasteDragon`) and the per-turn damage counter used by Spinerock Knoll.

Known approximations: Hit the Mother Lode and Breaching Dragonstorm put a permanent onto the battlefield without casting it (as hideaway does) and cast an instant or sorcery with an automatic target; Read ahead picks its chapter by a simple rule (chapter I when opponents have many more creatures, otherwise chapter III); Mana Geyser untaps your lands instead of adding mana (the engine has no mana pool), and Leyline Tyrant's "keep unspent red mana" is a no-op for the same reason; Orb of Dragonkind taps for one Dragon-only mana (its {1} cost makes the net gain the same); Haven of the Spirit Dragon makes any colour only for Dragon creature spells; Cursed Mirror copies the strongest creature when its power is 3 or more; Outpost Siege picks Dragons when you control three or more creatures, otherwise Khans; Parapet Thrasher and Atsushi pick the mode for you and Thrasher can repeat a mode in one turn; Drakuseth hits the lowest-life opponents with the 3-damage part; Thunderbreak Regent's damage is dealt as the spell is cast; Spinerock Knoll counts life loss as damage; Scourge of Valkas, Dragon Tempest and similar triggers pick their own target.

### Player choices and device checks (round 7)

Casting a permanent that asks for a creature type now offers one Cast action per type (the eight most common in your cards, the engine's own pick first; `Cast.choose`), and a sacrifice cost offers one Activate action per creature you could sacrifice (`Activate.sac`, least valuable first, so bots behave as before). The card sheet lists them as "name Goblin" and "sacrifice Elf (1/1)". Still automatic: the Outpost Siege mode, colour choices, and "each player sacrifices" effects where you are the victim.

The browser tests now also run at Samsung Galaxy A55 sizes (384x824 portrait, 824x384 landscape) and a 360x640 phone: no horizontal overflow, the action button and hand on screen, the opponent hand fan not covering the seat switcher, and the card sheet inside the screen.

## Round 8 – table readability

- Board is two rows per side: creatures and planeswalkers first, then artifacts and enchantments; lands stay in a pile.
- Tokens stack by name and state (new/sick vs ready, tapped, counters, damage, combat role) with a ×N badge.
- The view follows the bot whose turn it is. A combat banner names attacker, defender and blockers; tiles carry ⚔/🛡 target labels.
- Cast options are labelled (flashback, kicked, gift, alternate cost, from exile/top/graveyard).

## Round 9 – phone feedback

- The opponent's half mirrors ours (creatures next to the middle of the table).
- Targeted spell options in the card sheet are grouped by who controls the target and its type.
- Image loader retries rate limits and network blips, remembers 404s, and finds tokens on Scryfall by exact name.
- A dimmed "Game over" modal offers replay link, new game and view board.

## Round 10 – discards and token art

- Discards are chosen by the discarding player. `askDiscard` queues `{ player, n, draw?, endTurn? }` on `GameState.discards`; while the queue is not empty, `settle` stops and `legalActions` offers only `Discard` actions to that player (the engine's own pick first, so bots that take the first option play as before). Covers hand size at cleanup (the turn ends once done), discard effects, rummage (draws after the choice), loot-everyone, discard costs and extra discard costs. With no real choice (hand no bigger than the count) cards go at once. Still automatic: Thirst for Discovery style "discard two unless you discard an artifact".
- State-based actions now exile any card that comes back to a player who has already lost (a delayed return could put one on their battlefield).
- Token art comes from a Scryfall search (`!"Name" t:token`), picking the printing whose shown face matches the name, kind, power/toughness and colours. The exact-name lookup was dropped: it returns double-faced tokens showing a different token on the front (Treasure showed a Dinosaur).

## Round 11 – modal triggers and the creature view

- "Choose one" triggers (Atsushi, Parapet Thrasher, Elder Gargaroth style `pickOne`) are chosen by their controller as the trigger goes on the stack, as the rules say. `flushPending` queues the item id on `GameState.modeAsks`; `settle` stops and `legalActions` offers `ChooseMode` actions (engine's estimate first, so bots play as before); the choice is stored as `StackItem.mode`. The UI opens a "choose one" sheet labelled with the card's own bullet lines. Spells already offered one Cast action per mode (and per pair for "choose two"). Still not enforced: Parapet Thrasher's "one that hasn't been chosen this turn".
- The card sheet has an "On the battlefield" view: current power/toughness, where it comes from (printed, counters, each attached Aura or Equipment, until end of turn, other effects), keywords including gained ones, tapped/sick/stun flags, and links between a permanent and what is attached to it (`src/ui/status.ts`).
- Auras and Equipment are drawn tucked under the permanent they are attached to instead of in the artifacts and enchantments row.

## Round 12 – simpler home screen and a sidebar

- Home screen: a large "Your deck" card (commander art, colours, coverage; tap to change), one Opponents card (three tappable rows, 🎲 shuffle, Normal/Smart bots), a sticky Start game button and a one-line Fan Content footer. A "Game in progress · Continue" card appears when a game was left unfinished.
- Deck choice moved to a full-screen picker (`src/ui/DeckPicker.svelte`) with two tabs, Precons (the five Foundations Commander decks featured first) and Practice, plus search.
- Sidebar menu (`src/ui/Sidebar.svelte`, ☰ or a swipe from the left edge): Continue game, Update precons, Share my deck, Download card images, game speed, Share app, About and licences (the full Fan Content Policy notice). Closes on the scrim, ✕, Escape, back or a swipe to the left.
- The game in progress is saved to localStorage (config and actions, every two seconds and when the page is hidden) and replayed exactly to continue; it is dropped once the game ends or the decks no longer exist.

## Round 13 – why a card can't be played, command zone, life changes

- `explainUnavailable(state, player, cardId)` lists why each play of a card is not offered right now: not your priority, wrong phase or stack not empty, not enough mana (cost against untapped mana sources), tapped, summoning sick, crew or loyalty limits, missing sacrifice fodder, too few cards to discard, a land already played, no legal target. The card sheet shows these reasons instead of "Nothing to do".
- "You may discard" effects (rummage, Bitter Reunion, Hazoret's Monument style) are optional: `PendingDiscard.optional` adds a `DeclineDiscard` action (offered last, so bots behave as before) and the UI shows a "Don't discard" button.
- Commanders show a 👑 badge on the battlefield. Each board has a command zone next to the lands showing the commander, its tax and a glow when it can be cast; the commander left the hand fan.
- Board tiles colour power/toughness green when raised and red when lowered from the printed values.
- Every life change floats a "-N" / "+N" over the player's avatar or life badge (combat, effects, life loss and gain).

## Round 14 – token names and creature types in lords

- "1/1 colorless Thopter artifact creature token" makes an artifact Thopter (was a creature named "Thopter artifact", so no art and not an artifact). Same for Servo, Myr, Construct and other artifact tokens.
- Triggers that happened before a hand-size discard go on the stack before the player chooses.
- Plural creature types: Zombies, Faeries, Elves, Dwarves, Wolves, Heroes, Pegasus, Oxen and others singularise correctly ("Other Zombies you control" used to look for "Zomby").
- Lord lines whose leading word is a colour or "Colorless"/"Commander" use the matching filter (Bad Moon, Forsaken Monument, Bastion Protector). Words that are not creature types ("Attacking", "Legendary", "Historic", "Enchantment") flag the card instead of silently matching nothing; a data test checks every type a supported card refers to exists.
- Ability labels name the creature type ("all Zombies gain menace until end of turn").

## Round 15 – Limit Break (FINAL FANTASY VII) at 100%, and player choices

Limit Break (Cloud, Ex-SOLDIER) has no unsupported card and joins the library test that plays a game with zero flagged cards. Other cards that became supported on the way: Melee creatures, Ninja of the Deep Hours, Brotherhood Vertibird, Filigree Attendant.

Engine additions: shroud, nonbasic landwalk, Equipment-matters statics (base stats, lost keywords, minimum blocker power, mana for the equipped creature, free and cheaper equip, equipped-creature-dies triggers), painlands, Exotic Orchard, Spire of Industry, Path of Ancestry, reveal lands, Tiered and overload as costed modes, foretell (special action, cast from exile on a later turn), convoke, phasing, damage prevention for a player, Decimate, control change (`GameObject.realOwner`: the permanent moves to the new controller and goes back when it leaves or the control ends), ninjutsu (after blocks the attacking player gets one window when they can use it), creature Sagas (lore kept apart from +1/+1 counters), cell counters, power-only dynamic stats, ward for other artifacts, "you win the game", and "until you exile another card with this" (Furious Rise). Combat-damage triggers now resolve before the combat phase ends, so "there is an additional combat phase after this phase" works.

Player choices: triggered abilities with a target now ask their controller when there is more than one legal target (`GameState.targetAsks`, `ChooseTarget`; the engine's pick is listed first, so bots behave as before). Crew lists each set of creatures that is just enough (`Activate.crew`, the engine's pick first). Bite spells let you choose which of your creatures deals the damage (`Cast.with`), and Bite Down can target planeswalkers. Scrapshooter targets only opponents' artifacts and enchantments.

UI: basic lands stack by name and all nonbasic lands share one pile (tap it to see each); each stack shows how many are untapped, and a mana bar shows the mana you can make now (total and per colour). Life-change floats no longer replay when you switch to another opponent.

Known approximations: filter lands and "{1}, {T}: add two" lands act as dual lands making one mana; phasing is "can't attack or block, indestructible and shroud until your next turn"; Zack Fair moves an attached Equipment; Path of Ancestry scries as the spell is cast; Summon: Kujata's targets are picked by the engine (it burns the creatures it can kill, and stops the biggest blockers); its discard uses the normal discard choice and the damage happens with the discard; Sephiroth only puts cell counters on creatures; Yuffie steals only opponents' noncreature artifacts and attaches your best unattached Equipment; Avalanche of Sector 7 counts mana abilities of artifacts with a printed mana ability.

## Round 16 – phone feedback

- Tapping a land in your hand opens its preview (with "Play as land") instead of playing it at once.
- Land stacks are split into untapped and tapped stacks (the tapped one is turned sideways and labelled), untapped first.
- Opponents' graveyard and exile: the button on their side reads "Gy N · Exile N", and their library pile opens the same sheet.
- A creature that "attacks each combat if able" (Darksteel Juggernaut) no longer looks like a hang: the action bar says it must attack and opens its card to choose whom.

## Round 17 – version, mulligan, stack preview, attack animation

- The app version (`0.N.0`, from `package.json` through Vite's `__APP_VERSION__`) is shown on the landing page and in the game menu. Each revision (PR) adds 1 to N, counting on from 0.60.0 rather than using the PR number.
- Opening hand: before turn 1 you see your 7 cards and choose Keep or Mulligan (`GameState.mulligan`, `GameConfig.chooseMulligan`, actions `Keep`, `Mulligan`, `PutBack`). The first mulligan is free; after N mulligans in total you keep 7 and put N - 1 cards on the bottom of your library (then it is shuffled). Bots and the simulator keep the old automatic mulligan.
- Tapping any stack (tokens, basic lands, the nonbasic land pile) shows "In this stack (n)" at the top of the card sheet; each mini card previews that card. This replaces the old nonbasic lands sheet.
- Combat damage is animated: before the damage is shown, each attacker lunges in turn at its blocker or at the player it attacks (skipped at instant speed, in replays and with reduced motion).

## Round 18 – sacrifice choice

- "Each player (or each opponent) sacrifices a creature of their choice" (Fleshbag Marauder and others) now asks each player with more creatures than they must sacrifice which ones go (`GameState.sacrifices`, action `SacrificeChoice`). Players with no real choice lose theirs at once. The engine's own pick (least valuable creature) is listed first, so bots behave as before. In the app the action bar says to sacrifice, your creatures are highlighted, and each one's card offers "Sacrifice this creature".

## Round 19 – tap choices, manual mana, stack previews

- Sephara's alternative cost ("tap four untapped creatures you control with flying") lets the caster choose which flyers tap when they have more than four (`GameState.tapAsks`, action `TapChoice`; bots take the engine's pick).
- Manual mana: tap a land (or any mana source) and choose "Tap for {X}". The mana goes to a pool (`Player.pool`), is spent before other sources, and empties when the step changes. `TapMana` is validated by `manaActions`, not listed by `legalActions`, so bots and simulations never tap mana they do not use. The mana bar shows the pool.
- The stack shows each item as a mini card with its target; tapping it opens the card with "On the stack · targets X". Permanents targeted by something on the stack are highlighted.
- The app no longer auto-passes over another player's targeted spell, or anything aimed at you or yours, so you see removal and counterspells before they resolve.
- A counterspell that resolves lunges at the spell it counters, which flashes red with "Countered" and fades away.

## Round 20 – Grasp of Fate choice, mulligan preview, mode labels

- Grasp of Fate ("for each opponent, exile up to one target nonland permanent that player controls until ~ leaves the battlefield") lets its controller choose, per opponent, which permanent to exile or none (`GameState.holdAsks`, `HoldChoice`; bots take the engine's pick, the most valuable permanent).
- Cards exiled until a permanent leaves (`heldBy`) are drawn tucked under that permanent, like Auras, marked "exiled"; its card lists them.
- Mulligan put-back: tap a card to preview it, mark "Put this back", and confirm "Put back n/N" once exactly N are chosen (after N mulligans, N - 1 cards go back).
- Pump effects that only grant keywords read "gains indestructible until end of turn" (not "+0/+0"), and modal spells' cast buttons use the card's own bullet text.

## Round 21 – Decimate targets, shorter land column

- Decimate: when cast, its caster chooses the target artifact, creature, enchantment and land in turn (`GameState.pickAsks`, `PickTarget`; the choices are stored in `StackItem.picks`). Only choices that still leave a legal target for every remaining kind are offered, and castability now checks that the four can be different permanents. Bots take the engine's pick. The stack shows the chosen targets and they are highlighted; the card says why it cannot be cast when a kind is missing.
- Basic lands of one name are a single stack again (its note says how many are "used", i.e. tapped; the stack turns sideways when all are tapped), so the land column is shorter and the command zone no longer covers the nonbasic lands. The nonbasic pile stays split into untapped and tapped.

## Round 22 – choose the land a search finds

- Every "search your library for a land" effect (`ramp`: Evolving Wilds, Cultivate, Rampant Growth and others) now lets the player choose each land by name, or find nothing (`GameState.searchAsks`, `SearchChoice`). Lands go to the battlefield first, then to the hand (Cultivate), and the library is shuffled when the search ends. Bots take the engine's pick (the colour they have least of), as before. Triggers from lands already found (landfall) go on the stack before the next choice.
- The land column is now two buttons, "Basic ×N" and "Nonbasic ×N" (with how many are used), above the command zone, so lands never spill under it. Each opens a land view: every land with its tapped state, the Auras on it, and "Tap W"-style buttons that tap it for mana (your lands only); a land opens its card with the stack strip.

## Round 23 – Counter Blitz, batch 1: counter foundations

- Card filters can ask for counters (`CardFilter.counters`: `any`, `plus` for +1/+1 counters, or `none`; stun, loyalty, cell and lore counters count as "any"). `addCounters` now applies Hardened Scales (`CardDef.extraCounter`, your creatures only) and records the turn a player put a counter on a creature (`Player.counterTurn`, the `putCounter` trigger condition).
- New trigger kinds: `youAttack` (you attack with one or more creatures) and `youSacrifice` (a permanent you sacrifice as a cost, filtered by subtype: Clues). End step triggers can say `who: 'any'` (each end step). Path to Exile's search is made by the exiled creature's controller (`ramp.forTarget`).
- 14 of Counter Blitz's 59 unsupported cards now work: Chocobo Knights, Lord Jyscal Guado, Sphere Grid, Damning Verdict, Inexorable Tide, Hardened Scales, Tireless Tracker, Grateful Apparition, Path to Exile, Duskshell Crawler, Farseek, Inspiring Call, Three Visits and Bred for the Hunt (24 more cards across all decks).

## Round 24 – Blade Beam targets

- Cloud's Limit Break, Blade Beam mode ("destroy any number of target tapped creatures with different controllers"): when cast, its caster chooses up to one tapped creature for each player who has one, opponents first and their own creatures last, or none for that player (`PickKind` `tapped:N`, an optional pick; `PickTarget` with no id). The choices go to `StackItem.picks` and only those creatures are destroyed (if still tapped). Bots take each opponent's best tapped creature and none of their own, as before. The card sheet has a "None" button.

## Round 25 – Cultivate placing, search previews, scry choices

- Searches that put some lands onto the battlefield and some into the hand (Cultivate, Kodama's Reach) now work in two steps, as the card reads: the player finds the lands first (`PendingSearch.found`; "Stop searching" ends early), then chooses which goes onto the battlefield (`placing`). With two lands of one name, or a single land found, there is nothing to place and it happens at once.
- Every card in the search, scry and target sheets can be tapped to open its full card view; closing it goes back to the choice.
- Scry and surveil are the player's choice (`GameState.scryAsks`, `ScryChoice {id, top}`): each card goes on top or on the bottom (graveyard for surveil), and the first card kept ends up on top. The rest of the ability waits for the choice (`PendingScry.resume`; `runAbility` can start from a later effect). Cait Sith's trigger is now scry 1 then its exile effect, and the scry from Dragon ancestry mana is a choice too. Bots take the engine's old rule.

## Round 26 – equip labels, Cloud's Equipment choice, Zack Fair text

- Equip buttons name their cost, and the restriction when there is one: Wrecking Ball Arm shows "Equip legendary creature {3} → …" and "Equip {7} → …" instead of two identical "Equip" buttons. This applies to every Equipment.
- Cloud, Ex-SOLDIER's enter trigger targets the Equipment to attach (`attachTargetToSelf`, target `ownPermanent` filtered to Equipment): with more than one, his controller chooses (`targetAsks`); bots take the engine's pick.
- Zack Fair's button reads as a sentence: "Pay 1, sacrifice Zack Fair: Cloud gains indestructible this turn and gets Zack Fair's counters and Equipment".

## Round 27 – choose the Soldiers, cancel attacks and blocks, turn watermark

- "A +1/+1 counter on each of up to N creatures" (SOLDIER Military Program's Soldiers, and `countersUpTo2`) is the player's choice when there are more creatures than N (`GameState.upToAsks`, `UpToChoice {id?}`; no id stops early). The rest of the ability waits, as for scry. Bots take the engine's pick (the best creatures).
- Declared attackers and blocks can be taken back until attacks or blocks are done (`Unattack`, `Unblock`), which also lets the player change whom a creature attacks or which attacker it blocks. These are listed by `undoActions` and kept out of `legalActions`, so bots never undo. An attack whose tax was paid, or a block that paid a tax or fired a block trigger, cannot be taken back. The card sheet has "Cancel attack" / "Cancel block", and the footer "Cancel attacks".
- The battlefield shows whose turn it is ("Your turn", "Bot 2's turn") as a faint watermark behind the cards.
- Spells and abilities keep their target choice on the card sheet: each target is its own button, so nothing is committed until one is tapped.

## Round 28 – modal spells: tick the card's options, then Cast

- Every modal spell lists its bullet lines as options on the card sheet, and the player confirms with Cast: "choose one" (and tiered spells) tick one, "choose two" (Austere Command) tick two, "choose one or more" tick any number. The ticked set maps to the engine's mode index (choose two: pairs in order 1+2, 1+3, ..., 3+4; one or more: option k is the set whose bits are k + 1). A mode with no legal target is greyed out; with targets, there is one Cast button per target. "Choose one" triggers use the same list with a Confirm button.
- "Choose one or more" is built for spells whose modes need no target (`spell.pick: 'any'`; with targets it stays "choose one"). New effect `exileAllTypes` ("exile all creatures"), so Farewell, Final Judgment and False Prophet now compile.
- Generated texts for destroy-all effects are clearer ("destroy all artifacts", "destroy all creatures with mana value 3 or less").

## Round 29 – Kujata's targets, one target list per ability

- Summon: Kujata's chapters I ("3 damage to each of up to two target creatures") and II ("up to three target creatures can't block") are the player's choice: any targetable creatures, not only the engine's pick (`burnBest` / `noBlockBest` now push an `upToAsks` entry with `what: 'damage' | 'noBlock'`). `PendingUpTo.best` is the engine's pick: bots take those, then stop.
- The "up to N" sheet (Soldiers, Kujata) ticks creatures and confirms, like the mode picker; opponents' creatures show their owner.
- An activated ability with several targets (Zack Fair) is shown once, with a list of targets to tick and an "Activate → target" button, instead of one long button per target.
- The phone e2e test player ticks the first option of a mode or target picker before confirming.
- Ninjutsu is offered in the app: in the attacking player's window after blocks the footer reads "No ninjutsu", the ninja in hand lights up, and its card sheet has "Ninjutsu {cost}: return <attacker> to your hand; <ninja> enters tapped and attacking <player>" (the engine had it, but the card sheet never listed `Ninjutsu` actions).
- The stack shows what each trigger or activated ability does ("Trigger: Whenever an opponent draws a card, that player loses 1 life."): the card's own sentence when its trigger or ability lines line up with the compiled ones (matched by the shared effects list), else the generated text.

## Round 30 – foretold cards on the board, graveyard and exile apart

- Foretold cards are shown in their owner's artifacts-and-enchantments row with a "Foretold" tag: face up for you (tap to cast it for its foretell cost; it lights up when you can), face down for opponents. They are still in exile in the engine.
- Each half of the board has two buttons, "Graveyard N" and "Exile N", each opening only that zone (the library pile still opens both).

## Round 31 – Counter Blitz batch 2

Eleven more Counter Blitz cards (32 of the deck's 93 cards are still flagged), plus six other cards that use the same rules (Banisher Priest, Faith Unbroken, Triskelion, Spike Feeder, Deathbringer Thoctar, Steelbane Hydra).

- Shield counters (`GameObject.shield`, a 🛡 badge on the tile): a destroy effect removes one instead (`savedFromDestroy`, used by every destroy effect), and new damage on a creature with one is undone in the state-based check and one is removed. Approximation: lifelink and "deals damage" triggers from that damage still happen. Protection Magic puts them on up to three creatures of the caster's choice (`shieldUpTo`).
- "Up to N target creatures" counters: `supportUpTo {count, own?, other?}` goes through the up-to sheet (any targetable creature unless `own`; `other` excludes the source; with only your own creatures and no more than N of them, all get one without asking). Support N, Generous Patron (also `youCounterOpp`: draws when you put counters on a creature you don't control), Summon: Ixion chapters II and III.
- `exileHeld`: exile the target until the source leaves (Summon: Ixion chapter I, Banisher Priest); the compiler sets `holdsExile` on any card that uses it.
- Costs that remove a counter from another permanent you control (`removeCounterFrom: 'nonland' | 'any'`, `Activate.from` names it; stun counters go first): O'aka, Scholar of New Horizons (`scholarPlains`). "Remove a +1/+1 counter from ~" as a cost (Walking Ballista).
- {X}{X} costs (`CardDef.xTimes`): Walking Ballista. "Enters with two/three +1/+1 counters".
- Death triggers can carry the creature's last counters or power as X (`Trigger.lastKnown`): Chasm Skulker's Squids (new keyword `islandwalk`), Rampant Rejuvenator's basics.
- Evolve (`Trigger.evolve` on a creatureEtb trigger), `countersAdded` once per counter (`perCounter`: Fathom Mage), mana per +1/+1 counter (`ManaSource.perCounter`: Gyre Sage), Bane of Progress (`destroyAllTypes.selfCounters`).

## Round 32 – player choices: X, Thirst for Knowledge, Duplicant; land plays shown

- **Choosing X**: legalActions still offers only the largest affordable X (what bots cast); `xActions(state, player)` lists every smaller X down to 1, and applyAction accepts them. The card sheet has an X stepper (−/+, `x-pick`), starting at the largest X.
- **Thirst for Knowledge**: the player discards one artifact card or any two cards (`PendingDiscard.artifactEnds`: an artifact as the first discard ends it). The engine's own pick (listed first) is still a cheap artifact alone.
- **Duplicant**:
  - It copies `dynamicPT` too, so a creature whose power and toughness come from its rules text (Soulless One, printed */* and stored as 0/0) no longer makes it a 0/0 that dies at once.
  - The exiled card gets `imprintedOn` and is shown under Duplicant like a held card. When Duplicant leaves, the card stays in its owner's exile.
  - "You may": triggers with `mayTarget` always ask, and `DeclineTarget` chooses no target ("Choose no target" in the target sheet). The engine declines rather than exile one of its own creatures.
- **Land plays** show in the stack box for a moment ("Land played", display only: lands don't use the stack and can't be responded to).

## Round 33 – Counter Blitz batch 3

Fifteen more Counter Blitz cards: Lulu, Rikku, Shelinda, Wakka, Maester Seymour, Tromell, Path of Discovery, Forgotten Ancient, Incubation Druid, Everflowing Chalice, Forge of Heroes, Nesting Grounds, Together Forever, Luminous Broodmoth, Gatta and Luzzu.

- New triggers: `oppAttacksYou` (once per combat; Lulu stuns a chosen attacker via target `creatureAttackingYou`), `youCounterCreature` (Rikku: that creature can't be blocked this turn). End step `cond.selfCountered` (a counter was put on the source this turn: `GameObject.counteredTurn`).
- Moving counters: `takeCounter` / `giveCounter` know the counter kinds (`CounterKind`). Nesting Grounds and Rikku's Steal remove the counter as the ability is activated (`Activate.from`, `removeCounterFrom: 'any' | 'oppCreature'`) and `addMovedCounter` puts the same kind on the target: a +1/+1 counter first when it goes to your own permanent, a stun counter first when it goes to an opponent's. Approximation: the counter is removed even if the target becomes illegal.
- Explore (`explore`: a land on top goes to hand; otherwise a +1/+1 counter, then the player keeps the card on top or puts it in the graveyard), monstrosity counting counters (`monstrosityCounters`, `GameObject.monstrous`), adapt, Shelinda, Maester Seymour (`countersByPower`, target `otherOwnCreature`), Tromell (`enterBonus` on nontoken creatures; `proliferateEntered` uses `GameObject.enteredTurn`).
- Forgotten Ancient moves its counters at upkeep through the up-to sheet (`what: 'move'`, one counter per chosen creature; the engine keeps them). Wakka chooses the artifact to destroy the same way (`what: 'destroy'`).
- Mana: `ownLandColors` and `tripleIfCounter` (Incubation Druid); Everflowing Chalice's multikicker {2} works as {X}{X} with X charge counters (`xTimes: 2`, `xCounters`) and taps for {C} per counter.
- Forge of Heroes: `CardFilter.enteredThisTurn` on a commander target.
- Together Forever (`markReturn`: it returns to its owner's hand if it dies this turn), Luminous Broodmoth (`broodmoth`: back with a flying counter, `GameObject.counterKeywords`), Gatta and Luzzu (`damageToCounters`: damage this turn becomes +1/+1 counters; like shield counters, checked after the damage is marked, so lifelink and damage triggers still happen).
- The fuzz test's time limit is now 90 s (it takes about 30 s on a slow machine).

## Round 34 – Counter Blitz batch 4

Thirteen more Counter Blitz cards: Auron, Summoner's Sending, Blitzball Stadium, Summon: Yojimbo, Summon: Valefor, Summon: Magus Sisters, Yuna's Decision, Yuna's Whistle, Collective Effort, Endless Detour, Fight Rigging, Promise of Loyalty, Resourceful Defense.

- Auron: two attack triggers. The counter resolves first, then `exileHeldWeaker` (target `defenderCreatureWeaker`) exiles the creature until Auron leaves, if its power is still less than Auron's.
- Summoner's Sending (`sending`), Blitzball Stadium:
  - support X uses the X paid (`GameObject.xPaid`, `supportUpTo.countX`);
  - `goForGoal`: unblockable, and draws per kind of counter on combat damage to a player, `GameObject.goalTurn`.
- Creature Sagas:
  - Yojimbo: target `oppArtEnchTapped`; `yojimboTax` (`Player.yojimboUntil`: {2} per attacker until your next turn, added in `attackTaxOn`); `yojimboTreasure`.
  - Valefor: `bounceGreatestMv`. Each opponent's choice among tied creatures is made by the engine; it returns their least valuable one.
  - Magus Sisters: `magusRandom`. The mode comes from the seeded RNG; the player chooses the creature through the up-to sheet, with `what: 'fight'` for the fight and `gain` for Defense!.
- Up-to sheet kinds:
  - `sacrifice`: Yuna's Decision. It draws, then offers a creature card and a land card from the hand (`what: 'toBattlefield'`, `zone: 'hand'`).
  - `toHand`: return up to two permanent cards from the graveyard (`zone: 'graveyard'`).
  - `keep`: Promise of Loyalty. Each player, starting with the caster, keeps one creature; it gets `GameObject.vowFor` and can't attack that player.
- Yuna's Whistle (`whistle`), Collective Effort:
  - modes `powerCreature` and `countersPlayer`;
  - escalate still plays as "choose one", like other "one or more" spells with targets.
- Endless Detour: target `detour`, which can be a spell, a nonland permanent or a card in a graveyard. The owner then chooses top or bottom through a one-card scry.
- Fight Rigging: `playHiddenIfPower`. An instant or sorcery hidden card stays exiled.
- Resourceful Defense:
  - the leaves trigger carries the count of +1/+1 counters as X (`countersX`);
  - `{4}{W}` moves every counter of the permanent chosen at activation (`removeCounterFrom: 'ownAll'`, `moveAllCounters`).

## Round 35 – Counter Blitz batch 5: the deck is 100%

Tidus, Yuna, Kimahri, Sin and Altered Ego finish the Counter Blitz precon. It has no unsupported cards and is in the library test's 100% list.

- Tidus:
  - at combat the player may move a counter between two of their creatures (up-to `what: 'moveFrom'`, then `'move'`, which now moves any counter kind);
  - Cheer: `combatDamage` with `once`, `oncePerTurn` and `filter.counters`.
- Yuna:
  - Grand Summon: mana with `grandSummon` sets `Player.grandSummon`; the next creature spell cast that turn gets `GameObject.bonusCounters`;
  - a `permLeaves` trigger with `cond.toGraveyard`; `countersX` now counts every counter kind on the permanent that left.
- Copies: `becomeCopy` replaces `def` and keeps `baseDef`, which is restored when the permanent leaves.
  - Kimahri keeps its name, gains vigilance and keeps its own copy trigger. The copy is offered through the up-to sheet (`what: 'copy'`, `keepName`).
  - Altered Ego (`enterAsCopy`) asks as it resolves. `GameObject.copyPending` keeps state-based actions off it until the player chooses. A copied creature's enter triggers then happen, and a copied creature Saga starts at chapter I.
- Sin:
  - `sinDrain` removes all counters from the chosen permanents (`what: 'drain'`); the engine picks opponents' permanents and your own permanents that carry only stun counters. Approximation: this happens as an enter trigger, not as a replacement effect.
  - When it dies its counters go to your creature and `tuckSelf` shuffles it into the library. With no target, the whole trigger is removed, as the rules say.

## Round 36 – Duplicate precons left out

`scripts/build-data.ts` lists each set of commanders and cards once, so the deck list shows 178 precons instead of 206.
- Collector's Editions (20): exactly the same cards as their regular decks; only the printings differ.
- Commander Anthology reprints (8: CMA in 2017, CM2 in 2018): reprints of older decks.
- The regular deck is kept over its Collector's Edition, and the first release over a reprint.
- A library test checks that no shipped precon repeats another's cards.

## Round 37 – Destroy, exile and wipe animations

Display only (`src/ui/fx.ts`): `leavingPermanents(prev, next)` compares two game states.
- A permanent that left the battlefield for a graveyard, the command zone or nowhere (a token) is destroyed. It shatters: four jagged shards flash red, shake and fly apart.
- One that went to exile dissolves: it glows white, rises and blurs away.
- Bounces to hand or library and control changes are not animated.
- Three or more leaving at once (`WIPE_AT`) is a wipe:
  - a band of light crosses the table, red when most were destroyed and pale blue when most were exiled;
  - each card breaks as the band reaches it;
  - two targets go one shortly after the other.
- An opponent whose board is not on screen gets a flash on their seat tab.

How it plays:
- The effects use fixed-position ghost copies over the old board, with the spell that did it still on the stack. The new board and any triggers show once they finish.
- Nothing is animated at instant speed, in replays or with reduced motion.
- A time limit clears any leftover ghosts, so an effect can never hold the game up.


## Round 38 – Draconic Destruction at 100%

Atarka, World Render's Starter Commander deck: its 27 flagged cards now compile, so every non-basic card in it is implemented.
- Attack and damage triggers:
  - Atarka gives an attacking Dragon double strike (`subjectKeyword`).
  - Flameblast Dragon asks its controller for X: an up-to choice with `what: 'payX'`, `UpToChoice.x`. The engine suggests just enough X to kill a creature, or everything at a player; the card sheet has an X stepper and "Don't pay".
  - Mordant Dragon deals its combat damage again to up to one creature the damaged player controls, chosen (`damageUpToX`).
  - Dream Pillager exiles that many cards, which can be cast this turn (`impulse` with `byTrigger`, `spellsOnly`).
  - Dragon Mage and Runehorn Hellkite (from the graveyard, exiling itself: `Activated.exileSelf`) wheel everyone (`wheel`).
  - Savage Ventmaw's mana lasts the whole turn (`Player.pool.allTurn`).
- Choices for other players: Demanding Dragon's target opponent picks a creature to sacrifice or takes 5 damage (`what: 'punish'`). Loaming Shaman picks the cards a player shuffles back from their graveyard (`what: 'shuffleIn'`, `zoneOf`).
- Fights:
  - Foe-Razer Regent and Frontier Siege (Dragons) fight a target (`fightTarget`).
  - Primal Might pumps by X, then fights up to one creature, chosen (`fightUpTo`).
  - Fights go through one `fight()` helper. Foe-Razer Regent (`fightBonus`) gives each fighter two counters at the next end step (`endCounters`).
- Becoming a creature: Sarkhan, the Dragonspeaker's +1 and Atarka Monument (`animate`, `GameObject.animated`, cleared at end of turn; `isCreature` honours it and the board shows its power and toughness). Sarkhan's −6 gives an emblem (`Player.emblems`): two more cards each draw step, discard your hand at your end step.
- Boast: "Boast — " abilities are marked `Activated.boast` and work only if the creature attacked this turn, once a turn. Dragonkin Berserker makes them {1} cheaper per Dragon (`boastDiscount`).
  - The attackers are recorded on the player (`Player.attacked`), not on each creature. Setting a new field on many objects mid-game gave them different shapes and made `cloneState` about four times slower.
- Others:
  - Akoum Hellkite (more damage for a Mountain);
  - Thundermaw Hellkite (pings and taps opponents' fliers);
  - Verix Bladewing (legendary Karox token);
  - Hoard-Smelter Dragon (`smelt`);
  - Frontier Siege (Khans): {G}{G} at the start of each main phase, new trigger `mainStart`;
  - Hunter's Prowess and Hunter's Insight: combat damage draws that many (`drawDmgTurn`);
  - Clan Defiance (targets `flyingCreature` and `nonflyingCreature`);
  - Harbinger of the Hunt (`sweep` with `other`);
  - Provoke the Trolls, Unleash Fury (`doublePower`), Drumhunter;
  - Talisman of Impulse and the other nine Talismans.

## Round 39 – Temur Roar at 100%, deck list tabs

Eshki Dragonclaw's Tarkir: Dragonstorm Commander deck: its 32 flagged cards now compile, so every non-basic card in it is implemented.
- Deck list: tabs "100%" (fully supported precons, Foundations first), "Not yet" (sorted by coverage, highest first) and "Practice". It opens on the tab of the selected deck. Shuffle for bots picks only from 100% decks.
- Combat:
  - Goad (`goaded`; Vengeful Ancestor punishes goaded attackers with `goadedAttacks` triggers): a goaded creature must attack, and attacks someone other than its goader if it can.
  - Exert (Glorybringer: `exertSelf`): it doesn't untap during its controller's next untap step.
  - Protection from a colour (`CardDef.protection`): no targeting, blocking or combat damage from sources of that colour.
  - Territorial Hellkite attacks a random opponent (seeded) that it didn't attack in your last combat, or taps (`lastAttack`, `mustAttackP`).
  - Bots attack with a forced creature when they can't stop attacking (goad, Territorial Hellkite).
- Choices:
  - Divided damage (Skarrgan Hellkite, Dragonlord Atarka): `what: 'divide'`, `UpToChoice {id, x}` one target at a time, players as targets too. The card sheet has a stepper for each target and a Confirm button.
  - Ureni looks at the top eight and may put a Dragon onto the battlefield (`lookPut`, `what: 'fromTop'`); the rest go to the bottom in a random order.
  - Selvala's Stampede: each player votes wild or free, starting with the caster (`what: 'vote'`, `UpToChoice.x` 0 wild, 1 free; Vote wild / Vote free sheet). The caster then chooses the permanents from hand.
  - Hellkite Courser may put your commander onto the battlefield with haste until the next end step (`what: 'courser'`, `commandEnd`).
- Copies:
  - Deceptive Frostkite enters as a copy of your creature with power 4 or more, also a flying Dragon (`copyOf`, `CopyMods`).
  - Sarkhan, Soul Aflame may become a copy of an entering Dragon until end of turn, keeping its name (`mirrorSubject`, a temporary copy).
  - Will of the Temur: a token copy of a permanent as a 4/4 flying Dragon (`copyToken`), and/or the target player draws (`drawGreatestMv`); both modes only while you control a commander (`bothIfCommander`).
  - Reflections of Littjara copies permanent spells of the chosen type as tokens (`copySpell`; cast triggers now carry the spell, `PendingTrigger.spell`).
- Omens (Stormshriek Feral // Flush Out, Whirlwing Stormbrood // Dynamic Soar): MTGJSON deck files give only the creature face, so the omen halves are written in `OMENS` in compile.ts. `CardDef.omen`, cast with `Cast.omen`; the card becomes the omen while on the stack and is shuffled into its owner's library after it resolves.
- Harmonize (Zenith Festival): cast from the graveyard for {X}{R}{R}, tapping a creature to pay its power (`Cast.harmonize`), then exiled.
- Others:
  - Whirlwing Stormbrood: sorceries and Dragons as though they had flash (`flashForAny`).
  - Opportunistic Dragon steals a Human or artifact, which loses all abilities and can't attack or block (`stealMuted`, `heldMute`, applied in `recomputeGrants`).
  - Reality Shift: manifest (a face-down 2/2 that a creature card can turn face up for its mana cost).
  - Monstrosity, Riot, Kessig Wolf Run, Fellwar Stone, Temple of the Dragon Queen, Bountiful Landscape, Rapid Hybridization, Keiga, Gadrak, Broodcaller Scourge, Hammerhead Tyrant, Nesting Dragon.

## Round 40 – Draw and mill animations

- Draws: each drawn card flies face down from the player's library to their hand on a small arc. Your own new hand cards stay hidden until their card lands, then pop in. An opponent's card lands on their hand of backs when they are the opponent shown, else on their seat tab. Several cards at once show a "+N" badge over the library.
- Mills: each milled card leaves the library, turns face up on the way (showing its name), darkens and sinks into the graveyard pill, which glows purple; a "Mill N" badge rises over the library.
- At most five cards fly per player and move; the badge counts all of them. Nothing is shown during opening hands and mulligans, in replays, at instant speed or with reduced motion.
- Display only: `libraryMoves(prev, next)` in src/ui/fx.ts reads which cards left each library for a hand or a graveyard. `playLibraryMoves` doesn't hold the game up (unlike destroy and exile effects).

## Round 41 – Doom Prevails at 100% (engine and data only)

Doom Prevails (Marvel Super Heroes Commander, Doctor Doom) has no unsupported card. Fully supported cards overall: 1,202 to 1,264 of 6,586. No UI file changed except one-line effect texts in src/ui/describe.ts; every choice reuses a kind the UI already shows (targets with Decline, "choose one" modes, up-to choices, discards).

Engine additions:
- Discards as events: `Player.discarded` (this turn's cards), `youDiscard` triggers (`landOnly`, `eachCard`: one per card).
- Connive (`connive` effect, `connives` triggers). Syphon Mind. Mayhem (`CardDef.mayhem`, Cast `gy: 'mayhem'`).
- Life as X (`xLife`: Toxic Deluge). `shrinkAll`, `notChosen` filters (Kindred Dominance), first noncreature spell each turn (`firstNoncreature`).
- "For each opponent, up to one target ... that player controls" (`Trigger.perOpp`): one optional trigger per opponent, with `CardFilter.controller`. `CardFilter.or`.
- Non-read-ahead Sagas whose chapters are all supported (`PLAIN_SAGAS`: Kang Dynasty, Age of Ultron).
- Playing cards from other players' exile: `impulse.by`, `free`, `anyMana`, `handAfter`; a permanent cast or a land played that way enters under your control. `playFromExile` triggers (Klaw).
- Free casts now (`castFree`): miracle {0} (Molecule Man), suspend with time counters (`Player.suspended`: Kang Prime, Doom's Time Platform), Lady Loki.
- Unearth (Tri-Sentinel: exiled at end of turn or if it would leave). Temporary control until end of turn or the end of your next turn (`borrow`, `returnTurn2`). Goaded-damage triggers (Puppet Master). Combat damage aimed at the damaged player's permanents (`targetOfDamaged`: Stilt-Man).
- Enchant opponent (Archnemesis: `enchantedPlayer`, `attackEnchanted`). Graveyard triggers when your commander enters or attacks (Endless Ranks of HYDRA). Convoke creatures remembered on the stack (Lethal Scheme). Flash for the next spell of a chosen type (Progenitor's Icon). `firstMain` triggers (first main phase only).
- Short names like "Batroc" for "Batroc the Leaper" in rules text.

Practice decks are removed. With ten precons at 100%, the generated Practice decks are no longer needed, and they reshuffled every time more cards became supported. Tests and the simulator now use fully supported precons:
- the simulator's default pod: Calling All Angels, Keen Engineering, Wretched Ranks and Reign of Dragons;
- the unit tests: the first four 100% decks;
- the seeded browser tests: Reign of Dragons in all four seats.

The deck list's Practice tab now only holds decks the player made (`kind: 'practice'`, `custom-` ids).

Known approximations:
- "You may exile" discard triggers (Moonstone, Containment Construct, Currency Converter) always exile.
- Molecule Man's miracle always casts. Lady Loki always casts the card it finds.
- Cards that can't be cast free right away go to their owner's hand: Auras, X spells, and spells with no legal target.
- Glorious Purpose: the lands among the four go to your hand at once; spells not cast go there at end of turn.
- Killmonger's victim sacrifices its cheapest artifact. Batroc's targets are creatures only.
- Stilt-Man's "can't be sacrificed" is ignored.
- Multikicker is shown as X (the number of times kicked).

UI follow-ups (left for the UI work):
- A "with mayhem" label for Cast `gy: 'mayhem'`.
- The villainous choice reuses the punish up-to text ("sacrifice or take damage"); it should say "or lose 2 life and they draw two".
- Suspended cards and their time counters (`Player.suspended`), and which player an Archnemesis enchants.

## Round 42 – Revival Trance and Scions & Spellcraft at 100% (engine and data only)

All four Final Fantasy Commander decks are now fully supported: Revival Trance (Final Fantasy VI, Terra) and Scions & Spellcraft (Final Fantasy XIV, Y'shtola) join Limit Break and Counter Blitz. Fully supported cards overall: 1,264 to 1,380 of 6,586; fully supported precons: 10 to 12. No previously supported card's data changed. No UI file changed except one-line effect texts in src/ui/describe.ts.

Revival Trance (graveyard recursion):
- Undying, intimidate, "can't be blocked by creatures with greater power", blitz (also from the graveyard), pray (Locke: cast from other graveyards, once per group).
- Graveyard events: `gyEnter`, `gyLeave` triggers, `Player.gyLeftTurn` and `gyNew`; cards that are creatures only in the graveyard (`creatureIfGy`, `dormant` on the battlefield); `millOnTap` mana sources.
- Triggers when a permanent untaps, at your second main phase, when an opponent loses life, when an opponent's land enters, and at each opponent's end step (`who: 'opp'`, aimed at that player).
- Monarch jail (`jailedBy`, released by `setMonarch`), sacrifice at end step (`sacEnd`), temporary copies until end of turn (`copyEnd`).
- Character cards: Celes, Shadow, Setzer's Coin of Fate, Gogo, Strago, Kefka, Locke's Mug, Mog's dance, Umaro's throw, Valigarmanda, Espers, Tragic Arrogance, Archfiend of the Dross keep, Phoenix Down and Demolition Field.

Scions & Spellcraft (noncreature spells):
- Life loss is an event (`lifeLost`: `Player.lostTurn`, `oppLoseLife` triggers); `dragonHits` for Estinien.
- Second spell each turn (`Player.spellsTurn`: `secondSpellReduce`, `secondSpell` trigger condition), third draw each turn, attacks with N or more creatures or with a creature type.
- Cost changes: spells cast from the graveyard cost less (`gyReduce`), cost reduction when an opponent has 7+ cards in the graveyard (`selfReduceIf`), delve, alternative costs paid in life (`altCost.life`, `ifSubtype`: Snuff Out), impulse casts with a reduction (Urianger).
- Rebound (cast again at your next upkeep, with cast triggers), prowess and ward {N} in keyword lists, "Partner with" (tutor on entering).
- Adventures (Murderous Rider, Hypnotic Sprite, Hildibrand Manderville) in the omen table: the instant half goes to exile and the creature can be cast from there. Hildibrand's adventure can be cast from the graveyard after it dies (`advGyUntil`).
- Job select Equipment (a 1/1 Hero to attach to), Equipment that grows per its own counters (`perOwnCounter`), boosts other commanders (`otherCommanders`), Auras that remove abilities (`loseAll`) or goad (`goad`).
- Opposing creatures enter tapped (Authority of the Consuls), Coveted Jewel changes hands when its owner is attacked and an attacker is unblocked, Thancred guards a legendary permanent, Good King Mog copies tokens, Blue Mage's Cane copies an instant or sorcery from the defender's graveyard for {3}, Sublime Epiphany, Torrential Gearhulk, Rite of Replication kicked.
- `bounce` now returns any permanent, not only creatures. This also fixes Hammerhead Tyrant, whose target is any nonland permanent.
- `castEvents` (spell counts and "whenever you cast" triggers) is shared by the Cast action and rebound casts.

Known approximations (engine picks where no choice UI exists yet):
- ~~Celes's discard of any number of cards, Shadow and Rejoin's targets, Tragic Arrogance's kept permanents, Gearhulk-style picks, the wheel on Snort and Ruin Grinder, G'raha Tia's life payment (paid when you keep 15 or more life), Espers' pick, Coin of Fate's opponent.~~ Player choices since v0.62.0 (Round 50).
- Sublime Epiphany: "counter target activated or triggered ability" counters the top opposing ability (abilities on the stack can't be targeted).
- ~~Blue Mage's Cane copies the defender's most expensive instant or sorcery it can cast, paying {3} whenever it can.~~ ~~Dig Through Time keeps the best two cards by a simple score.~~ Player choices since v0.62.0.
- Archaeomancer's Map always puts a land onto the battlefield when it can.
- Fandaniel's opponents sacrifice when the life loss would be 6 or more or lethal (they choose through the punish up-to ask).

## Round 43 – Fix: the game stopped after confirming an up-to choice

A shared bug report (Doom Prevails against Counter Blitz, Tramplesaurus Rex and Wretched Ranks) stopped on turn 27, right after the player chose the creature to keep for a bot's Promise of Loyalty. The engine was fine: replayed in Node, the bots carried on. The up-to and divide-damage sheets in `Game.svelte` applied the choice without restarting the bot loop. They now call `advance()` after `refresh()`, like every other action. A browser test with a seeded Counter Blitz game (seed 3, 722 actions) covers it.

A search for more saves turned up an engine crash: a chosen token that is destroyed (Wakka destroying a Treasure) was named after it was gone. The names are now read before the choice is applied. A scenario test covers it.

## Round 44 – Wakanda Forever, Avengers Assemble and The Fantastic Four at 100% (engine and data only)

All four Marvel Super Heroes Commander decks are now fully supported: Wakanda Forever (Black Panther), Avengers Assemble (Captain America) and The Fantastic Four (Mister Fantastic) join Doom Prevails. Fully supported cards overall: 1,380 to 1,548 of 6,586; fully supported precons: 12 to 15. No previously supported card's data changed. No UI file changed except one-line effect texts in src/ui/describe.ts.

Wakanda Forever (artifacts, monarch, Vibranium):
- Vibranium tokens (`vibranium`, attached with `attachToken`), the monarch guard (Ramonda: `monarchGuard`), attackers need N creatures (`attackNeedsCreatures`), damage from opponents prevented (`preventFromOpp`), Divine Visitation, lands played from the graveyard (`landsFromGy`), cost reduced by an artifact's mana value, monstrous keywords, fast lands (`entersTappedOver`).
- Character cards: T'Challa, Okoye, Shuri, M'Baku, Dora Milaje, Panther Habit, Heart-Shaped Herb, Spear, Kimoyo (each mode once: `modesUsed`), Conduit (cast from the graveyard, no other spells that turn), Fight for the Throne, Wakanda Forever!, Martial Coup.
- Trigger conditions: an opponent controls more lands, no monarch, commander attacks, attackers at you, attacks the monarch, the permanent was cast (`wasCast`).

Avengers Assemble (Heroes and combat damage):
- Thor's bonus damage, damage redirection (`Player.redirect`), `hitBy` (who damaged a creature this turn), She-Hulk's counters per blocker, creatures only haste creatures can block, Love's counters on combat damage.
- Cost reduction once you've been attacked (`reduceAttacked`), flash while tapped or after an opponent casts, untap on the first tap each turn, hand activations (cycling: `Activated.fromHand`), Hero-only mana (`legendColors`), counters copied between creatures, Captain Marvel and Jocasta copies.
- Character cards: Hawkeye, Falcon, Hercules, Winter Soldier, War Machine, Wasp, Living Legend, Photon, Shang-Chi, Black Widow, Vision, Scarlet Witch, Quicksilver, Hulkbuster, West Coast Avengers, Heroic Sacrifice, Arcane Denial, Raise the Palisade, Dismantling Wave, Gift of Immortality, Avengers Tower, Quinjet.

The Fantastic Four (noncreature spells):
- "If you've cast a noncreature spell this turn" at the beginning of combat (`noncreatureCast`), the first and fourth noncreature spell each turn, an opponent's Nth spell each turn (`casterSpellN`).
- Copies of instants and sorceries: `copySpell` now copies them too (Cosmic Crucible, Galvanic Iteration). The copy is put on the stack as an ability with the spell's effects and targets.
- Copy a triggered ability (`copyTrigger`), legendary creature triggers twice (Annie Joins Up), cascade, flashback paid partly in life, cast from the graveyard by discarding (Dragon Man), an additional cost of sacrificing a legendary creature, spells that go to the bottom of the library or to exile when they resolve (`resolveTo`).
- Galactus attacks the opponent with the most life, Silver Surfer forces attacks, Black Bolt punishes being targeted (`lethalVoice`), Willie Lumpkin, Negative Zone Portal, Mirage Mirror, Chromatic Lantern, Taunt from the Rampart, Seize the Day (an extra combat after the second main phase: `GameState.combatAfterMain`), Fabled Passage untaps with four lands, Genesis Ultimatum, Expressive Iteration, Bovine Intervention, Power Pack, Human Torch, The Thing, Fantasticar.

Fixes:
- Two scry or surveil asks of the same player queued together showed the same cards; the second crashed when the first had moved them ("Object not in expected zone", also on the base branch). Later asks now look at the current top of the library.
- New object fields are declared in `newObject` so every object keeps one shape. With two more sparse fields, `cloneState` got 3x slower (too many object shapes for V8's inline cache). Keep new per-object fields either declared there or rare.

Known approximations (engine picks where no choice UI exists yet):
- Wakanda: Scourglass only in the first main phase, Fight for the Throne gives the monarch only if the creature dies at once, Loyal Retainers at sorcery speed. (Heart-Shaped Herb's creature, Wakanda Forever!'s permanents, T'Chaka's pick and Ancestral Communion's copy are player choices since v0.62.0.)
- Avengers: Arcane Denial always draws two, Living Legend counts only attacks, Avengers Tower's Hero mana is not for abilities, Captain Marvel always copies. (Photon's colour, Scarlet Witch's card, West Coast Expansion's Hero, Raise the Palisade's type, Speed's payment and Quinjet's card from hand are player choices since v0.62.0; Heroic Sacrifice's counters go to a chosen target.)
- Fantastic Four: Power Pack always casts, Mister Fantastic copies the top triggered ability of yours. (Invisible Force Field's four permanents, Ultimate Nullification's sacrificed legend, Galactus's opponent among ties, Willie Lumpkin's opponent's draw, copy targets and mana "in any combination of colours" are player choices since v0.57.0 and v0.62.0; the legend rule exists since v0.57.0.)

## Round 45 – Star Trek: Federation Fleet, Klingon Fury, Landing Party and We Are the Borg at 100% (engine and data only)

All four Star Trek Commander decks are now fully supported. 19 precons are at 100% (15 before). Fully supported cards overall: 1,548 to 1,736 of 6,586.

New mechanics:
- Station and charge counters. A Spacecraft is an artifact until it has as many charge counters as its threshold (`CardDef.station.at`), then an artifact creature. "Station" taps another creature and puts charge counters equal to its power on the ship (`Activated.station`, the tapped creature travels in the `crew` field of `Activate`). Abilities and keywords after "N+ |" work only at that many charge counters (`cond.charge` on triggers, activated abilities and anthems). `GameObject.charge` holds the counters; Optimization Annex adds one more each time (`chargeBonus`).
- Assimilate: the card goes onto the battlefield under your control (from any zone) with a +1/+1 counter, as a Borg artifact creature. Cards it is linked to are kept in `GameObject.linked`.
- "Opponents you attacked this turn" is remembered for the whole turn (`Player.attacked.opps`), so it works after combat too (Own the Day). Melee for all your creatures, battle cry and squad (`{X}{X}`, like multikicker) are in.
- Differently named lands (`namedLands` count), creature cards that died this turn (`Player.diedIds`), returns at the next end step (`GameState.returns`, Temporal Tribulation, Chief Kyle, Balance of Terror, The Guardian of Forever), a creature that goes to the bottom of its library at the end step (`GameState.bottoms`, U.S.S. Farragut).
- Draw replacements and doubling: Alhammarret's Archive (double life and draws), Howling Mine, The Immortal Sun, Pavel Chekov (reveal until a land or nonland card), Ancient Greenwarden (landfall triggers twice), Augur of Autumn (lands and creatures from the top).
- "Becomes tapped" triggers (Lieutenant Sulu), goad that lasts while the source stays (Kang, Koloth's Tribbles), Right of Vengeance, Grilka, Extraction Integrant's blocker shrink, Unwinding Clock, Võx's undaunted, Ambulatory Reactor's mana, protection from Equipment (Sword of Light and Shadow), suspend from the hand (Chronomantic Escape), and {X}{X}{X} costs (Astral Cornucopia).
- New up-to choices: goad, exile, untap, tap, assimilate, and "you may sacrifice; if you do" (Kor, The Promise of Kahless). Enter as a copy can now pick creature cards in graveyards (Ezri Dax: died this turn; Voq: any graveyard). Putting cards from the hand onto the battlefield can enter tapped or with extra counters (Lt. Arex, Chief Montgomery Scott).
- Cryptic Command: "choose two" with targets is offered as the five pairs of modes that need at most one target.

Fixes:
- The coverage test picked the first precon, which is now a fully supported deck; it now picks the first one that isn't.
- Scute Swarm stops copying itself at 32 copies. Its copies double with every land, and a simulated game ran out of time with thousands of them.

Known approximations (engine picks where no choice UI exists yet):
- Federation Fleet: Troi's opponent always declines (you draw); Vic Fontaine and K't'inga give their bonus to one target; Lieutenant Barclay's discard, Spot and Picard's picks, Kes's sacrifice, Temporal Tribulation's second permanent.
- Klingon Fury: Tribbles are goaded when Koloth makes them; Painful Truths counts your commander's colours; Combat Celebrant's exert is a choice of two modes; The Promise of Kahless and Kor take the player's pick.
- Landing Party: Heroic Intervention covers creatures only. (Commander Spock's free cast, Uhura's spell, Ponder's order, Satyr Wayfinder's land, Pavel Chekov's choice of land or nonland and S.S. Botany Bay's exiles are player choices since v0.62.0.)
- We Are the Borg: Queen's Diamond's mana can be spent on anything; Disallow counters spells only.

## Round 46 – Human-like play in the mobile browser

`tests/e2e/human.e2e.ts` (`npm run test:human`) plays real games through the built PWA on a phone touch profile. Seat 0 clicks only what a person can see: hand cards, board cards, buttons in open sheets and the footer, never the menu. Three level 1 bots play the other seats with fully supported precons.

After every click the test reads the app's own save (it fires `visibilitychange`, which saves) and replays it in Node. So it knows exactly what the engine is waiting for, without any test hook in the UI. It fails on:
- page errors, and error toasts (the only toast during play is `act()` catching an action the engine rejected);
- a stall: the engine waits for the human, random clicks have not moved the game for a while, and a methodical pass (each footer button, then each card and every button in its sheet, Close last) does not either;
- bots that stop: a bot decides and nothing happens for 30 seconds.

Each failure leaves a screenshot, the save and a replay link in `test-results/`. `npm run test:e2e` runs one short game (8 turns). Soak with `HUMAN_GAMES=10 HUMAN_TURNS=40 HUMAN_SEED=1 npm run test:human`.

Why: the engine treats both seats the same (no human or bot branches), and bots have played thousands of games, but the human path also goes through the choice sheets, which the other browser tests barely covered.

It found two UI bugs, both fixed with seeded phone tests:
- "Choose one" triggers could not be confirmed. The Confirm handler cleared the ticked mode before reading the action derived from it, so the engine got `undefined` and the choice never applied.
- Pay X paid the default X instead of the chosen one, for the same reason. In Svelte 5 a `{@const}` is re-read when used, so a handler must read it before resetting the state it depends on.

`docs/MECHANICS.md` is now the guide to every card mechanic and the choice it gives the player:
- Section 1 lists every Magic mechanic printed on the 19 fully supported precons by its real name: 64 keyword abilities, 18 keyword actions, 18 ability words, plus counters, tokens, card types, game concepts and 66 named abilities. Each row gives the rules, how it plays in the app, its status (built, partly built or not implemented), its engine pieces, decks and cards. `scripts/mechanics.ts` builds the inventory from the MTGJSON cards and `Keywords.json` into the committed `data/mechanics.json`; the notes are hand-written in `scripts/mechanic-notes.ts`.
- Sections 2–7, written by hand, are the engine–UI contract: actions, targets, every pending choice and every up-to kind, and combat.
- Sections 8–12 are generated by `scripts/mechanics.ts` from the engine types and the card data. They cover 23 keywords, 443 effects, 52 trigger events, 140 static abilities and 31 activated-ability options, each with example cards and the choice it asks.
- `tests/data/mechanics.test.ts` fails in any of these cases:
  - a mechanic on a supported card has no note;
  - a note names an engine piece that doesn't exist;
  - an engine mechanic or up-to kind is missing.

The inventory showed that "100%" only meant every card's supported text worked. Some printed text was kept as an ignored note: the cycling family (29 cards in 18 decks), Escalate and Changeling. Round 47 builds them.

Partly built: these work, but the engine makes the choice:
- Cascade and Discover always cast the found card;
- Proliferate skips opponents' permanents;
- the read ahead chapter, the hideaway card and other library searches;
- there is no legend rule;
- planeswalkers can't be attacked.

Menace removes a single declared blocker when blocks are done, without a warning in the UI.

## Round 47 – Cycling, landcycling, changeling and escalate

The mechanics that were printed on fully supported cards but ignored are now built.

- **Cycling** and **landcycling** (basic landcycling, plainscycling, mountaincycling...) are `Activate` abilities on a card in hand (`Activated.cycling`, `fromHand`). Discarding the card is the cost, so it counts as a discard. Cycling draws a card. Landcycling asks the land search (`searchAsks`) with `ramp` to the hand. Dismantling Wave's "when you cycle" keeps its own ability.
  - The UI already offered it: "Cycle · {cost} · Discard this card" in the hand card's sheet.
  - Bots cycle only cards they can't use soon: a land when they already have five or more and have played or hold another land, a spell costing more than their lands plus two. They landcycle when short of lands, and cycle Dismantling Wave when opponents have clearly more artifacts and enchantments.
- **Changeling** is a keyword: `subtypesOf` adds every creature type (`src/engine/creatureTypes.ts`, from MTGJSON's `CardTypes.json`). Land, Equipment and other non-creature types are not included. Mutavault's "all creature types" uses it too. "Choose a creature type" tallies count printed types only.
- **"The chosen type in addition"** (Metallic Mimic, Titan of Littjara): `chosenIsType`.
- **Escalate**, and "choose one or more" with several targets in general (Collective Resistance, Collective Effort, Kill! Maim! Burn!, Methods of the Mighty, Clan Defiance):
  - Each chosen mode has its own target. The Cast carries the first targeted mode's target; a mode that can target a player takes it.
  - The other modes' targets are picked right after casting (`Ability.extraTargets`, `pickAsks` with kind "enchantment (mode 2)"). A helping mode lists your own creatures first.
  - At resolution, `modeTarget` switches to each mode's target and skips a mode whose target is gone. The spell fizzles only when every target is gone.
  - The escalate cost is added for each extra mode: mana (`extraCost`), or tapping creatures (`tapCost`, a tap choice when there are more creatures than needed).
- **Fix:** the settle loop put waiting triggers on the stack before every choice except a trigger's mode or target choice. A random Wakanda Forever game left a "you may pay" trigger pending there. It now flushes them too.
- **Seeded save moved:** the desktop "up-to choice, then the bots act" save is now Counter Blitz seed 22, action 619 (a bot's Chasm Skulker trigger waits under our Promise of Loyalty choice and resolves after it). Removing the fix still makes the test fail.

## Round 48 – Equipment on animated creatures, and assimilate choices

Two engine bugs from `claude-handoff.md`:
- **Equipment and Auras follow what is a creature right now.** The Equip target list already counted an animated artifact (Atarka Monument) or a crewed Vehicle, but the `attach` effect and the state-based check used the printed type. Equip resolved without attaching, and a Vehicle kept its Equipment after the crew ended.
  - Both now use `isCreature`, and so does the fuzz invariant.
  - When the animation or crew ends, Equipment stays on the battlefield unattached and an Aura goes to the graveyard.
  - Equip does nothing if its target stopped being a creature before it resolved.
- **Assimilate choices offered nothing.** Assimilation Assessor's attack trigger and Assimilate the Wounded queue an `assimilate` up-to choice over cards in a graveyard or in exile, but the list of choosable cards looked only on the battlefield. So only "choose nothing" was offered, to players and bots alike.
  - Each card is now looked for in its own owner's graveyard and exile, so the Assessor's list can mix opponents.
  - `zoneOf` is set only when every card has the same owner.
- Tests: `tests/engine/attach.test.ts`, `tests/engine/assimilate.test.ts`. No seeded phone save moved.

## Round 49 – Core rules: legend rule, attacking planeswalkers, protection, ward, the mana pool and priority in every step

- **Legend rule** (state-based, `legendRule` after the other checks): a player who controls two or more legendary permanents with the same name chooses one to keep. The others go to the graveyard; this is not a sacrifice, so "whenever you sacrifice" triggers don't fire.
  - The choice is an up-to ask (`what: 'legend'`) offering only the cards: there is no "choose none".
  - The engine's pick (for bots) is the one that is ready, untapped and carries the most counters and Equipment, then the oldest.
  - With two names doubled, they are asked one after the other.
- **Exemptions** (`CardDef.noLegendRule`): Council of Reeds (your creatures), Cadric (tokens), The Master, Multiplied (creature tokens), Sliver Gravemother (Slivers).
- Tests that held two copies of a legendary card now use a nonlegendary copy (H.E.R.B.I.E.) or another Equipment (Sword of the Animist).
- UI touch: the up-to sheet shows the legend-rule text and its button stays disabled until a card is ticked, as for a vow.- **Attacking planeswalkers:** `Attack` takes an optional `pw`, a planeswalker controlled by the target player. `target` stays the defending player, so attack triggers, attack taxes, goad, vows and "attacks you" triggers work unchanged. The planeswalker attack is listed after the player attack, so existing screens that pick the first match still attack the player.
  - Unblocked or trampling damage to a planeswalker removes that much loyalty. Lifelink still gains life. The player loses no life, takes no commander damage and fires no "combat damage to a player" triggers.
  - If the planeswalker is gone by the damage step, the attacker deals no damage.
  - Bots that can't kill the defending player send their smallest safe attacker that can finish one of that player's planeswalkers. When blocking, they don't count attacks on their planeswalkers as damage to their life.
  - UI touch: an attack action's label names the planeswalker.- **Ward is a trigger.** When an opponent's spell or ability targets a warded permanent, a ward trigger of its controller goes on the stack above it (`wardTrigger`, effect `ward`, with the targeting item's id in `x`).
  - When it resolves, the targeting player gets the `ward` up-to ask: Pay (`x: 1`, the mana and/or life), or Don't pay, which counters the spell or ability. A spell that can't be countered still resolves.
  - Life can be paid only while you have at least that much.
  - Warded permanents are now always legal targets. Before, the ones you couldn't pay for were hidden. Targets you can't pay for are listed last, so the engine's own picks avoid them, and bots drop such plays when they have another.
  - One, Borg Evolved now gives artifact creatures ward {2} (`wardArtifactCreatures`).
  - UI touch: a ward sheet with "Pay {cost}" and "Don't pay".
- **Protection** now also covers:
  - targeting by spells (cast spells passed no source to the target list, so only abilities were stopped);
  - noncombat damage through `hurtObject`, sweepers and fights;
  - Auras and Equipment of the protected colour, which fall off;
  - protection until end of turn (`GameObject.tmpProtection`): Borg Incursion asks its colour as one of five modes when cast; Concerted Effort shares protection.
- **Fix:** token creatures with subtypes lost "Artifact" from their type line, so Borg tokens weren't artifacts (artifact counts, One's anthem, Borg Incursion).- **Mana pool for all mana:**
  - Mana made beyond a cost goes to the pool for the rest of the step (Sol Ring paying {1}, a {G}{G} source paying {G}). `findPayment` returns it as `excess`. Mana that only pays for some spells (Dragons, Heroes) is not kept.
  - Mana Geyser adds that much {R} to the pool; before, it untapped lands.
  - Hulking Raptor adds {G}{G} to the pool at the beginning of your first main phase; before, it was a creature that tapped for {G}{G}.
  - Leyline Tyrant keeps red mana in the pool as steps, phases and turns end (`keepRedMana`, in `poolOf`).
  - Filter lands and "{1}, {T}: add two" lands (Orb of Dragonkind) still act as one net mana: the same amount, without the colour change.
- **Priority in every step** (`GameState.window`: `upkeep`, `draw`, `attack`, `block`, `end`). With an empty stack, each player in turn order from the active player may cast instants and use abilities. When all have passed in a row, the game moves on; a spell cast in the window restarts the passes. Players with nothing they could do are passed for, so a window with no possible play costs no actions.
  - The turn now runs: untap, upkeep (suspend, rebound and upkeep triggers resolve here, before the draw), draw step, first main phase (Saga lore counters, "beginning of your main phase" triggers).
  - Combat: after attackers are declared (attack triggers first), everyone gets a window, including players who aren't attacked; then defenders block; then a window before combat damage.
  - The end step is a real step: its triggers resolve during that turn, then a window, then the cleanup step (damage wears off, "until end of turn" effects end, discard to hand size).
  - During `upkeep` and `draw` the step still reads `main1`, and during `end` it reads `main2`, so the UI's phase list is unchanged. Sorcery-speed plays wait for the window to close.
  - Bots pass in windows, except at the end step of the player just before them, where they cast a flash creature or a draw instant.
- **Tuvok, Chief Tactical Officer** now works: flashed in after attackers are declared, its controller chooses up to two attacking creatures (up-to kind `reselect`); each attacks another player (not its controller; the lowest life, not the chooser if anyone else is left).
- **Merciful Mandate** can end the combat phase (up-to kind `endCombat`, a yes/no): attackers and blockers leave combat, and the stack and the spell are exiled. The engine's pick is yes when creatures are attacking its caster.

## Round 50 – The last engine picks become player choices (claude-handoff.md)

The inventories in `codex-handoff.md` sections 6, 9 and 10 listed decisions the engine still made for the player. Each is now asked, with the engine's old pick kept as `best`: bots take it, and it is the first legal action. Three generic up-to kinds carry them, each with a `goal` naming the effect (`UpToGoal`):

- **`cards`**: choose cards from any zone, up to `max`, or exactly `max` with `exact` (no stopping early). Chained asks pass the cards chosen so far in `carry`.
  - Celes's and The Elder Dragon War's discard; Shadow, Mysterious Assassin's sacrifice; Rejoin the Fight (each opponent in turn picks a creature card not chosen yet); Tragic Arrogance (one ask per player and kind, where that player has a choice).
  - Espers to Magicite; Coin of Fate (two cards, then an opponent picks the one for the bottom); Blue Mage's Cane; Dig Through Time (exactly two).
  - Heart-Shaped Herb; Wakanda Forever! (the battlefield card, then the hand card); T'Chaka; Ancestral Communion's copy; Avengers Quinjet's card from hand; Scarlet Witch; West Coast Expansion; Invisible Force Field (up to four).
  - Uhura's spell; Ponder's order; Satyr Wayfinder; S.S. Botany Bay (each opponent picks their own card, and the controller may exile one of theirs); Gift of Perfection; the artifact Seven of Nine charges.
- **`may`**: yes (`x: 1`) or no.
  - Snort and Ruin Grinder ask each player in turn order; Willie Lumpkin's opponent decides whether to draw; Commander Spock's land or free cast; Ponder's shuffle.
  - Hugh's replicate, asked again while it can be paid; Combustible Gearhulk's opponent decides; G'raha Tia's life payment.
  - Every "you may pay" trigger (`TriggerDef.pay`: Speed, Hellkite Charger, the Spellbombs and the others) now asks before paying.
- **`name`**: one of `names` (`x` is its index).
  - Photon's colour; "add mana in any combination of colours" (a mix chosen for you, or all of one colour).
  - The colour or creature type of a permanent that chooses as it enters without a cast choice (lands such as Secluded Courtyard, and permanents put onto the battlefield).
  - Pavel Chekov: a compiled upkeep trigger asks how draws go until the next upkeep (`Player.chekovMode`: land, nonland, draw normally, or the engine's pick each time).
- **Elsewhere:** Ultimate Nullification's sacrifice is a cast variant (`Cast.sac`, one per legendary creature). Galactus may attack any opponent tied for the most life (`mustAttackP.or`).
- UI touch: a yes/no sheet for `may`, an option list with Confirm for `name`, and a prompt per goal for `cards` (`mobilePrompt`, `mayPrompt` and `namePrompt` in `src/ui/table.ts`). Confirm stays disabled on an exact ask until enough cards are ticked.
- Tests: `tests/engine/goals.test.ts`.

## Round 51 – Lands follow their printed rules (claude-todo.md items 6–10)

- **Filter lands** (`ManaSource.filter`). `hybrid` (Fetid Heath): {C}, or one mana of either colour for two in any mix. `generic` (Skycloud Expanse): {1} for one mana of each colour, and nothing without it. `findPayment` first pays without filtering, then with as few filter lands as possible (`payFiltering`, a capped search); they can feed each other, and mana not needed stays in the pool. This replaces the "one net mana" approximation of Rounds 15 and 49.
- **The pool remembers sources** (`pool.tagged`, `PoolTag`): lands with spending limits tap by hand for their colours (`TapMana.limited`), and that mana pays only for what the land allows. It can't pay for a filter land.
- **Path of Ancestry** scries with a trigger above the creature spell, also for its mana tapped by hand, and not when its mana paid for a filter land.
- **Spinerock Knoll** counts damage only (`Player.dmgTaken` no longer includes life loss).
- **"Exile target player's graveyard"** (Bojuka Bog, Angel of Finality, Tormod's Crypt and others) may target yourself; the engine and bots pick the opponent with the largest graveyard.
- Tests: `tests/engine/lands.test.ts` and seeded phone tests.

## Round 52 – The older engine picks become player choices (claude-todo.md items 1–5)

The engine's old pick stays first, so bots play as before except where noted.

- **"With the greatest power" sacrifices** (Crackling Doom, Papalymo, Consumed by Greed): the player picks among the creatures tied for it (`PendingSacrifice.greatest`). Consumed by Greed's caster also picks the creature card the gift returns (goal `regrow`).
- **Hideaway**: the player picks the hidden card (goal `hideaway`), which only they can see (`GameObject.faceDown`, `visibleExile`). Playing it is the new up-to kind `play`: its `Cast` and `PlayLand` actions are offered as the ability resolves, whatever their timing. It is cast on the stack with the targets and modes the player names, X is 0, a land needs your turn and a land drop, and a card not played stays hidden.
- **Targets and modes**: Monstrous Onslaught locks X on casting and asks how to divide it. Angel of the Ruins and Sylvan Reclamation ask for the second target. Read ahead asks for the chapter (goal `readAhead`). Ram Through (`Cast.with`), Elder Gargaroth (`ChooseMode`) and Summon: Kujata (Round 29) were already choices.
- **Costs** (`payCost`): the artifacts Sai and others sacrifice, the one Master Transmuter returns, and the permanents tapped for Whirler Rogue, Relic of Legends and Captain Janeway, Endgame are chosen right after activating, before anyone can respond. Master Transmuter's artifact from hand is a choice, and may be none.
- **Myr Battlesphere** taps the Myr the player picks, and its damage goes to the planeswalker when it attacks one.
- **Sublime Epiphany** asks which ability to counter when there are several (goal `counterAbility`). The choice is made on resolution, since abilities on the stack can't be targets.
- Fixes found on the way: free casts from exile no longer allow an X the player could afford but did not pay for (X is 0), nor free kicker or escalate costs; bots dividing damage no longer put more on a creature that already has lethal damage.
- Known approximations: "divided as you choose" is chosen on resolution, like the other divided damage. With only your own creatures on the battlefield Monstrous Onslaught hits nothing.
- Tests: `tests/engine/playerpicks.test.ts` and seeded phone tests.

## Round 53 – Named counters and changing planeswalker attacks (Codex Phases 17 and 19)

- Named counters (gold, page, quest, charge, soul) all live in `GameObject.charge`, apart from +1/+1 counters, and `namedCounters` gives kind and count. Proliferate adds one of each kind. A Ninja keeps the planeswalker it takes over attacking; a redirected attacker drops it.
- Tests: `tests/engine/handoff2.test.ts`.

## Round 54 – The player chooses what a redirected creature attacks (claude-todo.md item 23)

- **Misleading Signpost, Portal Mage and Tuvok** ask what the creature attacks: any other player than its controller, or one of their planeswalkers, or no change (up-to kind `name`, goal `redirect`). Attack restrictions and costs are ignored, as the rulings say. Tuvok asks for each chosen creature.
- Signpost and Portal Mage now also work on an opponent's attacker, and trigger only in the declare attackers step (`cond.attackersStep`). Bots take the biggest attacker coming at them and send it at the opponent with the lowest life.
- Abilities that target an attacking creature respect hexproof and ward (`attackingCreature`).
- Tests: `tests/engine/redirect.test.ts` and three seeded phone tests. `effectSave` can keep a card in seat 0's hand (`hold`), as a person keeps a flash card for combat.

## Round 55 – Level 3 lookahead bots (claude-todo.md item 11)

- `src/ai/lookahead.ts`: the bot takes the level 2 choice, tries up to five others on a copy of the game, plays each one forward with level 2 bots in every seat, scores the position (board, lands, hand, life, opponents) and changes its mind only for a clear gain. It looks ahead in the main phases, when attacking (every opponent, all-in, or staying home, up to its own next turn), blocking, answering the stack and picking targets and modes. Everything else is the level 2 choice.
- It plays fair: `visibleTo` replaces what the player can't see (other hands and libraries, face-down cards, its own library order, the random numbers) with made-up cards. The work is limited by engine steps, not a clock, so games replay exactly.
- In the app: **Expert bots** on the home screen. The bot thinks in slices (`Session.botThink`), so the screen keeps answering. Soaks can use it with `HUMAN_LEVEL=3`.
- Strength, one level 3 bot against three level 2 bots with the same deck (fair share 25%): 92 of 200 games, 46% (95% interval 39-53%): Reign of Dragons 38%, The Fantastic Four 53%, Keen Engineering 55%. The simulator runs about 5 to 6 times slower with one level 3 seat.
- Engine fix: `cloneState` shared empty choice lists between copies, so `applyAction` could change the state it was given (a discard or an up-to choice also appeared in the old state). They are always copied now.
- Known limits: it plays its opponents as level 2 bots with plain unknown cards, so it does not guess at tricks or board wipes, and it does not plan over several of its own turns.
- Tests: `tests/ai/lookahead.test.ts`, `tests/engine/purity.test.ts` and a phone test that plays against Expert bots. The phone tests' tapping helper now answers Grasp of Fate's sheet, which stopped about 1 random deal in 20.

## Round 56 – Audit of instants, sorceries and artifacts

- `docs/instant.md`, `docs/sorcery.md` and `docs/artifacts.md` list every unique mechanic on the 431 instants, sorceries and artifacts of the fully supported precons: what it does, who chooses, the seeded phone test and the soaks that reached it. `scripts/card-types.ts` writes them from the card data and `scripts/card-type-notes.ts`; `data/soak-cards.json` holds the cards the v0.73.0 soaks used.
- 53 of those cards still pick something for the player (section 1 of each file). No engine behaviour changed in this round; the fixes are items 24 to 27 in `claude-todo.md`.
- `docs/MECHANICS.md` no longer says "up-to choice" for every effect that moves a card onto the battlefield: only effects that ask for something are marked.
- Test: `tests/data/card-types.test.ts` fails when a file is out of date, or a note names a card, mechanic or phone test that does not exist.

## Round 57 – Audit of creatures

- `docs/creature.md` (nonlegendary) and `docs/legendary.md` (legendary creatures) do for the 511 creatures of the fully supported precons what Round 56 did for the other cards. They also have a table of the abilities found on one card only, and each creature's printed abilities.
- With Round 56, 118 of 867 cards still pick something for the player. No engine behaviour changed; the fixes are items 24 to 27 in `claude-todo.md`.

## Round 58 – The player makes the choices the audits found (claude-todo.md items 24, 26 and 27)

- **Free casts** (cascade, discover, rebound, suspend, miracle, Commander Spock, Torrential Gearhulk, Kefka, Strago and Relm, Lady Loki, Uhura, Blue Mage's Cane, Cmdr. Troi, Rishkar's Expertise) ask: cast it, with the mode and target you choose, or not (`play`, goal `freeCast`). The card then goes where its text says.
- **"You may"** effects ask yes or no (goal `mayDo`; `Effect.may`, set by the compiler for the effects in `MAY_KINDS` and the cards in `MAY_CARDS`).
- **Costs:** the creatures tapped for convoke, the artifacts tapped for improvise, the cards exiled with delve, Harry Kim's counters, and harmonize with any untapped creature or none.
- **Any number and up to:** proliferate (opponents' permanents too), Clever Concealment, Genesis Ultimatum, Frantic Search, Armory Automaton, Stonespeaker Crystal, Drakuseth and Umaro, God-Eternal Bontu, The Thing, the cards taken from the top of the library, and more. `docs/MECHANICS.md` section 5 lists every goal.
- **Rules that differed from the card:** Cryptic Command's counter and bounce pair, Disallow on abilities, planeswalkers as targets of the spells that say so, converge, Orb of Dragonkind's mana, and the targets of Helitrooper, Thancred Waters and Tyrant's Familiar.
- **Bugs found on the way:** "whenever an Equipment / Aura / Forest enters" never triggered (Puresteel Paladin). Bots always declined targeted "you may" triggers that take nothing from them (Sun Titan, Torrential Gearhulk); now declining comes first only when the effect takes away your own permanent (`LOSES_TARGET`).
- Bots still take the engine's pick, which is the first action offered.
- Tests: `tests/engine/choices2.test.ts`, and one phone test per kind of choice in `tests/e2e/choices.e2e.ts`, whose saved games are listed in `tests/e2e/choice-cases.ts` (accept, and decline where the rules allow it).
- The Warring Triad's colour and Cmdr. Troi's free spell are asked of an opponent. Bots use both since Round 59.

## Round 59 – Delve's number, bots that ask you, and phone tests for the older choices (claude-todo.md item 28)

- **Delve:** you choose how many cards to exile as well as which. The sheet says how much mana you pay for the rest and stays closed to a number your lands can't cover (`PendingUpTo.costFor`, `delveFits`). A spell cast for free no longer exiles cards for delve.
- **Bots** use Cmdr. Troi and, while their graveyard has fewer than eight cards, The Warring Triad in the end step before their own turn (`scoreWindowAbility` in `src/ai/heuristic.ts`), so you answer their questions.
- **Screens fixed:** the top card of your library is shown beside your hand when you may play it, and the cast button names the creature you sacrifice (Rite of Oblivion).
- **Tests:** `ACTION_CASES` in `tests/e2e/choice-cases.ts` holds saved games for the ways to play a card (kicker, X, flashback, foretell, omens, crew and more), discards, scry and surveil, and optional targets.

## Round 60 – Enchantments, planeswalkers and lands; screens for the generic choices (claude-todo.md items 20, 21 and 25)

- `docs/enchantments.md` (planeswalkers included) and `docs/lands.md` do for the last 241 cards of the fully supported precons what Rounds 56 and 57 did for the others. All six card types are now audited.
- **Asked now:** Khans or Dragons (Frontier Siege, Outpost Siege), revealing a card for Temple of the Dragon Queen, Game Trail and the other reveal lands, how many counters Resourceful Defense moves, the Spacecraft Unification puts down (or none), the four free spells of Glorious Purpose, the order of the cards Avengers Tower puts on the bottom, which of two commanders Command Beacon takes, which Desert Scavenger Grounds sacrifices, what Rite of Ascension's Warriors attack, and "you may" on Archnemesis, Bred for the Hunt, Cosmic Crucible, Oversold Cemetery, Reconnaissance Mission, Temur Ascendancy and Witch's Cottage.
- **Rules that differed from the card:** Annie Joins Up hits planeswalkers, Forge of Heroes takes planeswalker commanders, Rite of Ascension counts every opponent attacked this turn, and an unanswered Cosmic Crucible no longer uses up its one copy a turn.
- **Screens:** every choice sheet says what tells its cards apart (size, zone, owner, counters, attachments, tapped). Ordered choices number the cards. A choice of one card switches with one tap. Colours have a swatch. Redirect, myriad and Rite of Ascension show the attacking creature; Sublime Epiphany and Mister Fantastic show the card behind each ability; end-combat prompts list the attackers; ward says when you can't pay. Moving counters has its own sheet with − and +. A permanent with a hideaway card names it in its details.
- `storedCounterKind` is gone: plan counters are in `GameObject.charge` like every other named counter.
- Found by the tests: Scavenger Grounds that sacrificed itself was tapped after it had left, and Tome of Legends entered with a +1/+1 counter instead of its page counter.
- Tests: `tests/engine/choices3.test.ts` and new cases in `tests/e2e/choice-cases.ts`.

## Round 61 – Cards with two faces, and common cards of the other precons (claude-todo.md items 12, 13 and 14)

- MTGJSON's deck files give only the front of a card, so `npm run data:fetch` also runs `scripts/fetch-faces.ts`, which gets the text of the second faces from Scryfall into the cache (text only, no images). `compileCard` compiles each face as a card and joins them.
- **Adventures:** any adventure card (`def.omen` with `adventure`). **Split cards:** either half; **aftermath** halves only from the graveyard, then exile; **fuse** casts both when each half has one target.
- **Modal double-faced cards** (`def.back`, `mdfc`): `PlayLand.back` and `Cast.back`. **Transforming cards:** the `transform` effect turns a permanent over (`GameObject.frontDef` keeps its front); "exile, then return it transformed" gives a new object. A card is its front face again anywhere but on the battlefield or the stack.
- The card sheet has a button that shows the other face; both faces' pictures come from Scryfall like every other card.
- **Hybrid mana** ({W/U}, {2/W}) is paid with either half (`Cost.hybrid`). **Evoke**, one more land this turn, land searches that share a type or name two types, and about a hundred common texts (Signets, Tainted lands, Panoramas, board wipes, death and spell triggers) are built.
- None of the 19 decks at 100% holds a two-faced card beyond the five of the omen table, so the new faces have engine tests (`tests/engine/twofaces.test.ts`) and no phone tests yet; the decks that hold them are still locked.

## Round 62 – Hardened Scales and counters a creature enters with

- +1/+1 counters a creature enters with (its own, X, Tromell, Yuna, undying, Heart-Shaped Herb) went on directly and skipped Hardened Scales. They are now added up and put on once through `addCounters`, so each Hardened Scales adds one to the total and "whenever you put counters on a creature" triggers see them. `GameObject.bonusCounters` holds what a spell or effect adds as the card enters.
- Tests: `tests/engine/counterblitz.test.ts`, and the phone test for Scholar of New Horizons with Hardened Scales.

## Round 63 – Strixhaven, first deck: Lorehold Legacies (claude-todo.md item 14)

- **Lorehold Legacies** (Commander 2021) is the 20th deck at 100%. Its card texts are compiled in `src/data/strixhaven.ts`, which will hold the other nine Strixhaven decks too. Cards other decks print came with it: Study Hall (in all ten Strixhaven decks), Opal Palace and the other nine bounce lands.
- **New mechanics:** demonstrate, magecraft (a cast trigger that also fires on copies), bounce lands (`ManaSource.pair`), Study Hall and Opal Palace (`commanderCast`), sacrificing any artifact as a cost, casting with flash for more mana, copying an activated ability (Battlemage's Bracers), tokens that copy a card from exile or the graveyard, Daretti's emblem, Darksteel Mutation, and "whenever cards are exiled from your library or graveyard" (Laelia).
- **Choices asked:** the land a bounce land returns, whether to demonstrate and which opponent copies too, what Daretti discards and sacrifices, what Sculpting Steel copies, the card Osgir exiles, and what Osgir, Pia Nalaar, Bosh and Audacious Reshapers give up. With a target as well, the sheet asks first what to sacrifice, then the target.
- **Rules that were wrong for every deck:** Archmage Emeritus did not draw for copies. A copy of a permanent that is itself a copy took the printed card, so two Cursed Mirrors could copy each other forever (now `copiable`). "sacrifice / exile it at the beginning of the next end step" (blitz, unearth, Reg Barclay's token) happened at the end of combat. Creatures with haste could attack but not use their {T} abilities. Hybrid costs of abilities were dropped, so the six Lockets drew two cards for free. A permanent that enters as a copy without being cast is asked what it copies. A Treasure given up as a cost could also pay the mana of the same cost.
- **Bots** hold a bounce land until they have another land, and don't give up artifacts for small effects.
- Tests: `tests/engine/strixhaven.test.ts`, 21 cases in `tests/e2e/choice-cases.ts`, and two tests of tapping these lands by hand in `tests/e2e/phone.e2e.ts`.
- Still to do: the other nine Strixhaven decks, with 41 to 50 cards left each.

## Round 64 – Strixhaven, second deck: Lorehold Spirit (claude-todo.md item 14)

- **Lorehold Spirit** (Secrets of Strixhaven Commander, 2026) is the 21st deck at 100%. Its commander, Quintorius, History Chaser, is a planeswalker.
- **New mechanics:** "whenever one or more cards leave your graveyard" (one trigger for cards that leave together, whatever moves them: `leftGraveyard`), prepared creatures (a copy of the prepare spell waits in exile), Class levels, encore, echo, backup, "cast from anywhere other than your hand" discounts, and triggers of a permanent that leaves the battlefield in any way with the cards it exiled (Skyclave Apparition, Hofri Ghostforge).
- **Choices asked:** the graveyard card each player exiles for Augusta, the votes for Fateful Tempest, the permanents Ao puts onto the battlefield within a total mana value of 4, what Spirit of Resilience copies, the discarded card Conspiracy Theorist exiles, whether to pay echo, the lands given up to Lotus Field, the artifacts given up to Lorehold Charm, and each Claim Jumper search.
- **Rules that were wrong for every deck:** casting a card from a graveyard did not count as a card leaving it, and neither did exiling a whole graveyard (Gau; Cyan, Vengeful Samurai). Creatures destroyed together were not counted as having died this turn, and "when this dies" abilities that use its last counters or power got none.
- **Known gap:** effects that return a permanent card from your graveyard (Angel of Indemnity, Serra Paragon, Sevinne's Reclamation) don't offer Auras, which would have nothing to enchant.
- **Bots** level up a Class, use encore, cast prepared spells, and don't wipe the board with Ceaseless Conflict or Wave of Reckoning unless it helps them.
- Tests: `tests/engine/loreholdspirit.test.ts` (50) and 40 cases in `tests/e2e/choice-cases.ts`.
- Still to do: the other eight Strixhaven decks, with 42 to 50 cards left each.

## Round 65 – Strixhaven, third deck: Prismari Artistry (claude-todo.md item 14)

- **Prismari Artistry** (Secrets of Strixhaven Commander, 2026) is the 22nd deck at 100%. Its commander is Rootha, Mastering the Moment.
- **New mechanics:** retrace, strive, populate, spells with several targets of their own (`Ability.extraTargets`: "one or two targets", "up to two", "six target permanents", players too), triggers that read the mana value of the instant or sorcery cast, or the mana spent on it, "cast from your hand", the greatest one cast this turn, Shaman and Wizard triggers that happen twice (Harmonic Prodigy) and magecraft triggers that do (Veyran), "becomes the target of a spell" (Goldspan Dragon), "targets only this creature" (Mirrorwing Dragon), artifacts lent mana (Galazeth Prismari) and two-mana Treasures.
- **Choices asked:** each further target, new targets for a copy with several targets, how long to go on with Dance with Calamity and which of its cards to cast, the opponent who chooses for Abstract Performance and for Plargg and Nassari, that opponent's pile or card, the spell cast from the pile that is left, the token to populate, the token Brudiclad's others become, what each of Redoubled Stormsinger's copies attacks, and the land discarded for retrace.
- **Fixed for every deck:** a permanent chosen as a later target (Decimate, escalate) now sets off its ward. A goaded creature, or one told whom to attack, is named in the footer ("must attack: choose whom"); before, the attack step showed neither that nor a way to go on until you found the creature yourself.
- **Known gap:** Magma Opus divides its damage as it resolves, not as it is cast.
- **Bots** copy their own bigger spells with Rootha, Mercurial Artist, aim looting and Treasures at themselves, keep harmful spells off Mirrorwing Dragon, and hold Volcanic Salvo, Volcanic Torrent and Aether Gale until they are worth it.
- Tests: `tests/engine/prismariartistry.test.ts` (44) and 46 cases in `tests/e2e/choice-cases.ts`.
- Still to do: the other seven Strixhaven decks, with 33 to 50 cards left each.

## Round 66 – Reality Fracture: Multiverse Reforged (v0.83.0)

- **Multiverse Reforged** (Reality Fracture Commander, 2026) is the 23rd deck at 100%, and the set's only Commander deck. Its commander is a planeswalker, Jace, Multiverse Architect.
- **New mechanics:** morph and face-down casting, impending, toxic, poison counters and corrupted, amass, empower Jace, incubate and Map tokens, spells that are free while you control a commander, triggers whose modes have different targets (Venser), attack triggers that happen twice (Windcrag Siege), protection from a card type (Serra's Emissary), players who can't be targeted (Teferi's Reproach), Fact or Fiction piles, Proteus Staff, and creatures that return at the next end step for whoever controls Avacyn.
- **Choices asked:** paying {2} so your creatures can attack Jace, the card Jace puts on the bottom, who gets what Dack gives, the opponent who splits Fact or Fiction, the split and the pile, the cards discarded for Occult Epiphany, the milled card The Ur-Sphinx casts, the Army or Jace token that gets counters, and the order of the cards Proteus Staff puts back.
- **Changed for every deck:** phased-out permanents now leave the battlefield, with what is attached to them, until their controller untaps (`Player.phased`), so nothing can count or target them. Proliferate can choose players with poison counters. Fierce Guardianship, Deadly Rollick, Deflecting Swat and Obscuring Haze can be cast free with a commander.
- **UI:** pills for phased-out permanents, poison and untargetable players open the seat sheet; the two piles of Fact or Fiction are shown as cards; cycling with X names each X and its cost (the buttons all read the same before).
- **Bots** keep a copy effect off permanents that would copy themselves without end (Venser copying Venser).
- Tests: `tests/engine/multiversereforged.test.ts` (49) and 41 cases in `tests/e2e/choice-cases.ts`. No phone test: the Army and Jace token picks (claude-todo.md item 30).

## Round 67 – Copies and the legend rule (v0.84.0)

- **Checked:** the copy cards of the 100% decks against rules 707.2 (what is copied) and 704.5j (the legend rule), each with your own legend, an opponent's legend and a nonlegendary creature. The engine already asked who stays in every case that needs it, and left the others alone.
- **The screens hid it.** The legend question listed two rows that read the same and was titled "choose up to 1". It now says "keep one", and each row says what it is: your commander, the card, a token, or "Cursed Mirror as a copy until end of turn". Cursed Mirror's question said it keeps its name and becomes legendary, which is wrong: every copy question now lists the real exceptions of its card, and warns when you would keep only one.
- **Engine fixes:** Gogo copying a nonlegendary creature is no longer legendary; a copy of a face-down creature is a nameless 2/2 instead of the hidden card; a copy that is legendary by its own text (Sarkhan, Ezri Dax) says so on its type line.
- **Bots** no longer copy their own legend with a copy that would clash, unless nothing else is there to copy, and may copy one when the copy isn't legendary.
- **All of rule 707** was then checked against the Comprehensive Rules (6 November 2026). Fixed:
  - A permanent that enters as a copy entered as itself first. It now enters as the copy: counters, loyalty, tapped, its own type choice, and other cards see the copy (Garruk's Uprising and a 0/0 Altered Ego).
  - Cursed Mirror's choice used the stack; it is now made as it enters.
  - Spark Double can copy your planeswalkers, with one more loyalty.
  - A copy of a kicked spell is kicked (Rite of Replication made one token instead of five). A copied permanent spell goes on the stack and keeps X and an Aura's target.
  - Copies of spells can be countered, and "when you cast this, copy it" works after the original was countered.
  - A lasting copy that becomes a copy until end of turn is the lasting copy again afterwards. "Except it's 4/4" beats a size from rules text. Army types and loyalty are no longer given to copies that shouldn't have them.
- Not built, and on no supported card: tokens that copy a transforming double-faced card with both faces (707.8a).
- Tests: `tests/engine/copy.test.ts`, and in `tests/e2e/choices.e2e.ts` a phone test that copies your own legend and keeps each of the two in turn. `tests/engine/copy-rules.test.ts` has one test for each other rule. 29 seeded situations moved.

## Round 68 – The engine against the Comprehensive Rules (v0.84.0)

The audit in `docs/rules-gaps.md` listed 45 differences from the [Comprehensive Rules](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt) of 6 November 2026. What changed:

- **Damage and life:** protection uses a card's real colours (it did nothing against most cards). Lifelink and deathtouch work on all damage. "Each opponent loses 1 life and you gain 1 life" gains it once. Damage to a planeswalker that is a creature also removes loyalty. A shield counter stops one damage event.
- **Triggers:** "if" conditions are checked again on resolution. Creatures that die or enter together see each other. You choose the order of your own simultaneous triggers. The monarch, suspend, rebound, next-end-step effects, Howling Mine and others are triggers on the stack.
- **Combat:** attackers and blockers are declared before anything triggers. Menace needs two blockers. First strike has its own damage step with priority after it. The attacker divides damage among several blockers and decides how much tramples over. Extra combats have no limit.
- **The turn:** there is priority in every step and before a main phase ends. Cleanup discards first, and triggers there are followed by another cleanup. A turn goes on when its player leaves. Nobody skips the first draw.
- **Permanents:** later effects win by timestamp, and setting a size replaces a `*`. An untap effect removes a stun counter. An Aura attached to nothing goes to the graveyard, and one put onto the battlefield asks what it enchants. A card that leaves and comes back is a new object.
- **Commander:** the owner chooses whether a commander goes to the command zone. Partners are two commanders. Mulligans go in rounds, and cards put back go to the bottom.
- **Mechanics:** Phyrexian mana, division chosen on casting (Magma Opus, Atarka), turning face up without the stack, two-faced token copies, day and night, Rooms, and meld.
- **Bots** block menace attackers in pairs, and hold Aetherize for after blocks. They pay life for Phyrexian mana only above 12 life.
- **Stops:** the game still passes for you in the new steps, except after first-strike damage in a combat of yours and when you can use ninjutsu. The phase sheet has a stop for each step.
- Tests: `tests/engine/rules.test.ts` has one test per rule. New phone tests in `tests/e2e/choices.e2e.ts`: splitting combat damage (trample, and several blockers), ordering two and three triggers, sending a commander to the command zone, a lone blocker against menace, and the stop after first-strike damage. Games have more steps now, so about 430 saved situations of the choice cases and 60 of `tests/e2e/phone.e2e.ts` moved to new seeds.
- Not on a phone yet: the question what an Aura put onto the battlefield enchants (not met in about 118 Sun Titan turns), and Phyrexian mana, Rooms, day and night and meld (no 100% deck reaches them). Engine tests cover them.

## Round 69 – Cards you play from another player (v0.85.0)

A bug report: Bot 3's Plargg and Nassari cast the player's Venser, Fervent Forger, and the player had to choose for it (and got the tokens).

- A permanent spell entered under the card's owner and then changed control, so its enters triggers, its choices and "whenever a creature you control enters" belonged to the owner. It now enters under the control of whoever cast it (608.3a), and that player controls its triggers (603.3a).
- The same fix for lands played from another player's exile (Klaw, Extract Power), creatures put onto the battlefield from another graveyard under your control (Reanimate, Debtors' Knell, Rise of the Dark Realms and others) and Journey to Eternity (110.2a). They no longer leave and join combat or count as a control change.
- A card that leaves a graveyard this way still counts as leaving its owner's graveyard.
- Tests: "cards you play from another player" in `tests/engine/rules.test.ts`, and a phone test in `tests/e2e/choices.e2e.ts` that casts an opponent's Tombstone and answers its trigger.

## Round 70 – Teenage Mutant Ninja Turtles: Turtle Power! (v0.86.0)

- **Turtle Power!** (Teenage Mutant Ninja Turtles Commander, 2026) is the 24th deck at 100%. Its commander is Heroes in a Half Shell; the four Turtles and Splinter can be partners (character select). 59 of its 88 different nonbasic cards were missing. They are compiled in `src/data/tmnt.ts`.
- **New mechanics:** Mutagen tokens (111.10v), squad with any cost and at 0 (702.157a), replicate (702.56a), character select partners (702.124i), damage doubled by counters (Raphael), a Mutagen with every token creation (Donatello), triggers from drawing that happen twice (Krang), Foods that make mana (Ninja Pizza), counters for mana from artifacts (Coin of Mastery), damage that becomes counters (Vigor), a permanent that keeps its own name as a copy (Irma), attacking copies for each other opponent (Shredder), options used once a turn (Lita), and creature cards that died this turn as targets (Continue?).
- **Changed for every deck:**
  - A card whose spell text is read line by line kept its target but lost the limit on it. Feed the Swarm, Putrefy, Despark, Annihilate, Mystic Retrieval, Call to Mind and others could target too much; now they target only what they say.
  - Tapping a permanent for mana is an event ("becomes tapped"), and sacrificing one for mana triggers "whenever you sacrifice".
  - "Leaves the battlefield" triggers of permanents that leave together see each other (603.10a).
  - Thriving lands, and Imperial Hullbreachers and other squad cards with another cost, are built.
- **Choices asked:** how many times squad and replicate are paid, up to four creature cards for Continue?, a creature of each opponent for Shellshock, the creature Here Comes a New Hero! copies, what Irma copies, the targets of Everything Pizza and Special Move, the option of Lita and Voracious Hydra, the milled card for Mole Module, the land for Lessons from Life, and "you may" for Bebop, Foot Chopper and Leonardo.
- **Bots** pay for Mutagens and squad, cast Continue? only after enough creatures died, keep Wave Goodbye for boards it hurts less, and use the new activated abilities. 200 bot games with the deck ended without a stall; it won 23% in a mixed pod.
- Tests: `tests/engine/turtlepower.test.ts` (62) and 34 cases in `tests/e2e/choice-cases.ts`. One is the question what an Aura put onto the battlefield enchants (Level Up), which no phone test reached before. 8 older cases and the Ruin Grinder phone test moved to new seeds.

## Round 71 – Hatsune Miku (v0.87.0)

The Secret Lair Commander deck Hatsune Miku (Trostani, Selesnya's Voice; 86 different nonbasic cards) is 100%: 50 cards were missing. Their lines are in `src/data/miku.ts`. Checked against the Comprehensive Rules of 6 November 2026 and each card's rulings.

- **Life:** Aetherflux Reservoir, Ancient Cornucopia, Lathiel, Nykthos Paragon, Cleric Class and others look at life gained this turn, on every player's turn. Invincible Hymn gains or loses the difference (119.5). Phyrexian Processor asks for any amount of life as it enters.
- **Tokens:** plain populate (701.36), copies of each token (Rhys), of the creature that entered (Bramble Sovereign) and eternalize (702.129). A creature that is gone is copied or measured as it last was (608.2h).
- **Demonstrate** for creature spells (Silverquill Lecturer) and convoke for them (Dazzling Theater, the first Room of a finished deck).
- **Mana:** Mirari's Wake and Vorinclex add a mana of a type the land made, also when the game taps for you, and you choose the type when you tap by hand. Lands tapped under an opponent's Vorinclex stay tapped for one untap step.
- **Costs and targets:** Halo Fountain untaps the creatures you choose; Pest Infestation takes up to X targets; Lathiel divides its counters as the trigger goes on the stack (601.2d).
- **Fixed for every deck:** activated mana abilities (Painted Bluffs, Relic of Legends, Baxter Building and others) no longer use the stack (605.3b). A land that becomes a creature gets the colours its text gives it. Planeswalkers with hexproof can't be targeted by "any target". A land that made more than a colour needed pays the generic cost with the rest. A spell whose further targets are all gone does nothing (608.2b). When a player loses while casting another player's card, it goes to its owner's exile (800.4a; the last fuzz run found this).
- Other cards that work now: Essence Warden, Zendikar Resurgent, Vitu-Ghazi Guildmage, Wayfaring Temple, Spawnwrithe, Giant Adephage, Jaspera Sentinel, Holdout Settlement, Blood Seeker.
- **Bots** time Finale, Storm Herd, populate and Halo Fountain, and don't pay Aetherflux Reservoir's 50 life unless they survive it.
- Tests: `tests/engine/hatsunemiku.test.ts` and 37 phone tests in `tests/e2e/choice-cases.ts`, one or more for each new choice. Ten seeded situations moved.

## Round 72 – Secrets of Strixhaven: Quandrix Unlimited (v0.88.0)

- **Quandrix Unlimited** (Secrets of Strixhaven Commander, 2026) is the 26th deck at 100%. Its commander is Zimone, Infinite Analyst. 50 of its 87 different nonbasic cards were missing. They are compiled in `src/data/quandrix.ts`.
- **New mechanics:** "your first spell with {X} each turn" (cost and triggers), X target creatures, X as the target's mana value (202.3e), doubling X of a spell on the stack (Unbound Flourishing), copies of activated abilities with {X}, Fractals with counters, base power (613.4b), modified creatures by the full rule (700.9), Channel, flash for a turn, skulk (702.118b), protection from multicolored (702.16), blocks limited to greater power, prime numbers of lands, and mana that only pays for {X} (Elementalist's Palette) or comes from counters without tapping (Mana Bloom).
- **Changed for every deck:**
  - A creature is modified with any kind of counter, or with an Equipment another player controls (700.9).
  - A spell whose targets are all picked after casting does nothing once none of them is legal (608.2b).
  - An adventure or omen has the colours of its own mana cost (202.2).
  - Bots cast creatures with {X} for more when they can.
- **Choices asked:** which creature gets Zimone's Hypothesis's counter and then odd or even, how Grove's Bounty is divided, what Expansion Algorithm proliferates, whose counters Kinetic Ooze doubles, the targets of Curse of the Swine, Run the Play, Silkguard, Decisive Denial, Nexus Mentality and Quandrix Command, and "you may" for Owlin Spiralmancer, Ingenious Prodigy, Tanazir Quandrix and The Goose Mother.
- **Bots** score spells with {X} by what X buys, use Channel only at high life, and counter with Decisive Denial, Quandrix Charm and Quandrix Command.
- Tests: `tests/engine/quandrixunlimited.test.ts` (50), and 32 cases in `tests/e2e/choice-cases.ts` with two more phone tests (Channel and paying for Quandrix Charm). Older phone cases whose games changed moved to new seeds.

## Round 73 – Clearer yes/no questions (v0.89.0)

- A player thought they were choosing for a bot: their own Suture Priest had triggered on Bot 1's Kinetic Ooze, and the sheet only said "Target loses 1?". It now says "Your Suture Priest", quotes the card's sentence, asks "Make Bot 1 lose 1 life?" and labels the button with the result. The rules part was right: the ability's controller chooses as it resolves (603.5).
- Every yes/no sheet of a trigger or ability names its card's controller and quotes the card.
- Tests: one phone test in `tests/e2e/phone.e2e.ts` and one in `tests/ui/table.test.ts`.

## Round 74 – Commander 2021: Prismari Performance (v0.90.0)

- **Prismari Performance** (Commander 2021, Strixhaven) is the 27th deck at 100%. Its commander is Zaffai, Thunder Conductor. 32 of its 81 different cards were missing. They are compiled in `src/data/prismari.ts`. Checked against the Comprehensive Rules of 6 November 2026 and each card's rulings.
- **New mechanics:**
  - Storm (702.40): it counts the spells every player cast before it. Five storm cards of other decks work now too: Empty the Warrens, Grapeshot, Chatterstorm, Radstorm and Hunting Pack.
  - The top cards of a library, cast free: Epic Experiment, Muse Vortex, Etali (every library), Sunbird's Invocation (revealed, not exiled), Dazzling Sphinx and Mind's Desire.
  - Copies: of any instant or sorcery on the stack (Dualcaster Mage, Naru Meha), of each one you cast (Swarm Intelligence), for everything else a spell or ability could target (Radiant Performer, 707.10d), and of a card in a graveyard (Wildfire Devils).
  - Mana that does something: Pyromancer's Goggles copies the red spell it pays for, Jaya's mana pays only for instants and sorceries, and Mage-Ring Network stores counters and turns any number of them into mana (605.3b).
  - Living Lore is as big as the card it exiled; Jaya's emblem lets you cast from the graveyard; Humble Defector changes sides; Sly Instigator's creature can't be blocked until your next turn; each owner chooses for Aetherspouts, in turn order.
- **Changed for every deck:** a spell cast with flashback, or one that "would be exiled instead", is exiled when any effect counters it, ward and a declined "counter unless" too (702.34a).
- **Hatsune Miku:** Finale of Devastation asks whether to search the library or only the graveyard, and shuffles only a library it searched (701.23). Halo Fountain can be activated with a creature that is still untapped but taps for the mana (601.2g).
- **Choices asked:** see "Goals added in v0.90.0" in `docs/MECHANICS.md`.
- **Bots** cast X spells for as much as they can, use Seething Song and the Network only when a card in hand needs it, copy the biggest spells with their Wizards, and keep Aetherspouts for an attack that would nearly kill them.
- Tests: `tests/engine/prismariperformance.test.ts` (41), 34 cases for the deck and one for Finale of Devastation in `tests/e2e/choice-cases.ts`. Seven older phone cases whose games changed moved to new seeds.

## Round 75 – Commander 2021: Quantum Quandrix (v0.91.0)

- **Quantum Quandrix** (Commander 2021, Strixhaven) is the 28th deck at 100%. Its commander is Adrix and Nev, Twincasters. 34 of its 79 different cards were missing. They are compiled in `src/data/quantum.ts`. Checked against the Comprehensive Rules of 6 November 2026 and each card's rulings.
- **Tokens:** Adrix and Nev double them after the other effects, so the extra ones are the same in everything, counters and copied card included (614.5, 616.1). Esix asks which creature the first tokens of each of your turns copy; the rest of the effect waits. Crafty Cutpurse takes tokens before anything else applies (616.1b). Theoretical Duplication copies each nontoken creature that enters under an opponent's control.
- **New mechanics:**
  - Level up (702.87) with level symbols (711), split second (702.61) and graft (702.58) on creatures and lands.
  - "Becomes monstrous" triggers that know X (701.37), and costs with {X}{X}.
  - Creatures with no abilities: Ruxa's bonus, the card he returns, and combat damage as though they weren't blocked (510.1c), asked for each blocked one.
  - Triggers with several targets (Terastodon, 603.3d).
  - Master Biomancer's counters and Mutant type as creatures enter (614.12), Geometric Nexus and Paradox Zone, Golden Ratio, Reef Worm's chain of tokens and more.
- **Phone:** an ability with X and a target asks for X first. A monstrous creature no longer says so twice.
- **Choices asked:** see "Goals added in v0.91.0" in `docs/MECHANICS.md`.
- **Bots** level up, save up counters on Geometric Nexus, use the largest useful X, and answer a good creature spell with Theoretical Duplication.
- Tests: `tests/engine/quantumquandrix.test.ts` (46) and 31 cases in `tests/e2e/choice-cases.ts`. Three older phone cases whose games changed moved to new seeds.

## Round 76 – Card text audit and fixes (v0.92.0)

- All 1,571 cards of the 28 decks at 100% were compared with their official text and rulings. 111 differed, and all are fixed. The summary is `docs/card-audit.md`. Checked against the Comprehensive Rules of 6 November 2026.
- **Targets are chosen on the stack (601.2c, 603.3d).** "Up to N target ...", second targets, one target for each opponent and the like used to be asked on resolution. Now `askAims` asks the effect's own question as the spell or ability goes on the stack (`PendingUpTo.aim`) and keeps the answer in `StackItem.aimed`. On resolution the question answers itself with the targets that are still legal (608.2b). Ward sees each of them, copies keep them or get new ones (707.10c), and the stack in the app shows them. The kinds are in `AIMS` (game.ts).
- **"When you do" and "when that creature dies" (603.12, 603.7):** Yuna's Whistle, Espers to Magicite, Heroic Sacrifice and The Thing put a second ability on the stack, with its own targets.
- **Damage, not life loss (120.3):** `lose.dealt`, set by the compiler for every "deals N damage to each opponent" or "to you".
- **Order of the text (608.2c):** removal comes before the token, Treasures or search it gives, and those go to who controlled the permanent (`StackItem.theirs`).
- **As it enters, not after (614.12):** riot (goal `riot`, `def.riot`) and Sin's counters (`def.entersDrain`) are part of entering.
- **Station marks (722.2):** bonuses such as Borg Scout Sphere's wait for their number of charge counters, and S.S. Botany Bay and U.S.S. Defiant become creatures at 8.
- **Chosen on resolution:** the type for Kindred Dominance and the colour for Borg Incursion (`chooseNow`), and which counter moves (goal `moveKind`: Nesting Grounds, Rikku, Resourceful Defense).
- The rest are single cards: see the tests' names.
- `HoldChoice` and `GameState.holdAsks` are gone: Grasp of Fate asks like every other "for each opponent" target.
- Tests: `tests/engine/card-audit.test.ts` (77).

## Round 77 – Abilities given by Equipment (v0.93.0)

- Astrologian's Planisphere triggered while nothing was equipped (reported by the player). "Equipped creature has 'Whenever ...'" is an ability of the creature, so it now comes from `grants.triggers`: the equipped creature is the source, its controller is "you", and moving the Equipment in response doesn't move the counter (113.3c, 113.7a).
- A new Equipment or Aura that gives such an ability uses `grants.triggers`, never its own `triggers`. The other Equipment and Auras of the 100% decks were checked for the same mistake: none had it.

## Round 78 – The game log tells which creatures died (v0.94.0)

- A player reported that Dreadhorde Invasion didn't grow their Zombie Army. The replay showed amass was right (701.47a): the 2/2 Army had died to Electric Seaweed on Bot 3's turn, and the next upkeep started a new one at 1/1. Nothing on screen said so.
- The log now has a line for each creature that dies, with its size and controller, and for each amass, with the Army's new size.
- The phone log and the footer's last line use "You" and "Bot 1" instead of P0 and P1, as the desktop history did (`logLine` in `src/ui/table.ts`). Both show the last 120 lines (80 before).
- Tests: a scenario test for a new Army after the old one dies, a wording test, and a phone test that reads the log.

## Round 79 – Format rules (v0.95.0)

- `docs/formats/` has one file for each Magic format: the 26 on Wizards' formats page, 7 more from the Comprehensive Rules and the banned lists, and 7 community formats. `docs/formats/README.md` is the index. Each file names its sources.
- Documentation only: the app still plays four-player Commander.
- The files are a snapshot of the official pages in December 2026; no script in the repo updates them. Banned lists change several times a year, so check the official list before using one in the app.
- The community formats' own sites could not be opened. Read them before building one of those formats, Duel Commander included.

## Round 80 – X = 0, unpaid multikicker and {C} costs (v0.96.0)

- X can be 0 (107.3a, 601.2b) and multikicker can be paid no times (702.33c). Batroc the Leaper couldn't be cast with two or three lands, Everflowing Chalice couldn't be cast for {0}, and Altered Ego always needed one mana more. `xActions` now lists these casts for the player; `legalActions`, and so the bots, still gets the largest X only.
- When X = 0 is all a player can pay for, the hand marks the card as playable and the app stops for it only if that does something useful (`worthAtZero`); the sheet offers it for every {X} spell.
- `{C}` in a cost is `Cost.C` (107.4c) and is paid only with colorless mana. `payFrom` tries the colours first and then the other way round, so a pain land goes where it is needed. 17 cards changed, all in the unfinished Eldrazi decks.
- The sheet says "Kick once", "Kick 2 times" or "without kicking". The old test for the label (`xTimes === 2`) also called the X of Hangarback Walker, which costs {X}{X}, a kick.
- The choices for a second Army (amass) and a second Jace token (empower Jace) had no test at all, although the to-do list said so. They now have engine tests and seeded phone tests: `tests/e2e/ambush.ts` plays seat 0 to them. A copied Jace has no loyalty and a copied Army is 0/0, so plain copies die (704.5f, 704.5i): the second Jace comes from Fatehold Charm while an opponent's Teferi's Reproach has the first phased out, and the Armies are Venser's copies under Elspeth's +2/+2 emblem.
- Those tests found two bugs. The choice showed both Jace tokens as "Jace (planeswalker)", and now shows their loyalty; and the table stacked tokens with different loyalty as one.

## Round 81 – Commander 1v1 against a bot (v0.97.0)

- The landing page has a switch, 4 players or 1v1. It is remembered, and the bots that sit out keep their decks. A saved 1v1 game says so.
- Two-player rules, checked against the Comprehensive Rules of 6 November 2026: the player who goes first skips the draw step of their first turn (103.8a), and no mulligan is free (103.5c, `mulliganCost`). A bot's automatic redraw costs it a card as well. Games with more players are unchanged.
- Desktop: the one opponent gets the whole width.
- `docs/multiplayer.md` describes the setup and the plan for playing a friend by QR code, which is not built.
- Tests: `tests/engine/duel.test.ts` (7), a phone and a desktop test in `tests/e2e/phone.e2e.ts`, and `HUMAN_PLAYERS=2` for the human-like soak.

## Round 82 – Whose cards a proliferate lists (v0.98.0)

- A player asked why Bot 1's Bane of Progress was in their proliferate (Tidus). The rules are right: any permanent or player with a counter can be chosen (701.34a), but the sheet didn't say so.
- When other players' cards are listed, each owner's cards get a heading ("Your cards", "Bot 1's cards – tick only to give them more counters"; `groupHeading` in `src/ui/table.ts`), and the text says you don't have to choose them. Nothing is ticked at first, as before.
- Small cards in choice sheets showed the printed power and toughness, with the counters badge on top of the power. They now show the real size (`tileStats`), with the counters above it.
- Tests: `groupHeading`, and a phone test with a seeded Counter Blitz game.

## Round 83 – Modern Horizons 3: Eldrazi Incursion (v0.99.0)

- **Eldrazi Incursion** (Modern Horizons 3, 2024) is the 29th deck at 100%. Its commander is Ulalek, Fused Atrocity. 52 of its 94 different cards were missing. They are compiled in `src/data/eldrazi.ts`. Checked against the Comprehensive Rules of 6 November 2026 and each card's rulings.
- **New mechanics:**
  - Annihilator (702.86), devoid (702.114), emerge (702.119), overload on a card that says "target" (702.96), two kickers on one card (702.33c), bloodthirst given to other creatures (702.54) and experience counters (122.1).
  - Ulalek copies every spell, activated and triggered ability you control (707.10); copies may get new targets.
  - Scions and Spawns, whose mana ability only sacrifices, and lands whose mana is limited (Eldrazi Temple, Shrine of the Forsaken Gods, Corrupted Crossroads).
  - Switched power and toughness (613.4d), a permanent that becomes a colorless land (Imprisoned in the Moon), ward paid with a sacrifice, "choose three" with repeats (700.2d), Morophon's reduction of coloured mana only, and casting from the top of the library with Mystic Forge.
- **Changed for every deck:**
  - {C} costs (v0.96.0, 107.4c) now also work with filter lands, charge lands, Scions and Spawns and lands with limited mana, and hybrid {C/W} symbols take colorless mana or that colour (107.4e).
  - Cards with devoid are colorless for every effect that looks at colours.
  - Cost reductions and taxes also change alternative costs: overload, flashback, emerge and the like (601.2f).
- **Star Trek decks:** Temporal Tribulation exiled its first target while its second target was still being chosen. Now nothing happens before it resolves (601.2c).
- **Choices asked:** see "Goals added in v0.99.0" in `docs/MECHANICS.md`.
- **Bots** pay a kicker that has something to hit, emerge only with a creature they can spare (never the commander), and use Eldrazi Confluence, Imprisoned in the Moon and Eldrazi Displacer on something worth it.
- **Attachments:** a creature that Imprisoned in the Moon turns into a land loses its other Auras and its Equipment (704.5m, 704.5n). The fuzz test found this.
- Tests: `tests/engine/eldrazi.test.ts` (74), 41 cases for the deck in `tests/e2e/choice-cases.ts` and two phone tests in `choices.e2e.ts` (Eldrazi Confluence with repeated modes, Eldrazi Temple's limited mana by hand). One older phone case whose game changed moved to a new seed.

## Round 85 – Lorwyn Eclipsed: Blight Curse (v0.101.0)

- **Blight Curse** (Lorwyn Eclipsed Commander, 2026) is the 30th deck at 100%. Its commander is Auntie Ool, Cursewretch. 48 of its different cards were missing. They are compiled in `src/data/blight.ts`. Checked against the Comprehensive Rules of 6 November 2026 and each card's rulings.
- **New mechanics:**
  - -1/-1 counters: they cancel +1/+1 counters in pairs as a state-based action (122.3, 704.5q), proliferate can add them, and cards count or remove them. Permanents enter with them, and abilities add or remove them as a cost.
  - Blight N (701.68) as an effect, as a ward cost and as an optional additional cost. Without a creature it can't be paid (701.68b).
  - Wither (702.80), persist (702.79), exalted (702.83), clash (701.30) and unpreventable damage (615.12).
  - Triggers when -1/-1 counters are put on a creature: once per counter, once per event, or only when you put them there (122.6a). Counters given as a creature enters count too.
  - An ability only opponents may activate (Oft-Nabbed Goat), life and toughness exchanged (Tree of Perdition, 119.7), a permanent that is only a Treasure from then on (Vraska).
- **Changed for every deck:** "Whenever another creature dies" no longer sees the source's own death (Pitiless Plunderer, Sifter of Skulls, Poison-Tip Archer and others). Ward triggers that are set off while another question is open go on the stack at once. Creatures with ward can be chosen when damage or counters are divided, and their ward triggers (601.2c, 702.21a).
- **Choices asked:** see "Goals added in v0.101.0" in `docs/MECHANICS.md`.
- **Bots** blight a creature they can spare, prefer one that survives, and stop making tokens when Flourishing Defenses and Blowfly Infestation would go on for ever.
- **Divide sheet:** "All" gives one target everything that is left. A soak with Fire Covenant for 29 needed 29 taps.
- Tests: `tests/engine/blight.test.ts` (48) and 59 cases for the deck in `tests/e2e/choice-cases.ts`.
