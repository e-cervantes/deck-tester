# Engine against the Magic rules

Audit of the engine at v0.84.0 against the [Comprehensive Rules of 6 November 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt). The audit found 45 differences and all were worked through in the same version (docs/PLAN.md Round 68; tests in `tests/engine/rules.test.ts`). This file lists what is still different, and is written by hand.

The audit covered the general rules, not every card's own text. Card-level differences are in `docs/card-audit.md` and in `RULES_GAPS` in `scripts/card-type-notes.ts`.

Before you change how a rule works, look it up again: the [Magic rules page](https://magic.wizards.com/en/rules) links the latest Comprehensive Rules. When you find a new difference, add a line here with its rule number.

## Still different

| Rule | Magic says | The engine does |
|---|---|---|
| 616.1 Replacement effects | The affected player chooses the order. | A fixed order that is best for that player in the cases that exist (another prevention effect is used before a shield counter). When tokens are created: Crafty Cutpurse first (616.1b; those of several players in turn order), then Divine Visitation, Esix and Adrix and Nev. Nobody is asked. |
| 613 Layers | All continuous effects apply in layers. | Timestamps decide between effects that set the size, and between gaining and losing a keyword. Other effects apply in a fixed order. |
| 122.3, 704.5q Counters | +1/+1 and -1/-1 counters are separate kinds until they cancel. | One signed number. They cancel before anyone can act, so only a card that looks between the two would notice. |
| 107.4c Colourless mana | {C} can be paid only with colourless mana. | {C} in a cost is paid with any mana. |
| 508.1, 509.1 Declaring | All attackers are declared at once, then all blockers. | You tap them one at a time, and can take one back. Nothing triggers and nobody can act until you are done, so the result is the same. |
| 709.5 Rooms, 702.145 daybound | | The mechanics are built. Dazzling Theater // Prop Room works; every other Room and every daybound card in the deck files still has text the engine can't read, so they are flagged. |
| 712.4 Meld | | Only Gisela and Bruna into Brisela, the one pair in the deck files. |
| 702.150 Compleated | | Built with Phyrexian mana, but the one card with it is flagged for its other text. |
| 107.3 Spells with {X} | X can be 0. | A spell isn't offered with X = 0, because it would do nothing or die at once. Exceptions: squad, replicate and Entrancing Melody (a token has mana value 0). |
| 603.3d Kinetic Ooze | With X of 10 or more, the creatures whose counters double are targets, chosen as the ability goes on the stack. | They are chosen when it resolves. |
| 601.2c, 603.3d Targets | Targets are chosen as the spell or ability goes on the stack. | 51 cards choose all or some of them on resolution: section 4 of `docs/card-audit.md`. |
| Scute Swarm | No limit. | It stops making copies of itself at 100, to keep the game playable. |

## Audit lines that were wrong

- **Proliferate (701.34a):** players with poison counters could already be chosen.
- **Converge:** Painful Truths uses as many colours as it can, but you can spend fewer: tap mana by hand first.
