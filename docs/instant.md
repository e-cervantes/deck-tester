# Instants: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 94 instants of the fully supported precons, who makes its choice, and which human-like browser test reaches it. How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 94 |
| Unique mechanics | 88 |
| Cards where the app still picks for you | **8** |
| Mechanics with a player choice | 35 |
| … with a seeded phone test | 10 |
| … without one | **25** (24 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 7 |
| Cards reached by the soaks | 14 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts` that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.73.0, 40 turns, seeds 2, 3, 4, 731, 732, 733, 734, 735 against Expert bots and 831, 832, 833, 834, 835 against Normal bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

| Card | | The card says | What happens now | Mechanic | Phone test of this choice |
|---|---|---|---|---|---|
| Clever Concealment | Picks | Any number of target nonland permanents you control phase out. | Phases out all of them. | `phaseOutAll` | None |
| Clever Concealment | Picks | Convoke: you choose which creatures to tap. | The payment picks the creatures. | `convoke` | None |
| Lethal Scheme | Picks | Convoke: you choose which creatures to tap (they connive). | The payment picks the creatures, and so which ones connive. | `convoke` | None |
| Temporal Tribulation | Picks | The second target is yours to choose. | Takes your most valuable other nonland, nontoken permanent. | `flicker` | None |
| Frantic Search | Picks | Untap up to three lands. | Untaps the first three tapped lands. | `untapLands` | None |
| Arcane Denial | Forced | Its controller may draw up to two cards. | Always draws two. | `arcaneDenial` | None |
| Heroic Sacrifice | Picks | When the creature dies, its counters go on up to one target creature you control. | They go on your most valuable creature. | `heroicSacrifice` | None |
| Dig Through Time | Picks | Delve: you choose the cards to exile from your graveyard. | Exiles lands first, then the cheapest cards, as many as the generic cost allows. | `delve` | None |
| Dig Through Time | Picks | Put the other five on the bottom in any order. | The order is not asked (the two cards for your hand are). | `dig` | None |
| Consumed by Greed | Picks | Gift: you choose the opponent who draws. | Gives it to the opponent with the fewest cards. | `gift` | None |

Other differences from the printed card found on the way (rules, not choices):

- **Cryptic Command**: The pair "counter target spell" and "return target permanent" is not offered.
- **Disallow**: Counters spells only, not activated or triggered abilities.
- **Bitter Triumph**: Cannot target planeswalkers.
- **Consuming Corruption**: Cannot target planeswalkers.
- **Fateful Absence**: Cannot target planeswalkers.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

| Mechanic | Choice | Cards | Soaks |
|---|---|---|---|
| `altCost` | pay it or the normal cost | Snuff Out | Not reached |
| `assimilateWounded` | up-to choice (assimilate) | Assimilate the Wounded | Not reached |
| `bite` | your creature that bites, on the cast screen | Bite Down, Ram Through | Not reached |
| `brainstorm` | up-to choice (putBack) | Brainstorm | Not reached |
| `conniveConvokers` | target; discard choice | Lethal Scheme | Not reached |
| `destroyTappedPerOpp` | one optional target per opponent | Cloud's Limit Break | Not reached |
| `detour` | target; scry / surveil | Endless Detour | Not reached |
| `discard` | discard choice | Faithful Mending, Frantic Search, Pull from Tomorrow | Not reached |
| `discardOrLife` | discard or pay life, then the card | Bitter Triumph | Not reached |
| `espers` | up-to choice | Espers to Magicite | Not reached |
| `exileUpTo` | target; up-to choice (exile) | Return to Dust | Not reached |
| `extraDiscard` | discard choice | Big Score, Laughing Mad, Thrill of Possibility, Unexpected Windfall | Not reached |
| `flashback` | cast from the graveyard or not | Faithful Mending, Galvanic Iteration, Laughing Mad, Temporal Tribulation | Galvanic Iteration |
| `foretell` | foretell or cast | Lifestream's Blessing, Ultimate Magic: Holy | Not reached |
| `mayEndCombat` | up-to choice (endCombat) | Merciful Mandate | Not reached |
| `pickOne` | mode choice ("choose one") | Collective Override | Not reached |
| `putHandUpTo` | up-to choice (toBattlefield) | Growth Spiral | Not reached |
| `rummage` | discard choice | Transpose | Not reached |
| `shieldUpTo` | up-to choice | Protection Magic | Not reached |
| `pay` (trigger) | up-to choice (may: payTrigger) | Spit Flame | Not reached |
| `thirst` | discard choice | Thirst for Knowledge | Not reached |
| `throneFight` | your creature that fights, on the cast screen; up-to choice | Fight for the Throne | Not reached |
| `upToIndestructible` | up-to choice | Invisible Force Field | Not reached |
| `whistle` | up-to choice (counters) | Yuna's Whistle | Not reached |
| `xCost` | X on the cast screen | Grand Crescendo, Magmaquake, Pull from Tomorrow | Not reached |

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Casting, costs and card rules (18)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `altCost` | Alternative cost: pay this mana and tap creatures that match. | pay it or the normal cost | Snuff Out | — | — |
| `convoke` | Convoke: your untapped creatures can each pay for {1} or one mana of their colour. | **Picked for you:** Clever Concealment, Lethal Scheme | Clever Concealment, Lethal Scheme | — | — |
| `delve` | Delve: each card exiled from your graveyard while casting pays for {1}. | **Picked for you:** Dig Through Time | Dig Through Time | — | — |
| `discardOrLife` | As an additional cost, discard a card or pay this much life: the caster chooses (`Cast.payLife`, else a discard of their choice). | discard or pay life, then the card | Bitter Triumph | — | — |
| `escalate` | Escalate: pay the extra cost for each mode beyond the first. | modes, then the extra cost | Collective Resistance | Collective Resistance, Collective Effort | — |
| `extraDiscard` | Additional cost to cast: discard this many other cards. | discard choice | Big Score, Laughing Mad, Thrill of Possibility, Unexpected Windfall | — | — |
| `extraTargets` | Spells with more than one mode ask for each mode's target after casting. | one target per mode after casting | Collective Resistance, Methods of the Mighty, Sublime Epiphany | Collective Resistance, Collective Effort, Sublime Epiphany | 1 of 3 cards |
| `flashback` | Flashback cost: may be cast from the graveyard, then exiled. | cast from the graveyard or not | Faithful Mending, Galvanic Iteration, Laughing Mad, Temporal Tribulation | — | 1 of 4 cards |
| `foretell` | Foretell: during your turn pay {2} to exile it face down; cast it on a later turn for this cost. | foretell or cast | Lifestream's Blessing, Ultimate Magic: Holy | — | — |
| `gift` | Gift a card: you may promise it when casting. | gift or not. **Picked for you:** Consumed by Greed | Consumed by Greed | Consumed by Greed gift | — |
| `modes` | Modes: "choose one", "choose two" or "choose one or more". | mode on the cast screen | Abrade, Borg Incursion, Cloud's Limit Break, Collective Override, Collective Resistance (+6) | Collective Resistance, Collective Effort, Sublime Epiphany | 2 of 11 cards |
| `rebound` | Rebound: cast from your hand, it is exiled and cast again free at your next upkeep. | — | Invisible Force Field, Transpose | — | — |
| `reduceAttacked` | Avenge, Heroic Return: costs this much less if a player attacked you since your last turn (`now`: a creature is attacking you). | — | Heroic Return | — | — |
| `reduceIfSubtype` | Costs {n} less while you control a permanent of this subtype (Draconic Lore). | — | Draconic Lore | — | — |
| `selfReduceIf` | Costs `n` less while an opponent has `oppGy` or more cards in their graveyard (Into the Story). | — | Into the Story | — | 1 of 1 cards |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Abrade, An Offer You Can't Refuse, Anguished Unmaking, Arcane Denial, Beast Within (+52) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip | 9 of 57 cards |
| `uncounterable` | Can't be countered. | — | Void Rend | — | 1 of 1 cards |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Grand Crescendo, Magmaquake, Pull from Tomorrow | — | — |

### Effects (67)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `arcaneDenial` | counter it; its controller draws two and you draw one next upkeep. Counter the target spell; its controller draws two and you draw one at the next upkeep (Arcane Denial). | target. **Picked for you:** Arcane Denial | Arcane Denial | — | — |
| `assimilateWounded` | for each opponent, you may assimilate a creature card that died this turn. For each opponent, you may assimilate a creature card put into their graveyard from the battlefield this turn. | up-to choice (assimilate) | Assimilate the Wounded | — | — |
| `bite` | A creature you choose deals damage equal to its power to the target. | your creature that bites, on the cast screen | Bite Down, Ram Through | — | — |
| `bounce` | return to hand | target | Cryptic Command, Sublime Epiphany | — | 1 of 2 cards |
| `bounceAttackers` | return all attacking creatures to hand. Return all attacking creatures to their owners' hands. | — | Aetherize | — | — |
| `brainstorm` | draw three, then put two cards from your hand on top. Brainstorm: draw three, then put two cards from your hand on top (the engine picks the worst). | up-to choice (putBack) | Brainstorm | — | — |
| `burnOthers` | 2 damage to each other opponent. Damage to each opponent other than the player this trigger is about. | — | Crackling Doom, Transpose | — | 1 of 2 cards |
| `chaosWarp` | shuffle it into its owner's library, then reveal the top card: a permanent enters. The owner shuffles the target permanent into their library, then reveals the top card: a permanent goes onto the battlefield. | target | Chaos Warp | — | — |
| `conniveConvokers` | each creature that convoked it connives. Each creature that convoked this spell connives. | target; discard choice | Lethal Scheme | — | — |
| `copyToken` | a token copy of it. A token copy of the target permanent, with changes (Will of the Temur). | target | Sublime Epiphany | — | 1 of 1 cards |
| `counter` | counter spell | target | An Offer You Can't Refuse, Counterspell, Cryptic Command, Disallow, Launch Mishap (+2) | — | 1 of 7 cards |
| `counterAbility` | Counter an activated or triggered ability you choose. | up-to choice | Sublime Epiphany | Sublime Epiphany | 1 of 1 cards |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Methods of the Mighty | — | — |
| `damage` | deal 1 damage | target | Abrade, Consuming Corruption, Lightning Bolt, Provoke the Trolls, Spit Flame (+1) | Lightning Bolt in an upkeep | — |
| `deliverChaos` | exile it; 1/1 Borgs equal to its mana value. Exile the target; 1/1 Borg artifact tokens equal to its mana value. | target | Deliver from Chaos | — | — |
| `destroy` | destroy | target | Abrade, Beast Within, Bedevil, Bitter Triumph, Bovine Intervention (+19) | — | 4 of 24 cards |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | Cloud's Limit Break | — | — |
| `destroyTappedPerOpp` | destroy each opponent's best tapped creature. Destroy the best tapped creature of each opponent. | one optional target per opponent | Cloud's Limit Break | — | — |
| `detour` | its owner puts it on the top or bottom of their library. The target's owner puts it on the top or bottom of their library. | target; scry / surveil | Endless Detour | — | — |
| `dig` | look at the top 7, put 2 into your hand. Look at the top `n` cards; `take` go to your hand, the rest to the bottom. | up-to choice. **Picked for you:** Dig Through Time | Dig Through Time | Dig Through Time | — |
| `discard` | discard 1 | discard choice | Faithful Mending, Frantic Search, Pull from Tomorrow | — | — |
| `doublePower` | double its power until end of turn. Double the target's power until end of turn. | target | Unleash Fury | — | — |
| `draw` | Draw cards. | target | Big Score, Collective Override, Cryptic Command, Draconic Lore, Faithful Mending (+11) | — | 2 of 16 cards |
| `drawOnDamage` | this turn, combat damage it deals to a player draws that many cards. This turn, when the target deals combat damage to a player, its controller draws that many cards. | target | Hunter's Insight | — | — |
| `espers` | exile each opponent's graveyard and make an artifact copy of a creature card exiled. Exile each opponent's graveyard; a token copy of the target creature card (now exiled) that is an artifact and no other card type. | up-to choice | Espers to Magicite | — | — |
| `exile` | exile | target | Anguished Unmaking, Dispatch, Path to Exile, Return to Dust, Swords to Plowshares | — | 3 of 5 cards |
| `exileCard` | exile target card from a graveyard. Exile the target card from a graveyard. | target | Return to Nature | — | — |
| `exileUpTo` | exile up to 1 target permanents. Exile up to N target permanents matching the filter. | target; up-to choice (exile) | Return to Dust | — | — |
| `firstFamily` | draw X and gain X life, X = colours among your permanents and spells cast this turn. Draw X and gain X life, X = colours among your permanents and spells you cast this turn (First Family). | — | First Family | — | 1 of 1 cards |
| `flicker` | exile two of your permanents; they return at the next end step. Exile the target permanent; it returns under its owner's control at the beginning of the next end step. | target. **Picked for you:** Temporal Tribulation | Temporal Tribulation | — | — |
| `fogNon` | prevent combat damage from non-Spider creatures this turn. Prevent all combat damage this turn from creatures that are not of this subtype. | — | Arachnogenesis | — | — |
| `gain` | gain 0 life | target | Consuming Corruption, Faithful Mending, Invoke the Divine, Lifestream's Blessing, Tamiyo's Safekeeping (+1) | — | — |
| `galvanic` | copy the next instant or sorcery you cast this turn. The next instant or sorcery you cast this turn is copied (Galvanic Iteration). | — | Galvanic Iteration | — | 1 of 1 cards |
| `heroicSacrifice` | damage to you and your creatures goes to it this turn. Damage dealt to you and your creatures this turn is dealt to the target instead (Heroic Sacrifice). | target. **Picked for you:** Heroic Sacrifice | Heroic Sacrifice | — | — |
| `indestructibleAll` | your permanents gain indestructible until end of turn. Permanents you control gain indestructible until end of turn. | — | Grand Crescendo, Heroic Intervention, Ultimate Magic: Holy | — | 1 of 3 cards |
| `investigate` | investigate 1 | target | Fateful Absence | — | — |
| `lose` | lose 3 life | target | Anguished Unmaking, Transpose, Withering Torment | — | 1 of 3 cards |
| `manifest` | exile it; its controller manifests the top card of their library. Its controller manifests the top card of their library. | target | Reality Shift | — | 1 of 1 cards |
| `mayEndCombat` | if it's a combat phase, you may end the combat phase. Merciful Mandate: in a combat phase, you may end it (attackers and blockers leave combat; every spell and ability on the stack, and this spell, is exiled). | up-to choice (endCombat) | Merciful Mandate | — | — |
| `oxForTarget` | its controller creates a 2/2 Ox. The target's controller creates a 2/2 white Ox (Bovine Intervention). | target | Bovine Intervention | — | 1 of 1 cards |
| `phaseOutAll` | your nonland permanents phase out. Your nonland permanents phase out until your next turn. | **Picked for you:** Clever Concealment | Clever Concealment | — | — |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Collective Override | — | — |
| `preventDamageToYou` | prevent all damage to you this turn. Prevent all damage that would be dealt to you this turn. | — | Ultimate Magic: Holy | — | — |
| `protectAll` | artifact creatures you control gain protection from white until end of turn. Your creatures matching the filter gain protection from this colour until end of turn (Borg Incursion). | — | Borg Incursion | — | — |
| `pump` | +1/+0 until end of turn | target | Blossoming Defense, Collective Resistance, Provoke the Trolls, Tamiyo's Safekeeping, Valorous Stance | — | 1 of 5 cards |
| `pumpAll` | your creatures gain haste until end of turn | — | Emergency Regeneration, Heroic Intervention, Inspiring Call | — | 1 of 3 cards |
| `putHandUpTo` | you may put a matching card from your hand onto the battlefield. You may put a matching card from your hand onto the battlefield. | up-to choice (toBattlefield) | Growth Spiral | — | — |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | target; library search | Path to Exile | Ash Barrens landcycling | 1 of 1 cards |
| `reanimate` | reanimate | target | Heroic Return | — | — |
| `regrowBest` | if the gift was promised, return a creature card to hand. If the gift was promised, return a creature card of your choice from your graveyard to hand. | target; up-to choice | Consumed by Greed | Consumed by Greed gift | — |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | discard choice | Transpose | — | — |
| `sacrifice` | each opponent sacrifices a creature. Target opponent, or each opponent, sacrifices their weakest creature. | target; sacrifice choice | Consumed by Greed, Crackling Doom | greatest-power sacrifice | 1 of 2 cards |
| `shieldUpTo` | a shield counter on each of up to 3 creatures. A shield counter on each of up to N target creatures (Protection Magic). | up-to choice | Protection Magic | — | — |
| `sweep` | 13 damage to each creature. Damage to every matching creature (and optionally each opponent). | — | Breath Weapon, Magmaquake | — | — |
| `tapOppCreatures` | tap all creatures your opponents control. Tap all creatures your opponents control. | target | Cryptic Command | — | — |
| `tapTarget` | tap target. Tap the target permanent. | target | Dispatch | — | 1 of 1 cards |
| `thirst` | draw three, then discard two unless you discard an artifact. Draw three cards, then discard two unless you discard an artifact. | discard choice | Thirst for Knowledge | — | — |
| `throneFight` | put a +1/+1 counter on your creature, then it fights the target. Fight for the Throne: the subject creature fights the target; if the target dies and you control your commander, become the monarch. | your creature that fights, on the cast screen; up-to choice | Fight for the Throne | — | — |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Spit Flame | — | — |
| `token` | make 1 1/2 Spider | target | Arachnogenesis, Beast Within, Borg Incursion, Collective Override, Generous Gift (+4) | — | 1 of 9 cards |
| `tokenForTarget` | its controller creates a 3/3 Ape. The target's controller creates a token (Pongify's Ape, Bovine Intervention's Ox). | target | Pongify | — | — |
| `treasure` | make 1 Treasure | target | An Offer You Can't Refuse, Big Score, Unexpected Windfall | — | — |
| `untapAll` | untap all creatures you control. Untap all creatures you control. | — | Merciful Mandate | — | — |
| `untapLands` | untap up to 3 lands. Untap up to N lands you control. | **Picked for you:** Frantic Search | Frantic Search | — | — |
| `upToIndestructible` | up to 4 permanents you control gain indestructible until end of turn. Up to N permanents you control gain indestructible until end of turn (the engine picks your most valuable). | up-to choice | Invisible Force Field | — | — |
| `vengeance` | this turn, creatures that deal combat damage to you are destroyed and you get a 2/1 Klingon Warrior. Until end of turn, a creature that deals combat damage to you is destroyed and you create a 2/1 red Klingon Warrior with haste. | — | Right of Vengeance | — | — |
| `whistle` | reveal until a creature card and put it into your hand; X +1/+1 counters on a creature you control (X = its mana value). Reveal until a creature card: it goes to hand, the rest to the bottom; then X +1/+1 counters on a creature you control. | up-to choice (counters) | Yuna's Whistle | — | — |

### Triggers (3)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cast` (trigger) | When a matching spell is cast. | — | Transpose | — | — |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Spit Flame | — | — |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Spit Flame | — | — |

## 4. Every instant (94)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Abrade | `damage`, `destroy`, `modes`, `target` | — | — | — |
| Aetherize | `bounceAttackers` | — | — | — |
| An Offer You Can't Refuse | `counter`, `target`, `treasure` | — | — | — |
| Anguished Unmaking | `exile`, `lose`, `target` | — | — | Yes |
| Arachnogenesis | `fogNon`, `token` | — | — | — |
| Arcane Denial | `arcaneDenial`, `target` | Yes | — | — |
| Assimilate the Wounded | `assimilateWounded` | — | — | — |
| Beast Within | `destroy`, `target`, `token` | — | — | Yes |
| Bedevil | `destroy`, `target` | — | — | — |
| Big Score | `draw`, `extraDiscard`, `treasure` | — | — | — |
| Bite Down | `bite`, `target` | — | — | — |
| Bitter Triumph | `destroy`, `discardOrLife`, `target` | — | — | — |
| Blossoming Defense | `pump`, `target` | — | — | — |
| Borg Incursion | `modes`, `protectAll`, `token` | — | — | — |
| Bovine Intervention | `destroy`, `oxForTarget`, `target` | — | — | Yes |
| Brainstorm | `brainstorm` | — | — | — |
| Breath Weapon | `sweep` | — | — | — |
| Chaos Warp | `chaosWarp`, `target` | — | — | — |
| Clever Concealment | `convoke`, `phaseOutAll` | Yes | — | — |
| Cloud's Limit Break | `destroy`, `destroyAll`, `destroyTappedPerOpp`, `modes`, `target` | — | — | — |
| Collective Override | `draw`, `modes`, `pickOne`, `token` | — | — | — |
| Collective Resistance | `destroy`, `escalate`, `extraTargets`, `modes`, `pump`, `target` | — | Collective Resistance | — |
| Consumed by Greed | `gift`, `regrowBest`, `sacrifice`, `target` | Yes | Consumed by Greed gift | — |
| Consuming Corruption | `damage`, `gain`, `target` | — | — | — |
| Counterspell | `counter`, `target` | — | — | — |
| Crackling Doom | `burnOthers`, `sacrifice` | — | greatest-power sacrifice | Yes |
| Cryptic Command | `bounce`, `counter`, `draw`, `modes`, `tapOppCreatures`, `target` | — | — | — |
| Deliver from Chaos | `deliverChaos`, `target` | — | — | — |
| Destroy Evil | `destroy`, `modes`, `target` | — | — | — |
| Dig Through Time | `delve`, `dig` | Yes | Dig Through Time | — |
| Disallow | `counter`, `target` | — | — | — |
| Dispatch | `exile`, `tapTarget`, `target` | — | — | Yes |
| Draconic Lore | `draw`, `reduceIfSubtype` | — | — | — |
| Emergency Regeneration | `pumpAll` | — | — | — |
| Endless Detour | `detour`, `target` | — | — | — |
| Espers to Magicite | `espers` | — | — | — |
| Faithful Mending | `discard`, `draw`, `flashback`, `gain` | — | — | — |
| Fateful Absence | `destroy`, `investigate`, `target` | — | — | — |
| Fight for the Throne | `target`, `throneFight` | — | — | — |
| First Family | `firstFamily` | — | — | Yes |
| Frantic Search | `discard`, `draw`, `untapLands` | Yes | — | — |
| Galvanic Iteration | `flashback`, `galvanic` | — | — | Yes |
| Generous Gift | `destroy`, `target`, `token` | — | — | — |
| Go for the Throat | `destroy`, `target` | — | — | — |
| Grand Crescendo | `indestructibleAll`, `token`, `xCost` | — | — | — |
| Growth Spiral | `draw`, `putHandUpTo` | — | — | — |
| Heroic Intervention | `indestructibleAll`, `pumpAll` | — | — | Yes |
| Heroic Return | `reanimate`, `reduceAttacked`, `target` | — | — | — |
| Heroic Sacrifice | `heroicSacrifice`, `target` | Yes | — | — |
| Hunter's Insight | `drawOnDamage`, `target` | — | — | — |
| Inspiring Call | `draw`, `pumpAll` | — | — | — |
| Into the Story | `draw`, `selfReduceIf` | — | — | Yes |
| Invisible Force Field | `rebound`, `upToIndestructible` | — | — | — |
| Invoke the Divine | `destroy`, `gain`, `target` | — | — | — |
| Laughing Mad | `draw`, `extraDiscard`, `flashback` | — | — | — |
| Launch Mishap | `counter`, `target`, `token` | — | — | — |
| Lethal Scheme | `conniveConvokers`, `convoke`, `destroy`, `target` | Yes | — | — |
| Lifestream's Blessing | `draw`, `foretell`, `gain` | — | — | — |
| Lightning Bolt | `damage`, `target` | — | Lightning Bolt in an upkeep | — |
| Magmaquake | `sweep`, `xCost` | — | — | — |
| Make Your Move | `destroy`, `target` | — | — | — |
| Merciful Mandate | `mayEndCombat`, `untapAll` | — | — | — |
| Methods of the Mighty | `countersAll`, `destroy`, `extraTargets`, `modes`, `target` | — | — | — |
| Mortify | `destroy`, `target` | — | — | — |
| Negate | `counter`, `target` | — | — | — |
| Path to Exile | `exile`, `ramp`, `target` | — | — | Yes |
| Pongify | `destroy`, `target`, `tokenForTarget` | — | — | — |
| Protection Magic | `shieldUpTo` | — | — | — |
| Provoke the Trolls | `damage`, `pump`, `target` | — | — | — |
| Pull from Tomorrow | `discard`, `draw`, `xCost` | — | — | — |
| Ram Through | `bite`, `target` | — | Ram Through hidden | — |
| Rapid Hybridization | `destroy`, `target`, `token` | — | — | — |
| Reality Shift | `manifest`, `target` | — | — | Yes |
| Return to Dust | `exile`, `exileUpTo`, `target` | — | — | — |
| Return to Nature | `destroy`, `exileCard`, `modes`, `target` | — | — | — |
| Right of Vengeance | `vengeance` | — | — | — |
| Snuff Out | `altCost`, `destroy`, `target` | — | — | — |
| Spit Flame | `damage`, `creatureEtb` (trigger), `pay` (trigger), `target`, `toHandSelf` | — | — | — |
| Sublime Epiphany | `bounce`, `copyToken`, `counter`, `counterAbility`, `draw`, `extraTargets`, `modes`, `target` | — | Sublime Epiphany | Yes |
| Swords to Plowshares | `exile`, `target` | — | — | — |
| Tamiyo's Safekeeping | `gain`, `pump`, `target` | — | — | — |
| Temporal Tribulation | `flashback`, `flicker`, `target` | Yes | — | — |
| Tendrils of Corruption | `damage`, `gain`, `target` | — | — | — |
| Terminate | `destroy`, `target` | — | — | — |
| Thirst for Knowledge | `thirst` | — | — | — |
| Thrill of Possibility | `draw`, `extraDiscard` | — | — | — |
| Transpose | `burnOthers`, `draw`, `lose`, `rebound`, `rummage`, `cast` (trigger), `token` | — | — | — |
| Ultimate Magic: Holy | `foretell`, `indestructibleAll`, `preventDamageToYou` | — | — | — |
| Unexpected Windfall | `draw`, `extraDiscard`, `treasure` | — | — | — |
| Unleash Fury | `doublePower`, `target` | — | — | — |
| Valorous Stance | `destroy`, `modes`, `pump`, `target` | — | — | Yes |
| Void Rend | `destroy`, `target`, `uncounterable` | — | — | Yes |
| Withering Torment | `destroy`, `lose`, `target` | — | — | — |
| Yuna's Whistle | `whistle` | — | — | — |
