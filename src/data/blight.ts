import type { Ability, CardFilter, Color, Cost, Effect, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const NUM: Record<string, number> = { a: 1, two: 2, three: 3 };
/** "a -1/-1 counter", "two -1/-1 counters". */
const COUNTERS = '(a|two|three) -1/-1 counters?';
const WITH_MINUS: CardFilter = { counters: 'minus' };
const third = (kind: string) => ({ target: 'creature' as TargetSpec, kind: `target creature for ${kind}` as `target ${string}`, friendly: false, distinct: true });

type Parsed = { target?: TargetSpec; targetFilter?: CardFilter; effects: Effect[]; mayTarget?: boolean };

/** Effect texts of Blight Curse that are used inside modes, loyalty abilities and triggers. */
export function blightEffect(text: string): Parsed | null {
  const t = text.trim().replace(/\.$/, '');
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^put ${COUNTERS} on (target creature|another target creature|target creature you control|target creature an opponent controls)$`, 'i').exec(t))) {
    const target: Record<string, TargetSpec> = { 'target creature': 'creature', 'another target creature': 'otherCreature', 'target creature you control': 'ownCreature', 'target creature an opponent controls': 'opponentCreature' };
    return { target: target[(m[2] as string).toLowerCase()] as TargetSpec, effects: [{ k: 'minus', n: NUM[(m[1] as string).toLowerCase()] as number }] };
  }
  if (/^Put a -1\/-1 counter on each creature$/i.test(t)) return { effects: [{ k: 'minusEach', n: 1 }] };
  if (/^Put a -1\/-1 counter on each other creature$/i.test(t)) return { effects: [{ k: 'minusEach', n: 1, other: true }] };
  if (/^Put a -1\/-1 counter on each nonblack creature$/i.test(t)) return { effects: [{ k: 'minusEach', n: 1, filter: { notColor: 'B' } }] };
  if (/^Put a -1\/-1 counter on each creature your opponents control$/i.test(t)) return { effects: [{ k: 'minusEach', n: 1, opp: true }] };
  if (/^Put a -1\/-1 counter on up to one target creature$/i.test(t)) return { effects: [{ k: 'minusUpTo', n: 1, count: 1 }] };
  if (/^Put a -1\/-1 counter on each of up to two target creatures$/i.test(t)) return { effects: [{ k: 'minusUpTo', n: 1, count: 2 }] };
  if (/^Destroy target creature with a -1\/-1 counter on it$/i.test(t)) return { target: 'creature', targetFilter: WITH_MINUS, effects: [{ k: 'destroy' }] };
  if (/^Return all creature cards from your graveyard to the battlefield$/i.test(t)) return { effects: [{ k: 'returnAll', filter: { type: 'creature' } }] };
  if (/^You draw a card and lose 1 life\. Proliferate$/i.test(t)) return { effects: [{ k: 'draw', n: 1 }, { k: 'lose', n: 1, who: 'you' }, { k: 'proliferate' }] };
  if (/^Target creature becomes a Treasure artifact with "\{T\}, Sacrifice (?:~|this artifact): Add one mana of any color" and loses all other card types and abilities$/i.test(t)) return { target: 'creature', effects: [{ k: 'becomeTreasure' }] };
  if (/^If target player has fewer than nine poison counters, they get a number of poison counters equal to the difference$/i.test(t)) return { target: 'player', effects: [{ k: 'poisonTo', n: 9 }] };
  if (/^Destroy target nonland permanent an opponent controls$/i.test(t)) return { target: 'opponentNonland', effects: [{ k: 'destroy' }] };
  if (/^Search your library for a Forest card, put it onto the battlefield tapped, then shuffle$/i.test(t)) return { effects: [{ k: 'ramp', n: 1, tapped: true, types: ['Forest'] }] };
  if (/^Creatures you control gain deathtouch until end of turn$/i.test(t)) return { effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['deathtouch'] }] };
  if (/^Discard up to two cards, then draw that many cards$/i.test(t)) return { effects: [{ k: 'rummageAny', max: 2 }] };
  if (/^~ deals 3 damage to target creature or planeswalker$/i.test(t)) return { target: 'creatureOrWalker', effects: [{ k: 'damage', n: 3 }] };
  if (/^Remove up to three counters from target permanent$/i.test(t)) return { target: 'permanent', effects: [{ k: 'stripUpTo', n: 3 }] };
  return null;
}

/** Spell texts of Blight Curse. */
function blightSpell(l: string): Ability | null {
  if (/^Put one, two, or three target creature cards from graveyards onto the battlefield under your control\. Each of them enters with an additional -1\/-1 counter on it$/.test(l))
    return { target: 'graveyardCreatureAny', extraTargets: Array.from({ length: 2 }, () => ({ target: 'graveyardCreatureAny' as const, kind: 'target creature card in a graveyard' as const, friendly: true, upTo: true, distinct: true })), effects: [{ k: 'raisePicks', minus: 1 }] };
  if (/^Put X -1\/-1 counters on each creature\. Shuffle ~ into its owner's library$/.test(l)) return { effects: [{ k: 'minusEach', n: 0, byX: 1 }] };
  if (/^Exile the top two cards of your library\. If (?:~|this spell)'s additional cost was paid, exile the top three cards instead\. Until the end of your next turn, you may play those cards$/.test(l)) return { effects: [{ k: 'impulse', n: 2, kickedN: 3, until: 'next' }] };
  if (/^Remove any number of counters from among permanents on the battlefield\. You draw cards and lose life equal to the number of counters removed this way$/.test(l)) return { effects: [{ k: 'stripAny' }] };
  if (/^~ deals X damage divided as you choose among any number of target creatures$/.test(l)) return { effects: [{ k: 'divide', n: 0, max: 99, any: true, ofX: true }] };
  if (/^You lose 2 life and draw two cards, then clash with an opponent\. If you win, repeat this process$/.test(l)) return { effects: [{ k: 'greed' }] };
  if (/^Put a -1\/-1 counter on target creature, two -1\/-1 counters on another target creature, and three -1\/-1 counters on a third target creature$/.test(l))
    return {
      target: 'creature',
      extraTargets: [third('two -1/-1 counters'), third('three -1/-1 counters')],
      // Each of the three goes on with its own target (608.2b).
      effects: [{ k: 'modeTarget', pick: -1, n: 1 }, { k: 'minus', n: 1 }, { k: 'modeTarget', pick: 0, n: 1 }, { k: 'minus', n: 2 }, { k: 'modeTarget', pick: 1, n: 1 }, { k: 'minus', n: 3 }],
    };
  if (/^Return target nonlegendary creature card from your graveyard to the battlefield with a -1\/-1 counter on it$/.test(l)) return { target: 'graveyardCreature', targetFilter: { nonlegendary: true }, effects: [{ k: 'reanimate', minus: 1 }] };
  return null;
}

/** Lines printed on the cards of Blight Curse (Lorwyn Eclipsed Commander, 2026). True when the line is understood. */
export function blightLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated, mana, setMana } = out;
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;
  if (/^As an additional cost to cast (?:~|this spell), you may blight 1$/.test(l)) {
    def.kicker = cost(0);
    def.kickBlight = 1;
    return true;
  }
  if (/^As an additional cost to cast (?:~|this spell), pay X life$/.test(l) && def.name === 'Fire Covenant') {
    def.xCost = true;
    def.xLife = true;
    return true;
  }
  if (isSpell) {
    const spell = blightSpell(l);
    if (!spell) return false;
    def.spell = { ...def.spell, ...spell };
    if (/Shuffle ~ into its owner's library$/.test(l)) def.resolveTo = 'library';
    return true;
  }
  const minusLine = (text: string): Parsed | null => (/-1\/-1 counter/i.test(text) ? blightEffect(text) : null);
  const add = (on: (typeof triggers)[number]['on'], p: Parsed, more: Partial<(typeof triggers)[number]> = {}) =>
    triggers.push({ on, ...more, ...(p.target ? { target: p.target } : {}), ...(p.targetFilter ? { targetFilter: p.targetFilter } : {}), effects: p.effects });
  let p: Parsed | null;

  // Keywords
  if (/^Ward—Blight (\d+)$/.test(l)) def.wardBlight = Number(l.slice(-1));
  else if (/^Wither$/.test(l)) def.keywords = [...(def.keywords ?? []), 'wither'];
  else if (/^Persist$/.test(l)) def.persist = true;
  else if (/^Exalted$/.test(l)) def.exalted = (def.exalted ?? 0) + 1;

  // -1/-1 counters being put on creatures
  else if (/^Whenever one or more -1\/-1 counters are put on a creature, draw a card if you control that creature\. If you don't control it, its controller loses 1 life$/.test(l)) triggers.push({ on: 'minusPut', effects: [{ k: 'auntie' }] });
  else if (/^Whenever one or more -1\/-1 counters are put on a creature, put a charge counter on (?:~|this artifact)$/.test(l)) triggers.push({ on: 'minusPut', effects: [{ k: 'chargeSelf', n: 1 }] });
  else if (/^Whenever a -1\/-1 counter is put on a creature, you may create a 1\/1 green Elf Warrior creature token$/.test(l))
    triggers.push({ on: 'minusPut', perCounter: true, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Elf Warrior', subtypes: ['Elf', 'Warrior'], colors: ['G'], may: true }] });
  else if (/^Whenever you put one or more -1\/-1 counters on a creature, create a 1\/1 green Snake creature token with deathtouch$/.test(l)) triggers.push({ on: 'minusPut', byYou: true, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Snake', colors: ['G'], keywords: ['deathtouch'] }] });

  // Enters
  else if ((m = /^~ enters with (a|two|three) -1\/-1 counters? on it$/.exec(l))) def.entersMinus = NUM[m[1] as string];
  else if ((m = /^When ~ enters, (put .+)$/.exec(l)) && (p = minusLine(m[1] as string))) add('etb', p);
  else if (/^When ~ enters, create a number of 1\/1 green Saproling creature tokens equal to the number of counters among creatures target player controls$/.test(l)) triggers.push({ on: 'etb', target: 'player', effects: [{ k: 'ferrafor' }] });
  else if (/^When ~ enters, put target creature card from an opponent's graveyard onto the battlefield under your control\. It gains haste\. At the beginning of your next end step, exile it$/.test(l))
    triggers.push({ on: 'etb', target: 'graveyardCreatureAny', targetFilter: { notYours: true }, effects: [{ k: 'puppet' }] });
  else if (/^When ~ enters, it deals 1 damage to each creature your opponents control$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'sweep', n: 1, opp: true }] });
  else if (/^When ~ enters, sacrifice it\. When you do, search your library for a basic Swamp, Mountain, or Forest card, put it onto the battlefield tapped, then shuffle and you gain 1 life$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'hideout', types: ['Swamp', 'Mountain', 'Forest'] }] });

  // Deaths
  else if (/^Whenever a creature dies, if it had a -1\/-1 counter on it, put a -1\/-1 counter on target creature$/.test(l)) triggers.push({ on: 'anyDies', includeSelf: true, filter: WITH_MINUS, target: 'creature', effects: [{ k: 'minus', n: 1 }] });
  else if (/^Whenever a creature with a -1\/-1 counter on it dies, you may put a land card from your hand or graveyard onto the battlefield tapped$/.test(l)) triggers.push({ on: 'anyDies', includeSelf: true, filter: WITH_MINUS, effects: [{ k: 'tillLand' }] });
  else if (/^Whenever a creature with a -1\/-1 counter on it dies, draw a card$/.test(l)) triggers.push({ on: 'anyDies', includeSelf: true, filter: WITH_MINUS, effects: [{ k: 'draw', n: 1 }] });
  else if (/^Whenever a creature an opponent controls with a -1\/-1 counter on it dies, you may return that card to the battlefield under your control$/.test(l)) triggers.push({ on: 'anyDies', who: 'opp', filter: { ...WITH_MINUS, nontoken: true }, effects: [{ k: 'claimDead', may: true }] });
  else if (/^Whenever a creature an opponent controls with a -1\/-1 counter on it dies, you may put that card onto the battlefield under your control\. Do this only once each turn$/.test(l))
    triggers.push({ on: 'anyDies', who: 'opp', filter: { ...WITH_MINUS, nontoken: true }, effects: [{ k: 'claimDead', may: true, once: true }] });
  else if (/^Whenever a creature an opponent controls with a counter on it dies, you create a tapped Treasure token$/.test(l)) triggers.push({ on: 'anyDies', who: 'opp', filter: { counters: 'any' }, effects: [{ k: 'treasureTapped' }] });
  else if (/^Whenever a creature an opponent controls dies, if its toughness was less than 1, draw a card$/.test(l)) triggers.push({ on: 'anyDies', who: 'opp', filter: { maxToughness: 0 }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^Whenever a creature you control with a counter on it dies, you may return another target permanent card with mana value less than or equal to the number of counters on that creature from your graveyard to your hand\. Do this only once each turn$/.test(l))
    triggers.push({ on: 'anyDies', yours: true, filter: { counters: 'any' }, mvUpToCounters: true, target: 'graveyardPermanent', effects: [{ k: 'regrow', may: true, once: true }] });
  else if (/^When ~ dies, draw a card for each -1\/-1 counter on it$/.test(l)) triggers.push({ on: 'dies', lastKnown: 'minus', effects: [{ k: 'draw', n: 0, byX: 1 }] });
  else if (/^When ~ dies, if it had one or more -1\/-1 counters on it, its owner draws that many cards and each other player loses that much life$/.test(l)) triggers.push({ on: 'dies', cond: { hadMinus: true }, lastKnown: 'minus', effects: [{ k: 'goatDies' }] });
  else if (/^When ~ dies, return it to its owner's hand at the beginning of the next end step$/.test(l)) triggers.push({ on: 'dies', effects: [{ k: 'handAtEnd' }] });

  // Other triggers
  else if (/^Whenever you cycle or discard another card, put a -1\/-1 counter on each creature your opponents control$/.test(l)) triggers.push({ on: 'youDiscard', eachCard: true, effects: [{ k: 'minusEach', n: 1, opp: true }] });
  else if (/^Whenever ~ attacks or blocks, put a -1\/-1 counter on it$/.test(l)) {
    const effects: Effect[] = [{ k: 'minus', n: 1, self: true }];
    triggers.push({ on: 'attacks', effects }, { on: 'blocks', effects });
  } else if (/^Whenever ~ deals combat damage to a player, you may put a -1\/-1 counter on target creature$/.test(l)) triggers.push({ on: 'combatDamage', target: 'creature', mayTarget: true, effects: [{ k: 'minus', n: 1 }] });
  else if (/^At the beginning of your upkeep, put a -1\/-1 counter on each nonblack creature$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'minusEach', n: 1, filter: { notColor: 'B' } }] });
  else if (/^At the beginning of your end step, draw a card and blight 1$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'draw', n: 1 }, { k: 'blight', n: 1 }] });
  else if (/^At the beginning of your end step, discover 5$/.test(l)) triggers.push({ on: 'endStep', effects: [{ k: 'discover', castMv: 5, maxMv: 5 }] });
  else if (/^At the beginning of your end step, if you're the monarch, return up to one target creature card from your graveyard to your hand$/.test(l)) triggers.push({ on: 'endStep', cond: { monarch: true }, target: 'graveyardCreature', mayTarget: true, effects: [{ k: 'regrow' }] });

  // Activated abilities
  else if (/^\{B\}, Remove a -1\/-1 counter from ~: Put a -1\/-1 counter on each other creature$/.test(l)) activated.push({ tap: false, mana: cost(0, { B: 1 }), removeMinus: true, effects: [{ k: 'minusEach', n: 1, other: true }] });
  else if (/^Remove a -1\/-1 counter from ~: Put a -1\/-1 counter on another target creature$/.test(l)) activated.push({ tap: false, removeMinus: true, target: 'otherCreature', effects: [{ k: 'minus', n: 1 }] });
  else if (/^\{G\}, Remove a -1\/-1 counter from ~: Destroy target artifact or enchantment$/.test(l)) activated.push({ tap: false, mana: cost(0, { G: 1 }), removeMinus: true, target: 'artifactOrEnchantment', effects: [{ k: 'destroy' }] });
  else if (/^Put a -1\/-1 counter on ~: Untap ~$/.test(l)) activated.push({ tap: false, putMinus: 1, effects: [{ k: 'untapSelf' }] });
  else if (/^\{1\}\{B\}\{R\}: Put a -1\/-1 counter on another target creature$/.test(l)) activated.push({ tap: false, mana: cost(1, { B: 1, R: 1 }), target: 'otherCreature', effects: [{ k: 'minus', n: 1 }] });
  else if (/^\{4\}, \{T\}: Proliferate$/.test(l)) activated.push({ tap: true, mana: cost(4), effects: [{ k: 'proliferate' }] });
  else if (/^\{T\}: Double the number of each kind of counter on target creature$/.test(l)) activated.push({ tap: true, target: 'creature', effects: [{ k: 'doubleKinds' }] });
  else if (/^\{T\}: Exchange target opponent's life total with ~'s toughness$/.test(l)) activated.push({ tap: true, target: 'opponent', effects: [{ k: 'swapLife' }] });
  else if (/^\{1\}: Draw a card\. Gain control of ~ and put a -1\/-1 counter on it\. Only your opponents may activate this ability and only as a sorcery$/.test(l)) activated.push({ tap: false, mana: cost(1), sorcery: true, byOpp: true, effects: [{ k: 'goat' }] });
  else if (/^\{2\}\{B\}\{B\}, \{T\}, Sacrifice a Desert: Put two -1\/-1 counters on target creature an opponent controls\. Activate only as a sorcery$/.test(l))
    activated.push({ tap: true, mana: cost(2, { B: 2 }), sacPermanent: { subtype: 'Desert' }, sorcery: true, target: 'opponentCreature', effects: [{ k: 'minus', n: 2 }] });
  else if (/^\{5\}, \{T\}, Sacrifice ~: Create X tapped 2\/2 colorless Scarecrow artifact creature tokens, where X is the number of charge counters on ~$/.test(l)) activated.push({ tap: true, mana: cost(5), sacrifice: true, effects: [{ k: 'scarecrows' }] });

  // Mana
  else if (/^\{T\}, Remove a -1\/-1 counter from ~: Add one mana of any color$/.test(l)) setMana({ colors: [], any: true, amount: 1, unminus: true });
  else if (/^\{T\}, Pay 1 life: Add \{B\}$/.test(l) && mana) setMana({ ...mana, colors: ['B'], pain: true, payLife: true });

  // Static abilities
  else if (/^Players can't gain life$/.test(l)) def.noGain = true;
  else if (/^Damage can't be prevented$/.test(l)) def.noPrevent = true;
  else if (/^All damage is dealt as though its source had wither$/.test(l)) def.allWither = true;
  else if (/^Spells you control can't be countered$/.test(l)) def.spellsUncounterable = true;
  else if (/^Creatures your opponents control with counters on them can't attack or block$/.test(l)) def.counterLock = true;
  else if (/^Creatures you control have wither$/.test(l)) (def.anthems ??= []).push({ power: 0, toughness: 0, keywords: ['wither'] });
  else return false;
  return true;
}
