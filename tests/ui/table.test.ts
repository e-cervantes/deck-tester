import { describe, expect, it } from 'vitest';
import type { GameObject } from '../../src/engine';
import { handOffset, landStacks, visibleExile } from '../../src/ui/table';

const land = (id: number, name = 'Island', tapped = false, basic = true) =>
  ({ id, def: { name, basic, type: 'land' }, tapped } as GameObject);

describe('table presentation', () => {
  it('keeps identities, tap states and distinct nonbasics accessible', () => {
    const cards = [land(1), land(2, 'Forest'), land(3), land(4, 'Island', true),
      land(5, 'War Room', false, false), land(6, 'War Room', false, false), land(7), { ...land(8), counters: 1 }];
    const stacks = landStacks(cards, id => id === 7);
    expect(stacks.map(s => s.ids)).toEqual([[1, 3], [2], [4], [5], [6], [7], [8]]);
    expect(stacks.every(s => s.n === s.ids.length)).toBe(true);
  });

  it('centres one card and caps both ends of a long hand', () => {
    expect(handOffset(0, 1)).toEqual({ angle: 0, drop: 0 });
    expect(handOffset(0, 27)).toEqual({ angle: -9, drop: 10 });
    expect(handOffset(26, 27)).toEqual({ angle: 9, drop: 10 });
  });
});

it('conceals foretold, stashed and borrowed face-down cards from other seats', () => {
  const card = { ...land(1), owner: 1 };
  const borrowed = { ...card, impulse: { until: 8, by: 2 } };
  expect([0, 1, 2, 3].map(id => visibleExile(borrowed, id))).toEqual([false, true, true, false]);
  expect(visibleExile(card, 0, 1)).toBe(false);
  expect(visibleExile(card, 0, 0)).toBe(true);
  expect(visibleExile({ ...card, foretold: 1 }, 0)).toBe(false);
  expect(visibleExile(card, 0)).toBe(true);
});
