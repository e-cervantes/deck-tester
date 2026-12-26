import type { Ability, CardFilter, Color, Cost, Effect, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';
import { parseManaCost } from './compile';

const cost = (generic: number, colors: Partial<Record<Color | 'C', number>> = {}): Cost => ({ generic, ...colors });
type TokenEffect = Extract<Effect, { k: 'token' }>;

const NUM: Record<string, number> = { a: 1, two: 2, three: 3, five: 5 };
/** "Sacrifice this token: Add {C}": no tapping, so a new or tapped token can do it too. */
const SAC_C = { colors: [], amount: 1, sacrifice: true, sacOnly: true };
/** Eldrazi Scions are 1/1 and Eldrazi Spawn 0/1. */
const brood = (kind: string, n: number, more: Partial<TokenEffect> = {}): Effect => ({ k: 'token', n, power: kind === 'Scion' ? 1 : 0, toughness: 1, name: `Eldrazi ${kind}`, subtypes: ['Eldrazi', kind], colors: [], mana: SAC_C, ...more });
/** "create two 1/1 colorless Eldrazi Scion creature tokens (with "Sacrifice this token: Add {C}.")", with the ability in the same or the next sentence. */
const BROOD = /^create (a|two|three|five) [01]\/1 colorless Eldrazi (Scion|Spawn) creature tokens?(?: with "Sacrifice this token: Add \{C\}\.?"|\. (?:It has|They have) "Sacrifice this token: Add \{C\}\.?")$/i;
function broodOf(text: string): Effect | null {
  const m = BROOD.exec(text.replace(/\.$/, ''));
  return m ? brood(m[2] as string, NUM[(m[1] as string).toLowerCase()] as number) : null;
}

const COLORLESS_CREATURE: CardFilter = { creatureNow: true, colorless: true };
const ARTIFACT_ENCHANTMENT_LAND: CardFilter = { or: [{ artifactOrEnchantment: true }, { type: 'land' }] };

/** Effect texts of Eldrazi Incursion that are used inside modes and loyalty abilities. */
export function eldraziEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  const tokens = broodOf(t);
  if (tokens) return { effects: [tokens] };
  if (/^Exile target nonland permanent, then return it to the battlefield tapped under its owner's control$/i.test(t)) return { target: 'permanent', targetFilter: { notType: 'land' }, effects: [{ k: 'blinkTarget', tapped: true }] };
  if (/^Exile target creature with power or toughness 1 or less$/i.test(t)) return { target: 'creature', targetFilter: { or: [{ maxPower: 1 }, { maxToughness: 1 }] }, effects: [{ k: 'exile' }] };
  if (/^Counter target sorcery spell$/i.test(t)) return { target: 'sorcerySpell', effects: [{ k: 'counter' }] };
  if (/^Exile the top card of your library face down and look at it\. Create a 2\/2 colorless Spirit creature token\. When that token leaves the battlefield, put the exiled card into your hand$/i.test(t)) return { effects: [{ k: 'uginExile' }] };
  if (/^Destroy target permanent that's one or more colors$/i.test(t)) return { target: 'permanent', targetFilter: { colored: true }, effects: [{ k: 'destroy' }] };
  return null;
}

/** Spell texts of Eldrazi Incursion. */
function eldraziSpell(l: string): Ability | null {
  if (/^Target creature you control gains protection from each color until end of turn$/.test(l)) return { target: 'ownCreature', effects: [{ k: 'protectColors' }] };
  if (/^Each player chooses a color\. Then exile each permanent unless it's colorless or it's only the color its controller chose$/.test(l)) return { effects: [{ k: 'obliterate' }] };
  if (/^Scry X, where X is the greatest mana value among permanents you control, then draw three cards$/.test(l)) return { effects: [{ k: 'scry', n: 0, byX: 1, xFrom: { of: 'greatestMv' } }, { k: 'draw', n: 3 }] };
  if (/^Look at the top five cards of your library\. You may reveal a colorless card from among them and put it into your hand\. Then put the rest on the bottom of your library in any order$/.test(l)) return { effects: [{ k: 'lookTakeAny', n: 5, filter: { colorless: true }, anyOrder: true }] };
  if (/^Exile X target cards from target player's graveyard\. For each card exiled this way, that player loses 1 life and you gain 1 life$/.test(l))
    return { target: 'player', xTargets: { target: 'graveyardCard', kind: "target card in that player's graveyard", friendly: false, gyOf: -1 }, effects: [{ k: 'sufferPast' }] };
  const tokens = broodOf(l);
  return tokens ? { effects: [tokens] } : null;
}

/** Lines printed on the cards of Eldrazi Incursion (Modern Horizons 3 Commander, 2024). True when the line is understood. */
export function eldraziLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated, mana, setMana } = out;
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;
  /** "When you cast this spell, ...": it works while the spell is on the stack. */
  const onCast = (effects: Effect[], more: Partial<(typeof triggers)[number]> = {}) => triggers.push({ on: 'cast', castSelf: true, ...more, effects });

  if (/^Devoid$/.test(l)) {
    // Colourless in every zone (702.114a): the colours are taken away where the card's colours are read.
    def.devoid = true;
    def.colors = [];
    (def.notes ??= []).push(line);
    return true;
  }
  if ((m = /^Overload ((?:\{[^}]+\})+)$/.exec(l)) && def.spell?.effects[0]?.k === 'protectColors') {
    // Overload (702.96a): "target" becomes "each", so nothing is targeted.
    def.altCost = { mana: parseManaCost(m[1]).cost, overload: { effects: [{ k: 'protectColors', each: true }] } };
    return true;
  }
  if (/^~ deals 2 damage to each creature$/.test(l) && isSpell && !def.spell) {
    def.spell = { effects: [{ k: 'sweep', n: 2 }] };
    return true;
  }
  if (/^Whenever you cast an Eldrazi creature spell with mana value 7 or greater, you may exile (?:this card|~) from your graveyard\. If you do, (?:this card|~) deals 5 damage to each creature$/.test(l)) {
    triggers.push({ on: 'cast', fromGraveyard: true, filter: { type: 'creature', subtype: 'Eldrazi' }, minSpellMv: 7, effects: [{ k: 'returnBlast', n: 5, may: true }] });
    return true;
  }
  if (isSpell) {
    const spell = eldraziSpell(l);
    if (!spell) return false;
    def.spell = { ...def.spell, ...spell };
    return true;
  }

  // "When you cast this spell"
  if (/^When you cast ~, for each opponent, choose a creature that player controls\. Create a token that's a copy of one of those creatures, except its power is equal to the total power of those creatures, its toughness is equal to the total toughness of those creatures, and it's a colorless Eldrazi creature$/.test(l)) onCast([{ k: 'benthic' }]);
  else if (/^When you cast ~, for each opponent, gain control of up to one target creature that player controls until end of turn\. Untap those creatures\. They gain trample, haste, and annihilator 1 until end of turn$/.test(l)) onCast([{ k: 'borrow', untap: true, haste: true, keywords: ['trample'], annihilator: 1 }], { perOpp: true, target: 'opponentCreature' });
  else if (/^When you cast ~, remove all counters from up to one target permanent or opponent\. The next spell you cast this turn costs \{1\} less to cast for each counter removed this way$/.test(l)) onCast([{ k: 'stripCounters' }], { target: 'permanentOrOpponent', mayTarget: true });
  else if (/^When you cast ~, target opponent exiles the top four cards of their library, then you may put any number of land cards that player owns from exile onto the battlefield under your control$/.test(l)) onCast([{ k: 'sower' }], { target: 'opponent' });
  else if (/^When you cast ~, exile target artifact, enchantment, or land$/.test(l)) onCast([{ k: 'exile' }], { target: 'permanent', targetFilter: ARTIFACT_ENCHANTMENT_LAND });
  else if (/^When you cast ~, you may pay \{C\}\. If you do, create a 1\/1 colorless Eldrazi Scion creature token for each nontoken creature that died under your control this turn\. Those tokens have "Sacrifice this token: Add \{C\}\.?"$/.test(l)) onCast([brood('Scion', 0, { byX: 1, xFrom: { of: 'diedNontoken' } })], { pay: cost(0, { C: 1 }) });
  else if (/^When you cast ~, tap up to four target permanents$/.test(l)) onCast([{ k: 'tapUpTo', n: 4, any: true }]);
  else if (/^When you cast ~, if it was kicked with its \{G\} kicker, exile target artifact or enchantment an opponent controls$/.test(l)) onCast([{ k: 'exile' }], { cond: { kickedWith: 1 }, target: 'opponentArtifactOrEnchantment' });
  else if (/^When you cast ~, if it was kicked with its \{1\}\{U\} kicker, return target creature an opponent controls to its owner's hand$/.test(l)) onCast([{ k: 'bounce' }], { cond: { kickedWith: 2 }, target: 'opponentCreature' });
  else if (/^When you cast ~ and whenever ~ attacks, put a \+1\/\+1 counter on each colorless creature you control$/.test(l)) {
    const effects: Effect[] = [{ k: 'countersEach', n: 1, filter: COLORLESS_CREATURE }];
    onCast(effects);
    triggers.push({ on: 'attacks', effects });
  } else if (/^When you cast ~, you may return target creature card from your graveyard to the battlefield$/.test(l)) onCast([{ k: 'reanimate' }], { target: 'graveyardCreature', mayTarget: true });
  else if (/^Kicker \{G\} and\/or \{1\}\{U\}$/.test(l)) def.kickers = [cost(0, { G: 1 }), cost(1, { U: 1 })];
  else if ((m = /^Emerge ((?:\{[^}]+\})+)$/.exec(l))) def.emerge = parseManaCost(m[1]).cost;

  // Triggers
  else if (/^Whenever you cast an Eldrazi spell, you may pay \{C\}\{C\}\. If you do, copy all spells you control, then copy all other activated and triggered abilities you control\. You may choose new targets for the copies$/.test(l)) triggers.push({ on: 'cast', filter: { subtype: 'Eldrazi' }, pay: cost(0, { C: 2 }), effects: [{ k: 'copyAllMine' }] });
  else if (/^Whenever ~ or another colorless creature you control dies, you get an experience counter$/.test(l)) triggers.push({ on: 'anyDies', yours: true, includeSelf: true, filter: { colorless: true }, effects: [{ k: 'experience', n: 1 }] });
  else if (/^When ~ enters, sacrifice any number of creatures each with base power or toughness 1 or less\. Create that many 4\/4 colorless Eldrazi Angel creature tokens with flying and vigilance$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'aberration' }] });
  else if (/^Whenever ~ deals combat damage to a player, that player exiles cards from the top of their library until they exile a nonland card\. You may cast that card by paying life equal to the spell's mana value rather than paying its mana cost$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'mindrender' }] });
  else if (/^Whenever you attack, choose odd or even\. Creatures with mana value of that quality can't block this turn$/.test(l)) triggers.push({ on: 'youAttack', effects: [{ k: 'discord' }] });
  else if (/^Each other colorless creature you control has bloodthirst 2$/.test(l)) def.bloodthirst = { filter: { colorless: true }, n: 2 };
  else if (/^At the beginning of your end step, return up to one target Eldrazi creature card from your graveyard to your hand\. Create two 1\/1 colorless Eldrazi Scion creature tokens with "Sacrifice this token: Add \{C\}\.?"$/.test(l)) triggers.push({ on: 'endStep', target: 'graveyardCreature', targetFilter: { subtype: 'Eldrazi' }, mayTarget: true, restOnDecline: 1, effects: [{ k: 'regrow' }, brood('Scion', 2)] });
  else if (/^At the beginning of combat on your turn, switch the power and toughness of each of any number of target creatures until end of turn$/.test(l)) triggers.push({ on: 'combatStart', effects: [{ k: 'switchUpTo' }] });
  else if (/^At the beginning of your upkeep, sacrifice a creature\. If you can't, sacrifice ~$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'monument' }] });
  else if (/^Whenever a land an opponent controls enters, that player exiles the top two cards of their library and you draw two cards$/.test(l)) triggers.push({ on: 'oppLandEtb', subjectPlayer: true, effects: [{ k: 'exileTopCard', n: 2, target: true }, { k: 'draw', n: 2 }] });
  else if (/^Whenever another colorless creature you control enters, ~ deals 1 damage to each opponent$/.test(l)) triggers.push({ on: 'creatureEtb', filter: { colorless: true }, effects: [{ k: 'lose', who: 'eachOpp', n: 1, dealt: true }] });
  else if (/^When ~ enters, you may put two cards your opponents own from exile into their owners' graveyards\. If you do, counter target spell$/.test(l)) triggers.push({ on: 'etb', target: 'spell', effects: [{ k: 'process', n: 2, may: 'all' }, { k: 'counter' }] });
  else if ((m = /^(When ~ leaves the battlefield|When ~ enters|Whenever (?:~ or )?another nontoken creature you control dies|Whenever you cast a colorless spell|At the beginning of your upkeep), (?:you may )?(create .+)$/.exec(l)) && broodOf(m[2] as string)) {
    const token = broodOf(m[2] as string) as Effect;
    if (m[1] === 'When ~ leaves the battlefield') triggers.push({ on: 'leavesField', effects: [token] });
    else if (m[1] === 'When ~ enters') triggers.push({ on: 'etb', effects: [token] });
    else if (m[1] === 'Whenever you cast a colorless spell') triggers.push({ on: 'cast', filter: { colorless: true }, effects: [token] });
    else if (m[1] === 'At the beginning of your upkeep') triggers.push({ on: 'upkeep', effects: [{ ...token, may: true }] });
    else triggers.push({ on: 'anyDies', yours: true, ...(/^Whenever another/.test(l) ? { notSelf: true } : {}), filter: { nontoken: true }, effects: [/you may create/.test(l) ? ({ ...token, may: true } as Effect) : token] });
  }

  // Activated abilities
  else if (/^\{W\}\{U\}\{B\}\{R\}\{G\}: Creatures you control get \+X\/\+X until end of turn, where X is the number of experience counters you have\. Scions and Spawns you control gain indestructible and annihilator 1 until end of turn$/.test(l))
    activated.push({ tap: false, mana: cost(0, { W: 1, U: 1, B: 1, R: 1, G: 1 }), effects: [{ k: 'pumpAll', power: 0, toughness: 0, byX: 1, xFrom: { of: 'experience' } }, { k: 'giveAnnihilator', n: 1, filter: { subtypeAny: ['Scion', 'Spawn'] }, keywords: ['indestructible'] }] });
  else if (/^\{T\}: Create a 10\/10 colorless Eldrazi creature token$/.test(l)) activated.push({ tap: true, effects: [{ k: 'token', n: 1, power: 10, toughness: 10, name: 'Eldrazi', colors: [] }] });
  else if (/^\{5\}, \{T\}: Add five mana in any combination of colors$/.test(l)) activated.push({ tap: true, mana: cost(5), effects: [{ k: 'poolAny', n: 5 }] });
  else if (/^Sacrifice an Eldrazi Scion: Tap target creature$/.test(l)) activated.push({ tap: false, sacPermanent: { subtype: 'Scion' }, target: 'creature', effects: [{ k: 'tapTarget' }] });
  else if (/^\{2\}\{C\}, Sacrifice a land: Return (?:this card|~) from your graveyard to your hand$/.test(l)) activated.push({ tap: false, fromGraveyard: true, mana: cost(2, { C: 1 }), sacPermanent: { type: 'land' }, effects: [{ k: 'toHandSelf' }] });
  else if (/^\{T\}: Put a \+1\/\+1 counter on target colorless creature that entered this turn$/.test(l)) activated.push({ tap: true, target: 'creature', targetFilter: { colorless: true, enteredThisTurn: true }, effects: [{ k: 'counters', n: 1 }] });
  else if (/^\{T\}: ~ deals 1 damage to any target$/.test(l) && /Endbringer/.test(def.name)) activated.push({ tap: true, target: 'any', effects: [{ k: 'damage', n: 1 }] });
  else if (/^\{C\}, \{T\}: Target creature can't attack or block this turn$/.test(l)) activated.push({ tap: true, mana: cost(0, { C: 1 }), target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['cantAttack', 'cantBlock'] }] });
  else if (/^\{C\}\{C\}, \{T\}: Draw a card$/.test(l)) activated.push({ tap: true, mana: cost(0, { C: 2 }), effects: [{ k: 'draw', n: 1 }] });
  else if (/^\{2\}\{C\}: Exile another target creature, then return it to the battlefield tapped under its owner's control$/.test(l)) activated.push({ tap: false, mana: cost(2, { C: 1 }), target: 'otherCreature', effects: [{ k: 'blinkTarget', tapped: true }] });
  else if (/^\{T\}, Pay 1 life: Exile the top card of your library$/.test(l)) activated.push({ tap: true, life: 1, effects: [{ k: 'exileTopCard', n: 1 }] });
  else if (/^\{6\}, \{T\}, Sacrifice ~: Create three 1\/1 colorless Eldrazi Scion creature tokens\. They have "Sacrifice this token: Add \{C\}\.?"$/.test(l)) activated.push({ tap: true, mana: cost(6), sacrifice: true, effects: [brood('Scion', 3)] });
  else if (/^\{1\}, \{T\}, Sacrifice ~: Destroy target nonbasic land\. Activate only if an opponent controls four or more lands$/.test(l)) activated.push({ tap: true, mana: cost(1), sacrifice: true, cond: { oppLands: 4 }, target: 'permanent', targetFilter: { nonbasic: true }, effects: [{ k: 'destroy' }] });
  else if (/^\{2\}, \{T\}: You gain 1 life for each colorless creature you control$/.test(l)) activated.push({ tap: true, mana: cost(2), effects: [{ k: 'gain', n: 0, byX: 1, xFrom: { of: 'permanents', filter: COLORLESS_CREATURE } }] });

  // Static abilities
  else if (/^Ward—Sacrifice a permanent with mana value 1 or greater$/.test(l)) def.wardSac = { minMv: 1 };
  else if (/^Enchanted creature gets \+10\/\+10 and has trample and annihilator 2$/.test(l)) def.grants = { ...def.grants, power: 10, toughness: 10, keywords: ['trample'], annihilator: 2 };
  else if (/^Enchant creature, land, or planeswalker$/.test(l)) def.attach = 'creatureLandWalker';
  else if (/^Enchanted permanent is a colorless land with "\{T\}: Add \{C\}" and loses all other card types and abilities$/.test(l)) def.grants = { power: 0, toughness: 0, ...def.grants, imprison: true };
  else if (/^Spells of the chosen type you cast cost \{W\}\{U\}\{B\}\{R\}\{G\} less to cast\. This effect reduces only the amount of colored mana you pay$/.test(l)) def.reducePips = { filter: { chosen: 'type' } };
  else if ((m = /^Colorless spells you cast cost \{(\d+)\} less to cast$/.exec(l))) def.reduce = { filter: { colorless: true }, n: Number(m[1]) };
  else if (/^Untap ~ during each other player's untap step$/.test(l)) def.untapsAlways = true;
  else if (/^You may cast artifact spells and colorless spells from the top of your library$/.test(l)) {
    def.topCast = { or: [{ artifact: true }, { colorless: true }] };
    def.topCastPlain = true;
  }

  // Lands
  else if (/^~ enters with a charge counter on it$/.test(l) && def.type === 'land') def.entersCharge = 1;
  else if (/^\{T\}: Add \{C\}\{C\}\. Spend this mana only to cast colorless spells\. Activate only if you control seven or more lands$/.test(l) && mana) setMana({ ...mana, boost: { amount: 2, only: { colorless: true }, minLands: 7 } });
  else if (/^\{T\}: Add \{C\}\{C\}\. Spend this mana only to cast colorless Eldrazi spells or activate abilities of colorless Eldrazi$/.test(l) && mana) setMana({ ...mana, boost: { amount: 2, only: { colorless: true, subtype: 'Eldrazi' }, abilities: true } });
  else if (/^\{T\}, Remove a charge counter from ~: Add one mana of any color$/.test(l) && mana) setMana({ ...mana, any: true, pain: true, uncharge: true });
  else if (/^\{T\}, Pay 1 life: Add one mana of any color\. Spend this mana only to cast a spell with devoid$/.test(l) && mana) setMana({ ...mana, anyFor: { devoid: true }, pain: true, payLife: true });
  else return false;
  return true;
}
