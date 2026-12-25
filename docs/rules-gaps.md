# Engine against the Magic rules

Audit of the engine at v0.84.0 against the [Comprehensive Rules of 6 November 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt). Rule numbers are from that text. This file is written by hand.

**How checked:** *Tested* means a small game was played and gave the wrong result. *Code* means it was read in `src/engine/game.ts` and not played. The audit covered the general rules, not every card's own text, so card-level differences can still exist (see `RULES_GAPS` in `scripts/card-type-notes.ts`).

## A. Wrong results in ordinary games

| # | Rule | Magic says | The engine does | Checked |
|---|---|---|---|---|
| A1 | 702.16 Protection | A permanent with protection from a colour can't be targeted, damaged, blocked or enchanted by that colour. | Protection from a colour does nothing against most real cards: `protectedFrom` reads `def.colors`, which 6,017 of 6,586 cards don't have, instead of `colorsOf`. Swords to Plowshares can target Stormbreath Dragon, and a white creature can block it. Also Karmic Guide; Akroma, Angel of Fury; Sword of Light and Shadow. | Tested |
| A2 | Card text ("each opponent loses 1 life and you gain 1 life") | You gain the amount once. | `drain` gains it once per opponent: 3 life instead of 1 in a four-player game. Ayara, Bontu's Monument, Kang, Niv-Mizzet, Zulaport Cutthroat. (Gray Merchant gains the total, which is right for that card.) | Tested |
| A3 | 120.3f, 702.15b Lifelink; 702.2b Deathtouch | They work on all damage, not only combat damage. | Damage from abilities, "bite" spells and Warstorm Surge style triggers ignores both. Fights use deathtouch but not lifelink. A Grave Titan's Bite Down does not kill a 9/9. | Tested |
| A4 | 603.4 "If" conditions | The condition is checked again as the ability resolves. | It is checked only when the ability triggers, unless the effect has its own check. Removing the needed artifact in response changes nothing. | Tested |
| A5 | 704.3, 603.10a Deaths | Creatures that die together all see each other die. | Deaths from damage, combat or toughness 0 happen one by one. Three Zulaport Cutthroats killed by Blasphemous Act trigger 6 times instead of 9; two dying in combat 3 times instead of 4. "Destroy all" is right. | Tested |
| A6 | 603.6a Entering | Creatures that enter together all see each other enter. | The first one sees the second, but not the other way round. | Tested |
| A7 | 510.1c Damage division | The attacker divides damage among its blockers, and chooses how much tramples over. | Divided automatically in block order: lethal to each, the rest to the last blocker, or to the player with trample. | Tested |
| A8 | 510.4 First strike | Two damage steps, with triggers and priority between them. | Both are dealt before anyone can act, and first-strike triggers wait until after regular damage. | Tested |
| A9 | 103.8c First draw | Nobody skips the first draw in a multiplayer game. | The first player skips it. | Tested |
| A10 | 122.1d Stun counters | Any untapping removes a stun counter instead. | Only the untap step does this. Untap spells and abilities untap the permanent and leave the counter. | Tested |
| A11 | 726.4 Monarch | When the monarch leaves the game, the active player becomes the monarch. | The player who left stays the monarch, so nobody draws. | Tested |

## B. Turn structure and priority

| # | Rule | Magic says | The engine does | Checked |
|---|---|---|---|---|
| B1 | 500.2, 507.2, 511.1 | Players get priority in every step, and before each main phase ends. | No window in the beginning of combat or end of combat steps, nor for opponents before a main phase ends with an empty stack. Opponents can't tap an attacker before attacks. | Tested |
| B2 | 508.1, 509.1 Declaring | All attackers are declared at once, then all blockers; then abilities trigger. | One creature at a time. "Becomes tapped" and "blocks" triggers can go on the stack and resolve halfway through. | Tested |
| B3 | 509.1 Before blocks | The defender acts in the declare attackers step, then declares blocks. | Defenders can also cast between their own block declarations. | Code |
| B4 | 702.111b Menace | A single blocker is not a legal block. | One blocker can be declared; it is removed when blocks are done, with no warning from the engine. | Tested |
| B5 | 514.1, 514.2 Cleanup | Discard to hand size first, then damage and "until end of turn" effects end. | The other way round. | Code |
| B6 | 514.3a Cleanup triggers | Triggers in cleanup get priority there, then another cleanup step. | They wait until the next player's upkeep. | Tested |
| B7 | 800.4j Leaving | If the active player loses, the turn continues to its end. | The turn ends at once and the next one starts. | Tested |
| B8 | Extra combats | No limit. | At most three waiting at once. | Code |

