import type { GameObject, PendingUpTo, UpToGoal } from '../engine';

export type Stack = { o: GameObject; n: number; ids: number[] };

/** Only interchangeable basic lands share a tile. Preserve battlefield order and every target id. */
export function landStacks(lands: GameObject[], separate: (id: number) => boolean): Stack[] {
  const result: Stack[] = [];
  const groups = new Map<string, Stack>();
  for (const o of lands) {
    const group = o.def.basic && !o.counters && !o.shield && !separate(o.id);
    const key = o.def.name + (o.tapped ? ':tapped' : ':ready');
    const existing = group && groups.get(key);
    if (existing) {
      existing.ids.push(o.id);
      existing.n++;
    } else {
      const stack = { o, n: 1, ids: [o.id] };
      result.push(stack);
      if (group) groups.set(key, stack);
    }
  }
  return result;
}

/** Limit the arc even when a draw spell gives the player a very large hand. */
export function handOffset(index: number, count: number) {
  const half = (count - 1) / 2;
  const t = (index - half) / Math.max(3, half);
  return { angle: t * 9, drop: t * t * 10 };
}

/** Hidden exile cards must not leak names through preview, keyboard focus or image requests. */
export function visibleExile(o: GameObject, viewer: number, stashController?: number) {
  if (o.faceDown !== undefined) return o.faceDown === viewer;
  if (o.foretold !== undefined) return o.owner === viewer;
  if (stashController !== undefined) return stashController === viewer || o.impulse?.by === viewer;
  return o.impulse?.by === undefined || o.owner === viewer || o.impulse.by === viewer;
}

/** Keep copies together in first-seen order, without merging their actions or target IDs. */
export function groupCopies(stacks: Stack[]): Stack[] {
  const groups = new Map<string, Stack[]>();
  for (const stack of stacks) {
    const name = stack.o.def.name;
    const copies = groups.get(name);
    if (copies) copies.push(stack);
    else groups.set(name, [stack]);
  }
  return [...groups.values()].flat();
}

/** What a generic 'cards' ask is for, by its goal. */
const CARDS_PROMPTS: Partial<Record<UpToGoal, string>> = {
  celes: 'Discard any number of cards from your hand, then draw that many.',
  throw: 'You may sacrifice another nonland permanent. If you do, draw two cards and each opponent loses life equal to its mana value.',
  rejoin: 'Choose a creature card in their graveyard that no one has chosen yet. Each chosen card returns to the battlefield.',
  tragic: 'Choose the permanent of this kind this player keeps. Every other nonland permanent is sacrificed.',
  espers: 'You may choose a creature card exiled this way. You create a token copy of it that is an artifact, not a creature.',
  coinExile: 'Exile two creature cards from your graveyard. An opponent chooses one to put on the bottom of your library; the other returns tapped.',
  coinPick: 'Choose the card that goes to the bottom of its owner\'s library. The other returns to the battlefield tapped.',
  blueMage: 'You may exile an instant or sorcery card from the defending player\'s graveyard and pay {3} to cast a copy of it.',
  dig: 'Choose the cards to put into your hand. The rest go to the bottom of your library.',
  herb: 'You may sacrifice a creature. It returns to the battlefield with three +1/+1 counters.',
  wakandaField: 'Choose a permanent card to put onto the battlefield with an indestructible counter.',
  wakandaHand: 'Choose a permanent card to put into your hand. The rest go to your graveyard.',
  tchaka: 'You may put an artifact or land card milled this way into your hand.',
  communion: 'Choose another permanent card from your graveyard to return to your hand.',
  heroToField: 'You may put the card you choose from your hand onto the battlefield.',
  witch: 'You may cast the card you choose without paying its mana cost.',
  westCoast: 'You may cast the Hero you choose without paying its mana cost.',
  indestructible: 'The permanents you choose gain indestructible until end of turn.',
  uhura: 'You may cast an instant or sorcery card exiled this way without paying its mana cost. The rest go to the bottom of that library.',
  ponderOrder: 'Put the cards back in the order you choose. The first card you choose ends on top.',
  satyr: 'You may put a land card into your hand. The rest go to your graveyard.',
  botany: 'Exile a card from your graveyard.',
  botanyOwn: 'You may exile a card from your graveyard. It can be cast while it stays exiled.',
  gift: 'Choose the creature card to assimilate. The others go to the bottom of their libraries.',
  sevenCharge: 'You may put two charge counters on the artifact you choose.',
  hideaway: 'Choose the card to exile face down. The rest go to the bottom of your library.',
  regrow: 'Choose the creature card to return from your graveyard to your hand.',
  myr: 'Tap the untapped Myr you choose. This creature gets +X/+0 and deals X damage to what it attacks, where X is the number of Myr tapped.',
  costSac: 'Cost: choose what to sacrifice.',
  costReturn: "Cost: choose the artifact to return to its owner's hand.",
  costTap: 'Cost: choose what to tap.',
};

