# Claude to-do list

Open engine, docs and test work after v0.65.0. Strike through an item when it is done and note the version, like the handoff files.

## Engine: choices the engine still makes for the player

1. ~~"Greatest power" sacrifices: the engine picks the creature.~~ Done in v0.69.0.
2. ~~Hideaway: the engine picks the hidden card, and playing it puts it onto the battlefield instead of casting it.~~ Done in v0.69.0.
3. ~~Older targets and modes: Ram Through, Monstrous Onslaught, Angel of the Ruins, Summon: Kujata, Elder Gargaroth, read ahead.~~ Done in v0.69.0. Ram Through, Elder Gargaroth and Summon: Kujata already asked.
4. ~~Master Transmuter's and Sai's artifact costs, and the Myr that Myr Battlesphere taps.~~ Done in v0.69.0. Also the permanents tapped as a cost (Whirler Rogue, Relic of Legends, Captain Janeway, Endgame).
5. ~~The remaining Sublime Epiphany modes (Codex waits on these, see `codex-handoff.md` "Open mobile work").~~ Done in v0.69.0. All five modes were built in v0.57.0; the caster now also picks the ability it counters.

24. ~~Auto-picks found by the v0.74.0 and v0.75.0 audits: 118 cards chose something for the player.~~ Done in v0.76.0: all of them ask now, and v0.77.0 added how many cards delve exiles.
25. ~~The same audit for enchantments, planeswalkers and lands that are not artifacts or creatures.~~ Done in v0.78.0 (`docs/enchantments.md`, `docs/lands.md`): 20 of the 241 cards chose something or differed from the card, and all are fixed.
26. ~~Rules that differ from the card, found by the same audit (`RULES_GAPS` in `scripts/card-type-notes.ts`).~~ Done in v0.76.0. Converge pays with as many colours as it can; tap mana by hand to pay with fewer.
29. ~~Magma Opus divides its 4 damage as it resolves. The rules divide it as it is cast, so an opponent would know the targets before responding.~~ Done in v0.84.0.

## Engine: lands still played differently (`docs/MECHANICS.md`, section 3, "Lands")

6. ~~Filter lands and the {1}, {T} two-mana lands make one mana, without the colour change.~~ Done in v0.68.0.
7. ~~Path of Ancestry scries as the spell is cast, not as it resolves.~~ Done in v0.68.0.
8. ~~Spinerock Knoll counts life loss as damage.~~ Done in v0.68.0.
9. ~~Bojuka Bog targets an opponent only, not yourself (bots must not exile their own graveyard if this changes).~~ Done in v0.68.0.
10. ~~Mana with spending limits (Avengers Tower, Haven of the Spirit Dragon, Plaza of Heroes, Secluded Courtyard, Unclaimed Territory, Villainous Hideout) taps by hand only for {C}: the mana pool does not remember spending limits.~~ Done in v0.68.0.

## Engine: not built

11. ~~Level 3 lookahead bots.~~ Done in v0.73.0.
12. ~~Transform and modal double-faced cards.~~ Done in v0.78.0 (`docs/PLAN.md` Round 61). Still flagged: meld, day and night, Rooms, prepare, and faces whose own text is not built.
13. ~~General adventures (only the three adventure cards in the omen table work).~~ Done in v0.78.0, with split cards, aftermath and fuse.
14. Raising coverage of the other precons. After v0.91.0: 2,309 of 6,586 cards are finished, 28 decks are 100% (Prismari Performance was added in v0.90.0, Quantum Quandrix in v0.91.0), and the 150 decks below 100% have 34-72% of their different nonbasic cards (median 49%). Reality Fracture is complete: its one Commander deck, Multiverse Reforged, was finished in v0.83.0. Now: the ten Strixhaven decks. Lorehold Legacies, Lorehold Spirit, Prismari Artistry, Prismari Performance, Quandrix Unlimited and Quantum Quandrix are done; cards left in the others: Witherbloom Witchcraft 40, Silverquill Statement 43, Witherbloom Pestilence 43, Silverquill Influence 50. `docs/PLAN.md` Rounds 61, 63–65, 72, 74 and 75.
32. Kinetic Ooze: with X of 10 or more, the creatures whose counters double should be targets of the enters trigger (603.3d); now they are chosen when it resolves. Needs a trigger with "any number of target creatures" next to its other target.
33. Card text audit of v0.91.0: 113 cards of the 100% decks differ from their printed text. The list is `docs/card-audit.md`: 37 with a wrong result (start here), 7 that lose life instead of dealing damage, 6 in the wrong order, 51 with targets chosen on resolution, 12 small timing differences.

