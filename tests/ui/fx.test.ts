import { describe, expect, it } from 'vitest';
import { applyAction, type Action, type GameState } from '../../src/engine';
import { isWipe, leavingPermanents, wipeColor } from '../../src/ui/fx';
import { blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const castAll = (s: GameState, id: number, pick: (a: Action) => boolean = () => true) => resolveAll(applyAction(s, find(s, (a) => a.type === 'Cast' && a.id === id && pick(a))));

describe('leave effects', () => {
  it('a destroyed creature shatters, an exiled one dissolves, a bounced one shows nothing', () => {
    let s = blankGame();
    const a = give(s, 1, creature('A', 2, 2), 'battlefield');
    const b = give(s, 1, creature('B', 2, 2), 'battlefield');
    const c = give(s, 1, creature('C', 2, 2), 'battlefield');
    const kill = give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand');
    const exile = give(s, 0, spell('Gone', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'exile' }] }), 'hand');
    const bounce = give(s, 0, spell('Back', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'bounce' }] }), 'hand');
    const at = (id: number) => (x: Action) => x.type === 'Cast' && x.target?.t === 'object' && x.target.id === id;
    let prev = s;
    s = castAll(s, kill, at(a));
    expect(leavingPermanents(prev, s)).toEqual([{ id: a, owner: 1, kind: 'destroy' }]);
    prev = s;
    s = castAll(s, exile, at(b));
    expect(leavingPermanents(prev, s)).toEqual([{ id: b, owner: 1, kind: 'exile' }]);
    prev = s;
    s = castAll(s, bounce, at(c));
    expect(leavingPermanents(prev, s)).toEqual([]);
  });

  it('a board wipe is three or more permanents leaving at once, red unless most were exiled', () => {
    let s = blankGame();
    for (const seat of [0, 1, 2, 3]) give(s, seat, creature(`C${seat}`, 2, 2), 'battlefield');
    const token = give(s, 1, { ...creature('Token', 1, 1), id: 'token:Token' }, 'battlefield');
    s.objects[token]!.isToken = true;
    const wrath = give(s, 0, spell('Wrath', 'sorcery', { generic: 1 }, { effects: [{ k: 'destroyAll', filter: { type: 'creature' } }] }), 'hand');
    giveLands(s, 0, ['W']);
    const prev = s;
    s = castAll(s, wrath);
    const leaves = leavingPermanents(prev, s);
    expect(leaves).toHaveLength(5);
    expect(leaves.every((l) => l.kind === 'destroy')).toBe(true);
    expect(isWipe(leaves)).toBe(true);
    expect(wipeColor(leaves)).toBe('#ff5b4a');
    expect(wipeColor(leaves.map((l) => ({ ...l, kind: 'exile' as const })))).toBe('#cfe9ff');
    expect(isWipe(leaves.slice(0, 2))).toBe(false);
  });
});
