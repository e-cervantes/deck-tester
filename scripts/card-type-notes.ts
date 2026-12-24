/**
 * Hand-written part of docs/instant.md, docs/sorcery.md and docs/artifacts.md (scripts/card-types.ts writes them).
 * Keep it current: when an auto-pick below becomes a player choice, delete its line; when a phone test is added, list it in PHONE.
 */

/** A choice printed on a card that the engine makes (`auto`) or a "may" / "up to" it always takes (`forced`). */
export interface AutoPick {
  card: string;
  /** Mechanic keys (as in the tables) this belongs to. */
  keys: string[];
  kind: "auto" | "forced";
  printed: string;
  now: string;
}

export const AUTO: AutoPick[] = [
  // ---- Instants ----
  { card: "Clever Concealment", keys: ["phaseOutAll"], kind: "auto", printed: "Any number of target nonland permanents you control phase out.", now: "Phases out all of them." },
  { card: "Clever Concealment", keys: ["convoke"], kind: "auto", printed: "Convoke: you choose which creatures to tap.", now: "The payment picks the creatures." },
  { card: "Lethal Scheme", keys: ["convoke"], kind: "auto", printed: "Convoke: you choose which creatures to tap (they connive).", now: "The payment picks the creatures, and so which ones connive." },
  { card: "Temporal Tribulation", keys: ["flicker"], kind: "auto", printed: "The second target is yours to choose.", now: "Takes your most valuable other nonland, nontoken permanent." },
  { card: "Frantic Search", keys: ["untapLands"], kind: "auto", printed: "Untap up to three lands.", now: "Untaps the first three tapped lands." },
  { card: "Arcane Denial", keys: ["arcaneDenial"], kind: "forced", printed: "Its controller may draw up to two cards.", now: "Always draws two." },
  { card: "Heroic Sacrifice", keys: ["heroicSacrifice"], kind: "auto", printed: "When the creature dies, its counters go on up to one target creature you control.", now: "They go on your most valuable creature." },
  { card: "Dig Through Time", keys: ["delve"], kind: "auto", printed: "Delve: you choose the cards to exile from your graveyard.", now: "Exiles lands first, then the cheapest cards, as many as the generic cost allows." },
  { card: "Dig Through Time", keys: ["dig"], kind: "auto", printed: "Put the other five on the bottom in any order.", now: "The order is not asked (the two cards for your hand are)." },
  { card: "Consumed by Greed", keys: ["gift"], kind: "auto", printed: "Gift: you choose the opponent who draws.", now: "Gives it to the opponent with the fewest cards." },
  // ---- Sorceries ----
  { card: "Expressive Iteration", keys: ["expressive"], kind: "auto", printed: "Choose which of the three cards goes to your hand, to the bottom and to exile.", now: "All three are placed for you." },
  { card: "Genesis Ultimatum", keys: ["genesis"], kind: "auto", printed: "Put any number of permanent cards from among the five onto the battlefield.", now: "Puts all of them onto the battlefield." },
  { card: "Rishkar's Expertise", keys: ["freeCast"], kind: "auto", printed: "You may cast a spell with mana value 5 or less from your hand free.", now: "Always puts your most expensive permanent card that fits onto the battlefield; never offers an instant or sorcery, and it is not cast." },
  { card: "Hit the Mother Lode", keys: ["discover"], kind: "auto", printed: "Discover 10: cast the card free or put it into your hand; choose its modes and targets.", now: "Casts it when it can, with the first mode and an automatic target." },
  { card: "Into the Time Vortex", keys: ["cascade"], kind: "auto", printed: "Cascade: you may cast the card; choose its modes and targets.", now: "Casts it when it can, with the first mode and an automatic target." },
  { card: "Hull Breach", keys: ["destroyBestEnchantment"], kind: "auto", printed: "Third mode: target artifact and target enchantment.", now: "You target the artifact; the enchantment is picked for you." },
  { card: "Ultimate Magic: Meteor", keys: ["meteorDestroy"], kind: "auto", printed: "For each opponent, choose an artifact or land that player controls.", now: "All of them are picked for you." },
  { card: "Unfinished Business", keys: ["reattachGear"], kind: "auto", printed: "Return up to two target Aura and/or Equipment cards.", now: "The cards are picked for you." },
  { card: "Zenith Festival", keys: ["harmonize"], kind: "auto", printed: "Harmonize: you may tap a creature you control.", now: "Only your most powerful untapped creature is offered (or none)." },
  { card: "Fantastic Elasticity", keys: ["rebound"], kind: "auto", printed: "Rebound: you may cast it again and choose mode and target.", now: "The rebound cast is automatic: first mode, automatic target." },
  { card: "It's Clobberin' Time!", keys: ["rebound"], kind: "auto", printed: "Rebound: you may cast it again and choose mode and target.", now: "The rebound cast is automatic: first mode, automatic target." },
  { card: "Flame On!", keys: ["rebound"], kind: "auto", printed: "Rebound: you may cast it again and choose the target.", now: "The rebound cast is automatic, with an automatic target." },
  { card: "Quantum Misalignment", keys: ["rebound"], kind: "auto", printed: "Rebound: you may cast it again and choose the target.", now: "The rebound cast is automatic, with an automatic target." },
  { card: "Recurring Insight", keys: ["rebound"], kind: "auto", printed: "Rebound: you may cast it again and choose the opponent.", now: "The rebound cast is automatic, with an automatic target." },
  // ---- Artifacts ----
  { card: "Adaptive Omnitool", keys: ["digArtifact"], kind: "auto", printed: "You may take an artifact card from the top six.", now: "The card is picked for you and always taken." },
  { card: "Armory Automaton", keys: ["grabEquipment"], kind: "auto", printed: "You may attach any number of target Equipment.", now: "Always attaches all of your unattached Equipment; other Equipment is not offered." },
  { card: "Archaeomancer's Map", keys: ["landFromHand"], kind: "auto", printed: "You may put a land card from your hand onto the battlefield.", now: "Always puts the first land in your hand." },
  { card: "Conformer Shuriken", keys: ["shuriken"], kind: "auto", printed: "Tap target creature the defending player controls.", now: "The target is picked for you." },
  { card: "Explorer's Scope", keys: ["topLandIn"], kind: "forced", printed: "If the top card is a land, you may put it onto the battlefield.", now: "Always puts it there." },
  { card: "Herald's Horn", keys: ["topToHand"], kind: "forced", printed: "You may reveal the top card if it is the chosen type and put it into your hand.", now: "Always takes it." },
  { card: "Orb of Dragonkind", keys: ["lookTake"], kind: "auto", printed: "You may take a Dragon card from the top seven.", now: "The card is picked for you and always taken." },
  { card: "N'Yami-Class Mother Ship", keys: ["topToField"], kind: "forced", printed: "You may put the top card onto the battlefield if it fits.", now: "Always puts it there." },
  { card: "Cursed Mirror", keys: ["mirror"], kind: "auto", printed: "You may have it enter as a copy of any creature on the battlefield.", now: "Copies the best creature with power 3 or more, else stays a mana rock." },
  { card: "Containment Construct", keys: ["exileDiscarded"], kind: "forced", printed: "You may exile the discarded card and play it this turn.", now: "Always exiles it." },
  { card: "Currency Converter", keys: ["exileDiscarded"], kind: "forced", printed: "You may exile the discarded card.", now: "Always exiles it." },
  { card: "Currency Converter", keys: ["unstash"], kind: "auto", printed: "Choose which exiled card goes to the graveyard (a land makes a Treasure, a nonland a Rogue).", now: "The card is picked for you." },
  { card: "Avengers Quinjet", keys: ["regrowFiltered"], kind: "auto", printed: "Second mode: return target Hero creature card.", now: "The mode is asked; the card is picked for you." },
  { card: "Torrential Gearhulk", keys: ["castFreeExile"], kind: "auto", printed: "You may cast target instant card free, choosing its modes and targets.", now: "You choose the card; it is always cast with the first mode and an automatic target." },
  { card: "Data, Exploring Humanity", keys: ["discover"], kind: "auto", printed: "Discover: cast the card free or put it into your hand; choose its modes and targets.", now: "Casts it when it can, with the first mode and an automatic target." },
  { card: "Blue Mage's Cane", keys: ["blueMage"], kind: "auto", printed: "You may cast the copy by paying {3}, choosing its modes and targets.", now: "You choose the card; {3} is always paid when you can, with the first mode and an automatic target." },
  { card: "Doom's Time Platform", keys: ["suspend"], kind: "auto", printed: "When the last time counter is removed, you may cast the card free, choosing modes and targets.", now: "Cast at once with the first mode and an automatic target; Auras, Equipment and X spells go to your hand instead." },
  { card: "Stonespeaker Crystal", keys: ["exileOppGraveyards"], kind: "auto", printed: "Exile any number of target players' graveyards.", now: "Exiles every opponent's graveyard." },
  { card: "U.S.S. Enterprise-C, Time-Tossed", keys: ["redrawHand"], kind: "forced", printed: "You may replace your hand.", now: "Always does it." },
  { card: "The Fantasticar", keys: ["animateSelf", "fantasticar"], kind: "forced", printed: "Both abilities say you may, one of them to sacrifice it.", now: "Always does both, the sacrifice included." },
  { card: "Hero's Blade", keys: ["attachToSubject"], kind: "forced", printed: "You may attach it to the legendary creature that entered.", now: "Always attaches it." },
  { card: "Relic of Legends", keys: ["addPoolAny"], kind: "auto", printed: "Tap a legendary creature: add one mana of any color.", now: "The colour you need most is picked for you." },
  { card: "Jocasta, Automaton Avenger", keys: ["returnAttacking"], kind: "forced", printed: "You may return her from your graveyard attacking.", now: "Always returns her." },
  { card: "Mask of Memory", keys: ["draw"], kind: "forced", printed: "You may draw two cards; if you do, discard one.", now: "Always draws (the discard is asked)." },
  { card: "Solemn Simulacrum", keys: ["draw"], kind: "forced", printed: "When it dies, you may draw a card.", now: "Always draws." },
  { card: "Shuttlecraft Galileo", keys: ["pumpAll"], kind: "auto", printed: "Up to seven target attacking creatures.", now: "Every attacker gets it." },
  { card: "Blitzball Stadium", keys: ["supportUpTo"], kind: "forced", printed: "Support X: up to X target creatures.", now: "Not asked when only your own creatures are there and X covers them all." },
  { card: "K't'inga-Class Battle Cruiser", keys: ["pump"], kind: "auto", printed: "One or two target Klingons and/or Warriors.", now: "Only one target is offered." },
  { card: "Vic Fontaine, One Night Only", keys: ["pump"], kind: "auto", printed: "One or two target creatures.", now: "Only one target is offered." },
  { card: "Kappa Cannoneer", keys: ["improvise"], kind: "auto", printed: "Improvise: you choose which artifacts to tap.", now: "The payment picks them." },
  { card: "Inspiring Statuary", keys: ["improviseOthers"], kind: "auto", printed: "Improvise: you choose which artifacts to tap.", now: "The payment picks them." },
  { card: "The Warring Triad", keys: ["mana"], kind: "auto", printed: "Target player adds the mana.", now: "You always get it." },
];

