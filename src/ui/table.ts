import type { GameObject, PendingUpTo } from '../engine';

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

export function mobilePrompt(ask: Pick<PendingUpTo, 'what' | 'zone' | 'tapped' | 'bonus' | 'farragut'>): string {
  switch (ask.what) {
    case 'goad': return 'Goad the creatures you choose.';
    case 'exile': return 'Exile the cards you choose.';
    case 'tap': return 'Tap the permanents you choose.';
    case 'untap': return 'Untap the permanents you choose.';
    case 'assimilate': return 'Assimilate the card you choose from a graveyard or exile.';
    case 'endCombat': return 'End the combat phase? Attackers and blockers leave combat, and every spell and ability on the stack is exiled.';
    case 'reselect': return 'Choose up to two attacking creatures. Each one attacks another player instead (not its controller).';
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

/** Redact first so neither search matches nor thumbnails reveal a hidden identity. */
export function zoneResults(cards: GameObject[], visible: (card: GameObject) => boolean, query: string) {
  const term = query.trim().toLowerCase();
  return cards.map(card => visible(card) ? card : null).reverse().filter(card =>
    !term || (card && [card.def.name, card.def.typeLine ?? card.def.type].some(s => s.toLowerCase().includes(term))));
}
