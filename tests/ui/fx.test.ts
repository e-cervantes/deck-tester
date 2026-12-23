import { describe, expect, it } from 'vitest';
import { applyAction, type Action, type GameState } from '../../src/engine';
import { combatMarks, resolvedSpell, isWipe, leavingPermanents, libraryMoves, wipeColor } from '../../src/ui/fx';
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

describe('draw and mill effects', () => {
  it('cards drawn into a hand and milled into a graveyard are found per library', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    const draw = give(s, 0, spell('Think', 'instant', { generic: 0 }, { effects: [{ k: 'draw', n: 2 }] }), 'hand');
    const mill = give(s, 0, spell('Grind', 'instant', { generic: 0 }, { effects: [{ k: 'mill', n: 3 }] }), 'hand');
    const top = s.players[0]!.library.slice(-2).reverse();
    let prev = s;
    s = castAll(s, draw);
    const m = libraryMoves(prev, s);
    expect(m.mills).toEqual([]);
    expect(m.draws).toHaveLength(1);
    expect(m.draws[0]!.player).toBe(0);
    expect([...m.draws[0]!.ids].sort()).toEqual([...top].sort());
    prev = s;
    s = castAll(s, mill);
    const n = libraryMoves(prev, s);
    expect(n.draws).toEqual([]);
    expect(n.mills).toEqual([{ player: 0, ids: expect.any(Array) }]);
    expect(n.mills[0]!.ids).toHaveLength(3);
  });

  it('nothing is shown while opening hands are dealt or mulliganed', () => {
    const s = blankGame();
    const next = { ...s, mulligan: { seat: 0 } } as unknown as GameState;
    const moved = { ...next, players: next.players.map((p, i) => (i === 0 ? { ...p, hand: [p.library[0]!], library: p.library.slice(1) } : p)) } as GameState;
    expect(libraryMoves(s, moved)).toEqual({ draws: [], mills: [] });
  });
});


describe('spell effects', () => {
  it('distinguishes a resolved bolt from passing priority and an unpaid ward', () => {
    const s = blankGame();
    s.logging = true;
    const id = give(s, 0, spell('Bolt', 'instant', { generic: 0 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] }), 'hand');
    const pending = applyAction(s, find(s, (a) => a.type === 'Cast' && a.id === id && a.target?.t === 'player'));
    expect(resolvedSpell(pending, applyAction(pending, { type: 'PassPriority' }))).toBeNull();
    expect(resolvedSpell(pending, resolveAll(pending))).toEqual(pending.stack[0]);
    const fizzled = { ...pending, stack: pending.stack.map((item) => ({ ...item, fizzle: true })) };
    expect(resolvedSpell(fizzled, resolveAll(fizzled))).toBeNull();
  });

  it('recognizes a permanent entering play without a spell log entry', () => {
    const s = blankGame();
    const id = give(s, 0, creature('Scout', 1, 1, { cost: { generic: 0 } }), 'hand');
    const pending = applyAction(s, find(s, (a) => a.type === 'Cast' && a.id === id));
    expect(resolvedSpell(pending, resolveAll(pending))?.source).toBe(id);
  });
});

describe('mobile combat damage feedback', () => {
  function declare(toughness: number) {
    let s = blankGame();
    const attacker = give(s, 0, creature('Attacker', 2, 5), 'battlefield');
    const blocker = give(s, 1, creature('Blocker', 1, toughness), 'battlefield');
    s.objects[attacker]!.damage = 1;
    s = applyAction(s, { type: 'PassMain' });
    s = applyAction(s, { type: 'Attack', id: attacker, target: 1 });
    s = applyAction(s, { type: 'DoneAttacking' });
    const before = applyAction(s, { type: 'Block', blocker, attacker });
    const after = applyAction(before, { type: 'DoneBlocking' });
    return { attacker, blocker, before, after };
  }

  it('reports only newly marked damage and waits for combat to resolve', () => {
    const { attacker, blocker, before, after } = declare(4);
    expect(combatMarks(before, before).size).toBe(0);
    expect(combatMarks(before, after)).toEqual(new Map([[attacker, 1], [blocker, 2]]));
    expect(combatMarks(after, after).size).toBe(0);
  });

  it('leaves defeated creatures to the existing departure animation', () => {
    const { attacker, before, after } = declare(1);
    expect(combatMarks(before, after)).toEqual(new Map([[attacker, 1]]));
  });
});