/** Rules that differ from the printed card but are not a choice taken from the player. */
export const RULES_GAPS: { card: string; gap: string }[] = [
  { card: "Cryptic Command", gap: "The pair \"counter target spell\" and \"return target permanent\" is not offered." },
  { card: "Disallow", gap: "Counters spells only, not activated or triggered abilities." },
  { card: "Bitter Triumph", gap: "Cannot target planeswalkers." },
  { card: "Consuming Corruption", gap: "Cannot target planeswalkers." },
  { card: "Fateful Absence", gap: "Cannot target planeswalkers." },
  { card: "Rip Apart", gap: "The damage mode cannot target planeswalkers." },
  { card: "Skysovereign, Consul Flagship", gap: "Cannot target planeswalkers." },
  { card: "Painful Truths", gap: "Converge counts your commander's colours, not the colours of mana spent." },
  { card: "Orb of Dragonkind", gap: "Taps for one mana of any color, not two mana for {1}." },
];

/**
 * Seeded phone tests (tests/e2e/phone.e2e.ts) that tap through a mechanic these card types use.
 * `title`: part of the test's name. `keys`: only the mechanics it checks on screen or in the save.
 */
export const PHONE: { title: string; card: string; keys: string[]; short: string }[] = [
  { title: "casts an instant during a selected upkeep", card: "Lightning Bolt", keys: ["damage", "target"], short: "Lightning Bolt in an upkeep" },
  { title: "orders Ponder's cards", card: "Ponder", keys: ["ponder"], short: "Ponder's order" },
  { title: "shows the Escalate mana", card: "Collective Resistance", keys: ["escalate", "modes", "extraTargets", "target"], short: "Collective Resistance" },
  { title: "pays the Escalate tap cost", card: "Collective Effort", keys: ["escalate", "modes", "extraTargets", "target"], short: "Collective Effort" },
  { title: "labels basic landcycling", card: "Ash Barrens", keys: ["cycling", "ramp"], short: "Ash Barrens landcycling" },
  { title: "keeps Suspend distinct from cycling", card: "Chronomantic Escape", keys: ["a:suspend"], short: "Chronomantic Escape" },
  { title: "shows Station progress", card: "U.S.S. Stargazer, Here and There", keys: ["station"], short: "U.S.S. Stargazer pilot" },
  { title: "quotes a single free Equip", card: "Hero's Heirloom", keys: ["attach", "target"], short: "Hero's Heirloom Equip" },
  { title: "confirms Equip on the selected creature", card: "Behemoth Sledge", keys: ["attach", "target"], short: "Behemoth Sledge Equip" },
  { title: "marks a spell copy on the stack", card: "Deep Analysis", keys: [], short: "Deep Analysis copy badge" },
  { title: "its original target", card: "Recurring Insight", keys: [], short: "Recurring Insight copy target" },
  { title: "hides the chosen card with hideaway", card: "Ram Through", keys: [], short: "Ram Through hidden" },
  { title: "sacrifices the chosen one of two creatures tied", card: "Crackling Doom", keys: ["sacrifice"], short: "greatest-power sacrifice" },
  { title: "taps only the chosen Myr", card: "Myr Battlesphere", keys: ["tapMyr", "t:attacks"], short: "Myr Battlesphere" },
  { title: "returns the chosen artifact for Master Transmuter", card: "Master Transmuter", keys: ["returnArtifact"], short: "Master Transmuter cost" },
  { title: "exiles the chosen second target of Angel of the Ruins", card: "Angel of the Ruins", keys: ["exileExtra"], short: "Angel of the Ruins" },
  { title: "divides the damage of Monstrous Onslaught", card: "Monstrous Onslaught", keys: ["divideDamage"], short: "Monstrous Onslaught" },
  { title: "counters the chosen ability with Sublime Epiphany", card: "Sublime Epiphany", keys: ["counterAbility", "modes", "extraTargets"], short: "Sublime Epiphany" },
  { title: "returns the chosen creature card with the gift", card: "Consumed by Greed", keys: ["gift", "regrowBest"], short: "Consumed by Greed gift" },
  { title: "asks before Ruin Grinder discards the hand", card: "Ruin Grinder", keys: ["wheelMay"], short: "Ruin Grinder" },
  { title: "Misleading Signpost ", card: "Misleading Signpost", keys: ["redirect", "t:etb"], short: "Misleading Signpost" },
  { title: "puts the two chosen cards of Dig Through Time", card: "Dig Through Time", keys: ["dig"], short: "Dig Through Time" },
  { title: "names ${kind} counters", card: "Dragon's Hoard", keys: [], short: "named counters" },
  { title: "names ${kind} counters", card: "Tome of Legends", keys: ["entersWith"], short: "named counters" },
];

