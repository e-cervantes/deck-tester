# Sorceries: mechanics, choices and phone tests

<!-- Written by scripts/card-types.ts from scripts/card-type-notes.ts: edit the notes, then run `npx tsx scripts/card-types.ts`. -->

Every unique mechanic on the 186 sorceries of the fully supported precons, who makes its choice, and which human-like browser test reaches it. How the engine and screens work is in [MECHANICS.md](MECHANICS.md).

| | |
|---|---|
| Cards | 186 |
| Unique mechanics | 178 |
| Cards where the app still picks for you | **0** |
| Mechanics with a player choice | 31 |
| … with a seeded phone test | 31 |
| … without one | **0** (0 of them not on any card the soaks reached) |
| Cards in a seeded phone test | 82 |
| Cards reached by the soaks | 110 |

- **Seeded phone test**: a test in `tests/e2e/phone.e2e.ts`, or a case of `tests/e2e/choices.e2e.ts`, that taps through the choice and checks the result.
- **Soaks**: whole games played by tapping (`npm run test:human`). The runs counted here were on v0.100.0, 40 turns, seeds 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 27, 28, 30, 35, 37, 38, 40, 41, 42, 48, 49, 51, 53, 54, 56, 59, 60, 63, 65, 67, 76, 79, 80, 81, 84, 100, 101, 103, 108, 112, 120, 125, 131, 132, 133, 134, 135, 140, 141, 142, 143, 144, 145, 162, 168, 189, 196, 201, 202, 203, 204, 205, 216, 223, 224, 242, 243, 251, 252, 253, 254, 255, 270, 297, 303, 361, 362, 364, 365, 366, 404, 415, 447, 463, 481, 505, 506, 601, 602, 603, 604, 605, 901, 902, 903, 904, 905, 3101, 3102, 3103, 3104, 3105, 4101, 4102, 4103, 4104, 4105, 5101, 5102, 5103, 5104, 5105, 9101, 9102, 9103, 9104, 9105, 9301, 9302, 9303, 9304, 9305, 9401, 9402, 9403, 9404, 9405, 9501, 9502, 9503, 9504, 9505, 9601, 9602, 9603, 9604, 9605, 9701, 9702, 9703, 9704, 9705 against Normal bots and 11, 18, 35, 36, 59, 61, 401, 402, 403, 404, 405, 501, 502, 503, 504, 505, 506, 25, 54, 83, 311, 322, 333, 344, 355, 112, 141, 170, 199, 228, 257, 286, 315, 373, 412, 423, 434, 445, 460, 489 against Smart bots. A card counts when the player cast it, used it or got a choice from it, so not every mode or choice on it was seen, and nothing checks that the result was right.

## 1. Still picked for you

Choices printed on the card that you do not get. *Picks* means the app chooses for you; *Forced* means a "may" or "up to" is always taken.

None.

Other differences from the printed card found on the way (rules, not choices):

- **Immoral Bargain**: You sacrifice the creatures before you choose the targets, so a creature you give up can't also be a target (601.2c comes before 601.2h).
- **Painful Truths**: Converge always spends as many colours as your lands and other sources can make; to spend fewer, tap mana by hand first.

## 2. Choices with no seeded phone test

You get these choices, but no phone test taps through them. Choosing a target is one mechanic (`target`, tested), so an effect is listed only when it asks for something more. "Soaks" lists cards with the mechanic that a soak used.

None.

## 3. All mechanics

"Your choice" is — when the mechanic is automatic. **Picked for you** points to section 1. "Phone test" names the test that checks the mechanic, sometimes on a card of another type.

### Casting, costs and card rules (31)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `converge` | Converge: the spell's X is the number of colours of mana spent to cast it, as many as its caster can make. | — | Painful Truths | — | 1 of 1 cards |
| `convoke` | Convoke: your untapped creatures can each pay for {1} or one mana of their colour. | up-to choice (cards: convoke): the creatures to tap | Hour of Reckoning; Nissa's Expedition | Clever Concealment (convoke), Lethal Scheme (convoke), Hour of Reckoning (convoke) | 1 of 2 cards |
| `delve` | Delve: each card exiled from your graveyard while casting pays for {1}. | up-to choice (cards: delve): which cards to exile, and how many | Treasure Cruise | Dig Through Time (delve), Treasure Cruise (delve) | 1 of 1 cards |
| `escalate` | Escalate: pay the extra cost for each mode beyond the first. | modes, then the extra cost | Collective Effort | Collective Resistance, Collective Effort | 1 of 1 cards |
| `extraDiscard` | Additional cost to cast: discard this many other cards. | discard choice | Seize the Spoils | Thrill of Possibility (extraDiscard), Unexpected Windfall (extraDiscard), Laughing Mad (extraDiscard), Big Score (extraDiscard) | — |
| `extraTargets` | Spells with several targets, or several modes with a target, ask for each further one after casting. | each further target, right after casting | Aether Gale; Austere Command; Casualties of War; Clan Defiance; Collective Effort (+7) | Eldrazi Confluence, Collective Resistance, Collective Effort, Sublime Epiphany, Prismari Charm (copy) (newTargets), Aether Gale (extraTargets), Magma Opus (extraTargets), Prismari Charm (extraTargets), Prismari Command (extraTargets), Volcanic Salvo (extraTargets), Terastodon (terastodon) | 6 of 12 cards |
| `flashback` | Flashback cost: may be cast from the graveyard, then exiled. | cast from the graveyard or not | Army of the Damned; Deep Analysis; Echo of Eons; Faithless Looting; Lingering Souls (+6) | Faithful Mending (flashback), Galvanic Iteration (flashback), Laughing Mad (flashback), Lingering Souls (flashback) | 7 of 11 cards |
| `flashbackLife` | Flashback also costs this much life (Deep Analysis). | — | Deep Analysis | — | 1 of 1 cards |
| `flashExtra` | It can be cast as though it had flash for this much more (Rout). | the dearer way is offered when only an instant could be cast | Rout | Rout (flashExtra) | — |
| `foretell` | Foretell: during your turn pay {2} to exile it face down; cast it on a later turn for this cost. | foretell or cast | Ultimate Magic: Meteor | Ultimate Magic: Meteor (foretell), Lifestream's Blessing (foretell), Ultimate Magic: Holy (foretell) | — |
| `harmonize` | Harmonize: castable from the graveyard (`flashback` cost, X added); tapping a creature reduces it by its power. | tap one of your creatures or none | Zenith Festival | Zenith Festival (harmonize) | 1 of 1 cards |
| `kicker` | Kicker cost: an optional extra cost when casting. | kicked or not | Rite of Replication | Blood-Sport Champion (kicker), Verix Bladewing (kicker), Rite of Replication (kicker), Josu Vess, Lich Knight (kicker) | 1 of 1 cards |
| `maxXPlayers` | X can't be greater than the number of players in the game (Open the Way). | — | Open the Way | — | — |
| `modes` | Modes: "choose one", "choose two" or "choose one or more". | mode on the cast screen | Austere Command; Casualties of War; Clan Defiance; Cleansing Nova; Collective Effort (+11) | Eldrazi Confluence, Collective Resistance, Collective Effort, Sublime Epiphany, Witherbloom Charm (mayDo), Witherbloom Charm (sacOne), Fatehold Charm (modes), Perplexing Test (modes), Return of the Wildspeaker (modes), Warping Wail (modes), Casualties of War (modes), Witherbloom Command (modes), Witherbloom Charm (modes), Final Act (modes) | 11 of 16 cards |
| `omen` | The omen half of the card, cast from hand as a sorcery and then shuffled into its owner's library. | creature or its other half on the cast screen | Incubation // Incongruity | Stormshriek Feral // Flush Out (omen), Murderous Rider // Swift End (omen), Hildibrand Manderville // Gentleman's Rise (omen), Whirlwing Stormbrood // Dynamic Soar (omen), Hypnotic Sprite // Mesmeric Glare (omen), Dazzling Theater // Prop Room (omen), Incubation // Incongruity (omen) | 1 of 1 cards |
| `paidTimes` | Squad (702.157) and replicate (702.56): this may be paid any number of times as the spell is cast; the number is the Cast's X. | — | Super Combo | Roadkill Rodney (paidTimes), Endless Foot Assault (paidTimes), Super Combo (paidTimes) | 1 of 1 cards |
| `rebound` | Rebound: cast from your hand, it is exiled and cast again free at your next upkeep. | cast it free again or not, with its mode and target | Fantastic Elasticity; Flame On!; Into the Time Vortex; It's Clobberin' Time!; Quantum Misalignment (+3) | It's Clobberin' Time! (freeCast) | 1 of 8 cards |
| `reduceAttacked` | Avenge, Heroic Return: costs this much less if a player attacked you since your last turn (`now`: a creature is attacking you). | — | Avenge | — | — |
| `resolveTo` | Where the spell goes after it resolves, instead of the graveyard. | — | Chronomantic Escape; Genesis Ultimatum; Healing Technique; Inspiring Refrain; Reconstruct History (+3) | — | 4 of 8 cards |
| `retrace` | Retrace: castable from your graveyard by discarding a land card as well (Throes of Chaos). | cast from the graveyard, then the land card to discard | Call the Skybreaker; Spitting Image; Throes of Chaos | Throes of Chaos (costDiscard), Throes of Chaos (retrace), Spitting Image (retrace) | 1 of 3 cards |
| `sacAny` | An additional cost to cast it: sacrifice any number of creatures. 'x': that number is X (Immoral Bargain); 'copies': the spell is copied for each (Plumb the Forbidden). | up-to choice (cards: sacAny), right after casting | Immoral Bargain | Immoral Bargain (sacAny), Plumb the Forbidden (sacAny) | — |
| `sacToCast` | An additional cost: sacrifice a creature that matches (Ultimate Nullification). | creature to sacrifice on the cast screen | Rite of Oblivion; Ultimate Nullification | Rite of Oblivion (sacToCast), Ultimate Nullification (sacToCast) | — |
| `selfReduce` | This spell costs {n} less for each thing counted. | — | Blasphemous Act; Fast Forward; Furygale Flocking; Own the Day; Thoughtcast (+2) | — | 3 of 7 cards |
| `selfReduceIf` | Costs `n` less while an opponent has `oppGy` or more cards in their graveyard (Into the Story). | — | Game Over | — | — |
| `strive` | Strive: this much more mana for each target beyond the first; X is the number of targets (Twinflame). | how many targets on the cast screen, then each further target | Twinflame | Twinflame (strive) | 1 of 1 cards |
| `target` | A target chosen by the player. | target on the cast screen or as the trigger goes on the stack | Aether Gale; Ancestral Communion; Casualties of War; Cemetery Recruitment; Chandra's Ignition (+44) | Lightning Bolt in an upkeep, Collective Resistance, Collective Effort, Hero's Heirloom Equip, Behemoth Sledge Equip, Hall of Oracles (target), Cleric Class (levelUp) | 32 of 49 cards |
| `uncounterable` | Can't be countered. | — | Supreme Verdict | — | — |
| `xCost` | The spell has {X} in its cost; the caster chooses X when casting. | X on the cast screen | Animist's Awakening; Clan Defiance; Curse of the Swine; Entrancing Melody; Epic Experiment (+15) | Everflowing Chalice (xCost), Batroc the Leaper (xCost), Altered Ego (xCost), Pull from Tomorrow (xCost), Blitzball Stadium (xCost), Zenith Festival (xCost), Exsanguinate (xCost), Shivan Devastator (xCost), Champions from Beyond (xCost), Primal Might (xCost), Magmaquake (xCost), West Coast Expansion (xCost), Royal Talon Fighter Jet (xCost), Grand Crescendo (xCost), Astral Cornucopia (xCost), Walking Ballista (xCost), Martial Coup (xCost), Imperial Hullbreachers (xCost), Nova Flame (xCost), Finale of Devastation (xCost), Epic Experiment (xCost), Exsanguinate (prepare) | 15 of 20 cards |
| `xLife` | As an additional cost, pay X life (Toxic Deluge): X is paid in life, not mana. | X, paid as life, on the cast screen | Toxic Deluge | Toxic Deluge (xLife) | 1 of 1 cards |
| `xTargets` | Up to X targets, each with this effect (Pest Infestation). | each target, right after casting, or no more | Pest Infestation | Pest Infestation (xTargets) | 1 of 1 cards |
| `xTimes` | {X}{X}: X is paid this many times (Walking Ballista). | — | Pest Infestation | — | 1 of 1 cards |

