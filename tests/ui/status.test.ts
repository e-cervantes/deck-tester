import { describe, expect, it } from 'vitest';
import type { CardDef } from '../../src/engine';
import { objectStatus } from '../../src/ui/status';
import { act, blankGame, creature, give } from '../helpers/scenario';

const lord: CardDef = { ...creature('Lord', 1, 1), anthem: { filter: { type: 'creature' }, power: 1, toughness: 1 } } as CardDef;

describe('objectStatus (the creature view of the card sheet)', () => {
  it('explains current stats from counters, attachments, end-of-turn effects and other permanents', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const sword: CardDef = { id: 'sword', name: 'Sword', type: 'artifact', cost: { generic: 1 }, power: 0, toughness: 0, grants: { power: 2, toughness: 2, keywords: ['trample'] } };
    const eq = give(s, 0, sword, 'battlefield');
    give(s, 0, lord, 'battlefield');
    s.objects[eq]!.attachedTo = bear;
    s.objects[bear]!.counters = 1;
    s.objects[bear]!.modPower = 3;
    s.objects[bear]!.damage = 1;
    s = act(s, { type: 'PassMain' }); // any action recomputes what attachments give
    const o = s.objects[bear]!;
    const st = objectStatus(s, o, [s.objects[eq]!]);
    expect(st.stats).toBe('9/5'); // 2+1+2+3+1 / 2+1+2+0+1 minus 1 damage
    expect(st.parts).toEqual([
      'Printed 2/2',
      '+1/+1 from 1 +1/+1 counter',
      'Sword: +2/+2, Trample',
      '+3/+0 until end of turn',
      '+1/+1 from other effects (lords, anthems, counts)',
      '1 damage marked',
    ]);
    expect(st.keywords).toEqual(['Trample']);
    expect(st.gained).toEqual(['Trample']);
  });
});
