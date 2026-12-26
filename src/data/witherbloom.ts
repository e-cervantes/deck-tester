import type { Ability, CardFilter, Color, Cost, Effect, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';
import { parseManaCost } from './compile';

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
type TokenEffect = Extract<Effect, { k: 'token' }>;

/** 1/1 black and green Pest creature tokens with "When this token dies, you gain 1 life." */
const pests = (n: number, more: Partial<TokenEffect> = {}): Effect => ({ k: 'token', n, power: 1, toughness: 1, name: 'Pest', colors: ['B', 'G'], triggers: [{ on: 'dies', effects: [{ k: 'gain', n: 1 }] }], ...more });
const saprolings = (n: number, more: Partial<TokenEffect> = {}): Effect => ({ k: 'token', n, power: 1, toughness: 1, name: 'Saproling', subtypes: ['Saproling'], colors: ['G'], ...more });
const PEST_TEXT = '1\\/1 black and green Pest creature tokens?';
const PEST_ABILITY = '"When this token dies, you gain 1 life\\.?"';
const A_PEST = `create a ${PEST_TEXT} with ${PEST_ABILITY}`;
const NONLAND: CardFilter = { notType: 'land' };
const CREATURE_NOW: CardFilter = { creatureNow: true };
const FOOD: CardFilter = { subtype: 'Food' };
const line_ = (text: string) => new RegExp(`^${text}$`, 'i');

/** Effect texts of Witherbloom Pestilence that are used inside modes, triggers and prepared spells. */
export function witherbloomEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  if (line_(A_PEST).test(t)) return { effects: [pests(1)] };
  if (line_(`For each opponent, you ${A_PEST}`).test(t)) return { effects: [pests(0, { xFrom: { of: 'opponents' } })] };
  if (/^Each opponent loses X life\. You gain life equal to the life lost this way$/i.test(t)) return { effects: [{ k: 'drain', n: 0, byX: 1, lost: true }] };
  // Final Act
  if (/^Destroy all planeswalkers$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: ['planeswalker'] }] };
  // No battle can be on the battlefield here.
  if (/^Destroy all battles$/i.test(t)) return { effects: [{ k: 'destroyAllTypes', types: [] }] };
  if (/^Exile all graveyards$/i.test(t)) return { effects: [{ k: 'exileAllGraveyards' }] };
  if (/^Each opponent loses all counters$/i.test(t)) return { effects: [{ k: 'loseCounters' }] };
  // Casualties of War
  if (/^Destroy target land$/i.test(t)) return { target: 'permanent', targetFilter: { type: 'land' }, effects: [{ k: 'destroy' }] };
  if (/^Destroy target planeswalker$/i.test(t)) return { target: 'permanent', targetFilter: { type: 'planeswalker' }, effects: [{ k: 'destroy' }] };
  // Witherbloom Charm and Witherbloom Command
  if (/^You may sacrifice a permanent\. If you do, draw two cards$/i.test(t)) return { effects: [{ k: 'sacOneThen', filter: {}, may: 'all' }, { k: 'draw', n: 2 }] };
  if (/^Destroy target nonland permanent with mana value 2 or less$/i.test(t)) return { target: 'permanent', targetFilter: { ...NONLAND, maxMv: 2 }, effects: [{ k: 'destroy' }] };
  if (/^Destroy target noncreature, nonland permanent with mana value 2 or less$/i.test(t)) return { target: 'permanent', targetFilter: { ...NONLAND, creatureNow: false, maxMv: 2 }, effects: [{ k: 'destroy' }] };
  if (/^Target player mills three cards, then you return a land card from your graveyard to your hand$/i.test(t)) return { target: 'player', effects: [{ k: 'mill', n: 3, who: 'target' }, { k: 'regrowFiltered', filter: { type: 'land' } }] };
  if (/^Target opponent loses 2 life and you gain 2 life$/i.test(t)) return { target: 'opponent', effects: [{ k: 'lose', n: 2, who: 'target' }, { k: 'gain', n: 2 }] };
  return null;
}

