# Lands: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 251 lands of the fully supported precons, who makes its choice, and which human-like browser test reaches it. Basic lands are included. Artifact lands are in [artifacts.md](artifacts.md). How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 251 |
| Unique mechanics | 80 |
| Cards where the app still picks for you | **0** |
| Mechanics with a player choice | 14 |
| … with a seeded phone test | 14 |
| … without one | **0** (0 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 37 |
| Cards reached by the soaks | 45 |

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

### Casting, costs and card rules (10)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `chooseNot` | `chooseType: 'color'`: any colour but this one. | — | Thriving Grove; Thriving Isle; Thriving Moor | Thriving Grove (chosen), Thriving Isle (chosen), Thriving Moor (chosen), Big Apple, 3 a.m. (chosen) | 2 of 3 cards |
| `chooseType` | As it enters, the controller chooses a creature type or a colour. | colour or creature type on the cast screen | Big Apple, 3 a.m.; Secluded Courtyard; Temple of the Dragon Queen; Thriving Grove; Thriving Isle (+2) | Temple of the Dragon Queen (chosen), Serra's Emissary (chosen), Windcrag Siege (chosen), Metallic Mimic (chooseType), Herald's Horn (chooseType), Progenitor's Icon (chooseType), Patchwork Banner (chooseType) | 6 of 7 cards |
| `entersCharge` | Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). | — | Tendo Ice Bridge | — | — |
| `entersTapped` | Enters tapped. | — | Arcane Sanctum; Barren Moor; Big Apple, 3 a.m.; Blossoming Sands; Bojuka Bog (+87) | — | 27 of 92 cards |
| `entersTappedOver` | Enters tapped unless its controller controls this many other lands or fewer (fast lands). | — | Razorverge Thicket | — | — |
| `entersTappedUnless` | Enters tapped unless this condition holds when it enters. | — | Bountiful Promenade; Canopy Vista; Castle Locthwain; Choked Estuary; Cinder Glade (+46) | Temple of the Dragon Queen (revealLand) | 6 of 51 cards |
| `entersWith` | Enters with this many counters. | — | Llanowar Reborn | named counters | 1 of 1 cards |
| `landTypes` | Land subtypes (Forest, Island, ...) for land-fetching effects. | — | Canopy Vista; Canyon Slough; Cinder Glade; Coastal Peak; Contaminated Aquifer (+39) | — | 7 of 44 cards |
| `noMaxHand` | You have no maximum hand size. | — | Reliquary Tower | — | — |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Academy Ruins; Bojuka Bog; Buried Ruin; Demolition Field; Emeria, the Sky Ruin (+23) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip, Hall of Oracles (target), Cleric Class (levelUp) | — |

