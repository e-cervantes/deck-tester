# Card text audit

Audit of v0.91.0: every card of the 28 fully supported decks (1,571 different cards) against its official Oracle text and rulings (Scryfall's copy of 25 December 2026) and the [Comprehensive Rules of 6 November 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt). This file is written by hand.

**Result: 111 cards differed from what is printed, and all of them are fixed in v0.92.0** (`docs/PLAN.md` Round 76). Tests: `tests/engine/card-audit.test.ts` and the engine tests of each deck.

| What differed | Cards |
|---|---|
| Wrong result | 37 |
| Life loss instead of damage (120.3) | 7 |
| Things happened in the wrong order (608.2c) | 6 |
| Targets chosen on resolution (601.2c, 603.3d) | 49 |
| Smaller timing differences | 12 |

The first version of this list had 113 cards. Two were wrong: SOLDIER Military Program and Cloud's Limit Break already did what they say.

The same fixes also changed cards that were not on the list:

- Targets chosen on the stack: Grasp of Fate, Shuttlecraft Galileo, The Thing and Kinetic Ooze.
- "Deals damage to each opponent" is damage, not life loss, on every card (Guttersnipe and Impact Tremors, for example).
- Alhammarret's Archive and Rhox Faithmender double life gain on their own, as Boon Reflection does.
- Incubation // Incongruity exiles before its token enters.
- Temporal Tribulation needs two permanents to target, and Yuna's Decision at least one card (601.2c).

## How it was checked

1. Stored text, types, mana cost, size, loyalty and colour identity were compared with the official data by script.
2. Each card's text was read next to the rules the engine runs for it.
3. Suspected differences were tried in a small test game or traced in the engine code.

Not covered: cards in decks that are not 100% were only checked with text patterns, not read.

## Still different

None that is known. Astrologian's Planisphere, which triggered with nothing equipped, was missed by the audit and fixed in v0.93.0. When you find a new one, add it here and to `RULES_GAPS` (`scripts/card-type-notes.ts`), and delete both lines when it is fixed.