/** Spell texts of Witherbloom Pestilence. */
function witherbloomSpell(l: string): Ability | null {
  if (/^Target player draws a card and loses 1 life$/.test(l)) return { target: 'player', effects: [{ k: 'draw', n: 1, who: 'target' }, { k: 'lose', n: 1, who: 'target' }] };
  if (/^Destroy X target creatures$/.test(l)) return { xTargets: { target: 'creature', kind: 'target creature', friendly: false }, effects: [{ k: 'destroyPicks' }] };
  if (/^Destroy X target nonland permanents$/.test(l)) return { xTargets: { target: 'permanent', targetFilter: NONLAND, kind: 'target nonland permanent', friendly: false }, effects: [{ k: 'destroyPicks' }] };
  if (/^Destroy each nonland permanent with mana value 2 or less\. Add \{B\} or \{G\} for each permanent destroyed this way$/.test(l)) return { effects: [{ k: 'cullingRitual', maxMv: 2 }] };
  if (/^Destroy target nonland permanent$/.test(l)) return { target: 'permanent', targetFilter: NONLAND, effects: [{ k: 'destroy' }] };
  if (/^Each player sacrifices a creature or planeswalker of their choice\. If you sacrificed a permanent this way, you may return another permanent card from your graveyard to your hand$/.test(l))
    return { effects: [{ k: 'eachSac', who: 'each', filter: { or: [CREATURE_NOW, { type: 'planeswalker' }] } }, { k: 'brewBack' }] };
  return null;
}

