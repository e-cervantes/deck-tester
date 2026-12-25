# Creatures: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 286 creatures of the fully supported precons, who makes its choice, and which human-like browser test reaches it. Legendary creatures are in [legendary.md](legendary.md). Artifact creatures are here and in [artifacts.md](artifacts.md). How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 286 |
| Unique mechanics | 272 |
| … that are on one card only | 138 |
| Cards where the app still picks for you | **0** |
| Mechanics with a player choice | 75 |
| … with a seeded phone test | 75 |
| … without one | **0** (0 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 88 |
| Cards reached by the soaks | 62 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts`, or a case of `tests/e2e/choices.e2e.ts`, that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.81.0, 40 turns, seeds 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 35, 40, 56, 60, 80, 100, 101, 120, 131, 132, 133, 134, 135, 141, 142, 143, 144, 145, 202, 204, 223, 242, 251, 252, 253, 254, 255, 303, 404, 505 against Normal bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

None.

Other differences from the printed card found on the way (rules, not choices):

- **Angel of Indemnity**: Aura cards in your graveyard are not offered: nothing asks what a returned Aura enchants.
- **Serra Paragon**: Aura cards in your graveyard are not offered: nothing asks what a returned Aura enchants.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

None.

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Unique abilities, each on one card in this list (138)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `adapt` | adapt 3. Adapt n: n +1/+1 counters if the source has none. | — | Incubation Druid | — | 1 of 1 cards |
| `artifactCreatureMana` | Artifact creatures you control have "{T}: Add {C}" for artifact spells and abilities (Ambulatory Reactor). | — | Ambulatory Reactor | — | — |
| `assessorAssimilate` | you may assimilate a creature card exiled with this. You may assimilate a creature card exiled with the source. | up-to choice (assimilate) | Assimilation Assessor | Assimilation Assessor (assimilate) | — |
| `assessorExile` | exile target opponent's graveyard. Exile the target opponent's graveyard (linked to the source). | target | Assimilation Assessor | Assimilation Assessor (assimilate) | — |
| `attackTax` | Creatures cannot attack the controller unless their controller pays this much generic mana for each. | — | Archangel of Tithes | — | — |
| `backup` | put a +1/+1 counter on it; another creature also gains this card's abilities until end of turn. Backup: +1/+1 counters on the target; another creature also gains these abilities until end of turn. | target | Guardian Scalelord | Guardian Scalelord (backup) | — |
| `becomeLeft` | this may become a copy of an artifact or creature card that left, until end of turn. Spirit of Resilience: become a copy of an artifact or creature card among the cards that left, until end of turn. | up-to choice | Spirit of Resilience | Spirit of Resilience (becomeLeft) | — |
| `blockShrink` | Artifact creatures you control: whenever a creature blocks one, the blocker gets -1/-1 until end of turn (Extraction Integrant). | — | Extraction Integrant | — | — |
| `blockTax` | While attacking, each creature that blocks costs this much generic mana. | — | Archangel of Tithes | — | — |
| `boastDiscount` | Boast abilities you activate cost {1} less for each permanent of yours with this subtype. | — | Dragonkin Berserker | — | — |
| `bottomSelf` | put it on the bottom of its owner's library. Put the source (just died) on the bottom of its owner's library. | — | Murderous Rider // Swift End | — | — |
| `bounce` | return to hand | target | Hammerhead Tyrant | — | — |
| `bounceGreatestMv` | each opponent returns a creature with the greatest mana value among theirs to its owner's hand. Each opponent returns a creature with the greatest mana value among theirs to its owner's hand. | up-to choice | Summon: Valefor | Summon: Valefor (bounceOwn) | — |
| `broodmoth` | return it to the battlefield with a flying counter. The dead subject returns to the battlefield with a flying counter (Luminous Broodmoth). | — | Luminous Broodmoth | — | — |
| `burnBest` | 3 damage to each of up to 2 opposing creatures. n damage to each of up to `count` opposing creatures, the engine's pick. | up-to choice | Summon: Kujata | Summon: Kujata (damage), Summon: Kujata (noBlock) | — |
| `burnOthers` | 2 damage to each other opponent. Damage to each opponent other than the player this trigger is about. | — | Parapet Thrasher | — | — |
| `cantLose` | You can't lose the game and your opponents can't win. | — | Herald of Eternal Dawn | — | — |
| `castFreeExile` | cast it free, then exile it. Cast the target instant card from your graveyard without paying its mana cost; exile it afterwards. | target; up-to choice | Torrential Gearhulk | Torrential Gearhulk (freeCast) | 1 of 1 cards |
| `castFromGy` | May be cast from the graveyard while you control a permanent matching this. | cast it from the graveyard or not | Gravecrawler | Gravecrawler (castFromGy) | — |
| `catchUpPlains` | you may search for a Plains and put it onto the battlefield tapped. Claim Jumper: a Plains onto the battlefield tapped, if an opponent controls more lands than you. | library search | Claim Jumper | Claim Jumper (mayDo), Claim Jumper (catchUpPlains) | — |
| `celebrant` | exert it: untap your other creatures and take an extra combat. Exert the source: untap your other creatures and add a combat phase after this one. | — | Combat Celebrant | — | — |
| `chargeBonus` | Optimization Annex: charge counters put on your artifacts get one more. | — | Optimization Annex | — | — |
| `cluesExalted` | Clues you control have exalted. | — | Merchant of Truth | — | 1 of 1 cards |
| `copyPerCommanderCast` | copy it for each time you cast your commander from the command zone. Hatut Zeraze: a token copy of the source for each time you cast your commander from the command zone. | — | Hatut Zeraze Strike Force | — | — |
| `copySelf` | create a token copy of this. Create a token copy of the source. | target | Giant Space Amoeba | — | — |
| `counter` | counter spell | target | Hypnotic Sprite // Mesmeric Glare | — | — |
| `countersSubject` | put 1 +1/+1 counter on that creature. Put +1/+1 counters on the trigger's subject. | — | Supplementation Node | — | 1 of 1 cards |
| `courser` | you may put your commander onto the battlefield from the command zone with haste; it returns at the next end step. You may put a commander you own from the command zone onto the battlefield with haste; it returns at the next end step (Hellkite Courser). | up-to choice (courser) | Hellkite Courser | Hellkite Courser (courser) | — |
| `damageByHand` | damage to each opponent equal to the cards in their hand. Damage to each opponent equal to the number of cards in their hand (Stormbreath Dragon). | — | Stormbreath Dragon | — | — |
| `damageUpToX` | that much damage to up to one creature that player controls. Up to one creature the damaged player controls takes X damage, X from the trigger (Mordant Dragon). | up-to choice (damage) | Mordant Dragon | Mordant Dragon (damage) | — |
| `destroyAllTypes` | destroy all artifacts. Destroy every permanent of these types. | — | Bane of Progress | — | — |
| `destroyMvDamaged` | destroy permanents with mana value X. Destroy each nonland permanent with mana value X controlled by a player this source dealt combat damage to this turn. | — | Steel Hellkite | — | — |
| `destroyOppArtifact` | destroy an artifact that opponent controls. Destroy the best artifact the damaged opponent controls. | up-to choice | Parapet Thrasher | Parapet Thrasher (destroyOne) | — |
| `dethrone` | +1/+1 counter when attacking the player with the most life. | — | Scourge of the Throne | — | — |
| `dieBurn` | pay any amount of {R}: that much damage. Pay as much {R} as you can: that much damage to the target. | target; up-to choice (payX) | Leyline Tyrant | Leyline Tyrant (payX) | — |
| `digArtifact` | look at the top 6, take an artifact. Look at the top n cards, put one artifact into your hand and the rest on the bottom in random order. | up-to choice | Ingenious Smith | Ingenious Smith (take), Director Nick Fury (take), Adaptive Omnitool (take) | — |
| `discard` | discard 1 | discard choice | Liliana's Reaver | Faithful Mending (discard), Pull from Tomorrow (discard), Currency Converter (discard), Liliana's Reaver (discard), Mask of Memory (discard) | — |
| `divide` | 2 damage divided as you choose among up to 2 targets. n damage divided as its controller chooses among up to `max` targets (`walkers`: planeswalkers too; `players`: players too), opponents' only unless `any`. | up-to choice | Skarrgan Hellkite | Dragonlord Atarka (divide), Dragonlord Atarka (legend) | — |
| `drain` | drain 1 | — | Gray Merchant of Asphodel | — | — |
| `duplicate` | exile target creature and copy its stats. Exile the target creature; this becomes a copy of its power, toughness and creature types. | target | Duplicant | — | 1 of 1 cards |
| `dynamicPower` | Power equal to a count (toughness is printed). | — | Bronze Guardian | — | — |
| `echo` | Echo: at your next upkeep after it came under your control, pay this or sacrifice it. | — | Karmic Guide | Karmic Guide (echo) | — |
| `encore` | a hasty token copy of this for each opponent, attacking that opponent if able; sacrifice them at the next end step. Encore: a token copy of the source for each opponent, which attacks that opponent this turn if able. | — | Angel of Indemnity | Angel of Indemnity (encore) | — |
| `enterBonus` | Matching creatures you control enter with additional +1/+1 counters (n each, or n per matching creature already there). | — | Metallic Mimic | — | — |
| `entersCharge` | Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). | — | Reconnaissance Partition | — | — |
| `entersCounters` | Enters with a +1/+1 counter for each thing counted. | — | Diregraf Colossus | — | — |
| `entersTapped` | Enters tapped. | — | Eternal Taskmaster | — | — |
| `equipDiscount` | Equip abilities that target this cost this much less. | — | Helitrooper | Helitrooper's free Equip | 1 of 1 cards |
| `equipFree` | Equip abilities of your Equipment cost {0} while you control this many artifacts (Puresteel Paladin). | — | Puresteel Paladin | — | 1 of 1 cards |
| `exertSelf` | exert it (it won't untap next untap step). The source is exerted: it won't untap during its controller's next untap step. | target | Glorybringer | — | — |
| `exileCard` | exile target card from a graveyard. Exile the target card from a graveyard. | target | Cemetery Reaper | — | — |
| `exileDiscarded` | you may exile the discarded card. The discarded card (the subject) may be exiled: playable until the end of your next turn ('next'), this turn ('turn'), or kept with the source ('stash'). | — | Containment Construct | Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo) | 1 of 1 cards |
| `exileExtra` | also exile up to 1 more artifacts or enchantments. Exile up to n more artifacts and enchantments of your choice besides the target. | target; up-to choice (exile) | Angel of the Ruins | Angel of the Ruins, Angel of the Ruins (exile) | — |
| `exileHeld` | exile it until this leaves the battlefield. Exile the target until the source leaves the battlefield (Summon: Ixion). | target | Summon: Ixion | — | — |
| `exileLinked` | exile it. Skyclave Apparition: exile the target for good, remembered by the source; the tokens when the source leaves. | target | Skyclave Apparition | Quintorius, Loremaster (exileLinked), Skyclave Apparition (exileLinked) | 1 of 1 cards |
| `exileOneDiscarded` | you may exile one of the discarded cards and cast it this turn. Conspiracy Theorist: exile one of the discarded cards and cast it this turn. | up-to choice | Conspiracy Theorist | Conspiracy Theorist (exilePlay) | — |
| `exileSelfFromGy` | exile this card from your graveyard. Exile the source from the graveyard (Undead Butler's "you may exile it"). | target | Undead Butler | — | 1 of 1 cards |
| `fightBonus` | Whenever a creature you control fights, it gets two +1/+1 counters at the next end step (Foe-Razer Regent). | — | Foe-Razer Regent | — | — |
| `fightTarget` | it fights target creature you don't control. The source (or the subject) fights the target. | target | Foe-Razer Regent | — | — |
| `flashFor` | You may cast spells that match as though they had flash. | — | Shimmer Myr | — | — |
| `flashForAny` | More spells you may cast as though they had flash (any filter matching; Whirlwing Stormbrood). | — | Whirlwing Stormbrood // Dynamic Soar | — | — |
| `furiousRise` | you may exile the top card; play it until this exiles another. Exile the top card; it is playable until this source exiles another card. | play the card or not | Superior Foes of Spider-Man | Superior Foes of Spider-Man (mayDo) | — |
| `gainDamage` | gain that much life. Gain life equal to the damage that triggered this. | — | Metropolis Reformer | — | 1 of 1 cards |
| `gearhulk` | opponent lets you draw 3, or you mill 3 and deal their mana value. Combustible Gearhulk: the target opponent lets you draw three, or you mill three and it deals their total mana value to them. | target; up-to choice | Combustible Gearhulk | Combustible Gearhulk (gearhulk) | 1 of 1 cards |
| `gift` | Gift a card: you may promise it when casting. | gift or not, then the opponent who gets it | Scrapshooter | Consumed by Greed gift, Scrapshooter (giftTo), Gift of Perfection (gift) | — |
| `goad` | goad it (it attacks each combat, someone other than you if able, until your next turn). Goad the target until your next turn. | target | Vengeful Ancestor | — | — |
| `goadUpTo` | goad up to X target creatures. Goad up to N target creatures (chosen from creatures you don't control). | up-to choice (goad) | Galvanizing Tenor | Galvanizing Tenor (goad) | — |
| `grabEquipment` | attach your unattached Equipment to it. Attach your best Equipment (unattached ones first) to the source; `all`: every unattached Equipment. | up-to choice | Armory Automaton | Armory Automaton (grab) | 1 of 1 cards |
| `greenwarden` | Ancient Greenwarden: landfall triggers of your permanents trigger an additional time. | — | Ancient Greenwarden | — | — |
| `gyHaste` | While in your graveyard and you control a Mountain, your creatures have haste (Anger). | — | Anger | — | 1 of 1 cards |
| `holdsExile` | Exiles permanents until it leaves the battlefield (Grasp of Fate). | — | Summon: Ixion | — | — |
| `illusionsForExiled` | the exiled card's owner creates an X/X Illusion, where X is its mana value | — | Skyclave Apparition | — | 1 of 1 cards |
| `improvise` | Artifacts you control can help pay this spell's generic cost (Improvise). | up-to choice (cards: improvise): the artifacts to tap | Kappa Cannoneer | Ultimate Magic: Holy (improvise), Red XIII, Proud Warrior (improvise), Professor Hojo (improvise) | — |
| `jail` | exile until an opponent becomes the monarch. Palace Jailer: exile the target until an opponent becomes the monarch. | target | Palace Jailer | — | 1 of 1 cards |
| `keepRedMana` | Leyline Tyrant: you don't lose unspent red mana as steps and phases end. | — | Leyline Tyrant | — | — |
| `keepTwo` | that player keeps two creatures and sacrifices the rest. Archfiend of Depravity: that player keeps up to two creatures and sacrifices the rest. | up-to choice (keep) | Archfiend of Depravity | Archfiend of Depravity (keep) | — |
| `kicker` | Kicker cost: an optional extra cost when casting. | kicked or not | Blood-Sport Champion | Blood-Sport Champion (kicker), Verix Bladewing (kicker), Rite of Replication (kicker), Josu Vess, Lich Knight (kicker) | — |
| `kujataFire` | discard a card, draw two; each opponent takes damage equal to the discarded card's mana value. Discard a card, draw two; damage equal to the discarded card's mana value to each opponent. | discard choice | Summon: Kujata | Summon: Kujata (damage), Summon: Kujata (noBlock) | — |
| `landDig` | reveal until a land, put it onto the battlefield tapped. Reveal until a land: it enters tapped, the rest go to the bottom. | — | Clifftop Lookout | — | — |
| `landfallDamage` | 1 damage to any target (2 if that land is a Mountain). n damage to any target, plus `bonus` if the subject land is a Mountain (Akoum Hellkite). | target | Akoum Hellkite | — | — |
| `landsFromGy` | Its controller may play lands from their graveyard (Conduit of Worlds). | play it from the graveyard or not | Ancient Greenwarden | Ancient Greenwarden (landsFromGy), Conduit of Worlds (landsFromGy) | — |
| `landsFromTop` | You may play lands from the top of your library (Augur of Autumn). | play the top land or not | Augur of Autumn | Augur of Autumn (landsFromTop) | — |
| `lieutenant` | Gets this while you control your commander. | — | Tyrant's Familiar | — | — |
| `lifeBonus` | Each time you would gain life, you gain this much more. | — | Angel of Vitality | — | — |
| `loam` | target player shuffles any number of cards from their graveyard into their library. The target player shuffles any number of cards from their graveyard into their library, chosen. | target; up-to choice (shuffleIn) | Loaming Shaman | Loaming Shaman (shuffleIn) | — |
| `magusRandom` | at random: three +1/+1 counters on a creature; or a shield counter and 3 life; or this fights up to one creature. Summon: Magus Sisters: one of three modes at random (three counters, shield and 3 life, or fight). | up-to choice (fight) | Summon: Magus Sisters | Summon: Magus Sisters (counters), Summon: Magus Sisters (fight), Summon: Magus Sisters (shield) | 1 of 1 cards |
| `mogCopyOn` | noncreature spells this turn copy a token you control. Good King Mog XII, II and III: noncreature spells you cast this turn copy a non-Saga token you control. | — | Summon: Good King Mog XII | — | — |
| `monstrousKeywords` | Has these keywords while monstrous (Fleecemane Lion). | — | Fleecemane Lion | — | 1 of 1 cards |
| `moveCountersOut` | move +1/+1 counters from this onto other creatures. Move +1/+1 counters from the source onto other creatures, one each, chosen by its controller (Forgotten Ancient). | up-to choice (move) | Forgotten Ancient | Forgotten Ancient (move) | 1 of 1 cards |
| `myriad` | you may make a token copy attacking each other opponent. For each opponent other than the defender, a token copy attacks that player; exiled at end of combat. | up-to choice | Goldlust Triad | Goldlust Triad (myriad) | — |
| `noBlockBest` | up to 3 opposing creatures can't block this turn. Up to `count` opposing creatures can't block this turn, the engine's pick. | up-to choice | Summon: Kujata | Summon: Kujata (damage), Summon: Kujata (noBlock) | — |
| `noCastBefore` | Cannot be cast during your first n-1 turns. | — | Serra Avenger | — | — |
| `onDragonTargeted` | A Dragon you control that an opponent's spell or ability targets: that player takes this much damage. | — | Thunderbreak Regent | — | — |
| `oozeEat` | exile a card from a graveyard (creature: +1/+1 counter and 1 life). Exile the target graveyard card; a creature card gives this a counter and you 1 life. | target | Scavenging Ooze | — | — |
| `oppDraw` | each opponent draws 1. Each other player draws n cards. | — | Scrawling Crawler | — | — |
| `payXDamage` | you may pay {X}{R}: X damage to any target. You may pay {X}{R}: X damage to the target (Flameblast Dragon). | target; up-to choice (payX) | Flameblast Dragon | Flameblast Dragon's X | — |
| `phaseOutAll` | your nonland permanents phase out. Your nonland permanents phase out until your next turn. | up-to choice | Guardian of Faith | Clever Concealment (phaseOut), Guardian of Faith (phaseOut) | 1 of 1 cards |
| `planetKiller` | a +1/+1 counter here for each land that player controls. A +1/+1 counter on the source for each land the damaged player controls. | — | Planet Killer | — | — |
| `playerHexproof` | You have hexproof. | — | Metropolis Reformer | — | 1 of 1 cards |
| `pray` | `lands`: or play a land from there; `paragon`: what it brings back is exiled when it dies, for 2 life (Serra Paragon). | cast one from the graveyard or not | Serra Paragon | Edgar, Master Machinist (pray), Serra Paragon (pray) | 1 of 1 cards |
| `preventCombat` | All combat damage that would be dealt to this is prevented. | — | Seraph of the Sword | — | — |
| `punish` | 5 damage to target opponent unless they sacrifice a creature of their choice. The target opponent takes n damage unless they sacrifice a creature of their choice. | target; up-to choice (punish) | Demanding Dragon | Demanding Dragon (punish) | — |
| `putArtifact` | put an artifact from hand onto the battlefield. You may put an artifact card from your hand onto the battlefield (the player chooses). | up-to choice (toBattlefield) | Master Transmuter | Master Transmuter (costReturn), Master Transmuter (toBattlefield) | — |
| `putDragonAttacking` | put a Dragon from your hand onto the battlefield tapped and attacking. Put the best Dragon creature card from your hand onto the battlefield tapped and attacking. | up-to choice | Minion of the Mighty | Minion of the Mighty (dragonAttack) | — |
| `putFromHand` | you may put a permanent card with mana value up to that damage from your hand onto the battlefield. You may put a permanent card with mana value up to the trigger's X from your hand onto the battlefield (Broodcaller Scourge). | up-to choice (toBattlefield) | Broodcaller Scourge | Broodcaller Scourge (toBattlefield) | — |
| `reduceByArtifactMv` | Costs {X} less, X = the total mana value of noncreature artifacts you control (Metalwork Colossus). | — | Metalwork Colossus | — | 1 of 1 cards |
| `regrowPerm` | return a permanent card to hand (to the battlefield for a Plains). Return the target nonland permanent card to hand, or to the battlefield when the land that triggered this is a Plains. | target; up-to choice | Emeria Shepherd | N'Yami-Class Mother Ship (toField), Emeria Shepherd (toField) | — |
| `relic` | exile it and create a token copy of it. Restore Relic: exile the target graveyard card and create a token that's a copy of it. | target | Lorehold Archivist // Restore Relic | Lorehold Archivist // Restore Relic (prepare) | — |
| `revealUntil` | reveal cards until an artifact and put it onto the battlefield; 1 damage to you for each card revealed. Reveal cards until one matches: it enters, the rest go to the bottom; `hurt`: that many damage to you (Audacious Reshapers). | — | Audacious Reshapers | Audacious Reshapers (sacCreature) | — |
| `satyr` | reveal the top four: a land into your hand, the rest into your graveyard. Satyr Wayfinder: reveal the top four, a land into your hand, the rest into your graveyard. | up-to choice | Satyr Wayfinder | Satyr Wayfinder (satyr) | — |
| `scholarPlains` | search for a Plains: onto the battlefield tapped if an opponent has more lands, else to your hand. Search for a Plains card: onto the battlefield tapped if an opponent controls more lands, else into your hand (Scholar of New Horizons). | up-to choice; library search | Scholar of New Horizons | Scholar of New Horizons (scholar) | 1 of 1 cards |
| `scute` | create a 1/1 Insect, or a copy of this with six or more lands. Scute Swarm: a 1/1 Insect, or a copy of the source with six or more lands. | — | Scute Swarm | — | — |
| `selfKeyword` | it gains unblockable until end of turn. The source gains a keyword until end of turn. | — | Skarrgan Hellkite | — | — |
| `singleBlockBig` | Your creatures with power 4 or greater can't be blocked by more than one creature. | — | Challenger Troll | — | — |
| `smelt` | destroy target artifact; this gets +X/+0, X is its mana value. Destroy the target artifact; the source gets +X/+0, X = its mana value (Hoard-Smelter Dragon). | target | Hoard-Smelter Dragon | — | — |
| `squad` | a token copy of this for each time squad was paid. Squad: a token copy of the source for each time its squad cost was paid (X). | — | Imperial Hullbreachers | — | — |
| `stealArtifacts` | gain control of all artifacts that player controls. Gain control of all artifacts the target player controls. | — | Hellkite Tyrant | — | — |
| `stealMuted` | gain control of it while this stays; it loses all abilities and can't attack or block. Gain control of the target while the source stays; it loses all abilities and can't attack or block (Opportunistic Dragon). | target | Opportunistic Dragon | — | — |
| `stun` | put a stun counter on this. Put a stun counter on this. | — | Pugnacious Hammerskull | — | — |
| `stunTarget` | put a stun counter on it. A stun counter on the target (Lulu). | target | Summon: Valefor | — | — |
| `surveil` | surveil 1. Look at the top n cards; each one stays or goes to the graveyard. | scry / surveil | Vanguard Seraph | Coin of Fate (surveil), H.E.R.B.I.E., Lovable Robot (surveil), Vanguard Seraph (surveil), Fandaniel, Telophoroi Ascian (surveil), B'Elanna Torres, Scrapper (surveil) | — |
| `tapMyr` | tap any number of Myr for +X/+0 and X damage. Tap any number of your untapped Myr (the player chooses): this gets +X/+0 and deals X damage to the player or planeswalker it attacks. | up-to choice | Myr Battlesphere | Myr Battlesphere | — |
| `taxUntapped` | The attack tax applies only while this is untapped. | — | Archangel of Tithes | — | — |
| `territorial` | choose an opponent at random it didn't attack last combat: it attacks them if able, or it taps. Territorial Hellkite: choose an opponent at random it didn't attack last combat; it must attack them, or it taps. | — | Territorial Hellkite | — | — |
| `titanDraw` | you may draw a card for each other creature sharing a type with it, then discard a card. Draw a card for each other creature you control sharing a creature type with this; if you do, discard a card. | discard choice | Titan of Littjara | Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo) | 1 of 1 cards |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Metalwork Colossus | Squee, Goblin Nabob (mayDo) | 1 of 1 cards |
| `topCastPowers` | `topCast` only while you control this many creatures with different powers. | — | Augur of Autumn | — | — |
| `undying` | Undying: when it dies without a +1/+1 counter, it returns with one. | — | Flayer of the Hatebound | — | 1 of 1 cards |
| `unearth` | return it from your graveyard with haste; exile it at the next end step. Unearth: return this from your graveyard with haste; exile it at the next end step or if it would leave. | — | Priest of Fell Rites | — | — |
| `untapsOwnCreatures` | Creatures you control untap during each other player's untap step (Drumbellower). | — | Drumbellower | — | 1 of 1 cards |
| `valigarmandaCast` | add {R} per lore counter; cast the exiled cards with any mana. Esper Valigarmanda II-IV: add {R} per lore counter; the cards it exiled can be cast this turn with any mana. | — | Summon: Esper Valigarmanda | — | — |
| `valigarmandaExile` | exile an instant or sorcery card from each graveyard. Esper Valigarmanda I: exile an instant or sorcery card from each graveyard (kept with the Saga). | up-to choice | Summon: Esper Valigarmanda | Summon: Esper Valigarmanda (valigarmanda) | — |
| `vibranium` | create a tapped Vibranium token. Create tapped Vibranium tokens (indestructible artifacts: {T}: add {C}, not for nonartifact spells). | — | Dora Milaje Elite | — | 1 of 1 cards |
| `wardOthers` | Other artifacts you control have ward {n}. | — | Bronze Guardian | — | — |
| `wheelMay` | each player may discard their hand and draw 7. Each player may discard their hand and draw `n`; `damage` to each opponent who did. | up-to choice | Ruin Grinder | Ruin Grinder | 1 of 1 cards |
| `winGame` | with 20 or more artifacts, you win the game. You win the game (if you control this many artifacts). | — | Hellkite Tyrant | — | — |
| `yojimboTax` | until your next turn, creatures can't attack you unless their controller pays {2} each. Until your next turn, creatures can't attack you unless their controller pays {2} each (Summon: Yojimbo). | — | Summon: Yojimbo | — | — |
| `yojimboTreasure` | a Treasure for each opponent who controls a creature with power 4 or greater. A Treasure for each opponent who controls a creature with power 4 or greater. | — | Summon: Yojimbo | — | — |

### Casting, costs and card rules (23)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anthem` | Your creatures that match get a bonus while this is on the battlefield. | — | Angelic Field Marshal; Balefire Liege; Bastion Protector; Cemetery Reaper; Chief of the Foundry (+9) | — | — |
| `anthems` | Extra static effects beyond `anthem` (a card with two lord lines). | — | Angel of Vitality; Angelic Field Marshal; Balefire Liege; Death Baron; Duskshell Crawler (+4) | — | 2 of 9 cards |
| `cantBlock` | Cannot block. | — | Carrion Feeder; Gravecrawler; Razorlash Transmogrant | — | 1 of 3 cards |
| `chooseType` | As it enters, the controller chooses a creature type or a colour. | colour or creature type on the cast screen | Metallic Mimic; Titan of Littjara | Temple of the Dragon Queen (chosen), Metallic Mimic (chooseType), Herald's Horn (chooseType), Progenitor's Icon (chooseType), Patchwork Banner (chooseType) | 1 of 2 cards |
| `chosenIsType` | The chosen creature type (`chooseType`) is one of its types too (Metallic Mimic). | — | Metallic Mimic; Titan of Littjara | — | 1 of 2 cards |
| `copyOf` | Limits and changes for entering as a copy (Deceptive Frostkite: your creatures with power 4+, a Dragon with flying too). | — | Colossal Clone Master; Deceptive Frostkite; Spark Double | — | — |
| `dynamicPT` | Power and toughness equal to a count (characteristic-defining ability). | — | Broodstar; Darksteel Juggernaut; Dungrove Elder; Master of Etherium; Psychosis Crawler (+2) | — | — |
| `enterAsCopy` | It may enter as a copy of any creature on the battlefield (Altered Ego). | up-to choice (copy): what to copy, or nothing | Altered Ego; Colossal Clone Master; Deceptive Frostkite; Spark Double | Altered Ego (copy), Chameleon, Master of Disguise (copy), Colossal Clone Master (copy), Deceptive Frostkite (copy), Spark Double (copy), Sculpting Steel (copy) | 1 of 4 cards |
| `entersWith` | Enters with this many counters. | — | Rampant Rejuvenator; Scholar of New Horizons | named counters | 2 of 2 cards |
| `minBlockerPower` | Can't be blocked by creatures with less power than this. | — | Cold-Blooded Crew; Steel Leaf Champion | — | — |
| `omen` | The omen half of the card, cast from hand as a sorcery and then shuffled into its owner's library. | creature or its other half on the cast screen | Hypnotic Sprite // Mesmeric Glare; Murderous Rider // Swift End; Stormshriek Feral // Flush Out; Whirlwing Stormbrood // Dynamic Soar | Stormshriek Feral // Flush Out (omen), Murderous Rider // Swift End (omen), Hildibrand Manderville // Gentleman's Rise (omen), Whirlwing Stormbrood // Dynamic Soar (omen), Hypnotic Sprite // Mesmeric Glare (omen) | — |
| `plainSaga` | A Saga without read ahead: it starts at chapter I. Creature Sagas keep lore apart from +1/+1 counters. | — | Summon: Esper Valigarmanda; Summon: Good King Mog XII; Summon: Ixion; Summon: Kujata; Summon: Magus Sisters (+2) | — | 1 of 7 cards |
| `protection` | Protection from these colours: can't be blocked, targeted or dealt combat damage by them. | — | Karmic Guide; Stormbreath Dragon | — | — |
| `reduce` | Cost reduction for spells you cast that match the filter (generic mana only). | — | Dragonlord's Servant; Dragonspeaker Shaman; Etherium Sculptor; Foundry Inspector; Gagh Slinger (+3) | — | 2 of 8 cards |
| `saga` | A Saga with read ahead: chapter abilities in order. | — | Summon: Esper Valigarmanda; Summon: Good King Mog XII; Summon: Ixion; Summon: Kujata; Summon: Magus Sisters (+2) | — | 1 of 7 cards |
| `selfReduce` | This spell costs {n} less for each thing counted. | — | Broodstar; Memory Guardian; Panther Robot; Spire Golem; Thought Monitor | — | — |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Akoum Hellkite; Angel of Finality; Angel of Indemnity; Angel of the Ruins; Assimilation Assessor (+56) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip | 13 of 61 cards |
| `topCast` | You may cast creature spells matching this from the top of your library; they gain haste (Thundermane Dragon). | cast it from the library or not | Augur of Autumn; Thundermane Dragon | Augur of Autumn (topCast), Thundermane Dragon (topCast), Summoning Materia (topCast) | — |
| `uncounterable` | Can't be countered. | — | Altered Ego; Carnage Tyrant | — | 1 of 2 cards |
| `ward` | Ward {n}: opposing spells and abilities that target this need n extra generic mana. | — | Bronze Guardian; Hulking Raptor; Kappa Cannoneer | — | — |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Altered Ego; Imperial Hullbreachers; Shivan Devastator; Walking Ballista | Everflowing Chalice (xCost), Pull from Tomorrow (xCost), Blitzball Stadium (xCost), Zenith Festival (xCost), Exsanguinate (xCost), Shivan Devastator (xCost), Champions from Beyond (xCost), Primal Might (xCost), Magmaquake (xCost), West Coast Expansion (xCost), Royal Talon Fighter Jet (xCost), Grand Crescendo (xCost), Astral Cornucopia (xCost), Walking Ballista (xCost), Martial Coup (xCost), Batroc the Leaper (xCost), Altered Ego (xCost), Imperial Hullbreachers (xCost), Nova Flame (xCost) | 1 of 4 cards |
| `xCounters` | Permanent enters with X +1/+1 counters. | — | Altered Ego; Shivan Devastator; Walking Ballista | — | 1 of 3 cards |
| `xTimes` | {X}{X}: X is paid this many times (Walking Ballista). | — | Imperial Hullbreachers; Walking Ballista | — | — |

### Effects (37)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addPool` | add {G}{G}. Add mana to your pool; `allTurn`: it stays until end of turn. | — | Hulking Raptor; Savage Ventmaw | — | 1 of 2 cards |
| `counters` | you may +1 counter | target | Carrion Feeder; Champion of the Perished; Chasm Skulker; Cold-Blooded Crew; Duskshell Crawler (+14) | Taurean Mauler (mayDo), Forgotten Ancient (mayDo) | 6 of 19 cards |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Loyal Guardian; Steel Overseer; Summon: Good King Mog XII | — | — |
| `countersSelf` | +1 counter on this. +1/+1 counters on the source, whatever the ability targets. | — | Ingenious Smith; Skarrgan Hellkite; Spirit of Resilience; Tribble Cluster | — | — |
| `damage` | deal 1 damage | target | Balefire Liege; Flayer of the Hatebound; Glorybringer; Scourge of Valkas; Tyrant's Familiar (+2) | Lightning Bolt in an upkeep, Balefire Liege (damage) | 1 of 7 cards |
| `destroy` | destroy | target | Hatut Zeraze Strike Force; Kami of Ancient Law; Meteor Golem; Murderous Rider // Swift End; Scrapshooter (+2) | White Orchid Phantom (destroy) | 2 of 7 cards |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | Sunblast Angel; Whiptongue Hydra | — | — |
| `draw` | Draw cards. | — | Archmage Emeritus; Baleful Strix; Beast Whisperer; Co-Option Adjutant; Cryptbreaker (+24) | Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Staff of the Storyteller (removeCharge) | 9 of 29 cards |
| `exile` | exile | target | Angel of the Ruins; Summon: Yojimbo | — | — |
| `exileGraveyard` | exile target player's graveyard | target | Angel of Finality; Remorseful Cleric | — | — |
| `extraCombat` | an additional combat phase follows. After this combat there is an additional combat phase. | — | Hellkite Charger; Scourge of the Throne | — | — |
| `gain` | gain 0 life | — | Balefire Liege; Bishop of Wings; Dazzling Angel; Elder Gargaroth; Inspiring Overseer (+3) | — | 1 of 8 cards |
| `gainToughness` | gain life equal to its toughness. Gain life equal to the toughness of the creature that triggered this. | — | Righteous Valkyrie; Verdant Sun's Avatar | — | — |
| `impulse` | exile the top 1 card; you may play them this turn. Exile the top n cards face up; you may play them until the end of this turn ('turn'), your next turn ('next'). `burn`: at the end step, n damage per card still exiled. | play the cards or not | Dream Pillager; Parapet Thrasher; Professional Face-Breaker | Worf, Defiant Commander (impulse), Atsushi, the Blazing Sky (impulse) | 2 of 3 cards |
| `investigate` | investigate 1 | — | Angelic Sleuth; Merchant of Truth; Tireless Tracker; Wojek Investigator | — | 2 of 4 cards |
| `lose` | lose 3 life | target | Cryptbreaker; Firespitter Whelp; Gagh Slinger; Graveborn Muse; Hive Mind Coprocessor (+6) | — | 4 of 11 cards |
| `mill` | mill 3 | — | Mire Triton; Stitcher's Supplier; Undead Butler | — | 1 of 3 cards |
| `monarch` | become the monarch | — | Palace Jailer; Skyline Despot | — | 1 of 2 cards |
| `monstrosity` | monstrosity 1. Monstrosity n: if the source isn't monstrous, n +1/+1 counters and it becomes monstrous; otherwise the rest of the ability does nothing. | — | Fleecemane Lion; Stormbreath Dragon | — | 1 of 2 cards |
| `pass` | do nothing. Do nothing (the "no" option of a choice). | — | Combat Celebrant; Hive Mind Coprocessor | — | — |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Combat Celebrant; Elder Gargaroth; Hive Mind Coprocessor; Parapet Thrasher; Skarrgan Hellkite | Parapet Thrasher's mode | — |
| `poolAny` | add 1 mana in any combination of colours. Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). | colour on the ability; up-to choice | Lotus Cobra; Qo'noS Quartermaster | Cosmic Crucible (poolMix), H.E.R.B.I.E., Lovable Robot (poolAny), The Beacon of Kahless (poolAny), Command Chair (poolAny) | — |
| `prepare` | this becomes prepared: you may cast a copy of its spell. The source becomes prepared: a copy of its prepare spell waits in exile, castable while it is prepared. | — | Lorehold Archivist // Restore Relic; Naktamun Lorespinner // Wheel of Fortune | Kirol, History Buff // Pack a Punch (prepare), Lorehold Archivist // Restore Relic (prepare), Naktamun Lorespinner // Wheel of Fortune (prepare) | — |
| `proliferate` | add a counter to each permanent you control that has one. Add a counter to each of your permanents that has one. | up-to choice | Grateful Apparition; Norn's Choirmaster | Tidus, Yuna's Guardian (proliferate), Grateful Apparition (proliferate) | — |
| `pump` | +1/+0 until end of turn | target | Ferocious Colonist; Furnace Whelp; Giant Space Amoeba; Helitrooper; Hellkite Igniter (+7) | — | 1 of 12 cards |
| `pumpAll` | your creatures gain haste until end of turn | up-to choice | Blood-Sport Champion; Chocobo Knights; Dora Milaje Elite; Gnarling Targ; Imperial Hullbreachers (+6) | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick) | 1 of 11 cards |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | target; library search | Angel of the Ruins; Burnished Hart; Cold-Blooded Crew; Pilgrim's Eye; Rampant Rejuvenator (+5) | Ash Barrens landcycling | 6 of 10 cards |
| `reanimate` | reanimate | target | Angel of Indemnity; Guardian Scalelord; Karmic Guide; Loyal Retainers; Priest of Fell Rites (+3) | Angel of Indemnity (reanimate), Karmic Guide (reanimate), Primary Research (reanimate), Teshar, Ancestor's Apostle (reanimate) | 1 of 8 cards |
| `regrow` | return that card to hand | target | Eternal Taskmaster; Lord of the Undead; Myr Retriever; Sanctum Gargoyle; Scrap Trawler (+1) | — | 2 of 6 cards |
| `returnSelf` | return this to the battlefield. Return the source from the graveyard to the battlefield with counters. | — | Razorlash Transmogrant; Vanguard of the Restless | Vanguard of the Restless (payTrigger) | — |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | discard choice | Conspiracy Theorist; Quicksmith Genius; Stormshriek Feral // Flush Out | Conspiracy Theorist (payTrigger), Transpose (rummage), Hazoret's Monument (rummage), Quicksmith Genius (rummage), Quintorius, History Chaser (rummage) | 1 of 3 cards |
| `supportUpTo` | a +1/+1 counter on each of up to 2 creatures. "Put a +1/+1 counter on each of up to N target creatures" / support N: the controller chooses (own: only creatures they control; other: not the source). | up-to choice | Generous Patron; Summon: Ixion | Beverly Crusher, Ship's Doctor (counters), Blitzball Stadium (counters), Generous Patron (counters), Martok, Hero of the Empire (counters), Summon: Ixion (counters), Together Forever (counters) | — |
| `sweep` | 13 damage to each creature. Damage to every matching creature (and optionally each opponent). | — | Harbinger of the Hunt; Thundermaw Hellkite | — | — |
| `token` | make 1 1/1 Shapeshifter | target | Bishop of Wings; Cemetery Reaper; Cha'DIch Investigator; Chasm Skulker; Cryptbreaker (+20) | — | 3 of 25 cards |
| `treasure` | make 1 Treasure | — | Goldlust Triad; Pitiless Plunderer; Professional Face-Breaker; Rapacious Dragon; Relic Retriever | — | 2 of 5 cards |
| `untapAttackers` | untap all attacking creatures. Untap all attacking creatures. | — | Hellkite Charger; Scourge of the Throne | — | — |
| `wheel` | each player discards their hand, then draws seven cards. Each player discards their hand, then draws seven cards. | — | Dragon Mage; Naktamun Lorespinner // Wheel of Fortune; Runehorn Hellkite | Naktamun Lorespinner // Wheel of Fortune (prepare) | 1 of 3 cards |