### Effects (46)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addMovedCounter` | move a counter onto it. The counter removed for this ability's cost goes on the target (Nesting Grounds, Rikku). | target | Nesting Grounds | — | — |
| `addPool` | add {G}{G}. Add mana to your pool; `allTurn`: it stays until end of turn. | — | Mage-Ring Network | Mage-Ring Network (removeChargeX), Jaya Ballard (addPool) | — |
| `animate` | becomes a 3/3 Elemental creature with hexproof until end of turn. The source becomes a creature until end of turn (Sarkhan, Atarka Monument). | — | Lumbering Falls; Mutavault; Restless Anchorage; Restless Prairie; Restless Spire | Restless Spire (animate), Restless Anchorage (animate), Lumbering Falls (animate) | 2 of 5 cards |
| `beacon` | put your commander into your hand from the command zone. Put your commander from the command zone into your hand. | — | Command Beacon | — | — |
| `bottomCard` | put it on the bottom of your library. Mistveil Plains: the target graveyard card goes to the bottom of your library. | target | Mistveil Plains | Mistveil Plains (bottomCard) | — |
| `charge` | put 1 counter on this. Put N charge counters: on the target, on the source (`self`), or on your best Spacecraft or artifact (`best`). | — | Mage-Ring Network | Jean-Luc Picard, Luminary (chargeShip), Mage-Ring Network (charge) | — |
| `commanderCounter` | a +1/+1 (or loyalty) counter on that commander. A +1/+1 counter on the target commander, or a loyalty counter if it is a planeswalker (Forge of Heroes). | target | Forge of Heroes | — | — |
| `connive` | it connives (draw a card, then discard a card; a nonland discard puts a +1/+1 counter on it). Connive: draw a card, then discard a card; a nonland discard puts a +1/+1 counter on the conniver (this, the target or the subject). | target | Villainous Hideout | Baron Strucker, HYDRA Overlord (mayDo) | — |
| `counters` | you may +1 counter | target | Hall of Oracles; Ruins of Oran-Rief | Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Hall of Oracles (target), Michelangelo, the Heart (counters), Ozolith, the Shattered Spire (counters), Benevolent Hydra (counters), Ruins of Oran-Rief (counters) | — |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Gavony Township | — | — |
| `countersEach` | put 1 +1/+1 counters on each creature and Vehicle you control. +1/+1 counters on each permanent you control that matches. | — | Novijen, Heart of Progress; Oran-Rief, the Vastwood | Leonardo, the Balance (mayDo), Novijen, Heart of Progress (countersEach) | — |
| `damageYou` | deal 1 damage to you. The source deals n damage to you (City of Brass). | — | City of Brass | — | — |
| `demolish` | destroy a nonbasic land; both players may fetch a basic. Demolition Field: destroy the target land; its controller may search for a basic land, then you may. | target | Demolition Field | Demolition Field (demolish) | — |
| `destroy` | destroy | target | Tectonic Edge | White Orchid Phantom (destroy), Kinetic Ooze (destroy), Trygon Predator (destroy), Krosan Grip (splitSecond), Ugin, the Ineffable (destroy), Tectonic Edge (destroy), Binding the Old Gods (f:saga), Liliana, Death Wielder (destroy), Wickerbough Elder (removeMinus) | — |
| `discard` | discard 2 | — | Desolate Lighthouse | Faithful Mending (discard), Pull from Tomorrow (discard), Currency Converter (discard), Liliana's Reaver (discard), Mask of Memory (discard) | — |
| `draw` | Draw cards. | — | Barren Moor; Baxter Building; Blighted Cataract; Bonders' Enclave; Bountiful Landscape (+27) | Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Staff of the Storyteller (removeCharge), Jace, Multiverse Architect (draw), Garruk, Primal Hunter (draw), Endbringer (draw), Vraska, Betrayal's Sting (proliferate) | 17 of 32 cards |
| `eachLoot` | each player draws a card, then discards a card. Each player draws a card, then discards a card. | — | Geier Reach Sanitarium | Geier Reach Sanitarium (eachLoot) | — |
| `exileAllGraveyards` | exile all graveyards. Exile every graveyard. | — | Scavenger Grounds | — | 1 of 1 cards |
| `exileGraveyard` | exile target player's graveyard | target | Bojuka Bog | — | — |
| `flashTurn` | you may cast spells this turn as though they had flash. You may cast spells this turn as though they had flash (Alchemist's Refuge). | — | Alchemist's Refuge | Alchemist's Refuge (flashTurn) | — |
| `gain` | gain X life | — | Blossoming Sands; Earth, Sector 001; Graypelt Refuge; High Market; Kazandu Refuge (+8) | — | — |
| `graft` | you may move a +1/+1 counter from this onto the creature that entered. Graft (702.58): move a +1/+1 counter from the source onto the creature that entered. | — | Llanowar Reborn | Plaxcaster Frogling (mayDo), Llanowar Reborn (mayDo) | 1 of 1 cards |
| `hideaway` | hideaway 4. Hideaway: exile one of the top n cards face down (the player chooses), the rest to the bottom in a random order. | — | Mosswort Bridge; Spinerock Knoll | Fight Rigging (hideaway) | 2 of 2 cards |
| `hideout` | sacrifice this; when you do, fetch a basic Forest, Plains, Island tapped and gain 1 life. Sacrifice the source; when you do, find a basic land of these types and gain 1 life (Brokers Hideout). | — | Brokers Hideout; Riveteers Overlook | — | — |
| `lookTake` | look at the top 4; take a Hero. `anyOrder`: its controller orders the cards that go to the bottom (else they go there in a random order). | — | Avengers Tower | Ingenious Smith (take), Director Nick Fury (take), Adaptive Omnitool (take), Avengers Tower (bottomOrder), Avengers Tower (take) | — |
| `lose` | lose 3 life | — | Castle Locthwain | — | — |
| `map` | create a Map token. Create a Map token. | — | Restless Anchorage | Map (map) | — |
| `minus` | put a -1/-1 counter on the target. Put N -1/-1 counters on the target, or on the source. | target | Ifnir Deadlands | Incremental Blight (extraTargets), Blowfly Infestation (minus), Channeler Initiate (minus), Contagion Clasp (minus), Hapatra, Vizier of Poisons (minus), Skinrender (minus), Grim Poppet (removeMinus), Ifnir Deadlands (minus), The Scorpion God (minus) | — |
| `monarch` | become the monarch | — | Throne of the High City | — | — |
| `playHidden` | you may play the hidden card without paying its mana cost. The player may play the hidden card without paying its mana cost, now, whatever its timing. | — | Mosswort Bridge; Spinerock Knoll | Mosswort Bridge (play) | 2 of 2 cards |
| `poolAny` | add 1 mana in any combination of colours. Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). | colour on the ability | Baxter Building; Cascading Cataracts; Hall of Oracles; Lazotep Quarry | Cosmic Crucible (poolMix), H.E.R.B.I.E., Lovable Robot (poolAny), The Beacon of Kahless (poolAny), Command Chair (poolAny), Springleaf Drum (poolAny), Lazotep Quarry (poolAny) | — |
| `pump` | +1/+0 until end of turn | target | Escape Tunnel; Hidden Hideout; Kessig Wolf Run; Plaza of Heroes; Rogue's Passage (+4) | Eldrazi Confluence, Turtle Lair (pump), Deekah, Fractal Theorist (pump), Plaxcaster Frogling (pump) | — |
| `pumpAll` | your creatures gain haste until end of turn | — | Restless Prairie | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick), Return of the Wildspeaker (modes) | 1 of 1 cards |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | — | Ash Barrens; Blighted Woodland; Bountiful Landscape; Contaminated Landscape; Escape Tunnel (+10) | Ash Barrens landcycling, Assassin's Trophy (ramp), Quandrix Cultivator (ramp), Riveteers Overlook (ramp), Binding the Old Gods (f:saga) | 9 of 15 cards |
| `reanimate` | reanimate | target | Emeria, the Sky Ruin | Angel of Indemnity (reanimate), Karmic Guide (reanimate), Primary Research (reanimate), Teshar, Ancestor's Apostle (reanimate), Persist (reanimate) | — |
| `regrow` | return that card to hand | target | Buried Ruin; Haven of the Spirit Dragon; Memorial to Folly | Puca's Covenant (mayDo), Artisan of Kozilek (regrow), Spawnbed Protector (regrow), Grave Venerations (regrow), Puca's Covenant (regrow) | — |
| `returnOwn` | return a land you control to its owner's hand. Return a permanent you control that matches to its owner's hand (bounce lands): your choice. | — | Boros Garrison; Golgari Rot Farm; Gruul Turf; Izzet Boilerworks; Rakdos Carnarium (+2) | Boros Garrison (returnOwn) | 5 of 7 cards |
| `sacOwn` | sacrifice 2 lands. Lotus Field: sacrifice this many of your permanents that match. | — | Lotus Field | Lotus Field (costSac) | 1 of 1 cards |
| `scry` | scry 1. Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. | — | Lorehold Campus; Prismari Campus; Quandrix Campus; Restless Spire; Temple of Abandon (+8) | Mazemind Tome (scry), Hermes, Overseer of Elpis (scry), Cait Sith, Fortune Teller (scry), Plan for All Outcomes (scry) | 1 of 13 cards |
| `shoreLeave` | this becomes a copy of it until end of turn. The source becomes a copy of the target until end of turn (not legendary, a Robot artifact). | target | Shore Leave Planet | — | — |
| `surveil` | surveil 1. Look at the top n cards; each one stays or goes to the graveyard. | — | Fields of Strife; Paradox Gardens; Spectacle Summit | Coin of Fate (surveil), H.E.R.B.I.E., Lovable Robot (surveil), Vanguard Seraph (surveil), Fandaniel, Telophoroi Ascian (surveil), B'Elanna Torres, Scrapper (surveil), Prismari Charm (surveil) | — |
| `token` | make 1 1/1 Shapeshifter | — | Big Apple, 3 a.m.; Foundry of the Consuls; Grove of the Guardian; Kher Keep; Spawning Bed | Vile Redeemer (payTrigger), Flourishing Defenses (mayDo), Kher Keep (token), Kazandu Tuskcaller (levelUp), Spawning Bed (token), Ulamog's Dreadsire (token) | 1 of 5 cards |
| `topdeck` | put the target card on top of your library. Put the target creature card from your graveyard on top of your library. | target | Witch's Cottage | — | — |
| `topFromGy` | put it on top of your library. Put the target card from your graveyard on top of your library. | target | Academy Ruins; Mystic Sanctuary | Mystic Sanctuary (topFromGy) | — |
| `vibranium` | create a tapped Vibranium token. Create tapped Vibranium tokens (indestructible artifacts: {T}: add {C}, not for nonartifact spells). | — | The Great Mound | — | — |
| `zombieCopy` | create a token that's a copy of this, except it's a 4/4 black Zombie with no mana cost. A 4/4 black Zombie token copy: of the source, a Zombie too and without a mana cost (eternalize), or of the exiled target, a Zombie only (Lazotep Quarry). | target | Lazotep Quarry | Lazotep Quarry (xTargetMv), Fanatic of Rhonas (zombieCopy), Champion of Wits (zombieCopy) | — |

