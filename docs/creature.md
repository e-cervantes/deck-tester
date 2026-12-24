# Creatures: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 255 creatures of the fully supported precons, who makes its choice, and which human-like browser test reaches it. Legendary creatures are in [legendary.md](legendary.md). Artifact creatures are here and in [artifacts.md](artifacts.md). How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 255 |
| Unique mechanics | 254 |
| … that are on one card only | 129 |
| Cards where the app still picks for you | **28** |
| Mechanics with a player choice | 55 |
| … with a seeded phone test | 12 |
| … without one | **43** (41 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 8 |
| Cards reached by the soaks | 14 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts` that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.73.0, 40 turns, seeds 2, 3, 4, 731, 732, 733, 734, 735 against Expert bots and 831, 832, 833, 834, 835 against Normal bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

| Card | | The card says | What happens now | Mechanic | Phone test of this choice |
|---|---|---|---|---|---|
| Armory Automaton | Picks | You may attach any number of target Equipment. | Always attaches all of your unattached Equipment; other Equipment is not offered. | `grabEquipment` | None |
| Containment Construct | Forced | You may exile the discarded card and play it this turn. | Always exiles it. | `exileDiscarded` | None |
| Torrential Gearhulk | Picks | You may cast target instant card free, choosing its modes and targets. | You choose the card; it is always cast with the first mode and an automatic target. | `castFreeExile` | None |
| Solemn Simulacrum | Forced | When it dies, you may draw a card. | Always draws. | `draw` | None |
| Kappa Cannoneer | Picks | Improvise: you choose which artifacts to tap. | The payment picks them. | `improvise` | None |
| Drumhunter | Forced | You may draw a card. | Always draws. | `draw` | None |
| Emeria Shepherd | Forced | You may return the card; with a Plains you may put it onto the battlefield instead. | You choose the card but can't decline, and with a Plains it always goes to the battlefield (Auras, Equipment and planeswalkers go to your hand). | `regrowPerm` | None |
| Fathom Mage | Forced | You may draw a card for each counter. | Always draws. | `draw` | None |
| Forgotten Ancient | Forced | You may put a +1/+1 counter on it. | Always puts it. | `counters` | None |
| Garruk's Packleader | Forced | You may draw a card. | Always draws. | `draw` | None |
| Goldlust Triad | Forced | Myriad: you may make a token for each other opponent, attacking that player or a planeswalker. | Always makes them all, attacking the players. | `myriad` | None |
| Grateful Apparition | Picks | Proliferate: choose any number of permanents and players. | All of your own permanents with +1/+1, charge or loyalty counters; opponents' are never offered. | `proliferate` | None |
| Ingenious Smith | Picks | You may take an artifact card from the top four. | The card is picked for you and always taken. | `digArtifact` | None |
| Leyline Tyrant | Picks | You may pay any amount of {R}. | Always pays as much as you can. | `dieBurn` | None |
| Minion of the Mighty | Picks | You may put a Dragon creature card from your hand onto the battlefield attacking. | Always puts the Dragon with the most power. | `putDragonAttacking` | None |
| Norn's Choirmaster | Picks | Proliferate: choose any number of permanents and players. | All of your own permanents with +1/+1, charge or loyalty counters; opponents' are never offered. | `proliferate` | None |
| Parapet Thrasher | Picks | First mode: destroy target artifact that opponent controls. | The mode is asked; the artifact is picked for you. | `destroyOppArtifact` | None |
| Professional Face-Breaker | Picks | Sacrifice a Treasure: you choose which one. | Sacrifices a tapped one first, then the oldest. | `sacPermanent` | None |
| Puresteel Paladin | Forced | You may draw a card. | Always draws. | `draw` | None |
| Scholar of New Horizons | Forced | If an opponent has more lands, you may put the Plains onto the battlefield instead of your hand. | Always puts it onto the battlefield tapped. | `scholarPlains` | None |
| Scrapshooter | Picks | Gift: you choose the opponent who draws. | Gives it to the opponent with the fewest cards. | `gift` | None |
| Summon: Esper Valigarmanda | Picks | Exile an instant or sorcery card from each graveyard. | Takes the one with the greatest mana value from each. | `valigarmandaExile` | None |
| Summon: Good King Mog XII | Picks | Create a copy of a non-Saga token you control. | Copies your most valuable token. | `mogCopyOn` | None |
| Summon: Valefor | Picks | Each opponent chooses among their creatures tied for the greatest mana value. | The least valuable of them is picked, also when you are the opponent. | `bounceGreatestMv` | None |
| Superior Foes of Spider-Man | Forced | You may exile the top card (the last exiled card is then lost). | Always exiles it. | `furiousRise` | None |
| Taurean Mauler | Forced | You may put a +1/+1 counter on it. | Always puts it. | `counters` | None |
| Titan of Littjara | Forced | You may draw a card for each creature that shares a type; if you do, discard a card. | Always draws (the discard is asked). | `titanDraw` | None |
| Undead Butler | Forced | When it dies, you may exile it to return a creature card. | You choose the card but can't decline. | `exileSelfFromGy` | None |

Other differences from the printed card found on the way (rules, not choices):

- **Helitrooper**: Can target itself with "another target attacking creature".
- **Tyrant's Familiar**: Can target any opponent's creature, not only the defending player's.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

| Mechanic | Choice | Cards | Soaks |
|---|---|---|---|
| `discard` (ability) | discard choice | Cryptbreaker | Not reached |
| `xCost` (ability) | X on the ability | Steel Hellkite | Not reached |
| `assessorAssimilate` | up-to choice (assimilate) | Assimilation Assessor | Not reached |
| `burnBest` | up-to choice | Summon: Kujata | Not reached |
| `castFromGy` | cast it from the graveyard or not | Gravecrawler | Not reached |
| `chooseType` | colour or creature type on the cast screen | Metallic Mimic; Titan of Littjara | Not reached |
| `courser` | up-to choice (courser) | Hellkite Courser | Not reached |
| `damageUpToX` | up-to choice (damage) | Mordant Dragon | Not reached |
| `discard` | discard choice | Liliana's Reaver | Not reached |
| `divide` | up-to choice | Skarrgan Hellkite | Not reached |
| `enterAsCopy` | up-to choice (copy): what to copy, or nothing | Altered Ego; Colossal Clone Master; Deceptive Frostkite; Spark Double | Not reached |
| `furiousRise` | play the card or not | Superior Foes of Spider-Man | Not reached |
| `gearhulk` | target; up-to choice | Combustible Gearhulk | Not reached |
| `goadUpTo` | up-to choice (goad) | Galvanizing Tenor | Not reached |
| `impulse` | play the cards or not | Dream Pillager; Parapet Thrasher; Professional Face-Breaker | Not reached |
| `keepTwo` | up-to choice (keep) | Archfiend of Depravity | Not reached |
| `kicker` | kicked or not | Blood-Sport Champion | Not reached |
| `kujataFire` | discard choice | Summon: Kujata | Not reached |
| `landsFromGy` | play it from the graveyard or not | Ancient Greenwarden | Not reached |
| `landsFromTop` | play the top land or not | Augur of Autumn | Not reached |
| `loam` | target; up-to choice (shuffleIn) | Loaming Shaman | Not reached |
| `magusRandom` | up-to choice (fight) | Summon: Magus Sisters | Not reached |
| `moveCountersOut` | up-to choice (move) | Forgotten Ancient | Not reached |
| `noBlockBest` | up-to choice | Summon: Kujata | Not reached |
| `omen` | creature or its other half on the cast screen | Hypnotic Sprite // Mesmeric Glare; Murderous Rider // Swift End; Stormshriek Feral // Flush Out; Whirlwing Stormbrood // Dynamic Soar | Not reached |
| `poolAny` | colour on the ability; up-to choice | Lotus Cobra; Qo'noS Quartermaster | Not reached |
| `punish` | target; up-to choice (punish) | Demanding Dragon | Not reached |
| `putArtifact` | up-to choice (toBattlefield) | Master Transmuter | Not reached |
| `putFromHand` | up-to choice (toBattlefield) | Broodcaller Scourge | Not reached |
| `removeCounterFrom` | permanent to take the counter from | Scholar of New Horizons | Scholar of New Horizons |
| `rummage` | discard choice | Stormshriek Feral // Flush Out | Not reached |
| `sacCreature` | creature to sacrifice | Carrion Feeder; Reclamation Specialist | Not reached |
| `satyr` | up-to choice | Satyr Wayfinder | Not reached |
| `scholarPlains` | library search | Scholar of New Horizons | Scholar of New Horizons |
| `supportUpTo` | up-to choice | Generous Patron; Summon: Ixion | Not reached |
| `surveil` | scry / surveil | Vanguard Seraph | Not reached |
| `mayTarget` (trigger) | target or decline | Duplicant; Foe-Razer Regent; Glorybringer; Hammerhead Tyrant (+3) | Not reached |
| `pay` (trigger) | up-to choice (may: payTrigger) | Eternal Taskmaster; Hellkite Charger | Not reached |
| `perOpp` (trigger) | one optional target per opponent | Sepulchral Primordial | Not reached |
| `tapFilter` | up-to choice (cards: costTap) | Cryptbreaker | Not reached |
| `titanDraw` | discard choice | Titan of Littjara | Not reached |
| `topCast` | cast it from the library or not | Augur of Autumn; Thundermane Dragon | Not reached |
| `xCost` | X on the cast screen | Altered Ego; Imperial Hullbreachers; Shivan Devastator; Walking Ballista | Not reached |

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Unique abilities, each on one card in this list (129)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `adapt` | adapt 3. Adapt n: n +1/+1 counters if the source has none. | — | Incubation Druid | — | — |
| `artifactCreatureMana` | Artifact creatures you control have "{T}: Add {C}" for artifact spells and abilities (Ambulatory Reactor). | — | Ambulatory Reactor | — | — |
| `assessorAssimilate` | you may assimilate a creature card exiled with this. You may assimilate a creature card exiled with the source. | up-to choice (assimilate) | Assimilation Assessor | — | — |
| `assessorExile` | exile target opponent's graveyard. Exile the target opponent's graveyard (linked to the source). | target | Assimilation Assessor | — | — |
| `attackTax` | Creatures cannot attack the controller unless their controller pays this much generic mana for each. | — | Archangel of Tithes | — | — |
| `blockShrink` | Artifact creatures you control: whenever a creature blocks one, the blocker gets -1/-1 until end of turn (Extraction Integrant). | — | Extraction Integrant | — | — |
| `blockTax` | While attacking, each creature that blocks costs this much generic mana. | — | Archangel of Tithes | — | — |
| `boastDiscount` | Boast abilities you activate cost {1} less for each permanent of yours with this subtype. | — | Dragonkin Berserker | — | — |
| `bottomSelf` | put it on the bottom of its owner's library. Put the source (just died) on the bottom of its owner's library. | — | Murderous Rider // Swift End | — | — |
| `bounce` | return to hand | target | Hammerhead Tyrant | — | — |
| `bounceGreatestMv` | each opponent returns a creature with the greatest mana value among theirs to its owner's hand. Each opponent returns a creature with the greatest mana value among theirs to its owner's hand. | **Picked for you:** Summon: Valefor | Summon: Valefor | — | — |
| `broodmoth` | return it to the battlefield with a flying counter. The dead subject returns to the battlefield with a flying counter (Luminous Broodmoth). | — | Luminous Broodmoth | — | — |
| `burnBest` | 3 damage to each of up to 2 opposing creatures. n damage to each of up to `count` opposing creatures, the engine's pick. | up-to choice | Summon: Kujata | — | — |
| `burnOthers` | 2 damage to each other opponent. Damage to each opponent other than the player this trigger is about. | — | Parapet Thrasher | — | — |
| `cantLose` | You can't lose the game and your opponents can't win. | — | Herald of Eternal Dawn | — | — |
| `castFreeExile` | cast it free, then exile it. Cast the target instant card from your graveyard without paying its mana cost; exile it afterwards. | target. **Picked for you:** Torrential Gearhulk | Torrential Gearhulk | — | — |
| `castFromGy` | May be cast from the graveyard while you control a permanent matching this. | cast it from the graveyard or not | Gravecrawler | — | — |
| `celebrant` | exert it: untap your other creatures and take an extra combat. Exert the source: untap your other creatures and add a combat phase after this one. | — | Combat Celebrant | — | 1 of 1 cards |
| `chargeBonus` | Optimization Annex: charge counters put on your artifacts get one more. | — | Optimization Annex | — | — |
| `cluesExalted` | Clues you control have exalted. | — | Merchant of Truth | — | — |
| `copyPerCommanderCast` | copy it for each time you cast your commander from the command zone. Hatut Zeraze: a token copy of the source for each time you cast your commander from the command zone. | — | Hatut Zeraze Strike Force | — | — |
| `copySelf` | create a token copy of this. Create a token copy of the source. | target | Giant Space Amoeba | — | — |
| `counter` | counter spell | target | Hypnotic Sprite // Mesmeric Glare | — | — |
| `countersSubject` | put 1 +1/+1 counter on that creature. Put +1/+1 counters on the trigger's subject. | — | Supplementation Node | — | 1 of 1 cards |
| `courser` | you may put your commander onto the battlefield from the command zone with haste; it returns at the next end step. You may put a commander you own from the command zone onto the battlefield with haste; it returns at the next end step (Hellkite Courser). | up-to choice (courser) | Hellkite Courser | — | — |
| `damageByHand` | damage to each opponent equal to the cards in their hand. Damage to each opponent equal to the number of cards in their hand (Stormbreath Dragon). | — | Stormbreath Dragon | — | — |
| `damageUpToX` | that much damage to up to one creature that player controls. Up to one creature the damaged player controls takes X damage, X from the trigger (Mordant Dragon). | up-to choice (damage) | Mordant Dragon | — | — |
| `destroyAllTypes` | destroy all artifacts. Destroy every permanent of these types. | — | Bane of Progress | — | — |
| `destroyMvDamaged` | destroy permanents with mana value X. Destroy each nonland permanent with mana value X controlled by a player this source dealt combat damage to this turn. | — | Steel Hellkite | — | — |
| `destroyOppArtifact` | destroy an artifact that opponent controls. Destroy the best artifact the damaged opponent controls. | **Picked for you:** Parapet Thrasher | Parapet Thrasher | — | — |
| `dethrone` | +1/+1 counter when attacking the player with the most life. | — | Scourge of the Throne | — | — |
| `dieBurn` | pay any amount of {R}: that much damage. Pay as much {R} as you can: that much damage to the target. | target. **Picked for you:** Leyline Tyrant | Leyline Tyrant | — | 1 of 1 cards |
| `digArtifact` | look at the top 6, take an artifact. Look at the top n cards, put one artifact into your hand and the rest on the bottom in random order. | **Picked for you:** Ingenious Smith | Ingenious Smith | — | — |
| `discard` | discard 1 | discard choice | Liliana's Reaver | — | — |
| `divide` | 2 damage divided as you choose among up to 2 targets. n damage divided as its controller chooses among up to `max` targets (`walkers`: planeswalkers too; `players`: players too), opponents' only unless `any`. | up-to choice | Skarrgan Hellkite | — | — |
| `drain` | drain 1 | — | Gray Merchant of Asphodel | — | — |
| `duplicate` | exile target creature and copy its stats. Exile the target creature; this becomes a copy of its power, toughness and creature types. | target | Duplicant | — | — |
| `dynamicPower` | Power equal to a count (toughness is printed). | — | Bronze Guardian | — | — |
| `enterBonus` | Matching creatures you control enter with additional +1/+1 counters (n each, or n per matching creature already there). | — | Metallic Mimic | — | — |
| `entersCharge` | Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). | — | Reconnaissance Partition | — | — |
| `entersCounters` | Enters with a +1/+1 counter for each thing counted. | — | Diregraf Colossus | — | — |
| `entersTapped` | Enters tapped. | — | Eternal Taskmaster | — | — |
| `equipDiscount` | Equip abilities that target this cost this much less. | — | Helitrooper | Helitrooper's free Equip | — |
| `equipFree` | Equip abilities of your Equipment cost {0} while you control this many artifacts (Puresteel Paladin). | — | Puresteel Paladin | — | — |
| `exertSelf` | exert it (it won't untap next untap step). The source is exerted: it won't untap during its controller's next untap step. | target | Glorybringer | — | — |
| `exileCard` | exile target card from a graveyard. Exile the target card from a graveyard. | target | Cemetery Reaper | — | 1 of 1 cards |
| `exileDiscarded` | you may exile the discarded card. The discarded card (the subject) may be exiled: playable until the end of your next turn ('next'), this turn ('turn'), or kept with the source ('stash'). | **Picked for you:** Containment Construct | Containment Construct | — | — |
| `exileExtra` | also exile up to 1 more artifacts or enchantments. Exile up to n more artifacts and enchantments of your choice besides the target. | target; up-to choice (exile) | Angel of the Ruins | Angel of the Ruins | — |
| `exileGraveyard` | exile target player's graveyard | target | Angel of Finality | — | — |
| `exileHeld` | exile it until this leaves the battlefield. Exile the target until the source leaves the battlefield (Summon: Ixion). | target | Summon: Ixion | — | — |
| `exileSelfFromGy` | exile this card from your graveyard. Exile the source from the graveyard (Undead Butler's "you may exile it"). | target. **Picked for you:** Undead Butler | Undead Butler | — | — |
| `fightBonus` | Whenever a creature you control fights, it gets two +1/+1 counters at the next end step (Foe-Razer Regent). | — | Foe-Razer Regent | — | — |
| `fightTarget` | it fights target creature you don't control. The source (or the subject) fights the target. | target | Foe-Razer Regent | — | — |
| `flashFor` | You may cast spells that match as though they had flash. | — | Shimmer Myr | — | — |
| `flashForAny` | More spells you may cast as though they had flash (any filter matching; Whirlwing Stormbrood). | — | Whirlwing Stormbrood // Dynamic Soar | — | — |
| `furiousRise` | exile the top card; play it until this exiles another. Exile the top card; it is playable until this source exiles another card. | play the card or not. **Picked for you:** Superior Foes of Spider-Man | Superior Foes of Spider-Man | — | — |
| `gainDamage` | gain that much life. Gain life equal to the damage that triggered this. | — | Metropolis Reformer | — | — |
| `gearhulk` | opponent lets you draw 3, or you mill 3 and deal their mana value. Combustible Gearhulk: the target opponent lets you draw three, or you mill three and it deals their total mana value to them. | target; up-to choice | Combustible Gearhulk | — | — |
| `gift` | Gift a card: you may promise it when casting. | gift or not. **Picked for you:** Scrapshooter | Scrapshooter | Consumed by Greed gift | — |
| `goad` | goad it (it attacks each combat, someone other than you if able, until your next turn). Goad the target until your next turn. | target | Vengeful Ancestor | — | — |
| `goadUpTo` | goad up to X target creatures. Goad up to N target creatures (chosen from creatures you don't control). | up-to choice (goad) | Galvanizing Tenor | — | — |
| `grabEquipment` | attach your unattached Equipment to it. Attach your best Equipment (unattached ones first) to the source; `all`: every unattached Equipment. | **Picked for you:** Armory Automaton | Armory Automaton | — | — |
| `greenwarden` | Ancient Greenwarden: landfall triggers of your permanents trigger an additional time. | — | Ancient Greenwarden | — | — |
| `gyHaste` | While in your graveyard and you control a Mountain, your creatures have haste (Anger). | — | Anger | — | — |
| `holdsExile` | Exiles permanents until it leaves the battlefield (Grasp of Fate). | — | Summon: Ixion | — | — |
| `improvise` | Artifacts you control can help pay this spell's generic cost (Improvise). | **Picked for you:** Kappa Cannoneer | Kappa Cannoneer | — | — |
| `jail` | exile until an opponent becomes the monarch. Palace Jailer: exile the target until an opponent becomes the monarch. | target | Palace Jailer | — | 1 of 1 cards |
| `keepRedMana` | Leyline Tyrant: you don't lose unspent red mana as steps and phases end. | — | Leyline Tyrant | — | 1 of 1 cards |
| `keepTwo` | that player keeps two creatures and sacrifices the rest. Archfiend of Depravity: that player keeps up to two creatures and sacrifices the rest. | up-to choice (keep) | Archfiend of Depravity | — | — |
| `kicker` | Kicker cost: an optional extra cost when casting. | kicked or not | Blood-Sport Champion | — | — |
| `kujataFire` | discard a card, draw two; each opponent takes damage equal to the discarded card's mana value. Discard a card, draw two; damage equal to the discarded card's mana value to each opponent. | discard choice | Summon: Kujata | — | — |
| `landDig` | reveal until a land, put it onto the battlefield tapped. Reveal until a land: it enters tapped, the rest go to the bottom. | — | Clifftop Lookout | — | — |
| `landfallDamage` | 1 damage to any target (2 if that land is a Mountain). n damage to any target, plus `bonus` if the subject land is a Mountain (Akoum Hellkite). | target | Akoum Hellkite | — | — |
| `landsFromGy` | Its controller may play lands from their graveyard (Conduit of Worlds). | play it from the graveyard or not | Ancient Greenwarden | — | — |
| `landsFromTop` | You may play lands from the top of your library (Augur of Autumn). | play the top land or not | Augur of Autumn | — | — |
| `lieutenant` | Gets this while you control your commander. | — | Tyrant's Familiar | — | — |
| `lifeBonus` | Each time you would gain life, you gain this much more. | — | Angel of Vitality | — | — |
| `loam` | target player shuffles any number of cards from their graveyard into their library. The target player shuffles any number of cards from their graveyard into their library, chosen. | target; up-to choice (shuffleIn) | Loaming Shaman | — | — |
| `magusRandom` | at random: three +1/+1 counters on a creature; or a shield counter and 3 life; or this fights up to one creature. Summon: Magus Sisters: one of three modes at random (three counters, shield and 3 life, or fight). | up-to choice (fight) | Summon: Magus Sisters | — | — |
| `mogCopyOn` | noncreature spells this turn copy a token you control. Good King Mog XII, II and III: noncreature spells you cast this turn copy a non-Saga token you control. | **Picked for you:** Summon: Good King Mog XII | Summon: Good King Mog XII | — | 1 of 1 cards |
| `monstrousKeywords` | Has these keywords while monstrous (Fleecemane Lion). | — | Fleecemane Lion | — | — |
| `moveCountersOut` | move +1/+1 counters from this onto other creatures. Move +1/+1 counters from the source onto other creatures, one each, chosen by its controller (Forgotten Ancient). | up-to choice (move) | Forgotten Ancient | — | — |
| `myriad` | token copies attack each other opponent. For each opponent other than the defender, a token copy attacks that player; exiled at end of combat. | **Picked for you:** Goldlust Triad | Goldlust Triad | — | — |
| `noBlockBest` | up to 3 opposing creatures can't block this turn. Up to `count` opposing creatures can't block this turn, the engine's pick. | up-to choice | Summon: Kujata | — | — |
| `noCastBefore` | Cannot be cast during your first n-1 turns. | — | Serra Avenger | — | — |
| `onDragonTargeted` | A Dragon you control that an opponent's spell or ability targets: that player takes this much damage. | — | Thunderbreak Regent | — | — |
| `oozeEat` | exile a card from a graveyard (creature: +1/+1 counter and 1 life). Exile the target graveyard card; a creature card gives this a counter and you 1 life. | target | Scavenging Ooze | — | — |
| `oppDraw` | each opponent draws 1. Each other player draws n cards. | — | Scrawling Crawler | — | — |
| `payXDamage` | you may pay {X}{R}: X damage to any target. You may pay {X}{R}: X damage to the target (Flameblast Dragon). | target; up-to choice (payX) | Flameblast Dragon | Flameblast Dragon's X | — |
| `planetKiller` | a +1/+1 counter here for each land that player controls. A +1/+1 counter on the source for each land the damaged player controls. | — | Planet Killer | — | — |
| `playerHexproof` | You have hexproof. | — | Metropolis Reformer | — | — |
| `preventCombat` | All combat damage that would be dealt to this is prevented. | — | Seraph of the Sword | — | — |
| `protection` | Protection from these colours: can't be blocked, targeted or dealt combat damage by them. | — | Stormbreath Dragon | — | — |
| `punish` | 5 damage to target opponent unless they sacrifice a creature of their choice. The target opponent takes n damage unless they sacrifice a creature of their choice. | target; up-to choice (punish) | Demanding Dragon | — | — |
| `putArtifact` | put an artifact from hand onto the battlefield. You may put an artifact card from your hand onto the battlefield (the player chooses). | up-to choice (toBattlefield) | Master Transmuter | — | — |
| `putDragonAttacking` | put a Dragon from your hand onto the battlefield tapped and attacking. Put the best Dragon creature card from your hand onto the battlefield tapped and attacking. | **Picked for you:** Minion of the Mighty | Minion of the Mighty | — | — |
| `putFromHand` | you may put a permanent card with mana value up to that damage from your hand onto the battlefield. You may put a permanent card with mana value up to the trigger's X from your hand onto the battlefield (Broodcaller Scourge). | up-to choice (toBattlefield) | Broodcaller Scourge | — | — |
| `reduceByArtifactMv` | Costs {X} less, X = the total mana value of noncreature artifacts you control (Metalwork Colossus). | — | Metalwork Colossus | — | — |
| `regrowPerm` | return a permanent card to hand (to the battlefield for a Plains). Return the target nonland permanent card to hand, or to the battlefield when the land that triggered this is a Plains. | target. **Picked for you:** Emeria Shepherd | Emeria Shepherd | — | — |
| `returnSelf` | return this to the battlefield. Return the source from the graveyard to the battlefield with counters. | — | Razorlash Transmogrant | — | — |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | discard choice | Stormshriek Feral // Flush Out | — | — |
| `satyr` | reveal the top four: a land into your hand, the rest into your graveyard. Satyr Wayfinder: reveal the top four, a land into your hand, the rest into your graveyard. | up-to choice | Satyr Wayfinder | — | — |
| `scholarPlains` | search for a Plains: onto the battlefield tapped if an opponent has more lands, else to your hand. Search for a Plains card: onto the battlefield tapped if an opponent controls more lands, else into your hand (Scholar of New Horizons). | library search. **Picked for you:** Scholar of New Horizons | Scholar of New Horizons | — | 1 of 1 cards |
| `scute` | create a 1/1 Insect, or a copy of this with six or more lands. Scute Swarm: a 1/1 Insect, or a copy of the source with six or more lands. | — | Scute Swarm | — | — |
| `selfKeyword` | it gains unblockable until end of turn. The source gains a keyword until end of turn. | — | Skarrgan Hellkite | — | — |
| `singleBlockBig` | Your creatures with power 4 or greater can't be blocked by more than one creature. | — | Challenger Troll | — | — |
| `smelt` | destroy target artifact; this gets +X/+0, X is its mana value. Destroy the target artifact; the source gets +X/+0, X = its mana value (Hoard-Smelter Dragon). | target | Hoard-Smelter Dragon | — | — |
| `squad` | a token copy of this for each time squad was paid. Squad: a token copy of the source for each time its squad cost was paid (X). | — | Imperial Hullbreachers | — | — |
| `stealArtifacts` | gain control of all artifacts that player controls. Gain control of all artifacts the target player controls. | — | Hellkite Tyrant | — | — |
| `stealMuted` | gain control of it while this stays; it loses all abilities and can't attack or block. Gain control of the target while the source stays; it loses all abilities and can't attack or block (Opportunistic Dragon). | target | Opportunistic Dragon | — | — |
| `stun` | put a stun counter on this. Put a stun counter on this. | — | Pugnacious Hammerskull | — | — |
| `stunTarget` | put a stun counter on it. A stun counter on the target (Lulu). | target | Summon: Valefor | — | — |
| `surveil` | surveil 1. Look at the top n cards; each one stays or goes to the graveyard. | scry / surveil | Vanguard Seraph | — | — |
| `tapMyr` | tap any number of Myr for +X/+0 and X damage. Tap any number of your untapped Myr (the player chooses): this gets +X/+0 and deals X damage to the player or planeswalker it attacks. | up-to choice | Myr Battlesphere | Myr Battlesphere | — |
| `taxUntapped` | The attack tax applies only while this is untapped. | — | Archangel of Tithes | — | — |
| `territorial` | choose an opponent at random it didn't attack last combat: it attacks them if able, or it taps. Territorial Hellkite: choose an opponent at random it didn't attack last combat; it must attack them, or it taps. | — | Territorial Hellkite | — | — |
| `titanDraw` | draw a card for each other creature sharing a type with it, then discard a card. Draw a card for each other creature you control sharing a creature type with this; if you do, discard a card. | discard choice. **Picked for you:** Titan of Littjara | Titan of Littjara | — | — |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Metalwork Colossus | — | — |
| `topCastPowers` | `topCast` only while you control this many creatures with different powers. | — | Augur of Autumn | — | — |
| `undying` | Undying: when it dies without a +1/+1 counter, it returns with one. | — | Flayer of the Hatebound | — | — |
| `unearth` | return it from your graveyard with haste; exile it at the next end step. Unearth: return this from your graveyard with haste; exile it at the next end step or if it would leave. | — | Priest of Fell Rites | — | 1 of 1 cards |
| `valigarmandaCast` | add {R} per lore counter; cast the exiled cards with any mana. Esper Valigarmanda II-IV: add {R} per lore counter; the cards it exiled can be cast this turn with any mana. | — | Summon: Esper Valigarmanda | — | — |
| `valigarmandaExile` | exile an instant or sorcery card from each graveyard. Esper Valigarmanda I: exile an instant or sorcery card from each graveyard (kept with the Saga). | **Picked for you:** Summon: Esper Valigarmanda | Summon: Esper Valigarmanda | — | — |
| `vibranium` | create a tapped Vibranium token. Create tapped Vibranium tokens (indestructible artifacts: {T}: add {C}, not for nonartifact spells). | — | Dora Milaje Elite | — | — |
| `wardOthers` | Other artifacts you control have ward {n}. | — | Bronze Guardian | — | — |
| `wheelMay` | each player may discard their hand and draw 7. Each player may discard their hand and draw `n`; `damage` to each opponent who did. | up-to choice | Ruin Grinder | Ruin Grinder | — |
| `winGame` | with 20 or more artifacts, you win the game. You win the game (if you control this many artifacts). | — | Hellkite Tyrant | — | — |
| `yojimboTax` | until your next turn, creatures can't attack you unless their controller pays {2} each. Until your next turn, creatures can't attack you unless their controller pays {2} each (Summon: Yojimbo). | — | Summon: Yojimbo | — | — |
| `yojimboTreasure` | a Treasure for each opponent who controls a creature with power 4 or greater. A Treasure for each opponent who controls a creature with power 4 or greater. | — | Summon: Yojimbo | — | — |

### Casting, costs and card rules (22)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anthem` | Your creatures that match get a bonus while this is on the battlefield. | — | Angelic Field Marshal; Bastion Protector; Cemetery Reaper; Chief of the Foundry; Command Subadjunct (+7) | — | 3 of 12 cards |
| `anthems` | Extra static effects beyond `anthem` (a card with two lord lines). | — | Angel of Vitality; Angelic Field Marshal; Death Baron; Duskshell Crawler; Paradise Druid (+2) | — | — |
| `cantBlock` | Cannot block. | — | Carrion Feeder; Gravecrawler; Razorlash Transmogrant | — | — |
| `chooseType` | As it enters, the controller chooses a creature type or a colour. | colour or creature type on the cast screen | Metallic Mimic; Titan of Littjara | — | — |
| `chosenIsType` | The chosen creature type (`chooseType`) is one of its types too (Metallic Mimic). | — | Metallic Mimic; Titan of Littjara | — | — |
| `copyOf` | Limits and changes for entering as a copy (Deceptive Frostkite: your creatures with power 4+, a Dragon with flying too). | — | Colossal Clone Master; Deceptive Frostkite; Spark Double | — | — |
| `dynamicPT` | Power and toughness equal to a count (characteristic-defining ability). | — | Broodstar; Darksteel Juggernaut; Dungrove Elder; Master of Etherium; Psychosis Crawler (+2) | — | — |
| `enterAsCopy` | It may enter as a copy of any creature on the battlefield (Altered Ego). | up-to choice (copy): what to copy, or nothing | Altered Ego; Colossal Clone Master; Deceptive Frostkite; Spark Double | — | — |
| `entersWith` | Enters with this many counters. | — | Rampant Rejuvenator; Scholar of New Horizons | named counters | 1 of 2 cards |
| `minBlockerPower` | Can't be blocked by creatures with less power than this. | — | Cold-Blooded Crew; Steel Leaf Champion | — | — |
| `omen` | The omen half of the card, cast from hand as a sorcery and then shuffled into its owner's library. | creature or its other half on the cast screen | Hypnotic Sprite // Mesmeric Glare; Murderous Rider // Swift End; Stormshriek Feral // Flush Out; Whirlwing Stormbrood // Dynamic Soar | — | — |
| `plainSaga` | A Saga without read ahead: it starts at chapter I. Creature Sagas keep lore apart from +1/+1 counters. | — | Summon: Esper Valigarmanda; Summon: Good King Mog XII; Summon: Ixion; Summon: Kujata; Summon: Magus Sisters (+2) | — | 1 of 7 cards |
| `reduce` | Cost reduction for spells you cast that match the filter (generic mana only). | — | Dragonlord's Servant; Dragonspeaker Shaman; Etherium Sculptor; Foundry Inspector; Gagh Slinger (+3) | — | 1 of 8 cards |
| `saga` | A Saga with read ahead: chapter abilities in order. | — | Summon: Esper Valigarmanda; Summon: Good King Mog XII; Summon: Ixion; Summon: Kujata; Summon: Magus Sisters (+2) | — | 1 of 7 cards |
| `selfReduce` | This spell costs {n} less for each thing counted. | — | Broodstar; Memory Guardian; Panther Robot; Spire Golem; Thought Monitor | — | — |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Akoum Hellkite; Angel of Finality; Angel of the Ruins; Assimilation Assessor; Cemetery Reaper (+44) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip | 4 of 49 cards |
| `topCast` | You may cast creature spells matching this from the top of your library; they gain haste (Thundermane Dragon). | cast it from the library or not | Augur of Autumn; Thundermane Dragon | — | — |
| `uncounterable` | Can't be countered. | — | Altered Ego; Carnage Tyrant | — | — |
| `ward` | Ward {n}: opposing spells and abilities that target this need n extra generic mana. | — | Bronze Guardian; Hulking Raptor; Kappa Cannoneer | — | — |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Altered Ego; Imperial Hullbreachers; Shivan Devastator; Walking Ballista | — | — |
| `xCounters` | Permanent enters with X +1/+1 counters. | — | Altered Ego; Shivan Devastator; Walking Ballista | — | — |
| `xTimes` | {X}{X}: X is paid this many times (Walking Ballista). | — | Imperial Hullbreachers; Walking Ballista | — | — |

### Effects (33)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addPool` | add {G}{G}. Add mana to your pool; `allTurn`: it stays until end of turn. | — | Hulking Raptor; Savage Ventmaw | — | — |
| `counters` | +1 counter | target. **Picked for you:** Forgotten Ancient; Taurean Mauler | Carrion Feeder; Champion of the Perished; Chasm Skulker; Cold-Blooded Crew; Duskshell Crawler (+14) | — | — |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Loyal Guardian; Steel Overseer; Summon: Good King Mog XII | — | 1 of 3 cards |
| `countersSelf` | +1 counter on this. +1/+1 counters on the source, whatever the ability targets. | — | Ingenious Smith; Skarrgan Hellkite; Tribble Cluster | — | — |
| `damage` | deal 1 damage | target | Flayer of the Hatebound; Glorybringer; Scourge of Valkas; Tyrant's Familiar; Vengeful Ancestor (+1) | Lightning Bolt in an upkeep | — |
| `destroy` | destroy | target | Hatut Zeraze Strike Force; Meteor Golem; Murderous Rider // Swift End; Scrapshooter; Thrashing Brontodon | — | — |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | Sunblast Angel; Whiptongue Hydra | — | — |
| `draw` | Draw cards. | **Picked for you:** Solemn Simulacrum; Drumhunter; Fathom Mage; Garruk's Packleader; Puresteel Paladin | Archmage Emeritus; Baleful Strix; Beast Whisperer; Co-Option Adjutant; Cryptbreaker (+24) | — | 2 of 29 cards |
| `exile` | exile | target | Angel of the Ruins; Summon: Yojimbo | — | — |
| `extraCombat` | an additional combat phase follows. After this combat there is an additional combat phase. | — | Hellkite Charger; Scourge of the Throne | — | — |
| `gain` | gain 0 life | — | Bishop of Wings; Dazzling Angel; Elder Gargaroth; Inspiring Overseer; Mire Triton (+2) | — | — |
| `gainToughness` | gain life equal to its toughness. Gain life equal to the toughness of the creature that triggered this. | — | Righteous Valkyrie; Verdant Sun's Avatar | — | — |
| `impulse` | exile the top 1 card; you may play them this turn. Exile the top n cards face up; you may play them until the end of this turn ('turn'), your next turn ('next'). `burn`: at the end step, n damage per card still exiled. | play the cards or not | Dream Pillager; Parapet Thrasher; Professional Face-Breaker | — | — |
| `investigate` | investigate 1 | — | Angelic Sleuth; Merchant of Truth; Tireless Tracker; Wojek Investigator | — | — |
| `lose` | lose 3 life | target | Cryptbreaker; Firespitter Whelp; Gagh Slinger; Graveborn Muse; Hive Mind Coprocessor (+6) | — | 2 of 11 cards |
| `mill` | mill 3 | — | Mire Triton; Stitcher's Supplier; Undead Butler | — | — |
| `monarch` | become the monarch | — | Palace Jailer; Skyline Despot | — | 1 of 2 cards |
| `monstrosity` | monstrosity 1. Monstrosity n: if the source isn't monstrous, n +1/+1 counters and it becomes monstrous; otherwise the rest of the ability does nothing. | — | Fleecemane Lion; Stormbreath Dragon | — | — |
| `pass` | do nothing. Do nothing (the "no" option of a choice). | — | Combat Celebrant; Hive Mind Coprocessor | — | 2 of 2 cards |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Combat Celebrant; Elder Gargaroth; Hive Mind Coprocessor; Parapet Thrasher; Skarrgan Hellkite | Parapet Thrasher's mode | 2 of 5 cards |
| `poolAny` | add 1 mana in any combination of colours. Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). | colour on the ability; up-to choice | Lotus Cobra; Qo'noS Quartermaster | — | — |
| `proliferate` | add a counter to each permanent you control that has one. Add a counter to each of your permanents that has one. | **Picked for you:** Grateful Apparition; Norn's Choirmaster | Grateful Apparition; Norn's Choirmaster | — | 1 of 2 cards |
| `pump` | +1/+0 until end of turn | target | Ferocious Colonist; Furnace Whelp; Giant Space Amoeba; Helitrooper; Kappa Cannoneer (+6) | — | — |
| `pumpAll` | your creatures gain haste until end of turn | — | Blood-Sport Champion; Chocobo Knights; Dora Milaje Elite; Gnarling Targ; Imperial Hullbreachers (+4) | — | — |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | library search | Angel of the Ruins; Cold-Blooded Crew; Rampant Rejuvenator; Reconnaissance Partition; Ruin Grinder (+2) | Ash Barrens landcycling | — |
| `reanimate` | reanimate | target | Loyal Retainers; Priest of Fell Rites; Sepulchral Primordial; Sun Titan | — | 1 of 4 cards |
| `regrow` | return creature to hand | target | Eternal Taskmaster; Lord of the Undead; Myr Retriever; Undead Butler | — | — |
| `supportUpTo` | a +1/+1 counter on each of up to 2 creatures. "Put a +1/+1 counter on each of up to N target creatures" / support N: the controller chooses (own: only creatures they control; other: not the source). | up-to choice | Generous Patron; Summon: Ixion | — | — |
| `sweep` | 13 damage to each creature. Damage to every matching creature (and optionally each opponent). | — | Harbinger of the Hunt; Thundermaw Hellkite | — | — |
| `token` | make 1 1/2 Spider | target | Bishop of Wings; Cemetery Reaper; Cha'DIch Investigator; Chasm Skulker; Cryptbreaker (+17) | — | 2 of 22 cards |
| `treasure` | make 1 Treasure | — | Goldlust Triad; Pitiless Plunderer; Professional Face-Breaker; Rapacious Dragon | — | — |
| `untapAttackers` | untap all attacking creatures. Untap all attacking creatures. | — | Hellkite Charger; Scourge of the Throne | — | — |
| `wheel` | each player discards their hand, then draws seven cards. Each player discards their hand, then draws seven cards. | — | Dragon Mage; Runehorn Hellkite | — | — |

