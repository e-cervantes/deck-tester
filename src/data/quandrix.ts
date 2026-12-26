import type { Ability, CardDef, CardFilter, Color, Cost, Effect, TargetSpec, Trigger } from '../engine';
import type { LineOut } from './strixhaven';

/** Cards of the Secrets of Strixhaven Commander deck Quandrix Unlimited (2026): spells with {X}, +1/+1 counters and Fractals. */

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const X_SPELL: CardFilter = { hasX: true };
const NONLAND: CardFilter = { notType: 'land' };
const LAND: CardFilter = { type: 'land' };
/** X +1/+1 counters on a new Fractal. */
const FRACTAL_X: Effect = { k: 'fractal', n: 0, byX: 1 };
/** "Whenever you cast your first spell with {X} in its mana cost each turn". */
const firstX = (effects: Effect[], x = false): Trigger => ({ on: 'cast', filter: X_SPELL, firstX: true, ...(x ? { xSpell: 'x' as const } : {}), effects });

type Compiled = { target?: TargetSpec; targetFilter?: CardFilter; extraTargets?: Ability['extraTargets']; effects: Effect[] };

const MOVE: Compiled = {
  target: 'ownPermanent', targetFilter: NONLAND,
  extraTargets: [{ target: 'ownPermanent', targetFilter: NONLAND, kind: 'target nonland permanent to move them onto', friendly: true, other: -1 }],
  effects: [{ k: 'nexusMove', pick: 0 }],
};
const CASH_IN: Compiled = { target: 'ownPermanent', targetFilter: NONLAND, effects: [{ k: 'nexusDraw' }] };

