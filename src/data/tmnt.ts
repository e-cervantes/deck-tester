import type { Ability, CardFilter, Color, Cost, Effect, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';

/** Cards of the Teenage Mutant Ninja Turtles Commander deck (Turtle Power!, 2026). */

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const CREATURES: CardFilter = { type: 'creature' };
const NINJA_TURTLE: CardFilter = { subtypeAny: ['Ninja', 'Turtle'] };
const HALF_SHELL: CardFilter = { subtypeAny: ['Mutant', 'Ninja', 'Turtle'] };
const DIED: CardFilter = { diedThisTurn: true };
/** A nontoken creature: what Splinter, Rat King and Tokka & Rahzar watch leave. */
const REAL_CREATURE: CardFilter = { type: 'creature', nontoken: true };
const MUTAGEN: Effect = { k: 'mutagen', n: 1 };
const FOOD: Effect = { k: 'food', n: 1 };
const UNBLOCKABLE: Effect = { k: 'pump', power: 0, toughness: 0, keywords: ['unblockable'] };
const RAT: Effect = { k: 'token', n: 1, power: 1, toughness: 1, name: 'Rat', colors: ['B'] };
const COLOR_WORDS: Record<string, Color> = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

type Compiled = { target?: TargetSpec; targetFilter?: CardFilter; extraTargets?: Ability['extraTargets']; perOppTargets?: Ability['perOppTargets']; effects: Effect[] };

/** Effect texts of the deck that are used inside modes, triggers and activated abilities. */
export function tmntEffect(text: string): Compiled | null {
  const t = text.trim().replace(/\.$/, '').replace(/^(?:Jump Kick|Dash Attack|Foot Toss) — /, '');
  if (/^create a Mutagen token$/i.test(t)) return { effects: [MUTAGEN] };
  // Special Move
  if (/^Jump Kick — Destroy target artifact\.?$/.test(text.trim())) return { target: 'artifact', effects: [{ k: 'destroy' }] };
  if (/^Put two \+1\/\+1 counters on target attacking or blocking creature you control$/.test(t)) return { target: 'ownCreature', targetFilter: { inCombat: true }, effects: [{ k: 'counters', n: 2 }] };
  if (/^Target creature you control deals damage equal to its power to any other target\. Then sacrifice it$/.test(t)) return { target: 'ownCreature', extraTargets: [{ target: 'any', kind: 'target creature, player or planeswalker (another one)', friendly: false, other: -1 }], effects: [{ k: 'toss', pick: 0 }] };
  // Spells
  if (/^Choose up to four target creature cards in your graveyard that were put there from the battlefield this turn\. Return them to the battlefield$/.test(t))
    return { extraTargets: Array.from({ length: 4 }, () => ({ target: 'graveyardCreature' as const, targetFilter: DIED, kind: 'target creature card that died this turn' as const, friendly: true, upTo: true, distinct: true })), effects: [{ k: 'returnPicks' }] };
  if (/^Target player draws X cards\. Create a token that's a copy of up to one target creature with mana value X or less$/.test(t))
    return { target: 'player', extraTargets: [{ target: 'creature', targetFilter: { maxMvX: true }, kind: 'target creature to copy', friendly: true, upTo: true }], effects: [{ k: 'modeTarget', pick: -1, n: 1 }, { k: 'draw', n: 0, byX: 1, who: 'target' }, { k: 'modeTarget', pick: 0, n: 1 }, { k: 'copyToken', mods: {} }] };
  if (/^~ deals 1 damage to target creature\. Then destroy each creature you don't control that was dealt damage this turn$/.test(t)) return { target: 'creature', effects: [{ k: 'damage', n: 1 }, { k: 'destroyDamaged' }] };
  if (/^Goad all creatures your opponents control$/.test(t)) return { effects: [{ k: 'goadAll' }] };
  if (/^For each opponent, choose up to one target creature that player controls\. ~ deals X damage to each of those creatures\. You create a Mutagen token for each creature dealt damage this way$/.test(t)) return { perOppTargets: { target: 'creature', what: 'creature' }, effects: [{ k: 'shellshock', n: 0, byX: 1 }] };
  if (/^Put a flying counter on target creature you control\. Until end of turn, it has base power and toughness 5\/5$/.test(t)) return { target: 'ownCreature', effects: [{ k: 'doubleJump' }] };
  if (/^Return each creature without a \+1\/\+1 counter on it to its owner's hand$/.test(t)) return { effects: [{ k: 'bounceNoPlus' }] };
  if (/^Destroy target permanent an opponent controls\. Its controller may search their library for a basic land card, put it onto the battlefield, then shuffle$/.test(t)) return { target: 'permanent', targetFilter: { notYours: true }, effects: [{ k: 'ramp', n: 1, tapped: false, forTarget: true }, { k: 'destroy' }] };
  if (/^Draw three cards\. You may put a land card from your hand onto the battlefield tapped$/.test(t)) return { effects: [{ k: 'draw', n: 3 }, { k: 'putHandUpTo', filter: { type: 'land' }, tapped: true }] };
  return null;
}

/** True when the line is understood. `next` is the line after it. */
export function tmntLine(line: string, out: LineOut & { next?: string }): boolean {
  const { def, triggers, activated } = out;
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;

  // Squad and replicate: paid any number of times as the spell is cast.
  if ((m = /^(Squad|Replicate) ((?:\{[^}]+\})+)$/.exec(l))) {
    const c = cost(0);
    for (const [, x] of (m[2] as string).matchAll(/\{([^}]+)\}/g)) {
      if (/^\d+$/.test(x as string)) c.generic += Number(x);
      else if (/^[WUBRG]$/.test(x as string)) c[x as Color] = (c[x as Color] ?? 0) + 1;
      else return false;
    }
    const kind = m[1] === 'Squad' ? 'squad' as const : 'replicate' as const;
    def.paidTimes = { kind, cost: c };
    def.xCost = true;
    triggers.push(kind === 'squad' ? { on: 'etb', effects: [{ k: 'squad' }] } : { on: 'cast', castSelf: true, effects: [{ k: 'copySpell', nX: true }] });
  }

  // The commander and its partners
  else if (/^Whenever one or more Mutants, Ninjas, and\/or Turtles you control deal combat damage to a player, put a \+1\/\+1 counter on each of those creatures and draw a card$/.test(l)) triggers.push({ on: 'combatDamage', once: true, collect: true, filter: HALF_SHELL, effects: [{ k: 'countersCards', n: 1 }, { k: 'draw', n: 1 }] });
  else if (/^Whenever a token you control enters, you may put a \+1\/\+1 counter on each creature you control\. Do this only once each turn$/.test(l)) triggers.push({ on: 'permanentEtb', filter: { token: true }, includeSelf: true, effects: [{ k: 'countersEach', n: 1, filter: CREATURES, may: true, once: true }] });
  else if (/^\{W\}\{U\}\{B\}\{R\}\{G\}: Creatures you control gain menace, trample, and lifelink until end of turn$/.test(l)) activated.push({ tap: false, mana: cost(0, { W: 1, U: 1, B: 1, R: 1, G: 1 }), effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['menace', 'trample', 'lifelink'] }] });
  else if (/^If one or more tokens would be created under your control, those tokens plus a Mutagen token are created instead$/.test(l)) def.mutagenWithTokens = true;
  else if ((m = /^Whenever ~ or another nontoken creature you control leaves the battlefield, create (a Mutagen token|a 1\/1 black Rat creature token)$/.exec(l))) triggers.push({ on: 'permLeaves', filter: REAL_CREATURE, includeSelf: true, effects: [m[1] === 'a Mutagen token' ? MUTAGEN : RAT] });
  else if (/^Double all damage that creatures you control with counters on them would deal$/.test(l)) def.counterDamageDouble = true;
  else if (/^At the beginning of your second main phase, if you attacked this turn, put a \+1\/\+1 counter on target creature and create a Food token$/.test(l)) triggers.push({ on: 'secondMain', cond: { attacked: true }, target: 'creature', effects: [{ k: 'counters', n: 1 }, FOOD] });

  // Creatures
  else if (/^Whenever you attack, for each opponent, create a 1\/1 black Ninja creature token that's tapped and attacking that player$/.test(l)) triggers.push({ on: 'youAttack', effects: [{ k: 'ninjaEach' }] });
  else if (/^Whenever a Mutant, Ninja, or Turtle you control enters, investigate$/.test(l)) triggers.push({ on: 'permanentEtb', filter: HALF_SHELL, includeSelf: true, effects: [{ k: 'investigate', n: 1 }] });
  else if ((m = /^(When ~ enters|Whenever ~ attacks), each creature you control with a counter on it gains flying until end of turn$/.exec(l))) triggers.push({ on: /enters/.test(m[1] as string) ? 'etb' : 'attacks', effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['flying'], filter: { counters: 'any' } }] });
  else if (/^At the beginning of combat on your turn, ~ becomes a copy of up to one other target creature you control, except her name is ~ and she has this ability\. Then put a \+1\/\+1 counter on her$/.test(l)) triggers.push({ on: 'combatStart', target: 'otherOwnCreature', mayTarget: true, restOnDecline: 1, effects: [{ k: 'irma' }, { k: 'countersSelf', n: 1 }] });
  else if (/^If a player drawing a card causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time$/.test(l)) def.drawDouble = true;
  else if (/^Whenever a player draws their second card each turn, put a \+1\/\+1 counter on ~$/.test(l)) {
    triggers.push({ on: 'youDraw', cond: { secondDraw: true }, effects: [{ k: 'countersSelf', n: 1 }] });
    triggers.push({ on: 'oppDraw', cond: { theirSecondDraw: true }, effects: [{ k: 'countersSelf', n: 1 }] });
  } else if (/^Whenever a creature you control with a counter on it deals combat damage to a player, draw a card$/.test(l)) triggers.push({ on: 'combatDamage', filter: { type: 'creature', counters: 'any' }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^Whenever ~ deals combat damage to a player, you may draw X cards, where X is the number of counters on ~\. If you do, you lose X life$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'drawPerCounter', may: true }] });
  else if (/^When ~ enters, put two \+1\/\+1 counters on target creature\. When you do, destroy up to one target creature with mana value less than or equal to the number of counters among permanents you control$/.test(l)) triggers.push({ on: 'etb', target: 'creature', effects: [{ k: 'counters', n: 2 }, { k: 'pizzasaur' }] });
  else if (/^\{2\}, Sacrifice a token: Draw a card$/.test(l)) activated.push({ tap: false, mana: cost(2), sacCreature: { filter: { token: true }, other: false, permanent: true }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^Whenever ~ attacks a player, for each other opponent, create a token that's a copy of ~ tapped and attacking that player, except it isn't legendary\. Sacrifice those tokens at end of combat$/.test(l)) triggers.push({ on: 'attacks', cond: { attacksPlayer: true }, effects: [{ k: 'shredderCopies' }] });
  else if (/^Whenever ~ deals combat damage to a player, that player loses half their life, rounded up$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'loseHalf' }] });
  else if (/^Whenever ~ attacks, put a \+1\/\+1 counter on target attacking creature$/.test(l)) triggers.push({ on: 'attacks', target: 'attackingCreature', effects: [{ k: 'counters', n: 1 }] });
  else if (/^Whenever you put one or more \+1\/\+1 counters on a creature you control, ~ deals that much damage to target opponent$/.test(l)) triggers.push({ on: 'youCounterCreature', filter: { yours: true }, xGained: true, target: 'opponent', effects: [{ k: 'damage', n: 0, byX: 1 }] });
  else if (/^When ~ enters, until end of turn, whenever another creature dies, ~ deals 1 damage to each non-Wall creature$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'seaweed' }] });
  else if (/^\{2\}\{R\}, \{T\}, Sacrifice an artifact: Create a token that's a copy of another target creature you control, except it isn't legendary\. It gains haste\. Sacrifice it at the beginning of the next end step$/.test(l)) activated.push({ tap: true, mana: cost(2, { R: 1 }), sacCreature: { filter: { artifact: true }, other: false, permanent: true }, target: 'otherOwnCreature', effects: [{ k: 'copyToken', mods: { nonLegendary: true }, haste: true, sacEnd: true }] });
  else if (/^Whenever another nontoken creature you control leaves the battlefield, put a \+1\/\+1 counter on ~ and create a Treasure token\. This ability triggers only once each turn$/.test(l)) triggers.push({ on: 'permLeaves', filter: REAL_CREATURE, oncePerTurn: true, effects: [{ k: 'countersSelf', n: 1 }, { k: 'treasure', n: 1 }] });
  else if (/^Whenever ~ attacks, put two \+1\/\+1 counters on each creature you control$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'countersEach', n: 2, filter: CREATURES }] });
  else if (/^Whenever ~ attacks, double the number of \+1\/\+1 counters on it$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'doublePlus' }] });
  else if (/^When ~ dies, create a number of 1\/1 colorless Robot artifact creature tokens equal to the number of \+1\/\+1 counters on ~$/.test(l)) triggers.push({ on: 'dies', lastKnown: 'counters', effects: [{ k: 'token', n: 0, nX: true, power: 1, toughness: 1, name: 'Robot', artifact: true, colors: [] }] });
  else if (/^Whenever ~ deals combat damage to a player, mill four cards\. You may put a permanent card from among them onto the battlefield$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'millTake', n: 4, filter: { typeAny: ['land', 'creature', 'artifact', 'enchantment', 'planeswalker'] }, field: true }] });
  else if (/^Whenever ~ deals combat damage to a player, create a Mutagen token$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [MUTAGEN] });
  else if (/^At the beginning of your end step, put a \+1\/\+1 counter on each Ooze you control$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'countersEach', n: 1, filter: { subtype: 'Ooze' } }] });
  else if (/^If damage would be dealt to another creature you control, prevent that damage\. Put a \+1\/\+1 counter on that creature for each 1 damage prevented this way$/.test(l)) def.vigor = true;
  else if (/^When ~ is put into a graveyard from anywhere, shuffle it into its owner's library$/.test(l)) def.graveyardTuck = true;
  else if (/^When ~ enters, choose one —$/.test(l) && /^• Double the number of \+1\/\+1 counters on ~\./.test(out.next ?? '')) triggers.push({ on: 'etb', effects: [{ k: 'pickOne', options: [[{ k: 'doublePlus' }], [{ k: 'fightTarget' }]], targets: [null, { target: 'opponentCreature' }] }] });
  else if (/^• Double the number of \+1\/\+1 counters on ~$/.test(l)) return true;
  else if (/^• ~ fights target creature you don't control$/.test(l)) return true;
  else if (/^If one or more \+1\/\+1 counters would be put on a creature you control, twice that many \+1\/\+1 counters are put on it instead$/.test(l)) def.counterDouble = true;
  else if (/^Whenever another creature you control enters, choose one that hasn't been chosen this turn$/.test(l.replace(/ —$/, '')) && /^• Put a \+1\/\+1 counter on ~\./.test(out.next ?? '')) triggers.push({ on: 'creatureEtb', effects: [{ k: 'pickOne', unused: true, eachTurn: true, options: [[{ k: 'countersSelf', n: 1 }], [FOOD], [{ k: 'scry', n: 1 }]] }] });
  else if (def.name === 'Lita, Little Orphan Amphibian' && /^• (?:Put a \+1\/\+1 counter on ~|Create a Food token|Scry 1)$/.test(l)) return true;
  else if (/^\{T\}: Add X mana of any one color, where X is ~'s power$/.test(l)) out.setMana({ colors: [], any: true, amount: 1, perPower: true });

  // Artifacts and enchantments
  else if (/^When ~ enters, create a 1\/1 black Ninja creature token, then attach ~ to it$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'attachToken', name: 'Ninja', power: 1, toughness: 1, colors: ['B'] }] });
  else if (/^Whenever equipped creature deals combat damage to a player, you may sacrifice it\. If you do, draw cards equal to its power$/.test(l)) triggers.push({ on: 'combatDamage', equippedHost: true, effects: [{ k: 'sacHostDraw', may: true }] });
  else if (/^~ costs \{2\} less to cast if a player's life total is less than or equal to half their starting life total$/.test(l)) def.selfReduceIf = { halfLife: true, n: 2 };
  else if (/^At the beginning of your end step, draw a card if you control a creature with the greatest power among creatures on the battlefield$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'highScore' }] });
  else if (/^When ~ enters, put a \+1\/\+1 counter on enchanted creature$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'countersHost', n: 1 }] });
  else if (/^Enchanted creature has "Whenever ~ attacks, double the number of \+1\/\+1 counters on it\. Then if it has power 10 or greater, draw a card\."?$/.test(l)) triggers.push({ on: 'equippedAttacks', effects: [{ k: 'doublePlus', host: true, drawAt: 10 }] });
  else if (/^Foods you control have "\{T\}, Sacrifice ~: Add one mana of any color\."?$/.test(l)) def.foodMana = true;
  else if (/^At the beginning of your second main phase, create a Food token$/.test(l)) triggers.push({ on: 'secondMain', effects: [FOOD] });
  else if (/^When ~ enters, put a \+1\/\+1 counter on each of up to four target creatures$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'supportUpTo', count: 4 }] });
  else if (/^\{2\}, \{T\}, Sacrifice a token: Double the number of each kind of counter on target creature$/.test(l)) activated.push({ tap: true, mana: cost(2), sacCreature: { filter: { token: true }, other: false, permanent: true }, target: 'creature', effects: [{ k: 'doubleOn' }] });
  else if (/^Each creature you control enters with an additional \+1\/\+1 counter on it for each mana from an artifact source spent to cast it$/.test(l)) def.artifactManaCounters = true;
  else if (/^\{T\}: Add one mana of any color\. Put a pressure counter on ~$/.test(l)) out.setMana({ colors: [], any: true, amount: 1, chargeOnTap: true });
  else if (/^\{8\}, \{T\}, Sacrifice ~: It deals 20 damage to target creature\. This ability costs \{1\} less to activate for each pressure counter on ~\. Activate only as a sorcery$/.test(l)) activated.push({ tap: true, mana: cost(8), sacrifice: true, sorcery: true, reduceCharge: true, target: 'creature', effects: [{ k: 'damage', n: 20 }] });
  else if (/^\{2\}\{W\}\{U\}\{B\}\{R\}\{G\}, \{T\}, Sacrifice ~: Target player gains 3 life and draws a card\. Each of your opponents discards a card\. ~ deals 3 damage to any target\. Put three \+1\/\+1 counters on up to one target creature$/.test(l))
    activated.push({
      tap: true, mana: cost(2, { W: 1, U: 1, B: 1, R: 1, G: 1 }), sacrifice: true, target: 'player',
      extraTargets: [{ target: 'any', kind: 'target for 3 damage', friendly: false }, { target: 'creature', kind: 'target creature for three +1/+1 counters', friendly: true, upTo: true }],
      effects: [{ k: 'modeTarget', pick: -1, n: 2 }, { k: 'gainTarget', n: 3 }, { k: 'draw', n: 1, who: 'target' }, { k: 'discard', n: 1, who: 'eachOpp' }, { k: 'modeTarget', pick: 0, n: 1 }, { k: 'damage', n: 3 }, { k: 'modeTarget', pick: 1, n: 1 }, { k: 'counters', n: 3 }],
    });

  // Lands
  else if ((m = /^(~ enters tapped\. As it enters|As ~ enters), choose a color(?: other than (white|blue|black|red|green))?$/.exec(l))) {
    if (/tapped/.test(m[1] as string)) def.entersTapped = true;
    def.chooseType = 'color';
    if (m[2]) def.chooseNot = COLOR_WORDS[m[2]] as Color;
  } else if ((m = /^\{T\}: Add \{([WUBRG])\} or one mana of the chosen color$/.exec(l))) out.setMana({ colors: [m[1] as Color], amount: 1, orChosen: true });
  else if (/^\{5\}, \{T\}: Create a 1\/1 black Rat creature token for each opponent you have$/.test(l)) activated.push({ tap: true, mana: cost(5), effects: [{ ...RAT, n: 0, xFrom: { of: 'opponents' } } as Effect] });
  else if (/^\{2\}, \{T\}: Target creature you control with a counter on it gains lifelink until end of turn$/.test(l)) activated.push({ tap: true, mana: cost(2), target: 'ownCreature', targetFilter: { counters: 'any' }, effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['lifelink'] }] });
  else if (/^Whenever ~ becomes tapped, it deals 1 damage to you$/.test(l)) triggers.push({ on: 'selfTapped', effects: [{ k: 'damageYou', n: 1 }] });
  else if (def.type === 'land' && /^\{T\}: Add one mana of any color\. ~ deals 1 damage to you$/.test(l)) out.setMana({ colors: [], any: true, amount: 1, pain: true });
  else if (/^\{T\}, Sacrifice ~: Target creature with power 2 or less can't be blocked this turn$/.test(l)) activated.push({ tap: true, sacrifice: true, target: 'creature', targetFilter: { maxPower: 2 }, effects: [UNBLOCKABLE] });
  else if (/^\{T\}: Add one mana of any color\. Spend this mana only to cast a Ninja or Turtle spell$/.test(l)) out.setMana({ colors: [], amount: 1, anyFor: NINJA_TURTLE });
  else if (/^\{3\}, \{T\}: Target Ninja or Turtle can't be blocked this turn$/.test(l)) activated.push({ tap: true, mana: cost(3), target: 'creature', targetFilter: NINJA_TURTLE, effects: [UNBLOCKABLE] });
  else return false;
  return true;
}
