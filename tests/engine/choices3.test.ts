import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, spell } from '../helpers/scenario';

// The choices printed on enchantments, planeswalkers and lands (claude-todo.md item 25).
const lib = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as CardLibrary;
const card = (name: string): CardDef => lib[name] as CardDef;
const free = (name: string): CardDef => ({ ...card(name), cost: { generic: 0 } });
const ship = (name: string, mv: number): CardDef => creature(name, 2, 2, { cost: { generic: mv }, typeLine: 'Artifact Creature — Spacecraft' });

/** Pass until a question comes up or the stack is empty. */
const until = (s: GameState): GameState => {
  for (let n = 0; n < 40 && !s.upToAsks.length && !s.targetAsks.length && s.stack.length; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority') ?? legalActions(s)[0]!);
  return s;
};
const cast = (s: GameState, id: number, want: (a: Action) => boolean = () => true) => until(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && want(a))));
const yes = (s: GameState) => until(act(s, { type: 'UpToChoice', x: 1 }));
const no = (s: GameState) => until(act(s, { type: 'UpToChoice' }));
const goal = (s: GameState) => s.upToAsks[0]?.goal;
const swing = (s: GameState, id: number, target: number) => until(act(act(act(s, { type: 'PassMain' }), { type: 'Attack', id, target }), { type: 'DoneAttacking' }));
const use = (s: GameState, id: number, want: (a: Extract<Action, { type: 'Activate' }>) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id && want(a)));

describe('choices on enchantments', () => {
  it('Khans or Dragons on both Sieges', () => {
    for (const name of ['Frontier Siege', 'Outpost Siege']) {
      let s = blankGame();
      const id = give(s, 0, free(name));
      s = cast(s, id);
      expect(s.upToAsks[0]).toMatchObject({ goal: 'chosen', names: ['Khans', 'Dragons'], best: [0] });
      s = act(s, { type: 'UpToChoice', x: 1 });
      expect(s.objects[id]!.chosen).toBe('Dragons');
    }
  });

  it('Temur Ascendancy: the card is optional', () => {
    for (const [answer, drawn] of [[yes, 1], [no, 0]] as const) {
      let s = blankGame();
      give(s, 0, card('Temur Ascendancy'), 'battlefield');
      s = cast(s, give(s, 0, creature('Big', 5, 5, { cost: { generic: 0 } })));
      expect(goal(s)).toBe('mayDo');
      const before = s.players[0]!.hand.length;
      expect(answer(s).players[0]!.hand.length - before).toBe(drawn);
    }
  });

  it('Cosmic Crucible: a spell left alone does not use up the copy', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R']);
    give(s, 0, card('Cosmic Crucible'), 'battlefield');
    const [a, b] = [0, 1].map(() => give(s, 0, spell('Zap', 'instant', { generic: 0, R: 1 }, { target: 'player', effects: [{ k: 'damage', n: 3 }] })));
    const at1 = (x: Action) => x.type === 'Cast' && x.target?.t === 'player' && x.target.id === 1;
    s = no(cast(s, a!, at1));
    expect(s.players[1]!.life).toBe(37);
    s = cast(s, b!, at1);
    expect(goal(s)).toBe('mayDo');
    s = yes(s);
    for (let n = 0; n < 6 && (s.stack.length || s.upToAsks.length); n++) s = until(act(s, legalActions(s)[0]!));
    expect(s.players[1]!.life).toBe(31);
  });

  it('Oversold Cemetery and Witch’s Cottage: the target is optional', () => {
    for (const name of ['Oversold Cemetery', "Witch's Cottage"]) expect(card(name).triggers?.[0]?.mayTarget).toBe(true);
  });

  it('Annie Joins Up can hit a planeswalker', () => {
    let s = blankGame();
    const pw = give(s, 1, card('Sarkhan, the Dragonspeaker'), 'battlefield');
    s.objects[pw]!.loyalty = 4;
    s = cast(s, give(s, 0, free('Annie Joins Up')));
    if (s.targetAsks.length) s = until(act(s, legalActions(s)[0]!));
    expect(s.players[1]!.battlefield).not.toContain(pw);
  });

  it('Archnemesis: moving to the attacker is optional', () => {
    for (const [answer, seat] of [[yes, 1], [no, 2]] as const) {
      let s = blankGame();
      const aura = give(s, 0, card('Archnemesis'), 'battlefield');
      s.objects[aura]!.enchantedPlayer = 2;
      const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield', { ready: true });
      s.active = 1;
      s.decider = 1;
      s = swing(s, foe, 0);
      expect(goal(s)).toBe('mayDo');
      expect(s.upToAsks[0]!.player).toBe(0);
      expect(answer(s).objects[aura]!.enchantedPlayer).toBe(seat);
    }
  });

  it('Resourceful Defense: any number of each kind of counter', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    const rd = give(s, 0, card('Resourceful Defense'), 'battlefield');
    const from = give(s, 0, creature('From', 2, 2), 'battlefield');
    const to = give(s, 0, creature('To', 2, 2), 'battlefield');
    s.objects[from]!.counters = 3;
    s.objects[from]!.shield = 1;
    s = until(use(s, rd, (a) => a.from === from && a.target?.t === 'object' && a.target.id === to));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'moveCount', names: ['3 +1/+1 counters', '2 +1/+1 counters', '1 +1/+1 counter', 'none'] });
    s = act(s, { type: 'UpToChoice', x: 1 });
    expect(s.upToAsks[0]!.names).toEqual(['1 shield counter', 'none']);
    s = act(s, { type: 'UpToChoice', x: 1 });
    expect([s.objects[from]!.counters, s.objects[to]!.counters, s.objects[from]!.shield, s.objects[to]!.shield ?? 0]).toEqual([1, 2, 1, 0]);
  });

  it('Unification: which Spacecraft, from the hand or the graveyard, or none', () => {
    const start = () => {
      const s = blankGame();
      const inHand = give(s, 0, ship('Shuttle', 2));
      const inGy = give(s, 0, ship('Cruiser', 6), 'graveyard');
      const id = give(s, 0, { ...free('Unification'), type: 'sorcery', saga: undefined, spell: card('Unification').saga![1]! } as CardDef);
      return { s: cast(s, id), inHand, inGy };
    };
    const { s, inHand, inGy } = start();
    expect(s.upToAsks[0]).toMatchObject({ goal: 'spacecraft', best: [inGy], max: 1 });
    expect(until(act(s, { type: 'UpToChoice', id: inHand })).players[0]!.battlefield).toContain(inHand);
    expect(until(act(s, { type: 'UpToChoice', id: inGy })).players[0]!.battlefield).toContain(inGy);
    expect(no(s).players[0]!.battlefield).toEqual([]);
  });

  it('Rite of Ascension: one Warrior for each opponent attacked, and what it attacks', () => {
    let s = blankGame();
    give(s, 0, card('Rite of Ascension'), 'battlefield');
    const a = give(s, 0, creature('A', 2, 2), 'battlefield', { ready: true });
    s = swing(s, a, 1);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'redirect', names: ['P1', 'P2', 'P3'], best: [0] });
    const tok = s.combat!.attackers.at(-1)!.id;
    s = act(s, { type: 'UpToChoice', x: 2 });
    expect(s.combat!.attackers.find((x) => x.id === tok)!.target).toBe(3);
  });
});