/** Effect texts of the deck that are used inside modes. */
export function quandrixEffect(text: string): Compiled | null {
  const t = text.trim().replace(/\.$/, '');
  let m: RegExpExecArray | null;
  if ((m = /^Counter target (noncreature )?spell unless its controller pays \{(\d+)\}$/.exec(t))) return { target: m[1] ? 'noncreatureSpell' : 'spell', effects: [{ k: 'counterUnless', n: Number(m[2]) }] };
  if ((m = /^Target creature has base power and toughness (\d+)\/(\d+) until end of turn$/.exec(t))) return { target: 'creature', effects: [{ k: 'basePT', power: Number(m[1]), toughness: Number(m[2]) }] };
  if (/^Target creature you control fights target creature you don't control$/.test(t))
    return { target: 'ownCreature', extraTargets: [{ target: 'opponentCreature', kind: "target creature you don't control to fight", friendly: false }], effects: [{ k: 'fightPick', pick: 0 }] };
  if ((m = /^Return all (creature tokens|nontoken creatures) to their owners' hands$/.exec(t))) return { effects: [{ k: 'bounceEach', filter: m[1] === 'creature tokens' ? { type: 'creature', token: true } : { type: 'creature', nontoken: true } }] };
  if (/^Return target creature or planeswalker to its owner's hand$/.test(t)) return { target: 'creatureOrWalker', effects: [{ k: 'bounce' }] };
  if (/^Counter target artifact or enchantment spell$/.test(t)) return { target: 'artifactOrEnchantmentSpell', effects: [{ k: 'counter' }] };
  if (/^Target player shuffles up to three target cards from their graveyard into their library$/.test(t))
    return { target: 'player', extraTargets: Array.from({ length: 3 }, () => ({ target: 'graveyardCard' as const, kind: "target card in that player's graveyard" as const, friendly: false, upTo: true, distinct: true, gyOf: -1 })), effects: [{ k: 'gyShuffle', pick: 0, count: 3 }] };
  return null;
}

/** True when the line is understood. `next` is the line after it. */
export function quandrixLine(line: string, out: LineOut & { next?: string }): boolean {
  const { def, triggers, activated } = out;
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;
  const spell = (effects: Effect[], target?: TargetSpec, more: Partial<NonNullable<CardDef['spell']>> = {}) => {
    def.spell = { ...(target ? { target } : {}), ...more, effects };
  };

  if (isSpell) {
    if (/^Proliferate X times$/.test(l)) spell([{ k: 'proliferateX' }]);
    else if (/^Choose one\. If you control a commander as you cast ~, you may choose both instead$/.test(l) && /^• Move all counters from target nonland permanent you control onto/.test(out.next ?? '')) def.spell = { effects: [], modes: [MOVE, CASH_IN], pick: 'any', bothIfCommander: true };
    else if (def.spell?.modes?.[0] === MOVE && /^• (?:Move|Remove) all counters from target nonland permanent you control/.test(l)) return true;
    else if (/^Until end of turn, any time you could activate a mana ability, you may pay 1 life\. If you do, add \{C\}$/.test(l)) spell([{ k: 'channel' }]);
    else if (/^Put a \+1\/\+1 counter on each of up to X target creatures\. Those creatures gain flying until end of turn\. Draw a card$/.test(l))
      spell([{ k: 'countersPicks', n: 1, keywords: ['flying'] }, { k: 'draw', n: 1 }], undefined, { xTargets: { target: 'creature', kind: 'target creature for a +1/+1 counter and flying', friendly: true, up: true } });
    else if (/^Target player draws X cards plus an additional card for each time they've cast a commander from the command zone this game$/.test(l)) spell([{ k: 'draw', n: 0, byX: 1, who: 'target' }, { k: 'drawCasts' }], 'player');
    else if (/^Exile X target creatures\. For each creature exiled this way, its controller creates a 2\/2 green Boar creature token$/.test(l)) spell([{ k: 'swine' }], undefined, { xTargets: { target: 'creature', kind: 'target creature to exile', friendly: false } });
    else if (/^Gain control of target creature with mana value X$/.test(l)) spell([{ k: 'steal' }], 'creature', { mvX: true });
    else if (/^You may put a \+1\/\+1 counter on a creature\. Then choose odd or even\. Return each creature with power of the chosen quality to its owner's hand$/.test(l)) spell([{ k: 'hypothesis' }]);
    else if (/^Reveal the top X cards of your library\. Put all land cards from among them onto the battlefield tapped and the rest on the bottom of your library in a random order$/.test(l)) spell([{ k: 'revealLands', ...(/^(?:Spell mastery — )?If there are two or more instant and\/or sorcery cards in your graveyard, untap those lands/.test(out.next ?? '') ? { mastery: true } : {}) }]);
    else if (/^(?:Spell mastery — )?If there are two or more instant and\/or sorcery cards in your graveyard, untap those lands$/.test(l) && def.spell?.effects.some((e) => e.k === 'revealLands')) return true;
    else if (/^X can't be greater than the number of players in the game$/.test(l)) def.maxXPlayers = true;
    else if (/^Reveal cards from the top of your library until you reveal X land cards\. Put those land cards onto the battlefield tapped and the rest on the bottom of your library in a random order$/.test(l)) spell([{ k: 'revealLands', until: true }]);
    else if (/^Put a \+1\/\+1 counter on each of up to X target creatures you control$/.test(l) && /^Auras, Equipment, and modified creatures you control gain hexproof/.test(out.next ?? ''))
      spell([{ k: 'countersPicks', n: 1 }, { k: 'hexproofModified' }], undefined, { xTargets: { target: 'ownCreature', kind: 'target creature you control for a +1/+1 counter', friendly: true, up: true } });
    else if (/^Auras, Equipment, and modified creatures you control gain hexproof until end of turn$/.test(l) && def.spell?.effects.some((e) => e.k === 'hexproofModified')) return true;
    else if (/^Creatures you control have base power and toughness X\/X until end of turn$/.test(l)) spell([{ k: 'biomass' }]);
    else if (/^Distribute X \+1\/\+1 counters among any number of target creatures you control$/.test(l)) spell([{ k: 'divideCounters' }]);
    else if (/^Exile all creatures\. Each player creates a 0\/0 green and blue Fractal creature token and puts a number of \+1\/\+1 counters on it equal to the total power of creatures they controlled that were exiled this way$/.test(l)) spell([{ k: 'oversimplify' }]);
    else if (/^Target creature you control gets \+X\/\+X and gains hexproof and indestructible until end of turn$/.test(l)) spell([{ k: 'pump', power: 0, toughness: 0, byX: 1, keywords: ['hexproof', 'indestructible'] }], 'ownCreature');
    else if (/^Draw two cards\. You may put a land card from your hand onto the battlefield$/.test(l)) spell([{ k: 'draw', n: 2 }, { k: 'putHandUpTo', filter: LAND }]);
    else return false;
    return true;
  }

  // Your first spell with {X} each turn
  if (/^The first spell you cast with \{X\} in its mana cost each turn costs \{1\} less to cast for each \+1\/\+1 counter on ~$/.test(l)) def.firstXReduce = true;
  else if (/^Whenever you cast your first spell with \{X\} in its mana cost each turn, put two \+1\/\+1 counters on ~$/.test(l)) triggers.push(firstX([{ k: 'countersSelf', n: 2 }]));
  else if (/^Whenever you cast your first spell with \{X\} in its mana cost each turn, put X \+1\/\+1 counters on ~$/.test(l)) triggers.push(firstX([{ k: 'countersSelfX' }], true));
  else if (/^Whenever you cast your first spell with \{X\} in its mana cost each turn, you may copy it\. You may choose new targets for the copy$/.test(l)) triggers.push(firstX([{ k: 'copySpell', may: true }]));
  else if (/^When ~ enters and whenever you cast your first spell with \{X\} in its mana cost each turn, create a 0\/0 green and blue Fractal creature token\. Put a number of \+1\/\+1 counters on it equal to the number of study counters on ~$/.test(l)) {
    const effects: Effect[] = [{ k: 'fractal', n: 0, charge: true }];
    triggers.push({ on: 'etb', effects }, firstX([...effects]));
  }
  // Every spell with {X}
  else if (/^Whenever you cast a spell with \{X\} in its mana cost, put two charge counters on ~$/.test(l)) triggers.push({ on: 'cast', filter: X_SPELL, effects: [{ k: 'charge', n: 2, self: true }] });
  else if (/^Whenever you cast a permanent spell with a mana cost that contains \{X\}, double the value of X$/.test(l)) triggers.push({ on: 'cast', filter: { hasX: true, typeAny: ['creature', 'artifact', 'enchantment', 'planeswalker'] }, effects: [{ k: 'doubleX' }] });
  else if (/^Whenever you cast an instant or sorcery spell or activate an ability, if that spell's mana cost or that ability's activation cost contains \{X\}, copy that spell or ability\. You may choose new targets for the copy$/.test(l))
    triggers.push({ on: 'cast', filter: { hasX: true, typeAny: ['instant', 'sorcery'] }, effects: [{ k: 'copySpell' }] }, { on: 'youActivateX', effects: [{ k: 'copyAbility' }] });

  // What they enter with, and what that gives
  else if (/^~ enters with twice X \+1\/\+1 counters on (?:it|him|her)$/.test(l)) def.xCounters = 2;
  else if (/^~ enters with X study counters on it$/.test(l)) def.entersCharge = 'x';
  else if (/^When ~ enters, destroy up to one target artifact or enchantment with mana value X or less\. If X is 5 or more, you draw a card\. If X is 10 or more, double the number of \+1\/\+1 counters on any number of other target creatures$/.test(l))
    triggers.push({ on: 'etb', xPaid: true, target: 'artifactOrEnchantment', targetFilter: { maxMvX: true }, mayTarget: true, restOnDecline: 1, effects: [{ k: 'destroy' }, { k: 'ifX', min: 5, then: [{ k: 'draw', n: 1 }], otherwise: [] }, { k: 'ifX', min: 10, then: [{ k: 'oozeDouble' }], otherwise: [] }] });
  else if (/^When ~ enters, create half X Food tokens, rounded up$/.test(l)) triggers.push({ on: 'etb', xPaid: true, effects: [{ k: 'food', n: 0, byX: 1, half: 'up' }] });
  else if (/^When ~ enters, create a 0\/0 green and blue Fractal creature token\. Put X \+1\/\+1 counters on it and attach ~ to it$/.test(l)) triggers.push({ on: 'etb', xPaid: true, effects: [{ ...FRACTAL_X, attach: true } as Effect] });
  else if (/^When you cast ~, you gain half X life and draw half X cards\. Round down each time$/.test(l)) triggers.push({ on: 'cast', castSelf: true, xSpell: 'x', effects: [{ k: 'gain', n: 0, byX: 1, half: 'down' }, { k: 'draw', n: 0, byX: 1, half: 'down' }] });

  // +1/+1 counters
  else if (/^If one or more \+1\/\+1 counters would be put on another creature you control, that many plus one \+1\/\+1 counters are put on it instead$/.test(l)) def.extraCounter = true;
  else if (/^If one or more \+1\/\+1 counters would be put on an artifact or creature you control, that many plus one \+1\/\+1 counters are put on it instead$/.test(l)) def.extraCounter = 'artifactOrCreature';
  else if (/^If one or more \+1\/\+1 counters would be put on a permanent you control, that many plus one \+1\/\+1 counters are put on that permanent instead$/.test(l)) def.extraCounter = 'permanent';
  else if (/^\{T\}, Remove a \+1\/\+1 counter from ~: Put a \+1\/\+1 counter on another target creature you control$/.test(l)) activated.push({ tap: true, removeCounter: true, target: 'otherOwnCreature', effects: [{ k: 'counters', n: 1 }] });
  else if (/^\{1\}\{G\}, \{T\}: Put a \+1\/\+1 counter on target artifact or creature you control\. Activate only as a sorcery$/.test(l)) activated.push({ tap: true, mana: cost(1, { G: 1 }), sorcery: true, target: 'ownPermanent', targetFilter: { or: [{ type: 'creature' }, { artifact: true }] }, effects: [{ k: 'counters', n: 1 }] });
  else if (/^At the beginning of your upkeep, double the number of \+1\/\+1 counters on ~$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'doublePlus' }] });
  else if (/^When ~ enters, double the number of \+1\/\+1 counters on target creature you control$/.test(l)) triggers.push({ on: 'etb', target: 'ownCreature', effects: [{ k: 'doublePlus', target: true }] });
  else if (/^Whenever equipped creature attacks, double the number of \+1\/\+1 counters on it$/.test(l)) triggers.push({ on: 'equippedAttacks', effects: [{ k: 'doublePlus', host: true }] });
  else if (/^~ has trample as long as it has ten or more \+1\/\+1 counters on it$/.test(l)) def.keywordsAt = { counters: 10, keywords: ['trample'] };
  else if (/^Creatures you control with counters on them have trample$/.test(l)) (def.anthems ??= []).push({ power: 0, toughness: 0, filter: { counters: 'any' }, keywords: ['trample'] });
  else if (/^At the beginning of your upkeep, if ~ has one or more \+1\/\+1 counters on it, you may remove a \+1\/\+1 counter from it\. If you do, draw a card$/.test(l)) triggers.push({ on: 'upkeep', cond: { plusOn: true }, effects: [{ k: 'counterForCard', may: true }] });
  else if (/^\{T\}: Put a \+1\/\+1 counter on each green creature that entered this turn$/.test(l)) activated.push({ tap: true, effects: [{ k: 'countersEach', n: 1, all: true, filter: { type: 'creature', color: 'G', enteredThisTurn: true } }] });
  else if ((m = /^When ~ dies, (create a number of tapped Treasure tokens equal to its power|you gain life and draw cards equal to its power)$/.exec(l)))
    triggers.push({ on: 'dies', lastKnown: 'power', effects: /Treasure/.test(m[1] as string) ? [{ k: 'treasuresTapped', n: 0, byX: 1 }] : [{ k: 'gain', n: 0, byX: 1 }, { k: 'draw', n: 0, byX: 1 }] });
  else if (/^When ~ dies, create a 1\/1 colorless Thopter artifact creature token with flying for each \+1\/\+1 counter on ~$/.test(l)) triggers.push({ on: 'dies', lastKnown: 'counters', effects: [{ k: 'token', n: 0, nX: true, power: 1, toughness: 1, name: 'Thopter', artifact: true, colors: [], keywords: ['flying'] }] });

  // Combat
  else if (/^Skulk$/.test(l)) def.keywords = [...(def.keywords ?? []), 'notByGreater'];
  else if (/^Creatures with power less than ~'s power can't block it$/.test(l)) def.keywords = [...(def.keywords ?? []), 'notByLesser'];
  else if (/^Reach, trample, protection from multicolored$/.test(l)) {
    def.keywords = [...(def.keywords ?? []), 'reach', 'trample'];
    def.protectMulti = true;
  } else if (/^Whenever one or more creatures you control with base power 0 deal combat damage to a player, create a 0\/0 green and blue Fractal creature token\. Put a number of \+1\/\+1 counters on it equal to the damage dealt$/.test(l)) triggers.push({ on: 'combatDamage', filter: { type: 'creature', basePower: 0 }, once: true, sumDamage: true, effects: [FRACTAL_X] });
  else if (/^Whenever one or more creatures you control deal combat damage to a player, ~ becomes prepared$/.test(l)) triggers.push({ on: 'combatDamage', filter: { type: 'creature' }, once: true, effects: [{ k: 'prepare' }] });
  else if (/^Whenever ~ attacks, you may sacrifice a Food\. If you do, draw a card$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'sacOneThen', filter: { subtype: 'Food' }, may: 'all' }, { k: 'draw', n: 1 }] });
  else if (/^Whenever ~ attacks, you may have the base power and toughness of other creatures you control become equal to ~'s power and toughness until end of turn$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'tanazir', may: true }] });

  // End step and magecraft
  else if (/^At the beginning of your end step, put a \+1\/\+1 counter on target creature you control\. Then if that creature has power 7 or greater, ~ becomes prepared$/.test(l)) triggers.push({ on: 'endStep', target: 'ownCreature', effects: [{ k: 'counters', n: 1 }, { k: 'prepareIf', power: 7 }] });
  else if (/^At the beginning of your end step, if a land entered the battlefield under your control this turn and you control a prime number of lands, create Primo, the Indivisible, a legendary 0\/0 green and blue Fractal creature token, then put that many \+1\/\+1 counters on it$/.test(l)) triggers.push({ on: 'endStep', cond: { landIn: true, primeLands: true }, effects: [{ k: 'fractal', n: 0, lands: true, name: 'Primo, the Indivisible' }] });
  else if (/^Whenever you cast or copy an instant or sorcery spell, create a 0\/0 green and blue Fractal creature token\. Put X \+1\/\+1 counters on it, where X is that spell's mana value$/.test(l)) triggers.push({ on: 'cast', filter: { typeAny: ['instant', 'sorcery'] }, magecraft: true, xSpell: 'mv', effects: [FRACTAL_X] });
  else if (/^Whenever you cast or copy an instant or sorcery spell, look at the top three cards of your library\. You may reveal a land card from among them and put that card into your hand\. Put the rest on the bottom of your library in any order$/.test(l)) triggers.push({ on: 'cast', filter: { typeAny: ['instant', 'sorcery'] }, magecraft: true, effects: [{ k: 'lookTakeAny', n: 3, filter: LAND, anyOrder: true }] });
  else if (/^At the beginning of your upkeep, if ~ has no charge counters on it, return it to its owner's hand$/.test(l)) triggers.push({ on: 'upkeep', cond: { noCharge: true }, effects: [{ k: 'bounceSelf' }] });

  // Activated abilities
  else if (/^\{3\}\{U\}: Target creature token can't be blocked this turn$/.test(l)) activated.push({ tap: false, mana: cost(3, { U: 1 }), target: 'creature', targetFilter: { token: true }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] }] });
  else if (/^\{G\}\{U\}, \{T\}: You may cast spells this turn as though they had flash$/.test(l)) activated.push({ tap: true, mana: cost(0, { G: 1, U: 1 }), effects: [{ k: 'flashTurn' }] });
  else if (/^\{1\}, \{T\}: You may put a land card from your hand onto the battlefield tapped$/.test(l)) activated.push({ tap: true, mana: cost(1), effects: [{ k: 'putHandUpTo', filter: LAND, tapped: true }] });
  else if (/^\{4\}, \{T\}: Draw a card\. If you control eight or more lands, draw two cards instead$/.test(l)) activated.push({ tap: true, mana: cost(4), effects: [{ k: 'drawLands', at: 8 }] });

  // Mana
  else if (/^\{T\}: Add \{C\}\{C\}\. When you next cast a spell with \{X\} in its mana cost this turn, you draw a card and gain half X life, rounded down$/.test(l)) out.setMana({ colors: [], amount: 2, nextX: true });
  else if (/^\{T\}: Add one mana of any color$/.test(l) && /^\{T\}: Add \{C\} for each charge counter on ~\. Spend this mana only on costs that contain \{X\}/.test(out.next ?? '')) out.setMana({ colors: [], any: true, amount: 1, xCharge: true });
  else if (/^\{T\}: Add \{C\} for each charge counter on ~\. Spend this mana only on costs that contain \{X\}$/.test(l)) return true;
  else if (/^Remove a charge counter from ~: Add one mana of any color\. Activate only once each turn$/.test(l)) out.setMana({ colors: [], any: true, amount: 1, noTap: true });
  else if (/^\{T\}: Add \{G\}\{U\}\. Spend this mana only to cast spells with mana value 5 or greater or spells with \{X\} in their mana costs$/.test(l)) out.setMana({ colors: ['G', 'U'], amount: 2, pair: true, only: { or: [{ minMv: 5 }, { hasX: true }] } });
  else return false;
  return true;
}
