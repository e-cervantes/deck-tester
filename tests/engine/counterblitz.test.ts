import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, manaAvailable, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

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

  it('Hardened Scales adds one to everything a creature enters with, once for each Scales', () => {
    const enter = (name: string, lands: string[], scales: number, x?: number, tromell = false, seat = 0) => {
      let s = blankGame();
      for (let i = 0; i < scales; i++) give(s, seat, card('Hardened Scales'), 'battlefield');
      if (tromell) give(s, 0, card("Tromell, Seymour's Butler"), 'battlefield');
      const id = give(s, 0, card(name), 'hand');
      giveLands(s, 0, lands as Parameters<typeof giveLands>[2]);
      s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && (x === undefined || a.x === x))));
      return s.objects[id]!.counters;
    };
    const w = (n: number) => Array(n).fill('W') as string[];
    expect([0, 1, 2].map((n) => enter('Scholar of New Horizons', w(2), n))).toEqual([1, 2, 3]);
    expect([0, 1, 2].map((n) => enter('Rampant Rejuvenator', ['G', 'G', 'G', 'G'], n))).toEqual([2, 3, 4]);
    expect([0, 1, 2].map((n) => enter('Walking Ballista', w(4), n, 2))).toEqual([2, 3, 4]);
    // Tromell's counter comes in the same event, so one Scales still adds one.
    expect([0, 1].map((n) => enter('Walking Ballista', w(4), n, 2, true))).toEqual([3, 4]);
    // An opponent's Scales does nothing for you.
    expect(enter('Walking Ballista', w(4), 1, 2, false, 1)).toBe(2);
  });

  it('Hardened Scales counts for a creature that returns with a counter (undying), and Yuna’s two extra', () => {
    let s = blankGame();
    give(s, 0, card('Hardened Scales'), 'battlefield');
    const id = give(s, 0, { ...creature('Undying Bear', 2, 2), undying: true }, 'battlefield');
    s = act(s, { type: 'PassMain' });
    s.objects[id]!.damage = 5;
    s = resolveAll(act(s, legalActions(s)[0]!));
    expect(s.players[0]!.battlefield).toContain(id);
    expect(s.objects[id]!.counters).toBe(2);

    s = blankGame();
    give(s, 0, card('Hardened Scales'), 'battlefield');
    s.players[0]!.grandSummon = { turn: s.turn, n: 1 };
    const bear = give(s, 0, creature('Bear', 2, 2, { cost: { generic: 1 } }), 'hand');
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === bear)));
    expect(s.objects[bear]!.counters).toBe(3);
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
    // Bear: 3 first-strike damage, a counter from Sphere Grid, then 4 regular; Plain: 2.
    expect(s.objects[bear]!.tempKeywords).toContain('doubleStrike');
    expect(s.objects[plain]!.tempKeywords).not.toContain('doubleStrike');
    expect(s.players[1]!.life).toBe(40 - 3 - 4 - 2);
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

