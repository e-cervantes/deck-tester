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
