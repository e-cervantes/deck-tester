# Instants: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 150 instants of the fully supported precons, who makes its choice, and which human-like browser test reaches it. How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 150 |
| Unique mechanics | 138 |
| Cards where the app still picks for you | **0** |
| Mechanics with a player choice | 23 |
| … with a seeded phone test | 23 |
| … without one | **0** (0 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 78 |
| Cards reached by the soaks | 100 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts`, or a case of `tests/e2e/choices.e2e.ts`, that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.100.0, 40 turns, seeds 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 27, 28, 30, 35, 37, 38, 40, 41, 42, 48, 49, 51, 53, 54, 56, 59, 60, 63, 65, 67, 76, 79, 80, 81, 84, 100, 101, 103, 108, 112, 120, 125, 131, 132, 133, 134, 135, 140, 141, 142, 143, 144, 145, 162, 168, 189, 196, 201, 202, 203, 204, 205, 216, 223, 224, 242, 243, 251, 252, 253, 254, 255, 270, 297, 303, 361, 362, 364, 365, 366, 404, 415, 447, 463, 481, 505, 506, 601, 602, 603, 604, 605, 901, 902, 903, 904, 905, 3101, 3102, 3103, 3104, 3105, 4101, 4102, 4103, 4104, 4105, 5101, 5102, 5103, 5104, 5105, 9101, 9102, 9103, 9104, 9105, 9301, 9302, 9303, 9304, 9305, 9401, 9402, 9403, 9404, 9405, 9501, 9502, 9503, 9504, 9505, 9601, 9602, 9603, 9604, 9605, 9701, 9702, 9703, 9704, 9705 against Normal bots and 11, 18, 35, 36, 59, 61, 401, 402, 403, 404, 405, 501, 502, 503, 504, 505, 506, 25, 54, 83, 311, 322, 333, 344, 355, 112, 141, 170, 199, 228, 257, 286, 315, 373, 412, 423, 434, 445, 460, 489 against Smart bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

None.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

None.

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Casting, costs and card rules (25)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `altCost` | Alternative cost: pay this mana and tap creatures that match. | pay it or the normal cost | Eldritch Immunity; Flawless Maneuver; Snuff Out | Snuff Out (altCost), Sephara, Sky's Blade (altCost), Overlord of the Mistmoors (altCost), Flawless Maneuver (altCost) | 3 of 3 cards |
| `convoke` | Convoke: your untapped creatures can each pay for {1} or one mana of their colour. | up-to choice (cards: convoke): the creatures to tap | Clever Concealment; Lethal Scheme | Clever Concealment (convoke), Lethal Scheme (convoke), Hour of Reckoning (convoke) | 2 of 2 cards |
| `delve` | Delve: each card exiled from your graveyard while casting pays for {1}. | up-to choice (cards: delve): which cards to exile, and how many | Dig Through Time | Dig Through Time (delve), Treasure Cruise (delve) | 1 of 1 cards |
| `devoid` | — | — | Kozilek's Return | — | 1 of 1 cards |
| `discardOrLife` | — | discard or pay life, then the card | Bitter Triumph | Bitter Triumph (discardOrLife) | 1 of 1 cards |
| `escalate` | Escalate: pay the extra cost for each mode beyond the first. | modes, then the extra cost | Collective Resistance | Collective Resistance, Collective Effort | — |
| `extraDiscard` | Additional cost to cast: discard this many other cards. | discard choice | Big Score; Laughing Mad; Thrill of Possibility; Unexpected Windfall | Thrill of Possibility (extraDiscard), Unexpected Windfall (extraDiscard), Laughing Mad (extraDiscard), Big Score (extraDiscard) | 2 of 4 cards |
| `extraTargets` | Spells with several targets, or several modes with a target, ask for each further one after casting. | each further target, right after casting | Collective Resistance; Continue?; Cryptic Command; Decisive Denial; Eldrazi Confluence (+8) | Eldrazi Confluence, Collective Resistance, Collective Effort, Sublime Epiphany, Prismari Charm (copy) (newTargets), Aether Gale (extraTargets), Magma Opus (extraTargets), Prismari Charm (extraTargets), Prismari Command (extraTargets), Volcanic Salvo (extraTargets), Terastodon (terastodon) | 5 of 13 cards |
| `flashback` | Flashback cost: may be cast from the graveyard, then exiled. | cast from the graveyard or not | Faithful Mending; Galvanic Iteration; Laughing Mad; Temporal Tribulation | Faithful Mending (flashback), Galvanic Iteration (flashback), Laughing Mad (flashback), Lingering Souls (flashback) | 3 of 4 cards |
| `foretell` | Foretell: during your turn pay {2} to exile it face down; cast it on a later turn for this cost. | foretell or cast | Lifestream's Blessing; Ultimate Magic: Holy | Ultimate Magic: Meteor (foretell), Lifestream's Blessing (foretell), Ultimate Magic: Holy (foretell) | — |
| `fuse` | Split card with fuse: both halves as one spell. | — | Double Jump // Flying Kick | Double Jump // Flying Kick (fuse) | — |
| `gift` | Gift a card: you may promise it when casting. | gift or not, then the opponent who gets it | Consumed by Greed | Consumed by Greed gift, Scrapshooter (giftTo), Gift of Perfection (gift) | 1 of 1 cards |
| `modes` | Modes: "choose one", "choose two" or "choose one or more". | mode on the cast screen | Abrade; Boros Charm; Cloud's Limit Break; Collective Override; Collective Resistance (+20) | Eldrazi Confluence, Collective Resistance, Collective Effort, Sublime Epiphany, Witherbloom Charm (mayDo), Witherbloom Charm (sacOne), Fatehold Charm (modes), Perplexing Test (modes), Return of the Wildspeaker (modes), Warping Wail (modes), Casualties of War (modes), Witherbloom Command (modes), Witherbloom Charm (modes), Final Act (modes) | 13 of 25 cards |
| `omen` | The omen half of the card, cast from hand as a sorcery and then shuffled into its owner's library. | creature or its other half on the cast screen | Double Jump // Flying Kick | Stormshriek Feral // Flush Out (omen), Murderous Rider // Swift End (omen), Hildibrand Manderville // Gentleman's Rise (omen), Whirlwing Stormbrood // Dynamic Soar (omen), Hypnotic Sprite // Mesmeric Glare (omen), Dazzling Theater // Prop Room (omen), Incubation // Incongruity (omen) | — |
| `rebound` | Rebound: cast from your hand, it is exiled and cast again free at your next upkeep. | cast it free again or not, with its mode and target | Invisible Force Field; Transpose | It's Clobberin' Time! (freeCast) | 2 of 2 cards |
| `reduceAttacked` | Avenge, Heroic Return: costs this much less if a player attacked you since your last turn (`now`: a creature is attacking you). | — | Heroic Return | — | — |
| `reduceIfSubtype` | Costs {n} less while you control a permanent of this subtype (Draconic Lore). | — | Draconic Lore | — | — |
| `resolveTo` | Where the spell goes after it resolves, instead of the graveyard. | — | Teferi's Reproach | — | 1 of 1 cards |
| `sacAny` | An additional cost to cast it: sacrifice any number of creatures. 'x': that number is X (Immoral Bargain); 'copies': the spell is copied for each (Plumb the Forbidden). | up-to choice (cards: sacAny), right after casting | Plumb the Forbidden | Immoral Bargain (sacAny), Plumb the Forbidden (sacAny) | — |
| `selfReduceIf` | Costs `n` less while an opponent has `oppGy` or more cards in their graveyard (Into the Story). | — | Into the Story; Mortality Spear | — | 1 of 2 cards |
| `splitSecond` | Split second (702.61): no spells or abilities other than mana abilities while it is on the stack. | — | Krosan Grip | Krosan Grip (splitSecond) | 1 of 1 cards |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Abrade; An Offer You Can't Refuse; Anguished Unmaking; Arcane Denial; Assassin's Trophy (+87) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip, Hall of Oracles (target), Cleric Class (levelUp) | 61 of 92 cards |
| `uncounterable` | Can't be countered. | — | Void Rend | — | 1 of 1 cards |
| `xAtCast` | X is this count as the spell is cast (Lifestream's Blessing). | — | Lifestream's Blessing | — | — |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Biomass Mutation; Commander's Insight; Grand Crescendo; Magmaquake; Occult Epiphany (+7) | Everflowing Chalice (xCost), Batroc the Leaper (xCost), Altered Ego (xCost), Pull from Tomorrow (xCost), Blitzball Stadium (xCost), Zenith Festival (xCost), Exsanguinate (xCost), Shivan Devastator (xCost), Champions from Beyond (xCost), Primal Might (xCost), Magmaquake (xCost), West Coast Expansion (xCost), Royal Talon Fighter Jet (xCost), Grand Crescendo (xCost), Astral Cornucopia (xCost), Walking Ballista (xCost), Martial Coup (xCost), Imperial Hullbreachers (xCost), Nova Flame (xCost), Finale of Devastation (xCost), Epic Experiment (xCost), Exsanguinate (prepare) | 7 of 12 cards |

### Effects (106)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addPool` | add {G}{G}. Add mana to your pool; `allTurn`: it stays until end of turn. | — | Seething Song | Mage-Ring Network (removeChargeX), Jaya Ballard (addPool) | 1 of 1 cards |
| `arcaneDenial` | counter it; its controller may draw up to two and you draw one next upkeep. Counter the target spell; its controller draws two and you draw one at the next upkeep (Arcane Denial). | target | Arcane Denial | Arcane Denial (drawUpTo) | 1 of 1 cards |
| `assimilateWounded` | for each opponent, you may assimilate a creature card that died this turn. For each opponent, you may assimilate a creature card put into their graveyard from the battlefield this turn. | — | Assimilate the Wounded | Assimilate the Wounded (assimilate) | 1 of 1 cards |
| `basePT` | base power and toughness 8/8 until end of turn. The target has this base power and toughness until end of turn. | target | Quandrix Charm | Octavia, Living Thesis (basePT) | 1 of 1 cards |
| `biomass` | your creatures have base power and toughness X/X until end of turn. The creatures you control have base power and toughness X/X until end of turn (Biomass Mutation). | — | Biomass Mutation | — | 1 of 1 cards |
| `bite` | A creature you choose deals damage equal to its power to the target. | your creature that bites, on the cast screen | Bite Down; Double Jump // Flying Kick; Ram Through | Ram Through (bite), Bite Down (bite) | 2 of 3 cards |
| `blinkTarget` | exile the target, then return it to the battlefield tapped under its owner's control. Exile the target, then return it to the battlefield under its owner's control. | target | Eldrazi Confluence | Eldrazi Displacer (blinkTarget) | 1 of 1 cards |
| `bounce` | return to hand | target | Cryptic Command; Fatehold Charm; Prismari Charm; Quandrix Command; Sublime Epiphany | — | 3 of 5 cards |
| `bounceAttackers` | return all attacking creatures to hand. Return all attacking creatures to their owners' hands. | — | Aetherize | — | 1 of 1 cards |
| `bounceEach` | return all creature tokens to their owners' hands. Return every creature that matches to its owner's hand. | — | Perplexing Test | Perplexing Test (modes) | — |
| `brainstorm` | draw three, then put two cards from your hand on top. Brainstorm: draw three, then put two cards from your hand on top (the engine picks the worst). | — | Brainstorm; Brainsurge | Brainstorm (putBack) | 2 of 2 cards |
| `burnOthers` | 2 damage to each other opponent. Damage to each opponent other than the player this trigger is about. | — | Crackling Doom; Transpose | — | 2 of 2 cards |
| `chaosWarp` | shuffle it into its owner's library, then reveal the top card: a permanent enters. The owner shuffles the target permanent into their library, then reveals the top card: a permanent goes onto the battlefield. | target | Chaos Warp | — | 1 of 1 cards |
| `chooseNow` | choose a creature type. Choose a creature type or a colour as it resolves (`GameObject.chosen` of the source). | — | Borg Incursion | Kindred Dominance (chosen), Borg Incursion (chosen) | 1 of 1 cards |
| `conniveConvokers` | each creature that convoked it connives. Each creature that convoked this spell connives. | target | Lethal Scheme | Lethal Scheme (conniveConvokers) | 1 of 1 cards |
| `copyToken` | a token copy of it. A token copy of the target permanent, with changes (Will of the Temur). | target | Sublime Epiphany | Good King Mog XII (tokenCopy), Dack Fayden, Helping Hand (legend), Replication Technique (copyToken), Rionya, Fire Dancer (copyToken), Venser, Fervent Forger (pickOne), Here Comes a New Hero! (copyToken), Tempestra, Dame of Games (copyToken) | — |
| `counter` | counter spell | target | An Offer You Can't Refuse; Counterspell; Cryptic Command; Disallow; Launch Mishap (+5) | — | 5 of 10 cards |
| `counterAbility` | Counter an activated or triggered ability you choose. | — | Sublime Epiphany | Sublime Epiphany | — |
| `counters` | you may +1 counter | target | Quandrix Command; Special Move | Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Hall of Oracles (target), Michelangelo, the Heart (counters), Ozolith, the Shattered Spire (counters), Benevolent Hydra (counters), Ruins of Oran-Rief (counters) | 1 of 2 cards |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Methods of the Mighty | — | — |
| `countersPicks` | a +1/+1 counter on each target; they gain flying until end of turn. Counters on each picked target, and keywords until end of turn (Run the Play, Silkguard). | — | Silkguard | Run the Play (countersPicks), Silkguard (countersPicks) | — |
| `counterUnless` | counter it unless its controller pays {3}. Counter the target spell unless its controller pays {n}. | target | Decisive Denial; Quandrix Charm | paying for Quandrix Charm | 1 of 2 cards |
| `damage` | deal 2 damage | target | Abrade; Boros Charm; Consuming Corruption; Fiery Fall; Lightning Bolt (+6) | Lightning Bolt in an upkeep, Balefire Liege (damage), Arashi, the Sky Asunder (xCost), Endbringer (damage) | 9 of 11 cards |
| `deliverChaos` | exile it; 1/1 Borgs equal to its mana value. Exile the target; 1/1 Borg artifact tokens equal to its mana value. | target | Deliver from Chaos | — | — |
| `destroy` | destroy | target | Abrade; Assassin's Trophy; Beast Within; Bedevil; Bitter Triumph (+30) | White Orchid Phantom (destroy), Kinetic Ooze (destroy), Trygon Predator (destroy), Krosan Grip (splitSecond), Ugin, the Ineffable (destroy), Tectonic Edge (destroy) | 25 of 35 cards |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | Cloud's Limit Break | — | 1 of 1 cards |
| `destroyDamaged` | destroy each creature you don't control that was dealt damage this turn. Destroy each creature you don't control that was dealt damage this turn (Swift Demise). | target | Swift Demise | — | 1 of 1 cards |
| `destroyTappedPerOpp` | destroy each opponent's best tapped creature. Destroy the best tapped creature of each opponent. | one optional target per opponent | Cloud's Limit Break | Cloud's Limit Break (destroyTappedPerOpp) | 1 of 1 cards |
| `detour` | its owner puts it on the top or bottom of their library. The target's owner puts it on the top or bottom of their library. | target | Endless Detour | Endless Detour (detour) | 1 of 1 cards |
| `dig` | look at the top 7, put 2 into your hand. Look at the top `n` cards; `take` go to your hand, the rest to the bottom. | — | Dig Through Time | Dig Through Time, Dig Through Time (bottomOrder), Dig Through Time (copy) (bottomOrder) | 1 of 1 cards |
| `discard` | discard 2 | target | Faithful Mending; Frantic Search; Prismari Command; Pull from Tomorrow | Faithful Mending (discard), Pull from Tomorrow (discard), Currency Converter (discard), Liliana's Reaver (discard), Mask of Memory (discard) | 2 of 4 cards |
| `divide` | 4 damage divided as you choose among up to 4 targets. n damage divided as its controller chooses among up to `max` targets (`walkers`: planeswalkers too; `players`: players too), opponents' only unless `any`. | — | Magma Opus | Dragonlord Atarka (divide), Dragonlord Atarka (legend), Magma Opus (divide) | — |
| `doubleJump` | a flying counter; base power and toughness 5/5 until end of turn. A flying counter on the target, and base power and toughness 5/5 until end of turn (Double Jump). | target | Double Jump // Flying Kick | Double Jump // Flying Kick (fuse) | — |
| `doublePower` | double its power until end of turn. Double the target's power until end of turn. | target | Unleash Fury | — | 1 of 1 cards |
| `draw` | Draw cards. | target | Big Score; Collective Override; Commander's Insight; Cryptic Command; Draconic Lore (+21) | Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Staff of the Storyteller (removeCharge), Jace, Multiverse Architect (draw), Garruk, Primal Hunter (draw), Endbringer (draw), Ominous Harvest (draw) | 13 of 26 cards |
| `drawCasts` | draw a card for each time that player has cast a commander from the command zone. The target player draws a card for each time they've cast a commander from the command zone (Commander's Insight). | target | Commander's Insight | — | 1 of 1 cards |
| `drawOnDamage` | this turn, combat damage it deals to a player draws that many cards. This turn, when the target deals combat damage to a player, its controller draws that many cards. | target | Hunter's Insight | — | 1 of 1 cards |
| `duplication` | whenever a nontoken creature an opponent controls enters this turn, create a token that's a copy of it. Theoretical Duplication: a copy of each nontoken creature that enters under an opponent's control this turn. | — | Theoretical Duplication | Theoretical Duplication (duplication) | 1 of 1 cards |
| `empowerJace` | empower Jace 1. Put N loyalty counters on a Jace token you control, made first if there is none. | — | Fatehold Charm | Plan for All Outcomes (empowerPick), Plan for All Outcomes (empowerJace), Plan for All Outcomes (scry), Fatehold Charm (modes) | 1 of 1 cards |
| `espers` | exile each opponent's graveyard and make an artifact copy of a creature card exiled. Exile each opponent's graveyard; a token copy of the target creature card (now exiled) that is an artifact and no other card type. | — | Espers to Magicite | Espers to Magicite (espers) | 1 of 1 cards |
| `exile` | exile | target | Anguished Unmaking; Crib Swap; Despark; Dispatch; Path to Exile (+4) | Jace, Multiverse Architect (exile), Incubation // Incongruity (omen), Wastescape Battlemage (exile), Haywire Mite (exile) | 7 of 9 cards |
| `exileCard` | exile target card from a graveyard. Exile the target card from a graveyard. | target | Return to Nature | Feral Appetite (exileCard) | 1 of 1 cards |
| `exileUpTo` | exile up to 1 target permanents. Exile up to N target permanents matching the filter. | target | Return to Dust | Chancellor Gorkon (exile), Return to Dust (exile) | — |
| `factOrFiction` | reveal the top five cards; an opponent makes two piles, and you put one into your hand and the other into your graveyard. Fact or Fiction: an opponent separates the top five cards into two piles. | — | Fact or Fiction | Fact or Fiction (whichOpp), Fact or Fiction (fofSplit), Fact or Fiction (fofPick) | 1 of 1 cards |
| `fightPick` | it fights target creature you don't control. The target fights the creature picked after it (Decisive Denial). | target | Decisive Denial | Decisive Denial (fightPick) | — |
| `firstFamily` | draw X and gain X life, X = colours among your permanents and spells cast this turn. Draw X and gain X life, X = colours among your permanents and spells you cast this turn (First Family). | — | First Family | — | — |
| `flicker` | exile two of your permanents; they return at the next end step. Exile the target permanent; it returns under its owner's control at the beginning of the next end step. | target | Temporal Tribulation | Temporal Tribulation (flicker) | 1 of 1 cards |
| `fogNon` | prevent combat damage from non-Spider creatures this turn. Prevent all combat damage this turn from creatures that are not of this subtype. | — | Arachnogenesis | — | 1 of 1 cards |
| `gain` | gain X life | target | Congregate; Consuming Corruption; Faithful Mending; Invoke the Divine; Lifestream's Blessing (+3) | — | 4 of 8 cards |
| `galvanic` | copy the next instant or sorcery you cast this turn. The next instant or sorcery you cast this turn is copied (Galvanic Iteration). | — | Galvanic Iteration | — | 1 of 1 cards |
| `gyShuffle` | that player shuffles up to 3 target cards from their graveyard into their library. The cards picked after the target leave their graveyard for that player's library, which is shuffled (Quandrix Command). | target | Quandrix Command | Quandrix Command (gyShuffle) | 1 of 1 cards |
| `heroicSacrifice` | damage to you and your creatures goes to it this turn. Damage dealt to you and your creatures this turn is dealt to the target instead (Heroic Sacrifice). | target | Heroic Sacrifice | Heroic Sacrifice (heroicSacrifice) | — |
| `hexproofModified` | your Auras, Equipment and modified creatures gain hexproof until end of turn. Auras, Equipment and modified creatures you control gain hexproof until end of turn (Silkguard). | — | Silkguard | Silkguard (countersPicks) | — |
| `hypothesis` | you may put a +1/+1 counter on a creature, then choose odd or even: creatures with such power return to their owners' hands. Zimone's Hypothesis: a counter on a creature if you like, then odd or even. | — | Zimone's Hypothesis | Zimone's Hypothesis (hypothesis), Zimone's Hypothesis (parity) | — |
| `indestructibleAll` | your permanents gain indestructible until end of turn. Permanents you control (that match) gain indestructible, or these keywords, until end of turn. | — | Boros Charm; Heroic Intervention; Ultimate Magic: Holy | — | 1 of 3 cards |
| `investigate` | investigate 1 | target | Fateful Absence | — | 1 of 1 cards |
| `junk` | create a Junk token. Create a Junk token. | target | Break Down | — | 1 of 1 cards |
| `lose` | lose 3 life | target | Anguished Unmaking; Infernal Grasp; Plumb the Forbidden; Transpose; Withering Torment | — | 4 of 5 cards |
| `manifest` | exile it; its controller manifests the top card of their library. Its controller manifests the top card of their library. | target | Reality Shift | — | 1 of 1 cards |
| `massPolymorph` | exile your creatures; put as many creature cards from your library onto the battlefield. Exile your creatures; put as many creature cards from your library onto the battlefield, now or at the next end step (`later`). | — | Synthetic Destiny | — | 1 of 1 cards |
| `mayEndCombat` | if it's a combat phase, you may end the combat phase. Merciful Mandate: in a combat phase, you may end it (attackers and blockers leave combat; every spell and ability on the stack, and this spell, is exiled). | — | Merciful Mandate | Merciful Mandate (endCombat) | 1 of 1 cards |
| `modeTarget` | One of several chosen modes starts: the next `n` effects use its own target (-1: the Cast's, else `picks[pick]`); skipped if that target is no longer legal. | target | Cryptic Command; Double Jump // Flying Kick; Magma Opus; Prismari Charm | Aether Gale (extraTargets), Magma Opus (extraTargets), Prismari Command (extraTargets), Volcanic Salvo (extraTargets), Everything Pizza (modeTarget) | 1 of 4 cards |
| `nexusDraw` | remove all counters from it; draw a card for each one removed. Remove every counter from the target and draw a card for each one. | target | Nexus Mentality | — | — |
| `nexusMove` | move all counters from it onto another nonland permanent you control. Move every counter from the target onto the permanent picked after it (Nexus Mentality). | target | Nexus Mentality | Nexus Mentality (nexusMove) | — |
| `occultEpiphany` | draw X, discard X and create a 1/1 flying Spirit for each card type discarded. Occult Epiphany: draw X, discard X, a Spirit for each card type discarded. | — | Occult Epiphany | Occult Epiphany (epiphany), Occult Epiphany (occultEpiphany) | 1 of 1 cards |
| `oppsSacrifice` | each opponent sacrifices a nontoken artifact. Lorehold Charm: each opponent sacrifices a permanent that matches. | — | Lorehold Charm | Lorehold Charm (costSac) | — |
| `oxForTarget` | its controller creates a 2/2 Ox. The target's controller creates a 2/2 white Ox (Bovine Intervention). | target | Bovine Intervention | — | 1 of 1 cards |
| `phaseOutAll` | your nonland permanents phase out. Your nonland permanents phase out until your next turn. | — | Clever Concealment | Clever Concealment (phaseOut), Guardian of Faith (phaseOut) | 1 of 1 cards |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Collective Override | Atsushi's mode, Venser, Fervent Forger (pickOne), Lita, Little Orphan Amphibian (pickOne), Voracious Hydra (pickOne), Ghalta and Mavren (pickOne), Parapet Thrasher (pickOne) | — |
| `populate` | create a token that's a copy of a creature token you control. `temp`: the token gains haste and is sacrificed at the next end step (Determined Iteration). | target | Rootborn Defenses; Sundering Growth | Determined Iteration (populate), Trostani, Selesnya's Voice (populate), Growing Ranks (populate), Rootborn Defenses (populate), Sundering Growth (populate), Song of the Worldsoul (populate) | 2 of 2 cards |
| `preventDamageToYou` | prevent all damage to you this turn. Prevent all damage that would be dealt to you this turn. | — | Ultimate Magic: Holy | — | — |
| `protectAll` | artifact creatures you control gain protection from the chosen colour until end of turn. Your creatures matching the filter gain protection from this colour until end of turn (Borg Incursion). | — | Borg Incursion | — | 1 of 1 cards |
| `protectColors` | target gains protection from each color until end of turn. The target (or each creature you control, with `each`) gains protection from each colour until end of turn. | target | Eldritch Immunity | Eldritch Immunity (protectColors) | 1 of 1 cards |
| `pump` | +1/+0 until end of turn | target | Blossoming Defense; Boros Charm; Collective Resistance; Eldrazi Confluence; Provoke the Trolls (+3) | Eldrazi Confluence, Turtle Lair (pump), Deekah, Fractal Theorist (pump), Plaxcaster Frogling (pump), Dina, Soul Steeper (pump) | 4 of 8 cards |
| `pumpAll` | your creatures gain haste until end of turn | — | Emergency Regeneration; Fatehold Charm; Flawless Maneuver; Grand Crescendo; Inspiring Call (+3) | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick), Return of the Wildspeaker (modes) | 6 of 8 cards |
| `putHandUpTo` | you may put a matching card from your hand onto the battlefield. You may put a matching card from your hand onto the battlefield. | — | Eureka Moment; Growth Spiral | Curzon Dax, Bound by Blood (toBattlefield), Growth Spiral (toBattlefield), Jefferies Tube (toBattlefield), Lt. Arex, Ever-Adapting (toBattlefield), U.S.S. Farragut, Bold Explorer (toBattlefield), Lessons from Life (toBattlefield), Eureka Moment (toBattlefield), Zimone, Quandrix Prodigy (toBattlefield) | 2 of 2 cards |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | target | Assassin's Trophy; Fiery Fall; Path to Exile; Traumatic Visions | Ash Barrens landcycling, Assassin's Trophy (ramp), Quandrix Cultivator (ramp), Wight of the Reliquary (ramp), Springbloom Druid (ramp) | 4 of 4 cards |
| `reanimate` | reanimate | target | Heroic Return; Lorehold Charm | Angel of Indemnity (reanimate), Karmic Guide (reanimate), Primary Research (reanimate), Teshar, Ancestor's Apostle (reanimate) | — |
| `regrowBest` | if the gift was promised, return a creature card to hand. If the gift was promised, return a creature card of your choice from your graveyard to hand. | target | Consumed by Greed | Consumed by Greed gift | 1 of 1 cards |
| `reinterpret` | counter it; you may cast a spell with equal or lesser mana value from your hand for free. Counter the target spell; you may cast a spell with equal or lesser mana value from your hand free (Reinterpret). | target | Reinterpret | Reinterpret (freePick) | — |
| `reproach` | until their next turn that player has protection from everything and their life total can't change; their nonland permanents phase out. Teferi's Reproach: protection from everything, a life total that can't change, and nonland permanents phase out. | target | Teferi's Reproach | Teferi's Reproach (reproach) | 1 of 1 cards |
| `returnBlast` | you may exile this from your graveyard and deal 5 damage to each creature. Exile the source from your graveyard; if you do, it deals n damage to each creature (Kozilek's Return). | — | Kozilek's Return | Kozilek's Return (mayDo) | 1 of 1 cards |
| `returnPicks` | return the chosen creature cards to the battlefield. Return the target and every picked card from the graveyard to the battlefield, all at once (Continue?). | — | Continue? | Continue? (returnPicks) | 1 of 1 cards |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | — | Transpose | Conspiracy Theorist (payTrigger), Transpose (rummage), Hazoret's Monument (rummage), Quicksmith Genius (rummage), Quintorius, History Chaser (rummage) | 1 of 1 cards |
| `sacOneThen` | sacrifice an artifact; if you do. Sacrifice a permanent that matches (your choice); the rest happens only if you do (Daretti). | — | Witherbloom Charm | Daretti, Scrap Savant (sacOne), The Goose Mother (mayDo), The Goose Mother (sacOne), Springbloom Druid (mayDo), Springbloom Druid (sacOne), Witherbloom Charm (mayDo), Witherbloom Charm (sacOne) | — |
| `sacrifice` | each opponent sacrifices a creature. Target opponent, or each opponent, sacrifices their weakest creature. | target | Consumed by Greed; Crackling Doom | greatest-power sacrifice, Merchant of Venom (sacrifice) | 2 of 2 cards |
| `shellshock` | X damage to each target; make a Mutagen token for each creature dealt damage. n damage to each picked target, and a Mutagen for each creature dealt damage this way (Shellshock). | — | Shellshock | Shellshock (shellshock) | — |
| `shieldUpTo` | a shield counter on each of up to 3 creatures. A shield counter on each of up to N target creatures (Protection Magic). | — | Protection Magic | Protection Magic (shield) | 1 of 1 cards |
| `spouts` | for each attacking creature, its owner puts it on the top or bottom of their library. For each attacking creature, its owner puts it on the top or bottom of their library (Aetherspouts). | — | Aetherspouts | Aetherspouts (spoutsTop) | — |
| `sufferPast` | exile the chosen cards; that player loses 1 life and you gain 1 life for each. Suffer the Past: exile the picked cards; the target player loses that much life and you gain it. | target | Suffer the Past | — | — |
| `surveil` | surveil 1. Look at the top n cards; each one stays or goes to the graveyard. | — | Prismari Charm | Coin of Fate (surveil), H.E.R.B.I.E., Lovable Robot (surveil), Vanguard Seraph (surveil), Fandaniel, Telophoroi Ascian (surveil), B'Elanna Torres, Scrapper (surveil), Prismari Charm (surveil), Umbral Collar Zealot (surveil) | 1 of 1 cards |
| `sweep` | 13 damage to each creature. Damage to every matching creature (and optionally each opponent). | — | Breath Weapon; Kozilek's Return; Magmaquake | Arashi, the Sky Asunder (fromHand) | 2 of 3 cards |
| `tapOppCreatures` | tap all creatures your opponents control. Tap all creatures your opponents control. | target | Cryptic Command | — | — |
| `tapTarget` | tap target. Tap the target permanent. | target | Dispatch; Magma Opus | Drowner of Hope (tapTarget) | 1 of 2 cards |
| `thirst` | draw three, then discard two unless you discard an artifact. Draw three cards, then discard two unless you discard an artifact. | — | Thirst for Knowledge | Thirst for Knowledge (thirst) | 1 of 1 cards |
| `throneFight` | put a +1/+1 counter on your creature, then it fights the target. Fight for the Throne: the subject creature fights the target; if the target dies and you control your commander, become the monarch. | your creature that fights, on the cast screen | Fight for the Throne | Fight for the Throne (throneFight) | 1 of 1 cards |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Spit Flame | Squee, Goblin Nabob (mayDo) | 1 of 1 cards |
| `token` | make 1 1/1 Shapeshifter | target | Arachnogenesis; Beast Within; Borg Incursion; Collective Override; Crib Swap (+9) | Vile Redeemer (payTrigger), Pawn of Ulamog (mayDo), Kher Keep (token), Kazandu Tuskcaller (levelUp), Spawning Bed (token), Ulamog's Dreadsire (token) | 10 of 14 cards |
| `tokenForTarget` | its controller creates a 3/3 Ape. The target's controller creates a token (Pongify's Ape, Bovine Intervention's Ox). | target | Pongify; Resculpt; Stroke of Midnight | — | 3 of 3 cards |
| `toss` | it deals damage equal to its power to another target; then sacrifice it. The target deals damage equal to its power to the target picked at `pick`; then you sacrifice it (Special Move). | target | Special Move | Special Move (toss) | — |
| `treasure` | make 1 Treasure | target | An Offer You Can't Refuse; Big Score; Magma Opus; Prismari Command; Unexpected Windfall | — | 2 of 5 cards |
| `untapAll` | untap all creatures you control. Untap all creatures you control. | — | Merciful Mandate | — | 1 of 1 cards |
| `untapLands` | untap up to 3 lands. Untap up to N lands you control. | — | Frantic Search | Frantic Search (untapLands) | — |
| `upToIndestructible` | up to 4 permanents you control gain indestructible until end of turn. Up to N permanents you control gain indestructible until end of turn (the engine picks your most valuable). | — | Invisible Force Field | Invisible Force Field (indestructible) | 1 of 1 cards |
| `vengeance` | this turn, creatures that deal combat damage to you are destroyed and you get a 2/1 Klingon Warrior. Until end of turn, a creature that deals combat damage to you is destroyed and you create a 2/1 red Klingon Warrior with haste. | — | Right of Vengeance | — | — |
| `whistle` | reveal until a creature card and put it into your hand; X +1/+1 counters on a creature you control (X = its mana value). Reveal until a creature card: it goes to hand, the rest to the bottom; then X +1/+1 counters on a creature you control. | — | Yuna's Whistle | Yuna's Whistle (whistle) | 1 of 1 cards |

### Triggers (4)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cast` (trigger) | When a matching spell is cast. | — | Kozilek's Return; Transpose | — | 2 of 2 cards |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Spit Flame | — | 1 of 1 cards |
| `may` (trigger) | "You may" on an effect: the player is asked as it resolves. | asked: yes or no | Kozilek's Return; Witherbloom Charm | The Fantasticar (mayDo), Hero's Blade (mayDo), Sarkhan, Dragon Ascendant (mayDo), Baron Strucker, HYDRA Overlord (mayDo), Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Captain Marvel, Apex Avenger (mayDo), Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo), Superior Foes of Spider-Man (mayDo), God-Eternal Bontu (mayDo), Alisaie Leveilleur (mayDo), Alphinaud Leveilleur (mayDo), U.S.S. Enterprise-C, Time-Tossed (mayDo), Jocasta, Automaton Avenger (mayDo), Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo), Explorer's Scope (mayDo), Herald's Horn (mayDo), Silver Surfer, Galactus's Herald (mayDo), Cosmic Crucible (mayDo), Archnemesis (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Excavation Technique (mayDo), Creative Technique (mayDo), Replication Technique (demonstrateTo), Niv-Mizzet, Ghost Counsel (mayDo), Ancient Cornucopia (mayDo), Nykthos Paragon (mayDo), Suture Priest (mayDo), Swarm Intelligence (mayDo), Living Lore (mayDo), Plaxcaster Frogling (mayDo), Llanowar Reborn (mayDo), Terastodon (mayDo), Champion of Wits (mayDo), Kozilek's Return (mayDo) | 1 of 2 cards |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Spit Flame | Banon, the Returners' Leader (payTrigger), Terra, Herald of Hope (payTrigger), Spit Flame (payTrigger), Speed, Young Avenger (payTrigger), Key to the City (payTrigger), Digsite Engineer (payTrigger), Battlemage's Bracers (payTrigger), Conspiracy Theorist (payTrigger), Vanguard of the Restless (payTrigger), Bramble Sovereign (payTrigger) | 1 of 1 cards |