/** Choices made while casting or paying, which the effect code does not show. Keys of card fields and ability options. */
export const FIELD_CHOICE: Record<string, string> = {
  modes: "mode on the cast screen",
  extraTargets: "one target per mode after casting",
  escalate: "modes, then the extra cost",
  target: "target on the cast screen or as the trigger goes on the stack",
  xCost: "X on the cast screen",
  "a:xCost": "X on the ability",
  altCost: "pay it or the normal cost",
  kicker: "kicked or not",
  gift: "gift or not",
  flashback: "cast from the graveyard or not",
  harmonize: "tap a creature or not",
  foretell: "foretell or cast",
  chooseType: "colour or creature type on the cast screen",
  discardOrLife: "discard or pay life, then the card",
  extraDiscard: "discard choice",
  gyDiscard: "discard choice",
  sacToCast: "creature to sacrifice on the cast screen",
  sacCreature: "creature to sacrifice",
  sacArtifacts: "up-to choice (cards: costSac)",
  returnArtifact: "up-to choice (cards: costReturn)",
  "a:discard": "discard choice",
  cycling: "cycle or cast",
  "a:suspend": "suspend or cast",
  crew: "crew set",
  station: "creature to tap",
  vehicle: "crew set (see `crew`)",
  "t:perOpp": "one optional target per opponent",
  "t:mayTarget": "target or decline",
  "t:pay": "up-to choice (may: payTrigger)",
  poolAny: "colour on the ability",
  diamond: "colour on the ability",
  attach: "creature to equip",
  topCast: "cast it from the library or not",
  landsFromGy: "play it from the graveyard or not",
  tapFilter: "up-to choice (cards: costTap)",
  bite: "your creature that bites, on the cast screen",
  throneFight: "your creature that fights, on the cast screen",
  decimate: "one target per kind after casting",
  perOppDestroy: "one optional target per opponent",
  destroyTappedPerOpp: "one optional target per opponent",
  palisade: "creature type on the cast screen",
  xLife: "X, paid as life, on the cast screen",
  conduit: "cast the card or not",
  extractPower: "play the cards or not, at any time",
  impulse: "play the cards or not",
};
