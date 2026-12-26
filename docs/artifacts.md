# Artifacts: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 279 artifacts of the fully supported precons, who makes its choice, and which human-like browser test reaches it. Artifact creatures, Equipment, Vehicles, Spacecraft and artifact lands are included. How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 279 |
| Unique mechanics | 273 |
| Cards where the app still picks for you | **0** |
| Mechanics with a player choice | 79 |
| … with a seeded phone test | 79 |
| … without one | **0** (0 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 96 |
| Cards reached by the soaks | 140 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts`, or a case of `tests/e2e/choices.e2e.ts`, that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.91.0, 40 turns, seeds 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 27, 28, 30, 35, 37, 38, 40, 41, 42, 53, 54, 56, 59, 60, 65, 67, 76, 80, 81, 84, 100, 101, 103, 108, 112, 120, 125, 131, 132, 133, 134, 135, 140, 141, 142, 143, 144, 145, 162, 168, 189, 196, 201, 202, 203, 204, 205, 216, 223, 224, 242, 243, 251, 252, 253, 254, 255, 270, 297, 303, 361, 362, 364, 365, 366, 404, 505, 601, 602, 603, 604, 605, 901, 902, 903, 904, 905, 3101, 3102, 3103, 3104, 3105, 4101, 4102, 4103, 4104, 4105, 5101, 5102, 5103, 5104, 5105, 9101, 9102, 9103, 9104, 9105 against Normal bots and 11, 18, 35, 36, 59, 61, 401, 402, 403, 404, 405, 501, 502, 503, 504, 505, 506 against Smart bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

None.

Other differences from the printed card found on the way (rules, not choices):

- **S.S. Botany Bay**: The card says: with 8 charge counters it is a 3/5 creature. Here: it never becomes a creature (722.2).
- **U.S.S. Defiant, Mirror Migrant**: The card says: with 8 charge counters it is a 5/5 creature. Here: it never becomes a creature (722.2).
- **Borg Scout Sphere**: The card says: artifact creatures have flying only with 6 or more charge counters. Here: they have flying from the start (722.2).
- **Class-4 Tactical Cube**: The card says: artifact creatures get +1/+1 only with 7 or more charge counters. Here: they get +1/+1 from the start (722.2).
- **Command Chair**: The card says: X is the greatest mana value among commanders you control. Here: a commander in the command zone counts too.
- **Scourglass**: The card says: activate only during your upkeep. Here: you can use it only in your main phase.
- **K'Vort-Class Raider**: The card says: on your turn this Spacecraft and your creatures have hexproof. Here: it doesn't have hexproof itself while it isn't a creature.
- **Orb of Dragonkind**: The card says: two mana in any combination of colours. Here: both are the same colour, so it can't pay {R}{G}.
- **Stonespeaker Crystal**: The card says: exile any number of target players' graveyards. Here: it always exiles every opponent's graveyard; you can't choose, or pick your own.
- **Key to the City**: The card says: up to one target creature. Here: you can't use it without a creature to target.
- **Graaz, Unstoppable Juggernaut**: The card says: your other creatures are Juggernauts too. Here: they get 5/3 and the rules of Juggernauts, but not the creature type.
- **Arcade Cabinet**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Blitzball Stadium**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Blue Mage's Cane**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Perpetual Timepiece**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Sword of Light and Shadow**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Angel of the Ruins**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Armory Automaton**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Avengers Quinjet**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **K't'inga-Class Battle Cruiser**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).
- **Vic Fontaine, One Night Only**: All or some of its targets are chosen when it resolves, not as it goes on the stack (601.2c, 603.3d).

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

None.

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Casting, costs and card rules (59)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `abilityHaste` | Abilities of your creatures can be activated as though they had haste (Thousand-Year Elixir). | — | Thousand-Year Elixir | — | — |
| `anthem` | Your creatures that match get a bonus while this is on the battlefield. | — | Alibou, Ancient Witness; Borg Scout Sphere; Chief of the Foundry; Class-4 Tactical Cube; Command Subadjunct (+11) | — | 6 of 16 cards |
| `anthems` | Extra static effects beyond `anthem` (a card with two lord lines). | — | Brudiclad, Telchor Engineer; Door of Destinies; Graaz, Unstoppable Juggernaut; Heraldic Banner | — | 2 of 4 cards |
| `archive` | Alhammarret's Archive: life gain is doubled and draws (except the first in your draw step) are doubled. | — | Alhammarret's Archive | — | — |
| `artifactCreatureMana` | Artifact creatures you control have "{T}: Add {C}" for artifact spells and abilities (Ambulatory Reactor). | — | Ambulatory Reactor | — | 1 of 1 cards |
| `artifactManaCounters` | Your creatures enter with a +1/+1 counter for each mana from an artifact spent to cast them (Coin of Mastery). | — | Coin of Mastery | — | 1 of 1 cards |
| `blockShrink` | Artifact creatures you control: whenever a creature blocks one, the blocker gets -1/-1 until end of turn (Extraction Integrant). | — | Extraction Integrant | — | — |
| `cantBlock` | Cannot block. | — | Razorlash Transmogrant | — | — |
| `cantLose` | You can't lose the game and your opponents can't win. | — | Darksteel Angel | — | — |
| `chargeBonus` | Optimization Annex: charge counters put on your artifacts get one more. | — | Optimization Annex | — | — |
| `chooseType` | As it enters, the controller chooses a creature type or a colour. | colour or creature type on the cast screen | Door of Destinies; Herald's Horn; Heraldic Banner; Metallic Mimic; Patchwork Banner (+2) | Temple of the Dragon Queen (chosen), Serra's Emissary (chosen), Windcrag Siege (chosen), Metallic Mimic (chooseType), Herald's Horn (chooseType), Progenitor's Icon (chooseType), Patchwork Banner (chooseType) | 4 of 7 cards |
| `chosenIsType` | The chosen creature type (`chooseType`) is one of its types too (Metallic Mimic). | — | Metallic Mimic | — | — |
| `colorlessBonus` | Whenever you tap a permanent for {C}, add this many additional {C}. | — | Forsaken Monument | — | — |
| `copyOf` | Limits and changes for entering as a copy (Deceptive Frostkite: your creatures with power 4+, a Dragon with flying too). | — | Cursed Mirror; Sculpting Steel | — | 2 of 2 cards |
| `counterExile` | Exiled (and its controller gains life) once it has this many named counters (`GameObject.charge`). | — | Mazemind Tome | — | 1 of 1 cards |
| `creatureIfGy` | It is a creature only while its controller has at least this many cards in the graveyard (The Warring Triad). | — | The Warring Triad | — | 1 of 1 cards |
| `drawDouble` | Triggers of your permanents caused by a player drawing trigger an additional time (Krang). | — | Krang, the All-Powerful | — | — |
| `dynamicPower` | Power equal to a count (toughness is printed). | — | Bronze Guardian; Dragon Man, Reformed Robot | — | 2 of 2 cards |
| `dynamicPT` | Power and toughness equal to a count (characteristic-defining ability). | — | Darksteel Juggernaut; Master of Etherium; Psychosis Crawler | — | 1 of 3 cards |
| `enterAsCopy` | It may enter as a copy of any creature on the battlefield (Altered Ego). | up-to choice (copy): what to copy, or nothing | Cursed Mirror; Sculpting Steel | Altered Ego (copy), Chameleon, Master of Disguise (copy), Colossal Clone Master (copy), Cursed Mirror (copy), Deceptive Frostkite (copy), Spark Double (copy), Sculpting Steel (copy) | 2 of 2 cards |
| `enterBonus` | Matching creatures you control enter with additional +1/+1 counters (n each, or n per matching creature already there). | — | Dragonstorm Globe; Metallic Mimic | — | 1 of 2 cards |
| `entersCharge` | Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). | — | Astral Cornucopia; Everflowing Chalice; Reconnaissance Partition; Tome of Legends | — | 2 of 4 cards |
| `entersPayLife` | As it enters, its controller pays any amount of life (kept in `GameObject.xPaid`). | up-to choice (payX: payLife), as it enters | Phyrexian Processor | Phyrexian Processor (payLife) | — |
| `entersTapped` | Enters tapped. | — | Charcoal Diamond; Command Chair; Fire Diamond; Marble Diamond; Nevinyrral's Disk | — | 2 of 5 cards |
| `entersWith` | Enters with this many counters. | — | Big Mother Mouser | named counters | — |
| `extraCounter` | Hardened Scales: +1/+1 counters put on your creatures get one more. | — | Ozolith, the Shattered Spire | Hardened Scales | — |
| `flashFor` | You may cast spells that match as though they had flash. | — | Shimmer Myr | — | 1 of 1 cards |
| `grants` | What an Aura or Equipment gives the creature it is attached to. | — | Adaptive Omnitool; Astrologian's Planisphere; Basilisk Collar; Battlemage's Bracers; Behemoth Sledge (+31) | — | 15 of 36 cards |
| `gyDiscard` | Castable from your graveyard by discarding a card as well (Dragon Man). | discard choice | Dragon Man, Reformed Robot | Dragon Man, Reformed Robot (gyDiscard) | 1 of 1 cards |
| `holdsExile` | Exiles permanents until it leaves the battlefield (Grasp of Fate). | — | Malfunctioning Holodeck; White Auracite | — | — |
| `howling` | Howling Mine: while untapped, each player draws an extra card in their draw step. | — | Howling Mine | — | — |
| `immortalSun` | The Immortal Sun: no loyalty abilities can be activated; you draw an extra card in your draw step. | — | The Immortal Sun | — | — |
| `improvise` | Artifacts you control can help pay this spell's generic cost (Improvise). | up-to choice (cards: improvise): the artifacts to tap | Kappa Cannoneer | Ultimate Magic: Holy (improvise), Red XIII, Proud Warrior (improvise), Professor Hojo (improvise) | — |
| `improviseOthers` | Nonartifact spells you cast have improvise (Inspiring Statuary). | up-to choice (cards: improvise): the artifacts to tap | Inspiring Statuary | Ultimate Magic: Holy (improvise), Red XIII, Proud Warrior (improvise), Professor Hojo (improvise) | 1 of 1 cards |
| `jewel` | Whenever one or more creatures attack you unblocked, their controller draws three and gains control of it (Coveted Jewel). | — | Coveted Jewel | — | 1 of 1 cards |
| `kickX` | X here is times kicked: the mana cost has no {X}. | — | Everflowing Chalice | — | — |
| `landsFromGy` | Its controller may play lands from their graveyard (Conduit of Worlds). | play it from the graveyard or not | Conduit of Worlds | Ancient Greenwarden (landsFromGy), Conduit of Worlds (landsFromGy) | — |
| `lanternLands` | Chromatic Lantern: your lands tap for any colour. | — | Chromatic Lantern | — | 1 of 1 cards |
| `mana` | Taps for mana (mana rocks). Paid automatically, or tapped by hand. | — | Ancient Cornucopia; Ancient Den; Arcane Signet; Atarka Monument; Azorius Signet (+58) | Study Hall (mana), Mana Bloom (mana) | 45 of 63 cards |
| `noMaxHand` | You have no maximum hand size. | — | Thought Vessel | — | 1 of 1 cards |
| `noMinusCounters` | Creatures you control can't have -1/-1 counters put on them (nothing here puts any). | — | Darksteel Angel | — | — |
| `paidTimes` | Squad (702.157) and replicate (702.56): this may be paid any number of times as the spell is cast; the number is the Cast's X. | — | Roadkill Rodney | Roadkill Rodney (paidTimes), Endless Foot Assault (paidTimes), Super Combo (paidTimes) | 1 of 1 cards |
| `preventFromOpp` | Prevent this much of the damage a source an opponent controls would deal to its controller (Heart-Shaped Herb). | — | Heart-Shaped Herb | — | 1 of 1 cards |
| `protectMulti` | Protection from multicolored. | — | Stonecoil Serpent | — | 1 of 1 cards |
| `reduce` | Cost reduction for spells you cast that match the filter (generic mana only). | — | Bontu's Monument; Etherium Sculptor; Foundry Inspector; Hazoret's Monument; Herald's Horn (+3) | — | 4 of 8 cards |
| `reduceByArtifactMv` | Costs {X} less, X = the total mana value of noncreature artifacts you control (Metalwork Colossus). | — | Metalwork Colossus | — | 1 of 1 cards |
| `selfReduce` | This spell costs {n} less for each thing counted. | — | Memory Guardian; Panther Robot; Spire Golem; Thought Monitor | — | 3 of 4 cards |
| `silenceOpps` | While this Equipment is attached, your opponents can't cast spells during your turn. | — | Conqueror's Flail | — | — |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Adaptive Omnitool; Aether Spellbomb; Aetherflux Reservoir; Alibou, Ancient Witness; Angel of the Ruins (+93) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip, Hall of Oracles (target), Cleric Class (levelUp) | 44 of 98 cards |
| `topCast` | You may cast creature spells matching this from the top of your library; they gain haste (Thundermane Dragon). | cast it from the library or not | Summoning Materia | Augur of Autumn (topCast), Thundermane Dragon (topCast), Summoning Materia (topCast) | 1 of 1 cards |
| `topCastAttached` | `topCast` works only while this Equipment is attached to a creature, and gives no haste. | — | Summoning Materia | — | 1 of 1 cards |
| `unwinding` | Untap all artifacts you control during each other player's untap step (Unwinding Clock). | — | Unwinding Clock | — | 1 of 1 cards |
| `vehicle` | Vehicle: a creature only while crewed. | crew set (see `crew`) | Avengers Quinjet; Cultivator's Caravan; Damocles Base, Sword of Kang; Mole Module; N'Yami-Class Mother Ship (+6) | — | 3 of 11 cards |
| `ward` | Ward {n}: opposing spells and abilities that target this need n extra generic mana. | — | Bronze Guardian; Kappa Cannoneer; Malfunctioning Holodeck | — | 1 of 3 cards |
| `wardArtifactCreatures` | One, Borg Evolved: artifact creatures you control (this one included) have ward {n}. | — | One, Borg Evolved | — | — |
| `wardOthers` | Other artifacts you control have ward {n}. | — | Bronze Guardian | — | 1 of 1 cards |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Astral Cornucopia; Blitzball Stadium; Everflowing Chalice; Fractal Harness; Hangarback Walker (+4) | Everflowing Chalice (xCost), Pull from Tomorrow (xCost), Blitzball Stadium (xCost), Zenith Festival (xCost), Exsanguinate (xCost), Shivan Devastator (xCost), Champions from Beyond (xCost), Primal Might (xCost), Magmaquake (xCost), West Coast Expansion (xCost), Royal Talon Fighter Jet (xCost), Grand Crescendo (xCost), Astral Cornucopia (xCost), Walking Ballista (xCost), Martial Coup (xCost), Batroc the Leaper (xCost), Altered Ego (xCost), Imperial Hullbreachers (xCost), Nova Flame (xCost), Finale of Devastation (xCost), Epic Experiment (xCost) | 5 of 9 cards |
| `xCounters` | Permanent enters with X +1/+1 counters (2: twice X). | — | Hangarback Walker; Royal Talon Fighter Jet; Stonecoil Serpent; Walking Ballista | — | 1 of 4 cards |
| `xTimes` | {X}{X}: X is paid this many times (Walking Ballista). | — | Astral Cornucopia; Everflowing Chalice; Hangarback Walker; Walking Ballista | — | 1 of 4 cards |

### Effects (144)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `addPoolAny` | add 1 mana of any color. Add one mana of the colour you need most. | colour on the ability | Relic of Legends | Relic of Legends (addPoolAny) | 1 of 1 cards |
| `animate` | becomes a 3/3 Elemental creature with hexproof until end of turn. The source becomes a creature until end of turn (Sarkhan, Atarka Monument). | — | Atarka Monument | Restless Spire (animate), Restless Anchorage (animate), Lumbering Falls (animate) | 1 of 1 cards |
| `animateSelf` | you may this becomes an artifact creature until end of turn. The source Vehicle becomes an artifact creature until end of turn. | — | The Fantasticar | The Fantasticar (mayDo) | 1 of 1 cards |
| `assessorAssimilate` | you may assimilate a creature card exiled with this. You may assimilate a creature card exiled with the source. | up-to choice (assimilate) | Assimilation Assessor | Assimilation Assessor (assimilate) | — |
| `assessorExile` | exile target opponent's graveyard. Exile the target opponent's graveyard (linked to the source). | target | Assimilation Assessor | Assimilation Assessor (assimilate) | — |
| `attach` | attach to target creature. Attach the source (an Equipment) to the target creature. | creature to equip | Adaptive Omnitool; Astrologian's Planisphere; Basilisk Collar; Battlemage's Bracers; Behemoth Sledge (+37) | Hero's Heirloom Equip, Behemoth Sledge Equip, Level Up (auraHost) | 18 of 42 cards |
| `attachSubjectTo` | attach that Equipment to it. Attach the subject Equipment to the target creature (Hammer of Nazahn). | target | Hammer of Nazahn | — | — |
| `attachToken` | create a 1/1 Ninja token and attach this to it. Create a creature token and attach the source Equipment to it (Midnight Angel Armor). | — | Foot Chopper; Midnight Angel Armor | — | 1 of 2 cards |
| `attachToSubject` | you may attach this to that creature. Attach the source (an Equipment) to the creature that set off the trigger. | — | Hero's Blade | Hero's Blade (mayDo) | — |
| `attackingToken` | create a tapped and attacking 4/3 Spacecraft Illusion, exiled at end of combat. A token that is tapped and attacking the source's defender; exiled at the next end step. | — | U.S.S. Stargazer, Here and There | — | 1 of 1 cards |
| `blinkSelf` | exile this, then return it. Exile the source, then return it to the battlefield (Kimoyo Beads' Prime Bead). | — | Kimoyo Beads | — | 1 of 1 cards |
| `blueMage` | exile an instant or sorcery from the defender's graveyard; pay {3} to cast a copy. Blue Mage's Cane: exile an instant or sorcery card from the defending player's graveyard; pay {3} to cast a copy. | up-to choice | Blue Mage's Cane | Blue Mage's Cane (blueMage), Blue Mage's Cane (freeCast) | 1 of 1 cards |
| `borgReveal` | target opponent exiles cards until a creature card; assimilate it. The target opponent exiles from the top until a creature card; you assimilate it; the rest go to the bottom (The Borg Queen). | target | The Borg Queen | — | — |
| `borrow` | gain control of that permanent until end of turn. Gain control of the target until end of turn (`untilNext`: until the end of your next turn); untap it, haste, extra types. | target | Loki's Scepter | — | — |
| `botanyExile` | each opponent exiles a graveyard card; you may exile one of yours with this. S.S. Botany Bay: each opponent exiles a card from their graveyard; you may exile one of yours (linked to the source). | up-to choice | S.S. Botany Bay | S.S. Botany Bay (botanyOwn) | — |
| `botanyReturn` | return the creature cards you own exiled with this to the battlefield. Return each creature card you own exiled with the source to the battlefield. | — | S.S. Botany Bay | — | — |
| `bounce` | return to hand | target | Aether Spellbomb | — | 1 of 1 cards |
| `brudiclad` | you may choose a token you control; each other token you control becomes a copy of it. You may choose a token you control; each other token you control becomes a copy of it (Brudiclad). | up-to choice | Brudiclad, Telchor Engineer | Brudiclad, Telchor Engineer (tokenModel) | — |
| `caitSith` | exile the top card (playable this turn); the target gets +X/+0, X = its mana value. Scry 1, exile the top card (playable this turn); the target gets +X/+0, X = that card's mana value. | target | Cait Sith, Fortune Teller | — | — |
| `castFreeExile` | cast it free, then exile it. Cast the target instant card from your graveyard without paying its mana cost; exile it afterwards. | target; up-to choice | Torrential Gearhulk | Torrential Gearhulk (freeCast), Diluvian Primordial (freeCast), Diluvian Primordial (perOpp) | 1 of 1 cards |
| `chamberTokens` | a 1/1 Borg for each charge counter here. A 1/1 Borg artifact token for each charge counter on the source. | — | Maturation Chamber | — | — |
| `charge` | put 1 counter on this. Put N charge counters: on the target, on the source (`self`), or on your best Spacecraft or artifact (`best`). | target; up-to choice | Door of Destinies; Dragon's Hoard; Elementalist's Palette; Geometric Nexus; Jefferies Tube (+4) | Jean-Luc Picard, Luminary (chargeShip), Mage-Ring Network (charge) | 6 of 9 cards |
| `coinOfFate` | exile two creature cards from your graveyard: an opponent picks one for the bottom of your library, the other returns tapped; become the monarch. Coin of Fate: exile two creature cards from your graveyard; an opponent puts one on the bottom of your library, the other returns tapped; you become the monarch. | up-to choice | Coin of Fate | Coin of Fate (coinExile) | — |
| `communicator` | draw X, then put up to X lands from your hand onto the battlefield tapped. Starfleet Communicator: draw X, then put up to X lands from hand tapped (X: other creatures with a Communicator). | — | Starfleet Communicator | — | 1 of 1 cards |
| `conduit` | you may cast it from your graveyard this turn, then no more spells. Conduit of Worlds: the target permanent card may be cast from your graveyard this turn; no more spells after it. | cast the card or not | Conduit of Worlds | Conduit of Worlds (conduit) | — |
| `connive` | it connives (draw a card, then discard a card; a nonland discard puts a +1/+1 counter on it). Connive: draw a card, then discard a card; a nonland discard puts a +1/+1 counter on the conniver (this, the target or the subject). | discard choice | Ultron, Unlimited | Baron Strucker, HYDRA Overlord (mayDo) | — |
| `copyAbility` | copy that ability (you may choose new targets). Copy the activated ability on the stack that set off the trigger (Battlemage's Bracers). | up-to choice | Battlemage's Bracers | Battlemage's Bracers (payTrigger) | 1 of 1 cards |
| `copyHost` | create a token copy of the equipped creature. A token copy of the creature this Equipment is attached to (Helm of the Host). | — | Helm of the Host | — | — |
| `copySpell` | copy that spell (a copy of a permanent spell becomes a token). A token copy of the cast spell (Reflections of Littjara: a copy of a permanent spell becomes a token). | up-to choice | Starfleet Communicator | Cosmic Crucible (mayDo), Owlin Spiralmancer (mayDo), Swarm Intelligence (mayDo) | 1 of 1 cards |
| `copyToken` | a token copy of it. A token copy of the target permanent, with changes (Will of the Temur). | target | Jurati, Cordial Queen | Good King Mog XII (tokenCopy), Dack Fayden, Helping Hand (legend), Replication Technique (copyToken), Rionya, Fire Dancer (copyToken), Venser, Fervent Forger (pickOne), Here Comes a New Hero! (copyToken), Tempestra, Dame of Games (copyToken) | — |
| `counters` | you may +1 counter | target | Dimension X Pizzasaur; Everything Pizza; Hangarback Walker; Iron Man, Armored Avenger; Kappa Cannoneer (+2) | Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Hall of Oracles (target), Michelangelo, the Heart (counters), Ozolith, the Shattered Spire (counters), Benevolent Hydra (counters) | 1 of 7 cards |
| `countersAll` | +1/+1 counter on each matching creature. A +1/+1 counter on each of your creatures that match. | — | Iron Monger, Sadistic Tycoon; Steel Overseer | — | 2 of 2 cards |
| `countersHost` | put 1 +1/+1 counter on the equipped creature. Put +1/+1 counters on the creature the source is attached to. | — | Astrologian's Planisphere | — | — |
| `countersSelf` | +1 counter on this. +1/+1 counters on the source, whatever the ability targets. | — | Jocasta, Automaton Avenger; Krang, the All-Powerful; Vision, Synthezoid Avenger | — | 1 of 3 cards |
| `countersSubject` | put 1 +1/+1 counter on that creature. Put +1/+1 counters on the trigger's subject. | — | Supplementation Node | — | 1 of 1 cards |
| `crew` | becomes a creature until end of turn. A Vehicle becomes a creature until end of turn. | crew set | Avengers Quinjet; Cultivator's Caravan; Damocles Base, Sword of Kang; Mole Module; N'Yami-Class Mother Ship (+5) | The Falcon, Airship Restored (crew), The Blackjack (crew), Avengers Quinjet (crew) | 2 of 10 cards |
| `damage` | deal 2 damage | target | Aetherflux Reservoir; Alibou, Ancient Witness; Bosh, Iron Golem; Everything Pizza; Exploding Barrel (+4) | Lightning Bolt in an upkeep, Balefire Liege (damage), Arashi, the Sky Asunder (xCost) | 5 of 9 cards |
| `damageOtherOpps` | if its power is 0 or more, the same damage to each other opponent. The damage just dealt (X) is dealt to each other opponent too, if the source has this much power. | — | U.S.S. Prometheus, Prototype | — | — |
| `destroy` | destroy | target | Dispeller's Capsule; Meteor Golem; The Spear of Bashenga; U.S.S. Defiant, Tough Little Ship; Unstable Obelisk | White Orchid Phantom (destroy), Kinetic Ooze (destroy), Trygon Predator (destroy), Krosan Grip (splitSecond) | 1 of 5 cards |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | U.S.S. Enterprise-E, Sovereign | — | — |
| `destroyAllExcept` | destroy all permanents except artifact and lands. Destroy all permanents except those of these types (Scourglass). | — | Scourglass | — | — |
| `destroyAllTypes` | destroy all artifacts. Destroy every permanent of these types. | — | Nevinyrral's Disk | — | — |
| `destroyMvDamaged` | destroy permanents with mana value X. Destroy each nonland permanent with mana value X controlled by a player this source dealt combat damage to this turn. | — | Steel Hellkite | — | 1 of 1 cards |
| `diamond` | add one mana of a colour for each charge counter here. Add one mana of any one colour for each charge counter on the source. | colour on the ability | Astral Cornucopia; Queen's Diamond | Astral Cornucopia (diamond) | 2 of 2 cards |
| `digArtifact` | look at the top 6, take an artifact. Look at the top n cards, put one artifact into your hand and the rest on the bottom in random order. | up-to choice | Adaptive Omnitool | Ingenious Smith (take), Director Nick Fury (take), Adaptive Omnitool (take) | — |
| `discard` | discard 2 | target; discard choice | Currency Converter; Everything Pizza; Mask of Memory | Faithful Mending (discard), Pull from Tomorrow (discard), Currency Converter (discard), Liliana's Reaver (discard), Mask of Memory (discard) | 2 of 3 cards |
| `discover` | Discover N: exile cards until a nonland card of mana value N or less; cast it free or put it into your hand. | up-to choice | Data, Exploring Humanity | Data, Exploring Humanity (freeCast), Breaching Dragonstorm (freeCast) | — |
| `doubleOn` | double each kind of counter on it. Double each kind of counter on the target. | target | Arcade Cabinet | Arcade Cabinet (doubleOn) | 1 of 1 cards |
| `doublePlus` | double the +1/+1 counters on the enchanted creature. Double the number of +1/+1 counters on the source, or on the creature it is attached to; then that creature's controller draws if its power is `drawAt` or more (Level Up). | — | Big Mother Mouser; Fractal Harness | Tanazir Quandrix (doublePlus) | 1 of 2 cards |
| `drain` | each opponent loses 1 life and you gain 1 life. Each opponent loses n life and you gain n life once; `lost`: you gain life equal to the life lost this way. | — | Bontu's Monument | — | 1 of 1 cards |
| `draw` | Draw cards. | target | Aether Spellbomb; Baleful Strix; Borg Scout Sphere; Boros Locket; Co-Option Adjutant (+38) | Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Staff of the Storyteller (removeCharge), Jace, Multiverse Architect (draw), Garruk, Primal Hunter (draw) | 27 of 43 cards |
| `duplicate` | exile target creature and copy its stats. Exile the target creature; this becomes a copy of its power, toughness and creature types. | target | Duplicant | — | 1 of 1 cards |
| `exile` | exile | target | Angel of the Ruins; King Solomon's Frogs | Jace, Multiverse Architect (exile), Incubation // Incongruity (omen) | 2 of 2 cards |
| `exileCard` | exile target card from a graveyard. Exile the target card from a graveyard. | target | Sequence Engine; Soul-Guide Lantern | — | — |
| `exileDiscarded` | you may exile the discarded card. The discarded card (the subject) may be exiled: playable until the end of your next turn ('next'), this turn ('turn'), or kept with the source ('stash'). | — | Containment Construct; Currency Converter | Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo) | 2 of 2 cards |
| `exileExtra` | also exile up to 1 more artifacts or enchantments. Exile up to n more artifacts and enchantments of your choice besides the target. | target; up-to choice (exile) | Angel of the Ruins | Angel of the Ruins, Angel of the Ruins (exile) | 1 of 1 cards |
| `exileHeld` | exile it until this leaves the battlefield. Exile the target until the source leaves the battlefield (Summon: Ixion). | target | Malfunctioning Holodeck; White Auracite | — | — |
| `exileOppGraveyards` | exile each opponent's graveyard. Exile each opponent's graveyard. | up-to choice | Soul-Guide Lantern; Stonespeaker Crystal | Stonespeaker Crystal (gyExile) | 1 of 2 cards |
| `fantasticar` | you may sacrifice this and create four 4/4 flying, haste Constructs. Sacrifice the source and create four 4/4 flying, haste Constructs (The Fantasticar). | — | The Fantasticar | The Fantasticar (mayDo) | 1 of 1 cards |
| `flashNext` | your next spell of the chosen type this turn has flash. The next spell of the chosen type you cast this turn can be cast as though it had flash. | — | Progenitor's Icon | — | 1 of 1 cards |
| `fractal` | create a 0/0 Fractal with X +1/+1 counters. Create a 0/0 green and blue Fractal, then put n +1/+1 counters on it: `charge`: as many as the source's named counters; `lands`: as many as the lands you control. `attach`: attach the source to it. `name`: a legendary one (Primo, the Indivisible). | target | Fractal Harness; Geometric Nexus; Sequence Engine | Sequence Engine (xTargetMv), Geometric Nexus (removeChargeAll) | 1 of 3 cards |
| `fromHandToField` | put a matching creature card from your hand onto the battlefield. Put a creature card that matches from your hand onto the battlefield (Avengers Quinjet). | up-to choice | Avengers Quinjet | Avengers Quinjet (heroToField) | — |
| `gain` | gain X life | target | Aetherflux Reservoir; Dimension X Pizzasaur; Forsaken Monument; Ginger, Queen of Sweets; Kimoyo Beads (+3) | — | 4 of 8 cards |
| `gainColors` | you may gain 1 life for each of the spell's colours. Gain 1 life for each colour of the spell that was cast (Ancient Cornucopia). | — | Ancient Cornucopia | Ancient Cornucopia (mayDo) | 1 of 1 cards |
| `gainTarget` | target player gains 3 life. The target player gains n life (Everything Pizza). | target | Everything Pizza | — | — |
| `gearhulk` | opponent lets you draw 3, or you mill 3 and deal their mana value. Combustible Gearhulk: the target opponent lets you draw three, or you mill three and it deals their total mana value to them. | target; up-to choice | Combustible Gearhulk | Combustible Gearhulk (gearhulk) | 1 of 1 cards |
| `gingerbrute` | create a Gingerbrute token. Create a Gingerbrute token; its own ability: only creatures with haste can block it this turn. | — | Ginger, Queen of Sweets | Gingerbrute (gingerbrute) | — |
| `goForGoal` | it can't be blocked this turn and draws a card per kind of counter on it when it deals combat damage to a player. Until end of turn the target can't be blocked and draws a card per kind of counter on it when it deals combat damage to a player. | target | Blitzball Stadium | Blitzball Stadium (counters) | 1 of 1 cards |
| `grabEquipment` | attach your unattached Equipment to it. Attach your best Equipment (unattached ones first) to the source; `all`: every unattached Equipment. | up-to choice | Armory Automaton | Armory Automaton (grab) | 1 of 1 cards |
| `grantAttackers` | other attacking modified creatures gain flying. Attacking creatures (you control) get keywords and/or +X/+0 where X is the source's power (Iron Man, War Machine, Firebird). | — | Iron Man, Armored Avenger; War Machine, Avenging Arsenal | — | 2 of 2 cards |
| `herb` | sacrifice a creature and return it with three +1/+1 counters; become the monarch. Heart-Shaped Herb: blink one of your creatures with three +1/+1 counters, then become the monarch. | up-to choice | Heart-Shaped Herb | Heart-Shaped Herb (herb) | 1 of 1 cards |
| `hughReplicate` | pay {2}{U} to copy the artifact spell. Hugh: replicate {2}{U} for the artifact spell cast (paid once when affordable; the engine decides). | up-to choice | Hugh, First of Many | Hugh, First of Many (replicate) | — |
| `jobSelect` | create a 1/1 Hero and attach this to it. Job select: create a 1/1 colorless Hero creature token and attach the source to it. | — | Astrologian's Planisphere; Blue Mage's Cane; Dancer's Chakrams; Reaper's Scythe; Sage's Nouliths | — | 3 of 5 cards |
| `landFromHand` | put a land from your hand onto the battlefield. Put a land card from your hand onto the battlefield. | up-to choice (toBattlefield) | Archaeomancer's Map | Archaeomancer's Map (toBattlefield) | — |
| `livingWeapon` | make a Germ and attach. Create a 0/0 Germ and attach the source (living weapon). | — | Bitterthorn, Nissa's Animus; Nettlecyst; Tangleweave Armor | — | 1 of 3 cards |
| `loamSelf` | shuffle any number of cards from your graveyard into your library. Perpetual Timepiece: any number of cards from your graveyard into your library. | up-to choice (shuffleIn) | Perpetual Timepiece | Perpetual Timepiece (shuffleIn) | — |
| `lookPut` | look at the top 5 cards: you may put a matching card onto the battlefield, the rest on the bottom in a random order. Look at the top n cards: you may put a matching card onto the battlefield; the rest go to the bottom in a random order (Ureni). | up-to choice (fromTop) | The Sword of Kahless | The Sword of Kahless (fromTop), Ureni of the Unwritten (fromTop) | — |
| `lookTake` | look at the top 4; take a Hero. `anyOrder`: its controller orders the cards that go to the bottom (else they go there in a random order). | up-to choice | Orb of Dragonkind | Ingenious Smith (take), Director Nick Fury (take), Adaptive Omnitool (take), Avengers Tower (bottomOrder), Avengers Tower (take) | 1 of 1 cards |
| `lootCharge` | draw, then discard; a nonland discard puts two charge counters on an artifact. Draw a card, then discard one (the engine picks); a nonland discard puts two charge counters on your best artifact. | discard choice | Seven of Nine, Tertiary Adjunct | Seven of Nine, Tertiary Adjunct (lootCharge) | 1 of 1 cards |
| `lose` | lose 3 life | — | Dimension X Pizzasaur; Hive Mind Coprocessor; Infernal Idol; Psychosis Crawler; Scrawling Crawler | — | 1 of 5 cards |
| `mill` | mill 3 | — | Perpetual Timepiece; The Warring Triad | — | 1 of 2 cards |
| `millTake` | mill 4, then put one of the matching cards into your hand. Mill cards, then put one that matches into your hand (Free the Fae). | up-to choice (toBattlefield) | Mole Module | Mole Module (toBattlefield) | — |
| `mirrorTarget` | this becomes a copy of it until end of turn. The source becomes a copy of the target until end of turn (Mirage Mirror). | target | Mirage Mirror | — | 1 of 1 cards |
| `modeTarget` | One of several chosen modes starts: the next `n` effects use its own target (-1: the Cast's, else `picks[pick]`); skipped if that target is no longer legal. | target | Everything Pizza | Aether Gale (extraTargets), Magma Opus (extraTargets), Prismari Command (extraTargets), Volcanic Salvo (extraTargets), Everything Pizza (modeTarget) | — |
| `monarch` | become the monarch | — | Ginger, Queen of Sweets; King Solomon's Frogs; The Spear of Bashenga | — | 1 of 3 cards |
| `mutagen` | make a Mutagen token. Mutagen tokens (111.10v): "{1}, {T}, Sacrifice this token: Put a +1/+1 counter on target creature. Activate only as a sorcery." | — | Roadkill Rodney | Mutagen (mutagen) | 1 of 1 cards |
| `oppDraw` | each opponent draws 1. Each other player draws n cards. | — | Scrawling Crawler | — | — |
| `pass` | do nothing. Do nothing (the "no" option of a choice). | — | Hive Mind Coprocessor | — | — |
| `phaseOutSelf` | this phases out. The source phases out until your next turn (Vision). | target | U.S.S. Defiant, Mirror Migrant; Vision, Synthezoid Avenger | — | 1 of 2 cards |
| `phaseOutTarget` | it phases out. The target phases out (until its controller's next untap step). | target | U.S.S. Defiant, Mirror Migrant | — | — |
| `phoenixDown` | return a creature card tapped, or exile a Skeleton, Spirit or Zombie. Phoenix Down: return the target creature card (mana value 4 or less) tapped, or exile the target Skeleton, Spirit or Zombie. | target | Phoenix Down | — | — |
| `pickOne` | choose one of several effects. The engine picks one of these effect lists ("choose one" on a trigger). | mode choice ("choose one") | Avengers Quinjet; Hive Mind Coprocessor; Kimoyo Beads; Vision, Synthezoid Avenger | Atsushi's mode, Venser, Fervent Forger (pickOne), Lita, Little Orphan Amphibian (pickOne), Voracious Hydra (pickOne), Ghalta and Mavren (pickOne) | 2 of 4 cards |
| `pizzasaur` | then destroy up to one target creature with mana value up to the number of counters among your permanents. When counters were put this way: destroy up to one target creature with mana value up to the counters among your permanents (Dimension X Pizzasaur). | target | Dimension X Pizzasaur | Dimension X Pizzasaur (pizzasaur) | — |
| `planetKiller` | a +1/+1 counter here for each land that player controls. A +1/+1 counter on the source for each land the damaged player controls. | — | Planet Killer | — | — |
| `poolAny` | add 1 mana in any combination of colours. Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). | colour on the ability; up-to choice | Command Chair; H.E.R.B.I.E., Lovable Robot; Springleaf Drum; The Beacon of Kahless | Cosmic Crucible (poolMix), H.E.R.B.I.E., Lovable Robot (poolAny), The Beacon of Kahless (poolAny), Command Chair (poolAny), Springleaf Drum (poolAny), Lazotep Quarry (poolAny) | 1 of 4 cards |
| `portalExile` | exile that card from an opponent's graveyard; draw if it was a creature. Exile the target card from an opponent's graveyard; draw if it was a creature card (Negative Zone Portal). | target | Negative Zone Portal | — | — |
| `portalFlip` | flip a coin; on a loss sacrifice this and return a card exiled with it. With four or more creature cards exiled with it, flip a coin; on a loss sacrifice it and return one of them at random (Negative Zone Portal). | — | Negative Zone Portal | — | — |
| `proteus` | put it on the bottom of its owner's library; its controller puts the next creature card of theirs onto the battlefield. Proteus Staff. | target; up-to choice | Proteus Staff | Proteus Staff (bottomOrder), Proteus Staff (proteus) | 1 of 1 cards |
| `pump` | +1/+0 until end of turn | target | Jefferies Tube; K't'inga-Class Battle Cruiser; Kappa Cannoneer; Key to the City; Rhonas's Monument (+4) | Turtle Lair (pump), Deekah, Fractal Theorist (pump), Plaxcaster Frogling (pump) | 5 of 9 cards |
| `pumpAll` | your creatures gain haste until end of turn | up-to choice | Korok, Liberated Rage; Shuttlecraft Galileo | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick), Return of the Wildspeaker (modes) | — |
| `pumpAlso` | the same for up to one other target. The target pump's "one or two targets": the same for up to one more, chosen (K't'inga, Vic Fontaine). | target; up-to choice | K't'inga-Class Battle Cruiser; Vic Fontaine, One Night Only | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick) | — |
| `putArtifact` | put an artifact from hand onto the battlefield. You may put an artifact card from your hand onto the battlefield (the player chooses). | up-to choice (toBattlefield) | Master Transmuter | Master Transmuter (costReturn), Master Transmuter (toBattlefield) | 1 of 1 cards |
| `putHandUpTo` | you may put a matching card from your hand onto the battlefield. You may put a matching card from your hand onto the battlefield. | up-to choice (toBattlefield) | Jefferies Tube; U.S.S. Farragut, Bold Explorer | Curzon Dax, Bound by Blood (toBattlefield), Growth Spiral (toBattlefield), Jefferies Tube (toBattlefield), Lt. Arex, Ever-Adapting (toBattlefield), U.S.S. Farragut, Bold Explorer (toBattlefield), Lessons from Life (toBattlefield), Eureka Moment (toBattlefield), Zimone, Quandrix Prodigy (toBattlefield) | 1 of 2 cards |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | library search | Angel of the Ruins; Archaeomancer's Map; Bitterthorn, Nissa's Animus; Burnished Hart; Everything Pizza (+7) | Ash Barrens landcycling, Assassin's Trophy (ramp), Quandrix Cultivator (ramp) | 7 of 12 cards |
| `reanimate` | reanimate | target | The Falcon, Airship Restored | Angel of Indemnity (reanimate), Karmic Guide (reanimate), Primary Research (reanimate), Teshar, Ancestor's Apostle (reanimate) | 1 of 1 cards |
| `reanimateFinal` | return it to the battlefield with a finality counter. Return the target artifact card from your graveyard to the battlefield with a finality counter. | target | Shuri's Fabricator | — | — |
| `redirect` | you may choose another player or planeswalker for the creature to attack. The player chooses what the target attacking creature attacks instead: another player or planeswalker, or no change. | target; up-to choice | Misleading Signpost | Misleading Signpost | — |
| `redrawHand` | you may discard your hand, then draw that many. Discard your hand, then draw that many cards. | — | U.S.S. Enterprise-C, Time-Tossed | U.S.S. Enterprise-C, Time-Tossed (mayDo) | — |
| `regrow` | return that card to hand | target | Myr Retriever; Sanctum Gargoyle; Scrap Trawler; Trading Post | — | 1 of 4 cards |
| `regrowFiltered` | return a matching card from your graveyard to your hand. Return the best matching card from your graveyard to your hand. | up-to choice | Avengers Quinjet | Avengers Quinjet (heroToField) | — |
| `regrowUpTo` | you may return a matching card from your graveyard to your hand. You may return up to one matching card from your graveyard to your hand. | up-to choice (toHand) | Sword of Light and Shadow | Sword of Light and Shadow (toHand), Reconstruct History (toHand) | 1 of 1 cards |
| `rescue` | return it to its owner's hand; a +1/+1 counter on this if it was an artifact. Return the target to its owner's hand; if it was an artifact, put a +1/+1 counter on the source (Rescue). | target | Rescue, Pepper Potts | — | 1 of 1 cards |
| `returnAttacking` | you may return this from your graveyard tapped and attacking. Put the source back onto the battlefield from your graveyard, tapped and attacking (Jocasta). | — | Jocasta, Automaton Avenger | Jocasta, Automaton Avenger (mayDo) | — |
| `returnSelf` | return this to the battlefield. Return the source from the graveyard to the battlefield with counters. | — | Razorlash Transmogrant; The Falcon, Airship Restored | Vanguard of the Restless (payTrigger), Rootha, Mercurial Artist (copyTargetSpell) | 1 of 2 cards |
| `returnSubjectEnd` | it returns to the battlefield at the next end step. The subject (a sacrificed creature) returns to the battlefield at the beginning of the next end step. | — | The Guardian of Forever | — | 1 of 1 cards |
| `rummage` | you may discard a card; if you do, draw 2. "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. | discard choice | Hazoret's Monument | Conspiracy Theorist (payTrigger), Transpose (rummage), Hazoret's Monument (rummage), Quicksmith Genius (rummage), Quintorius, History Chaser (rummage) | 1 of 1 cards |
| `sacHostDraw` | you may sacrifice the equipped creature to draw cards equal to its power. Sacrifice the subject (the equipped creature) and draw cards equal to its power (Foot Chopper). | — | Foot Chopper | Foot Chopper (mayDo) | — |
| `sacSelf` | sacrifice it. Sacrifice the source. | target | The Falcon, Airship Restored | — | 1 of 1 cards |
| `scry` | scry 1. Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. | target; scry / surveil | Alibou, Ancient Witness; Cait Sith, Fortune Teller; Mazemind Tome | Mazemind Tome (scry), Hermes, Overseer of Elpis (scry), Cait Sith, Fortune Teller (scry), Plan for All Outcomes (scry) | 2 of 3 cards |
| `shuriken` | tap the defender's strongest creature, +1/+1 counters for the power difference. Conformer Shuriken: tap the defending player's strongest untapped creature; counters on the attacker for the power difference. | up-to choice | Conformer Shuriken | Conformer Shuriken (shuriken) | — |
| `soldiersPerCounters` | create a 1/1 Soldier for each +1/+1 counter on it. 1/1 white Soldiers, one for each +1/+1 counter on the source (Royal Talon Fighter Jet). | — | Royal Talon Fighter Jet | — | — |
| `soulCounters` | a soul counter for each player who lost life this turn. Reaper's Scythe: a counter on the source for each player who lost life this turn. | — | Reaper's Scythe | — | 1 of 1 cards |
| `squad` | a token copy of this for each time squad was paid. Squad: a token copy of the source for each time its squad cost was paid (X). | — | Roadkill Rodney | Roadkill Rodney (paidTimes), Endless Foot Assault (paidTimes) | 1 of 1 cards |
| `station` | tap another creature: charge counters equal to its power. Station: put charge counters equal to the tapped creature's power (`item.x`) on the source. | creature to tap | Borg Scout Sphere; Class-4 Tactical Cube; I.K.S. Negh'Var, Imperial Flagship; K't'inga-Class Battle Cruiser; K'Vort-Class Raider (+13) | U.S.S. Stargazer pilot | 5 of 18 cards |
| `supportUpTo` | a +1/+1 counter on each of up to 2 creatures. "Put a +1/+1 counter on each of up to N target creatures" / support N: the controller chooses (own: only creatures they control; other: not the source). | up-to choice | Arcade Cabinet; Blitzball Stadium | Beverly Crusher, Ship's Doctor (counters), Blitzball Stadium (counters), Generous Patron (counters), Martok, Hero of the Empire (counters), Summon: Ixion (counters), Together Forever (counters) | 2 of 2 cards |
| `surveil` | surveil 1. Look at the top n cards; each one stays or goes to the graveyard. | scry / surveil | Coin of Fate; H.E.R.B.I.E., Lovable Robot | Coin of Fate (surveil), H.E.R.B.I.E., Lovable Robot (surveil), Vanguard Seraph (surveil), Fandaniel, Telophoroi Ascian (surveil), B'Elanna Torres, Scrapper (surveil), Prismari Charm (surveil) | — |
| `suspend` | suspend a card with two time counters. Exile cards from the top until a nonland card; it gets two time counters and suspend (Kang Prime); or the target graveyard card (target). | target | Doom's Time Platform | Rousing Refrain (suspend) | 1 of 1 cards |
| `tapMyr` | tap any number of Myr for +X/+0 and X damage. Tap any number of your untapped Myr (the player chooses): this gets +X/+0 and deals X damage to the player or planeswalker it attacks. | up-to choice | Myr Battlesphere | Myr Battlesphere | — |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Metalwork Colossus | Squee, Goblin Nabob (mayDo) | 1 of 1 cards |
| `token` | make 1 1/1 Shapeshifter | — | Big Mother Mouser; Brudiclad, Telchor Engineer; Class-4 Tactical Cube; Halo Fountain; Hangarback Walker (+14) | Kher Keep (token), Kazandu Tuskcaller (levelUp) | 5 of 19 cards |
| `topLandIn` | you may look at the top card: a land goes onto the battlefield tapped. Look at the top card: a land goes onto the battlefield tapped. | — | Explorer's Scope | Explorer's Scope (mayDo) | — |
| `topToField` | put the top card of your library onto the battlefield if it is a permanent, otherwise into your hand. Look at the top card: a permanent may go onto the battlefield, otherwise into your hand (N'Yami-Class Mother Ship). | up-to choice | N'Yami-Class Mother Ship | N'Yami-Class Mother Ship (toField), Emeria Shepherd (toField) | — |
| `topToHand` | you may if the top card matches, put it into your hand. If the top card matches the filter, put it into your hand. | — | Herald's Horn | Herald's Horn (mayDo) | — |
| `transwarp` | mill five; you may put up to two artifact cards milled into your hand. Mill five; you may put up to two artifact cards milled this way into your hand. | up-to choice (toHand) | Transwarp Hub | Transwarp Hub (toHand) | 1 of 1 cards |
| `treasure` | make 1 Treasure | — | Coin of Mastery | — | 1 of 1 cards |
| `triadMana` | that player adds one mana of any color. The target player chooses a colour and adds one mana of it (The Warring Triad). | target; up-to choice | The Warring Triad | The Warring Triad (triadColor) | 1 of 1 cards |
| `unearth` | return it from your graveyard with haste; exile it at the next end step. Unearth: return this from your graveyard with haste; exile it at the next end step or if it would leave. | — | Tri-Sentinel, Act of Vengeance | — | — |
| `unstash` | put a card exiled with it into the graveyard: a land makes a Treasure, a nonland a 2/2 Rogue. Currency Converter: put a stashed card into its owner's graveyard; a land makes a Treasure, a nonland a 2/2 black Rogue. | up-to choice | Currency Converter | Currency Converter (unstash) | 1 of 1 cards |
| `untapTarget` | untap it. Untap the target. | target | Sage's Nouliths; Thousand-Year Elixir | — | 1 of 2 cards |
| `vibranium` | create a tapped Vibranium token. Create tapped Vibranium tokens (indestructible artifacts: {T}: add {C}, not for nonartifact spells). | — | Shuri's Fabricator; Vibranium Mining Mech | — | — |
| `villainous` | that player sacrifices a nontoken creature, or loses 2 life and you draw two cards. Villainous choice: the damaged player sacrifices a nontoken creature, or loses 2 life and you draw two cards. | up-to choice (punish) | Damocles Base, Sword of Kang | Damocles Base, Sword of Kang (punish) | 1 of 1 cards |
| `vox` | your next artifact creature spell and Spacecraft spell this turn have undaunted. Võx: the next artifact creature spell and the next Spacecraft spell you cast this turn have undaunted. | — | Võx, Child of the Collective | — | — |
| `wheelMay` | each player may discard their hand and draw 7. Each player may discard their hand and draw `n`; `damage` to each opponent who did. | up-to choice | Ruin Grinder | Ruin Grinder | 1 of 1 cards |
| `winGame` | you win the game. You win the game (if you control this many artifacts). | — | Halo Fountain | — | — |

### Triggers (30)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `artifactDies` (trigger) | An artifact you control is put into a graveyard from the battlefield (the subject; the source itself counts; Scrap Trawler). | — | Scrap Trawler | Scrap Trawler (artifactDies) | — |
| `attacks` (trigger) | When it attacks. | — | Armory Automaton; Assimilation Assessor; Avengers Quinjet; Big Mother Mouser; Iron Man, Armored Avenger (+12) | Flameblast Dragon's X, Myr Battlesphere | 4 of 17 cards |
| `cast` (trigger) | When a matching spell is cast. | — | Aetherflux Reservoir; Ancient Cornucopia; Astrologian's Planisphere; Bontu's Monument; Door of Destinies (+12) | — | 11 of 17 cards |
| `combatDamage` (trigger) | When it (or a matching creature) deals combat damage to a player. | — | Co-Option Adjutant; Damocles Base, Sword of Kang; Foot Chopper; Hive Mind Coprocessor; Jocasta, Automaton Avenger (+14) | — | 6 of 19 cards |
| `combatStart` (trigger) | The beginning of combat (yours, or every player's with who: 'any'). | — | Brudiclad, Telchor Engineer; Cait Sith, Fortune Teller; H.E.R.B.I.E., Lovable Robot; Helm of the Host | — | — |
| `connives` (trigger) | A creature you control connives (the subject is that creature). | — | Iron Monger, Sadistic Tycoon; Ultron, Unlimited | — | 1 of 2 cards |
| `creatureAttacks` (trigger) | A creature you control (matching the filter) attacks. | — | Tome of Legends | — | 1 of 1 cards |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Dragon's Hoard; Hero's Blade | — | 1 of 2 cards |
| `dies` (trigger) | When it dies. | — | Big Mother Mouser; Hangarback Walker; Myr Retriever; Ruin Grinder; Solemn Simulacrum (+3) | Atsushi's mode | 4 of 8 cards |
| `endStep` (trigger) | At the beginning of your end step. | — | Kimoyo Beads; Reaper's Scythe | — | 2 of 2 cards |
| `equippedActivates` (trigger) | An ability of the creature this Equipment is attached to is activated, not a mana ability (X: its stack item; Battlemage's Bracers). | — | Battlemage's Bracers | Battlemage's Bracers (payTrigger) | 1 of 1 cards |
| `equippedAttacks` (trigger) | The creature this Equipment is attached to attacks. | — | Adaptive Omnitool; Bitterthorn, Nissa's Animus; Blue Mage's Cane; Conformer Shuriken; Explorer's Scope (+6) | — | 5 of 11 cards |
| `equippedDies` (trigger) | The creature this Equipment is attached to dies. | — | Skullclamp | — | 1 of 1 cards |
| `etb` (trigger) | When it enters. | — | Angel of the Ruins; Arcade Cabinet; Archaeomancer's Map; Armory Automaton; Assimilation Assessor (+57) | Misleading Signpost | 25 of 62 cards |
| `firstMain` (trigger) | The beginning of your first (precombat) main phase only (Black Market Connections). | — | Võx, Child of the Collective | — | — |
| `landfall` (trigger) | When a land you control enters. | — | Shuttlecraft Galileo; Starship Enterprise; U.S.S. Farragut, Bold Explorer | — | — |
| `leavesToGy` (trigger) | This permanent is put into a graveyard from the battlefield (any type). | — | Ichor Wellspring; Mycosynth Wellspring | — | 1 of 2 cards |
| `may` (trigger) | "You may" on an effect: the player is asked as it resolves. | asked: yes or no | Ancient Cornucopia; Containment Construct; Currency Converter; Explorer's Scope; Foot Chopper (+7) | The Fantasticar (mayDo), Hero's Blade (mayDo), Sarkhan, Dragon Ascendant (mayDo), Baron Strucker, HYDRA Overlord (mayDo), Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Captain Marvel, Apex Avenger (mayDo), Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo), Superior Foes of Spider-Man (mayDo), God-Eternal Bontu (mayDo), Alisaie Leveilleur (mayDo), Alphinaud Leveilleur (mayDo), U.S.S. Enterprise-C, Time-Tossed (mayDo), Jocasta, Automaton Avenger (mayDo), Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo), Explorer's Scope (mayDo), Herald's Horn (mayDo), Silver Surfer, Galactus's Herald (mayDo), Cosmic Crucible (mayDo), Archnemesis (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Excavation Technique (mayDo), Creative Technique (mayDo), Replication Technique (demonstrateTo), Niv-Mizzet, Ghost Counsel (mayDo), Ancient Cornucopia (mayDo), Nykthos Paragon (mayDo), Suture Priest (mayDo), Swarm Intelligence (mayDo), Living Lore (mayDo), Plaxcaster Frogling (mayDo), Llanowar Reborn (mayDo), Terastodon (mayDo), Champion of Wits (mayDo) | 6 of 12 cards |
| `mayTarget` (trigger) | "You may" on a targeted trigger. | target or decline | Duplicant; Hammer of Nazahn; King Solomon's Frogs; Rescue, Pepper Potts; Sanctum Gargoyle (+4) | Loran of the Third Path (mayTarget), Rescue, Pepper Potts (mayTarget), Cloud, Ex-SOLDIER (mayTarget), Undead Butler (mayTarget), Hatut Zeraze Strike Force (mayTarget), Jean-Luc Picard, Luminary (mayTarget), Glorybringer (mayTarget), King Solomon's Frogs (mayTarget), Frontier Siege (mayTarget), Oversold Cemetery (mayTarget), Witch's Cottage (mayTarget), Sanctum Gargoyle (mayTarget), Excava, the Risen Past (raiseSpirit), Skyclave Apparition (exileLinked), White Orchid Phantom (destroy), Muddle, the Ever-Changing (mirrorMyriad), Mystic Sanctuary (topFromGy), Renegade Bull (exileCopyCast), Diluvian Primordial (perOpp), Trygon Predator (destroy) | 5 of 9 cards |
| `oppDraw` (trigger) | When an opponent draws a card. | — | Krang, the All-Powerful; Mind's Eye; Scrawling Crawler | — | — |
| `oppLandEtb` (trigger) | A land enters under an opponent's control (subject: that land). | — | Archaeomancer's Map | — | — |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Battlemage's Bracers; Key to the City; Mind's Eye; Ultron, Unlimited | Banon, the Returners' Leader (payTrigger), Terra, Herald of Hope (payTrigger), Spit Flame (payTrigger), Speed, Young Avenger (payTrigger), Key to the City (payTrigger), Digsite Engineer (payTrigger), Battlemage's Bracers (payTrigger), Conspiracy Theorist (payTrigger), Vanguard of the Restless (payTrigger), Bramble Sovereign (payTrigger) | 2 of 4 cards |
| `permanentEtb` (trigger) | Any permanent (matching the filter) enters under your control. | — | Hammer of Nazahn; Kappa Cannoneer; Tome of Legends | — | 1 of 3 cards |
| `perOpp` (trigger) | "For each opponent, up to one target". | one optional target per opponent | King Solomon's Frogs; Tri-Sentinel, Act of Vengeance | King Solomon's Frogs (perOpp), Tri-Sentinel, Act of Vengeance (perOpp), Sepulchral Primordial (perOpp), Diluvian Primordial (perOpp) | 1 of 2 cards |
| `untaps` (trigger) | This permanent becomes untapped (in its controller's untap step). | — | Key to the City | — | 1 of 1 cards |
| `upkeep` (trigger) | At the beginning of your upkeep. | — | Ginger, Queen of Sweets; Herald's Horn; Negative Zone Portal; Scrawling Crawler | — | — |
| `youAttack` (trigger) | You attack with one or more creatures. | — | Alibou, Ancient Witness; Doom's Time Platform; Jocasta, Automaton Avenger | — | 2 of 3 cards |
| `youCreateToken` (trigger) | You create one or more creature tokens (Staff of the Storyteller). | — | Staff of the Storyteller | — | 1 of 1 cards |
| `youDiscard` (trigger) | You discard one or more cards (one trigger per discard event; `landOnly`: only if a land card was among them). | — | Containment Construct; Currency Converter | — | 2 of 2 cards |
| `youDraw` (trigger) | When you draw a card. | — | Astrologian's Planisphere; Data, Exploring Humanity; Iron Man, Armored Avenger; Krang, the All-Powerful; Psychosis Crawler (+2) | — | 1 of 7 cards |

### Activated ability costs and options (25)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cond` (ability) | Only while this holds. | — | Coin of Fate; Endless Atlas; Idol of Oblivion; Scourglass; Transwarp Hub | — | 3 of 5 cards |
| `discard` (ability) | Cost: discard this many cards. | discard choice | Key to the City; Trading Post | Cryptbreaker (discard), Ro Laren, Double Agent (discard), Key to the City (discard) | 1 of 2 cards |
| `life` (ability) | Cost: pay this much life. | — | Aetherflux Reservoir; Trading Post | — | 1 of 2 cards |
| `reduce` (ability) | The generic part of the cost is reduced by a count (excluding the source when `excludeSelf`). | — | Tamiyo's Logbook | — | — |
| `xCost` (ability) | {X} in the cost: the activator chooses X. | X on the ability | Sequence Engine; Steel Hellkite | Kessig Wolf Run (xCost), Steel Hellkite (xCost), Shark Typhoon (xCost), Lazotep Quarry (xTargetMv), Hydra Broodmaster (xCost), Arashi, the Sky Asunder (xCost), Arashi, the Sky Asunder (fromHand) | 1 of 2 cards |
| `addCharge` | Cost: put this many named counters (`GameObject.charge`) on the source. | — | Mazemind Tome | — | 1 of 1 cards |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Angel of the Ruins; Ozolith, the Shattered Spire; Ruin Grinder | Ash Barrens landcycling, Shark Typhoon (xCost) | 2 of 3 cards |
| `exileSelf` | Cost: exile the source from your graveyard. | — | King Solomon's Frogs; Perpetual Timepiece; Phoenix Down | — | 1 of 3 cards |
| `extraTargets` | Spells with several targets, or several modes with a target, ask for each further one after casting. | each further target, right after casting | Everything Pizza | Collective Resistance, Collective Effort, Sublime Epiphany, Prismari Charm (copy) (newTargets), Aether Gale (extraTargets), Magma Opus (extraTargets), Prismari Charm (extraTargets), Prismari Command (extraTargets), Volcanic Salvo (extraTargets), Terastodon (terastodon) | — |
| `fromGraveyard` | Works only from the graveyard. | — | Metalwork Colossus; Razorlash Transmogrant; The Falcon, Airship Restored; Tri-Sentinel, Act of Vengeance | Fanatic of Rhonas (zombieCopy), Champion of Wits (zombieCopy) | 2 of 4 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Angel of the Ruins; Locutus, the One Who Speaks; Ozolith, the Shattered Spire; Ruin Grinder | Magma Opus (fromHand), Rousing Refrain (suspend), Arashi, the Sky Asunder (fromHand) | 3 of 4 cards |
| `once` | Only once each turn. | — | Steel Hellkite | — | 1 of 1 cards |
| `reduceCharge` | Costs {1} less for each named counter (`GameObject.charge`) on the source (Exploding Barrel). | — | Exploding Barrel | — | 1 of 1 cards |
| `reduceFlat` | Generic cost reduced by n when the count reaches `atLeast`. | — | Razorlash Transmogrant | — | — |
| `removeCharge` | Cost: remove this many charge counters (or other counters) from the source. | — | Dragon's Hoard; Reconnaissance Partition; Staff of the Storyteller; Tome of Legends | Staff of the Storyteller (removeCharge) | 3 of 4 cards |
| `removeChargeAll` | Remove all charge counters: X is how many (Geometric Nexus). | — | Geometric Nexus | Geometric Nexus (removeChargeAll) | — |
| `removeCounter` | Cost: remove a +1/+1 counter from the source. | — | Walking Ballista | — | — |
| `returnArtifact` | Cost: return an artifact you control to its owner's hand. | up-to choice (cards: costReturn) | Master Transmuter | Master Transmuter cost | 1 of 1 cards |
| `sacArtifacts` | Cost: sacrifice this many artifacts you control. | up-to choice (cards: costSac) | Metalwork Colossus; Trading Post | Sai's cost | 1 of 2 cards |
| `sacCreature` | `permanent`: any matching permanent, not only a creature; `mv`: X is its mana value instead (Bosh, Iron Golem). | creature or other permanent to sacrifice | Arcade Cabinet; Bosh, Iron Golem; Reclamation Specialist; The Guardian of Forever; Trading Post | Trading Post (costSac), Carrion Feeder (sacCreature), Ghoulcaller Gisa (sacCreature), Reclamation Specialist (sacCreature), Ayara, First of Locthwain (sacCreature), Osgir, the Reconstructor (sacCreature), Pia Nalaar (sacCreature), Bosh, Iron Golem (sacCreature), Audacious Reshapers (sacCreature), Quintorius, Loremaster (playLinkedFree), Lazotep Quarry (poolAny) | 4 of 5 cards |
| `sacrifice` | Sacrifice the source as a cost. | — | Aether Spellbomb; Boros Locket; Burnished Hart; Coin of Fate; Commander's Sphere (+17) | greatest-power sacrifice | 14 of 22 cards |
| `tapFilter` | Cost: tap this many untapped creatures that match (summoning sickness does not matter). | up-to choice (cards: costTap) | Relic of Legends; Springleaf Drum | Cryptbreaker (costTap), Shimmer Dragon (costTap), Grove of the Guardian (costTap), Springleaf Drum (costTap) | 2 of 2 cards |
| `untapCreatures` | Untap this many tapped creatures you control (Halo Fountain). | up-to choice (cards: costUntap) | Halo Fountain | Halo Fountain (costUntap) | — |
| `xPaid` | The ability's X is the life paid as the source entered (Phyrexian Processor). | — | Phyrexian Processor | — | — |
| `xTargetMv` | The target's mana value is X (Lazotep Quarry). | the card; X is its mana value | Sequence Engine | Lazotep Quarry (xTargetMv), Sequence Engine (xTargetMv) | — |

### Keywords (15)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `deathtouch` | Keyword ability; automatic. | — | Baleful Strix; Damocles Base, Sword of Kang; Roadkill Rodney | — | 3 of 3 cards |
| `defender` | Keyword ability; automatic. | — | The Guardian of Forever | — | 1 of 1 cards |
| `doubleStrike` | Keyword ability; automatic. | — | Bronze Guardian | — | 1 of 1 cards |
| `firstStrike` | Keyword ability; automatic. | — | Combustible Gearhulk | — | 1 of 1 cards |
| `flash` | Keyword ability; automatic. | — | King Solomon's Frogs; Misleading Signpost; Rescue, Pepper Potts; Research Thief; Shimmer Myr (+3) | — | 4 of 8 cards |
| `flying` | Keyword ability; automatic. | — | Angel of the Ruins; Avengers Quinjet; Baleful Strix; Class-4 Tactical Cube; Damocles Base, Sword of Kang (+43) | — | 21 of 48 cards |
| `haste` | Keyword ability; automatic. | — | K'Vort-Class Raider; N'Yami-Class Mother Ship; Queen's Diamond; The Warring Triad | — | 2 of 4 cards |
| `hexproof` | Keyword ability; automatic. | — | U.S.S. Defiant, Tough Little Ship | — | — |
| `indestructible` | Keyword ability; automatic. | — | Darksteel Angel; Darksteel Citadel; Darksteel Juggernaut; Darksteel Plate; Memnarch, the Warden (+1) | — | — |
| `lifelink` | Keyword ability; automatic. | — | Locutus of Borg | — | — |
| `menace` | Keyword ability; automatic. | — | K'Vort-Class Raider; Mole Module; Ruin Grinder; Tri-Sentinel, Act of Vengeance | — | 1 of 4 cards |
| `mustAttack` | Attacks each combat if able. | — | Darksteel Juggernaut; Planet Killer | — | — |
| `reach` | Keyword ability; automatic. | — | Panther Robot; Stonecoil Serpent | — | 1 of 2 cards |
| `trample` | Keyword ability; automatic. | — | Bosh, Iron Golem; Panther Robot; Stonecoil Serpent; The Warring Triad; Tri-Sentinel, Act of Vengeance (+2) | — | 3 of 7 cards |
| `vigilance` | Keyword ability; automatic. | — | I.K.S. Negh'Var, Imperial Flagship; N'Yami-Class Mother Ship; Queen's Diamond; Triplicate Titan; U.S.S. Enterprise-E, Sovereign | — | 1 of 5 cards |

## 4. Every artifact (279)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Adaptive Omnitool | `attach`, `digArtifact`, `grants`, `equippedAttacks` (trigger), `target` | — | Adaptive Omnitool (take) | — |
| Aether Spellbomb | `bounce`, `draw`, `sacrifice`, `target` | — | — | Yes |
| Aetherflux Reservoir | `life` (ability), `damage`, `gain`, `cast` (trigger), `target` | — | — | Yes |
| Alhammarret's Archive | `archive` | — | — | — |
| Alibou, Ancient Witness | `anthem`, `damage`, `scry`, `youAttack` (trigger), `target` | — | — | Yes |
| Ambulatory Reactor | `artifactCreatureMana` | — | — | Yes |
| Ancient Cornucopia | `gainColors`, `mana`, `cast` (trigger), `may` (trigger) | — | Ancient Cornucopia (mayDo) | Yes |
| Ancient Den | `mana` | — | — | — |
| Angel of the Ruins | `cycling`, `exile`, `exileExtra`, `fromHand`, `flying`, `ramp`, `etb` (trigger), `target` | — | Angel of the Ruins, Angel of the Ruins (exile) | Yes |
| Arcade Cabinet | `doubleOn`, `sacCreature`, `supportUpTo`, `etb` (trigger), `target` | — | Arcade Cabinet (counters), Arcade Cabinet (doubleOn) | Yes |
| Arcane Signet | `mana` | — | — | Yes |
| Archaeomancer's Map | `landFromHand`, `ramp`, `etb` (trigger), `oppLandEtb` (trigger) | — | Archaeomancer's Map (toBattlefield) | — |
| Armory Automaton | `grabEquipment`, `attacks` (trigger), `etb` (trigger) | — | Armory Automaton (grab) | Yes |
| Assimilation Assessor | `assessorAssimilate`, `assessorExile`, `attacks` (trigger), `etb` (trigger), `target` | — | Assimilation Assessor (assimilate) | — |
| Astral Cornucopia | `diamond`, `entersCharge`, `xCost`, `xTimes` | — | Astral Cornucopia (diamond), Astral Cornucopia (xCost) | Yes |
| Astrologian's Planisphere | `attach`, `countersHost`, `grants`, `jobSelect`, `cast` (trigger), `etb` (trigger), `youDraw` (trigger), `target` | — | — | — |
| Atarka Monument | `animate`, `mana` | — | — | Yes |
| Avengers Quinjet | `crew`, `fromHandToField`, `flying`, `pickOne`, `regrowFiltered`, `attacks` (trigger), `etb` (trigger), `vehicle` | — | Avengers Quinjet (heroToField), Avengers Quinjet (crew) | — |
| Azorius Signet | `mana` | — | — | Yes |
| Baleful Strix | `draw`, `deathtouch`, `flying`, `etb` (trigger) | — | — | Yes |
| Basilisk Collar | `attach`, `grants`, `target` | — | — | Yes |
| Battlemage's Bracers | `attach`, `copyAbility`, `grants`, `equippedActivates` (trigger), `pay` (trigger), `target` | — | Battlemage's Bracers (payTrigger) | Yes |
| Behemoth Sledge | `attach`, `grants`, `target` | — | Behemoth Sledge Equip | — |
| Big Mother Mouser | `doublePlus`, `entersWith`, `attacks` (trigger), `dies` (trigger), `token` | — | — | — |
| Bitterthorn, Nissa's Animus | `attach`, `grants`, `livingWeapon`, `ramp`, `equippedAttacks` (trigger), `etb` (trigger), `target` | — | — | Yes |
| Blitzball Stadium | `goForGoal`, `supportUpTo`, `etb` (trigger), `target`, `xCost` | — | Blitzball Stadium (counters), Blitzball Stadium (xCost) | Yes |
| Blue Mage's Cane | `attach`, `blueMage`, `grants`, `jobSelect`, `equippedAttacks` (trigger), `etb` (trigger), `target` | — | Blue Mage's Cane (blueMage), Blue Mage's Cane (freeCast) | Yes |
| Bontu's Monument | `drain`, `reduce`, `cast` (trigger) | — | — | Yes |
| Borg Scout Sphere | `anthem`, `draw`, `station`, `etb` (trigger) | — | — | Yes |
| Boros Locket | `draw`, `mana`, `sacrifice` | — | — | Yes |
| Bosh, Iron Golem | `damage`, `trample`, `sacCreature`, `target` | — | Bosh, Iron Golem (sacCreature) | Yes |
| Brass Infiniscope | `mana` | — | — | — |
| Bronze Guardian | `dynamicPower`, `doubleStrike`, `ward`, `wardOthers` | — | — | Yes |
| Brudiclad, Telchor Engineer | `anthems`, `brudiclad`, `combatStart` (trigger), `token` | — | Brudiclad, Telchor Engineer (tokenModel) | — |
| Burnished Hart | `ramp`, `sacrifice` | — | — | — |
| Cait Sith, Fortune Teller | `caitSith`, `scry`, `combatStart` (trigger), `target` | — | Cait Sith, Fortune Teller (scry) | — |
| Carnelian Orb of Dragonkind | `mana` | — | — | Yes |
| Champion's Helm | `attach`, `grants`, `target` | — | — | — |
| Charcoal Diamond | `entersTapped`, `mana` | — | — | Yes |
| Chief of the Foundry | `anthem` | — | — | — |
| Chromatic Lantern | `lanternLands`, `mana` | — | — | Yes |
| Class-4 Tactical Cube | `anthem`, `flying`, `station`, `etb` (trigger), `token` | — | — | — |
| Co-Option Adjutant | `draw`, `combatDamage` (trigger) | — | — | — |
| Coin of Fate | `cond` (ability), `coinOfFate`, `sacrifice`, `surveil`, `etb` (trigger) | — | Coin of Fate (coinExile), Coin of Fate (surveil) | — |
| Coin of Mastery | `artifactManaCounters`, `treasure` | — | — | Yes |
| Colossus Hammer | `attach`, `grants`, `target` | — | — | — |
| Combustible Gearhulk | `gearhulk`, `firstStrike`, `etb` (trigger), `target` | — | Combustible Gearhulk (gearhulk) | Yes |
| Command Chair | `entersTapped`, `mana`, `poolAny` | — | Command Chair (poolAny) | — |
| Command Subadjunct | `anthem` | — | — | Yes |
| Commander's Sphere | `draw`, `mana`, `sacrifice` | — | — | Yes |
| Conduit of Worlds | `conduit`, `landsFromGy`, `target` | — | Conduit of Worlds (conduit), Conduit of Worlds (landsFromGy) | — |
| Conformer Shuriken | `attach`, `shuriken`, `equippedAttacks` (trigger), `target` | — | Conformer Shuriken (shuriken) | — |
| Conqueror's Flail | `attach`, `grants`, `silenceOpps`, `target` | — | — | — |
| Containment Construct | `exileDiscarded`, `may` (trigger), `youDiscard` (trigger) | — | — | Yes |
| Coveted Jewel | `draw`, `jewel`, `mana`, `etb` (trigger) | — | — | Yes |
| Cultivator's Caravan | `crew`, `mana`, `vehicle` | — | — | — |
| Currency Converter | `discard`, `draw`, `exileDiscarded`, `may` (trigger), `youDiscard` (trigger), `unstash` | — | Currency Converter (unstash), Currency Converter (mayDo), Currency Converter (discard) | Yes |
| Cursed Mirror | `copyOf`, `enterAsCopy`, `mana` | — | Cursed Mirror (copy) | Yes |
| Damocles Base, Sword of Kang | `crew`, `deathtouch`, `flying`, `combatDamage` (trigger), `vehicle`, `villainous` | — | Damocles Base, Sword of Kang (punish) | Yes |
| Dancer's Chakrams | `attach`, `grants`, `jobSelect`, `etb` (trigger), `target` | — | — | — |
| Darksteel Angel | `cantLose`, `flying`, `indestructible`, `noMinusCounters` | — | — | — |
| Darksteel Citadel | `indestructible`, `mana` | — | — | — |
| Darksteel Juggernaut | `dynamicPT`, `indestructible`, `mustAttack` | — | — | — |
| Darksteel Plate | `attach`, `grants`, `indestructible`, `target` | — | — | — |
| Data, Exploring Humanity | `discover`, `youDraw` (trigger) | — | Data, Exploring Humanity (freeCast) | — |
| Dimension X Pizzasaur | `counters`, `gain`, `lose`, `pizzasaur`, `sacrifice`, `etb` (trigger), `target` | — | Dimension X Pizzasaur (pizzasaur) | — |
| Dimir Signet | `mana` | — | — | — |
| Dispeller's Capsule | `destroy`, `sacrifice`, `target` | — | — | — |
| Doom's Time Platform | `suspend`, `youAttack` (trigger), `target` | — | — | Yes |
| Door of Destinies | `anthems`, `charge`, `chooseType`, `cast` (trigger) | — | — | Yes |
| Dragon Man, Reformed Robot | `dynamicPower`, `gyDiscard`, `flying` | — | Dragon Man, Reformed Robot (gyDiscard) | Yes |
| Dragon's Hoard | `charge`, `draw`, `mana`, `removeCharge`, `creatureEtb` (trigger) | — | named counters | Yes |
| Dragonstorm Globe | `enterBonus`, `mana` | — | — | Yes |
| Duplicant | `duplicate`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | Yes |
| Elementalist's Palette | `charge`, `mana`, `cast` (trigger) | — | — | Yes |
| Endless Atlas | `cond` (ability), `draw` | — | — | Yes |
| Etherium Sculptor | `reduce` | — | — | — |
| Everflowing Chalice | `entersCharge`, `kickX`, `mana`, `xCost`, `xTimes` | — | Everflowing Chalice (xCost) | — |
| Everything Pizza | `counters`, `damage`, `discard`, `draw`, `extraTargets`, `gainTarget`, `modeTarget`, `ramp`, `sacrifice`, `etb` (trigger), `target` | — | Everything Pizza (modeTarget) | — |
| Exploding Barrel | `damage`, `mana`, `reduceCharge`, `sacrifice`, `target` | — | Exploding Barrel (reduceCharge) | Yes |
| Explorer's Scope | `attach`, `equippedAttacks` (trigger), `may` (trigger), `target`, `topLandIn` | — | Explorer's Scope (mayDo) | — |
| Extraction Integrant | `anthem`, `blockShrink` | — | — | — |
| Fellwar Stone | `mana` | — | — | Yes |
| Fire Diamond | `entersTapped`, `mana` | — | — | — |
| Foot Chopper | `attach`, `attachToken`, `grants`, `sacHostDraw`, `combatDamage` (trigger), `etb` (trigger), `may` (trigger), `target` | — | Foot Chopper (mayDo) | — |
| Forsaken Monument | `anthem`, `colorlessBonus`, `gain`, `cast` (trigger) | — | — | — |
| Foundry Inspector | `reduce` | — | — | — |
| Fractal Harness | `attach`, `doublePlus`, `fractal`, `equippedAttacks` (trigger), `etb` (trigger), `target`, `xCost` | — | — | Yes |
| Geometric Nexus | `charge`, `fractal`, `removeChargeAll`, `cast` (trigger) | — | Geometric Nexus (removeChargeAll) | — |
| Gilded Lotus | `mana` | — | — | — |
| Ginger, Queen of Sweets | `gain`, `gingerbrute`, `monarch`, `sacrifice`, `etb` (trigger), `upkeep` (trigger) | — | — | — |
| Graaz, Unstoppable Juggernaut | `anthems` | — | — | — |
| Great Furnace | `mana` | — | — | — |
| H.E.R.B.I.E., Lovable Robot | `flying`, `mana`, `poolAny`, `surveil`, `combatStart` (trigger) | — | H.E.R.B.I.E., Lovable Robot (poolAny), H.E.R.B.I.E., Lovable Robot (surveil) | — |
| Halo Fountain | `draw`, `token`, `untapCreatures`, `winGame` | — | Halo Fountain (costUntap) | — |
| Hammer of Nazahn | `attach`, `attachSubjectTo`, `grants`, `mayTarget` (trigger), `permanentEtb` (trigger), `target` | — | — | — |
| Hangarback Walker | `counters`, `dies` (trigger), `token`, `xCost`, `xCounters`, `xTimes` | — | — | — |
| Hazoret's Monument | `reduce`, `rummage`, `cast` (trigger) | — | Hazoret's Monument (rummage) | Yes |
| Heart-Shaped Herb | `herb`, `preventFromOpp`, `sacrifice` | — | Heart-Shaped Herb (herb) | Yes |
| Hedron Archive | `draw`, `mana`, `sacrifice` | — | — | Yes |
| Helm of the Host | `attach`, `copyHost`, `combatStart` (trigger), `target` | — | — | — |
| Herald's Horn | `chooseType`, `reduce`, `may` (trigger), `upkeep` (trigger), `topToHand` | — | Herald's Horn (mayDo), Herald's Horn (chooseType) | — |
| Heraldic Banner | `anthems`, `chooseType`, `mana` | — | — | Yes |
| Hero's Blade | `attach`, `attachToSubject`, `grants`, `creatureEtb` (trigger), `may` (trigger), `target` | — | Hero's Blade (mayDo) | — |
| Hero's Heirloom | `attach`, `grants`, `target` | — | Hero's Heirloom Equip | — |
| Hive Mind Coprocessor | `draw`, `lose`, `pass`, `pickOne`, `combatDamage` (trigger) | — | — | — |
| Howling Mine | `howling` | — | — | — |
| Hugh, First of Many | `hughReplicate`, `cast` (trigger) | — | Hugh, First of Many (replicate) | — |
| Hulkbuster Armor | `attach`, `grants`, `target` | — | — | — |
| I.K.S. Negh'Var, Imperial Flagship | `anthem`, `flying`, `vigilance`, `station` | — | — | — |
| Ichor Wellspring | `draw`, `etb` (trigger), `leavesToGy` (trigger) | — | — | — |
| Idol of Oblivion | `cond` (ability), `draw`, `sacrifice`, `token` | — | — | Yes |
| Infernal Idol | `draw`, `lose`, `mana`, `sacrifice` | — | — | Yes |
| Inspiring Statuary | `improviseOthers` | — | — | Yes |
| Iron Man, Armored Avenger | `counters`, `grantAttackers`, `flying`, `attacks` (trigger), `youDraw` (trigger), `target` | — | — | Yes |
| Iron Monger, Sadistic Tycoon | `countersAll`, `flying`, `connives` (trigger) | — | — | Yes |
| Izzet Signet | `mana` | — | — | Yes |
| Jefferies Tube | `charge`, `draw`, `pump`, `putHandUpTo`, `target` | — | Jefferies Tube (toBattlefield) | Yes |
| Jocasta, Automaton Avenger | `countersSelf`, `flying`, `returnAttacking`, `combatDamage` (trigger), `may` (trigger), `youAttack` (trigger) | — | Jocasta, Automaton Avenger (mayDo) | — |
| Jurati, Cordial Queen | `copyToken`, `combatDamage` (trigger), `target` | — | — | — |
| K't'inga-Class Battle Cruiser | `flying`, `pump`, `pumpAlso`, `station`, `attacks` (trigger), `etb` (trigger), `target` | — | K't'inga-Class Battle Cruiser (pumpPick) | — |
| K'Vort-Class Raider | `anthem`, `flying`, `haste`, `menace`, `station` | — | — | — |
| Kappa Cannoneer | `counters`, `improvise`, `pump`, `permanentEtb` (trigger), `ward` | — | — | — |
| Key to the City | `discard` (ability), `draw`, `pump`, `pay` (trigger), `untaps` (trigger), `target` | — | Key to the City (payTrigger), Key to the City (discard) | Yes |
| Kimoyo Beads | `blinkSelf`, `draw`, `gain`, `pickOne`, `endStep` (trigger), `token` | — | — | Yes |
| King Solomon's Frogs | `draw`, `exile`, `exileSelf`, `flash`, `monarch`, `etb` (trigger), `mayTarget` (trigger), `perOpp` (trigger), `target` | — | King Solomon's Frogs (mayTarget), King Solomon's Frogs (perOpp) | Yes |
| Korok, Liberated Rage | `pumpAll`, `attacks` (trigger) | — | — | — |
| Krang, the All-Powerful | `countersSelf`, `drawDouble`, `oppDraw` (trigger), `youDraw` (trigger) | — | — | — |
| Letter of Acceptance | `draw`, `mana`, `sacrifice` | — | — | Yes |
| Lightning Greaves | `attach`, `grants`, `target` | — | — | Yes |
| Locutus of Borg | `lifelink`, `combatDamage` (trigger), `token` | — | — | — |
| Locutus, the One Who Speaks | `anthem`, `damage`, `fromHand`, `gain`, `target` | — | — | Yes |
| Loki's Scepter | `borrow`, `mana`, `etb` (trigger), `target` | — | — | — |
| Malfunctioning Holodeck | `exileHeld`, `holdsExile`, `etb` (trigger), `target`, `ward` | — | — | — |
| Marble Diamond | `entersTapped`, `mana` | — | — | Yes |
| Mask of Memory | `attach`, `discard`, `draw`, `combatDamage` (trigger), `may` (trigger), `target` | — | Mask of Memory (discard) | Yes |
| Master of Etherium | `anthem`, `dynamicPT` | — | — | Yes |
| Master Transmuter | `putArtifact`, `returnArtifact` | — | Master Transmuter cost, Master Transmuter (costReturn), Master Transmuter (toBattlefield) | Yes |
| Maturation Chamber | `chamberTokens`, `charge`, `cast` (trigger) | — | — | — |
| Mazemind Tome | `addCharge`, `counterExile`, `draw`, `scry` | — | Mazemind Tome (scry) | Yes |
| Memnarch, the Warden | `draw`, `indestructible`, `attacks` (trigger), `etb` (trigger), `token` | — | — | — |
| Memory Guardian | `flying`, `selfReduce` | — | — | Yes |
| Metallic Mimic | `chooseType`, `chosenIsType`, `enterBonus` | — | Metallic Mimic (chooseType) | — |
| Metalwork Colossus | `fromGraveyard`, `reduceByArtifactMv`, `sacArtifacts`, `toHandSelf` | — | — | Yes |
| Meteor Golem | `destroy`, `etb` (trigger), `target` | — | — | — |
| Midnight Angel Armor | `attach`, `attachToken`, `grants`, `etb` (trigger), `target` | — | — | Yes |
| Millikin | `mana` | — | — | Yes |
| Mind Stone | `draw`, `mana`, `sacrifice` | — | — | Yes |
| Mind's Eye | `draw`, `oppDraw` (trigger), `pay` (trigger) | — | — | — |
| Mirage Mirror | `mirrorTarget`, `target` | — | — | Yes |
| Misleading Signpost | `flash`, `mana`, `redirect`, `etb` (trigger), `target` | — | Misleading Signpost | — |
| Mole Module | `crew`, `menace`, `millTake`, `combatDamage` (trigger), `vehicle` | — | Mole Module (toBattlefield) | — |
| Mycosynth Wellspring | `ramp`, `etb` (trigger), `leavesToGy` (trigger) | — | — | Yes |
| Myr Battlesphere | `attacks` (trigger), `etb` (trigger), `tapMyr`, `token` | — | Myr Battlesphere | — |
| Myr Retriever | `regrow`, `dies` (trigger), `target` | — | — | Yes |
| N'Yami-Class Mother Ship | `crew`, `flying`, `haste`, `vigilance`, `combatDamage` (trigger), `topToField`, `vehicle` | — | N'Yami-Class Mother Ship (toField) | — |
| Negative Zone Portal | `portalExile`, `portalFlip`, `upkeep` (trigger), `target` | — | — | — |
| Nettlecyst | `attach`, `grants`, `livingWeapon`, `etb` (trigger), `target` | — | — | — |
| Nevinyrral's Disk | `destroyAllTypes`, `entersTapped` | — | — | — |
| One, Borg Evolved | `anthem`, `wardArtifactCreatures` | — | — | — |
| Optimization Annex | `chargeBonus` | — | — | — |
| Orb of Dragonkind | `lookTake`, `mana`, `sacrifice` | — | — | Yes |
| Ornithopter of Paradise | `flying`, `mana` | — | — | Yes |
| Ozolith, the Shattered Spire | `counters`, `cycling`, `draw`, `extraCounter`, `fromHand`, `target` | — | Ozolith, the Shattered Spire (counters) | — |
| Palladium Myr | `mana` | — | — | Yes |
| Panther Habit | `attach`, `grants`, `target` | — | — | Yes |
| Panther Robot | `reach`, `trample`, `selfReduce` | — | — | — |
| Patchwork Banner | `anthem`, `chooseType`, `mana` | — | Patchwork Banner (chooseType) | Yes |
| Perpetual Timepiece | `exileSelf`, `loamSelf`, `mill` | — | Perpetual Timepiece (shuffleIn) | — |
| Phoenix Down | `exileSelf`, `phoenixDown`, `target` | — | — | — |
| Phyrexian Processor | `entersPayLife`, `token`, `xPaid` | — | Phyrexian Processor (payLife) | — |
| Pilgrim's Eye | `flying`, `ramp`, `etb` (trigger) | — | — | Yes |
| Planet Killer | `flying`, `indestructible`, `mustAttack`, `planetKiller`, `combatDamage` (trigger) | — | — | — |
| Progenitor's Icon | `chooseType`, `flashNext`, `mana` | — | Progenitor's Icon (chooseType) | Yes |
| Proteus Staff | `proteus`, `target` | — | Proteus Staff (bottomOrder), Proteus Staff (proteus) | Yes |
| Psychosis Crawler | `dynamicPT`, `lose`, `youDraw` (trigger) | — | — | — |
| Pyromancer's Goggles | `mana` | — | Pyromancer's Goggles (goggles) | Yes |
| Queen's Diamond | `diamond`, `flying`, `haste`, `vigilance`, `station` | — | — | Yes |
| Rakdos Signet | `mana` | — | — | Yes |
| Razorlash Transmogrant | `cantBlock`, `fromGraveyard`, `reduceFlat`, `returnSelf` | — | — | — |
| Reaper's Scythe | `attach`, `grants`, `jobSelect`, `soulCounters`, `endStep` (trigger), `etb` (trigger), `target` | — | — | Yes |
| Reclamation Specialist | `draw`, `sacCreature` | — | Reclamation Specialist (sacCreature) | Yes |
| Reconnaissance Partition | `draw`, `entersCharge`, `ramp`, `removeCharge` | — | — | — |
| Relic of Legends | `addPoolAny`, `mana`, `tapFilter` | — | Relic of Legends (addPoolAny) | Yes |
| Rescue, Pepper Potts | `flash`, `flying`, `rescue`, `etb` (trigger), `mayTarget` (trigger), `target` | — | Rescue, Pepper Potts (mayTarget) | Yes |
| Research Thief | `draw`, `flash`, `flying`, `combatDamage` (trigger) | — | — | — |
| Rhonas's Monument | `pump`, `reduce`, `cast` (trigger), `target` | — | — | Yes |
| Roadkill Rodney | `deathtouch`, `mutagen`, `paidTimes`, `squad`, `combatDamage` (trigger), `etb` (trigger), `xCost` | — | Roadkill Rodney (paidTimes) | Yes |
| Royal Talon Fighter Jet | `crew`, `flying`, `soldiersPerCounters`, `attacks` (trigger), `etb` (trigger), `vehicle`, `xCost`, `xCounters` | — | Royal Talon Fighter Jet (xCost) | — |
| Ruin Grinder | `cycling`, `fromHand`, `menace`, `ramp`, `dies` (trigger), `wheelMay` | — | Ruin Grinder | Yes |
| S.S. Botany Bay | `botanyExile`, `botanyReturn`, `flying`, `station`, `combatDamage` (trigger) | — | S.S. Botany Bay (botanyOwn) | — |
| Sage's Nouliths | `attach`, `grants`, `jobSelect`, `equippedAttacks` (trigger), `etb` (trigger), `target`, `untapTarget` | — | — | Yes |
| Sanctum Gargoyle | `flying`, `regrow`, `etb` (trigger), `mayTarget` (trigger), `target` | — | Sanctum Gargoyle (mayTarget) | — |
| Scourglass | `cond` (ability), `destroyAllExcept`, `sacrifice` | — | — | — |
| Scrap Trawler | `regrow`, `artifactDies` (trigger), `target` | — | Scrap Trawler (artifactDies) | — |
| Scrawling Crawler | `draw`, `lose`, `oppDraw`, `oppDraw` (trigger), `upkeep` (trigger) | — | — | — |
| Sculpting Steel | `copyOf`, `enterAsCopy` | — | Sculpting Steel (copy) | Yes |
| Selesnya Signet | `mana` | — | — | Yes |
| Sequence Engine | `xCost` (ability), `exileCard`, `fractal`, `target`, `xTargetMv` | — | Sequence Engine (xTargetMv) | — |
| Seven of Nine, Tertiary Adjunct | `lootCharge` | — | Seven of Nine, Tertiary Adjunct (lootCharge) | Yes |
| Shimmer Myr | `flashFor`, `flash` | — | — | Yes |
| Shuri's Fabricator | `reanimateFinal`, `etb` (trigger), `target`, `vibranium` | — | — | — |
| Shuttlecraft Galileo | `flying`, `pumpAll`, `station`, `attacks` (trigger), `landfall` (trigger), `token` | — | — | — |
| Silver Myr | `mana` | — | — | — |
| Simic Signet | `mana` | — | — | Yes |
| Skullclamp | `attach`, `draw`, `grants`, `equippedDies` (trigger), `target` | — | — | Yes |
| Skysovereign, Consul Flagship | `crew`, `damage`, `flying`, `attacks` (trigger), `etb` (trigger), `target`, `vehicle` | — | — | — |
| Sol Ring | `mana` | — | — | Yes |
| Solemn Simulacrum | `draw`, `ramp`, `dies` (trigger), `etb` (trigger), `may` (trigger) | — | — | Yes |
| Soul-Guide Lantern | `draw`, `exileCard`, `exileOppGraveyards`, `sacrifice`, `etb` (trigger), `target` | — | — | — |
| Spire Golem | `flying`, `selfReduce` | — | — | Yes |
| Springleaf Drum | `poolAny`, `tapFilter` | — | Springleaf Drum (costTap), Springleaf Drum (poolAny) | Yes |
| Staff of the Storyteller | `charge`, `draw`, `removeCharge`, `etb` (trigger), `youCreateToken` (trigger), `token` | — | Staff of the Storyteller (removeCharge) | Yes |
| Starfleet Communicator | `attach`, `communicator`, `copySpell`, `cast` (trigger), `equippedAttacks` (trigger), `target` | — | Starfleet Communicator (toBattlefield) | Yes |
| Starship Enterprise | `charge`, `draw`, `flying`, `station`, `combatDamage` (trigger), `landfall` (trigger) | — | — | — |
| Steel Hellkite | `xCost` (ability), `destroyMvDamaged`, `flying`, `once`, `pump` | — | Steel Hellkite (xCost) | Yes |
| Steel Overseer | `countersAll` | — | — | Yes |
| Stonecoil Serpent | `reach`, `trample`, `protectMulti`, `xCost`, `xCounters` | — | — | Yes |
| Stonespeaker Crystal | `draw`, `exileOppGraveyards`, `mana`, `sacrifice` | — | Stonespeaker Crystal (gyExile) | Yes |
| Stratagem Emulator | `dies` (trigger), `token` | — | — | Yes |
| Summoning Materia | `attach`, `grants`, `target`, `topCast`, `topCastAttached` | — | Summoning Materia (topCast) | Yes |
| Supplementation Node | `countersSubject`, `combatDamage` (trigger) | — | — | Yes |
| Swiftfoot Boots | `attach`, `grants`, `target` | — | — | Yes |
| Sword of Light and Shadow | `attach`, `gain`, `grants`, `regrowUpTo`, `combatDamage` (trigger), `target` | — | Sword of Light and Shadow (toHand) | Yes |
| Sword of the Animist | `attach`, `grants`, `ramp`, `equippedAttacks` (trigger), `target` | — | — | — |
| Talisman of Conviction | `mana` | — | — | Yes |
| Talisman of Creativity | `mana` | — | — | Yes |
| Talisman of Dominance | `mana` | — | — | — |
| Talisman of Hierarchy | `mana` | — | — | Yes |
| Talisman of Impulse | `mana` | — | — | Yes |
| Talisman of Indulgence | `mana` | — | — | Yes |
| Talisman of Progress | `mana` | — | — | Yes |
| Tamiyo's Logbook | `reduce` (ability), `draw` | — | — | — |
| Tangleweave Armor | `attach`, `grants`, `livingWeapon`, `etb` (trigger), `target` | — | — | — |
| The Beacon of Kahless | `mana`, `poolAny` | — | The Beacon of Kahless (poolAny) | — |
| The Borg Queen | `anthem`, `borgReveal`, `attacks` (trigger), `etb` (trigger), `target` | — | — | — |
| The Falcon, Airship Restored | `crew`, `fromGraveyard`, `flying`, `reanimate`, `returnSelf`, `sacSelf`, `combatDamage` (trigger), `mayTarget` (trigger), `target`, `vehicle` | — | The Falcon, Airship Restored (crew) | Yes |
| The Fantasticar | `animateSelf`, `fantasticar`, `flying`, `cast` (trigger), `may` (trigger), `vehicle` | — | The Fantasticar (mayDo) | Yes |
| The Guardian of Forever | `defender`, `returnSubjectEnd`, `sacCreature` | — | — | Yes |
| The Immortal Sun | `anthem`, `immortalSun`, `reduce` | — | — | — |
| The Spear of Bashenga | `attach`, `destroy`, `grants`, `monarch`, `equippedAttacks` (trigger), `etb` (trigger), `target` | — | — | — |
| The Sword of Kahless | `attach`, `grants`, `lookPut`, `equippedAttacks` (trigger), `target` | — | The Sword of Kahless (fromTop) | — |
| The Warring Triad | `creatureIfGy`, `flying`, `haste`, `trample`, `mana`, `mill`, `target`, `triadMana` | — | The Warring Triad (triadColor) | Yes |
| Thopter Fabricator | `crew`, `flying`, `youDraw` (trigger), `token`, `vehicle` | — | — | — |
| Thought Monitor | `draw`, `flying`, `selfReduce`, `etb` (trigger) | — | — | Yes |
| Thought Vessel | `mana`, `noMaxHand` | — | — | Yes |
| Thousand-Year Elixir | `abilityHaste`, `target`, `untapTarget` | — | — | — |
| Thran Dynamo | `mana` | — | — | — |
| Tome of Legends | `charge`, `draw`, `entersCharge`, `removeCharge`, `creatureAttacks` (trigger), `permanentEtb` (trigger) | — | named counters | Yes |
| Torrential Gearhulk | `castFreeExile`, `flash`, `etb` (trigger), `mayTarget` (trigger), `target` | — | Torrential Gearhulk (freeCast) | Yes |
| Trading Post | `discard` (ability), `life` (ability), `draw`, `gain`, `regrow`, `sacArtifacts`, `sacCreature`, `target`, `token` | — | Trading Post (costSac) | — |
| Trailblazer's Boots | `attach`, `grants`, `target` | — | — | — |
| Transwarp Hub | `cond` (ability), `pump`, `station`, `etb` (trigger), `target`, `transwarp` | — | Transwarp Hub (toHand) | Yes |
| Tri-Sentinel, Act of Vengeance | `damage`, `fromGraveyard`, `flying`, `menace`, `trample`, `etb` (trigger), `perOpp` (trigger), `target`, `unearth` | — | Tri-Sentinel, Act of Vengeance (perOpp) | — |
| Triplicate Titan | `flying`, `trample`, `vigilance`, `dies` (trigger), `token` | — | — | — |
| Type-03 Borg Vessel | `flying`, `reduce`, `station`, `cast` (trigger), `token` | — | — | Yes |
| U.S.S. Defiant, Mirror Migrant | `flash`, `flying`, `phaseOutSelf`, `phaseOutTarget`, `station`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| U.S.S. Defiant, Tough Little Ship | `destroy`, `flying`, `hexproof`, `station`, `etb` (trigger), `mayTarget` (trigger), `target` | — | — | — |
| U.S.S. Enterprise-C, Time-Tossed | `flying`, `redrawHand`, `station`, `dies` (trigger), `etb` (trigger), `may` (trigger) | — | U.S.S. Enterprise-C, Time-Tossed (mayDo) | — |
| U.S.S. Enterprise-E, Sovereign | `destroyAll`, `flying`, `vigilance`, `station`, `etb` (trigger) | — | — | — |
| U.S.S. Farragut, Bold Explorer | `flying`, `putHandUpTo`, `station`, `landfall` (trigger) | — | U.S.S. Farragut, Bold Explorer (toBattlefield) | — |
| U.S.S. Prometheus, Prototype | `damageOtherOpps`, `flying`, `station`, `combatDamage` (trigger) | — | — | — |
| U.S.S. Stargazer, Here and There | `attackingToken`, `flying`, `station`, `attacks` (trigger) | — | U.S.S. Stargazer pilot | Yes |
| Ultron, Unlimited | `connive`, `flying`, `attacks` (trigger), `connives` (trigger), `pay` (trigger), `token` | — | — | — |
| Unstable Molecule Suit | `attach`, `grants`, `target` | — | — | Yes |
| Unstable Obelisk | `destroy`, `mana`, `sacrifice`, `target` | — | — | Yes |
| Unwinding Clock | `unwinding` | — | — | Yes |
| Vanquisher's Banner | `anthem`, `chooseType`, `draw`, `cast` (trigger) | — | — | — |
| Vibranium Mining Mech | `crew`, `trample`, `pump`, `attacks` (trigger), `etb` (trigger), `vehicle`, `vibranium` | — | — | — |
| Vibranium Strike Gauntlets | `attach`, `grants`, `flash`, `etb` (trigger), `target` | — | — | — |
| Vic Fontaine, One Night Only | `pump`, `pumpAlso`, `youDraw` (trigger), `target` | — | Vic Fontaine, One Night Only (pumpPick) | — |
| Vision, Synthezoid Avenger | `countersSelf`, `flying`, `phaseOutSelf`, `pickOne`, `cast` (trigger) | — | — | Yes |
| Võx, Child of the Collective | `etb` (trigger), `firstMain` (trigger), `vox` | — | — | — |
| Walking Ballista | `counters`, `damage`, `removeCounter`, `target`, `xCost`, `xCounters`, `xTimes` | — | Walking Ballista (xCost) | — |
| War Machine, Avenging Arsenal | `grantAttackers`, `flying`, `attacks` (trigger) | — | — | Yes |
| Wayfarer's Bauble | `ramp`, `sacrifice` | — | — | Yes |
| Whispersilk Cloak | `attach`, `grants`, `target` | — | — | — |
| White Auracite | `exileHeld`, `holdsExile`, `mana`, `etb` (trigger), `target` | — | — | — |
| Wrecking Ball Arm | `attach`, `grants`, `target` | — | — | Yes |
