# Enchantments and planeswalkers: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 133 enchantments and planeswalkers of the fully supported precons, who makes its choice, and which human-like browser test reaches it. Enchantments that are creatures or artifacts are in those files. How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 133 |
| Unique mechanics | 180 |
| Cards where the app still picks for you | **0** |
| Mechanics with a player choice | 18 |
| … with a seeded phone test | 18 |
| … without one | **0** (0 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 53 |
| Cards reached by the soaks | 93 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts`, or a case of `tests/e2e/choices.e2e.ts`, that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.101.0, 40 turns, seeds 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 27, 28, 30, 35, 37, 38, 40, 41, 42, 48, 51, 53, 54, 56, 59, 60, 63, 65, 67, 76, 79, 80, 81, 84, 100, 101, 103, 108, 112, 120, 125, 131, 132, 133, 134, 135, 140, 141, 142, 143, 144, 145, 162, 168, 189, 196, 201, 202, 203, 204, 205, 216, 223, 224, 242, 243, 251, 252, 253, 254, 255, 270, 297, 303, 361, 362, 364, 365, 366, 404, 415, 447, 463, 481, 505, 506, 601, 602, 603, 604, 605, 901, 902, 903, 904, 905, 3101, 3102, 3103, 3104, 3105, 4101, 4102, 4103, 4104, 4105, 5101, 5102, 5103, 5104, 5105, 9101, 9102, 9103, 9104, 9105, 9301, 9302, 9303, 9304, 9305, 9401, 9402, 9403, 9404, 9405, 9501, 9502, 9503, 9504, 9505, 9601, 9602, 9603, 9604, 9605 against Normal bots and 11, 18, 25, 35, 36, 54, 59, 61, 83, 112, 141, 170, 199, 228, 257, 286, 311, 315, 322, 333, 344, 355, 373, 401, 402, 403, 404, 405, 412, 423, 434, 445, 460, 489, 501, 502, 503, 504, 505, 506, 620, 650, 680, 710, 711, 722, 733, 740, 744, 757 against Smart bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

None.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

None.

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Casting, costs and card rules (35)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `allWither` | All damage is dealt as though its source had wither; damage can't be prevented; players can't gain life (Everlasting Torment). | — | Everlasting Torment | — | 1 of 1 cards |
| `annieDouble` | Annie Joins Up: triggered abilities of your legendary creatures trigger an additional time. | — | Annie Joins Up | — | 1 of 1 cards |
| `anthem` | Your creatures that match get a bonus while this is on the battlefield. | — | Always Watching; Bad Moon; Crucible of Fire; Liliana's Mastery; Mirari's Wake (+3) | — | 6 of 8 cards |
| `anthems` | Extra static effects beyond `anthem` (a card with two lord lines). | — | Fires of Yavimaya; Garruk's Uprising; Skrelv's Hive; Sphere Grid; Temur Ascendancy | — | 4 of 5 cards |
| `attach` | Aura: what it can enchant (chosen when cast). | creature to equip | Angelic Destiny; Darksteel Mutation; Eldrazi Conscription; Eye of Nidhogg; Fall from Favor (+5) | Hero's Heirloom Equip, Behemoth Sledge Equip, Level Up (auraHost) | 10 of 10 cards |
| `attackDouble` | With this mode chosen, triggers of your permanents caused by a creature attacking happen an additional time (Windcrag Siege). | — | Windcrag Siege | — | 1 of 1 cards |
| `attackTax` | Creatures cannot attack the controller unless their controller pays this much generic mana for each. | — | Propaganda | — | 1 of 1 cards |
| `chooseMode` | The engine picks one of these as it enters (Outpost Siege). | — | Frontier Siege; Outpost Siege; Windcrag Siege | Frontier Siege (chosen), Outpost Siege (chosen) | 3 of 3 cards |
| `chooseType` | As it enters, the controller chooses a creature type or a colour. | colour or creature type on the cast screen | Kindred Discovery; Reflections of Littjara | Temple of the Dragon Queen (chosen), Serra's Emissary (chosen), Windcrag Siege (chosen), Metallic Mimic (chooseType), Herald's Horn (chooseType), Progenitor's Icon (chooseType), Patchwork Banner (chooseType) | 1 of 2 cards |
| `compleated` | Compleated: enters with two fewer loyalty counters for each Phyrexian symbol paid with life. | — | Vraska, Betrayal's Sting | — | — |
| `creaturesConvoke` | Creature spells you cast have convoke (Dazzling Theater). | up-to choice (cards: convoke): the creatures to tap | Dazzling Theater // Prop Room | Dazzling Theater // Prop Room (convoke) | 1 of 1 cards |
| `divineVisitation` | Creature tokens its controller would create are 4/4 white Angels with flying and vigilance instead (Divine Visitation). | — | Divine Visitation | — | — |
| `enchantOpponent` | Enchant opponent (Archnemesis): cast targeting an opponent, it enchants that player. | — | Archnemesis | — | 1 of 1 cards |
| `entersCharge` | Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). | — | Lattice Library; Mana Bloom; Paradox Zone | — | 1 of 3 cards |
| `extraCounter` | Hardened Scales: +1/+1 counters put on your creatures get one more. | — | Hardened Scales; High Score | Hardened Scales | 1 of 2 cards |
| `extraLand` | You may play this many additional lands each turn. | — | Exploration | — | 1 of 1 cards |
| `foodMana` | Foods you control have "{T}, Sacrifice this artifact: Add one mana of any color" (Ninja Pizza). | — | Ninja Pizza | — | 1 of 1 cards |
| `grants` | What an Aura or Equipment gives the creature it is attached to. | — | Angelic Destiny; Darksteel Mutation; Eldrazi Conscription; Eye of Nidhogg; Fall from Favor (+3) | — | 8 of 8 cards |
| `holdsExile` | Exiles permanents until it leaves the battlefield (Grasp of Fate). | — | Grasp of Fate | — | 1 of 1 cards |
| `landManaBonus` | Your lands tapped for mana make this much more of a type they produced (Mirari's Wake). | which colour the extra mana has, when a land that makes several is tapped by hand | Mirari's Wake | Mirari's Wake (landManaBonus) | 1 of 1 cards |
| `lifeBonus` | Each time you would gain life, you gain this much more. | — | Cleric Class | — | 1 of 1 cards |
| `lifeDouble` | If you would gain life, you gain twice that much instead (Boon Reflection, Rhox Faithmender). | — | Boon Reflection | — | — |
| `noGain` | — | — | Everlasting Torment | — | 1 of 1 cards |
| `noPrevent` | — | — | Everlasting Torment | — | 1 of 1 cards |
| `notHandReduce` | Spells you cast from anywhere but your hand cost this much less, from this Class level on (Advanced Reconstruction). | — | Advanced Reconstruction | — | 1 of 1 cards |
| `omen` | The omen half of the card, cast from hand as a sorcery and then shuffled into its owner's library. | creature or its other half on the cast screen | Dazzling Theater // Prop Room | Stormshriek Feral // Flush Out (omen), Murderous Rider // Swift End (omen), Hildibrand Manderville // Gentleman's Rise (omen), Whirlwing Stormbrood // Dynamic Soar (omen), Hypnotic Sprite // Mesmeric Glare (omen), Dazzling Theater // Prop Room (omen), Incubation // Incongruity (omen) | 1 of 1 cards |
| `oppCreaturesEnterTapped` | Creatures your opponents control enter tapped (Authority of the Consuls). | — | Authority of the Consuls | — | 1 of 1 cards |
| `paidTimes` | Squad (702.157) and replicate (702.56): this may be paid any number of times as the spell is cast; the number is the Cast's X. | — | Endless Foot Assault | Roadkill Rodney (paidTimes), Endless Foot Assault (paidTimes), Super Combo (paidTimes) | — |
| `plainSaga` | A Saga without read ahead: it starts at chapter I. Creature Sagas keep lore apart from +1/+1 counters. | — | Age of Ultron; Balance of Terror; Binding the Old Gods; Kang Dynasty; Sins of the Father (+3) | — | 6 of 8 cards |
| `reduce` | Cost reduction for spells you cast that match the filter (generic mana only). | — | Ugin, the Ineffable | — | 1 of 1 cards |
| `returnOnDeath` | An Aura that returns to its owner's hand when the creature it enchants dies. | — | Angelic Destiny | — | 1 of 1 cards |
| `room` | Room (709.5): its two halves; each has a door, and only unlocked halves have their name, cost and abilities. | which half to cast, and when to unlock the other door | Dazzling Theater // Prop Room | Dazzling Theater // Prop Room (omen), Dazzling Theater // Prop Room (room) | 1 of 1 cards |
| `saga` | A Saga with read ahead: chapter abilities in order. | — | Age of Ultron; Balance of Terror; Binding the Old Gods; Kang Dynasty; Sins of the Father (+4) | — | 7 of 9 cards |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Age of Ultron; Annie Joins Up; Archnemesis; Balance of Terror; Binding the Old Gods (+28) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip, Hall of Oracles (target), Cleric Class (levelUp) | 25 of 33 cards |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Champions from Beyond; Endless Foot Assault; Lattice Library; Mana Bloom | Everflowing Chalice (xCost), Batroc the Leaper (xCost), Altered Ego (xCost), Pull from Tomorrow (xCost), Blitzball Stadium (xCost), Zenith Festival (xCost), Exsanguinate (xCost), Shivan Devastator (xCost), Champions from Beyond (xCost), Primal Might (xCost), Magmaquake (xCost), West Coast Expansion (xCost), Royal Talon Fighter Jet (xCost), Grand Crescendo (xCost), Astral Cornucopia (xCost), Walking Ballista (xCost), Martial Coup (xCost), Imperial Hullbreachers (xCost), Nova Flame (xCost), Finale of Devastation (xCost), Epic Experiment (xCost), Black Sun's Zenith (minusEach) | 1 of 4 cards |

### Effects (103)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addPool` | add {G}{G}. Add mana to your pool; `allTurn`: it stays until end of turn. | — | Frontier Siege; Jaya Ballard | Mage-Ring Network (removeChargeX), Jaya Ballard (addPool) | 2 of 2 cards |
| `amass` | amass Zombies 1. Amass: put counters on an Army you control (made first if there is none), which becomes this creature type too. | — | Dreadhorde Invasion | Dreadhorde Invasion (amassPick) | 1 of 1 cards |
| `animate` | becomes a 3/3 Elemental creature with hexproof until end of turn. The source becomes a creature until end of turn (Sarkhan, Atarka Monument). | — | Sarkhan, the Dragonspeaker | Restless Spire (animate), Restless Anchorage (animate), Lumbering Falls (animate) | 1 of 1 cards |
| `animosity` | +1/+0 for each other attacker sharing a creature type. The subject gets +1/+0 for each other attacking creature that shares a creature type with it. | — | Shared Animosity | — | — |
| `assimilate` | assimilate it (yours, a Borg artifact creature with a +1/+1 counter). Assimilate: the target creature card (or permanent) comes under your control with a +1/+1 counter as a Borg artifact creature. | target | The Best of Both Worlds | — | 1 of 1 cards |
| `becomeTreasure` | the target becomes a Treasure artifact and loses all other card types and abilities. The target is a Treasure artifact and nothing else from now on. | target | Vraska, Betrayal's Sting | Vraska, Betrayal's Sting (becomeTreasure) | — |
| `bounceSelf` | return this to its owner's hand. Return this permanent to its owner's hand. | — | Breaching Dragonstorm; Encroaching Dragonstorm; Mana Bloom | — | 2 of 3 cards |
| `burnOthers` | 2 damage to each other opponent. Damage to each opponent other than the player this trigger is about. | — | Advanced Reconstruction | — | 1 of 1 cards |
| `castTop` | reveal the top X cards of your library; you may cast one spell with mana value X or less from among them for free. The top X cards: you may cast matching spells with mana value X or less from among them free. `one`: only one; `reveal`: they stay in the library until cast. | — | Sunbird's Invocation | Epic Experiment (castAmong), Muse Vortex (castAmong), Sunbird's Invocation (invocation) | 1 of 1 cards |
| `charge` | put 1 counter on this. Put N charge counters: on the target, on the source (`self`), or on your best Spacecraft or artifact (`best`). | — | Paradox Zone | Jean-Luc Picard, Luminary (chargeShip), Mage-Ring Network (charge) | 1 of 1 cards |
| `concerted` | your creatures share flying, first strike, double strike, trample, vigilance and landwalk. Concerted Effort: your creatures share flying, first strike, double strike, trample, vigilance and protection until end of turn. | — | Concerted Effort | — | — |
| `conquest` | a quest counter here, then a 1/1 Borg (two at six counters). Conquest Mission: a quest counter on the source, then one Borg token (two at six or more counters). | — | Conquest Mission | — | 1 of 1 cards |
| `copyAbility` | copy that ability (you may choose new targets). Copy the activated ability on the stack that set off the trigger (Battlemage's Bracers). | — | Unbound Flourishing | Battlemage's Bracers (payTrigger) | 1 of 1 cards |
| `copySpell` | copy that spell (a copy of a permanent spell becomes a token). A token copy of the cast spell (Reflections of Littjara: a copy of a permanent spell becomes a token). | — | Cosmic Crucible; Reflections of Littjara; Swarm Intelligence; Unbound Flourishing | Cosmic Crucible (mayDo), Owlin Spiralmancer (mayDo), Swarm Intelligence (mayDo), Ancestral Communion (copySpell) | 2 of 4 cards |
| `counters` | you may +1 counter | target | Cleric Class; Fight Rigging | Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Hall of Oracles (target), Michelangelo, the Heart (counters), Ozolith, the Shattered Spire (counters), Benevolent Hydra (counters), Ruins of Oran-Rief (counters) | 1 of 2 cards |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Age of Ultron; Song of Freyalise | — | 2 of 2 cards |
| `countersHost` | put 1 +1/+1 counter on the equipped creature. Put +1/+1 counters on the creature the source is attached to. | — | Level Up | — | 1 of 1 cards |
| `countersUpTo` | a +1/+1 counter on each of up to 2 Soldiers you control. A +1/+1 counter on each of up to `count` creatures you control of this subtype. | — | SOLDIER Military Program | SOLDIER Military Program (counters), Arcade Cabinet (counters) | — |
| `countersX` | those +1/+1 counters on it. X +1/+1 counters (X from the trigger) on the target. | target | Resourceful Defense | — | 1 of 1 cards |
| `damage` | deal 2 damage | target | Annie Joins Up; Dragon Tempest; Outpost Siege; Sarkhan, the Dragonspeaker; Warstorm Surge | Lightning Bolt in an upkeep, Balefire Liege (damage), Arashi, the Sky Asunder (xCost), Endbringer (damage), Cathartic Pyre (modes) | 5 of 5 cards |
| `destroy` | destroy | target | Age of Ultron; Balance of Terror; Binding the Old Gods; Liliana, Death Wielder; Ugin, the Ineffable | White Orchid Phantom (destroy), Kinetic Ooze (destroy), Trygon Predator (destroy), Krosan Grip (splitSecond), Ugin, the Ineffable (destroy), Tectonic Edge (destroy), Binding the Old Gods (f:saga), Liliana, Death Wielder (destroy), Wickerbough Elder (removeMinus) | 3 of 5 cards |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | Elspeth, Sun's Champion | — | 1 of 1 cards |
| `detour` | its owner puts it on the top or bottom of their library. The target's owner puts it on the top or bottom of their library. | target | Plan for All Outcomes | Endless Detour (detour) | 1 of 1 cards |
| `dilation` | that player exiles their top card; you may cast it for free. The casting opponent exiles their top card; you may cast it for free if it is a nonland card (Mind's Dilation). | — | Mind's Dilation | Mind's Dilation (freeCast) | — |
| `discard` | discard 2 | — | Greater Good | Faithful Mending (discard), Pull from Tomorrow (discard), Currency Converter (discard), Liliana's Reaver (discard), Mask of Memory (discard) | — |
| `discover` | Discover N: exile cards until a nonland card of mana value N or less; cast it free or put it into your hand. | — | Breaching Dragonstorm | Data, Exploring Humanity (freeCast), Breaching Dragonstorm (freeCast), Chimil, the Inner Sun (freeCast) | 1 of 1 cards |
| `doubleAll` | double the power and toughness of your creatures. Double the power and toughness of each of your creatures until end of turn. | — | Unnatural Growth | — | — |
| `doubleCounters` | put counters on it equal to its power. Put counters on the target creature equal to its power. | target | Thickest in the Thicket | — | 1 of 1 cards |
| `doublePlus` | double the +1/+1 counters on the enchanted creature. Double the number of +1/+1 counters on the source, or on the creature it is attached to; then that creature's controller draws if its power is `drawAt` or more (Level Up). | — | Level Up | Tanazir Quandrix (doublePlus) | 1 of 1 cards |
| `doubleX` | double the value of X. Double the X of the spell that set this off (Unbound Flourishing). | — | Unbound Flourishing | — | 1 of 1 cards |
| `draw` | Draw cards. | target | Archnemesis; Black Market Connections; Bred for the Hunt; Champions from Beyond; Colossal Majesty (+20) | Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Staff of the Storyteller (removeCharge), Jace, Multiverse Architect (draw), Garruk, Primal Hunter (draw), Endbringer (draw), Vraska, Betrayal's Sting (proliferate) | 16 of 25 cards |
| `dynasty` | tap and goad that creature; its combat damage to a player draws you a card. Tap the target, goad it; until your next turn its combat damage to a player draws you a card (Kang Dynasty). | target | Kang Dynasty | — | 1 of 1 cards |
| `emblem` | emblem: creatures you control get +2/+2 and have flying. You get an emblem. | — | Daretti, Scrap Savant; Elspeth, Sun's Champion; Jaya Ballard; Sarkhan, the Dragonspeaker | Jaya Ballard (emblem) | 4 of 4 cards |
| `empowerJace` | empower Jace 1. Put N loyalty counters on a Jace token you control, made first if there is none. | — | Plan for All Outcomes | Plan for All Outcomes (empowerPick), Plan for All Outcomes (empowerJace), Plan for All Outcomes (scry), Fatehold Charm (modes) | 1 of 1 cards |
| `enchantPlayer` | you may it enchants the attacking player. Archnemesis: it enchants that player now (the attacking player, or the target). | — | Archnemesis | Archnemesis (mayDo) | 1 of 1 cards |
| `exile` | exile | target | Jace, Multiverse Architect | Jace, Multiverse Architect (exile), Incubation // Incongruity (omen), Wastescape Battlemage (exile) | 1 of 1 cards |
| `explore` | it explores. The subject (or the source) explores. | — | Path of Discovery | Lieutenant Hikaru Sulu (explore) | 1 of 1 cards |
| `feveredBurn` | that player draws; 2 damage if an opponent with four or more cards. Fevered Visions: that player draws (done by the turn's own trigger); 2 damage if it is an opponent with four or more cards. | — | Fevered Visions | — | — |
| `fightTarget` | it fights target creature you don't control. The source (or the subject) fights the target. | target | Frontier Siege | — | 1 of 1 cards |
| `flicker` | exile two of your permanents; they return at the next end step. Exile the target permanent; it returns under its owner's control at the beginning of the next end step. | target | Balance of Terror | Temporal Tribulation (flicker) | — |
| `food` | create a Food token. Create N Food tokens. | — | Ninja Pizza | — | 1 of 1 cards |
| `fractal` | create a 0/0 Fractal with X +1/+1 counters. Create a 0/0 green and blue Fractal, then put n +1/+1 counters on it: `charge`: as many as the source's named counters; `lands`: as many as the lands you control. `attach`: attach the source to it. `name`: a legendary one (Primo, the Indivisible). | — | Lattice Library; Paradox Zone | Sequence Engine (xTargetMv), Geometric Nexus (removeChargeAll) | 1 of 2 cards |
| `furiousRise` | you may exile the top card; play it until this exiles another. Exile the top card; it is playable until this source exiles another card. | play the card or not | Furious Rise | Superior Foes of Spider-Man (mayDo) | — |
| `gain` | gain X life | — | Archnemesis; Authority of the Consuls; Bastion of Remembrance; Grave Venerations | — | 3 of 4 cards |
| `gainStat` | gain life equal to that card's mana value. Gain life equal to the target's mana value or toughness. | target | Cleric Class | — | 1 of 1 cards |
| `gainToughness` | gain life equal to its toughness. Gain life equal to the toughness of the creature that triggered this. | — | Angelic Chorus | — | — |
| `giftReturn` | return that creature; this comes back attached at the next end step. Return the subject card to the battlefield; the source returns attached to it at the next end step (Gift of Immortality). | — | Gift of Immortality | — | 1 of 1 cards |
| `guardianProject` | draw if its name is new among your creatures and creature cards in your graveyard. Guardian Project: draw if the subject's name is unique among your creatures and creature cards in your graveyard. | — | Guardian Project | — | — |
| `handToBottom` | put a card from your hand on the bottom of your library. Then put a card from your hand on the bottom of your library. | — | Jace, Multiverse Architect | Jace, Multiverse Architect (handBottom), Jace, Multiverse Architect (draw) | 1 of 1 cards |
| `hideaway` | hideaway 4. Hideaway: exile one of the top n cards face down (the player chooses), the rest to the bottom in a random order. | — | Fight Rigging | Fight Rigging (hideaway) | — |
| `highScore` | draw a card if you control a creature with the greatest power. Draw a card if you control a creature with the greatest power on the battlefield (High Score). | — | High Score | — | — |
| `holdExile` | exile a permanent from each opponent until this leaves. For each opponent, exile their best nonland permanent until the source leaves the battlefield. | — | Grasp of Fate | Grasp of Fate (exile) | 1 of 1 cards |
| `impulse` | exile the top 1 card; you may play them this turn. Exile the top n cards face up; you may play them until the end of this turn ('turn'), your next turn ('next'). `burn`: at the end step, n damage per card still exiled. | play the cards or not | Count on Luck; Outpost Siege | Burning Curiosity (blight), Worf, Defiant Commander (impulse), Atsushi, the Blazing Sky (impulse) | 2 of 2 cards |
| `investigate` | investigate 1 | — | Search the Premises | — | 1 of 1 cards |
| `jaceTax` | that player may pay {2}; if they don't, their creatures can't attack your Jaces this turn. Jace, Multiverse Architect: the active player may pay {2}; if they don't, their creatures can't attack your Jaces this turn. | — | Jace, Multiverse Architect | Jace, Multiverse Architect (jacePay), Jace, Multiverse Architect (jaceTax) | 1 of 1 cards |
| `lendMana` | until your next turn, creatures you control gain "{T}: Add one mana of any color". Until your next turn, creatures you control have "{T}: Add one mana of any color" (Song of Freyalise). | — | Song of Freyalise | — | 1 of 1 cards |
| `level` | this becomes level 2. A Class gains this level. | — | Advanced Reconstruction; Cleric Class | Advanced Reconstruction (level), Cleric Class (level) | 2 of 2 cards |
| `lose` | lose 3 life | — | Archnemesis; Bastion of Remembrance; Black Market Connections; Dreadhorde Invasion; Grave Venerations (+6) | — | 7 of 11 cards |
| `loveBattle` | the two attackers gain first strike and grow when they hit a player; draw a card. The two attackers gain first strike and get a counter when they deal combat damage to a player (Love on the Battlefield). | — | Love on the Battlefield | — | — |
| `markReturn` | if it dies this turn, return it to its owner's hand. When the target dies this turn, it returns to its owner's hand (Together Forever). | target | Together Forever | — | 1 of 1 cards |
| `millExileRandom` | mill a card, then exile a random card from your graveyard; you may play it this turn. Advanced Reconstruction: mill a card, then exile a random card from your graveyard; you may play it this turn. | — | Advanced Reconstruction | — | 1 of 1 cards |
| `minus` | put a -1/-1 counter on the target. Put N -1/-1 counters on the target, or on the source. | target | Blowfly Infestation | Incremental Blight (extraTargets), Blowfly Infestation (minus), Channeler Initiate (minus), Contagion Clasp (minus), Hapatra, Vizier of Poisons (minus), Skinrender (minus), Grim Poppet (removeMinus), Ifnir Deadlands (minus), The Scorpion God (minus) | — |
| `minusUpTo` | put a -1/-1 counter on each of up to 2 target creatures. N -1/-1 counters on each of up to `count` target creatures. | — | Liliana, Death Wielder | Liliana, Death Wielder (minusUpTo), The Reaper, King No More (minusUpTo) | — |
| `monarch` | become the monarch | — | Court of Grace; Fall from Favor; Grave Venerations; Marchesa's Decree | — | 1 of 4 cards |
| `moveAllCounters` | move all counters from the chosen permanent onto it. Move every counter from the permanent chosen for the cost onto the target (Resourceful Defense). | target | Resourceful Defense | Resourceful Defense (moveCount) | 1 of 1 cards |
| `ninjaEach` | for each opponent, a 1/1 Ninja token tapped and attacking them. For each opponent, a 1/1 black Ninja token tapped and attacking that player (Endless Foot Assault). | — | Endless Foot Assault | — | — |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Black Market Connections; SOLDIER Military Program | Atsushi's mode, Venser, Fervent Forger (pickOne), Lita, Little Orphan Amphibian (pickOne), Voracious Hydra (pickOne), Ghalta and Mavren (pickOne), Parapet Thrasher (pickOne), Glissa Sunslayer (pickOne) | — |
| `plan` | put a +1/+1 counter on that creature and a plan counter here. Glorious Purpose: +1/+1 counter on the subject and a plan counter here; the sixth sacrifices this and exiles four cards to cast free. | — | Glorious Purpose | Glorious Purpose (freeCast) | — |
| `playHiddenIfPower` | play the hidden card free if you control a creature with power 7 or more. Play the hideaway card if you control a creature with this much power. | target | Fight Rigging | Fight Rigging (play) | — |
| `poisonTo` | the target player gets poison counters until they have 9. The target player gets poison counters up to N. | target | Vraska, Betrayal's Sting | — | — |
| `poolAny` | add 1 mana in any combination of colours. Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). | colour on the ability | Cosmic Crucible | Cosmic Crucible (poolMix), H.E.R.B.I.E., Lovable Robot (poolAny), The Beacon of Kahless (poolAny), Command Chair (poolAny), Springleaf Drum (poolAny), Lazotep Quarry (poolAny) | — |
| `populate` | create a token that's a copy of a creature token you control. `temp`: the token gains haste and is sacrificed at the next end step (Determined Iteration). | — | Determined Iteration; Growing Ranks; Song of the Worldsoul | Determined Iteration (populate), Trostani, Selesnya's Voice (populate), Growing Ranks (populate), Rootborn Defenses (populate), Sundering Growth (populate), Song of the Worldsoul (populate) | 3 of 3 cards |
| `primalEmpathy` | draw a card if you control a creature with the greatest power, otherwise put a +1/+1 counter on a creature you control. Primal Empathy: draw with the greatest power on the battlefield, else a +1/+1 counter on a creature you control. | — | Primal Empathy | Primal Empathy (empathy) | 1 of 1 cards |
| `proliferate` | add a counter to each permanent you control that has one. Add a counter to each of your permanents that has one. | — | Inexorable Tide; Vraska, Betrayal's Sting | whose cards a proliferate lists, Tidus, Yuna's Guardian (proliferate), Grateful Apparition (proliferate), Contagion Clasp (proliferate), Vraska, Betrayal's Sting (proliferate) | 1 of 2 cards |
| `pump` | +1/+0 until end of turn | target | Duelist's Heritage; Fires of Yavimaya; Glory to the Empire!; Kang Dynasty | Eldrazi Confluence, Turtle Lair (pump), Deekah, Fractal Theorist (pump), Plaxcaster Frogling (pump) | 3 of 4 cards |
| `pumpAll` | your creatures gain haste until end of turn | — | Age of Ultron; Binding the Old Gods; Bitter Reunion; Champions from Beyond; Quintorius, History Chaser (+2) | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick), Return of the Wildspeaker (modes) | 7 of 7 cards |
| `putSpacecraft` | put a Spacecraft card from your hand or graveyard onto the battlefield. Put a Spacecraft card from your hand or graveyard onto the battlefield (the engine's pick). | — | Unification | Unification (spacecraft) | — |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | — | Binding the Old Gods; Encroaching Dragonstorm | Ash Barrens landcycling, Assassin's Trophy (ramp), Quandrix Cultivator (ramp), Riveteers Overlook (ramp), Binding the Old Gods (f:saga) | 2 of 2 cards |
| `reanimate` | reanimate | target | Cleric Class; Daretti, Scrap Savant; Primary Research | Angel of Indemnity (reanimate), Karmic Guide (reanimate), Primary Research (reanimate), Teshar, Ancestor's Apostle (reanimate), Persist (reanimate) | 2 of 3 cards |
| `regrow` | return that card to hand | target | Grave Venerations; Oversold Cemetery; Puca's Covenant | Puca's Covenant (mayDo), Artisan of Kozilek (regrow), Spawnbed Protector (regrow), Grave Venerations (regrow), Puca's Covenant (regrow) | 2 of 3 cards |
| `regrowAll` | return every matching card from your graveyard to your hand. Return every matching card from your graveyard to your hand (Dawn). | — | Metallurgic Summonings | Metallurgic Summonings (regrowAll) | 1 of 1 cards |
| `releaseLinked` | exile the Borg assimilated with this, then return it to its owner. Exile the Borg assimilated with the source, then return it under its owner's control. | — | The Best of Both Worlds | — | 1 of 1 cards |
| `returnAll` | return every matching card from your graveyard to the battlefield. Every card in your graveyard that matches returns to the battlefield. | — | Liliana, Death Wielder | — | — |
| `revealUntil` | reveal cards until an artifact and put it onto the battlefield; 1 damage to you for each card revealed. Reveal cards until one matches: it enters, the rest go to the bottom; `hurt`: that many damage to you (Audacious Reshapers). | target | Jace, Multiverse Architect | Audacious Reshapers (sacCreature), Jace, Multiverse Architect (exile) | 1 of 1 cards |
| `riteTokens` | a tapped and attacking 2/1 Klingon Warrior for each opponent attacked. A tapped and attacking 2/1 red Klingon Warrior with haste for each opponent attacked, attacking that player. | — | Rite of Ascension | Rite of Ascension (redirect) | — |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | — | Bitter Reunion; Quintorius, History Chaser | Conspiracy Theorist (payTrigger), Transpose (rummage), Hazoret's Monument (rummage), Quicksmith Genius (rummage), Quintorius, History Chaser (rummage) | 2 of 2 cards |
| `rummageAny` | discard up to 2 cards, then draw that many. Discard lands you have no use for, then draw that many cards. | — | Daretti, Scrap Savant; Jaya Ballard; The Elder Dragon War | Celes, Rune Knight (celes), Daretti, Scrap Savant (celes), Jaya Ballard (celes), Cathartic Pyre (celes) | 3 of 3 cards |
| `sacOneThen` | sacrifice an artifact; if you do. Sacrifice a permanent that matches (your choice); the rest happens only if you do (Daretti). | target | Daretti, Scrap Savant | Daretti, Scrap Savant (sacOne), The Goose Mother (mayDo), The Goose Mother (sacOne) | 1 of 1 cards |
| `scry` | scry 1. Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. | — | Champions from Beyond | Mazemind Tome (scry), Hermes, Overseer of Elpis (scry), Cait Sith, Fortune Teller (scry), Plan for All Outcomes (scry) | 1 of 1 cards |
| `sending` | exile it and create a 1/1 white Spirit with flying (with a +1/+1 counter if its mana value is 4 or more). Exile the target creature card from a graveyard and make a 1/1 flying Spirit, with a counter if its mana value is 4 or more. | target | Summoner's Sending | — | 1 of 1 cards |
| `sinsExile` | exile target player's graveyard; each opponent loses 1 life per creature card exiled. Exile the target player's graveyard; each opponent loses 1 life per creature card exiled. | target | Sins of the Father | — | 1 of 1 cards |
| `squad` | a token copy of this for each time squad was paid. Squad: a token copy of the source for each time its squad cost was paid (X). | — | Endless Foot Assault | Roadkill Rodney (paidTimes), Endless Foot Assault (paidTimes) | — |
| `stasis` | remove it from combat; draw per tapped creature its controller controls. Remove the enchanted creature from combat; draw a card per tapped creature its controller controls. | — | Observed Stasis | — | 1 of 1 cards |
| `subjectBoost` | boost the creature that entered. Counters and/or haste for the creature that set off the trigger. | — | Dragon Tempest; Sphere Grid | — | 1 of 2 cards |
| `subjectKeywords` | it gains lifelink until end of turn. The trigger's subject gains these until end of turn. | — | Dreadhorde Invasion | — | 1 of 1 cards |
| `supportUpTo` | a +1/+1 counter on each of up to 2 creatures. "Put a +1/+1 counter on each of up to N target creatures" / support N: the controller chooses (own: only creatures they control; other: not the source). | — | Together Forever | Beverly Crusher, Ship's Doctor (counters), Blitzball Stadium (counters), Generous Patron (counters), Martok, Hero of the Empire (counters), Rishkar, Peema Renegade (counters), Summon: Ixion (counters), Together Forever (counters) | 1 of 1 cards |
| `sweep` | 13 damage to each creature. Damage to every matching creature (and optionally each opponent). | — | The Elder Dragon War | Arashi, the Sky Asunder (fromHand) | 1 of 1 cards |
| `tapAttached` | tap enchanted creature. Tap the creature this Aura enchants. | — | Fall from Favor | — | 1 of 1 cards |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Eye of Nidhogg | Squee, Goblin Nabob (mayDo) | 1 of 1 cards |
| `token` | make 1 1/1 Shapeshifter | — | Age of Ultron; Awakening Zone; Bastion of Remembrance; Black Market Connections; Champions from Beyond (+17) | Vile Redeemer (payTrigger), Flourishing Defenses (mayDo), Kher Keep (token), Kazandu Tuskcaller (levelUp), Spawning Bed (token), Ulamog's Dreadsire (token) | 17 of 22 cards |
| `treasure` | make 1 Treasure | — | Black Market Connections; Monologue Tax | — | 1 of 2 cards |
| `tuckDraw` | its owner draws two, then shuffles it into their library. The target's owner draws two cards, then shuffles it into their library. | target | Unification | — | — |
| `uginExile` | exile your top card face down and look at it; create a 2/2 Spirit, and get the card when that token leaves. Ugin, the Ineffable: exile the top card face down and look at it; a Spirit token brings it to your hand when it leaves. | — | Ugin, the Ineffable | Ugin, the Ineffable (uginExile) | 1 of 1 cards |

### Triggers (31)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anyAttack` (trigger) | One or more creatures attack (any player's; once per combat). | — | Duelist's Heritage | — | 1 of 1 cards |
| `anyDies` (trigger) | When it or another matching creature dies. | — | Bastion of Remembrance; Blowfly Infestation; Grave Venerations; Open the Graves; Puca's Covenant | Blowfly Infestation (minus) | 3 of 5 cards |
| `anyEtb` (trigger) | Any creature enters, whoever controls it. | — | Authority of the Consuls | — | 1 of 1 cards |
| `attackedYou` (trigger) | A creature attacks you. | — | Marchesa's Decree; Search the Premises | — | 1 of 2 cards |
| `attackEnchanted` (trigger) | You attack the player this Aura enchants (Archnemesis). | — | Archnemesis | — | 1 of 1 cards |
| `cast` (trigger) | When a matching spell is cast. | — | Cosmic Crucible; Folk Hero; Inexorable Tide; Lattice Library; Metallurgic Summonings (+10) | — | 10 of 15 cards |
| `combatDamage` (trigger) | When it (or a matching creature) deals combat damage to a player. | — | Bred for the Hunt; Reconnaissance Mission; Sphere Grid; Thopter Spy Network | Glissa Sunslayer (pickOne) | 3 of 4 cards |
| `combatStart` (trigger) | The beginning of combat (yours, or every player's with who: 'any'). | — | Determined Iteration; Fight Rigging; Jace, Multiverse Architect; SOLDIER Military Program; Unnatural Growth | — | 2 of 5 cards |
| `connives` (trigger) | A creature you control connives (the subject is that creature). | — | Glorious Purpose | — | — |
| `creatureAttacks` (trigger) | A creature you control (matching the filter) attacks. | — | Dreadhorde Invasion; Glory to the Empire!; Kindred Discovery; Shared Animosity | — | 1 of 4 cards |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Angelic Chorus; Breaching Dragonstorm; Dragon Tempest; Elemental Bond; Encroaching Dragonstorm (+8) | — | 10 of 13 cards |
| `endStep` (trigger) | At the beginning of your end step. | — | Fevered Visions; Furious Rise; Grave Venerations; High Score; Lasting Tarfire (+4) | — | 4 of 9 cards |
| `equippedAttacks` (trigger) | The creature this Equipment is attached to attacks. | — | Level Up | — | 1 of 1 cards |
| `equippedDies` (trigger) | The creature this Equipment is attached to dies. | — | Gift of Immortality | — | 1 of 1 cards |
| `etb` (trigger) | When it enters. | — | Annie Joins Up; Bastion of Remembrance; Bitter Reunion; Breaching Dragonstorm; Champions from Beyond (+19) | Misleading Signpost, The Reaper, King No More (minusUpTo) | 16 of 24 cards |
| `firstMain` (trigger) | The beginning of your first (precombat) main phase only (Black Market Connections). | — | Advanced Reconstruction; Black Market Connections; Cosmic Crucible | — | 1 of 3 cards |
| `gyLeave` (trigger) | One or more cards (matching the filter) leave your graveyard (`cards`: which ones). | — | Advanced Reconstruction; Quintorius, History Chaser | — | 2 of 2 cards |
| `leavesToGy` (trigger) | This permanent is put into a graveyard from the battlefield (any type). | — | Eye of Nidhogg | — | 1 of 1 cards |
| `levelUp` (trigger) | This Class reached the level in `cond.level`. | — | Cleric Class | Cleric Class (levelUp) | 1 of 1 cards |
| `mainStart` (trigger) | The beginning of each of your main phases (Frontier Siege, Khans). | — | Frontier Siege | — | 1 of 1 cards |
| `may` (trigger) | "You may" on an effect: the player is asked as it resolves. | asked: yes or no | Archnemesis; Awakening Zone; Bred for the Hunt; Cosmic Crucible; Flourishing Defenses (+4) | The Fantasticar (mayDo), Hero's Blade (mayDo), Sarkhan, Dragon Ascendant (mayDo), Baron Strucker, HYDRA Overlord (mayDo), Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Captain Marvel, Apex Avenger (mayDo), Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo), Superior Foes of Spider-Man (mayDo), God-Eternal Bontu (mayDo), Alisaie Leveilleur (mayDo), Alphinaud Leveilleur (mayDo), U.S.S. Enterprise-C, Time-Tossed (mayDo), Jocasta, Automaton Avenger (mayDo), Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo), Explorer's Scope (mayDo), Herald's Horn (mayDo), Silver Surfer, Galactus's Herald (mayDo), Cosmic Crucible (mayDo), Archnemesis (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Excavation Technique (mayDo), Creative Technique (mayDo), Replication Technique (demonstrateTo), Niv-Mizzet, Ghost Counsel (mayDo), Ancient Cornucopia (mayDo), Nykthos Paragon (mayDo), Suture Priest (mayDo), Swarm Intelligence (mayDo), Living Lore (mayDo), Plaxcaster Frogling (mayDo), Llanowar Reborn (mayDo), Terastodon (mayDo), Champion of Wits (mayDo), Kozilek's Return (mayDo), Flourishing Defenses (mayDo), Puca's Covenant (mayDo) | 7 of 9 cards |
| `mayTarget` (trigger) | "You may" on a targeted trigger. | target or decline | Duelist's Heritage; Frontier Siege; Grave Venerations; Oversold Cemetery; Plan for All Outcomes (+1) | Loran of the Third Path (mayTarget), Rescue, Pepper Potts (mayTarget), Cloud, Ex-SOLDIER (mayTarget), Undead Butler (mayTarget), Hatut Zeraze Strike Force (mayTarget), Jean-Luc Picard, Luminary (mayTarget), Glorybringer (mayTarget), King Solomon's Frogs (mayTarget), Frontier Siege (mayTarget), Oversold Cemetery (mayTarget), Witch's Cottage (mayTarget), Sanctum Gargoyle (mayTarget), Excava, the Risen Past (raiseSpirit), Skyclave Apparition (exileLinked), White Orchid Phantom (destroy), Muddle, the Ever-Changing (mirrorMyriad), Mystic Sanctuary (topFromGy), Renegade Bull (exileCopyCast), Diluvian Primordial (perOpp), Trygon Predator (destroy), Hapatra, Vizier of Poisons (minus) | 5 of 6 cards |
| `minusPut` (trigger) | One or more -1/-1 counters are put on a creature, anyone's (subject: that creature). | — | Flourishing Defenses | Flourishing Defenses (mayDo) | 1 of 1 cards |
| `oppAttacksYou` (trigger) | An opponent attacks you with one or more creatures (once per combat; Lulu). | — | Archnemesis | — | 1 of 1 cards |
| `permanentEtb` (trigger) | Any permanent (matching the filter) enters under your control. | — | Conquest Mission; Guardian Project | — | 1 of 2 cards |
| `permLeaves` (trigger) | Another permanent you control leaves the battlefield (filter: it had counters). | — | Outpost Siege; Resourceful Defense | — | 2 of 2 cards |
| `secondMain` (trigger) | The beginning of your second main phase (after combat). | — | Ninja Pizza | — | 1 of 1 cards |
| `upkeep` (trigger) | At the beginning of your upkeep. | — | Awakening Zone; Colossal Majesty; Concerted Effort; Count on Luck; Court of Grace (+11) | — | 12 of 16 cards |
| `youActivateX` (trigger) | You activate an ability with {X} in its cost (X: its stack item; Unbound Flourishing). | — | Unbound Flourishing | — | 1 of 1 cards |
| `youAttack` (trigger) | You attack with one or more creatures. | — | Champions from Beyond; Endless Foot Assault; Love on the Battlefield; Rite of Ascension | — | 1 of 4 cards |
| `youGainLife` (trigger) | You gain life. | — | Cleric Class | — | 1 of 1 cards |

### Activated ability costs and options (10)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cond` (ability) | Only while this holds. | — | Metallurgic Summonings | — | 1 of 1 cards |
| `xCost` (ability) | {X} in the cost: the activator chooses X. | X on the ability | Shark Typhoon | Kessig Wolf Run (xCost), Steel Hellkite (xCost), Shark Typhoon (xCost), Lazotep Quarry (xTargetMv), Hydra Broodmaster (xCost), Arashi, the Sky Asunder (xCost), Arashi, the Sky Asunder (fromHand) | 1 of 1 cards |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Reconnaissance Mission; Shark Typhoon | Ash Barrens landcycling, Shark Typhoon (xCost) | 2 of 2 cards |
| `exileSelf` | Cost: exile the source from your graveyard. | — | Metallurgic Summonings | — | 1 of 1 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Reconnaissance Mission; Shark Typhoon | Magma Opus (fromHand), Rousing Refrain (suspend), Arashi, the Sky Asunder (fromHand) | 2 of 2 cards |
| `levelTo` | Class: gain this level (only from the level before). | — | Advanced Reconstruction; Cleric Class | Cleric Class (level) | 2 of 2 cards |
| `loyalty` | Planeswalker ability: loyalty change (+1, -3...). Once per planeswalker per turn. | — | Daretti, Scrap Savant; Elspeth, Sun's Champion; Garruk, Primal Hunter; Jace, Multiverse Architect; Jaya Ballard (+5) | — | 8 of 10 cards |
| `removeCounterFrom` | Cost: remove a counter from a permanent you control (nonland ones only, or any). | permanent to take the counter from, then its kind | Resourceful Defense | O'aka, Traveling Merchant (counterKind) | 1 of 1 cards |
| `sacCreature` | `permanent`: any matching permanent, not only a creature; `mv`: X is its mana value instead (Bosh, Iron Golem). | creature or other permanent to sacrifice | Greater Good | Trading Post (costSac), Carrion Feeder (sacCreature), Ghoulcaller Gisa (sacCreature), Reclamation Specialist (sacCreature), Ayara, First of Locthwain (sacCreature), Osgir, the Reconstructor (sacCreature), Pia Nalaar (sacCreature), Bosh, Iron Golem (sacCreature), Audacious Reshapers (sacCreature), Quintorius, Loremaster (playLinkedFree), Lazotep Quarry (poolAny) | — |
| `sacrifice` | Sacrifice the source as a cost. | — | Bitter Reunion; Fires of Yavimaya; Sins of the Father | greatest-power sacrifice | 3 of 3 cards |

### Keywords (1)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `flash` | Keyword ability; automatic. | — | Observed Stasis | — | 1 of 1 cards |

## 4. Every enchantment or planeswalker (133)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Advanced Reconstruction | `burnOthers`, `level`, `levelTo`, `millExileRandom`, `notHandReduce`, `firstMain` (trigger), `gyLeave` (trigger) | — | Advanced Reconstruction (level) | Yes |
| Age of Ultron | `countersAll`, `destroy`, `plainSaga`, `pumpAll`, `saga`, `target`, `token` | — | — | Yes |
| Always Watching | `anthem` | — | — | Yes |
| Angelic Chorus | `gainToughness`, `creatureEtb` (trigger) | — | — | — |
| Angelic Destiny | `attach`, `grants`, `returnOnDeath` | — | — | Yes |
| Annie Joins Up | `annieDouble`, `damage`, `etb` (trigger), `target` | — | — | Yes |
| Archnemesis | `draw`, `enchantOpponent`, `enchantPlayer`, `gain`, `lose`, `attackEnchanted` (trigger), `may` (trigger), `oppAttacksYou` (trigger), `target` | — | Archnemesis (mayDo) | Yes |
| Authority of the Consuls | `gain`, `oppCreaturesEnterTapped`, `anyEtb` (trigger) | — | — | Yes |
| Awakening Zone | `may` (trigger), `upkeep` (trigger), `token` | — | — | Yes |
| Bad Moon | `anthem` | — | — | Yes |
| Balance of Terror | `destroy`, `flicker`, `plainSaga`, `saga`, `target` | — | — | — |
| Bastion of Remembrance | `gain`, `lose`, `anyDies` (trigger), `etb` (trigger), `token` | — | — | Yes |
| Binding the Old Gods | `destroy`, `plainSaga`, `pumpAll`, `ramp`, `saga`, `target` | — | Binding the Old Gods (f:saga) | Yes |
| Bitter Reunion | `pumpAll`, `rummage`, `sacrifice`, `etb` (trigger) | — | — | Yes |
| Black Market Connections | `draw`, `lose`, `pickOne`, `firstMain` (trigger), `token`, `treasure` | — | — | — |
| Blowfly Infestation | `minus`, `anyDies` (trigger), `target` | — | Blowfly Infestation (minus) | — |
| Boon Reflection | `lifeDouble` | — | — | — |
| Breaching Dragonstorm | `bounceSelf`, `discover`, `creatureEtb` (trigger), `etb` (trigger) | — | Breaching Dragonstorm (freeCast) | Yes |
| Bred for the Hunt | `draw`, `combatDamage` (trigger), `may` (trigger) | — | — | Yes |
| Champions from Beyond | `draw`, `pumpAll`, `scry`, `etb` (trigger), `youAttack` (trigger), `token`, `xCost` | — | Champions from Beyond (xCost) | Yes |
| Cleric Class | `counters`, `gainStat`, `level`, `levelTo`, `lifeBonus`, `reanimate`, `levelUp` (trigger), `youGainLife` (trigger), `target` | — | Cleric Class (levelUp), Cleric Class (level) | Yes |
| Colossal Majesty | `draw`, `upkeep` (trigger) | — | — | Yes |
| Concerted Effort | `concerted`, `upkeep` (trigger) | — | — | — |
| Conquest Mission | `conquest`, `permanentEtb` (trigger) | — | — | Yes |
| Cosmic Crucible | `copySpell`, `poolAny`, `cast` (trigger), `firstMain` (trigger), `may` (trigger) | — | Cosmic Crucible (poolMix), Cosmic Crucible (mayDo) | — |
| Count on Luck | `impulse`, `upkeep` (trigger) | — | — | Yes |
| Court of Grace | `monarch`, `etb` (trigger), `upkeep` (trigger), `token` | — | — | — |
| Crucible of Fire | `anthem` | — | — | — |
| Daretti, Scrap Savant | `emblem`, `loyalty`, `reanimate`, `rummageAny`, `sacOneThen`, `target` | — | Daretti, Scrap Savant (celes), Daretti, Scrap Savant (sacOne) | Yes |
| Darksteel Mutation | `attach`, `grants` | — | — | Yes |
| Dazzling Theater // Prop Room | `creaturesConvoke`, `omen`, `room` | — | Dazzling Theater // Prop Room (convoke), Dazzling Theater // Prop Room (omen), Dazzling Theater // Prop Room (room) | Yes |
| Determined Iteration | `populate`, `combatStart` (trigger) | — | Determined Iteration (populate) | Yes |
| Divine Visitation | `divineVisitation` | — | — | — |
| Dragon Tempest | `damage`, `subjectBoost`, `creatureEtb` (trigger), `target` | — | — | Yes |
| Dreadhorde Invasion | `amass`, `lose`, `subjectKeywords`, `creatureAttacks` (trigger), `upkeep` (trigger) | — | Dreadhorde Invasion (amassPick) | Yes |
| Duelist's Heritage | `pump`, `anyAttack` (trigger), `mayTarget` (trigger), `target` | — | — | Yes |
| Eldrazi Conscription | `attach`, `grants` | — | — | Yes |
| Elemental Bond | `draw`, `creatureEtb` (trigger) | — | — | Yes |
| Elspeth, Sun's Champion | `destroyAll`, `emblem`, `loyalty`, `token` | — | — | Yes |
| Encroaching Dragonstorm | `bounceSelf`, `ramp`, `creatureEtb` (trigger), `etb` (trigger) | — | — | Yes |
| Endless Foot Assault | `ninjaEach`, `paidTimes`, `squad`, `etb` (trigger), `youAttack` (trigger), `xCost` | — | Endless Foot Assault (paidTimes) | — |
| Endless Ranks of the Dead | `upkeep` (trigger), `token` | — | — | — |
| Everlasting Torment | `allWither`, `noGain`, `noPrevent` | — | — | Yes |
| Exploration | `extraLand` | — | — | Yes |
| Eye of Nidhogg | `attach`, `grants`, `leavesToGy` (trigger), `toHandSelf` | — | — | Yes |
| Fall from Favor | `attach`, `grants`, `monarch`, `etb` (trigger), `tapAttached` | — | — | Yes |
| Fevered Visions | `draw`, `feveredBurn`, `endStep` (trigger) | — | — | — |
| Fight Rigging | `counters`, `hideaway`, `playHiddenIfPower`, `combatStart` (trigger), `etb` (trigger), `target` | — | Fight Rigging (hideaway), Fight Rigging (play) | — |
| Fires of Yavimaya | `anthems`, `pump`, `sacrifice`, `target` | — | — | Yes |
| Flourishing Defenses | `may` (trigger), `minusPut` (trigger), `token` | — | Flourishing Defenses (mayDo) | Yes |
| Folk Hero | `draw`, `cast` (trigger) | — | — | — |
| Frontier Siege | `addPool`, `chooseMode`, `fightTarget`, `creatureEtb` (trigger), `mainStart` (trigger), `mayTarget` (trigger), `target` | — | Frontier Siege (chosen), Frontier Siege (mayTarget) | Yes |
| Furious Rise | `furiousRise`, `endStep` (trigger) | — | — | — |
| Garruk, Primal Hunter | `draw`, `loyalty`, `token` | — | Garruk, Primal Hunter (draw) | Yes |
| Garruk's Uprising | `anthems`, `draw`, `creatureEtb` (trigger), `etb` (trigger) | — | — | Yes |
| Gift of Immortality | `attach`, `giftReturn`, `equippedDies` (trigger) | — | — | Yes |
| Glorious Purpose | `plan`, `connives` (trigger) | — | Glorious Purpose (freeCast) | — |
| Glory to the Empire! | `pump`, `creatureAttacks` (trigger), `etb` (trigger), `token` | — | — | — |
| Grasp of Fate | `holdExile`, `holdsExile`, `etb` (trigger) | — | Grasp of Fate (exile) | Yes |
| Grave Venerations | `gain`, `lose`, `monarch`, `regrow`, `anyDies` (trigger), `endStep` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | Grave Venerations (regrow) | — |
| Greater Good | `discard`, `draw`, `sacCreature` | — | — | — |
| Growing Ranks | `populate`, `upkeep` (trigger) | — | Growing Ranks (populate) | Yes |
| Guardian Project | `guardianProject`, `permanentEtb` (trigger) | — | — | — |
| Hardened Scales | `extraCounter` | — | Hardened Scales | Yes |
| High Score | `extraCounter`, `highScore`, `endStep` (trigger) | — | — | — |
| Imprisoned in the Moon | `attach`, `grants` | — | Imprisoned in the Moon (f:grants) | Yes |
| Inexorable Tide | `proliferate`, `cast` (trigger) | — | — | Yes |
| Jace, Multiverse Architect | `draw`, `exile`, `handToBottom`, `jaceTax`, `loyalty`, `revealUntil`, `combatStart` (trigger), `target` | — | Jace, Multiverse Architect (handBottom), Jace, Multiverse Architect (jacePay), Jace, Multiverse Architect (jaceTax), Jace, Multiverse Architect (draw), Jace, Multiverse Architect (exile) | Yes |
| Jaya Ballard | `addPool`, `emblem`, `loyalty`, `rummageAny` | — | Jaya Ballard (celes), Jaya Ballard (addPool), Jaya Ballard (emblem) | Yes |
| Kang Dynasty | `dynasty`, `plainSaga`, `pump`, `saga`, `target` | — | — | Yes |
| Kenrith's Transformation | `attach`, `draw`, `grants`, `etb` (trigger) | — | — | Yes |
| Kindred Discovery | `chooseType`, `draw`, `creatureAttacks` (trigger), `creatureEtb` (trigger) | — | — | — |
| Lasting Tarfire | `lose`, `endStep` (trigger) | — | — | Yes |
| Lattice Library | `entersCharge`, `fractal`, `cast` (trigger), `etb` (trigger), `xCost` | — | — | — |
| Level Up | `attach`, `countersHost`, `doublePlus`, `equippedAttacks` (trigger), `etb` (trigger) | — | Level Up (auraHost) | Yes |
| Liliana, Death Wielder | `destroy`, `loyalty`, `minusUpTo`, `returnAll`, `target` | — | Liliana, Death Wielder (minusUpTo), Liliana, Death Wielder (destroy) | — |
| Liliana's Mastery | `anthem`, `etb` (trigger), `token` | — | — | Yes |
| Love on the Battlefield | `loveBattle`, `youAttack` (trigger) | — | — | — |
| Mana Bloom | `bounceSelf`, `entersCharge`, `upkeep` (trigger), `xCost` | — | Mana Bloom (mana) | — |
| Marchesa's Decree | `lose`, `monarch`, `attackedYou` (trigger), `etb` (trigger) | — | — | — |
| Metallurgic Summonings | `cond` (ability), `exileSelf`, `regrowAll`, `cast` (trigger), `token` | — | Metallurgic Summonings (regrowAll) | Yes |
| Mind's Dilation | `dilation`, `cast` (trigger) | — | Mind's Dilation (freeCast) | — |
| Mirari's Wake | `anthem`, `landManaBonus` | — | Mirari's Wake (landManaBonus) | Yes |
| Monologue Tax | `cast` (trigger), `treasure` | — | — | Yes |
| Ninja Pizza | `food`, `foodMana`, `secondMain` (trigger) | — | — | Yes |
| Observed Stasis | `attach`, `grants`, `flash`, `stasis`, `etb` (trigger) | — | — | Yes |
| On the Shoulders of Giants | `anthem` | — | — | — |
| Open the Graves | `anyDies` (trigger), `token` | — | — | Yes |
| Outpost Siege | `chooseMode`, `damage`, `impulse`, `permLeaves` (trigger), `upkeep` (trigger), `target` | — | Outpost Siege (chosen) | Yes |
| Oversold Cemetery | `regrow`, `mayTarget` (trigger), `upkeep` (trigger), `target` | — | Oversold Cemetery (mayTarget) | Yes |
| Paradox Zone | `charge`, `entersCharge`, `fractal`, `endStep` (trigger) | — | — | Yes |
| Path of Discovery | `explore`, `creatureEtb` (trigger) | — | — | Yes |
| Phyrexian Arena | `draw`, `lose`, `upkeep` (trigger) | — | — | Yes |
| Plan for All Outcomes | `detour`, `empowerJace`, `cast` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | Plan for All Outcomes (empowerPick), Plan for All Outcomes (empowerJace), Plan for All Outcomes (scry) | Yes |
| Primal Empathy | `primalEmpathy`, `upkeep` (trigger) | — | Primal Empathy (empathy) | Yes |
| Primary Research | `draw`, `reanimate`, `endStep` (trigger), `etb` (trigger), `target` | — | Primary Research (reanimate) | — |
| Propaganda | `attackTax` | — | — | Yes |
| Puca's Covenant | `regrow`, `anyDies` (trigger), `may` (trigger), `target` | — | Puca's Covenant (mayDo), Puca's Covenant (regrow) | Yes |
| Quintorius, History Chaser | `loyalty`, `pumpAll`, `rummage`, `gyLeave` (trigger), `token` | — | Quintorius, History Chaser (rummage) | Yes |
| Reconnaissance Mission | `cycling`, `draw`, `fromHand`, `combatDamage` (trigger), `may` (trigger) | — | Reconnaissance Mission (mayDo) | Yes |
| Reflections of Littjara | `chooseType`, `copySpell`, `cast` (trigger) | — | — | Yes |
| Resourceful Defense | `countersX`, `moveAllCounters`, `removeCounterFrom`, `permLeaves` (trigger), `target` | — | Resourceful Defense (moveCount) | Yes |
| Rite of Ascension | `riteTokens`, `youAttack` (trigger) | — | Rite of Ascension (redirect) | — |
| Sarkhan, the Dragonspeaker | `animate`, `damage`, `emblem`, `loyalty`, `target` | — | — | Yes |
| Search the Premises | `investigate`, `attackedYou` (trigger) | — | — | Yes |
| Shared Animosity | `animosity`, `creatureAttacks` (trigger) | — | — | — |
| Shark Typhoon | `xCost` (ability), `cycling`, `draw`, `fromHand`, `cast` (trigger), `token` | — | Shark Typhoon (xCost) | Yes |
| Sins of the Father | `plainSaga`, `sacrifice`, `saga`, `sinsExile`, `target`, `token` | — | — | Yes |
| Skrelv's Hive | `anthems`, `lose`, `upkeep` (trigger), `token` | — | — | Yes |
| SOLDIER Military Program | `countersUpTo`, `pickOne`, `combatStart` (trigger), `token` | — | SOLDIER Military Program (counters) | — |
| Song of Freyalise | `countersAll`, `lendMana`, `plainSaga`, `pumpAll`, `saga` | — | — | Yes |
| Song of the Worldsoul | `populate`, `cast` (trigger) | — | Song of the Worldsoul (populate) | Yes |
| Sphere Grid | `anthems`, `subjectBoost`, `combatDamage` (trigger) | — | — | — |
| Summoner's Sending | `sending`, `endStep` (trigger), `mayTarget` (trigger), `target` | — | — | Yes |
| Sunbird's Invocation | `castTop`, `cast` (trigger) | — | Sunbird's Invocation (invocation) | Yes |
| Swarm Intelligence | `copySpell`, `cast` (trigger), `may` (trigger) | — | Swarm Intelligence (mayDo) | — |
| Tempered Steel | `anthem` | — | — | Yes |
| Temur Ascendancy | `anthems`, `draw`, `creatureEtb` (trigger), `may` (trigger) | — | Temur Ascendancy (mayDo) | Yes |
| The Best of Both Worlds | `assimilate`, `plainSaga`, `pumpAll`, `releaseLinked`, `saga`, `target` | — | — | Yes |
| The Elder Dragon War | `rummageAny`, `saga`, `sweep`, `token` | — | The Elder Dragon War (readAhead) | Yes |
| Thickest in the Thicket | `doubleCounters`, `draw`, `endStep` (trigger), `etb` (trigger), `target` | — | — | Yes |
| Thopter Spy Network | `draw`, `combatDamage` (trigger), `upkeep` (trigger), `token` | — | — | Yes |
| Tocasia's Welcome | `draw`, `creatureEtb` (trigger) | — | — | — |
| Together Forever | `markReturn`, `supportUpTo`, `etb` (trigger), `target` | — | Together Forever (counters) | Yes |
| Ugin, the Ineffable | `destroy`, `loyalty`, `reduce`, `target`, `uginExile` | — | Ugin, the Ineffable (uginExile), Ugin, the Ineffable (destroy) | Yes |
| Unbound Flourishing | `copyAbility`, `copySpell`, `doubleX`, `cast` (trigger), `youActivateX` (trigger) | — | — | Yes |
| Unification | `draw`, `plainSaga`, `putSpacecraft`, `saga`, `target`, `tuckDraw` | — | Unification (spacecraft) | — |
| Unnatural Growth | `doubleAll`, `combatStart` (trigger) | — | — | — |
| Vraska, Betrayal's Sting | `becomeTreasure`, `compleated`, `draw`, `lose`, `loyalty`, `poisonTo`, `proliferate`, `target` | — | Vraska, Betrayal's Sting (proliferate), Vraska, Betrayal's Sting (becomeTreasure) | — |
| Warleader's Call | `anthem`, `lose`, `creatureEtb` (trigger) | — | — | Yes |
| Warstorm Surge | `damage`, `creatureEtb` (trigger), `target` | — | — | Yes |
| Whirlwind of Thought | `draw`, `cast` (trigger) | — | — | Yes |
| Windcrag Siege | `attackDouble`, `chooseMode`, `upkeep` (trigger), `token` | — | Windcrag Siege (chosen) | Yes |