### Triggers (33)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anyDies` (trigger) | When it or another matching creature dies. | — | Bishop of Wings; Headless Rider; Luminous Broodmoth; Merchant of Truth; Midnight Reaper (+4) | — | — |
| `anyEtb` (trigger) | Any creature enters, whoever controls it. | — | Noxious Ghoul | — | — |
| `attacks` (trigger) | When it attacks. | — | Armory Automaton; Assimilation Assessor; Combat Celebrant; Elder Gargaroth; Eternal Taskmaster (+21) | Flameblast Dragon's X, Myr Battlesphere | 1 of 26 cards |
| `blocks` (trigger) | This creature blocks. | — | Elder Gargaroth | — | — |
| `cast` (trigger) | When a matching spell is cast. | — | Archmage Emeritus; Beast Whisperer; Diregraf Colossus; Firespitter Whelp; Forgotten Ancient (+7) | — | — |
| `combatDamage` (trigger) | When it (or a matching creature) deals combat damage to a player. | — | Broodcaller Scourge; Co-Option Adjutant; Curious Altisaur; Dragon Mage; Dream Pillager (+11) | Parapet Thrasher's mode | 3 of 16 cards |
| `combatStart` (trigger) | The beginning of combat (yours, or every player's with who: 'any'). | — | Loyal Guardian; Territorial Hellkite; Tribble Cluster | — | — |
| `countersAdded` (trigger) | One or more +1/+1 counters are put on this permanent. | — | Exemplar of Light; Fathom Mage | — | — |
| `creatureAttacks` (trigger) | A creature you control (matching the filter) attacks. | — | Norn's Choirmaster; Utvara Hellkite | — | — |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Bishop of Wings; Champion of the Perished; Dazzling Angel; Fathom Mage; Garruk's Packleader (+6) | — | — |
| `dealtDamage` (trigger) | This permanent is dealt damage. | — | Metropolis Reformer; Ripjaw Raptor | — | — |
| `dies` (trigger) | When it dies. | — | Chasm Skulker; Leyline Tyrant; Murderous Rider // Swift End; Myr Retriever; Nesting Dragon (+7) | — | 1 of 12 cards |
| `endStep` (trigger) | At the beginning of your end step. | — | Archfiend of Depravity; Drumhunter | — | — |
| `etb` (trigger) | When it enters. | — | Angel of Finality; Angel of the Ruins; Armory Automaton; Assimilation Assessor; Baleful Strix (+46) | Misleading Signpost | 1 of 51 cards |
| `firstMain` (trigger) | The beginning of your first (precombat) main phase only (Black Market Connections). | — | Hulking Raptor | — | — |
| `goadedAttacks` (trigger) | A goaded creature attacks (preTarget: its controller; Vengeful Ancestor, any controller's). | — | Vengeful Ancestor | — | — |
| `gyEnter` (trigger) | A creature enters the battlefield from your graveyard, or cast from it (subject: that creature). | — | Flayer of the Hatebound | — | — |
| `landfall` (trigger) | When a land you control enters. | — | Akoum Hellkite; Emeria Shepherd; Lotus Cobra; Nesting Dragon; Scute Swarm (+2) | — | — |
| `mayTarget` (trigger) | "You may" on a targeted trigger. | target or decline | Duplicant; Foe-Razer Regent; Glorybringer; Hammerhead Tyrant; Hatut Zeraze Strike Force (+2) | — | — |
| `oppDraw` (trigger) | When an opponent draws a card. | — | Scrawling Crawler | — | — |
| `otherAttack2` (trigger) | Another player attacks with two or more creatures. | — | Firemane Commando | — | — |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Eternal Taskmaster; Hellkite Charger | — | — |
| `permanentEtb` (trigger) | Any permanent (matching the filter) enters under your control. | — | Gagh Slinger; Indelicate Healer; Ingenious Smith; Kappa Cannoneer; Norn's Choirmaster | — | — |
| `permLeaves` (trigger) | Another permanent you control leaves the battlefield (filter: it had counters). | — | Angelic Sleuth | — | — |
| `perOpp` (trigger) | "For each opponent, up to one target". | one optional target per opponent | Sepulchral Primordial | — | — |
| `upkeep` (trigger) | At the beginning of your upkeep. | — | Dragonmaster Outcast; Forgotten Ancient; Graveborn Muse; Hellkite Tyrant; Scrawling Crawler (+2) | — | 1 of 7 cards |
| `youAttack` (trigger) | You attack with one or more creatures. | — | Chocobo Knights; Gnarling Targ | — | — |
| `youAttack2` (trigger) | You attack with two or more creatures. | — | Firemane Commando | — | — |
| `youCounterOpp` (trigger) | You put one or more counters on a creature you don't control (Generous Patron). | — | Generous Patron | — | — |
| `youDiscard` (trigger) | You discard one or more cards (one trigger per discard event; `landOnly`: only if a land card was among them). | — | Containment Construct | — | — |
| `youDraw` (trigger) | When you draw a card. | — | Chasm Skulker; Psychosis Crawler | — | — |
| `youGainLife` (trigger) | You gain life. | — | Exemplar of Light; Vanguard Seraph | — | — |
| `youSacrifice` (trigger) | You sacrifice a permanent (matching the filter). | — | Tireless Tracker | — | — |

### Activated ability costs and options (21)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cond` (ability) | Only while this holds. | — | Skarrgan Hellkite; Speaker of the Heavens | — | — |
| `discard` (ability) | Cost: discard this many cards. | discard choice | Cryptbreaker | — | — |
| `life` (ability) | Cost: pay this much life. | — | Priest of Fell Rites | — | 1 of 1 cards |
| `xCost` (ability) | {X} in the cost: the activator chooses X. | X on the ability | Steel Hellkite | — | — |
| `boast` | Boast: only if the source attacked this turn, once each turn. | — | Dragonkin Berserker | — | — |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Angel of the Ruins; Cold-Blooded Crew; Ruin Grinder | Ash Barrens landcycling | — |
| `exileSelf` | Cost: exile the source from your graveyard. | — | Runehorn Hellkite | — | — |
| `fromGraveyard` | Works only from the graveyard. | — | Metalwork Colossus; Priest of Fell Rites; Razorlash Transmogrant; Runehorn Hellkite | — | 1 of 4 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Angel of the Ruins; Cold-Blooded Crew; Ruin Grinder | — | — |
| `once` | Only once each turn. | — | Steel Hellkite | — | — |
| `reduceFlat` | Generic cost reduced by n when the count reaches `atLeast`. | — | Razorlash Transmogrant | — | — |
| `removeCharge` | Cost: remove this many charge counters (or other counters) from the source. | — | Reconnaissance Partition | — | — |
| `removeCounter` | Cost: remove a +1/+1 counter from the source. | — | Walking Ballista | — | — |
| `removeCounterFrom` | Cost: remove a counter from a permanent you control (nonland ones only, or any). | permanent to take the counter from | Scholar of New Horizons | — | 1 of 1 cards |
| `returnArtifact` | Cost: return an artifact you control to its owner's hand. | up-to choice (cards: costReturn) | Master Transmuter | Master Transmuter cost | — |
| `sacArtifacts` | Cost: sacrifice this many artifacts you control. | up-to choice (cards: costSac) | Metalwork Colossus | Sai's cost | — |
| `sacCreature` | Cost: sacrifice a creature (another one when `other`); its power becomes X for the effects. | creature to sacrifice | Carrion Feeder; Reclamation Specialist | — | — |
| `sacPermanent` | Cost: sacrifice a permanent you control that matches (a Treasure). | **Picked for you:** Professional Face-Breaker | Professional Face-Breaker | — | — |
| `sacrifice` | Sacrifice the source as a cost. | — | Dora Milaje Elite; Draconic Disciple; Fleshbag Marauder; Loyal Retainers; Priest of Fell Rites (+2) | greatest-power sacrifice | 1 of 7 cards |
| `tapArtifacts` | Cost: tap this many untapped artifacts you control (summoning sickness does not matter). | up-to choice (cards: costTap) | Shimmer Dragon; Whirler Rogue | Whirler Rogue's cost | — |
| `tapFilter` | Cost: tap this many untapped creatures that match (summoning sickness does not matter). | up-to choice (cards: costTap) | Cryptbreaker | — | — |

### Keywords (16)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `changeling` | Changeling: this card is every creature type. | — | Taurean Mauler | — | — |
| `deathtouch` | Keyword ability; automatic. | — | Baleful Strix; Blood-Sport Champion; Grave Titan; Liliana's Reaver; Mire Triton | — | — |
| `doubleStrike` | Keyword ability; automatic. | — | Bronze Guardian; Ferocious Colonist; Terror of Mount Velus | — | — |
| `firstStrike` | Keyword ability; automatic. | — | Combustible Gearhulk; Dora Milaje Elite; Dragonkin Berserker; Norn's Choirmaster; Summon: Ixion | — | — |
| `flash` | Keyword ability; automatic. | — | Herald of Eternal Dawn; Research Thief; Shimmer Myr; Torrential Gearhulk; Whirlwing Stormbrood // Dynamic Soar | — | — |
| `flying` | Keyword ability; automatic. | — | Akoum Hellkite; Angel of Finality; Angel of the Ruins; Angel of Vitality; Angelic Field Marshal (+84) | — | 3 of 89 cards |
| `haste` | Keyword ability; automatic. | — | Anger; Glorybringer; Hellkite Charger; Shivan Devastator; Stormbreath Dragon (+7) | — | — |
| `hexproof` | Keyword ability; automatic. | — | Carnage Tyrant; Dungrove Elder | — | — |
| `indestructible` | Keyword ability; automatic. | — | Darksteel Juggernaut; Planet Killer | — | — |
| `intimidate` | Can't be blocked except by artifact creatures and/or creatures that share a colour with it. | — | Sepulchral Primordial | — | — |
| `lifelink` | Keyword ability; automatic. | — | Murderous Rider // Swift End; Speaker of the Heavens; Summon: Good King Mog XII | — | 1 of 3 cards |
| `menace` | Keyword ability; automatic. | — | Galvanizing Tenor; Minion of the Mighty; Professional Face-Breaker; Qo'noS Quartermaster; Ruin Grinder | — | — |
| `mustAttack` | Attacks each combat if able. | — | Darksteel Juggernaut; Planet Killer | — | — |
| `reach` | Keyword ability; automatic. | — | Ancient Greenwarden; Clifftop Lookout; Curious Altisaur; Elder Gargaroth; Panther Robot (+2) | — | — |
| `trample` | Keyword ability; automatic. | — | Carnage Tyrant; Elder Gargaroth; Gnarling Targ; Hellkite Tyrant; Loyal Guardian (+5) | — | — |
| `vigilance` | Keyword ability; automatic. | — | Curious Altisaur; Elder Gargaroth; Metropolis Reformer; Segovian Angel; Serra Avenger (+5) | — | — |

## 4. Every creature (255)

| Card | Printed abilities | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|---|
| Akoum Hellkite | Flying / Landfall — Whenever a land you control enters, this creature deals 1 damage to any target. If that land is a Mountain, this creature deals 2 damage instead. | `flying`, `landfallDamage`, `landfall` (trigger), `target` | — | — | — |
| Altered Ego | This spell can't be countered. / You may have this creature enter as a copy of any creature on the battlefield, except it enters with X additional +1/+1 counters on it. | `enterAsCopy`, `uncounterable`, `xCost`, `xCounters` | — | — | — |
| Ambulatory Reactor | Artifact creatures you control have "{T}: Add {C}. Spend this mana only to cast an artifact spell or activate an ability of an artifact source." | `artifactCreatureMana` | — | — | — |
| Ancient Greenwarden | Reach / You may play lands from your graveyard. / If a land entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time. | `greenwarden`, `reach`, `landsFromGy` | — | — | — |
| Angel of Finality | Flying / When this creature enters, exile target player's graveyard. | `exileGraveyard`, `flying`, `etb` (trigger), `target` | — | — | — |
| Angel of the Ruins | Flying / When this creature enters, exile up to two target artifacts and/or enchantments. / Plainscycling {2} | `cycling`, `exile`, `exileExtra`, `fromHand`, `flying`, `ramp`, `etb` (trigger), `target` | — | Angel of the Ruins | — |
| Angel of Vitality | Flying / If you would gain life, you gain that much life plus 1 instead. / This creature gets +2/+2 as long as you have 25 or more life. | `anthems`, `flying`, `lifeBonus` | — | — | — |
| Angelic Field Marshal | Flying / Lieutenant — As long as you control your commander, this creature gets +2/+2 and creatures you control have vigilance. | `anthem`, `anthems`, `flying` | — | — | — |
| Angelic Sleuth | Flying / Whenever another permanent you control leaves the battlefield, if it had counters on it, investigate. | `investigate`, `flying`, `permLeaves` (trigger) | — | — | — |
| Anger | Haste / As long as this card is in your graveyard and you control a Mountain, creatures you control have haste. | `gyHaste`, `haste` | — | — | — |
| Archangel of Tithes | Flying / As long as this creature is untapped, creatures can't attack you or planeswalkers you control unless their controller pays {1} for each of those creatures. / As long as this creature is attacking, creatures can't block unless their controller pays {1} for each of those creatures. | `attackTax`, `blockTax`, `flying`, `taxUntapped` | — | — | — |
| Archfiend of Depravity | Flying / At the beginning of each opponent's end step, that player chooses up to two creatures they control, then sacrifices the rest. | `flying`, `keepTwo`, `endStep` (trigger) | — | — | — |
| Archmage Emeritus | Magecraft — Whenever you cast or copy an instant or sorcery spell, draw a card. | `draw`, `cast` (trigger) | — | — | — |
| Armory Automaton | Whenever this creature enters or attacks, you may attach any number of target Equipment to it. | `grabEquipment`, `attacks` (trigger), `etb` (trigger) | Yes | — | — |
| Assimilation Assessor | When this creature enters, exile target opponent's graveyard. / Whenever this creature attacks, assimilate a creature card exiled with it. | `assessorAssimilate`, `assessorExile`, `attacks` (trigger), `etb` (trigger), `target` | — | — | — |
| Augur of Autumn | You may look at the top card of your library any time. / You may play lands from the top of your library. / Coven — As long as you control three or more creatures with different powers, you may cast creature spells from the top of your library. | `landsFromTop`, `topCast`, `topCastPowers` | — | — | — |
| Baleful Strix | Flying, deathtouch / When this creature enters, draw a card. | `draw`, `deathtouch`, `flying`, `etb` (trigger) | — | — | — |
| Bane of Progress | When this creature enters, destroy all artifacts and enchantments. Put a +1/+1 counter on this creature for each permanent destroyed this way. | `destroyAllTypes`, `etb` (trigger) | — | — | — |
| Bastion Protector | Commander creatures you control get +2/+2 and have indestructible. | `anthem` | — | — | Yes |
| Beast Whisperer | Whenever you cast a creature spell, draw a card. | `draw`, `cast` (trigger) | — | — | — |
| Birds of Paradise | Flying / {T}: Add one mana of any color. | `flying` | — | — | — |
| Bishop of Wings | Whenever an Angel you control enters, you gain 4 life. / Whenever an Angel you control dies, create a 1/1 white Spirit creature token with flying. | `gain`, `anyDies` (trigger), `creatureEtb` (trigger), `token` | — | — | — |
| Blood-Sport Champion | Kicker {2} / Deathtouch / When this creature enters, if it was kicked, other creatures you control gain deathtouch until end of turn. | `deathtouch`, `kicker`, `pumpAll`, `etb` (trigger) | — | — | — |
| Bronze Guardian | Double strike / Ward {2} / Other artifacts you control have ward {2}. / Bronze Guardian's power is equal to the number of artifacts you control. | `dynamicPower`, `doubleStrike`, `ward`, `wardOthers` | — | — | — |
| Broodcaller Scourge | Flying / Whenever one or more Dragons you control deal combat damage to a player, you may put a permanent card with mana value less than or equal to that damage from your hand onto the battlefield. | `flying`, `putFromHand`, `combatDamage` (trigger) | — | — | — |
| Broodstar | Affinity for artifacts / Flying / Broodstar's power and toughness are each equal to the number of artifacts you control. | `dynamicPT`, `flying`, `selfReduce` | — | — | — |
| Carnage Tyrant | This spell can't be countered. / Trample, hexproof | `hexproof`, `trample`, `uncounterable` | — | — | — |
| Carrion Feeder | This creature can't block. / Sacrifice a creature: Put a +1/+1 counter on this creature. | `cantBlock`, `counters`, `sacCreature` | — | — | — |
| Cemetery Reaper | Other Zombie creatures you control get +1/+1. / {2}{B}, {T}: Exile target creature card from a graveyard. Create a 2/2 black Zombie creature token. | `anthem`, `exileCard`, `target`, `token` | — | — | Yes |
| Cha'DIch Investigator | When this creature enters, create a 2/1 red Klingon Warrior creature token with haste. | `etb` (trigger), `token` | — | — | — |
| Challenger Troll | Each creature you control with power 4 or greater can't be blocked by more than one creature. | `singleBlockBig` | — | — | — |
| Champion of the Perished | Whenever another Zombie you control enters, put a +1/+1 counter on this creature. | `counters`, `creatureEtb` (trigger) | — | — | — |
| Chasm Skulker | Whenever you draw a card, put a +1/+1 counter on this creature. / When this creature dies, create X 1/1 blue Squid creature tokens with islandwalk, where X is the number of +1/+1 counters on this creature. | `counters`, `dies` (trigger), `youDraw` (trigger), `token` | — | — | — |
| Chief of the Foundry | Other artifact creatures you control get +1/+1. | `anthem` | — | — | — |
| Chocobo Knights | Whenever you attack, creatures you control with counters on them gain double strike until end of turn. | `pumpAll`, `youAttack` (trigger) | — | — | — |
| Clifftop Lookout | Reach / When this creature enters, reveal cards from the top of your library until you reveal a land card. Put that card onto the battlefield tapped and the rest on the bottom of your library in a random order. | `reach`, `landDig`, `etb` (trigger) | — | — | — |
| Co-Option Adjutant | Artifact creatures you control have "Whenever this creature deals combat damage to a player, draw a card." | `draw`, `combatDamage` (trigger) | — | — | — |
| Cold-Blooded Crew | When this creature enters, put two +1/+1 counters on target creature. / This creature can't be blocked by creatures with power 2 or less. / Basic landcycling {2} | `counters`, `cycling`, `fromHand`, `minBlockerPower`, `ramp`, `etb` (trigger), `target` | — | — | — |
| Colossal Clone Master | Strange new worlds — You may have this creature enter as a copy of any creature on the battlefield, except it isn't legendary and it has "This creature's power and toughness are each equal to the number of differently named lands you control." | `copyOf`, `enterAsCopy` | — | — | — |
| Combat Celebrant | If this creature hasn't been exerted this turn, you may exert it as it attacks. When you do, untap all other creatures you control and after this phase, there is an additional combat phase. | `celebrant`, `pass`, `pickOne`, `attacks` (trigger) | — | — | Yes |
| Combustible Gearhulk | First strike / When this creature enters, target opponent may have you draw three cards. If the player doesn't, you mill three cards, then this creature deals damage to that player equal to the total mana value of those cards. | `gearhulk`, `firstStrike`, `etb` (trigger), `target` | — | — | — |
| Command Subadjunct | Artifact creatures you control have vigilance. | `anthem` | — | — | — |
| Containment Construct | Whenever you discard a card, you may exile that card from your graveyard. If you do, you may play that card this turn. | `exileDiscarded`, `youDiscard` (trigger) | Yes | — | — |
| Cryptbreaker | {1}{B}, {T}, Discard a card: Create a 2/2 black Zombie creature token. / Tap three untapped Zombies you control: You draw a card and lose 1 life. | `discard` (ability), `draw`, `lose`, `tapFilter`, `token` | — | — | — |
| Curious Altisaur | Reach, vigilance / Whenever a Dinosaur you control deals combat damage to a player, draw a card. | `draw`, `reach`, `vigilance`, `combatDamage` (trigger) | — | — | — |
| Darksteel Juggernaut | Indestructible / Darksteel Juggernaut's power and toughness are each equal to the number of artifacts you control. / This creature attacks each combat if able. | `dynamicPT`, `indestructible`, `mustAttack` | — | — | — |
| Dazzling Angel | Flying / Whenever another creature you control enters, you gain 1 life. | `gain`, `flying`, `creatureEtb` (trigger) | — | — | — |
| Death Baron | Skeletons you control and other Zombies you control get +1/+1 and have deathtouch. | `anthems` | — | — | — |
| Deceptive Frostkite | Flying / You may have this creature enter as a copy of a creature you control with power 4 or greater, except it's a Dragon in addition to its other types and it has flying. | `copyOf`, `enterAsCopy`, `flying` | — | — | — |
| Demanding Dragon | Flying / When this creature enters, it deals 5 damage to target opponent unless that player sacrifices a creature of their choice. | `flying`, `punish`, `etb` (trigger), `target` | — | — | — |
| Diregraf Colossus | This creature enters with a +1/+1 counter on it for each Zombie card in your graveyard. / Whenever you cast a Zombie spell, create a tapped 2/2 black Zombie creature token. | `entersCounters`, `cast` (trigger), `token` | — | — | — |
| Dora Milaje Elite | First strike / When this creature enters, if an opponent controls more lands than you, create a tapped Vibranium token. / Sacrifice this creature: Legendary permanents you control gain indestructible until end of turn. | `firstStrike`, `pumpAll`, `sacrifice`, `etb` (trigger), `vibranium` | — | — | — |
| Draconic Disciple | {T}: Add one mana of any color. / {7}, {T}, Sacrifice this creature: Create a 5/5 red Dragon creature token with flying. | `sacrifice`, `token` | — | — | — |
| Dragon Mage | Flying / Whenever this creature deals combat damage to a player, each player discards their hand, then draws seven cards. | `flying`, `combatDamage` (trigger), `wheel` | — | — | — |
| Dragonkin Berserker | First strike / Boast abilities you activate cost {1} less to activate for each Dragon you control. / Boast — {4}{R}: Create a 5/5 red Dragon creature token with flying. | `boast`, `boastDiscount`, `firstStrike`, `token` | — | — | — |
| Dragonlord's Servant | Dragon spells you cast cost {1} less to cast. | `reduce` | — | — | — |
| Dragonmaster Outcast | At the beginning of your upkeep, if you control six or more lands, create a 5/5 red Dragon creature token with flying. | `upkeep` (trigger), `token` | — | — | — |
| Dragonspeaker Shaman | Dragon spells you cast cost {2} less to cast. | `reduce` | — | — | — |
| Dream Pillager | Flying / Whenever this creature deals combat damage to a player, exile that many cards from the top of your library. Until end of turn, you may cast spells from among those exiled cards. | `impulse`, `flying`, `combatDamage` (trigger) | — | — | — |
| Drumhunter | At the beginning of your end step, if you control a creature with power 5 or greater, you may draw a card. / {T}: Add {C}. | `draw`, `endStep` (trigger) | Yes | — | — |
| Dungrove Elder | Hexproof / Dungrove Elder's power and toughness are each equal to the number of Forests you control. | `dynamicPT`, `hexproof` | — | — | — |
| Duplicant | Imprint — When this creature enters, you may exile target nontoken creature. / As long as a card exiled with this creature is a creature card, this creature has the power, toughness, and creature types of the last creature card exiled with it. It's still a Shapeshifter. | `duplicate`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Duskshell Crawler | When this creature enters, put a +1/+1 counter on target creature. / Each creature you control with a +1/+1 counter on it has trample. | `anthems`, `counters`, `etb` (trigger), `target` | — | — | — |
| Elder Gargaroth | Reach, vigilance, trample / Whenever this creature attacks or blocks, choose one — / • Create a 3/3 green Beast creature token. / • You gain 3 life. / • Draw a card. | `draw`, `gain`, `reach`, `trample`, `vigilance`, `pickOne`, `attacks` (trigger), `blocks` (trigger), `token` | — | — | — |
| Elvish Mystic | {T}: Add {G}. | — | — | — | — |
| Emeria Shepherd | Flying / Landfall — Whenever a land you control enters, you may return target nonland permanent card from your graveyard to your hand. If that land is a Plains, you may return that nonland permanent card to the battlefield instead. | `flying`, `regrowPerm`, `landfall` (trigger), `target` | Yes | — | — |
| Eternal Taskmaster | This creature enters tapped. / Whenever this creature attacks, you may pay {2}{B}. If you do, return target creature card from your graveyard to your hand. | `entersTapped`, `regrow`, `attacks` (trigger), `pay` (trigger), `target` | — | — | — |
| Etherium Sculptor | Artifact spells you cast cost {1} less to cast. | `reduce` | — | — | — |
| Exemplar of Light | Flying / Whenever you gain life, put a +1/+1 counter on this creature. / Whenever you put one or more +1/+1 counters on this creature, draw a card. This ability triggers only once each turn. | `counters`, `draw`, `flying`, `countersAdded` (trigger), `youGainLife` (trigger) | — | — | — |
| Extraction Integrant | Artifact creatures you control have menace and "Whenever a creature blocks this creature, that creature gets -1/-1 until end of turn." | `anthem`, `blockShrink` | — | — | — |
| Fathom Mage | Evolve / Whenever a +1/+1 counter is put on this creature, you may draw a card. | `counters`, `draw`, `countersAdded` (trigger), `creatureEtb` (trigger) | Yes | — | — |
| Ferocious Colonist | Double strike / Melee | `doubleStrike`, `pump`, `attacks` (trigger) | — | — | — |
| Firemane Commando | Flying / Whenever you attack with two or more creatures, draw a card. / Whenever another player attacks with two or more creatures, they draw a card if none of those creatures attacked you. | `draw`, `flying`, `otherAttack2` (trigger), `youAttack2` (trigger) | — | — | — |
| Firespitter Whelp | Flying / Whenever you cast a noncreature or Dragon spell, this creature deals 1 damage to each opponent. | `flying`, `lose`, `cast` (trigger) | — | — | — |
| Flameblast Dragon | Flying / Whenever this creature attacks, you may pay {X}{R}. If you do, it deals X damage to any target. | `flying`, `payXDamage`, `attacks` (trigger), `target` | — | Flameblast Dragon's X | — |
| Flayer of the Hatebound | Undying / Whenever this creature or another creature enters from your graveyard, that creature deals damage equal to its power to any target. | `damage`, `gyEnter` (trigger), `target`, `undying` | — | — | — |
| Fleecemane Lion | {3}{G}{W}: Monstrosity 1. / As long as this creature is monstrous, it has hexproof and indestructible. | `monstrosity`, `monstrousKeywords` | — | — | — |
| Fleshbag Marauder | When this creature enters, each player sacrifices a creature of their choice. | `sacrifice`, `etb` (trigger) | — | — | — |
| Foe-Razer Regent | Flying / When this creature enters, you may have it fight target creature you don't control. / Whenever a creature you control fights, put two +1/+1 counters on it at the beginning of the next end step. | `fightBonus`, `fightTarget`, `flying`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Forgotten Ancient | Whenever a player casts a spell, you may put a +1/+1 counter on this creature. / At the beginning of your upkeep, you may move any number of +1/+1 counters from this creature onto other creatures. | `counters`, `moveCountersOut`, `cast` (trigger), `upkeep` (trigger) | Yes | — | — |
| Foundry Inspector | Artifact spells you cast cost {1} less to cast. | `reduce` | — | — | — |
| Furnace Whelp | Flying / {R}: This creature gets +1/+0 until end of turn. | `flying`, `pump` | — | — | — |
| Fyndhorn Elves | {T}: Add {G}. | — | — | — | — |
| Gagh Slinger | Klingon spells and Warrior spells you cast cost {1} less to cast. / Whenever another Klingon or Warrior you control enters, this creature deals 1 damage to each opponent. | `lose`, `reduce`, `permanentEtb` (trigger) | — | — | — |
| Galvanizing Tenor | Menace / Battlefront — Whenever this creature attacks, goad up to X target creatures, where X is the number of opponents you attacked this turn. | `goadUpTo`, `menace`, `attacks` (trigger) | — | — | — |
| Garruk's Packleader | Whenever another creature you control with power 3 or greater enters, you may draw a card. | `draw`, `creatureEtb` (trigger) | Yes | — | — |
| Generous Patron | When this creature enters, support 2. / Whenever you put one or more counters on a creature you don't control, draw a card. | `draw`, `supportUpTo`, `etb` (trigger), `youCounterOpp` (trigger) | — | — | — |
| Giant Space Amoeba | Flying / Whenever this creature attacks, target creature defending player controls gets -3/-0 until end of turn, then create a token that's a copy of this creature. | `copySelf`, `flying`, `pump`, `attacks` (trigger), `target` | — | — | — |
| Gigantosaurus | — | — | — | — | — |
| Glorybringer | Flying, haste / You may exert this creature as it attacks. When you do, it deals 4 damage to target non-Dragon creature an opponent controls. | `damage`, `exertSelf`, `flying`, `haste`, `attacks` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Gnarling Targ | Trample / Whenever you attack, Klingons and Warriors you control get +2/+0 and gain trample until end of turn. | `trample`, `pumpAll`, `youAttack` (trigger) | — | — | — |
| Goldlust Triad | Flying / Myriad / Whenever this creature deals combat damage to a player, create a Treasure token. | `flying`, `myriad`, `attacks` (trigger), `combatDamage` (trigger), `treasure` | Yes | — | — |
| Grateful Apparition | Flying / Whenever this creature deals combat damage to a player or planeswalker, proliferate. | `flying`, `proliferate`, `combatDamage` (trigger) | Yes | — | Yes |
| Grave Titan | Deathtouch / Whenever this creature enters or attacks, create two 2/2 black Zombie creature tokens. | `deathtouch`, `attacks` (trigger), `etb` (trigger), `token` | — | — | — |
| Graveborn Muse | At the beginning of your upkeep, you draw X cards and lose X life, where X is the number of Zombies you control. | `draw`, `lose`, `upkeep` (trigger) | — | — | Yes |
| Gravecrawler | This creature can't block. / You may cast this card from your graveyard as long as you control a Zombie. | `cantBlock`, `castFromGy` | — | — | — |
| Gray Merchant of Asphodel | When this creature enters, each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way. | `drain`, `etb` (trigger) | — | — | — |
| Gyre Sage | Evolve / {T}: Add {G} for each +1/+1 counter on this creature. | `counters`, `creatureEtb` (trigger) | — | — | — |
| Hammerhead Tyrant | Flying / Whenever you cast a spell, return up to one target nonland permanent an opponent controls with mana value less than or equal to that spell's mana value to its owner's hand. | `bounce`, `flying`, `cast` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Harbinger of the Hunt | Flying / {2}{R}: This creature deals 1 damage to each creature without flying. / {2}{G}: This creature deals 1 damage to each other creature with flying. | `flying`, `sweep` | — | — | — |
| Hatut Zeraze Strike Force | When you cast this spell, copy it for each time you've cast your commander from the command zone this game. / When this creature enters, destroy up to one target artifact or enchantment. | `copyPerCommanderCast`, `destroy`, `cast` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Headless Rider | Whenever this creature or another nontoken Zombie you control dies, create a 2/2 black Zombie creature token. | `anyDies` (trigger), `token` | — | — | — |
| Helitrooper | Flying / Whenever this creature attacks, another target attacking creature gains flying until end of turn. / Equip abilities you activate that target this creature cost {2} less to activate. | `equipDiscount`, `flying`, `pump`, `attacks` (trigger), `target` | — | Helitrooper's free Equip | — |
| Hellkite Charger | Flying, haste / Whenever this creature attacks, you may pay {5}{R}{R}. If you do, untap all attacking creatures and after this phase, there is an additional combat phase. | `extraCombat`, `flying`, `haste`, `attacks` (trigger), `pay` (trigger), `untapAttackers` | — | — | — |
| Hellkite Courser | Flying / When this creature enters, you may put a commander you own from the command zone onto the battlefield. It gains haste. Return it to the command zone at the beginning of the next end step. | `courser`, `flying`, `etb` (trigger) | — | — | — |
| Hellkite Tyrant | Flying, trample / Whenever this creature deals combat damage to a player, gain control of all artifacts that player controls. / At the beginning of your upkeep, if you control twenty or more artifacts, you win the game. | `flying`, `trample`, `stealArtifacts`, `combatDamage` (trigger), `upkeep` (trigger), `winGame` | — | — | — |
| Herald of Eternal Dawn | Flash / Flying / You can't lose the game and your opponents can't win the game. | `cantLose`, `flash`, `flying` | — | — | — |
| Herald of War | Flying / Whenever this creature attacks, put a +1/+1 counter on it. / Angel spells and Human spells you cast cost {1} less to cast for each +1/+1 counter on this creature. | `counters`, `flying`, `reduce`, `attacks` (trigger) | — | — | — |
| Hive Mind Coprocessor | Artifact creatures you control have "Whenever this creature deals combat damage to a player, you may pay 1 life. If you do, draw a card." | `draw`, `lose`, `pass`, `pickOne`, `combatDamage` (trigger) | — | — | Yes |
| Hoard-Smelter Dragon | Flying / {3}{R}: Destroy target artifact. This creature gets +X/+0 until end of turn, where X is that artifact's mana value. | `flying`, `smelt`, `target` | — | — | — |
| Hulking Raptor | Ward {2} / At the beginning of your first main phase, add {G}{G}. | `addPool`, `firstMain` (trigger), `ward` | — | — | — |
| Hypnotic Sprite // Mesmeric Glare | Flying / — Adventure: Mesmeric Glare {2}{U} — / Counter target spell with mana value 3 or less. | `counter`, `flying`, `omen`, `target` | — | — | — |
| Ilysian Caryatid | {T}: Add one mana of any color. If you control a creature with power 4 or greater, add two mana of any one color instead. | — | — | — | — |
| Imperial Hullbreachers | Squad {2} / Flying / Battle cry | `flying`, `pumpAll`, `squad`, `attacks` (trigger), `etb` (trigger), `xCost`, `xTimes` | — | — | — |
| Incubation Druid | {T}: Add one mana of any type that a land you control could produce. If this creature has a +1/+1 counter on it, add three mana of that type instead. / {3}{G}{G}: Adapt 3. | `adapt` | — | — | — |
| Indelicate Healer | Whenever this creature or another Klingon or Warrior you control enters, creatures you control gain lifelink until end of turn. | `pumpAll`, `etb` (trigger), `permanentEtb` (trigger) | — | — | — |
| Ingenious Smith | When this creature enters, look at the top four cards of your library. You may reveal an artifact card from among them and put it into your hand. Put the rest on the bottom of your library in a random order. / Whenever one or more artifacts you control enter, put a +1/+1 counter on this creature. This ability triggers only once each turn. | `countersSelf`, `digArtifact`, `etb` (trigger), `permanentEtb` (trigger) | Yes | — | — |
| Inspiring Overseer | Flying / When this creature enters, you gain 1 life and draw a card. | `draw`, `gain`, `flying`, `etb` (trigger) | — | — | — |
| Kappa Cannoneer | Improvise / Ward {4} / Whenever this creature or another artifact you control enters, put a +1/+1 counter on this creature. It can't be blocked this turn. | `counters`, `improvise`, `pump`, `permanentEtb` (trigger), `ward` | Yes | — | — |
| Leyline Tyrant | Flying / You don't lose unspent red mana as steps and phases end. / When this creature dies, you may pay any amount of {R}. When you do, it deals that much damage to any target. | `dieBurn`, `flying`, `keepRedMana`, `dies` (trigger), `target` | Yes | — | Yes |
| Liliana's Reaver | Deathtouch / Whenever this creature deals combat damage to a player, that player discards a card and you create a tapped 2/2 black Zombie creature token. | `discard`, `deathtouch`, `combatDamage` (trigger), `token` | — | — | — |
| Llanowar Elves | {T}: Add {G}. | — | — | — | — |
| Llanowar Tribe | {T}: Add {G}{G}{G}. | — | — | — | — |
| Loaming Shaman | When this creature enters, target player shuffles any number of target cards from their graveyard into their library. | `loam`, `etb` (trigger), `target` | — | — | — |
| Lord of the Accursed | Other Zombies you control get +1/+1. / {1}{B}, {T}: All Zombies gain menace until end of turn. | `anthem`, `pumpAll` | — | — | — |
| Lord of the Undead | Other Zombie creatures get +1/+1. / {1}{B}, {T}: Return target Zombie card from your graveyard to your hand. | `anthem`, `regrow`, `target` | — | — | — |
| Lotus Cobra | Landfall — Whenever a land you control enters, add one mana of any color. | `poolAny`, `landfall` (trigger) | — | — | — |
| Loyal Guardian | Trample / Lieutenant — At the beginning of combat on your turn, if you control your commander, put a +1/+1 counter on each creature you control. | `countersAll`, `trample`, `combatStart` (trigger) | — | — | — |
| Loyal Retainers | Sacrifice this creature: Return target legendary creature card from your graveyard to the battlefield. Activate only during your turn, before attackers are declared. | `reanimate`, `sacrifice`, `target` | — | — | — |
| Luminous Broodmoth | Flying / Whenever a creature you control without flying dies, return it to the battlefield under its owner's control with a flying counter on it. | `broodmoth`, `flying`, `anyDies` (trigger) | — | — | — |
| Managorger Hydra | Trample / Whenever a player casts a spell, put a +1/+1 counter on this creature. | `counters`, `trample`, `cast` (trigger) | — | — | — |
| Master of Etherium | Master of Etherium's power and toughness are each equal to the number of artifacts you control. / Other artifact creatures you control get +1/+1. | `anthem`, `dynamicPT` | — | — | — |
| Master Transmuter | {U}, {T}, Return an artifact you control to its owner's hand: You may put an artifact card from your hand onto the battlefield. | `putArtifact`, `returnArtifact` | — | Master Transmuter cost | — |
| Memory Guardian | Affinity for artifacts / Flying | `flying`, `selfReduce` | — | — | — |
| Merchant of Truth | Flying / Whenever a nontoken creature you control dies, investigate. / Clues you control have exalted. | `cluesExalted`, `investigate`, `flying`, `anyDies` (trigger) | — | — | — |
| Metallic Mimic | As this creature enters, choose a creature type. / This creature is the chosen type in addition to its other types. / Each other creature you control of the chosen type enters with an additional +1/+1 counter on it. | `chooseType`, `chosenIsType`, `enterBonus` | — | — | — |
| Metalwork Colossus | This spell costs {X} less to cast, where X is the total mana value of noncreature artifacts you control. / Sacrifice two artifacts: Return this card from your graveyard to your hand. | `fromGraveyard`, `reduceByArtifactMv`, `sacArtifacts`, `toHandSelf` | — | — | — |
| Meteor Golem | When this creature enters, destroy target nonland permanent an opponent controls. | `destroy`, `etb` (trigger), `target` | — | — | — |
| Metropolis Reformer | Flying, vigilance / You have hexproof. / Whenever this creature is dealt damage, you gain that much life. | `gainDamage`, `flying`, `vigilance`, `playerHexproof`, `dealtDamage` (trigger) | — | — | — |
| Midnight Reaper | Whenever a nontoken creature you control dies, this creature deals 1 damage to you and you draw a card. | `draw`, `lose`, `anyDies` (trigger) | — | — | — |
| Millikin | {T}, Mill a card: Add {C}. | — | — | — | Yes |
| Minion of the Mighty | Menace / Pack tactics — Whenever this creature attacks, if you attacked with creatures with total power 6 or greater this combat, you may put a Dragon creature card from your hand onto the battlefield tapped and attacking. | `menace`, `putDragonAttacking`, `attacks` (trigger) | Yes | — | — |
| Mire Triton | Deathtouch / When this creature enters, mill two cards and you gain 2 life. | `gain`, `deathtouch`, `mill`, `etb` (trigger) | — | — | — |
| Morbid Opportunist | Whenever one or more other creatures die, draw a card. This ability triggers only once each turn. | `draw`, `anyDies` (trigger) | — | — | — |
| Mordant Dragon | Flying / {1}{R}: This creature gets +1/+0 until end of turn. / Whenever this creature deals combat damage to a player, you may have it deal that much damage to target creature that player controls. | `damageUpToX`, `flying`, `pump`, `combatDamage` (trigger) | — | — | — |
| Murderous Rider // Swift End | Lifelink / When this creature dies, put it on the bottom of its owner's library. / — Adventure: Swift End {1}{B}{B} — / Destroy target creature or planeswalker. You lose 2 life. | `bottomSelf`, `destroy`, `lifelink`, `lose`, `omen`, `dies` (trigger), `target` | — | — | — |
| Myr Battlesphere | When this creature enters, create four 1/1 colorless Myr artifact creature tokens. / Whenever this creature attacks, you may tap X untapped Myr you control. If you do, this creature gets +X/+0 until end of turn and deals X damage to the player or planeswalker it's attacking. | `attacks` (trigger), `etb` (trigger), `tapMyr`, `token` | — | Myr Battlesphere | — |
| Myr Retriever | When this creature dies, return another target artifact card from your graveyard to your hand. | `regrow`, `dies` (trigger), `target` | — | — | — |
| Nesting Dragon | Flying / Landfall — Whenever a land you control enters, create a 0/2 red Dragon Egg creature token with defender and "When this token dies, create a 2/2 red Dragon creature token with flying and '{R}: This token gets +1/+0 until end of turn.'" | `flying`, `pump`, `dies` (trigger), `landfall` (trigger), `token` | — | — | — |
| Norn's Choirmaster | Flying, first strike / Whenever a commander you control enters or attacks, proliferate. | `firstStrike`, `flying`, `proliferate`, `creatureAttacks` (trigger), `permanentEtb` (trigger) | Yes | — | — |
| Noxious Ghoul | Whenever this creature or another Zombie enters, all non-Zombie creatures get -1/-1 until end of turn. | `pumpAll`, `anyEtb` (trigger) | — | — | — |
| Opportunistic Dragon | Flying / When this creature enters, choose target Human or artifact an opponent controls. For as long as this creature remains on the battlefield, gain control of that permanent, it loses all abilities, and it can't attack or block. | `flying`, `stealMuted`, `etb` (trigger), `target` | — | — | — |
| Optimization Annex | If one or more charge counters would be put on an artifact you control, that many plus one charge counters are put on it instead. | `chargeBonus` | — | — | — |
| Ornithopter of Paradise | Flying / {T}: Add one mana of any color. | `flying` | — | — | — |
| Palace Jailer | When this creature enters, you become the monarch. / When this creature enters, exile target creature an opponent controls until an opponent becomes the monarch. | `jail`, `monarch`, `etb` (trigger), `target` | — | — | Yes |
| Palladium Myr | {T}: Add {C}{C}. | — | — | — | — |
| Panther Robot | Affinity for artifacts / Reach, trample | `reach`, `trample`, `selfReduce` | — | — | — |
| Paradise Druid | This creature has hexproof as long as it's untapped. / {T}: Add one mana of any color. | `anthems` | — | — | — |
| Parapet Thrasher | Flying / Whenever one or more Dragons you control deal combat damage to an opponent, choose one that hasn't been chosen this turn — / • Destroy target artifact that opponent controls. / • This creature deals 4 damage to each other opponent. / • Exile the top card of your library. You may play it this turn. | `burnOthers`, `destroyOppArtifact`, `impulse`, `flying`, `pickOne`, `combatDamage` (trigger) | Yes | Parapet Thrasher's mode | — |
| Pitiless Plunderer | Whenever another creature you control dies, create a Treasure token. | `anyDies` (trigger), `treasure` | — | — | — |
| Planet Killer | Flying, indestructible / This creature attacks each combat if able. / Whenever this creature deals combat damage to a player, put a +1/+1 counter on it for each land that player controls. | `flying`, `indestructible`, `mustAttack`, `planetKiller`, `combatDamage` (trigger) | — | — | — |
| Priest of Fell Rites | {T}, Pay 3 life, Sacrifice this creature: Return target creature card from your graveyard to the battlefield. Activate only as a sorcery. / Unearth {3}{W}{B} | `life` (ability), `fromGraveyard`, `reanimate`, `sacrifice`, `target`, `unearth` | — | — | Yes |
| Professional Face-Breaker | Menace / Whenever one or more creatures you control deal combat damage to a player, create a Treasure token. / Sacrifice a Treasure: Exile the top card of your library. You may play that card this turn. | `impulse`, `menace`, `sacPermanent`, `combatDamage` (trigger), `treasure` | Yes | — | — |
| Psychosis Crawler | Psychosis Crawler's power and toughness are each equal to the number of cards in your hand. / Whenever you draw a card, each opponent loses 1 life. | `dynamicPT`, `lose`, `youDraw` (trigger) | — | — | — |
| Pugnacious Hammerskull | Whenever this creature attacks while you don't control another Dinosaur, put a stun counter on it. | `stun`, `attacks` (trigger) | — | — | — |
| Puresteel Paladin | Whenever an Equipment you control enters, you may draw a card. / Metalcraft — Equipment you control have equip {0} as long as you control three or more artifacts. | `draw`, `equipFree`, `creatureEtb` (trigger) | Yes | — | — |
| Qo'noS Quartermaster | Menace / Whenever this creature attacks, add one mana of any color. Until end of turn, you don't lose this mana as steps and phases end. | `menace`, `poolAny`, `attacks` (trigger) | — | — | — |
| Rampant Rejuvenator | This creature enters with two +1/+1 counters on it. / When this creature dies, search your library for up to X basic land cards, where X is this creature's power, put them onto the battlefield, then shuffle. | `entersWith`, `ramp`, `dies` (trigger) | — | — | — |
| Rapacious Dragon | Flying / When this creature enters, create two Treasure tokens. | `flying`, `etb` (trigger), `treasure` | — | — | — |
| Razorlash Transmogrant | This creature can't block. / {4}{B}{B}: Return this card from your graveyard to the battlefield with a +1/+1 counter on it. This ability costs {4} less to activate if an opponent controls four or more nonbasic lands. | `cantBlock`, `fromGraveyard`, `reduceFlat`, `returnSelf` | — | — | — |
| Reclamation Specialist | {1}, Sacrifice an artifact creature: Draw a card. | `draw`, `sacCreature` | — | — | — |
| Reconnaissance Partition | This creature enters with two charge counters on it. / {T}, Remove a counter from this creature: Choose one — / • Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. / • Draw a card. | `draw`, `entersCharge`, `ramp`, `removeCharge` | — | — | — |
| Regal Imperiosaur | Other Dinosaurs you control get +1/+1. | `anthem` | — | — | — |
| Research Thief | Flash / Flying / Whenever an artifact creature you control deals combat damage to a player, draw a card. | `draw`, `flash`, `flying`, `combatDamage` (trigger) | — | — | — |
| Righteous Valkyrie | Flying / Whenever another Angel or Cleric you control enters, you gain life equal to that creature's toughness. / As long as you have at least 7 life more than your starting life total, creatures you control get +2/+2. | `anthems`, `gainToughness`, `flying`, `creatureEtb` (trigger) | — | — | — |
| Ripjaw Raptor | Enrage — Whenever this creature is dealt damage, draw a card. | `draw`, `dealtDamage` (trigger) | — | — | — |
| Ruin Grinder | Menace / When this creature dies, each player may discard their hand and draw seven cards. / Mountaincycling {2} | `cycling`, `fromHand`, `menace`, `ramp`, `dies` (trigger), `wheelMay` | — | Ruin Grinder | — |
| Runehorn Hellkite | Flying / {5}{R}, Exile this card from your graveyard: Each player discards their hand, then draws seven cards. | `exileSelf`, `fromGraveyard`, `flying`, `wheel` | — | — | — |
| Sakura-Tribe Elder | Sacrifice this creature: Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. | `ramp`, `sacrifice` | — | — | — |
| Satyr Wayfinder | When this creature enters, reveal the top four cards of your library. You may put a land card from among them into your hand. Put the rest into your graveyard. | `satyr`, `etb` (trigger) | — | — | — |
| Savage Ventmaw | Flying / Whenever this creature attacks, add {R}{R}{R}{G}{G}{G}. Until end of turn, you don't lose this mana as steps and phases end. | `addPool`, `flying`, `attacks` (trigger) | — | — | — |
| Scavenging Ooze | {G}: Exile target card from a graveyard. If it was a creature card, put a +1/+1 counter on this creature and you gain 1 life. | `oozeEat`, `target` | — | — | — |
| Scholar of New Horizons | This creature enters with a +1/+1 counter on it. / {T}, Remove a counter from a permanent you control: Search your library for a Plains card and reveal it. If an opponent controls more lands than you, you may put that card onto the battlefield tapped. If you don't put the card onto the battlefield, put it into your hand. Then shuffle. | `entersWith`, `removeCounterFrom`, `scholarPlains` | Yes | — | Yes |
| Scourge of the Throne | Flying / Dethrone / Whenever this creature attacks for the first time each turn, if it's attacking the player with the most life or tied for most life, untap all attacking creatures. After this phase, there is an additional combat phase. | `dethrone`, `extraCombat`, `flying`, `attacks` (trigger), `untapAttackers` | — | — | — |
| Scourge of Valkas | Flying / Whenever this creature or another Dragon you control enters, it deals X damage to any target, where X is the number of Dragons you control. / {R}: This creature gets +1/+0 until end of turn. | `damage`, `flying`, `pump`, `creatureEtb` (trigger), `target` | — | — | — |
| Scrapshooter | Gift a card / Reach / When this creature enters, if the gift was promised, destroy target artifact or enchantment an opponent controls. | `destroy`, `gift`, `reach`, `etb` (trigger), `target` | Yes | — | — |
| Scrawling Crawler | At the beginning of your upkeep, each player draws a card. / Whenever an opponent draws a card, that player loses 1 life. | `draw`, `lose`, `oppDraw`, `oppDraw` (trigger), `upkeep` (trigger) | — | — | — |
| Scute Swarm | Landfall — Whenever a land you control enters, create a 1/1 green Insect creature token. If you control six or more lands, create a token that's a copy of this creature instead. | `scute`, `landfall` (trigger) | — | — | — |
| Segovian Angel | Flying, vigilance | `flying`, `vigilance` | — | — | — |
| Sepulchral Primordial | Intimidate / When this creature enters, for each opponent, you may put up to one target creature card from that player's graveyard onto the battlefield under your control. | `intimidate`, `reanimate`, `etb` (trigger), `perOpp` (trigger), `target` | — | — | — |
| Seraph of the Sword | Flying / Prevent all combat damage that would be dealt to this creature. | `flying`, `preventCombat` | — | — | — |
| Serra Avenger | You can't cast Serra Avenger during your first, second, or third turns of the game. / Flying, vigilance | `flying`, `vigilance`, `noCastBefore` | — | — | — |
| Shimmer Dragon | Flying / As long as you control four or more artifacts, this creature has hexproof. / Tap two untapped artifacts you control: Draw a card. | `anthems`, `draw`, `flying`, `tapArtifacts` | — | — | — |
| Shimmer Myr | Flash / You may cast artifact spells as though they had flash. | `flashFor`, `flash` | — | — | — |
| Shivan Devastator | Flying, haste / This creature enters with X +1/+1 counters on it. | `flying`, `haste`, `xCost`, `xCounters` | — | — | — |
| Silver Myr | {T}: Add {U}. | — | — | — | — |
| Skarrgan Hellkite | Riot / Flying / {3}{R}: This creature deals 2 damage divided as you choose among one or two targets. Activate only if this creature has a +1/+1 counter on it. | `cond` (ability), `countersSelf`, `divide`, `flying`, `pickOne`, `selfKeyword`, `etb` (trigger) | — | — | — |
| Skyline Despot | Flying / When this creature enters, you become the monarch. / At the beginning of your upkeep, if you're the monarch, create a 5/5 red Dragon creature token with flying. | `flying`, `monarch`, `etb` (trigger), `upkeep` (trigger), `token` | — | — | — |
| Solemn Simulacrum | When this creature enters, you may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. / When this creature dies, you may draw a card. | `draw`, `ramp`, `dies` (trigger), `etb` (trigger) | Yes | — | — |
| Soulless One | Soulless One's power and toughness are each equal to the number of Zombies on the battlefield plus the number of Zombie cards in all graveyards. | `dynamicPT` | — | — | — |
| Spark Double | You may have this creature enter as a copy of a creature or planeswalker you control, except it enters with an additional +1/+1 counter on it if it's a creature, it enters with an additional loyalty counter on it if it's a planeswalker, and it isn't legendary. | `copyOf`, `enterAsCopy` | — | — | — |
| Speaker of the Heavens | Vigilance, lifelink / {T}: Create a 4/4 white Angel creature token with flying. Activate only if you have at least 7 life more than your starting life total and only as a sorcery. | `cond` (ability), `lifelink`, `vigilance`, `token` | — | — | — |
| Spire Golem | Affinity for Islands / Flying | `flying`, `selfReduce` | — | — | — |
| Starnheim Aspirant | Angel spells you cast cost {2} less to cast. | `reduce` | — | — | — |
| Steel Hellkite | Flying / {2}: This creature gets +1/+0 until end of turn. / {X}: Destroy each nonland permanent with mana value X whose controller was dealt combat damage by this creature this turn. Activate only once each turn. | `xCost` (ability), `destroyMvDamaged`, `flying`, `once`, `pump` | — | — | — |
| Steel Leaf Champion | This creature can't be blocked by creatures with power 2 or less. | `minBlockerPower` | — | — | — |
| Steel Overseer | {T}: Put a +1/+1 counter on each artifact creature you control. | `countersAll` | — | — | — |
| Stitcher's Supplier | When this creature enters or dies, mill three cards. | `mill`, `dies` (trigger), `etb` (trigger) | — | — | — |
| Stormbreath Dragon | Flying, haste, protection from white / {5}{R}{R}: Monstrosity 3. / When this creature becomes monstrous, it deals damage to each opponent equal to the number of cards in that player's hand. | `damageByHand`, `flying`, `haste`, `monstrosity`, `protection` | — | — | — |
| Stormshriek Feral // Flush Out | Flying, haste / {1}{R}: This creature gets +1/+0 until end of turn. / — Omen: Flush Out {1}{R} — / Discard a card. If you do, draw two cards. | `flying`, `haste`, `omen`, `pump`, `rummage` | — | — | — |
| Stratagem Emulator | When this creature dies, create X 1/1 colorless Borg artifact creature tokens, where X is its power. | `dies` (trigger), `token` | — | — | — |
| Summon: Esper Valigarmanda | / I — Exile an instant or sorcery card from each graveyard. / II, III, IV — Add {R} for each lore counter on this Saga. You may cast an instant or sorcery card exiled with this Saga, and mana of any type can be spent to cast that spell. / Flying, haste | `flying`, `haste`, `plainSaga`, `saga`, `valigarmandaCast`, `valigarmandaExile` | Yes | — | — |
| Summon: Good King Mog XII | / I — Create two 1/2 white Moogle creature tokens with lifelink. / II, III — Whenever you cast a noncreature spell this turn, create a token that's a copy of a non-Saga token you control. / IV — Put two +1/+1 counters on each other Moogle you control. / Flying, lifelink | `countersAll`, `flying`, `lifelink`, `mogCopyOn`, `plainSaga`, `saga`, `token` | Yes | — | Yes |
| Summon: Ixion | / I — Aerospark — Exile target creature an opponent controls until this Saga leaves the battlefield. / II, III — Put a +1/+1 counter on each of up to two target creatures you control. You gain 2 life. / First strike | `exileHeld`, `gain`, `holdsExile`, `firstStrike`, `plainSaga`, `saga`, `supportUpTo`, `target` | — | — | — |
| Summon: Kujata | / I — Lightning — This creature deals 3 damage to each of up to two target creatures. / II — Ice — Up to three target creatures can't block this turn. / III — Fire — Discard a card, then draw two cards. When you discard a card this way, this creature deals damage equal to that card's mana value to each opponent. / Trample, haste | `burnBest`, `haste`, `trample`, `kujataFire`, `noBlockBest`, `plainSaga`, `saga` | — | — | — |
| Summon: Magus Sisters | / I, II, III — Choose one at random — / • Combine Powers! — Put three +1/+1 counters on target creature. / • Defense! — Put a shield counter on target creature. You gain 3 life. / • Fight! — This creature fights up to one target creature an opponent controls. / Haste | `haste`, `magusRandom`, `plainSaga`, `saga` | — | — | — |
| Summon: Valefor | / I — Sonic Wings — Each opponent chooses a creature with the greatest mana value among creatures they control. Return those creatures to their owners' hands. / II, III, IV — Tap up to one target creature and put a stun counter on it. / Flying | `bounceGreatestMv`, `flying`, `plainSaga`, `saga`, `stunTarget`, `target` | Yes | — | — |
| Summon: Yojimbo | / I — Exile target artifact, enchantment, or tapped creature an opponent controls. / II, III — Until your next turn, creatures can't attack you unless their controller pays {2} for each of those creatures. / IV — Create X Treasure tokens, where X is the number of opponents who control a creature with power 4 or greater. / Vigilance | `exile`, `vigilance`, `plainSaga`, `saga`, `target`, `yojimboTax`, `yojimboTreasure` | — | — | — |
| Sun Titan | Vigilance / Whenever this creature enters or attacks, you may return target permanent card with mana value 3 or less from your graveyard to the battlefield. | `vigilance`, `reanimate`, `attacks` (trigger), `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Sunblast Angel | Flying / When this creature enters, destroy all tapped creatures. | `destroyAll`, `flying`, `etb` (trigger) | — | — | — |
| Sunscorch Regent | Flying / Whenever an opponent casts a spell, put a +1/+1 counter on this creature and you gain 1 life. | `counters`, `gain`, `flying`, `cast` (trigger) | — | — | — |
| Superior Foes of Spider-Man | Trample / Whenever you cast a spell with mana value 4 or greater, you may exile the top card of your library. If you do, you may play that card until you exile another card with this creature. | `furiousRise`, `trample`, `cast` (trigger) | Yes | — | — |
| Supplementation Node | Artifact creatures you control have "Whenever this creature deals combat damage to a player, put a +1/+1 counter on it." | `countersSubject`, `combatDamage` (trigger) | — | — | Yes |
| Syndicate Liquidators | Trample / Landfall — Whenever a land you control enters, put two +1/+1 counters on target creature you control. | `counters`, `trample`, `landfall` (trigger), `target` | — | — | — |
| Taurean Mauler | Changeling / Whenever an opponent casts a spell, you may put a +1/+1 counter on this creature. | `counters`, `changeling`, `cast` (trigger) | Yes | — | — |
| Territorial Hellkite | Flying, haste / At the beginning of combat on your turn, choose an opponent at random that this creature didn't attack during your last combat. This creature attacks that player this combat if able. If you can't choose an opponent this way, tap this creature. | `flying`, `haste`, `combatStart` (trigger), `territorial` | — | — | — |
| Terror of Mount Velus | Flying / Double strike / When this creature enters, creatures you control gain double strike until end of turn. | `doubleStrike`, `flying`, `pumpAll`, `etb` (trigger) | — | — | — |
| Thought Monitor | Affinity for artifacts / Flying / When this creature enters, draw two cards. | `draw`, `flying`, `selfReduce`, `etb` (trigger) | — | — | — |
| Thraben Watcher | Flying, vigilance / Other nontoken creatures you control get +1/+1 and have vigilance. | `anthem`, `flying`, `vigilance` | — | — | — |
| Thrashing Brontodon | {1}, Sacrifice this creature: Destroy target artifact or enchantment. | `destroy`, `sacrifice`, `target` | — | — | — |
| Thunderbreak Regent | Flying / Whenever a Dragon you control becomes the target of a spell or ability an opponent controls, this creature deals 3 damage to that player. | `flying`, `onDragonTargeted` | — | — | — |
| Thundermane Dragon | Flying / You may look at the top card of your library any time. / You may cast creature spells with power 4 or greater from the top of your library. If you cast a creature spell this way, it gains haste until end of turn. | `flying`, `topCast` | — | — | — |
| Thundermaw Hellkite | Flying / Haste / When this creature enters, it deals 1 damage to each creature with flying your opponents control. Tap those creatures. | `flying`, `haste`, `sweep`, `etb` (trigger) | — | — | — |
| Tireless Tracker | Landfall — Whenever a land you control enters, investigate. / Whenever you sacrifice a Clue, put a +1/+1 counter on this creature. | `counters`, `investigate`, `landfall` (trigger), `youSacrifice` (trigger) | — | — | — |
| Titan of Littjara | As this creature enters, choose a creature type. / This creature is the chosen type in addition to its other types. / Whenever this creature enters or attacks, you may draw a card for each other creature you control that shares a creature type with it. If you do, discard a card. | `chooseType`, `chosenIsType`, `attacks` (trigger), `etb` (trigger), `titanDraw` | Yes | — | — |
| Torrential Gearhulk | Flash / When this creature enters, you may cast target instant card from your graveyard without paying its mana cost. If that spell would be put into your graveyard, exile it instead. | `castFreeExile`, `flash`, `etb` (trigger), `mayTarget` (trigger), `target` | Yes | — | — |
| Tribble Cluster | At the beginning of combat on your turn, put a +1/+1 counter on this creature. / When this creature dies, create X 1/1 white Tribble creature tokens with "This token can't block," where X is this creature's power. | `countersSelf`, `combatStart` (trigger), `dies` (trigger), `token` | — | — | — |
| Tyrant's Familiar | Flying, haste / Lieutenant — As long as you control your commander, this creature gets +2/+2 and has "Whenever this creature attacks, it deals 7 damage to target creature defending player controls." | `damage`, `flying`, `haste`, `lieutenant`, `attacks` (trigger), `target` | — | — | — |
| Undead Augur | Whenever this creature or another Zombie you control dies, you draw a card and lose 1 life. | `draw`, `lose`, `anyDies` (trigger) | — | — | — |
| Undead Butler | When this creature enters, mill three cards. / When this creature dies, you may exile it. When you do, return target creature card from your graveyard to your hand. | `exileSelfFromGy`, `mill`, `regrow`, `dies` (trigger), `etb` (trigger), `target` | Yes | — | — |
| Undead Warchief | Zombie spells you cast cost {1} less to cast. / Zombie creatures you control get +2/+1. | `anthem`, `reduce` | — | — | Yes |
| Utvara Hellkite | Flying / Whenever a Dragon you control attacks, create a 6/6 red Dragon creature token with flying. | `flying`, `creatureAttacks` (trigger), `token` | — | — | — |
| Vanguard Seraph | Flying / Whenever you gain life for the first time each turn, surveil 1. | `flying`, `surveil`, `youGainLife` (trigger) | — | — | — |
| Vedalken Archmage | Whenever you cast an artifact spell, draw a card. | `draw`, `cast` (trigger) | — | — | — |
| Vengeful Ancestor | Flying / Whenever this creature enters or attacks, goad target creature. / Whenever a goaded creature attacks, it deals 1 damage to its controller. | `damage`, `goad`, `flying`, `attacks` (trigger), `etb` (trigger), `goadedAttacks` (trigger), `target` | — | — | — |
| Vengeful Dead | Whenever this creature or another Zombie dies, each opponent loses 1 life. | `lose`, `anyDies` (trigger) | — | — | — |
| Verdant Sun's Avatar | Whenever this creature or another creature you control enters, you gain life equal to that creature's toughness. | `gainToughness`, `creatureEtb` (trigger) | — | — | — |
| Walking Ballista | This creature enters with X +1/+1 counters on it. / {4}: Put a +1/+1 counter on this creature. / Remove a +1/+1 counter from this creature: It deals 1 damage to any target. | `counters`, `damage`, `removeCounter`, `target`, `xCost`, `xCounters`, `xTimes` | — | — | — |
| Whiptongue Hydra | Reach / When this creature enters, destroy all creatures with flying. Put a +1/+1 counter on this creature for each creature destroyed this way. | `destroyAll`, `reach`, `etb` (trigger) | — | — | — |
| Whirler Rogue | When this creature enters, create two 1/1 colorless Thopter artifact creature tokens with flying. / Tap two untapped artifacts you control: Target creature can't be blocked this turn. | `pump`, `etb` (trigger), `tapArtifacts`, `target`, `token` | — | Whirler Rogue's cost | — |
| Whirlwing Stormbrood // Dynamic Soar | Flash / Flying / You may cast sorcery spells and Dragon spells as though they had flash. / — Omen: Dynamic Soar {2}{G} — / Put three +1/+1 counters on target creature you control. | `counters`, `flashForAny`, `flash`, `flying`, `omen`, `target` | — | — | — |
| Whisperer of the Wilds | {T}: Add {G}. / Ferocious — {T}: Add {G}{G}. Activate only if you control a creature with power 4 or greater. | — | — | — | — |
| Wight of Precinct Six | This creature gets +1/+1 for each creature card in your opponents' graveyards. | `dynamicPT` | — | — | — |
| Wojek Investigator | Flying, vigilance / At the beginning of your upkeep, investigate once for each opponent who has more cards in hand than you. | `investigate`, `flying`, `vigilance`, `upkeep` (trigger) | — | — | — |
| Youthful Valkyrie | Flying / Whenever another Angel you control enters, put a +1/+1 counter on this creature. | `counters`, `flying`, `creatureEtb` (trigger) | — | — | — |