/** Lines printed on the cards of Witherbloom Pestilence (Secrets of Strixhaven Commander, 2026). True when the line is understood. */
export function witherbloomLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated } = out;
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;
  const lord = (a: NonNullable<typeof def.anthem>) => (def.anthems ??= []).push(a);

  // Spells
  if (isSpell && !def.spell) {
    const spell = witherbloomSpell(l);
    if (spell) {
      def.spell = spell;
      return true;
    }
  }
  if (isSpell && /^Gravestorm$/.test(l)) triggers.push({ on: 'cast', castSelf: true, gravestorm: true, effects: [{ k: 'copySpell', nX: true }] });
  else if (isSpell && /^As an additional cost to cast ~, sacrifice X creatures$/.test(l)) def.sacAny = 'x';
  else if (isSpell && /^As an additional cost to cast ~, you may sacrifice one or more creatures\. When you do, copy ~ for each creature sacrificed this way$/.test(l)) def.sacAny = 'copies';
  else if (isSpell && /^~ costs \{2\} less to cast if you gained life this turn$/.test(l)) def.selfReduceIf = { gainedLife: true, n: 2 };

  // Keywords
  else if ((m = /^Devour (\d+)$/.exec(l))) def.devour = Number(m[1]);
  else if (/^Ascend$/.test(l)) def.ascend = true;
  else if (/^Shadow$/.test(l)) def.keywords = [...(def.keywords ?? []), 'shadow'];
  else if ((m = /^Escape—((?:\{[^}]+\})+), Exile four other cards from your graveyard$/.exec(l))) def.escape = { cost: parseManaCost(m[1]).cost, exile: 4 };
  else if (/^~ escapes with (?:a|two) \+1\/\+1 counters? on it$/.test(l) && def.escape) def.escape = { ...def.escape, counters: / a /.test(l) ? 1 : 2 };

  // Commanders
  else if (/^Whenever you sacrifice a creature, draw a card(\. This ability triggers only once each turn)?$/.test(l)) triggers.push({ on: 'youSacrifice', includeSelf: true, filter: CREATURE_NOW, ...(/once each turn$/.test(l) ? { oncePerTurn: true } : {}), effects: [{ k: 'draw', n: 1 }] });
  else if (/^\{2\}, \{T\}, Sacrifice another creature: You gain X life and put X \+1\/\+1 counters on target creature you control, where X is the sacrificed creature's power$/.test(l))
    activated.push({ tap: true, mana: cost(2), sacCreature: { other: true }, target: 'ownCreature', effects: [{ k: 'gain', n: 0, byX: 1 }, { k: 'countersX' }] });
  else if (/^\{1\}, Sacrifice another creature: ~ gets \+X\/\+0 until end of turn, where X is the sacrificed creature's power$/.test(l)) activated.push({ tap: false, mana: cost(1), sacCreature: { other: true }, effects: [{ k: 'pump', power: 0, toughness: 0, byX: 1, powerOnly: true }] });
  else if (/^Nontoken creatures you control enter with an additional \+1\/\+1 counter on them for each creature that died under your control this turn$/.test(l)) def.enterBonus = { filter: { type: 'creature', nontoken: true }, n: 1, count: { of: 'diedMine' } };

  // Pests, Saprolings, Snakes and Zombies
  else if (line_(`At the beginning of each upkeep, ${A_PEST}`).test(l)) triggers.push({ on: 'upkeep', who: 'any', effects: [pests(1)] });
  else if (line_(`At the beginning of each upkeep, if you don't control a Pest creature token, ${A_PEST}`).test(l)) triggers.push({ on: 'upkeep', who: 'any', cond: { noMatch: { ...CREATURE_NOW, subtype: 'Pest', token: true } }, effects: [pests(1)] });
  else if (line_(`Whenever a nontoken creature you control dies, ${A_PEST}`).test(l)) triggers.push({ on: 'anyDies', yours: true, includeSelf: true, filter: { nontoken: true }, effects: [pests(1)] });
  else if (line_(`At the beginning of your end step, create a number of ${PEST_TEXT} equal to the number of \\+1\\/\\+1 counters on ~\\. They have ${PEST_ABILITY}`).test(l)) triggers.push({ on: 'endStep', effects: [pests(1, { perPlus: true })] });
  else if (/^At the beginning of your upkeep, create a 1\/1 green Saproling creature token for each \+1\/\+1 counter on ~$/.test(l)) triggers.push({ on: 'upkeep', effects: [saprolings(1, { perPlus: true })] });
  else if (/^At the beginning of each upkeep, create a 1\/1 green Saproling creature token$/.test(l)) triggers.push({ on: 'upkeep', who: 'any', effects: [saprolings(1)] });
  else if (/^Saprolings you control get \+2\/\+2 as long as you have the city's blessing$/.test(l)) lord({ power: 2, toughness: 2, filter: { subtype: 'Saproling' }, cond: { blessing: true } });
  else if (/^At the beginning of each upkeep, if you control no Snakes, create a 1\/1 black Snake creature token with deathtouch$/.test(l))
    triggers.push({ on: 'upkeep', who: 'any', cond: { noMatch: { subtype: 'Snake' } }, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Snake', colors: ['B'], keywords: ['deathtouch'] }] });
  else if (/^At the beginning of your end step, if you control no creatures with decayed, create a 2\/2 black Zombie creature token with decayed$/.test(l))
    triggers.push({ on: 'endStep', cond: { noMatch: { ...CREATURE_NOW, keyword: 'decayed' } }, effects: [{ k: 'token', n: 1, power: 2, toughness: 2, name: 'Zombie', colors: ['B'], keywords: ['decayed'], triggers: [{ on: 'attacks', effects: [{ k: 'sacAfterCombat' }] }] }] });
  else if (/^When ~ enters, create a 0\/1 white Goat creature token$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'token', n: 1, power: 0, toughness: 1, name: 'Goat', colors: ['W'] }] });

  // Attacking creatures
  else if ((m = /^Attacking Pests you control get \+1\/\+0 and have (menace|deathtouch)$/.exec(l))) lord({ power: 1, toughness: 0, filter: { subtype: 'Pest', attacking: true }, keywords: [m[1] as 'menace' | 'deathtouch'] });
  else if (/^Attacking creatures you control have deathtouch$/.test(l)) lord({ power: 0, toughness: 0, filter: { attacking: true }, keywords: ['deathtouch'] });
  else if (/^Whenever you attack, target creature gains deathtouch until end of turn\. Whenever that creature deals combat damage to a player this combat, ~ becomes prepared$/.test(l)) triggers.push({ on: 'youAttack', target: 'creature', effects: [{ k: 'sanguinist' }] });

  // Food
  else if (/^When ~ enters, create a Food token$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'food', n: 1 }] });
  else if (/^\{1\}\{G\}, \{T\}: Create a Food token$/.test(l)) activated.push({ tap: true, mana: cost(1, { G: 1 }), effects: [{ k: 'food', n: 1 }] });
  else if (/^\{T\}, Sacrifice a Food: Add one mana of any color$/.test(l)) activated.push({ tap: true, sacPermanent: FOOD, effects: [{ k: 'addPoolAny', n: 1 }] });
  else if (/^At the beginning of your end step, create a number of Food tokens equal to the number of nontoken creatures you had enter the battlefield under your control this turn$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'food', n: 0, xFrom: { of: 'creaturesIn' } }] });
  else if (/^\{1\}, Sacrifice a Food: Target creature gains indestructible until end of turn\. Tap it$/.test(l)) activated.push({ tap: false, mana: cost(1), sacPermanent: FOOD, target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['indestructible'] }, { k: 'tapTarget' }] });

  // Sacrifices
  else if (/^Whenever a player sacrifices a permanent, put a \+1\/\+1 counter on ~$/.test(l)) triggers.push({ on: 'anySacrifice', effects: [{ k: 'countersSelf', n: 1 }] });
  else if (/^Whenever a player sacrifices another permanent, put a \+1\/\+1 counter on each creature you control$/.test(l)) triggers.push({ on: 'anySacrifice', filter: { notSelf: true }, effects: [{ k: 'countersAll', filter: {} }] });
  else if (/^At the beginning of your upkeep, sacrifice a creature$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'sacOwn', n: 1, filter: CREATURE_NOW }] });
  else if (/^Sacrifice another creature or artifact: Surveil 1$/.test(l)) activated.push({ tap: false, sacCreature: { other: true, permanent: true, filter: { or: [CREATURE_NOW, { artifact: true }] } }, effects: [{ k: 'surveil', n: 1 }] });
  else if (/^Sacrifice another creature: Scry 1$/.test(l)) activated.push({ tap: false, sacCreature: { other: true }, effects: [{ k: 'scry', n: 1 }] });
  else if (/^Sacrifice another creature: ~ gains indestructible until end of turn$/.test(l)) activated.push({ tap: false, sacCreature: { other: true }, effects: [{ k: 'selfKeyword', keyword: 'indestructible' }] });
  else if (/^\{T\}, Sacrifice another creature: Search your library for a land card, put it onto the battlefield tapped, then shuffle$/.test(l)) activated.push({ tap: true, sacCreature: { other: true }, effects: [{ k: 'ramp', n: 1, tapped: true, any: true }] });
  else if (/^\{T\}, Sacrifice two other creatures: Any number of target players each lose 2 life and sacrifice a creature of their choice\. You add \{B\}\{B\} and draw a card$/.test(l))
    activated.push({
      tap: true, sacCreatures: 2,
      extraTargets: Array.from({ length: 4 }, () => ({ target: 'player' as const, kind: 'target player' as const, friendly: false, distinct: true, upTo: true })),
      effects: [{ k: 'losePicks', n: 2 }, { k: 'eachSac', who: 'picks', filter: CREATURE_NOW }, { k: 'addPool', mana: { B: 2 } }, { k: 'draw', n: 1 }],
    });
  else if (/^When ~ enters, you may sacrifice a land\. If you do, search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'sacOneThen', filter: { type: 'land' }, may: 'all' }, { k: 'ramp', n: 2, tapped: true }] });
  else if (/^At the beginning of your end step, if you gained life this turn, each opponent sacrifices a creature of their choice and you return up to one target creature card from your graveyard to your hand$/.test(l))
    // The order doesn't show: the target was chosen before. Without a target only the sacrifice is left.
    triggers.push({ on: 'endStep', cond: { gainedLife: true }, target: 'graveyardCreature', mayTarget: true, restOnDecline: 1, effects: [{ k: 'regrow' }, { k: 'sacrifice', who: 'eachOpp' }] });
  else if (/^\{G\}, Sacrifice ~: Exile target noncreature artifact or noncreature enchantment$/.test(l)) activated.push({ tap: false, mana: cost(0, { G: 1 }), sacrifice: true, target: 'permanent', targetFilter: { artifactOrEnchantment: true, creatureNow: false }, effects: [{ k: 'exile' }] });
  else if (/^Whenever a creature an opponent controls dies, put a \+1\/\+1 counter on ~$/.test(l)) triggers.push({ on: 'anyDies', filter: { notYours: true }, effects: [{ k: 'countersSelf', n: 1 }] });

  // Graveyards
  else if (new RegExp(`^\\{1\\}\\{G\\}: Exile target card from a graveyard\\. If a creature card is exiled this way, ${A_PEST}$`).test(l)) activated.push({ tap: false, mana: cost(1, { G: 1 }), target: 'graveyardCard', effects: [{ k: 'exileCard', ifCreature: [pests(1)] }] });
  else if (/^(?:Landfall — )?Whenever a land you control enters, you may return (?:~|this card) from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'landfall', fromGraveyard: true, effects: [{ k: 'returnSelf', counters: 0, may: true }] });
  else if (/^Whenever another creature is put into your graveyard from the battlefield, you may pay \{B\}\. If you do, return (?:~|this card) from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'anyDies', fromGraveyard: true, pay: cost(0, { B: 1 }), effects: [{ k: 'returnSelf', counters: 0 }] });
  else if (/^~ gets \+1\/\+1 for each creature card in your graveyard$/.test(l)) lord({ power: 1, toughness: 1, self: true, perCount: { of: 'graveyard', filter: { type: 'creature' } } });
  else if (/^~ has haste as long as an opponent has 10 or less life$/.test(l)) lord({ power: 0, toughness: 0, self: true, keywords: ['haste'], cond: { oppLife: 10 } });

  // Life
  else if (/^At the beginning of your end step, each opponent loses X life, where X is the amount of life you gained this turn$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'lose', n: 0, who: 'eachOpp', xFrom: { of: 'lifeGained' } }] });
  else if (/^At the beginning of each end step, if you gained life this turn, ~ becomes prepared$/.test(l)) triggers.push({ on: 'endStep', who: 'any', cond: { gainedLife: true }, effects: [{ k: 'prepare' }] });
  else if (/^Pay 10 life: Untap all lands you control\. Activate only once each turn$/.test(l)) activated.push({ tap: false, life: 10, once: true, effects: [{ k: 'untapOwnLands' }] });
  else return false;
  return true;
}