### Triggers (8)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `anyEtb` (trigger) | Any creature enters, whoever controls it. | — | Llanowar Reborn | — | 1 of 1 cards |
| `attacks` (trigger) | When it attacks. | — | Restless Anchorage; Restless Prairie; Restless Spire | Flameblast Dragon's X, Myr Battlesphere | 2 of 3 cards |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Seraph Sanctuary | — | — |
| `etb` (trigger) | When it enters. | — | Blossoming Sands; Bojuka Bog; Boros Garrison; Brokers Hideout; Earth, Sector 001 (+28) | Misleading Signpost, The Reaper, King No More (minusUpTo) | 8 of 33 cards |
| `may` (trigger) | "You may" on an effect: the player is asked as it resolves. | asked: yes or no | Llanowar Reborn | The Fantasticar (mayDo), Hero's Blade (mayDo), Sarkhan, Dragon Ascendant (mayDo), Baron Strucker, HYDRA Overlord (mayDo), Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Captain Marvel, Apex Avenger (mayDo), Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo), Superior Foes of Spider-Man (mayDo), God-Eternal Bontu (mayDo), Alisaie Leveilleur (mayDo), Alphinaud Leveilleur (mayDo), U.S.S. Enterprise-C, Time-Tossed (mayDo), Jocasta, Automaton Avenger (mayDo), Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo), Explorer's Scope (mayDo), Herald's Horn (mayDo), Silver Surfer, Galactus's Herald (mayDo), Cosmic Crucible (mayDo), Archnemesis (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Excavation Technique (mayDo), Creative Technique (mayDo), Replication Technique (demonstrateTo), Niv-Mizzet, Ghost Counsel (mayDo), Ancient Cornucopia (mayDo), Nykthos Paragon (mayDo), Suture Priest (mayDo), Swarm Intelligence (mayDo), Living Lore (mayDo), Plaxcaster Frogling (mayDo), Llanowar Reborn (mayDo), Terastodon (mayDo), Champion of Wits (mayDo), Kozilek's Return (mayDo), Flourishing Defenses (mayDo), Puca's Covenant (mayDo) | 1 of 1 cards |
| `mayTarget` (trigger) | "You may" on a targeted trigger. | target or decline | Emeria, the Sky Ruin; Mystic Sanctuary; Witch's Cottage | Loran of the Third Path (mayTarget), Rescue, Pepper Potts (mayTarget), Cloud, Ex-SOLDIER (mayTarget), Undead Butler (mayTarget), Hatut Zeraze Strike Force (mayTarget), Jean-Luc Picard, Luminary (mayTarget), Glorybringer (mayTarget), King Solomon's Frogs (mayTarget), Frontier Siege (mayTarget), Oversold Cemetery (mayTarget), Witch's Cottage (mayTarget), Sanctum Gargoyle (mayTarget), Excava, the Risen Past (raiseSpirit), Skyclave Apparition (exileLinked), White Orchid Phantom (destroy), Muddle, the Ever-Changing (mirrorMyriad), Mystic Sanctuary (topFromGy), Renegade Bull (exileCopyCast), Diluvian Primordial (perOpp), Trygon Predator (destroy), Hapatra, Vizier of Poisons (minus) | — |
| `selfTapped` (trigger) | The source becomes tapped (Lieutenant Sulu). | — | City of Brass | — | — |
| `upkeep` (trigger) | At the beginning of your upkeep. | — | Emeria, the Sky Ruin | — | — |

### Activated ability costs and options (14)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cond` (ability) | Only while this holds. | — | Baxter Building; Bonders' Enclave; Hall of Oracles; Mistveil Plains; Mosswort Bridge (+3) | — | 2 of 8 cards |
| `xCost` (ability) | {X} in the cost: the activator chooses X. | X on the ability | Kessig Wolf Run; Lazotep Quarry | Kessig Wolf Run (xCost), Steel Hellkite (xCost), Shark Typhoon (xCost), Lazotep Quarry (xTargetMv), Hydra Broodmaster (xCost), Arashi, the Sky Asunder (xCost), Arashi, the Sky Asunder (fromHand) | — |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Ash Barrens; Barren Moor; Bountiful Landscape; Canyon Slough; Coastal Peak (+20) | Ash Barrens landcycling, Shark Typhoon (xCost) | 18 of 25 cards |
| `exileSelf` | Cost: exile the source from your graveyard. | — | Plaza of Heroes | — | — |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Ash Barrens; Barren Moor; Bountiful Landscape; Canyon Slough; Coastal Peak (+20) | Magma Opus (fromHand), Rousing Refrain (suspend), Arashi, the Sky Asunder (fromHand) | 18 of 25 cards |
| `payLifeIdentity` | Cost: pay life equal to the number of colours in your commander's identity. | — | War Room | — | — |
| `removeChargeX` | Remove any number of charge counters: X is how many (Mage-Ring Network). | how many counters to remove, on the ability | Mage-Ring Network | Mage-Ring Network (removeChargeX) | — |
| `removeCounterFrom` | Cost: remove a counter from a permanent you control (nonland ones only, or any). | permanent to take the counter from, then its kind | Nesting Grounds | O'aka, Traveling Merchant (counterKind) | — |
| `sacArtifacts` | Cost: sacrifice this many artifacts you control. | up-to choice (cards: costSac) | Phyrexia's Core | Sai's cost | — |
| `sacCreature` | `permanent`: any matching permanent, not only a creature; `mv`: X is its mana value instead (Bosh, Iron Golem). | creature or other permanent to sacrifice | High Market; Lazotep Quarry | Trading Post (costSac), Carrion Feeder (sacCreature), Ghoulcaller Gisa (sacCreature), Reclamation Specialist (sacCreature), Ayara, First of Locthwain (sacCreature), Osgir, the Reconstructor (sacCreature), Pia Nalaar (sacCreature), Bosh, Iron Golem (sacCreature), Audacious Reshapers (sacCreature), Quintorius, Loremaster (playLinkedFree), Lazotep Quarry (poolAny) | — |
| `sacPermanent` | Cost: sacrifice a permanent you control that matches (a Treasure). | up-to choice (cards: costSac) | Ifnir Deadlands; Lazotep Quarry; Scavenger Grounds | Professional Face-Breaker (costSac), Professional Face-Breaker (improvise), Trading Post (costSac) | 1 of 3 cards |
| `sacrifice` | Sacrifice the source as a cost. | — | Blighted Cataract; Blighted Woodland; Bountiful Landscape; Buried Ruin; Command Beacon (+21) | greatest-power sacrifice | 8 of 26 cards |
| `tapFilter` | Cost: tap this many untapped creatures that match (summoning sickness does not matter). | up-to choice (cards: costTap) | Grove of the Guardian | Cryptbreaker (costTap), Shimmer Dragon (costTap), Grove of the Guardian (costTap), Springleaf Drum (costTap) | — |
| `xTargetMv` | The target's mana value is X (Lazotep Quarry). | the card; X is its mana value | Lazotep Quarry | Lazotep Quarry (xTargetMv), Sequence Engine (xTargetMv) | — |

### Keywords (2)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `hexproof` | Keyword ability; automatic. | — | Lotus Field | — | 1 of 1 cards |
| `indestructible` | Keyword ability; automatic. | — | Cascading Cataracts | — | — |

## 4. Every land (251)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Academy Ruins | `target`, `topFromGy` | — | — | — |
| Adarkar Wastes | — | — | — | — |
| Alchemist's Refuge | `flashTurn` | — | Alchemist's Refuge (flashTurn) | — |
| Arcane Sanctum | `entersTapped` | — | — | — |
| Ash Barrens | `cycling`, `fromHand`, `ramp` | — | Ash Barrens landcycling | Yes |
| Avengers Tower | `lookTake` | — | Avengers Tower (bottomOrder), Avengers Tower (take) | — |
| Barren Moor | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | Yes |
| Battlefield Forge | — | — | — | — |
| Baxter Building | `cond` (ability), `draw`, `poolAny` | — | — | — |
| Big Apple, 3 a.m. | `chooseType`, `entersTapped`, `token` | — | Big Apple, 3 a.m. (chosen) | Yes |
| Blighted Cataract | `draw`, `sacrifice` | — | — | — |
| Blighted Woodland | `ramp`, `sacrifice` | — | — | — |
| Blossoming Sands | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| Bojuka Bog | `entersTapped`, `exileGraveyard`, `etb` (trigger), `target` | — | — | — |
| Bonders' Enclave | `cond` (ability), `draw` | — | — | — |
| Boros Garrison | `entersTapped`, `returnOwn`, `etb` (trigger) | — | Boros Garrison (returnOwn) | — |
| Bountiful Landscape | `cycling`, `draw`, `fromHand`, `ramp`, `sacrifice` | — | — | — |
| Bountiful Promenade | `entersTappedUnless` | — | — | — |
| Brokers Hideout | `hideout`, `etb` (trigger) | — | — | — |
| Brushland | — | — | — | — |
| Buried Ruin | `regrow`, `sacrifice`, `target` | — | — | — |
| Canopy Vista | `entersTappedUnless`, `landTypes` | — | — | — |
| Canyon Slough | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Cascade Bluffs | — | — | — | — |
| Cascading Cataracts | `indestructible`, `poolAny` | — | — | — |
| Castle Locthwain | `draw`, `entersTappedUnless`, `lose` | — | — | — |
| Caves of Koilos | — | — | — | — |
| Choked Estuary | `entersTappedUnless` | — | — | Yes |
| Cinder Glade | `entersTappedUnless`, `landTypes` | — | — | — |
| City of Brass | `damageYou`, `selfTapped` (trigger) | — | — | — |
| Clifftop Retreat | `entersTappedUnless` | — | — | — |
| Coastal Peak | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Command Beacon | `beacon`, `sacrifice` | — | — | — |
| Command Tower | — | — | — | — |
| Contaminated Aquifer | `entersTapped`, `landTypes` | — | — | — |
| Contaminated Landscape | `cycling`, `draw`, `fromHand`, `ramp`, `sacrifice` | — | — | Yes |
| Corrupted Crossroads | — | — | — | — |
| Crumbling Necropolis | `entersTapped` | — | — | — |
| Darkwater Catacombs | — | — | — | — |
| Demolition Field | `demolish`, `sacrifice`, `target` | — | Demolition Field (demolish) | — |
| Desert of the Fervent | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | Yes |
| Desert of the Mindful | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | Yes |
| Desolate Lighthouse | `discard`, `draw` | — | — | — |
| Desolate Mire | — | — | — | — |
| Dragonskull Summit | `entersTappedUnless` | — | — | — |
| Drowned Catacomb | `entersTappedUnless` | — | — | — |
| Earth, Sector 001 | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| Eclipsed Steppe | `entersTappedUnless`, `landTypes` | — | — | — |
| Eldrazi Temple | — | — | Eldrazi Temple's mana | — |
| Emeria, the Sky Ruin | `entersTapped`, `reanimate`, `mayTarget` (trigger), `upkeep` (trigger), `target` | — | — | — |
| Escape Tunnel | `pump`, `ramp`, `sacrifice`, `target` | — | — | — |
| Evolving Wilds | `ramp`, `sacrifice` | — | — | Yes |
| Exotic Orchard | — | — | — | — |
| Fabled Passage | `ramp`, `sacrifice` | — | — | Yes |
| Ferrous Lake | — | — | — | — |
| Festering Thicket | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Fetid Heath | — | — | — | — |
| Fetid Pools | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Fields of Strife | `entersTapped`, `surveil` | — | — | — |
| Fire-Lit Thicket | — | — | — | — |
| Flooded Grove | — | — | — | — |
| Foreboding Ruins | `entersTappedUnless` | — | — | Yes |
| Forest | `landTypes` | — | — | — |
| Forge of Heroes | `commanderCounter`, `target` | — | — | — |
| Forgotten Cave | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | Yes |
| Fortified Village | `entersTappedUnless` | — | — | Yes |
| Foundry of the Consuls | `sacrifice`, `token` | — | — | — |
| Frontier Bivouac | `entersTapped` | — | — | — |
| Frostboil Snarl | `entersTappedUnless` | — | — | — |
| Furycalm Snarl | `entersTappedUnless` | — | — | — |
| Game Trail | `entersTappedUnless` | — | — | — |
| Gavony Township | `countersAll` | — | — | — |
| Geier Reach Sanitarium | `eachLoot` | — | Geier Reach Sanitarium (eachLoot) | — |
| Geothermal Bog | `entersTapped`, `landTypes` | — | — | — |
| Glacial Fortress | `entersTappedUnless` | — | — | — |
| Glittering Massif | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Golgari Rot Farm | `entersTapped`, `returnOwn`, `etb` (trigger) | — | — | — |
| Grand Coliseum | `entersTapped` | — | — | — |
| Graven Cairns | — | — | — | — |
| Graypelt Refuge | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| Grove of the Guardian | `sacrifice`, `tapFilter`, `token` | — | Grove of the Guardian (costTap) | — |
| Gruul Turf | `entersTapped`, `returnOwn`, `etb` (trigger) | — | — | Yes |
| Hall of Oracles | `cond` (ability), `counters`, `poolAny`, `target` | — | Hall of Oracles (target) | — |
| Haven of the Spirit Dragon | `regrow`, `sacrifice`, `target` | — | — | — |
| Hidden Hideout | `entersTapped`, `pump`, `target` | — | — | — |
| High Market | `gain`, `sacCreature` | — | — | — |
| Hinterland Harbor | `entersTappedUnless` | — | — | — |
| Idyllic Beachfront | `entersTapped`, `landTypes` | — | — | — |
| Ifnir Deadlands | `minus`, `sacPermanent`, `target` | — | Ifnir Deadlands (minus), Ifnir Deadlands (mana) | — |
| Irrigated Farmland | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | — |
| Island | `landTypes` | — | — | — |
| Isolated Chapel | `entersTappedUnless` | — | — | — |
| Izzet Boilerworks | `entersTapped`, `returnOwn`, `etb` (trigger) | — | — | Yes |
| Jungle Shrine | `entersTapped` | — | — | — |
| Karplusan Forest | — | — | — | — |
| Kazandu Refuge | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| Kessig Wolf Run | `xCost` (ability), `pump`, `target` | — | Kessig Wolf Run (xCost) | — |
| Kher Keep | `token` | — | Kher Keep (token) | — |
| Krosan Verge | `entersTapped`, `ramp`, `sacrifice` | — | — | — |
| Lazotep Quarry | `xCost` (ability), `poolAny`, `sacCreature`, `sacPermanent`, `target`, `xTargetMv`, `zombieCopy` | — | Lazotep Quarry (poolAny), Lazotep Quarry (xTargetMv) | — |
| Llanowar Reborn | `entersTapped`, `entersWith`, `graft`, `anyEtb` (trigger), `may` (trigger) | — | Llanowar Reborn (mayDo) | Yes |
| Llanowar Wastes | — | — | — | — |
| Lonely Sandbar | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | Yes |
| Lorehold Campus | `entersTapped`, `scry` | — | — | — |
| Lotus Field | `entersTapped`, `hexproof`, `sacOwn`, `etb` (trigger) | — | Lotus Field (costSac) | Yes |
| Lumbering Falls | `animate`, `entersTapped` | — | Lumbering Falls (animate) | — |
| Luxury Suite | `entersTappedUnless` | — | — | — |
| Mage-Ring Network | `addPool`, `charge`, `removeChargeX` | — | Mage-Ring Network (charge), Mage-Ring Network (removeChargeX) | — |
| Memorial to Folly | `entersTapped`, `regrow`, `sacrifice`, `target` | — | — | — |
| Memorial to Genius | `draw`, `entersTapped`, `sacrifice` | — | — | — |
| Mistveil Plains | `cond` (ability), `bottomCard`, `entersTapped`, `landTypes`, `target` | — | Mistveil Plains (bottomCard) | — |
| Molten Tributary | `entersTapped`, `landTypes` | — | — | — |
| Morphic Pool | `entersTappedUnless` | — | — | — |
| Mossfire Valley | — | — | — | — |
| Mosswort Bridge | `cond` (ability), `entersTapped`, `hideaway`, `playHidden`, `etb` (trigger) | — | Mosswort Bridge (play) | Yes |
| Mountain | `landTypes` | — | — | — |
| Mutavault | `animate` | — | — | — |
| Myriad Landscape | `entersTapped`, `ramp`, `sacrifice` | — | — | — |
| Mystic Gate | — | — | — | — |
| Mystic Monastery | `entersTapped` | — | — | — |
| Mystic Sanctuary | `entersTappedUnless`, `landTypes`, `etb` (trigger), `mayTarget` (trigger), `target`, `topFromGy` | — | Mystic Sanctuary (topFromGy) | — |
| Nesting Grounds | `addMovedCounter`, `removeCounterFrom`, `target` | — | Nesting Grounds (moveKind) | — |
| Nomad Outpost | `entersTapped` | — | — | — |
| Novijen, Heart of Progress | `countersEach` | — | Novijen, Heart of Progress (countersEach) | — |
| Opal Palace | — | — | — | — |
| Oran-Rief, the Vastwood | `countersEach`, `entersTapped` | — | — | — |
| Overflowing Basin | — | — | — | — |
| Overgrown Farmland | `entersTappedUnless` | — | — | — |
| Paradox Gardens | `entersTapped`, `surveil` | — | — | — |
| Path of Ancestry | `entersTapped` | — | — | — |
| Perilous Landscape | `cycling`, `draw`, `fromHand`, `ramp`, `sacrifice` | — | — | Yes |
| Phyrexia's Core | `gain`, `sacArtifacts` | — | — | — |
| Plains | `landTypes` | — | — | — |
| Plaza of Heroes | `exileSelf`, `pump`, `target` | — | — | — |
| Port Town | `entersTappedUnless` | — | — | Yes |
| Prairie Stream | `entersTappedUnless`, `landTypes` | — | — | — |
| Prismari Campus | `entersTapped`, `scry` | — | — | — |
| Quandrix Campus | `entersTapped`, `scry` | — | — | — |
| Radiant Fountain | `gain`, `etb` (trigger) | — | — | — |
| Radiant Grove | `entersTapped`, `landTypes` | — | — | — |
| Radiant Summit | `entersTappedUnless`, `landTypes` | — | — | — |
| Rain-Slicked Copse | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Rakdos Carnarium | `entersTapped`, `returnOwn`, `etb` (trigger) | — | — | Yes |
| Razorverge Thicket | `entersTappedOver` | — | — | — |
| Reflecting Pool | — | — | — | — |
| Rejuvenating Springs | `entersTappedUnless` | — | — | — |
| Reliquary Tower | `noMaxHand` | — | — | — |
| Remote Isle | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | Yes |
| Restless Anchorage | `animate`, `entersTapped`, `map`, `attacks` (trigger) | — | Restless Anchorage (animate) | — |
| Restless Prairie | `animate`, `entersTapped`, `pumpAll`, `attacks` (trigger) | — | — | Yes |
| Restless Spire | `animate`, `entersTapped`, `scry`, `attacks` (trigger) | — | Restless Spire (animate) | Yes |
| Risa | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| Riveteers Overlook | `hideout`, `etb` (trigger) | — | Riveteers Overlook (ramp) | — |
| Rockfall Vale | `entersTappedUnless` | — | — | — |
| Rogue's Passage | `pump`, `target` | — | — | — |
| Rootbound Crag | `entersTappedUnless` | — | — | — |
| Rugged Highlands | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| Rugged Prairie | — | — | — | — |
| Ruins of Oran-Rief | `counters`, `entersTapped`, `target` | — | Ruins of Oran-Rief (counters) | — |
| Sacred Peaks | `entersTapped`, `landTypes` | — | — | — |
| Sapseep Forest | `cond` (ability), `entersTapped`, `gain`, `landTypes` | — | — | — |
| Savage Lands | `entersTapped` | — | — | — |
| Scattered Groves | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | — |
| Scavenger Grounds | `exileAllGraveyards`, `sacPermanent` | — | — | Yes |
| Scorched Geyser | `entersTappedUnless`, `landTypes` | — | — | — |
| Sea of Clouds | `entersTappedUnless` | — | — | — |
| Seaside Citadel | `entersTapped` | — | — | — |
| Secluded Courtyard | `chooseType` | — | — | Yes |
| Secluded Steppe | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | — |
| Selesnya Sanctuary | `entersTapped`, `returnOwn`, `etb` (trigger) | — | — | Yes |
| Seraph Sanctuary | `gain`, `creatureEtb` (trigger), `etb` (trigger) | — | — | — |
| Shadowblood Ridge | — | — | — | — |
| Shattered Landscape | `cycling`, `draw`, `fromHand`, `ramp`, `sacrifice` | — | — | — |
| Sheltered Thicket | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | Yes |
| Shineshadow Snarl | `entersTappedUnless` | — | — | — |
| Shivan Oasis | `entersTapped` | — | — | — |
| Shivan Reef | — | — | — | — |
| Shore Leave Planet | `entersTapped`, `shoreLeave`, `target` | — | — | — |
| Shrine of the Forsaken Gods | — | — | — | — |
| Simic Growth Chamber | `entersTapped`, `returnOwn`, `etb` (trigger) | — | — | Yes |
| Skycloud Expanse | — | — | — | — |
| Slayers' Stronghold | `pump`, `target` | — | — | — |
| Smoldering Marsh | `entersTappedUnless`, `landTypes` | — | — | — |
| Sodden Verdure | `entersTappedUnless`, `landTypes` | — | — | — |
| Spawning Bed | `sacrifice`, `token` | — | Spawning Bed (token) | — |
| Spectacle Summit | `entersTapped`, `surveil` | — | — | — |
| Spectator Seating | `entersTappedUnless` | — | — | — |
| Spinerock Knoll | `cond` (ability), `entersTapped`, `hideaway`, `playHidden`, `etb` (trigger) | — | — | Yes |
| Spire Garden | `entersTappedUnless` | — | — | — |
| Spire of Industry | — | — | — | — |
| Study Hall | — | — | Study Hall (mana) | — |
| Sulfur Falls | `entersTappedUnless` | — | — | — |
| Sulfurous Springs | — | — | — | — |
| Sungrass Prairie | — | — | — | — |
| Sunhome, Fortress of the Legion | `pump`, `target` | — | — | — |
| Sunken Hollow | `entersTappedUnless`, `landTypes` | — | — | — |
| Sunken Ruins | — | — | — | — |
| Sunlit Marsh | `entersTapped`, `landTypes` | — | — | — |
| Sunpetal Grove | `entersTappedUnless` | — | — | — |
| Sunscorched Divide | — | — | — | — |
| Swamp | `landTypes` | — | — | — |
| Tangled Islet | `entersTapped`, `landTypes` | — | — | — |
| Tectonic Edge | `cond` (ability), `destroy`, `sacrifice`, `target` | — | Tectonic Edge (destroy) | — |
| Temple of Abandon | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Enlightenment | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Epiphany | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Malady | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Malice | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Mystery | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Plenty | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of Silence | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Temple of the Dragon Queen | `chooseType`, `entersTappedUnless` | — | Temple of the Dragon Queen (revealLand), Temple of the Dragon Queen (chosen) | Yes |
| Temple of the False God | — | — | — | — |
| Temple of Triumph | `entersTapped`, `scry`, `etb` (trigger) | — | — | — |
| Tendo Ice Bridge | `entersCharge` | — | — | — |
| Terramorphic Expanse | `ramp`, `sacrifice` | — | — | Yes |
| The Great Mound | `draw`, `vibranium` | — | — | — |
| Thriving Grove | `chooseNot`, `chooseType`, `entersTapped` | — | Thriving Grove (chosen) | — |
| Thriving Isle | `chooseNot`, `chooseType`, `entersTapped` | — | Thriving Isle (chosen) | Yes |
| Thriving Moor | `chooseNot`, `chooseType`, `entersTapped` | — | Thriving Moor (chosen) | Yes |
| Throne of the High City | `monarch`, `sacrifice` | — | — | — |
| Timber Gorge | `entersTapped` | — | — | — |
| Tomb of the Spirit Dragon | `gain` | — | Tomb of the Spirit Dragon (life) | — |
| Training Center | `entersTappedUnless` | — | — | — |
| Tranquil Landscape | `cycling`, `draw`, `fromHand`, `ramp`, `sacrifice` | — | — | Yes |
| Tranquil Thicket | `cycling`, `draw`, `entersTapped`, `fromHand` | — | — | — |
| Turbulent Crater | `entersTappedUnless`, `landTypes` | — | — | — |
| Turbulent Shore | `entersTappedUnless`, `landTypes` | — | — | — |
| Turbulent Springs | `entersTappedUnless`, `landTypes` | — | — | — |
| Turbulent Steppe | `entersTappedUnless`, `landTypes` | — | — | — |
| Turbulent Wetlands | `entersTappedUnless`, `landTypes` | — | — | — |
| Turbulent Wilderness | `entersTappedUnless`, `landTypes` | — | — | — |
| Turtle Lair | `pump`, `target` | — | Turtle Lair (pump) | — |
| Twisted Landscape | `cycling`, `draw`, `fromHand`, `ramp`, `sacrifice` | — | — | Yes |
| Umbral Expanse | `cycling`, `draw`, `entersTapped`, `fromHand`, `landTypes` | — | — | — |
| Unclaimed Territory | `chooseType` | — | — | Yes |
| Underground River | — | — | — | — |
| Undergrowth Stadium | `entersTappedUnless` | — | — | — |
| Vault of Champions | `entersTappedUnless` | — | — | — |
| Vernal Fen | `entersTappedUnless`, `landTypes` | — | — | — |
| Vibrant Cityscape | `ramp`, `sacrifice` | — | — | Yes |
| Villainous Hideout | `connive`, `target` | — | — | — |
| Vineglimmer Snarl | `entersTappedUnless` | — | — | Yes |
| Vulcan | `entersTapped`, `gain`, `etb` (trigger) | — | — | — |
| War Room | `draw`, `payLifeIdentity` | — | — | — |
| Wastes | — | — | — | — |
| Witch's Clinic | `pump`, `target` | — | — | — |
| Witch's Cottage | `entersTappedUnless`, `landTypes`, `etb` (trigger), `mayTarget` (trigger), `target`, `topdeck` | — | Witch's Cottage (mayTarget) | — |
| Wooded Ridgeline | `entersTapped`, `landTypes` | — | — | — |
| Woodland Cemetery | `entersTappedUnless` | — | — | — |
| Yavimaya Coast | — | — | — | — |