describe('Counter Blitz batch 2', () => {
  const rock = (): CardDef => ({ id: 'Rock', name: 'Rock', type: 'artifact', cost: { generic: 1 }, power: 0, toughness: 0 });
  const charm = (): CardDef => ({ id: 'Charm', name: 'Charm', type: 'enchantment', cost: { generic: 1 }, power: 0, toughness: 0 });
  const kill = () => spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] });
  const bolt = () => spell('Bolt', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'damage', n: 3 }] });
  const at = (s: GameState, id: number, target: number) => find(s, (a) => a.type === 'Cast' && a.id === id && a.target?.t === 'object' && a.target.id === target);
  /** Answer the current up-to ask with these creatures, then stop. */
  const upTo = (s: GameState, ids: number[]) => {
    for (const id of ids) s = act(s, { type: 'UpToChoice', id });
    return s.upToAsks.length ? act(s, { type: 'UpToChoice' }) : s;
  };

  it('Protection Magic: the caster chooses up to three creatures; a shield counter stops one destroy and one damage', () => {
    let s = blankGame();
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const b = give(s, 0, creature('B', 2, 2), 'battlefield');
    const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield');
    const pm = give(s, 0, card('Protection Magic'), 'hand');
    giveLands(s, 0, ['W', 'W']);
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === pm));
    for (let i = 0; i < 20 && !s.upToAsks.length; i++) s = act(s, legalActions(s)[0]!);
    expect(s.upToAsks[0]).toMatchObject({ what: 'shield', max: 3 });
    expect(legalActions(s)).toContainEqual({ type: 'UpToChoice', id: foe }); // any creature
    s = resolveAll(upTo(s, [a, b]));
    expect([s.objects[a]!.shield, s.objects[b]!.shield, s.objects[foe]!.shield ?? 0]).toEqual([1, 1, 0]);
    const k = give(s, 1, kill(), 'hand');
    const k2 = give(s, 1, kill(), 'hand');
    const z = give(s, 1, bolt(), 'hand');
    s.active = 1;
    s.decider = 1;
    s = resolveAll(act(s, at(s, k, a)));
    expect(s.players[0]!.battlefield).toContain(a);
    expect(s.objects[a]!.shield ?? 0).toBe(0);
    s = resolveAll(act(s, at(s, k2, a)));
    expect(s.players[0]!.graveyard).toContain(a);
    s = resolveAll(act(s, at(s, z, b)));
    expect(s.players[0]!.battlefield).toContain(b);
    expect(s.objects[b]!.damage).toBe(0);
    expect(s.objects[b]!.shield ?? 0).toBe(0);
  });

  it('Generous Patron supports two other creatures and draws when a counter goes on a creature you do not control', () => {
    let s = blankGame();
    const mine = give(s, 0, creature('Mine', 2, 2), 'battlefield');
    const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield');
    const gp = give(s, 0, card('Generous Patron'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G']);
    const hand = s.players[0]!.hand.length - 1;
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === gp));
    for (let i = 0; i < 20 && !s.upToAsks.length; i++) s = act(s, legalActions(s)[0]!);
    expect(legalActions(s)).not.toContainEqual({ type: 'UpToChoice', id: gp }); // "other"
    s = resolveAll(upTo(s, [mine, foe]));
    expect([s.objects[mine]!.counters, s.objects[foe]!.counters]).toEqual([1, 1]);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Summon: Ixion exiles an opposing creature until it leaves, then supports your creatures and gains life', () => {
    let s = blankGame();
    const foe = give(s, 1, creature('Foe', 4, 4), 'battlefield');
    const ix = give(s, 0, card('Summon: Ixion'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === ix)));
    expect(s.players[1]!.exile).toContain(foe);
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(act(s, at(s, k, ix)));
    expect(s.players[1]!.battlefield).toContain(foe);
  });

  it("O'aka draws by removing a counter from a nonland permanent you control (a stun counter first)", () => {
    let s = blankGame();
    const oaka = give(s, 0, card("O'aka, Traveling Merchant"), 'battlefield', { ready: true });
    const big = give(s, 0, creature('Big', 2, 2), 'battlefield');
    s.objects[big]!.counters = 2;
    s.objects[big]!.stun = 1;
    const hand = s.players[0]!.hand.length;
    const opts = legalActions(s).filter((a) => a.type === 'Activate' && a.id === oaka);
    expect(opts).toEqual([{ type: 'Activate', id: oaka, ability: 0, from: big }]);
    s = resolveAll(act(s, opts[0]!));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect([s.objects[big]!.stun, s.objects[big]!.counters]).toEqual([0, 2]);
  });

  it('Scholar of New Horizons finds a Plains: tapped onto the battlefield when an opponent has more lands, else to hand', () => {
    const run = (oppLands: number) => {
      let s = blankGame();
      const sch = give(s, 0, card('Scholar of New Horizons'), 'battlefield', { ready: true });
      s.objects[sch]!.counters = 1;
      const plains = give(s, 0, card('Plains'), 'library');
      giveLands(s, 1, Array(oppLands).fill('W'));
      s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === sch)));
      expect(s.objects[sch]!.counters).toBe(0);
      return s.players[0]!.battlefield.includes(plains) ? (s.objects[plains]!.tapped ? 'field tapped' : 'field') : s.players[0]!.hand.includes(plains) ? 'hand' : 'library';
    };
    expect(run(2)).toBe('field tapped');
    expect(run(0)).toBe('hand');
  });

  it('Walking Ballista pays X twice, enters with X counters and pings by removing them', () => {
    let s = blankGame();
    const wb = give(s, 0, card('Walking Ballista'), 'hand');
    const foe = give(s, 1, creature('Foe', 1, 1), 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    const c = find(s, (a) => a.type === 'Cast' && a.id === wb) as Extract<Action, { type: 'Cast' }>;
    expect(c.x).toBe(2);
    s = resolveAll(act(s, c));
    expect(s.objects[wb]!.counters).toBe(2);
    expect(stats(s, wb)).toEqual([2, 2]);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === wb && a.target?.t === 'object' && a.target.id === foe)));
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(s.objects[wb]!.counters).toBe(1);
  });

  it('Chasm Skulker leaves islandwalking Squids, one per counter it had', () => {
    let s = blankGame();
    const cs = give(s, 0, card('Chasm Skulker'), 'battlefield');
    s.objects[cs]!.counters = 2;
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(act(s, at(s, k, cs)));
    const squids = s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name === 'Squid');
    expect(squids).toHaveLength(2);
    expect(s.objects[squids[0]!]!.def.keywords).toContain('islandwalk');
  });

  it('Rampant Rejuvenator enters with two counters and finds that many basics when it dies', () => {
    let s = blankGame();
    const rr = give(s, 0, card('Rampant Rejuvenator'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === rr)));
    expect(stats(s, rr)).toEqual([2, 2]);
    const lands = s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land').length;
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(act(s, at(s, k, rr)));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land').length).toBe(lands + 2);
  });

  it('Bane of Progress destroys every artifact and enchantment and grows by one for each', () => {
    let s = blankGame();
    give(s, 0, rock(), 'battlefield');
    give(s, 1, rock(), 'battlefield');
    give(s, 2, charm(), 'battlefield');
    const bp = give(s, 0, card('Bane of Progress'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === bp)));
    expect(s.objects[bp]!.counters).toBe(3);
    expect(s.players.flatMap((p) => p.battlefield).filter((id) => ['Rock', 'Charm'].includes(s.objects[id]!.def.name))).toEqual([]);
  });

  it('Evolve grows Gyre Sage (which then taps for G per counter) and Fathom Mage draws for each counter', () => {
    let s = blankGame();
    const gs = give(s, 0, card('Gyre Sage'), 'battlefield', { ready: true });
    const fm = give(s, 0, card('Fathom Mage'), 'battlefield', { ready: true });
    const small = give(s, 0, creature('Small', 1, 1), 'hand');
    const big = give(s, 0, creature('Big', 3, 3), 'hand');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === small)));
    expect([s.objects[gs]!.counters, s.objects[fm]!.counters]).toEqual([0, 0]); // 1/1 is not bigger than 1/2 or 1/1
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === big)));
    expect([s.objects[gs]!.counters, s.objects[fm]!.counters]).toEqual([1, 1]);
    expect(s.players[0]!.hand.length).toBe(hand - 2 + 1); // cast two, Fathom Mage drew one
    for (const id of s.players[0]!.battlefield) if (s.objects[id]!.def.type === 'land') s.objects[id]!.tapped = true;
    expect(manaAvailable(s, 0).total).toBe(1);
  });
});

