# Artifacts: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 223 artifacts of the fully supported precons, who makes its choice, and which human-like browser test reaches it. Artifact creatures, Equipment, Vehicles, Spacecraft and artifact lands are included. How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 223 |
| Unique mechanics | 231 |
| Cards where the app still picks for you | **31** |
| Mechanics with a player choice | 49 |
| … with a seeded phone test | 10 |
| … without one | **39** (28 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 10 |
| Cards reached by the soaks | 33 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts` that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.73.0, 40 turns, seeds 2, 3, 4, 731, 732, 733, 734, 735 against Expert bots and 831, 832, 833, 834, 835 against Normal bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

| Card | | The card says | What happens now | Mechanic | Phone test of this choice |
|---|---|---|---|---|---|
| Adaptive Omnitool | Picks | You may take an artifact card from the top six. | The card is picked for you and always taken. | `digArtifact` | None |
| Armory Automaton | Picks | You may attach any number of target Equipment. | Always attaches all of your unattached Equipment; other Equipment is not offered. | `grabEquipment` | None |
| Archaeomancer's Map | Picks | You may put a land card from your hand onto the battlefield. | Always puts the first land in your hand. | `landFromHand` | None |
| Conformer Shuriken | Picks | Tap target creature the defending player controls. | The target is picked for you. | `shuriken` | None |
| Explorer's Scope | Forced | If the top card is a land, you may put it onto the battlefield. | Always puts it there. | `topLandIn` | None |
| Herald's Horn | Forced | You may reveal the top card if it is the chosen type and put it into your hand. | Always takes it. | `topToHand` | None |
| Orb of Dragonkind | Picks | You may take a Dragon card from the top seven. | The card is picked for you and always taken. | `lookTake` | None |
| N'Yami-Class Mother Ship | Forced | You may put the top card onto the battlefield if it fits. | Always puts it there. | `topToField` | None |
| Cursed Mirror | Picks | You may have it enter as a copy of any creature on the battlefield. | Copies the best creature with power 3 or more, else stays a mana rock. | `mirror` | None |
| Containment Construct | Forced | You may exile the discarded card and play it this turn. | Always exiles it. | `exileDiscarded` | None |
| Currency Converter | Forced | You may exile the discarded card. | Always exiles it. | `exileDiscarded` | None |
| Currency Converter | Picks | Choose which exiled card goes to the graveyard (a land makes a Treasure, a nonland a Rogue). | The card is picked for you. | `unstash` | None |
| Avengers Quinjet | Picks | Second mode: return target Hero creature card. | The mode is asked; the card is picked for you. | `regrowFiltered` | None |
| Torrential Gearhulk | Picks | You may cast target instant card free, choosing its modes and targets. | You choose the card; it is always cast with the first mode and an automatic target. | `castFreeExile` | None |
| Data, Exploring Humanity | Picks | Discover: cast the card free or put it into your hand; choose its modes and targets. | Casts it when it can, with the first mode and an automatic target. | `discover` | None |
| Blue Mage's Cane | Picks | You may cast the copy by paying {3}, choosing its modes and targets. | You choose the card; {3} is always paid when you can, with the first mode and an automatic target. | `blueMage` | None |
| Doom's Time Platform | Picks | When the last time counter is removed, you may cast the card free, choosing modes and targets. | Cast at once with the first mode and an automatic target; Auras, Equipment and X spells go to your hand instead. | `suspend` | None |
| Stonespeaker Crystal | Picks | Exile any number of target players' graveyards. | Exiles every opponent's graveyard. | `exileOppGraveyards` | None |
| U.S.S. Enterprise-C, Time-Tossed | Forced | You may replace your hand. | Always does it. | `redrawHand` | None |
| The Fantasticar | Forced | Both abilities say you may, one of them to sacrifice it. | Always does both, the sacrifice included. | `animateSelf`, `fantasticar` | None |
| Hero's Blade | Forced | You may attach it to the legendary creature that entered. | Always attaches it. | `attachToSubject` | None |
| Relic of Legends | Picks | Tap a legendary creature: add one mana of any color. | The colour you need most is picked for you. | `addPoolAny` | None |
| Jocasta, Automaton Avenger | Forced | You may return her from your graveyard attacking. | Always returns her. | `returnAttacking` | None |
| Mask of Memory | Forced | You may draw two cards; if you do, discard one. | Always draws (the discard is asked). | `draw` | None |
| Solemn Simulacrum | Forced | When it dies, you may draw a card. | Always draws. | `draw` | None |
| Shuttlecraft Galileo | Picks | Up to seven target attacking creatures. | Every attacker gets it. | `pumpAll` | None |
| Blitzball Stadium | Forced | Support X: up to X target creatures. | Not asked when only your own creatures are there and X covers them all. | `supportUpTo` | None |
| K't'inga-Class Battle Cruiser | Picks | One or two target Klingons and/or Warriors. | Only one target is offered. | `pump` | None |
| Vic Fontaine, One Night Only | Picks | One or two target creatures. | Only one target is offered. | `pump` | None |
| Kappa Cannoneer | Picks | Improvise: you choose which artifacts to tap. | The payment picks them. | `improvise` | None |
| Inspiring Statuary | Picks | Improvise: you choose which artifacts to tap. | The payment picks them. | `improviseOthers` | None |
| The Warring Triad | Picks | Target player adds the mana. | You always get it. | `mana` | None |

Other differences from the printed card found on the way (rules, not choices):

- **Skysovereign, Consul Flagship**: Cannot target planeswalkers.
- **Orb of Dragonkind**: Taps for one mana of any color, not two mana for {1}.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

| Mechanic | Choice | Cards | Soaks |
|---|---|---|---|
| `discard` (ability) | discard choice | Key to the City, Trading Post | Trading Post |
| `xCost` (ability) | X on the ability | Steel Hellkite | Not reached |
| `assessorAssimilate` | up-to choice (assimilate) | Assimilation Assessor | Not reached |
| `blueMage` | up-to choice | Blue Mage's Cane | Not reached |
| `botanyExile` | up-to choice | S.S. Botany Bay | S.S. Botany Bay |
| `chooseType` | colour or creature type on the cast screen | Door of Destinies, Herald's Horn, Heraldic Banner, Metallic Mimic (+3) | Patchwork Banner |
| `coinOfFate` | up-to choice | Coin of Fate | Not reached |
| `conduit` | cast the card or not | Conduit of Worlds | Not reached |
| `connive` | discard choice | Ultron, Unlimited | Not reached |
| `crew` | crew set | Avengers Quinjet, Cultivator's Caravan, Damocles Base, Sword of Kang, N'Yami-Class Mother Ship (+5) | Avengers Quinjet, N'Yami-Class Mother Ship, The Falcon, Airship Restored (+1) |
| `diamond` | colour on the ability | Astral Cornucopia, Queen's Diamond | Not reached |
| `discard` | discard choice | Currency Converter, Mask of Memory | Mask of Memory |
| `fromHandToField` | up-to choice | Avengers Quinjet | Avengers Quinjet |
| `gearhulk` | target; up-to choice | Combustible Gearhulk | Not reached |
| `gyDiscard` | discard choice | Dragon Man, Reformed Robot | Not reached |
| `herb` | up-to choice | Heart-Shaped Herb | Not reached |
| `hughReplicate` | up-to choice | Hugh, First of Many | Not reached |
| `landsFromGy` | play it from the graveyard or not | Conduit of Worlds | Not reached |
| `lookPut` | up-to choice (fromTop) | The Sword of Kahless | The Sword of Kahless |
| `lootCharge` | discard choice | Seven of Nine, Tertiary Adjunct | Not reached |
| `pickOne` | mode choice ("choose one") | Avengers Quinjet, Hive Mind Coprocessor, Kimoyo Beads, Vision, Synthezoid Avenger | Avengers Quinjet, Hive Mind Coprocessor |
| `poolAny` | colour on the ability; up-to choice | Command Chair, H.E.R.B.I.E., Lovable Robot, The Beacon of Kahless | Not reached |
| `putArtifact` | up-to choice (toBattlefield) | Master Transmuter | Not reached |
| `putHandUpTo` | up-to choice (toBattlefield) | Jefferies Tube, U.S.S. Farragut, Bold Explorer | Not reached |
| `regrowUpTo` | up-to choice (toHand) | Sword of Light and Shadow | Not reached |
| `rummage` | discard choice | Hazoret's Monument | Not reached |
| `sacArtifacts` | up-to choice (cards: costSac) | Metalwork Colossus, Trading Post | Trading Post |
| `sacCreature` | creature to sacrifice | Reclamation Specialist, The Guardian of Forever, Trading Post | The Guardian of Forever, Trading Post |
| `scry` | target; scry / surveil | Cait Sith, Fortune Teller, Mazemind Tome | Not reached |
| `supportUpTo` | up-to choice | Blitzball Stadium | Not reached |
| `surveil` | scry / surveil | Coin of Fate, H.E.R.B.I.E., Lovable Robot | Not reached |
| `mayTarget` (trigger) | target or decline | Duplicant, Hammer of Nazahn, King Solomon's Frogs, Rescue, Pepper Potts (+4) | The Falcon, Airship Restored |
| `pay` (trigger) | up-to choice (may: payTrigger) | Key to the City, Mind's Eye, Ultron, Unlimited | Not reached |
| `perOpp` (trigger) | one optional target per opponent | King Solomon's Frogs, Tri-Sentinel, Act of Vengeance | Not reached |
| `tapFilter` | up-to choice (cards: costTap) | Relic of Legends | Not reached |
| `topCast` | cast it from the library or not | Summoning Materia | Not reached |
| `transwarp` | up-to choice (toHand) | Transwarp Hub | Not reached |
| `villainous` | up-to choice (punish) | Damocles Base, Sword of Kang | Not reached |
| `xCost` | X on the cast screen | Astral Cornucopia, Blitzball Stadium, Everflowing Chalice, Royal Talon Fighter Jet (+1) | Not reached |

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Casting, costs and card rules (47)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anthem` | Your creatures that match get a bonus while this is on the battlefield. | — | Borg Scout Sphere, Chief of the Foundry, Class-4 Tactical Cube, Command Subadjunct, Extraction Integrant (+10) | — | 2 of 15 cards |
| `anthems` | Extra static effects beyond `anthem` (a card with two lord lines). | — | Door of Destinies, Graaz, Unstoppable Juggernaut, Heraldic Banner | — | — |
| `archive` | Alhammarret's Archive: life gain is doubled and draws (except the first in your draw step) are doubled. | — | Alhammarret's Archive | — | — |
| `artifactCreatureMana` | Artifact creatures you control have "{T}: Add {C}" for artifact spells and abilities (Ambulatory Reactor). | — | Ambulatory Reactor | — | — |
| `blockShrink` | Artifact creatures you control: whenever a creature blocks one, the blocker gets -1/-1 until end of turn (Extraction Integrant). | — | Extraction Integrant | — | — |
| `cantBlock` | Cannot block. | — | Razorlash Transmogrant | — | — |
| `chargeBonus` | Optimization Annex: charge counters put on your artifacts get one more. | — | Optimization Annex | — | — |
| `chooseType` | As it enters, the controller chooses a creature type or a colour. | colour or creature type on the cast screen | Door of Destinies, Herald's Horn, Heraldic Banner, Metallic Mimic, Patchwork Banner (+2) | — | 1 of 7 cards |
| `chosenIsType` | The chosen creature type (`chooseType`) is one of its types too (Metallic Mimic). | — | Metallic Mimic | — | — |
| `colorlessBonus` | Whenever you tap a permanent for {C}, add this many additional {C}. | — | Forsaken Monument | — | — |
| `counterExile` | Exiled (and its controller gains life) once it has this many named counters (`GameObject.charge`). | — | Mazemind Tome | — | — |
| `creatureIfGy` | It is a creature only while its controller has at least this many cards in the graveyard (The Warring Triad). | — | The Warring Triad | — | — |
| `dynamicPower` | Power equal to a count (toughness is printed). | — | Bronze Guardian, Dragon Man, Reformed Robot | — | — |
| `dynamicPT` | Power and toughness equal to a count (characteristic-defining ability). | — | Darksteel Juggernaut, Master of Etherium, Psychosis Crawler | — | — |
| `enterBonus` | Matching creatures you control enter with additional +1/+1 counters (n each, or n per matching creature already there). | — | Dragonstorm Globe, Metallic Mimic | — | — |
| `entersCharge` | Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). | — | Astral Cornucopia, Everflowing Chalice, Reconnaissance Partition | — | — |
| `entersTapped` | Enters tapped. | — | Charcoal Diamond, Command Chair, Fire Diamond, Marble Diamond, Nevinyrral's Disk | — | — |
| `entersWith` | Enters with this many counters. | — | Tome of Legends | named counters | — |
| `flashFor` | You may cast spells that match as though they had flash. | — | Shimmer Myr | — | — |
| `grants` | What an Aura or Equipment gives the creature it is attached to. | — | Adaptive Omnitool, Astrologian's Planisphere, Basilisk Collar, Behemoth Sledge, Blue Mage's Cane (+28) | — | 8 of 33 cards |
| `gyDiscard` | Castable from your graveyard by discarding a card as well (Dragon Man). | discard choice | Dragon Man, Reformed Robot | — | — |
| `holdsExile` | Exiles permanents until it leaves the battlefield (Grasp of Fate). | — | Malfunctioning Holodeck, White Auracite | — | — |
| `howling` | Howling Mine: while untapped, each player draws an extra card in their draw step. | — | Howling Mine | — | — |
| `immortalSun` | The Immortal Sun: no loyalty abilities can be activated; you draw an extra card in your draw step. | — | The Immortal Sun | — | 1 of 1 cards |
| `improvise` | Artifacts you control can help pay this spell's generic cost (Improvise). | **Picked for you:** Kappa Cannoneer | Kappa Cannoneer | — | — |
| `improviseOthers` | Nonartifact spells you cast have improvise (Inspiring Statuary). | **Picked for you:** Inspiring Statuary | Inspiring Statuary | — | — |
| `jewel` | Whenever one or more creatures attack you unblocked, their controller draws three and gains control of it (Coveted Jewel). | — | Coveted Jewel | — | — |
| `landsFromGy` | Its controller may play lands from their graveyard (Conduit of Worlds). | play it from the graveyard or not | Conduit of Worlds | — | — |
| `lanternLands` | Chromatic Lantern: your lands tap for any colour. | — | Chromatic Lantern | — | — |
| `mana` | Taps for mana (mana rocks). Paid automatically, or tapped by hand. | **Picked for you:** The Warring Triad | Arcane Signet, Atarka Monument, Carnelian Orb of Dragonkind, Charcoal Diamond, Chromatic Lantern (+42) | — | 10 of 47 cards |
| `noMaxHand` | You have no maximum hand size. | — | Thought Vessel | — | 1 of 1 cards |
| `preventFromOpp` | Prevent this much of the damage a source an opponent controls would deal to its controller (Heart-Shaped Herb). | — | Heart-Shaped Herb | — | — |
| `reduce` | Cost reduction for spells you cast that match the filter (generic mana only). | — | Bontu's Monument, Etherium Sculptor, Foundry Inspector, Hazoret's Monument, Herald's Horn (+3) | — | 1 of 8 cards |
| `reduceByArtifactMv` | Costs {X} less, X = the total mana value of noncreature artifacts you control (Metalwork Colossus). | — | Metalwork Colossus | — | — |
| `selfReduce` | This spell costs {n} less for each thing counted. | — | Memory Guardian, Panther Robot, Spire Golem, Thought Monitor | — | — |
| `silenceOpps` | While this Equipment is attached, your opponents can't cast spells during your turn. | — | Conqueror's Flail | — | — |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Adaptive Omnitool, Aether Spellbomb, Angel of the Ruins, Assimilation Assessor, Astrologian's Planisphere (+73) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip | 14 of 78 cards |
| `topCast` | You may cast creature spells matching this from the top of your library; they gain haste (Thundermane Dragon). | cast it from the library or not | Summoning Materia | — | — |
| `topCastAttached` | `topCast` works only while this Equipment is attached to a creature, and gives no haste. | — | Summoning Materia | — | — |
| `unwinding` | Untap all artifacts you control during each other player's untap step (Unwinding Clock). | — | Unwinding Clock | — | — |
| `vehicle` | Vehicle: a creature only while crewed. | crew set (see `crew`) | Avengers Quinjet, Cultivator's Caravan, Damocles Base, Sword of Kang, N'Yami-Class Mother Ship, Royal Talon Fighter Jet (+5) | — | 4 of 10 cards |
| `ward` | Ward {n}: opposing spells and abilities that target this need n extra generic mana. | — | Bronze Guardian, Kappa Cannoneer, Malfunctioning Holodeck | — | — |
| `wardArtifactCreatures` | One, Borg Evolved: artifact creatures you control (this one included) have ward {n}. | — | One, Borg Evolved | — | — |
| `wardOthers` | Other artifacts you control have ward {n}. | — | Bronze Guardian | — | — |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Astral Cornucopia, Blitzball Stadium, Everflowing Chalice, Royal Talon Fighter Jet, Walking Ballista | — | — |
| `xCounters` | Permanent enters with X +1/+1 counters. | — | Royal Talon Fighter Jet, Walking Ballista | — | — |
| `xTimes` | {X}{X}: X is paid this many times (Walking Ballista). | — | Astral Cornucopia, Everflowing Chalice, Walking Ballista | — | — |