### Effects (138)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `avalanche` | draw a card per creature you control with power 4+, then your creatures get +X/+X (X = cards in hand). Draw a card per creature you control with power 4+, then your creatures get +X/+X, X = cards in hand (Become the Avalanche). | — | Become the Avalanche | — | — |
| `bite` | A creature you choose deals damage equal to its power to the target. | your creature that bites, on the cast screen | It's Clobberin' Time!; Super Combo | Ram Through (bite), Bite Down (bite) | 2 of 2 cards |
| `bounce` | return to hand | target | Aether Gale; Fantastic Elasticity | — | 1 of 2 cards |
| `bounceNoPlus` | return each creature without a +1/+1 counter to its owner's hand. Return each creature without a +1/+1 counter on it to its owner's hand (Wave Goodbye). | — | Wave Goodbye | — | — |
| `brewBack` | if you sacrificed one, you may return another permanent card from your graveyard to your hand. If you sacrificed a permanent this way, you may return another permanent card from your graveyard to your hand (Deadly Brew). | — | Deadly Brew | Deadly Brew (brewBack) | 1 of 1 cards |
| `burnOthers` | 2 damage to each other opponent. Damage to each opponent other than the player this trigger is about. | — | Circle of Power | — | 1 of 1 cards |
| `calamity` | shuffle, then exile cards from the top as often as you choose; with total mana value 13 or less, cast any of them free. Shuffle, then exile the top card as often as you like; with total mana value 13 or less, cast any of them free (Dance with Calamity). | — | Dance with Calamity | Dance with Calamity (calamity), Dance with Calamity (castAmong) | — |
| `cascade` | cascade. Cascade: exile until a nonland card with lower mana value, cast it for free, the rest to the bottom. | — | Into the Time Vortex; Throes of Chaos; Volcanic Torrent | Into the Time Vortex (freeCast), Throes of Chaos (freeCast) | 1 of 3 cards |
| `castTop` | reveal the top X cards of your library; you may cast one spell with mana value X or less from among them for free. The top X cards: you may cast matching spells with mana value X or less from among them free. `one`: only one; `reveal`: they stay in the library until cast. | — | Epic Experiment; Muse Vortex | Epic Experiment (castAmong), Muse Vortex (castAmong), Sunbird's Invocation (invocation) | 2 of 2 cards |
| `chooseNow` | choose a creature type. Choose a creature type or a colour as it resolves (`GameObject.chosen` of the source). | — | Kindred Dominance | Kindred Dominance (chosen), Borg Incursion (chosen) | 1 of 1 cards |
| `conflict` | destroy all creatures, then create a 3/2 Spirit for each nontoken creature you lost. Ceaseless Conflict: destroy all creatures, then a 3/2 Spirit for each nontoken creature you lost. | — | Ceaseless Conflict | — | — |
| `copyIfGy` | you may copy this spell if it was cast from a graveyard. Sevinne's Reclamation: cast from a graveyard, it may be copied with a new target. | target | Sevinne's Reclamation | Sevinne's Reclamation (mayDo), Sevinne's Reclamation (copyIfGy) | 1 of 1 cards |
| `copySpell` | copy that spell (a copy of a permanent spell becomes a token). A token copy of the cast spell (Reflections of Littjara: a copy of a permanent spell becomes a token). | — | Ancestral Communion; Fiery Encore; Mind's Desire; Ominous Harvest; Super Combo | Cosmic Crucible (mayDo), Owlin Spiralmancer (mayDo), Swarm Intelligence (mayDo), Ancestral Communion (copySpell), Ominous Harvest (gravestorm) | 4 of 5 cards |
| `copyToken` | a token copy of it. A token copy of the target permanent, with changes (Will of the Temur). | target | Here Comes a New Hero!; Quantum Misalignment; Replication Technique; Rite of Replication; Spitting Image (+1) | Good King Mog XII (tokenCopy), Dack Fayden, Helping Hand (legend), Replication Technique (copyToken), Rionya, Fire Dancer (copyToken), Venser, Fervent Forger (pickOne), Here Comes a New Hero! (copyToken), Tempestra, Dame of Games (copyToken) | 2 of 6 cards |
| `counters` | you may +1 counter | target | Flame On!; Nova Flame | Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Hall of Oracles (target), Michelangelo, the Heart (counters), Ozolith, the Shattered Spire (counters), Benevolent Hydra (counters), Ruins of Oran-Rief (counters) | 1 of 2 cards |
| `countersPlayer` | a +1/+1 counter on each creature that player controls. A +1/+1 counter on each creature the target player controls. | target | Collective Effort | — | 1 of 1 cards |
| `creativeTechnique` | shuffle, then exile the first nonland card from the top; you may cast it without paying its mana cost. Shuffle, reveal until a nonland card, exile it (the rest go to the bottom); you may cast it free (Creative Technique). | — | Creative Technique | Creative Technique (freeCast) | 1 of 1 cards |
| `cullingRitual` | destroy each nonland permanent with mana value 2 or less, then add {B} or {G} for each. Destroy each nonland permanent with this mana value or less, then add {B} or {G} for each one destroyed. | — | Culling Ritual | Culling Ritual (cullSplit) | 1 of 1 cards |
| `damage` | deal 2 damage | target | Clan Defiance; Rip Apart; Volcanic Salvo | Lightning Bolt in an upkeep, Balefire Liege (damage), Arashi, the Sky Asunder (xCost), Endbringer (damage) | 2 of 3 cards |
| `decimate` | destroy an artifact, a creature, an enchantment and a land. Destroy an artifact, a creature, an enchantment and a land (opponents' first). | one target per kind after casting | Decimate | Decimate (decimate) | 1 of 1 cards |
| `demonstrate` | you may copy this spell; if you do, an opponent you choose copies it too. Demonstrate: copy this spell, then an opponent you choose copies it too. | — | Creative Technique; Excavation Technique; Healing Technique; Replication Technique | Excavation Technique (mayDo), Excavation Technique (demonstrateTo), Creative Technique (mayDo), Replication Technique (demonstrateTo), Healing Technique (mayDo), Healing Technique (demonstrateTo), Silverquill Lecturer (mayDo), Silverquill Lecturer (demonstrateTo), Excavation Technique (demonstrate), Replication Technique (copyToken) | 4 of 4 cards |
| `desire` | shuffle, then exile the top card; you may play it for free this turn. Shuffle, exile the top card and play it free this turn (Mind's Desire). | — | Mind's Desire | — | — |
| `destroy` | destroy | target | Casualties of War; Collective Effort; Excavation Technique; Hull Breach; It's Clobberin' Time! (+5) | White Orchid Phantom (destroy), Kinetic Ooze (destroy), Trygon Predator (destroy), Krosan Grip (splitSecond), Ugin, the Ineffable (destroy), Tectonic Edge (destroy) | 9 of 10 cards |
| `destroyAll` | destroy all creatures with mana value 3 or less. Destroy every matching creature (a filterless wrath is `wrath`). | — | Austere Command; Crux of Fate; Damning Verdict; Hour of Reckoning; Kindred Dominance | — | 5 of 5 cards |
| `destroyAllTypes` | destroy all artifacts. Destroy every permanent of these types. | — | Austere Command; Cleansing Nova; Final Act | — | 2 of 3 cards |
| `destroyArtEnch` | destroy all artifacts and enchantments. Destroy all artifacts and enchantments. | — | Dismantling Wave | — | 1 of 1 cards |
| `destroyOppArtifacts` | destroy each artifact you don't control. Destroy each artifact you don't control. | — | Vandalblast | — | 1 of 1 cards |
| `destroyOppNonland` | destroy all nonland permanents your opponents control. Destroy all nonland permanents your opponents control (Ruinous Ultimatum). | — | Ruinous Ultimatum | — | — |
| `destroyPermanents` | destroy all matching permanents. Destroy all permanents matching the filter. | — | Pest Control | — | 1 of 1 cards |
| `destroyPicks` | destroy each target. Destroy every target picked, at the same time (Immoral Bargain). | — | Immoral Bargain | Immoral Bargain (destroyPicks) | — |
| `discard` | discard 2 | — | Faithless Looting | Faithful Mending (discard), Pull from Tomorrow (discard), Currency Converter (discard), Liliana's Reaver (discard), Mask of Memory (discard) | 1 of 1 cards |
| `discover` | Discover N: exile cards until a nonland card of mana value N or less; cast it free or put it into your hand. | — | Hit the Mother Lode | Data, Exploring Humanity (freeCast), Breaching Dragonstorm (freeCast) | — |
| `divideDamage` | deal damage equal to your greatest power, divided as you choose. Deal damage equal to your greatest power as the spell was cast, divided as the caster chooses among creatures. | — | Monstrous Onslaught | Monstrous Onslaught | — |
| `drain` | each opponent loses 1 life and you gain 1 life. Each opponent loses n life and you gain n life once; `lost`: you gain life equal to the life lost this way. | — | Exsanguinate | — | 1 of 1 cards |
| `draw` | Draw cards. | target | Ambition's Cost; Camaraderie; Circle of Power; Cut a Deal; Deep Analysis (+24) | Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Staff of the Storyteller (removeCharge), Jace, Multiverse Architect (draw), Garruk, Primal Hunter (draw), Endbringer (draw), Ominous Harvest (draw) | 26 of 29 cards |
| `drawGreatestMv` | draw cards equal to the greatest mana value among permanents you control. The target player (or you) draws cards equal to the greatest mana value among permanents you control. | target | Will of the Temur | — | — |
| `drawOnDamage` | this turn, combat damage it deals to a player draws that many cards. This turn, when the target deals combat damage to a player, its controller draws that many cards. | target | Hunter's Prowess | — | — |
| `drawTargetHand` | draw cards equal to that player's hand size. Draw cards equal to the number of cards in the target player's hand (Recurring Insight). | target | Recurring Insight | — | — |
| `eachSac` | each target player sacrifices a creature. These players each sacrifice a permanent of their choice, all at the same time (101.4): every player, your opponents or the picked targets. | — | Deadly Brew | Deadly Brew (eachSac), Priest of Forgotten Gods (eachSac), Priest of Forgotten Gods (losePicks) | 1 of 1 cards |
| `echoOfEons` | each player shuffles hand and graveyard into their library, then draws seven. Each player shuffles their hand and graveyard into their library, then draws seven. | — | Echo of Eons | — | — |
| `encoreDiscard` | discard a card, then draw a card; a nonland card discarded deals damage equal to its mana value to target creature or planeswalker. Discard a card, then draw a card; a nonland card discarded deals its mana value in damage (Fiery Encore). | — | Fiery Encore | Fiery Encore (encoreDiscard) | 1 of 1 cards |
| `exile` | exile | target | Exorcise; Incubation // Incongruity; Rite of Oblivion | Jace, Multiverse Architect (exile), Incubation // Incongruity (omen), Wastescape Battlemage (exile), Haywire Mite (exile) | 2 of 3 cards |
| `exileAllGraveyards` | exile all graveyards. Exile every graveyard. | — | Farewell; Final Act | — | — |
| `exileAllTypes` | exile all artifacts. Exile every permanent of these types (Farewell). | — | Farewell; Final Judgment | — | 1 of 2 cards |
| `exileSameName` | exile it and its same-name tokens. Exile the target and all tokens its controller controls with the same name. | target | Legions to Ashes | — | 1 of 1 cards |
| `expressive` | top three: one to your hand, one exiled and playable this turn, one to the bottom. Top three: the best to your hand, one exiled and playable this turn, one on the bottom (Expressive Iteration). | — | Expressive Iteration | Expressive Iteration (expressiveHand), Expressive Iteration (expressiveExile) | 1 of 1 cards |
| `extractPower` | exile the top card of each library; you may play them free while they stay exiled. Look at and exile the top card of each player's library; you may play them free for as long as they stay exiled. | play the cards or not, at any time | Extract Power | Extract Power (extractPower) | — |
| `fightUpTo` | then it fights up to one creature you don't control. The target fights up to one creature you don't control, chosen (Primal Might). | target | Primal Might | Primal Might (fight) | — |
| `finale` | search your library and graveyard for a creature card with mana value X or less and put it onto the battlefield. Put a creature card with mana value X or less from your library or graveyard onto the battlefield (Finale of Devastation). | — | Finale of Devastation | Finale of Devastation (finale), Finale of Devastation (finaleZone) | 1 of 1 cards |
| `finalePump` | if X is 10 or more, creatures you control get +X/+X and gain haste until end of turn. With X at least `min`, your creatures get +X/+X and haste (Finale of Devastation). | — | Finale of Devastation | — | 1 of 1 cards |
| `flocking` | for each opponent, two hasty 3/3 flying Elementals that attack that opponent this turn if able. For each opponent, two 3/3 flying hasty Elementals that attack that opponent this turn if able (Furygale Flocking). | — | Furygale Flocking | — | — |
| `fracture` | exile it; each other player creates a token copy of it. Exile the target nonland permanent; each other player creates a token copy of it. | target | Fractured Identity | — | 1 of 1 cards |
| `freeCast` | put a permanent with mana value 5 or less from hand onto the battlefield. Put the best permanent card with mana value up to n from your hand onto the battlefield. | — | Rishkar's Expertise | Rishkar's Expertise (freePick), Rishkar's Expertise (freeCast) | 1 of 1 cards |
| `gain` | gain X life | target | Camaraderie; Pest Infestation; Shamanic Revelation; Witherbloom Command | — | 3 of 4 cards |
| `gainStat` | gain life equal to that card's mana value. Gain life equal to the target's mana value or toughness. | target | Healing Technique | — | 1 of 1 cards |
| `genesis` | top five: permanents onto the battlefield, the rest into your hand. Top five: permanents onto the battlefield, the rest into your hand (Genesis Ultimatum). | — | Genesis Ultimatum | Genesis Ultimatum (genesis) | — |
| `giftPerfection` | each opponent reveals until a creature card; assimilate one of them. Gift of Perfection: each opponent reveals until a creature card; you assimilate one of them (the engine's pick); the rest go to the bottom. | — | Gift of Perfection | Gift of Perfection (gift) | — |
| `goadAll` | goad all creatures you don't control. Goad every creature you don't control. | — | Disrupt Decorum; Fast Forward | — | — |
| `ignite` | the creature deals damage equal to its power to each other creature and each opponent. The target creature you control deals damage equal to its power to each other creature and each opponent. | target | Chandra's Ignition | — | — |
| `impulse` | exile the top 1 card; you may play them this turn. Exile the top n cards face up; you may play them until the end of this turn ('turn'), your next turn ('next'). `burn`: at the end step, n damage per card still exiled. | play the cards or not | Apex of Power; Zenith Festival | Worf, Defiant Commander (impulse), Atsushi, the Blazing Sky (impulse) | 1 of 2 cards |
| `joinCollective` | destroy all creatures; a 1/1 Borg for each nonartifact creature destroyed. Destroy all creatures; a 1/1 Borg artifact token for each nonartifact creature destroyed. | — | Join the Collective | — | — |
| `landThisTurn` | you may play an additional land this turn. You may play this many more lands this turn (Explore). | — | Explore | — | 1 of 1 cards |
| `lifeFromLibrary` | your life total becomes the number of cards in your library. Your life total becomes the number of cards in your library (Invincible Hymn). | — | Invincible Hymn | — | — |
| `lookTakeAny` | look at the top 5; take a matching card. Look at the top cards and take one that matches; `anyOrder` as for lookTake. | — | Ancient Stirrings; Incubation // Incongruity | Quandrix Apprentice (take), Quandrix Apprentice (bottomOrder), Incubation // Incongruity (take), Ancient Stirrings (take) | 2 of 2 cards |
| `lose` | lose 3 life | target | Ambition's Cost; Circle of Power; Night's Whisper; Ominous Harvest; Painful Truths (+2) | — | 5 of 7 cards |
| `loseCounters` | each opponent loses all counters. Each opponent loses all their counters (Final Act). | — | Final Act | Final Act (modes) | — |
| `martialCoup` | create X 1/1 Soldiers; if X is 5 or more, destroy all other creatures. Martial Coup: X 1/1 Soldiers; with X 5 or more, destroy all other creatures first. | — | Martial Coup | — | 1 of 1 cards |
| `massPolymorph` | exile your creatures; put as many creature cards from your library onto the battlefield. Exile your creatures; put as many creature cards from your library onto the battlefield, now or at the next end step (`later`). | — | Mass Polymorph | — | — |
| `meteorDestroy` | for each opponent, destroy an artifact or land. For each opponent, destroy their best artifact or land. | — | Ultimate Magic: Meteor | Ultimate Magic: Meteor (meteor) | — |
| `mill` | mill 3 | target | Witherbloom Command | — | — |
| `modeTarget` | One of several chosen modes starts: the next `n` effects use its own target (-1: the Cast's, else `picks[pick]`); skipped if that target is no longer legal. | target | Aether Gale; Here Comes a New Hero!; Hull Breach; Volcanic Salvo | Aether Gale (extraTargets), Magma Opus (extraTargets), Prismari Command (extraTargets), Volcanic Salvo (extraTargets), Everything Pizza (modeTarget) | 2 of 4 cards |
| `noAttackYou` | creatures can't attack you until your next turn. Until your next turn, creatures can't attack you. | — | Chronomantic Escape | — | — |
| `novaFlame` | it deals damage equal to its power to each other creature. The target deals damage equal to its power to each other creature (Nova Flame). | target | Nova Flame | — | 1 of 1 cards |
| `nullify` | exile all creatures and graveyards. Exile all creatures and graveyards (Ultimate Nullification). | — | Ultimate Nullification | — | — |
| `obliterate` | each player chooses a color, then exile each permanent that isn't colorless or only its controller's color. Selective Obliteration: each player chooses a colour (`chosen`: seat and colour so far), then what isn't colourless or only that colour is exiled. | — | Selective Obliteration | Selective Obliteration (obliterate) | 1 of 1 cards |
| `oppDraw` | each opponent draws 1. Each other player draws n cards. | — | Cut a Deal | — | 1 of 1 cards |
| `oversimplify` | exile all creatures; each player gets a Fractal with counters equal to the total power they lost. Exile every creature; each player makes a Fractal with the total power they lost in counters (Oversimplify). | — | Oversimplify | — | — |
| `palisade` | choose a creature type; return all other creatures to their hands. Choose a creature type (the engine picks yours most common); return all other creatures to their owners' hands. | creature type on the cast screen | Raise the Palisade | Raise the Palisade (palisade) | — |
| `perOppDestroy` | for each opponent, destroy up to one target artifact or enchantment. For each opponent, up to one target permanent of theirs that matches is destroyed (Dismantling Wave). | one optional target per opponent | Dismantling Wave | Dismantling Wave (destroy) | 1 of 1 cards |
| `pilePick` | an opponent chooses the pile that goes to your graveyard; you may cast a spell from the other free, and the rest go to your hand. That opponent chooses the pile that goes to your graveyard; you may cast a spell from the other free, and the rest go to your hand. | — | Abstract Performance | Abstract Performance (whichOpp), Abstract Performance (copy) (pilePick) | 1 of 1 cards |
| `piles` | exile the top four cards face down and the next four face up. Two piles of four from the top of your library, one face down and one face up; you choose which opponent chooses (Abstract Performance). | — | Abstract Performance | Abstract Performance (copy) (pilePick), Abstract Performance (pileCast) | 1 of 1 cards |
| `pilgrimage` | sacrifice a creature; if you do, draw, then put a creature card and/or a land card from your hand onto the battlefield. Sacrifice a creature (chosen); if you do, draw, then put a creature card and/or a land card from your hand onto the battlefield. | — | Yuna's Decision | Yuna's Decision (sacrifice), Yuna's Decision (toBattlefield) | 1 of 1 cards |
| `ponder` | look at the top three and reorder them, or shuffle. Ponder: look at the top three, keep them in the best order or shuffle (the engine decides). | — | Ponder | Ponder's order | 1 of 1 cards |
| `poolOne` | add 10 mana of any one color if this was cast from your hand. Add this much mana of any one color; the player names it (Apex of Power). | — | Apex of Power | Apex of Power (poolColor) | — |
| `predation` | for each opposing creature, make a 4/4 Beast that fights it. For each creature your opponents control, make a 4/4 Beast that fights it. | — | Ezuri's Predation | — | — |
| `proliferateX` | proliferate X times. Proliferate X times (Expansion Algorithm). | — | Expansion Algorithm | Expansion Algorithm (proliferate) | 1 of 1 cards |
| `pump` | +1/+0 until end of turn | target | Flame On!; Hunter's Prowess; Primal Might; Witherbloom Command | Eldrazi Confluence, Turtle Lair (pump), Deekah, Fractal Theorist (pump), Plaxcaster Frogling (pump), Dina, Soul Steeper (pump) | — |
| `pumpAll` | your creatures gain haste until end of turn | — | Battle of Wolf 359; Camaraderie; Circle of Power; Mutilate; Overwhelming Stampede | Vic Fontaine, One Night Only (pumpPick), K't'inga-Class Battle Cruiser (pumpPick), Return of the Wildspeaker (modes) | 5 of 5 cards |
| `putHandUpTo` | you may put a matching card from your hand onto the battlefield. You may put a matching card from your hand onto the battlefield. | — | Lessons from Life | Curzon Dax, Bound by Blood (toBattlefield), Growth Spiral (toBattlefield), Jefferies Tube (toBattlefield), Lt. Arex, Ever-Adapting (toBattlefield), U.S.S. Farragut, Bold Explorer (toBattlefield), Lessons from Life (toBattlefield), Eureka Moment (toBattlefield), Zimone, Quandrix Prodigy (toBattlefield) | 1 of 1 cards |
| `ramp` | fetch 1 land. Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. | — | Cultivate; Farseek; Kodama's Reach; Migration Path; Nature's Lore (+4) | Ash Barrens landcycling, Assassin's Trophy (ramp), Quandrix Cultivator (ramp), Wight of the Reliquary (ramp), Springbloom Druid (ramp) | 7 of 9 cards |
| `reanimate` | reanimate | target | Defy Death; Reanimate; Sevinne's Reclamation; Unfinished Business | Angel of Indemnity (reanimate), Karmic Guide (reanimate), Primary Research (reanimate), Teshar, Ancestor's Apostle (reanimate) | 2 of 4 cards |
| `reanimateAll` | return all other matching creature cards from your graveyard to the battlefield. Return all other matching creature cards from your graveyard to the battlefield. | — | The Promise of Kahless | — | 1 of 1 cards |
| `reattachGear` | return up to 2 Aura and/or Equipment cards attached to it. Return up to n Aura and/or Equipment cards from your graveyard attached to the target creature. | target | Unfinished Business | Unfinished Business (reattach) | — |
| `reckoning` | each creature deals damage to itself equal to its power. Wave of Reckoning: each creature deals damage to itself equal to its power. | — | Wave of Reckoning | — | 1 of 1 cards |
| `refrain` | add {R} for each card in that player's hand; you keep this mana until end of turn. Add {R} for each card in the target player's hand; it stays until end of turn (Rousing Refrain). | target | Rousing Refrain | — | 1 of 1 cards |
| `regrow` | return that card to hand | target | Cemetery Recruitment; Fantastic Elasticity; Healing Technique; Stitch Together | Artisan of Kozilek (regrow), Spawnbed Protector (regrow), Witch of the Moors (regrow) | 1 of 4 cards |
| `regrowBlast` | return it to your hand; damage equal to its mana value to each creature your opponents control. The target card goes to your hand; damage equal to its mana value to each creature your opponents control (Volcanic Vision). | target | Volcanic Vision | Volcanic Vision (regrowBlast) | — |
| `regrowFiltered` | return a matching card from your graveyard to your hand. Return the best matching card from your graveyard to your hand. | target | Witherbloom Command | Avengers Quinjet (heroToField) | — |
| `regrowPerm` | return a permanent card to hand (to the battlefield for a Plains). Return the target nonland permanent card to hand, or to the battlefield when the land that triggered this is a Plains. | target | Ancestral Communion; Yuna's Decision | N'Yami-Class Mother Ship (toField), Emeria Shepherd (toField), Ancestral Communion (copySpell) | 2 of 2 cards |
| `regrowPermUpTo` | return up to 1 permanent cards from your graveyard to your hand. Return up to n permanent cards from your graveyard to your hand (chosen). | target | Yuna's Decision | Yuna's Decision (sacrifice), Yuna's Decision (toBattlefield) | 1 of 1 cards |
| `regrowUpTo` | you may return a matching card from your graveyard to your hand. You may return up to one matching card from your graveyard to your hand. | — | Reconstruct History | Sword of Light and Shadow (toHand), Reconstruct History (toHand) | 1 of 1 cards |
| `rejoin` | mill 3; each opponent picks a creature card in your graveyard to return under your control. Mill three, then each opponent chooses a creature card in your graveyard; return those under your control. | — | Rejoin the Fight | Rejoin the Fight (rejoin) | 1 of 1 cards |
| `resuspend` | exile it with 3 time counters (suspended). The spell is exiled with this many time counters (suspended again: Chronomantic Escape). | target | Chronomantic Escape; Inspiring Refrain; Rousing Refrain | Inspiring Refrain (suspend) | 2 of 3 cards |
| `returnAll` | return every artifact card from your graveyard to the battlefield with haste. Every card in your graveyard that matches returns to the battlefield. | — | Wake the Past | — | — |
| `revealLands` | reveal the top X cards; the lands go onto the battlefield tapped. Lands from the top X cards (or, `until`, from the top until X of them) onto the battlefield tapped; the rest to the bottom at random. `mastery`: untapped with two instants and sorceries in your graveyard. | — | Animist's Awakening; Open the Way | — | — |
| `riseAll` | put all creature cards from all graveyards onto the battlefield under your control. Put all creature cards from all graveyards onto the battlefield under your control. | — | Rise of the Dark Realms | — | — |
| `ritual` | add mana. Untap up to n of your lands (mana that is added and spent at once). | — | Mana Geyser | — | 1 of 1 cards |
| `sacColored` | each player sacrifices all coloured permanents. Each player sacrifices every coloured permanent they control. | — | All Is Dust | — | 1 of 1 cards |
| `sacrifice` | each opponent sacrifices a creature. Target opponent, or each opponent, sacrifices their weakest creature. | — | Necrotic Hex; Syphon Flesh | greatest-power sacrifice, Merchant of Venom (sacrifice) | — |
| `sacThen` | you may sacrifice another creature; if you do:. You may sacrifice another creature (matching the filter); the rest of the ability happens only if you do. | — | The Promise of Kahless | Kor, Cause of Vengeance (sacThen), The Promise of Kahless (sacThen) | 1 of 1 cards |
| `scry` | scry 1. Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. | — | Serum Visions; Ugin's Insight | Mazemind Tome (scry), Hermes, Overseer of Elpis (scry), Cait Sith, Fortune Teller (scry), Plan for All Outcomes (scry), Woe Strider (scry) | 2 of 2 cards |
| `seizeDay` | untap it; an additional combat follows this main phase. Untap the target creature; an additional combat follows this main phase (Seize the Day). | target | Own the Day; Seize the Day | — | 1 of 2 cards |
| `shrinkAll` | all creatures get -X/-X until end of turn. All creatures get -X/-X until end of turn (X from the spell). | — | Toxic Deluge | — | 1 of 1 cards |
| `stampede` | each player votes wild or free: creatures from your library for wild votes, permanents from your hand for free votes. Council's dilemma, wild or free (Selvala's Stampede). | — | Selvala's Stampede | Selvala's Stampede (vote) | 1 of 1 cards |
| `steal` | gain control of it. Gain control of the target, for good (Keiga). | target | Entrancing Melody | Entrancing Melody (steal) | 1 of 1 cards |
| `sunfall` | exile all creatures and incubate X, the number exiled. Create an Incubator token with this many +1/+1 counters; `exiled`: exile all creatures first and use their number (Sunfall). | — | Sunfall | — | 1 of 1 cards |
| `surge` | exile it; your creatures get +X/+0, where X is its mana value, and each one's combat damage to a player this turn lets you cast a copy of it free. Surge to Victory: exile the target card, creatures you control get +X/+0, and their combat damage this turn casts copies. | target | Surge to Victory | — | 1 of 1 cards |
| `sweep` | 13 damage to each creature. Damage to every matching creature (and optionally each opponent). | — | Blasphemous Act; Chain Reaction; Storm's Wrath; Sweltering Suns; Ultimate Magic: Meteor | Arashi, the Sky Asunder (fromHand) | 3 of 5 cards |
| `swine` | exile X target creatures; the controller of each gets a 2/2 Boar. Exile each picked creature; its controller creates a 2/2 green Boar for each (Curse of the Swine). | — | Curse of the Swine | Curse of the Swine (swine) | 1 of 1 cards |
| `syphon` | each other player discards a card; you draw a card for each card discarded this way. Each other player discards a card; you draw a card for each card discarded this way (Syphon Mind). | — | Syphon Mind | Syphon Mind (syphon) | 1 of 1 cards |
| `taunt` | goad all opponents' creatures; they can't block until your next turn. Goad all creatures your opponents control; they can't block until your next turn (Taunt from the Rampart). | — | Taunt from the Rampart | — | — |
| `tempest` | each player votes: past mills a card for damage to each opponent, present exiles a card you may play. Fateful Tempest: the past or present vote. | — | Fateful Tempest | Fateful Tempest (voteTime) | 1 of 1 cards |
| `toHandSelf` | return this card to your hand. Return this card from your graveyard to your hand. | — | Endless Ranks of HYDRA | Squee, Goblin Nabob (mayDo) | 1 of 1 cards |
| `token` | make 1 1/1 Shapeshifter | — | Army of the Damned; Call the Skybreaker; Circle of Power; Elemental Masterpiece; Endless Ranks of HYDRA (+6) | Vile Redeemer (payTrigger), Pawn of Ulamog (mayDo), Kher Keep (token), Kazandu Tuskcaller (levelUp), Spawning Bed (token), Ulamog's Dreadsire (token) | 7 of 11 cards |
| `tokenForTarget` | its controller creates a 3/3 Ape. The target's controller creates a token (Pongify's Ape, Bovine Intervention's Ox). | target | Incubation // Incongruity | — | 1 of 1 cards |
| `torrent` | damage to each creature and planeswalker your opponents control, equal to the number of spells you've cast this turn. Damage to each creature and planeswalker your opponents control: the number of spells you cast this turn (Volcanic Torrent). | — | Volcanic Torrent | — | 1 of 1 cards |
| `tragic` | each player keeps one artifact, creature, enchantment and planeswalker; sacrifice the rest. Tragic Arrogance: you choose an artifact, creature, enchantment and planeswalker of each player; the other nonland permanents are sacrificed. | — | Tragic Arrogance | Tragic Arrogance (tragic) | — |
| `treasure` | make 1 Treasure | target | Brass's Bounty; Elemental Masterpiece; Excavation Technique; Seize the Spoils | — | 2 of 4 cards |
| `twilight` | gain X life and create X Phyrexian Mites; if X is 5 or more, destroy all other creatures. White Sun's Twilight. | — | White Sun's Twilight | White Sun's Twilight (twilight) | 1 of 1 cards |
| `twinflame` | a hasty token copy of each target; exile them at the next end step. A hasty token copy of each target, exiled at the next end step (Twinflame). | target | Twinflame | — | 1 of 1 cards |
| `untapAttackedTurn` | untap all creatures that attacked this turn. Untap all creatures that attacked this turn. | — | Own the Day | — | — |
| `vow` | each player keeps one creature (with a vow counter) and sacrifices the rest. Each player keeps one creature (with a vow counter) and sacrifices the rest. | — | Promise of Loyalty | Promise of Loyalty (keep) | — |
| `wakandaForever` | reveal the top 6: a permanent onto the battlefield with an indestructible counter, a permanent to your hand, the rest to the graveyard. Reveal the top N; a permanent onto the battlefield with an indestructible counter, one into your hand, the rest into the graveyard. | — | Wakanda Forever! | Wakanda Forever! (wakandaField), Wakanda Forever! (wakandaHand) | — |
| `westCoast` | draw X; with X of 5 or more, cast a Hero spell from your hand for free. Draw X; with X of 5 or more you may cast a Hero spell from your hand for free (West Coast Expansion). | — | West Coast Expansion | West Coast Expansion (freeCast), West Coast Expansion (westCoast) | — |
| `wheelMay` | each player may discard their hand and draw 7. Each player may discard their hand and draw `n`; `damage` to each opponent who did. | — | Snort | Ruin Grinder | 1 of 1 cards |
| `worldAtWar` | an extra combat after the second main phase, untapping the attackers. An extra combat after the second main phase; creatures that attacked this turn untap as it begins. | — | World at War | — | — |
| `wrath` | destroy all creatures | — | Cleansing Nova; Day of Judgment; Final Act; Game Over; Rout (+3) | — | 2 of 8 cards |
| `wrathGain` | destroy all creatures; gain 1 life for each one destroyed. Destroy all creatures; you gain 1 life for each one destroyed (Avenge). | — | Avenge | — | — |

### Triggers (6)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `cast` (trigger) | When a matching spell is cast. | — | Ancestral Communion; Circle of Power; Creative Technique; Excavation Technique; Fiery Encore (+8) | — | 10 of 13 cards |
| `creatureAttacks` (trigger) | A creature you control (matching the filter) attacks. | — | Endless Ranks of HYDRA | — | 1 of 1 cards |
| `creatureEtb` (trigger) | When a matching creature you control enters. | — | Endless Ranks of HYDRA | — | 1 of 1 cards |
| `dies` (trigger) | When it dies. | — | Pest Infestation | Atsushi's mode | 1 of 1 cards |
| `may` (trigger) | "You may" on an effect: the player is asked as it resolves. | asked: yes or no | Creative Technique; Excavation Technique; Healing Technique; Replication Technique; Sevinne's Reclamation | The Fantasticar (mayDo), Hero's Blade (mayDo), Sarkhan, Dragon Ascendant (mayDo), Baron Strucker, HYDRA Overlord (mayDo), Taurean Mauler (mayDo), Forgotten Ancient (mayDo), Captain Marvel, Apex Avenger (mayDo), Tataru Taru (mayDo), Tidus, Yuna's Guardian (mayDo), Puresteel Paladin (mayDo), Currency Converter (mayDo), Moonstone, Harsh Mistress (mayDo), Superior Foes of Spider-Man (mayDo), God-Eternal Bontu (mayDo), Alisaie Leveilleur (mayDo), Alphinaud Leveilleur (mayDo), U.S.S. Enterprise-C, Time-Tossed (mayDo), Jocasta, Automaton Avenger (mayDo), Titan of Littjara (mayDo), Chameleon, Master of Disguise (mayDo), Explorer's Scope (mayDo), Herald's Horn (mayDo), Silver Surfer, Galactus's Herald (mayDo), Cosmic Crucible (mayDo), Archnemesis (mayDo), Reconnaissance Mission (mayDo), Temur Ascendancy (mayDo), Excavation Technique (mayDo), Creative Technique (mayDo), Replication Technique (demonstrateTo), Niv-Mizzet, Ghost Counsel (mayDo), Ancient Cornucopia (mayDo), Nykthos Paragon (mayDo), Suture Priest (mayDo), Swarm Intelligence (mayDo), Living Lore (mayDo), Plaxcaster Frogling (mayDo), Llanowar Reborn (mayDo), Terastodon (mayDo), Champion of Wits (mayDo), Kozilek's Return (mayDo) | 5 of 5 cards |
| `pay` (trigger) | "You may pay". Asked when you can pay. | up-to choice (may: payTrigger) | Endless Ranks of HYDRA | Banon, the Returners' Leader (payTrigger), Terra, Herald of Hope (payTrigger), Spit Flame (payTrigger), Speed, Young Avenger (payTrigger), Key to the City (payTrigger), Digsite Engineer (payTrigger), Battlemage's Bracers (payTrigger), Conspiracy Theorist (payTrigger), Vanguard of the Restless (payTrigger), Bramble Sovereign (payTrigger) | 1 of 1 cards |

### Activated ability costs and options (3)

| Mechanic | What it does | Your choice | Cards | Phone test | Soaks |
|---|---|---|---|---|---|
| `suspend` (ability) | Suspend from hand: exile the card with this many time counters (sorcery speed). | suspend or cast | Chronomantic Escape; Inspiring Refrain; Rousing Refrain | Chronomantic Escape, Last time counter removed (freeCast), Inspiring Refrain (suspend) | 2 of 3 cards |
| `cycling` | Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). | cycle or cast | Dismantling Wave; Migration Path; Pest Control; Sweltering Suns | Ash Barrens landcycling, Shark Typhoon (xCost) | 4 of 4 cards |
| `fromHand` | Activated from your hand by discarding the card (cycling). | — | Chronomantic Escape; Dismantling Wave; Elemental Masterpiece; Inspiring Refrain; Migration Path (+3) | Magma Opus (fromHand), Rousing Refrain (suspend), Arashi, the Sky Asunder (fromHand) | 7 of 8 cards |

## 4. Every sorcery (186)

| Card | Mechanics | Picked for you | Phone test | Soaks |
|---|---|---|---|---|
| Abstract Performance | `pilePick`, `piles` | — | Abstract Performance (whichOpp), Abstract Performance (pileCast) | Yes |
| Aether Gale | `bounce`, `extraTargets`, `modeTarget`, `target` | — | Aether Gale (extraTargets) | Yes |
| All Is Dust | `sacColored` | — | — | Yes |
| Ambition's Cost | `draw`, `lose` | — | — | — |
| Ancestral Communion | `copySpell`, `regrowPerm`, `cast` (trigger), `target` | — | Ancestral Communion (copySpell) | Yes |
| Ancient Stirrings | `lookTakeAny` | — | Ancient Stirrings (take) | Yes |
| Animist's Awakening | `revealLands`, `xCost` | — | — | — |
| Apex of Power | `impulse`, `poolOne` | — | Apex of Power (poolColor) | — |
| Army of the Damned | `flashback`, `token` | — | — | — |
| Austere Command | `destroyAll`, `destroyAllTypes`, `extraTargets`, `modes` | — | — | Yes |
| Avenge | `reduceAttacked`, `wrathGain` | — | — | — |
| Battle of Wolf 359 | `pumpAll` | — | — | Yes |
| Become the Avalanche | `avalanche` | — | — | — |
| Blasphemous Act | `selfReduce`, `sweep` | — | — | Yes |
| Brass's Bounty | `treasure` | — | — | — |
| Call the Skybreaker | `retrace`, `token` | — | — | Yes |
| Camaraderie | `draw`, `gain`, `pumpAll` | — | — | Yes |
| Casualties of War | `destroy`, `extraTargets`, `modes`, `target` | — | Casualties of War (modes) | Yes |
| Ceaseless Conflict | `conflict` | — | — | — |
| Cemetery Recruitment | `regrow`, `target` | — | — | — |
| Chain Reaction | `sweep` | — | — | Yes |
| Chandra's Ignition | `ignite`, `target` | — | — | — |
| Chronomantic Escape | `suspend` (ability), `fromHand`, `noAttackYou`, `resolveTo`, `resuspend` | — | Chronomantic Escape | — |
| Circle of Power | `burnOthers`, `draw`, `lose`, `pumpAll`, `cast` (trigger), `token` | — | — | Yes |
| Clan Defiance | `damage`, `extraTargets`, `modes`, `target`, `xCost` | — | — | Yes |
| Cleansing Nova | `destroyAllTypes`, `modes`, `wrath` | — | — | Yes |
| Collective Effort | `countersPlayer`, `destroy`, `escalate`, `extraTargets`, `modes`, `target` | — | Collective Effort | Yes |
| Creative Technique | `creativeTechnique`, `demonstrate`, `cast` (trigger), `may` (trigger) | — | Creative Technique (mayDo), Creative Technique (freeCast) | Yes |
| Crux of Fate | `destroyAll`, `modes` | — | — | Yes |
| Culling Ritual | `cullingRitual` | — | Culling Ritual (cullSplit) | Yes |
| Cultivate | `ramp` | — | — | Yes |
| Curse of the Swine | `swine`, `xCost` | — | Curse of the Swine (swine), Curse of the Swine (x) | Yes |
| Cut a Deal | `draw`, `oppDraw` | — | — | Yes |
| Damning Verdict | `destroyAll` | — | — | Yes |
| Dance with Calamity | `calamity` | — | Dance with Calamity (calamity), Dance with Calamity (castAmong) | — |
| Day of Judgment | `wrath` | — | — | — |
| Deadly Brew | `brewBack`, `eachSac` | — | Deadly Brew (eachSac), Deadly Brew (brewBack) | Yes |
| Decimate | `decimate` | — | Decimate (decimate) | Yes |
| Deep Analysis | `draw`, `flashback`, `flashbackLife`, `target` | — | — | Yes |
| Defy Death | `reanimate`, `target` | — | — | Yes |
| Dismantling Wave | `cycling`, `destroyArtEnch`, `draw`, `fromHand`, `perOppDestroy` | — | Dismantling Wave (destroy) | Yes |
| Disrupt Decorum | `goadAll` | — | — | — |
| Echo of Eons | `echoOfEons`, `flashback` | — | — | — |
| Elemental Masterpiece | `fromHand`, `token`, `treasure` | — | — | Yes |
| Endless Ranks of HYDRA | `creatureAttacks` (trigger), `creatureEtb` (trigger), `pay` (trigger), `toHandSelf`, `token` | — | — | Yes |
| Entrancing Melody | `steal`, `target`, `xCost` | — | Entrancing Melody (steal) | Yes |
| Epic Experiment | `castTop`, `xCost` | — | Epic Experiment (castAmong), Epic Experiment (xCost) | Yes |
| Excavation Technique | `demonstrate`, `destroy`, `cast` (trigger), `may` (trigger), `target`, `treasure` | — | Excavation Technique (mayDo), Excavation Technique (demonstrateTo), Excavation Technique (demonstrate) | Yes |
| Exorcise | `exile`, `target` | — | — | Yes |
| Expansion Algorithm | `proliferateX`, `xCost` | — | Expansion Algorithm (proliferate) | Yes |
| Explore | `draw`, `landThisTurn` | — | — | Yes |
| Expressive Iteration | `expressive` | — | Expressive Iteration (expressiveHand), Expressive Iteration (expressiveExile) | Yes |
| Exsanguinate | `drain`, `xCost` | — | Exsanguinate (xCost), Exsanguinate (prepare) | Yes |
| Extract Power | `extractPower` | — | Extract Power (extractPower) | — |
| Ezuri's Predation | `predation` | — | — | — |
| Faithless Looting | `discard`, `draw`, `flashback` | — | — | Yes |
| Fantastic Elasticity | `bounce`, `modes`, `rebound`, `regrow`, `target` | — | — | — |
| Farewell | `exileAllGraveyards`, `exileAllTypes`, `extraTargets`, `modes` | — | — | — |
| Farseek | `ramp` | — | — | Yes |
| Fast Forward | `goadAll`, `selfReduce` | — | — | — |
| Fateful Tempest | `tempest` | — | Fateful Tempest (voteTime) | Yes |
| Fiery Encore | `copySpell`, `encoreDiscard`, `cast` (trigger) | — | Fiery Encore (encoreDiscard) | Yes |
| Final Act | `destroyAllTypes`, `exileAllGraveyards`, `extraTargets`, `loseCounters`, `modes`, `wrath` | — | Final Act (modes) | — |
| Final Judgment | `exileAllTypes` | — | — | Yes |
| Finale of Devastation | `finale`, `finalePump`, `xCost` | — | Finale of Devastation (finale), Finale of Devastation (finaleZone), Finale of Devastation (xCost) | Yes |
| Flame On! | `counters`, `pump`, `rebound`, `target` | — | — | — |
| Fractured Identity | `fracture`, `target` | — | — | Yes |
| Furygale Flocking | `flocking`, `selfReduce` | — | — | — |
| Game Over | `selfReduceIf`, `wrath` | — | — | — |
| Genesis Ultimatum | `genesis`, `resolveTo` | — | Genesis Ultimatum (genesis) | — |
| Gift of Perfection | `giftPerfection` | — | Gift of Perfection (gift) | — |
| Golden Ratio | `draw` | — | — | Yes |
| Harmonize | `draw` | — | — | Yes |
| Healing Technique | `demonstrate`, `gainStat`, `regrow`, `resolveTo`, `cast` (trigger), `may` (trigger), `target` | — | Healing Technique (mayDo), Healing Technique (demonstrateTo) | Yes |
| Here Comes a New Hero! | `copyToken`, `draw`, `extraTargets`, `modeTarget`, `target`, `xCost` | — | Here Comes a New Hero! (copyToken) | — |
| Hit the Mother Lode | `discover` | — | — | — |
| Hour of Reckoning | `convoke`, `destroyAll` | — | Hour of Reckoning (convoke) | Yes |
| Hull Breach | `destroy`, `extraTargets`, `modes`, `modeTarget`, `target` | — | — | Yes |
| Hunter's Prowess | `drawOnDamage`, `pump`, `target` | — | — | — |
| Immoral Bargain | `destroyPicks`, `sacAny` | — | Immoral Bargain (sacAny), Immoral Bargain (destroyPicks) | — |
| Incubation // Incongruity | `exile`, `lookTakeAny`, `omen`, `target`, `tokenForTarget` | — | Incubation // Incongruity (take), Incubation // Incongruity (omen) | Yes |
| Inspiring Refrain | `suspend` (ability), `draw`, `fromHand`, `resolveTo`, `resuspend` | — | Inspiring Refrain (suspend) | Yes |
| Into the Time Vortex | `cascade`, `rebound`, `cast` (trigger) | — | Into the Time Vortex (freeCast) | — |
| Invincible Hymn | `lifeFromLibrary` | — | — | — |
| It's Clobberin' Time! | `bite`, `destroy`, `modes`, `rebound`, `target` | — | It's Clobberin' Time! (freeCast) | Yes |
| Join the Collective | `joinCollective` | — | — | — |
| Kindred Dominance | `chooseNow`, `destroyAll` | — | Kindred Dominance (chosen) | Yes |
| Kodama's Reach | `ramp` | — | — | Yes |
| Legions to Ashes | `exileSameName`, `target` | — | — | Yes |
| Lessons from Life | `draw`, `putHandUpTo` | — | Lessons from Life (toBattlefield) | Yes |
| Lingering Souls | `flashback`, `token` | — | Lingering Souls (flashback) | Yes |
| Mana Geyser | `ritual` | — | — | Yes |
| Martial Coup | `martialCoup`, `xCost` | — | Martial Coup (xCost) | Yes |
| Mass Polymorph | `massPolymorph` | — | — | — |
| Migration Path | `cycling`, `draw`, `fromHand`, `ramp` | — | — | Yes |
| Mind's Desire | `copySpell`, `desire`, `cast` (trigger) | — | — | — |
| Moan of the Unhallowed | `flashback`, `token` | — | — | — |
| Monstrous Onslaught | `divideDamage` | — | Monstrous Onslaught | — |
| Muse Vortex | `castTop`, `xCost` | — | Muse Vortex (castAmong) | Yes |
| Mutilate | `pumpAll` | — | — | Yes |
| Nature's Lore | `ramp` | — | — | Yes |
| Necrotic Hex | `sacrifice`, `token` | — | — | — |
| Night's Whisper | `draw`, `lose` | — | — | Yes |
| Nissa's Expedition | `convoke`, `ramp` | — | — | — |
| Nova Flame | `counters`, `novaFlame`, `target`, `xCost` | — | Nova Flame (xCost) | Yes |
| Ominous Harvest | `copySpell`, `draw`, `lose`, `cast` (trigger), `target` | — | Ominous Harvest (draw), Ominous Harvest (gravestorm) | Yes |
| Open the Way | `maxXPlayers`, `revealLands`, `xCost` | — | — | — |
| Oversimplify | `oversimplify` | — | — | — |
| Overwhelming Stampede | `pumpAll` | — | — | Yes |
| Own the Day | `seizeDay`, `selfReduce`, `untapAttackedTurn` | — | — | — |
| Painful Truths | `converge`, `draw`, `lose` | — | — | Yes |
| Pest Control | `cycling`, `destroyPermanents`, `draw`, `fromHand` | — | — | Yes |
| Pest Infestation | `destroy`, `gain`, `dies` (trigger), `token`, `xCost`, `xTargets`, `xTimes` | — | Pest Infestation (xTargets) | Yes |
| Ponder | `draw`, `ponder` | — | Ponder's order | Yes |
| Primal Might | `fightUpTo`, `pump`, `target`, `xCost` | — | Primal Might (fight), Primal Might (xCost) | — |
| Promise of Loyalty | `vow` | — | Promise of Loyalty (keep) | — |
| Quantum Misalignment | `copyToken`, `rebound`, `target` | — | Quantum Misalignment copy badge | — |
| Raise the Palisade | `palisade` | — | Raise the Palisade (palisade) | — |
| Rampant Growth | `ramp` | — | — | Yes |
| Reanimate | `reanimate`, `target` | — | — | — |
| Reconstruct History | `regrowUpTo`, `resolveTo` | — | Reconstruct History (toHand) | Yes |
| Recurring Insight | `drawTargetHand`, `rebound`, `target` | — | Recurring Insight copy target | — |
| Rejoin the Fight | `rejoin` | — | Rejoin the Fight (rejoin) | Yes |
| Replication Technique | `copyToken`, `demonstrate`, `cast` (trigger), `may` (trigger), `target` | — | Replication Technique (demonstrateTo), Replication Technique (copyToken) | Yes |
| Rip Apart | `damage`, `destroy`, `modes`, `target` | — | — | Yes |
| Rise of the Dark Realms | `riseAll` | — | — | — |
| Rishkar's Expertise | `draw`, `freeCast` | — | Rishkar's Expertise (freePick), Rishkar's Expertise (freeCast) | Yes |
| Rite of Oblivion | `exile`, `flashback`, `sacToCast`, `target` | — | Rite of Oblivion (sacToCast) | — |
| Rite of Replication | `copyToken`, `kicker`, `target` | — | Rite of Replication (kicker) | Yes |
| Rousing Refrain | `suspend` (ability), `fromHand`, `refrain`, `resolveTo`, `resuspend`, `target` | — | Rousing Refrain (suspend) | Yes |
| Rout | `flashExtra`, `wrath` | — | Rout (flashExtra) | — |
| Ruinous Ultimatum | `destroyOppNonland` | — | — | — |
| Secret Rendezvous | `draw`, `target` | — | — | Yes |
| Seize the Day | `flashback`, `seizeDay`, `target` | — | — | Yes |
| Seize the Spoils | `draw`, `extraDiscard`, `treasure` | — | — | — |
| Selective Obliteration | `obliterate` | — | Selective Obliteration (obliterate) | Yes |
| Selvala's Stampede | `stampede` | — | Selvala's Stampede (vote) | Yes |
| Serum Visions | `draw`, `scry` | — | — | Yes |
| Sevinne's Reclamation | `copyIfGy`, `flashback`, `reanimate`, `may` (trigger), `target` | — | Sevinne's Reclamation (mayDo), Sevinne's Reclamation (copyIfGy) | Yes |
| Shamanic Revelation | `draw`, `gain` | — | — | Yes |
| Sign in Blood | `draw`, `lose`, `target` | — | — | Yes |
| Skittering Invasion | `token` | — | — | Yes |
| Snort | `flashback`, `wheelMay` | — | — | Yes |
| Spitting Image | `copyToken`, `retrace`, `target` | — | Spitting Image (retrace) | — |
| Stitch Together | `regrow`, `target` | — | — | — |
| Storm Herd | `token` | — | — | — |
| Storm's Wrath | `sweep` | — | — | — |
| Sunfall | `sunfall` | — | — | Yes |
| Super Combo | `bite`, `copySpell`, `paidTimes`, `cast` (trigger), `target`, `xCost` | — | Super Combo (paidTimes) | Yes |
| Supreme Verdict | `uncounterable`, `wrath` | — | — | — |
| Surge to Victory | `surge`, `target` | — | — | Yes |
| Sweltering Suns | `cycling`, `draw`, `fromHand`, `sweep` | — | — | Yes |
| Syphon Flesh | `sacrifice` | — | — | — |
| Syphon Mind | `syphon` | — | Syphon Mind (syphon) | Yes |
| Taunt from the Rampart | `taunt` | — | — | — |
| Terramorph | `ramp`, `rebound` | — | — | — |
| The Promise of Kahless | `reanimateAll`, `sacThen` | — | The Promise of Kahless (sacThen) | Yes |
| Thoughtcast | `draw`, `selfReduce` | — | — | Yes |
| Three Visits | `ramp` | — | — | Yes |
| Throes of Chaos | `cascade`, `retrace`, `cast` (trigger) | — | Throes of Chaos (costDiscard), Throes of Chaos (freeCast), Throes of Chaos (retrace) | — |
| Toxic Deluge | `shrinkAll`, `xCost`, `xLife` | — | Toxic Deluge (xLife) | Yes |
| Tragic Arrogance | `tragic` | — | Tragic Arrogance (tragic) | — |
| Treasure Cruise | `delve`, `draw` | — | Treasure Cruise (delve) | Yes |
| Twinflame | `strive`, `target`, `twinflame` | — | Twinflame (strive) | Yes |
| Ugin's Insight | `draw`, `scry` | — | — | Yes |
| Ultimate Magic: Meteor | `foretell`, `meteorDestroy`, `sweep` | — | Ultimate Magic: Meteor (meteor), Ultimate Magic: Meteor (foretell) | — |
| Ultimate Nullification | `nullify`, `resolveTo`, `sacToCast` | — | Ultimate Nullification (sacToCast) | — |
| Unfinished Business | `reanimate`, `reattachGear`, `target` | — | Unfinished Business (reattach) | — |
| Vandalblast | `destroy`, `destroyOppArtifacts`, `modes`, `target` | — | — | Yes |
| Vanquish the Horde | `selfReduce`, `wrath` | — | — | Yes |
| Vindicate | `destroy`, `target` | — | — | Yes |
| Volcanic Salvo | `damage`, `extraTargets`, `modeTarget`, `selfReduce` | — | Volcanic Salvo (extraTargets) | — |
| Volcanic Torrent | `cascade`, `cast` (trigger), `torrent` | — | — | Yes |
| Volcanic Vision | `regrowBlast`, `resolveTo`, `target` | — | Volcanic Vision (regrowBlast) | — |
| Wakanda Forever! | `wakandaForever` | — | Wakanda Forever! (wakandaField), Wakanda Forever! (wakandaHand) | — |
| Wake the Past | `returnAll` | — | — | — |
| Wave Goodbye | `bounceNoPlus` | — | — | — |
| Wave of Reckoning | `reckoning` | — | — | Yes |
| West Coast Expansion | `westCoast`, `xCost` | — | West Coast Expansion (freeCast), West Coast Expansion (westCoast), West Coast Expansion (xCost) | — |
| White Sun's Twilight | `twilight`, `xCost` | — | White Sun's Twilight (twilight) | Yes |
| Will of the Temur | `copyToken`, `drawGreatestMv`, `extraTargets`, `modes`, `target` | — | — | — |
| Witherbloom Command | `destroy`, `extraTargets`, `gain`, `lose`, `mill`, `modes`, `pump`, `regrowFiltered`, `target` | — | Witherbloom Command (modes) | — |
| World at War | `rebound`, `worldAtWar` | — | — | — |
| Wrath of God | `wrath` | — | — | — |
| Yuna's Decision | `modes`, `pilgrimage`, `regrowPerm`, `regrowPermUpTo`, `target` | — | Yuna's Decision (sacrifice), Yuna's Decision (toBattlefield) | Yes |
| Zenith Festival | `flashback`, `harmonize`, `impulse`, `xCost` | — | Zenith Festival (harmonize), Zenith Festival (xCost) | Yes |
