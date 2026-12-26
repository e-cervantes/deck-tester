import type { Ability, Activated, CardFilter, Color, Cost, Effect, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const INSTANTS: CardFilter = { typeAny: ['instant', 'sorcery'] };
type TokenEffect = Extract<Effect, { k: 'token' }>;
const token = (n: number, size: number, name: string, colors: Color[], more: Partial<TokenEffect> = {}): Effect => ({ k: 'token', n, power: size, toughness: size, name, colors, ...more });
/** A 0/0 green and blue Fractal with `n` +1/+1 counters (X more with `byX`). */
const fractal = (more: Partial<Extract<Effect, { k: 'fractal' }>> = {}): Effect => ({ k: 'fractal', n: 0, ...more });
const NONHUMAN: CardFilter = { notSubtype: 'Human' };
/** Terastodon: up to three different noncreature permanents. */
const NONCREATURE = { target: 'permanent' as TargetSpec, targetFilter: { creatureNow: false } as CardFilter, kind: 'target noncreature permanent', friendly: false, upTo: true, distinct: true } as NonNullable<Ability['extraTargets']>[number];

/** Effect texts of Quantum Quandrix that are used inside loyalty abilities and modes. */
export function quantumEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  if (/^Create a 6\/6 green Wurm creature token for each land you control$/i.test(t)) return { effects: [token(0, 6, 'Wurm', ['G'], { byX: 1, xFrom: { of: 'permanents', filter: { type: 'land' } } })] };
  if (/^Draw cards equal to the greatest power among non-Human creatures you control$/i.test(t)) return { effects: [{ k: 'draw', n: 0, byX: 1, xFrom: { of: 'greatestPower', filter: NONHUMAN } }] };
  if (/^Non-Human creatures you control get \+3\/\+3 until end of turn$/i.test(t)) return { effects: [{ k: 'pumpAll', power: 3, toughness: 3, filter: NONHUMAN }] };
  return null;
}