/** The question a yes/no ('may') ask puts, by its goal. */
export function mayPrompt(ask: Pick<PendingUpTo, 'goal' | 'n' | 'damage'>): { text: string; yes: string; no: string } {
  switch (ask.goal) {
    case 'wheel': return { text: `Discard your hand and draw ${ask.n} cards?${ask.damage ? ` If you do, you take ${ask.damage} damage (unless you cast it).` : ''}`, yes: 'Discard and draw', no: 'Keep my hand' };
    case 'lumpkin': return { text: "Draw a card? If you do, you can't attack this player during your next turn.", yes: 'Draw', no: "Don't draw" };
    case 'spockLand': return { text: 'Put the revealed land onto the battlefield tapped? Otherwise you draw it.', yes: 'Put it onto the battlefield', no: 'Draw it' };
    case 'spockCast': return { text: 'Cast the revealed card without paying its mana cost? Otherwise you draw it.', yes: 'Cast it', no: 'Draw it' };
    case 'ponderShuffle': return { text: 'Shuffle your library? Otherwise you put the three cards back in any order.', yes: 'Shuffle', no: 'Put them back' };
    case 'replicate': return { text: 'Pay replicate {2}{U} to copy the spell?', yes: 'Pay and copy', no: "Don't pay" };
    case 'gearhulk': return { text: 'Let the caster draw three cards? If not, they mill three cards and you take damage equal to the total mana value of those cards.', yes: 'Let them draw', no: 'Take the damage' };
    case 'graha': return { text: `Pay ${ask.n} life to create a 1/1 Hero token with ${ask.n} +1/+1 counters?`, yes: `Pay ${ask.n} life`, no: "Don't pay" };
    case 'payTrigger': return { text: 'Pay the cost of this ability? It does nothing if you don\'t.', yes: 'Pay', no: "Don't pay" };
    default: return { text: 'Do it?', yes: 'Yes', no: 'No' };
  }
}

/** The question a 'name' ask puts, by its goal. */
export function namePrompt(goal: UpToGoal | undefined, subject?: string): string {
  switch (goal) {
    case 'poolColor': return 'Choose the colour of the mana.';
    case 'poolMix': return 'Choose the colours of the mana.';
    case 'chosen': return 'Choose for this permanent as it enters.';
    case 'readAhead': return "Read ahead: choose the chapter this Saga starts on. Skipped chapters don't trigger.";
    case 'counterAbility': return 'Choose the ability to counter.';
    case 'redirect': return `Choose what ${subject ?? 'the creature'} attacks.`;
    case 'chekov': return 'Until your next upkeep, when you would draw a card:';
    default: return 'Choose one.';
  }
}

export function mobilePrompt(ask: Pick<PendingUpTo, 'what' | 'zone' | 'tapped' | 'bonus' | 'farragut'> & { goal?: UpToGoal }): string {
  switch (ask.what) {
    case 'cards': return (ask.goal && CARDS_PROMPTS[ask.goal]) ?? 'Choose the cards.';
    case 'goad': return 'Goad the creatures you choose.';
    case 'exile': return 'Exile the cards you choose.';
    case 'tap': return 'Tap the permanents you choose.';
    case 'untap': return 'Untap the permanents you choose.';
    case 'assimilate': return 'Assimilate the card you choose from a graveyard or exile.';
    case 'endCombat': return 'End the combat phase? Attackers and blockers leave combat, and every spell and ability on the stack is exiled.';
    case 'reselect': return 'Choose up to two attacking creatures. Then choose what each one attacks instead.';
    case 'putBack': return 'Brainstorm: choose two cards from your hand to put back on top of your library. The second one you choose ends on top.';
    case 'search': return 'Choose a basic land card or Starship Enterprise from your library or graveyard to put into your hand.';
    case 'legend': return 'Legend rule: you control two legendary permanents with the same name. Choose the one to keep; the others go to the graveyard.';
    case 'sacThen': return 'You may sacrifice a creature to continue this effect. Choose none to skip it.';
    case 'toBattlefield': return [
      `Put the chosen cards from your ${ask.zone ?? 'hand'} onto the battlefield${ask.tapped ? ' tapped' : ''}.`,
      ask.bonus && `Each gets ${ask.bonus} extra counter${ask.bonus === 1 ? '' : 's'} (+1/+1 for creatures, charge for noncreature Spacecraft).`,
      ask.farragut && 'They gain haste. At the next end step, put them on the bottom of the library and draw a card for each returned this way.',
    ].filter(Boolean).join(' ');
    default: return '';
  }
}

/** The printed line of a Saga's chapter (from 0), without its number; '' when the card's text has none. */
export function chapterText(text: string | undefined, k: number): string {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  for (const line of (text ?? '').split('\n')) {
    const m = /^([IV]+(?:, [IV]+)*) — (.*)$/.exec(line);
    if (m && m[1]!.split(', ').includes(numerals[k] ?? '')) return m[2]!;
  }
  return '';
}

/** Redact first so neither search matches nor thumbnails reveal a hidden identity. */
export function zoneResults(cards: GameObject[], visible: (card: GameObject) => boolean, query: string) {
  const term = query.trim().toLowerCase();
  return cards.map(card => visible(card) ? card : null).reverse().filter(card =>
    !term || (card && [card.def.name, card.def.typeLine ?? card.def.type].some(s => s.toLowerCase().includes(term))));
}