## Engine: requests from Codex (`claude-handoff.md`)

22. ~~Attacks on planeswalkers that change (ninjutsu, redirect) and a query for named counters.~~ Done in v0.70.0.
23. ~~Redirected attacks (Portal Mage, Misleading Signpost, Tuvok): the engine picks the new player, and planeswalkers are not offered.~~ Done in v0.72.0. They work on opponents' attackers too.

## Docs

15. ~~Stale lines in `docs/PLAN.md` "Known limitations":
    - "Creatures cannot attack planeswalkers yet" (built in Round 49).
    - "Effects with up to N targets beyond the first still pick for you" (mostly player choices now).
    - "No layers or replacement effects beyond the commander one" (life-gain replacement exists).~~ Done in v0.69.0.

## Tests

16. ~~Seeded phone tests for three v0.62.0 choices.~~ Done in v0.69.0, at new seeds:
    - Ruin Grinder (`may:wheel`): RevivalTranceFinalFantasyVi_FIC, seed 2, action 704.
    - Chekov (`name:chekov`): LandingParty_TRC, seed 1, action 583.
    - Dig Through Time (`cards:dig`): ScionsSpellcraftFinalFantasyXiv_FIC, seed 7, action 523.
17. ~~The phone tests "mobile drag handles attack and cancels off target" and "mobile drag handles controller and cancels off target" failed on the base at v0.66.0. Both passed in the full run at v0.68.0 (after PR #68); "attack" has been intermittent, so watch it.~~ Done in v0.70.0: Chromium drops a tap sent right after a drag, so the tests now pause first.
18. ~~The soak (`tests/e2e/human.e2e.ts`) logs action types only. Logging mana colours and card names would show which changed cards a soak actually reached.~~ Done in v0.69.0. The soak names up-to kinds and goals, mana colours, and the cards cast, used or choosing.

27. ~~Seeded phone tests for the choices that have none (section 2 of the same five files).~~ Done in v0.76.0 (`tests/e2e/choices.e2e.ts`, 176 cases) for every choice built in that version and most older up-to choices. Bots use The Warring Triad and Cmdr. Troi since v0.77.0, so the two questions an opponent answers have a phone test too.
28. ~~Seeded phone tests for the older choices that still have none (section 2 of the five files): mostly discards, scry, X, kicker and other casting options.~~ Done in v0.77.0 (`ACTION_CASES` in `tests/e2e/choice-cases.ts`): section 2 is empty in all five files, and discards, scry, X and kicker have a test for nearly every card.
30. Two choices of Multiverse Reforged have no phone test: which Army gets the counters from amass (Dreadhorde Invasion) and which Jace token gets the loyalty from empower Jace. Both need a copied Army or Jace token of your own, which 477 test games never made. Engine tests cover them, and they use the ordinary card list (`upto-option`).

## Engine: differences from the Magic rules

31. ~~Audit of v0.84.0 against the Comprehensive Rules: 45 differences.~~ Done in v0.84.0 (`docs/PLAN.md` Round 68). What is still different is in `docs/rules-gaps.md`; the one worth fixing next is `{C}` costs, which any mana can pay.

## UI (`codex-handoff.md`; Claude does this work too since v0.78.0)

19. ~~Copy badges and discounted Equip costs: the engine data exists, so this is unblocked.~~ Done by Codex in v0.68.0 (Phase 19).
20. ~~Dedicated screens for the v0.62.0 choices (up-to kinds `cards`, `may` and `name` with a `goal`), which still use the generic sheets.~~ Done in v0.78.0 by Claude (`docs/PLAN.md` Round 60).
21. ~~Retire the older-counter fallback (`storedCounterKind`): `namedCounters` covers it since v0.70.0.~~ Done in v0.78.0.
32. ~~Two small differences on Hatsune Miku cards: Finale of Devastation always searched the library too, and Halo Fountain needed mana creatures tapped by hand first.~~ Done in v0.90.0.