### Effects (124)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addPoolAny` | add 1 mana of any color. Add one mana of the colour you need most. | **Picked for you:** Relic of Legends | Relic of Legends | — | — |
| `animate` | becomes a 4/4 Dragon creature with flying, indestructible, haste until end of turn. The source becomes a creature until end of turn (Sarkhan, Atarka Monument). | — | Atarka Monument | — | — |
| `animateSelf` | this becomes an artifact creature until end of turn. The source Vehicle becomes an artifact creature until end of turn. | **Picked for you:** The Fantasticar | The Fantasticar | — | — |
| `assessorAssimilate` | you may assimilate a creature card exiled with this. You may assimilate a creature card exiled with the source. | up-to choice (assimilate) | Assimilation Assessor | — | — |
| `assessorExile` | exile target opponent's graveyard. Exile the target opponent's graveyard (linked to the source). | target | Assimilation Assessor | — | — |
| `attach` | attach to target creature. Attach the source (an Equipment) to the target creature. | creature to equip | Adaptive Omnitool, Astrologian's Planisphere, Basilisk Collar, Behemoth Sledge, Blue Mage's Cane (+33) | Hero's Heirloom Equip, Behemoth Sledge Equip | 9 of 38 cards |
| `attachSubjectTo` | attach that Equipment to it. Attach the subject Equipment to the target creature (Hammer of Nazahn). | target | Hammer of Nazahn | — | — |
| `attachToken` | create a 1/1 Soldier token and attach this to it. Create a creature token and attach the source Equipment to it (Midnight Angel Armor). | — | Midnight Angel Armor | — | — |
| `attachToSubject` | attach this to that creature. Attach the source (an Equipment) to the creature that set off the trigger. | **Picked for you:** Hero's Blade | Hero's Blade | — | 1 of 1 cards |
| `attackingToken` | create a tapped and attacking 4/3 Spacecraft Illusion, exiled at end of combat. A token that is tapped and attacking the source's defender; exiled at the next end step. | — | U.S.S. Stargazer, Here and There | — | — |
| `blinkSelf` | exile this, then return it. Exile the source, then return it to the battlefield (Kimoyo Beads' Prime Bead). | — | Kimoyo Beads | — | — |
| `blueMage` | exile an instant or sorcery from the defender's graveyard; pay {3} to cast a copy. Blue Mage's Cane: exile an instant or sorcery card from the defending player's graveyard; pay {3} to cast a copy. | up-to choice. **Picked for you:** Blue Mage's Cane | Blue Mage's Cane | — | — |
| `borgReveal` | target opponent exiles cards until a creature card; assimilate it. The target opponent exiles from the top until a creature card; you assimilate it; the rest go to the bottom (The Borg Queen). | target | The Borg Queen | — | — |
| `borrow` | gain control of that permanent until end of turn. Gain control of the target until end of turn (`untilNext`: until the end of your next turn); untap it, haste, extra types. | target | Loki's Scepter | — | — |
| `botanyExile` | each opponent exiles a graveyard card; you may exile one of yours with this. S.S. Botany Bay: each opponent exiles a card from their graveyard; you may exile one of yours (linked to the source). | up-to choice | S.S. Botany Bay | — | 1 of 1 cards |
| `botanyReturn` | return the creature cards you own exiled with this to the battlefield. Return each creature card you own exiled with the source to the battlefield. | — | S.S. Botany Bay | — | 1 of 1 cards |
| `bounce` | return to hand | target | Aether Spellbomb | — | — |
| `caitSith` | exile the top card (playable this turn); the target gets +X/+0, X = its mana value. Scry 1, exile the top card (playable this turn); the target gets +X/+0, X = that card's mana value. | target | Cait Sith, Fortune Teller | — | — |
| `castFreeExile` | cast it free, then exile it. Cast the target instant card from your graveyard without paying its mana cost; exile it afterwards. | target. **Picked for you:** Torrential Gearhulk | Torrential Gearhulk | — | — |
| `chamberTokens` | a 1/1 Borg for each charge counter here. A 1/1 Borg artifact token for each charge counter on the source. | — | Maturation Chamber | — | — |
| `charge` | put 1 counter on this. Put N charge counters: on the target, on the source (`self`), or on your best Spacecraft or artifact (`best`). | target | Door of Destinies, Dragon's Hoard, Jefferies Tube, Maturation Chamber, Starship Enterprise (+1) | — | — |
| `coinOfFate` | exile two creature cards from your graveyard: an opponent picks one for the bottom of your library, the other returns tapped; become the monarch. Coin of Fate: exile two creature cards from your graveyard; an opponent puts one on the bottom of your library, the other returns tapped; you become the monarch. | up-to choice | Coin of Fate | — | — |
| `communicator` | draw X, then put up to X lands from your hand onto the battlefield tapped. Starfleet Communicator: draw X, then put up to X lands from hand tapped (X: other creatures with a Communicator). | — | Starfleet Communicator | — | — |
| `conduit` | you may cast it from your graveyard this turn, then no more spells. Conduit of Worlds: the target permanent card may be cast from your graveyard this turn; no more spells after it. | cast the card or not | Conduit of Worlds | — | — |
| `connive` | it connives (draw a card, then discard a card; a nonland discard puts a +1/+1 counter on it). Connive: draw a card, then discard a card; a nonland discard puts a +1/+1 counter on the conniver (this, the target or the subject). | discard choice | Ultron, Unlimited | — | — |
| `copyHost` | create a token copy of the equipped creature. A token copy of the creature this Equipment is attached to (Helm of the Host). | — | Helm of the Host | — | — |
| `copySpell` | copy that spell (a copy of a permanent spell becomes a token). A token copy of the cast spell (Reflections of Littjara: a copy of a permanent spell becomes a token). | — | Starfleet Communicator | — | — |
| `copyToken` | a token copy of it. A token copy of the target permanent, with changes (Will of the Temur). | target | Jurati, Cordial Queen | — | — |
| `counters` | +1 counter | target | Iron Man, Armored Avenger, Kappa Cannoneer, Walking Ballista | — | 1 of 3 cards |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Iron Monger, Sadistic Tycoon, Steel Overseer | — | — |
| `countersHost` | put 1 +1/+1 counter on the equipped creature. Put +1/+1 counters on the creature the source is attached to. | — | Astrologian's Planisphere | — | — |
| `countersSelf` | +1 counter on this. +1/+1 counters on the source, whatever the ability targets. | — | Jocasta, Automaton Avenger, Vision, Synthezoid Avenger | — | — |
| `countersSubject` | put 1 +1/+1 counter on that creature. Put +1/+1 counters on the trigger's subject. | — | Supplementation Node | — | 1 of 1 cards |
| `crew` | becomes a creature until end of turn. A Vehicle becomes a creature until end of turn. | crew set | Avengers Quinjet, Cultivator's Caravan, Damocles Base, Sword of Kang, N'Yami-Class Mother Ship, Royal Talon Fighter Jet (+4) | — | 4 of 9 cards |
| `damage` | deal 1 damage | target | Locutus, the One Who Speaks, Skysovereign, Consul Flagship, Tri-Sentinel, Act of Vengeance, Walking Ballista | Lightning Bolt in an upkeep | — |
| `damageOtherOpps` | if its power is 0 or more, the same damage to each other opponent. The damage just dealt (X) is dealt to each other opponent too, if the source has this much power. | — | U.S.S. Prometheus, Prototype | — | — |
| `destroy` | destroy | target | Meteor Golem, The Spear of Bashenga, U.S.S. Defiant, Tough Little Ship | — | — |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | U.S.S. Enterprise-E, Sovereign | — | — |
| `destroyAllExcept` | destroy all permanents except artifact and lands. Destroy all permanents except those of these types (Scourglass). | — | Scourglass | — | — |
| `destroyAllTypes` | destroy all artifacts. Destroy every permanent of these types. | — | Nevinyrral's Disk | — | — |
| `destroyMvDamaged` | destroy permanents with mana value X. Destroy each nonland permanent with mana value X controlled by a player this source dealt combat damage to this turn. | — | Steel Hellkite | — | — |
| `diamond` | add one mana of a colour for each charge counter here. Add one mana of any one colour for each charge counter on the source. | colour on the ability | Astral Cornucopia, Queen's Diamond | — | — |
| `digArtifact` | look at the top 6, take an artifact. Look at the top n cards, put one artifact into your hand and the rest on the bottom in random order. | **Picked for you:** Adaptive Omnitool | Adaptive Omnitool | — | — |
| `discard` | discard 1 | discard choice | Currency Converter, Mask of Memory | — | 1 of 2 cards |
| `discover` | Discover N: exile cards until a nonland card of mana value N or less; cast it free or put it into your hand. | **Picked for you:** Data, Exploring Humanity | Data, Exploring Humanity | — | — |
| `drain` | drain 1 | — | Bontu's Monument | — | — |
| `draw` | Draw cards. | target. **Picked for you:** Mask of Memory, Solemn Simulacrum | Aether Spellbomb, Baleful Strix, Borg Scout Sphere, Co-Option Adjutant, Commander's Sphere (+30) | — | 6 of 35 cards |
| `duplicate` | exile target creature and copy its stats. Exile the target creature; this becomes a copy of its power, toughness and creature types. | target | Duplicant | — | — |
| `exile` | exile | target | Angel of the Ruins, King Solomon's Frogs | — | — |
| `exileCard` | exile target card from a graveyard. Exile the target card from a graveyard. | target | Soul-Guide Lantern | — | — |
| `exileDiscarded` | you may exile the discarded card. The discarded card (the subject) may be exiled: playable until the end of your next turn ('next'), this turn ('turn'), or kept with the source ('stash'). | **Picked for you:** Containment Construct, Currency Converter | Containment Construct, Currency Converter | — | — |
| `exileExtra` | also exile up to 1 more artifacts or enchantments. Exile up to n more artifacts and enchantments of your choice besides the target. | target; up-to choice (exile) | Angel of the Ruins | Angel of the Ruins | — |
| `exileHeld` | exile it until this leaves the battlefield. Exile the target until the source leaves the battlefield (Summon: Ixion). | target | Malfunctioning Holodeck, White Auracite | — | — |
| `exileOppGraveyards` | exile each opponent's graveyard. Exile each opponent's graveyard. | **Picked for you:** Stonespeaker Crystal | Soul-Guide Lantern, Stonespeaker Crystal | — | 1 of 2 cards |
| `fantasticar` | sacrifice this and create four 4/4 flying, haste Constructs. Sacrifice the source and create four 4/4 flying, haste Constructs (The Fantasticar). | **Picked for you:** The Fantasticar | The Fantasticar | — | — |
| `flashNext` | your next spell of the chosen type this turn has flash. The next spell of the chosen type you cast this turn can be cast as though it had flash. | — | Progenitor's Icon | — | — |
| `fromHandToField` | put a matching creature card from your hand onto the battlefield. Put a creature card that matches from your hand onto the battlefield (Avengers Quinjet). | up-to choice | Avengers Quinjet | — | 1 of 1 cards |
| `gain` | gain 0 life | target | Forsaken Monument, Kimoyo Beads, Locutus, the One Who Speaks, Sword of Light and Shadow, Trading Post | — | 1 of 5 cards |
| `gearhulk` | opponent lets you draw 3, or you mill 3 and deal their mana value. Combustible Gearhulk: the target opponent lets you draw three, or you mill three and it deals their total mana value to them. | target; up-to choice | Combustible Gearhulk | — | — |
| `goForGoal` | it can't be blocked this turn and draws a card per kind of counter on it when it deals combat damage to a player. Until end of turn the target can't be blocked and draws a card per kind of counter on it when it deals combat damage to a player. | target | Blitzball Stadium | — | — |
| `grabEquipment` | attach your unattached Equipment to it. Attach your best Equipment (unattached ones first) to the source; `all`: every unattached Equipment. | **Picked for you:** Armory Automaton | Armory Automaton | — | — |
| `grantAttackers` | other attacking modified creatures gain flying. Attacking creatures (you control) get keywords and/or +X/+0 where X is the source's power (Iron Man, War Machine, Firebird). | — | Iron Man, Armored Avenger, War Machine, Avenging Arsenal | — | 1 of 2 cards |
| `herb` | sacrifice a creature and return it with three +1/+1 counters; become the monarch. Heart-Shaped Herb: blink one of your creatures with three +1/+1 counters, then become the monarch. | up-to choice | Heart-Shaped Herb | — | — |
| `hughReplicate` | pay {2}{U} to copy the artifact spell. Hugh: replicate {2}{U} for the artifact spell cast (paid once when affordable; the engine decides). | up-to choice | Hugh, First of Many | — | — |
| `jobSelect` | create a 1/1 Hero and attach this to it. Job select: create a 1/1 colorless Hero creature token and attach the source to it. | — | Astrologian's Planisphere, Blue Mage's Cane, Dancer's Chakrams, Reaper's Scythe, Sage's Nouliths | — | 1 of 5 cards |
| `landFromHand` | put a land from your hand onto the battlefield. Put a land card from your hand onto the battlefield. | **Picked for you:** Archaeomancer's Map | Archaeomancer's Map | — | 1 of 1 cards |
| `livingWeapon` | make a Germ and attach. Create a 0/0 Germ and attach the source (living weapon). | — | Nettlecyst, Tangleweave Armor | — | — |
| `lookPut` | look at the top 5 cards: you may put a matching card onto the battlefield, the rest on the bottom in a random order. Look at the top n cards: you may put a matching card onto the battlefield; the rest go to the bottom in a random order (Ureni). | up-to choice (fromTop) | The Sword of Kahless | — | 1 of 1 cards |
| `lookTake` | look at the top 4; take a Hero. Look at the top n cards: a card of this subtype goes to hand, the rest to the bottom. | **Picked for you:** Orb of Dragonkind | Orb of Dragonkind | — | — |
| `lootCharge` | draw, then discard; a nonland discard puts two charge counters on an artifact. Draw a card, then discard one (the engine picks); a nonland discard puts two charge counters on your best artifact. | discard choice | Seven of Nine, Tertiary Adjunct | — | — |
| `lose` | lose 3 life | — | Hive Mind Coprocessor, Infernal Idol, Psychosis Crawler, Scrawling Crawler | — | 1 of 4 cards |
| `mirror` | becomes a copy of a creature until end of turn, with haste. As this artifact enters it may become a copy of the best creature until end of turn, with haste. | **Picked for you:** Cursed Mirror | Cursed Mirror | — | — |
| `mirrorTarget` | this becomes a copy of it until end of turn. The source becomes a copy of the target until end of turn (Mirage Mirror). | target | Mirage Mirror | — | — |
| `monarch` | become the monarch | — | King Solomon's Frogs, The Spear of Bashenga | — | — |
| `oppDraw` | each opponent draws 1. Each other player draws n cards. | — | Scrawling Crawler | — | — |
| `pass` | do nothing. Do nothing (the "no" option of a choice). | — | Hive Mind Coprocessor | — | 1 of 1 cards |
| `phaseOutSelf` | this phases out. The source phases out until your next turn (Vision). | target | U.S.S. Defiant, Mirror Migrant, Vision, Synthezoid Avenger | — | — |
| `phaseOutTarget` | it phases out. The target phases out (until its controller's next untap step). | target | U.S.S. Defiant, Mirror Migrant | — | — |
| `phoenixDown` | return a creature card tapped, or exile a Skeleton, Spirit or Zombie. Phoenix Down: return the target creature card (mana value 4 or less) tapped, or exile the target Skeleton, Spirit or Zombie. | target | Phoenix Down | — | — |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Avengers Quinjet, Hive Mind Coprocessor, Kimoyo Beads, Vision, Synthezoid Avenger | — | 2 of 4 cards |
| `planetKiller` | a +1/+1 counter here for each land that player controls. A +1/+1 counter on the source for each land the damaged player controls. | — | Planet Killer | — | — |
| `poolAny` | add 1 mana in any combination of colours. Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). | colour on the ability; up-to choice | Command Chair, H.E.R.B.I.E., Lovable Robot, The Beacon of Kahless | — | — |
| `portalExile` | exile that card from an opponent's graveyard; draw if it was a creature. Exile the target card from an opponent's graveyard; draw if it was a creature card (Negative Zone Portal). | target | Negative Zone Portal | — | 1 of 1 cards |
| `portalFlip` | flip a coin; on a loss sacrifice this and return a card exiled with it. With four or more creature cards exiled with it, flip a coin; on a loss sacrifice it and return one of them at random (Negative Zone Portal). | — | Negative Zone Portal | — | 1 of 1 cards |
| `pump` | +1/+0 until end of turn | target. **Picked for you:** K't'inga-Class Battle Cruiser, Vic Fontaine, One Night Only | Jefferies Tube, K't'inga-Class Battle Cruiser, Kappa Cannoneer, Key to the City, Rhonas's Monument (+4) | — | 1 of 9 cards |
| `pumpAll` | your creatures gain haste until end of turn | **Picked for you:** Shuttlecraft Galileo | Korok, Liberated Rage, Shuttlecraft Galileo | — | — |
| `putArtifact` | put an artifact from hand onto the battlefield. You may put an artifact card from your hand onto the battlefield (the player chooses). | up-to choice (toBattlefield) | Master Transmuter | — | — |
| `putHandUpTo` | you may put a matching card from your hand onto the battlefield. You may put a matching card from your hand onto the battlefield. | up-to choice (toBattlefield) | Jefferies Tube, U.S.S. Farragut, Bold Explorer | — | — |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | library search | Angel of the Ruins, Archaeomancer's Map, Reconnaissance Partition, Ruin Grinder, Solemn Simulacrum (+2) | Ash Barrens landcycling | 1 of 7 cards |
| `reanimate` | reanimate | target | The Falcon, Airship Restored | — | 1 of 1 cards |
| `reanimateFinal` | return it to the battlefield with a finality counter. Return the target artifact card from your graveyard to the battlefield with a finality counter. | target | Shuri's Fabricator | — | — |
| `redirect` | you may choose another player or planeswalker for the creature to attack. The player chooses what the target attacking creature attacks instead: another player or planeswalker, or no change. | target; up-to choice | Misleading Signpost | Misleading Signpost | — |
| `redrawHand` | discard your hand, then draw that many. Discard your hand, then draw that many cards. | **Picked for you:** U.S.S. Enterprise-C, Time-Tossed | U.S.S. Enterprise-C, Time-Tossed | — | — |
| `regrow` | return creature to hand | target | Myr Retriever, Trading Post | — | 1 of 2 cards |
| `regrowFiltered` | return a matching card from your graveyard to your hand. Return the best matching card from your graveyard to your hand. | **Picked for you:** Avengers Quinjet | Avengers Quinjet | — | 1 of 1 cards |
| `regrowUpTo` | you may return a matching card from your graveyard to your hand. You may return up to one matching card from your graveyard to your hand. | up-to choice (toHand) | Sword of Light and Shadow | — | — |
| `rescue` | return it to its owner's hand; a +1/+1 counter on this if it was an artifact. Return the target to its owner's hand; if it was an artifact, put a +1/+1 counter on the source (Rescue). | target | Rescue, Pepper Potts | — | — |
| `returnAttacking` | return this from your graveyard tapped and attacking. Put the source back onto the battlefield from your graveyard, tapped and attacking (Jocasta). | **Picked for you:** Jocasta, Automaton Avenger | Jocasta, Automaton Avenger | — | — |
| `returnSelf` | return this to the battlefield. Return the source from the graveyard to the battlefield with counters. | — | Razorlash Transmogrant, The Falcon, Airship Restored | — | 1 of 2 cards |
| `returnSubjectEnd` | it returns to the battlefield at the next end step. The subject (a sacrificed creature) returns to the battlefield at the beginning of the next end step. | — | The Guardian of Forever | — | 1 of 1 cards |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | discard choice | Hazoret's Monument | — | — |
| `sacSelf` | sacrifice it. Sacrifice the source. | target | The Falcon, Airship Restored | — | 1 of 1 cards |
| `scry` | scry 1. Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. | target; scry / surveil | Cait Sith, Fortune Teller, Mazemind Tome | — | — |
| `shuriken` | tap the defender's strongest creature, +1/+1 counters for the power difference. Conformer Shuriken: tap the defending player's strongest untapped creature; counters on the attacker for the power difference. | **Picked for you:** Conformer Shuriken | Conformer Shuriken | — | — |
| `soldiersPerCounters` | create a 1/1 Soldier for each +1/+1 counter on it. 1/1 white Soldiers, one for each +1/+1 counter on the source (Royal Talon Fighter Jet). | — | Royal Talon Fighter Jet | — | — |
| `soulCounters` | a soul counter for each player who lost life this turn. Reaper's Scythe: a counter on the source for each player who lost life this turn. | — | Reaper's Scythe | — | — |
| `station` | tap another creature: charge counters equal to its power. Station: put charge counters equal to the tapped creature's power (`item.x`) on the source. | creature to tap | Borg Scout Sphere, Class-4 Tactical Cube, I.K.S. Negh'Var, Imperial Flagship, K't'inga-Class Battle Cruiser, K'Vort-Class Raider (+13) | U.S.S. Stargazer pilot | 1 of 18 cards |
| `supportUpTo` | a +1/+1 counter on each of up to 2 creatures. "Put a +1/+1 counter on each of up to N target creatures" / support N: the controller chooses (own: only creatures they control; other: not the source). | up-to choice. **Picked for you:** Blitzball Stadium | Blitzball Stadium | — | — |
| `surveil` | surveil 1. Look at the top n cards; each one stays or goes to the graveyard. | scry / surveil | Coin of Fate, H.E.R.B.I.E., Lovable Robot | — | — |
| `suspend` | suspend a card with two time counters. Exile cards from the top until a nonland card; it gets two time counters and suspend (Kang Prime); or the target graveyard card (target). | target. **Picked for you:** Doom's Time Platform | Doom's Time Platform | — | 1 of 1 cards |
| `tapMyr` | tap any number of Myr for +X/+0 and X damage. Tap any number of your untapped Myr (the player chooses): this gets +X/+0 and deals X damage to the player or planeswalker it attacks. | up-to choice | Myr Battlesphere | Myr Battlesphere | — |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Metalwork Colossus | — | — |
| `token` | make 1 1/2 Spider | — | Class-4 Tactical Cube, Kimoyo Beads, Locutus of Borg, Myr Battlesphere, Shuttlecraft Galileo (+5) | — | 1 of 10 cards |
| `topLandIn` | look at the top card: a land goes onto the battlefield tapped. Look at the top card: a land goes onto the battlefield tapped. | **Picked for you:** Explorer's Scope | Explorer's Scope | — | — |
| `topToField` | put the top card of your library onto the battlefield if it is a permanent, otherwise into your hand. Look at the top card: a permanent may go onto the battlefield, otherwise into your hand (N'Yami-Class Mother Ship). | **Picked for you:** N'Yami-Class Mother Ship | N'Yami-Class Mother Ship | — | 1 of 1 cards |
| `topToHand` | if the top card matches, put it into your hand. If the top card matches the filter, put it into your hand. | **Picked for you:** Herald's Horn | Herald's Horn | — | — |
| `transwarp` | mill five; you may put up to two artifact cards milled into your hand. Mill five; you may put up to two artifact cards milled this way into your hand. | up-to choice (toHand) | Transwarp Hub | — | — |
| `unearth` | return it from your graveyard with haste; exile it at the next end step. Unearth: return this from your graveyard with haste; exile it at the next end step or if it would leave. | — | Tri-Sentinel, Act of Vengeance | — | — |
| `unstash` | put a card exiled with it into the graveyard: a land makes a Treasure, a nonland a 2/2 Rogue. Currency Converter: put a stashed card into its owner's graveyard; a land makes a Treasure, a nonland a 2/2 black Rogue. | **Picked for you:** Currency Converter | Currency Converter | — | — |
| `untapTarget` | untap it. Untap the target. | target | Sage's Nouliths | — | 1 of 1 cards |
| `vibranium` | create a tapped Vibranium token. Create tapped Vibranium tokens (indestructible artifacts: {T}: add {C}, not for nonartifact spells). | — | Shuri's Fabricator, Vibranium Mining Mech | — | 1 of 2 cards |
| `villainous` | that player sacrifices a nontoken creature, or loses 2 life and you draw two cards. Villainous choice: the damaged player sacrifices a nontoken creature, or loses 2 life and you draw two cards. | up-to choice (punish) | Damocles Base, Sword of Kang | — | — |
| `vox` | your next artifact creature spell and Spacecraft spell this turn have undaunted. Võx: the next artifact creature spell and the next Spacecraft spell you cast this turn have undaunted. | — | Võx, Child of the Collective | — | — |
| `wheelMay` | each player may discard their hand and draw 7. Each player may discard their hand and draw `n`; `damage` to each opponent who did. | up-to choice | Ruin Grinder | Ruin Grinder | — |

### Triggers (26)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `attacks` (trigger) | When it attacks. | — | Armory Automaton, Assimilation Assessor, Avengers Quinjet, Iron Man, Armored Avenger, K't'inga-Class Battle Cruiser (+10) | Myr Battlesphere | 3 of 15 cards |
| `cast` (trigger) | When a matching spell is cast. | — | Astrologian's Planisphere, Bontu's Monument, Door of Destinies, Forsaken Monument, Hazoret's Monument (+8) | — | — |
| `combatDamage` (trigger) | When it (or a matching creature) deals combat damage to a player. | — | Co-Option Adjutant, Damocles Base, Sword of Kang, Hive Mind Coprocessor, Jocasta, Automaton Avenger, Jurati, Cordial Queen (+11) | — | 6 of 16 cards |
| `combatStart` (trigger) | The beginning of combat (yours, or every player's with who: 'any'). | — | Cait Sith, Fortune Teller, H.E.R.B.I.E., Lovable Robot, Helm of the Host | — | — |
| `connives` (trigger) | A creature you control connives (the subject is that creature). | — | Iron Monger, Sadistic Tycoon, Ultron, Unlimited | — | — |
| `creatureAttacks` (trigger) | A creature you control (matching the filter) attacks. | — | Tome of Legends | — | — |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Dragon's Hoard, Hero's Blade | — | 1 of 2 cards |
| `dies` (trigger) | When it dies. | — | Myr Retriever, Ruin Grinder, Solemn Simulacrum, Stratagem Emulator, U.S.S. Enterprise-C, Time-Tossed | — | — |
| `endStep` (trigger) | At the beginning of your end step. | — | Kimoyo Beads, Reaper's Scythe | — | — |
| `equippedAttacks` (trigger) | The creature this Equipment is attached to attacks. | — | Adaptive Omnitool, Blue Mage's Cane, Conformer Shuriken, Explorer's Scope, Sage's Nouliths (+4) | — | 2 of 9 cards |
| `equippedDies` (trigger) | The creature this Equipment is attached to dies. | — | Skullclamp | — | 1 of 1 cards |
| `etb` (trigger) | When it enters. | — | Angel of the Ruins, Archaeomancer's Map, Armory Automaton, Assimilation Assessor, Astrologian's Planisphere (+45) | Misleading Signpost | 4 of 50 cards |
| `firstMain` (trigger) | The beginning of your first (precombat) main phase only (Black Market Connections). | — | Võx, Child of the Collective | — | — |
| `landfall` (trigger) | When a land you control enters. | — | Shuttlecraft Galileo, Starship Enterprise, U.S.S. Farragut, Bold Explorer | — | — |
| `leavesToGy` (trigger) | This permanent is put into a graveyard from the battlefield (any type). | — | Ichor Wellspring | — | — |
| `mayTarget` (trigger) | "You may" on a targeted trigger. | target or decline | Duplicant, Hammer of Nazahn, King Solomon's Frogs, Rescue, Pepper Potts, The Falcon, Airship Restored (+3) | — | 1 of 8 cards |
| `oppDraw` (trigger) | When an opponent draws a card. | — | Mind's Eye, Scrawling Crawler | — | — |
| `oppLandEtb` (trigger) | A land enters under an opponent's control (subject: that land). | — | Archaeomancer's Map | — | 1 of 1 cards |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Key to the City, Mind's Eye, Ultron, Unlimited | — | — |
| `permanentEtb` (trigger) | Any permanent (matching the filter) enters under your control. | — | Hammer of Nazahn, Kappa Cannoneer, Tome of Legends | — | — |
| `perOpp` (trigger) | "For each opponent, up to one target". | one optional target per opponent | King Solomon's Frogs, Tri-Sentinel, Act of Vengeance | — | — |
| `untaps` (trigger) | This permanent becomes untapped (in its controller's untap step). | — | Key to the City | — | — |
| `upkeep` (trigger) | At the beginning of your upkeep. | — | Herald's Horn, Negative Zone Portal, Scrawling Crawler | — | 1 of 3 cards |
| `youAttack` (trigger) | You attack with one or more creatures. | — | Doom's Time Platform, Jocasta, Automaton Avenger | — | 1 of 2 cards |
| `youDiscard` (trigger) | You discard one or more cards (one trigger per discard event; `landOnly`: only if a land card was among them). | — | Containment Construct, Currency Converter | — | — |
| `youDraw` (trigger) | When you draw a card. | — | Astrologian's Planisphere, Data, Exploring Humanity, Iron Man, Armored Avenger, Psychosis Crawler, Thopter Fabricator (+1) | — | 1 of 6 cards |

### Activated ability costs and options (19)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cond` (ability) | Only while this holds. | — | Coin of Fate, Endless Atlas, Scourglass, Transwarp Hub | — | — |
| `discard` (ability) | Cost: discard this many cards. | discard choice | Key to the City, Trading Post | — | 1 of 2 cards |
| `life` (ability) | Cost: pay this much life. | — | Trading Post | — | 1 of 1 cards |
| `reduce` (ability) | The generic part of the cost is reduced by a count (excluding the source when `excludeSelf`). | — | Tamiyo's Logbook | — | — |
| `xCost` (ability) | {X} in the cost: the activator chooses X. | X on the ability | Steel Hellkite | — | — |
| `addCharge` | Cost: put this many named counters (`GameObject.charge`) on the source. | — | Mazemind Tome | — | — |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Angel of the Ruins, Ruin Grinder | Ash Barrens landcycling | — |
| `exileSelf` | Cost: exile the source from your graveyard. | — | King Solomon's Frogs, Phoenix Down | — | — |
| `fromGraveyard` | Works only from the graveyard. | — | Metalwork Colossus, Razorlash Transmogrant, The Falcon, Airship Restored, Tri-Sentinel, Act of Vengeance | — | 1 of 4 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Angel of the Ruins, Locutus, the One Who Speaks, Ruin Grinder | — | — |
| `once` | Only once each turn. | — | Steel Hellkite | — | — |
| `reduceFlat` | Generic cost reduced by n when the count reaches `atLeast`. | — | Razorlash Transmogrant | — | — |
| `removeCharge` | Cost: remove this many charge counters (or other counters) from the source. | — | Dragon's Hoard, Reconnaissance Partition, Tome of Legends | — | — |
| `removeCounter` | Cost: remove a +1/+1 counter from the source. | — | Walking Ballista | — | — |
| `returnArtifact` | Cost: return an artifact you control to its owner's hand. | up-to choice (cards: costReturn) | Master Transmuter | Master Transmuter cost | — |
| `sacArtifacts` | Cost: sacrifice this many artifacts you control. | up-to choice (cards: costSac) | Metalwork Colossus, Trading Post | — | 1 of 2 cards |
| `sacCreature` | Cost: sacrifice a creature (another one when `other`); its power becomes X for the effects. | creature to sacrifice | Reclamation Specialist, The Guardian of Forever, Trading Post | — | 2 of 3 cards |
| `sacrifice` | Sacrifice the source as a cost. | — | Aether Spellbomb, Coin of Fate, Commander's Sphere, Heart-Shaped Herb, Hedron Archive (+7) | greatest-power sacrifice | 2 of 12 cards |
| `tapFilter` | Cost: tap this many untapped creatures that match (summoning sickness does not matter). | up-to choice (cards: costTap) | Relic of Legends | — | — |

### Keywords (15)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `deathtouch` | Keyword ability; automatic. | — | Baleful Strix, Damocles Base, Sword of Kang | — | — |
| `defender` | Keyword ability; automatic. | — | The Guardian of Forever | — | 1 of 1 cards |
| `doubleStrike` | Keyword ability; automatic. | — | Bronze Guardian | — | — |
| `firstStrike` | Keyword ability; automatic. | — | Combustible Gearhulk | — | — |
| `flash` | Keyword ability; automatic. | — | King Solomon's Frogs, Misleading Signpost, Rescue, Pepper Potts, Research Thief, Shimmer Myr (+3) | — | — |
| `flying` | Keyword ability; automatic. | — | Angel of the Ruins, Avengers Quinjet, Baleful Strix, Class-4 Tactical Cube, Damocles Base, Sword of Kang (+39) | — | 5 of 44 cards |
| `haste` | Keyword ability; automatic. | — | K'Vort-Class Raider, N'Yami-Class Mother Ship, Queen's Diamond, The Warring Triad | — | 1 of 4 cards |
| `hexproof` | Keyword ability; automatic. | — | U.S.S. Defiant, Tough Little Ship | — | — |
| `indestructible` | Keyword ability; automatic. | — | Darksteel Citadel, Darksteel Juggernaut, Darksteel Plate, Planet Killer | — | 1 of 4 cards |
| `lifelink` | Keyword ability; automatic. | — | Locutus of Borg | — | — |
| `menace` | Keyword ability; automatic. | — | K'Vort-Class Raider, Ruin Grinder, Tri-Sentinel, Act of Vengeance | — | — |
| `mustAttack` | Attacks each combat if able. | — | Darksteel Juggernaut, Planet Killer | — | — |
| `reach` | Keyword ability; automatic. | — | Panther Robot | — | — |
| `trample` | Keyword ability; automatic. | — | Panther Robot, The Warring Triad, Tri-Sentinel, Act of Vengeance, Vibranium Mining Mech | — | 1 of 4 cards |
| `vigilance` | Keyword ability; automatic. | — | I.K.S. Negh'Var, Imperial Flagship, N'Yami-Class Mother Ship, Queen's Diamond, U.S.S. Enterprise-E, Sovereign | — | 1 of 4 cards |

## 4. Every artifact (223)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Adaptive Omnitool | `attach`, `digArtifact`, `grants`, `equippedAttacks` (trigger), `target` | Yes | — | — |
| Aether Spellbomb | `bounce`, `draw`, `sacrifice`, `target` | — | — | — |
| Alhammarret's Archive | `archive` | — | — | — |
| Ambulatory Reactor | `artifactCreatureMana` | — | — | — |
| Angel of the Ruins | `cycling`, `exile`, `exileExtra`, `fromHand`, `flying`, `ramp`, `etb` (trigger), `target` | — | Angel of the Ruins | — |
| Arcane Signet | `mana` | — | — | Yes |
| Archaeomancer's Map | `landFromHand`, `ramp`, `etb` (trigger), `oppLandEtb` (trigger) | Yes | — | Yes |
| Armory Automaton | `grabEquipment`, `attacks` (trigger), `etb` (trigger) | Yes | — | — |
| Assimilation Assessor | `assessorAssimilate`, `assessorExile`, `attacks` (trigger), `etb` (trigger), `target` | — | — | — |
| Astral Cornucopia | `diamond`, `entersCharge`, `xCost`, `xTimes` | — | — | — |
| Astrologian's Planisphere | `attach`, `countersHost`, `grants`, `jobSelect`, `cast` (trigger), `etb` (trigger), `youDraw` (trigger), `target` | — | — | — |
| Atarka Monument | `animate`, `mana` | — | — | — |
| Avengers Quinjet | `crew`, `fromHandToField`, `flying`, `pickOne`, `regrowFiltered`, `attacks` (trigger), `etb` (trigger), `vehicle` | Yes | — | Yes |
| Baleful Strix | `draw`, `deathtouch`, `flying`, `etb` (trigger) | — | — | — |
| Basilisk Collar | `attach`, `grants`, `target` | — | — | — |
| Behemoth Sledge | `attach`, `grants`, `target` | — | Behemoth Sledge Equip | — |
| Blitzball Stadium | `goForGoal`, `supportUpTo`, `etb` (trigger), `target`, `xCost` | Yes | — | — |
| Blue Mage's Cane | `attach`, `blueMage`, `grants`, `jobSelect`, `equippedAttacks` (trigger), `etb` (trigger), `target` | Yes | — | — |
| Bontu's Monument | `drain`, `reduce`, `cast` (trigger) | — | — | — |
| Borg Scout Sphere | `anthem`, `draw`, `station`, `etb` (trigger) | — | — | — |
| Bronze Guardian | `dynamicPower`, `doubleStrike`, `ward`, `wardOthers` | — | — | — |
| Cait Sith, Fortune Teller | `caitSith`, `scry`, `combatStart` (trigger), `target` | — | — | — |
| Carnelian Orb of Dragonkind | `mana` | — | — | — |
| Champion's Helm | `attach`, `grants`, `target` | — | — | — |
| Charcoal Diamond | `entersTapped`, `mana` | — | — | — |
| Chief of the Foundry | `anthem` | — | — | — |
| Chromatic Lantern | `lanternLands`, `mana` | — | — | — |
| Class-4 Tactical Cube | `anthem`, `flying`, `station`, `etb` (trigger), `token` | — | — | — |
| Co-Option Adjutant | `draw`, `combatDamage` (trigger) | — | — | — |
| Coin of Fate | `cond` (ability), `coinOfFate`, `sacrifice`, `surveil`, `etb` (trigger) | — | — | — |
| Colossus Hammer | `attach`, `grants`, `target` | — | — | — |
| Combustible Gearhulk | `gearhulk`, `firstStrike`, `etb` (trigger), `target` | — | — | — |
| Command Chair | `entersTapped`, `mana`, `poolAny` | — | — | — |
| Command Subadjunct | `anthem` | — | — | — |
| Commander's Sphere | `draw`, `mana`, `sacrifice` | — | — | — |
| Conduit of Worlds | `conduit`, `landsFromGy`, `target` | — | — | — |
| Conformer Shuriken | `attach`, `shuriken`, `equippedAttacks` (trigger), `target` | Yes | — | — |
| Conqueror's Flail | `attach`, `grants`, `silenceOpps`, `target` | — | — | — |
| Containment Construct | `exileDiscarded`, `youDiscard` (trigger) | Yes | — | — |
| Coveted Jewel | `draw`, `jewel`, `mana`, `etb` (trigger) | — | — | — |
| Cultivator's Caravan | `crew`, `mana`, `vehicle` | — | — | — |
| Currency Converter | `discard`, `draw`, `exileDiscarded`, `youDiscard` (trigger), `unstash` | Yes | — | — |
| Cursed Mirror | `mana`, `mirror`, `etb` (trigger) | Yes | — | — |
| Damocles Base, Sword of Kang | `crew`, `deathtouch`, `flying`, `combatDamage` (trigger), `vehicle`, `villainous` | — | — | — |
| Dancer's Chakrams | `attach`, `grants`, `jobSelect`, `etb` (trigger), `target` | — | — | — |
| Darksteel Citadel | `indestructible`, `mana` | — | — | — |
| Darksteel Juggernaut | `dynamicPT`, `indestructible`, `mustAttack` | — | — | — |
| Darksteel Plate | `attach`, `grants`, `indestructible`, `target` | — | — | Yes |
| Data, Exploring Humanity | `discover`, `youDraw` (trigger) | Yes | — | — |
| Doom's Time Platform | `suspend`, `youAttack` (trigger), `target` | Yes | — | Yes |
| Door of Destinies | `anthems`, `charge`, `chooseType`, `cast` (trigger) | — | — | — |
| Dragon Man, Reformed Robot | `dynamicPower`, `gyDiscard`, `flying` | — | — | — |
| Dragon's Hoard | `charge`, `draw`, `mana`, `removeCharge`, `creatureEtb` (trigger) | — | named counters | — |
| Dragonstorm Globe | `enterBonus`, `mana` | — | — | — |
| Duplicant | `duplicate`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Endless Atlas | `cond` (ability), `draw` | — | — | — |
| Etherium Sculptor | `reduce` | — | — | — |
| Everflowing Chalice | `entersCharge`, `mana`, `xCost`, `xTimes` | — | — | — |
| Explorer's Scope | `attach`, `equippedAttacks` (trigger), `target`, `topLandIn` | Yes | — | — |
| Extraction Integrant | `anthem`, `blockShrink` | — | — | — |
| Fellwar Stone | `mana` | — | — | — |
| Fire Diamond | `entersTapped`, `mana` | — | — | — |
| Forsaken Monument | `anthem`, `colorlessBonus`, `gain`, `cast` (trigger) | — | — | — |
| Foundry Inspector | `reduce` | — | — | — |
| Gilded Lotus | `mana` | — | — | — |
| Graaz, Unstoppable Juggernaut | `anthems` | — | — | — |
| H.E.R.B.I.E., Lovable Robot | `flying`, `mana`, `poolAny`, `surveil`, `combatStart` (trigger) | — | — | — |
| Hammer of Nazahn | `attach`, `attachSubjectTo`, `grants`, `mayTarget` (trigger), `permanentEtb` (trigger), `target` | — | — | — |
| Hazoret's Monument | `reduce`, `rummage`, `cast` (trigger) | — | — | — |
| Heart-Shaped Herb | `herb`, `preventFromOpp`, `sacrifice` | — | — | — |
| Hedron Archive | `draw`, `mana`, `sacrifice` | — | — | — |
| Helm of the Host | `attach`, `copyHost`, `combatStart` (trigger), `target` | — | — | — |
| Herald's Horn | `chooseType`, `reduce`, `upkeep` (trigger), `topToHand` | Yes | — | — |
| Heraldic Banner | `anthems`, `chooseType`, `mana` | — | — | — |
| Hero's Blade | `attach`, `attachToSubject`, `grants`, `creatureEtb` (trigger), `target` | Yes | — | Yes |
| Hero's Heirloom | `attach`, `grants`, `target` | — | Hero's Heirloom Equip | — |
| Hive Mind Coprocessor | `draw`, `lose`, `pass`, `pickOne`, `combatDamage` (trigger) | — | — | Yes |
| Howling Mine | `howling` | — | — | — |
| Hugh, First of Many | `hughReplicate`, `cast` (trigger) | — | — | — |
| Hulkbuster Armor | `attach`, `grants`, `target` | — | — | — |
| I.K.S. Negh'Var, Imperial Flagship | `anthem`, `flying`, `vigilance`, `station` | — | — | — |
| Ichor Wellspring | `draw`, `etb` (trigger), `leavesToGy` (trigger) | — | — | — |
| Infernal Idol | `draw`, `lose`, `mana`, `sacrifice` | — | — | — |
| Inspiring Statuary | `improviseOthers` | Yes | — | — |
| Iron Man, Armored Avenger | `counters`, `grantAttackers`, `flying`, `attacks` (trigger), `youDraw` (trigger), `target` | — | — | Yes |
| Iron Monger, Sadistic Tycoon | `countersAll`, `flying`, `connives` (trigger) | — | — | — |
| Jefferies Tube | `charge`, `draw`, `pump`, `putHandUpTo`, `target` | — | — | — |
| Jocasta, Automaton Avenger | `countersSelf`, `flying`, `returnAttacking`, `combatDamage` (trigger), `youAttack` (trigger) | Yes | — | — |
| Jurati, Cordial Queen | `copyToken`, `combatDamage` (trigger), `target` | — | — | — |
| K't'inga-Class Battle Cruiser | `flying`, `pump`, `station`, `attacks` (trigger), `etb` (trigger), `target` | Yes | — | — |
| K'Vort-Class Raider | `anthem`, `flying`, `haste`, `menace`, `station` | — | — | — |
| Kappa Cannoneer | `counters`, `improvise`, `pump`, `permanentEtb` (trigger), `ward` | Yes | — | — |
| Key to the City | `discard` (ability), `draw`, `pump`, `pay` (trigger), `untaps` (trigger), `target` | — | — | — |
| Kimoyo Beads | `blinkSelf`, `draw`, `gain`, `pickOne`, `endStep` (trigger), `token` | — | — | — |
| King Solomon's Frogs | `draw`, `exile`, `exileSelf`, `flash`, `monarch`, `etb` (trigger), `mayTarget` (trigger), `perOpp` (trigger), `target` | — | — | — |
| Korok, Liberated Rage | `pumpAll`, `attacks` (trigger) | — | — | — |
| Lightning Greaves | `attach`, `grants`, `target` | — | — | Yes |
| Locutus of Borg | `lifelink`, `combatDamage` (trigger), `token` | — | — | — |
| Locutus, the One Who Speaks | `anthem`, `damage`, `fromHand`, `gain`, `target` | — | — | — |
| Loki's Scepter | `borrow`, `mana`, `etb` (trigger), `target` | — | — | — |
| Malfunctioning Holodeck | `exileHeld`, `holdsExile`, `etb` (trigger), `target`, `ward` | — | — | — |
| Marble Diamond | `entersTapped`, `mana` | — | — | — |
| Mask of Memory | `attach`, `discard`, `draw`, `combatDamage` (trigger), `target` | Yes | — | Yes |
| Master of Etherium | `anthem`, `dynamicPT` | — | — | — |
| Master Transmuter | `putArtifact`, `returnArtifact` | — | Master Transmuter cost | — |
| Maturation Chamber | `chamberTokens`, `charge`, `cast` (trigger) | — | — | — |
| Mazemind Tome | `addCharge`, `counterExile`, `draw`, `scry` | — | — | — |
| Memory Guardian | `flying`, `selfReduce` | — | — | — |
| Metallic Mimic | `chooseType`, `chosenIsType`, `enterBonus` | — | — | — |
| Metalwork Colossus | `fromGraveyard`, `reduceByArtifactMv`, `sacArtifacts`, `toHandSelf` | — | — | — |
| Meteor Golem | `destroy`, `etb` (trigger), `target` | — | — | — |
| Midnight Angel Armor | `attach`, `attachToken`, `grants`, `etb` (trigger), `target` | — | — | — |
| Millikin | `mana` | — | — | Yes |
| Mind Stone | `draw`, `mana`, `sacrifice` | — | — | Yes |
| Mind's Eye | `draw`, `oppDraw` (trigger), `pay` (trigger) | — | — | — |
| Mirage Mirror | `mirrorTarget`, `target` | — | — | — |
| Misleading Signpost | `flash`, `mana`, `redirect`, `etb` (trigger), `target` | — | Misleading Signpost | — |
| Myr Battlesphere | `attacks` (trigger), `etb` (trigger), `tapMyr`, `token` | — | Myr Battlesphere | — |
| Myr Retriever | `regrow`, `dies` (trigger), `target` | — | — | — |
| N'Yami-Class Mother Ship | `crew`, `flying`, `haste`, `vigilance`, `combatDamage` (trigger), `topToField`, `vehicle` | Yes | — | Yes |
| Negative Zone Portal | `portalExile`, `portalFlip`, `upkeep` (trigger), `target` | — | — | Yes |
| Nettlecyst | `attach`, `grants`, `livingWeapon`, `etb` (trigger), `target` | — | — | — |
| Nevinyrral's Disk | `destroyAllTypes`, `entersTapped` | — | — | — |
| One, Borg Evolved | `anthem`, `wardArtifactCreatures` | — | — | — |
| Optimization Annex | `chargeBonus` | — | — | — |
| Orb of Dragonkind | `lookTake`, `mana`, `sacrifice` | Yes | — | — |
| Ornithopter of Paradise | `flying`, `mana` | — | — | — |
| Palladium Myr | `mana` | — | — | — |
| Panther Habit | `attach`, `grants`, `target` | — | — | — |
| Panther Robot | `reach`, `trample`, `selfReduce` | — | — | — |
| Patchwork Banner | `anthem`, `chooseType`, `mana` | — | — | Yes |
| Phoenix Down | `exileSelf`, `phoenixDown`, `target` | — | — | — |
| Planet Killer | `flying`, `indestructible`, `mustAttack`, `planetKiller`, `combatDamage` (trigger) | — | — | — |
| Progenitor's Icon | `chooseType`, `flashNext`, `mana` | — | — | — |
| Psychosis Crawler | `dynamicPT`, `lose`, `youDraw` (trigger) | — | — | — |
| Queen's Diamond | `diamond`, `flying`, `haste`, `vigilance`, `station` | — | — | — |
| Razorlash Transmogrant | `cantBlock`, `fromGraveyard`, `reduceFlat`, `returnSelf` | — | — | — |
| Reaper's Scythe | `attach`, `grants`, `jobSelect`, `soulCounters`, `endStep` (trigger), `etb` (trigger), `target` | — | — | — |
| Reclamation Specialist | `draw`, `sacCreature` | — | — | — |
| Reconnaissance Partition | `draw`, `entersCharge`, `ramp`, `removeCharge` | — | — | — |
| Relic of Legends | `addPoolAny`, `mana`, `tapFilter` | Yes | — | — |
| Rescue, Pepper Potts | `flash`, `flying`, `rescue`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| Research Thief | `draw`, `flash`, `flying`, `combatDamage` (trigger) | — | — | — |
| Rhonas's Monument | `pump`, `reduce`, `cast` (trigger), `target` | — | — | — |
| Royal Talon Fighter Jet | `crew`, `flying`, `soldiersPerCounters`, `attacks` (trigger), `etb` (trigger), `vehicle`, `xCost`, `xCounters` | — | — | — |
| Ruin Grinder | `cycling`, `fromHand`, `menace`, `ramp`, `dies` (trigger), `wheelMay` | — | Ruin Grinder | — |
| S.S. Botany Bay | `botanyExile`, `botanyReturn`, `flying`, `station`, `combatDamage` (trigger) | — | — | Yes |
| Sage's Nouliths | `attach`, `grants`, `jobSelect`, `equippedAttacks` (trigger), `etb` (trigger), `target`, `untapTarget` | — | — | Yes |
| Scourglass | `cond` (ability), `destroyAllExcept`, `sacrifice` | — | — | — |
| Scrawling Crawler | `draw`, `lose`, `oppDraw`, `oppDraw` (trigger), `upkeep` (trigger) | — | — | — |
| Seven of Nine, Tertiary Adjunct | `lootCharge` | — | — | — |
| Shimmer Myr | `flashFor`, `flash` | — | — | — |
| Shuri's Fabricator | `reanimateFinal`, `etb` (trigger), `target`, `vibranium` | — | — | — |
| Shuttlecraft Galileo | `flying`, `pumpAll`, `station`, `attacks` (trigger), `landfall` (trigger), `token` | Yes | — | — |
| Silver Myr | `mana` | — | — | — |
| Skullclamp | `attach`, `draw`, `grants`, `equippedDies` (trigger), `target` | — | — | Yes |
| Skysovereign, Consul Flagship | `crew`, `damage`, `flying`, `attacks` (trigger), `etb` (trigger), `target`, `vehicle` | — | — | — |
| Sol Ring | `mana` | — | — | Yes |
| Solemn Simulacrum | `draw`, `ramp`, `dies` (trigger), `etb` (trigger) | Yes | — | — |
| Soul-Guide Lantern | `draw`, `exileCard`, `exileOppGraveyards`, `sacrifice`, `etb` (trigger), `target` | — | — | — |
| Spire Golem | `flying`, `selfReduce` | — | — | — |
| Starfleet Communicator | `attach`, `communicator`, `copySpell`, `cast` (trigger), `equippedAttacks` (trigger), `target` | — | — | — |
| Starship Enterprise | `charge`, `draw`, `flying`, `station`, `combatDamage` (trigger), `landfall` (trigger) | — | — | — |
| Steel Hellkite | `xCost` (ability), `destroyMvDamaged`, `flying`, `once`, `pump` | — | — | — |
| Steel Overseer | `countersAll` | — | — | — |
| Stonespeaker Crystal | `draw`, `exileOppGraveyards`, `mana`, `sacrifice` | Yes | — | Yes |
| Stratagem Emulator | `dies` (trigger), `token` | — | — | — |
| Summoning Materia | `attach`, `grants`, `target`, `topCast`, `topCastAttached` | — | — | — |
| Supplementation Node | `countersSubject`, `combatDamage` (trigger) | — | — | Yes |
| Swiftfoot Boots | `attach`, `grants`, `target` | — | — | Yes |
| Sword of Light and Shadow | `attach`, `gain`, `grants`, `regrowUpTo`, `combatDamage` (trigger), `target` | — | — | — |
| Sword of the Animist | `attach`, `grants`, `ramp`, `equippedAttacks` (trigger), `target` | — | — | — |
| Talisman of Conviction | `mana` | — | — | — |
| Talisman of Creativity | `mana` | — | — | Yes |
| Talisman of Dominance | `mana` | — | — | — |
| Talisman of Hierarchy | `mana` | — | — | Yes |
| Talisman of Impulse | `mana` | — | — | — |
| Talisman of Indulgence | `mana` | — | — | — |
| Talisman of Progress | `mana` | — | — | — |
| Tamiyo's Logbook | `reduce` (ability), `draw` | — | — | — |
| Tangleweave Armor | `attach`, `grants`, `livingWeapon`, `etb` (trigger), `target` | — | — | — |
| The Beacon of Kahless | `mana`, `poolAny` | — | — | — |
| The Borg Queen | `anthem`, `borgReveal`, `attacks` (trigger), `etb` (trigger), `target` | — | — | — |
| The Falcon, Airship Restored | `crew`, `fromGraveyard`, `flying`, `reanimate`, `returnSelf`, `sacSelf`, `combatDamage` (trigger), `mayTarget` (trigger), `target`, `vehicle` | — | — | Yes |
| The Fantasticar | `animateSelf`, `fantasticar`, `flying`, `cast` (trigger), `vehicle` | Yes | — | — |
| The Guardian of Forever | `defender`, `returnSubjectEnd`, `sacCreature` | — | — | Yes |
| The Immortal Sun | `anthem`, `immortalSun`, `reduce` | — | — | Yes |
| The Spear of Bashenga | `attach`, `destroy`, `grants`, `monarch`, `equippedAttacks` (trigger), `etb` (trigger), `target` | — | — | — |
| The Sword of Kahless | `attach`, `grants`, `lookPut`, `equippedAttacks` (trigger), `target` | — | — | Yes |
| The Warring Triad | `creatureIfGy`, `flying`, `haste`, `trample`, `mana` | Yes | — | — |
| Thopter Fabricator | `crew`, `flying`, `youDraw` (trigger), `token`, `vehicle` | — | — | — |
| Thought Monitor | `draw`, `flying`, `selfReduce`, `etb` (trigger) | — | — | — |
| Thought Vessel | `mana`, `noMaxHand` | — | — | Yes |
| Thran Dynamo | `mana` | — | — | Yes |
| Tome of Legends | `charge`, `draw`, `entersWith`, `removeCharge`, `creatureAttacks` (trigger), `permanentEtb` (trigger) | — | named counters | — |
| Torrential Gearhulk | `castFreeExile`, `flash`, `etb` (trigger), `mayTarget` (trigger), `target` | Yes | — | — |
| Trading Post | `discard` (ability), `life` (ability), `draw`, `gain`, `regrow`, `sacArtifacts`, `sacCreature`, `target`, `token` | — | — | Yes |
| Trailblazer's Boots | `attach`, `grants`, `target` | — | — | — |
| Transwarp Hub | `cond` (ability), `pump`, `station`, `etb` (trigger), `target`, `transwarp` | — | — | — |
| Tri-Sentinel, Act of Vengeance | `damage`, `fromGraveyard`, `flying`, `menace`, `trample`, `etb` (trigger), `perOpp` (trigger), `target`, `unearth` | — | — | — |
| Type-03 Borg Vessel | `flying`, `reduce`, `station`, `cast` (trigger), `token` | — | — | — |
| U.S.S. Defiant, Mirror Migrant | `flash`, `flying`, `phaseOutSelf`, `phaseOutTarget`, `station`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| U.S.S. Defiant, Tough Little Ship | `destroy`, `flying`, `hexproof`, `station`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| U.S.S. Enterprise-C, Time-Tossed | `flying`, `redrawHand`, `station`, `dies` (trigger), `etb` (trigger) | Yes | — | — |
| U.S.S. Enterprise-E, Sovereign | `destroyAll`, `flying`, `vigilance`, `station`, `etb` (trigger) | — | — | — |
| U.S.S. Farragut, Bold Explorer | `flying`, `putHandUpTo`, `station`, `landfall` (trigger) | — | — | — |
| U.S.S. Prometheus, Prototype | `damageOtherOpps`, `flying`, `station`, `combatDamage` (trigger) | — | — | — |
| U.S.S. Stargazer, Here and There | `attackingToken`, `flying`, `station`, `attacks` (trigger) | — | U.S.S. Stargazer pilot | — |
| Ultron, Unlimited | `connive`, `flying`, `attacks` (trigger), `connives` (trigger), `pay` (trigger), `token` | — | — | — |
| Unstable Molecule Suit | `attach`, `grants`, `target` | — | — | — |
| Unwinding Clock | `unwinding` | — | — | — |
| Vanquisher's Banner | `anthem`, `chooseType`, `draw`, `cast` (trigger) | — | — | — |
| Vibranium Mining Mech | `crew`, `trample`, `pump`, `attacks` (trigger), `etb` (trigger), `vehicle`, `vibranium` | — | — | Yes |
| Vibranium Strike Gauntlets | `attach`, `grants`, `flash`, `etb` (trigger), `target` | — | — | — |
| Vic Fontaine, One Night Only | `pump`, `youDraw` (trigger), `target` | Yes | — | — |
| Vision, Synthezoid Avenger | `countersSelf`, `flying`, `phaseOutSelf`, `pickOne`, `cast` (trigger) | — | — | — |
| Võx, Child of the Collective | `etb` (trigger), `firstMain` (trigger), `vox` | — | — | — |
| Walking Ballista | `counters`, `damage`, `removeCounter`, `target`, `xCost`, `xCounters`, `xTimes` | — | — | — |
| War Machine, Avenging Arsenal | `grantAttackers`, `flying`, `attacks` (trigger) | — | — | — |
| Wayfarer's Bauble | `ramp`, `sacrifice` | — | — | — |
| Whispersilk Cloak | `attach`, `grants`, `target` | — | — | Yes |
| White Auracite | `exileHeld`, `holdsExile`, `mana`, `etb` (trigger), `target` | — | — | — |
| Wrecking Ball Arm | `attach`, `grants`, `target` | — | — | — |