describe('Counter Blitz batch 3', () => {
  const kill = () => spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] });
  const at = (s: GameState, id: number, target: number) => find(s, (a) => a.type === 'Cast' && a.id === id && a.target?.t === 'object' && a.target.id === target);
  const castIt = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id));
  /** Pass until the active player's end step triggers have resolved and the turn moves on. */
  const endTurn = (s: GameState) => {
    const me = s.active;
    for (let n = 0; n < 60 && s.active === me && s.status === 'playing'; n++) {
      const l = legalActions(s);
      s = act(s, l.find((a) => a.type === 'PassPriority' || a.type === 'PassMain' || a.type === 'DoneAttacking') ?? l[0]!);
    }
    // End step triggers resolve as the next turn starts.
    return resolveAll(s);
  };

  it('Lulu puts a stun counter on an attacker of its controller’s choice', () => {
    let s = blankGame();
    give(s, 0, card('Lulu, Stern Guardian'), 'battlefield');
    const a = give(s, 1, creature('A', 2, 2), 'battlefield', { ready: true });
    const b = give(s, 1, creature('B', 3, 3), 'battlefield', { ready: true });
    s.active = 1;
    s.decider = 1;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: a, target: 0 });
    s = act(s, { type: 'Attack', id: b, target: 0 });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; n < 10 && !s.targetAsks.length; n++) s = act(s, legalActions(s)[0]!);
    expect(legalActions(s).filter((x) => x.type === 'ChooseTarget')).toHaveLength(2);
    s = resolveAll(act(s, { type: 'ChooseTarget', item: s.targetAsks[0]!, target: { t: 'object', id: a } }));
    expect([s.objects[a]!.stun, s.objects[b]!.stun]).toEqual([1, 0]);
  });

  it('Shelinda grows a smaller entering creature, or herself', () => {
    let s = blankGame();
    const sh = give(s, 0, card('Shelinda, Yevon Acolyte'), 'battlefield');
    const small = give(s, 0, creature('Small', 1, 1), 'hand');
    const big = give(s, 0, creature('Big', 3, 3), 'hand');
    giveLands(s, 0, ['G', 'G']);
    s = resolveAll(castIt(s, small));
    expect([s.objects[small]!.counters, s.objects[sh]!.counters]).toEqual([1, 0]);
    s = resolveAll(castIt(s, big));
    expect([s.objects[big]!.counters, s.objects[sh]!.counters]).toEqual([0, 1]);
  });

  it('Wakka destroys up to one artifact of the player it hit (its controller chooses), grows, then grows the team at the end step', () => {
    let s = blankGame();
    const w = give(s, 0, card('Wakka, Devoted Guardian'), 'battlefield', { ready: true });
    const mate = give(s, 0, creature('Mate', 1, 1), 'battlefield');
    const cheap = give(s, 1, { id: 'Cheap', name: 'Cheap', type: 'artifact', cost: { generic: 1 }, power: 0, toughness: 0 }, 'battlefield');
    const dear = give(s, 1, { id: 'Dear', name: 'Dear', type: 'artifact', cost: { generic: 5 }, power: 0, toughness: 0 }, 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: w, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; n < 30 && !s.upToAsks.length; n++) s = act(s, legalActions(s)[0]!);
    expect(s.upToAsks[0]).toMatchObject({ what: 'destroy', best: [dear] });
    s = act(s, { type: 'UpToChoice', id: cheap });
    s = resolveAll(s);
    expect(s.players[1]!.graveyard).toContain(cheap);
    expect(s.players[1]!.battlefield).toContain(dear);
    expect(s.objects[w]!.counters).toBe(1);
    s = endTurn(s);
    expect(s.objects[mate]!.counters).toBe(1);
  });

  it('Wakka destroying an artifact token logs it without crashing (the token is gone at once)', () => {
    let s = blankGame();
    s.logging = true;
    const w = give(s, 0, card('Wakka, Devoted Guardian'), 'battlefield', { ready: true });
    const treasure = give(s, 1, { id: 'token:Treasure', name: 'Treasure', type: 'artifact', cost: { generic: 0 }, power: 0, toughness: 0 }, 'battlefield', { token: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: w, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; n < 30 && !s.upToAsks.length; n++) s = act(s, legalActions(s)[0]!);
    s = act(s, { type: 'UpToChoice', id: treasure });
    s = resolveAll(s);
    expect(s.players[1]!.battlefield).not.toContain(treasure);
    expect(s.log.some((l) => l.includes('destroys Treasure'))).toBe(true);
  });

  it('Maester Seymour puts counters equal to its power on another creature, and monstrosity counts counters', () => {
    let s = blankGame();
    const ms = give(s, 0, card('Maester Seymour'), 'battlefield');
    const ally = give(s, 0, creature('Ally', 2, 2), 'battlefield');
    s.objects[ms]!.counters = 2; // power 3
    s = act(s, { type: 'PassMain' });
    s = resolveAll(s);
    expect(s.objects[ally]!.counters).toBe(3);
    s.step = 'main1';
    s.combat = null;
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === ms)));
    expect(s.objects[ms]!.counters).toBe(2 + 5);
    expect(s.objects[ms]!.monstrous).toBe(true);
  });

  it('Tromell gives other nontoken creatures an extra counter and proliferates once per creature that entered this turn', () => {
    let s = blankGame();
    const tr = give(s, 0, card("Tromell, Seymour's Butler"), 'battlefield', { ready: true });
    const a = give(s, 0, creature('A', 1, 1), 'hand');
    const b = give(s, 0, creature('B', 1, 1), 'hand');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = resolveAll(castIt(s, a));
    s = resolveAll(castIt(s, b));
    expect([s.objects[a]!.counters, s.objects[b]!.counters, s.objects[tr]!.counters]).toEqual([1, 1, 0]);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === tr)));
    expect([s.objects[a]!.counters, s.objects[b]!.counters]).toEqual([3, 3]);
  });

  it('Path of Discovery: a land on top goes to hand; otherwise a counter, then the player keeps the card or bins it', () => {
    let s = blankGame();
    give(s, 0, card('Path of Discovery'), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'hand');
    const b = give(s, 0, creature('B', 1, 1), 'hand');
    giveLands(s, 0, ['G', 'G']);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(castIt(s, a));
    expect(s.objects[a]!.counters).toBe(0);
    expect(s.players[0]!.hand.length).toBe(hand); // cast one, got the land
    const top = give(s, 0, creature('Top', 5, 5), 'library');
    s = castIt(s, b);
    for (let n = 0; n < 20 && !s.scryAsks.length; n++) s = act(s, legalActions(s)[0]!);
    expect(s.objects[b]!.counters).toBe(1);
    s = resolveAll(act(s, { type: 'ScryChoice', id: top, top: false }));
    expect(s.players[0]!.graveyard).toContain(top);
  });

  it('Forgotten Ancient grows on any spell and may move its counters at upkeep', () => {
    let s = blankGame();
    const fa = give(s, 0, card('Forgotten Ancient'), 'battlefield');
    const ally = give(s, 0, creature('Ally', 2, 2), 'battlefield');
    const z = give(s, 1, spell('Zap', 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] }), 'hand');
    s.decider = 1;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === z)));
    expect(s.objects[fa]!.counters).toBe(1);
    s.objects[fa]!.counters = 2;
    s.active = 3;
    s.decider = 3;
    s.step = 'main2';
    s.combat = null;
    for (let n = 0; n < 30 && !s.upToAsks.length && s.status === 'playing'; n++) {
      const l = legalActions(s);
      s = act(s, l.find((a) => a.type === 'PassPriority' || a.type === 'PassMain') ?? l[0]!);
    }
    expect(s.upToAsks[0]).toMatchObject({ what: 'move', max: 2, best: [] });
    s = act(s, { type: 'UpToChoice', id: ally });
    if (s.upToAsks.length) s = act(s, { type: 'UpToChoice' });
    expect([s.objects[fa]!.counters, s.objects[ally]!.counters]).toEqual([1, 1]);
  });

  it('Incubation Druid taps for a colour your lands make, three of it with a +1/+1 counter; adapt 3', () => {
    let s = blankGame();
    const d = give(s, 0, card('Incubation Druid'), 'battlefield', { ready: true });
    giveLands(s, 0, ['U']);
    s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land').forEach((id) => (s.objects[id]!.tapped = true));
    expect(manaAvailable(s, 0)).toMatchObject({ total: 1, colors: { U: 1 } });
    s.objects[d]!.counters = 1;
    expect(manaAvailable(s, 0).total).toBe(3);
    s.objects[d]!.counters = 0;
    for (const id of s.players[0]!.battlefield) s.objects[id]!.tapped = false;
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s.objects[d]!.tapped = true;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === d)));
    expect(s.objects[d]!.counters).toBe(3);
  });

  it('Everflowing Chalice: kicked X times for {2} each, enters with X charge counters and taps for that much', () => {
    let s = blankGame();
    const ec = give(s, 0, card('Everflowing Chalice'), 'hand');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    const c = find(s, (a) => a.type === 'Cast' && a.id === ec) as Extract<Action, { type: 'Cast' }>;
    expect(c.x).toBe(2);
    s = resolveAll(act(s, c));
    expect(s.objects[ec]!.charge).toBe(2);
    expect(manaAvailable(s, 0).byId[ec]).toBe(2);
  });

  it('Forge of Heroes puts a counter on a commander that entered this turn', () => {
    let s = blankGame();
    const fh = give(s, 0, card('Forge of Heroes'), 'battlefield');
    const cmd = give(s, 0, creature('Cmd', 2, 2), 'hand');
    s.objects[cmd]!.isCommander = true;
    const old = give(s, 0, creature('Old', 2, 2), 'battlefield');
    s.objects[old]!.isCommander = true;
    giveLands(s, 0, ['G']);
    s = resolveAll(castIt(s, cmd));
    s.objects[fh]!.tapped = false; // the spell may have been paid with it
    const acts = legalActions(s).filter((a) => a.type === 'Activate' && a.id === fh);
    expect(acts.map((a) => (a as Extract<Action, { type: 'Activate' }>).target)).toEqual([{ t: 'object', id: cmd }]);
    s = resolveAll(act(s, acts[0]!));
    expect(s.objects[cmd]!.counters).toBe(1);
  });

  it('Nesting Grounds moves a +1/+1 counter to your creature, or a stun counter to an opponent’s', () => {
    let s = blankGame();
    const ng = give(s, 0, card('Nesting Grounds'), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 1, 1), 'battlefield');
    const foe = give(s, 1, creature('Foe', 1, 1), 'battlefield');
    s.objects[a]!.counters = 1;
    s.objects[a]!.stun = 1;
    giveLands(s, 0, ['G', 'G']);
    const mv = (to: number) => find(s, (x) => x.type === 'Activate' && x.id === ng && x.from === a && x.target?.t === 'object' && x.target.id === to);
    s = resolveAll(act(s, mv(b)));
    expect([s.objects[a]!.counters, s.objects[a]!.stun, s.objects[b]!.counters]).toEqual([0, 1, 1]);
    s.objects[ng]!.tapped = false;
    s = resolveAll(act(s, mv(foe)));
    expect([s.objects[a]!.stun, s.objects[foe]!.stun]).toEqual([0, 1]);
  });

  it('Rikku: a creature you put a counter on can’t be blocked this turn; Steal moves a counter from an opponent’s creature', () => {
    let s = blankGame();
    const rk = give(s, 0, card('Rikku, Resourceful Guardian'), 'battlefield', { ready: true });
    const mine = give(s, 0, creature('Mine', 1, 1), 'battlefield');
    const foe = give(s, 1, creature('Foe', 1, 1), 'battlefield');
    s.objects[foe]!.counters = 2;
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === rk && a.from === foe && a.target?.t === 'object' && a.target.id === mine)));
    expect([s.objects[foe]!.counters, s.objects[mine]!.counters]).toEqual([1, 1]);
    expect(s.objects[mine]!.tempKeywords).toContain('unblockable');
  });

  it('Together Forever supports two creatures; a marked creature returns to its owner’s hand when it dies this turn', () => {
    let s = blankGame();
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const tf = give(s, 0, card('Together Forever'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    s = resolveAll(castIt(s, tf));
    expect(s.objects[a]!.counters).toBe(1);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === tf && x.target?.t === 'object' && x.target.id === a)));
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(act(s, at(s, k, a)));
    expect(s.players[0]!.hand).toContain(a);
  });

  it('Luminous Broodmoth returns your creature without flying with a flying counter; one that has flying stays dead', () => {
    let s = blankGame();
    give(s, 0, card('Luminous Broodmoth'), 'battlefield');
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(act(s, at(s, k, a)));
    expect(s.players[0]!.battlefield).toContain(a);
    expect(s.objects[a]!.counterKeywords).toEqual(['flying']);
    const k2 = give(s, 0, kill(), 'hand');
    s = resolveAll(act(s, at(s, k2, a)));
    expect(s.players[0]!.graveyard).toContain(a);
  });

  it('Gatta and Luzzu turns damage to the chosen creature this turn into +1/+1 counters', () => {
    let s = blankGame();
    const a = give(s, 0, creature('A', 2, 2), 'battlefield');
    const gl = give(s, 0, card('Gatta and Luzzu'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    s = castIt(s, gl);
    for (let n = 0; n < 20 && (s.stack.length || s.targetAsks.length); n++) {
      const l = legalActions(s);
      s = act(s, l.find((x) => x.type === 'ChooseTarget' && x.target.t === 'object' && x.target.id === a) ?? (s.targetAsks.length ? l[0]! : { type: 'PassPriority' }));
    }
    const bolt = give(s, 1, spell('Bolt', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'damage', n: 3 }] }), 'hand');
    s.decider = 1;
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === bolt && x.target?.t === 'object' && x.target.id === a)));
    expect(s.players[0]!.battlefield).toContain(a);
    expect([s.objects[a]!.damage, s.objects[a]!.counters]).toEqual([0, 3]);
  });
});

