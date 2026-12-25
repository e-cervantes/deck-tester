import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { legalActions, type Action, type CardDef, type Color, type GameState, type StackItem } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, spell } from '../helpers/scenario';

// Every other rule of section 707 (Copying Objects) that the fully supported cards meet; tests/engine/copy.test.ts has the legend rule.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  if (!lib[name]) throw new Error(`no card ${name}`);
  return lib[name];
};
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
function start(): GameState {
  const s = blankGame();
  giveLands(s, 0, (['W', 'U', 'B', 'R', 'G'] as Color[]).flatMap((c) => [c, c, c, c, c, c]));
  return s;
}
/** Answers with `pick` where it can, else the engine's own choice, until the stack is empty. */
function settle(s: GameState, pick: (a: Action) => boolean = () => false, stop: (s: GameState) => boolean = () => false): GameState {
  for (let n = 0; n < 90; n++) {
    if (stop(s)) return s;
    const legal = legalActions(s);
    if (s.upToAsks.length || s.targetAsks.length) s = act(s, legal.find(pick) ?? legal[0]!);
    else if (s.stack.length) s = act(s, legal.find((a) => PASSES.has(a.type)) ?? legal[0]!);
    else return s;
  }
  throw new Error('never settled');
}
const copying = (id: number) => (a: Action) => (a.type === 'UpToChoice' && a.id === id) || (a.type === 'ChooseTarget' && a.target?.t === 'object' && a.target.id === id);
const cast = (s: GameState, id: number, more: (a: Extract<Action, { type: 'Cast' }>) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id && more(a)));
const on = (s: GameState, name: string, seat = 0) => s.players[seat]!.battlefield.map((id) => s.objects[id]!).filter((o) => o.def.name === name);
const spellCopy = (it: StackItem) => it.copy?.of === 'spell';
const nextTurn = (s: GameState): GameState => {
  const { turn } = s;
  for (let n = 0; n < 400 && s.turn === turn; n++) {
    const legal = legalActions(s);
    s = act(s, legal.find((a) => PASSES.has(a.type)) ?? legal[0]!);
  }
  return s;
};

