# Engine against the Magic rules

Audit of the engine at v0.84.0 against the [Comprehensive Rules of 6 November 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt). The audit found 45 differences and all were worked through in the same version (docs/PLAN.md Round 68; tests in `tests/engine/rules.test.ts`). This file lists what is still different, and is written by hand.

The audit covered the general rules, not every card's own text. Card-level differences are in `docs/card-audit.md` and in `RULES_GAPS` in `scripts/card-type-notes.ts`.

Before you change how a rule works, look it up again: the [Magic rules page](https://magic.wizards.com/en/rules) links the latest Comprehensive Rules. When you find a new difference, add a line here with its rule number.

## Still different

| Rule | Magic says | The engine does |
|---|---|---|
| 103.5 Bots' mulligans | With more than two players only the first mulligan is free. | A bot in a pod redraws up to twice for free. In a two-player game each redraw costs it a card. |
| 616.1 Replacement effects | The affected player chooses the order. | A fixed order that is best for that player in the cases that exist (another prevention effect is used before a shield counter). When tokens are created: Crafty Cutpurse first (616.1b; those of several players in turn order), then Divine Visitation, Esix and Adrix and Nev. Nobody is asked. |
| 613 Layers | All continuous effects apply in layers. | Timestamps decide between effects that set the size, and between gaining and losing a keyword. Other effects apply in a fixed order. |
| 122.3, 704.5q Counters | +1/+1 and -1/-1 counters are separate kinds until they cancel. | One signed number. They cancel before anyone can act, so only a card that looks between the two would notice. |
| 106.5 "Any color" without colours | A land that makes mana of a color in your commander's color identity makes nothing for a colourless commander. | It makes one mana that pays generic costs, never {C}; tapped by hand it counts as {C}. |
| 508.1, 509.1 Declaring | All attackers are declared at once, then all blockers. | You tap them one at a time, and can take one back. Nothing triggers and nobody can act until you are done, so the result is the same. |
| 709.5 Rooms, 702.145 daybound | | The mechanics are built. Dazzling Theater // Prop Room works; every other Room and every daybound card in the deck files still has text the engine can't read, so they are flagged. |
| 712.4 Meld | | Only Gisela and Bruna into Brisela, the one pair in the deck files. |
| 702.150 Compleated | | Built with Phyrexian mana, but the one card with it is flagged for its other text. |
| 601.2c Strive with no targets | "Any number of target creatures" can be none. | A strive spell needs at least one target. |
| 101.4 Choices by several players | Players choose in turn order, then it happens at once. | "Each player sacrifices" works this way since v0.100.0. Lorehold Charm's "each opponent sacrifices a nontoken artifact" still resolves one opponent at a time. |
| Scute Swarm | No limit. | It stops making copies of itself at 100, to keep the game playable. |

## Audit lines that were wrong

- **Proliferate (701.34a):** players with poison counters could already be chosen.
- **Converge:** Painful Truths uses as many colours as it can, but you can spend fewer: tap mana by hand first.
