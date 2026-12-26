/**
 * Turns real card data (MTGJSON card objects) into engine `CardDef`s.
 *
 * Oracle text is compiled with a small set of strict patterns. Any line that
 * does not match exactly is recorded in `issues`; the card then plays as the
 * part we understood (usually a vanilla body with keywords) and is flagged, so
 * a deck's coverage badge is honest and nothing ever crashes.
 */
import {
  COLORS,
  type Ability,
  type Activated,
  type CardDef,
  type CardFilter,
  type CardType,
  type Count,
  type Color,
  type Cost,
  type Effect,
  type Keyword,
  type ManaSource,
  type TargetSpec,
  type Trigger,
  type TriggerOn,
} from '../engine/types';
import { mikuEffect, mikuLine } from './miku';
import { prismariEffect, prismariLine } from './prismari';
import { realityEffect, realityLine } from './reality';
import { quandrixEffect, quandrixLine } from './quandrix';
import { eldraziEffect, eldraziLine } from './eldrazi';
import { blightEffect, blightLine } from './blight';
import { quantumEffect, quantumLine } from './quantum';
import { tmntEffect, tmntLine } from './tmnt';
import { strixhavenEffect, strixhavenLine } from './strixhaven';

/** The subset of an MTGJSON card object that we read. */
export interface RawCard {
  name: string;
  manaCost?: string;
  type: string;
  types?: string[];
  subtypes?: string[];
  supertypes?: string[];
  text?: string;
  power?: string;
  toughness?: string;
  keywords?: string[];
  colorIdentity?: string[];
  layout?: string;
  loyalty?: string;
  identifiers?: { scryfallId?: string; scryfallOracleId?: string };
  faceName?: string;
  /** The other face or half, for the layouts that have one (scripts/fetch-faces.ts). */
  back?: Face;
}

/** The printed second face of a card, as Scryfall gives it. */
export interface Face {
  name: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  colors?: string[];
}

export interface Compiled {
  def: CardDef;
  /** Lines (or facts) that are not implemented. Empty means fully supported. */
  issues: string[];
}

const KEYWORDS: Record<string, Keyword> = {
  flying: 'flying',
  reach: 'reach',
  haste: 'haste',
  vigilance: 'vigilance',
  trample: 'trample',
  deathtouch: 'deathtouch',
  lifelink: 'lifelink',
  'first strike': 'firstStrike',
  'double strike': 'doubleStrike',
  defender: 'defender',
  flash: 'flash',
  hexproof: 'hexproof',
  indestructible: 'indestructible',
  menace: 'menace',
  shroud: 'shroud',
  'nonbasic landwalk': 'nonbasicLandwalk',
};

/** Keywords that do nothing in a game of this engine, so ignoring them is accurate. */
const HARMLESS = new Set(['partner', 'partner—character select', 'friends forever', "doctor's companion"]);

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
};

const num = (w: string): number | null => {
  const k = w.toLowerCase();
  if (k in NUMBER_WORDS) return NUMBER_WORDS[k] as number;
  return /^\d+$/.test(k) ? Number(k) : null;
};

const BASIC_LAND_COLOR: Record<string, Color> = {
  Plains: 'W',
  Island: 'U',
  Swamp: 'B',
  Mountain: 'R',
  Forest: 'G',
};

// ---------------------------------------------------------------------------
// Mana costs
// ---------------------------------------------------------------------------

export function parseManaCost(raw: string | undefined): { cost: Cost; approx: boolean; hasX: boolean; xCount: number } {
  const cost: Cost = { generic: 0 };
  let approx = false;
  let hasX = false;
  let xCount = 0;
  for (const m of (raw ?? '').matchAll(/\{([^}]+)\}/g)) {
    const sym = m[1] as string;
    if (/^\d+$/.test(sym)) cost.generic += Number(sym);
    else if (sym === 'X' || sym === 'Y' || sym === 'Z') {
      hasX = true;
      xCount++;
    }
    // Only colorless mana pays for it (107.4c).
    else if (sym === 'C') cost.C = (cost.C ?? 0) + 1;
    else if ((COLORS as readonly string[]).includes(sym)) {
      const c = sym as Color;
      cost[c] = (cost[c] ?? 0) + 1;
    } else {
      const parts = sym.split('/');
      if (parts.length === 2 && parts.every((p) => p === '2' || p === 'C' || (COLORS as readonly string[]).includes(p))) {
        (cost.hybrid ??= []).push(parts as (Color | '2' | 'C')[]);
        continue;
      }
      // Phyrexian ({G/P}): its colour, or 2 life.
      if (parts.length === 2 && parts[1] === 'P' && (COLORS as readonly string[]).includes(parts[0] as string)) {
        const c = parts[0] as Color;
        cost[c] = (cost[c] ?? 0) + 1;
        cost.phyrexian = { ...cost.phyrexian, [c]: (cost.phyrexian?.[c] ?? 0) + 1 };
        continue;
      }
      approx = true;
      const first = sym.split('/').find((p) => (COLORS as readonly string[]).includes(p)) as Color | undefined;
      if (first) cost[first] = (cost[first] ?? 0) + 1;
      else cost.generic += Number(sym.split('/')[0]) || 1;
    }
  }
  return { cost, approx, hasX, xCount };
}

// ---------------------------------------------------------------------------
// Targets and effects
// ---------------------------------------------------------------------------

function targetPhrase(p: string): TargetSpec | null {
  switch (p.toLowerCase().trim()) {
    case 'any target':
      return 'any';
    case 'target creature':
    case 'target creature or planeswalker':
      return 'creature';
    case 'target creature an opponent controls':
    case "target creature you don't control":
    case 'target creature or planeswalker an opponent controls':
      return 'opponentCreature';
    case 'target creature you control':
      return 'ownCreature';
    case 'target player or planeswalker':
      return 'playerOrWalker';
    case 'target player':
      return 'player';
    case 'target opponent':
      return 'opponent';
    case 'target spell':
      return 'spell';
    case 'target creature card from your graveyard':
      return 'graveyardCreature';
    case 'target artifact':
      return 'artifact';
    case 'target enchantment':
      return 'enchantment';
    case 'target artifact or enchantment':
      return 'artifactOrEnchantment';
    case 'target creature or enchantment':
      return 'creatureOrEnchantment';
    case 'target nonartifact creature':
      return 'nonartifactCreature';
    case 'target creature with toughness 4 or greater':
      return 'bigCreature';
    case 'target permanent':
      return 'permanent';
    case 'target nonland permanent an opponent controls':
      return 'opponentNonland';
    case 'target creature spell':
      return 'creatureSpell';
    case 'target noncreature spell':
      return 'noncreatureSpell';
    case "target player's graveyard":
      return 'opponent';
  }
  return null;
}

const SUBTYPE_WORD = /^[A-Z][a-z]+$/;
/** Capitalised words that can stand where a creature type does but are not one. */
const NOT_A_SUBTYPE = new Set([
  'Attacking', 'Blocking', 'Tapped', 'Untapped', 'Commander', 'Legendary', 'Historic', 'Snow', 'Basic',
  'Artifact', 'Enchantment', 'Creature', 'Land', 'Planeswalker', 'Instant', 'Sorcery', 'Battle', 'Token',
  'Nontoken', 'Nonartifact', 'Noncreature', 'Nonland', 'Nonlegendary', 'Modified', 'Enchanted', 'Equipped',
  'White', 'Blue', 'Black', 'Red', 'Green', 'Colorless', 'Multicolored', 'Monocolored', 'Other', 'Each', 'All',
]);

/** "Zombies" -> "Zombie" (creature type words in lord lines). */
const IRREGULAR: Record<string, string> = {
  Zombies: 'Zombie',
  Faeries: 'Faerie',
  Elves: 'Elf',
  Dwarves: 'Dwarf',
  Wolves: 'Wolf',
  Werewolves: 'Werewolf',
  Sphinxes: 'Sphinx',
  Foxes: 'Fox',
  Mice: 'Mouse',
  Octopuses: 'Octopus',
  Heroes: 'Hero',
  Pegasuses: 'Pegasus',
  Pegasi: 'Pegasus',
  Oxen: 'Ox',
};
const singular = (w: string): string =>
  IRREGULAR[w] ?? (w.endsWith('us') ? w : w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** Words before "creatures you control": a creature type, "artifact", a colour, "nontoken". */
function lordFilter(words: string): CardFilter | null {
  const f: CardFilter = {};
  let r = words.trim();
  if (/^nontoken\b/i.test(r)) {
    f.nontoken = true;
    r = r.replace(/^nontoken\s*/i, '');
  }
  if (!r) return f;
  const color = ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' } as Record<string, Color>)[r.toLowerCase()];
  if (color) f.color = color;
  else if (/^artifact$/i.test(r)) f.artifact = true;
  else if (/^colorless$/i.test(r)) f.colorless = true;
  else if (/^commander$/i.test(r)) f.commander = true;
  else if (NOT_A_SUBTYPE.has(r)) return null;
  else if (SUBTYPE_WORD.test(r)) f.subtype = singular(r);
  else return null;
  return f;
}

/** Counted amounts in "the number of ..." phrases. */
function countPhrase(t: string): Count | null {
  let m: RegExpExecArray | null;
  if (/^artifacts you control$/i.test(t)) return { of: 'permanents', filter: { artifact: true } };
  if ((m = /^(Forests|Islands|Swamps|Mountains|Plains) you control$/.exec(t))) return { of: 'permanents', filter: { subtype: singular(m[1] as string) } };
  if (/^cards in your hand$/i.test(t)) return { of: 'hand' };
  if (/^differently named lands you control$/i.test(t)) return { of: 'namedLands' };
  if (/^creatures on the battlefield$/i.test(t)) return { of: 'permanents', filter: { type: 'creature' }, scope: 'all' };
  if (/^creatures? you control$/i.test(t)) return { of: 'permanents', filter: { type: 'creature' } };
  if ((m = /^creatures? you control with power (\d+) or greater$/i.exec(t))) return { of: 'permanents', filter: { type: 'creature', minPower: Number(m[1]) } };
  if (/^creatures attacking you$/i.test(t)) return { of: 'attackingYou' };
  if (/^lands you control$/i.test(t)) return { of: 'permanents', filter: { type: 'land' } };
  if (/^creature cards in your graveyard$/i.test(t)) return { of: 'graveyard', filter: { type: 'creature' } };
  if ((m = /^(Zombies|Angels|Dragons|Dinosaurs) you control$/.exec(t))) return { of: 'permanents', filter: { subtype: singular(m[1] as string) } };
  if ((m = /^creature cards? in your opponents' graveyards$/i.exec(t))) return { of: 'graveyard', filter: { type: 'creature' }, scope: 'opp' };
  return null;
}

interface Parsed {
  target?: TargetSpec;
  /** Only "choose one" bullet modes keep this. */
  targetFilter?: CardFilter;
  /** Targets after the first, chosen after casting (Prismari Charm). */
  extraTargets?: Ability['extraTargets'];
  perOppTargets?: Ability['perOppTargets'];
  effects: Effect[];
  /** This sentence modifies the previous effect of this kind instead of adding one. */
  merge?: 'exile';
  /** "Up to": the ability does nothing without a worthwhile target. */
  optional?: boolean;
}

const KEYWORD_GRANT = /^(?: and gains? ([a-z ]+?))?$/;

function grantedKeywords(tail: string): Keyword[] | null {
  const m = KEYWORD_GRANT.exec(tail);
  if (!m) return null;
  if (!m[1]) return [];
  const out: Keyword[] = [];
  for (const part of m[1].split(/,\s*|\s+and\s+/)) {
    const k = KEYWORDS[part.trim()];
    if (!k) return null;
    out.push(k);
  }
  return out;
}

/** Parse one sentence (no trailing period) into a target spec and effects, or null. */
function parseSentence(raw: string): Parsed | null {
  const t = raw.trim().replace(/\.$/, '');
  let m: RegExpExecArray | null;

  if (/^they can't be regenerated$/i.test(t)) return { effects: [] };
  if (/^destroy target creature or enchantment an opponent controls$/i.test(t)) return { target: 'permanent', targetFilter: { notYours: true, typeAny: ['creature', 'enchantment'] }, effects: [{ k: 'destroy' }] };
  if (/^you lose life equal to that permanent's mana value$/i.test(t)) return { effects: [{ k: 'loseTargetMv' }] };
  if (/^exile all planeswalkers$/i.test(t)) return { effects: [{ k: 'exileMatching', filter: { type: 'planeswalker' } }] };
  if ((m = /^search your library for an? (basic )?((?:(?:Forest|Plains|Island|Swamp|Mountain)(?:, or |, | or )?)+) card, put (?:it|that card) onto the battlefield( tapped)?$/.exec(t.replace(/^S/, 's')))) {
    return { effects: [{ k: 'ramp', n: 1, tapped: !!m[3], types: (m[2] as string).match(/Forest|Plains|Island|Swamp|Mountain/g) as string[], ...(m[1] ? { basic: true } : {}) }] };
  }
  if ((m = /^creatures you control gain ([a-z ]+?) and ([a-z ]+?) until end of turn$/i.exec(t)) && KEYWORDS[(m[1] as string).toLowerCase()] && KEYWORDS[(m[2] as string).toLowerCase()]) {
    return { effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: [m[1], m[2]].map((x) => KEYWORDS[(x as string).toLowerCase()] as Keyword) }] };
  }
  if (/^destroy target (?:artifact or creature|creature or artifact)$/i.test(t)) return { target: 'permanent', targetFilter: { or: [{ artifact: true }, { type: 'creature' }] }, effects: [{ k: 'destroy' }] };
  if (/^destroy target artifact, enchantment, or land$/i.test(t)) return { target: 'permanent', targetFilter: { or: [{ artifact: true }, { typeAny: ['enchantment', 'land'] }] }, effects: [{ k: 'destroy' }] };
  if (/^(?:tap target permanent)$/i.test(t)) return { target: 'permanent', effects: [{ k: 'tapTarget' }] };
  if ((m = /^exile target permanent with mana value (\d+) or greater$/i.exec(t))) return { target: 'permanent', targetFilter: { minMv: Number(m[1]) }, effects: [{ k: 'exile' }] };
  if (/^exile target attacking creature$/i.test(t)) return { target: 'attackingCreature', effects: [{ k: 'exile' }] };
  if (/^destroy all nontoken creatures$/i.test(t)) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', nontoken: true } }] };
  if (/^you may play an additional land this turn$/i.test(t)) return { effects: [{ k: 'landThisTurn', n: 1 }] };
  if ((m = /^discard (a|two|three) cards?$/i.exec(t))) return { effects: [{ k: 'discard', n: num(m[1] as string) as number }] };
  if ((m = /^~ deals (X|\d+) damage to each creature(?: (with|without) flying)?$/i.exec(t))) {
    const filter: CardFilter | undefined = m[2] ? (m[2] === 'with' ? { type: 'creature', keyword: 'flying' } : { type: 'creature', notKeyword: 'flying' }) : undefined;
    return { effects: [{ k: 'sweep', n: m[1] === 'X' ? 0 : Number(m[1]), ...(m[1] === 'X' ? { byX: 1 } : {}), ...(filter ? { filter } : {}) }] };
  }
  if ((m = /^its controller creates a (\d+)\/(\d+) (colorless|white|blue|black|red|green) ([A-Z][A-Za-z]+) (artifact )?creature token(?: with (changeling|flying|trample))?$/i.exec(t))) {
    const color = ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' } as Record<string, Color>)[(m[3] as string).toLowerCase()];
    return { effects: [{ k: 'token', n: 1, power: Number(m[1]), toughness: Number(m[2]), name: m[4] as string, colors: color ? [color] : [], forTarget: true, ...(m[5] ? { artifact: true } : {}), ...(m[6] ? { keywords: [m[6].toLowerCase() as Keyword] } : {}) }] };
  }
  if ((m = /^(?:you may )?search your library for (?:a|up to (two|three)) basic land cards?, reveal (?:it|them|those cards), put (?:it|them) into your hand$/i.exec(t))) return { effects: [{ k: 'ramp', n: 0, tapped: false, toHand: m[1] ? (num(m[1]) as number) : 1 }] };
  if ((m = /^(?:you may )?search your library for (?:a|up to (two|three)) basic land cards?, put (?:it|them) onto the battlefield( tapped)?$/i.exec(t))) return { effects: [{ k: 'ramp', n: m[1] ? (num(m[1]) as number) : 1, tapped: !!m[2] }] };
  if (/^search your library for up to two basic land cards that share a land type, put them onto the battlefield tapped$/i.test(t)) return { effects: [{ k: 'ramp', n: 2, tapped: true, share: true }] };
  if ((m = /^search your library for an? (Forest|Plains|Island|Swamp|Mountain) card and an? (Forest|Plains|Island|Swamp|Mountain) card, put them onto the battlefield tapped$/i.exec(t))) return { effects: [{ k: 'ramp', n: 2, tapped: true, types: [m[1] as string, m[2] as string], each: true }] };
  if (/^shuffle$/i.test(t)) return { effects: [] };
  if (/^destroy all nonland permanents$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: [], nonland: true }] };
  if ((m = /^[Dd]estroy all non-([A-Z][a-z]+) creatures$/.exec(t))) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', notSubtype: m[1] } }] };
  if ((m = /^destroy all creatures with power (\d+) or greater$/i.exec(t))) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', minPower: Number(m[1]) } }] };
  if ((m = /^return all creature cards with power (\d+) or less from your graveyard to your hand$/i.exec(t))) return { effects: [{ k: 'regrowAll', filter: { type: 'creature', maxPower: Number(m[1]) } }] };
  if (/^each player shuffles their graveyard into their library$/i.test(t)) return { effects: [{ k: 'shuffleGraveyards' }] };
  if (/^return target nonland permanent an opponent controls to its owner's hand$/i.test(t)) return { target: 'opponentNonland', effects: [{ k: 'bounce' }] };
  if (/^return target card from your graveyard to your hand$/i.test(t)) return { target: 'ownGraveyardCard', effects: [{ k: 'regrow' }] };
  if (/^mill four cards$/i.test(t)) return { effects: [{ k: 'mill', n: 4 }] };
  if (/^damage can't be prevented this turn$/i.test(t)) return { effects: [] };
  if (/^put target creature card from a graveyard onto the battlefield under your control$/i.test(t)) return { target: 'graveyardCreatureAny', effects: [{ k: 'reanimate', mine: true }] };
  if (/^destroy target attacking or blocking creature$/i.test(t)) return { target: 'creature', targetFilter: { inCombat: true }, effects: [{ k: 'destroy' }] };
  if (/^destroy all artifacts$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: ['artifact'] }] };
  if (/^destroy all enchantments$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: ['enchantment'] }] };
  if (/^destroy all artifacts and enchantments$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: ['artifact', 'enchantment'] }] };
  if (/^destroy all creatures with no counters on them$/i.test(t)) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', counters: 'none' } }] };
  if (/^put a \+1\/\+1 counter on that creature$/i.test(t)) return { effects: [{ k: 'subjectBoost', counters: 1 }] };
  if ((m = /^destroy all creatures with mana value (\d+) or greater$/i.exec(t))) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', minMv: Number(m[1]) } }] };
  if (/^its controller investigates$/i.test(t)) return { effects: [{ k: 'investigate', n: 1, who: 'targetOwner' }] };
  if (/^exile target artifact, enchantment, or creature with power 4 or greater$/i.test(t)) return { target: 'artEnchBig', effects: [{ k: 'exile' }] };
  if (/^exile up to two target artifacts and\/or enchantments$/i.test(t)) return { target: 'artifactOrEnchantment', optional: true, effects: [{ k: 'exile' }, { k: 'exileExtra', n: 1 }] };
  if (/^you may return target creature card from your graveyard to the battlefield$/i.test(t)) return { target: 'graveyardCreature', effects: [{ k: 'reanimate' }] };
  if (/^investigate once for each opponent who has more cards in hand than you$/i.test(t)) return { effects: [{ k: 'investigate', n: 0, xFrom: { of: 'oppMoreCards' } }] };
  if (/^you gain life equal to that creature's toughness$/i.test(t)) return { effects: [{ k: 'gainToughness' }] };
  if (/^you gain that much life$/i.test(t)) return { effects: [{ k: 'gainDamage' }] };
  if ((m = /^surveil (\d+)$/i.exec(t))) return { effects: [{ k: 'surveil', n: Number(m[1]) }] };
  if (/^proliferate$/i.test(t)) return { effects: [{ k: 'proliferate' }] };
  if ((m = /^adapt (\d+)$/i.exec(t))) return { effects: [{ k: 'adapt', n: Number(m[1]) }] };
  if (/^put a \+1\/\+1 counter on (?:~|it)$/i.test(t)) return { effects: [{ k: 'counters', n: 1 }] };
  if (/^put a page counter on (?:~|it)$/i.test(t)) return { effects: [{ k: 'charge', n: 1, self: true }] };
  if (/^this ability triggers only once each turn$/i.test(t)) return { effects: [] };
  if ((m = /^draw a card for each (.+)$/i.exec(t)) && countPhrase(m[1] as string)) return { effects: [{ k: 'draw', n: 0, xFrom: countPhrase(m[1] as string) as Count }] };
  if ((m = /^you gain (\d+) life for each (.+)$/i.exec(t)) && countPhrase(m[2] as string)) return { effects: [{ k: 'gain', n: 0, byX: Number(m[1]), xFrom: countPhrase(m[2] as string) as Count }] };
  if (/^draw cards equal to the greatest power among creatures you control$/i.test(t)) return { effects: [{ k: 'draw', n: 0, xFrom: { of: 'greatestPower' } }] };
  if ((m = /^you may cast a spell with mana value (\d+) or less from your hand without paying its mana cost$/i.exec(t))) return { effects: [{ k: 'freeCast', maxMv: Number(m[1]) }] };
  if (/^prevent all combat damage that would be dealt this turn by non-Spider creatures$/i.test(t)) return { effects: [{ k: 'fogNon', subtype: 'Spider' }] };
  if (/^another target creature gets \+2\/\+0 and gains trample until end of turn$/i.test(t)) return { target: 'otherCreature', effects: [{ k: 'pump', power: 2, toughness: 0, keywords: ['trample'] }] };
  if (/^destroy target artifact or enchantment an opponent controls$/i.test(t)) return { target: 'opponentArtifactOrEnchantment', effects: [{ k: 'destroy' }] };
  if (/^put a stun counter on it$/i.test(t)) return { effects: [{ k: 'stun' }] };
  if (/^double the power and toughness of each creature you control until end of turn$/i.test(t)) return { effects: [{ k: 'doubleAll' }] };
  if (/^put X \+1\/\+1 counters on target creature, where X is that creature's power$/i.test(t)) return { target: 'creature', effects: [{ k: 'doubleCounters' }] };
  if (/^~ deals X damage divided as you choose among any number of target creatures, where X is the greatest power among creatures you control as you cast ~$/i.test(t)) return { effects: [{ k: 'divideDamage' }] };
  if (/^put a \+1\/\+1 counter on each of up to two target creatures$/i.test(t)) return { effects: [{ k: 'supportUpTo', count: 2 }] };
  if ((m = /^put a \+1\/\+1 counter on each of up to (two|three) target creatures you control$/i.exec(t))) return { effects: [{ k: 'supportUpTo', count: num(m[1] as string) as number, own: true }] };
  if ((m = /^put a shield counter on each of up to (two|three) target creatures$/i.exec(t))) return { effects: [{ k: 'shieldUpTo', count: num(m[1] as string) as number }] };
  if ((m = /^support (\d+|two|three)$/i.exec(t))) return { effects: [{ k: 'supportUpTo', count: num(m[1] as string) as number }] };
  if (/^exile target creature an opponent controls until (?:this saga|~) leaves the battlefield$/i.test(t)) return { target: 'opponentCreature', effects: [{ k: 'exileHeld' }] };
  if (/^target permanent you control gains ([a-z ]+?) until end of turn$/i.test(t) && (m = /^target permanent you control gains ([a-z ]+?) until end of turn$/i.exec(t))) {
    const kws = grantedKeywords(` and gains ${m[1]}`);
    if (kws?.length) return { target: 'ownPermanent', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: kws }] };
  }
  if ((m = /^target creature you control gets ([+-]\d+)\/([+-]\d+) and gains ([a-z ]+?) until end of turn$/i.exec(t))) {
    const kws = grantedKeywords(` and gains ${m[3]}`);
    if (kws?.length) return { target: 'ownCreature', effects: [{ k: 'pump', power: Number(m[1]), toughness: Number(m[2]), keywords: kws }] };
  }
  if ((m = /^target commander gains ([a-z ]+?) until end of turn$/i.exec(t))) {
    const kws = grantedKeywords(` and gains ${m[1]}`);
    if (kws?.length) return { target: 'commanderCreature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: kws }] };
  }
  if ((m = /^each creature you control with power 4 or greater gets \+1\/\+1 and gains trample until end of turn$/i.exec(t))) {
    return { effects: [{ k: 'pumpAll', power: 1, toughness: 1, keywords: ['trample'], filter: { type: 'creature', minPower: 4 } }] };
  }
  if (/^exile all graveyards$/i.test(t)) return { effects: [{ k: 'exileAllGraveyards' }] };
  if ((m = /^exile all (artifacts|creatures|enchantments)$/i.exec(t))) return { effects: [{ k: 'exileAllTypes', types: [(m[1] as string).toLowerCase().slice(0, -1) as CardType] }] };
  if (/^you may play the exiled card without paying its mana cost$/i.test(t)) return { effects: [{ k: 'playHidden' }] };
  if ((m = /^its controller creates (.+)$/i.exec(t))) {
    const inner = parseSentence(`create ${m[1]}`);
    if (inner) return { effects: inner.effects.map((x) => (x.k === 'token' ? { ...x, forTarget: true } : x.k === 'treasure' ? { ...x, who: 'targetOwner' as const } : x)) };
  }
  if ((m = /^hideaway (\d+)$/i.exec(t))) return { effects: [{ k: 'hideaway', n: Number(m[1]) }] };
  if (/^they draw a card if none of those creatures attacked you$/i.test(t)) return { effects: [{ k: 'draw', n: 1, who: 'target' }] };
  if (/^you become the monarch$/i.test(t)) return { effects: [{ k: 'monarch' }] };
  if (/^tap enchanted creature$/i.test(t)) return { effects: [{ k: 'tapAttached' }] };
  if (/^you create /i.test(t)) return parseSentence(t.slice(4));
  if ((m = /^(create X .+?),? where X is the sacrificed creature's power$/i.exec(t))) return parseSentence((m[1] as string).replace(/^C/, 'c'));
  if ((m = /^create X (\d+)\/(\d+) black Zombie creature tokens, where X is half the number of Zombies you control, rounded down$/i.exec(t))) {
    return { effects: [{ k: 'token', n: 0, xFrom: { of: 'permanents', filter: { subtype: 'Zombie' }, half: true }, power: Number(m[1]), toughness: Number(m[2]), name: 'Zombie', colors: ['B'] }] };
  }
  if (/^exile target creature card from a graveyard$/i.test(t)) return { target: 'graveyardCreatureAny', effects: [{ k: 'exileCard' }] };
  if (/^you may put her into her owner's library third from the top$/i.test(t)) return { effects: [{ k: 'libraryThird' }] };
  if (/^sacrifice any number of other permanents, then draw that many cards$/i.test(t)) return { effects: [{ k: 'bontu' }] };
  if ((m = /^(?:you may )?put (a|one|two|three|\d+) \+1\/\+1 counters? on ~$/i.exec(t))) return { effects: [{ k: 'counters', n: num(m[1] as string) as number }] };
  if (/^that player discards a card$/i.test(t)) return { effects: [{ k: 'discard', n: 1, who: 'target' }] };
  if (/^return target Zombie card from your graveyard to your hand$/i.test(t)) return { target: 'graveyardZombie', effects: [{ k: 'regrow' }] };
  if (/^~ deals 1 damage to you$/i.test(t)) return { effects: [{ k: 'lose', n: 1, who: 'you' }] };
  if (/^all creatures get -1\/-1 until end of turn for each Swamp you control$/i.test(t)) {
    return { effects: [{ k: 'pumpAll', all: true, power: 0, toughness: 0, byX: -1, xFrom: { of: 'permanents', filter: { subtype: 'Swamp' } } }] };
  }
  if ((m = /^each player sacrifices (two|three|four|five|six|\d+) creatures of their choice$/i.exec(t))) return { effects: [{ k: 'sacrifice', who: 'each', n: num(m[1] as string) as number }] };
  if (/^you may return target creature card from your graveyard to your hand$/i.test(t)) return { target: 'graveyardCreature', effects: [{ k: 'regrow' }] };
  if (/^you may cast target Zombie creature card from your graveyard this turn$/i.test(t)) return { target: 'graveyardZombie', effects: [{ k: 'allowCast' }] };
  if (/^draw a card, then you lose life equal to the number of cards in your hand$/i.test(t)) {
    return { effects: [{ k: 'draw', n: 1 }, { k: 'lose', n: 0, who: 'you', xFrom: { of: 'hand' } }] };
  }
  if (/^each player draws a card, then discards a card$/i.test(t)) return { effects: [{ k: 'eachLoot' }] };
  if (/^all Zombies gain menace until end of turn$/i.test(t)) return { effects: [{ k: 'pumpAll', all: true, power: 0, toughness: 0, keywords: ['menace'], filter: { subtype: 'Zombie' } }] };
  if (/^all non-Zombie creatures get -1\/-1 until end of turn$/i.test(t)) return { effects: [{ k: 'pumpAll', all: true, power: -1, toughness: -1, filter: { notSubtype: 'Zombie' } }] };
  if (/^that creature's controller loses 1 life$/i.test(t)) return { effects: [{ k: 'lose', n: 1, who: 'target' }] };
  if (/^each player sacrifices all permanents they control that are one or more colors$/i.test(t)) return { effects: [{ k: 'sacColored' }] };
  if (/^return all attacking creatures to their owner's hand$/i.test(t)) return { effects: [{ k: 'bounceAttackers' }] };
  if (/^destroy all artifacts, creatures, and enchantments$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: ['artifact', 'creature', 'enchantment'] }] };
  if (/^counter target creature or planeswalker spell$/i.test(t)) return { target: 'creatureOrPlaneswalkerSpell', effects: [{ k: 'counter' }] };
  if (/^put a \+1\/\+1 counter on each artifact creature you control$/i.test(t)) return { effects: [{ k: 'countersAll', filter: { type: 'creature', artifact: true } }] };
  if (/^put a gold counter on ~$/i.test(t)) return { effects: [{ k: 'charge', n: 1, self: true }] };
  if (/^~ deals X damage to each creature without flying and each planeswalker$/i.test(t)) return { effects: [{ k: 'sweep', n: 0, byX: 1, walkers: true, filter: { notKeyword: 'flying' } }] };
  if (/^put a \+1\/\+1 counter on ~$/i.test(t)) return { effects: [{ k: 'counters', n: 1 }] };
  if (/^(?:it|~) can't be blocked this turn$/i.test(t)) return { effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] };
  if (/^target creature can't be blocked this turn$/i.test(t)) return { target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] };
  if (/^you may put an artifact card from your hand onto the battlefield$/i.test(t)) return { effects: [{ k: 'putArtifact' }] };
  if (/^exile target card from a graveyard$/i.test(t)) return { target: 'graveyardCard', effects: [{ k: 'exileCard' }] };
  if (/^exile each opponent's graveyard$/i.test(t)) return { effects: [{ k: 'exileOppGraveyards' }] };
  if ((m = /^return (another )?target artifact card from your graveyard to your hand$/i.exec(t))) return { target: m[1] ? 'graveyardArtifactOther' : 'graveyardArtifact', effects: [{ k: 'regrow' }] };
  if (/^destroy each nonland permanent with mana value X whose controller was dealt combat damage by ~ this turn$/i.test(t)) return { effects: [{ k: 'destroyMvDamaged' }] };
  // Optional good effects are simply taken ("you may draw a card").
  if ((m = /^you may (draw .+|gain .+|create .+|put (?:a|an|one|two|\d+) \+1\/\+1 counters? on .+|scry .+)$/i.exec(t))) return parseSentence(m[1] as string);
  if ((m = /^creatures you control gain ([a-z ]+) until end of turn$/i.exec(t)) && KEYWORDS[(m[1] as string).toLowerCase()]) {
    return { effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: [KEYWORDS[(m[1] as string).toLowerCase()] as Keyword] }] };
  }
  if ((m = /^creatures you control get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))) return { effects: [{ k: 'pumpAll', power: Number(m[1]), toughness: Number(m[2]) }] };
  if (/^until end of turn, creatures you control gain trample and get \+X\/\+X, where X is the greatest power among creatures you control$/i.test(t)) {
    return { effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['trample'], byX: 1, xFrom: { of: 'greatestPower' } }] };
  }
  if ((m = /^target creature you control deals damage equal to its power to target (creature|creature or planeswalker) you don't control$/i.exec(t))) {
    return { target: m[1] === 'creature' ? 'opponentCreature' : 'opponentCreatureOrWalker', effects: [{ k: 'bite' }] };
  }
  if (/^destroy all tapped creatures$/i.test(t)) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', tapped: true } }] };
  if (/^each player draws a card$/i.test(t)) return { effects: [{ k: 'draw', n: 1 }, { k: 'oppDraw', n: 1 }] };
  if (/^draw X cards, then discard a card$/i.test(t)) return { effects: [{ k: 'draw', n: 0, byX: 1 }, { k: 'discard', n: 1 }] };
  if (/^destroy target nonland permanent an opponent controls$/i.test(t)) return { target: 'opponentNonland', effects: [{ k: 'destroy' }] };
  if ((m = /^investigate(?: (once|twice|two|three))?$/i.exec(t))) return { effects: [{ k: 'investigate', n: m[1] ? ({ once: 1, twice: 2 } as Record<string, number>)[m[1].toLowerCase()] ?? (num(m[1]) as number) : 1 }] };
  if ((m = /^lose (\d+) life$/i.exec(t))) return { effects: [{ k: 'lose', n: Number(m[1]), who: 'you' }] };
  if ((m = /^loses (\d+) life$/i.exec(t))) return { effects: [{ k: 'lose', n: Number(m[1]), who: 'target' }] };
  if ((m = /^you draw (a|an|one|two|three|four|\d+) cards?$/i.exec(t))) return { effects: [{ k: 'draw', n: num(m[1] as string) as number }] };
  if ((m = /^you and target opponent each draw (two|three|\d+) cards?$/i.exec(t))) {
    return { target: 'opponent', effects: [{ k: 'draw', n: num(m[1] as string) as number }, { k: 'draw', n: num(m[1] as string) as number, who: 'target' }] };
  }
  if ((m = /^each opponent draws (a|one|two|\d+) cards?$/i.exec(t))) return { effects: [{ k: 'oppDraw', n: num(m[1] as string) as number }] };
  if ((m = /^mill (a|one|two|three|four|\d+) cards?$/i.exec(t))) return { effects: [{ k: 'mill', n: num(m[1] as string) as number }] };
  if ((m = /^you may discard a card\. if you do, draw (two|three|a) cards?$/i.exec(t))) return { effects: [{ k: 'rummage', n: num(m[1] as string) as number }] };
  if (/^it deals damage equal to its power to any target$/i.test(t)) {
    const spec = targetPhrase('any target');
    if (spec && spec !== 'spell') return { target: spec, effects: [{ k: 'damage', n: 0, subjectPower: true }] };
  }
  if (/^Dragons you control get \+1\/\+0 until end of turn$/.test(t)) return { effects: [{ k: 'pumpAll', power: 1, toughness: 0, filter: { subtype: 'Dragon' } }] };
  if (/^each opponent sacrifices a creature(?: of their choice)?$/i.test(t) || /^each other player sacrifices a creature(?: of their choice)?$/i.test(t)) return { effects: [{ k: 'sacrifice', who: 'eachOpp' }] };
  if (/^each player sacrifices a creature(?: of their choice)?$/i.test(t)) return { effects: [{ k: 'sacrifice', who: 'each' }] };
  if (/^exile target player's graveyard$/i.test(t)) return { target: 'player', effects: [{ k: 'exileGraveyard' }] };
  if ((m = /^(?:~|it) deals (\d+) damage to each (non-([A-Z][a-z]+) )?creature$/.exec(t))) {
    return { effects: [{ k: 'sweep', n: Number(m[1]), ...(m[3] ? { filter: { notSubtype: m[3] } } : {}) }] };
  }
  if ((m = /^(?:~|it) deals X damage to any target, where X is the number of (.+)$/i.exec(t))) {
    const c = countPhrase(m[1] as string);
    const spec = targetPhrase('any target');
    if (c && spec && spec !== 'spell') return { target: spec, effects: [{ k: 'damage', n: 0, xFrom: c }] };
    return null;
  }
  if ((m = /^(?:~|it) deals X damage to each creature, where X is the number of (.+)$/i.exec(t))) {
    const c = countPhrase(m[1] as string);
    if (c) return { effects: [{ k: 'sweep', n: 0, xFrom: c }] };
    return null;
  }
  if ((m = /^destroy all creatures with mana value (\d+) or less$/i.exec(t))) return { effects: [{ k: 'destroyAll', filter: { type: 'creature', maxMv: Number(m[1]) } }] };
  if ((m = /^(?:~|it) deals X damage to (target creature or planeswalker|target creature) and you gain X life, where X is the number of (Swamps) you control$/i.exec(t))) {
    const c = countPhrase(`${m[2]} you control`);
    if (c) return { target: 'creature', effects: [{ k: 'damage', n: 0, xFrom: c }, { k: 'gain', n: 0, xFrom: c }] };
    return null;
  }
  if ((m = /^each opponent loses X life, where X is your devotion to (white|blue|black|red|green)$/i.exec(t))) {
    const color = ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' } as Record<string, Color>)[m[1]!.toLowerCase()] as Color;
    return { effects: [{ k: 'drain', n: 0, lost: true, xFrom: { of: 'devotion', color } }] };
  }
  if (/^you gain life equal to the life lost this way$/i.test(t)) return { effects: [] };
  if ((m = /^you draw X cards and lose X life, where X is the number of (.+)$/i.exec(t))) {
    const c = countPhrase(m[1] as string);
    if (c) return { effects: [{ k: 'draw', n: 0, xFrom: c }, { k: 'lose', n: 0, who: 'you', xFrom: c }] };
    return null;
  }
  if ((m = /^scry (\d+)$/i.exec(t))) return { effects: [{ k: 'scry', n: Number(m[1]) }] };
  // Draw
  if ((m = /^(?:you )?draw (a|an|one|two|three|four|\d+) cards?$/i.exec(t))) {
    return { effects: [{ k: 'draw', n: num(m[1] as string) as number }] };
  }
  if ((m = /^target player draws (a|one|two|three|\d+) cards?$/i.exec(t))) {
    return { target: 'player', effects: [{ k: 'draw', n: num(m[1] as string) as number, who: 'target' }] };
  }
  // Life
  if ((m = /^you gain (\d+) life$/i.exec(t))) return { effects: [{ k: 'gain', n: Number(m[1]) }] };
  if ((m = /^each opponent loses (\d+) life and you gain (\d+) life$/i.exec(t)) && m[1] === m[2]) {
    return { effects: [{ k: 'drain', n: Number(m[1]) }] };
  }
  if ((m = /^each opponent loses (\d+) life$/i.exec(t))) return { effects: [{ k: 'lose', n: Number(m[1]), who: 'eachOpp' }] };
  if ((m = /^you lose (\d+) life$/i.exec(t))) return { effects: [{ k: 'lose', n: Number(m[1]), who: 'you' }] };
  if ((m = /^that player loses (\d+) life$/i.exec(t))) return { effects: [{ k: 'lose', n: Number(m[1]), who: 'target' }] };
  if ((m = /^(target (?:opponent|player)) loses (\d+) life$/i.exec(t))) {
    const spec = targetPhrase(m[1] as string);
    if (spec) return { target: spec, effects: [{ k: 'lose', n: Number(m[2]), who: 'target' }] };
  }
  // Damage
  if ((m = /^(?:~|it) deals (\d+) damage to each opponent$/i.exec(t))) {
    return { effects: [{ k: 'lose', n: Number(m[1]), who: 'eachOpp' }] };
  }
  if ((m = /^(?:~|it) deals (\d+) damage to (.+)$/i.exec(t))) {
    const spec = targetPhrase(m[2] as string);
    if (spec && spec !== 'spell') return { target: spec, effects: [{ k: 'damage', n: Number(m[1]) }] };
    return null;
  }
  // X effects (amount chosen as X when the spell is cast)
  if ((m = /^(?:~|it) deals X damage to each opponent$/i.exec(t))) {
    return { effects: [{ k: 'lose', n: 0, byX: 1, who: 'eachOpp' }] };
  }
  if ((m = /^(?:~|it) deals X damage to (.+)$/i.exec(t))) {
    const spec = targetPhrase(m[1] as string);
    if (spec && spec !== 'spell') return { target: spec, effects: [{ k: 'damage', n: 0, byX: 1 }] };
    return null;
  }
  if (/^(?:you )?draw X cards?$/i.test(t)) return { effects: [{ k: 'draw', n: 0, byX: 1 }] };
  if (/^target player draws X cards?$/i.test(t)) return { target: 'player', effects: [{ k: 'draw', n: 0, byX: 1, who: 'target' }] };
  if (/^you gain X life$/i.test(t)) return { effects: [{ k: 'gain', n: 0, byX: 1 }] };
  if (/^each opponent loses X life$/i.test(t)) return { effects: [{ k: 'lose', n: 0, byX: 1, who: 'eachOpp' }] };
  if ((m = /^put X \+1\/\+1 counters on (~|target creature(?: you control)?)$/i.exec(t))) {
    const eff: Effect = { k: 'counters', n: 0, byX: 1 };
    return m[1] === '~' ? { effects: [eff] } : { target: targetPhrase(m[1] as string) as TargetSpec, effects: [eff] };
  }
  if ((m = /^create X (\d+)\/(\d+) ((?:(?:white|blue|black|red|green|colorless)(?:,? and |, | ))+)([A-Z][A-Za-z' -]*?) creature tokens?$/.exec(t))) {
    return { effects: [{ k: 'token', n: 0, byX: 1, power: Number(m[1]), toughness: Number(m[2]), name: m[4] as string, colors: [...(m[3] as string).matchAll(/white|blue|black|red|green/g)].map((c) => ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' })[c[0]] as Color) }] };
  }
  // Removal
  if ((m = /^destroy (target creature(?: an opponent controls| you don't control)?)$/i.exec(t))) {
    const spec = targetPhrase(m[1] as string);
    if (spec) return { target: spec, effects: [{ k: 'destroy' }] };
  }
  if ((m = /^destroy (target (?:artifact|enchantment|artifact or enchantment|creature or enchantment|nonartifact creature|creature with toughness 4 or greater|permanent|creature or planeswalker))$/i.exec(t))) {
    const spec = targetPhrase(m[1] as string);
    if (spec) return { target: spec, effects: [{ k: 'destroy' }] };
  }
  if ((m = /^exile (target (?:artifact|enchantment|artifact or enchantment|nonland permanent an opponent controls))$/i.exec(t))) {
    const spec = targetPhrase(m[1] as string);
    if (spec) return { target: spec, effects: [{ k: 'exile' }] };
  }
  if ((m = /^counter target (creature|noncreature) spell$/i.exec(t))) {
    return { target: m[1]!.toLowerCase() === 'creature' ? 'creatureSpell' : 'noncreatureSpell', effects: [{ k: 'counter' }] };
  }
  if (/^destroy all creatures(?:\. they can't be regenerated)?$/i.test(t)) return { effects: [{ k: 'wrath' }] };
  if (/^destroy all creatures\. they can't be regenerated$/i.test(t)) return { effects: [{ k: 'wrath' }] };
  if ((m = /^exile (target creature(?: an opponent controls| you don't control)?)$/i.exec(t))) {
    const spec = targetPhrase(m[1] as string);
    if (spec) return { target: spec, effects: [{ k: 'exile' }] };
  }
  if (/^its controller gains life equal to its power$/i.test(t)) return { effects: [{ k: 'exile', lifeToController: true }], merge: 'exile' };
  if (/^counter target spell$/i.test(t)) return { target: 'spell', effects: [{ k: 'counter' }] };
  if (/^return target creature to its owner's hand$/i.test(t)) return { target: 'creature', effects: [{ k: 'bounce' }] };
  if (/^return target creature an opponent controls to its owner's hand$/i.test(t)) {
    return { target: 'opponentCreature', effects: [{ k: 'bounce' }] };
  }
  if (/^return target creature card from your graveyard to the battlefield$/i.test(t)) {
    return { target: 'graveyardCreature', effects: [{ k: 'reanimate' }] };
  }
  if (/^return target creature card from your graveyard to your hand$/i.test(t)) {
    return { target: 'graveyardCreature', effects: [{ k: 'regrow' }] };
  }
  // Pump and counters
  if ((m = /^(~|target creature(?: you control)?) gets ([+-]\d+)\/([+-]\d+) until end of turn(.*)$/i.exec(t))) {
    const kws = grantedKeywords((m[4] as string).toLowerCase());
    if (kws) {
      const eff: Effect = { k: 'pump', power: Number(m[2]), toughness: Number(m[3]), ...(kws.length ? { keywords: kws } : {}) };
      return m[1] === '~' ? { effects: [eff] } : { target: targetPhrase(m[1] as string) as TargetSpec, effects: [eff] };
    }
  }
  if ((m = /^(~|target creature(?: you control)?) gains? ([a-z ]+?) until end of turn$/i.exec(t))) {
    const kws = grantedKeywords(` and gains ${m[2]}`.toLowerCase());
    if (kws?.length) {
      const eff: Effect = { k: 'pump', power: 0, toughness: 0, keywords: kws };
      return m[1] === '~' ? { effects: [eff] } : { target: targetPhrase(m[1] as string) as TargetSpec, effects: [eff] };
    }
  }
  if ((m = /^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on (~|target creature(?: you control)?)$/i.exec(t))) {
    const eff: Effect = { k: 'counters', n: num(m[1] as string) as number };
    return m[2] === '~' ? { effects: [eff] } : { target: targetPhrase(m[2] as string) as TargetSpec, effects: [eff] };
  }
  // Land search
  if (
    (m =
      /^search your library for (a|an|one|up to one|up to two|two|up to three|three) basic land cards?(?:, reveal (?:it|that card|them|those cards))?,? ?(?:then )?(?:put (?:it|that card|them|those cards) onto the battlefield tapped|put (?:one|one of them) onto the battlefield tapped and the other into your hand),? (?:then )?shuffle$/i.exec(
        t,
      ))
  ) {
    const word = (m[1] as string).replace('up to ', '');
    const n = num(word) as number;
    const split = /the other into your hand/i.test(t);
    return { effects: [{ k: 'ramp', n: split ? 1 : n, tapped: true, ...(split ? { toHand: 1 } : {}) }] };
  }
  if (
    (m =
      /^search your library for (a|up to one|up to two|two) ((?:plains|island|swamp|mountain|forest)(?:(?:,? or|,? and|,) (?:plains|island|swamp|mountain|forest))*) cards?(?:, reveal (?:it|them))?, put (?:it|them) onto the battlefield tapped,? (?:then )?shuffle$/i.exec(
        t,
      ))
  ) {
    const types = (m[2] as string).split(/,\s*(?:or\s+|and\s+)?|\s+or\s+|\s+and\s+/).map((x) => x.trim()).filter(Boolean).map((x) => x[0]!.toUpperCase() + x.slice(1));
    return { effects: [{ k: 'ramp', n: num((m[1] as string).replace('up to ', '')) as number, tapped: true, types }] };
  }
  if (/^put a \+1\/\+1 counter on each creature you control$/i.test(t)) return { effects: [{ k: 'countersAll', filter: { type: 'creature' } }] };
  // Tokens
  if ((m = /^create (a|one|two|three) tapped Vibranium tokens?(?: \(.*\))?$/i.exec(t))) return { effects: [{ k: 'vibranium', n: num(m[1] as string) as number }] };
  if ((m = /^create (a|an|one|two|three|four|five|\d+) treasure tokens?$/i.exec(t))) {
    return { effects: [{ k: 'treasure', n: num(m[1] as string) as number }] };
  }
  if (
    (m =
      /^[Cc]reate (a|an|one|two|three|four|five|six|eight|thirteen|\d+) (tapped )?(\d+)\/(\d+) ((?:(?:white|blue|black|red|green|colorless)(?:,? and |, | ))+)(artifact )?([A-Z][A-Za-z' -]*?)( artifact)? creature tokens?(?: with ([a-z, ]+?))?$/.exec(
        t,
      ))
  ) {
    const kws: Keyword[] = [];
    if (m[9]) {
      for (const part of (m[9] as string).split(/,\s*|\s+and\s+/)) {
        const k = KEYWORDS[part.trim()];
        if (!k) return null;
        kws.push(k);
      }
    }
    const colorMap: Record<string, Color> = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
    const colors = (m[5] as string).split(/,\s*|\s+and\s+/).map((x) => colorMap[x.trim().toLowerCase()]).filter((x): x is Color => !!x);
    return {
      effects: [
        {
          k: 'token',
          n: num(m[1] as string) as number,
          power: Number(m[3]),
          toughness: Number(m[4]),
          name: m[7] as string,
          colors,
          ...(m[2] ? { tapped: true } : {}),
          ...(m[6] || m[8] ? { artifact: true } : {}),
          ...(kws.length ? { keywords: kws } : {}),
        },
      ],
    };
  }
  return null;
}

/** Split a block of effect sentences and merge them into one ability, or null if any part fails. */
function parseEffects(text: string): Parsed | null {
  const half = halfText(text.trim()) ?? strixhavenEffect(text) ?? realityEffect(text) ?? mikuEffect(text) ?? tmntEffect(text) ?? quandrixEffect(text) ?? prismariEffect(text) ?? quantumEffect(text) ?? eldraziEffect(text) ?? blightEffect(text);
  if (half) return half;
  let w: RegExpExecArray | null;
  if ((w = /^look at the top (six|five|four|three|\d+) cards of your library\. you may reveal an artifact card from among them and put it into your hand\. put the rest on the bottom of your library in a random order\.?$/i.exec(text.trim()))) {
    return { effects: [{ k: 'digArtifact', n: num(w[1] as string) as number }] };
  }
  if (/^return target creature card from your graveyard to your hand\. if it's a zombie card, draw a card\.?$/i.test(text.trim())) {
    return { target: 'graveyardCreature', effects: [{ k: 'regrow', drawIf: 'Zombie' }] };
  }
  if (/^target opponent sacrifices a creature with the greatest power among creatures they control\. if the gift was promised, return target creature card from your graveyard to your hand\.?$/i.test(text.trim())) {
    return { target: 'opponent', effects: [{ k: 'sacrifice', who: 'target', greatest: true }, { k: 'regrowBest' }] };
  }
  if (/^each other player sacrifices a creature of their choice\. you create a 2\/2 black Zombie creature token for each creature sacrificed this way\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'sacrifice', who: 'eachOpp', zombies: true }] };
  }
  if (/^(?:continue the pilgrimage — )?sacrifice a creature\. if you do, draw a card, then you may put a creature card and\/or a land card from your hand onto the battlefield\.?$/i.test(text.trim())) return { effects: [{ k: 'pilgrimage' }] };
  if (/^(?:find another way — )?return one or two target permanent cards from your graveyard to your hand\.?$/i.test(text.trim())) return { target: 'graveyardPermanent', effects: [{ k: 'regrowPerm' }, { k: 'regrowPermUpTo', n: 1 }] };
  if (/^destroy target creature with power 4 or greater\.?$/i.test(text.trim())) return { target: 'powerCreature', effects: [{ k: 'destroy' }] };
  if (/^destroy target tapped creature\.?$/i.test(text.trim())) return { target: 'creature', targetFilter: { tapped: true }, effects: [{ k: 'destroy' }] };
  if (/^return target permanent to its owner's hand\.?$/i.test(text.trim())) return { target: 'permanent', effects: [{ k: 'bounce' }] };
  if (/^tap all creatures your opponents control\.?$/i.test(text.trim())) return { effects: [{ k: 'tapOppCreatures' }] };
  if (/^return target nonland permanent to its owner's hand\.?$/i.test(text.trim())) return { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'bounce' }] };
  if (/^return target instant or sorcery card from your graveyard to your hand\.?$/i.test(text.trim())) return { target: 'ownGraveyardCard', targetFilter: { typeAny: ['instant', 'sorcery'] }, effects: [{ k: 'regrow' }] };
  if (/^target creature you control deals damage equal to its power to target creature an opponent controls\.?$/i.test(text.trim())) return { target: 'opponentCreature', effects: [{ k: 'bite' }] };
  if (/^destroy target artifact and target enchantment\.?$/i.test(text.trim())) return { target: 'artifact', effects: [{ k: 'destroy' }, { k: 'destroyBestEnchantment' }] };
  if (/^put a \+1\/\+1 counter on each creature target player controls\.?$/i.test(text.trim())) return { target: 'player', effects: [{ k: 'countersPlayer' }] };
  if (/^goad target creature\.?$/i.test(text.trim())) return { target: 'creature', effects: [{ k: 'goad' }] };
  if (/^until end of turn, ~ becomes a legendary 4\/4 red Dragon creature with flying, indestructible, and haste\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'animate', power: 4, toughness: 4, types: ['Dragon'], colors: ['R'], keywords: ['flying', 'indestructible', 'haste'] }] };
  }
  if (/^you get an emblem with "at the beginning of your draw step, draw two additional cards" and "at the beginning of your end step, discard your hand\."\.?$/i.test(text.trim())) return { effects: [{ k: 'emblem', name: 'sarkhan' }] };
  if ((w = /^~ deals X damage to target creature (with|without) flying\.?$/i.exec(text.trim()))) return { target: w[1]!.toLowerCase() === 'with' ? 'flyingCreature' : 'nonflyingCreature', effects: [{ k: 'damage', n: 0, byX: 1 }] };
  if ((w = /^you may discard a card\. if you do, draw (a|two|three) cards?\.?$/i.exec(text.trim()))) return { effects: [{ k: 'rummage', n: num(w[1] as string) as number }] };
  if (/^target creature you control deals damage equal to its power to each other creature and each opponent\.?$/i.test(text.trim())) return { target: 'ownCreature', effects: [{ k: 'ignite' }] };
  if (/^the owner of target permanent shuffles it into their library, then reveals the top card of their library\. if it's a permanent card, they put it onto the battlefield\.?$/i.test(text.trim())) return { target: 'permanent', effects: [{ k: 'chaosWarp' }] };
  if (/^draw three cards\. then discard two cards unless you discard an artifact card\.?$/i.test(text.trim())) return { effects: [{ k: 'thirst' }] };
  if (/^return target creature card from your graveyard to the battlefield\. if it's an angel, put two \+1\/\+1 counters on it\.?$/i.test(text.trim())) {
    return { target: 'graveyardCreature', effects: [{ k: 'reanimate', counterIf: { subtype: 'Angel', n: 2 } }] };
  }
  if (/^create X 1\/2 green Spider creature tokens with reach, where X is the number of creatures attacking you\. prevent all combat damage that would be dealt this turn by non-Spider creatures\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'token', n: 0, xFrom: { of: 'attackingYou' }, power: 1, toughness: 2, name: 'Spider', colors: ['G'], keywords: ['reach'] }, { k: 'fogNon', subtype: 'Spider' }] };
  }
  if (/^for each creature your opponents control, create a 4\/4 green Phyrexian Beast creature token\. each of those tokens fights a different one of those creatures\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'predation' }] };
  }
  if (/^exile target card from a graveyard\. if it was a creature card, put a \+1\/\+1 counter on ~ and you gain 1 life\.?$/i.test(text.trim())) {
    return { target: 'graveyardCard', effects: [{ k: 'oozeEat' }] };
  }
  if (/^put a \+1\/\+1 counter on it\. it gains haste until end of turn\.?$/i.test(text.trim())) return { effects: [{ k: 'subjectBoost', counters: 1, haste: true }] };
  if (/^target creature you control deals damage equal to its power to target creature you don't control\. if the creature you control has trample, excess damage is dealt to that creature's controller instead\.?$/i.test(text.trim())) {
    return { target: 'opponentCreature', effects: [{ k: 'bite', trampleExcess: true }] };
  }
  if (/^look at the top six cards of your library\. you may reveal a creature card with mana value less than or equal to the number of lands you control from among them and put it onto the battlefield\. put the rest on the bottom(?: of your library)? in a random order\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'lootDig', n: 6 }] };
  }
  if (/^reveal cards from the top of your library until you reveal a land card\. put that card onto the battlefield tapped and the rest on the bottom of your library in a random order\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'landDig' }] };
  }
  if (/^each opponent draws a card, then you draw a card for each opponent who drew a card this way\.?$/i.test(text.trim())) {
    return { effects: [{ k: 'oppDraw', n: 1 }, { k: 'draw', n: 0, xFrom: { of: 'opponents' } }] };
  }
  // Exsanguinate: what is gained is what was lost (119.3).
  if ((/^each opponent loses X life\. you gain life equal to the life lost this way\.?$/i).test(text.trim())) return { effects: [{ k: 'drain', n: 0, byX: 1, lost: true }] };
  if (/^you may tap X untapped Myr you control\. if you do, ~ gets \+X\/\+0 until end of turn and deals X damage to the player or planeswalker it's attacking\.?$/i.test(text.trim())) return { effects: [{ k: 'tapMyr' }] };
  const sentences = text
    .split(/(?<=\.)\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (sentences.length === 0) return null;
  const out: Parsed = { effects: [] };
  for (const sentence of sentences) {
    // "Draw a card and you gain 1 life" -> two sentences.
    const parts = [sentence];
    let p = parseSentence(sentence);
    if (!p && / and /i.test(sentence)) {
      parts.length = 0;
      parts.push(...sentence.split(/ and /i));
      const subs = parts.map(parseSentence);
      if (subs.some((x) => !x)) return null;
      p = { effects: subs.flatMap((x) => (x as Parsed).effects), target: subs.find((x) => x?.target)?.target, ...(subs.find((x) => x?.target)?.targetFilter ? { targetFilter: subs.find((x) => x?.target)?.targetFilter } : {}) };
    }
    // "Scry 2, then draw a card" -> two sentences, when at most one half has a target.
    if (!p && /, then /i.test(sentence)) {
      const subs = sentence.split(/, then /i).map(parseSentence);
      if (subs.some((x) => !x) || subs.filter((x) => x?.target).length > 1) return null;
      const aimed = subs.find((x) => x?.target);
      p = { effects: subs.flatMap((x) => (x as Parsed).effects), target: aimed?.target, ...(aimed?.targetFilter ? { targetFilter: aimed.targetFilter } : {}) };
    }
    if (!p) return null;
    if (p.target) {
      if (out.target && out.target !== p.target) return null;
      out.target = p.target;
      if (p.targetFilter) out.targetFilter = p.targetFilter;
    }
    if (p.optional) out.optional = true;
    if (p.merge) {
      const prev = out.effects[out.effects.length - 1];
      if (!prev || prev.k !== p.merge) return null;
      out.effects[out.effects.length - 1] = { ...prev, lifeToController: true } as Effect;
    } else out.effects.push(...p.effects);
  }
  return out.effects.length ? out : null;
}

// ---------------------------------------------------------------------------
// Whole cards
// ---------------------------------------------------------------------------

const TRIGGERS: [RegExp, TriggerOn][] = [
  [/^when you unlock this door, ?/i, 'unlock'],
  [/^when(?:ever)? ~ enters(?: the battlefield)?(?: under your control)?, ?/i, 'etb'],
  [/^when ~ dies, ?/i, 'dies'],
  [/^when ~ is put into a graveyard from the battlefield, ?/i, 'leavesToGy'],
  [/^when ~ is put into exile from the battlefield, ?/i, 'leavesToExile'],
  [/^whenever ~ attacks, ?/i, 'attacks'],
  [/^at the beginning of your upkeep, ?/i, 'upkeep'],
  [/^whenever a land you control enters(?: the battlefield)?, ?/i, 'landfall'],
  [/^whenever a land enters(?: the battlefield)? under your control, ?/i, 'landfall'],
  [/^whenever another creature enters(?: the battlefield)? under your control, ?/i, 'creatureEtb'],
  [/^whenever another creature you control enters(?: the battlefield)?, ?/i, 'creatureEtb'],
  [/^whenever you draw a card, ?/i, 'youDraw'],
  [/^whenever an opponent draws a card, ?/i, 'oppDraw'],
  [/^whenever (?:a|another) creature dies, ?/i, 'anyDies'],
  [/^whenever ~ or another creature dies, ?/i, 'anyDies'],
];

interface TriggerHead {
  trig: Omit<Trigger, 'effects' | 'target'>;
  rest: string;
}

/** Richer trigger lines: type filters, cast and combat-damage triggers, conditional upkeeps. */
function parseTriggerHead(line: string): TriggerHead | null {
  let m: RegExpExecArray | null;
  if ((m = /^[Ww]henever (~ or another|another|a) creature you control dies, ?/.exec(line))) return { trig: { on: 'anyDies', yours: true, ...(m[1] === 'another' ? { notSelf: true } : {}) }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you cast an instant or sorcery spell, ?/.exec(line))) return { trig: { on: 'cast', filter: { typeAny: ['instant', 'sorcery'] } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you cast or copy an instant or sorcery spell, ?/.exec(line))) return { trig: { on: 'cast', filter: { typeAny: ['instant', 'sorcery'] }, magecraft: true }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you cast an Aura, Equipment, or Vehicle spell, ?/.exec(line))) return { trig: { on: 'cast', filter: { subtypeAny: ['Aura', 'Equipment', 'Vehicle'] } }, rest: line.slice(m[0].length) };
  const SUB = '([A-Z][a-z]+)';
  if ((m = /^[Aa]t the beginning of your upkeep, if you control (six|seven|five) or more lands, ?/.exec(line))) {
    return { trig: { on: 'upkeep', cond: { lands: ({ five: 5, six: 6, seven: 7 } as Record<string, number>)[m[1] as string] } }, rest: line.slice(m[0].length) };
  }
  if (/^[Ww]henever a creature you control enters, ?/.test(line)) {
    return { trig: { on: 'creatureEtb', includeSelf: true }, rest: line.replace(/^[Ww]henever a creature you control enters, ?/, '') };
  }
  if ((m = /^[Ww]henever you cast a creature spell, ?/.exec(line))) return { trig: { on: 'cast', filter: { type: 'creature' } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever ~ or another Dragon you control enters(?: the battlefield)?, ?/.exec(line))) {
    return { trig: { on: 'creatureEtb', filter: { subtype: 'Dragon' }, includeSelf: true }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever a Dragon you control attacks, ?/.exec(line))) {
    return { trig: { on: 'creatureAttacks', filter: { subtype: 'Dragon' } }, rest: line.slice(m[0].length) };
  }
  // Whenever a/another <Type> you control enters
  if ((m = new RegExp(`^[Ww]henever (an?|another) (nontoken )?${SUB} you control enters(?: the battlefield)?, ?`).exec(line))) {
    return { trig: { on: /^(?:Equipment|Aura|Forest|Plains|Island|Swamp|Mountain|Desert)$/.test(m[3] as string) ? 'permanentEtb' : 'creatureEtb', filter: { subtype: m[3] as string, ...(m[2] ? { nontoken: true } : {}) }, ...(m[1] === 'another' ? {} : { includeSelf: true }) }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever (an?|another) (nontoken )?creature you control with power (\d+) or greater enters(?: the battlefield)?, ?/.exec(line))) {
    return { trig: { on: 'creatureEtb', filter: { minPower: Number(m[3]), ...(m[2] ? { nontoken: true } : {}) }, ...(m[1] === 'another' ? {} : { includeSelf: true }) }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever another nontoken creature you control enters, ?/.exec(line))) {
    return { trig: { on: 'creatureEtb', filter: { nontoken: true } }, rest: line.slice(m[0].length) };
  }
  // dies
  if ((m = new RegExp(`^[Ww]henever (~ or )?(an?|another) (nontoken )?${SUB} you control dies, ?`).exec(line))) {
    return { trig: { on: 'anyDies', yours: true, filter: { subtype: m[4] as string, ...(m[3] ? { nontoken: true } : {}) } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever (~ or )?(?:a|another) nontoken creature you control dies, ?/.exec(line))) {
    return { trig: { on: 'anyDies', yours: true, filter: { nontoken: true } }, rest: line.slice(m[0].length) };
  }
  if ((m = new RegExp(`^[Ww]henever ~ or another ${SUB} dies, ?`).exec(line))) {
    return { trig: { on: 'anyDies', filter: { subtype: m[1] as string } }, rest: line.slice(m[0].length) };
  }
  // cast
  if ((m = /^[Ww]henever you cast (?:a|an) (creature|artifact|noncreature|enchantment) spell with mana value (\d+) or greater, ?/.exec(line))) {
    const f: CardFilter = m[1] === 'noncreature' ? { notType: 'creature' } : m[1] === 'artifact' ? { artifact: true } : { type: m[1] as CardType };
    return { trig: { on: 'cast', filter: f, minSpellMv: Number(m[2]) }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever you cast (?:a|an) (creature|artifact|noncreature|enchantment) spell, ?/.exec(line))) {
    const f: CardFilter = m[1] === 'noncreature' ? { notType: 'creature' } : m[1] === 'artifact' ? { artifact: true } : { type: m[1] as CardType };
    return { trig: { on: 'cast', filter: f }, rest: line.slice(m[0].length) };
  }
  if ((m = new RegExp(`^[Ww]henever you cast an? ${SUB} spell, ?`).exec(line))) {
    return { trig: { on: 'cast', filter: { subtype: m[1] as string } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever you cast a creature spell of the chosen type, ?/.exec(line))) {
    return { trig: { on: 'cast', filter: { type: 'creature', chosen: 'type' } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever an opponent casts a spell, ?/.exec(line))) return { trig: { on: 'cast', who: 'opp' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever a player casts a spell, ?/.exec(line))) return { trig: { on: 'cast', who: 'any' }, rest: line.slice(m[0].length) };
  // combat damage
  if ((m = /^[Ww]henever ~ deals combat damage to a player, ?/.exec(line))) return { trig: { on: 'combatDamage', self: true }, rest: line.slice(m[0].length) };
  if ((m = new RegExp(`^[Ww]henever an? ${SUB} you control deals combat damage to a player, ?`).exec(line))) {
    return { trig: { on: 'combatDamage', filter: { subtype: m[1] as string } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever ~ deals combat damage to a player or planeswalker, ?/.exec(line))) return { trig: { on: 'combatDamage', self: true, orWalker: true }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever a creature you control deals combat damage to a player, ?/.exec(line))) {
    return { trig: { on: 'combatDamage', filter: { type: 'creature' } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever a creature you control with (counters|a \+1\/\+1 counter) on it deals combat damage to a player, ?/.exec(line))) {
    return { trig: { on: 'combatDamage', filter: { type: 'creature', counters: m[1] === 'counters' ? 'any' : 'plus' } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever you cast a spell, ?/.exec(line))) return { trig: { on: 'cast' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you attack, ?/.exec(line))) return { trig: { on: 'youAttack' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you sacrifice an? ([A-Z][a-z]+), ?/.exec(line))) return { trig: { on: 'youSacrifice', filter: { subtype: m[1] as string } }, rest: line.slice(m[0].length) };
  if ((m = /^[Aa]t the beginning of each end step, if you put a counter on a creature this turn, ?/.exec(line))) {
    return { trig: { on: 'endStep', who: 'any', cond: { putCounter: true } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever an artifact creature you control deals combat damage to a player, ?/.exec(line))) {
    return { trig: { on: 'combatDamage', filter: { artifact: true } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever you cast a colorless spell, ?/.exec(line))) return { trig: { on: 'cast', filter: { colorless: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you draw your second card each turn, ?/.exec(line))) return { trig: { on: 'youDraw', cond: { secondDraw: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever one or more artifact creatures you control deal combat damage to a player, ?/.exec(line))) {
    return { trig: { on: 'combatDamage', filter: { type: 'creature', artifact: true }, once: true }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever equipped creature attacks, ?/.exec(line))) return { trig: { on: 'equippedAttacks' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever ~ or another artifact you control enters, ?/.exec(line))) {
    return { trig: { on: 'permanentEtb', filter: { artifact: true }, includeSelf: true }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Aa]t the beginning of your upkeep, if you control the artifact with the greatest mana value or tied for the greatest mana value, ?/.exec(line))) {
    return { trig: { on: 'upkeep', cond: { greatestArtifact: true } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever ~ or another black creature you control enters, ?/.exec(line))) {
    return { trig: { on: 'creatureEtb', filter: { color: 'B' }, includeSelf: true }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever ~ or another Zombie enters, ?/.exec(line))) {
    return { trig: { on: 'anyEtb', filter: { subtype: 'Zombie' }, includeSelf: true }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever a creature attacks you or a planeswalker you control, ?/.exec(line))) {
    return { trig: { on: 'attackedYou' }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Aa]t the beginning of your upkeep, if you have four or more creature cards in your graveyard, ?/.exec(line))) {
    return { trig: { on: 'upkeep', cond: { gyCreatures: 4 } }, rest: line.slice(m[0].length) };
  }
  // turn structure with an intervening if
  if ((m = /^[Aa]t the beginning of your upkeep, if you control (a creature with power (\d+) or greater|an artifact), ?/.exec(line))) {
    return { trig: { on: 'upkeep', cond: m[2] ? { hasCreatureWithPower: Number(m[2]) } : { hasArtifact: true } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Aa]t the beginning of your upkeep, if you're the monarch, ?/.exec(line))) return { trig: { on: 'upkeep', cond: { monarch: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Aa]t the beginning of your end step, ?/.exec(line))) return { trig: { on: 'endStep' }, rest: line.slice(m[0].length) };
  // Tramplesaurus Rex
  if ((m = /^[Ww]henever ~ attacks while you don't control another Dinosaur, ?/.exec(line))) return { trig: { on: 'attacks', cond: { noOtherSubtype: 'Dinosaur' } }, rest: line.slice(m[0].length) };
  if ((m = /^[Aa]t the beginning of combat on your turn, if creatures you control have total power (\d+) or greater, ?/.exec(line))) {
    return { trig: { on: 'combatStart', cond: { totalPower: Number(m[1]) } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Aa]t the beginning of each combat, ?/.exec(line))) return { trig: { on: 'combatStart', who: 'any' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever ~ or another creature you control enters(?: the battlefield)?, ?/.exec(line))) return { trig: { on: 'creatureEtb', includeSelf: true }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]hen ~ enters, if the gift was promised, ?/.exec(line))) return { trig: { on: 'etb', cond: { kicked: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]hen ~ enters, if you control a creature with power (\d+) or greater, ?/.exec(line))) return { trig: { on: 'etb', cond: { hasCreatureWithPower: Number(m[1]) } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever an opponent casts an instant or sorcery spell, ?/.exec(line))) return { trig: { on: 'cast', who: 'opp', filter: { typeAny: ['instant', 'sorcery'] } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever ~ blocks, ?/.exec(line))) return { trig: { on: 'blocks' }, rest: line.slice(m[0].length) };
  // Angels
  if ((m = /^[Ww]henever you gain life for the first time each turn, ?/.exec(line))) return { trig: { on: 'youGainLife', cond: { firstGain: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you gain life, ?/.exec(line))) return { trig: { on: 'youGainLife' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you put one or more \+1\/\+1 counters on ~, ?/.exec(line))) return { trig: { on: 'countersAdded' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever ~ is dealt damage, ?/.exec(line))) return { trig: { on: 'dealtDamage' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever another permanent you control leaves the battlefield, if it had counters on it, ?/.exec(line))) {
    return { trig: { on: 'permLeaves', cond: { hadCounters: true } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]henever another Angel or Cleric you control enters(?: the battlefield)?, ?/.exec(line))) {
    return { trig: { on: 'creatureEtb', filter: { subtypeAny: ['Angel', 'Cleric'] } }, rest: line.slice(m[0].length) };
  }
  if ((m = /^[Ww]hen ~ enters, if an opponent has more life than you, ?/.exec(line))) return { trig: { on: 'etb', cond: { oppMoreLife: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]hen ~ enters, if an opponent controls more creatures than you, ?/.exec(line))) return { trig: { on: 'etb', cond: { oppMoreCreatures: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]hen ~ enters, if an opponent controls more lands than you, ?/.exec(line))) return { trig: { on: 'etb', cond: { oppMoreLands: true } }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever you attack with two or more creatures, ?/.exec(line))) return { trig: { on: 'youAttack2' }, rest: line.slice(m[0].length) };
  if ((m = /^[Ww]henever another player attacks with two or more creatures, ?/.exec(line))) return { trig: { on: 'otherAttack2' }, rest: line.slice(m[0].length) };
  return null;
}

/** "You may pay {1}. If you do, draw a card." -> the cost and the effect text. */
function splitPay(raw: string): { pay?: Cost; body: string; kicked?: boolean } {
  const kc = /^if (?:he|she|it) was kicked, (.+)$/i.exec(raw.trim());
  if (kc) return { ...splitPay(kc[1] as string), kicked: true };
  const body = raw;
  const m = /^you may pay ((?:\{[^}]+\})+)\. if you do, (.+)$/i.exec(body.trim());
  if (!m) return { body };
  const c = parseManaCost(m[1] as string);
  if (c.approx || c.hasX) return { body };
  return { pay: c.cost, body: m[2] as string };
}

function normalizeLines(raw: RawCard): string[] {
  const text = raw.text ?? '';
  const shortName = raw.name.split(',')[0] as string;
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // "Batroc the Leaper" is called "Batroc" in its text.
  const epithet = / and the [A-Z]/.test(shortName) ? shortName.split(' and the ')[0] as string : / the [A-Z]/.test(shortName) ? shortName.split(' the ')[0] as string : '';
  const names = [raw.name, shortName, ...(epithet && new RegExp(`\\b${epithet}\\b(?! the)`).test(text) ? [epithet] : [])].filter((x, i, a) => x && a.indexOf(x) === i);
  const lines: string[] = [];
  for (let line of text.split('\n')) {
    line = line.replace(/\s*\([^)]*\)/g, '').replace(/\u2212/g, '-').trim();
    // Regeneration doesn't exist in the engine, so "It can't be regenerated." changes nothing.
    line = line.replace(/ (?:It|They) can't be regenerated\.$/, '');
    for (const n of names) line = line.replace(new RegExp(esc(n), 'g'), '~');
    line = line.replace(/\bthis (creature|artifact|enchantment|permanent|land|spell|card|vehicle|equipment|aura|spacecraft)\b/gi, '~');
    // Ability words ("Landfall — ") are only labels.
    line = line.replace(/^[A-Z][A-Za-z']*(?: [A-Za-z']+){0,3} — (?!choose)/, (m) => (/^(Choose|Sagas?|Boast)/.test(m) ? m : ''));
    const leaves = /^(?:When|Whenever) ~ enters(?: the battlefield)? or is put into a graveyard from the battlefield, (.+)$/.exec(line);
    if (leaves) {
      lines.push(`When ~ enters, ${leaves[1]}`, `When ~ is put into a graveyard from the battlefield, ${leaves[1]}`);
      continue;
    }
    const dx = /^When ~ dies or is put into exile from the battlefield, (.+)$/.exec(line);
    if (dx) {
      lines.push(`When ~ dies, ${dx[1]}`, `When ~ is put into exile from the battlefield, ${dx[1]}`);
      continue;
    }
    const both = /^(?:When|Whenever) ~ enters(?: the battlefield)? or attacks, (.+)$/.exec(line);
    if (both) {
      lines.push(`When ~ enters, ${both[1]}`, `Whenever ~ attacks, ${both[1]}`);
      continue;
    }
    if (line) lines.push(line);
  }
  return lines;
}

function manaFromEffect(effectText: string): ManaSource | null {
  let m: RegExpExecArray | null;
  if ((m = /^Add ((?:\{[WUBRGC]\})+)\.?$/.exec(effectText))) {
    const syms = (m[1] as string).match(/\{([WUBRGC])\}/g) as string[];
    const kinds = new Set(syms.map((x) => x[1]));
    if (kinds.size !== 1) return null;
    const k = [...kinds][0] as string;
    return { colors: k === 'C' ? [] : [k as Color], amount: syms.length };
  }
  if ((m = /^Add \{([WUBRG])\} or \{([WUBRG])\}\.?$/.exec(effectText))) {
    return { colors: [m[1] as Color, m[2] as Color], amount: 1 };
  }
  if ((m = /^Add \{([WUBRG])\}, \{([WUBRG])\}, or \{([WUBRG])\}\.?$/.exec(effectText))) {
    return { colors: [m[1] as Color, m[2] as Color, m[3] as Color], amount: 1 };
  }
  if ((m = /^Add \{([WUBRG])\}, \{([WUBRG])\}, \{([WUBRG])\}, or \{([WUBRG])\}\.?$/.exec(effectText))) {
    return { colors: [m[1] as Color, m[2] as Color, m[3] as Color, m[4] as Color], amount: 1 };
  }
  if (/^Add one mana of any color\.?$/i.test(effectText)) return { colors: [], any: true, amount: 1 };
  if (/^Add one mana of any color\. When you next cast a creature spell this turn, that creature enters with two additional \+1\/\+1 counters on it\.?$/i.test(effectText)) return { colors: [], any: true, amount: 1, grandSummon: true };
  if (/^Add one mana of any color\. If you control a creature with power 4 or greater, add two mana of any one color instead\.?$/i.test(effectText)) return { colors: [], any: true, amount: 1, bonusIf: { power: 4, amount: 2 } };
  if (/^Add one mana of the chosen colou?r\.?$/i.test(effectText)) return { colors: [], amount: 1, chosen: true };
  if (/^Add one mana of any color in your commander's color identity\.?$/i.test(effectText)) {
    return { colors: [], any: true, amount: 1 };
  }
  return null;
}

interface CostInfo {
  tap: boolean;
  sac: boolean;
  mana: Cost | null;
  extras: Partial<Pick<NonNullable<CardDef['activated']>[number], 'xCost' | 'sacArtifacts' | 'tapArtifacts' | 'payLifeIdentity' | 'addCharge' | 'removeCharge' | 'returnArtifact' | 'sacCreature' | 'discard' | 'tapFilter' | 'removeCounter' | 'removeCounterFrom'>>;
}

const COUNT_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };

/** Sagas without read ahead whose chapters are all supported: they start at chapter I. */
const PLAIN_SAGAS = new Set(['Kang Dynasty', 'Age of Ultron', 'Unification', 'Balance of Terror', 'Sins of the Father', 'The Best of Both Worlds', 'Song of Freyalise', 'Binding the Old Gods']);

/** Omen halves (MTGJSON deck files carry only the creature face): cast from hand as a sorcery, then shuffled into the library. */
const OMENS: Record<string, CardDef> = {
  'Stormshriek Feral // Flush Out': {
    id: 'omen:Flush Out', name: 'Flush Out', type: 'sorcery', typeLine: 'Sorcery — Omen', cost: { generic: 1, R: 1 }, power: 0, toughness: 0, colors: ['R'], omenFace: true,
    text: "Discard a card. If you do, draw two cards. (Then shuffle this card into its owner's library.)",
    spell: { effects: [{ k: 'rummage', n: 2, must: true }] },
  },
  'Whirlwing Stormbrood // Dynamic Soar': {
    id: 'omen:Dynamic Soar', name: 'Dynamic Soar', type: 'sorcery', typeLine: 'Sorcery — Omen', cost: { generic: 2, G: 1 }, power: 0, toughness: 0, colors: ['G'], omenFace: true,
    text: "Put three +1/+1 counters on target creature you control. (Then shuffle this card into its owner's library.)",
    spell: { target: 'ownCreature', effects: [{ k: 'counters', n: 3 }] },
  },
  // Adventures: the instant half is cast from hand, then the card goes to exile and the creature can be cast from there.
  'Murderous Rider // Swift End': {
    id: 'adventure:Swift End', name: 'Swift End', type: 'instant', typeLine: 'Instant — Adventure', cost: { generic: 1, B: 2 }, power: 0, toughness: 0, colors: ['B'], omenFace: true, adventure: true,
    text: 'Destroy target creature or planeswalker. You lose 2 life. (Then exile this card. You may cast the creature later from exile.)',
    spell: { target: 'creatureOrWalker', effects: [{ k: 'destroy' }, { k: 'lose', who: 'you', n: 2 }] },
  },
  'Hypnotic Sprite // Mesmeric Glare': {
    id: 'adventure:Mesmeric Glare', name: 'Mesmeric Glare', type: 'instant', typeLine: 'Instant — Adventure', cost: { generic: 2, U: 1 }, power: 0, toughness: 0, colors: ['U'], omenFace: true, adventure: true,
    text: 'Counter target spell with mana value 3 or less. (Then exile this card. You may cast the creature later from exile.)',
    spell: { target: 'spell', targetFilter: { maxMv: 3 }, effects: [{ k: 'counter' }] },
  },
  "Hildibrand Manderville // Gentleman's Rise": {
    id: "adventure:Gentleman's Rise", name: "Gentleman's Rise", type: 'instant', typeLine: 'Instant — Adventure', cost: { generic: 2, B: 1 }, power: 0, toughness: 0, colors: ['B'], omenFace: true, adventure: true,
    text: 'Create a 2/2 black Zombie creature token. (Then exile this card. You may cast the creature later from exile.)',
    spell: { effects: [{ k: 'token', n: 1, power: 2, toughness: 2, name: 'Zombie', colors: ['B'] }] },
  },
};

function costLabel(c: Cost): string {
  return `${c.generic ? `{${c.generic}}` : ''}${(['W', 'U', 'B', 'R', 'G', 'C'] as const).map((k) => `{${k}}`.repeat(c[k] ?? 0)).join('')}`;
}

function costTokens(cost: string): CostInfo | null {
  const parts = cost.split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  let tap = false;
  let sac = false;
  const extras: CostInfo['extras'] = {};
  const symbols: string[] = [];
  for (const p of parts) {
    let m: RegExpExecArray | null;
    if (p === 'Sacrifice ~') {
      sac = true;
      continue;
    }
    if ((m = /^Sacrifice (an?|two|three) artifacts?$/.exec(p))) {
      extras.sacArtifacts = COUNT_WORDS[m[1] as string] as number;
      continue;
    }
    if ((m = /^Tap (an?|two|three) untapped artifacts? you control$/.exec(p))) {
      extras.tapArtifacts = COUNT_WORDS[m[1] as string] as number;
      continue;
    }
    if ((m = /^Sacrifice (a|another) (black )?creature$/.exec(p))) {
      extras.sacCreature = { other: m[1] === 'another', ...(m[2] ? { filter: { color: 'B' as Color } } : {}) };
      continue;
    }
    if (/^Sacrifice another Vampire or Zombie$/.test(p)) {
      extras.sacCreature = { other: true, filter: { subtypeAny: ['Vampire', 'Zombie'] } };
      continue;
    }
    if ((m = /^Discard (a|two) cards?$/.exec(p))) {
      extras.discard = COUNT_WORDS[m[1] as string] as number;
      continue;
    }
    if ((m = /^Tap (a|two|three|four) untapped ([A-Z][a-z]+)s you control$/.exec(p))) {
      extras.tapFilter = { n: COUNT_WORDS[m[1] as string] as number, filter: { type: 'creature', subtype: singular(m[2] as string) } };
      continue;
    }
    if (/^Pay life equal to the number of colors in your commanders' color identity$/.test(p)) {
      extras.payLifeIdentity = true;
      continue;
    }
    if (/^Sacrifice a Desert$/.test(p)) {
      sac = true;
      continue;
    }
    if ((m = /^Remove a counter from a (nonland )?permanent you control$/.exec(p))) {
      extras.removeCounterFrom = m[1] ? 'nonland' : 'any';
      continue;
    }
    if (/^Remove a (?:page|gold) counter from ~$/.test(p)) {
      extras.removeCharge = 1;
      continue;
    }
    if (/^Remove a \+1\/\+1 counter from ~$/.test(p)) {
      extras.removeCounter = true;
      continue;
    }
    if (/^Put a page counter on ~$/.test(p)) {
      extras.addCharge = 1;
      continue;
    }
    if (/^Return an artifact you control to its owner's hand$/.test(p)) {
      extras.returnArtifact = true;
      continue;
    }
    const syms = p.match(/^(?:\{[^}]+\})+$/) ? p.match(/\{[^}]+\}/g) : null;
    if (!syms) return null;
    for (const s of syms) {
      if (s === '{T}') tap = true;
      else symbols.push(s);
    }
  }
  const { cost: mana, approx, hasX, xCount } = parseManaCost(symbols.join(''));
  if (approx || (hasX && xCount !== 1)) return null;
  if (hasX) extras.xCost = true;
  const empty = mana.generic === 0 && !mana.hybrid && !mana.C && COLORS.every((c) => !mana[c]);
  return { tap, sac, mana: empty ? null : mana, extras };
}

type Grants = NonNullable<CardDef['grants']>;

/** "gets +2/+2 and has flying", "can't attack or block": what an Aura or Equipment gives, or null. */
function parseGrants(rest: string): Grants | null {
  let r = rest.trim().replace(/\.$/, '');
  const g: Grants = {};
  let m: RegExpExecArray | null;
  if (/^loses all abilities and is a green Elk creature with base power and toughness 3\/3$/.test(r)) return { blank: [3, 3], remake: { color: 'G', subtype: 'Elk', creature: true } };
  if ((m = /^gets \+X\/\+X, where X is the greatest mana value among your commanders$/.exec(r))) {
    return { perCount: { count: { of: 'commanderMv' }, power: 1, toughness: 1 } };
  }
  if ((m = /^has base power and toughness (\d+)\/(\d+) and can't be blocked by creatures with power (\d+) or less$/.exec(r))) {
    return { basePT: [Number(m[1]), Number(m[2])], minBlockerPower: Number(m[3]) + 1 };
  }
  if ((m = /^gets ([+-]\d+)\/([+-]\d+) for each color among permanents you control$/.exec(r))) {
    return { perCount: { count: { of: 'colorsAmong' }, power: Number(m[1]), toughness: Number(m[2]) } };
  }
  if ((m = /,? and "\{T\}: Add \{([WUBRG])\}\.?"$/.exec(r))) {
    g.mana = m[1] as Color;
    r = r.slice(0, m.index);
  }
  if ((m = /^(gets [+-]\d+\/[+-]\d+) and loses ([a-z ]+)$/.exec(r)) && KEYWORDS[m[2] as string]) {
    g.loseKeywords = [KEYWORDS[m[2] as string] as Keyword];
    r = m[1] as string;
  }
  if ((m = /,?\s*(?:and )?is an? ([A-Z][a-z]+) in addition to its other types$/.exec(r))) {
    g.addSubtype = m[1] as string;
    r = r.slice(0, m.index);
  }
  while (r) {
    if ((m = /^gets ([+-]\d+)\/([+-]\d+)(?:,? and |, |$)/.exec(r))) {
      g.power = (g.power ?? 0) + Number(m[1]);
      g.toughness = (g.toughness ?? 0) + Number(m[2]);
    } else if ((m = /^gets ([+-]\d+)\/([+-]\d+) for each (artifact and\/or enchantment|artifact|creature) you control(?:,? and |, |$)/.exec(r))) {
      const filter: CardFilter = m[3] === 'artifact' ? { artifact: true } : m[3] === 'creature' ? { type: 'creature' } : { artifactOrEnchantment: true };
      g.perCount = { count: { of: 'permanents', filter }, power: Number(m[1]), toughness: Number(m[2]) };
    } else if ((m = /^can't attack or block(?:,? and |, |$)/.exec(r))) {
      g.cantAttack = true;
      g.cantBlock = true;
    } else if ((m = /^can't attack(?:,? and |, |$)/.exec(r))) {
      g.cantAttack = true;
    } else if ((m = /^can't block(?:,? and |, |$)/.exec(r))) {
      g.cantBlock = true;
    } else if ((m = /^(?:has|have|gains?) ([a-z ,]+)$/.exec(r))) {
      const kws: Keyword[] = [];
      for (const part of (m[1] as string).split(/,\s*(?:and\s+)?|\s+and\s+/)) {
        const k = KEYWORDS[part.trim()];
        if (!k) return null;
        kws.push(k);
      }
      g.keywords = [...(g.keywords ?? []), ...kws];
    } else return null;
    r = r.slice(m[0].length);
  }
  return Object.keys(g).length ? g : null;
}

const ATTACH_SPEC: Record<string, TargetSpec> = {
  'enchant creature': 'creature',
  'enchant creature you control': 'ownCreature',
  'enchant creature an opponent controls': 'opponentCreature',
  "enchant creature you don't control": 'opponentCreature',
};

/** Effects that are the whole of a "you may": the player is asked first (goal 'mayDo'), on any card whose text says so. */
const MAY_KINDS: [kind: Effect['k'], text: RegExp][] = [
  ['titanDraw', /you may draw/i],
  ['exileDiscarded', /you may exile/i],
  ['redrawHand', /you may/i],
  ['animateSelf', /you may have/i],
  ['fantasticar', /you may sacrifice/i],
  ['attachToSubject', /you may attach/i],
  ['returnAttacking', /you may return/i],
  ['furiousRise', /you may exile/i],
  ['beholdTreasure', /you may behold/i],
  ['libraryThird', /you may put/i],
  ['tutorName', /you may search/i],
  ['topLandIn', /you may put/i],
  ['topToHand', /you may reveal/i],
  ['uriangerLook', /you may exile/i],
  ['enchantPlayer', /you may attach/i],
  ['belanna', /you may reveal/i],
];

/** "You may draw a card" and "you may put a +1/+1 counter on ~" as a trigger of their own: cards whose only optional part that is. */
const MAY_CARDS: Record<string, { k: Effect['k']; may: true | 'all' | 'target'; who?: 'target'; once?: true }> = {
  Drumhunter: { k: 'draw', may: true },
  'Bred for the Hunt': { k: 'draw', may: true },
  'Reconnaissance Mission': { k: 'draw', may: true },
  'Temur Ascendancy': { k: 'draw', may: true },
  'Cosmic Crucible': { k: 'copySpell', may: true, once: true },
  'Fathom Mage': { k: 'draw', may: true },
  "Garruk's Packleader": { k: 'draw', may: true },
  'Puresteel Paladin': { k: 'draw', may: true },
  'Solemn Simulacrum': { k: 'draw', may: true },
  'Mister Fantastic, Reed Richards': { k: 'draw', may: true },
  'Mask of Memory': { k: 'draw', may: 'all' },
  'Tataru Taru': { k: 'draw', may: 'target', who: 'target' },
  'Forgotten Ancient': { k: 'counters', may: true },
  'Taurean Mauler': { k: 'counters', may: true },
  'Captain Marvel, Apex Avenger': { k: 'countersSelfX', may: true },
  'Baron Strucker, HYDRA Overlord': { k: 'connive', may: true, once: true },
  "Tidus, Yuna's Guardian": { k: 'draw', may: 'all', once: true },
};

/** Printed choices and targets the text rules above simplify: "you may", optional targets, second targets, planeswalkers. */
function playerChoices(name: string, text: string, def: Compiled['def'], triggers: Trigger[], activated: Activated[]): void {
  const all = [...triggers, ...activated];
  for (const ab of all) for (const e of ab.effects) if (MAY_KINDS.some(([k, re]) => e.k === k && re.test(text))) e.may = true;
  // Partner with: target player may put the partner into their hand.
  for (const ab of triggers) for (const e of ab.effects) if (e.k === 'partnerWith') {
    e.may = 'target';
    ab.target = 'player';
  }
  const own = MAY_CARDS[name];
  if (own) {
    for (const ab of triggers) {
      const e = ab.effects.find((x) => x.k === own.k && (!own.who || ('who' in x && x.who === own.who)));
      if (!e || (own.k === 'counters' && ab.on !== 'cast')) continue;
      e.may = own.may;
      if (own.once) {
        e.once = true;
        delete ab.oncePerTurn;
      }
    }
  }
  const trig = (on: Trigger['on'], change: (t: Trigger) => void) => triggers.filter((t) => t.on === on).forEach(change);
  const alsoTarget = (t: Trigger) => {
    const e = t.effects.find((x) => x.k === 'pump');
    if (e?.k === 'pump') t.effects.push({ k: 'pumpAlso', power: e.power, toughness: e.toughness, ...(e.keywords ? { keywords: e.keywords } : {}), ...(t.targetFilter ? { filter: t.targetFilter } : {}), ...(t.target === 'ownCreature' ? { own: true } : {}) });
  };
  const walkers = () => {
    if (def.spell) def.spell.target = 'creatureOrWalker';
  };
  switch (name) {
    case 'Reya Dawnbringer': return trig('upkeep', (t) => (t.mayTarget = true));
    case 'Oversold Cemetery': return trig('upkeep', (t) => (t.mayTarget = true));
    case "Witch's Cottage": return trig('etb', (t) => (t.mayTarget = true));
    case 'Annie Joins Up': return trig('etb', (t) => (t.target = 'opponentCreatureOrWalker'));
    case 'Scavenger Grounds': return activated.forEach((a) => {
      if (!a.sacrifice) return;
      delete a.sacrifice;
      a.sacPermanent = { subtype: 'Desert' };
    });
    case 'Emeria Shepherd': return trig('landfall', (t) => (t.mayTarget = true));
    case 'Undead Butler': return trig('dies', (t) => (t.mayTarget = true));
    case 'Cloud, Ex-SOLDIER': return trig('etb', (t) => (t.mayTarget = true));
    case 'Sephiroth, Fallen Hero': return trig('attacks', (t) => Object.assign(t, { mayTarget: true, restOnDecline: 0 }));
    case 'Jean-Luc Picard, Luminary': return trig('youDraw', (t) => Object.assign(t, { mayTarget: true, restOnDecline: 1 }));
    case "K't'inga-Class Battle Cruiser": return triggers.forEach(alsoTarget);
    case 'Vic Fontaine, One Night Only': return trig('youDraw', alsoTarget);
    case 'Shuttlecraft Galileo': return trig('attacks', (t) => t.effects.forEach((e) => { if (e.k === 'pumpAll') e.upTo = 7; }));
    case 'Helitrooper': return trig('attacks', (t) => (t.targetFilter = { ...t.targetFilter, notSelf: true }));
    case 'Thancred Waters': return trig('etb', (t) => (t.targetFilter = { ...t.targetFilter, notSelf: true }));
    case "Tyrant's Familiar": return trig('attacks', (t) => (t.target = 'defenderCreature'));
    case 'Skysovereign, Consul Flagship': return triggers.forEach((t) => (t.target = 'opponentCreatureOrWalker'));
    case 'The Warring Triad': activated.push({ tap: true, target: 'opponent', mill: 1, effects: [{ k: 'triadMana' }] }); return;
    case 'Cmdr. Troi, Outgoing Empath': activated.forEach((a) => (a.effects = [{ k: 'troi' }])); return;
    case 'Bitter Triumph':
    case 'Consuming Corruption':
    case 'Fateful Absence': return walkers();
    case 'Disallow': if (def.spell) def.spell.target = 'stackItem'; return;
    case 'Rip Apart': if (def.spell?.modes?.[0]) def.spell.modes[0].target = 'creatureOrWalker'; return;
    case 'Painful Truths':
      def.converge = true;
      if (def.spell) def.spell.effects = [{ k: 'draw', n: 0, byX: 1 }, { k: 'lose', n: 0, who: 'you', byX: 1 }];
      return;
    case 'Hull Breach':
      if (def.spell?.modes) def.spell.modes[2] = twoTargets('artifact', [{ k: 'destroy' }], 'enchantment', [{ k: 'destroy' }], 'enchantment (mode 2)');
      return;
    case 'Cryptic Command':
      def.spell?.modes?.splice(0, 0, twoTargets('spell', [{ k: 'counter' }], 'permanent', [{ k: 'bounce' }], 'permanent (mode 2)'));
      return;
  }
}

/** A mode with two targets: the first is chosen with the cast, the second right after it. */
function twoTargets(first: TargetSpec, does: Effect[], second: TargetSpec, then: Effect[], kind: `${string} (mode ${number})`): Ability {
  return { target: first, effects: [{ k: 'modeTarget', pick: -1, n: does.length }, ...does, { k: 'modeTarget', pick: 0, n: then.length }, ...then], extraTargets: [{ target: second, kind, friendly: false }] };
}

function addCosts(a: Cost, b: Cost): Cost {
  const out: Cost = { ...a, generic: a.generic + b.generic };
  for (const c of [...COLORS, 'C'] as const) if (b[c]) out[c] = (out[c] ?? 0) + (b[c] as number);
  if (b.hybrid) out.hybrid = [...(a.hybrid ?? []), ...b.hybrid];
  return out;
}

/** Lines printed on double-faced cards, adventures and split cards. True when the line is understood. */
function faceLine(line: string, def: CardDef, triggers: Trigger[], activated: Activated[]): boolean {
  const back = "exile ~, then return (?:him|her|it|them) to the battlefield transformed under (?:his|her|its|their) owner's control";
  let m: RegExpExecArray | null;
  if ((m = /^~ enters tapped unless your opponents control (eight|\d+) or more lands\.?$/i.exec(line))) def.entersTappedUnless = { oppLands: m[1] === 'eight' ? 8 : Number(m[1]) };
  else if (/^when ~ enters, you may destroy target artifact or enchantment\.?$/i.test(line)) triggers.push({ on: 'etb', target: 'artifactOrEnchantment', mayTarget: true, effects: [{ k: 'destroy' }] });
  else if (/^when ~ enters, you may return target card from your graveyard to your hand\.?$/i.test(line)) triggers.push({ on: 'etb', target: 'ownGraveyardCard', mayTarget: true, effects: [{ k: 'regrow' }] });
  else if (/^when ~ enters, each opponent discards a card\.?$/i.test(line)) triggers.push({ on: 'etb', effects: [{ k: 'discard', n: 1, who: 'eachOpp' }] });
  else if ((m = /^evoke ((?:\{[^}]+\})+)$/i.exec(line)) && !parseManaCost(m[1]).approx) def.altCost = { mana: parseManaCost(m[1]).cost, evoke: true };
  else if ((m = /^instant and sorcery spells you cast cost \{(\d)\} less to cast\.?$/i.exec(line)) && !def.reduce) def.reduce = { filter: { typeAny: ['instant', 'sorcery'] }, n: Number(m[1]) };
  else if (/^when a non-Angel creature you control dies, transform ~ at the beginning of the next upkeep\.?$/i.test(line)) triggers.push({ on: 'anyDies', yours: true, filter: { notSubtype: 'Angel' }, effects: [{ k: 'transform', next: true }] });
  else if (/^when ~ transforms into ~, it deals 3 damage to each other creature and each opponent\.?$/i.test(line)) triggers.push({ on: 'transforms', effects: [{ k: 'sweep', n: 3, other: true, opponents: true }] });
  else if ((m = /^\{B\}: transform ~\. activate only if you control (five) or more ([A-Z][a-z]+)s\.?$/i.exec(line))) activated.push({ tap: false, mana: { generic: 0, B: 1 }, cond: { subtypes: { name: m[2] as string, n: 5 } }, effects: [{ k: 'transform' }] });
  else if (/^\{5\}, \{T\}, Sacrifice five creatures: Transform ~, then untap it\.?$/i.test(line)) activated.push({ tap: true, mana: { generic: 5 }, sacCreatures: 5, effects: [{ k: 'transform', untap: true }] });
  else if (/^\{5\}, \{T\}, Pay 1 life: Create a 1\/1 white and black Human Cleric creature token\.?$/i.test(line)) activated.push({ tap: true, mana: { generic: 5 }, life: 1, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Human Cleric', colors: ['W', 'B'] }] });
  else if (/^Sacrifice three other creatures: Transform ~\.?$/i.test(line)) activated.push({ tap: false, sacCreatures: 3, effects: [{ k: 'transform' }] });
  else if (/^when you attack with three or more creatures, transform ~\.?$/i.test(line)) triggers.push({ on: 'youAttack', cond: { attackers: 3 }, effects: [{ k: 'transform' }] });
  else if (/^at the beginning of combat on your turn, put a \+1\/\+1 counter on target creature you control\. then if that creature has three or more \+1\/\+1 counters on it, transform ~\.?$/i.test(line)) triggers.push({ on: 'combatStart', target: 'ownCreature', effects: [{ k: 'counters', n: 1 }, { k: 'transform', if: { targetCounters: 3 } }] });
  else if (/^at the beginning of your upkeep, surveil 1\. then if you have seven or more cards in your graveyard, you may transform ~\.?$/i.test(line)) triggers.push({ on: 'upkeep', effects: [{ k: 'surveil', n: 1 }, { k: 'transform', if: { gyCards: 7 }, may: true }] });
  else if (/^at the beginning of your end step, if you control seven or more lands, transform ~\.?$/i.test(line)) triggers.push({ on: 'endStep', cond: { lands: 7 }, effects: [{ k: 'transform', if: { lands: 7 } }] });
  else if (/^\{1\}, \{T\}: Scry 1\. Put a landmark counter on ~\./i.test(line)) activated.push({ tap: true, mana: { generic: 1 }, effects: [{ k: 'scry', n: 1 }, { k: 'charge', n: 1, self: true }, { k: 'treasureMap' }] });
  else if (/^\{T\}, Sacrifice a Treasure: Draw a card\.?$/i.test(line)) activated.push({ tap: true, sacPermanent: { subtype: 'Treasure' }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^when enchanted creature dies, return it to the battlefield under your control, then return ~ to the battlefield transformed under your control\.?$/i.test(line)) triggers.push({ on: 'equippedDies', effects: [{ k: 'journey' }] });
  else if (/^when ~ enters, target opponent creates two 0\/2 green Plant creature tokens with defender\.?$/i.test(line)) triggers.push({ on: 'etb', target: 'opponent', effects: [{ k: 'token', n: 2, power: 0, toughness: 2, name: 'Plant', colors: ['G'], keywords: ['defender'], forTarget: true }] });
  else if (/^whenever equipped creature deals combat damage to a player, you may transform ~\.?$/i.test(line)) triggers.push({ on: 'combatDamage', equippedHost: true, effects: [{ k: 'transform', may: true }] });
  else if (/^\{T\}: untap target attacking creature an opponent controls and remove it from combat\.?$/i.test(line)) activated.push({ tap: true, target: 'attackingCreature', targetFilter: { notYours: true }, effects: [{ k: 'untapFromCombat' }] });
  else if (/^\{3\}, \{T\}: Search your library for a basic land card, reveal it, put it into your hand, then shuffle\.?$/i.test(line)) activated.push({ tap: true, mana: { generic: 3 }, effects: [{ k: 'ramp', n: 0, tapped: false, toHand: 1 }] });
  else if (/^\{2\}\{U\}, \{T\}: Look at the top four cards of your library\. You may reveal a noncreature, nonland card from among them and put it into your hand\. Put the rest on the bottom of your library in any order\.?$/i.test(line)) activated.push({ tap: true, mana: { generic: 2, U: 1 }, effects: [{ k: 'lookTakeAny', n: 4, filter: { notType: 'creature', or: [{ typeAny: ['instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'] }] }, anyOrder: true }] });
  else if (/^\{4\}\{G\}\{G\}, \{T\}: Create an X\/X green Elemental creature token, where X is the number of lands you control\.?$/i.test(line)) activated.push({ tap: true, mana: { generic: 4, G: 2 }, effects: [{ k: 'token', n: 1, power: 0, toughness: 0, name: 'Elemental', colors: ['G'], ptFrom: { of: 'permanents', filter: { type: 'land' } } }] });
  else if (new RegExp(`^whenever another nontoken creature you control dies, ${back}\\. if you do, create a 2/2 black Zombie creature token\\.?$`, 'i').test(line)) triggers.push({ on: 'anyDies', yours: true, filter: { nontoken: true, notSelf: true }, effects: [{ k: 'transform', exile: true }, { k: 'token', n: 1, power: 2, toughness: 2, name: 'Zombie', colors: ['B'] }] });
  else if (/^~ can block only creatures with flying\.?$/i.test(line)) def.blocksOnlyFlying = true;
  else if (/^~ can't attack unless you control a 1\/1 creature\.?$/i.test(line)) def.attackNeeds11 = true;
  else return false;
  return true;
}

/** A back face or second half as a card of its own. */
function faceCard(f: Face): RawCard {
  const [left, right] = (f.type_line ?? '').split(' — ');
  const words = (left ?? '').split(' ').filter(Boolean);
  const supers = ['Legendary', 'Basic', 'Snow', 'World'];
  return {
    name: f.name, manaCost: f.mana_cost, type: f.type_line ?? '', text: f.oracle_text, power: f.power, toughness: f.toughness, loyalty: f.loyalty, layout: 'normal',
    types: words.filter((w) => !supers.includes(w)), supertypes: words.filter((w) => supers.includes(w)), subtypes: right ? right.split(' ') : [],
  };
}

/** Cards with two faces or halves: each is compiled as a card, then joined. */
function compileTwoFaced(raw: RawCard & { back: Face }): Compiled {
  const layout = raw.layout as string;
  const name = raw.faceName ?? (raw.name.split(' // ')[0] as string);
  const front = compileCard({ ...raw, name, layout: 'normal', back: undefined });
  const second = compileCard(faceCard(raw.back));
  const def = front.def;
  const back = second.def;
  back.id = `face:${raw.back.name}`;
  if (raw.back.colors) back.colors = raw.back.colors.filter((c): c is Color => (COLORS as readonly string[]).includes(c));
  let issues = [...front.issues, ...second.issues.map((i) => `${raw.back.name}: ${i}`)];
  delete back.flagged;
  const joined = (label: string) => `${raw.text ?? ''}\n— ${label}: ${raw.back.name}${raw.back.mana_cost ? ` ${raw.back.mana_cost}` : ''} —\n${raw.back.oracle_text ?? ''}`;
  if (layout === 'adventure') {
    const omen = /\bOmen\b/.test(raw.back.type_line ?? '');
    def.name = raw.name;
    // Both faces list the card's colours; as a spell the second one has the colours of its own mana cost (202.2, 716.3a).
    if (!back.cost.hybrid) back.colors = COLORS.filter((c) => (back.cost[c] ?? 0) > 0) as Color[];
    def.omen = { ...back, id: `${omen ? 'omen' : 'adventure'}:${back.name}`, omenFace: true, ...(omen ? {} : { adventure: true }) };
    def.text = joined(omen ? 'Omen' : 'Adventure');
  } else if (layout === 'prepare') {
    def.name = raw.name;
    def.prepare = { ...back, id: `prepare:${back.name}`, ...(def.scryfallId ? { scryfallId: def.scryfallId } : {}), ...(def.identity ? { identity: def.identity } : {}) };
    def.text = joined('Prepare');
  } else if (layout === 'split' || layout === 'aftermath') {
    def.name = raw.name;
    def.omen = { ...back, id: `half:${back.name}`, omenFace: true, split: true, ...(layout === 'aftermath' ? { aftermath: true } : {}) };
    issues = issues.filter((i) => !/(^|: )Aftermath$/.test(i));
    def.text = joined(layout === 'aftermath' ? 'Aftermath' : 'Second half');
    // Rooms: a permanent with two doors.
    if (/\bRoom\b/.test(raw.type)) def.room = [{ ...def, name, omen: undefined, room: undefined }, { ...back, omenFace: undefined, split: undefined }];
    const a = def.spell;
    const b = back.spell;
    if (/^Fuse\b/m.test(raw.text ?? '') && a?.target && b?.target && !a.modes && !b.modes) {
      // Fused: both halves, the second target chosen right after casting.
      const cost = addCosts(def.cost, back.cost);
      def.fuse = {
        ...back, id: `fuse:${raw.name}`, name: raw.name, cost, omenFace: true, split: true, typeLine: raw.type, text: def.text,
        spell: { target: a.target, ...(a.targetFilter ? { targetFilter: a.targetFilter } : {}), effects: [{ k: 'modeTarget', pick: -1, n: a.effects.length }, ...a.effects, { k: 'modeTarget', pick: 0, n: b.effects.length }, ...b.effects], extraTargets: [{ target: b.target, kind: `${b.target === 'enchantment' ? 'enchantment' : 'target'} (mode 2)` as `${string} (mode ${number})`, friendly: false, ...(b.targetFilter ? { targetFilter: b.targetFilter } : {}) }] },
      };
      issues = issues.filter((i) => !/(^|: )Fuse$/.test(i));
    }
  } else {
    if (layout === 'modal_dfc') def.mdfc = true;
    // A transformed permanent has the front's mana value.
    else back.cost = def.cost;
    if (def.scryfallId && layout !== 'flip') back.scryfallId = `${def.scryfallId}#back`;
    else if (def.scryfallId) back.scryfallId = def.scryfallId;
    if (def.identity) back.identity = def.identity;
    def.back = back;
  }
  delete def.flagged;
  if (issues.length) def.flagged = issues.join(' | ');
  return { def, issues };
}

const TWO_FACED = new Set(['prepare', 'adventure', 'modal_dfc', 'transform', 'split', 'aftermath', 'flip']);

/** Whole texts of adventure and split halves that are more than one sentence. */
function halfText(text: string): Parsed | null {
  if (/^mill four cards\. then put an instant, sorcery, or Faerie card from among the milled cards into your hand\.?$/i.test(text)) return { effects: [{ k: 'millTake', n: 4, filter: { or: [{ typeAny: ['instant', 'sorcery'] }, { subtype: 'Faerie' }] } }] };
  return null;
}

/** What Gisela and Bruna meld into (its text is not in the deck files). */
const BRISELA: CardDef = {
  id: 'meld:Brisela', name: 'Brisela, Voice of Nightmares', type: 'creature', typeLine: 'Legendary Creature — Eldrazi Angel', legendary: true, cost: { generic: 11 }, power: 9, toughness: 10,
  colors: [], keywords: ['flying', 'firstStrike', 'vigilance', 'lifelink'], oppsNoCheap: 3,
  text: "Flying, first strike, vigilance, lifelink\nYour opponents can't cast spells with mana value 3 or less.",
};

export function compileCard(raw: RawCard): Compiled {
  // Meld cards: each is an ordinary card of its own front.
  if (raw.layout === 'meld') return compileCard({ ...raw, name: raw.name.split(' // ')[0] as string, layout: 'normal', back: undefined });
  // Two printings of one card, back to back.
  if (raw.layout === 'reversible_card') return compileCard({ ...raw, name: raw.faceName ?? (raw.name.split(' // ')[0] as string), layout: 'normal' });
  if (raw.back && raw.layout && TWO_FACED.has(raw.layout) && !OMENS[raw.name]) return compileTwoFaced(raw as RawCard & { back: Face });
  const issues: string[] = [];
  const types = raw.types ?? [];
  const subtypes = raw.subtypes ?? [];
  const supertypes = raw.supertypes ?? [];
  let type: CardType;
  if (types.includes('Land')) type = 'land';
  else if (types.includes('Creature')) type = 'creature';
  else if (types.includes('Instant')) type = 'instant';
  else if (types.includes('Sorcery')) type = 'sorcery';
  else if (types.includes('Planeswalker')) type = 'planeswalker';
  else if (subtypes.includes('Vehicle')) type = 'creature';
  else if (subtypes.includes('Spacecraft') && raw.power !== undefined && /artifact creature at \d+\+|^\d+\+ \|/m.test(raw.text ?? '')) type = 'creature';
  else if (types.includes('Artifact')) type = 'artifact';
  else {
    type = 'enchantment';
    if (!types.includes('Enchantment')) issues.push(`card type ${types.join(' ') || raw.type}`);
  }
  if (types.includes('Battle')) issues.push(`card type ${raw.type}`);
  // Omen cards come as "adventure" layout with only the creature face; their omen halves are known here.
  const omen = raw.layout === 'adventure' ? OMENS[raw.name] : undefined;
  if (raw.layout && !omen && !['normal', 'saga', 'class', 'case', 'leveler', 'prototype'].includes(raw.layout)) {
    issues.push(`layout ${raw.layout}`);
  }
  // Creature Sagas (no read ahead) start at chapter I; other Sagas are supported only with read ahead.
  const creatureSaga = subtypes.includes('Saga') && types.includes('Creature');
  if (subtypes.some((s) => ['Saga', 'Class', 'Case'].includes(s)) && !(subtypes.includes('Saga') && (/^Read ahead/m.test(raw.text ?? '') || creatureSaga || PLAIN_SAGAS.has(raw.name))) && raw.name !== 'Advanced Reconstruction' && raw.name !== 'Cleric Class') {
    issues.push(`subtype ${subtypes.find((s) => ['Saga', 'Class', 'Case'].includes(s))}`);
  }

  const parsedCost = parseManaCost(raw.manaCost);
  const xSymbols = (raw.manaCost ?? '').match(/\{[XYZ]\}/g) ?? [];
  // {X}{X} and {X}{X}{X}: X is paid that many times.
  const doubleX = (xSymbols.length === 2 || xSymbols.length === 3) && xSymbols.every((x) => x === '{X}');
  if (!doubleX && (xSymbols.length > 1 || (xSymbols.length === 1 && xSymbols[0] !== '{X}'))) issues.push('multiple X in mana cost');
  const def: CardDef = {
    id: raw.identifiers?.scryfallOracleId ?? raw.name,
    name: raw.name,
    type,
    cost: parsedCost.cost,
    power: 0,
    toughness: 0,
    typeLine: raw.type,
    text: raw.text,
  };
  if (raw.identifiers?.scryfallId) (def as CardDef & { scryfallId?: string }).scryfallId = raw.identifiers.scryfallId;
  if (omen) {
    def.omen = omen;
    def.text = `${raw.text ?? ''}\n— ${omen.adventure ? 'Adventure' : 'Omen'}: ${omen.name} ${costLabel(omen.cost)} —\n${omen.text ?? ''}`;
  }
  if (parsedCost.hasX && xSymbols.length === 1 && xSymbols[0] === '{X}') def.xCost = true;
  if (doubleX) {
    def.xCost = true;
    def.xTimes = xSymbols.length;
  }
  if (type === 'planeswalker') {
    const n = Number(raw.loyalty);
    if (raw.loyalty !== undefined && raw.loyalty !== '' && Number.isFinite(n)) def.loyalty = n;
    else issues.push(`loyalty ${raw.loyalty}`);
  }
  if (subtypes.includes('Vehicle')) def.vehicle = true;
  {
    // Without reminder text it is a creature from the station symbol next to its size (722.2).
    const at = /artifact creature at (\d+)\+/.exec(raw.text ?? '') ?? [.../^(\d+)\+ \|/gm[Symbol.matchAll](raw.text ?? '')].at(-1);
    if (subtypes.includes('Spacecraft') && at && type === 'creature') def.station = { at: Number(at[1]) };
  }
  if (supertypes.includes('Legendary')) def.legendary = true;
  if (supertypes.includes('Basic')) def.basic = true;
  if (raw.colorIdentity) def.identity = raw.colorIdentity.filter((c): c is Color => (COLORS as readonly string[]).includes(c));
  if (type === 'land') {
    const lt = subtypes.filter((s) => s in BASIC_LAND_COLOR);
    if (lt.length) def.landTypes = lt;
  }
  if (type === 'creature') {
    for (const [field, key] of [[raw.power, 'power'], [raw.toughness, 'toughness']] as const) {
      const n = Number(field);
      if (Number.isFinite(n) && field !== undefined && field !== '') def[key] = n;
      else issues.push(`${key} ${field}`);
    }
  }

  const keywords = new Set<Keyword>();
  let escalate: Ability['escalate'];
  const triggers: Trigger[] = [];
  const activated: NonNullable<CardDef['activated']> = [];
  let mana: ManaSource | undefined;

  const allLines = normalizeLines(raw);
  let havenDragons = false;
  /** "{T}: Add one mana of any color. Spend this mana only to cast ..." next to a {C} ability. */
  let anyForFilter: CardFilter | undefined;
  let anyForAbilities = false;
  /** Plaza of Heroes: any colour among your legendary permanents. */
  let legendMana = false;
  // Boast: the activated ability parsed from the line after "Boast — " gets the boast restriction.
  let boastFrom = -1;
  const markBoast = () => {
    if (boastFrom < 0) return;
    for (const a of activated.slice(boastFrom)) a.boast = true;
    boastFrom = -1;
  };
  // Station: abilities printed after "N+ |" work only with N or more charge counters on the permanent.
  const stationMarks: { n: number; t: number; a: number }[] = [];
  const markAnthems: [number, NonNullable<CardDef['anthem']>][] = [];
  /** Anthems found so far: those that appear after a station mark work only with its counters (722.2). */
  let anthemsSeen: NonNullable<CardDef['anthem']>[] = [];
  const noteAnthems = () => {
    const now = [...(def.anthem ? [def.anthem] : []), ...(def.anthems ?? [])];
    const mark = stationMarks.at(-1);
    if (mark) for (const an of now) if (!anthemsSeen.includes(an)) markAnthems.push([mark.n, an]);
    anthemsSeen = now;
  };
  for (let li = 0; li < allLines.length; li++) {
    noteAnthems();
    markBoast();
    let line = allLines[li] as string;
    let m: RegExpExecArray | null;
    if ((m = /^(\d+)\+ \| (.+)$/.exec(line))) {
      stationMarks.push({ n: Number(m[1]), t: triggers.length, a: activated.length });
      line = (m[2] as string).replace(/^[A-Z][A-Za-z']*(?: [A-Za-z']+){0,3} — /, '');
    }
    if (/^Station$/i.test(line)) {
      activated.push({ tap: false, sorcery: true, station: true, effects: [{ k: 'station' }] });
      continue;
    }
    if (line.startsWith('Boast — ')) {
      line = line.slice('Boast — '.length);
      boastFrom = activated.length;
    }

    if (faceLine(line, def, triggers, activated)) continue;
    if (strixhavenLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x) })) continue;
    if (mikuLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x) })) continue;
    if (eldraziLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x) })) continue;
    if (blightLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x) })) continue;
    if (quantumLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x) })) continue;
    if (prismariLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x) })) continue;
    if (realityLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x), ...(allLines[li + 1] ? { next: allLines[li + 1] } : {}) })) continue;

    if (tmntLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x), ...(allLines[li + 1] ? { next: allLines[li + 1] } : {}) })) continue;

    if (quandrixLine(line, { def, triggers, activated, mana, setMana: (x) => (mana = x), ...(allLines[li + 1] ? { next: allLines[li + 1] } : {}) })) continue;

    // Annihilator, alone or at the end of a keyword line (702.86).
    if ((m = /^(?:(.+), )?annihilator (\d+)$/i.exec(line))) {
      def.annihilator = Number(m[2]);
      if (!m[1]) continue;
      line = m[1];
    }

    // Keyword line
    const tokens = line.split(/,\s*|;\s*/).map((x) => x.trim().toLowerCase().replace(/\.$/, ''));
    const PROT = /^protection from (white|blue|black|red|green)$/;
    const WARD = /^ward \{(\d+)\}$/;
    if (tokens.every((x) => x in KEYWORDS || HARMLESS.has(x) || PROT.test(x) || WARD.test(x) || x === 'prowess')) {
      for (const x of tokens) if (x in KEYWORDS) keywords.add(KEYWORDS[x] as Keyword);
      for (const x of tokens) {
        const wm = WARD.exec(x);
        if (wm) def.ward = Number(wm[1]);
        if (x === 'prowess') triggers.push({ on: 'cast', filter: { notType: 'creature' }, effects: [{ k: 'pump', power: 1, toughness: 1 }] });
      }
      for (const x of tokens) {
        const pm = PROT.exec(x);
        if (pm) def.protection = [...(def.protection ?? []), ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' } as Record<string, Color>)[pm[1] as string] as Color];
      }
      continue;
    }

    if (/^~ enters tapped\.?$/i.test(line)) {
      def.entersTapped = true;
      continue;
    }
    if ((m = /^~ enters tapped unless you control (two|three) or more (other lands|basic lands)\.?$/i.exec(line))) {
      const n = num(m[1] as string) as number;
      def.entersTappedUnless = m[2] === 'other lands' ? { otherLands: n } : { basics: n };
      continue;
    }
    if (/^~ enters tapped unless you have two or more opponents\.?$/i.test(line)) {
      def.entersTappedUnless = { opponents: 2 };
      continue;
    }
    if ((m = /^~ enters tapped unless you control an? ([A-Z][a-z]+)(?: or an? ([A-Z][a-z]+))?\.?$/.exec(line)) && m[1]! in BASIC_LAND_COLOR) {
      def.entersTappedUnless = { types: [m[1] as string, ...(m[2] ? [m[2]] : [])] };
      continue;
    }
    // Cycling {cost}: discard it from your hand to draw a card. Landcycling: search for a land card of that kind instead.
    if ((m = /^(cycling|basic landcycling|plainscycling|islandcycling|swampcycling|mountaincycling|forestcycling) ((?:\{[^}]+\})+)(?: \(.*\))?$/i.exec(line))) {
      // Dismantling Wave: its "when you cycle" line makes the ability.
      if (/When you cycle (?:this card|~)/i.test(raw.text ?? '')) continue;
      const kind = (m[1] as string).toLowerCase();
      const land = kind.replace(/cycling$/, '');
      const search: Effect = land === 'basic land' ? { k: 'ramp', n: 0, tapped: false, toHand: 1 } : { k: 'ramp', n: 0, tapped: false, toHand: 1, types: [land.charAt(0).toUpperCase() + land.slice(1)] };
      activated.push({ mana: parseManaCost(m[2] as string).cost, tap: false, fromHand: true, cycling: true, effects: land ? [search] : [{ k: 'draw', n: 1 }] });
      continue;
    }
    // Text that cannot change a game here is noted, not flagged.
    if (/^daybound(?: \(.*\))?$/i.test(line)) {
      def.daybound = true;
      continue;
    }
    // The back face of a daybound card.
    if (/^nightbound(?: \(.*\))?$/i.test(line)) continue;
    if (/^compleated(?: \(.*\))?$/i.test(line)) {
      def.compleated = true;
      continue;
    }
    if (/^at the beginning of your end step, if you both own and control ~ and a creature named Bruna, the Fading Light, exile them, then meld them into Brisela, Voice of Nightmares\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'meld', with: 'Bruna, the Fading Light', into: BRISELA }] });
      continue;
    }
    if (/^changeling(?: \(.*\))?$/i.test(line)) {
      keywords.add('changeling');
      continue;
    }
    if (/^~ is the chosen type in addition to its other types\.?$/i.test(line) && def.chooseType === 'type') {
      def.chosenIsType = true;
      continue;
    }
    // Escalate: an additional cost for each mode beyond the first (read by the "choose one or more" line).
    if ((m = /^escalate(?: ((?:\{[^}]+\})+)|—tap an untapped creature you control\.)(?: \(.*\))?$/i.exec(line))) {
      escalate = m[1] ? { mana: parseManaCost(m[1]).cost } : { tap: 1 };
      continue;
    }
    if (/^(devoid|~ can be your commander|ascend|companion)\b/i.test(line)) {
      (def.notes ??= []).push(line);
      continue;
    }

    // Limit Break (FINAL FANTASY VII): Equipment and equipment-matters cards
    if (subtypes.includes('Equipment') && (m = /^as long as equipped creature is legendary, it has ([a-z ,]+?)\.?$/i.exec(line))) {
      const kws = (m[1] as string).split(/,\s*(?:and\s+)?|\s+and\s+/).map((x) => KEYWORDS[x.trim()]);
      if (kws.every(Boolean)) {
        def.grants = { ...(def.grants ?? {}), legendaryKeywords: kws as Keyword[] };
        continue;
      }
    }
    if (subtypes.includes('Equipment') && (m = /^equip legendary creature ((?:\{[^}]+\})+)$/i.exec(line))) {
      const c = parseManaCost(m[1] as string);
      if (!c.approx && !c.hasX) {
        activated.push({ tap: false, sorcery: true, mana: c.cost, target: 'ownCreature', targetFilter: { legendary: true }, effects: [{ k: 'attach' }] });
        continue;
      }
    }
    if (/^whenever equipped creature attacks, you may search your library for a basic land card, put it onto the battlefield tapped, then shuffle\.?$/i.test(line)) {
      triggers.push({ on: 'equippedAttacks', effects: [{ k: 'ramp', n: 1, tapped: true }] });
      continue;
    }
    if (/^whenever equipped creature attacks, look at the top card of your library\. if it's a land card, you may put it onto the battlefield tapped\.?$/i.test(line)) {
      triggers.push({ on: 'equippedAttacks', effects: [{ k: 'topLandIn' }] });
      continue;
    }
    if ((m = /^whenever equipped creature dies, draw (a|two|three) cards?\.?$/i.exec(line))) {
      triggers.push({ on: 'equippedDies', effects: [{ k: 'draw', n: num(m[1] as string) as number }] });
      continue;
    }
    if (/^whenever equipped creature deals combat damage to a player, you may draw two cards\. if you do, discard a card\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', equippedHost: true, effects: [{ k: 'draw', n: 2 }, { k: 'discard', n: 1 }] });
      continue;
    }
    if (/^equipped creature has "whenever ~ attacks, tap target creature defending player controls\. if that creature has greater power than ~, put a number of \+1\/\+1 counters on ~ equal to the difference\."$/i.test(line)) {
      triggers.push({ on: 'equippedAttacks', effects: [{ k: 'shuriken' }] });
      continue;
    }
    if (/^you may look at the top card of your library any time\.?$/i.test(line)) {
      (def.notes ??= []).push(line);
      continue;
    }
    if (/^as long as ~ is attached to a creature, you may cast creature spells from the top of your library\.?$/i.test(line)) {
      def.topCast = { type: 'creature' };
      def.topCastAttached = true;
      continue;
    }
    if (/^as long as ~ is attached to a creature, your opponents can't cast spells during your turn\.?$/i.test(line)) {
      def.silenceOpps = true;
      continue;
    }
    if (/^whenever a legendary creature you control enters, you may attach ~ to it\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { legendary: true }, effects: [{ k: 'attachToSubject' }] });
      continue;
    }
    if ((m = /^equipment you control have equip \{0\} as long as you control (three) or more artifacts\.?$/i.exec(line))) {
      def.equipFree = { artifacts: num(m[1] as string) as number };
      continue;
    }
    if (/^when ~ enters, you may attach any number of target Equipment to it\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'grabEquipment', all: true }] });
      continue;
    }
    if (/^whenever ~ attacks, you may attach any number of target Equipment to it\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'grabEquipment', all: true }] });
      continue;
    }
    if (/^when ~ enters, attach up to one target Equipment you control to it\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownPermanent', targetFilter: { subtype: 'Equipment' }, optional: true, effects: [{ k: 'attachTargetToSelf' }] });
      continue;
    }
    if (/^whenever ~ attacks, draw a card for each equipped attacking creature you control\. then if ~ has power 7 or greater, create two Treasure tokens\.?$/i.test(line)) {
      triggers.push({
        on: 'attacks',
        effects: [
          { k: 'draw', n: 0, byX: 1, xFrom: { of: 'permanents', filter: { type: 'creature', equipped: true, attacking: true } } },
          { k: 'treasure', n: 2, ifSourcePower: 7 },
        ],
      });
      continue;
    }
    if ((m = /^(?:Avalanche! — )?whenever an Equipment you control enters, create a (\d+)\/(\d+) red Rebel creature token\.?$/i.exec(line))) {
      triggers.push({ on: 'permanentEtb', filter: { subtype: 'Equipment' }, effects: [{ k: 'token', n: 1, power: Number(m[1]), toughness: Number(m[2]), name: 'Rebel', colors: ['R'] }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, attach up to one target Equipment you control to target Rebel you control\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'ownCreature', targetFilter: { subtype: 'Rebel' }, optional: true, effects: [{ k: 'attachBestTo' }] });
      continue;
    }
    if (/^whenever ~ attacks, it deals damage equal to the number of equipped creatures you control to defending player\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'damageDefender', n: 0, byX: 1, xFrom: { of: 'permanents', filter: { type: 'creature', equipped: true } } }] });
      continue;
    }
    if ((m = /^(?:each creature you control with a \+1\/\+1 counter on it has|creatures you control with \+1\/\+1 counters on them have) ([a-z ,]+?)\.?$/i.exec(line))) {
      const kws = (m[1] as string).split(/,\s*(?:and\s+)?|\s+and\s+/).map((x) => KEYWORDS[x.trim()]);
      if (kws.every(Boolean)) {
        (def.anthems ??= []).push({ power: 0, toughness: 0, filter: { type: 'creature', counters: 'plus' }, keywords: kws as Keyword[] });
        continue;
      }
    }
    if (/^whenever you attack, creatures you control with counters on them gain double strike until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['doubleStrike'], filter: { type: 'creature', counters: 'any' } }] });
      continue;
    }
    if (/^if one or more \+1\/\+1 counters would be put on a creature you control, that many plus one \+1\/\+1 counters are put on it instead\.?$/i.test(line)) {
      def.extraCounter = true;
      continue;
    }
    if (/^exile target creature\. its controller may search their library for a basic land card, put that card onto the battlefield tapped, then shuffle\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'exile' }, { k: 'ramp', n: 1, tapped: true, forTarget: true }] };
      continue;
    }
    if (/^draw a card for each creature you control with a \+1\/\+1 counter on it\. those creatures gain indestructible until end of turn\.?$/i.test(line)) {
      const f: CardFilter = { type: 'creature', counters: 'plus' };
      def.spell = { effects: [{ k: 'draw', n: 0, byX: 1, xFrom: { of: 'permanents', filter: f } }, { k: 'pumpAll', power: 0, toughness: 0, keywords: ['indestructible'], filter: f }] };
      continue;
    }
    if ((m = /^other modified creatures you control have ([a-z ,]+?)\.?$/i.exec(line))) {
      const kws = (m[1] as string).split(/,\s*(?:and\s+)?|\s+and\s+/).map((x) => KEYWORDS[x.trim()]);
      if (kws.every(Boolean)) {
        (def.anthems ??= []).push({ power: 0, toughness: 0, other: true, filter: { modified: true }, keywords: kws as Keyword[] });
        continue;
      }
    }
    if (/^(?:Cosmo Memory — )?when ~ enters, return target Aura or Equipment card from your graveyard to your hand\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownGraveyardCard', targetFilter: { subtypeAny: ['Aura', 'Equipment'] }, effects: [{ k: 'regrow' }] });
      continue;
    }
    if (/^whenever ~ attacks, another target attacking creature gains flying until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'attackingCreature', optional: true, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['flying'] }] });
      continue;
    }
    if ((m = /^equip abilities you activate that target ~ cost \{(\d+)\} less to activate\.?$/i.exec(line))) {
      def.equipDiscount = Number(m[1]);
      continue;
    }
    if (/^the first activated ability you activate during your turn that targets a creature you control costs \{2\} less to activate\.?$/i.test(line)) {
      def.hojo = true;
      continue;
    }
    if (/^whenever one or more creatures you control become the target of an activated ability, draw a card\. this ability triggers only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'ownCreatureTargeted', oncePerTurn: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^equipment and vehicle spells you cast cost \{1\} less to cast\.?$/i.test(line)) {
      def.reduce = { filter: { subtypeAny: ['Equipment', 'Vehicle'] }, n: 1 };
      continue;
    }
    if ((m = /^(?:Jump — )?during your turn, ~ has ([a-z]+)\.?$/i.exec(line)) && KEYWORDS[m[1] as string]) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, self: true, keywords: [KEYWORDS[m[1] as string] as Keyword], cond: { yourTurn: true } });
      continue;
    }
    if ((m = /^\{(\d+)\}, \{T\}: return target Equipment or Vehicle card from your graveyard to your hand\.?$/i.exec(line))) {
      activated.push({ tap: true, mana: { generic: Number(m[1]) }, target: 'ownGraveyardCard', targetFilter: { subtypeAny: ['Equipment', 'Vehicle'] }, effects: [{ k: 'regrow' }] });
      continue;
    }
    if (/^nonartifact spells you cast have improvise\.?$/i.test(line)) {
      def.improviseOthers = true;
      continue;
    }
    if ((m = /^~ enters with (a|two|three|four) \+1\/\+1 counters? on it\.?$/i.exec(line))) {
      def.entersWith = m[1]!.toLowerCase() === 'a' ? 1 : (num(m[1] as string) as number);
      continue;
    }
    if (/^\{1\}, sacrifice ~: target creature you control gains indestructible until end of turn\. put ~'s counters on that creature and attach an Equipment that was attached to ~ to that creature\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 1 }, sacrifice: true, target: 'ownCreature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['indestructible'] }, { k: 'zackPass' }] });
      continue;
    }

    // Limit Break (FINAL FANTASY VII): creatures and enchantments
    if (/^melee$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1, xFrom: { of: 'opponentsAttacked' } }] });
      continue;
    }
    if (/^whenever one or more creatures you control with power 7 or greater deal combat damage to a player, untap all creatures you control\. if it's the first combat phase of your turn, there is an additional combat phase after this phase\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', once: true, filter: { minPower: 7 }, effects: [{ k: 'untapAll' }, { k: 'extraCombatIfFirst' }] });
      continue;
    }
    if (/^when ~ enters, return target non-Assassin historic card from your graveyard to your hand\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownGraveyardCard', targetFilter: { historic: true, notSubtype: 'Assassin' }, effects: [{ k: 'regrow' }] });
      continue;
    }
    if (/^whenever you cast a historic spell, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { historic: true }, effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, target creature you control gets \+X\/\+0 until end of turn, where X is the number of Soldiers you control\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'ownCreature', effects: [{ k: 'pump', power: 0, toughness: 0, powerOnly: true, byX: 1, xFrom: { of: 'permanents', filter: { subtype: 'Soldier' } } }] });
      continue;
    }
    if (/^at the beginning of your end step, create a number of 1\/1 white Soldier creature tokens equal to the number of opponents who control more creatures than you\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'token', n: 0, power: 1, toughness: 1, name: 'Soldier', colors: ['W'], byX: 1, xFrom: { of: 'oppMoreCreatures' } }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, choose one\. if you control a commander, you may choose both instead\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', effects: [{ k: 'pickOne', options: [], bothIfCommander: true }] });
      continue;
    }
    {
      const lastPick = triggers[triggers.length - 1]?.effects[0];
      if (lastPick?.k === 'pickOne' && lastPick.bothIfCommander) {
        if (/^• create a 1\/1 white Soldier creature token\.?$/i.test(line)) {
          lastPick.options.push([{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Soldier', colors: ['W'] }]);
          continue;
        }
        if (/^• put a \+1\/\+1 counter on each of up to two Soldiers you control\.?$/i.test(line)) {
          lastPick.options.push([{ k: 'countersUpTo', n: 1, count: 2, subtype: 'Soldier' }]);
          continue;
        }
      }
    }
    if ((m = /^~'s power is equal to the number of (artifacts you control|artifacts your opponents control)\.?$/i.exec(line))) {
      def.dynamicPower = { of: 'permanents', filter: { artifact: true }, ...(/opponents/.test(m[1] as string) ? { scope: 'opp' as const } : {}) };
      continue;
    }
    if (/^whenever an opponent activates an ability of an artifact they control, ~ deals 1 damage to that player\.?$/i.test(line)) {
      triggers.push({ on: 'oppActivatesArtifact', effects: [{ k: 'damage', n: 1 }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, scry 1, then exile the top card of your library\. you may play that card this turn\. when you exile a card this way, target creature you control gets \+X\/\+0 until end of turn, where X is that card's mana value\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'ownCreature', effects: [{ k: 'scry', n: 1 }, { k: 'caitSith' }] });
      continue;
    }
    // Counter Blitz, batch 2
    if ((m = /^when ~ enters, support (two|\d+)\.?$/i.exec(line))) {
      // Support on a creature puts counters on other creatures only.
      triggers.push({ on: 'etb', effects: [{ k: 'supportUpTo', count: num(m[1] as string) as number, ...(type === 'creature' ? { other: true } : {}) }] });
      continue;
    }
    // We Are the Borg (Star Trek)
    if ((m = /^(When ~ enters|Whenever ~ attacks), target opponent exiles cards from the top of their library until they exile a creature card\. Assimilate that card\. They put the rest on the bottom in a random order\.?(?: \(.*\))?$/i.exec(line))) {
      triggers.push({ on: /enters/.test(m[1] as string) ? 'etb' : 'attacks', target: 'opponent', effects: [{ k: 'borgReveal' }] });
      continue;
    }
    if ((m = /^Artifact creatures you control have "Whenever ~ deals combat damage to a player, (create a 1\/1 colorless Borg artifact creature token|put a \+1\/\+1 counter on it|draw a card|you may pay 1 life\. If you do, draw a card)\."$/i.exec(line))) {
      const what = (m[1] as string).toLowerCase();
      const eff: Effect[] = what.startsWith('create') ? [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Borg', colors: [], artifact: true, subtypes: ['Borg'] }]
        : what.startsWith('put') ? [{ k: 'countersSubject', n: 1 }]
        : what.startsWith('draw') ? [{ k: 'draw', n: 1 }]
        : [{ k: 'pickOne', options: [[{ k: 'lose', n: 1, who: 'you' }, { k: 'draw', n: 1 }], [{ k: 'pass' }]] }];
      triggers.push({ on: 'combatDamage', filter: { type: 'creature', artifact: true }, effects: eff });
      continue;
    }
    if (/^Create two 1\/1 colorless Borg artifact creature tokens, then artifact creatures you control gain protection from the color of your choice until end of turn\.?$/i.test(line)) {
      const borg: Effect = { k: 'token', n: 2, power: 1, toughness: 1, name: 'Borg', colors: [], artifact: true, subtypes: ['Borg'] };
      def.spell = { effects: [borg, { k: 'chooseNow', what: 'color' }, { k: 'protectAll', filter: { artifact: true } }] };
      continue;
    }
    if (/^Artifacts you control gain hexproof and indestructible until end of turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['hexproof', 'indestructible'], filter: { artifact: true } }] };
      continue;
    }
    if (/^Destroy all creatures\. Create X 1\/1 colorless Borg artifact creature tokens, where X is the number of nonartifact creatures destroyed this way\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'joinCollective' }] };
      continue;
    }
    if (/^Whenever you cast an artifact spell, put a charge counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { artifact: true }, effects: [{ k: 'charge', n: 1, self: true }] });
      continue;
    }
    if (/^\{4\}, \{T\}: Create a 1\/1 colorless Borg artifact creature token for each charge counter on ~\. Activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: true, sorcery: true, effects: [{ k: 'chamberTokens' }] });
      continue;
    }
    if (/^When ~ dies, create X 1\/1 colorless Borg artifact creature tokens, where X is its power\.?$/i.test(line)) {
      triggers.push({ on: 'dies', lastKnown: 'power', effects: [{ k: 'token', n: 0, byX: 1, power: 1, toughness: 1, name: 'Borg', colors: [], artifact: true, subtypes: ['Borg'] }] });
      continue;
    }
    if (/^Artifact creatures you control have "\{T\}: Add \{C\}\. Spend this mana only to cast an artifact spell or activate an ability of an artifact source\."$/i.test(line)) {
      def.artifactCreatureMana = true;
      continue;
    }
    if (/^Each opponent reveals cards from the top of their library until they reveal a creature card\. Assimilate one of the creature cards revealed this way\. Then each opponent puts the other cards they revealed this way on the bottom of their library in a random order\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'giftPerfection' }] };
      continue;
    }
    if (/^If one or more charge counters would be put on an artifact you control, that many plus one charge counters are put on it instead\.?$/i.test(line)) {
      def.chargeBonus = true;
      continue;
    }
    if (/^When ~ enters, mill five cards\. You may put up to two artifact cards from among them into your hand\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'transwarp' }] });
      continue;
    }
    if (/^When (?:~|Võx) enters and at the beginning of your first main phase, the next artifact creature spell and the next Spacecraft spell you cast this turn have undaunted\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'vox' }] });
      triggers.push({ on: 'firstMain', effects: [{ k: 'vox' }] });
      continue;
    }
    if (/^For each opponent, assimilate up to one target creature card from that player's graveyard that was put there from the battlefield this turn\.?(?: \(.*\))?$/i.test(line)) {
      def.spell = { effects: [{ k: 'assimilateWounded' }] };
      continue;
    }
    if (/^When ~ enters, exile target opponent's graveyard\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponent', effects: [{ k: 'assessorExile' }] });
      continue;
    }
    if (/^Whenever ~ attacks, assimilate a creature card exiled with it\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'assessorAssimilate' }] });
      continue;
    }
    if (/^All nonartifact creatures get -X\/-X until end of turn, where X is the number of artifact creatures you control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'pumpAll', power: 0, toughness: 0, all: true, filter: { nonartifact: true }, byX: -1, xFrom: { of: 'permanents', filter: { type: 'creature', artifact: true } } }] };
      continue;
    }
    if (/^Artifact creatures you control have menace and "Whenever a creature blocks ~, that creature gets -1\/-1 until end of turn\."$/i.test(line)) {
      def.anthem = { power: 0, toughness: 0, keywords: ['menace'], filter: { artifact: true } };
      def.blockShrink = true;
      continue;
    }
    if (/^\{1\}, Sacrifice an artifact creature: Draw a card\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1 }, tap: false, sacCreature: { filter: { artifact: true }, other: false }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (raw.name === 'Binding the Old Gods') {
      const chapter = blightEffect(line);
      if (chapter) {
        (def.saga ??= []).push(chapter);
        continue;
      }
    }
    if (PLAIN_SAGAS.has(raw.name) && /^Assimilate target nonartifact creature an opponent controls\.?(?: \(.*\))?$/i.test(line)) {
      (def.saga ??= []).push({ target: 'opponentCreature', targetFilter: { nonartifact: true }, effects: [{ k: 'assimilate' }] });
      continue;
    }
    if (def.saga && /^Artifact creatures you control get \+2\/\+2 until end of turn\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'pumpAll', power: 2, toughness: 2, filter: { artifact: true } }] });
      continue;
    }
    if (def.saga && /^Exile the Borg assimilated with this Saga, then return it to the battlefield under its owner's control\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'releaseLinked' }] });
      continue;
    }
    if (/^Choose one\. If you control a commander as you cast ~, you may choose both instead\.?$/i.test(line) && /^• Create a 1\/1 colorless Borg artifact creature token for each attacking creature\.?$/i.test(allLines[li + 1] ?? '')) {
      li += 2;
      const tokens: Effect = { k: 'token', n: 0, byX: 1, xFrom: { of: 'attackers' }, power: 1, toughness: 1, name: 'Borg', colors: [], artifact: true, subtypes: ['Borg'] };
      const cards: Effect = { k: 'draw', n: 0, byX: 1, xFrom: { of: 'attackers' } };
      def.spell = { effects: [], modes: [{ effects: [tokens] }, { effects: [cards] }, { effects: [{ k: 'pickOne', options: [[tokens], [cards]], bothIfCommander: true }] }] };
      continue;
    }
    if (/^Exile target artifact or creature\. Create X 1\/1 colorless Borg artifact creature tokens, where X is that permanent's mana value\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { or: [{ artifact: true }, { type: 'creature' }] }, effects: [{ k: 'deliverChaos' }] };
      continue;
    }
    if (/^Artifact spells you cast have replicate \{2\}\{U\}\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { artifact: true }, effects: [{ k: 'hughReplicate' }] });
      continue;
    }
    if (/^Whenever one or more artifact creatures you control deal combat damage to a player, create a token that's a copy of target artifact token you control\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', filter: { type: 'creature', artifact: true }, batch: true, target: 'ownPermanent', targetFilter: { artifact: true, token: true }, effects: [{ k: 'copyToken', mods: {} }] });
      continue;
    }
    if (/^Artifact creatures you control have flying, double strike, vigilance, menace, lifelink, and ward \{2\}\.?$/i.test(line)) {
      def.anthem = { power: 0, toughness: 0, keywords: ['flying', 'doubleStrike', 'vigilance', 'menace', 'lifelink'], filter: { artifact: true } };
      def.wardArtifactCreatures = 2;
      continue;
    }
    if (/^\{T\}: Choose a color\. Add one mana of that color for each charge counter on ~\.(?: Spend this mana only to cast your commander\.)?$/i.test(line)) {
      // The commander-only restriction is not kept (docs/PLAN.md).
      activated.push({ tap: true, effects: [{ k: 'diamond' }] });
      continue;
    }
    if (/^\{T\}, Remove a counter from ~: Choose one —$/i.test(line) && /^• Search your library for a basic land card, put it onto the battlefield tapped, then shuffle\.?$/i.test(allLines[li + 1] ?? '') && /^• Draw a card\.?$/i.test(allLines[li + 2] ?? '')) {
      // Each mode is its own ability, so the player picks one by activating it.
      li += 2;
      activated.push({ tap: true, removeCharge: 1, effects: [{ k: 'ramp', n: 1, tapped: true, basic: true }] });
      activated.push({ tap: true, removeCharge: 1, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^\{T\}: Choose a color\. Add one mana of that color for each charge counter on ~\.?$/i.test(line) && def.entersCharge === 'x') {
      mana = { colors: ['W', 'U', 'B', 'R', 'G'], amount: 0, perCounter: true };
      continue;
    }
    if ((m = /^~ enters with (two|three|X) charge counters on it\.?$/i.exec(line))) {
      def.entersCharge = m[1] === 'X' ? 'x' : (num(m[1] as string) as number);
      continue;
    }
    if (/^Counter target spell, activated ability, or triggered ability\.?$/i.test(line)) {
      def.spell = { target: 'spell', effects: [{ k: 'counter' }] };
      continue;
    }
    if (/^Exile target nonland permanent\. You lose 3 life\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'exile' }, { k: 'lose', n: 3, who: 'you' }] };
      continue;
    }
    if (/^Players can't activate planeswalkers' loyalty abilities\.?$/i.test(line)) {
      def.immortalSun = true;
      continue;
    }
    if (/^At the beginning of your draw step, draw an additional card\.?$/i.test(line) && def.immortalSun) {
      continue;
    }
    if (/^Spells you cast cost \{1\} less to cast\.?$/i.test(line)) {
      def.reduce = { filter: {}, n: 1 };
      continue;
    }
    if (/^Untap all artifacts you control during each other player's untap step\.?$/i.test(line)) {
      def.unwinding = true;
      continue;
    }
    if (/^\{1\}\{U\}, \{T\}: Put target artifact card from your graveyard on top of your library\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1, U: 1 }, tap: true, target: 'ownGraveyardCard', targetFilter: { artifact: true }, effects: [{ k: 'topFromGy' }] });
      continue;
    }
    if (/^Whenever a nontoken artifact you control enters, put a quest counter on ~\. Create a 1\/1 colorless Borg artifact creature token\. If ~ has six or more quest counters on it, create two of those tokens instead\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', filter: { artifact: true, nontoken: true }, effects: [{ k: 'conquest' }] });
      continue;
    }
    if (/^\{W\}\{B\}, Discard ~: It deals 2 damage to target creature\. You gain 2 life\.?$/i.test(line)) {
      activated.push({ mana: { generic: 0, W: 1, B: 1 }, tap: false, fromHand: true, target: 'creature', effects: [{ k: 'damage', n: 2 }, { k: 'gain', n: 2 }] });
      continue;
    }
    if (/^As an additional cost to cast ~, discard a card or pay 3 life\.?$/i.test(line)) {
      def.discardOrLife = 3;
      continue;
    }
    // Landing Party (Star Trek)
    if ((m = /^(When ~ enters|Whenever ~ attacks), reveal the top card of your library\. You may cast that card without paying its mana cost if that spell's mana value is equal to or less than the number of differently named lands you control\. If it's a land card, you may put it onto the battlefield tapped\. If that card is still on top of your library, draw a card\.?$/i.exec(line))) {
      triggers.push({ on: /enters/.test(m[1] as string) ? 'etb' : 'attacks', effects: [{ k: 'spockReveal' }] });
      continue;
    }
    if ((m = /^(When ~ enters|Whenever ~ attacks), search your library and\/or graveyard for a basic land card or a card named Starship Enterprise, reveal it, and put it into your hand\. If you search your library this way, shuffle\.?$/i.exec(line))) {
      triggers.push({ on: /enters/.test(m[1] as string) ? 'etb' : 'attacks', effects: [{ k: 'kirkSearch' }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^\{2\}, \{T\}: Tap two other target creatures\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, effects: [{ k: 'tapUpTo', n: 2 }] });
      continue;
    }
    if (/^\{4\}, \{T\}: Draw a card\. You may put a land card from your hand onto the battlefield tapped\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: true, effects: [{ k: 'draw', n: 1 }, { k: 'putHandUpTo', filter: { type: 'land' }, tapped: true }] });
      continue;
    }
    if (/^\{3\}, \{T\}: Target creature you control can't be blocked this turn\.?$/i.test(line)) {
      activated.push({ mana: { generic: 3 }, tap: true, target: 'ownCreature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] });
      continue;
    }
    if (/^Whenever ~ enters or attacks, reveal the top card of your library\. You may cast that card without paying its mana cost if that spell's mana value is equal to or less than the number of differently named lands you control\. If it's a land card, you may put it onto the battlefield tapped\. If that card is still on top of your library, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'spockReveal' }] });
      triggers.push({ on: 'attacks', effects: [{ k: 'spockReveal' }] });
      continue;
    }
    if (/^Whenever ~ enters or attacks, search your library and\/or graveyard for a basic land card or a card named Starship Enterprise, reveal it, and put it into your hand\. If you search your library this way, shuffle\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'kirkSearch' }] });
      triggers.push({ on: 'attacks', effects: [{ k: 'kirkSearch' }] });
      continue;
    }
    if (PLAIN_SAGAS.has(raw.name) && /^Destroy up to one other target artifact or enchantment\.?$/i.test(line)) {
      (def.saga ??= []).push({ target: 'artifactOrEnchantment', targetFilter: { notSelf: true }, mayTarget: true, effects: [{ k: 'destroy' }] });
      continue;
    }
    if (def.saga && /^II, III — Exile up to one other target permanent you control\. Return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i.test(line)) {
      const ch: Ability = { target: 'ownPermanent', targetFilter: { notSelf: true }, mayTarget: true, effects: [{ k: 'flicker' }] };
      def.saga.push(ch, ch);
      continue;
    }
    if (/^Whenever ~ attacks, up to seven target attacking creatures gain flying until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['flying'], filter: { attacking: true } }] });
      continue;
    }
    if (/^When ~ dies, create X 1\/1 white Tribble creature tokens with "This token can't block," where X is ~'s power\.?$/i.test(line)) {
      triggers.push({ on: 'dies', lastKnown: 'power', effects: [{ k: 'token', n: 0, byX: 1, power: 1, toughness: 1, name: 'Tribble', colors: ['W'], keywords: ['cantBlock'] }] });
      continue;
    }
    if (/^You may have ~ enter as a copy of any creature on the battlefield, except it isn't legendary and it has "~'s power and toughness are each equal to the number of differently named lands you control\."$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { mods: { nonLegendary: true, dynamicPT: { of: 'namedLands' } } };
      continue;
    }
    if (/^\{1\}, \{T\}: Untap two other target creatures\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1 }, tap: true, effects: [{ k: 'untapUpTo', n: 2 }] });
      continue;
    }
    if (/^Whenever ~ attacks, target creature defending player controls gets -3\/-0 until end of turn, then create a token that's a copy of ~\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', defenderTarget: true, target: 'creature', effects: [{ k: 'pump', power: -3, toughness: 0 }, { k: 'copySelf' }] });
      continue;
    }
    if (/^\{4\}, \{T\}: Target opponent exiles the top X cards of their library, where X is the number of differently named lands you control\. You may cast an instant or sorcery spell from among them without paying its mana cost\. Then that player puts the rest on the bottom of their library in a random order\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: true, target: 'opponent', effects: [{ k: 'uhura' }] });
      continue;
    }
    if (/^Whenever an opponent casts a creature spell, investigate\.?$/i.test(line)) {
      triggers.push({ on: 'cast', who: 'opp', filter: { type: 'creature' }, effects: [{ k: 'investigate', n: 1 }] });
      continue;
    }
    if (/^Affinity for Vulcans$/i.test(line)) {
      def.selfReduce = { count: { of: 'permanents', filter: { subtype: 'Vulcan' } }, per: 1 };
      continue;
    }
    if (/^When ~ enters, you gain life equal to the number of differently named lands you control\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'gain', n: 0, byX: 1, xFrom: { of: 'namedLands' } }] });
      continue;
    }
    if (/^Whenever a commander you control enters or attacks, put a \+1\/\+1 counter on it, then reveal cards from the top of your library until you reveal a land card\. Put that card onto the battlefield tapped and the rest on the bottom of your library in a random order\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', filter: { commander: true, type: 'creature' }, effects: [{ k: 'janice' }] });
      triggers.push({ on: 'creatureAttacks', filter: { commander: true }, effects: [{ k: 'janice' }] });
      continue;
    }
    if (/^Whenever (?:~|Lieutenant Sulu) becomes tapped, (?:he|it) explores\.?$/i.test(line)) {
      triggers.push({ on: 'selfTapped', effects: [{ k: 'explore' }] });
      continue;
    }
    if (/^Whenever a land you control enters, exile up to one other target creature you control\. Return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', target: 'otherCreature', targetFilter: { yours: true }, mayTarget: true, effects: [{ k: 'flicker' }] });
      continue;
    }
    if (/^\{6\}, \{T\}: You may put a creature or Spacecraft card from your hand onto the battlefield\. It enters with X additional \+1\/\+1 counters on it if it's a creature and X additional charge counters on it if it's a Spacecraft, where X is the number of differently named lands you control\.?$/i.test(line)) {
      activated.push({ mana: { generic: 6 }, tap: true, effects: [{ k: 'putHandUpTo', filter: { or: [{ type: 'creature' }, { subtype: 'Spacecraft' }] }, namedBonus: true }] });
      continue;
    }
    if (/^When ~ enters, draw three cards\. You may put up to three land cards from your hand onto the battlefield tapped\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'draw', n: 3 }, { k: 'putHandUpTo', filter: { type: 'land' }, n: 3, tapped: true }] });
      continue;
    }
    if (/^Whenever ~ or another Doctor you control enters, put a \+1\/\+1 counter on each creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'countersAll', filter: {} }] });
      triggers.push({ on: 'permanentEtb', notSelf: true, filter: { type: 'creature', subtype: 'Doctor' }, effects: [{ k: 'countersAll', filter: {} }] });
      continue;
    }
    if (/^Creatures you control with counters on them have lifelink\.?$/i.test(line)) {
      def.anthem = { power: 0, toughness: 0, keywords: ['lifelink'], filter: { counters: 'any' } };
      continue;
    }
    if (/^If you would draw a card, you may instead choose land or nonland and reveal cards from the top of your library until you reveal a card of the chosen kind\. Put that card into your hand and put all other cards revealed this way on the bottom of your library in a random order\.?$/i.test(line)) {
      def.chekov = true;
      // Each of your upkeeps: choose how your draws go until your next one.
      triggers.push({ on: 'upkeep', effects: [{ k: 'chekovAsk' }] });
      continue;
    }
    if (/^(?:Kal-if-fee — )?When (?:~|T'Pring) enters, choose another target creature you control and target creature an opponent controls\. You may have the chosen creatures fight each other\. Whenever a creature that fought this way dies this turn, you draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponentCreature', extraTargets: [{ target: 'otherCreature', targetFilter: { yours: true }, kind: 'target creature you control to fight it', friendly: true }], effects: [{ k: 'tpring' }] });
      continue;
    }
    if (/^\{T\}: Add X mana of any one color, where X is the greatest mana value among commanders you control\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'poolAny', n: 0, byX: 1, xFrom: { of: 'commanderMvHere' } }] });
      continue;
    }
    if (/^\{4\}, Sacrifice another nontoken creature: Return that card to the battlefield under its owner's control at the beginning of the next end step\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: false, sacCreature: { filter: { nontoken: true }, other: true }, effects: [{ k: 'returnSubjectEnd' }] });
      continue;
    }
    if (/^\{2\}, \{T\}: Put two charge counters on target artifact\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, target: 'artifact', effects: [{ k: 'charge', n: 2 }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, put a \+1\/\+1 counter on it for each land that player controls\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'planetKiller' }] });
      continue;
    }
    if (/^\{T\}: Each opponent exiles a card from their graveyard\. You may exile a card from your graveyard\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'botanyExile' }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, return each creature card you own exiled with it to the battlefield\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'botanyReturn' }] });
      continue;
    }
    if (/^When you cast (?:this spell|~), copy it\.?(?: \(The copy becomes a token\.\))?$/i.test(line)) {
      triggers.push({ on: 'cast', castSelf: true, effects: [{ k: 'copySpell' }] });
      continue;
    }
    if (/^Equipped creature has "Whenever ~ attacks, draw X cards, then you may put up to X land cards from your hand onto the battlefield tapped, where X is the number of other creatures you control with a Communicator attached to them\."$/i.test(line)) {
      triggers.push({ on: 'equippedAttacks', effects: [{ k: 'communicator' }] });
      continue;
    }
    if (/^Whenever a land you control enters, put four charge counters on ~\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', effects: [{ k: 'charge', n: 4, self: true }] });
      continue;
    }
    if (/^When ~ enters, it and up to one target creature you control phase out\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownCreature', mayTarget: true, effects: [{ k: 'phaseOutTarget' }, { k: 'phaseOutSelf' }] });
      continue;
    }
    if (/^Whenever a land you control enters, you may put a creature card from your hand onto the battlefield\. That creature gains haste\. At the beginning of the next end step, put it on the bottom of your library\. When you do, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', effects: [{ k: 'putHandUpTo', filter: { type: 'creature' }, farragut: true }] });
      continue;
    }
    if (/^\{4\}\{U\}: ~ becomes a copy of target creature you control until end of turn, except it isn't legendary and it's a Robot artifact in addition to its other types\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4, U: 1 }, tap: false, target: 'ownCreature', effects: [{ k: 'shoreLeave' }] });
      continue;
    }
    if (/^Each player shuffles their hand and graveyard into their library, then draws seven cards\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'echoOfEons' }] };
      continue;
    }
    if (/^If a land entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.?$/i.test(line)) {
      def.greenwarden = true;
      continue;
    }
    if (/^You may play lands from the top of your library\.?$/i.test(line)) {
      def.landsFromTop = true;
      continue;
    }
    if (/^As long as you control three or more creatures with different powers, you may cast creature spells from the top of your library\.?$/i.test(line)) {
      def.topCast = { type: 'creature' };
      def.topCastPowers = 3;
      continue;
    }
    if (/^Whenever a nontoken creature you control enters, if it doesn't have the same name as another creature you control or a creature card in your graveyard, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', filter: { type: 'creature', nontoken: true }, effects: [{ k: 'guardianProject' }] });
      continue;
    }
    if (/^Permanents you control gain hexproof and indestructible until end of turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'indestructibleAll', keywords: ['hexproof', 'indestructible'] }] };
      continue;
    }
    if (/^Whenever a land you control enters, add one mana of any color\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', effects: [{ k: 'poolAny', n: 1 }] });
      continue;
    }
    if (/^Whenever a land you control enters, create a 1\/1 green Insect creature token\. If you control six or more lands, create a token that's a copy of ~ instead\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', effects: [{ k: 'scute' }] });
      continue;
    }
    if (/^\{1\}: ~ becomes a 2\/2 creature with all creature types until end of turn\. It's still a land\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1 }, tap: false, effects: [{ k: 'animate', power: 2, toughness: 2, types: [], keywords: ['changeling'] }] });
      continue;
    }
    if (/^Draw three cards, then put two cards from your hand on top of your library in any order\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'brainstorm' }] };
      continue;
    }
    if (/^Look at the top three cards of your library, then put them back in any order\. You may shuffle\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'ponder' }] };
      continue;
    }
    if (def.spell?.effects.some((x) => x.k === 'ponder') && /^Draw a card\.?$/i.test(line)) {
      def.spell.effects.push({ k: 'draw', n: 1 });
      continue;
    }
    if (/^When ~ enters, reveal the top four cards of your library\. You may put a land card from among them into your hand\. Put the rest into your graveyard\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'satyr' }] });
      continue;
    }
    if (/^Draw a card\. You may put a land card from your hand onto the battlefield\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'draw', n: 1 }, { k: 'putHandUpTo', filter: { type: 'land' } }] };
      continue;
    }
    // Klingon Fury (Star Trek)
    if (/^Whenever you attack, exile the top X cards of your library, where X is the number of opponents you attacked this turn\. Until the end of your next turn, you may play those cards\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'impulse', n: 0, byX: 1, xFrom: { of: 'opponentsAttacked' }, until: 'next' }] });
      continue;
    }
    if (/^Whenever you attack, you may sacrifice another creature\. If you do, draw a card, then Klingons and Warriors you control get \+2\/\+2 until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'sacThen' }, { k: 'draw', n: 1 }, { k: 'pumpAll', power: 2, toughness: 2, filter: { subtypeAny: ['Klingon', 'Warrior'] } }] });
      continue;
    }
    if (/^Battle cry$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pumpAll', power: 1, toughness: 0, filter: { attacking: true }, others: true }] });
      continue;
    }
    if (/^Whenever ~ or another Klingon or Warrior you control enters, creatures you control gain lifelink until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['lifelink'] }] });
      triggers.push({ on: 'permanentEtb', notSelf: true, filter: { type: 'creature', subtypeAny: ['Klingon', 'Warrior'] }, effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['lifelink'] }] });
      continue;
    }
    if (/^Whenever ~ attacks, creatures you control get \+X\/\+X until end of turn, where X is the number of opponents you attacked this turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pumpAll', power: 0, toughness: 0, byX: 1, xFrom: { of: 'opponentsAttacked' } }] });
      continue;
    }
    if (/^Whenever you attack, put a \+1\/\+1 counter on each of up to X target creatures you control, where X is the number of opponents you attacked this turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'supportUpTo', count: 0, own: true, byX: 1, xFrom: { of: 'opponentsAttacked' } }] });
      continue;
    }
    if (/^Untap all creatures you control\. If it's a combat phase, you may end the combat phase\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'untapAll' }, { k: 'mayEndCombat' }] };
      continue;
    }
    if (/^Until end of turn, whenever a creature deals combat damage to you, destroy that creature and create a 2\/1 red Klingon Warrior creature token with haste\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'vengeance' }] };
      continue;
    }
    if (/^When ~ enters, if it was kicked, other creatures you control gain deathtouch until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { kicked: true }, effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['deathtouch'], others: true }] });
      continue;
    }
    if (/^Whenever ~ attacks, you draw X cards and lose X life, where X is the number of opponents you attacked this turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'draw', n: 0, byX: 1, xFrom: { of: 'opponentsAttacked' } }, { k: 'lose', n: 0, who: 'you', byX: 1, xFrom: { of: 'opponentsAttacked' } }] });
      continue;
    }
    if (/^You may sacrifice a Klingon or Warrior\. If you do, return all other Klingon and Warrior creature cards from your graveyard to the battlefield\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'sacThen', filter: { subtypeAny: ['Klingon', 'Warrior'] } }, { k: 'reanimateAll', filter: { subtypeAny: ['Klingon', 'Warrior'] } }] };
      continue;
    }
    if (/^You may have ~ enter as a copy of a creature card in a graveyard, except he's a Klingon Spy in addition to his other types and has menace\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { anyGraveyard: true, mods: { addTypes: ['Klingon', 'Spy'], addKeywords: ['menace'] } };
      continue;
    }
    if (/^\{T\}: Choose a color\. Add an amount of mana of that color equal to the number of opponents you attacked this turn\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'poolAny', n: 0, byX: 1, xFrom: { of: 'opponentsAttacked' } }] });
      continue;
    }
    if (/^Klingon spells and Warrior spells you cast cost \{1\} less to cast\.?$/i.test(line)) {
      def.reduce = { filter: { subtypeAny: ['Klingon', 'Warrior'] }, n: 1 };
      continue;
    }
    if (/^Whenever another Klingon or Warrior you control enters, ~ deals 1 damage to each opponent\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', notSelf: true, filter: { type: 'creature', subtypeAny: ['Klingon', 'Warrior'] }, effects: [{ k: 'lose', n: 1, who: 'eachOpp' }] });
      continue;
    }
    if (/^Whenever ~ attacks, goad up to X target creatures, where X is the number of opponents you attacked this turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'goadUpTo', n: 0, byX: 1, xFrom: { of: 'opponentsAttacked' } }] });
      continue;
    }
    if (/^When ~ enters, create a number of 2\/1 red Klingon Warrior creature tokens with haste equal to the number of opponents you have\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'token', n: 0, byX: 1, xFrom: { of: 'opponents' }, power: 2, toughness: 1, name: 'Klingon Warrior', subtypes: ['Klingon', 'Warrior'], colors: ['R'], keywords: ['haste'] }] });
      continue;
    }
    if (/^Creatures you control have melee\.?$/i.test(line)) {
      triggers.push({ on: 'creatureAttacks', effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1, xFrom: { of: 'opponentsAttacked' }, subject: true }] });
      continue;
    }
    if (/^Whenever you attack, Klingons and Warriors you control get \+2\/\+0 and gain trample until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'pumpAll', power: 2, toughness: 0, keywords: ['trample'], filter: { subtypeAny: ['Klingon', 'Warrior'] } }] });
      continue;
    }
    if (/^When ~ enters, gain control of target creature an opponent controls until end of turn\. Untap it\. Until end of turn, it gains trample, haste, and "Whenever ~ deals combat damage to a player, create that many tapped Treasure tokens\."$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponentCreature', effects: [{ k: 'borrow', untap: true, haste: true }, { k: 'pump', power: 0, toughness: 0, keywords: ['trample'] }, { k: 'grilkaHit' }] });
      continue;
    }
    if (/^When ~ enters, choose target creature an opponent controls\. ~ and that creature are goaded for as long as you control ~\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponentCreature', effects: [{ k: 'goadLinked' }] });
      continue;
    }
    if (/^Whenever one or more goaded creatures attack, put a \+1\/\+1 counter on target creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'goadedAttackOnce', target: 'ownCreature', effects: [{ k: 'counters', n: 1 }] });
      continue;
    }
    if (/^At the beginning of your end step, each player creates two 1\/1 white Tribble creature tokens with "This token can't block\."$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'tribbles' }] });
      continue;
    }
    if (/^All Tribbles get \+1\/\+0 and are goaded\.?$/i.test(line)) {
      // The goad comes with the Tribbles the source makes (docs/PLAN.md).
      def.anthem = { power: 1, toughness: 0, all: true, filter: { subtype: 'Tribble' } };
      continue;
    }
    if (/^~ costs \{1\} less to cast for each opponent you attacked this turn\.?$/i.test(line)) {
      def.selfReduce = { count: { of: 'opponentsAttacked' }, per: 1 };
      continue;
    }
    if (/^Untap all creatures that attacked this turn\. After this main phase, there is an additional combat phase followed by an additional main phase\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'untapAttackedTurn' }, { k: 'seizeDay' }] };
      continue;
    }
    if (/^Whenever ~ attacks, add one mana of any color\. Until end of turn, you don't lose this mana as steps and phases end\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'poolAny', n: 1, allTurn: true }] });
      continue;
    }
    if (/^\{T\}: Each player reveals the top card of their library, then draws a card\. ~ deals X damage to a random opponent, where X is the greatest mana value among cards revealed this way\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'alexander' }] });
      continue;
    }
    if (/^When ~ dies, exile up to two target creatures\.?$/i.test(line)) {
      triggers.push({ on: 'dies', effects: [{ k: 'exileUpTo', n: 2, filter: { type: 'creature' } }] });
      continue;
    }
    if (/^Whenever another Klingon or Warrior you control dies, ~ deals 1 damage to each opponent\.?$/i.test(line)) {
      triggers.push({ on: 'anyDies', yours: true, notSelf: true, filter: { type: 'creature', subtypeAny: ['Klingon', 'Warrior'] }, effects: [{ k: 'lose', n: 1, who: 'eachOpp' }] });
      continue;
    }
    if (/^When ~ dies, you may put a creature card with mana value 3 or less from your hand onto the battlefield\.?$/i.test(line)) {
      triggers.push({ on: 'dies', effects: [{ k: 'putHandUpTo', filter: { type: 'creature', maxMv: 3 } }] });
      continue;
    }
    if (/^Whenever you attack, for each opponent you attacked this turn, create a tapped and attacking 2\/1 red Klingon Warrior creature token with haste\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'riteTokens' }] });
      continue;
    }
    if (PLAIN_SAGAS.has(raw.name) && /^Each opponent sacrifices a nontoken creature of their choice\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'sacrifice', who: 'eachOpp', nontoken: true }] });
      continue;
    }
    if (def.saga && /^For each opponent, you create a 2\/1 red Klingon Warrior creature token with haste\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'token', n: 0, byX: 1, xFrom: { of: 'opponents' }, power: 2, toughness: 1, name: 'Klingon Warrior', subtypes: ['Klingon', 'Warrior'], colors: ['R'], keywords: ['haste'] }] });
      continue;
    }
    if (def.saga && /^Exile target player's graveyard\. Each opponent loses life equal to the number of creature cards exiled this way\.?$/i.test(line)) {
      def.saga.push({ target: 'player', effects: [{ k: 'sinsExile' }] });
      continue;
    }
    if (/^Klingons and Warriors you control have vigilance\.?$/i.test(line)) {
      def.anthem = { power: 0, toughness: 0, keywords: ['vigilance'], filter: { subtypeAny: ['Klingon', 'Warrior'] } };
      continue;
    }
    if ((m = /^(When ~ enters|Whenever ~ attacks), one or two target Klingons and\/or Warriors you control gain flying until end of turn\.?$/i.exec(line))) {
      triggers.push({ on: /enters/.test(m[1] as string) ? 'etb' : 'attacks', target: 'ownCreature', targetFilter: { subtypeAny: ['Klingon', 'Warrior'] }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['flying'] }] });
      continue;
    }
    if (/^During your turn, ~ and creatures you control have hexproof\.?$/i.test(line)) {
      def.anthem = { power: 0, toughness: 0, itself: true, keywords: ['hexproof'], cond: { yourTurn: true } };
      continue;
    }
    if (/^Equipped creature gets \+2\/\+2 and has "Whenever ~ attacks, look at the top five cards of your library\. You may put a Klingon or Warrior creature card from among them onto the battlefield\. Put the rest on the bottom of your library in a random order\."$/i.test(line)) {
      def.grants = { power: 2, toughness: 2 };
      triggers.push({ on: 'equippedAttacks', effects: [{ k: 'lookPut', n: 5, filter: { type: 'creature', subtypeAny: ['Klingon', 'Warrior'] } }] });
      continue;
    }
    if (/^At the beginning of each upkeep, creatures you control gain flying until end of turn if a creature you control has flying\. The same is true for fear, first strike, double strike, landwalk, protection, trample, and vigilance\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', who: 'any', effects: [{ k: 'concerted' }] });
      continue;
    }
    if (/^Whenever one or more creatures attack, you may have target attacking creature gain double strike until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'anyAttack', target: 'attackingCreature', mayTarget: true, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['doubleStrike'] }] });
      continue;
    }
    if (/^You draw X cards and lose X life, where X is the number of colors of mana spent to cast ~\.?$/i.test(line)) {
      // The colours spent are taken as your commander's colours (docs/PLAN.md).
      def.spell = { effects: [{ k: 'draw', n: 0, byX: 1, xFrom: { of: 'identity' } }, { k: 'lose', n: 0, who: 'you', byX: 1, xFrom: { of: 'identity' } }] };
      continue;
    }
    if (/^If ~ hasn't been exerted this turn, you may exert it as it attacks\. When you do, untap all other creatures you control and after this phase, there is an additional combat phase\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pickOne', options: [[{ k: 'celebrant' }], [{ k: 'pass' }]] }] });
      continue;
    }
    if (/^Goad all creatures you don't control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'goadAll' }] };
      continue;
    }
    if (/^Whenever a creature you control attacks, it gets \+1\/\+0 until end of turn for each other attacking creature that shares a creature type with it\.?$/i.test(line)) {
      triggers.push({ on: 'creatureAttacks', effects: [{ k: 'animosity' }] });
      continue;
    }
    if (/^After the second main phase this turn, there's an additional combat phase followed by an additional main phase\. At the beginning of that combat, untap all creatures that attacked this turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'worldAtWar' }] };
      continue;
    }
    if (/^Destroy all nonland permanents with mana value 1 or less\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'destroyPermanents', filter: { notType: 'land', maxMv: 1 } }] };
      continue;
    }
    if (/^Equipped creature gets \+2\/\+2 and has protection from white and from black\.?$/i.test(line)) {
      def.grants = { power: 2, toughness: 2, protection: ['W', 'B'] };
      continue;
    }
    if (/^Whenever equipped creature deals combat damage to a player, you gain 3 life and you may return up to one target creature card from your graveyard to your hand\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', equippedHost: true, effects: [{ k: 'gain', n: 3 }, { k: 'regrowUpTo', filter: { type: 'creature' } }] });
      continue;
    }
    if (/^Exile target artifact or enchantment\. If you cast ~ during your main phase, you may exile up to one other target artifact or enchantment\.?$/i.test(line)) {
      def.spell = { target: 'artifactOrEnchantment', effects: [{ k: 'exile' }, { k: 'exileUpTo', n: 1, filter: { artifactOrEnchantment: true }, mainOnly: true, notTarget: true }] };
      continue;
    }
    if (/^Exile target nonland permanent\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'exile' }] };
      continue;
    }
    if (/^As an additional cost to cast ~, sacrifice a nonland permanent\.?$/i.test(line)) {
      def.sacToCast = { notType: 'land' };
      continue;
    }
    // Federation Fleet (Star Trek)
    if (/^Whenever another historic permanent you control with mana value 3 or greater enters, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', notSelf: true, filter: { historic: true, minMv: 3 }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, put a \+1\/\+1 counter on up to one other target creature and two charge counters on up to one target Spacecraft\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, target: 'otherCreature', mayTarget: true, effects: [{ k: 'counters', n: 1 }, { k: 'charge', n: 2, best: true }] });
      continue;
    }
    if (/^Whenever one or more Officers you control deal combat damage to a player, you draw a card and create a 1\/1 red Officer creature token\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', filter: { subtype: 'Officer' }, batch: true, effects: [{ k: 'draw', n: 1 }, { k: 'token', n: 1, power: 1, toughness: 1, name: 'Officer', colors: ['R'] }] });
      continue;
    }
    if (/^\{2\}, Tap an untapped creature you control: ~ can't be blocked this turn\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: false, tapFilter: { n: 1, filter: { type: 'creature' } }, effects: [{ k: 'selfKeyword', keyword: 'unblockable' }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, each player reveals the top card of their library, then draws a card\. For each nonland card revealed this way, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', effects: [{ k: 'parley' }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, put a \+1\/\+1 counter on each of up to three target creatures\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, effects: [{ k: 'supportUpTo', count: 3 }] });
      continue;
    }
    if (/^Whenever another creature you control enters, if it has greater power than (?:~|Ensign Kim), put a \+1\/\+1 counter on (?:~|Ensign Kim)\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', notSelf: true, filter: { type: 'creature' }, effects: [{ k: 'kimGrow' }] });
      continue;
    }
    if (/^\{2\}, Remove two \+1\/\+1 counters from among creatures you control: Draw a card\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: false, removePlus: 2, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^You may have ~ enter as a copy of any creature card in your graveyard that was put there from the battlefield this turn, except her name is ~ and she's a legendary Trill in addition to her other types\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { diedThisTurn: true, mods: { name: raw.name, legendary: true, addTypes: ['Trill'] } };
      continue;
    }
    if (/^\{1\}, \{T\}: Put a \+1\/\+1 counter on each creature you control that entered this turn\. If you put two or more \+1\/\+1 counters on creatures this way, draw a card\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1 }, tap: true, effects: [{ k: 'guinan' }] });
      continue;
    }
    if (/^Whenever ~ attacks, return target creature card with mana value X or less from your graveyard to the battlefield, where X is ~'s power\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', mvUpToPower: true, target: 'ownGraveyardCard', targetFilter: { type: 'creature' }, effects: [{ k: 'reanimate' }] });
      continue;
    }
    if (/^Whenever ~ or another nontoken legendary permanent you control enters, create a Food token\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'food', n: 1 }] });
      triggers.push({ on: 'permanentEtb', notSelf: true, filter: { legendary: true, token: false }, effects: [{ k: 'food', n: 1 }] });
      continue;
    }
    if (/^\{4\}, Sacrifice a Food: Destroy target artifact\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: false, sacPermanent: { subtype: 'Food' }, target: 'artifact', effects: [{ k: 'destroy' }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, double the number of each kind of counter on target artifact or creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, target: 'ownPermanent', targetFilter: { or: [{ artifact: true }, { type: 'creature' }] }, effects: [{ k: 'doubleOn' }] });
      continue;
    }
    if ((m = /^Whenever you draw your second card each turn, discover (\d+)\.?$/i.exec(line))) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, effects: [{ k: 'discover', castMv: Number(m[1]) }] });
      continue;
    }
    if (/^~ can't be blocked if you control a Spacecraft\.?$/i.test(line)) {
      def.unblockableIf = { subtype: 'Spacecraft' };
      continue;
    }
    if (/^At the beginning of your end step, put a time counter on ~, then draw X cards, where X is the number of time counters on her\. Then if she has nine or more time counters on her, sacrifice her\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'kes' }] });
      continue;
    }
    if (/^Historic creatures you control have flying\.?$/i.test(line)) {
      def.anthem = { power: 0, toughness: 0, keywords: ['flying'], filter: { historic: true } };
      continue;
    }
    if (/^\{T\}: Draw a card, then discard a card\. When you discard a nonland card this way, put two charge counters on up to one target artifact\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'lootCharge' }] });
      continue;
    }
    if (/^Exile two target permanents you control\. Return those cards to the battlefield under their owner's control at the beginning of the next end step\.?$/i.test(line)) {
      def.spell = { target: 'ownPermanent', effects: [{ k: 'flicker', second: true }] };
      continue;
    }
    if (/^When ~ enters during the declare attackers step, choose up to two target attacking creatures\. For each of them, you may reselect which player or permanent that creature is attacking\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { attackersStep: true }, effects: [{ k: 'reselect', n: 2 }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, create two tapped Treasure tokens\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, effects: [{ k: 'treasureTapped' }, { k: 'treasureTapped' }] });
      continue;
    }
    if (/^\{2\}, \{T\}: Surveil 2, then you may reveal the top card of your library\. If an artifact card is revealed this way, draw a card\. If you don't draw a card this way, put two \+1\/\+1 counters on ~\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, effects: [{ k: 'surveil', n: 2 }, { k: 'belanna' }] });
      continue;
    }
    if (/^\{T\}: Target opponent whose turn it is may cast a spell from their hand without paying its mana cost\. If they do, you copy that spell\. You may choose new targets for the copy\. If they don't, you draw a card\.?$/i.test(line)) {
      // The opponent always declines here: you draw a card (docs/PLAN.md).
      activated.push({ tap: true, cond: { oppTurn: true }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, create a token that's a copy of another target creature you control, except it isn't legendary, it's an Illusion artifact in addition to its other types, and it has haste\. Exile that token at the beginning of the next end step\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, target: 'otherCreature', targetFilter: { yours: true }, effects: [{ k: 'copyToken', mods: { nonLegendary: true, addTypes: ['Illusion'], artifact: true, addKeywords: ['haste'], exileEnd: true } }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, creatures you control gain flying, double strike, vigilance, and haste until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['flying', 'doubleStrike', 'vigilance', 'haste'] }] });
      continue;
    }
    if (def.saga && /^You may put a Spacecraft card from your hand or graveyard onto the battlefield\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'putSpacecraft' }] });
      continue;
    }
    if (PLAIN_SAGAS.has(raw.name) && /^The owner of up to one target creature draws two cards, then shuffles that creature into their library\.?$/i.test(line)) {
      (def.saga ??= []).push({ target: 'creature', mayTarget: true, effects: [{ k: 'tuckDraw' }] });
      continue;
    }
    if (def.saga && /^You and target opponent each draw two cards\.?$/i.test(line)) {
      def.saga.push({ target: 'opponent', effects: [{ k: 'draw', n: 2 }, { k: 'draw', n: 2, who: 'target' }] });
      continue;
    }
    if (/^Whenever you draw your second card each turn, one or two target creatures each get \+2\/\+0 and gain lifelink until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'youDraw', cond: { secondDraw: true }, target: 'creature', effects: [{ k: 'pump', power: 2, toughness: 0, keywords: ['lifelink'] }] });
      continue;
    }
    if (/^When ~ enters or dies, you may discard your hand\. If you do, draw a card for each card discarded this way\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'redrawHand' }] });
      triggers.push({ on: 'dies', effects: [{ k: 'redrawHand' }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to an opponent, it deals that much damage to each other opponent\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'damageOtherOpps', ifSourcePower: 0 }] });
      continue;
    }
    if (/^Whenever ~ attacks, create a tapped and attacking 4\/3 colorless Spacecraft Illusion artifact creature token with flying\. Exile that token at end of combat\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'attackingToken', power: 4, toughness: 3, name: 'Spacecraft Illusion', subtypes: ['Spacecraft', 'Illusion'], keywords: ['flying'] }] });
      continue;
    }
    if (/^Create X 1\/1 green and white Citizen creature tokens\. Creatures you control gain indestructible until end of turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'token', n: 0, byX: 1, power: 1, toughness: 1, name: 'Citizen', colors: ['G', 'W'] }, { k: 'pumpAll', power: 0, toughness: 0, keywords: ['indestructible'] }] };
      continue;
    }
    if (/^When (?:~|Loran) enters, destroy up to one target artifact or enchantment\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'artifactOrEnchantment', mayTarget: true, effects: [{ k: 'destroy' }] });
      continue;
    }
    if (/^\{T\}: You and target opponent each draw a card\.?$/i.test(line)) {
      activated.push({ tap: true, target: 'opponent', effects: [{ k: 'draw', n: 1 }, { k: 'draw', n: 1, who: 'target' }] });
      continue;
    }
    if (/^At the beginning of each player's end step, that player draws a card\. If the player is your opponent and has four or more cards in hand, ~ deals 2 damage to that player\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'draw', n: 1 }] });
      triggers.push({ on: 'endStep', who: 'opp', effects: [{ k: 'feveredBurn' }] });
      continue;
    }
    if (/^Exile target nonland permanent\. Each player other than its controller creates a token that's a copy of it\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'fracture' }] };
      continue;
    }
    if (/^If you would gain life, you gain twice that much life instead\.?$/i.test(line)) {
      def.lifeDouble = true;
      continue;
    }
    if (/^If you would draw a card except the first one you draw in each of your draw steps, draw two cards instead\.?$/i.test(line)) {
      def.archive = true;
      continue;
    }
    if (/^At the beginning of each player's draw step, if ~ is untapped, that player draws an additional card\.?$/i.test(line)) {
      def.howling = true;
      continue;
    }
    if (/^\{T\}, Sacrifice ~: Put your commander into your hand from the command zone\.?$/i.test(line)) {
      activated.push({ tap: true, sacrifice: true, effects: [{ k: 'beacon' }] });
      continue;
    }
    if ((m = /^((?:\{[^}]+\})*\{[WUBRG]\}(?:\{[^}]+\})*), \{T\}: Draw a card, then discard a card\.?$/i.exec(line))) {
      activated.push({ mana: parseManaCost(m[1] as string).cost, tap: true, effects: [{ k: 'draw', n: 1 }, { k: 'discard', n: 1 }] });
      continue;
    }
    if (/^Until your next turn, creatures can't attack you\. Exile ~ with three time counters on it\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'noAttackYou' }, { k: 'resuspend', time: 3 }] };
      def.resolveTo = 'exile';
      continue;
    }
    if ((m = /^Suspend (\d+)—((?:\{[^}]+\})+)$/i.exec(line))) {
      activated.push({ mana: parseManaCost(m[2] as string).cost, tap: false, sorcery: true, fromHand: true, suspend: Number(m[1]), effects: [] });
      continue;
    }
    if (/^Draw two cards, then discard two cards\. Untap up to three lands\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'draw', n: 2 }, { k: 'discard', n: 2 }, { k: 'untapLands', n: 3 }] };
      continue;
    }
    if (/^Destroy target creature\.(?: It can't be regenerated\.)? Its controller creates a 3\/3 green Ape creature token\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'destroy' }, { k: 'tokenForTarget', power: 3, toughness: 3, name: 'Ape', colors: ['G'] }] };
      continue;
    }
    if (/^You gain 2 life, draw two cards, then discard two cards\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'gain', n: 2 }, { k: 'draw', n: 2 }, { k: 'discard', n: 2 }] };
      continue;
    }
    if (/^\{2\}, \{T\}, Sacrifice ~: Exile any number of target players' graveyards\. Draw a card\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, sacrifice: true, effects: [{ k: 'exileOppGraveyards', target: true }, { k: 'draw', n: 1 }] });
      continue;
    }
    if ((m = /^\{T\}, Sacrifice ~: Search your library for a basic (Plains|Island|Swamp|Mountain|Forest), (Plains|Island|Swamp|Mountain|Forest), or (Plains|Island|Swamp|Mountain|Forest) card, put it onto the battlefield tapped, then shuffle\.?$/i.exec(line))) {
      activated.push({ tap: true, sacrifice: true, effects: [{ k: 'ramp', n: 1, tapped: true, types: [m[1] as string, m[2] as string, m[3] as string] }] });
      continue;
    }
    // The Fantastic Four (Marvel)
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, create a 0\/3 colorless Wall creature token with defender and reach\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'token', n: 1, power: 0, toughness: 3, name: 'Wall', colors: [], keywords: ['defender', 'reach'] }] });
      continue;
    }
    if (/^Whenever you attack, you may pay \{R\}\{G\}\{W\}\{U\}\. When you do, target creature gets \+1\/\+0 until end of turn for each creature you control and can't be blocked this turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', pay: { generic: 0, R: 1, G: 1, W: 1, U: 1 }, target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, powerOnly: true, keywords: ['unblockable'], xFrom: { of: 'permanents', filter: { type: 'creature' } } }] });
      continue;
    }
    if (/^\{R\}\{G\}\{W\}\{U\}, \{T\}: Copy target triggered ability you control twice\. You may choose new targets for the copies\.?$/i.test(line)) {
      activated.push({ mana: { generic: 0, R: 1, G: 1, W: 1, U: 1 }, tap: true, cond: { triggerOnStack: true }, effects: [{ k: 'copyTrigger', n: 2 }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, ~ gains flying, double strike, and haste until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['flying', 'doubleStrike', 'haste'] }] });
      continue;
    }
    if (/^Whenever ~ attacks, you may pay \{R\}\{G\}\{W\}\{U\}\. If you do, until end of turn, whenever he deals combat damage to an opponent, he deals that much damage to each other opponent\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', pay: { generic: 0, R: 1, G: 1, W: 1, U: 1 }, effects: [{ k: 'torch' }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, put four \+1\/\+1 counters on ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'countersSelf', n: 4 }] });
      continue;
    }
    if (/^Whenever ~ attacks, you may pay \{R\}\{G\}\{W\}\{U\}\. When you do, double the number of each kind of counter on any number of target permanents you control\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', pay: { generic: 0, R: 1, G: 1, W: 1, U: 1 }, effects: [{ k: 'doubleCountersAll' }] });
      continue;
    }
    if (/^When ~ enters, exile target permanent\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'permanent', effects: [{ k: 'exile' }] });
      continue;
    }
    if (/^(?:Insatiable Hunger — )?~ attacks an opponent with the most life among your opponents each combat if able unless you control a creature named Silver Surfer, ~'s Herald\.?$/i.test(line)) {
      def.mustAttackMostLife = true;
      continue;
    }
    if ((m = /^When ~ enters, you may search your library for a card named (.+?), reveal it, put it into your hand, then shuffle\.?$/i.exec(line))) {
      const named = (m[1] as string).replace(/~/g, raw.name.split(',')[0] as string);
      triggers.push({ on: 'etb', effects: [{ k: 'tutorName', name: named === 'Galactus, Devourer of Worlds' || /Galactus/.test(named) ? 'Galactus, Devourer of Worlds' : named }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, until the end of your next turn, target creature attacks that player each combat if able\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, target: 'creature', effects: [{ k: 'surferForce' }] });
      continue;
    }
    if (/^Up to four target permanents you control gain indestructible until end of turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'upToIndestructible', n: 4 }] };
      continue;
    }
    if (/^As an additional cost to cast ~, sacrifice a legendary creature\.?$/i.test(line)) {
      def.sacToCast = { legendary: true };
      continue;
    }
    if (/^Exile all creatures and graveyards\. Put ~ on the bottom of its owner's library\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'nullify' }] };
      def.resolveTo = 'bottom';
      continue;
    }
    if ((m = /^The "legend rule" doesn't apply to (creatures|tokens|creature tokens|(\w+)s) you control\.?$/i.exec(line))) {
      const what = (m[1] as string).toLowerCase();
      def.noLegendRule = what === 'creatures' ? { creature: true } : what === 'tokens' ? { token: true } : what === 'creature tokens' ? { creature: true, token: true } : { subtype: m[2] as string };
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, create a token that's a copy of ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'copySelfToken' }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, put a \+1\/\+1 counter on ~\. When you do, ~ and up to one other target creature you control can't be blocked this turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, target: 'otherCreature', targetFilter: { yours: true }, mayTarget: true, effects: [{ k: 'lockjaw' }] });
      continue;
    }
    if (/^Whenever you cast your first noncreature spell each turn, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { notType: 'creature' }, firstNoncreature: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, create a Treasure token\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'treasure', n: 1 }] });
      continue;
    }
    if (/^(?:Sense the Good — )?At the beginning of your end step, each player gains control of all creatures they own\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'returnControl' }] });
      continue;
    }
    if (/^Put X \+1\/\+1 counters on target creature, where X is the number of noncreature, nonland cards in your graveyard\. It gains flying until end of turn\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'counters', n: 0, xFrom: { of: 'graveyard', filter: { typeAny: ['instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'] } } }, { k: 'pump', power: 0, toughness: 0, keywords: ['flying'] }] };
      continue;
    }
    if ((m = /^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, discover (\d+)\.?(?: \(.*\))?$/i.exec(line))) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'discover', castMv: Number(m[1]) }] });
      continue;
    }
    if (/^Put X \+1\/\+1 counters on target creature you control\. It deals damage equal to its power to each other creature\.?$/i.test(line)) {
      def.spell = { target: 'ownCreature', effects: [{ k: 'counters', n: 0, byX: 1 }, { k: 'novaFlame' }] };
      continue;
    }
    if (/^Whenever a player casts a noncreature spell, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'cast', who: 'any', filter: { notType: 'creature' }, effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^(?:Lethal Voice — )?Whenever ~ becomes the target of a spell or ability an opponent controls, destroy target nonland permanent that player controls\.?$/i.test(line)) {
      def.lethalVoice = true;
      triggers.push({ on: 'ownCreatureTargeted', byOpp: true, target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'destroy' }] });
      continue;
    }
    if (/^At the beginning of your first main phase, add four mana in any combination of colors\.?$/i.test(line)) {
      triggers.push({ on: 'firstMain', effects: [{ k: 'poolAny', n: 4 }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, you may copy it\. You may choose new targets for the copy\. Do this only once each turn\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { notType: 'creature' }, oncePerTurn: true, effects: [{ k: 'copySpell' }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, ~ deals X damage to each opponent, where X is the number of colors that spell is\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { notType: 'creature' }, effects: [{ k: 'crystal' }] });
      continue;
    }
    if (/^~'s power is equal to the greatest mana value among noncreature permanents you control and noncreature cards in your graveyard\.?$/i.test(line)) {
      def.dynamicPower = { of: 'greatestNoncreatureMv' };
      continue;
    }
    if (/^You may cast ~ from your graveyard by discarding a card in addition to paying its other costs\.?$/i.test(line)) {
      def.gyDiscard = true;
      continue;
    }
    if (/^You draw X cards and gain X life, where X is the number of colors among permanents you control and spells you've cast this turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'firstFamily' }] };
      continue;
    }
    if (/^Whenever ~ attacks a player who has more life than you, other creatures you control attacking that player get \+2\/\+0 until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'namor' }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, exile target instant or sorcery card from your graveyard chosen at random\. At the beginning of your next upkeep, you may cast that card without paying its mana cost\. If that spell would be put into your graveyard, exile it instead\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'powerPack' }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to an opponent, you draw a card and that player may draw a card\. If they do, that player can't attack you or permanents you control during their next turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'lumpkin' }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, you may have ~ become an artifact creature until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { notType: 'creature' }, effects: [{ k: 'animateSelf' }] });
      continue;
    }
    if (/^Whenever you cast your fourth noncreature spell each turn, you may sacrifice ~\. If you do, create four 4\/4 colorless Construct artifact creature tokens with flying and haste\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { notType: 'creature' }, fourthNoncreature: true, effects: [{ k: 'fantasticar' }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you've cast a noncreature spell this turn, surveil (\d+)\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { noncreatureCast: true }, effects: [{ k: 'surveil', n: Number(/surveil (\d+)/i.exec(line)?.[1] ?? 1) }] });
      continue;
    }
    if (/^\{1\}, \{T\}: Add one mana of any color\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1 }, tap: true, effects: [{ k: 'poolAny', n: 1 }] });
      continue;
    }
    if (/^\{2\}, \{T\}: Exile target card from an opponent's graveyard\. If it's a creature card, draw a card\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, target: 'graveyardCard', targetFilter: { notYours: true }, effects: [{ k: 'portalExile' }] });
      continue;
    }
    if (/^At the beginning of your upkeep, if there are four or more creature cards exiled with ~, flip a coin\. If you lose the flip, sacrifice ~ and return a card exiled with it at random to its owner's hand\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', cond: { portalFour: true }, effects: [{ k: 'portalFlip' }] });
      continue;
    }
    if (/^Whenever an opponent casts their (first|second) spell each turn, (?:you create a Treasure token|that player exiles the top card of their library\. If it's a nonland card, you may cast it without paying its mana cost)\.?$/i.test(line)) {
      const n = /first/i.test(line) ? 1 : 2;
      triggers.push({ on: 'cast', who: 'opp', casterSpellN: n, effects: [/Treasure/.test(line) ? { k: 'treasure', n: 1 } : { k: 'dilation' }] });
      continue;
    }
    if (/^Create a token that's a copy of target creature you control, except it isn't legendary\.?$/i.test(line)) {
      def.spell = { target: 'ownCreature', effects: [{ k: 'copyToken', mods: { nonLegendary: true } }] };
      continue;
    }
    if (/^Draw cards equal to the number of cards in target opponent's hand\.?$/i.test(line)) {
      def.spell = { target: 'opponent', effects: [{ k: 'drawTargetHand' }] };
      continue;
    }
    if (/^Cascade(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'cast', castSelf: true, effects: [{ k: 'cascade', mv: Object.values(def.cost).reduce((a: number, b) => a + (typeof b === 'number' ? b : 0), 0) }] });
      continue;
    }
    if (/^Untap target creature\. After this main phase, there is an additional combat phase followed by an additional main phase\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'seizeDay' }] };
      continue;
    }
    if (/^When you next cast an instant or sorcery spell this turn, copy that spell\. You may choose new targets for the copy\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'galvanic' }] };
      continue;
    }
    if (/^Goad all creatures your opponents control\. Until your next turn, those creatures can't block\.?(?: \(.*\))?$/i.test(line)) {
      def.spell = { effects: [{ k: 'taunt' }] };
      continue;
    }
    if (/^Lands you control have "\{T\}: Add one mana of any color\."$/i.test(line)) {
      def.lanternLands = true;
      continue;
    }
    if (/^\{2\}: ~ becomes a copy of target artifact, creature, enchantment, or land until end of turn\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: false, target: 'permanent', targetFilter: { notSelf: true, notType: 'planeswalker' }, effects: [{ k: 'mirrorTarget' }] });
      continue;
    }
    if (/^\{T\}, Sacrifice ~: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle\. Then if you control four or more lands, untap that land\.?$/i.test(line)) {
      activated.push({ tap: true, sacrifice: true, effects: [{ k: 'ramp', n: 1, tapped: true, basic: true, untapIfLands: 4 }] });
      continue;
    }
    if (/^If a triggered ability of a legendary creature you control triggers, that ability triggers an additional time\.?$/i.test(line)) {
      def.annieDouble = true;
      continue;
    }
    if (/^Look at the top five cards of your library\. Put any number of permanent cards from among them onto the battlefield and the rest into your hand\. Exile ~\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'genesis' }] };
      def.resolveTo = 'exile';
      continue;
    }
    if (/^Whenever one or more tokens you control enter, you may draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', filter: { token: true }, batch: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^\{4\}, \{T\}: Add four mana in any combination of colors\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: true, effects: [{ k: 'poolAny', n: 4 }] });
      continue;
    }
    if (/^\{4\}, \{T\}: Draw a card\. Activate only if you control a creature with toughness 4 or greater\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: true, cond: { toughness: 4 }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Destroy target artifact or creature\. Its controller creates a 2\/2 white Ox creature token\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { or: [{ artifact: true }, { type: 'creature' }] }, effects: [{ k: 'destroy' }, { k: 'oxForTarget' }] };
      continue;
    }
    if ((m = /^Flashback—((?:\{[^}]+\})+), Pay (\d+) life\.?$/i.exec(line))) {
      def.flashback = parseManaCost(m[1] as string).cost;
      def.flashbackLife = Number(m[2]);
      continue;
    }
    if (/^Search your library for a basic land card, put it onto the battlefield, then shuffle\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'ramp', n: 1, tapped: false, basic: true }] };
      continue;
    }
    if (/^Look at the top three cards of your library\. Put one of them into your hand, put one of them on the bottom of your library, and exile one of them\. You may play the exiled card this turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'expressive' }] };
      continue;
    }
    // Avengers Assemble (Marvel)
    if (/^Whenever another Hero you control enters, it gains vigilance and haste until end of turn\. Put a \+1\/\+1 counter on that Hero and a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { subtype: 'Hero' }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['vigilance', 'haste'], subject: true }, { k: 'countersSubject', n: 1 }, { k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^~ costs \{2\} less to cast if a player attacked you during their last turn\.?$/i.test(line)) {
      def.reduceAttacked = { n: 2 };
      continue;
    }
    if (/^~ costs \{2\} less to cast if a creature is attacking you\.?$/i.test(line)) {
      def.reduceAttacked = { n: 2, now: true };
      continue;
    }
    if (/^Destroy all creatures\. You gain 1 life for each creature destroyed this way\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'wrathGain' }] };
      continue;
    }
    if (/^Whenever ~ deals? combat damage to a player, create that many 1\/1 white Bird creature tokens with flying, then put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'token', n: 0, byX: 1, power: 1, toughness: 1, name: 'Bird', colors: ['W'], keywords: ['flying'] }, { k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^Whenever ~ attacks, put a \+1\/\+1 counter on him\. He gains indestructible until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'countersSelf', n: 1 }, { k: 'pump', power: 0, toughness: 0, keywords: ['indestructible'] }] });
      continue;
    }
    if (/^Whenever ~ is dealt damage for the first time each turn, put that many \+1\/\+1 counters on him\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'dealtDamage', oncePerTurn: true, effects: [{ k: 'countersSelfX' }] });
      continue;
    }
    if (/^Return target creature card from your graveyard to the battlefield\. If a Hero enters this way, it enters with two additional \+1\/\+1 counters on it\.?$/i.test(line)) {
      def.spell = { target: 'graveyardCreature', effects: [{ k: 'reanimate', counterIf: { subtype: 'Hero', n: 2 } }] };
      continue;
    }
    if (/^Choose target creature you control\. Until end of turn, all damage that would be dealt to you and creatures you control is dealt to the chosen creature instead(?: \(if it's still on the battlefield\))?\. When that creature dies this turn, put its counters on up to one target creature you control and draw a card\.?$/i.test(line)) {
      def.spell = { target: 'ownCreature', effects: [{ k: 'heroicSacrifice' }] };
      continue;
    }
    if (/^Whenever ~ attacks, return target creature card with mana value less than or equal to ~'s power from your graveyard to the battlefield\. If a Hero enters this way, it enters with an additional \+1\/\+1 counter on it\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', mvUpToPower: true, target: 'graveyardCreature', effects: [{ k: 'reanimate', counterIf: { subtype: 'Hero', n: 1 } }] });
      continue;
    }
    if (/^Whenever ~ attacks, other attacking modified creatures gain flying until end of turn\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'grantAttackers', keywords: ['flying'], modified: true, others: true }] });
      continue;
    }
    if (/^Whenever ~ attacks, attacking modified creatures you control gain double strike until end of turn\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'grantAttackers', keywords: ['doubleStrike'], modified: true }] });
      continue;
    }
    if (/^Whenever ~ attacks, other attacking creatures get \+X\/\+0 until end of turn, where X is ~'s power\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'grantAttackers', others: true, sourcePower: true }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, draw that many cards\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'draw', n: 0, byX: 1 }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, create that many Treasure tokens\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'treasure', n: 0, byX: 1 }] });
      continue;
    }
    if (/^When ~ enters, target Hero gains hexproof until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'creature', targetFilter: { subtype: 'Hero' }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['hexproof'] }] });
      continue;
    }
    if (/^Whenever ~ attacks, tap target creature defending player controls\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', defenderTarget: true, target: 'creature', effects: [{ k: 'tapTarget' }] });
      continue;
    }
    if (/^Draw X cards\. If X is 5 or more, you may cast a Hero spell from your hand without paying its mana cost\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'westCoast' }] };
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, add that much mana of any one color\. Until end of turn, you don't lose this mana as steps and phases end\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'poolX' }] });
      continue;
    }
    if (/^Whenever a Hero you control becomes blocked, put a \+1\/\+1 counter on that Hero for each creature blocking it\.?$/i.test(line)) {
      def.heroBlockedCounters = true;
      continue;
    }
    if (/^Whenever an opponent draws their second card each turn, put a \+1\/\+1 counter on ~ and you draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'oppDraw', cond: { theirSecondDraw: true }, effects: [{ k: 'countersSelf', n: 1 }, { k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you put one or more counters on another creature, if it's not a Kree, you may put the same number and kind of counters on ~\.?$/i.test(line)) {
      def.copyCounters = true;
      triggers.push({ on: 'youCounterCreature', effects: [{ k: 'countersSelfX' }] });
      continue;
    }
    if ((m = /^Whenever you attack, look at the top (four|three) cards of your library\. You may reveal a ([A-Z][a-z]+) card from among them and put that card into your hand\. Put the rest on the bottom of your library in a random order\.?$/i.exec(line))) {
      triggers.push({ on: 'youAttack', effects: [{ k: 'lookTake', n: num(m[1] as string) as number, subtype: m[2] as string }] });
      continue;
    }
    if ((m = /^\{4\}, \{T\}: Look at the top three cards of your library\. You may reveal a ([A-Z][a-z]+) card from among them and put it into your hand\. Put the rest on the bottom of your library in any order\.?$/i.exec(line))) {
      activated.push({ mana: { generic: 4 }, tap: true, effects: [{ k: 'lookTake', n: 3, subtype: m[1] as string, anyOrder: true }] });
      continue;
    }
    if (/^Whenever a creature an opponent controls dies, if ~ dealt damage to it this turn, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'anyDies', filter: { type: 'creature', notYours: true }, cond: { hitBySelf: true }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you attack with exactly two creatures, those creatures gain first strike until end of turn, then draw a card\. Whenever either of those creatures deals combat damage to a player this combat, put a \+1\/\+1 counter on it\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', cond: { exactAttackers: 2 }, effects: [{ k: 'loveBattle' }] });
      continue;
    }
    if (/^As long as ~ is tapped, you may cast spells as though they had flash\.?$/i.test(line)) {
      def.flashWhileTapped = true;
      continue;
    }
    if (/^(?:Cosmic Awareness — )?As long as an opponent has cast a spell this turn, you may cast spells as though they had flash\.?$/i.test(line)) {
      def.flashIfOppCast = true;
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, look at the top two cards of your library, then exile them face down\. Then you may cast a Hero or noncreature spell from among cards exiled with ~ without paying its mana cost\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'witch' }] });
      continue;
    }
    if (/^When the tenth \+1\/\+1 counter is put on ~, you draw five cards and gain 5 life\.?$/i.test(line)) {
      triggers.push({ on: 'countersAdded', tenth: true, effects: [{ k: 'draw', n: 5 }, { k: 'gain', n: 5 }] });
      continue;
    }
    if (/^When ~ enters, choose one —$/i.test(line) && allLines[li + 1] === 'Whenever ~ attacks, choose one —' && /Hero creature card from your hand/.test(allLines[li + 2] ?? '')) {
      li += 1;
      const opts: Effect[][] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) {
        const b = (allLines[++li] as string).replace(/^•\s*/, '');
        if (/^You may put a Hero creature card from your hand onto the battlefield\.?$/i.test(b)) opts.push([{ k: 'fromHandToField', filter: { type: 'creature', subtype: 'Hero' } }]);
        else if (/^Return target Hero creature card from your graveyard to your hand\.?$/i.test(b)) opts.push([{ k: 'regrowFiltered', filter: { type: 'creature', subtype: 'Hero' } }]);
        else issues.push(b);
      }
      triggers.push({ on: 'etb', effects: [{ k: 'pickOne', options: opts }] }, { on: 'attacks', effects: [{ k: 'pickOne', options: opts }] });
      continue;
    }
    if (/^Equipped creature has base power and toughness 9\/9 and has flying\.?$/i.test(line)) {
      def.grants = { ...def.grants, basePT: [9, 9], keywords: ['flying'] };
      continue;
    }
    if ((m = /^Equip (commander|[A-Z][a-z]+) \{(\d+)\}$/.exec(line))) {
      activated.push({ mana: { generic: Number(m[2]) }, tap: false, sorcery: true, target: 'ownCreature', targetFilter: m[1] === 'commander' ? { commander: true } : { subtype: m[1] as string }, effects: [{ k: 'attach' }] });
      continue;
    }
    if (/^Whenever your commander deals combat damage to a player, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', filter: { commander: true }, effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^Whenever you attack with your commander, if ~ is in your graveyard, you may return it to the battlefield tapped and attacking\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', fromGraveyard: true, cond: { commanderAttacks: true }, effects: [{ k: 'returnAttacking' }] });
      continue;
    }
    if (/^Whenever a player casts a spell, if it isn't that player's turn, choose one —$/i.test(line)) {
      const opts: Effect[][] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) {
        const b = (allLines[++li] as string).replace(/^•\s*/, '');
        if (/^Put a \+1\/\+1 counter on ~\.?$/i.test(b)) opts.push([{ k: 'countersSelf', n: 1 }]);
        else if (/^~ phases out\.?(?: \(.*\))?$/i.test(b)) opts.push([{ k: 'phaseOutSelf' }]);
        else issues.push(b);
      }
      triggers.push({ on: 'cast', who: 'any', offTurn: true, effects: [{ k: 'pickOne', options: opts }] });
      continue;
    }
    if (/^For each opponent, destroy up to one target artifact or enchantment that player controls\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'perOppDestroy', filter: { artifactOrEnchantment: true } }] };
      continue;
    }
    if (/^When you cycle ~, destroy all artifacts and enchantments\.?$/i.test(line)) {
      const cyc = /Cycling (\{[^}]+\}(?:\{[^}]+\})*)/.exec(raw.text ?? '');
      if (cyc) {
        activated.push({ mana: parseManaCost(cyc[1] as string).cost, tap: false, fromHand: true, cycling: true, effects: [{ k: 'draw', n: 1 }, { k: 'destroyArtEnch' }] });
        continue;
      }
    }
    if (/^Commander creatures you own have "Whenever you cast a spell that shares a creature type with ~, draw a card\. This ability triggers only once each turn\."$/i.test(line)) {
      triggers.push({ on: 'cast', sharesCommanderType: true, oncePerTurn: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^When enchanted creature dies, return that card to the battlefield under its owner's control\. Return ~ to the battlefield attached to that creature at the beginning of the next end step\.?$/i.test(line)) {
      triggers.push({ on: 'equippedDies', effects: [{ k: 'giftReturn' }] });
      continue;
    }
    if (/^Whenever a creature you control of the chosen type enters or attacks, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { chosen: 'type' }, effects: [{ k: 'draw', n: 1 }] }, { on: 'creatureAttacks', filter: { chosen: 'type' }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you cast a spell of the chosen type, put a charge counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { chosen: 'type' }, effects: [{ k: 'charge', n: 1, self: true }] });
      continue;
    }
    if (/^Creatures you control of the chosen type get \+1\/\+1 for each charge counter on ~\.?$/i.test(line)) {
      def.anthems = [...(def.anthems ?? []), { power: 1, toughness: 1, filter: { chosen: 'type' }, perCounter: true }];
      continue;
    }
    if (/^\{T\}: Add one mana of any color\. Spend this mana only to cast a legendary spell\.?$/i.test(line)) {
      anyForFilter = { legendary: true };
      continue;
    }
    if (/^\{T\}: Add one mana of any color among legendary permanents you control\.?$/i.test(line)) {
      legendMana = true;
      continue;
    }
    if (/^\{T\}: Add one mana of any color\. Spend this mana only to cast a Hero spell or to activate an ability of a Hero source\.?$/i.test(line)) {
      anyForFilter = { subtype: 'Hero' };
      anyForAbilities = true;
      continue;
    }
    if (/^\{3\}, \{T\}, Exile ~: Target legendary creature gains hexproof and indestructible until end of turn\.?$/i.test(line)) {
      activated.push({ mana: { generic: 3 }, tap: true, exileSelf: true, target: 'creature', targetFilter: { legendary: true }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['hexproof', 'indestructible'] }] });
      continue;
    }
    if (/^Choose a creature type\. Return all creatures that aren't of the chosen type to their owners' hands\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'palisade' }] };
      continue;
    }
    if (/^If another source you control would deal damage to an opponent or a permanent an opponent controls, it deals that much damage plus 1 instead\.?$/i.test(line)) {
      def.thorBonus = true;
      continue;
    }
    if (/^\{2\}, \{T\}: Another target creature you control gets \+2\/\+0 and gains hexproof until end of turn\.?(?: \(.*\))?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, target: 'otherCreature', targetFilter: { yours: true }, effects: [{ k: 'pump', power: 2, toughness: 0, keywords: ['hexproof'] }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, you may pay \{1\}\. When you do, target creature with haste can't be blocked this turn except by creatures with haste\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { notType: 'creature' }, pay: { generic: 1 }, target: 'creature', targetFilter: { keyword: 'haste' }, effects: [{ k: 'hasteOnlyBlock' }] });
      continue;
    }
    if (/^Whenever a creature you control becomes tapped during your turn, if it's the first time that creature has become tapped this turn, untap it\.?$/i.test(line)) {
      def.untapFirst = true;
      continue;
    }
    if (/^Destroy target artifact, enchantment, or creature with power 4 or greater\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { or: [{ artifact: true }, { type: 'enchantment' }, { type: 'creature', minPower: 4 }] }, effects: [{ k: 'destroy' }] };
      continue;
    }
    if (/^Counter target spell\. Its controller may draw up to two cards at the beginning of the next turn's upkeep\.?$/i.test(line)) {
      def.spell = { target: 'spell', effects: [{ k: 'arcaneDenial' }] };
      continue;
    }
    if (/^You draw a card at the beginning of the next turn's upkeep\.?$/i.test(line) && def.spell?.effects.some((e) => e.k === 'arcaneDenial')) continue;
    if (/^When ~ enters, return up to one other target artifact or creature you control to its owner's hand\. If it was an artifact, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'etb', mayTarget: true, target: 'permanent', targetFilter: { or: [{ artifact: true }, { type: 'creature' }], yours: true, notSelf: true }, effects: [{ k: 'rescue' }] });
      continue;
    }
    // Wakanda Forever (Marvel)
    if (/^Sacrifice ~: Legendary permanents you control gain indestructible until end of turn\.?$/i.test(line)) {
      activated.push({ tap: false, sacrifice: true, effects: [{ k: 'indestructibleAll', filter: { legendary: true } }] });
      continue;
    }
    if (/^Whenever an opponent attacks you with two or more creatures, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'oppAttacksYou', cond: { attackersAtYou: 2 }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^When you cast ~, copy it for each time you've cast your commander from the command zone this game\.?$/i.test(line)) {
      triggers.push({ on: 'cast', castSelf: true, effects: [{ k: 'copyPerCommanderCast' }] });
      continue;
    }
    if (/^When ~ enters, destroy up to one target artifact or enchantment\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'artifactOrEnchantment', mayTarget: true, effects: [{ k: 'destroy' }] });
      continue;
    }
    if (/^When ~ enters, if you cast it, for each opponent, exile up to one target permanent that player controls with mana value 3 or greater\. For each permanent exiled this way, its controller draws a card\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { wasCast: true }, perOpp: true, mayTarget: true, target: 'permanent', targetFilter: { minMv: 3 }, effects: [{ k: 'exile' }, { k: 'draw', n: 1, who: 'targetOwner' }] });
      continue;
    }
    if (/^\{3\}, \{T\}, Exile ~: You become the monarch\.?$/i.test(line)) {
      activated.push({ mana: { generic: 3 }, tap: true, exileSelf: true, effects: [{ k: 'monarch' }] });
      continue;
    }
    if ((m = /^When ~ enters, create a 1\/1 (white) ([A-Z][a-z]+) creature token, then attach ~ to it\.?$/i.exec(line))) {
      triggers.push({ on: 'etb', effects: [{ k: 'attachToken', name: m[2] as string, power: 1, toughness: 1, colors: ['W'] }] });
      continue;
    }
    if (/^As long as you're the monarch, creatures with power 2 or less can't attack you\.?$/i.test(line)) {
      def.monarchGuard = 2;
      continue;
    }
    if (/^(When ~ enters|Whenever ~ attacks), create a number of 1\/1 white Soldier creature tokens equal to the number of \+1\/\+1 counters on it\.?$/i.test(line)) {
      triggers.push({ on: /attacks/.test(line) ? 'attacks' : 'etb', effects: [{ k: 'soldiersPerCounters' }] });
      continue;
    }
    if (/^When ~ enters, if there is no monarch, you become the monarch\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { noMonarch: true }, effects: [{ k: 'monarch' }] });
      continue;
    }
    if (/^Whenever equipped creature attacks the monarch, destroy target tapped nonland permanent that player controls\.?$/i.test(line)) {
      triggers.push({ on: 'equippedAttacks', cond: { attacksMonarch: true }, target: 'permanent', targetFilter: { tapped: true, notType: 'land' }, effects: [{ k: 'destroy' }] });
      continue;
    }
    if (/^When you cast ~ while you control your commander, copy ~\. You may choose a new target for the copy\.?$/i.test(line)) {
      triggers.push({ on: 'cast', castSelf: true, cond: { commander: true }, effects: [{ k: 'copySpell' }] });
      continue;
    }
    if (/^Return target permanent card from your graveyard to your hand\.?$/i.test(line)) {
      def.spell = { target: 'graveyardPermanent', effects: [{ k: 'regrowPerm' }] };
      continue;
    }
    if (/^Put a \+1\/\+1 counter on target creature you control\. Then it fights target creature an opponent controls\. When the creature an opponent controls dies this turn, if you control your commander, you become the monarch\.?$/i.test(line)) {
      def.spell = { target: 'opponentCreature', effects: [{ k: 'throneFight' }] };
      continue;
    }
    if (/^At the beginning of your end step, if there is no monarch, target opponent becomes the monarch\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', cond: { noMonarch: true }, target: 'opponent', effects: [{ k: 'monarchTarget' }] });
      continue;
    }
    if (/^Whenever a creature attacks one of your opponents, if that player is the monarch, that creature gets \+1\/\+1 and gains trample until end of turn\.?$/i.test(line)) {
      def.monarchPump = true;
      continue;
    }
    if (/^Whenever your commander enters, you become the monarch\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { commander: true }, includeSelf: true, effects: [{ k: 'monarch' }] });
      continue;
    }
    if (/^\{2\}, \{T\}: Put two \+1\/\+1 counters on target creature or Vehicle\. Activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, sorcery: true, target: 'permanent', targetFilter: { or: [{ type: 'creature' }, { subtype: 'Vehicle' }] }, effects: [{ k: 'counters', n: 2 }] });
      continue;
    }
    if (/^Whenever you attack with your commander, if you control an artifact with mana value 4 or greater, create a 4\/4 green Rhino creature token with trample\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', cond: { commanderAttacks: true, artifactMv: 4 }, effects: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Rhino', colors: ['G'], keywords: ['trample'] }] });
      continue;
    }
    if (/^Reveal the top six cards of your library\. You may put a permanent card from among them onto the battlefield with an indestructible counter on it\. You may put a permanent card from among them into your hand\. Put the rest into your graveyard\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'wakandaForever', n: 6 }] };
      continue;
    }
    if (/^~ can't attack or block unless you control three or more creatures\.?$/i.test(line)) {
      def.attackNeedsCreatures = 3;
      continue;
    }
    if (/^Whenever you attack, target attacking creature gets \+X\/\+X until end of turn, where X is the number of creatures you control\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', target: 'attackingCreature', effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1, xFrom: { of: 'permanents', filter: { type: 'creature' } } }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, put a \+1\/\+1 counter on target creature\. Whenever that creature attacks the monarch this turn, it gains double strike and trample until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'creature', effects: [{ k: 'okoye' }] });
      continue;
    }
    if (/^Whenever ~ attacks, draw a card if you control three or more artifacts\. Then if you control six or more artifacts, creatures you control get \+2\/\+2 until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'shuri' }] });
      continue;
    }
    if (/^Whenever ~ attacks, until end of turn, another target attacking creature gains flying and gets \+X\/\+0, where X is ~'s power\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'otherCreature', targetFilter: { attacking: true }, effects: [{ k: 'pumpBySourcePower', keywords: ['flying'] }] });
      continue;
    }
    if (/^Whenever a creature with flying attacks you, ~ deals damage equal to (?:her|his|its) power to that creature\.?$/i.test(line)) {
      triggers.push({ on: 'attackedYou', filter: { keyword: 'flying' }, effects: [{ k: 'damageSubjectByPower' }] });
      continue;
    }
    if (/^When ~ enters, mill three cards, then you may put an artifact or land card from among the milled cards into your hand\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'millTakeArtLand', n: 3 }] });
      continue;
    }
    if (/^\{3\}, Exile ~ from your graveyard: You become the monarch\. Activate only if you control your commander\.?$/i.test(line)) {
      activated.push({ mana: { generic: 3 }, tap: false, fromGraveyard: true, exileSelf: true, cond: { commander: true }, effects: [{ k: 'monarch' }] });
      continue;
    }
    if (/^If a source an opponent controls would deal damage to you, prevent 1 of that damage\.?$/i.test(line)) {
      def.preventFromOpp = 1;
      continue;
    }
    if (/^\{2\}, \{T\}, Sacrifice ~: You may sacrifice a creature\. If you do, return that card to the battlefield under its owner's control with three \+1\/\+1 counters on it and you become the monarch\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, sacrifice: true, effects: [{ k: 'herb' }] });
      continue;
    }
    if (/^At the beginning of your end step, choose one that hasn't been chosen —$/i.test(line)) {
      const opts: Effect[][] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) {
        const b = (allLines[++li] as string).replace(/^•\s*[A-Za-z ]+ — /, '').replace(/^•\s*/, '');
        if (/^Draw a card\.?$/i.test(b)) opts.push([{ k: 'draw', n: 1 }]);
        else if (/^Create two 1\/1 white Soldier creature tokens\.?$/i.test(b)) opts.push([{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Soldier', colors: ['W'] }]);
        else if (/^You gain 3 life\. Exile ~, then return it to the battlefield under its owner's control\.?$/i.test(b)) opts.push([{ k: 'gain', n: 3 }, { k: 'blinkSelf' }]);
        else issues.push(b);
      }
      triggers.push({ on: 'endStep', effects: [{ k: 'pickOne', options: opts, unused: true }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, look at the top card of your library\. If it's a permanent card, you may put it onto the battlefield\. If you don't put it onto the battlefield, put it into your hand\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'topToField' }] });
      continue;
    }
    if (/^If equipped creature would be dealt damage, prevent that damage and put that many \+1\/\+1 counters on it\.?$/i.test(line)) {
      def.grants = { ...def.grants, damageToCounters: true };
      continue;
    }
    if (/^\{6\}, \{T\}: Return target artifact card from your graveyard to the battlefield with a finality counter on it\. Activate only as a sorcery\.?(?: \(.*\))?$/i.test(line)) {
      activated.push({ mana: { generic: 6 }, tap: true, sorcery: true, target: 'graveyardArtifact', effects: [{ k: 'reanimateFinal' }] });
      continue;
    }
    if (/^When ~ enters, attach it to target creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownCreature', effects: [{ k: 'attach' }] });
      continue;
    }
    if (/^Equipped creature gets \+3\/\+0 and has trample and "Whenever ~ deals combat damage to a player, draw a card\."$/i.test(line)) {
      def.grants = { power: 3, keywords: ['trample'], drawOnHit: true };
      continue;
    }
    if (/^\{3\}, \{T\}: Create a tapped Vibranium token\.?(?: \(.*\))?$/i.test(line)) {
      activated.push({ mana: { generic: 3 }, tap: true, effects: [{ k: 'vibranium', n: 1 }] });
      continue;
    }
    if (/^If one or more creature tokens would be created under your control, that many 4\/4 white Angel creature tokens with flying and vigilance are created instead\.?$/i.test(line)) {
      def.divineVisitation = true;
      continue;
    }
    if (/^Sacrifice ~: Return target legendary creature card from your graveyard to the battlefield\. Activate only during your turn, before attackers are declared\.?$/i.test(line)) {
      activated.push({ tap: false, sacrifice: true, cond: { beforeAttack: true }, target: 'graveyardCreature', targetFilter: { legendary: true }, effects: [{ k: 'reanimate' }] });
      continue;
    }
    if (/^Create X 1\/1 white Soldier creature tokens\. If X is 5 or more, destroy all other creatures\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'martialCoup' }] };
      continue;
    }
    if (/^You may play lands from your graveyard\.?$/i.test(line)) {
      def.landsFromGy = true;
      continue;
    }
    if (/^\{T\}: Choose target nonland permanent card in your graveyard\. If you haven't cast a spell this turn, you may cast that card\. If you do, you can't cast additional spells this turn\. Activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ tap: true, sorcery: true, target: 'graveyardPermanent', targetFilter: { notType: 'land' }, effects: [{ k: 'conduit' }] });
      continue;
    }
    if (/^Sacrifice a creature: Draw cards equal to the sacrificed creature's power, then discard three cards\.?$/i.test(line)) {
      activated.push({ tap: false, sacCreature: { other: false }, effects: [{ k: 'draw', n: 0, byX: 1 }, { k: 'discard', n: 3 }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, create a token that's a copy of equipped creature, except the token isn't legendary\. That token gains haste\.?(?: \(.*\))?$/i.test(line)) {
      triggers.push({ on: 'combatStart', effects: [{ k: 'copyHost', mods: { nonLegendary: true, addKeywords: ['haste'] } }] });
      continue;
    }
    if (/^~ costs \{X\} less to cast, where X is the total mana value of noncreature artifacts you control\.?$/i.test(line)) {
      def.reduceByArtifactMv = true;
      continue;
    }
    if (/^Sacrifice two artifacts: Return ~ from your graveyard to your hand\.?$/i.test(line)) {
      activated.push({ tap: false, fromGraveyard: true, sacArtifacts: 2, effects: [{ k: 'toHandSelf' }] });
      continue;
    }
    if (/^\{1\}, \{T\}, Pay 1 life: Create a 0\/1 white Goat creature token\.?$/i.test(line)) {
      activated.push({ mana: { generic: 1 }, tap: true, life: 1, effects: [{ k: 'token', n: 1, power: 0, toughness: 1, name: 'Goat', colors: ['W'] }] });
      continue;
    }
    if (/^~ enters tapped unless you control two or fewer other lands\.?$/i.test(line)) {
      def.entersTappedOver = 2;
      continue;
    }
    if (/^\{T\}, Sacrifice ~: Destroy all permanents except for artifacts and lands\. Activate only during your upkeep\.?$/i.test(line)) {
      activated.push({ tap: true, sacrifice: true, cond: { upkeep: true }, effects: [{ k: 'destroyAllExcept', types: ['artifact', 'land'] }] });
      continue;
    }
    if (!/^\{5\}\{R\}\{R\}/.test(line) && (m = /^(\{[^}]+\}(?:\{[^}]+\})*): Monstrosity (\d+)\.?(?: \(.*\))?$/i.exec(line))) {
      activated.push({ mana: parseManaCost(m[1]).cost, tap: false, effects: [{ k: 'monstrosity', n: Number(m[2]) }] });
      continue;
    }
    if ((m = /^As long as ~ is monstrous, it has ([a-z, ]+?)(?: and ([a-z]+))?\.?$/i.exec(line))) {
      const kws = [...(m[1] as string).split(/,\s*/), ...(m[2] ? [m[2]] : [])].map((x) => KEYWORDS[x.trim()]);
      if (kws.every(Boolean)) {
        def.monstrousKeywords = kws as Keyword[];
        continue;
      }
    }
    if (/^Whenever ~ or another Equipment you control enters, you may attach that Equipment to target creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', includeSelf: true, filter: { subtype: 'Equipment' }, target: 'ownCreature', mayTarget: true, effects: [{ k: 'attachSubjectTo' }] });
      continue;
    }
    if (/^Whenever one or more artifacts you control enter, put a \+1\/\+1 counter on ~\. This ability triggers only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'permanentEtb', filter: { artifact: true }, oncePerTurn: true, effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, if you control your commander, put a \+1\/\+1 counter on each creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', cond: { commander: true }, effects: [{ k: 'countersAll', filter: { type: 'creature' } }] });
      continue;
    }
    if (/^Equipped creature can't be blocked and has shroud\.?(?: \(.*\))?$/i.test(line)) {
      def.grants = { keywords: ['unblockable', 'shroud'] };
      continue;
    }
    // Scions & Spellcraft (Final Fantasy XIV)
    const nonCreatureCast = { on: 'cast' as const, filter: { notType: 'creature' as const } };
    if (/^At the beginning of each end step, if a player lost 4 or more life this turn, you draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', who: 'any', cond: { playerLost: 4 }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell with mana value 3 or greater, ~ deals 2 damage to each opponent and you gain 2 life\.?$/i.test(line)) {
      triggers.push({ ...nonCreatureCast, minSpellMv: 3, effects: [{ k: 'burnOthers', n: 2 }, { k: 'gain', n: 2 }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, you may pay X life, where X is that spell's mana value\. If you do, create a 1\/1 colorless Hero creature token and put X \+1\/\+1 counters on it\. Do this only once each turn\.?$/i.test(line)) {
      triggers.push({ ...nonCreatureCast, effects: [{ k: 'grahaHero' }] });
      continue;
    }
    if ((m = /^Partner with ([^(]+?)(?: \(.*)?$/.exec(line))) {
      triggers.push({ on: 'etb', effects: [{ k: 'partnerWith', name: (m[1] as string).trim() }] });
      continue;
    }
    if (/^The second spell you cast each turn costs \{2\} less to cast\.?$/i.test(line)) {
      def.secondSpellReduce = 2;
      continue;
    }
    if (/^Whenever you cast your second spell each turn, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'cast', cond: { secondSpell: true }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you attack with four or more creatures, scry 2, then draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', cond: { attackers: 4 }, effects: [{ k: 'scry', n: 2 }, { k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever you attack with eight or more creatures, those creatures get \+4\/\+4 until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', cond: { attackers: 8 }, effects: [{ k: 'pumpAll', power: 4, toughness: 4, filter: { attacking: true } }] });
      continue;
    }
    if (/^Job select$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'jobSelect' }] });
      continue;
    }
    if (/^Equipped creature gets \+2\/\+2, has lifelink and "Other commanders you control get \+2\/\+2 and have lifelink," and is a Performer in addition to its other types\.?$/i.test(line)) {
      def.grants = { power: 2, toughness: 2, keywords: ['lifelink'], addSubtype: 'Performer', otherCommanders: { power: 2, toughness: 2, keywords: ['lifelink'] } };
      continue;
    }
    if (creatureSaga && /^Create two 1\/2 white Moogle creature tokens with lifelink\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'token', n: 2, power: 1, toughness: 2, name: 'Moogle', colors: ['W'], keywords: ['lifelink'] }] });
      continue;
    }
    if (creatureSaga && /^II, III — Whenever you cast a noncreature spell this turn, create a token that's a copy of a non-Saga token you control\.?$/i.test(line)) {
      const ch = { effects: [{ k: 'mogCopyOn' as const }] };
      (def.saga ??= []).push(ch, ch);
      continue;
    }
    if (creatureSaga && /^Put two \+1\/\+1 counters on each other Moogle you control\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'countersAll', filter: { subtype: 'Moogle' } }, { k: 'countersAll', filter: { subtype: 'Moogle' } }] });
      continue;
    }
    if (/^When ~ enters, you draw a card and target opponent may draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponent', effects: [{ k: 'draw', n: 1 }, { k: 'draw', n: 1, who: 'target' }] });
      continue;
    }
    if (/^Whenever an opponent draws a card, if it isn't that player's turn, create a tapped Treasure token\. This ability triggers only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'oppDraw', cond: { notTheirTurn: true }, oncePerTurn: true, effects: [{ k: 'treasureTapped' }] });
      continue;
    }
    if (/^When ~ enters, another target legendary permanent you control gains indestructible for as long as you control ~\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownPermanent', targetFilter: { legendary: true }, effects: [{ k: 'guard' }] });
      continue;
    }
    if (/^Equipped creature gets \+0\/\+2, is a Wizard in addition to its other types, and has "Whenever ~ attacks, exile up to one target instant or sorcery card from defending player's graveyard\. If you do, copy it\. You may cast the copy by paying \{3\} rather than paying its mana cost\."$/i.test(line)) {
      def.grants = { toughness: 2, addSubtype: 'Wizard' };
      triggers.push({ on: 'equippedAttacks', effects: [{ k: 'blueMage' }] });
      continue;
    }
    if (/^Whenever you attack with one or more Birds, scry 2\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', cond: { attackerSubtype: 'Bird' }, effects: [{ k: 'scry', n: 2 }] });
      continue;
    }
    if (/^When (?:~|Hraesvelgr) enters and whenever you cast a noncreature spell, target creature gets \+1\/\+0 until end of turn and can't be blocked this turn\.?$/i.test(line)) {
      const fx = { target: 'creature' as const, effects: [{ k: 'pump' as const, power: 1, toughness: 0, keywords: ['unblockable' as const] }] };
      triggers.push({ on: 'etb', ...fx }, { ...nonCreatureCast, ...fx });
      continue;
    }
    if (/^When ~ enters, remove enchanted creature from combat\. Then draw a card for each tapped creature its controller controls\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'stasis' }] });
      continue;
    }
    if (/^Enchanted creature loses all abilities and can't attack or block\.?$/i.test(line)) {
      def.grants = { ...def.grants, loseAll: true };
      continue;
    }
    if (/^Enchanted creature is a black Dragon with base power and toughness 4\/2, has flying and deathtouch, and is goaded\.?(?: \(.*\))?$/i.test(line)) {
      def.grants = { basePT: [4, 2], keywords: ['flying', 'deathtouch'], remake: { color: 'B', subtype: 'Dragon' }, goad: true };
      continue;
    }
    if (/^When ~ is put into a graveyard from the battlefield, return it to its owner's hand\.?$/i.test(line)) {
      triggers.push({ on: 'leavesToGy', effects: [{ k: 'toHandSelf' }] });
      continue;
    }
    if (/^Whenever you cast an instant or sorcery spell, surveil 1\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { typeAny: ['instant', 'sorcery'] }, effects: [{ k: 'surveil', n: 1 }] });
      continue;
    }
    if (/^At the beginning of your end step, each opponent may sacrifice a nontoken creature of their choice\. Each opponent who doesn't loses 2 life for each instant and sorcery card in your graveyard\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'fandaniel' }] });
      continue;
    }
    if (/^Equipped creature is a Wizard in addition to its other types and has "Whenever you cast a noncreature spell and whenever you draw your third card each turn, put a \+1\/\+1 counter on ~\."$/i.test(line)) {
      def.grants = { addSubtype: 'Wizard', triggers: [{ ...nonCreatureCast, effects: [{ k: 'counters', n: 1 }] }, { on: 'youDraw', cond: { thirdDraw: true }, effects: [{ k: 'counters', n: 1 }] }] };
      continue;
    }
    if (/^At the beginning of your end step, put a soul counter on ~ for each player who lost life this turn\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'soulCounters' }] });
      continue;
    }
    if (/^Equipped creature gets \+1\/\+1 for each soul counter on ~ and is an Assassin in addition to its other types\.?$/i.test(line)) {
      def.grants = { perOwnCounter: [1, 1], addSubtype: 'Assassin' };
      continue;
    }
    const wizardToken = { k: 'token' as const, n: 1, power: 0, toughness: 1, name: 'Wizard', colors: ['B' as const], triggers: [{ on: 'cast' as const, filter: { notType: 'creature' as const }, effects: [{ k: 'burnOthers' as const, n: 1 }] }] };
    if (/^Draw a card, then discard a card\. You lose 1 life\. If ~ was cast from your hand, create a 0\/1 black Wizard creature token with "Whenever you cast a noncreature spell, this token deals 1 damage to each opponent\."$/i.test(line)) {
      def.spell = { effects: [{ k: 'draw', n: 1 }, { k: 'rummage', n: 0, must: true }, { k: 'lose', who: 'you', n: 1 }, { ...wizardToken, onlyFromHand: true }] };
      continue;
    }
    if (/^Rebound$/i.test(line)) {
      def.rebound = true;
      continue;
    }
    if (/^You draw two cards and you lose 2 life\. Create a 0\/1 black Wizard creature token with "Whenever you cast a noncreature spell, this token deals 1 damage to each opponent\."$/i.test(line)) {
      def.spell = { effects: [{ k: 'draw', n: 2 }, { k: 'lose', who: 'you', n: 2 }, wizardToken] };
      continue;
    }
    if (def.spell && /^Wizards you control get \+1\/\+0 and gain lifelink until end of turn\.?$/i.test(line)) {
      def.spell = { ...def.spell, effects: [...def.spell.effects, { k: 'pumpAll', power: 1, toughness: 0, keywords: ['lifelink'], filter: { subtype: 'Wizard' } }] };
      continue;
    }
    if ((m = /^Whenever you cast a (white|black) spell, put a \+1\/\+1 counter on each legendary creature you control\. They gain (vigilance|menace) until end of turn\.?$/i.exec(line))) {
      triggers.push({ on: 'cast', filter: { color: m[1] === 'white' ? 'W' : 'B' }, effects: [{ k: 'countersAll', filter: { type: 'creature', legendary: true } }, { k: 'pumpAll', power: 0, toughness: 0, keywords: [m[2] as Keyword], filter: { legendary: true } }] });
      continue;
    }
    if (/^Spells you cast from your graveyard cost \{2\} less to cast\.?$/i.test(line)) {
      def.gyReduce = 2;
      continue;
    }
    if (/^Whenever one or more opponents lose life, you may cast target instant or sorcery card from your graveyard\. If that spell would be put into your graveyard, exile it instead\. Do this only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'oppLoseLife', oncePerTurn: true, target: 'ownGraveyardCard', targetFilter: { typeAny: ['instant', 'sorcery'] }, mayTarget: true, effects: [{ k: 'zemo' }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, put a \+1\/\+1 counter on ~\. It gains flying until end of turn\.?$/i.test(line)) {
      triggers.push({ ...nonCreatureCast, effects: [{ k: 'countersSelf', n: 1 }, { k: 'selfKeyword', keyword: 'flying' }] });
      continue;
    }
    if (/^At the beginning of your second main phase, you draw X cards and lose X life, where X is the number of your opponents who were dealt combat damage by ~ or a Dragon this turn\.?$/i.test(line)) {
      triggers.push({ on: 'secondMain', effects: [{ k: 'estinien' }] });
      continue;
    }
    if (/^Creature tokens you control get \+1\/\+1\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 1, toughness: 1, filter: { token: true } });
      continue;
    }
    if (/^When (?:~|Hildibrand Manderville) dies, you may cast it from your graveyard as an Adventure until the end of your next turn\.?$/i.test(line)) {
      triggers.push({ on: 'dies', effects: [{ k: 'adventureFromGy' }] });
      continue;
    }
    if (/^Whenever you cast a noncreature spell, you may return target creature card with mana value equal to that spell's mana value from your graveyard to your hand\. Do this only once each turn\.?$/i.test(line)) {
      triggers.push({ ...nonCreatureCast, effects: [{ k: 'krile' }] });
      continue;
    }
    if (/^As long as you've cast two or more noncreature spells this turn, ~ has double strike\.?$/i.test(line)) {
      def.keywordsIf = { noncreatureSpells: 2, keywords: ['doubleStrike'] };
      continue;
    }
    if (/^Noncreature spells you cast cost \{1\} less to cast\.?$/i.test(line)) {
      def.reduce = { filter: { notType: 'creature' }, n: 1 };
      continue;
    }
    if (/^\{4\}, \{T\}, Sacrifice ~: Each opponent who lost life this turn sacrifices a creature with the greatest power among creatures they control\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4 }, tap: true, sacrifice: true, effects: [{ k: 'sacrifice', who: 'eachOpp', greatest: true, lostLife: true }] });
      continue;
    }
    if (/^Whenever you play a land from exile or cast a spell from exile, you gain 2 life\.?$/i.test(line)) {
      triggers.push({ on: 'playFromExile', effects: [{ k: 'gain', n: 2 }] });
      continue;
    }
    if (/^\{T\}: Look at the top card of your library\. You may exile it face down\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'uriangerLook' }] });
      continue;
    }
    if (/^\{T\}: Until end of turn, you may play cards exiled with ~\. Spells you cast this way cost \{2\} less to cast\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'uriangerPlay' }] });
      continue;
    }
    if (/^When ~ enters, search your library for up to two basic Plains cards, reveal them, put them into your hand, then shuffle\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'ramp', n: 0, tapped: false, toHand: 2, types: ['Plains'], basic: true }] });
      continue;
    }
    if (/^Whenever a land an opponent controls enters, if that player controls more lands than you, you may put a land card from your hand onto the battlefield\.?$/i.test(line)) {
      triggers.push({ on: 'oppLandEtb', effects: [{ k: 'landFromHand' }] });
      continue;
    }
    if (/^Creatures your opponents control enter tapped\.?$/i.test(line)) {
      def.oppCreaturesEnterTapped = true;
      continue;
    }
    if (/^Whenever a creature an opponent controls enters, you gain 1 life\.?$/i.test(line)) {
      triggers.push({ on: 'anyEtb', filter: { notYours: true }, effects: [{ k: 'gain', n: 1 }] });
      continue;
    }
    if (/^Whenever you cast or copy an instant or sorcery spell, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { typeAny: ['instant', 'sorcery'] }, magecraft: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Delve$/i.test(line)) {
      def.delve = true;
      continue;
    }
    if (/^Look at the top seven cards of your library\. Put two of them into your hand and the rest on the bottom of your library in any order\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'dig', n: 7, take: 2 }] };
      continue;
    }
    if (/^Create a token that's a copy of target creature\. If ~ was kicked, create five of those tokens instead\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'copyToken', mods: {}, kickedN: 5 }] };
      continue;
    }
    if (/^Choose one or more —$/i.test(line) && raw.name === 'Sublime Epiphany') {
      const bullets: string[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) bullets.push((allLines[++li] as string).replace(/^•\s*/, ''));
      if (bullets.length === 5) {
        // Choose one or more, each mode with its own target; the ability to counter is the top opposing one on the stack.
        def.spell = {
          effects: [],
          pick: 'any',
          modes: [
            { target: 'spell', effects: [{ k: 'counter' }] },
            { effects: [{ k: 'counterAbility' }] },
            { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'bounce' }] },
            { target: 'ownCreature', effects: [{ k: 'copyToken', mods: {} }] },
            { target: 'player', effects: [{ k: 'draw', n: 1, who: 'target' }] },
          ],
        };
      } else issues.push(line);
      continue;
    }
    if (/^When ~ enters, you may cast target instant card from your graveyard without paying its mana cost\. If that spell would be put into your graveyard, exile it instead\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownGraveyardCard', targetFilter: { type: 'instant' }, mayTarget: true, effects: [{ k: 'castFreeExile' }] });
      continue;
    }
    if (/^Choose one —$/i.test(line) && /^• Destroy all Dragon creatures\.?$/i.test(allLines[li + 1] ?? '') && /^• Destroy all non-Dragon creatures\.?$/i.test(allLines[li + 2] ?? '')) {
      li += 2;
      def.spell = { effects: [], modes: [{ effects: [{ k: 'destroyAll', filter: { subtype: 'Dragon' } }] }, { effects: [{ k: 'destroyAll', filter: { notSubtype: 'Dragon' } }] }] };
      continue;
    }
    if (/^When ~ dies, put it on the bottom of its owner's library\.?$/i.test(line)) {
      triggers.push({ on: 'dies', effects: [{ k: 'bottomSelf' }] });
      continue;
    }
    if (/^Destroy target nonland permanent\.?$/i.test(line)) {
      def.spell = { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'destroy' }] };
      continue;
    }
    if (/^\{T\}: Add three mana of any one color\.?$/i.test(line)) {
      mana = { colors: [], any: true, amount: 3 };
      continue;
    }
    if (/^Whenever one or more creatures an opponent controls attack you and aren't blocked, that player draws three cards and gains control of ~\. Untap it\.?$/i.test(line)) {
      def.jewel = true;
      continue;
    }
    if (/^When ~ enters, exile target nonland permanent an opponent controls until ~ leaves the battlefield\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponentNonland', effects: [{ k: 'exileHeld' }] });
      continue;
    }
    if (/^Equipped creature gets \+1\/\+0, has "Whenever ~ attacks, untap target attacking creature," and is a Cleric in addition to its other types\.?$/i.test(line)) {
      def.grants = { power: 1, addSubtype: 'Cleric' };
      triggers.push({ on: 'equippedAttacks', target: 'attackingCreature', effects: [{ k: 'untapTarget' }] });
      continue;
    }
    if (/^~ costs \{3\} less to cast if an opponent has seven or more cards in their graveyard\.?$/i.test(line)) {
      def.selfReduceIf = { oppGy: 7, n: 3 };
      continue;
    }
    if (/^Whenever a creature you control dies, each opponent loses 1 life and you gain 1 life\.?$/i.test(line)) {
      triggers.push({ on: 'anyDies', yours: true, effects: [{ k: 'lose', who: 'eachOpp', n: 1 }, { k: 'gain', n: 1 }] });
      continue;
    }
    if (/^If you control a Swamp, you may pay 4 life rather than pay ~'s mana cost\.?$/i.test(line)) {
      def.altCost = { mana: { generic: 0 }, life: 4, ifSubtype: 'Swamp' };
      continue;
    }
    if (/^Destroy target nonblack creature\.(?: It can't be regenerated\.)?$/i.test(line)) {
      def.spell = { target: 'creature', targetFilter: { notColor: 'B' }, effects: [{ k: 'destroy' }] };
      continue;
    }
    if (/^Tap an untapped legendary creature you control: Add one mana of any color\.?$/i.test(line)) {
      activated.push({ tap: false, tapFilter: { n: 1, filter: { type: 'creature', legendary: true } }, effects: [{ k: 'addPoolAny', n: 1 }] });
      continue;
    }
    // Revival Trance (Final Fantasy VI)
    if (/^At the beginning of combat on your turn, mill two cards\. ~ gains flying until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', effects: [{ k: 'mill', n: 2 }, { k: 'selfKeyword', keyword: 'flying' }] });
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, you may pay \{2\}\. When you do, return target creature card with power 3 or less from your graveyard to the battlefield tapped\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, pay: { generic: 2 }, target: 'graveyardCreature', targetFilter: { maxPower: 3 }, effects: [{ k: 'reanimate', tapped: true }] });
      continue;
    }
    if (/^When ~ enters, discard any number of cards, then draw that many cards plus one\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'rummageAny' }, { k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever one or more other creatures you control enter, if one or more of them entered from a graveyard or was cast from a graveyard, put a \+1\/\+1 counter on each creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'gyEnter', filter: { type: 'creature' }, effects: [{ k: 'countersAll', filter: { type: 'creature' } }] });
      continue;
    }
    if (/^\{3\}\{W\}, \{T\}, Exile two creature cards from your graveyard, Sacrifice ~: An opponent chooses one of the exiled cards\. You put that card on the bottom of your library and return the other to the battlefield tapped\. You become the monarch\.?$/i.test(line)) {
      activated.push({ mana: { generic: 3, W: 1 }, tap: true, sacrifice: true, cond: { gyCreatures: 2 }, effects: [{ k: 'coinOfFate' }] });
      continue;
    }
    if (/^~ costs \{1\} less to cast for each creature card in your graveyard\.?$/i.test(line)) {
      def.selfReduce = { count: { of: 'graveyard', filter: { type: 'creature' } }, per: 1 };
      continue;
    }
    if (/^Whenever one or more creature cards leave your graveyard, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'gyLeave', filter: { type: 'creature' }, effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^When ~ enters, return up to one target creature card with mana value 3 or less from your graveyard to the battlefield\. Then put a \+1\/\+1 counter on ~ for each creature you control\.?$/i.test(line)) {
      // The counter trigger goes on the stack first, so the return resolves before it.
      triggers.push({ on: 'etb', target: 'graveyardCreature', mayTarget: true, restOnDecline: 1, targetFilter: { maxMv: 3 }, effects: [{ k: 'reanimate' }, { k: 'countersSelf', n: 0, byX: 1, xFrom: { of: 'permanents', filter: { type: 'creature' } } }] });
      continue;
    }
    if (/^Exile each opponent's graveyard\. When you do, choose up to one target creature card exiled this way\. Create a token that's a copy of that card, except it's an artifact and it loses all other card types\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'espers' }] };
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, you may sacrifice it\. When you do, return target creature card from your graveyard to the battlefield\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, target: 'graveyardCreature', mayTarget: true, effects: [{ k: 'sacSelf' }, { k: 'reanimate' }] });
      continue;
    }
    if ((m = /^(\{[^:]+\}): Return ~ from your graveyard to the battlefield tapped\.?$/i.exec(line))) {
      activated.push({ mana: parseManaCost(m[1]).cost, tap: false, fromGraveyard: true, effects: [{ k: 'returnSelf', counters: 0, tapped: true }] });
      continue;
    }
    if (/^Whenever you attack with one or more legendary creatures, you may pay \{2\}\{B\}\. If you do, return ~ from your graveyard to the battlefield tapped and attacking\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', fromGraveyard: true, cond: { legendaryAttacker: true }, pay: { generic: 2, B: 1 }, effects: [{ k: 'returnSelf', counters: 0, tapped: true, attacking: true }] });
      continue;
    }
    if (/^Mill three cards\. Then starting with the next opponent in turn order, each opponent chooses a creature card in your graveyard that hasn't been chosen\. Return each card chosen this way to the battlefield under your control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'rejoin' }] };
      continue;
    }
    if (/^Whenever ~ deals combat damage to a player, you may sacrifice another nonland permanent\. If you do, draw two cards and each opponent loses life equal to the mana value of the sacrificed permanent\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'throw' }] });
      continue;
    }
    if (/^When ~ enters, mill three cards\. Then put X \+1\/\+1 counters on ~, where X is twice the number of creature cards in your graveyard\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'mill', n: 3 }, { k: 'countersSelf', n: 0, byX: 2, xFrom: { of: 'graveyard', filter: { type: 'creature' } } }] });
      continue;
    }
    if (/^At the beginning of each end step, if a card left your graveyard this turn, ~ deals damage equal to its power to each opponent\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', who: 'any', cond: { gyLeft: true }, effects: [{ k: 'powerToEachOpp' }] });
      continue;
    }
    if (/^At the beginning of combat on your turn, you may have ~ become a copy of another target creature you control until end of turn, except its name is ~\. If you do, ~ and that creature each get \+2\/\+0 and gain haste until end of turn and attack this turn if able\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'otherOwnCreature', mayTarget: true, effects: [{ k: 'gogo' }] });
      continue;
    }
    if ((m = /^Blitz—((?:\{[^}]+\})+)(, Discard a card)?\.?$/i.exec(line))) {
      def.blitz = { cost: parseManaCost(m[1]).cost, ...(m[2] ? { discard: 1 } : {}) };
      continue;
    }
    if (def.blitz && /^You may cast ~ from your graveyard using its blitz ability\.?$/i.test(line)) {
      def.blitz = { ...def.blitz, fromGraveyard: true };
      continue;
    }
    if ((m = /^Each player may discard their hand and draw (five|seven) cards\. Then ~ deals (\d+) damage to each opponent who discarded their hand this way\.?$/i.exec(line))) {
      def.spell = { effects: [{ k: 'wheelMay', n: m[1] === 'five' ? 5 : 7, damage: Number(m[2]) }] };
      continue;
    }
    if (/^When ~ dies, each player may discard their hand and draw seven cards\.?$/i.test(line)) {
      triggers.push({ on: 'dies', effects: [{ k: 'wheelMay', n: 7 }] });
      continue;
    }
    if (/^(?:Sketch and Lore — )?\{2\}\{R\}, \{T\}: Target opponent exiles cards from the top of their library until they exile an instant, sorcery, or creature card\. You may cast that card without paying its mana cost\. If you cast a creature spell this way, it gains haste and "At the beginning of the end step, sacrifice ~\." Activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2, R: 1 }, tap: true, sorcery: true, target: 'opponent', effects: [{ k: 'strago' }] });
      continue;
    }
    if (creatureSaga && /^Exile an instant or sorcery card from each graveyard\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'valigarmandaExile' }] });
      continue;
    }
    if (creatureSaga && /^II, III, IV — Add \{R\} for each lore counter on this Saga\. You may cast an instant or sorcery card exiled with this Saga, and mana of any type can be spent to cast that spell\.?$/i.test(line)) {
      const ch = { effects: [{ k: 'valigarmandaCast' as const }] };
      (def.saga ??= []).push(ch, ch, ch);
      continue;
    }
    if (/^At the beginning of combat on your turn, choose one at random —$/i.test(line)) {
      const bullets: string[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) bullets.push((allLines[++li] as string).replace(/^•\s*/, ''));
      if (bullets.length === 3 && /other creatures you control get \+3\/\+0 and gain trample/i.test(bullets[0] as string) && /discard your hand, then draw four/i.test(bullets[1] as string) && /deals 5 damage to any target/i.test(bullets[2] as string)) {
        triggers.push({
          on: 'combatStart',
          effects: [{ k: 'pickOne', random: true, options: [[{ k: 'pumpAll', power: 3, toughness: 0, keywords: ['trample'], others: true }], [{ k: 'discardHandDraw', n: 4 }], [{ k: 'damageBestAny', n: 5 }]] }],
        });
      } else issues.push(line);
      continue;
    }
    if (/^Once during each of your turns, you may cast a creature spell from among cards in your graveyard that were put there from anywhere other than the battlefield this turn\.?$/i.test(line)) {
      def.pray = { filter: { type: 'creature' }, thisTurn: true };
      continue;
    }
    if (/^Once during each of your turns, you may cast an artifact spell from your graveyard\. If you cast a spell this way, that artifact enters tapped\.?$/i.test(line)) {
      def.pray = { filter: { artifact: true }, tapped: true };
      continue;
    }
    if (/^Whenever you attack, you may pay \{1\} and discard a card\. If you do, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', pay: { generic: 1 }, effects: [{ k: 'rummage', n: 1, must: true }] });
      continue;
    }
    if (/^Whenever ~ attacks, it gets \+X\/\+0 until end of turn, where X is the greatest mana value among artifacts you control\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pump', power: 0, toughness: 0, powerOnly: true, byX: 1, xFrom: { of: 'greatestArtifactMv' } }] });
      continue;
    }
    if (/^At the beginning of your end step, exile a card at random from each opponent's graveyard\. You may cast any number of spells from among cards exiled this way without paying their mana costs\. Then each player who owns a spell you cast this way loses life equal to its mana value\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'kefka' }] });
      continue;
    }
    if (/^~ can't be blocked by creatures with greater power\.?$/i.test(line)) {
      keywords.add('notByGreater');
      continue;
    }
    if (/^Whenever ~ attacks, each player mills a card\. If a land card was milled this way, create a Treasure token\. Until end of turn, you may cast a spell from among those cards\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'mug' }] });
      continue;
    }
    if (/^At the beginning of your end step, each player may discard a card\. Each player who discarded a card this way draws a card\. If a creature card was discarded this way, you create a 1\/2 white Moogle creature token with lifelink\. Then if a noncreature card was discarded this way, put a \+1\/\+1 counter on each Moogle you control\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'mogDance' }] });
      continue;
    }
    if (/^When ~ enters, create The Blackjack, a legendary 3\/3 colorless Vehicle artifact token with flying and crew 2\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'blackjack' }] });
      continue;
    }
    if (/^Whenever a Vehicle you control deals combat damage to a player, flip a coin\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', filter: { subtype: 'Vehicle' }, effects: [{ k: 'coinTreasure' }] });
      continue;
    }
    if (/^Whenever you win a coin flip, create two tapped Treasure tokens\.?$/i.test(line) && triggers.some((t) => t.effects.some((e) => e.k === 'coinTreasure'))) {
      continue; // part of the coin flip trigger (its only coin)
    }
    if (/^As long as there are fewer than eight cards in your graveyard, ~ isn't a creature\.?$/i.test(line)) {
      def.creatureIfGy = 8;
      continue;
    }
    if (/^\{T\}, Mill a card: Target player adds one mana of any color\.?$/i.test(line)) {
      mana = { colors: [], any: true, amount: 1, millOnTap: 1 };
      continue;
    }
    if (/^\{T\}, Mill a card: Add \{C\}\.?$/i.test(line)) {
      mana = { colors: [], amount: 1, millOnTap: 1 };
      continue;
    }
    if ((m = /^(When ~ enters|Whenever ~ attacks), you may return target permanent card with mana value 3 or less from your graveyard to the battlefield\.?$/i.exec(line))) {
      triggers.push({ on: /enters/i.test(m[1] as string) ? 'etb' : 'attacks', target: 'graveyardPermanent', mayTarget: true, targetFilter: { maxMv: 3 }, effects: [{ k: 'reanimate' }] });
      continue;
    }
    if (/^For each player, you choose from among the permanents that player controls an artifact, a creature, an enchantment, and a planeswalker\. Then each player sacrifices all other nonland permanents they control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'tragic' }] };
      continue;
    }
    if (/^At the beginning of each opponent's end step, that player chooses up to two creatures they control, then sacrifices the rest\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', who: 'opp', effects: [{ k: 'keepTwo' }] });
      continue;
    }
    if (/^Put target creature card from a graveyard onto the battlefield under your control\. You lose life equal to that card's mana value\.?$/i.test(line)) {
      def.spell = { target: 'graveyardCreatureAny', effects: [{ k: 'reanimate', mine: true, loseMv: true }] };
      continue;
    }
    if (/^Put all creature cards from all graveyards onto the battlefield under your control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'riseAll' }] };
      continue;
    }
    if (/^Intimidate$/i.test(line)) {
      keywords.add('intimidate');
      continue;
    }
    if (/^When ~ enters, for each opponent, you may put up to one target creature card from that player's graveyard onto the battlefield under your control\.?$/i.test(line)) {
      triggers.push({ on: 'etb', perOpp: true, target: 'graveyardCreatureAny', effects: [{ k: 'reanimate', mine: true }] });
      continue;
    }
    if (/^When ~ enters, target opponent may have you draw three cards\. If the player doesn't, you mill three cards, then ~ deals damage to that player equal to the total mana value of those cards\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponent', effects: [{ k: 'gearhulk' }] });
      continue;
    }
    if (/^Undying$/i.test(line)) {
      def.undying = true;
      continue;
    }
    if (/^Whenever ~ or another creature enters from your graveyard, that creature deals damage equal to its power to any target\.?$/i.test(line)) {
      triggers.push({ on: 'gyEnter', includeSelf: true, target: 'any', effects: [{ k: 'damage', n: 0, subjectPower: true }] });
      continue;
    }
    if (/^Exile target nonland permanent an opponent controls and all tokens that player controls with the same name as that permanent\.?$/i.test(line)) {
      def.spell = { target: 'opponentNonland', effects: [{ k: 'exileSameName' }] };
      continue;
    }
    if ((m = /^\{T\}, Pay (\d+) life, Sacrifice ~: Return target creature card from your graveyard to the battlefield\. Activate only as a sorcery\.?$/i.exec(line))) {
      activated.push({ tap: true, life: Number(m[1]), sacrifice: true, sorcery: true, target: 'graveyardCreature', effects: [{ k: 'reanimate' }] });
      continue;
    }
    if (/^Destroy all nonland permanents your opponents control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'destroyOppNonland' }] };
      continue;
    }
    if (/^\{T\}, Discard a card: Up to one target creature can't be blocked this turn\.?$/i.test(line)) {
      activated.push({ tap: true, discard: 1, upToOne: true, target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] });
      continue;
    }
    if (/^Whenever ~ becomes untapped, you may pay \{2\}\. If you do, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'untaps', pay: { generic: 2 }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^When ~ enters, you may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'ramp', n: 1, tapped: true }] });
      continue;
    }
    if (/^\{1\}\{W\}, \{T\}, Exile ~: Choose one —$/i.test(line)) {
      const bullets: string[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) bullets.push((allLines[++li] as string).replace(/^•\s*/, ''));
      if (bullets.length === 2 && /^Return target creature card with mana value 4 or less from your graveyard to the battlefield tapped\.?$/i.test(bullets[0] as string) && /^Exile target Skeleton, Spirit, or Zombie\.?$/i.test(bullets[1] as string)) {
        const cost = { mana: { generic: 1, W: 1 }, tap: true, exileSelf: true };
        activated.push({ ...cost, target: 'graveyardCreature', targetFilter: { maxMv: 4 }, effects: [{ k: 'phoenixDown' }] });
        activated.push({ ...cost, target: 'permanent', targetFilter: { subtypeAny: ['Skeleton', 'Spirit', 'Zombie'] }, effects: [{ k: 'phoenixDown' }] });
      } else issues.push(line);
      continue;
    }
    if (/^When ~ enters, exile target creature an opponent controls until an opponent becomes the monarch\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponentCreature', effects: [{ k: 'jail' }] });
      continue;
    }
    if (/^Whenever one or more other creatures die, draw a card\. This ability triggers only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'anyDies', oncePerTurn: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^Whenever another creature you control dies, create a Treasure token\.?$/i.test(line)) {
      triggers.push({ on: 'anyDies', yours: true, effects: [{ k: 'treasure', n: 1 }] });
      continue;
    }
    if ((m = /^Return that card from your graveyard to the battlefield instead if there are (seven) or more cards in your graveyard\.?$/i.exec(line)) && def.spell?.effects[0]?.k === 'regrow') {
      def.spell = { ...def.spell, effects: [{ k: 'regrow', fieldIfGy: 7 }] };
      continue;
    }
    if ((m = /^When ~ enters or dies, mill (three|two|four) cards\.?$/i.exec(line))) {
      const n = COUNT_WORDS[(m[1] as string).toLowerCase()] as number;
      triggers.push({ on: 'etb', effects: [{ k: 'mill', n }] }, { on: 'dies', effects: [{ k: 'mill', n }] });
      continue;
    }
    if (/^~ deals 2 damage to each opponent\. Each opponent sacrifices a creature with the greatest power among creatures that player controls\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'burnOthers', n: 2 }, { k: 'sacrifice', who: 'eachOpp', greatest: true }] };
      continue;
    }
    if (/^\{2\}, \{T\}, Sacrifice ~: Destroy target nonbasic land an opponent controls\. That land's controller may search their library for a basic land card, put it onto the battlefield, then shuffle\. You may search your library for a basic land card, put it onto the battlefield, then shuffle\.?$/i.test(line)) {
      activated.push({ mana: { generic: 2 }, tap: true, sacrifice: true, target: 'permanent', targetFilter: { type: 'land', nonbasic: true, notYours: true }, effects: [{ k: 'demolish' }] });
      continue;
    }
    // Doom Prevails, batch 2
    if (/^nonland cards in your hand have miracle \{0\}\.?$/i.test(line)) {
      def.miracleZero = true;
      continue;
    }
    if (/^look at the top card of each player's library, then exile those cards face down\. you may play them without paying their mana costs for as long as they remain exiled\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'extractPower' }] };
      continue;
    }
    if (/^whenever a creature you control connives, put a \+1\/\+1 counter on that creature and a plan counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'connives', effects: [{ k: 'plan' }] });
      continue;
    }
    if (/^when the sixth plan counter is put on ~, sacrifice it\. if you do, exile the top four cards of your library\. you may cast any number of spells from among them without paying their mana costs\. put the rest into your hand\.?$/i.test(line) && triggers.some((t) => t.effects.some((e) => e.k === 'plan'))) {
      continue; // part of the plan effect
    }
    if (/^whenever ~ attacks, you may cast target instant or sorcery card with mana value less than or equal to (?:his|her|its) power from your graveyard\. if that spell would be put into your graveyard, exile it instead\. if you cast a spell this way, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'ownGraveyardCard', targetFilter: { typeAny: ['instant', 'sorcery'] }, mayTarget: true, mvCapPower: true, effects: [{ k: 'zemo' }] });
      continue;
    }
    if (/^I, II — for each opponent, tap up to one target creature that player controls\. goad those creatures\. until your next turn, whenever any of those creatures deals combat damage to a player, draw a card\.?$/i.test(line)) {
      const ch = { target: 'creature' as const, perOpp: true, effects: [{ k: 'dynasty' as const }] };
      (def.saga ??= []).push(ch, ch);
      continue;
    }
    if (def.saga && /^target creature you control gets \+1\/\+1 until end of turn for each card in your hand and can't be blocked this turn\.?$/i.test(line)) {
      def.saga.push({ target: 'ownCreature', effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1, xFrom: { of: 'hand' }, keywords: ['unblockable'] }] });
      continue;
    }
    if (PLAIN_SAGAS.has(raw.name) && /^for each opponent, destroy up to one target nonartifact creature that player controls\.?$/i.test(line)) {
      (def.saga ??= []).push({ target: 'nonartifactCreature', perOpp: true, effects: [{ k: 'destroy' }] });
      continue;
    }
    if (def.saga && /^for each opponent, you create a 2\/2 colorless Robot Villain artifact creature token\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'token', n: 0, xFrom: { of: 'opponents' }, byX: 1, power: 2, toughness: 2, name: 'Robot Villain', artifact: true, subtypes: ['Robot', 'Villain'] }] });
      continue;
    }
    if (def.saga && /^artifact creatures you control gain deathtouch until end of turn\. put a \+1\/\+1 counter on each of them\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['deathtouch'], filter: { artifact: true } }, { k: 'countersAll', filter: { artifact: true } }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, that player faces a villainous choice — they sacrifice a nontoken creature of their choice, or they lose 2 life and you draw two cards\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'villainous' }] });
      continue;
    }
    if (/^whenever your commander enters or attacks, you may pay \{1\}\{B\}\. if you do, return ~ from your graveyard to your hand\.?$/i.test(line)) {
      const back = { fromGraveyard: true, filter: { commander: true }, pay: { generic: 1, B: 1 }, effects: [{ k: 'toHandSelf' as const }] };
      triggers.push({ on: 'creatureEtb', ...back }, { on: 'creatureAttacks', ...back });
      continue;
    }
    if (/^whenever you play a card from exile, ~ gains indestructible until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'playFromExile', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['indestructible'] }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, look at the top card of that player's library, then exile it face down\. you may play it for as long as it remains exiled\. mana of any type can be spent to cast a spell this way\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'klaw' }] });
      continue;
    }
    if (/^~ enters with a \+1\/\+1 counter on (?:him|her|it) for each time (?:he|she|it) was kicked\.?$/i.test(line) && def.xTimes === 2) {
      def.xCounters = true;
      continue;
    }
    if (/^when ~ enters, (?:he|she|it) deals damage equal to (?:his|her|its) power to each of up to X targets, where X is the number of times (?:he|she|it) was kicked\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'damageUpToKicked' }] });
      continue;
    }
    if (/^whenever ~ attacks, (?:he|she|it) gets \+1\/\+0 until end of turn for each artifact defending player controls\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'pumpPerDefenderArtifact' }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, that player sacrifices an artifact of their choice and you create a Treasure token\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'sacArtifact' }] });
      continue;
    }
    if (/^whenever you cast your first instant, sorcery, or Villain spell each turn, exile it, then exile cards from the top of your library until you exile a nonland card\. ~ deals damage to each opponent equal to the difference between that spell's mana value and that nonland card's mana value\. you may cast that card without paying its mana cost\.?$/i.test(line)) {
      triggers.push({ on: 'cast', firstMatch: true, filter: { or: [{ type: 'instant' }, { type: 'sorcery' }, { subtype: 'Villain' }] }, effects: [{ k: 'ladyLoki' }] });
      continue;
    }
    if (/^whenever ~ attacks, for each card you've discarded this turn, create a token that's a copy of ~, except the token isn't legendary\. the tokens enter tapped and attacking\. exile the tokens at the beginning of the next end step\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'laserCopies' }] });
      continue;
    }
    if (/^when ~ enters, gain control of target creature until end of turn\. untap that creature\. until end of turn, it becomes a Villain in addition to its other types and gains haste\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'creature', effects: [{ k: 'borrow', untap: true, haste: true, addType: 'Villain' }] });
      continue;
    }
    if (/^whenever you attack, goad target creature an opponent controls\. it can't block this turn\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', target: 'opponentCreature', effects: [{ k: 'goadNoBlock' }] });
      continue;
    }
    if (/^whenever one or more goaded creatures deal combat damage to one of your opponents, create a Treasure token\.?$/i.test(line)) {
      triggers.push({ on: 'goadedDamage', effects: [{ k: 'treasure', n: 1 }] });
      continue;
    }
    if (/^whenever one or more Villains you control deal combat damage to a player, gain control of target noncreature, nonland permanent that player controls until the end of your next turn\. it gains "~ can't be sacrificed" until the end of your next turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', once: true, filter: { subtype: 'Villain' }, targetOfDamaged: true, target: 'permanent', targetFilter: { typeAny: ['artifact', 'enchantment', 'planeswalker'] }, effects: [{ k: 'borrow', untilNext: true, noSac: true }] });
      continue;
    }
    if (/^enchant opponent$/i.test(line)) {
      def.enchantOpponent = true;
      def.spell = { target: 'opponent', effects: [] };
      continue;
    }
    if (/^whenever you attack enchanted player, that player loses 2 life\. you draw a card and gain 2 life\.?$/i.test(line)) {
      triggers.push({ on: 'attackEnchanted', effects: [{ k: 'lose', n: 2, who: 'target' }, { k: 'draw', n: 1 }, { k: 'gain', n: 2 }] });
      continue;
    }
    if (/^whenever a player attacks you, you may attach ~ to that player\.?$/i.test(line)) {
      triggers.push({ on: 'oppAttacksYou', effects: [{ k: 'enchantPlayer' }] });
      continue;
    }
    if ((m = /^(when ~ enters|whenever ~ attacks), exile cards from the top of your library until you exile a nonland card\. put two time counters on that card\. if it doesn't have suspend, it gains suspend\.?$/i.exec(line))) {
      triggers.push({ on: /enters/i.test(m[1] as string) ? 'etb' : 'attacks', effects: [{ k: 'suspend' }] });
      continue;
    }
    if (/^whenever you attack, exile target nonland card from your graveyard with two time counters on it\. if it doesn't have suspend, it gains suspend\.?$/i.test(line)) {
      triggers.push({ on: 'youAttack', target: 'ownGraveyardCard', targetFilter: { notType: 'land' }, effects: [{ k: 'suspend', target: true }] });
      continue;
    }
    if (/^whenever ~ attacks, create a tapped and attacking token that's a copy of another target Villain you control, except it isn't legendary and it's an Illusion in addition to its other types\. sacrifice that token at the beginning of the next end step\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'otherOwnCreature', targetFilter: { subtype: 'Villain' }, effects: [{ k: 'lokiCopy' }] });
      continue;
    }
    if (/^whenever one or more Villains you control deal combat damage to a player, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', once: true, filter: { subtype: 'Villain' }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^whenever ~ attacks, choose one at random\. if you discarded a card this turn, you choose one instead\.$/i.test(line)) {
      const bullets: string[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) bullets.push((allLines[++li] as string).replace(/^•\s*/, ''));
      if (bullets.length === 3 && /create a treasure token/i.test(bullets[0] as string) && /draw a card/i.test(bullets[1] as string) && /each opponent loses 2 life and you gain 2 life/i.test(bullets[2] as string)) {
        triggers.push({ on: 'attacks', effects: [{ k: 'pickOne', randomUnlessDiscarded: true, options: [[{ k: 'treasure', n: 1 }], [{ k: 'draw', n: 1 }], [{ k: 'lose', n: 2, who: 'eachOpp' }, { k: 'gain', n: 2 }]] }] });
      } else issues.push(line);
      continue;
    }
    if (/^when ~ enters, for each opponent, ~ deals 3 damage to up to one target creature that player controls\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'creature', perOpp: true, effects: [{ k: 'damage', n: 3 }] });
      continue;
    }
    if ((m = /^unearth ((?:\{[^}]+\})+)$/i.exec(line))) {
      activated.push({ tap: false, mana: parseManaCost(m[1] as string).cost, fromGraveyard: true, sorcery: true, effects: [{ k: 'unearth' }] });
      continue;
    }
    if (/^at the beginning of your first main phase, choose one or more —$/i.test(line)) {
      const bullets: string[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) bullets.push((allLines[++li] as string).replace(/^•\s*(?:[^—]+ — )?/, ''));
      const parts = bullets.map((b) =>
        /^create a treasure token\. you lose 1 life\.?$/i.test(b) ? [{ k: 'treasure' as const, n: 1 }, { k: 'lose' as const, n: 1, who: 'you' as const }]
        : /^draw a card\. you lose 2 life\.?$/i.test(b) ? [{ k: 'draw' as const, n: 1 }, { k: 'lose' as const, n: 2, who: 'you' as const }]
        : /^create a 3\/2 colorless shapeshifter creature token with changeling\. you lose 3 life\.?$/i.test(b) ? [{ k: 'token' as const, n: 1, power: 3, toughness: 2, name: 'Shapeshifter', subtypes: ['Shapeshifter'], keywords: ['changeling' as const] }, { k: 'lose' as const, n: 3, who: 'you' as const }]
        : null,
      );
      if (parts.length === 3 && parts.every((p) => p)) {
        // "Choose one or more": every non-empty set of the three, as options.
        const options: Effect[][] = [];
        for (let mask = 1; mask < 8; mask++) options.push(parts.flatMap((p, i) => (mask & (1 << i) ? (p as Effect[]) : [])));
        triggers.push({ on: 'firstMain', effects: [{ k: 'pickOne', options }] });
      } else issues.push(line);
      continue;
    }
    if (/^destroy target creature or planeswalker\. each creature that convoked ~ connives\.?$/i.test(line)) {
      def.spell = { target: 'creatureOrWalker', effects: [{ k: 'destroy' }, { k: 'conniveConvokers' }] };
      continue;
    }
    if (/^whenever you discard a card, you may exile that card from your graveyard\.?$/i.test(line)) {
      triggers.push({ on: 'youDiscard', eachCard: true, effects: [{ k: 'exileDiscarded', until: 'stash' }] });
      continue;
    }
    if (/^whenever you discard a card, you may exile that card from your graveyard\. if you do, (?:until the end of your next turn, you may play that card|you may play that card this turn)\.?$/i.test(line)) {
      triggers.push({ on: 'youDiscard', eachCard: true, effects: [{ k: 'exileDiscarded', until: /next turn/i.test(line) ? 'next' : 'turn' }] });
      continue;
    }
    if (/^\{2\}, \{T\}: draw a card, then discard a card\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 2 }, effects: [{ k: 'draw', n: 1 }, { k: 'discard', n: 1 }] });
      continue;
    }
    if (/^\{T\}: put a card exiled with ~ into its owner's graveyard\. if it's a land card, create a Treasure token\. if it's a nonland card, create a 2\/2 black Rogue creature token\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'unstash' }] });
      continue;
    }
    if (/^\{T\}: the next spell of the chosen type you cast this turn can be cast as though it had flash\.?$/i.test(line)) {
      activated.push({ tap: true, effects: [{ k: 'flashNext' }] });
      continue;
    }
    if (/^you may have ~ enter as a copy of a creature or planeswalker you control, except it enters with an additional \+1\/\+1 counter on it if it's a creature, it enters with an additional loyalty counter on it if it's a planeswalker, and it isn't legendary\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { own: true, walkers: true, mods: { nonLegendary: true, plusCounter: true } };
      continue;
    }
    if ((m = /^(when ~ enters|whenever ~ attacks), you may draw a card for each other creature you control that shares a creature type with it\. if you do, discard a card\.?$/i.exec(line))) {
      triggers.push({ on: /enters/i.test(m[1] as string) ? 'etb' : 'attacks', effects: [{ k: 'titanDraw' }] });
      continue;
    }
    if (/^\{T\}: add one mana of any color\. spend this mana only to cast a Villain spell or to activate an ability of a Villain source\.?$/i.test(line)) {
      anyForFilter = { subtype: 'Villain' };
      anyForAbilities = true;
      continue;
    }
    if (/^\{T\}: add one mana of any color\. spend this mana only to cast a creature spell of the chosen type(?: or activate an ability of a creature source of the chosen type)?\.?$/i.test(line)) {
      anyForFilter = { type: 'creature', chosen: 'type' };
      if (/activate an ability/i.test(line)) anyForAbilities = true;
      continue;
    }
    if (/^\{3\}, \{T\}: target Villain you control connives\. activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 3 }, sorcery: true, target: 'ownCreature', targetFilter: { subtype: 'Villain' }, effects: [{ k: 'connive', who: 'target' }] });
      continue;
    }
    if (/^whenever you cast a spell with mana value 4 or greater, you may exile the top card of your library\. if you do, you may play that card until you exile another card with ~\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { minMv: 4 }, effects: [{ k: 'furiousRise' }] });
      continue;
    }
    // Doom Prevails, batch 1
    if (/^whenever you discard one or more land cards, each opponent loses (\d+) life\.?$/i.test(line)) {
      triggers.push({ on: 'youDiscard', landOnly: true, effects: [{ k: 'lose', n: Number(/(\d+) life/.exec(line)![1]), who: 'eachOpp' }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, target Villain you control gains menace until end of turn\. it connives\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'ownCreature', targetFilter: { subtype: 'Villain' }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['menace'] }, { k: 'connive', who: 'target' }] });
      continue;
    }
    if (/^whenever ~ attacks, (?:he|she|it|~) connives\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'connive', who: 'self' }] });
      continue;
    }
    if (/^whenever another Villain you control enters, ~ connives\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { subtype: 'Villain' }, effects: [{ k: 'connive', who: 'self' }] });
      continue;
    }
    if (/^whenever another Villain you control enters, you may have it connive\. do this only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { subtype: 'Villain' }, oncePerTurn: true, effects: [{ k: 'connive', who: 'subject' }] });
      continue;
    }
    if (/^whenever a creature you control connives, put a \+1\/\+1 counter on each Villain you control\.?$/i.test(line)) {
      triggers.push({ on: 'connives', effects: [{ k: 'countersAll', filter: { subtype: 'Villain' } }] });
      continue;
    }
    if (/^whenever a creature you control connives, you may pay \{1\}\. if you do, create a 2\/2 colorless Robot Villain artifact creature token\.?$/i.test(line)) {
      triggers.push({ on: 'connives', pay: { generic: 1 }, effects: [{ k: 'token', n: 1, power: 2, toughness: 2, name: 'Robot Villain', artifact: true, subtypes: ['Robot', 'Villain'] }] });
      continue;
    }
    if ((m = /^mayhem ((?:\{[^}]+\})+)$/i.exec(line))) {
      def.mayhem = parseManaCost(m[1] as string).cost;
      continue;
    }
    if (/^you may have ~ enter as a copy of a creature you control, except (?:his|her|its) name is ~\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { own: true, mods: { name: raw.name } };
      continue;
    }
    if (/^destroy target artifact, creature, or planeswalker\.?$/i.test(line)) {
      def.spell = { target: 'artifactCreatureOrWalker', effects: [{ k: 'destroy' }] };
      continue;
    }
    if (/^each other player discards a card\. you draw a card for each card discarded this way\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'syphon' }] };
      continue;
    }
    if (/^when ~ enters, return target Villain card from your graveyard to your hand\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownGraveyardCard', targetFilter: { subtype: 'Villain' }, effects: [{ k: 'regrow' }] });
      continue;
    }
    if (/^for each opponent, you create a 2\/1 black Villain creature token with menace\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'token', n: 0, xFrom: { of: 'opponents' }, byX: 1, power: 2, toughness: 1, name: 'Villain', colors: ['B'], keywords: ['menace'], subtypes: ['Villain'] }] };
      continue;
    }
    if (/^as an additional cost to cast ~, pay X life\.?$/i.test(line) && /^all creatures get -X\/-X until end of turn\.?$/i.test(allLines[li + 1] ?? '')) {
      def.xCost = true;
      def.xLife = true;
      def.spell = { effects: [{ k: 'shrinkAll' }] };
      li += 1;
      continue;
    }
    if (/^choose a creature type\. destroy all creatures that aren't of the chosen type\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'chooseNow', what: 'type' }, { k: 'destroyAll', filter: { notChosen: true } }] };
      continue;
    }
    if (/^whenever an opponent casts their first noncreature spell each turn, that player loses life equal to that spell's mana value\.?$/i.test(line)) {
      triggers.push({ on: 'cast', who: 'opp', firstNoncreature: true, effects: [{ k: 'loseSpellMv' }] });
      continue;
    }
    if (/^~ can't be blocked\.?$/i.test(line)) {
      keywords.add('unblockable');
      continue;
    }
    if (/^other creatures you control have melee\.?$/i.test(line)) {
      triggers.push({ on: 'creatureAttacks', notSelf: true, effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1, xFrom: { of: 'opponentsAttacked' }, subject: true }] });
      continue;
    }
    // Temur Roar, batch 2
    if (/^whenever (?:~|ureni) enters or attacks, look at the top eight cards of your library\. you may put a Dragon creature card from among them onto the battlefield\. put the rest on the bottom of your library in a random order\.?$/i.test(line)) {
      const effects: Effect[] = [{ k: 'lookPut', n: 8, filter: { type: 'creature', subtype: 'Dragon' } }];
      triggers.push({ on: 'etb', effects }, { on: 'attacks', effects });
      continue;
    }
    if (/^you may have ~ enter as a copy of a creature you control with power 4 or greater, except it's a Dragon in addition to its other types and it has flying\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { ownPower: 4, mods: { addTypes: ['Dragon'], addKeywords: ['flying'] } };
      continue;
    }
    if (/^choose one\. if you control a commander as you cast ~, you may choose both instead\.$/i.test(line) && /^• create a token that's a copy of target permanent, except it's a 4\/4 Dragon creature with flying in addition to its other types\.$/i.test(allLines[li + 1] ?? '') && /^• target player draws cards equal to the greatest mana value among permanents you control\.$/i.test(allLines[li + 2] ?? '')) {
      def.spell = {
        effects: [],
        pick: 'any',
        bothIfCommander: true,
        modes: [
          { target: 'permanent', effects: [{ k: 'copyToken', mods: { pt: [4, 4], addTypes: ['Dragon'], addKeywords: ['flying'], creature: true } }] },
          { target: 'player', effects: [{ k: 'drawGreatestMv' }] },
        ],
      };
      li += 2;
      continue;
    }
    if (/^harmonize \{X\}\{R\}\{R\}$/i.test(line)) {
      def.flashback = { generic: 0, R: 2 };
      def.harmonize = true;
      continue;
    }
    if (/^whenever you cast a spell of the chosen type, copy that spell\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { chosen: 'type' }, effects: [{ k: 'copySpell' }] });
      continue;
    }
    if (/^when ~ enters, you may put a commander you own from the command zone onto the battlefield\. it gains haste\. return it to the command zone at the beginning of the next end step\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'courser' }] });
      continue;
    }
    if (/^when ~ enters, choose target Human or artifact an opponent controls\. for as long as ~ remains on the battlefield, gain control of that permanent, it loses all abilities, and it can't attack or block\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'oppHumanOrArtifact', effects: [{ k: 'stealMuted' }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, choose an opponent at random that ~ didn't attack during your last combat\. ~ attacks that player this combat if able\. if you can't choose an opponent this way, tap ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', effects: [{ k: 'territorial' }] });
      continue;
    }
    if (/^starting with you, each player votes for wild or free\. reveal cards from the top of your library until you reveal a creature card for each wild vote\. put those creature cards onto the battlefield, then shuffle the rest into your library\. you may put a permanent card from your hand onto the battlefield for each free vote\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'stampede' }] };
      continue;
    }
    if (/^whenever a Dragon you control enters, you may have ~ become a copy of it until end of turn, except its name is ~ and it's legendary in addition to its other types\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { subtype: 'Dragon' }, effects: [{ k: 'mirrorSubject' }] });
      continue;
    }
    if (/^you may cast sorcery spells and Dragon spells as though they had flash\.?$/i.test(line)) {
      def.flashForAny = [{ type: 'sorcery' }, { subtype: 'Dragon' }];
      continue;
    }
    if (/^exile target creature\. its controller manifests the top card of their library\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'manifest' }] };
      continue;
    }
    // Temur Roar
    if (/^whenever you cast a creature spell, put a \+1\/\+1 counter on ~\. if that spell's power is 4 or greater, draw a card\. if that spell's power is 6 or greater, ~ deals damage equal to ~'s power to each opponent\.?$/i.test(line)) {
      triggers.push({ on: 'cast', filter: { type: 'creature' }, effects: [{ k: 'eshki' }] });
      continue;
    }
    if (/^whenever you cast a spell, return up to one target nonland permanent an opponent controls with mana value less than or equal to that spell's mana value to its owner's hand\.?$/i.test(line)) {
      triggers.push({ on: 'cast', target: 'opponentNonland', mayTarget: true, spellMvCap: true, effects: [{ k: 'bounce' }] });
      continue;
    }
    if (/^draw a card for each creature you control with power 4 or greater\. then creatures you control get \+X\/\+X until end of turn, where X is the number of cards in your hand\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'avalanche' }] };
      continue;
    }
    if (/^whenever one or more Dragons you control deal combat damage to a player, you may put a permanent card with mana value less than or equal to that damage from your hand onto the battlefield\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', filter: { subtype: 'Dragon' }, once: true, sumDamage: true, effects: [{ k: 'putFromHand' }] });
      continue;
    }
    if (/^when ~ dies, gain control of target creature\.?$/i.test(line)) {
      triggers.push({ on: 'dies', target: 'creature', effects: [{ k: 'steal' }] });
      continue;
    }
    if ((m = /^~ can't attack unless you control (\w+) or more artifacts\.?$/i.exec(line))) {
      def.attackNeedsArtifacts = num(m[1] as string) as number;
      continue;
    }
    if (/^at the beginning of your end step, create a Treasure token for each nontoken creature that died this turn\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', effects: [{ k: 'treasurePerDeath' }] });
      continue;
    }
    if (/^you may exert ~ as it attacks\. when you do, it deals 4 damage to target non-Dragon creature an opponent controls\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'opponentCreature', targetFilter: { notSubtype: 'Dragon' }, mayTarget: true, effects: [{ k: 'exertSelf' }, { k: 'damage', n: 4 }] });
      continue;
    }
    if (/^whenever a land you control enters, create a 0\/2 red Dragon Egg creature token with defender and "when (?:~|this token) dies, create a 2\/2 red Dragon creature token with flying and '\{R\}: (?:~|this token) gets \+1\/\+0 until end of turn\.'"\.?$/i.test(line)) {
      const whelp: Effect = { k: 'token', n: 1, power: 2, toughness: 2, name: 'Dragon', colors: ['R'], keywords: ['flying'], subtypes: ['Dragon'], activated: [{ tap: false, mana: { generic: 0, R: 1 }, effects: [{ k: 'pump', power: 1, toughness: 0 }] }] };
      triggers.push({ on: 'landfall', effects: [{ k: 'token', n: 1, power: 0, toughness: 2, name: 'Dragon Egg', colors: ['R'], keywords: ['defender'], subtypes: ['Dragon', 'Egg'], triggers: [{ on: 'dies', effects: [whelp] }] }] });
      continue;
    }
    if (/^riot$/i.test(line)) {
      def.riot = true;
      continue;
    }
    if (/^\{3\}\{R\}: ~ deals 2 damage divided as you choose among one or two targets\. activate only if ~ has a \+1\/\+1 counter on it\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 3, R: 1 }, cond: { selfCounter: true }, effects: [{ k: 'divide', n: 2, max: 2, walkers: true, players: true, any: true }] });
      continue;
    }
    if (/^~ deals 4 damage to each creature and each planeswalker\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'sweep', n: 4, walkers: true }] };
      continue;
    }
    if ((m = /^\{5\}\{R\}\{R\}: Monstrosity (\d+)\.?$/.exec(line))) {
      activated.push({ tap: false, mana: { generic: 5, R: 2 }, effects: [{ k: 'monstrosity', n: Number(m[1]) }] });
      continue;
    }
    if (/^when ~ becomes monstrous, it deals damage to each opponent equal to the number of cards in that player's hand\.?$/i.test(line)) {
      const mon = activated.find((a) => a.effects.some((x) => x.k === 'monstrosity'));
      if (mon) {
        triggers.push({ on: 'monstrous', effects: [{ k: 'damageByHand' }] });
        continue;
      }
    }
    if (/^whenever a goaded creature attacks, it deals 1 damage to its controller\.?$/i.test(line)) {
      triggers.push({ on: 'goadedAttacks', target: 'player', effects: [{ k: 'damage', n: 1 }] });
      continue;
    }
    if (/^when ~ enters, it deals 5 damage divided as you choose among any number of target creatures and\/or planeswalkers your opponents control\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'divide', n: 5, max: 5, walkers: true }] });
      continue;
    }
    if (/^\{X\}\{R\}\{G\}, \{T\}: target creature gets \+X\/\+0 and gains trample until end of turn\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 0, R: 1, G: 1 }, xCost: true, target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['trample'], byX: 1, powerOnly: true }] });
      continue;
    }
    if (/^as ~ enters, you may reveal a Dragon card from your hand\. ~ enters tapped unless you revealed a Dragon card this way or you control a Dragon\.?$/i.test(line)) {
      def.entersTappedUnless = { revealSubtype: 'Dragon', otherSubtype: { name: 'Dragon', n: 1 } };
      continue;
    }
    if ((m = /^~ costs \{(\d+)\} less to cast if you control an? (\w+)\.?$/i.exec(line))) {
      def.reduceIfSubtype = { subtype: m[2] as string, n: Number(m[1]) };
      continue;
    }
    if ((m = /^destroy target creature\. it can't be regenerated\. that creature's controller creates a (\d+)\/(\d+) (\w+) ([A-Z][a-z]+(?: [A-Z][a-z]+)*) creature token\.?$/i.exec(line))) {
      const color = ({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' } as Record<string, Color>)[m[3]!.toLowerCase()];
      def.spell = { target: 'creature', effects: [{ k: 'destroy' }, { k: 'token', n: 1, power: Number(m[1]), toughness: Number(m[2]), name: m[4] as string, colors: color ? [color] : [], subtypes: (m[4] as string).split(' '), forTarget: true }] };
      continue;
    }
    if (/^\{T\}: Add one mana of any color that a land an opponent controls could produce\.?$/i.test(line)) {
      mana = { colors: [], amount: 1, oppColors: true };
      continue;
    }
    if (/^\{T\}, Sacrifice ~: Search your library for a basic Forest, Island, or Mountain card, put it onto the battlefield tapped, then shuffle\.?$/i.test(line)) {
      activated.push({ tap: true, sacrifice: true, effects: [{ k: 'ramp', n: 1, tapped: true, types: ['Forest', 'Island', 'Mountain'] }] });
      continue;
    }
    if (/^exile the top X cards of your library\. you may play them until the end of your next turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'impulse', n: 0, until: 'next', byX: 1 }] };
      continue;
    }
    // Draconic Destruction
    if (/^whenever a Dragon you control attacks, it gains double strike until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'creatureAttacks', filter: { subtype: 'Dragon' }, effects: [{ k: 'subjectKeyword', keyword: 'doubleStrike' }] });
      continue;
    }
    if (/^whenever a land you control enters, ~ deals 1 damage to any target\. if that land is a Mountain, ~ deals 2 damage instead\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', target: 'any', effects: [{ k: 'landfallDamage', n: 1, bonus: 1 }] });
      continue;
    }
    if ((m = /^when ~ enters, it deals (\d+) damage to target opponent unless that player sacrifices a creature of their choice\.?$/i.exec(line))) {
      triggers.push({ on: 'etb', target: 'opponent', effects: [{ k: 'punish', n: Number(m[1]) }] });
      continue;
    }
    if ((m = /^boast abilities you activate cost \{1\} less to activate for each (\w+) you control\.?$/i.exec(line))) {
      def.boastDiscount = m[1] as string;
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, exile that many cards from the top of your library\. until end of turn, you may cast spells from among those exiled cards\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'impulse', n: 0, until: 'turn', byTrigger: true, spellsOnly: true }] });
      continue;
    }
    if (/^whenever ~ attacks, you may pay \{X\}\{R\}\. if you do, it deals X damage to any target\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'any', effects: [{ k: 'payXDamage' }] });
      continue;
    }
    if (/^\{3\}\{R\}: destroy target artifact\. ~ gets \+X\/\+0 until end of turn, where X is that artifact's mana value\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 3, R: 1 }, target: 'artifact', effects: [{ k: 'smelt' }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, you may have it deal that much damage to target creature that player controls\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'damageUpToX' }] });
      continue;
    }
    if (/^\{5\}\{R\}, exile ~ from your graveyard: each player discards their hand, then draws seven cards\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 5, R: 1 }, fromGraveyard: true, exileSelf: true, effects: [{ k: 'wheel' }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, each player discards their hand, then draws seven cards\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'wheel' }] });
      continue;
    }
    if (/^when ~ enters, it deals 1 damage to each creature with flying your opponents control\. tap those creatures\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'sweep', n: 1, filter: { keyword: 'flying' }, oppTap: true }] });
      continue;
    }
    if (/^when ~ enters, if it was kicked, create Karox Bladewing, a legendary 4\/4 red Dragon creature token with flying\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { kicked: true }, effects: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Karox Bladewing', colors: ['R'], keywords: ['flying'], legendary: true }] });
      continue;
    }
    if (/^when ~ enters, you may have it fight target creature you don't control\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'opponentCreature', mayTarget: true, effects: [{ k: 'fightTarget' }] });
      continue;
    }
    if (/^whenever a creature you control fights, put two \+1\/\+1 counters on it at the beginning of the next end step\.?$/i.test(line)) {
      def.fightBonus = true;
      continue;
    }
    if (/^• Khans — At the beginning of each of your main phases, add \{G\}\{G\}\.$/.test(line)) {
      triggers.push({ on: 'mainStart', cond: { chosen: 'Khans' }, effects: [{ k: 'addPool', mana: { G: 2 } }] });
      continue;
    }
    if (/^• Dragons — Whenever a creature you control with flying enters, you may have it fight target creature you don't control\.$/.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { keyword: 'flying' }, cond: { chosen: 'Dragons' }, target: 'opponentCreature', mayTarget: true, effects: [{ k: 'fightTarget', subject: true }] });
      continue;
    }
    if (/^until end of turn, target creature gets \+3\/\+3 and gains trample and "whenever ~ deals combat damage to a player, draw that many cards\."\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'pump', power: 3, toughness: 3, keywords: ['trample'] }, { k: 'drawOnDamage' }] };
      continue;
    }
    if (/^choose target creature you control\. whenever that creature deals combat damage to a player or planeswalker this turn, draw that many cards\.?$/i.test(line)) {
      def.spell = { target: 'ownCreature', effects: [{ k: 'drawOnDamage' }] };
      continue;
    }
    if (/^target creature you control gets \+X\/\+X until end of turn\. then it fights up to one target creature you don't control\.?$/i.test(line)) {
      def.spell = { target: 'ownCreature', effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1 }, { k: 'fightUpTo' }] };
      continue;
    }
    if ((m = /^\{2\}\{([RG])\}: ~ deals 1 damage to each (other )?creature (with|without) flying\.?$/i.exec(line))) {
      activated.push({ tap: false, mana: { generic: 2, [m[1] as 'R' | 'G']: 1 }, effects: [{ k: 'sweep', n: 1, filter: m[3]!.toLowerCase() === 'with' ? { keyword: 'flying' } : { notKeyword: 'flying' }, ...(m[2] ? { other: true } : {}) }] });
      continue;
    }
    if (/^~ deals 3 damage to any target\. if a creature is dealt damage this way, it gets \+5\/\+0 until end of turn\.?$/i.test(line)) {
      def.spell = { target: 'any', effects: [{ k: 'damage', n: 3 }, { k: 'pump', power: 5, toughness: 0, ifHurt: true }] };
      continue;
    }
    if (/^double the power of target creature until end of turn\.?$/i.test(line)) {
      def.spell = { target: 'creature', effects: [{ k: 'doublePower' }] };
      continue;
    }
    if ((m = /^at the beginning of your end step, if you control a creature with power (\d+) or greater, you may draw a card\.?$/i.exec(line))) {
      triggers.push({ on: 'endStep', cond: { hasCreatureWithPower: Number(m[1]) }, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^when ~ enters, target player shuffles any number of target cards from their graveyard into their library\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'player', effects: [{ k: 'loam' }] });
      continue;
    }
    if (/^whenever ~ attacks, add \{R\}\{R\}\{R\}\{G\}\{G\}\{G\}\. until end of turn, you don't lose this mana as steps and phases end\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'addPool', mana: { R: 3, G: 3 }, allTurn: true }] });
      continue;
    }
    if (/^\{4\}\{R\}\{G\}: ~ becomes a 4\/4 red and green Dragon artifact creature with flying until end of turn\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 4, R: 1, G: 1 }, effects: [{ k: 'animate', power: 4, toughness: 4, types: ['Dragon'], colors: ['R', 'G'], keywords: ['flying'] }] });
      continue;
    }
    if ((m = /^\{T\}: Add \{([WUBRG])\} or \{([WUBRG])\}\. ~ deals 1 damage to you\.?$/.exec(line))) {
      mana = { colors: [m[1] as Color, m[2] as Color], amount: 1, pain: true };
      continue;
    }
    // Counter Blitz, batch 5
    if (/^at the beginning of combat on your turn, you may move a counter from target creature you control onto a second target creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'ownCreature', targetFilter: { counters: 'any' }, mayTarget: true, extraTargets: [{ target: 'ownCreature', kind: 'target creature to move the counter onto', friendly: true, distinct: true }], effects: [{ k: 'moveOwnCounter' }] });
      continue;
    }
    if (/^whenever one or more creatures you control with counters on them deal combat damage to a player, you may draw a card and proliferate\. do this only once each turn\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', once: true, oncePerTurn: true, filter: { counters: 'any' }, effects: [{ k: 'draw', n: 1 }, { k: 'proliferate' }] });
      continue;
    }
    if (/^whenever another permanent you control is put into a graveyard from the battlefield, if it had one or more counters on it, you may put that number of \+1\/\+1 counters on target creature\.?$/i.test(line)) {
      triggers.push({ on: 'permLeaves', cond: { hadCounters: true, toGraveyard: true }, target: 'creature', mayTarget: true, effects: [{ k: 'countersX' }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, put a \+1\/\+1 counter on ~ and tap target creature an opponent controls\. then you may have ~ become a copy of that creature, except its name is ~ and it has vigilance and this ability\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'opponentCreature', effects: [{ k: 'countersSelf', n: 1 }, { k: 'kimahri' }] });
      continue;
    }
    if (/^as ~ enters, remove all counters from any number of artifacts, creatures, and enchantments\. ~ enters with X \+1\/\+1 counters on it, where X is twice the number of counters removed this way\.?$/i.test(line)) {
      def.entersDrain = true;
      continue;
    }
    if (/^when ~ dies, put its counters on target creature you control, then shuffle ~ into its owner's library\.?$/i.test(line)) {
      triggers.push({ on: 'dies', lastKnown: 'counters', target: 'ownCreature', effects: [{ k: 'countersX' }, { k: 'tuckSelf' }] });
      continue;
    }
    if (/^you may have ~ enter as a copy of any creature on the battlefield, except it enters with X additional \+1\/\+1 counters on it\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.xCounters = true;
      continue;
    }
    // Counter Blitz, batch 4
    if (/^whenever ~ attacks, put a \+1\/\+1 counter on it\. when you do, exile target creature defending player controls with power less than ~'s power until ~ leaves the battlefield\.?$/i.test(line)) {
      // Same-controller triggers resolve last-in first-out: the counter goes on before the exile resolves.
      triggers.push({ on: 'attacks', target: 'defenderCreatureWeaker', effects: [{ k: 'exileHeldWeaker' }] });
      triggers.push({ on: 'attacks', effects: [{ k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^at the beginning of your end step, you may exile target creature card from a graveyard\. if you do, create a 1\/1 white Spirit creature token with flying\. put a \+1\/\+1 counter on it if the exiled card's mana value is 4 or greater\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', target: 'graveyardCreatureAny', mayTarget: true, effects: [{ k: 'sending' }] });
      continue;
    }
    if (/^when ~ enters, support X\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'supportUpTo', count: 0, countX: true, ...(type === 'creature' ? { other: true } : {}) }] });
      continue;
    }
    if (/^(?:go for the goal! — )?\{3\}, \{T\}: until end of turn, target creature gains "whenever ~ deals combat damage to a player, draw a card for each kind of counter on it" and it can't be blocked this turn\.?$/i.test(line)) {
      activated.push({ mana: { generic: 3 }, tap: true, target: 'creature', effects: [{ k: 'goForGoal' }] });
      continue;
    }
    if (creatureSaga && /^exile target artifact, enchantment, or tapped creature an opponent controls\.?$/i.test(line)) {
      (def.saga ??= []).push({ target: 'oppArtEnchTapped', effects: [{ k: 'exile' }] });
      continue;
    }
    if (creatureSaga && /^II, III — until your next turn, creatures can't attack you unless their controller pays \{2\} for each of those creatures\.?$/i.test(line)) {
      const ch = { effects: [{ k: 'yojimboTax' as const }] };
      (def.saga ??= []).push(ch, ch);
      continue;
    }
    if (creatureSaga && /^create X Treasure tokens, where X is the number of opponents who control a creature with power 4 or greater\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'yojimboTreasure' }] });
      continue;
    }
    if (creatureSaga && /^(?:sonic wings — )?each opponent chooses a creature with the greatest mana value among creatures they control\. return those creatures to their owners' hands\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'bounceGreatestMv' }] });
      continue;
    }
    if (creatureSaga && /^II, III, IV — tap up to one target creature and put a stun counter on it\.?$/i.test(line)) {
      const ch = { target: 'creature' as const, mayTarget: true, effects: [{ k: 'stunTarget' as const }] };
      (def.saga ??= []).push(ch, ch, ch);
      continue;
    }
    if (creatureSaga && /^I, II, III — choose one at random —$/i.test(line)) {
      const bullets: string[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) bullets.push((allLines[++li] as string).replace(/^•\s*/, ''));
      if (bullets.length === 3 && /three \+1\/\+1 counters/i.test(bullets[0] as string) && /shield counter/i.test(bullets[1] as string) && /fights up to one/i.test(bullets[2] as string)) {
        const ch = { effects: [{ k: 'magusRandom' as const }] };
        (def.saga ??= []).push(ch, ch, ch);
      } else issues.push(line);
      continue;
    }
    if ((m = /^at the beginning of combat on your turn, put a \+1\/\+1 counter on target creature you control\. then if you control a creature with power (\d+) or greater, you may play the exiled card without paying its mana cost\.?$/i.exec(line))) {
      triggers.push({ on: 'combatStart', target: 'ownCreature', effects: [{ k: 'counters', n: 1 }, { k: 'playHiddenIfPower', n: Number(m[1]) }] });
      continue;
    }
    if (/^each player puts a vow counter on a creature they control and sacrifices the rest\. each of those creatures can't attack you or planeswalkers you control for as long as it has a vow counter on it\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'vow' }] };
      continue;
    }
    if (/^whenever a permanent you control leaves the battlefield, if it had counters on it, put those counters on target permanent you control\.?$/i.test(line)) {
      triggers.push({ on: 'permLeaves', cond: { hadCounters: true }, target: 'ownPermanent', effects: [{ k: 'countersX' }] });
      continue;
    }
    if (/^\{4\}\{W\}: move any number of counters from target permanent you control onto a second target permanent you control\.?$/i.test(line)) {
      activated.push({ mana: { generic: 4, W: 1 }, tap: false, removeCounterFrom: 'ownAll', target: 'ownPermanent', effects: [{ k: 'moveAllCounters' }] });
      continue;
    }
    if (/^the owner of target spell, nonland permanent, or card in a graveyard puts it on their choice of the top or bottom of their library\.?$/i.test(line)) {
      def.spell = { target: 'detour', effects: [{ k: 'detour' }] };
      continue;
    }
    if (/^reveal cards from the top of your library until you reveal a creature card\. put that card into your hand and the rest on the bottom of your library in a random order\. when you reveal a creature card this way, put X \+1\/\+1 counters on target creature you control, where X is the mana value of that card\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'whistle' }] };
      continue;
    }
    // Counter Blitz, batch 3
    if (/^whenever an opponent attacks you, choose target creature attacking you\. put a stun counter on that creature\.?$/i.test(line)) {
      triggers.push({ on: 'oppAttacksYou', target: 'creatureAttackingYou', effects: [{ k: 'stunTarget' }] });
      continue;
    }
    if (/^whenever you put one or more counters on a creature, until end of turn, that creature can't be blocked by creatures your opponents control\.?$/i.test(line)) {
      triggers.push({ on: 'youCounterCreature', effects: [{ k: 'unblockableSubject' }] });
      continue;
    }
    if (/^\{1\}, \{T\}: Move a counter from target creature an opponent controls onto target creature you control\. Activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 1 }, sorcery: true, removeCounterFrom: 'oppCreature', target: 'ownCreature', effects: [{ k: 'addMovedCounter' }] });
      continue;
    }
    if (/^\{1\}, \{T\}: Move a counter from target permanent you control onto a second target permanent\. Activate only as a sorcery\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 1 }, sorcery: true, removeCounterFrom: 'any', target: 'permanent', effects: [{ k: 'addMovedCounter' }] });
      continue;
    }
    if (/^at the beginning of combat on your turn, put a number of \+1\/\+1 counters equal to ~'s power on another target creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'combatStart', target: 'otherOwnCreature', effects: [{ k: 'countersByPower' }] });
      continue;
    }
    if (/^\{3\}\{G\}\{G\}: Monstrosity X, where X is the number of counters among creatures you control\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 3, G: 2 }, effects: [{ k: 'monstrosityCounters' }] });
      continue;
    }
    if (/^each other nontoken creature you control enters with an additional \+1\/\+1 counter on it\.?$/i.test(line)) {
      def.enterBonus = { filter: { type: 'creature', nontoken: true }, n: 1 };
      continue;
    }
    if (/^\{1\}, \{T\}: Proliferate X times, where X is the number of nontoken creatures you control that entered this turn\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 1 }, effects: [{ k: 'proliferateEntered' }] });
      continue;
    }
    if (/^whenever another creature you control enters, put a \+1\/\+1 counter on that creature if its power is less than ~'s power\. otherwise, put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', effects: [{ k: 'shelinda' }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, destroy up to one target artifact that player controls and put a \+1\/\+1 counter on ~\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'destroyUpToArtifact' }, { k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^at the beginning of your end step, if a counter was put on ~ this turn, put a \+1\/\+1 counter on each other creature you control\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', cond: { selfCountered: true }, effects: [{ k: 'countersOthers' }] });
      continue;
    }
    if (/^whenever a creature you control enters, it explores\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', effects: [{ k: 'explore' }] });
      continue;
    }
    if (/^at the beginning of your upkeep, you may move any number of \+1\/\+1 counters from ~ onto other creatures\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', effects: [{ k: 'moveCountersOut' }] });
      continue;
    }
    if (/^\{T\}: Add one mana of any type that a land you control could produce\. If ~ has a \+1\/\+1 counter on it, add three mana of that type instead\.?$/i.test(line)) {
      mana = { colors: [], amount: 1, ownLandColors: true, tripleIfCounter: true };
      continue;
    }
    if (/^multikicker \{2\}$/i.test(line)) {
      def.kickX = true;
      // Multikicker {2} works as {X}{X}: X is the number of times it was kicked.
      def.xCost = true;
      def.xTimes = 2;
      continue;
    }
    if (/^~ enters with a charge counter on it for each time it was kicked\.?$/i.test(line) && def.xTimes === 2) {
      def.entersCharge = 'x';
      continue;
    }
    if (/^\{T\}: Add \{C\} for each charge counter on ~\.?$/.test(line)) {
      mana = { colors: [], amount: 0, perCounter: true };
      continue;
    }
    if (/^\{T\}: Choose target commander that entered this turn\. Put a \+1\/\+1 counter on it if it's a creature and a loyalty counter on it if it's a planeswalker\.?$/i.test(line)) {
      activated.push({ tap: true, target: 'commander', targetFilter: { enteredThisTurn: true }, effects: [{ k: 'commanderCounter' }] });
      continue;
    }
    if (/^\{1\}: Choose target creature with a counter on it\. When that creature dies this turn, return that card to its owner's hand\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 1 }, target: 'creature', targetFilter: { counters: 'any' }, effects: [{ k: 'markReturn' }] });
      continue;
    }
    if (/^whenever a creature you control without flying dies, return it to the battlefield under its owner's control with a flying counter on it\.?$/i.test(line)) {
      triggers.push({ on: 'anyDies', yours: true, filter: { type: 'creature', notKeyword: 'flying' }, effects: [{ k: 'broodmoth' }] });
      continue;
    }
    if (/^when ~ enters, choose target creature you control\. If damage would be dealt to that creature this turn, prevent that damage and put that many \+1\/\+1 counters on it\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'ownCreature', effects: [{ k: 'damageToCounters' }] });
      continue;
    }
    if (/^whenever you put one or more counters on a creature you don't control, draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'youCounterOpp', effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^evolve$/i.test(line) && type === 'creature') {
      triggers.push({ on: 'creatureEtb', evolve: true, effects: [{ k: 'counters', n: 1 }] });
      continue;
    }
    if (/^whenever a \+1\/\+1 counter is put on ~, you may draw a card\.?$/i.test(line)) {
      triggers.push({ on: 'countersAdded', perCounter: true, effects: [{ k: 'draw', n: 1 }] });
      continue;
    }
    if (/^\{T\}: Add \{G\} for each \+1\/\+1 counter on ~\.?$/.test(line)) {
      mana = { colors: ['G'], amount: 0, perCounter: true };
      continue;
    }
    if (/^when ~ dies, create X 1\/1 blue Squid creature tokens with islandwalk, where X is the number of \+1\/\+1 counters on ~\.?$/i.test(line)) {
      triggers.push({ on: 'dies', lastKnown: 'counters', effects: [{ k: 'token', n: 0, byX: 1, power: 1, toughness: 1, name: 'Squid', keywords: ['islandwalk'], colors: ['U'] }] });
      continue;
    }
    if (/^when ~ dies, search your library for up to X basic land cards, where X is ~'s power, put them onto the battlefield, then shuffle\.?$/i.test(line)) {
      triggers.push({ on: 'dies', lastKnown: 'power', effects: [{ k: 'ramp', n: 0, byX: 1, tapped: false }] });
      continue;
    }
    if (/^when ~ enters, destroy all artifacts and enchantments\. put a \+1\/\+1 counter on ~ for each permanent destroyed this way\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'destroyAllTypes', types: ['artifact', 'enchantment'], selfCounters: true }] });
      continue;
    }
    if (/^\{T\}, remove a counter from a permanent you control: search your library for a plains card and reveal it\. if an opponent controls more lands than you, you may put that card onto the battlefield tapped\. if you don't put the card onto the battlefield, put it into your hand\. then shuffle\.?$/i.test(line)) {
      activated.push({ tap: true, removeCounterFrom: 'any', effects: [{ k: 'scholarPlains' }] });
      continue;
    }
    if (/^(?:aerospark — )?exile target creature an opponent controls until this saga leaves the battlefield\.?$/i.test(line) && creatureSaga) {
      (def.saga ??= []).push({ target: 'opponentCreature', effects: [{ k: 'exileHeld' }] });
      continue;
    }
    if (/^II, III — put a \+1\/\+1 counter on each of up to two target creatures you control\. you gain 2 life\.?$/i.test(line) && creatureSaga) {
      const ch = { effects: [{ k: 'supportUpTo' as const, count: 2, own: true }, { k: 'gain' as const, n: 2 }] };
      (def.saga ??= []).push(ch, ch);
      continue;
    }
    if (/^(?:lightning — )?~ deals 3 damage to each of up to two target creatures\.?$/i.test(line) && creatureSaga) {
      (def.saga ??= []).push({ effects: [{ k: 'burnBest', n: 3, count: 2 }] });
      continue;
    }
    if (/^(?:ice — )?up to three target creatures can't block this turn\.?$/i.test(line) && creatureSaga) {
      (def.saga ??= []).push({ effects: [{ k: 'noBlockBest', count: 3 }] });
      continue;
    }
    if (/^(?:fire — )?discard a card, then draw two cards\. when you discard a card this way, ~ deals damage equal to that card's mana value to each opponent\.?$/i.test(line) && creatureSaga) {
      (def.saga ??= []).push({ effects: [{ k: 'kujataFire' }] });
      continue;
    }
    if ((m = /^whenever one or more creatures you control deal combat damage to a player, (put a \+1\/\+1 counter on ~|create a Treasure token)\.?$/i.exec(line))) {
      triggers.push({ on: 'combatDamage', once: true, effects: [/treasure/i.test(m[1] as string) ? { k: 'treasure', n: 1 } : { k: 'countersSelf', n: 1 }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to an opponent, it deals that much damage to each other opponent if ~'s power is 7 or greater\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'damageOtherOpps', ifSourcePower: 7 }] });
      continue;
    }
    if ((m = /^ninjutsu ((?:\{[^}]+\})+)$/i.exec(line))) {
      const c = parseManaCost(m[1] as string);
      if (!c.approx && !c.hasX) {
        def.ninjutsu = c.cost;
        continue;
      }
    }
    if (/^when ~ enters, gain control of target noncreature artifact for as long as you control ~\. then you may attach an Equipment you control to ~\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'permanent', targetFilter: { artifact: true, notType: 'creature' }, effects: [{ k: 'stealHeld' }, { k: 'attachBestTo', self: true }] });
      continue;
    }
    if (/^at the beginning of your end step, if you gained life this turn, return target creature card from your graveyard to your hand\. if you gained 7 or more life this turn, return that card to the battlefield instead\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', cond: { gainedLife: true }, xLifeGained: true, target: 'graveyardCreature', effects: [{ k: 'aerith' }] });
      continue;
    }
    if (/^whenever ~ attacks, you may put a cell counter on target creature\. until end of turn, each modified creature you control has base power and toughness 7\/5\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'creature', effects: [{ k: 'sephiroth' }] });
      continue;
    }
    if (/^\{3\}, sacrifice a modified creature: return ~ from your graveyard to the battlefield tapped\.?$/i.test(line)) {
      activated.push({ tap: false, mana: { generic: 3 }, fromGraveyard: true, sacCreature: { filter: { modified: true }, other: false }, effects: [{ k: 'returnSelf', counters: 0, tapped: true }] });
      continue;
    }
    if ((m = /^other artifacts you control have ward \{(\d+)\}\.?$/i.exec(line))) {
      def.wardOthers = Number(m[1]);
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, gain control of all artifacts that player controls\.?$/i.test(line)) {
      triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'stealArtifacts' }] });
      continue;
    }
    if (/^at the beginning of your upkeep, if you control twenty or more artifacts, you win the game\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', cond: { artifactsAtLeast: 20 }, effects: [{ k: 'winGame', ifArtifacts: 20 }] });
      continue;
    }
    if (/^sacrifice a Treasure: exile the top card of your library\. you may play that card this turn\.?$/i.test(line)) {
      activated.push({ tap: false, sacPermanent: { subtype: 'Treasure' }, effects: [{ k: 'impulse', n: 1, until: 'turn' }] });
      continue;
    }
    if (/^at the beginning of your end step, if you control a creature with power 4 or greater, exile the top card of your library\. you may play that card until you exile another card with ~\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', cond: { hasCreatureWithPower: 4 }, effects: [{ k: 'furiousRise' }] });
      continue;
    }

    // Limit Break (FINAL FANTASY VII): spells
    if (/^tiered$/i.test(line)) {
      def.spell = { effects: [], modes: [] };
      continue;
    }
    if (def.spell?.modes && (m = /^• (?:[^—]+ — )?((?:\{[^}]+\})+) — (.+)$/.exec(line))) {
      const extra = parseManaCost(m[1] as string).cost;
      const body = (m[2] as string).replace(/\.$/, '');
      const mode: Ability | null =
        /^destroy target tapped creature$/i.test(body) ? { target: 'tappedCreature', effects: [{ k: 'destroy' }] }
        : /^destroy any number of target tapped creatures with different controllers$/i.test(body) ? { effects: [{ k: 'destroyTappedPerOpp' }] }
        : /^destroy all tapped creatures$/i.test(body) ? { effects: [{ k: 'destroyAll', filter: { tapped: true } }] }
        : parseEffects(body);
      if (mode) {
        def.spell.modes.push({ ...mode, ...(extra.generic || COLORS.some((c) => extra[c]) ? { extraCost: extra } : {}) });
        continue;
      }
    }
    if ((m = /^foretell ((?:\{[^}]+\})+)$/i.exec(line))) {
      const c = parseManaCost(m[1] as string);
      if (!c.approx && !c.hasX) {
        def.foretell = c.cost;
        continue;
      }
    }
    if (/^destroy target artifact you don't control\.?$/i.test(line)) {
      def.spell = { effects: [], modes: [{ target: 'opponentArtifact', effects: [{ k: 'destroy' }] }] };
      continue;
    }
    if (def.spell?.modes && (m = /^overload ((?:\{[^}]+\})+)$/i.exec(line)) && /^destroy target artifact you don't control/i.test(raw.text ?? '')) {
      const c = parseManaCost(m[1] as string).cost;
      const extra: Cost = { generic: Math.max(0, c.generic - def.cost.generic) };
      for (const k of [...COLORS, 'C'] as const) if ((c[k] ?? 0) > (def.cost[k] ?? 0)) extra[k] = (c[k] ?? 0) - (def.cost[k] ?? 0);
      def.spell.modes.push({ extraCost: extra, effects: [{ k: 'destroyOppArtifacts' }] });
      continue;
    }
    if (/^permanents you control gain indestructible until end of turn\. if ~ was cast from exile, prevent all damage that would be dealt to you this turn\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'indestructibleAll' }, { k: 'preventDamageToYou', onlyFromExile: true }] };
      continue;
    }
    if ((m = /^~ deals (\d+) damage to each creature\. if ~ was cast from exile, for each opponent, choose an artifact or land that player controls\. destroy the chosen permanents\.?$/i.exec(line))) {
      def.spell = { effects: [{ k: 'sweep', n: Number(m[1]) }, { k: 'meteorDestroy', onlyFromExile: true }] };
      continue;
    }
    if (/^draw X cards, where X is the greatest power among creatures you controlled as you cast ~\. if ~ was cast from exile, you gain twice X life\.?$/i.test(line)) {
      def.spell = {
        effects: [
          { k: 'draw', n: 0, byX: 1 },
          { k: 'gain', n: 0, byX: 2, onlyFromExile: true },
        ],
      };
      def.xAtCast = { of: 'greatestPower' };
      continue;
    }
    if (/^destroy target artifact, target creature, target enchantment, and target land\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'decimate' }] };
      continue;
    }
    if (/^tap target creature\.?$/i.test(line) && (type === 'instant' || type === 'sorcery') && !def.spell) {
      def.spell = { target: 'creature', effects: [{ k: 'tapTarget' }] };
      continue;
    }
    if ((m = /^if you control (three) or more artifacts, exile that creature\.?$/i.exec(line)) && def.spell?.target === 'creature') {
      def.spell.effects.push({ k: 'exile', ifArtifacts: num(m[1] as string) as number });
      continue;
    }
    if ((m = /^search your library for an? (Forest|Plains|Island|Swamp|Mountain) card, put (?:that card|it) onto the battlefield, then shuffle\.?$/i.exec(line))) {
      def.spell = { effects: [{ k: 'ramp', n: 1, tapped: false, types: [m[1] as string] }] };
      continue;
    }
    if (/^return target creature card from your graveyard to the battlefield, then return up to two target Aura and\/or Equipment cards from your graveyard to the battlefield attached to that creature\.?/i.test(line)) {
      def.spell = { target: 'graveyardCreature', effects: [{ k: 'reanimate' }, { k: 'reattachGear', n: 2 }] };
      continue;
    }
    if (/^convoke$/i.test(line)) {
      def.convoke = true;
      continue;
    }
    if (/^any number of target nonland permanents you control phase out\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'phaseOutAll' }] };
      continue;
    }

    // Limit Break (FINAL FANTASY VII): lands
    if (type === 'land' && (m = /^\{T\}: Add \{([WUBRG])\} or \{([WUBRG])\}\. ~ deals 1 damage to you\.?$/.exec(line))) {
      mana = { colors: [m[1] as Color, m[2] as Color], amount: 1, pain: true };
      continue;
    }
    // Filter lands ({C} too) and "{1}, {T}: Add two": the player pays one mana for two of these colours.
    if (type === 'land' && (m = /^\{([WUBRG])\/([WUBRG])\}, \{T\}: Add \{\1\}\{\1\}, \{\1\}\{\2\}, or \{\2\}\{\2\}\.?$/.exec(line))) {
      mana = { colors: [m[1] as Color, m[2] as Color], amount: 1, filter: 'hybrid' };
      continue;
    }
    if (type === 'land' && (m = /^\{T\}: Add \{([WUBRG])\} or \{([WUBRG])\}\. Activate only if you control an? (Swamp|Island|Forest|Plains|Mountain)\.?$/i.exec(line))) {
      mana = { colors: [m[1] as Color, m[2] as Color], amount: 1, colorIfType: [m[3] as string] };
      continue;
    }
    if ((type === 'land' || type === 'artifact') && (m = /^\{1\}, \{T\}: Add \{([WUBRG])\}\{([WUBRG])\}\.?$/.exec(line)) && m[1] !== m[2]) {
      mana = { colors: [m[1] as Color, m[2] as Color], amount: 1, filter: 'generic' };
      continue;
    }
    if (type === 'land' && /^\{T\}: Add one mana of any color that a land an opponent controls could produce\.?$/i.test(line)) {
      mana = { colors: [], amount: 1, oppColors: true };
      continue;
    }
    if (type === 'land' && /^\{T\}, Pay 1 life: Add one mana of any color\. Activate only if you control an artifact\.?$/i.test(line)) {
      mana = { colors: [], any: true, amount: 1, pain: true, colorIfArtifact: true };
      continue;
    }
    if (type === 'land' && /^\{T\}: Add one mana of any color in your commander's color identity\. When that mana is spent to cast a creature spell that shares a creature type with your commander, scry 1\.?$/i.test(line)) {
      mana = { colors: [], any: true, amount: 1, ancestry: true };
      continue;
    }
    if (type === 'land' && (m = /^As ~ enters, you may reveal an? ([A-Z][a-z]+) or ([A-Z][a-z]+) card from your hand\. If you don't, ~ enters tapped\.?$/.exec(line))) {
      def.entersTappedUnless = { revealTypes: [m[1] as string, m[2] as string] };
      continue;
    }
    if (/^\{R\}\{W\}, \{T\}: Target creature gets \+2\/\+0 and gains vigilance and haste until end of turn\.?$/.test(line)) {
      activated.push({ tap: true, mana: { generic: 0, R: 1, W: 1 }, target: 'creature', effects: [{ k: 'pump', power: 2, toughness: 0, keywords: ['vigilance', 'haste'] }] });
      continue;
    }

    // Wretched Ranks statics
    if ((m = /^flashback ((?:\{[^}]+\})+)$/i.exec(line))) {
      const c = parseManaCost(m[1] as string);
      if (!c.approx && !c.hasX) {
        def.flashback = c.cost;
        continue;
      }
    }
    if ((m = /^kicker ((?:\{[^}]+\})+)$/i.exec(line))) {
      const c = parseManaCost(m[1] as string);
      if (!c.approx && !c.hasX) {
        def.kicker = c.cost;
        continue;
      }
    }
    if (/^gift a card$/i.test(line)) {
      def.gift = true;
      continue;
    }
    if (/^you may cast ~ from your graveyard as long as you control a Zombie\.?$/i.test(line)) {
      def.castFromGy = { controls: { subtype: 'Zombie' } };
      continue;
    }
    if (/^ward—pay 2 life\.?$/i.test(line)) {
      def.wardLife = 2;
      continue;
    }
    if (/^skeletons you control and other zombies you control get \+1\/\+1 and have deathtouch\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 1, toughness: 1, filter: { subtype: 'Skeleton' }, keywords: ['deathtouch'] });
      (def.anthems ??= []).push({ power: 1, toughness: 1, other: true, filter: { subtype: 'Zombie' }, keywords: ['deathtouch'] });
      continue;
    }
    if (/^~ enters with a \+1\/\+1 counter on it for each Zombie card in your graveyard\.?$/i.test(line)) {
      def.entersCounters = { of: 'graveyard', filter: { subtype: 'Zombie' } };
      continue;
    }
    if (/^if a nontoken creature an opponent controls would die, instead exile that card and create a 2\/2 black Zombie creature token\.?$/i.test(line)) {
      def.exileOppDying = true;
      continue;
    }
    if (/^when ~ enters, sacrifice any number of other permanents, then draw that many cards\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'bontu' }] });
      continue;
    }
    if (/^when ~ dies, you may exile it\. when you do, return target creature card from your graveyard to your hand\.?$/i.test(line)) {
      triggers.push({ on: 'dies', target: 'graveyardCreatureOther', effects: [{ k: 'exileSelfFromGy' }, { k: 'regrow' }] });
      continue;
    }
    if (/^~'s power and toughness are each equal to the number of Zombies on the battlefield plus the number of Zombie cards in all graveyards\.?$/i.test(line)) {
      def.dynamicPT = { of: 'permanents', filter: { subtype: 'Zombie' }, scope: 'all', plus: { of: 'graveyard', filter: { subtype: 'Zombie' }, scope: 'all' } };
      continue;
    }
    if ((m = /^~ gets \+1\/\+1 for each (.+?)\.?$/i.exec(line)) && countPhrase(m[1] as string)) {
      def.dynamicPT = countPhrase(m[1] as string) as Count;
      continue;
    }
    if (/^~ enters tapped unless you control three or more other Swamps\.?$/i.test(line)) {
      def.entersTappedUnless = { otherSubtype: { name: 'Swamp', n: 3 } };
      continue;
    }
    if (/^when ~ enters untapped, you may put target creature card from your graveyard on top of your library\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { untapped: true }, target: 'graveyardCreature', effects: [{ k: 'topdeck' }] });
      continue;
    }
    if (/^\{4\}\{B\}\{B\}: return ~ from your graveyard to the battlefield with a \+1\/\+1 counter on it\. this ability costs \{4\} less to activate if an opponent controls four or more nonbasic lands\.?$/i.test(line)) {
      activated.push({
        tap: false,
        mana: { generic: 4, B: 2 },
        fromGraveyard: true,
        reduceFlat: { count: { of: 'permanents', filter: { nonbasic: true }, scope: 'opp' }, atLeast: 4, n: 4 },
        effects: [{ k: 'returnSelf', counters: 1 }],
      });
      continue;
    }

    // Reign of Dragons
    const R1: Cost = { generic: 0, R: 1 };
    const bullets = (n: number): string[] => {
      const out: string[] = [];
      while (out.length < n && li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) out.push((allLines[++li] as string).replace(/^•\s*/, ''));
      return out;
    };
    if (/^when ~ dies, choose one —$/i.test(line) && def.name === 'Ao, the Dawn Sky') {
      const b = bullets(2);
      if (/^Look at the top seven cards of your library\. Put any number of nonland permanent cards with total mana value 4 or less from among them onto the battlefield\. Put the rest on the bottom of your library in a random order\.$/.test(b[0] ?? '') && /^Put two \+1\/\+1 counters on each permanent you control that's a creature or Vehicle\.$/.test(b[1] ?? '')) {
        triggers.push({ on: 'dies', effects: [{ k: 'pickOne', options: [[{ k: 'digField', n: 7, mv: 4 }], [{ k: 'countersEach', n: 2, filter: { or: [{ type: 'creature' }, { subtype: 'Vehicle' }] } }]] }] });
      } else issues.push(line);
      continue;
    }
    if (/^when ~ dies, choose one —$/i.test(line) && def.name === 'Atsushi, the Blazing Sky') {
      const b = bullets(2);
      if (/^Exile the top two cards of your library\. Until the end of your next turn, you may play those cards\.$/.test(b[0] ?? '') && /^Create three Treasure tokens\.$/.test(b[1] ?? '')) {
        triggers.push({ on: 'dies', effects: [{ k: 'pickOne', options: [[{ k: 'impulse', n: 2, until: 'next' }], [{ k: 'treasure', n: 3 }]] }] });
      } else issues.push(line);
      continue;
    }
    if (/^whenever one or more Dragons you control deal combat damage to an opponent, choose one that hasn't been chosen this turn —$/i.test(line)) {
      const b = bullets(3);
      if (b.length === 3) {
        triggers.push({
          on: 'combatDamage',
          once: true,
          filter: { subtype: 'Dragon' },
          effects: [{ k: 'pickOne', unused: true, eachTurn: true, targets: [{ target: 'permanent', targetFilter: { artifact: true }, ofDamaged: true }, null, null], options: [[{ k: 'destroy' }], [{ k: 'burnOthers', n: 4 }], [{ k: 'impulse', n: 1, until: 'turn' }]] }],
        });
      } else issues.push(line);
      continue;
    }
    if (/^at the beginning of your upkeep, exile the top card of your library\. you may play that card this turn\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', effects: [{ k: 'impulse', n: 1, until: 'turn' }] });
      continue;
    }
    if (/^as ~ enters, you may have it become a copy of any creature on the battlefield until end of turn, except it has haste\.?$/i.test(line)) {
      def.enterAsCopy = true;
      def.copyOf = { temp: true, mods: { addKeywords: ['haste'] } };
      continue;
    }
    if ((m = /^when ~ enters, exile the top X cards of your library, where X is the number of creatures you control with power 4 or greater\. you may play those cards until your next end step\. at the beginning of your next end step, ~ deals 2 damage to each opponent for each of those cards that are still exiled\.?$/i.exec(line)) || /^whenever ~ attacks, exile the top X cards of your library, where X is the number of creatures you control with power 4 or greater\./i.test(line)) {
      const fx: Effect[] = [{ k: 'impulse', n: 0, until: 'turn', burn: 2, xFrom: { of: 'permanents', filter: { type: 'creature', minPower: 4 } } }];
      triggers.push({ on: /^when ~ enters/i.test(line) ? 'etb' : 'attacks', effects: fx });
      continue;
    }
    if (/^whenever ~ attacks, ~ deals 4 damage to any target and 3 damage to each of up to two other targets\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', target: 'any', effects: [{ k: 'damage', n: 4 }, { k: 'spread', n: 3, count: 2 }] });
      continue;
    }
    if (/^this saga deals 2 damage to each creature and each opponent\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'sweep', n: 2, opponents: true }] });
      continue;
    }
    if (/^discard any number of cards, then draw that many cards\.?$/i.test(line)) {
      (def.saga ??= []).push({ effects: [{ k: 'rummageAny' }] });
      continue;
    }
    if (def.saga && /^create a 4\/4 red Dragon creature token with flying\.?$/i.test(line)) {
      def.saga.push({ effects: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Dragon', colors: ['R'], keywords: ['flying'] }] });
      continue;
    }
    if (/^read ahead$/i.test(line)) continue;
    if (/^as long as two or more nonland permanents entered the battlefield under your control this turn, ~ is a dragon with base power and toughness 4\/4, flying, and "\{R\}: dragons you control get \+1\/\+0 until end of turn\."$/i.test(line)) {
      def.celebration = { power: 4, toughness: 4, subtype: 'Dragon', keywords: ['flying'] };
      activated.push({ tap: false, mana: R1, cond: { dragonNow: true }, effects: [{ k: 'pumpAll', power: 1, toughness: 0, filter: { subtype: 'Dragon' } }] });
      continue;
    }
    if (/^myriad$/i.test(line)) {
      triggers.push({ on: 'attacks', effects: [{ k: 'myriad' }] });
      continue;
    }
    if (/^whenever ~ attacks, you may pay \{5\}\{R\}\{R\}\. if you do, untap all attacking creatures and after this phase, there is an additional combat phase\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', pay: { generic: 5, R: 2 }, effects: [{ k: 'untapAttackers' }, { k: 'extraCombat' }] });
      continue;
    }
    if (/^discover 10\. if the discovered card's mana value is less than 10, create a number of tapped treasure tokens equal to the difference\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'discover', castMv: 10, maxMv: 10, treasureDiff: true }] };
      continue;
    }
    if (/^when ~ enters, exile cards from the top of your library until you exile a nonland card\. you may cast it without paying its mana cost if that spell's mana value is 8 or less\. if you don't, put that card into your hand\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'discover', castMv: 8 }] });
      continue;
    }
    if (/^when a Dragon you control enters, return ~ to its owner's hand\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { subtype: 'Dragon' }, effects: [{ k: 'bounceSelf' }] });
      continue;
    }
    if (/^you don't lose unspent red mana as steps and phases end\.?$/i.test(line)) {
      def.keepRedMana = true;
      continue;
    }
    if (/^you may look at the top card of your library any time\.?$/i.test(line)) {
      (def.notes ??= []).push(line);
      continue;
    }
    if (/^when ~ dies, you may pay any amount of \{R\}\. when you do, it deals that much damage to any target\.?$/i.test(line)) {
      triggers.push({ on: 'dies', target: 'any', optional: true, effects: [{ k: 'dieBurn' }] });
      continue;
    }
    if (/^whenever ~ attacks, if you attacked with creatures with total power 6 or greater this combat, you may put a Dragon creature card from your hand onto the battlefield tapped and attacking\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', cond: { combatPower: 6 }, effects: [{ k: 'putDragonAttacking' }] });
      continue;
    }
    if (/^dragon spells you cast cost \{1\} less to cast\.?$/i.test(line)) {
      def.reduce = { filter: { subtype: 'Dragon' }, n: 1 };
      continue;
    }
    if (/^whenever ~ attacks, if you control three or more Dragons, until end of turn, ~ becomes a Dragon with base power and toughness 5\/5 and gains flying\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', cond: { subtypeCount: { name: 'Dragon', n: 3 } }, effects: [{ k: 'selfDragon', power: 5, toughness: 5 }] });
      continue;
    }
    if (/^\{1\}, \{T\}: Add two mana in any combination of colors\. Spend this mana only to cast Dragon spells or activate abilities of Dragons\.?$/i.test(line)) {
      mana = { colors: [], any: true, amount: 1, only: { subtype: 'Dragon' }, filter: 'generic', anyForAbilities: true };
      continue;
    }
    if (/^\{R\}, \{T\}, Sacrifice ~: Look at the top seven cards of your library\. You may reveal a Dragon card from among them and put it into your hand\. Put the rest on the bottom of your library in a random order\.?$/i.test(line)) {
      activated.push({ tap: true, mana: R1, sacrifice: true, effects: [{ k: 'lookTake', n: 7, subtype: 'Dragon' }] });
      continue;
    }
    if (/^as ~ enters, choose Khans or Dragons\.?$/i.test(line)) {
      def.chooseMode = ['Khans', 'Dragons'];
      continue;
    }
    if (/^• Khans — At the beginning of your upkeep, exile the top card of your library\. Until end of turn, you may play that card\.$/.test(line)) {
      triggers.push({ on: 'upkeep', cond: { chosen: 'Khans' }, effects: [{ k: 'impulse', n: 1, until: 'turn' }] });
      continue;
    }
    if (/^• Dragons — Whenever a creature you control leaves the battlefield, ~ deals 1 damage to any target\.$/.test(line)) {
      triggers.push({ on: 'permLeaves', filter: { type: 'creature' }, cond: { chosen: 'Dragons' }, target: 'any', effects: [{ k: 'damage', n: 1 }] });
      continue;
    }
    if (/^when ~ enters, you may behold a Dragon\. if you do, create a Treasure token\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'beholdTreasure' }] });
      continue;
    }
    if (/^whenever a Dragon you control enters, put a \+1\/\+1 counter on ~\. until end of turn, ~ becomes a Dragon in addition to his other types and gains flying\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', filter: { subtype: 'Dragon' }, effects: [{ k: 'counters', n: 1 }, { k: 'selfDragon' }] });
      continue;
    }
    if (/^dethrone$/i.test(line)) {
      def.dethrone = true;
      continue;
    }
    if (/^whenever ~ attacks for the first time each turn, if it's attacking the player with the most life or tied for most life, untap all attacking creatures\. after this phase, there is an additional combat phase\.?$/i.test(line)) {
      triggers.push({ on: 'attacks', oncePerTurn: true, cond: { attackMostLife: true }, effects: [{ k: 'untapAttackers' }, { k: 'extraCombat' }] });
      continue;
    }
    if (/^whenever a Dragon you control enters, you may pay \{R\}\. if you do, return ~ from your graveyard to your hand\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', fromGraveyard: true, filter: { subtype: 'Dragon' }, pay: R1, effects: [{ k: 'toHandSelf' }] });
      continue;
    }
    if (/^whenever a Dragon you control becomes the target of a spell or ability an opponent controls, ~ deals 3 damage to that player\.?$/i.test(line)) {
      def.onDragonTargeted = 3;
      continue;
    }
    if (/^you may cast creature spells with power 4 or greater from the top of your library\. if you cast a creature spell this way, it gains haste until end of turn\.?$/i.test(line)) {
      def.topCast = { type: 'creature', minPower: 4 };
      continue;
    }
    if (/^as long as you control your commander, ~ gets \+2\/\+2 and has "whenever ~ attacks, it deals 7 damage to target creature defending player controls\."$/i.test(line)) {
      def.lieutenant = { power: 2, toughness: 2 };
      triggers.push({ on: 'attacks', cond: { commander: true }, target: 'opponentCreature', effects: [{ k: 'damage', n: 7 }] });
      continue;
    }
    if (/^\{T\}: Add one mana of any color\. Spend this mana only to cast a Dragon creature spell\.?$/i.test(line)) {
      havenDragons = true;
      continue;
    }
    if (/^\{2\}, \{T\}, Sacrifice ~: Return target Dragon creature card or Ugin planeswalker card from your graveyard to your hand\.?$/i.test(line)) {
      activated.push({ tap: true, mana: { generic: 2 }, sacrifice: true, target: 'graveyardDragon', effects: [{ k: 'regrow' }] });
      continue;
    }
    if (/^\{R\}, \{T\}: You may play the exiled card without paying its mana cost if an opponent was dealt 7 or more damage this turn\.?$/i.test(line)) {
      activated.push({ tap: true, mana: R1, cond: { oppDamaged: 7 }, effects: [{ k: 'playHidden' }] });
      continue;
    }
    if (/^as long as ~ is in your graveyard and you control a Mountain, creatures you control have haste\.?$/i.test(line)) {
      def.gyHaste = true;
      continue;
    }
    if (/^\{T\}: Add \{R\}\. If that mana is spent on a Dragon creature spell, it gains haste until end of turn\.?$/i.test(line)) {
      mana = { colors: ['R'], amount: 1, hasteDragon: true };
      continue;
    }
    if (/^add \{R\} for each tapped land your opponents control\.?$/i.test(line)) {
      def.spell = { effects: [{ k: 'ritual', n: 0, perTappedOppLand: true }] };
      continue;
    }
    if (/^at the beginning of your upkeep, look at the top card of your library\. if it's a creature card of the chosen type, you may reveal it and put it into your hand\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', effects: [{ k: 'topToHand', filter: { type: 'creature', chosen: 'type' } }] });
      continue;
    }
    if (/^whenever you cast a noncreature or Dragon spell, ~ deals 1 damage to each opponent\.?$/i.test(line)) {
      const eff: Effect[] = [{ k: 'lose', n: 1, who: 'eachOpp' }];
      triggers.push({ on: 'cast', filter: { or: [{ notType: 'creature' }, { subtype: 'Dragon' }] }, effects: eff });
      continue;
    }
    if (/^whenever a creature you control with flying enters, it gains haste until end of turn\.?$/i.test(line)) {
      triggers.push({ on: 'creatureEtb', includeSelf: true, filter: { type: 'creature', keyword: 'flying' }, effects: [{ k: 'subjectBoost', haste: true }] });
      continue;
    }
    if (/^each dragon you control enters with an additional \+1\/\+1 counter on it\.?$/i.test(line)) {
      def.enterBonus = { filter: { subtype: 'Dragon' }, n: 1 };
      continue;
    }
    // Calling All Angels
    if (/^each other Angel you control enters with an additional \+1\/\+1 counter on it for each Angel you already control\.?$/i.test(line)) {
      def.enterBonus = { filter: { subtype: 'Angel' }, n: 1, perMatching: true };
      continue;
    }
    if (/^each other creature you control of the chosen type enters with an additional \+1\/\+1 counter on it\.?$/i.test(line)) {
      def.enterBonus = { filter: { type: 'creature', chosen: 'type' }, n: 1 };
      continue;
    }
    if (/^you have hexproof\.?$/i.test(line)) {
      def.playerHexproof = true;
      continue;
    }
    if (/^you can't lose the game and your opponents can't win the game\.?$/i.test(line)) {
      def.cantLose = true;
      continue;
    }
    if (/^prevent all combat damage that would be dealt to ~\.?$/i.test(line)) {
      def.preventCombat = true;
      continue;
    }
    if (/^you can't cast ~ during your first, second, or third turns of the game\.?$/i.test(line)) {
      def.noCastBefore = 4;
      continue;
    }
    if (/^clues you control have exalted\.?$/i.test(line)) {
      def.cluesExalted = true;
      continue;
    }
    if (/^if you would gain life, you gain that much life plus 1 instead\.?$/i.test(line)) {
      def.lifeBonus = 1;
      continue;
    }
    if ((m = /^~ gets \+2\/\+2 as long as you have (\d+) or more life\.?$/i.exec(line))) {
      (def.anthems ??= []).push({ power: 2, toughness: 2, self: true, cond: { life: Number(m[1]) } });
      continue;
    }
    if ((m = /^as long as you have at least (\d+) life more than your starting life total, creatures you control get \+(\d+)\/\+(\d+)\.?$/i.exec(line))) {
      (def.anthems ??= []).push({ power: Number(m[2]), toughness: Number(m[3]), cond: { lifeOver: Number(m[1]) } });
      continue;
    }
    if (/^other creatures you control with flying have indestructible\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, other: true, filter: { type: 'creature', keyword: 'flying' }, keywords: ['indestructible'] });
      continue;
    }
    if (/^you may pay \{W\} and tap four untapped creatures you control with flying rather than pay ~'s mana cost\.?$/i.test(line)) {
      def.altCost = { mana: { generic: 0, W: 1 }, tap: { n: 4, filter: { type: 'creature', keyword: 'flying' } } };
      continue;
    }
    if (/^angel spells and human spells you cast cost \{1\} less to cast for each \+1\/\+1 counter on ~\.?$/i.test(line)) {
      def.reduce = { filter: { subtypeAny: ['Angel', 'Human'] }, n: 1, perCounter: true };
      continue;
    }
    if (/^as long as ~ is untapped, creatures can't attack you or planeswalkers you control unless their controller pays \{1\} for each of those creatures\.?$/i.test(line)) {
      def.attackTax = 1;
      def.taxUntapped = true;
      continue;
    }
    if (/^as long as ~ is attacking, creatures can't block unless their controller pays \{1\} for each of those creatures\.?$/i.test(line)) {
      def.blockTax = 1;
      continue;
    }
    if (/^creatures you control of the chosen colou?r get \+1\/\+0\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 1, toughness: 0, filter: { chosen: 'color' } });
      continue;
    }
    if (/^~ enters with a page counter on it\.?$/i.test(line)) {
      def.entersCharge = 1;
      continue;
    }
    if (subtypes.includes('Aura') && /^when enchanted creature dies, return ~ to its owner's hand\.?$/i.test(line)) {
      def.returnOnDeath = true;
      continue;
    }
    if (/^when ~ enters, for each opponent, exile up to one target nonland permanent that player controls until ~ leaves the battlefield\.?$/i.test(line)) {
      def.holdsExile = true;
      triggers.push({ on: 'etb', effects: [{ k: 'holdExile' }] });
      continue;
    }
    if (/^at the beginning of your upkeep, create a 1\/1 white Spirit creature token with flying\. if you're the monarch, create a 4\/4 white Angel creature token with flying instead\.?$/i.test(line)) {
      triggers.push({ on: 'upkeep', effects: [{ k: 'token', n: 1, ifMonarch: false, power: 1, toughness: 1, name: 'Spirit', colors: ['W'], keywords: ['flying'] }, { k: 'token', n: 1, ifMonarch: true, power: 4, toughness: 4, name: 'Angel', colors: ['W'], keywords: ['flying'] }] });
      continue;
    }
    if (/^whenever a land you control enters, you may return target nonland permanent card from your graveyard to your hand\. if that land is a Plains, you may return that nonland permanent card to the battlefield instead\.?$/i.test(line)) {
      triggers.push({ on: 'landfall', target: 'graveyardPermanent', effects: [{ k: 'regrowPerm', plainsToField: true }] });
      continue;
    }
    if ((m = /^whenever (?:a commander you control|your commander) enters or attacks, (.+)$/i.exec(line))) {
      const parsed = parseEffects(m[1] as string);
      if (parsed && !parsed.target) {
        triggers.push({ on: 'permanentEtb', filter: { commander: true }, effects: parsed.effects });
        triggers.push({ on: 'creatureAttacks', filter: { commander: true }, effects: parsed.effects });
        continue;
      }
    }

    // Tramplesaurus Rex
    if ((m = /^hideaway (\d+)$/i.exec(line))) {
      triggers.push({ on: 'etb', effects: [{ k: 'hideaway', n: Number(m[1]) }] });
      continue;
    }
    if (/^~ costs \{X\} less to cast, where X is the total power of creatures you control\.?$/i.test(line)) {
      def.selfReduce = { count: { of: 'totalPower' }, per: 1 };
      continue;
    }
    if (/^creature spells you cast with power 4 or greater cost \{2\} less to cast\.?$/i.test(line)) {
      def.reduce = { filter: { type: 'creature', minPower: 4 }, n: 2 };
      continue;
    }
    if (/^at the beginning of your first main phase, add \{G\}\{G\}\.?$/i.test(line)) {
      // The mana goes to the pool (it empties as the main phase ends).
      triggers.push({ on: 'firstMain', effects: [{ k: 'addPool', mana: { G: 2 } }] });
      continue;
    }
    if (/^you may play an additional land on each of your turns\.?$/i.test(line)) {
      def.extraLand = 1;
      continue;
    }
    if (/^(?:~|Rhonas) can't attack or block unless you control another creature with power 4 or greater\.?$/i.test(line)) {
      def.needsBigAlly = true;
      continue;
    }
    if (/^~ can't be blocked by creatures with power 2 or less\.?$/i.test(line)) {
      def.minBlockerPower = 3;
      continue;
    }
    if (/^each creature you control with power 4 or greater can't be blocked by more than one creature\.?$/i.test(line)) {
      def.singleBlockBig = true;
      continue;
    }
    if (/^you may cast green creature spells as though they had flash\.?$/i.test(line)) {
      def.flashFor = { type: 'creature', color: 'G' };
      continue;
    }
    if (/^~ has hexproof as long as it's untapped\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, self: true, keywords: ['hexproof'], cond: { untapped: true } });
      continue;
    }
    if ((m = /^(other )?creatures you control have ([a-z ]+?)\.?$/i.exec(line)) && KEYWORDS[(m[2] as string).toLowerCase()]) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, ...(m[1] ? { other: true } : {}), keywords: [KEYWORDS[(m[2] as string).toLowerCase()] as Keyword] });
      continue;
    }
    if (/^each creature you control with a counter on it has "\{T\}: Add \{G\}\."$/i.test(line)) {
      def.counterMana = true;
      continue;
    }
    if (/^when ~ enters, destroy all creatures with flying\. put a \+1\/\+1 counter on ~ for each creature destroyed this way\.?$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'destroyAll', filter: { type: 'creature', keyword: 'flying' }, countersSelf: true }] });
      continue;
    }
    if (/^at the beginning of your end step, draw two cards if you control the creature with the greatest power or tied for the greatest power\.?$/i.test(line)) {
      triggers.push({ on: 'endStep', cond: { greatestPower: true }, effects: [{ k: 'draw', n: 2 }] });
      continue;
    }
    if (/^whenever ~ deals combat damage to a player, choose one —$/i.test(line)) {
      // The mode's own target is chosen after the mode.
      const parsed: NonNullable<ReturnType<typeof parseEffects>>[] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) {
        const bullet = (allLines[++li] as string).replace(/^•\s*/, '');
        const p = parseEffects(bullet);
        if (p) parsed.push(p);
        else issues.push(`• ${bullet}`);
      }
      if (parsed.length >= 2)
        triggers.push({ on: 'combatDamage', effects: [{ k: 'pickOne', targets: parsed.map((p) => (p.target ? { target: p.target, ...(p.targetFilter ? { targetFilter: p.targetFilter } : {}) } : null)), options: parsed.map((p) => p.effects) }] });
      continue;
    }
    if (/^whenever ~ attacks or blocks, choose one —$/i.test(line)) {
      const options: Effect[][] = [];
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) {
        const parsed = parseEffects((allLines[++li] as string).replace(/^•\s*/, ''));
        if (parsed && !parsed.target) options.push(parsed.effects);
        else issues.push(`• ${allLines[li]}`);
      }
      if (options.length >= 2) {
        triggers.push({ on: 'attacks', effects: [{ k: 'pickOne', options }] });
        triggers.push({ on: 'blocks', effects: [{ k: 'pickOne', options }] });
      }
      continue;
    }

    // Simple statics
    if (/^~ attacks each combat if able\.?$/i.test(line)) {
      keywords.add('mustAttack');
      continue;
    }
    if (/^improvise$/i.test(line)) {
      def.improvise = true;
      continue;
    }
    if ((m = /^ward \{(\d+)\}$/i.exec(line))) {
      def.ward = Number(m[1]);
      continue;
    }
    if (/^you have no maximum hand size\.?$/i.test(line)) {
      def.noMaxHand = true;
      continue;
    }
    if (/^you may cast artifact spells as though they had flash\.?$/i.test(line)) {
      def.flashFor = { artifact: true };
      continue;
    }
    if ((m = /^creatures can't attack you unless their controller pays \{(\d+)\} for each creature they control that's attacking you\.?$/i.exec(line))) {
      def.attackTax = Number(m[1]);
      continue;
    }
    if (/^whenever you tap a permanent for \{C\}, add an additional \{C\}\.?$/i.test(line)) {
      def.colorlessBonus = 1;
      continue;
    }
    if ((m = /^when there are (four) or more page counters on ~, exile it\. if you do, you gain (\d+) life\.?$/i.exec(line))) {
      def.counterExile = { at: num(m[1] as string) as number, gain: Number(m[2]) };
      continue;
    }
    if (/^as long as you control four or more artifacts, ~ has hexproof\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, self: true, keywords: ['hexproof'], cond: { artifacts: 4 } });
      continue;
    }
    // Duplicant
    if (/^when ~ enters, you may exile target nontoken creature\.?$/i.test(line)) {
      triggers.push({ on: 'etb', target: 'nontokenCreature', mayTarget: true, effects: [{ k: 'duplicate' }] });
      continue;
    }
    if (/^as long as a card exiled with ~ is a creature card, ~ has the power, toughness, and creature types of the last creature card exiled with it\. it's still a shapeshifter\.?$/i.test(line)) {
      (def.notes ??= []).push(line);
      continue;
    }
    // Misleading Signpost
    if (/^when ~ enters during the declare attackers step, you may reselect which player or permanent target attacking creature is attacking\.?$/i.test(line)) {
      triggers.push({ on: 'etb', cond: { attackersStep: true }, target: 'attackingCreature', effects: [{ k: 'redirect' }] });
      continue;
    }
    // Graaz, Unstoppable Juggernaut
    if (/^juggernauts you control attack each combat if able\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, filter: { subtype: 'Juggernaut' }, keywords: ['mustAttack'] });
      continue;
    }
    if (/^juggernauts you control can't be blocked by walls\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, filter: { subtype: 'Juggernaut' }, keywords: ['noWalls'] });
      continue;
    }
    if (/^other creatures you control have base power and toughness 5\/3 and are juggernauts in addition to their other creature types\.?$/i.test(line)) {
      (def.anthems ??= []).push({ power: 0, toughness: 0, other: true, setPT: [5, 3], addSubtype: 'Juggernaut', keywords: ['mustAttack', 'noWalls'] });
      continue;
    }
    // Fall from Favor
    if (subtypes.includes('Aura') && /^enchanted creature doesn't untap during its controller's untap step unless that player is the monarch\.?$/i.test(line)) {
      def.grants = { ...(def.grants ?? {}), frozenUnlessMonarch: true };
      continue;
    }

    // Aura: what it can enchant, and what it gives
    if (subtypes.includes('Aura') && (m = /^enchant .+$/i.exec(line))) {
      const spec = ATTACH_SPEC[line.toLowerCase().replace(/\.$/, '')];
      if (spec) def.attach = spec;
      else issues.push(line);
      continue;
    }
    if ((m = /^(?:enchanted|equipped) creature (.+)$/i.exec(line)) && (subtypes.includes('Aura') || subtypes.includes('Equipment'))) {
      const g = parseGrants(m[1] as string);
      if (g) {
        const prev = def.grants;
        def.grants = prev
          ? { ...prev, ...g, power: (prev.power ?? 0) + (g.power ?? 0), toughness: (prev.toughness ?? 0) + (g.toughness ?? 0), keywords: [...(prev.keywords ?? []), ...(g.keywords ?? [])] }
          : g;
        continue;
      }
      issues.push(line);
      continue;
    }
    // Equipment: Equip {cost}
    if (subtypes.includes('Equipment') && (m = /^equip ((?:\{[^}]+\})+)$/i.exec(line))) {
      const c = parseManaCost(m[1] as string);
      if (!c.approx && !c.hasX) {
        activated.push({ tap: false, sorcery: true, mana: c.cost, target: 'ownCreature', effects: [{ k: 'attach' }] });
        continue;
      }
      issues.push(line);
      continue;
    }
    if (def.vehicle && (m = /^crew (\d+)$/i.exec(line))) {
      activated.push({ tap: false, crew: Number(m[1]), effects: [{ k: 'crew' }] });
      continue;
    }
    if (subtypes.includes('Equipment') && /^living weapon$/i.test(line)) {
      triggers.push({ on: 'etb', effects: [{ k: 'livingWeapon' }] });
      continue;
    }
    if ((m = /^as an additional cost to cast ~, discard (a|one|two) cards?\.?$/i.exec(line))) {
      def.extraDiscard = num(m[1] as string) as number;
      continue;
    }
    // X permanents that enter with X +1/+1 counters
    if (def.xCost && /^~ enters with X \+1\/\+1 counters on it\.?$/i.test(line)) {
      def.xCounters = true;
      continue;
    }
    // Planeswalker loyalty abilities: "+1: ...", "-3: ...", "0: ..."
    if (type === 'planeswalker' && (m = /^\[?([+-]?\d+)\]?: (.+)$/.exec(line))) {
      const parsed = parseEffects(m[2] as string);
      if (parsed) {
        activated.push({
          tap: false,
          loyalty: Number(m[1]),
          ...(parsed.target ? { target: parsed.target } : {}),
          ...(parsed.targetFilter ? { targetFilter: parsed.targetFilter } : {}),
          ...(parsed.extraTargets ? { extraTargets: parsed.extraTargets } : {}),
          effects: parsed.effects,
        });
        continue;
      }
      issues.push(line);
      continue;
    }
    // "Choose one —" with bullet modes (instants and sorceries)
    if ((type === 'instant' || type === 'sorcery') && (m = /^choose (one|two|one or more) —$|^choose (three)\. you may choose the same mode more than once\.?$/i.exec(line))) {
      const three = !!m[2];
      const two = m[1]?.toLowerCase() === 'two';
      const any = m[1]?.toLowerCase() === 'one or more';
      const modes: Ability[] = [];
      let ok = true;
      while (li + 1 < allLines.length && (allLines[li + 1] as string).startsWith('•')) {
        const bullet = (allLines[++li] as string).replace(/^•\s*/, '');
        const parsed = parseEffects(bullet);
        if (parsed) modes.push({ ...(parsed.target ? { target: parsed.target } : {}), ...(parsed.targetFilter ? { targetFilter: parsed.targetFilter } : {}), ...(parsed.extraTargets ? { extraTargets: parsed.extraTargets } : {}), effects: parsed.effects });
        else {
          ok = false;
          issues.push(`• ${bullet}`);
        }
      }
      // "One or more": each mode keeps its own target (the others are chosen right after casting).
      const targeted = modes.some((x) => x.target);
      // Choose two with targets: every pair that has at most one target becomes a single mode (Cryptic Command).
      const pairs: Ability[] = [];
      if (ok && two && targeted) {
        for (let i = 0; i < modes.length; i++) {
          for (let j = i + 1; j < modes.length; j++) {
            const a1 = modes[i] as Ability;
            const a2 = modes[j] as Ability;
            if (a1.target && a2.target) continue;
            const tgt = a1.target ? a1 : a2;
            pairs.push({ ...(tgt.target ? { target: tgt.target } : {}), ...(tgt.targetFilter ? { targetFilter: tgt.targetFilter } : {}), effects: [...a1.effects, ...a2.effects] });
          }
        }
      }
      if (pairs.length >= 2 && modes.length === 4) def.spell = { effects: [], modes: pairs };
      // Otherwise each targeted mode has its own target, the second one chosen after casting (Prismari Command).
      else if (ok && two && targeted && modes.length >= 2) def.spell = { effects: [], modes, pick: 2 };
      else if (ok && modes.length >= 2) def.spell = { effects: [], modes, ...(two ? { pick: 2 as const } : three ? { pick: 3 as const } : any ? { pick: 'any' as const } : {}), ...(any && escalate ? { escalate } : {}) };
      else if (ok) issues.push(line);
      continue;
    }

    // Choose a creature type or colour as it enters
    if (/^as ~ enters, choose a creature type\.?$/i.test(line)) {
      def.chooseType = 'type';
      continue;
    }
    if (/^as ~ enters, choose a colou?r\.?$/i.test(line)) {
      def.chooseType = 'color';
      continue;
    }
    if (/^~ is the chosen type in addition to its other types\.?$/i.test(line)) {
      (def.notes ??= []).push(line);
      continue;
    }

    // Characteristic-defining power and toughness
    if ((m = /^~'s power and toughness are each equal to the number of (.+?)\.?$/i.exec(line))) {
      const c = countPhrase(m[1] as string);
      if (c) {
        def.dynamicPT = c;
        continue;
      }
    }

    // Cost reduction
    if ((m = /^affinity for (artifacts|Islands|Swamps|Mountains|Forests|Plains)$/i.exec(line))) {
      const c = m[1]!.toLowerCase() === 'artifacts' ? countPhrase('artifacts you control') : countPhrase(`${m[1]} you control`);
      if (c) {
        def.selfReduce = { count: c, per: 1 };
        continue;
      }
    }
    if ((m = /^~ costs \{(\d+)\} less to cast for each creature on the battlefield\.?$/i.exec(line))) {
      def.selfReduce = { count: { of: 'permanents', filter: { type: 'creature' }, scope: 'all' }, per: Number(m[1]) };
      continue;
    }
    if ((m = /^(artifact|creature|[A-Z][a-z]+|(?:white|blue|black|red|green) creature|creature) spells you cast cost \{(\d+)\} less to cast\.?$/i.exec(line))) {
      const w = (m[1] as string).toLowerCase();
      const colors: Record<string, Color> = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
      const first = w.split(' ')[0] as string;
      const filter: CardFilter | null =
        w === 'artifact' ? { artifact: true } : w === 'creature' ? { type: 'creature' } : colors[first] ? { type: 'creature', color: colors[first] } : SUBTYPE_WORD.test(m[1] as string) ? { subtype: m[1] as string } : null;
      if (filter) {
        def.reduce = { filter, n: Number(m[2]) };
        continue;
      }
    }
    if ((m = /^creature spells you cast of the chosen type cost \{(\d+)\} less to cast\.?$/i.exec(line))) {
      def.reduce = { filter: { type: 'creature', chosen: 'type' }, n: Number(m[1]) };
      continue;
    }

    if (/^~ can't block\.?$/i.test(line)) {
      def.cantBlock = true;
      continue;
    }
    if (/^~ can't be countered\.?$/i.test(line)) {
      def.uncounterable = true;
      continue;
    }

    // Static anthems and lords
    const addAnthem = (a: NonNullable<CardDef['anthem']>) => {
      if (!def.anthem) def.anthem = a;
      else (def.anthems ??= []).push(a);
    };
    if ((m = /^(other )?creatures you control of the chosen type get ([+-]\d+)\/([+-]\d+)\.?$/i.exec(line))) {
      addAnthem({ power: Number(m[2]), toughness: Number(m[3]), filter: { chosen: 'type' }, ...(m[1] ? { other: true } : {}) });
      continue;
    }
    if ((m = /^(other )?(nontoken )?creatures you control get ([+-]\d+)\/([+-]\d+)(?: and have ([a-z, ]+?))?\.?$/i.exec(line))) {
      const kws = m[5] ? m[5].split(/,\s*|\s+and\s+/).map((x) => KEYWORDS[x.trim().toLowerCase()]) : [];
      if (!kws.some((k) => !k)) {
        addAnthem({
          power: Number(m[3]),
          toughness: Number(m[4]),
          ...(m[1] ? { other: true } : {}),
          ...(m[2] ? { filter: { nontoken: true } } : {}),
          ...(kws.length ? { keywords: kws as Keyword[] } : {}),
        });
        continue;
      }
    }
    if ((m = /^(other )?((?:nontoken )?[A-Za-z]+?)(?: creatures| creature)? you control (?:get ([+-]\d+)\/([+-]\d+)|have ([a-z, ]+?))(?: and have ([a-z, ]+?))?\.?$/i.exec(line)) && !/^creatures$/i.test(m[2] as string)) {
      const f = lordFilter(singular(m[2] as string).replace(/^Nontoken\b/i, 'nontoken'));
      const kwText = (m[5] ?? m[6]) as string | undefined;
      const kws = kwText ? kwText.split(/,\s*|\s+and\s+/).map((x) => KEYWORDS[x.trim().toLowerCase()]) : [];
      if (f && !kws.some((k) => !k)) {
        addAnthem({
          power: m[3] ? Number(m[3]) : 0,
          toughness: m[4] ? Number(m[4]) : 0,
          filter: f,
          ...(m[1] ? { other: true } : {}),
          ...(kws.length ? { keywords: kws as Keyword[] } : {}),
        });
        continue;
      }
    }
    if ((m = /^([Oo]ther )?([A-Z][a-z]+) creatures get ([+-]\d+)\/([+-]\d+)\.?$/.exec(line))) {
      const f = lordFilter(m[2] as string);
      if (f) {
        addAnthem({ power: Number(m[3]), toughness: Number(m[4]), filter: f, all: true, ...(m[1] ? { other: true } : {}) });
        continue;
      }
    }
    if ((m = /^(white|blue|black|red|green) creatures get ([+-]\d+)\/([+-]\d+)\.?$/i.exec(line))) {
      const f = lordFilter(m[1] as string);
      if (f) {
        addAnthem({ power: Number(m[2]), toughness: Number(m[3]), filter: f, all: true });
        continue;
      }
    }
    if ((m = /^as long as you control your commander, ~ gets ([+-]\d+)\/([+-]\d+) and creatures you control have ([a-z]+)\.?$/i.exec(line)) && KEYWORDS[(m[3] as string).toLowerCase()]) {
      addAnthem({ power: Number(m[1]), toughness: Number(m[2]), self: true, cond: { commander: true } });
      addAnthem({ power: 0, toughness: 0, keywords: [KEYWORDS[(m[3] as string).toLowerCase()] as Keyword], cond: { commander: true } });
      continue;
    }
    if ((m = /^as long as you control your commander, ~ gets ([+-]\d+)\/([+-]\d+)\.?$/i.exec(line))) {
      addAnthem({ power: Number(m[1]), toughness: Number(m[2]), self: true, cond: { commander: true } });
      continue;
    }
    if ((m = /^as long as you control your commander, creatures you control have ([a-z]+)\.?$/i.exec(line)) && KEYWORDS[(m[1] as string).toLowerCase()]) {
      addAnthem({ power: 0, toughness: 0, keywords: [KEYWORDS[(m[1] as string).toLowerCase()] as Keyword], cond: { commander: true } });
      continue;
    }

    // Triggered ability with a richer head
    const head = parseTriggerHead(line);
    if (head) {
      const sp = splitPay(head.rest);
      const parsed = parseEffects(sp.body);
      if (parsed) {
        triggers.push({
          ...head.trig,
          ...(sp.kicked ? { cond: { ...head.trig.cond, kicked: true } } : {}),
          ...(sp.pay ? { pay: sp.pay } : {}),
          ...(parsed.target ? { target: parsed.target } : {}),
          ...(parsed.targetFilter ? { targetFilter: { ...head.trig.targetFilter, ...parsed.targetFilter } } : {}),
          ...(parsed.extraTargets ? { extraTargets: parsed.extraTargets } : {}),
          ...(parsed.optional ? { optional: true } : {}),
          ...(/This ability triggers only once each turn/i.test(sp.body) ? { oncePerTurn: true } : {}),
          effects: parsed.effects,
        });
      } else issues.push(line);
      continue;
    }

    // Triggered ability
    const trig = TRIGGERS.find(([re]) => re.test(line));
    if (trig) {
      const body = line.replace(trig[0], '');
      const sp = splitPay(body);
      const parsed = parseEffects(sp.body);
      if (parsed) {
        triggers.push({ on: trig[1], ...(sp.kicked ? { cond: { kicked: true } } : {}), ...(sp.pay ? { pay: sp.pay } : {}), ...(parsed.target ? { target: parsed.target } : {}), ...(parsed.targetFilter ? { targetFilter: parsed.targetFilter } : {}), ...(parsed.extraTargets ? { extraTargets: parsed.extraTargets } : {}), ...(parsed.optional ? { optional: true } : {}), effects: parsed.effects });
        continue;
      }
      issues.push(line);
      continue;
    }

    // Activated ability: "<costs>: <effect>"
    if ((m = /^([^:]+): (.+)$/.exec(line))) {
      const costs = costTokens(m[1] as string);
      let eff = m[2] as string;
      const once = /\s*Activate only once each turn\.?$/i.test(eff);
      eff = eff.replace(/\s*Activate only once each turn\.?$/i, '');
      const cond: NonNullable<CardDef['activated']>[number]['cond'] = {};
      let sorcery = false;
      let minLands: number | undefined;
      let only: CardFilter | undefined;
      let sm: RegExpExecArray | null;
      if ((sm = /\s*Activate only if you control three or more lands with the same name\.?$/i.exec(eff))) {
        cond.sameNameLands = 3;
        eff = eff.slice(0, sm.index);
      } else if ((sm = /\s*Activate only if you control a creature with power 4 or greater\.?$/i.exec(eff))) {
        cond.creaturePower = 4;
        eff = eff.slice(0, sm.index);
      } else if ((sm = /\s*Activate only if you have at least 7 life more than your starting life total and only as a sorcery\.?$/i.exec(eff))) {
        cond.lifeOver = 7;
        sorcery = true;
        eff = eff.slice(0, sm.index);
      } else if ((sm = /\s+if creatures you control have total power (\d+) or greater\.?$/i.exec(eff))) {
        cond.totalPower = Number(sm[1]);
        eff = eff.slice(0, sm.index);
      } else if ((sm = /\s*Activate only if you control five or more lands\.?$/i.exec(eff))) {
        minLands = 5;
        eff = eff.slice(0, sm.index);
      } else if ((sm = /\s*Spend this mana only to cast an? ([A-Z][a-z]+) spell\.?$/.exec(eff))) {
        only = { subtype: sm[1] as string };
        eff = eff.slice(0, sm.index);
      }
      const reduceMatch = /\s*This ability costs \{1\} less to activate for each other artifact you control\.?$/i.test(eff);
      eff = eff.replace(/\s*This ability costs \{1\} less to activate for each other artifact you control\.?$/i, '');
      if (costs) {
        const hasExtras = Object.keys(costs.extras).length > 0;
        const asMana = manaFromEffect(eff);
        if (asMana && costs.tap && !costs.mana && !hasExtras) {
          mana = { ...asMana, ...(costs.sac ? { sacrifice: true } : {}), ...(minLands ? { minLands } : {}), ...(only ? { only } : {}) };
          continue;
        }
        const parsed = parseEffects(eff);
        if (parsed && (costs.tap || costs.mana || costs.sac || hasExtras)) {
          activated.push({
            tap: costs.tap,
            ...(costs.mana ? { mana: costs.mana } : {}),
            ...(costs.sac ? { sacrifice: true } : {}),
            ...costs.extras,
            ...(once ? { once: true } : {}),
            ...(sorcery ? { sorcery: true } : {}),
            ...(Object.keys(cond).length ? { cond } : {}),
            ...(reduceMatch ? { reduce: { count: { of: 'permanents' as const, filter: { artifact: true } }, per: 1, excludeSelf: true } } : {}),
            ...(parsed.target ? { target: parsed.target } : {}),
            effects: parsed.effects,
          });
          continue;
        }
        issues.push(line);
        continue;
      }
      if (/^(?:\{[^}]+\}|Sacrifice ~)(?:,\s*(?:\{[^}]+\}|Sacrifice ~))*: /.test(line)) {
        issues.push(line);
        continue;
      }
    }

    // Spell text
    if (type === 'instant' || type === 'sorcery') {
      const parsed = parseEffects(line);
      if (parsed) {
        const prev = def.spell;
        if (prev && parsed.target && prev.target && prev.target !== parsed.target) {
          issues.push(line);
          continue;
        }
        def.spell = {
          ...((prev?.target ?? parsed.target) ? { target: (prev?.target ?? parsed.target) as TargetSpec } : {}),
          ...(prev?.targetFilter ?? parsed.targetFilter ? { targetFilter: prev?.targetFilter ?? parsed.targetFilter } : {}),
          ...(prev?.extraTargets ?? parsed.extraTargets ? { extraTargets: prev?.extraTargets ?? parsed.extraTargets } : {}),
          ...(parsed.perOppTargets ? { perOppTargets: parsed.perOppTargets } : {}),
          effects: [...(prev?.effects ?? []), ...parsed.effects],
        } as Ability;
        continue;
      }
    }

    issues.push(line);
  }
  markBoast();

  // Lands tap for the colours of their basic land types (their reminder text was stripped).
  if (type === 'land' && !mana && def.landTypes?.length) {
    mana = { colors: def.landTypes.map((t) => BASIC_LAND_COLOR[t] as Color), amount: 1 };
  }
  // Brokers Hideout has no mana ability: it is sacrificed as it enters.
  if (type === 'land' && !mana && !activated.length && !triggers.some((x) => x.effects.some((e) => e.k === 'hideout'))) {
    // Fall back to the card's colour identity so the land is at least useful; flagged below.
    const fallback = (def.identity ?? []).filter((c) => c);
    mana = { colors: fallback, amount: 1 };
    if (!def.basic && !(raw.text ?? '').trim().length) issues.push('land produces no mana');
    else if (!def.basic && !issues.length) issues.push('mana ability');
  }
  if (mana && havenDragons) mana = { ...mana, anyFor: { subtype: 'Dragon' } };
  if (mana && anyForFilter) mana = { ...mana, anyFor: anyForFilter, ...(anyForAbilities ? { anyForAbilities: true } : {}) };
  if (mana && legendMana) mana = { ...mana, legendColors: true };
  if (mana) def.mana = mana;
  if (type === 'artifact' && !mana && (raw.text ?? '').includes('Add ')) {
    // e.g. mana rocks with extra clauses: left flagged by the unmatched line already.
  }
  if (subtypes.includes('Aura') && !def.attach && !def.enchantOpponent) issues.push('Aura without a supported enchant line');
  if (subtypes.includes('Equipment') && !activated.some((a) => a.sorcery)) issues.push('Equipment without a supported equip cost');
  noteAnthems();
  stationMarks.forEach((mk, i) => {
    const next = stationMarks[i + 1];
    for (const t of triggers.slice(mk.t, next?.t)) t.cond = { ...t.cond, charge: mk.n };
    for (const a of activated.slice(mk.a, next?.a)) a.cond = { ...a.cond, charge: mk.n };
  });
  // K'Vort-Class Raider's and Negh'Var's lines come before their marks: those always work.
  for (const [mk, an] of markAnthems) an.cond = { ...an.cond, charge: mk };
  for (const a of activated) if (a.levelNow) delete a.levelNow;
  playerChoices(raw.name, raw.text ?? '', def, triggers, activated);
  // "Deals N damage to each opponent" is damage, not just life lost (120.3).
  const hits = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(hits);
    else if (x && typeof x === 'object') {
      const e = x as { k?: string; who?: string; dealt?: boolean };
      if (e.k === 'lose' && ((e.who === 'eachOpp' && /deals? [\dX]+ damage to each opponent/i.test(raw.text ?? '') && !/each opponent loses/i.test(raw.text ?? '')) || (e.who === 'you' && /this creature deals \d+ damage to you/i.test(raw.text ?? '') && !/you lose|pay \d+ life/i.test(raw.text ?? '')))) e.dealt = true;
      Object.values(x).forEach(hits);
    }
  };
  hits([def.spell, def.saga, triggers, activated]);
  if (keywords.size) def.keywords = [...new Set([...(def.keywords ?? []), ...keywords])];
  // "Whenever another ... dies" doesn't see the source's own death.
  if (/whenever another [^.]*\bdies\b/i.test(raw.text ?? '')) for (const t of triggers) if (t.on === 'anyDies' && !t.includeSelf) t.notSelf = true;
  if (triggers.length) def.triggers = triggers;
  if (activated.length) def.activated = activated;
  if (parsedCost.approx) issues.push('hybrid or phyrexian mana approximated');

  if (def.dynamicPT || def.entersExile) {
    for (let i = issues.length - 1; i >= 0; i--) if (/^(power|toughness) /.test(issues[i] as string)) issues.splice(i, 1);
  }
  if (def.dynamicPower) {
    for (let i = issues.length - 1; i >= 0; i--) if (/^power /.test(issues[i] as string)) issues.splice(i, 1);
  }
  if ((creatureSaga || PLAIN_SAGAS.has(raw.name)) && def.saga) def.plainSaga = true;
  // "Exile ... until ~ leaves the battlefield": the card returns what it holds when it leaves.
  if (JSON.stringify([def.triggers, def.saga, def.spell, activated]).includes('"exileHeld')) def.holdsExile = true;
  // A word read as a creature type that is really a colour, card type or state ("Attacking creatures",
  // "Commander creatures", "Black creatures") would silently match nothing: flag the card instead.
  const misread = new Set<string>();
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object')
      for (const [k, v] of Object.entries(o)) {
        if ((k === 'subtype' || k === 'notSubtype') && typeof v === 'string' && NOT_A_SUBTYPE.has(v)) misread.add(v);
        else walk(v);
      }
  };
  walk({ ...def, flagged: undefined });
  for (const w of misread) issues.push(`"${w}" is not a creature type here`);
  if (issues.length) def.flagged = issues.join(' | ');
  return { def, issues };
}