describe('entering as a copy (707.5)', () => {
  it('is seen entering as the creature it copies', () => {
    const s = start();
    const model = give(s, 1, creature('Giant', 6, 6), 'battlefield', { ready: true });
    give(s, 0, { ...creature('Watcher', 1, 1), triggers: [{ on: 'creatureEtb', filter: { minPower: 4 }, effects: [{ k: 'draw', n: 1 }] }] }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Altered Ego'));
    const after = settle(cast(s, id), copying(model));
    expect(after.objects[id]!.def.name).toBe('Giant');
    expect(after.players[0]!.hand).toHaveLength(1);
  });

  it('enters with the counters, tapped, and with its enter triggers', () => {
    const s = start();
    const model = give(s, 1, { ...creature('Ooze', 2, 2), entersWith: 3, entersTapped: true, triggers: [{ on: 'etb', effects: [{ k: 'gain', n: 5 }] }] }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Colossal Clone Master'));
    const after = settle(cast(s, id), copying(model));
    expect(after.objects[id]).toMatchObject({ counters: 3, tapped: true });
    expect(after.players[0]!.life).toBe(45);
  });

  it('Altered Ego adds its own X counters, and X of the copied card is 0', () => {
    const s = start();
    const model = give(s, 1, card('Shivan Devastator'), 'battlefield', { ready: true });
    s.objects[model]!.counters = 4;
    const id = give(s, 0, card('Altered Ego'));
    const after = settle(cast(s, id, (a) => (a.x ?? 0) > 0), copying(model));
    const o = after.objects[id]!;
    expect(o.def.name).toBe('Shivan Devastator');
    expect(o.counters).toBeGreaterThan(0);
    expect(o.xPaid).toBeUndefined();
  });

  it('a kicked-only trigger of the copied card does nothing', () => {
    const s = start();
    const model = give(s, 1, { ...creature('Kicker', 3, 3), triggers: [{ on: 'etb', cond: { kicked: true }, effects: [{ k: 'gain', n: 5 }] }] }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Altered Ego'));
    expect(settle(cast(s, id), copying(model)).players[0]!.life).toBe(40);
  });

  it('Spark Double copies a planeswalker you control, with one more loyalty', () => {
    const s = start();
    const model = give(s, 0, card("Elspeth, Sun's Champion"), 'battlefield');
    s.objects[model]!.loyalty = 2;
    const id = give(s, 0, card('Spark Double'));
    const after = settle(cast(s, id), copying(model));
    expect(after.objects[id]).toMatchObject({ loyalty: 5, def: { name: "Elspeth, Sun's Champion", legendary: false } });
    expect(on(after, "Elspeth, Sun's Champion")).toHaveLength(2);
  });

  it('declining: it enters as itself', () => {
    const s = start();
    give(s, 1, creature('Giant', 6, 6), 'battlefield', { ready: true });
    const id = give(s, 0, card('Sculpting Steel'));
    give(s, 1, card('Sol Ring'), 'battlefield');
    const after = settle(cast(s, id), (a) => a.type === 'UpToChoice' && a.id === undefined);
    expect(on(after, 'Sculpting Steel')).toHaveLength(1);
  });

  it('Cursed Mirror chooses as it enters: nothing uses the stack', () => {
    const s = start();
    const model = give(s, 1, { ...creature('Giant', 6, 6), triggers: [{ on: 'etb', effects: [{ k: 'gain', n: 5 }] }] }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Cursed Mirror'));
    const ask = settle(cast(s, id), undefined, (x) => x.upToAsks.length > 0);
    expect(ask.stack).toEqual([]);
    expect(ask.upToAsks[0]).toMatchObject({ what: 'copy', copyTemp: true });
    const after = settle(ask, copying(model));
    expect(after.objects[id]!.def).toMatchObject({ name: 'Giant', keywords: ['haste'] });
    expect(after.players[0]!.life).toBe(45);
    expect(nextTurn(after).objects[id]!.def.name).toBe('Cursed Mirror');
  });
});

describe('choices are not copied (707.6)', () => {
  it('a copy of a permanent with a chosen type chooses its own', () => {
    const s = start();
    const model = give(s, 1, card('Metallic Mimic'), 'battlefield', { ready: true });
    s.objects[model]!.chosen = 'Goblin';
    give(s, 0, { ...creature('Elf One', 1, 1), typeLine: 'Creature — Elf' }, 'battlefield', { ready: true });
    give(s, 0, { ...creature('Dwarf One', 1, 1), typeLine: 'Creature — Dwarf' }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Altered Ego'));
    const after = settle(cast(s, id), copying(model), (x) => x.upToAsks[0]?.goal === 'chosen');
    expect(after.upToAsks[0]).toMatchObject({ player: 0, goal: 'chosen', source: id });
    expect(after.objects[id]!.chosen).not.toBe('Goblin');
  });
});

describe('what is copied (707.2, 707.3, 707.9)', () => {
  it('counters, damage, pumps and Auras are not copied', () => {
    const s = start();
    const model = give(s, 0, creature('Giant', 6, 6), 'battlefield', { ready: true });
    Object.assign(s.objects[model]!, { counters: 3, damage: 2, modPower: 4, tapped: true });
    const id = give(s, 0, card('Quantum Misalignment'));
    const token = on(settle(cast(s, id), copying(model)), 'Giant').find((o) => o.id !== model)!;
    expect(token).toMatchObject({ counters: 0, damage: 0, modPower: 0, tapped: false, isToken: true });
  });

  it('a set size replaces a size defined by the rules text (707.9d)', () => {
    const s = start();
    const model = give(s, 0, { ...creature('Counter Beast', 0, 0), dynamicPT: { of: 'namedLands' } }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Will of the Temur'));
    const token = on(settle(cast(s, id, (a) => a.target?.t !== 'object' || a.target.id === model), copying(model)), 'Counter Beast').find((o) => o.id !== model)!;
    expect(token.def).toMatchObject({ power: 4, toughness: 4 });
    expect(token.def.dynamicPT).toBeUndefined();
  });

  it('a lasting copy that becomes another copy until end of turn is the lasting copy again (707.4)', () => {
    const s = start();
    const mirror = give(s, 0, card('Mirage Mirror'), 'battlefield', { ready: true });
    const steel = give(s, 0, card('Sculpting Steel'));
    const giant = give(s, 1, creature('Giant', 6, 6), 'battlefield', { ready: true });
    let g = settle(cast(s, steel), copying(mirror));
    expect(g.objects[steel]!.def.name).toBe('Mirage Mirror');
    g = settle(act(g, find(g, (a) => a.type === 'Activate' && a.id === steel && a.target?.t === 'object' && a.target.id === giant)));
    expect(g.objects[steel]!.def.name).toBe('Giant');
    g = nextTurn(g);
    expect(g.objects[steel]!.def.name).toBe('Mirage Mirror');
  });
});

describe('copies of spells (707.10)', () => {
  it('a copy of a kicked spell is kicked', () => {
    const s = start();
    const model = give(s, 0, creature('Giant', 6, 6), 'battlefield', { ready: true });
    s.players[0]!.galvanicTurn = s.turn;
    const id = give(s, 0, card('Rite of Replication'));
    const after = settle(cast(s, id, (a) => !!a.kicked && a.target?.t === 'object' && a.target.id === model), copying(model));
    expect(on(after, 'Giant')).toHaveLength(11);
  });

  it('a copied permanent spell is on the stack as a spell, keeps X and becomes a token', () => {
    const s = start();
    give(s, 0, { ...creature('Copier', 1, 1), triggers: [{ on: 'cast', effects: [{ k: 'copySpell' }] }] }, 'battlefield', { ready: true });
    const id = give(s, 0, card('Walking Ballista'));
    const before = act(s, { type: 'Cast', id, x: 3 });
    const g = settle(before, undefined, (x) => x.stack.some(spellCopy));
    expect(on(g, 'Walking Ballista')).toHaveLength(0);
    const after = settle(g);
    expect(on(after, 'Walking Ballista').map((o) => [o.isToken, o.counters]).sort()).toEqual([[false, 3], [true, 3]]);
  });

  it('a copied Aura spell enters attached, and may enchant something else (707.10c)', () => {
    for (const other of [false, true]) {
      const s = start();
      const [a, b] = ['One', 'Two'].map((n) => give(s, 0, creature(n, 2, 2), 'battlefield', { ready: true })) as [number, number];
      give(s, 0, { ...creature('Copier', 1, 1), triggers: [{ on: 'cast', effects: [{ k: 'copySpell' }] }] }, 'battlefield', { ready: true });
      const id = give(s, 0, card('Angelic Destiny'));
      const after = settle(cast(s, id, (x) => x.target?.t === 'object' && x.target.id === a), copying(other ? b : a));
      expect(on(after, 'Angelic Destiny').map((o) => o.attachedTo).sort()).toEqual(other ? [a, b].sort() : [a, a]);
    }
  });

  it('a copy of a spell can be countered, and then ceases to exist (707.10a)', () => {
    const s = start();
    s.players[0]!.galvanicTurn = s.turn;
    const draw = give(s, 0, spell('Divination', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 2 }] }));
    give(s, 0, spell('Cancel', 'instant', { generic: 1 }, { target: 'spell', effects: [{ k: 'counter' }] }));
    let g = settle(cast(s, draw), undefined, (x) => x.stack.some(spellCopy));
    const copy = g.stack.find(spellCopy)!;
    g = settle(act(g, find(g, (a) => a.type === 'Cast' && a.target?.t === 'item' && a.target.id === copy.id)));
    expect(g.players[0]!.hand).toHaveLength(2);
    expect(g.players[0]!.graveyard.map((x) => g.objects[x]!.def.name).sort()).toEqual(['Cancel', 'Divination']);
  });

  it('countering the original does not stop "when you cast this, copy it"', () => {
    const s = start();
    s.players[0]!.galvanicTurn = s.turn;
    const draw = give(s, 0, spell('Divination', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 2 }] }));
    give(s, 0, spell('Cancel', 'instant', { generic: 1 }, { target: 'spell', effects: [{ k: 'counter' }] }));
    let g = cast(s, draw);
    const orig = g.stack.find((i) => i.objectId === draw)!;
    g = settle(act(g, find(g, (a) => a.type === 'Cast' && a.target?.t === 'item' && a.target.id === orig.id)));
    expect(g.players[0]!.hand).toHaveLength(2);
  });

  it('a copy is not cast: it sets off "copy" but not "cast" abilities', () => {
    const s = start();
    s.players[0]!.galvanicTurn = s.turn;
    give(s, 0, { ...creature('Counter', 1, 1), triggers: [{ on: 'cast', effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield', { ready: true });
    give(s, 0, card('Storm-Kiln Artist'), 'battlefield', { ready: true });
    const id = give(s, 0, spell('Divination', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 2 }] }));
    const after = settle(cast(s, id));
    expect(after.players[0]!.life).toBe(41);
    expect(on(after, 'Treasure')).toHaveLength(2);
  });
});