## C. Triggers and the stack

| # | Rule | Magic says | The engine does | Checked |
|---|---|---|---|---|
| C1 | 603.3b Order | You put your own simultaneous triggers on the stack in any order. | The engine's order. The order between players is right. | Tested |
| C2 | 726.2 Monarch | The end-step draw and the combat-damage steal are triggered abilities. | They happen at once, with no chance to respond. | Tested (draw), code (steal) |
| C3 | 702.62a, 702.88a | Suspend and rebound are triggered abilities. | They happen at once. | Code |
| C4 | 603.7 Delayed triggers | "At the beginning of the next end step" (sacrifice, exile, return) and Myriad's exile use the stack. | They happen at once. | Code |
| C5 | 603 Card triggers | Howling Mine, Arcane Denial, Gift of Immortality, U.S.S. Farragut, Sarkhan's emblem and some combat-damage effects (Hunter's Insight, Human Torch, Right of Vengeance, Grilka) use the stack. | They happen at once. | Code |

## D. Permanents, size and state-based actions

| # | Rule | Magic says | The engine does | Checked |
|---|---|---|---|---|
| D1 | 613.4b Setting size | "Base power and toughness 4/4" replaces a \*/\* creature's own count. | The count is added on top: Master of Etherium set to 4/4 is 8/8. | Tested |
| D2 | 613.7 Timestamps | When two effects set the same thing, the later one wins. | No layers or timestamps. An Aura or Equipment that sets the size always wins over a later "until end of turn" effect, and "loses flying" always beats "gains flying". | Tested (size), code (keywords) |
| D3 | 704.5m Auras | An Aura attached to nothing goes to the graveyard. | It stays, for example Mirage Mirror as a copy of an Aura. | Tested |
| D4 | 303.4f Auras | An Aura put onto the battlefield by an effect enters attached to something you choose. | Those cards don't offer Auras (Angel of Indemnity, Serra Paragon, Sevinne's Reclamation). | Code |
| D5 | 400.7 New object | A card that leaves and comes back is a new object, so spells aimed at the old one fizzle. | It keeps its identity, so the spell still hits it. | Tested (zones moved by hand) |
| D6 | 120.3c Planeswalker creatures | Damage to one also removes loyalty. | It only marks damage. | Code |
| D7 | 122.1c Shield counters | One counter prevents each damage event. | It is applied after the damage is marked, so several damage events before the check cost one counter. | Code |
| D8 | 122.3, 704.5q Counters | +1/+1 and -1/-1 counters are separate kinds until they cancel. | One signed number. The size is the same, but cards that look for one kind see only the net. | Code |
| D9 | 616 Replacement effects | The affected player chooses the order. | A fixed order. | Code |

## E. Commander and start of the game

| # | Rule | Magic says | The engine does | Checked |
|---|---|---|---|---|
| E1 | 903.9a, 903.9b | You may put your commander in the command zone, or leave it in the graveyard, exile, hand or library. | It always goes to the command zone. | Tested |
| E2 | 702.124 Partner | Two commanders. | One; the partner is shuffled into the deck. | Code |
| E3 | 103.5 Mulligan | Cards put back go to the bottom of the library. | They are shuffled in. | Tested |
| E4 | 103.5 Mulligan | Everyone decides, then all mulligans happen together, in rounds. | One player finishes, then the next. | Code |

## F. Mechanics not built, or built in part

| # | Rule | Difference |
|---|---|---|
| F1 | 107.4f Phyrexian mana | Paid as coloured mana; paying 2 life is not offered. |
| F2 | 601.2d Dividing | Magma Opus divides its damage on resolution, not on casting. |
| F3 | 701.34a Proliferate | Players with poison counters can't be chosen. |
| F4 | 702.37, 701.40b Morph, manifest | Turning a creature face up is an ability on the stack, so opponents can respond. In Magic it is a special action. |
| F5 | 702 Converge | Painful Truths always uses as many colours as possible. |
| F6 | 707.8a | A token copy of a transforming card has only one face. No supported card makes one. |
| F7 | — | Meld, day and night, and Rooms are not built. No supported deck needs them. |
| F8 | — | Scute Swarm stops at 32 tokens, to keep the game playable. |

## Suggested order

1. A1, A2 and A3: small changes to existing functions, wrong in common games.
2. A4, A5, A6, A10, A11, D1 and D3: contained rules fixes.
3. A9, E1 and E3: start of game and commander. E1 needs a new choice.
4. A7, A8, B1 and C1: new choices, screens and stops, so they change how a turn feels.
5. C2 to C5 and D2: larger rewrites.
