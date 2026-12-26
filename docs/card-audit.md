# Card text audit

Audit of v0.91.0: every card of the 28 fully supported decks (1,571 different cards) against its official Oracle text and rulings (Scryfall's copy of 25 December 2026) and the [Comprehensive Rules of 6 November 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt). This file is written by hand. When a card is fixed, delete its line here, its line in `RULES_GAPS` (`scripts/card-type-notes.ts`), and regenerate the docs.

**Result: 113 cards differ from what is printed.** The other 1,458 showed no difference. Four older gaps (Crafty Cutpurse, Esix, Kinetic Ooze, Painful Truths) were already in `docs/rules-gaps.md` or `RULES_GAPS` and are not counted.

How it was checked:

1. Stored text, types, mana cost, size, loyalty and colour identity were compared with the official data by script. They match for every card, except the size of S.S. Botany Bay and U.S.S. Defiant (section 1).
2. Each card's text was read next to the rules the engine runs for it.
3. Suspected differences were tried in a small test game or traced in the engine code. In section 1, "Seen in" says which.

Not covered: cards in decks that are not 100% were only checked with text patterns, not read.

## 1. Wrong result (37 cards)

| Card | The card says | The engine does | Seen in | Decks |
|---|---|---|---|---|
| Exsanguinate | You gain life equal to the life lost. | You gain nothing: opponents went 40 to 28 and you stayed at 40. | Test game | Scions & Spellcraft (FINAL FANTASY XIV) |
| An Offer You Can't Refuse | The countered spell's controller creates two Treasures. | You, the caster, get the Treasures. | Test game | Counter Blitz (FINAL FANTASY X) |
| Acidic Slime | Destroy target artifact, enchantment or land. | It can destroy any permanent, creatures included. | Test game | Turtle Power! |
| The Promise of Kahless | Returns all other Klingon and Warrior creature cards. | The creature you just sacrificed comes back too. | Test game | Klingon Fury |
| Boon Reflection | Doubles life gain only. | It doubles your card draws too: a draw of 2 drew 4. | Test game | Hatsune Miku |
| Whisperer of the Wilds | {G}, or {G}{G} only with a creature of power 4 or more. | It always makes {G}{G}. | Test game | Tramplesaurus Rex |
| S.S. Botany Bay | With 8 charge counters it is a 3/5 creature. | It never becomes a creature (722.2). | Test game | Landing Party |
| U.S.S. Defiant, Mirror Migrant | With 8 charge counters it is a 5/5 creature. | It never becomes a creature (722.2). | Test game | Landing Party |
| Borg Scout Sphere | Artifact creatures have flying only with 6 or more charge counters. | They have flying from the start (722.2). | Test game | We Are the Borg |
| Class-4 Tactical Cube | Artifact creatures get +1/+1 only with 7 or more charge counters. | They get +1/+1 from the start (722.2). | Card data or code | We Are the Borg |
| Command Chair | X is the greatest mana value among commanders you control. | A commander in the command zone counts too. | Test game | Landing Party |
| Scourglass | Activate only during your upkeep. | You can use it only in your main phase. | Test game | Wakanda Forever |
| Heroic Intervention | Permanents you control gain hexproof and indestructible. | Only creatures get hexproof. | Test game | Landing Party |
| Dora Milaje Elite | Legendary permanents you control gain indestructible. | Only legendary creatures do. | Test game | Wakanda Forever |
| Grand Crescendo | Creatures you control gain indestructible. | All your permanents do. | Test game | Federation Fleet, Multiverse Reforged, Hatsune Miku |
| K'Vort-Class Raider | On your turn this Spacecraft and your creatures have hexproof. | It doesn't have hexproof itself while it isn't a creature. | Test game | Klingon Fury |
| Lifestream's Blessing | X is fixed as you cast it (ruling). | X is counted on resolution: with the 5/5 destroyed in response you drew 0 cards, not 5. | Test game | Limit Break (FINAL FANTASY VII) |
| Orb of Dragonkind | Two mana in any combination of colours. | Both are the same colour, so it can't pay {R}{G}. | Test game | Reign of Dragons |
| Parapet Thrasher | Choose one that hasn't been chosen this turn. | The same mode can be chosen again the same turn. | Card data or code | Reign of Dragons, Temur Roar |
| Ao, the Dawn Sky | Counters on each creature or Vehicle you control. | Vehicles that aren't creatures get none. | Card data or code | Lorehold Spirit |
| Kenrith's Transformation | The creature is just a green Elk. | It keeps its old colour and creature types: a black Zombie still got bonuses for both. | Test game | Tramplesaurus Rex |
| Eye of Nidhogg | The creature is just a black Dragon. | It keeps its old colour and creature types. | Test game | Scions & Spellcraft (FINAL FANTASY XIV) |
| Provoke the Trolls | +5/+0 only if the creature is dealt damage this way. | It gets +5/+0 even when the damage was prevented. | Test game | Draconic Destruction |
| Boros Charm | 4 damage to target player or planeswalker. | It can't target planeswalkers. | Test game | Lorehold Legacies |
| Clan Defiance | X damage to target player or planeswalker. | It can't target planeswalkers. | Card data or code | Draconic Destruction |
| Grateful Apparition | Triggers on combat damage to a player or planeswalker. | Damage to a planeswalker doesn't trigger it. | Test game | Counter Blitz (FINAL FANTASY X) |
| Hunter's Insight | Triggers on combat damage to a player or planeswalker. | Damage to a planeswalker draws nothing. | Card data or code | Draconic Destruction |
| Lady Loki, Agent of Chaos | Your first instant, sorcery or Villain spell each turn. | If you cast one before Loki arrived, the next one still counts as the first. | Test game | Doom Prevails |
| Stilt-Man, Towering Terror | The stolen permanent can't be sacrificed. | It can be sacrificed. | Card data or code | Doom Prevails |
| Ghoulcaller Gisa | Creates black Zombies. | The Zombies are colourless. | Test game | Wretched Ranks |
| Reg Barclay, Fidgety Fantasist | The copy is an Illusion artifact too. | The copy isn't an artifact. | Test game | Federation Fleet |
| Stonespeaker Crystal | Exile any number of target players' graveyards. | It always exiles every opponent's graveyard; you can't choose, or pick your own. | Test game | Federation Fleet, We Are the Borg |
| Yuffie, Materia Hunter | Gain control of target noncreature artifact. | It can't target your own artifact. | Test game | Limit Break (FINAL FANTASY VII) |
| Key to the City | Up to one target creature. | You can't use it without a creature to target. | Test game | Revival Trance (FINAL FANTASY VI), Lorehold Legacies |
| Witch's Clinic | Target commander gains lifelink. | Only commanders that are creatures can be targeted. | Test game | Tramplesaurus Rex |
| Haven of the Spirit Dragon | Return a Dragon creature card or an Ugin planeswalker card. | It can't return Ugin. | Test game | Reign of Dragons, Temur Roar, Draconic Destruction |
| Graaz, Unstoppable Juggernaut | Your other creatures are Juggernauts too. | They get 5/3 and the rules of Juggernauts, but not the creature type. | Card data or code | Keen Engineering |

## 2. Life loss instead of damage (7 cards)

These cards deal damage, but the engine makes the player lose life. The number is the same. It differs when damage is prevented (Warleader's Call got past Heart-Shaped Herb in a test game), and for anything that looks at damage (120.3).

Warleader's Call; Firespitter Whelp; Gagh Slinger; Curzon Dax, Bound by Blood; Papalymo Totolymo; Ro Laren, Double Agent; Midnight Reaper. Midnight Reaper does it to you, the others to each opponent.

## 3. Things happen in the wrong order (6 cards)

The controller gets the token, Treasures or land search before the permanent is destroyed or exiled. The text says the removal comes first (608.2c). In a test game a Soul Warden destroyed by Pongify still gained life from the Ape.

Pongify; Stroke of Midnight; Bovine Intervention; Resculpt; Assassin's Trophy; Excavation Technique.

## 4. Targets chosen too late (51 cards)

The card says "target", so the choice belongs to casting, or to the ability going on the stack (601.2c, 603.3d). The engine asks for all or some of these targets when it resolves. You still choose, but:

- opponents can't respond knowing what you chose;
- ward and "becomes the target" abilities don't trigger;
- the spell or ability doesn't fail when its target is gone.

Clever Concealment; Invisible Force Field; Protection Magic; Return to Dust; Temporal Tribulation; Sublime Epiphany; Consumed by Greed; Espers to Magicite; Primal Might; Reconstruct History; Unfinished Business; Yuna's Decision; Yuna's Whistle; Cloud's Limit Break; Heroic Sacrifice; Assimilate the Wounded; Dismantling Wave; Together Forever; Arcade Cabinet; Blitzball Stadium; Generous Patron; Summon: Ixion; Martok, Hero of the Empire; Beverly Crusher, Ship's Doctor; Rishkar, Peema Renegade; Blue Mage's Cane; Perpetual Timepiece; Sword of Light and Shadow; SOLDIER Military Program; Angel of the Ruins; Armory Automaton; Avengers Quinjet; Galvanizing Tenor; Guardian of Faith; K't'inga-Class Battle Cruiser; Vic Fontaine, One Night Only; Loaming Shaman; Mordant Dragon; Drakuseth, Maw of Flames; Summon: Kujata; Krile Baldesion; Fleet Captain Christopher Pike; Batroc the Leaper; Chancellor Gorkon; Mister Fantastic; T'Pring, Never Parted; Tidus, Yuna's Guardian; Tuvok, Chief Tactical Officer; Umaro, Raging Yeti; Wakka, Devoted Guardian; Summon: Magus Sisters.

## 5. Smaller timing differences (12 cards)

| Card | Difference |
|---|---|
| Nesting Grounds | The counter leaves the first permanent as a cost, not when the ability resolves; if the second target is gone, the counter is lost (ruling). |
| Resourceful Defense | The counters leave the first permanent as a cost, not when the ability resolves; if the second target is gone, they are lost. |
| Rikku, Resourceful Guardian | The counter leaves the opponent's creature as a cost, not when the ability resolves, and that creature isn't a target. |
| Sin, Unending Cataclysm | Removing counters is a trigger after it enters, not part of entering, so opponents can respond (614.1c). |
| Skarrgan Hellkite | Riot is a trigger after it enters, not part of entering, so opponents can respond (702.136). |
| Stormbreath Dragon | The damage happens with the monstrosity ability, not as a separate trigger. |
| Ancestral Communion | The copy isn't a spell on the stack: you pick a second card as the first resolves. |
| General Leo Cristophe | One trigger is built as two: ordered the other way, the returned creature isn't counted, and the counters still come when the target is gone (ruling). |
| Court of Grace | The upkeep trigger looks at whether you are the monarch when it triggers, not when it resolves. |
| Loyal Retainers | It can be used only when you could cast a sorcery, not at any time in your turn before attackers. |
| Borg Incursion | The colour is chosen as you cast it, not as it resolves. |
| Kindred Dominance | The creature type is chosen as you cast it, not as it resolves. |
