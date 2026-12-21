import { Rng } from './rng';
import type { CardDef, Color } from './types';

const COLORS: Color[] = ['W', 'U', 'B', 'R', 'G'];

/** Synthetic 100-card deck (lands plus vanilla creatures) for engine tests and sims. */
export function makeTestDeck(seed: number, size = 100): CardDef[] {
  const rng = new Rng(seed);
  const colors = [rng.pick(COLORS), rng.pick(COLORS)];
  const lands = Math.round(size * 0.38);
  const deck: CardDef[] = [];

  for (let i = 0; i < lands; i++) {
    const c = colors[i % colors.length] as Color;
    deck.push({
      id: `land-${c}`,
      name: `Test ${c} Land`,
      type: 'land',
      cost: { generic: 0 },
      power: 0,
      toughness: 0,
      produces: c,
    });
  }
  for (let i = 0; deck.length < size; i++) {
    const mv = 1 + rng.int(5);
    const c = rng.pick(colors);
    const colored = mv >= 2 ? 1 : 0;
    deck.push({
      id: `creature-${i}`,
      name: `Test Creature ${i}`,
      type: 'creature',
      cost: { generic: mv - colored, [c]: colored },
      power: 1 + rng.int(mv + 1),
      toughness: 1 + rng.int(mv + 1),
    });
  }
  return deck;
}