describe('Counter Blitz batch 4', () => {
  const kill = () => spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] });
  type CastAction = Extract<Action, { type: 'Cast' }>;
  const castIt = (s: GameState, id: number, extra: (a: CastAction) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id && extra(a)));
  /** Pass until the active player's end step triggers have resolved and the turn moves on. */
  const endTurn = (s: GameState) => {
    const me = s.active;
    for (let n = 0; n < 60 && s.active === me && s.status === 'playing'; n++) {
      const l = legalActions(s);
      s = act(s, l.find((a) => a.type === 'PassPriority' || a.type === 'PassMain' || a.type === 'DoneAttacking') ?? l[0]!);
    }
    return resolveAll(s);
  };
  const toMain2 = (s: GameState) => {
    for (let n = 0; n < 60 && s.step !== 'main2'; n++) {
      const l = legalActions(s);
      s = act(s, l.find((a) => PASSES.has(a.type)) ?? l[0]!);
    }
    return s;
  };

  it('Auron grows as it attacks and exiles a weaker creature of the defender until it leaves', () => {
    let s = blankGame();
    const au = give(s, 0, card('Auron, Venerated Guardian'), 'battlefield', { ready: true });
    const weak = give(s, 1, creature('Weak', 2, 2), 'battlefield');
    const even = give(s, 1, creature('Even', 3, 3), 'battlefield');
    s = attack(s, [au], 1);
    expect(s.objects[au]!.counters).toBe(1);
    expect(names(s, 1, 'exile')).toEqual(['Weak']);
    expect(s.players[1]!.battlefield).toContain(even);
    s = toMain2(s);
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(castIt(s, k, (a) => a.target?.t === 'object' && a.target.id === au));
    expect(s.players[1]!.battlefield).toContain(weak);
  });

  it("Summoner's Sending exiles a creature card from a graveyard at end step and makes a Spirit (with a counter for mana value 4+)", () => {
    let s = blankGame();
    give(s, 0, card("Summoner's Sending"), 'battlefield');
    const dead = give(s, 1, creature('Dead', 4, 4, { cost: { generic: 4 } }), 'graveyard');
    s = endTurn(s);
    expect(s.players[1]!.exile).toContain(dead);
    const spirit = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Spirit')!;
    expect(spirit.counters).toBe(1);
    expect(stats(s, spirit.id)).toEqual([2, 2]);
  });

  it('Blitzball Stadium supports X; Go for the Goal makes a creature unblockable and draw per kind of counter', () => {
    let s = blankGame();
    const st = give(s, 0, card('Blitzball Stadium'), 'hand');
    const a = give(s, 0, creature('A', 2, 2), 'battlefield', { ready: true });
    const b = give(s, 0, creature('B', 2, 2), 'battlefield', { ready: true });
    giveLands(s, 0, ['U', 'U', 'U']);
    s = resolveAll(castIt(s, st, (x) => x.x === 2));
    expect([s.objects[a]!.counters, s.objects[b]!.counters]).toEqual([1, 1]);
    s.objects[a]!.shield = 1;
    giveLands(s, 0, ['U', 'U', 'U']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === st && x.target?.t === 'object' && x.target.id === a)));
    const blocker = give(s, 1, creature('Wall', 0, 9), 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = attack(s, [a], 1);
    expect(legalActions(s).some((x) => x.type === 'Block' && x.blocker === blocker)).toBe(false);
    s = toMain2(s);
    expect(s.players[1]!.life).toBe(40 - 3);
    expect(s.players[0]!.hand.length).toBe(hand + 2); // +1/+1 and shield
  });

  it('Summon: Yojimbo exiles a tapped creature; its tax and Treasures work', () => {
    let s = blankGame();
    const yo = give(s, 0, card('Summon: Yojimbo'), 'hand');
    const tapped = give(s, 1, creature('Tapped', 4, 4), 'battlefield');
    const untapped = give(s, 2, creature('Untapped', 2, 2), 'battlefield');
    s.objects[tapped]!.tapped = true;
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    s = resolveAll(castIt(s, yo));
    expect(s.players[1]!.exile).toContain(tapped);
    expect(s.players[2]!.battlefield).toContain(untapped);
    const big = give(s, 3, creature('Big', 5, 5), 'battlefield');
    const tax = give(s, 0, spell('Tax', 'sorcery', { generic: 0 }, { effects: [{ k: 'yojimboTax' }, { k: 'yojimboTreasure' }] }), 'hand');
    s = resolveAll(castIt(s, tax));
    expect(names(s, 0, 'battlefield').filter((n) => n === 'Treasure')).toHaveLength(1); // only seat 3 has power 4+
    s.objects[big]!.summoningSick = false;
    s.active = 3;
    s.decider = 3;
    s.step = 'main1';
    s = act(s, { type: 'PassMain' });
    const targets = legalActions(s).flatMap((x) => (x.type === 'Attack' && x.id === big ? [x.target] : []));
    expect(targets).not.toContain(0); // no mana for {2}
    expect(targets).toContain(1);
  });

  it('Summon: Valefor returns the creature with the greatest mana value of each opponent', () => {
    let s = blankGame();
    const va = give(s, 0, card('Summon: Valefor'), 'hand');
    const big = give(s, 1, creature('Big', 1, 1, { cost: { generic: 5 } }), 'battlefield');
    const small = give(s, 1, creature('Small', 4, 4, { cost: { generic: 1 } }), 'battlefield');
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U']);
    s = resolveAll(castIt(s, va));
    expect(s.players[1]!.hand).toContain(big);
    expect(s.players[1]!.battlefield).toContain(small);
  });

  it('Summon: Magus Sisters picks one of its three chapter modes at random', () => {
    let s = blankGame();
    const ms = give(s, 0, card('Summon: Magus Sisters'), 'hand');
    give(s, 1, creature('Foe', 1, 1), 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    s = resolveAll(castIt(s, ms));
    const changed = s.objects[ms]!.counters > 0 || (s.objects[ms]!.shield ?? 0) > 0 || s.players[0]!.life === 43 || s.players[1]!.graveyard.length > 0 || s.players[1]!.battlefield.some((id) => s.objects[id]!.counters > 0 || (s.objects[id]!.shield ?? 0) > 0);
    expect(changed).toBe(true);
  });

  it("Yuna's Decision: sacrifice, draw, then a creature and a land from hand onto the battlefield; or return two permanent cards", () => {
    let s = blankGame();
    const yd = give(s, 0, card("Yuna's Decision"), 'hand');
    const fodder = give(s, 0, creature('Fodder', 1, 1), 'battlefield');
    const keep = give(s, 0, creature('Keep', 3, 3), 'battlefield');
    const beast = give(s, 0, creature('Beast', 6, 6, { cost: { generic: 6 } }), 'hand');
    const drawn = give(s, 0, creature('Drawn', 1, 1), 'library');
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s = castIt(s, yd, (a) => a.mode === 0);
    for (let n = 0; n < 10 && !s.upToAsks.length; n++) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks[0]).toMatchObject({ what: 'sacrifice' });
    expect(legalActions(s)[0]).toEqual({ type: 'UpToChoice', id: fodder });
    s = act(s, { type: 'UpToChoice', id: fodder });
    expect(s.players[0]!.hand).toContain(drawn);
    expect(s.upToAsks[0]).toMatchObject({ what: 'toBattlefield', zone: 'hand' });
    s = act(s, { type: 'UpToChoice', id: beast });
    s = resolveAll(s);
    expect(s.players[0]!.graveyard).toContain(fodder);
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([keep, beast]));

    let t = blankGame();
    const yd2 = give(t, 0, card("Yuna's Decision"), 'hand');
    const g1 = give(t, 0, creature('G1', 1, 1), 'graveyard');
    const g2 = give(t, 0, creature('G2', 2, 2, { cost: { generic: 2 } }), 'graveyard');
    give(t, 0, spell('Bolt', 'instant', { generic: 1 }, { effects: [] }), 'graveyard');
    giveLands(t, 0, ['G', 'G', 'G', 'G']);
    // One or two targets: the first is needed to cast it (601.2c), the second is asked at once.
    t = castIt(t, yd2, (a) => a.mode === 1 && a.target?.id === g1);
    expect(t.stack).toHaveLength(1);
    expect(t.upToAsks[0]).toMatchObject({ what: 'toHand', max: 1, candidates: [g2] });
    t = resolveAll(t);
    expect(t.players[0]!.hand).toEqual(expect.arrayContaining([g1, g2]));
    expect(names(t, 0, 'graveyard')).toContain('Bolt');
  });

  it("Yuna's Whistle finds a creature card and puts its mana value in counters on a creature you control", () => {
    let s = blankGame();
    const yw = give(s, 0, card("Yuna's Whistle"), 'hand');
    const mine = give(s, 0, creature('Mine', 1, 1), 'battlefield');
    const found = give(s, 0, creature('Found', 3, 3, { cost: { generic: 3 } }), 'library');
    give(s, 0, spell('Miss', 'sorcery', { generic: 1 }, { effects: [] }), 'library');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = resolveAll(castIt(s, yw));
    expect(s.players[0]!.hand).toContain(found);
    expect(s.objects[mine]!.counters).toBe(3);
    expect(s.objects[s.players[0]!.library[0]!]!.def.name).toBe('Miss'); // on the bottom
  });

  it('Collective Effort destroys a power 4+ creature or grows a player’s creatures', () => {
    let s = blankGame();
    const ce = give(s, 0, card('Collective Effort'), 'hand');
    const big = give(s, 1, creature('Big', 4, 1), 'battlefield');
    const small = give(s, 1, creature('Small', 3, 9), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W']);
    expect(legalActions(s).some((x) => x.type === 'Cast' && x.id === ce && x.mode === 0 && x.target?.t === 'object' && x.target.id === small)).toBe(false);
    s = resolveAll(castIt(s, ce, (x) => x.mode === 0 && x.target?.t === 'object' && x.target.id === big));
    expect(s.players[1]!.graveyard).toContain(big);
    const ce2 = give(s, 0, card('Collective Effort'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    // "Choose one or more": the third mode alone is the set 0b100 (mode index 3).
    s = resolveAll(castIt(s, ce2, (x) => x.mode === 3 && x.target?.t === 'player' && x.target.id === 0));
    expect(s.objects[a]!.counters).toBe(1);
    expect(s.objects[small]!.counters).toBe(0);
  });

  it('Endless Detour puts a permanent on top or bottom of its owner’s library, the owner choosing', () => {
    let s = blankGame();
    const ed = give(s, 0, card('Endless Detour'), 'hand');
    const foe = give(s, 1, creature('Foe', 5, 5), 'battlefield');
    giveLands(s, 0, ['G', 'W', 'U']);
    s = castIt(s, ed, (a) => a.target?.t === 'object' && a.target.id === foe);
    for (let n = 0; n < 10 && !s.scryAsks.length; n++) s = act(s, { type: 'PassPriority' });
    expect(s.scryAsks[0]).toMatchObject({ player: 1, cards: [foe] });
    s = resolveAll(act(s, { type: 'ScryChoice', id: foe, top: false }));
    expect(s.players[1]!.library[0]).toBe(foe);
  });

  it('Fight Rigging grows a creature at combat and plays the hidden card once you control power 7', () => {
    let s = blankGame();
    const fr = give(s, 0, card('Fight Rigging'), 'hand');
    const hidden = give(s, 0, creature('Hidden', 9, 9, { cost: { generic: 9 } }), 'library');
    const big = give(s, 0, creature('Big', 6, 6), 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G']);
    s = resolveAll(castIt(s, fr));
    expect(s.objects[fr]!.hidden).toBe(hidden);
    s = resolveAll(act(s, { type: 'PassMain' }));
    expect(s.objects[big]!.counters).toBe(1);
    expect(s.players[0]!.battlefield).toContain(hidden);
  });

  it('Promise of Loyalty: each player keeps one creature with a vow counter; it can’t attack the caster', () => {
    let s = blankGame();
    const pl = give(s, 0, card('Promise of Loyalty'), 'hand');
    const mine = give(s, 0, creature('Mine', 2, 2), 'battlefield');
    const foeBig = give(s, 1, creature('FoeBig', 5, 5), 'battlefield');
    const foeSmall = give(s, 1, creature('FoeSmall', 1, 1), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    s = castIt(s, pl);
    for (let n = 0; n < 10 && !s.upToAsks.length; n++) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks.map((a) => a.player)).toEqual([0, 1]);
    // Keeping none isn't an option.
    expect(legalActions(s)).toEqual([{ type: 'UpToChoice', id: mine }]);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(mine);
    expect(s.players[1]!.battlefield).toContain(foeBig);
    expect(s.players[1]!.graveyard).toContain(foeSmall);
    expect(s.objects[foeBig]!.vowFor).toBe(0);
    s.objects[foeBig]!.summoningSick = false;
    s.active = 1;
    s.decider = 1;
    s = act(s, { type: 'PassMain' });
    const targets = legalActions(s).flatMap((x) => (x.type === 'Attack' && x.id === foeBig ? [x.target] : []));
    expect(targets).toEqual([2, 3]);
  });

  it('Resourceful Defense passes on the counters of a permanent that leaves, and moves all counters for {4}{W}', () => {
    let s = blankGame();
    const rd = give(s, 0, card('Resourceful Defense'), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 1, 1), 'battlefield');
    s.objects[a]!.counters = 2;
    s.objects[a]!.shield = 1;
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Activate' && x.id === rd && x.from === a && x.target?.t === 'object' && x.target.id === b)));
    expect([s.objects[a]!.counters, s.objects[a]!.shield ?? 0, s.objects[b]!.counters, s.objects[b]!.shield]).toEqual([0, 0, 2, 1]);
    const k = give(s, 0, kill(), 'hand');
    s.objects[b]!.shield = 0;
    s = resolveAll(castIt(s, k, (x) => x.target?.t === 'object' && x.target.id === b));
    expect(s.players[0]!.graveyard).toContain(b);
    expect(s.objects[a]!.counters).toBe(2);
  });
});

describe('Counter Blitz batch 5', () => {
  type CastAction = Extract<Action, { type: 'Cast' }>;
  const castIt = (s: GameState, id: number, extra: (a: CastAction) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id && extra(a)));
  const kill = () => spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] });
  const untilAsk = (s: GameState) => {
    for (let n = 0; n < 20 && !s.upToAsks.length && (s.stack.length || s.targetAsks.length); n++) s = act(s, s.targetAsks.length ? legalActions(s)[0]! : { type: 'PassPriority' });
    return s;
  };

  it('Tidus moves a counter between creatures the player chooses at combat', () => {
    let s = blankGame();
    give(s, 0, card("Tidus, Yuna's Guardian"), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 1, 1), 'battlefield');
    s.objects[a]!.counters = 2;
    s = act(s, { type: 'PassMain' });
    // Both creatures are targets, chosen as the trigger goes on the stack (603.3d).
    while (!s.targetAsks.length) s = act(s, { type: 'PassPriority' });
    s = act(s, find(s, (x) => x.type === 'ChooseTarget' && x.target.t === 'object' && x.target.id === a));
    s = resolveAll(act(s, { type: 'PickTarget', id: b }));
    expect([s.objects[a]!.counters, s.objects[b]!.counters]).toEqual([1, 1]);
  });

  it('Tidus: creatures with counters dealing combat damage draw a card and proliferate, once each turn', () => {
    let s = blankGame();
    give(s, 0, card("Tidus, Yuna's Guardian"), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield', { ready: true });
    const b = give(s, 0, creature('B', 1, 1), 'battlefield', { ready: true });
    s.objects[a]!.counters = 1;
    s.objects[b]!.counters = 1;
    const hand = s.players[0]!.hand.length;
    s = act(s, { type: 'PassMain' });
    while (!s.targetAsks.length) s = act(s, { type: 'PassPriority' });
    expect(legalActions(s)[0]!.type).toBe('DeclineTarget');
    s = resolveAll(act(s, legalActions(s)[0]!)); // Tidus moves no counter
    s = act(s, { type: 'Attack', id: a, target: 1 });
    s = act(s, { type: 'Attack', id: b, target: 2 });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; n < 60 && s.step !== 'main2'; n++) {
      const l = legalActions(s);
      s = act(s, l.find((x) => PASSES.has(x.type)) ?? l[0]!);
    }
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.objects[a]!.counters).toBe(2);
  });

  it("Yuna's Grand Summon: the next creature spell this turn enters with two more counters", () => {
    let s = blankGame();
    const yu = give(s, 0, card('Yuna, Grand Summoner'), 'battlefield', { ready: true });
    const c1 = give(s, 0, creature('C1', 1, 1), 'hand');
    const c2 = give(s, 0, creature('C2', 1, 1), 'hand');
    giveLands(s, 0, ['G']);
    s = act(s, { type: 'TapMana', id: yu, color: 'G' });
    s = resolveAll(castIt(s, c1));
    s = resolveAll(castIt(s, c2));
    expect([s.objects[c1]!.counters, s.objects[c2]!.counters]).toEqual([2, 0]);
  });

  it("Yuna gives the counters of another permanent that dies to a creature the player chooses", () => {
    let s = blankGame();
    give(s, 0, card('Yuna, Grand Summoner'), 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 2, 2), 'battlefield');
    s.objects[a]!.counters = 2;
    s.objects[a]!.shield = 0;
    const k = give(s, 0, kill(), 'hand');
    s = castIt(s, k, (x) => x.target?.t === 'object' && x.target.id === a);
    s = pickTarget(s, b);
    expect(s.players[0]!.graveyard).toContain(a);
    expect(s.objects[b]!.counters).toBe(2);
  });

  it('Kimahri grows, taps an opposing creature and may become a copy of it (keeping its name, vigilance and ability)', () => {
    let s = blankGame();
    const ki = give(s, 0, card('Kimahri, Valiant Guardian'), 'battlefield');
    const foe = give(s, 1, creature('Brute', 6, 6, { keywords: ['trample'] }), 'battlefield');
    s = untilAsk(act(s, { type: 'PassMain' }));
    expect(s.objects[foe]!.tapped).toBe(true);
    expect(s.upToAsks[0]).toMatchObject({ what: 'copy', keepName: true, candidates: [foe] });
    s = resolveAll(act(s, { type: 'UpToChoice', id: foe }));
    const k = s.objects[ki]!;
    expect(k.def.name).toBe('Kimahri, Valiant Guardian');
    expect(stats(s, ki)).toEqual([7, 7]);
    expect(k.def.keywords).toEqual(expect.arrayContaining(['trample', 'vigilance']));
    expect(k.def.triggers?.some((t) => t.effects.some((e) => e.k === 'kimahri'))).toBe(true);
  });

  it('Sin removes the chosen counters and enters with twice as many; on death it passes its counters and is shuffled away', () => {
    let s = blankGame();
    const sin = give(s, 0, card('Sin, Unending Cataclysm'), 'hand');
    const foe = give(s, 1, creature('Foe', 1, 1), 'battlefield');
    const mine = give(s, 0, creature('Mine', 1, 1), 'battlefield');
    s.objects[foe]!.counters = 3;
    s.objects[mine]!.counters = 1;
    giveLands(s, 0, ['G', 'U', 'G', 'U', 'G', 'U', 'G']);
    s = untilAsk(castIt(s, sin));
    expect(s.upToAsks[0]).toMatchObject({ what: 'drain', best: [foe] });
    s = act(s, { type: 'UpToChoice', id: foe });
    s = resolveAll(act(s, { type: 'UpToChoice', id: mine }));
    expect([s.objects[foe]!.counters, s.objects[mine]!.counters, s.objects[sin]!.counters]).toEqual([0, 0, 8]);
    const k = give(s, 0, kill(), 'hand');
    s = resolveAll(castIt(s, k, (x) => x.target?.t === 'object' && x.target.id === sin));
    expect(s.objects[mine]!.counters).toBe(8);
    expect(s.players[0]!.library).toContain(sin);
    expect(s.players[0]!.graveyard).not.toContain(sin);
  });

  it('Altered Ego enters as a copy of the chosen creature with X more counters', () => {
    let s = blankGame();
    const ego = give(s, 0, card('Altered Ego'), 'hand');
    const model = give(s, 1, creature('Model', 4, 4, { keywords: ['flying'] }), 'battlefield');
    const other = give(s, 2, creature('Other', 2, 2), 'battlefield');
    giveLands(s, 0, ['G', 'U', 'G', 'U', 'G', 'U']);
    s = castIt(s, ego, (x) => x.x === 2);
    s = untilAsk(s);
    expect(s.upToAsks[0]).toMatchObject({ what: 'copy', candidates: [model, other] });
    s = resolveAll(act(s, { type: 'UpToChoice', id: model }));
    expect(s.objects[ego]!.def.name).toBe('Model');
    expect(stats(s, ego)).toEqual([6, 6]);
    expect(s.players[0]!.battlefield).toContain(ego);

    // Copying nothing leaves an X/X Altered Ego.
    let t = blankGame();
    const ego2 = give(t, 0, card('Altered Ego'), 'hand');
    give(t, 1, creature('Model', 4, 4), 'battlefield');
    giveLands(t, 0, ['G', 'U', 'G', 'U', 'G']);
    t = untilAsk(castIt(t, ego2, (x) => x.x === 1));
    t = resolveAll(act(t, { type: 'UpToChoice' }));
    expect(t.objects[ego2]!.def.name).toBe('Altered Ego');
    expect(stats(t, ego2)).toEqual([1, 1]);
  });
});
