import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, namedCounters, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Phases 17 and 19 of claude-handoff.md: planeswalker attacks that change, and named counters as their own pool.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  return d;
};
const walker: CardDef = { ...creature('Walker', 0, 0), type: 'planeswalker', typeLine: 'Legendary Planeswalker — Test', loyalty: 10 };

/** Seat 0 attacks seat 1's planeswalker with one creature. */
function walkerAttack(setup: (s: GameState) => void = () => {}) {
  let s = blankGame();
  const scout = give(s, 0, creature('Scout', 1, 1), 'battlefield');
  const pw = give(s, 1, walker, 'battlefield');
  s.objects[pw]!.loyalty = 10;
  setup(s);
  s = act(s, { type: 'PassMain' });
  s = act(s, { type: 'Attack', id: scout, target: 1, pw });
  return { s, scout, pw };
}
/** Finish combat without blocks. */
function finish(s: GameState): GameState {
  for (let n = 0; n < 60 && s.combat; n++) {
    if (s.combat.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    else s = act(s, { type: 'PassPriority' });
  }
  return s;
}

describe('attacks on planeswalkers that change', () => {
  it('a Ninja takes over an attack on a planeswalker', () => {
    let ninja = 0;
    let { s, scout, pw } = walkerAttack((g) => {
      ninja = give(g, 0, { ...creature('Ninja', 3, 3), ninjutsu: { generic: 0, R: 1 } }, 'hand');
      giveLands(g, 0, ['R']);
    });
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    while (s.combat!.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    s = act(s, find(s, (a) => a.type === 'Ninjutsu' && a.id === ninja && a.attacker === scout));
    // The attacker returned as a cost; the ability uses the stack.
    expect(s.players[0]!.hand).toEqual([ninja, scout]);
    s = act(s, { type: 'PassPriority' });
    if (s.stack.length) s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(ninja);
    s = finish(s);
    expect(s.objects[pw]!.loyalty).toBe(7);
    expect(s.players[1]!.life).toBe(40);
  });

  it('redirecting an attack to a player drops the planeswalker', () => {
    let sign = 0;
    let { s, pw } = walkerAttack((g) => {
      g.players[2]!.life = 10;
      sign = give(g, 0, card('Misleading Signpost'), 'hand');
      giveLands(g, 0, ['U', 'U', 'U']);
    });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === sign)));
    expect(s.combat!.attackers[0]!.target).toBe(2);
    expect(s.combat!.attackers[0]!.pw).toBeUndefined();
    s = finish(s);
    expect(s.players[2]!.life).toBe(9);
    expect(s.objects[pw]!.loyalty).toBe(10);
  });
});

describe('namedCounters', () => {
  const plus = spell('Growth', 'instant', { generic: 0 }, { target: 'permanent', effects: [{ k: 'counters', n: 2 }] });
  const on = (name: string, charge?: number, counters = 0) => {
    const s = blankGame();
    const o = s.objects[give(s, 0, card(name), 'battlefield')]!;
    o.charge = charge;
    o.counters = counters;
    return o;
  };

  it('gives the kind and the count, and leaves +1/+1 counters out', () => {
    expect(namedCounters(on("Dragon's Hoard", 1))).toEqual({ kind: 'gold', count: 1 });
    expect(namedCounters(on('Tome of Legends', 2))).toEqual({ kind: 'page', count: 2 });
    expect(namedCounters(on('Conquest Mission', 1))).toEqual({ kind: 'quest', count: 1 });
    expect(namedCounters(on('Everflowing Chalice', 3))).toEqual({ kind: 'charge', count: 3 });
    // Picard's rules mention charge counters on other cards.
    expect(namedCounters(on('Jean-Luc Picard, Luminary', undefined, 1))).toBeUndefined();
    expect(namedCounters(on("Dragon's Hoard"))).toBeUndefined();
    expect(namedCounters(on("Dragon's Hoard", 0))).toBeUndefined();
  });

  it('an animated artifact keeps its gold and +1/+1 counters apart', () => {
    let s = blankGame();
    const hoard = give(s, 0, card("Dragon's Hoard"), 'battlefield');
    const grow = give(s, 0, plus, 'hand');
    s.objects[hoard]!.charge = 1;
    s.objects[hoard]!.animated = true;
    s.objects[hoard]!.tmpBase = [3, 3];
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === grow && a.target?.t === 'object' && a.target.id === hoard)));
    expect(s.objects[hoard]!.counters).toBe(2);
    expect(namedCounters(s.objects[hoard]!)).toEqual({ kind: 'gold', count: 1 });
    expect(creatureStats(s, s.objects[hoard]!)).toEqual([5, 5]);
    // The draw removes the gold counter, and +1/+1 counters cannot pay for it.
    const draw = (g: GameState) => act(g, find(g, (a) => a.type === 'Activate' && a.id === hoard));
    s.objects[hoard]!.summoningSick = false;
    s = resolveAll(draw(s));
    expect(s.objects[hoard]!.counters).toBe(2);
    expect(namedCounters(s.objects[hoard]!)).toBeUndefined();
    s.objects[hoard]!.tapped = false;
    expect(() => draw(s)).toThrow();
  });

  it('proliferate adds one counter of each kind', () => {
    let s = blankGame();
    const hoard = give(s, 0, card("Dragon's Hoard"), 'battlefield');
    s.objects[hoard]!.charge = 1;
    s.objects[hoard]!.counters = 1;
    const p = give(s, 0, spell('Proliferate', 'sorcery', { generic: 0 }, { effects: [{ k: 'proliferate' }] }), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === p)));
    expect(s.objects[hoard]!).toMatchObject({ counters: 2, charge: 2 });
  });

  it("Tome of Legends and Dragon's Hoard collect their own counters in play", () => {
    let s = blankGame();
    const tome = give(s, 0, card('Tome of Legends'), 'battlefield');
    const hoard = give(s, 0, card("Dragon's Hoard"), 'battlefield');
    const cmd = give(s, 0, { ...creature('Drake Lord', 2, 2), typeLine: 'Legendary Creature — Dragon' });
    s.objects[cmd]!.isCommander = true;
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === cmd)));
    expect(namedCounters(s.objects[tome]!)).toEqual({ kind: 'page', count: 1 });
    expect(namedCounters(s.objects[hoard]!)).toEqual({ kind: 'gold', count: 1 });
    s.objects[cmd]!.summoningSick = false;
    s = attack(s, [cmd], 1);
    expect(namedCounters(s.objects[tome]!)).toEqual({ kind: 'page', count: 2 });
  });
});
