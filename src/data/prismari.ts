import type { Ability, CardFilter, Color, Cost, Effect, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const INSTANTS: CardFilter = { typeAny: ['instant', 'sorcery'] };

/** Effect texts of Prismari Performance that are used inside loyalty abilities. */
export function prismariEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  if (/^Add \{R\}\{R\}\{R\}\. Spend this mana only to cast instant or sorcery spells$/i.test(t)) return { effects: [{ k: 'addPool', mana: { R: 3 }, only: INSTANTS }] };
  if (/^Discard up to three cards, then draw that many cards$/i.test(t)) return { effects: [{ k: 'rummageAny', max: 3 }] };
  if (/^You get an emblem with "You may cast instant and sorcery spells from your graveyard\. If a spell cast this way would be put into your graveyard, exile it instead\."$/i.test(t)) return { effects: [{ k: 'emblem', name: 'jaya' }] };
  return null;
}

/** Spell texts of Prismari Performance. */
function prismariSpell(l: string): Ability | null {
  if (/^For each attacking creature, its owner puts it on their choice of the top or bottom of their library$/.test(l)) return { effects: [{ k: 'spouts' }] };
  if (/^For each land you control, create a Treasure token$/.test(l)) return { effects: [{ k: 'treasure', n: 0, byX: 1, xFrom: { of: 'permanents', filter: { type: 'land' } } }] };
  if (/^Exile the top X cards of your library\. You may cast instant and sorcery spells with mana value X or less from among them without paying their mana costs\. Then put all cards exiled this way that weren't cast into your graveyard$/.test(l)) return { effects: [{ k: 'castTop', filter: INSTANTS, rest: 'graveyard' }] };
  if (/^Exile the top X cards of your library\. You may cast an instant or sorcery spell with mana value X or less from among them without paying its mana cost\. Then put the exiled instant and sorcery cards that weren't cast this way into your hand and the rest on the bottom of your library in a random order$/.test(l)) return { effects: [{ k: 'castTop', filter: INSTANTS, one: true, rest: 'instantsHand' }] };
  if (/^Discard a card, then draw a card\. When you discard a nonland card this way, ~ deals damage equal to that card's mana value to target creature or planeswalker$/.test(l)) return { effects: [{ k: 'encoreDiscard' }] };
  if (/^Shuffle your library\. Then exile the top card of your library\. Until end of turn, you may play that card without paying its mana cost$/.test(l)) return { effects: [{ k: 'desire' }] };
  if (/^Counter target spell\. You may cast a spell with equal or lesser mana value from your hand without paying its mana cost$/.test(l)) return { target: 'spell', effects: [{ k: 'reinterpret' }] };
  if (/^Add \{R\}\{R\}\{R\}\{R\}\{R\}$/.test(l)) return { effects: [{ k: 'addPool', mana: { R: 5 } }] };
  return null;
}

/** Lines printed on Prismari Performance (Commander 2021). True when the line is understood. */
export function prismariLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated } = out;
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  const spell = isSpell ? prismariSpell(l) : null;

  // Spells
  if (spell) def.spell = spell;
  else if (isSpell && /^Exile the top seven cards of your library\. Until end of turn, you may cast spells from among them$/.test(l)) def.spell = { effects: [{ k: 'impulse', n: 7, until: 'turn', spellsOnly: true }] };
  else if (isSpell && def.spell && /^If ~ was cast from your hand, add ten mana of any one color$/.test(l)) def.spell = { ...def.spell, effects: [...def.spell.effects, { k: 'poolOne', n: 10, onlyFromHand: true }] };
  else if (isSpell && /^Draw two cards\. Exile ~ with three time counters on it$/.test(l)) {
    def.spell = { effects: [{ k: 'draw', n: 2 }, { k: 'resuspend', time: 3 }] };
    def.resolveTo = 'exile';
  } else if (isSpell && /^Return target instant or sorcery card from your graveyard to your hand\. ~ deals damage equal to that card's mana value to each creature your opponents control\. Exile ~$/.test(l)) {
    def.spell = { target: 'ownGraveyardCard', targetFilter: INSTANTS, effects: [{ k: 'regrowBlast' }] };
    def.resolveTo = 'exile';
  } else if (isSpell && /^Storm$/.test(l)) triggers.push({ on: 'cast', castSelf: true, storm: true, effects: [{ k: 'copySpell', nX: true }] });

  // As it enters, sizes and costs
  else if (/^~'s power is equal to the total number of instant and sorcery cards you own in exile and in your graveyard$/.test(l)) def.dynamicPower = { of: 'graveyard', filter: INSTANTS, plus: { of: 'exile', filter: INSTANTS } };
  else if (/^~ enters with X \+1\/\+1 counters on it, where X is the total mana value of instant and sorcery cards in your graveyard$/.test(l)) def.entersCounters = { of: 'graveyardMv', filter: INSTANTS };
  else if (/^As ~ enters, exile an instant or sorcery card from your graveyard$/.test(l)) def.entersExile = INSTANTS;
  else if (def.entersExile && /^~'s power and toughness are each equal to the exiled card's mana value$/.test(l)) return true;
  else if (/^~ costs \{8\} less to cast if you have eight or more instant and\/or sorcery cards in your graveyard$/.test(l)) def.selfReduceIf = { ownGy: { n: 8, filter: INSTANTS }, n: 8 };

  // Enters and upkeep
  else if (/^At the beginning of your upkeep, return an instant or sorcery card at random from your graveyard to your hand$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'regrowRandom', filter: INSTANTS }] });
  else if (/^When ~ enters, for each opponent, you may cast up to one target instant or sorcery card from that player's graveyard without paying its mana cost\. If a spell cast this way would be put into a graveyard, exile it instead$/.test(l)) triggers.push({ on: 'etb', perOpp: true, mayTarget: true, target: 'graveyardCard', targetFilter: INSTANTS, effects: [{ k: 'castFreeExile' }] });
  else if (/^When ~ enters, copy target instant or sorcery spell\. You may choose new targets for the copy$/.test(l)) triggers.push({ on: 'etb', target: 'instantSpell', effects: [{ k: 'copyTargetSpell' }] });
  else if (/^When ~ enters, copy target instant or sorcery spell you control\. You may choose new targets for the copy$/.test(l)) triggers.push({ on: 'etb', target: 'ownInstantSpell', effects: [{ k: 'copyTargetSpell' }] });
  else if (/^When ~ enters, if you cast it from your hand, choose target spell or ability that targets only a single permanent or player\. Copy that spell or ability for each other permanent or player the spell or ability could target\. Each copy targets a different one of those permanents and players$/.test(l)) triggers.push({ on: 'etb', cond: { handCast: true }, target: 'singleTargetItem', effects: [{ k: 'copyForEach' }] });
  else if (/^When ~ enters and at the beginning of your upkeep, choose a player at random\. That player exiles an instant or sorcery card from their graveyard\. Copy that card\. You may cast the copy without paying its mana cost$/.test(l)) for (const on of ['etb', 'upkeep'] as const) triggers.push({ on, effects: [{ k: 'devils' }] });

  // Combat
  else if (/^Whenever ~ deals combat damage to a player, that player exiles cards from the top of their library until they exile an instant or sorcery card\. You may cast that card without paying its mana cost\. Then that player puts the exiled cards that weren't cast this way on the bottom of their library in a random order$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'sphinxDig' }] });
  else if (/^Whenever ~ attacks, exile the top card of each player's library, then you may cast any number of spells from among those cards without paying their mana costs$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'etaliExile' }] });
  else if (/^Whenever ~ deals combat damage, you may sacrifice it\. If you do, you may cast the exiled card without paying its mana cost$/.test(l)) triggers.push({ on: 'dealsCombat', effects: [{ k: 'loreCast', may: true }] });

  // Spells you cast
  else if (/^Whenever you cast an instant or sorcery spell, create an X\/X colorless Construct artifact creature token, where X is that spell's mana value$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, xSpell: 'mv', effects: [{ k: 'token', n: 1, power: 0, toughness: 0, name: 'Construct', artifact: true, colors: [], ptX: true }] });
  else if (/^Whenever you cast a spell from your hand, reveal the top X cards of your library, where X is that spell's mana value\. You may cast a spell with mana value X or less from among cards revealed this way without paying its mana cost\. Put the rest on the bottom of your library in a random order$/.test(l)) triggers.push({ on: 'cast', castFromHand: true, xSpell: 'mv', effects: [{ k: 'castTop', one: true, reveal: true }] });
  else if (/^Whenever you cast an instant or sorcery spell, you may copy that spell\. You may choose new targets for the copy$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, effects: [{ k: 'copySpell', may: true }] });
  else if (/^Whenever you cast or copy an instant or sorcery spell, target creature has base power and toughness 8\/8 until end of turn$/.test(l)) triggers.push({ on: 'cast', magecraft: true, filter: INSTANTS, target: 'creature', effects: [{ k: 'basePT', power: 8, toughness: 8 }] });
  else if (/^Whenever you cast or copy an instant or sorcery spell, scry 1\. If that spell's mana value is 5 or greater, create a 4\/4 blue and red Elemental creature token\. If that spell's mana value is 10 or greater, ~ deals 10 damage to an opponent chosen at random$/.test(l)) {
    triggers.push({ on: 'cast', magecraft: true, filter: INSTANTS, xSpell: 'mv', effects: [
      { k: 'scry', n: 1 },
      { k: 'ifX', min: 5, then: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Elemental', colors: ['U', 'R'] }], otherwise: [] },
      { k: 'ifX', min: 10, then: [{ k: 'hitRandomOpp', n: 10 }], otherwise: [] },
    ] });
  }

  // Activated abilities and mana
  else if (/^\{T\}: Draw two cards\. Target opponent gains control of ~\. Activate only during your turn$/.test(l)) activated.push({ tap: true, target: 'opponent', cond: { yourTurn: true }, effects: [{ k: 'draw', n: 2 }, { k: 'giveSelf' }] });
  else if (/^\{U\}, \{T\}: Until your next turn, target creature an opponent controls can't be blocked\. Goad that creature$/.test(l)) activated.push({ tap: true, mana: cost(0, { U: 1 }), target: 'opponentCreature', effects: [{ k: 'goadSlip' }] });
  else if (/^\{3\}\{U\}\{U\}, Exile ~: Return all instant and sorcery cards from your graveyard to your hand\. Activate only if you control six or more artifacts$/.test(l)) activated.push({ tap: false, mana: cost(3, { U: 2 }), exileSelf: true, cond: { artifacts: 6 }, effects: [{ k: 'regrowAll', filter: INSTANTS }] });
  else if (/^\{1\}, \{T\}: Put a storage counter on ~$/.test(l)) activated.push({ tap: true, mana: cost(1), effects: [{ k: 'charge', n: 1, self: true }] });
  else if (/^\{T\}, Remove any number of storage counters from ~: Add \{C\} for each storage counter removed this way$/.test(l)) activated.push({ tap: true, removeChargeX: true, effects: [{ k: 'addPool', mana: {}, plusX: true }] });
  else if (/^\{T\}: Add \{R\}\. When that mana is spent to cast a red instant or sorcery spell, copy that spell and you may choose new targets for the copy$/.test(l)) out.setMana({ colors: ['R'], amount: 1, goggles: true });
  else return false;
  return true;
}