describe('choices on lands', () => {
  it('Scavenger Grounds: any Desert can be the one sacrificed', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B']);
    const grounds = give(s, 0, card('Scavenger Grounds'), 'battlefield');
    const other = give(s, 0, { ...card('Forest'), name: 'Other Desert', typeLine: 'Land — Desert' } as CardDef, 'battlefield');
    give(s, 1, creature('Dead', 1, 1), 'graveyard');
    s = use(s, grounds);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'costSac', best: [grounds] });
    s = until(act(s, { type: 'UpToChoice', id: other }));
    expect(s.players[0]!.battlefield).toContain(grounds);
    expect(s.players[0]!.battlefield).not.toContain(other);
    expect(s.players[1]!.graveyard).toEqual([]);
  });

  it('Scavenger Grounds alone taps, then sacrifices itself', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B']);
    const grounds = give(s, 0, card('Scavenger Grounds'), 'battlefield');
    s = until(use(s, grounds));
    expect(s.players[0]!.exile).toContain(grounds);
    expect(s.objects[grounds]!.tapped).toBe(false);
  });

  it('Command Beacon asks which of two commanders', () => {
    let s = blankGame();
    const beacon = give(s, 0, card('Command Beacon'), 'battlefield');
    const [a, b] = ['One', 'Two'].map((n) => {
      const id = give(s, 0, creature(n, 2, 2), 'hand');
      s.players[0]!.hand = s.players[0]!.hand.filter((x) => x !== id);
      s.players[0]!.command.push(id);
      s.objects[id]!.isCommander = true;
      return id;
    }) as [number, number];
    s = until(use(s, beacon));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'commander', best: [a], exact: true });
    s = act(s, { type: 'UpToChoice', id: b });
    expect(s.players[0]!.hand).toEqual([b]);
    expect(s.players[0]!.command).toEqual([a]);
  });

  it('Avengers Tower: the rest go to the bottom in the chosen order', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const tower = give(s, 0, card('Avengers Tower'), 'battlefield');
    const rest = s.players[0]!.library.length;
    const [x, hero, y] = [creature('X', 1, 1), creature('Hero', 1, 1, { typeLine: 'Creature — Hero' }), creature('Y', 1, 1)].map((c) => give(s, 0, c, 'library')) as [number, number, number];
    s = until(use(s, tower, (a) => a.ability === 0));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'take', candidates: [hero] });
    s = until(act(s, { type: 'UpToChoice', id: hero }));
    expect(goal(s)).toBe('bottomOrder');
    for (const id of [y, x]) if (goal(s) === 'bottomOrder') s = act(s, { type: 'UpToChoice', id });
    expect(s.players[0]!.hand).toEqual([hero]);
    expect(s.players[0]!.library.slice(0, 2)).toEqual([y, x]);
    expect(s.players[0]!.library).toHaveLength(rest + 2);
  });

  it('Forge of Heroes can put a loyalty counter on a planeswalker commander', () => {
    const s = blankGame();
    const forge = give(s, 0, card('Forge of Heroes'), 'battlefield');
    const pw = give(s, 0, card('Sarkhan, the Dragonspeaker'), 'battlefield');
    Object.assign(s.objects[pw]!, { isCommander: true, loyalty: 4, enteredTurn: s.turn });
    const t = until(use(s, forge, (a) => a.target?.t === 'object' && a.target.id === pw));
    expect(t.objects[pw]!.loyalty).toBe(5);
  });
});

it('Tome of Legends enters with a page counter that its ability can use', () => {
  let s = blankGame();
  giveLands(s, 0, ['W']);
  const id = give(s, 0, free('Tome of Legends'));
  s = cast(s, id);
  expect(s.objects[id]).toMatchObject({ charge: 1, counters: 0 });
  s = until(use(s, id));
  expect(s.objects[id]!.charge ?? 0).toBe(0);
});