### Triggers (37)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anyDies` (trigger) | When it or another matching creature dies. | — | Bishop of Wings; Headless Rider; Luminous Broodmoth; Merchant of Truth; Midnight Reaper (+4) | — | 6 of 9 cards |
| `anyEtb` (trigger) | Any creature enters, whoever controls it. | — | Noxious Ghoul | — | — |
| `artifactDies` (trigger) | An artifact you control is put into a graveyard from the battlefield (the subject; the source itself counts; Scrap Trawler). | — | Scrap Trawler | Scrap Trawler (artifactDies) | — |
| `attacks` (trigger) | When it attacks. | — | Armory Automaton; Assimilation Assessor; Combat Celebrant; Conspiracy Theorist; Elder Gargaroth (+23) | Flameblast Dragon's X, Myr Battlesphere | 4 of 28 cards |
| `blocks` (trigger) | This creature blocks. | — | Elder Gargaroth | — | — |
| `cast` (trigger) | When a matching spell is cast. | — | Archmage Emeritus; Balefire Liege; Beast Whisperer; Digsite Engineer; Diregraf Colossus (+9) | — | 2 of 14 cards |
| `combatDamage` (trigger) | When it (or a matching creature) deals combat damage to a player. | — | Broodcaller Scourge; Co-Option Adjutant; Curious Altisaur; Dragon Mage; Dream Pillager (+12) | Parapet Thrasher's mode | 5 of 17 cards |
| `combatStart` (trigger) | The beginning of combat (yours, or every player's with who: 'any'). | — | Loyal Guardian; Territorial Hellkite; Tribble Cluster | — | — |
| `countersAdded` (trigger) | One or more +1/+1 counters are put on this permanent. | — | Exemplar of Light; Fathom Mage | — | 1 of 2 cards |
| `creatureAttacks` (trigger) | A creature you control (matching the filter) attacks. | — | Norn's Choirmaster; Utvara Hellkite | — | — |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Bishop of Wings; Champion of the Perished; Dazzling Angel; Fathom Mage; Garruk's Packleader (+6) | — | 1 of 11 cards |
| `dealtDamage` (trigger) | This permanent is dealt damage. | — | Metropolis Reformer; Ripjaw Raptor | — | 1 of 2 cards |
| `dies` (trigger) | When it dies. | — | Chasm Skulker; Leyline Tyrant; Murderous Rider // Swift End; Myr Retriever; Nesting Dragon (+8) | — | 5 of 13 cards |
| `endStep` (trigger) | At the beginning of your end step. | — | Archfiend of Depravity; Drumhunter; Relic Retriever | — | 1 of 3 cards |
| `etb` (trigger) | When it enters. | — | Angel of Finality; Angel of Indemnity; Angel of the Ruins; Armory Automaton; Assimilation Assessor (+57) | Misleading Signpost | 15 of 62 cards |
| `firstMain` (trigger) | The beginning of your first (precombat) main phase only (Black Market Connections). | — | Hulking Raptor | — | — |
| `goadedAttacks` (trigger) | A goaded creature attacks (preTarget: its controller; Vengeful Ancestor, any controller's). | — | Vengeful Ancestor | — | — |
| `gyEnter` (trigger) | A creature enters the battlefield from your graveyard, or cast from it (subject: that creature). | — | Flayer of the Hatebound | — | 1 of 1 cards |
| `gyLeave` (trigger) | One or more cards (matching the filter) leave your graveyard (`cards`: which ones). | — | Spirit of Resilience | — | — |
| `landfall` (trigger) | When a land you control enters. | — | Akoum Hellkite; Emeria Shepherd; Lotus Cobra; Nesting Dragon; Scute Swarm (+2) | — | 1 of 7 cards |
| `leaves` (trigger) | This permanent leaves the battlefield, wherever it goes (`cards`: the ones exiled with it). | — | Skyclave Apparition | — | 1 of 1 cards |
| `may` (trigger) | "You may" on an effect: the player is asked as it resolves. | asked: yes or no | Claim Jumper; Containment Construct; Drumhunter; Fathom Mage; Forgotten Ancient (+6) | The Fantasticar (mayDo), Hero's Blade (mayDo), Sarkhan, Dragon Ascendant (mayDo), Baron Strucker, HYDRA Overlord (mayDo), Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Captain Marvel, Apex Avenger (mayDo), Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo), Superior Foes of Spider-Man (mayDo), God-Eternal Bontu (mayDo), Alisaie Leveilleur (mayDo), Alphinaud Leveilleur (mayDo), U.S.S. Enterprise-C, Time-Tossed (mayDo), Jocasta, Automaton Avenger (mayDo), Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo), Explorer's Scope (mayDo), Herald's Horn (mayDo), Silver Surfer, Galactus's Herald (mayDo), Cosmic Crucible (mayDo), Archnemesis (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Excavation Technique (mayDo) | 7 of 11 cards |
| `mayTarget` (trigger) | "You may" on a targeted trigger. | target or decline | Duplicant; Emeria Shepherd; Foe-Razer Regent; Glorybringer; Hammerhead Tyrant (+8) | Loran of the Third Path (mayTarget), Rescue, Pepper Potts (mayTarget), Cloud, Ex-SOLDIER (mayTarget), Undead Butler (mayTarget), Hatut Zeraze Strike Force (mayTarget), Jean-Luc Picard, Luminary (mayTarget), Glorybringer (mayTarget), King Solomon's Frogs (mayTarget), Frontier Siege (mayTarget), Oversold Cemetery (mayTarget), Witch's Cottage (mayTarget), Sanctum Gargoyle (mayTarget), Excava, the Risen Past (raiseSpirit), Skyclave Apparition (exileLinked), White Orchid Phantom (destroy) | 6 of 13 cards |
| `oppDraw` (trigger) | When an opponent draws a card. | — | Scrawling Crawler | — | — |
| `otherAttack2` (trigger) | Another player attacks with two or more creatures. | — | Firemane Commando | — | — |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Conspiracy Theorist; Digsite Engineer; Eternal Taskmaster; Hellkite Charger; Vanguard of the Restless | Banon, the Returners' Leader (payTrigger), Terra, Herald of Hope (payTrigger), Spit Flame (payTrigger), Speed, Young Avenger (payTrigger), Key to the City (payTrigger), Digsite Engineer (payTrigger), Battlemage's Bracers (payTrigger), Conspiracy Theorist (payTrigger), Vanguard of the Restless (payTrigger) | — |
| `permanentEtb` (trigger) | Any permanent (matching the filter) enters under your control. | — | Gagh Slinger; Indelicate Healer; Ingenious Smith; Kappa Cannoneer; Norn's Choirmaster (+2) | — | 2 of 7 cards |
| `permLeaves` (trigger) | Another permanent you control leaves the battlefield (filter: it had counters). | — | Angelic Sleuth | — | — |
| `perOpp` (trigger) | "For each opponent, up to one target". | one optional target per opponent | Sepulchral Primordial | King Solomon's Frogs (perOpp), Tri-Sentinel, Act of Vengeance (perOpp), Sepulchral Primordial (perOpp) | — |
| `upkeep` (trigger) | At the beginning of your upkeep. | — | Dragonmaster Outcast; Forgotten Ancient; Graveborn Muse; Hellkite Tyrant; Lorehold Archivist // Restore Relic (+4) | — | 3 of 9 cards |
| `youAttack` (trigger) | You attack with one or more creatures. | — | Chocobo Knights; Gnarling Targ | — | — |
| `youAttack2` (trigger) | You attack with two or more creatures. | — | Firemane Commando | — | — |
| `youCounterOpp` (trigger) | You put one or more counters on a creature you don't control (Generous Patron). | — | Generous Patron | — | — |
| `youDiscard` (trigger) | You discard one or more cards (one trigger per discard event; `landOnly`: only if a land card was among them). | — | Conspiracy Theorist; Containment Construct | — | 1 of 2 cards |
| `youDraw` (trigger) | When you draw a card. | — | Chasm Skulker; Psychosis Crawler | — | — |
| `youGainLife` (trigger) | You gain life. | — | Exemplar of Light; Vanguard Seraph | — | — |
| `youSacrifice` (trigger) | You sacrifice a permanent (matching the filter). | — | Tireless Tracker | — | 1 of 1 cards |

### Activated ability costs and options (21)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cond` (ability) | Only while this holds. | — | Skarrgan Hellkite; Speaker of the Heavens | — | — |
| `discard` (ability) | Cost: discard this many cards. | discard choice | Cryptbreaker | Cryptbreaker (discard), Ro Laren, Double Agent (discard), Key to the City (discard) | 1 of 1 cards |
| `life` (ability) | Cost: pay this much life. | — | Priest of Fell Rites | — | — |
| `xCost` (ability) | {X} in the cost: the activator chooses X. | X on the ability | Steel Hellkite | Kessig Wolf Run (xCost), Steel Hellkite (xCost) | — |
| `boast` | Boast: only if the source attacked this turn, once each turn. | — | Dragonkin Berserker | — | — |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Angel of the Ruins; Cold-Blooded Crew; Ruin Grinder | Ash Barrens landcycling | 1 of 3 cards |
| `exileSelf` | Cost: exile the source from your graveyard. | — | Angel of Indemnity; Runehorn Hellkite | — | — |
| `fromGraveyard` | Works only from the graveyard. | — | Angel of Indemnity; Metalwork Colossus; Priest of Fell Rites; Razorlash Transmogrant; Runehorn Hellkite | — | 1 of 5 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Angel of the Ruins; Cold-Blooded Crew; Ruin Grinder | — | 1 of 3 cards |
| `once` | Only once each turn. | — | Steel Hellkite | — | — |
| `reduceFlat` | Generic cost reduced by n when the count reaches `atLeast`. | — | Razorlash Transmogrant | — | — |
| `removeCharge` | Cost: remove this many charge counters (or other counters) from the source. | — | Reconnaissance Partition | Staff of the Storyteller (removeCharge) | — |
| `removeCounter` | Cost: remove a +1/+1 counter from the source. | — | Walking Ballista | — | — |
| `removeCounterFrom` | Cost: remove a counter from a permanent you control (nonland ones only, or any). | permanent to take the counter from, then its kind | Scholar of New Horizons | O'aka, Traveling Merchant (counterKind) | 1 of 1 cards |
| `returnArtifact` | Cost: return an artifact you control to its owner's hand. | up-to choice (cards: costReturn) | Master Transmuter | Master Transmuter cost | — |
| `sacArtifacts` | Cost: sacrifice this many artifacts you control. | up-to choice (cards: costSac) | Metalwork Colossus | Sai's cost | 1 of 1 cards |
| `sacCreature` | `permanent`: any matching permanent, not only a creature; `mv`: X is its mana value instead (Bosh, Iron Golem). | creature or other permanent to sacrifice | Audacious Reshapers; Carrion Feeder; Reclamation Specialist | Trading Post (costSac), Carrion Feeder (sacCreature), Ghoulcaller Gisa (sacCreature), Reclamation Specialist (sacCreature), Ayara, First of Locthwain (sacCreature), Osgir, the Reconstructor (sacCreature), Pia Nalaar (sacCreature), Bosh, Iron Golem (sacCreature), Audacious Reshapers (sacCreature), Quintorius, Loremaster (playLinkedFree) | 1 of 3 cards |
| `sacPermanent` | Cost: sacrifice a permanent you control that matches (a Treasure). | up-to choice (cards: costSac) | Professional Face-Breaker | Professional Face-Breaker (costSac), Professional Face-Breaker (improvise), Trading Post (costSac) | 1 of 1 cards |
| `sacrifice` | Sacrifice the source as a cost. | — | Burnished Hart; Dora Milaje Elite; Draconic Disciple; Fleshbag Marauder; Kami of Ancient Law (+6) | greatest-power sacrifice | 3 of 11 cards |
| `tapArtifacts` | Cost: tap this many untapped artifacts you control (summoning sickness does not matter). | up-to choice (cards: costTap) | Shimmer Dragon; Whirler Rogue | Whirler Rogue's cost | — |
| `tapFilter` | Cost: tap this many untapped creatures that match (summoning sickness does not matter). | up-to choice (cards: costTap) | Cryptbreaker | Cryptbreaker (costTap), Shimmer Dragon (costTap) | 1 of 1 cards |

### Keywords (16)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `changeling` | Changeling: this card is every creature type. | — | Taurean Mauler | — | — |
| `deathtouch` | Keyword ability; automatic. | — | Baleful Strix; Blood-Sport Champion; Grave Titan; Liliana's Reaver; Mire Triton | — | 1 of 5 cards |
| `doubleStrike` | Keyword ability; automatic. | — | Bronze Guardian; Ferocious Colonist; Terror of Mount Velus | — | — |
| `firstStrike` | Keyword ability; automatic. | — | Combustible Gearhulk; Dora Milaje Elite; Dragonkin Berserker; Lorehold Archivist // Restore Relic; Norn's Choirmaster (+3) | — | 3 of 8 cards |
| `flash` | Keyword ability; automatic. | — | Guardian of Faith; Herald of Eternal Dawn; Research Thief; Shimmer Myr; Torrential Gearhulk (+1) | — | 2 of 6 cards |
| `flying` | Keyword ability; automatic. | — | Akoum Hellkite; Angel of Finality; Angel of Indemnity; Angel of the Ruins; Angel of Vitality (+98) | — | 14 of 103 cards |
| `haste` | Keyword ability; automatic. | — | Anger; Glorybringer; Hellkite Charger; Hellkite Igniter; Shivan Devastator (+8) | — | 2 of 13 cards |
| `hexproof` | Keyword ability; automatic. | — | Carnage Tyrant; Dungrove Elder | — | — |
| `indestructible` | Keyword ability; automatic. | — | Darksteel Juggernaut; Planet Killer | — | — |
| `intimidate` | Can't be blocked except by artifact creatures and/or creatures that share a colour with it. | — | Sepulchral Primordial | — | — |
| `lifelink` | Keyword ability; automatic. | — | Angel of Indemnity; Murderous Rider // Swift End; Speaker of the Heavens; Summon: Good King Mog XII | — | — |
| `menace` | Keyword ability; automatic. | — | Galvanizing Tenor; Minion of the Mighty; Professional Face-Breaker; Qo'noS Quartermaster; Ruin Grinder | — | 2 of 5 cards |
| `mustAttack` | Attacks each combat if able. | — | Darksteel Juggernaut; Planet Killer | — | — |
| `reach` | Keyword ability; automatic. | — | Ancient Greenwarden; Clifftop Lookout; Curious Altisaur; Elder Gargaroth; Panther Robot (+2) | — | — |
| `trample` | Keyword ability; automatic. | — | Carnage Tyrant; Elder Gargaroth; Gnarling Targ; Hellkite Tyrant; Loyal Guardian (+7) | — | 1 of 12 cards |
| `vigilance` | Keyword ability; automatic. | — | Claim Jumper; Curious Altisaur; Elder Gargaroth; Guardian of Faith; Metropolis Reformer (+9) | — | 3 of 14 cards |

## 4. Every creature (286)

| Card | Printed abilities | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|---|
| Akoum Hellkite | Flying / Landfall — Whenever a land you control enters, this creature deals 1 damage to any target. If that land is a Mountain, this creature deals 2 damage instead. | `flying`, `landfallDamage`, `landfall` (trigger), `target` | — | — | — |
| Altered Ego | This spell can't be countered. / You may have this creature enter as a copy of any creature on the battlefield, except it enters with X additional +1/+1 counters on it. | `enterAsCopy`, `uncounterable`, `xCost`, `xCounters` | — | Altered Ego (copy), Altered Ego (xCost) | Yes |
| Ambulatory Reactor | Artifact creatures you control have "{T}: Add {C}. Spend this mana only to cast an artifact spell or activate an ability of an artifact source." | `artifactCreatureMana` | — | — | — |
| Ancient Greenwarden | Reach / You may play lands from your graveyard. / If a land entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time. | `greenwarden`, `reach`, `landsFromGy` | — | Ancient Greenwarden (landsFromGy) | — |
| Angel of Finality | Flying / When this creature enters, exile target player's graveyard. | `exileGraveyard`, `flying`, `etb` (trigger), `target` | — | — | — |
| Angel of Indemnity | Flying, lifelink / When this creature enters, return target permanent card with mana value 4 or less from your graveyard to the battlefield. / Encore {6}{W}{W} | `encore`, `exileSelf`, `fromGraveyard`, `flying`, `lifelink`, `reanimate`, `etb` (trigger), `target` | — | Angel of Indemnity (encore), Angel of Indemnity (reanimate) | — |
| Angel of the Ruins | Flying / When this creature enters, exile up to two target artifacts and/or enchantments. / Plainscycling {2} | `cycling`, `exile`, `exileExtra`, `fromHand`, `flying`, `ramp`, `etb` (trigger), `target` | — | Angel of the Ruins, Angel of the Ruins (exile) | — |
| Angel of Vitality | Flying / If you would gain life, you gain that much life plus 1 instead. / This creature gets +2/+2 as long as you have 25 or more life. | `anthems`, `flying`, `lifeBonus` | — | — | — |
| Angelic Field Marshal | Flying / Lieutenant — As long as you control your commander, this creature gets +2/+2 and creatures you control have vigilance. | `anthem`, `anthems`, `flying` | — | — | — |
| Angelic Sleuth | Flying / Whenever another permanent you control leaves the battlefield, if it had counters on it, investigate. | `investigate`, `flying`, `permLeaves` (trigger) | — | — | — |
| Anger | Haste / As long as this card is in your graveyard and you control a Mountain, creatures you control have haste. | `gyHaste`, `haste` | — | — | Yes |
| Archangel of Tithes | Flying / As long as this creature is untapped, creatures can't attack you or planeswalkers you control unless their controller pays {1} for each of those creatures. / As long as this creature is attacking, creatures can't block unless their controller pays {1} for each of those creatures. | `attackTax`, `blockTax`, `flying`, `taxUntapped` | — | — | — |
| Archfiend of Depravity | Flying / At the beginning of each opponent's end step, that player chooses up to two creatures they control, then sacrifices the rest. | `flying`, `keepTwo`, `endStep` (trigger) | — | Archfiend of Depravity (keep) | — |
| Archmage Emeritus | Magecraft — Whenever you cast or copy an instant or sorcery spell, draw a card. | `draw`, `cast` (trigger) | — | — | — |
| Armory Automaton | Whenever this creature enters or attacks, you may attach any number of target Equipment to it. | `grabEquipment`, `attacks` (trigger), `etb` (trigger) | — | Armory Automaton (grab) | Yes |
| Assimilation Assessor | When this creature enters, exile target opponent's graveyard. / Whenever this creature attacks, assimilate a creature card exiled with it. | `assessorAssimilate`, `assessorExile`, `attacks` (trigger), `etb` (trigger), `target` | — | Assimilation Assessor (assimilate) | — |
| Audacious Reshapers | {T}, Sacrifice an artifact: Reveal cards from the top of your library until you reveal an artifact card. Put that card onto the battlefield and the rest on the bottom of your library in a random order. This creature deals damage to you equal to the number of cards revealed this way. | `revealUntil`, `sacCreature` | — | Audacious Reshapers (sacCreature) | — |
| Augur of Autumn | You may look at the top card of your library any time. / You may play lands from the top of your library. / Coven — As long as you control three or more creatures with different powers, you may cast creature spells from the top of your library. | `landsFromTop`, `topCast`, `topCastPowers` | — | Augur of Autumn (landsFromTop), Augur of Autumn (topCast) | — |
| Balefire Liege | Other red creatures you control get +1/+1. / Other white creatures you control get +1/+1. / Whenever you cast a red spell, this creature deals 3 damage to target player or planeswalker. / Whenever you cast a white spell, you gain 3 life. | `anthem`, `anthems`, `damage`, `gain`, `cast` (trigger), `target` | — | Balefire Liege (damage) | — |
| Baleful Strix | Flying, deathtouch / When this creature enters, draw a card. | `draw`, `deathtouch`, `flying`, `etb` (trigger) | — | — | Yes |
| Bane of Progress | When this creature enters, destroy all artifacts and enchantments. Put a +1/+1 counter on this creature for each permanent destroyed this way. | `destroyAllTypes`, `etb` (trigger) | — | — | — |
| Bastion Protector | Commander creatures you control get +2/+2 and have indestructible. | `anthem` | — | — | — |
| Beast Whisperer | Whenever you cast a creature spell, draw a card. | `draw`, `cast` (trigger) | — | — | — |
| Birds of Paradise | Flying / {T}: Add one mana of any color. | `flying` | — | — | Yes |
| Bishop of Wings | Whenever an Angel you control enters, you gain 4 life. / Whenever an Angel you control dies, create a 1/1 white Spirit creature token with flying. | `gain`, `anyDies` (trigger), `creatureEtb` (trigger), `token` | — | — | — |
| Blood-Sport Champion | Kicker {2} / Deathtouch / When this creature enters, if it was kicked, other creatures you control gain deathtouch until end of turn. | `deathtouch`, `kicker`, `pumpAll`, `etb` (trigger) | — | Blood-Sport Champion (kicker) | — |
| Bronze Guardian | Double strike / Ward {2} / Other artifacts you control have ward {2}. / Bronze Guardian's power is equal to the number of artifacts you control. | `dynamicPower`, `doubleStrike`, `ward`, `wardOthers` | — | — | — |
| Broodcaller Scourge | Flying / Whenever one or more Dragons you control deal combat damage to a player, you may put a permanent card with mana value less than or equal to that damage from your hand onto the battlefield. | `flying`, `putFromHand`, `combatDamage` (trigger) | — | Broodcaller Scourge (toBattlefield) | — |
| Broodstar | Affinity for artifacts / Flying / Broodstar's power and toughness are each equal to the number of artifacts you control. | `dynamicPT`, `flying`, `selfReduce` | — | — | — |
| Burnished Hart | {3}, Sacrifice this creature: Search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle. | `ramp`, `sacrifice` | — | — | — |
| Carnage Tyrant | This spell can't be countered. / Trample, hexproof | `hexproof`, `trample`, `uncounterable` | — | — | — |
| Carrion Feeder | This creature can't block. / Sacrifice a creature: Put a +1/+1 counter on this creature. | `cantBlock`, `counters`, `sacCreature` | — | Carrion Feeder (sacCreature) | Yes |
| Cemetery Reaper | Other Zombie creatures you control get +1/+1. / {2}{B}, {T}: Exile target creature card from a graveyard. Create a 2/2 black Zombie creature token. | `anthem`, `exileCard`, `target`, `token` | — | — | — |
| Cha'DIch Investigator | When this creature enters, create a 2/1 red Klingon Warrior creature token with haste. | `etb` (trigger), `token` | — | — | — |
| Challenger Troll | Each creature you control with power 4 or greater can't be blocked by more than one creature. | `singleBlockBig` | — | — | — |
| Champion of the Perished | Whenever another Zombie you control enters, put a +1/+1 counter on this creature. | `counters`, `creatureEtb` (trigger) | — | — | — |
| Chasm Skulker | Whenever you draw a card, put a +1/+1 counter on this creature. / When this creature dies, create X 1/1 blue Squid creature tokens with islandwalk, where X is the number of +1/+1 counters on this creature. | `counters`, `dies` (trigger), `youDraw` (trigger), `token` | — | — | — |
| Chief of the Foundry | Other artifact creatures you control get +1/+1. | `anthem` | — | — | — |
| Chocobo Knights | Whenever you attack, creatures you control with counters on them gain double strike until end of turn. | `pumpAll`, `youAttack` (trigger) | — | — | — |
| Claim Jumper | Vigilance / When this creature enters, if an opponent controls more lands than you, you may search your library for a Plains card and put it onto the battlefield tapped. Then if an opponent controls more lands than you, repeat this process once. If you search your library this way, shuffle. | `catchUpPlains`, `vigilance`, `etb` (trigger), `may` (trigger) | — | Claim Jumper (mayDo), Claim Jumper (catchUpPlains) | — |
| Clifftop Lookout | Reach / When this creature enters, reveal cards from the top of your library until you reveal a land card. Put that card onto the battlefield tapped and the rest on the bottom of your library in a random order. | `reach`, `landDig`, `etb` (trigger) | — | — | — |
| Co-Option Adjutant | Artifact creatures you control have "Whenever this creature deals combat damage to a player, draw a card." | `draw`, `combatDamage` (trigger) | — | — | — |
| Cold-Blooded Crew | When this creature enters, put two +1/+1 counters on target creature. / This creature can't be blocked by creatures with power 2 or less. / Basic landcycling {2} | `counters`, `cycling`, `fromHand`, `minBlockerPower`, `ramp`, `etb` (trigger), `target` | — | — | — |
| Colossal Clone Master | Strange new worlds — You may have this creature enter as a copy of any creature on the battlefield, except it isn't legendary and it has "This creature's power and toughness are each equal to the number of differently named lands you control." | `copyOf`, `enterAsCopy` | — | Colossal Clone Master (copy) | — |
| Combat Celebrant | If this creature hasn't been exerted this turn, you may exert it as it attacks. When you do, untap all other creatures you control and after this phase, there is an additional combat phase. | `celebrant`, `pass`, `pickOne`, `attacks` (trigger) | — | — | — |
| Combustible Gearhulk | First strike / When this creature enters, target opponent may have you draw three cards. If the player doesn't, you mill three cards, then this creature deals damage to that player equal to the total mana value of those cards. | `gearhulk`, `firstStrike`, `etb` (trigger), `target` | — | Combustible Gearhulk (gearhulk) | Yes |
| Command Subadjunct | Artifact creatures you control have vigilance. | `anthem` | — | — | — |
| Conspiracy Theorist | Whenever this creature attacks, you may pay {1} and discard a card. If you do, draw a card. / Whenever you discard one or more nonland cards, you may exile one of them from your graveyard. If you do, you may cast it this turn. | `exileOneDiscarded`, `rummage`, `attacks` (trigger), `pay` (trigger), `youDiscard` (trigger) | — | Conspiracy Theorist (payTrigger), Conspiracy Theorist (exilePlay) | — |
| Containment Construct | Whenever you discard a card, you may exile that card from your graveyard. If you do, you may play that card this turn. | `exileDiscarded`, `may` (trigger), `youDiscard` (trigger) | — | — | Yes |
| Cryptbreaker | {1}{B}, {T}, Discard a card: Create a 2/2 black Zombie creature token. / Tap three untapped Zombies you control: You draw a card and lose 1 life. | `discard` (ability), `draw`, `lose`, `tapFilter`, `token` | — | Cryptbreaker (costTap), Cryptbreaker (discard) | Yes |
| Curious Altisaur | Reach, vigilance / Whenever a Dinosaur you control deals combat damage to a player, draw a card. | `draw`, `reach`, `vigilance`, `combatDamage` (trigger) | — | — | — |
| Darksteel Juggernaut | Indestructible / Darksteel Juggernaut's power and toughness are each equal to the number of artifacts you control. / This creature attacks each combat if able. | `dynamicPT`, `indestructible`, `mustAttack` | — | — | — |
| Dazzling Angel | Flying / Whenever another creature you control enters, you gain 1 life. | `gain`, `flying`, `creatureEtb` (trigger) | — | — | — |
| Death Baron | Skeletons you control and other Zombies you control get +1/+1 and have deathtouch. | `anthems` | — | — | — |
| Deceptive Frostkite | Flying / You may have this creature enter as a copy of a creature you control with power 4 or greater, except it's a Dragon in addition to its other types and it has flying. | `copyOf`, `enterAsCopy`, `flying` | — | Deceptive Frostkite (copy) | — |
| Demanding Dragon | Flying / When this creature enters, it deals 5 damage to target opponent unless that player sacrifices a creature of their choice. | `flying`, `punish`, `etb` (trigger), `target` | — | Demanding Dragon (punish) | — |
| Digsite Engineer | Whenever you cast an artifact spell, you may pay {2}. If you do, create a 0/0 colorless Construct artifact creature token with "This token gets +1/+1 for each artifact you control." | `cast` (trigger), `pay` (trigger), `token` | — | Digsite Engineer (payTrigger) | — |
| Diregraf Colossus | This creature enters with a +1/+1 counter on it for each Zombie card in your graveyard. / Whenever you cast a Zombie spell, create a tapped 2/2 black Zombie creature token. | `entersCounters`, `cast` (trigger), `token` | — | — | — |
| Dora Milaje Elite | First strike / When this creature enters, if an opponent controls more lands than you, create a tapped Vibranium token. / Sacrifice this creature: Legendary permanents you control gain indestructible until end of turn. | `firstStrike`, `pumpAll`, `sacrifice`, `etb` (trigger), `vibranium` | — | — | Yes |
| Draconic Disciple | {T}: Add one mana of any color. / {7}, {T}, Sacrifice this creature: Create a 5/5 red Dragon creature token with flying. | `sacrifice`, `token` | — | — | — |
| Dragon Mage | Flying / Whenever this creature deals combat damage to a player, each player discards their hand, then draws seven cards. | `flying`, `combatDamage` (trigger), `wheel` | — | — | Yes |
| Dragonkin Berserker | First strike / Boast abilities you activate cost {1} less to activate for each Dragon you control. / Boast — {4}{R}: Create a 5/5 red Dragon creature token with flying. | `boast`, `boastDiscount`, `firstStrike`, `token` | — | — | — |
| Dragonlord's Servant | Dragon spells you cast cost {1} less to cast. | `reduce` | — | — | Yes |
| Dragonmaster Outcast | At the beginning of your upkeep, if you control six or more lands, create a 5/5 red Dragon creature token with flying. | `upkeep` (trigger), `token` | — | — | Yes |
| Dragonspeaker Shaman | Dragon spells you cast cost {2} less to cast. | `reduce` | — | — | Yes |
| Dream Pillager | Flying / Whenever this creature deals combat damage to a player, exile that many cards from the top of your library. Until end of turn, you may cast spells from among those exiled cards. | `impulse`, `flying`, `combatDamage` (trigger) | — | — | Yes |
| Drumbellower | Flying / Untap all creatures you control during each other player's untap step. | `flying`, `untapsOwnCreatures` | — | — | Yes |
| Drumhunter | At the beginning of your end step, if you control a creature with power 5 or greater, you may draw a card. / {T}: Add {C}. | `draw`, `endStep` (trigger), `may` (trigger) | — | — | Yes |
| Dungrove Elder | Hexproof / Dungrove Elder's power and toughness are each equal to the number of Forests you control. | `dynamicPT`, `hexproof` | — | — | — |
| Duplicant | Imprint — When this creature enters, you may exile target nontoken creature. / As long as a card exiled with this creature is a creature card, this creature has the power, toughness, and creature types of the last creature card exiled with it. It's still a Shapeshifter. | `duplicate`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | Yes |
| Duskshell Crawler | When this creature enters, put a +1/+1 counter on target creature. / Each creature you control with a +1/+1 counter on it has trample. | `anthems`, `counters`, `etb` (trigger), `target` | — | — | Yes |
| Elder Gargaroth | Reach, vigilance, trample / Whenever this creature attacks or blocks, choose one — / • Create a 3/3 green Beast creature token. / • You gain 3 life. / • Draw a card. | `draw`, `gain`, `reach`, `trample`, `vigilance`, `pickOne`, `attacks` (trigger), `blocks` (trigger), `token` | — | — | — |
| Elvish Mystic | {T}: Add {G}. | — | — | — | — |
| Emeria Shepherd | Flying / Landfall — Whenever a land you control enters, you may return target nonland permanent card from your graveyard to your hand. If that land is a Plains, you may return that nonland permanent card to the battlefield instead. | `flying`, `regrowPerm`, `landfall` (trigger), `mayTarget` (trigger), `target` | — | Emeria Shepherd (toField) | — |
| Eternal Taskmaster | This creature enters tapped. / Whenever this creature attacks, you may pay {2}{B}. If you do, return target creature card from your graveyard to your hand. | `entersTapped`, `regrow`, `attacks` (trigger), `pay` (trigger), `target` | — | — | — |
| Etherium Sculptor | Artifact spells you cast cost {1} less to cast. | `reduce` | — | — | — |
| Exemplar of Light | Flying / Whenever you gain life, put a +1/+1 counter on this creature. / Whenever you put one or more +1/+1 counters on this creature, draw a card. This ability triggers only once each turn. | `counters`, `draw`, `flying`, `countersAdded` (trigger), `youGainLife` (trigger) | — | — | — |
| Extraction Integrant | Artifact creatures you control have menace and "Whenever a creature blocks this creature, that creature gets -1/-1 until end of turn." | `anthem`, `blockShrink` | — | — | — |
| Fathom Mage | Evolve / Whenever a +1/+1 counter is put on this creature, you may draw a card. | `counters`, `draw`, `countersAdded` (trigger), `creatureEtb` (trigger), `may` (trigger) | — | — | Yes |
| Ferocious Colonist | Double strike / Melee | `doubleStrike`, `pump`, `attacks` (trigger) | — | — | — |
| Firemane Commando | Flying / Whenever you attack with two or more creatures, draw a card. / Whenever another player attacks with two or more creatures, they draw a card if none of those creatures attacked you. | `draw`, `flying`, `otherAttack2` (trigger), `youAttack2` (trigger) | — | — | — |
| Firespitter Whelp | Flying / Whenever you cast a noncreature or Dragon spell, this creature deals 1 damage to each opponent. | `flying`, `lose`, `cast` (trigger) | — | — | — |
| Flameblast Dragon | Flying / Whenever this creature attacks, you may pay {X}{R}. If you do, it deals X damage to any target. | `flying`, `payXDamage`, `attacks` (trigger), `target` | — | Flameblast Dragon's X | — |
| Flayer of the Hatebound | Undying / Whenever this creature or another creature enters from your graveyard, that creature deals damage equal to its power to any target. | `damage`, `gyEnter` (trigger), `target`, `undying` | — | — | Yes |
| Fleecemane Lion | {3}{G}{W}: Monstrosity 1. / As long as this creature is monstrous, it has hexproof and indestructible. | `monstrosity`, `monstrousKeywords` | — | — | Yes |
| Fleshbag Marauder | When this creature enters, each player sacrifices a creature of their choice. | `sacrifice`, `etb` (trigger) | — | — | — |
| Foe-Razer Regent | Flying / When this creature enters, you may have it fight target creature you don't control. / Whenever a creature you control fights, put two +1/+1 counters on it at the beginning of the next end step. | `fightBonus`, `fightTarget`, `flying`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Forgotten Ancient | Whenever a player casts a spell, you may put a +1/+1 counter on this creature. / At the beginning of your upkeep, you may move any number of +1/+1 counters from this creature onto other creatures. | `counters`, `moveCountersOut`, `cast` (trigger), `may` (trigger), `upkeep` (trigger) | — | Forgotten Ancient (mayDo), Forgotten Ancient (move) | Yes |
| Foundry Inspector | Artifact spells you cast cost {1} less to cast. | `reduce` | — | — | — |
| Furnace Whelp | Flying / {R}: This creature gets +1/+0 until end of turn. | `flying`, `pump` | — | — | — |
| Fyndhorn Elves | {T}: Add {G}. | — | — | — | — |
| Gagh Slinger | Klingon spells and Warrior spells you cast cost {1} less to cast. / Whenever another Klingon or Warrior you control enters, this creature deals 1 damage to each opponent. | `lose`, `reduce`, `permanentEtb` (trigger) | — | — | — |
| Galvanizing Tenor | Menace / Battlefront — Whenever this creature attacks, goad up to X target creatures, where X is the number of opponents you attacked this turn. | `goadUpTo`, `menace`, `attacks` (trigger) | — | Galvanizing Tenor (goad) | — |
| Garruk's Packleader | Whenever another creature you control with power 3 or greater enters, you may draw a card. | `draw`, `creatureEtb` (trigger), `may` (trigger) | — | — | — |
| Generous Patron | When this creature enters, support 2. / Whenever you put one or more counters on a creature you don't control, draw a card. | `draw`, `supportUpTo`, `etb` (trigger), `youCounterOpp` (trigger) | — | Generous Patron (counters) | — |
| Giant Space Amoeba | Flying / Whenever this creature attacks, target creature defending player controls gets -3/-0 until end of turn, then create a token that's a copy of this creature. | `copySelf`, `flying`, `pump`, `attacks` (trigger), `target` | — | — | — |
| Gigantosaurus | — | — | — | — | — |
| Glorybringer | Flying, haste / You may exert this creature as it attacks. When you do, it deals 4 damage to target non-Dragon creature an opponent controls. | `damage`, `exertSelf`, `flying`, `haste`, `attacks` (trigger), `mayTarget` (trigger), `target` | — | Glorybringer (mayTarget) | — |
| Gnarling Targ | Trample / Whenever you attack, Klingons and Warriors you control get +2/+0 and gain trample until end of turn. | `trample`, `pumpAll`, `youAttack` (trigger) | — | — | — |
| Goldlust Triad | Flying / Myriad / Whenever this creature deals combat damage to a player, create a Treasure token. | `flying`, `myriad`, `attacks` (trigger), `combatDamage` (trigger), `treasure` | — | Goldlust Triad (myriad) | — |
| Grateful Apparition | Flying / Whenever this creature deals combat damage to a player or planeswalker, proliferate. | `flying`, `proliferate`, `combatDamage` (trigger) | — | Grateful Apparition (proliferate) | — |
| Grave Titan | Deathtouch / Whenever this creature enters or attacks, create two 2/2 black Zombie creature tokens. | `deathtouch`, `attacks` (trigger), `etb` (trigger), `token` | — | — | — |
| Graveborn Muse | At the beginning of your upkeep, you draw X cards and lose X life, where X is the number of Zombies you control. | `draw`, `lose`, `upkeep` (trigger) | — | — | Yes |
| Gravecrawler | This creature can't block. / You may cast this card from your graveyard as long as you control a Zombie. | `cantBlock`, `castFromGy` | — | Gravecrawler (castFromGy) | — |
| Gray Merchant of Asphodel | When this creature enters, each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way. | `drain`, `etb` (trigger) | — | — | — |
| Guardian of Faith | Flash / Vigilance / When this creature enters, any number of other target creatures you control phase out. | `flash`, `vigilance`, `phaseOutAll`, `etb` (trigger) | — | Guardian of Faith (phaseOut) | Yes |
| Guardian Scalelord | Backup 1 / Flying / Whenever this creature attacks, return target nonland permanent card with mana value X or less from your graveyard to the battlefield, where X is this creature's power. | `backup`, `flying`, `reanimate`, `attacks` (trigger), `etb` (trigger), `target` | — | Guardian Scalelord (backup) | — |
| Gyre Sage | Evolve / {T}: Add {G} for each +1/+1 counter on this creature. | `counters`, `creatureEtb` (trigger) | — | — | — |
| Hammerhead Tyrant | Flying / Whenever you cast a spell, return up to one target nonland permanent an opponent controls with mana value less than or equal to that spell's mana value to its owner's hand. | `bounce`, `flying`, `cast` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Harbinger of the Hunt | Flying / {2}{R}: This creature deals 1 damage to each creature without flying. / {2}{G}: This creature deals 1 damage to each other creature with flying. | `flying`, `sweep` | — | — | — |
| Hatut Zeraze Strike Force | When you cast this spell, copy it for each time you've cast your commander from the command zone this game. / When this creature enters, destroy up to one target artifact or enchantment. | `copyPerCommanderCast`, `destroy`, `cast` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | Hatut Zeraze Strike Force (mayTarget) | — |
| Headless Rider | Whenever this creature or another nontoken Zombie you control dies, create a 2/2 black Zombie creature token. | `anyDies` (trigger), `token` | — | — | Yes |
| Helitrooper | Flying / Whenever this creature attacks, another target attacking creature gains flying until end of turn. / Equip abilities you activate that target this creature cost {2} less to activate. | `equipDiscount`, `flying`, `pump`, `attacks` (trigger), `target` | — | Helitrooper's free Equip | Yes |
| Hellkite Charger | Flying, haste / Whenever this creature attacks, you may pay {5}{R}{R}. If you do, untap all attacking creatures and after this phase, there is an additional combat phase. | `extraCombat`, `flying`, `haste`, `attacks` (trigger), `pay` (trigger), `untapAttackers` | — | — | — |
| Hellkite Courser | Flying / When this creature enters, you may put a commander you own from the command zone onto the battlefield. It gains haste. Return it to the command zone at the beginning of the next end step. | `courser`, `flying`, `etb` (trigger) | — | Hellkite Courser (courser) | — |
| Hellkite Igniter | Flying, haste / {1}{R}: This creature gets +X/+0 until end of turn, where X is the number of artifacts you control. | `flying`, `haste`, `pump` | — | — | — |
| Hellkite Tyrant | Flying, trample / Whenever this creature deals combat damage to a player, gain control of all artifacts that player controls. / At the beginning of your upkeep, if you control twenty or more artifacts, you win the game. | `flying`, `trample`, `stealArtifacts`, `combatDamage` (trigger), `upkeep` (trigger), `winGame` | — | — | — |
| Herald of Eternal Dawn | Flash / Flying / You can't lose the game and your opponents can't win the game. | `cantLose`, `flash`, `flying` | — | — | — |
| Herald of War | Flying / Whenever this creature attacks, put a +1/+1 counter on it. / Angel spells and Human spells you cast cost {1} less to cast for each +1/+1 counter on this creature. | `counters`, `flying`, `reduce`, `attacks` (trigger) | — | — | — |
| Hive Mind Coprocessor | Artifact creatures you control have "Whenever this creature deals combat damage to a player, you may pay 1 life. If you do, draw a card." | `draw`, `lose`, `pass`, `pickOne`, `combatDamage` (trigger) | — | — | — |
| Hoard-Smelter Dragon | Flying / {3}{R}: Destroy target artifact. This creature gets +X/+0 until end of turn, where X is that artifact's mana value. | `flying`, `smelt`, `target` | — | — | — |
| Hulking Raptor | Ward {2} / At the beginning of your first main phase, add {G}{G}. | `addPool`, `firstMain` (trigger), `ward` | — | — | — |
| Hypnotic Sprite // Mesmeric Glare | Flying / — Adventure: Mesmeric Glare {2}{U} — / Counter target spell with mana value 3 or less. | `counter`, `flying`, `omen`, `target` | — | Hypnotic Sprite // Mesmeric Glare (omen) | — |
| Ilysian Caryatid | {T}: Add one mana of any color. If you control a creature with power 4 or greater, add two mana of any one color instead. | — | — | — | Yes |
| Imperial Hullbreachers | Squad {2} / Flying / Battle cry | `flying`, `pumpAll`, `squad`, `attacks` (trigger), `etb` (trigger), `xCost`, `xTimes` | — | Imperial Hullbreachers (xCost) | — |
| Incubation Druid | {T}: Add one mana of any type that a land you control could produce. If this creature has a +1/+1 counter on it, add three mana of that type instead. / {3}{G}{G}: Adapt 3. | `adapt` | — | — | Yes |
| Indelicate Healer | Whenever this creature or another Klingon or Warrior you control enters, creatures you control gain lifelink until end of turn. | `pumpAll`, `etb` (trigger), `permanentEtb` (trigger) | — | — | — |
| Ingenious Smith | When this creature enters, look at the top four cards of your library. You may reveal an artifact card from among them and put it into your hand. Put the rest on the bottom of your library in a random order. / Whenever one or more artifacts you control enter, put a +1/+1 counter on this creature. This ability triggers only once each turn. | `countersSelf`, `digArtifact`, `etb` (trigger), `permanentEtb` (trigger) | — | Ingenious Smith (take) | — |
| Inspiring Overseer | Flying / When this creature enters, you gain 1 life and draw a card. | `draw`, `gain`, `flying`, `etb` (trigger) | — | — | — |
| Kami of Ancient Law | Sacrifice this creature: Destroy target enchantment. | `destroy`, `sacrifice`, `target` | — | — | Yes |
| Kappa Cannoneer | Improvise / Ward {4} / Whenever this creature or another artifact you control enters, put a +1/+1 counter on this creature. It can't be blocked this turn. | `counters`, `improvise`, `pump`, `permanentEtb` (trigger), `ward` | — | — | — |
| Karmic Guide | Flying, protection from black / Echo {3}{W}{W} / When this creature enters, return target creature card from your graveyard to the battlefield. | `echo`, `flying`, `protection`, `reanimate`, `etb` (trigger), `target` | — | Karmic Guide (echo), Karmic Guide (reanimate) | — |
| Leyline Tyrant | Flying / You don't lose unspent red mana as steps and phases end. / When this creature dies, you may pay any amount of {R}. When you do, it deals that much damage to any target. | `dieBurn`, `flying`, `keepRedMana`, `dies` (trigger), `target` | — | Leyline Tyrant (payX) | — |
| Liliana's Reaver | Deathtouch / Whenever this creature deals combat damage to a player, that player discards a card and you create a tapped 2/2 black Zombie creature token. | `discard`, `deathtouch`, `combatDamage` (trigger), `token` | — | Liliana's Reaver (discard) | — |
| Llanowar Elves | {T}: Add {G}. | — | — | — | — |
| Llanowar Tribe | {T}: Add {G}{G}{G}. | — | — | — | — |
| Loaming Shaman | When this creature enters, target player shuffles any number of target cards from their graveyard into their library. | `loam`, `etb` (trigger), `target` | — | Loaming Shaman (shuffleIn) | — |
| Lord of the Accursed | Other Zombies you control get +1/+1. / {1}{B}, {T}: All Zombies gain menace until end of turn. | `anthem`, `pumpAll` | — | — | — |
| Lord of the Undead | Other Zombie creatures get +1/+1. / {1}{B}, {T}: Return target Zombie card from your graveyard to your hand. | `anthem`, `regrow`, `target` | — | — | — |
| Lorehold Archivist // Restore Relic | First strike / At the beginning of your upkeep, if there are three or more artifact and/or creature cards in your graveyard, this creature becomes prepared. / — Prepare: Restore Relic {2}{R}{W} — / Exile target artifact or creature card from your graveyard. Create a token that's a copy of it. | `firstStrike`, `prepare`, `relic`, `upkeep` (trigger), `target` | — | Lorehold Archivist // Restore Relic (prepare) | — |
| Lotus Cobra | Landfall — Whenever a land you control enters, add one mana of any color. | `poolAny`, `landfall` (trigger) | — | — | — |
| Loyal Guardian | Trample / Lieutenant — At the beginning of combat on your turn, if you control your commander, put a +1/+1 counter on each creature you control. | `countersAll`, `trample`, `combatStart` (trigger) | — | — | — |
| Loyal Retainers | Sacrifice this creature: Return target legendary creature card from your graveyard to the battlefield. Activate only during your turn, before attackers are declared. | `reanimate`, `sacrifice`, `target` | — | — | — |
| Luminous Broodmoth | Flying / Whenever a creature you control without flying dies, return it to the battlefield under its owner's control with a flying counter on it. | `broodmoth`, `flying`, `anyDies` (trigger) | — | — | — |
| Managorger Hydra | Trample / Whenever a player casts a spell, put a +1/+1 counter on this creature. | `counters`, `trample`, `cast` (trigger) | — | — | — |
| Master of Etherium | Master of Etherium's power and toughness are each equal to the number of artifacts you control. / Other artifact creatures you control get +1/+1. | `anthem`, `dynamicPT` | — | — | — |
| Master Transmuter | {U}, {T}, Return an artifact you control to its owner's hand: You may put an artifact card from your hand onto the battlefield. | `putArtifact`, `returnArtifact` | — | Master Transmuter cost, Master Transmuter (costReturn), Master Transmuter (toBattlefield) | — |
| Memory Guardian | Affinity for artifacts / Flying | `flying`, `selfReduce` | — | — | — |
| Merchant of Truth | Flying / Whenever a nontoken creature you control dies, investigate. / Clues you control have exalted. | `cluesExalted`, `investigate`, `flying`, `anyDies` (trigger) | — | — | Yes |
| Metallic Mimic | As this creature enters, choose a creature type. / This creature is the chosen type in addition to its other types. / Each other creature you control of the chosen type enters with an additional +1/+1 counter on it. | `chooseType`, `chosenIsType`, `enterBonus` | — | Metallic Mimic (chooseType) | — |
| Metalwork Colossus | This spell costs {X} less to cast, where X is the total mana value of noncreature artifacts you control. / Sacrifice two artifacts: Return this card from your graveyard to your hand. | `fromGraveyard`, `reduceByArtifactMv`, `sacArtifacts`, `toHandSelf` | — | — | Yes |
| Meteor Golem | When this creature enters, destroy target nonland permanent an opponent controls. | `destroy`, `etb` (trigger), `target` | — | — | — |
| Metropolis Reformer | Flying, vigilance / You have hexproof. / Whenever this creature is dealt damage, you gain that much life. | `gainDamage`, `flying`, `vigilance`, `playerHexproof`, `dealtDamage` (trigger) | — | — | Yes |
| Midnight Reaper | Whenever a nontoken creature you control dies, this creature deals 1 damage to you and you draw a card. | `draw`, `lose`, `anyDies` (trigger) | — | — | Yes |
| Millikin | {T}, Mill a card: Add {C}. | — | — | — | — |
| Minion of the Mighty | Menace / Pack tactics — Whenever this creature attacks, if you attacked with creatures with total power 6 or greater this combat, you may put a Dragon creature card from your hand onto the battlefield tapped and attacking. | `menace`, `putDragonAttacking`, `attacks` (trigger) | — | Minion of the Mighty (dragonAttack) | — |
| Mire Triton | Deathtouch / When this creature enters, mill two cards and you gain 2 life. | `gain`, `deathtouch`, `mill`, `etb` (trigger) | — | — | — |
| Moonshaker Cavalry | Flying / When this creature enters, creatures you control gain flying and get +X/+X until end of turn, where X is the number of creatures you control. | `flying`, `pumpAll`, `etb` (trigger) | — | — | — |
| Morbid Opportunist | Whenever one or more other creatures die, draw a card. This ability triggers only once each turn. | `draw`, `anyDies` (trigger) | — | — | Yes |
| Mordant Dragon | Flying / {1}{R}: This creature gets +1/+0 until end of turn. / Whenever this creature deals combat damage to a player, you may have it deal that much damage to target creature that player controls. | `damageUpToX`, `flying`, `pump`, `combatDamage` (trigger) | — | Mordant Dragon (damage) | — |
| Murderous Rider // Swift End | Lifelink / When this creature dies, put it on the bottom of its owner's library. / — Adventure: Swift End {1}{B}{B} — / Destroy target creature or planeswalker. You lose 2 life. | `bottomSelf`, `destroy`, `lifelink`, `lose`, `omen`, `dies` (trigger), `target` | — | Murderous Rider // Swift End (omen) | — |
| Myr Battlesphere | When this creature enters, create four 1/1 colorless Myr artifact creature tokens. / Whenever this creature attacks, you may tap X untapped Myr you control. If you do, this creature gets +X/+0 until end of turn and deals X damage to the player or planeswalker it's attacking. | `attacks` (trigger), `etb` (trigger), `tapMyr`, `token` | — | Myr Battlesphere | — |
| Myr Retriever | When this creature dies, return another target artifact card from your graveyard to your hand. | `regrow`, `dies` (trigger), `target` | — | — | Yes |
| Naktamun Lorespinner // Wheel of Fortune | At the beginning of your upkeep, if a player has one or fewer cards in hand, this creature becomes prepared. / — Prepare: Wheel of Fortune {2}{R} — / Each player discards their hand, then draws seven cards. | `prepare`, `upkeep` (trigger), `wheel` | — | Naktamun Lorespinner // Wheel of Fortune (prepare) | — |
| Nesting Dragon | Flying / Landfall — Whenever a land you control enters, create a 0/2 red Dragon Egg creature token with defender and "When this token dies, create a 2/2 red Dragon creature token with flying and '{R}: This token gets +1/+0 until end of turn.'" | `flying`, `pump`, `dies` (trigger), `landfall` (trigger), `token` | — | — | — |
| Norn's Choirmaster | Flying, first strike / Whenever a commander you control enters or attacks, proliferate. | `firstStrike`, `flying`, `proliferate`, `creatureAttacks` (trigger), `permanentEtb` (trigger) | — | — | — |
| Noxious Ghoul | Whenever this creature or another Zombie enters, all non-Zombie creatures get -1/-1 until end of turn. | `pumpAll`, `anyEtb` (trigger) | — | — | — |
| Opportunistic Dragon | Flying / When this creature enters, choose target Human or artifact an opponent controls. For as long as this creature remains on the battlefield, gain control of that permanent, it loses all abilities, and it can't attack or block. | `flying`, `stealMuted`, `etb` (trigger), `target` | — | — | — |
| Optimization Annex | If one or more charge counters would be put on an artifact you control, that many plus one charge counters are put on it instead. | `chargeBonus` | — | — | — |
| Ornithopter of Paradise | Flying / {T}: Add one mana of any color. | `flying` | — | — | Yes |
| Palace Jailer | When this creature enters, you become the monarch. / When this creature enters, exile target creature an opponent controls until an opponent becomes the monarch. | `jail`, `monarch`, `etb` (trigger), `target` | — | — | Yes |
| Palladium Myr | {T}: Add {C}{C}. | — | — | — | — |
| Panther Robot | Affinity for artifacts / Reach, trample | `reach`, `trample`, `selfReduce` | — | — | — |
| Paradise Druid | This creature has hexproof as long as it's untapped. / {T}: Add one mana of any color. | `anthems` | — | — | Yes |
| Parapet Thrasher | Flying / Whenever one or more Dragons you control deal combat damage to an opponent, choose one that hasn't been chosen this turn — / • Destroy target artifact that opponent controls. / • This creature deals 4 damage to each other opponent. / • Exile the top card of your library. You may play it this turn. | `burnOthers`, `destroyOppArtifact`, `impulse`, `flying`, `pickOne`, `combatDamage` (trigger) | — | Parapet Thrasher's mode, Parapet Thrasher (destroyOne) | — |
| Pilgrim's Eye | Flying / When this creature enters, you may search your library for a basic land card, reveal it, put it into your hand, then shuffle. | `flying`, `ramp`, `etb` (trigger) | — | — | Yes |
| Pitiless Plunderer | Whenever another creature you control dies, create a Treasure token. | `anyDies` (trigger), `treasure` | — | — | Yes |
| Planet Killer | Flying, indestructible / This creature attacks each combat if able. / Whenever this creature deals combat damage to a player, put a +1/+1 counter on it for each land that player controls. | `flying`, `indestructible`, `mustAttack`, `planetKiller`, `combatDamage` (trigger) | — | — | — |
| Priest of Fell Rites | {T}, Pay 3 life, Sacrifice this creature: Return target creature card from your graveyard to the battlefield. Activate only as a sorcery. / Unearth {3}{W}{B} | `life` (ability), `fromGraveyard`, `reanimate`, `sacrifice`, `target`, `unearth` | — | — | — |
| Professional Face-Breaker | Menace / Whenever one or more creatures you control deal combat damage to a player, create a Treasure token. / Sacrifice a Treasure: Exile the top card of your library. You may play that card this turn. | `impulse`, `menace`, `sacPermanent`, `combatDamage` (trigger), `treasure` | — | Professional Face-Breaker (costSac), Professional Face-Breaker (improvise) | Yes |
| Psychosis Crawler | Psychosis Crawler's power and toughness are each equal to the number of cards in your hand. / Whenever you draw a card, each opponent loses 1 life. | `dynamicPT`, `lose`, `youDraw` (trigger) | — | — | — |
| Pugnacious Hammerskull | Whenever this creature attacks while you don't control another Dinosaur, put a stun counter on it. | `stun`, `attacks` (trigger) | — | — | — |
| Puresteel Paladin | Whenever an Equipment you control enters, you may draw a card. / Metalcraft — Equipment you control have equip {0} as long as you control three or more artifacts. | `draw`, `equipFree`, `may` (trigger), `permanentEtb` (trigger) | — | Puresteel Paladin (mayDo) | Yes |
| Qo'noS Quartermaster | Menace / Whenever this creature attacks, add one mana of any color. Until end of turn, you don't lose this mana as steps and phases end. | `menace`, `poolAny`, `attacks` (trigger) | — | — | — |
| Quicksmith Genius | Whenever an artifact you control enters, you may discard a card. If you do, draw a card. | `rummage`, `permanentEtb` (trigger) | — | Quicksmith Genius (rummage) | Yes |
| Rampant Rejuvenator | This creature enters with two +1/+1 counters on it. / When this creature dies, search your library for up to X basic land cards, where X is this creature's power, put them onto the battlefield, then shuffle. | `entersWith`, `ramp`, `dies` (trigger) | — | — | Yes |
| Rapacious Dragon | Flying / When this creature enters, create two Treasure tokens. | `flying`, `etb` (trigger), `treasure` | — | — | — |
| Razorlash Transmogrant | This creature can't block. / {4}{B}{B}: Return this card from your graveyard to the battlefield with a +1/+1 counter on it. This ability costs {4} less to activate if an opponent controls four or more nonbasic lands. | `cantBlock`, `fromGraveyard`, `reduceFlat`, `returnSelf` | — | — | — |
| Reclamation Specialist | {1}, Sacrifice an artifact creature: Draw a card. | `draw`, `sacCreature` | — | Reclamation Specialist (sacCreature) | — |
| Reconnaissance Partition | This creature enters with two charge counters on it. / {T}, Remove a counter from this creature: Choose one — / • Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. / • Draw a card. | `draw`, `entersCharge`, `ramp`, `removeCharge` | — | — | — |
| Regal Imperiosaur | Other Dinosaurs you control get +1/+1. | `anthem` | — | — | — |
| Relic Retriever | First strike / At the beginning of each end step, if a card left your graveyard this turn, create a Treasure token. | `firstStrike`, `endStep` (trigger), `treasure` | — | — | — |
| Remorseful Cleric | Flying / Sacrifice this creature: Exile target player's graveyard. | `exileGraveyard`, `flying`, `sacrifice`, `target` | — | — | — |
| Research Thief | Flash / Flying / Whenever an artifact creature you control deals combat damage to a player, draw a card. | `draw`, `flash`, `flying`, `combatDamage` (trigger) | — | — | — |
| Righteous Valkyrie | Flying / Whenever another Angel or Cleric you control enters, you gain life equal to that creature's toughness. / As long as you have at least 7 life more than your starting life total, creatures you control get +2/+2. | `anthems`, `gainToughness`, `flying`, `creatureEtb` (trigger) | — | — | — |
| Ripjaw Raptor | Enrage — Whenever this creature is dealt damage, draw a card. | `draw`, `dealtDamage` (trigger) | — | — | — |
| Ruin Grinder | Menace / When this creature dies, each player may discard their hand and draw seven cards. / Mountaincycling {2} | `cycling`, `fromHand`, `menace`, `ramp`, `dies` (trigger), `wheelMay` | — | Ruin Grinder | Yes |
| Runehorn Hellkite | Flying / {5}{R}, Exile this card from your graveyard: Each player discards their hand, then draws seven cards. | `exileSelf`, `fromGraveyard`, `flying`, `wheel` | — | — | — |
| Sakura-Tribe Elder | Sacrifice this creature: Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. | `ramp`, `sacrifice` | — | — | Yes |
| Sanctum Gargoyle | Flying / When this creature enters, you may return target artifact card from your graveyard to your hand. | `flying`, `regrow`, `etb` (trigger), `mayTarget` (trigger), `target` | — | Sanctum Gargoyle (mayTarget) | — |
| Satyr Wayfinder | When this creature enters, reveal the top four cards of your library. You may put a land card from among them into your hand. Put the rest into your graveyard. | `satyr`, `etb` (trigger) | — | Satyr Wayfinder (satyr) | — |
| Savage Ventmaw | Flying / Whenever this creature attacks, add {R}{R}{R}{G}{G}{G}. Until end of turn, you don't lose this mana as steps and phases end. | `addPool`, `flying`, `attacks` (trigger) | — | — | Yes |
| Scavenging Ooze | {G}: Exile target card from a graveyard. If it was a creature card, put a +1/+1 counter on this creature and you gain 1 life. | `oozeEat`, `target` | — | — | — |
| Scholar of New Horizons | This creature enters with a +1/+1 counter on it. / {T}, Remove a counter from a permanent you control: Search your library for a Plains card and reveal it. If an opponent controls more lands than you, you may put that card onto the battlefield tapped. If you don't put the card onto the battlefield, put it into your hand. Then shuffle. | `entersWith`, `removeCounterFrom`, `scholarPlains` | — | Scholar of New Horizons (scholar) | Yes |
| Scourge of the Throne | Flying / Dethrone / Whenever this creature attacks for the first time each turn, if it's attacking the player with the most life or tied for most life, untap all attacking creatures. After this phase, there is an additional combat phase. | `dethrone`, `extraCombat`, `flying`, `attacks` (trigger), `untapAttackers` | — | — | — |
| Scourge of Valkas | Flying / Whenever this creature or another Dragon you control enters, it deals X damage to any target, where X is the number of Dragons you control. / {R}: This creature gets +1/+0 until end of turn. | `damage`, `flying`, `pump`, `creatureEtb` (trigger), `target` | — | — | — |
| Scrap Trawler | Whenever this creature dies or another artifact you control is put into a graveyard from the battlefield, return to your hand target artifact card in your graveyard with lesser mana value. | `regrow`, `artifactDies` (trigger), `target` | — | Scrap Trawler (artifactDies) | — |
| Scrapshooter | Gift a card / Reach / When this creature enters, if the gift was promised, destroy target artifact or enchantment an opponent controls. | `destroy`, `gift`, `reach`, `etb` (trigger), `target` | — | Scrapshooter (giftTo) | — |
| Scrawling Crawler | At the beginning of your upkeep, each player draws a card. / Whenever an opponent draws a card, that player loses 1 life. | `draw`, `lose`, `oppDraw`, `oppDraw` (trigger), `upkeep` (trigger) | — | — | — |
| Scute Swarm | Landfall — Whenever a land you control enters, create a 1/1 green Insect creature token. If you control six or more lands, create a token that's a copy of this creature instead. | `scute`, `landfall` (trigger) | — | — | — |
| Segovian Angel | Flying, vigilance | `flying`, `vigilance` | — | — | — |
| Selfless Spirit | Flying / Sacrifice this creature: Creatures you control gain indestructible until end of turn. | `flying`, `pumpAll`, `sacrifice` | — | — | — |
| Sepulchral Primordial | Intimidate / When this creature enters, for each opponent, you may put up to one target creature card from that player's graveyard onto the battlefield under your control. | `intimidate`, `reanimate`, `etb` (trigger), `perOpp` (trigger), `target` | — | Sepulchral Primordial (perOpp) | — |
| Seraph of the Sword | Flying / Prevent all combat damage that would be dealt to this creature. | `flying`, `preventCombat` | — | — | — |
| Serra Avenger | You can't cast Serra Avenger during your first, second, or third turns of the game. / Flying, vigilance | `flying`, `vigilance`, `noCastBefore` | — | — | — |
| Serra Paragon | Flying / Once during each of your turns, you may play a land from your graveyard or cast a permanent spell with mana value 3 or less from your graveyard. If you do, it gains "When this permanent is put into a graveyard from the battlefield, exile it and you gain 2 life." | `flying`, `pray` | — | Serra Paragon (pray) | Yes |
| Shimmer Dragon | Flying / As long as you control four or more artifacts, this creature has hexproof. / Tap two untapped artifacts you control: Draw a card. | `anthems`, `draw`, `flying`, `tapArtifacts` | — | Shimmer Dragon (costTap) | — |
| Shimmer Myr | Flash / You may cast artifact spells as though they had flash. | `flashFor`, `flash` | — | — | — |
| Shivan Devastator | Flying, haste / This creature enters with X +1/+1 counters on it. | `flying`, `haste`, `xCost`, `xCounters` | — | Shivan Devastator (xCost) | — |
| Silver Myr | {T}: Add {U}. | — | — | — | — |
| Skarrgan Hellkite | Riot / Flying / {3}{R}: This creature deals 2 damage divided as you choose among one or two targets. Activate only if this creature has a +1/+1 counter on it. | `cond` (ability), `countersSelf`, `divide`, `flying`, `pickOne`, `selfKeyword`, `etb` (trigger) | — | — | — |
| Skyclave Apparition | When this creature enters, exile up to one target nonland, nontoken permanent you don't control with mana value 4 or less. / When this creature leaves the battlefield, the exiled card's owner creates an X/X blue Illusion creature token, where X is the mana value of the exiled card. | `exileLinked`, `illusionsForExiled`, `etb` (trigger), `leaves` (trigger), `mayTarget` (trigger), `target` | — | Skyclave Apparition (exileLinked) | Yes |
| Skyline Despot | Flying / When this creature enters, you become the monarch. / At the beginning of your upkeep, if you're the monarch, create a 5/5 red Dragon creature token with flying. | `flying`, `monarch`, `etb` (trigger), `upkeep` (trigger), `token` | — | — | — |
| Solemn Simulacrum | When this creature enters, you may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. / When this creature dies, you may draw a card. | `draw`, `ramp`, `dies` (trigger), `etb` (trigger), `may` (trigger) | — | — | Yes |
| Soulless One | Soulless One's power and toughness are each equal to the number of Zombies on the battlefield plus the number of Zombie cards in all graveyards. | `dynamicPT` | — | — | — |
| Spark Double | You may have this creature enter as a copy of a creature or planeswalker you control, except it enters with an additional +1/+1 counter on it if it's a creature, it enters with an additional loyalty counter on it if it's a planeswalker, and it isn't legendary. | `copyOf`, `enterAsCopy` | — | Spark Double (copy) | — |
| Speaker of the Heavens | Vigilance, lifelink / {T}: Create a 4/4 white Angel creature token with flying. Activate only if you have at least 7 life more than your starting life total and only as a sorcery. | `cond` (ability), `lifelink`, `vigilance`, `token` | — | — | — |
| Spire Golem | Affinity for Islands / Flying | `flying`, `selfReduce` | — | — | — |
| Spirit of Resilience | Whenever one or more cards leave your graveyard, put a +1/+1 counter on this creature, then you may have this creature become a copy of an artifact or creature card from among those cards until end of turn. | `becomeLeft`, `countersSelf`, `gyLeave` (trigger) | — | Spirit of Resilience (becomeLeft) | — |
| Starnheim Aspirant | Angel spells you cast cost {2} less to cast. | `reduce` | — | — | — |
| Steel Hellkite | Flying / {2}: This creature gets +1/+0 until end of turn. / {X}: Destroy each nonland permanent with mana value X whose controller was dealt combat damage by this creature this turn. Activate only once each turn. | `xCost` (ability), `destroyMvDamaged`, `flying`, `once`, `pump` | — | Steel Hellkite (xCost) | — |
| Steel Leaf Champion | This creature can't be blocked by creatures with power 2 or less. | `minBlockerPower` | — | — | — |
| Steel Overseer | {T}: Put a +1/+1 counter on each artifact creature you control. | `countersAll` | — | — | — |
| Stitcher's Supplier | When this creature enters or dies, mill three cards. | `mill`, `dies` (trigger), `etb` (trigger) | — | — | — |
| Stormbreath Dragon | Flying, haste, protection from white / {5}{R}{R}: Monstrosity 3. / When this creature becomes monstrous, it deals damage to each opponent equal to the number of cards in that player's hand. | `damageByHand`, `flying`, `haste`, `monstrosity`, `protection` | — | — | — |
| Stormshriek Feral // Flush Out | Flying, haste / {1}{R}: This creature gets +1/+0 until end of turn. / — Omen: Flush Out {1}{R} — / Discard a card. If you do, draw two cards. | `flying`, `haste`, `omen`, `pump`, `rummage` | — | Stormshriek Feral // Flush Out (omen) | — |
| Stratagem Emulator | When this creature dies, create X 1/1 colorless Borg artifact creature tokens, where X is its power. | `dies` (trigger), `token` | — | — | — |
| Summon: Esper Valigarmanda | / I — Exile an instant or sorcery card from each graveyard. / II, III, IV — Add {R} for each lore counter on this Saga. You may cast an instant or sorcery card exiled with this Saga, and mana of any type can be spent to cast that spell. / Flying, haste | `flying`, `haste`, `plainSaga`, `saga`, `valigarmandaCast`, `valigarmandaExile` | — | Summon: Esper Valigarmanda (valigarmanda) | — |
| Summon: Good King Mog XII | / I — Create two 1/2 white Moogle creature tokens with lifelink. / II, III — Whenever you cast a noncreature spell this turn, create a token that's a copy of a non-Saga token you control. / IV — Put two +1/+1 counters on each other Moogle you control. / Flying, lifelink | `countersAll`, `flying`, `lifelink`, `mogCopyOn`, `plainSaga`, `saga`, `token` | — | — | — |
| Summon: Ixion | / I — Aerospark — Exile target creature an opponent controls until this Saga leaves the battlefield. / II, III — Put a +1/+1 counter on each of up to two target creatures you control. You gain 2 life. / First strike | `exileHeld`, `gain`, `holdsExile`, `firstStrike`, `plainSaga`, `saga`, `supportUpTo`, `target` | — | Summon: Ixion (counters) | — |
| Summon: Kujata | / I — Lightning — This creature deals 3 damage to each of up to two target creatures. / II — Ice — Up to three target creatures can't block this turn. / III — Fire — Discard a card, then draw two cards. When you discard a card this way, this creature deals damage equal to that card's mana value to each opponent. / Trample, haste | `burnBest`, `haste`, `trample`, `kujataFire`, `noBlockBest`, `plainSaga`, `saga` | — | Summon: Kujata (damage), Summon: Kujata (noBlock) | — |
| Summon: Magus Sisters | / I, II, III — Choose one at random — / • Combine Powers! — Put three +1/+1 counters on target creature. / • Defense! — Put a shield counter on target creature. You gain 3 life. / • Fight! — This creature fights up to one target creature an opponent controls. / Haste | `haste`, `magusRandom`, `plainSaga`, `saga` | — | Summon: Magus Sisters (counters), Summon: Magus Sisters (fight), Summon: Magus Sisters (shield) | Yes |
| Summon: Valefor | / I — Sonic Wings — Each opponent chooses a creature with the greatest mana value among creatures they control. Return those creatures to their owners' hands. / II, III, IV — Tap up to one target creature and put a stun counter on it. / Flying | `bounceGreatestMv`, `flying`, `plainSaga`, `saga`, `stunTarget`, `target` | — | Summon: Valefor (bounceOwn) | — |
| Summon: Yojimbo | / I — Exile target artifact, enchantment, or tapped creature an opponent controls. / II, III — Until your next turn, creatures can't attack you unless their controller pays {2} for each of those creatures. / IV — Create X Treasure tokens, where X is the number of opponents who control a creature with power 4 or greater. / Vigilance | `exile`, `vigilance`, `plainSaga`, `saga`, `target`, `yojimboTax`, `yojimboTreasure` | — | — | — |
| Sun Titan | Vigilance / Whenever this creature enters or attacks, you may return target permanent card with mana value 3 or less from your graveyard to the battlefield. | `vigilance`, `reanimate`, `attacks` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Sunblast Angel | Flying / When this creature enters, destroy all tapped creatures. | `destroyAll`, `flying`, `etb` (trigger) | — | — | — |
| Sunscorch Regent | Flying / Whenever an opponent casts a spell, put a +1/+1 counter on this creature and you gain 1 life. | `counters`, `gain`, `flying`, `cast` (trigger) | — | — | Yes |
| Superior Foes of Spider-Man | Trample / Whenever you cast a spell with mana value 4 or greater, you may exile the top card of your library. If you do, you may play that card until you exile another card with this creature. | `furiousRise`, `trample`, `cast` (trigger), `may` (trigger) | — | Superior Foes of Spider-Man (mayDo) | — |
| Supplementation Node | Artifact creatures you control have "Whenever this creature deals combat damage to a player, put a +1/+1 counter on it." | `countersSubject`, `combatDamage` (trigger) | — | — | Yes |
| Syndicate Liquidators | Trample / Landfall — Whenever a land you control enters, put two +1/+1 counters on target creature you control. | `counters`, `trample`, `landfall` (trigger), `target` | — | — | — |
| Taurean Mauler | Changeling / Whenever an opponent casts a spell, you may put a +1/+1 counter on this creature. | `counters`, `changeling`, `cast` (trigger), `may` (trigger) | — | Taurean Mauler (mayDo) | — |
| Territorial Hellkite | Flying, haste / At the beginning of combat on your turn, choose an opponent at random that this creature didn't attack during your last combat. This creature attacks that player this combat if able. If you can't choose an opponent this way, tap this creature. | `flying`, `haste`, `combatStart` (trigger), `territorial` | — | — | — |
| Terror of Mount Velus | Flying / Double strike / When this creature enters, creatures you control gain double strike until end of turn. | `doubleStrike`, `flying`, `pumpAll`, `etb` (trigger) | — | — | — |
| Thopter Engineer | When this creature enters, create a 1/1 colorless Thopter artifact creature token with flying. / Artifact creatures you control have haste. | `anthem`, `etb` (trigger), `token` | — | — | — |
| Thought Monitor | Affinity for artifacts / Flying / When this creature enters, draw two cards. | `draw`, `flying`, `selfReduce`, `etb` (trigger) | — | — | — |
| Thraben Watcher | Flying, vigilance / Other nontoken creatures you control get +1/+1 and have vigilance. | `anthem`, `flying`, `vigilance` | — | — | — |
| Thrashing Brontodon | {1}, Sacrifice this creature: Destroy target artifact or enchantment. | `destroy`, `sacrifice`, `target` | — | — | — |
| Thunderbreak Regent | Flying / Whenever a Dragon you control becomes the target of a spell or ability an opponent controls, this creature deals 3 damage to that player. | `flying`, `onDragonTargeted` | — | — | — |
| Thundermane Dragon | Flying / You may look at the top card of your library any time. / You may cast creature spells with power 4 or greater from the top of your library. If you cast a creature spell this way, it gains haste until end of turn. | `flying`, `topCast` | — | Thundermane Dragon (topCast) | — |
| Thundermaw Hellkite | Flying / Haste / When this creature enters, it deals 1 damage to each creature with flying your opponents control. Tap those creatures. | `flying`, `haste`, `sweep`, `etb` (trigger) | — | — | — |
| Tireless Tracker | Landfall — Whenever a land you control enters, investigate. / Whenever you sacrifice a Clue, put a +1/+1 counter on this creature. | `counters`, `investigate`, `landfall` (trigger), `youSacrifice` (trigger) | — | — | Yes |
| Titan of Littjara | As this creature enters, choose a creature type. / This creature is the chosen type in addition to its other types. / Whenever this creature enters or attacks, you may draw a card for each other creature you control that shares a creature type with it. If you do, discard a card. | `chooseType`, `chosenIsType`, `attacks` (trigger), `etb` (trigger), `may` (trigger), `titanDraw` | — | Titan of Littjara (mayDo) | Yes |
| Torrential Gearhulk | Flash / When this creature enters, you may cast target instant card from your graveyard without paying its mana cost. If that spell would be put into your graveyard, exile it instead. | `castFreeExile`, `flash`, `etb` (trigger), `mayTarget` (trigger), `target` | — | Torrential Gearhulk (freeCast) | Yes |
| Tribble Cluster | At the beginning of combat on your turn, put a +1/+1 counter on this creature. / When this creature dies, create X 1/1 white Tribble creature tokens with "This token can't block," where X is this creature's power. | `countersSelf`, `combatStart` (trigger), `dies` (trigger), `token` | — | — | — |
| Triplicate Titan | Flying, vigilance, trample / When this creature dies, create a 3/3 colorless Golem artifact creature token with flying, a 3/3 colorless Golem artifact creature token with vigilance, and a 3/3 colorless Golem artifact creature token with trample. | `flying`, `trample`, `vigilance`, `dies` (trigger), `token` | — | — | — |
| Tyrant's Familiar | Flying, haste / Lieutenant — As long as you control your commander, this creature gets +2/+2 and has "Whenever this creature attacks, it deals 7 damage to target creature defending player controls." | `damage`, `flying`, `haste`, `lieutenant`, `attacks` (trigger), `target` | — | — | — |
| Undead Augur | Whenever this creature or another Zombie you control dies, you draw a card and lose 1 life. | `draw`, `lose`, `anyDies` (trigger) | — | — | — |
| Undead Butler | When this creature enters, mill three cards. / When this creature dies, you may exile it. When you do, return target creature card from your graveyard to your hand. | `exileSelfFromGy`, `mill`, `regrow`, `dies` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | Undead Butler (mayTarget) | Yes |
| Undead Warchief | Zombie spells you cast cost {1} less to cast. / Zombie creatures you control get +2/+1. | `anthem`, `reduce` | — | — | — |
| Utvara Hellkite | Flying / Whenever a Dragon you control attacks, create a 6/6 red Dragon creature token with flying. | `flying`, `creatureAttacks` (trigger), `token` | — | — | — |
| Vanguard of the Restless | Flying / Spirits you control get +1/+1 for each time you've cast your commander from the command zone this game. / Whenever a Spirit you control enters, you may pay {2}{W}. If you do, return this card from your graveyard to the battlefield. | `anthems`, `flying`, `returnSelf`, `creatureEtb` (trigger), `pay` (trigger) | — | Vanguard of the Restless (payTrigger) | — |
| Vanguard Seraph | Flying / Whenever you gain life for the first time each turn, surveil 1. | `flying`, `surveil`, `youGainLife` (trigger) | — | Vanguard Seraph (surveil) | — |
| Vedalken Archmage | Whenever you cast an artifact spell, draw a card. | `draw`, `cast` (trigger) | — | — | — |
| Venerable Warsinger | Vigilance, trample / Whenever this creature deals combat damage to a player, you may return target creature card with mana value X or less from your graveyard to the battlefield, where X is the amount of damage this creature dealt to that player. | `trample`, `vigilance`, `reanimate`, `combatDamage` (trigger), `mayTarget` (trigger), `target` | — | Venerable Warsinger (mvUpToDamage) | Yes |
| Vengeful Ancestor | Flying / Whenever this creature enters or attacks, goad target creature. / Whenever a goaded creature attacks, it deals 1 damage to its controller. | `damage`, `goad`, `flying`, `attacks` (trigger), `etb` (trigger), `goadedAttacks` (trigger), `target` | — | — | — |
| Vengeful Dead | Whenever this creature or another Zombie dies, each opponent loses 1 life. | `lose`, `anyDies` (trigger) | — | — | Yes |
| Verdant Sun's Avatar | Whenever this creature or another creature you control enters, you gain life equal to that creature's toughness. | `gainToughness`, `creatureEtb` (trigger) | — | — | — |
| Walking Ballista | This creature enters with X +1/+1 counters on it. / {4}: Put a +1/+1 counter on this creature. / Remove a +1/+1 counter from this creature: It deals 1 damage to any target. | `counters`, `damage`, `removeCounter`, `target`, `xCost`, `xCounters`, `xTimes` | — | Walking Ballista (xCost) | — |
| Whiptongue Hydra | Reach / When this creature enters, destroy all creatures with flying. Put a +1/+1 counter on this creature for each creature destroyed this way. | `destroyAll`, `reach`, `etb` (trigger) | — | — | — |
| Whirler Rogue | When this creature enters, create two 1/1 colorless Thopter artifact creature tokens with flying. / Tap two untapped artifacts you control: Target creature can't be blocked this turn. | `pump`, `etb` (trigger), `tapArtifacts`, `target`, `token` | — | Whirler Rogue's cost | — |
| Whirlwing Stormbrood // Dynamic Soar | Flash / Flying / You may cast sorcery spells and Dragon spells as though they had flash. / — Omen: Dynamic Soar {2}{G} — / Put three +1/+1 counters on target creature you control. | `counters`, `flashForAny`, `flash`, `flying`, `omen`, `target` | — | Whirlwing Stormbrood // Dynamic Soar (omen) | — |
| Whisperer of the Wilds | {T}: Add {G}. / Ferocious — {T}: Add {G}{G}. Activate only if you control a creature with power 4 or greater. | — | — | — | — |
| White Orchid Phantom | Flying, first strike / When this creature enters, destroy up to one target nonbasic land. Its controller may search their library for a basic land card, put it onto the battlefield tapped, then shuffle. | `destroy`, `firstStrike`, `flying`, `ramp`, `etb` (trigger), `mayTarget` (trigger), `target` | — | White Orchid Phantom (destroy) | Yes |
| Wight of Precinct Six | This creature gets +1/+1 for each creature card in your opponents' graveyards. | `dynamicPT` | — | — | — |
| Wojek Investigator | Flying, vigilance / At the beginning of your upkeep, investigate once for each opponent who has more cards in hand than you. | `investigate`, `flying`, `vigilance`, `upkeep` (trigger) | — | — | — |
| Youthful Valkyrie | Flying / Whenever another Angel you control enters, put a +1/+1 counter on this creature. | `counters`, `flying`, `creatureEtb` (trigger) | — | — | — |
