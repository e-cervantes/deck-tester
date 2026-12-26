/**
 * Hand-written part of docs/instant.md, docs/sorcery.md, docs/artifacts.md, docs/creature.md, docs/legendary.md, docs/enchantments.md and docs/lands.md (scripts/card-types.ts writes them).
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
];

/** Rules that differ from the printed card but are not a choice taken from the player. */
export const RULES_GAPS: { card: string; gap: string }[] = [
  { card: "Crafty Cutpurse", gap: "When several players each have one this turn, they apply in turn order; the player who would create the tokens doesn't choose which goes first (616.1)." },
  { card: "Esix, Fractal Bloom", gap: "Applies after Divine Visitation and before Adrix and Nev, the order that is best for you; you don't choose it (616.1)." },
  { card: "Kinetic Ooze", gap: "With X of 10 or more, you choose the creatures whose counters double when the ability resolves, not as targets when it triggers (603.3d)." },
  { card: "Painful Truths", gap: "Converge always spends as many colours as your lands and other sources can make; to spend fewer, tap mana by hand first." },
];

/**
 * Seeded phone tests (tests/e2e/phone.e2e.ts, or written out in choices.e2e.ts) that tap through a mechanic these card types use.
 * `title`: part of the test's name. `keys`: only the mechanics it checks on screen or in the save.
 */
export const PHONE: { title: string; card: string; keys: string[]; short: string }[] = [
  { title: "puts opponents' cards under their own headings", card: "Tidus, Yuna's Guardian", keys: ["proliferate"], short: "whose cards a proliferate lists" },
  { title: "pays life for mana after Channel", card: "Yavimaya Bloomsage // Channel", keys: ["channel"], short: "Channel's mana" },
  { title: "asks you to pay {2} or have your spell countered", card: "Quandrix Charm", keys: ["counterUnless"], short: "paying for Quandrix Charm" },
  { title: "casts an instant during a selected upkeep", card: "Lightning Bolt", keys: ["damage", "target"], short: "Lightning Bolt in an upkeep" },
  { title: "orders Ponder's cards", card: "Ponder", keys: ["ponder"], short: "Ponder's order" },
  { title: "shows the Escalate mana", card: "Collective Resistance", keys: ["escalate", "modes", "extraTargets", "target"], short: "Collective Resistance" },
  { title: "pays the Escalate tap cost", card: "Collective Effort", keys: ["escalate", "modes", "extraTargets", "target"], short: "Collective Effort" },
  { title: "labels basic landcycling", card: "Ash Barrens", keys: ["cycling", "ramp"], short: "Ash Barrens landcycling" },
  { title: "keeps Suspend distinct from cycling", card: "Chronomantic Escape", keys: ["a:suspend"], short: "Chronomantic Escape" },
  { title: "shows Station progress", card: "U.S.S. Stargazer, Here and There", keys: ["station"], short: "U.S.S. Stargazer pilot" },
  { title: "quotes a single free Equip", card: "Hero's Heirloom", keys: ["attach", "target"], short: "Hero's Heirloom Equip" },
  { title: "quotes a single free Equip", card: "Helitrooper", keys: ["equipDiscount"], short: "Helitrooper's free Equip" },
  { title: "distinguishes two ability copies", card: "Mister Fantastic", keys: ["copyTrigger"], short: "Mister Fantastic's copies" },
  { title: 'confirms the mode of a "choose one" trigger', card: "Atsushi, the Blazing Sky", keys: ["pickOne", "t:dies"], short: "Atsushi's mode" },
  { title: "pays the X the player chose", card: "Flameblast Dragon", keys: ["payXDamage", "t:attacks"], short: "Flameblast Dragon's X" },
  { title: "both Typhoid Mary attack conditions", card: "Typhoid Mary, Fractured", keys: [], short: "Typhoid Mary's text" },
  { title: "pays Sai's cost with the two chosen artifacts", card: "Sai, Master Thopterist", keys: ["sacArtifacts"], short: "Sai's cost" },
  { title: "taps the chosen artifacts for Whirler Rogue", card: "Whirler Rogue", keys: ["tapArtifacts"], short: "Whirler Rogue's cost" },
  { title: "sets Pavel Chekov's draws", card: "Pavel Chekov, First Posting", keys: ["chekovAsk"], short: "Chekov's draws" },
  { title: "Tuvok sends a creature attacking you", card: "Tuvok, Chief Tactical Officer", keys: ["reselect"], short: "Tuvok's redirect" },
  { title: "confirms Equip on the selected creature", card: "Behemoth Sledge", keys: ["attach", "target"], short: "Behemoth Sledge Equip" },
  { title: "marks a spell copy on the stack", card: "Quantum Misalignment", keys: [], short: "Quantum Misalignment copy badge" },
  { title: "its original target", card: "Recurring Insight", keys: [], short: "Recurring Insight copy target" },
  { title: "hides the chosen card with hideaway", card: "Whisperer of the Wilds", keys: [], short: "Whisperer of the Wilds hidden" },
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
  { title: "Hardened Scales adds a counter to what Scholar", card: "Hardened Scales", keys: ["extraCounter"], short: "Hardened Scales" },
  { title: "names ${kind} counters", card: "Dragon's Hoard", keys: [], short: "named counters" },
  { title: "names ${kind} counters", card: "Tome of Legends", keys: ["entersWith"], short: "named counters" },
];