### Activated ability costs and options (2)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Fiery Fall; Traumatic Visions | Ash Barrens landcycling, Shark Typhoon (xCost) | 2 of 2 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Fiery Fall; Magma Opus; Traumatic Visions | Magma Opus (fromHand), Rousing Refrain (suspend), Arashi, the Sky Asunder (fromHand) | 2 of 3 cards |

### Keywords (1)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `changeling` | Changeling: this card is every creature type. | — | Crib Swap | — | 1 of 1 cards |

## 4. Every instant (150)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Abrade | `damage`, `destroy`, `modes`, `target` | — | — | Yes |
| Aetherize | `bounceAttackers` | — | — | Yes |
| Aetherspouts | `spouts` | — | Aetherspouts (spoutsTop) | — |
| An Offer You Can't Refuse | `counter`, `target`, `treasure` | — | — | Yes |
| Anguished Unmaking | `exile`, `lose`, `target` | — | — | Yes |
| Arachnogenesis | `fogNon`, `token` | — | — | Yes |
| Arcane Denial | `arcaneDenial`, `target` | — | Arcane Denial (drawUpTo) | Yes |
| Assassin's Trophy | `destroy`, `ramp`, `target` | — | Assassin's Trophy (ramp) | Yes |
| Assimilate the Wounded | `assimilateWounded` | — | Assimilate the Wounded (assimilate) | Yes |
| Beast Within | `destroy`, `target`, `token` | — | — | Yes |
| Bedevil | `destroy`, `target` | — | — | Yes |
| Big Score | `draw`, `extraDiscard`, `treasure` | — | Big Score (extraDiscard) | — |
| Biomass Mutation | `biomass`, `xCost` | — | — | Yes |
| Bite Down | `bite`, `target` | — | Bite Down (bite) | Yes |
| Bitter Triumph | `destroy`, `discardOrLife`, `target` | — | Bitter Triumph (discardOrLife) | Yes |
| Blossoming Defense | `pump`, `target` | — | — | — |
| Borg Incursion | `chooseNow`, `protectAll`, `token` | — | Borg Incursion (chosen) | Yes |
| Boros Charm | `damage`, `indestructibleAll`, `modes`, `pump`, `target` | — | — | — |
| Bovine Intervention | `destroy`, `oxForTarget`, `target` | — | — | Yes |
| Brainstorm | `brainstorm` | — | Brainstorm (putBack) | Yes |
| Brainsurge | `brainstorm` | — | — | Yes |
| Break Down | `destroy`, `junk`, `target` | — | — | Yes |
| Breath Weapon | `sweep` | — | — | — |
| Chaos Warp | `chaosWarp`, `target` | — | — | Yes |
| Clever Concealment | `convoke`, `phaseOutAll` | — | Clever Concealment (convoke), Clever Concealment (phaseOut) | Yes |
| Cloud's Limit Break | `destroy`, `destroyAll`, `destroyTappedPerOpp`, `modes`, `target` | — | Cloud's Limit Break (destroyTappedPerOpp) | Yes |
| Collective Override | `draw`, `modes`, `pickOne`, `token` | — | — | — |
| Collective Resistance | `destroy`, `escalate`, `extraTargets`, `modes`, `pump`, `target` | — | Collective Resistance | — |
| Commander's Insight | `draw`, `drawCasts`, `target`, `xCost` | — | — | Yes |
| Congregate | `gain`, `target` | — | — | Yes |
| Consumed by Greed | `gift`, `regrowBest`, `sacrifice`, `target` | — | Consumed by Greed gift | Yes |
| Consuming Corruption | `damage`, `gain`, `target` | — | — | Yes |
| Continue? | `extraTargets`, `returnPicks` | — | Continue? (returnPicks) | Yes |
| Counterspell | `counter`, `target` | — | — | Yes |
| Crackling Doom | `burnOthers`, `sacrifice` | — | greatest-power sacrifice | Yes |
| Crib Swap | `exile`, `changeling`, `target`, `token` | — | — | Yes |
| Cryptic Command | `bounce`, `counter`, `draw`, `extraTargets`, `modes`, `modeTarget`, `tapOppCreatures`, `target` | — | — | — |
| Decisive Denial | `counterUnless`, `extraTargets`, `fightPick`, `modes`, `target` | — | Decisive Denial (fightPick) | — |
| Deliver from Chaos | `deliverChaos`, `target` | — | — | — |
| Despark | `exile`, `target` | — | — | Yes |
| Destroy Evil | `destroy`, `modes`, `target` | — | — | Yes |
| Dig Through Time | `delve`, `dig` | — | Dig Through Time, Dig Through Time (delve), Dig Through Time (bottomOrder) | Yes |
| Disallow | `counter`, `target` | — | — | — |
| Dispatch | `exile`, `tapTarget`, `target` | — | — | Yes |
| Double Jump // Flying Kick | `bite`, `doubleJump`, `fuse`, `modeTarget`, `omen`, `target` | — | Double Jump // Flying Kick (fuse) | — |
| Draconic Lore | `draw`, `reduceIfSubtype` | — | — | — |
| Eldrazi Confluence | `blinkTarget`, `extraTargets`, `modes`, `pump`, `target`, `token` | — | Eldrazi Confluence | Yes |
| Eldritch Immunity | `altCost`, `protectColors`, `target` | — | Eldritch Immunity (protectColors) | Yes |
| Emergency Regeneration | `pumpAll` | — | — | — |
| Endless Detour | `detour`, `target` | — | Endless Detour (detour) | Yes |
| Espers to Magicite | `espers` | — | Espers to Magicite (espers) | Yes |
| Eureka Moment | `draw`, `putHandUpTo` | — | Eureka Moment (toBattlefield) | Yes |
| Fact or Fiction | `factOrFiction` | — | Fact or Fiction (whichOpp), Fact or Fiction (fofSplit), Fact or Fiction (fofPick) | Yes |
| Faithful Mending | `discard`, `draw`, `flashback`, `gain` | — | Faithful Mending (discard), Faithful Mending (flashback) | — |
| Fateful Absence | `destroy`, `investigate`, `target` | — | — | Yes |
| Fatehold Charm | `bounce`, `draw`, `empowerJace`, `modes`, `pumpAll`, `target` | — | Fatehold Charm (modes) | Yes |
| Fiery Fall | `cycling`, `damage`, `fromHand`, `ramp`, `target` | — | — | Yes |
| Fight for the Throne | `target`, `throneFight` | — | Fight for the Throne (throneFight) | Yes |
| First Family | `firstFamily` | — | — | — |
| Flawless Maneuver | `altCost`, `pumpAll` | — | Flawless Maneuver (altCost) | Yes |
| Frantic Search | `discard`, `draw`, `untapLands` | — | Frantic Search (untapLands) | — |
| Galvanic Iteration | `flashback`, `galvanic` | — | Galvanic Iteration (flashback) | Yes |
| Generous Gift | `destroy`, `target`, `token` | — | — | — |
| Go for the Throat | `destroy`, `target` | — | — | — |
| Grand Crescendo | `pumpAll`, `token`, `xCost` | — | Grand Crescendo (xCost) | Yes |
| Growth Spiral | `draw`, `putHandUpTo` | — | Growth Spiral (toBattlefield) | Yes |
| Heroic Intervention | `indestructibleAll` | — | — | Yes |
| Heroic Return | `reanimate`, `reduceAttacked`, `target` | — | — | — |
| Heroic Sacrifice | `heroicSacrifice`, `target` | — | Heroic Sacrifice (heroicSacrifice) | — |
| Hunter's Insight | `drawOnDamage`, `target` | — | — | Yes |
| Infernal Grasp | `destroy`, `lose`, `target` | — | — | Yes |
| Inspiring Call | `draw`, `pumpAll` | — | — | Yes |
| Into the Story | `draw`, `selfReduceIf` | — | — | Yes |
| Invisible Force Field | `rebound`, `upToIndestructible` | — | Invisible Force Field (indestructible) | Yes |
| Invoke the Divine | `destroy`, `gain`, `target` | — | — | — |
| Kozilek's Return | `devoid`, `returnBlast`, `sweep`, `cast` (trigger), `may` (trigger) | — | Kozilek's Return (mayDo) | Yes |
| Krosan Grip | `destroy`, `splitSecond`, `target` | — | Krosan Grip (splitSecond) | Yes |
| Laughing Mad | `draw`, `extraDiscard`, `flashback` | — | Laughing Mad (extraDiscard), Laughing Mad (flashback) | Yes |
| Launch Mishap | `counter`, `target`, `token` | — | — | — |
| Lethal Scheme | `conniveConvokers`, `convoke`, `destroy`, `target` | — | Lethal Scheme (convoke), Lethal Scheme (conniveConvokers) | Yes |
| Lifestream's Blessing | `draw`, `foretell`, `gain`, `xAtCast` | — | Lifestream's Blessing (foretell) | — |
| Lightning Bolt | `damage`, `target` | — | Lightning Bolt in an upkeep | — |
| Lorehold Charm | `modes`, `oppsSacrifice`, `pumpAll`, `reanimate`, `target` | — | Lorehold Charm (costSac) | — |
| Magma Opus | `divide`, `draw`, `extraTargets`, `fromHand`, `modeTarget`, `tapTarget`, `token`, `treasure` | — | Magma Opus (divide), Magma Opus (fromHand), Magma Opus (extraTargets) | — |
| Magmaquake | `sweep`, `xCost` | — | Magmaquake (xCost) | Yes |
| Make Your Move | `destroy`, `target` | — | — | — |
| Merciful Mandate | `mayEndCombat`, `untapAll` | — | Merciful Mandate (endCombat) | Yes |
| Methods of the Mighty | `countersAll`, `destroy`, `extraTargets`, `modes`, `target` | — | — | — |
| Mortality Spear | `destroy`, `selfReduceIf`, `target` | — | — | — |
| Mortify | `destroy`, `target` | — | — | — |
| Negate | `counter`, `target` | — | — | — |
| Nexus Mentality | `extraTargets`, `modes`, `nexusDraw`, `nexusMove`, `target` | — | Nexus Mentality (nexusMove) | — |
| Occult Epiphany | `occultEpiphany`, `xCost` | — | Occult Epiphany (epiphany), Occult Epiphany (occultEpiphany) | Yes |
| Path to Exile | `exile`, `ramp`, `target` | — | — | Yes |
| Perplexing Test | `bounceEach`, `modes` | — | Perplexing Test (modes) | — |
| Plumb the Forbidden | `draw`, `lose`, `sacAny` | — | Plumb the Forbidden (sacAny) | — |
| Pongify | `destroy`, `target`, `tokenForTarget` | — | — | Yes |
| Prismari Charm | `bounce`, `damage`, `draw`, `extraTargets`, `modes`, `modeTarget`, `surveil`, `target` | — | Prismari Charm (extraTargets), Prismari Charm (surveil) | Yes |
| Prismari Command | `damage`, `destroy`, `discard`, `draw`, `extraTargets`, `modes`, `target`, `treasure` | — | Prismari Command (extraTargets) | Yes |
| Protection Magic | `shieldUpTo` | — | Protection Magic (shield) | Yes |
| Provoke the Trolls | `damage`, `pump`, `target` | — | — | Yes |
| Pull from Tomorrow | `discard`, `draw`, `xCost` | — | Pull from Tomorrow (discard), Pull from Tomorrow (xCost) | Yes |
| Quandrix Charm | `basePT`, `counterUnless`, `destroy`, `modes`, `target` | — | paying for Quandrix Charm | Yes |
| Quandrix Command | `bounce`, `counter`, `counters`, `extraTargets`, `gyShuffle`, `modes`, `target` | — | Quandrix Command (gyShuffle) | Yes |
| Ram Through | `bite`, `target` | — | Ram Through (bite) | Yes |
| Rapid Hybridization | `destroy`, `target`, `token` | — | — | Yes |
| Reality Shift | `manifest`, `target` | — | — | Yes |
| Reinterpret | `reinterpret`, `target` | — | Reinterpret (freePick) | — |
| Resculpt | `exile`, `target`, `tokenForTarget` | — | — | Yes |
| Return of the Wildspeaker | `draw`, `modes`, `pumpAll` | — | Return of the Wildspeaker (modes) | Yes |
| Return to Dust | `exile`, `exileUpTo`, `target` | — | Return to Dust (exile) | — |
| Return to Nature | `destroy`, `exileCard`, `modes`, `target` | — | — | Yes |
| Right of Vengeance | `vengeance` | — | — | — |
| Rootborn Defenses | `populate`, `pumpAll` | — | Rootborn Defenses (populate) | Yes |
| Secure the Wastes | `token`, `xCost` | — | — | Yes |
| Seething Song | `addPool` | — | — | Yes |
| Shellshock | `shellshock`, `xCost` | — | Shellshock (shellshock) | — |
| Silkguard | `countersPicks`, `hexproofModified`, `xCost` | — | Silkguard (countersPicks) | — |
| Snuff Out | `altCost`, `destroy`, `target` | — | Snuff Out (altCost) | Yes |
| Special Move | `counters`, `destroy`, `extraTargets`, `modes`, `target`, `toss` | — | Special Move (toss) | — |
| Spit Flame | `damage`, `creatureEtb` (trigger), `pay` (trigger), `target`, `toHandSelf` | — | Spit Flame (payTrigger) | Yes |
| Stroke of Genius | `draw`, `target`, `xCost` | — | — | — |
| Stroke of Midnight | `destroy`, `target`, `tokenForTarget` | — | — | Yes |
| Sublime Epiphany | `bounce`, `copyToken`, `counter`, `counterAbility`, `draw`, `extraTargets`, `modes`, `target` | — | Sublime Epiphany | — |
| Suffer the Past | `sufferPast`, `target`, `xCost` | — | — | — |
| Sundering Growth | `destroy`, `populate`, `target` | — | Sundering Growth (populate) | Yes |
| Swift Demise | `damage`, `destroyDamaged`, `target` | — | — | Yes |
| Swords to Plowshares | `exile`, `target` | — | — | — |
| Synthetic Destiny | `massPolymorph` | — | — | Yes |
| Tamiyo's Safekeeping | `gain`, `pump`, `target` | — | — | Yes |
| Teferi's Reproach | `reproach`, `resolveTo`, `target` | — | Teferi's Reproach (reproach) | Yes |
| Temporal Tribulation | `flashback`, `flicker`, `target` | — | Temporal Tribulation (flicker) | Yes |
| Tendrils of Corruption | `damage`, `gain`, `target` | — | — | Yes |
| Terminate | `destroy`, `target` | — | — | Yes |
| Theoretical Duplication | `duplication` | — | Theoretical Duplication (duplication) | Yes |
| Thirst for Knowledge | `thirst` | — | Thirst for Knowledge (thirst) | Yes |
| Thrill of Possibility | `draw`, `extraDiscard` | — | Thrill of Possibility (extraDiscard) | Yes |
| Transpose | `burnOthers`, `draw`, `lose`, `rebound`, `rummage`, `cast` (trigger), `token` | — | Transpose (rummage) | Yes |
| Traumatic Visions | `counter`, `cycling`, `fromHand`, `ramp`, `target` | — | — | Yes |
| Tyvar's Stand | `pump`, `target`, `xCost` | — | — | — |
| Ultimate Magic: Holy | `foretell`, `indestructibleAll`, `preventDamageToYou` | — | Ultimate Magic: Holy (improvise), Ultimate Magic: Holy (foretell) | — |
| Unexpected Windfall | `draw`, `extraDiscard`, `treasure` | — | Unexpected Windfall (extraDiscard) | — |
| Unleash Fury | `doublePower`, `target` | — | — | Yes |
| Valorous Stance | `destroy`, `modes`, `pump`, `target` | — | — | Yes |
| Void Rend | `destroy`, `target`, `uncounterable` | — | — | Yes |
| Warping Wail | `counter`, `exile`, `modes`, `target`, `token` | — | Warping Wail (modes) | Yes |
| Witherbloom Charm | `destroy`, `draw`, `gain`, `modes`, `sacOneThen`, `may` (trigger), `target` | — | Witherbloom Charm (mayDo), Witherbloom Charm (sacOne), Witherbloom Charm (modes) | — |
| Withering Torment | `destroy`, `lose`, `target` | — | — | Yes |
| Yuna's Whistle | `whistle` | — | Yuna's Whistle (whistle) | Yes |
| Zimone's Hypothesis | `hypothesis` | — | Zimone's Hypothesis (hypothesis), Zimone's Hypothesis (parity) | — |