/** Spell texts of Quantum Quandrix. */
function quantumSpell(l: string): Ability | null {
  if (/^Draw a card for each different power among creatures you control$/.test(l)) return { effects: [{ k: 'draw', n: 0, byX: 1, xFrom: { of: 'differentPowers' } }] };
  if (/^Look at the top five cards of your library\. You may reveal a creature card from among them and put it into your hand\. Put the rest on the bottom of your library in a random order$/.test(l)) return { effects: [{ k: 'lookTakeAny', n: 5, filter: { type: 'creature' } }] };
  if (/^Exile target creature\. That creature's controller creates a 3\/3 green Frog Lizard creature token$/.test(l)) return { target: 'creature', effects: [{ k: 'tokenForTarget', power: 3, toughness: 3, name: 'Frog Lizard', colors: ['G'] }, { k: 'exile' }] };
  if (/^Create a token that's a copy of target creature$/.test(l)) return { target: 'creature', effects: [{ k: 'copyToken', mods: {} }] };
  if (/^Whenever a nontoken creature an opponent controls enters this turn, create a token that's a copy of that creature$/.test(l)) return { effects: [{ k: 'duplication' }] };
  return null;
}

/** Lines printed on the cards of Quantum Quandrix (Commander 2021). True when the line is understood. */
export function quantumLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated } = out;
  const isLand = def.type === 'land';
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  /** The LEVEL range the next ability belongs to (711.2). */
  const level = activated.find((a) => a.levelUp)?.levelNow;
  let m: RegExpExecArray | null;

  if (isSpell) {
    const spell = quantumSpell(l);
    if (spell) def.spell = { ...def.spell, ...spell };
    else if (/^Split second$/.test(l)) def.splitSecond = true;
    else return false;
    return true;
  }

  // Tokens
  if (/^If one or more tokens would be created under your control, twice that many of those tokens are created instead$/.test(l)) def.tokenDouble = true;
  else if (/^The first time you would create one or more tokens during each of your turns, you may instead choose a creature other than ~ and create that many tokens that are copies of that creature$/.test(l)) def.tokensAsCopies = true;
  else if (/^When ~ enters, each token that would be created under an opponent's control this turn is created under your control instead$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'cutpurse' }] });
  else if (/^When ~ enters, create a 0\/0 green and blue Fractal creature token\. Put a \+1\/\+1 counter on each Fractal you control$/.test(l)) triggers.push({ on: 'etb', effects: [fractal(), { k: 'countersEach', n: 1, filter: { creatureNow: true, subtype: 'Fractal' } }] });
  else if (/^When you cast ~, create a 10\/10 colorless Eldrazi creature token$/.test(l)) triggers.push({ on: 'cast', castSelf: true, effects: [token(1, 10, 'Eldrazi', [])] });
  else if (/^Whenever ~ is dealt damage, create that many 1\/1 green Insect creature tokens with flying and deathtouch$/.test(l)) triggers.push({ on: 'dealtDamage', effects: [token(0, 1, 'Insect', ['G'], { byX: 1, keywords: ['flying', 'deathtouch'] })] });
  else if (/^When ~ dies, create a 3\/3 blue Fish creature token with "When this token dies, create a 6\/6 blue Whale creature token with 'When this token dies, create a 9\/9 blue Kraken creature token\.'"$/.test(l)) {
    const kraken = token(1, 9, 'Kraken', ['U']);
    const whale = token(1, 6, 'Whale', ['U'], { triggers: [{ on: 'dies', effects: [kraken] }] });
    triggers.push({ on: 'dies', effects: [token(1, 3, 'Fish', ['U'], { triggers: [{ on: 'dies', effects: [whale] }] })] });
  } else if (/^Whenever a Kraken, Leviathan, Octopus, or Serpent you control deals combat damage to a player, create a 9\/9 blue Kraken creature token$/.test(l)) triggers.push({ on: 'combatDamage', filter: { subtypeAny: ['Kraken', 'Leviathan', 'Octopus', 'Serpent'] }, effects: [token(1, 9, 'Kraken', ['U'])] });
  else if (/^When ~ enters, you may destroy up to three target noncreature permanents\. For each permanent put into a graveyard this way, its controller creates a 3\/3 green Elephant creature token$/.test(l)) triggers.push({ on: 'etb', extraTargets: [NONCREATURE, NONCREATURE, NONCREATURE], effects: [{ k: 'terastodon', may: true }] });

  // Counters
  else if (/^Whenever a player casts an instant or sorcery spell, put a number of charge counters on ~ equal to that spell's mana value$/.test(l)) triggers.push({ on: 'cast', who: 'any', filter: INSTANTS, xSpell: 'mv', effects: [{ k: 'charge', n: 0, byX: 1, self: true }] });
  else if (/^\{6\}, \{T\}, Remove all charge counters from ~: Create a 0\/0 green and blue Fractal creature token\. Put X \+1\/\+1 counters on it, where X is the number of charge counters removed this way$/.test(l)) activated.push({ tap: true, mana: cost(6), removeChargeAll: true, effects: [fractal({ byX: 1 })] });
  else if (/^\{X\}, \{T\}: Exile target creature card with mana value X from a graveyard\. Create a 0\/0 green and blue Fractal creature token\. Put X \+1\/\+1 counters on it\. Activate only as a sorcery$/.test(l)) activated.push({ tap: true, sorcery: true, xCost: true, xTargetMv: true, target: 'graveyardCreatureAny', effects: [{ k: 'exileCard' }, fractal({ byX: 1 })] });
  else if (/^~ enters with a growth counter on it$/.test(l)) def.entersCharge = 1;
  else if (/^At the beginning of your end step, double the number of growth counters on ~\. Then create a 0\/0 green and blue Fractal creature token\. Put X \+1\/\+1 counters on it, where X is the number of growth counters on ~$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'charge', n: 0, self: true, double: true }, fractal({ charge: true })] });
  else if ((m = /^Graft (\d+)$/.exec(l))) {
    def.entersWith = (def.entersWith ?? 0) + Number(m[1]);
    triggers.push({ on: 'anyEtb', cond: { plusOn: true }, effects: [{ k: 'graft', may: true }] });
  } else if (/^\{2\}: Target creature with a \+1\/\+1 counter on it gains shroud until end of turn$/.test(l)) activated.push({ tap: false, mana: cost(2), target: 'creature', targetFilter: { counters: 'plus' }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['shroud'] }] });
  else if (/^Each other creature you control enters with a number of additional \+1\/\+1 counters on it equal to this creature's power and as a Mutant in addition to its other types$/.test(l.replace(/equal to ~'s power/, "equal to this creature's power"))) def.enterBonus = { filter: { creatureNow: true, notSelf: true }, n: 0, power: true, addType: 'Mutant' };
  else if (isLand && /^\{G\}\{U\}, \{T\}: Put a \+1\/\+1 counter on each creature that entered this turn$/.test(l)) activated.push({ tap: true, mana: cost(0, { G: 1, U: 1 }), effects: [{ k: 'countersEach', n: 1, all: true, filter: { creatureNow: true, enteredThisTurn: true } }] });
  else if (/^\{X\}\{X\}\{G\}: Monstrosity X$/.test(l)) activated.push({ tap: false, mana: cost(0, { G: 1 }), xCost: true, xTimes: 2, effects: [{ k: 'monstrosity', n: 0, byX: 1 }] });
  else if (/^When ~ becomes monstrous, create X X\/X green Hydra creature tokens$/.test(l)) triggers.push({ on: 'monstrous', effects: [token(0, 0, 'Hydra', ['G'], { nX: true, ptX: true })] });
  else if (/^At the beginning of your upkeep, draw a card if you control a creature with the greatest power among creatures on the battlefield\. Otherwise, put a \+1\/\+1 counter on a creature you control$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'primalEmpathy' }] });

  // Level up (702.87, 711)
  else if ((m = /^Level up \{(\d+)\}\{G\}$/.exec(l))) activated.push({ tap: false, sorcery: true, levelUp: true, mana: cost(Number(m[1]), { G: 1 }), effects: [{ k: 'charge', n: 1, self: true }] });
  else if ((m = /^LEVEL (\d+)(?:-(\d+)|\+)$/.exec(l)) && activated.some((a) => a.levelUp)) (activated.find((a) => a.levelUp) as Activated).levelNow = { charge: Number(m[1]), ...(m[2] ? { chargeMax: Number(m[2]) } : {}) };
  // The size printed next to a level symbol: only a leveler that keeps its size is known.
  else if (level && l === `${def.power}/${def.toughness}`) return true;
  else if (level && (m = /^\{T\}: Create (a|two) 3\/3 green Elephant creature tokens?$/.exec(l))) activated.push({ tap: true, cond: level, effects: [token(m[1] === 'a' ? 1 : 2, 3, 'Elephant', ['G'])] });

  // Cards
  else if (/^When ~ enters, you may draw cards equal to its power\. If you do, discard two cards$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'witsDraw', may: true }] });
  else if (/^Eternalize \{5\}\{U\}\{U\}$/.test(l)) activated.push({ tap: false, sorcery: true, fromGraveyard: true, exileSelf: true, mana: cost(5, { U: 2 }), effects: [{ k: 'zombieCopy', of: 'self' }] });
  else if (/^When ~ enters, reveal the top card of your library\. If it's a land card, put it onto the battlefield\. Otherwise, put that card into your hand$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'coilingOracle' }] });
  else if (/^When ~ enters, you may search your library for a basic Forest or Island card, put it onto the battlefield, then shuffle$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'ramp', n: 1, tapped: false, types: ['Forest', 'Island'], basic: true }] });
  else if ((m = /^When(?:ever)? ~ (enters|attacks), return target creature card with no abilities from your graveyard to your hand$/.exec(l))) triggers.push({ on: m[1] === 'enters' ? 'etb' : 'attacks', target: 'ownGraveyardCard', targetFilter: { type: 'creature', noAbilities: true }, effects: [{ k: 'regrow' }] });

  // Creatures
  else if (/^Creatures you control with no abilities get \+1\/\+1$/.test(l)) (def.anthems ??= []).push({ power: 1, toughness: 1, filter: { noAbilities: true } });
  else if (/^For each creature you control with no abilities, you may have that creature assign its combat damage as though it weren't blocked$/.test(l)) def.throughDamage = true;
  else if (/^\{X\}\{G\}\{G\}, Discard ~: It deals X damage to each creature with flying$/.test(l)) activated.push({ tap: false, fromHand: true, xCost: true, mana: cost(0, { G: 2 }), effects: [{ k: 'sweep', n: 0, byX: 1, filter: { keyword: 'flying' } }] });
  else if (/^\{G\}\{U\}: Target creature can't be blocked this turn\. If that creature is a Snake, it gets \+2\/\+2 until end of turn$/.test(l)) activated.push({ tap: false, mana: cost(0, { G: 1, U: 1 }), target: 'creature', effects: [{ k: 'slither', subtype: 'Snake', n: 2 }] });
  else if (isLand && /^\{2\}\{G\}\{U\}: Until end of turn, ~ becomes a 3\/3 green and blue Elemental creature with hexproof\. It's still a land$/.test(l)) activated.push({ tap: false, mana: cost(2, { G: 1, U: 1 }), effects: [{ k: 'animate', power: 3, toughness: 3, types: ['Elemental'], colors: ['G', 'U'], keywords: ['hexproof'] }] });
  else if (/^Whenever ~ deals combat damage to a player, you may destroy target artifact or enchantment that player controls$/.test(l)) triggers.push({ on: 'combatDamage', self: true, targetOfDamaged: true, mayTarget: true, target: 'artifactOrEnchantment', effects: [{ k: 'destroy' }] });
  else return false;
  return true;
}