/** Choices made while casting or paying, which the effect code does not show. Keys of card fields and ability options. */
export const FIELD_CHOICE: Record<string, string> = {
  distribute: "how many counters each creature gets, as the trigger goes on the stack",
  untapCreatures: "up-to choice (cards: costUntap)",
  entersPayLife: "up-to choice (payX: payLife), as it enters",
  etaliExile: "up-to choice (cards: castAmong)",
  entersExile: "up-to choice (cards: loreExile), as it enters",
  tokensAsCopies: "up-to choice (cards: esix), as the tokens are created",
  throughDamage: "up-to choice (may: throughDamage), for each of your blocked creatures with no abilities",
  levelUp: "when to pay for the next level counter",
  removeChargeX: "how many counters to remove, on the ability",
  xTargets: "each target, right after casting, or no more",
  xTargetMv: "the card; X is its mana value",
  creaturesConvoke: "up-to choice (cards: convoke): the creatures to tap",
  room: "which half to cast, and when to unlock the other door",
  landManaBonus: "which colour the extra mana has, when a land that makes several is tapped by hand",
  modes: "mode on the cast screen",
  extraTargets: "each further target, right after casting",
  strive: "how many targets on the cast screen, then each further target",
  retrace: "cast from the graveyard, then the land card to discard",
  artifactSpellMana: "colour, when tapped by hand",
  escalate: "modes, then the extra cost",
  target: "target on the cast screen or as the trigger goes on the stack",
  xCost: "X on the cast screen",
  "a:xCost": "X on the ability",
  altCost: "pay it or the normal cost",
  kicker: "kicked or not",
  gift: "gift or not, then the opponent who gets it",
  convoke: "up-to choice (cards: convoke): the creatures to tap",
  improvise: "up-to choice (cards: improvise): the artifacts to tap",
  improviseOthers: "up-to choice (cards: improvise): the artifacts to tap",
  delve: "up-to choice (cards: delve): which cards to exile, and how many",
  rebound: "cast it free again or not, with its mode and target",
  sacPermanent: "up-to choice (cards: costSac)",
  removePlus: "up-to choice (cards: plusCost)",
  "t:may": "asked: yes or no",
  flashback: "cast from the graveyard or not",
  harmonize: "tap one of your creatures or none",
  foretell: "foretell or cast",
  chooseType: "colour or creature type on the cast screen",
  discardOrLife: "discard or pay life, then the card",
  extraDiscard: "discard choice",
  gyDiscard: "discard choice",
  sacToCast: "creature to sacrifice on the cast screen",
  sacCreature: "creature or other permanent to sacrifice",
  exileGyX: "card to exile from the graveyard, on the ability",
  flashExtra: "the dearer way is offered when only an instant could be cast",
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
  addPoolAny: "colour on the ability",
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
  enterAsCopy: "up-to choice (copy): what to copy, or nothing",
  ninjutsu: "attacker to return, after blocks",
  mayhem: "cast it from the graveyard or not",
  blitz: "cast it for blitz or not",
  omen: "creature or its other half on the cast screen",
  castFromGy: "cast it from the graveyard or not",
  landsFromTop: "play the top land or not",
  pray: "cast one from the graveyard or not",
  tapArtifacts: "up-to choice (cards: costTap)",
  removeCounterFrom: "permanent to take the counter from, then its kind",
  mug: "cast one of the milled cards or not",
  klaw: "play the card or not",
  zemo: "cast the card or not",
  allowCast: "cast the card or not",
  furiousRise: "play the card or not",
  uriangerPlay: "play the cards or not",
};
