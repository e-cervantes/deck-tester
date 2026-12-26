import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, xActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Doom Prevails (Marvel Super Heroes Commander) cards, compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const villain = (name: string, p: number, t: number, extra: Partial<CardDef> = {}) => creature(name, p, t, { typeLine: 'Creature — Human Villain', ...extra });
const land = (name = 'Swamp'): CardDef => ({ id: name, name, type: 'land', typeLine: `Basic Land — ${name}`, cost: { generic: 0 }, power: 0, toughness: 0 });
const castIt = (s: GameState, pred: (a: Extract<Action, { type: 'Cast' }>) => boolean) => act(s, find(s, (a) => a.type === 'Cast' && pred(a)));
const PASS = (s: GameState) => legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking' || a.type === 'PassMain' || a.type === 'DoneAttacking') ?? (legalActions(s)[0] as Action);

/** Resolve everything, discarding the chosen card whenever a discard is asked and aiming trigger targets at `aim`. */
function resolveDiscarding(s: GameState, pick: (s: GameState) => number | undefined, aim?: number): GameState {
  for (let n = 0; n < 100 && (s.stack.length || s.discards.length || s.targetAsks.length || s.upToAsks.length); n++) {
    if (s.upToAsks.length) {
      s = act(s, legalActions(s)[0] as Action);
      continue;
    }
    if (s.discards.length) {
      const id = pick(s);
      s = act(s, id !== undefined ? { type: 'Discard', id } : (legalActions(s).find((a) => a.type === 'Discard') as Action));
      continue;
    }
    if (s.targetAsks.length) {
      const acts = legalActions(s);
      s = act(s, acts.find((a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === aim) ?? (acts[0] as Action));
      continue;
    }
    s = act(s, { type: 'PassPriority' });
  }
  return resolveAll(s);
}

describe('Doom Prevails, batch 1', () => {
  it('connive: a nonland discard puts a +1/+1 counter on the conniver and fires "connives" triggers', () => {
    let s = blankGame();
    const kang = give(s, 0, card('Kang, Temporal Tyrant'), 'battlefield', { ready: true });
    give(s, 0, card('Iron Monger, Sadistic Tycoon'), 'battlefield');
    const other = give(s, 0, villain('Henchman', 1, 1), 'battlefield');
    const junk = give(s, 0, creature('Junk', 1, 1), 'hand');
    give(s, 0, land(), 'library');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: kang, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveDiscarding(s, () => junk);
    // Kang: +1 from conniving, +1 from Iron Monger. The other Villain gets Iron Monger's counter.
    expect(s.objects[kang]!.counters).toBe(2);
    expect(s.objects[other]!.counters).toBe(1);
    expect(s.players[0]!.discarded?.ids).toEqual([junk]);
  });

  it('connive with a land discard: no counter, and Doctor Doom drains each opponent', () => {
    let s = blankGame();
    give(s, 0, card('Doctor Doom, King of Latveria'), 'battlefield');
    const kang = give(s, 0, card('Kang, Temporal Tyrant'), 'battlefield', { ready: true });
    const swamp = give(s, 0, land(), 'hand');
    give(s, 0, creature('Top', 1, 1), 'library');
    give(s, 0, creature('Top2', 1, 1), 'library');
    // Doom's combat trigger: Kang connives first (discarding the drawn creature for a counter).
    s = resolveDiscarding(act(s, { type: 'PassMain' }), (t) => t.players[0]!.hand.find((id) => id !== swamp), kang);
    expect(s.objects[kang]!.counters).toBe(1);
    s = act(s, { type: 'Attack', id: kang, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveDiscarding(s, () => swamp);
    expect(s.objects[kang]!.counters).toBe(1);
    // 2 from Doctor Doom (a land was discarded), 1 from Kang (the second card drawn this turn).
    expect(s.players.slice(1).map((q) => q.life)).toEqual([37, 37, 37]);
  });

  it('Doctor Doom gives a Villain menace at the start of combat, and it connives', () => {
    let s = blankGame();
    give(s, 0, card('Doctor Doom, King of Latveria'), 'battlefield');
    const v = give(s, 0, villain('Goon', 2, 2), 'battlefield', { ready: true });
    const junk = give(s, 0, creature('Junk', 1, 1), 'hand');
    s = resolveDiscarding(act(s, { type: 'PassMain' }), () => junk, v);
    expect(s.objects[v]!.tempKeywords).toContain('menace');
    expect(s.objects[v]!.counters).toBe(1);
  });

  it('Prowler connives when another Villain enters; Baron Strucker has it connive once a turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const prowler = give(s, 0, card('Prowler, Clawed Thief'), 'battlefield');
    give(s, 0, card('Baron Strucker, HYDRA Overlord'), 'battlefield');
    const a = give(s, 0, villain('A', 1, 1, { cost: { generic: 1 } }), 'hand');
    const b = give(s, 0, villain('B', 1, 1, { cost: { generic: 1 } }), 'hand');
    for (let k = 0; k < 6; k++) give(s, 0, creature(`Filler${k}`, 1, 1), 'library');
    const hand0 = s.players[0]!.hand.length;
    s = resolveDiscarding(castIt(s, (x) => x.id === a), (t) => t.players[0]!.hand.find((id) => id !== b));
    // Prowler and A both connived (draw + discard each): hand is down only by A itself.
    expect(s.players[0]!.hand.length).toBe(hand0 - 1);
    expect(s.objects[prowler]!.counters).toBe(1);
    expect(s.objects[a]!.counters).toBe(1);
    s = resolveDiscarding(castIt(s, (x) => x.id === b), (t) => t.players[0]!.hand[0]);
    // Baron Strucker only once each turn: B doesn't connive.
    expect(s.objects[b]!.counters).toBe(0);
    expect(s.objects[prowler]!.counters).toBe(2);
  });

  it('Ultron pays {1} for a Robot Villain when a creature connives', () => {
    let s = blankGame();
    giveLands(s, 0, ['U']);
    const u = give(s, 0, card('Ultron, Unlimited'), 'battlefield', { ready: true });
    give(s, 0, creature('Junk', 1, 1), 'hand');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: u, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveDiscarding(s, (t) => t.players[0]!.hand.find((id) => t.objects[id]!.def.name === 'Junk'));
    const robots = s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name === 'Robot Villain');
    expect(robots).toHaveLength(1);
    expect(stats(s, robots[0]!)).toEqual([2, 2]);
  });

  it('mayhem: a card discarded this turn can be cast from the graveyard for its mayhem cost', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const abom = give(s, 0, card('Abomination, World Ravager'), 'hand');
    const loot = give(s, 0, spell('Loot', 'sorcery', { generic: 0 }, { effects: [{ k: 'rummage', n: 1 }] }), 'hand');
    s = resolveDiscarding(castIt(s, (a) => a.id === loot), () => abom);
    expect(s.players[0]!.graveyard).toContain(abom);
    s = resolveAll(castIt(s, (a) => a.id === abom && a.gy === 'mayhem'));
    expect(s.players[0]!.battlefield).toContain(abom);
    // Not on a later turn.
    const t = blankGame();
    const g = give(t, 0, card('Abomination, World Ravager'), 'graveyard');
    giveLands(t, 0, ['R', 'R', 'R', 'R', 'R']);
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === g)).toBe(false);
  });

  it('Terminate, Bedevil and Syphon Mind', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'R', 'B', 'B', 'B', 'B', 'R', 'B']);
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield');
    const rock = give(s, 2, { ...creature('Rock', 0, 0), type: 'artifact', typeLine: 'Artifact' }, 'battlefield');
    const term = give(s, 0, card('Terminate'), 'hand');
    s = resolveAll(castIt(s, (a) => a.id === term && a.target?.t === 'object' && a.target.id === ogre));
    expect(s.players[1]!.graveyard).toContain(ogre);
    const bed = give(s, 0, card('Bedevil'), 'hand');
    s = resolveAll(castIt(s, (a) => a.id === bed && a.target?.t === 'object' && a.target.id === rock));
    expect(s.players[2]!.graveyard).toContain(rock);
    for (const seat of [1, 2]) give(s, seat, creature(`Card${seat}`, 1, 1), 'hand');
    const sy = give(s, 0, card('Syphon Mind'), 'hand');
    const hand = s.players[0]!.hand.length;
    s = resolveDiscarding(castIt(s, (a) => a.id === sy), (t) => legalActions(t).find((a) => a.type === 'Discard') && (legalActions(t).find((a) => a.type === 'Discard') as Extract<Action, { type: 'Discard' }>).id);
    expect(s.players[1]!.hand.length + s.players[2]!.hand.length).toBe(0);
    expect(s.players[0]!.hand.length).toBe(hand - 1 + 2);
  });

  it('Toxic Deluge pays X life for -X/-X; the engine picks enough X for the toughest opposing creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const big = give(s, 1, creature('Big', 5, 5), 'battlefield');
    const mine = give(s, 0, creature('Mine', 7, 7), 'battlefield');
    const td = give(s, 0, card('Toxic Deluge'), 'hand');
    const c = find(s, (a) => a.type === 'Cast' && a.id === td) as Extract<Action, { type: 'Cast' }>;
    expect(c.x).toBe(5);
    expect(xActions(s, 0).some((a) => a.type === 'Cast' && a.id === td && a.x === 10)).toBe(true);
    s = resolveAll(act(s, c));
    expect(s.players[0]!.life).toBe(35);
    expect(s.players[1]!.graveyard).toContain(big);
    expect(stats(s, mine)).toEqual([2, 2]);
  });

  it('Kindred Dominance destroys every creature not of the chosen type', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B', 'B', 'B']);
    const v = give(s, 0, villain('Villain', 2, 2), 'battlefield');
    const ogre = give(s, 1, creature('Ogre', 3, 3, { typeLine: 'Creature — Ogre' }), 'battlefield');
    const kd = give(s, 0, card('Kindred Dominance'), 'hand');
    s = castIt(s, (a) => a.id === kd);
    while (!s.upToAsks.length) s = act(s, { type: 'PassPriority' }); // chosen as it resolves
    s = resolveAll(act(s, { type: 'UpToChoice', x: s.upToAsks[0]!.names!.indexOf('Villain') }));
    expect(s.players[0]!.battlefield).toContain(v);
    expect(s.players[1]!.graveyard).toContain(ogre);
  });

  it('The Frightful Four punishes only an opponent\'s first noncreature spell each turn', () => {
    let s = blankGame();
    give(s, 0, card('The Frightful Four'), 'battlefield');
    s.active = 1;
    s.decider = 1;
    giveLands(s, 1, ['U', 'U', 'U', 'U', 'U', 'U']);
    const a = give(s, 1, spell('Think', 'sorcery', { generic: 3 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    const b = give(s, 1, spell('Think2', 'sorcery', { generic: 2 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    s = resolveAll(castIt(s, (x) => x.id === a));
    expect(s.players[1]!.life).toBe(37);
    s = resolveAll(castIt(s, (x) => x.id === b));
    expect(s.players[1]!.life).toBe(37);
  });

  it('Titania gives other attackers melee; Chameleon copies your creature and keeps its name', () => {
    let s = blankGame();
    give(s, 0, card('Titania, Proud Pummeler'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const wolf = give(s, 0, creature('Wolf', 2, 2), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    s = act(s, { type: 'Attack', id: wolf, target: 2 });
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    expect(stats(s, bear)).toEqual([4, 4]);

    let t = blankGame();
    giveLands(t, 0, ['U', 'U', 'U', 'U']);
    const rhino = give(t, 0, creature('Rhino', 5, 5), 'battlefield');
    give(t, 1, creature('Their Giant', 9, 9), 'battlefield');
    const ch = give(t, 0, card('Chameleon, Master of Disguise'), 'hand');
    t = castIt(t, (a) => a.id === ch);
    for (let n = 0; n < 20 && t.stack.length && !t.upToAsks.length; n++) t = act(t, PASS(t));
    expect(t.upToAsks[0]!.candidates).toEqual([rhino]);
    t = resolveAll(act(t, { type: 'UpToChoice', id: rhino }));
    expect(t.objects[ch]!.def.name).toBe('Chameleon, Master of Disguise');
    expect(stats(t, ch)).toEqual([5, 5]);
  });
});
