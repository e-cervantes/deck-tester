import type { Ability, CardDef, CardFilter, Color, Cost, Effect, Keyword, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';

/** Cards of the Reality Fracture Commander deck (Multiverse Reforged, 2026). */

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const MITE: Effect = { k: 'token', n: 1, power: 1, toughness: 1, name: 'Phyrexian Mite', artifact: true, colors: [], toxic: 1, cantBlock: true };
const SHARK: Effect = { k: 'token', n: 1, power: 0, toughness: 0, ptX: true, name: 'Shark', colors: ['U'], keywords: ['flying'] };
const NONLAND: CardFilter = { notType: 'land' };
/** The card types Serra's Emissary can name, as a player would look for them. */
const CARD_TYPE_NAMES = ['Creature', 'Artifact', 'Enchantment', 'Instant', 'Sorcery', 'Planeswalker', 'Land'];

type Compiled = { target?: TargetSpec; targetFilter?: CardFilter; extraTargets?: Ability['extraTargets']; effects: Effect[] };

/** Effect texts of the deck that are used inside modes and triggers. */
export function realityEffect(text: string): Compiled | null {
  const t = text.trim().replace(/\.$/, '');
  let m: RegExpExecArray | null;
  if ((m = /^(Draw a card\. )?Empower Jace (\d+)$/i.exec(t))) return { effects: [...(m[1] ? [{ k: 'draw', n: 1 } as Effect] : []), { k: 'empowerJace', n: Number(m[2]) }] };
  if (/^Return target spell or creature to its owner's hand$/i.test(t)) return { target: 'spellOrCreature', effects: [{ k: 'bounce' }] };
  return null;
}

/** True when the line is understood. `next` is the line after it. */
export function realityLine(line: string, out: LineOut & { next?: string }): boolean {
  const { def, triggers, activated } = out;
  const isLand = def.type === 'land';
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;
  const spell = (effects: Effect[], target?: TargetSpec, targetFilter?: CardFilter, more: Partial<NonNullable<CardDef['spell']>> = {}) => {
    def.spell = { ...(target ? { target } : {}), ...(targetFilter ? { targetFilter } : {}), ...more, effects };
  };

  // The commander
  if (/^At the beginning of combat on each opponent's turn, they may pay \{2\}\. If they don't, creatures they control can't attack (?:~|Jace)s you control this turn$/.test(l)) triggers.push({ on: 'combatStart', who: 'opp', effects: [{ k: 'jaceTax' }] });
  else if (/^\[\+1\]: Draw two cards, then put a card from your hand on the bottom of your library$/.test(l)) activated.push({ tap: false, loyalty: 1, effects: [{ k: 'draw', n: 2 }, { k: 'handToBottom' }] });
  else if (/^\[-3\]: Exile another target planeswalker or creature you control\. Reveal cards from the top of your library until you reveal a creature or planeswalker card\. Put that card onto the battlefield and the rest on the bottom of your library in a random order$/.test(l)) activated.push({ tap: false, loyalty: -3, target: 'creatureOrWalker', targetFilter: { yours: true, notSelf: true }, effects: [{ k: 'exile' }, { k: 'revealUntil', filter: { typeAny: ['creature', 'planeswalker'] } }] });

  // Creatures
  else if (/^Whenever a land you control enters, draw a card\. Then if this is the first time this ability has resolved this turn, reveal cards from the top of your library until you reveal a creature card\. Put that card onto the battlefield and the rest on the bottom of your library in a random order$/.test(l)) triggers.push({ on: 'landfall', effects: [{ k: 'draw', n: 1 }, { k: 'firstResolution' }, { k: 'revealUntil', filter: { type: 'creature' } }] });
  else if (/^~ gets \+1\/\+1 for each unspent mana you have$/.test(l)) (def.anthems ??= []).push({ power: 1, toughness: 1, self: true, perCount: { of: 'poolMana' } });
  else if (/^If you would lose unspent mana, that mana becomes colorless instead$/.test(l)) def.voidMana = true;
  else if (/^Whenever a land you control enters, add \{C\}\{C\}$/.test(l)) triggers.push({ on: 'landfall', effects: [{ k: 'addPool', mana: { C: 2 } }] });
  else if (/^When ~ enters, reveal cards from the top of your library until you reveal X creature cards, where X is the number of opponents you have\. Put those creature cards onto the battlefield, then shuffle\. They're goaded for the rest of the game\. For each of those permanents, choose a different opponent\. Each opponent gains control of the permanent for which they were chosen$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'dackGift' }] });
  else if (/^When ~ enters, destroy all tapped creatures your opponents control\. You gain 1 life for each creature destroyed this way$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'destroyAll', filter: { type: 'creature', tapped: true, notYours: true }, gainEach: 1 }] });
  else if (/^At the beginning of each end step, if you gained life this turn, create a 4\/4 white Angel creature token with flying$/.test(l)) triggers.push({ on: 'endStep', who: 'any', cond: { gainedLife: true }, effects: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Angel', colors: ['W'], keywords: ['flying'] }] });
  else if (/^Whenever ~ or another nontoken creature you control dies, return that card to the battlefield under your control at the beginning of the next end step$/.test(l)) triggers.push({ on: 'anyDies', yours: true, filter: { nontoken: true }, effects: [{ k: 'comeback' }] });
  else if ((m = /^(When ~ enters|Whenever ~ attacks), target opponent reveals cards from the top of their library until they reveal a historic permanent card\. You put that card onto the battlefield under your control and lose life equal to that permanent's mana value\. That player puts the rest of the revealed cards on the bottom of their library in a random order$/.exec(l))) triggers.push({ on: m[1]!.endsWith('attacks') ? 'attacks' : 'etb', target: 'opponent', effects: [{ k: 'jhoira' }] });
  else if (/^When ~ enters, choose one —$/.test(l) && /^• Copy target instant or sorcery spell an opponent controls twice\./.test(out.next ?? ''))
    triggers.push({
      on: 'etb',
      effects: [{
        k: 'pickOne',
        options: [[{ k: 'copyTargetSpell', n: 2 }], [{ k: 'copyToken', mods: { addKeywords: ['haste'] }, copies: 2, sacEnd: true }]],
        targets: [{ target: 'opponentInstantSpell' }, { target: 'permanent', targetFilter: { notYours: true } }],
      }],
    });
  else if (/^• Copy target instant or sorcery spell an opponent controls twice\. You may choose new targets for the copies$/.test(l)) return true;
  else if (/^• Create two tokens that are copies of target permanent an opponent controls\. They gain haste\. At the beginning of the next end step, sacrifice them$/.test(l)) return true;
  else if (/^Whenever you gain life, you may pay that much life\. If you do, draw that many cards$/.test(l)) triggers.push({ on: 'youGainLife', xGained: true, effects: [{ k: 'payLifeDraw', may: true }] });
  else if (/^Whenever one or more creatures deal combat damage to you while you're the monarch, tap those creatures and put a stun counter on each of them$/.test(l)) triggers.push({ on: 'monarchHit', effects: [{ k: 'tapStunCards' }] });
  else if ((m = /^As long as ~ is in the command zone or on the battlefield, other ([A-Z][a-z]+) spells you cast cost \{(\d+)\} less to cast$/.exec(l))) def.eminence = { filter: { subtype: m[1] as string }, n: Number(m[2]) };
  else if (/^Whenever one or more Sphinxes you control attack, each player mills that many cards\. For each player, you may cast a card that player milled this way without paying its mana cost$/.test(l)) triggers.push({ on: 'youAttack', cond: { attackerMatch: { subtype: 'Sphinx' } }, xAttackers: { subtype: 'Sphinx' }, effects: [{ k: 'urMill' }] });
  else if (/^Creatures you control can't have -1\/-1 counters put on them$/.test(l)) def.noMinusCounters = true;
  else if (/^At the beginning of each upkeep, if you're the monarch, create a (?:~|Ginger)brute token$/.test(l)) triggers.push({ on: 'upkeep', who: 'any', cond: { monarch: true }, effects: [{ k: 'gingerbrute' }] });
  else if (/^Whenever ~ attacks, draw a card for each artifact you control$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'draw', n: 0, xFrom: { of: 'permanents', filter: { artifact: true } } }] });
  else if (/^Flying, trample, protection from white and from blue$/.test(l)) {
    def.keywords = [...new Set<Keyword>([...(def.keywords ?? []), 'flying', 'trample'])];
    def.protection = ['W', 'U'];
  } else if (/^Morph \{3\}\{R\}\{R\}\{R\}$/.test(l)) def.morph = cost(3, { R: 3 });
  else if (/^As ~ enters, choose a card type$/.test(l)) def.chooseMode = CARD_TYPE_NAMES;
  else if (/^You and creatures you control have protection from the chosen card type$/.test(l)) def.typeWard = true;
  else if (/^Your opponents can't gain life$/.test(l)) def.oppsNoGain = true;
  else if (/^At the beginning of each end step, each opponent loses life equal to the life that player lost this turn$/.test(l)) triggers.push({ on: 'endStep', who: 'any', effects: [{ k: 'lossAgain' }] });
  else if ((m = /^(When ~ enters|Whenever ~ attacks), target opponent sacrifices a creature or planeswalker of their choice, discards a card, and loses 3 life\. You draw a card and gain 3 life$/.exec(l))) triggers.push({ on: m[1]!.endsWith('attacks') ? 'attacks' : 'etb', target: 'opponent', effects: [{ k: 'targetSacrifices', types: ['creature', 'planeswalker'] }, { k: 'discard', n: 1, who: 'target' }, { k: 'lose', n: 3, who: 'target' }, { k: 'draw', n: 1 }, { k: 'gain', n: 3 }] });

  // Planeswalkers, enchantments and artifacts
  else if (/^\[-7\]: You get an emblem with "Creatures you control get \+2\/\+2 and have flying\."$/.test(l)) activated.push({ tap: false, loyalty: -7, effects: [{ k: 'emblem', name: 'elspeth' }] });
  else if (/^Impending 4—\{2\}\{W\}\{W\}$/.test(l)) {
    def.altCost = { mana: cost(2, { W: 2 }), impending: 4 };
    triggers.push({ on: 'endStep', cond: { charge: 1 }, effects: [{ k: 'impendingTick' }] });
  } else if (/^At the beginning of your upkeep, you lose 1 life and create a 1\/1 colorless Phyrexian Mite artifact creature token with toxic 1 and "This token can't block\."$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'lose', n: 1, who: 'you' }, MITE] });
  else if (/^As long as an opponent has three or more poison counters, creatures you control with toxic have lifelink$/.test(l)) (def.anthems ??= []).push({ power: 0, toughness: 0, filter: { toxic: true }, keywords: ['lifelink'], cond: { corrupted: true } });
  else if (/^Whenever you cast a noncreature spell, create an X\/X blue Shark creature token with flying, where X is that spell's mana value$/.test(l)) triggers.push({ on: 'cast', filter: { notType: 'creature' }, xSpell: 'mv', effects: [SHARK] });
  else if (def.name === 'Shark Typhoon' && /^When you cycle ~, create an X\/X blue Shark creature token with flying$/.test(l)) activated.push({ mana: cost(1, { U: 1 }), xCost: true, tap: false, fromHand: true, cycling: true, effects: [SHARK, { k: 'draw', n: 1 }] });
  else if ((m = /^At the beginning of your upkeep, you lose 1 life and amass Zombies (\d+)$/.exec(l))) triggers.push({ on: 'upkeep', effects: [{ k: 'lose', n: 1, who: 'you' }, { k: 'amass', n: Number(m[1]), subtype: 'Zombie' }] });
  else if (/^Whenever a Zombie token you control with power 6 or greater attacks, it gains lifelink until end of turn$/.test(l)) triggers.push({ on: 'creatureAttacks', filter: { subtype: 'Zombie', token: true, minPower: 6 }, effects: [{ k: 'subjectKeywords', keywords: ['lifelink'] }] });
  else if (/^As ~ enters, choose Mardu or Jeskai$/.test(l)) def.chooseMode = ['Mardu', 'Jeskai'];
  else if (/^• Mardu — If a creature attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time$/.test(l)) def.attackDouble = 'Mardu';
  else if (/^• Jeskai — At the beginning of your upkeep, create a 1\/1 red Goblin creature token\. It gains lifelink and haste until end of turn$/.test(l)) triggers.push({ on: 'upkeep', cond: { chosen: 'Jeskai' }, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Goblin', colors: ['R'], tempKeywords: ['lifelink', 'haste'] }] });
  else if (/^\{2\}\{U\}, \{T\}: Put target creature on the bottom of its owner's library\. That creature's controller reveals cards from the top of their library until they reveal a creature card\. The player puts that card onto the battlefield and the rest on the bottom of their library in any order\. Activate only as a sorcery$/.test(l)) activated.push({ tap: true, mana: cost(2, { U: 1 }), sorcery: true, target: 'creature', effects: [{ k: 'proteus' }] });
  else if (/^When ~ enters, the owner of up to one other target nonland permanent puts it on their choice of the top or bottom of their library$/.test(l)) triggers.push({ on: 'etb', target: 'permanent', targetFilter: { ...NONLAND, notSelf: true }, mayTarget: true, effects: [{ k: 'detour' }] });
  else if ((m = /^Whenever you cast your first noncreature spell each turn, empower Jace (\d+)$/.exec(l))) triggers.push({ on: 'cast', filter: { notType: 'creature' }, firstNoncreature: true, effects: [{ k: 'empowerJace', n: Number(m[1]) }] });

  // Lands
  else if (isLand && /^\{T\}: Add one mana of any type that a land you control could produce$/.test(l)) out.setMana({ colors: [], amount: 1, ownLandColors: true, needsLand: true });
  else if (isLand && /^\{1\}\{R\}, \{T\}: Create a 0\/1 red Kobold creature token named Kobolds of (?:~|Kher Keep)$/.test(l)) activated.push({ tap: true, mana: cost(1, { R: 1 }), effects: [{ k: 'token', n: 1, power: 0, toughness: 1, name: 'Kobolds of Kher Keep', subtypes: ['Kobold'], colors: ['R'] }] });
  else if (isLand && /^\{1\}\{W\}\{U\}: Until end of turn, ~ becomes a 2\/3 white and blue Bird creature with flying\. It's still a land$/.test(l)) activated.push({ tap: false, mana: cost(1, { W: 1, U: 1 }), effects: [{ k: 'animate', power: 2, toughness: 3, types: ['Bird'], colors: ['W', 'U'], keywords: ['flying'] }] });
  else if (/^Whenever ~ attacks, create a Map token$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'map' }] });

  // Instants and sorceries
  else if (isSpell && /^Choose target opponent\. Until that player's next turn, they gain protection from everything and their life total can't change\. All nonland permanents they control phase out$/.test(l)) spell([{ k: 'reproach' }], 'opponent');
  else if (isSpell && /^If you control a commander, you may cast ~ without paying its mana cost$/.test(l)) def.altCost = { mana: cost(0), commander: true };
  else if (isSpell && /^Create X 1\/1 white Warrior creature tokens$/.test(l)) spell([{ k: 'token', n: 0, nX: true, power: 1, toughness: 1, name: 'Warrior', colors: ['W'] }]);
  else if (isSpell && /^Exile all creatures\. Incubate X, where X is the number of creatures exiled this way$/.test(l)) spell([{ k: 'sunfall' }]);
  else if (isSpell && /^You gain X life\. Create X 1\/1 colorless Phyrexian Mite artifact creature tokens with toxic 1 and "This token can't block\." If X is 5 or more, destroy all other creatures$/.test(l)) spell([{ k: 'twilight' }]);
  else if (isSpell && /^Exile all creatures you control, then reveal cards from the top of your library until you reveal that many creature cards\. Put all creature cards revealed this way onto the battlefield, then shuffle the rest of the revealed cards into your library$/.test(l)) spell([{ k: 'massPolymorph' }]);
  else if (isSpell && /^Exile all creatures you control\. At the beginning of the next end step, reveal cards from the top of your library until you reveal that many creature cards, put all creature cards revealed this way onto the battlefield, then shuffle the rest of the revealed cards into your library$/.test(l)) spell([{ k: 'massPolymorph', later: true }]);
  else if (isSpell && /^Draw X cards, then discard X cards\. Create a 1\/1 white Spirit creature token with flying for each card type among cards discarded this way$/.test(l)) spell([{ k: 'occultEpiphany' }]);
  else if (isSpell && /^Destroy target nonland permanent\. Its controller creates a 1\/1 white Human creature token$/.test(l)) spell([{ k: 'tokenForTarget', power: 1, toughness: 1, name: 'Human', colors: ['W'] }, { k: 'destroy' }], 'permanent', NONLAND);
  else if (isSpell && /^Draw four cards, then put two cards from your hand on top of your library in any order$/.test(l)) spell([{ k: 'brainstorm', n: 4 }]);
  else if (isSpell && /^Reveal the top five cards of your library\. An opponent separates those cards into two piles\. Put one pile into your hand and the other into your graveyard$/.test(l)) spell([{ k: 'factOrFiction' }]);
  else return false;
  return true;
}
