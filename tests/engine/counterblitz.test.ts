import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

// Counter Blitz (FINAL FANTASY X) cards, compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};

const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const names = (s: GameState, seat: number, zone: 'battlefield' | 'hand' | 'graveyard' | 'exile') => s.players[seat]![zone].map((id) => s.objects[id]!.def.name);
/** Resolve the stack, aiming the first trigger that asks for a target at this object. */
function pickTarget(s: GameState, id: number): GameState {
  for (let n = 0; s.stack.length > 0 || s.targetAsks.length > 0; n++) {
    if (n > 100) throw new Error('stack never emptied');
    const acts = legalActions(s);
    const aim = acts.find((a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === id);
    s = act(s, aim ?? (s.targetAsks.length ? (acts[0] as Action) : { type: 'PassPriority' }));
  }
  return s;
}

const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);

/** Pass until seat 0's turn is over, taking the engine's pick for any choice on the way (end step triggers are left on the stack). */
function endTurn(s: GameState): GameState {
  for (let n = 0; s.active === 0 && s.status === 'playing'; n++) {
    if (n > 300) throw new Error('turn never ended');
    const acts = legalActions(s);
    s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
  }
  return s;
}

describe('Counter Blitz: counters', () => {
  it('Damning Verdict destroys only creatures with no counters (stun counters count)', () => {
    let s = blankGame();
    const plain = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const grown = give(s, 1, creature('Grown', 2, 2), 'battlefield');
    s.objects[grown]!.counters = 1;
    const stunned = give(s, 2, creature('Stunned', 2, 2), 'battlefield');
    s.objects[stunned]!.stun = 1;
    const verdict = give(s, 0, card('Damning Verdict'), 'hand');
    giveLands(s, 0, ['W', 'W', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === verdict)));
    expect(s.players[1]!.graveyard).toContain(plain);
    expect(s.players[1]!.battlefield).toContain(grown);
    expect(s.players[2]!.battlefield).toContain(stunned);
  });

  it('Hardened Scales adds one more counter on your creatures only; Duskshell Crawler gives them trample', () => {
    let s = blankGame();
    give(s, 0, card('Hardened Scales'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const theirs = give(s, 1, creature('Theirs', 2, 2), 'battlefield');
    const crawler = give(s, 0, card('Duskshell Crawler'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === crawler));
    s = pickTarget(s, bear);
    expect(s.objects[bear]!.counters).toBe(2);
    // On an opponent's creature Scales does nothing.
    const crawler2 = give(s, 0, card('Duskshell Crawler'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === crawler2));
    s = pickTarget(s, theirs);
    expect(s.objects[theirs]!.counters).toBe(1);
    s = act(s, { type: 'PassMain' });
    expect(s.objects[bear]!.grantKw ?? []).toContain('trample');
    expect(s.objects[theirs]!.grantKw ?? []).not.toContain('trample');
  });

  it('Inexorable Tide proliferates on each spell; Path to Exile gives the exiled creature’s controller a tapped basic', () => {
    let s = blankGame();
    give(s, 0, card('Inexorable Tide'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s.objects[bear]!.counters = 1;
    const target = give(s, 1, creature('Target', 4, 4), 'battlefield');
    const path = give(s, 0, card('Path to Exile'), 'hand');
    giveLands(s, 0, ['W']);
    const lands = s.players[1]!.battlefield.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === path && JSON.stringify(a.target) === JSON.stringify({ t: 'object', id: target }))));
    expect(s.objects[bear]!.counters).toBe(2);
    expect(s.players[1]!.exile).toContain(target);
    expect(s.players[1]!.battlefield.length).toBe(lands);
    const land = s.players[1]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.type === 'land');
    expect(land?.tapped).toBe(true);
  });

  it('Path to Exile: the exiled creature’s controller makes the search choice, and may find nothing', () => {
    let s = blankGame();
    const target = give(s, 1, creature('Target', 4, 4), 'battlefield');
    const path = give(s, 0, card('Path to Exile'), 'hand');
    giveLands(s, 0, ['W']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === path && JSON.stringify(a.target) === JSON.stringify({ t: 'object', id: target })));
    while (!s.searchAsks.length) s = act(s, { type: 'PassPriority' });
    expect(s.searchAsks[0]!.player).toBe(1);
    expect(s.decider).toBe(1);
    s = act(s, { type: 'SearchChoice' });
    expect(s.players[1]!.battlefield).toEqual([]);
  });

  it('Farseek finds a non-Forest basic type tapped; Three Visits finds a Forest untapped', () => {
    let s = blankGame();
    for (const n of ['Forest', 'Plains', 'Island']) give(s, 0, card(n), 'library');
    const farseek = give(s, 0, card('Farseek'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === farseek));
    while (!s.searchAsks.length) s = act(s, { type: 'PassPriority' });
    const found = legalActions(s).map((a) => (a as { name?: string }).name).filter(Boolean);
    expect(found).toEqual(expect.arrayContaining(['Plains', 'Island']));
    expect(found).not.toContain('Forest');
    s = resolveAll(act(s, { type: 'SearchChoice', name: 'Island' }));
    const island = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Island')!;
    expect(island.tapped).toBe(true);

    const visits = give(s, 0, card('Three Visits'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === visits));
    while (!s.searchAsks.length) s = act(s, { type: 'PassPriority' });
    expect(legalActions(s).map((a) => (a as { name?: string }).name).filter(Boolean)).toEqual(['Forest']);
    s = resolveAll(act(s, { type: 'SearchChoice', name: 'Forest' }));
    const forest = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Forest')!;
    expect(forest.tapped).toBe(false);
  });

  it('Chocobo Knights gives double strike to creatures with counters; Sphere Grid and Bred for the Hunt trigger on each hit', () => {
    let s = blankGame();
    give(s, 0, card('Chocobo Knights'), 'battlefield');
    give(s, 0, card('Sphere Grid'), 'battlefield');
    give(s, 0, card('Bred for the Hunt'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s.objects[bear]!.counters = 1;
    const plain = give(s, 0, creature('Plain', 2, 2), 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = attack(s, [bear, plain], 1);
    s = resolveAll(s);
    // Bear: 3 first-strike damage, then 3 regular; Plain: 2. Sphere Grid: +1 counter per hit.
    expect(s.objects[bear]!.tempKeywords).toContain('doubleStrike');
    expect(s.objects[plain]!.tempKeywords).not.toContain('doubleStrike');
    expect(s.players[1]!.life).toBe(40 - 3 - 3 - 2);
    expect(s.objects[bear]!.counters).toBe(3);
    expect(s.objects[plain]!.counters).toBe(1);
    // Bred for the Hunt: only hits by a creature that had a +1/+1 counter draw (the bear, twice).
    expect(s.players[0]!.hand.length).toBe(hand + 2);
    // Unlock Ability: creatures with +1/+1 counters have reach and trample.
    s = act(s, legalActions(s).find((a) => PASSES.has(a.type)) as Action);
    expect(s.objects[plain]!.grantKw ?? []).toEqual(expect.arrayContaining(['reach', 'trample']));
  });

  it('Grateful Apparition proliferates when it deals combat damage to a player', () => {
    let s = blankGame();
    const ghost = give(s, 0, card('Grateful Apparition'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s.objects[bear]!.counters = 2;
    s = resolveAll(attack(s, [ghost], 1));
    expect(s.objects[bear]!.counters).toBe(3);
  });

  it('Lord Jyscal Guado investigates at the end step of a turn in which its controller put a counter on a creature', () => {
    let s = blankGame();
    give(s, 0, card('Lord Jyscal Guado'), 'battlefield');
    s = resolveAll(endTurn(s));
    expect(names(s, 0, 'battlefield')).not.toContain('Clue');
    // Seat 1's turn: seat 0 put no counter, so no Clue at that end step either.
    for (let n = 0; s.active !== 0; n++) {
      if (n > 600) throw new Error('round never ended');
      const acts = legalActions(s);
      s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
    }
    expect(names(s, 0, 'battlefield')).not.toContain('Clue');
    s = { ...s, step: 'main1' as const };
    const crawler = give(s, 0, card('Duskshell Crawler'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === crawler)));
    s = resolveAll(endTurn(s));
    expect(names(s, 0, 'battlefield').filter((n) => n === 'Clue')).toHaveLength(1);
  });

  it('Tireless Tracker grows when you sacrifice a Clue', () => {
    let s = blankGame();
    const tracker = give(s, 0, card('Tireless Tracker'), 'battlefield');
    const forest = give(s, 0, card('Forest'), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === forest)));
    const clue = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Clue')!;
    expect(clue).toBeDefined();
    const hand = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === clue)));
    expect(s.objects[tracker]!.counters).toBe(1);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Inspiring Call draws per creature with a +1/+1 counter and makes those indestructible', () => {
    let s = blankGame();
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const b = give(s, 0, creature('B', 2, 2), 'battlefield');
    const c = give(s, 0, creature('C', 2, 2), 'battlefield');
    s.objects[a]!.counters = 1;
    s.objects[b]!.counters = 2;
    const call = give(s, 0, card('Inspiring Call'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G']);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === call)));
    expect(s.players[0]!.hand.length).toBe(hand - 1 + 2);
    expect(s.objects[a]!.tempKeywords).toContain('indestructible');
    expect(s.objects[b]!.tempKeywords).toContain('indestructible');
    expect(s.objects[c]!.tempKeywords).not.toContain('indestructible');
    expect(stats(s, a)).toEqual([3, 3]);
  });
});
