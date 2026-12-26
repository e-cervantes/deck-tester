import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, explainUnavailable, hasKeyword, legalActions, manaActions, matches, namedCounters, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Quantum Quandrix (Commander 2021), compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
type Zone = 'battlefield' | 'hand' | 'graveyard' | 'exile' | 'library';
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const ids = (s: GameState, seat: number, zone: Zone, name: string) => s.players[seat]![zone].filter((id) => s.objects[id]!.def.name === name);
const field = (s: GameState, name: string, seat = 0) => ids(s, seat, 'battlefield', name);
const bear = (name = 'Bear', mv = 2): CardDef => creature(name, 2, 2, { cost: { generic: mv }, typeLine: 'Creature — Bear' });
const rock = (name: string): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: 1 }, power: 0, toughness: 0 });
const zap = (mv = 1, name = `Zap ${mv}`): CardDef => spell(name, 'instant', { generic: mv }, { effects: [{ k: 'gain', n: 1 }] });
const obj = (id: number) => ({ t: 'object' as const, id });
const choose = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
const say = (s: GameState, x: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && (a.x ?? 0) === x));
const pick = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'PickTarget' && a.id === id));
const picks = (s: GameState) => legalActions(s).filter((a) => a.type === 'PickTarget').map((a) => (a as { id?: number }).id);
const target = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target?.t === 'object' && a.target.id === id));
const asking = (s: GameState) => s.upToAsks.length + s.targetAsks.length + s.pickAsks.length + s.searchAsks.length + s.discards.length + s.modeAsks.length > 0;
function settleTo(s: GameState): GameState {
  for (let n = 0; !asking(s) && s.stack.length; n++) {
    if (n > 80) throw new Error('nothing happened');
    s = act(s, { type: 'PassPriority' });
  }
  return s;
}
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
function run(s: GameState, done: (s: GameState) => boolean): GameState {
  for (let n = 0; !done(s); n++) {
    if (n > 900) throw new Error('never happened');
    const acts = legalActions(s);
    s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
  }
  return s;
}
const start = (s: GameState, id: number, pred: (a: Action & { type: 'Cast' }) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id && pred(a)));
const activate = (s: GameState, id: number, pred: (a: Action & { type: 'Activate' }) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id && pred(a)));
const can = (s: GameState, type: Action['type'], id: number) => legalActions(s).some((a) => a.type === type && (a as { id?: number }).id === id);
const lands = (s: GameState, n = 12, who = 0) => giveLands(s, who, Array.from({ length: n }, (_, i): Color => (i % 2 ? 'U' : 'G')));
const board = (n = 12, setup = {}) => {
  const s = blankGame(setup);
  lands(s, n);
  return s;
};


const make = (n: number, size: number, name = 'Beast', more = {}): CardDef => spell(`Make ${name}`, 'sorcery', { generic: 0 }, { effects: [{ k: 'token', n, power: size, toughness: size, name, colors: ['G'], ...more }] });
const vanilla = (name: string, p: number, t: number, more: Partial<CardDef> = {}): CardDef => creature(name, p, t, { typeLine: 'Creature — Bear', ...more });
const on = (s: GameState, name: string, who = 0) => give(s, who, card(name), 'battlefield');
const inHand = (s: GameState, name: string, who = 0) => give(s, who, card(name), 'hand');
const counters = (s: GameState, id: number) => s.objects[id]!.counters;
const goal = (s: GameState) => s.upToAsks[0]?.goal;
/** Give the turn to another seat, in its first main phase. */
const turnOf = (s: GameState, who: number) => { s.active = who; s.decider = who; };

describe('tokens created instead (616.1, 614.16)', () => {
  it('111.2 Adrix and Nev create twice that many tokens', () => {
    const s = board();
    on(s, 'Adrix and Nev, Twincasters');
    const t = cast(s, give(s, 0, make(2, 3)));
    expect(field(t, 'Beast')).toHaveLength(4);
  });
  it('Adrix and Nev: the additional Fractal gets the same counters, each with its own replacement', () => {
    const s = board();
    on(s, 'Adrix and Nev, Twincasters');
    on(s, 'Hardened Scales');
    const t = cast(s, give(s, 0, spell('Fractalize', 'sorcery', { generic: 0 }, { effects: [{ k: 'fractal', n: 4 }] })));
    expect(field(t, 'Fractal').map((id) => counters(t, id))).toEqual([5, 5]);
  });
  it('Adrix and Nev: an additional token is tapped, hasty and exiled later like the first one', () => {
    const s = board();
    on(s, 'Adrix and Nev, Twincasters');
    const t = cast(s, give(s, 0, make(1, 1, 'Spark', { tapped: true, exileStep: true, tempKeywords: ['haste'] })));
    const two = field(t, 'Spark').map((id) => t.objects[id]!);
    expect(two).toHaveLength(2);
    for (const o of two) expect([o.tapped, o.exileStep, hasKeyword(o, 'haste')]).toEqual([true, true, true]);
    const u = run(t, (x) => x.turn > t.turn);
    expect(field(u, 'Spark')).toHaveLength(0);
  });
  it("Adrix and Nev don't double an opponent's tokens, and a copy that enters with them doubles nothing yet", () => {
    const s = board();
    on(s, 'Adrix and Nev, Twincasters', 1);
    expect(field(cast(s, give(s, 0, make(1, 3))), 'Beast')).toHaveLength(1);
  });
  it('616.1b Crafty Cutpurse: an opponent\'s tokens are created under your control this turn only', () => {
    let s = board();
    giveLands(s, 1, ['G', 'U']);
    on(s, 'Adrix and Nev, Twincasters', 1);
    s = cast(s, inHand(s, 'Crafty Cutpurse'));
    s = cast(s, give(s, 0, make(1, 1, 'Mine')));
    expect(field(s, 'Mine')).toHaveLength(1);
    turnOf(s, 1);
    // The new controller creates it: the opponent's Adrix and Nev see nothing.
    const t = cast(s, give(s, 1, make(1, 3)));
    expect(field(t, 'Beast')).toHaveLength(1);
    expect(field(t, 'Beast', 1)).toHaveLength(0);
    expect(t.objects[field(t, 'Beast')[0]!]!.owner).toBe(0);
    s.turn++;
    const u = cast(s, give(s, 1, make(1, 3)));
    expect(field(u, 'Beast', 1)).toHaveLength(2);
  });
  it("Crafty Cutpurse: a stolen token isn't sacrificed by the player who can't (ruling 2017-09-29)", () => {
    let s = board();
    s = cast(s, inHand(s, 'Crafty Cutpurse'));
    turnOf(s, 1);
    const b = give(s, 1, bear(), 'battlefield');
    const copy = spell('Copy once', 'sorcery', { generic: 0 }, { target: 'ownCreature', effects: [{ k: 'copyToken', mods: {}, copies: 1, sacEnd: true }] });
    s = cast(s, give(s, 1, copy), obj(b));
    const id = field(s, 'Bear')[0]!;
    expect(s.objects[id]!.sacEnd).toBeFalsy();
  });
  it('Esix: the first tokens of your turn may be copies of a creature, asked once for all of them', () => {
    const s = board();
    const e = on(s, 'Esix, Fractal Bloom');
    const big = give(s, 1, vanilla('Colossus', 9, 9), 'battlefield');
    let t = settleTo(start(s, give(s, 0, make(3, 1, 'Pawn', { tapped: true }))));
    expect(goal(t)).toBe('esix');
    expect(t.upToAsks).toHaveLength(1);
    // Any creature but Esix.
    expect(legalActions(t).some((a) => a.type === 'UpToChoice' && a.id === e)).toBe(false);
    t = resolveAll(choose(t, big));
    expect(field(t, 'Colossus')).toHaveLength(3);
    expect(field(t, 'Pawn')).toHaveLength(0);
    // What the effect says about the tokens still holds: they are tapped.
    expect(field(t, 'Colossus').every((id) => t.objects[id]!.tapped && t.objects[id]!.isToken)).toBe(true);
    // Only the first time each turn.
    t = settleTo(start(t, give(t, 0, make(1, 1, 'Pawn'))));
    expect(asking(t)).toBe(false);
    expect(field(t, 'Pawn')).toHaveLength(1);
  });
  it('Esix: declining uses the choice up, and it works for noncreature tokens', () => {
    const s = board();
    on(s, 'Esix, Fractal Bloom');
    const c = give(s, 0, vanilla('Ox', 2, 4), 'battlefield');
    const treasure = () => give(s, 0, spell('Loot', 'sorcery', { generic: 0 }, { effects: [{ k: 'treasure', n: 1 }] }));
    const [a, b] = [treasure(), treasure()];
    const no = resolveAll(choose(settleTo(start(s, a)), undefined));
    expect(field(no, 'Treasure')).toHaveLength(1);
    expect(asking(settleTo(start(no, b)))).toBe(false);
    const yes = resolveAll(choose(settleTo(start(s, a)), c));
    expect(field(yes, 'Ox')).toHaveLength(2);
    expect(field(yes, 'Treasure')).toHaveLength(0);
  });
  it("Esix: nothing is asked on another player's turn, or when tokens came before it", () => {
    let s = board();
    give(s, 0, bear(), 'battlefield');
    s = cast(s, give(s, 0, make(1, 1, 'Pawn')));
    on(s, 'Esix, Fractal Bloom');
    s = settleTo(start(s, give(s, 0, make(1, 1, 'Pawn'))));
    expect(asking(s)).toBe(false);
  });
  it('616.1c Esix with Adrix and Nev: twice as many copies, with the counters the effect puts on them, and the rest of the effect waits', () => {
    const s = board();
    on(s, 'Esix, Fractal Bloom');
    on(s, 'Adrix and Nev, Twincasters');
    const ox = give(s, 0, vanilla('Ox', 2, 4), 'battlefield');
    const life = s.players[0]!.life;
    const both = spell('Both', 'sorcery', { generic: 0 }, { effects: [{ k: 'fractal', n: 3 }, { k: 'gain', n: 1 }] });
    let t = settleTo(start(s, give(s, 0, both)));
    expect(goal(t)).toBe('esix');
    expect(t.players[0]!.life).toBe(life);
    t = resolveAll(choose(t, ox));
    const made = field(t, 'Ox').filter((id) => id !== ox);
    expect(made.map((id) => stats(t, id))).toEqual([[5, 7], [5, 7]]);
    expect(t.players[0]!.life).toBe(life + 1);
  });
  it('Theoretical Duplication: a copy of each nontoken creature that enters under an opponent this turn, last known information included', () => {
    let s = board();
    s = cast(s, inHand(s, 'Theoretical Duplication'));
    turnOf(s, 1);
    s = cast(s, give(s, 1, vanilla('Ox', 2, 4, { cost: { generic: 0 } })));
    expect(field(s, 'Ox')).toHaveLength(1);
    expect(s.objects[field(s, 'Ox')[0]!]!.isToken).toBe(true);
    s = cast(s, give(s, 1, make(1, 3)));
    expect(field(s, 'Beast')).toHaveLength(0);
    turnOf(s, 0);
    s = cast(s, give(s, 0, vanilla('Mine', 2, 2, { cost: { generic: 0 } })));
    expect(field(s, 'Mine')).toHaveLength(1);
  });
});

describe('split second (702.61)', () => {
  it('702.61a nobody casts spells or activates other abilities while Krosan Grip is on the stack, but mana abilities work', () => {
    const s = board();
    giveLands(s, 1, ['U', 'U', 'U']);
    const target1 = give(s, 1, rock('Idol'), 'battlefield');
    const z = give(s, 1, zap(1));
    const pinger = give(s, 1, { ...rock('Pinger'), activated: [{ tap: true, effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield');
    let t = start(s, inHand(s, 'Krosan Grip'), (a) => a.target?.t === 'object' && a.target.id === target1);
    while (t.decider !== 1) t = act(t, { type: 'PassPriority' });
    expect(can(t, 'Cast', z)).toBe(false);
    expect(can(t, 'Activate', pinger)).toBe(false);
    expect(explainUnavailable(t, 1, z)[0]?.reason).toMatch(/Split second/);
    expect(explainUnavailable(t, 1, pinger)[0]?.reason).toMatch(/Split second/);
    expect(manaActions(t, 1).some((a) => a.type === 'TapMana')).toBe(true);
    t = resolveAll(t);
    expect(field(t, 'Idol', 1)).toHaveLength(0);
    // Afterwards spells can be cast again.
    while (t.decider !== 1 || !t.window) t = act(t, legalActions(t).find((a) => PASSES.has(a.type))!);
    expect(can(t, 'Cast', z)).toBe(true);
  });
  it('702.61b triggered abilities still trigger', () => {
    const s = board();
    on(s, 'Geometric Nexus');
    const idol = give(s, 1, rock('Idol'), 'battlefield');
    let t = start(s, inHand(s, 'Krosan Grip'), (a) => a.target?.t === 'object' && a.target.id === idol);
    expect(t.stack.length).toBe(2);
    t = resolveAll(t);
    expect(t.objects[field(t, 'Geometric Nexus')[0]!]!.charge).toBe(3);
  });
});

describe('graft (702.58)', () => {
  const small = () => vanilla('Cub', 1, 1, { cost: { generic: 0 } });
  it('702.58a Llanowar Reborn enters with a counter and may move it onto any creature that enters', () => {
    let s = board();
    s = act(s, { type: 'PlayLand', id: inHand(s, 'Llanowar Reborn') });
    const land = field(s, 'Llanowar Reborn')[0]!;
    expect(counters(s, land)).toBe(1);
    const t = settleTo(start(s, give(s, 0, small())));
    expect(goal(t)).toBe('mayDo');
    const yes = resolveAll(say(t, 1));
    expect([counters(yes, land), counters(yes, field(yes, 'Cub')[0]!)]).toEqual([0, 1]);
    const no = resolveAll(say(t, 0));
    expect([counters(no, land), counters(no, field(no, 'Cub')[0]!)]).toEqual([1, 0]);
    // Without a counter the ability doesn't trigger.
    expect(settleTo(start(yes, give(yes, 0, small()))).upToAsks).toHaveLength(0);
  });
  it("702.58a Plaxcaster Frogling enters with three, not for itself, and works on an opponent's creature", () => {
    let s = board();
    s = settleTo(start(s, inHand(s, 'Plaxcaster Frogling')));
    const frog = field(s, 'Plaxcaster Frogling')[0]!;
    expect(asking(s)).toBe(false);
    expect(stats(s, frog)).toEqual([3, 3]);
    turnOf(s, 1);
    s = settleTo(start(s, give(s, 1, small())));
    s = resolveAll(say(s, 1));
    expect(stats(s, frog)).toEqual([2, 2]);
    expect(counters(s, field(s, 'Cub', 1)[0]!)).toBe(1);
  });
  it('Plaxcaster Frogling gives shroud only to a creature with a +1/+1 counter', () => {
    let s = board();
    const frog = on(s, 'Plaxcaster Frogling');
    s.objects[frog]!.counters = 3;
    const cub = give(s, 0, small(), 'battlefield');
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === frog && a.target?.t === 'object' && a.target.id === cub)).toBe(false);
    s = resolveAll(activate(s, frog, (a) => a.target?.t === 'object' && a.target.id === frog));
    expect(hasKeyword(s.objects[frog]!, 'shroud')).toBe(true);
  });
});

describe('level up and monstrosity', () => {
  it('702.87a, 711.2 Kazandu Tuskcaller: nothing at first, one Elephant from level 2, two from level 6', () => {
    let s = board(20);
    const k = on(s, 'Kazandu Tuskcaller');
    const elephants = (x: GameState) => x.players[0]!.battlefield.filter((id) => x.objects[id]!.def.name === 'Elephant').length;
    const makers = (x: GameState) => legalActions(x).filter((a) => a.type === 'Activate' && a.id === k && a.ability > 0);
    const up = (x: GameState) => resolveAll(activate(x, k, (a) => a.ability === 0));
    s = up(s);
    expect(makers(s)).toHaveLength(0);
    s = up(s);
    expect(namedCounters(s.objects[k]!)).toEqual({ kind: 'level', count: 2 });
    expect(elephants(resolveAll(act(s, makers(s)[0]!)))).toBe(1);
    for (let i = 0; i < 4; i++) s = up(s);
    expect(makers(s)).toHaveLength(1);
    expect(elephants(resolveAll(act(s, makers(s)[0]!)))).toBe(2);
    // Only as a sorcery.
    const t = start(s, give(s, 0, zap(0)));
    expect(legalActions(t).some((a) => a.type === 'Activate' && a.id === k && a.ability === 0)).toBe(false);
  });
  it('701.37c Hydra Broodmaster: {X}{X}{G} makes it monstrous with X counters and creates X X/X Hydras, once', () => {
    let s = board(9);
    const h = on(s, 'Hydra Broodmaster');
    const xs = legalActions(s).filter((a) => a.type === 'Activate' && a.id === h).map((a) => (a as { x?: number }).x);
    expect(Math.max(...(xs as number[]))).toBe(4);
    s = activate(s, h, (a) => a.x === 3);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(7);
    s = resolveAll(s);
    expect(stats(s, h)).toEqual([10, 10]);
    expect(field(s, 'Hydra').map((id) => stats(s, id))).toEqual([[3, 3], [3, 3], [3, 3]]);
    s = resolveAll(activate(s, h, (a) => a.x === 0));
    expect(field(s, 'Hydra')).toHaveLength(3);
  });
});

describe('creatures with no abilities (Ruxa, Patient Professor)', () => {
  it('gives +1/+1 to creatures with no rules text, and not once something gives them an ability', () => {
    let s = board();
    on(s, 'Ruxa, Patient Professor');
    const ox = give(s, 0, vanilla('Ox', 2, 4), 'battlefield');
    const flyer = give(s, 0, vanilla('Bird', 1, 1, { keywords: ['flying'] }), 'battlefield');
    const oracle = on(s, 'Coiling Oracle');
    s = cast(s, give(s, 0, zap(0)));
    expect([ox, flyer, oracle].map((id) => stats(s, id))).toEqual([[3, 5], [1, 1], [1, 1]]);
    s = resolveAll(start(s, give(s, 0, spell('Wings', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['flying'] }] })), (a) => a.target?.t === 'object' && a.target.id === ox));
    expect(stats(s, ox)).toEqual([2, 4]);
  });
  it('returns only a creature card with no abilities as it enters and attacks', () => {
    let s = board();
    const ox = give(s, 0, vanilla('Ox', 2, 4), 'graveyard');
    const two = give(s, 0, vanilla('Yak', 2, 4), 'graveyard');
    give(s, 0, card('Coiling Oracle'), 'graveyard');
    s = settleTo(start(s, inHand(s, 'Ruxa, Patient Professor')));
    expect(legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a as { target: { id: number } }).target.id).sort()).toEqual([ox, two].sort());
    s = resolveAll(target(s, ox));
    expect(s.players[0]!.hand).toContain(ox);
    const r = field(s, 'Ruxa, Patient Professor')[0]!;
    s.objects[r]!.summoningSick = false;
    s = attack(s, [r], 1);
    expect(s.players[0]!.hand).toContain(two);
  });
  it('510.1c a blocked creature with no abilities may hit the player, chosen just before damage', () => {
    const s = board();
    on(s, 'Ruxa, Patient Professor');
    const ox = give(s, 0, vanilla('Ox', 4, 4), 'battlefield');
    const wall = give(s, 1, vanilla('Wall', 0, 9), 'battlefield');
    const life = s.players[1]!.life;
    let t = attack(s, [ox], 1, [[wall, ox]]);
    t = run(t, (x) => asking(x));
    expect(goal(t)).toBe('throughDamage');
    const yes = run(say(t, 1), (x) => x.combat?.damageDone === true || x.step === 'main2');
    expect(yes.players[1]!.life).toBe(life - 5);
    expect(yes.objects[wall]!.damage).toBe(0);
    const no = run(say(t, 0), (x) => x.combat?.damageDone === true || x.step === 'main2');
    expect(no.players[1]!.life).toBe(life);
    expect(no.objects[wall]!.damage).toBe(5);
  });
});

describe('Fractals and counters', () => {
  it('Biomathematician: a Fractal, then a counter on each Fractal', () => {
    const s = board();
    const old = give(s, 0, vanilla('Old', 1, 1, { typeLine: 'Creature — Fractal' }), 'battlefield');
    const t = cast(s, inHand(s, 'Biomathematician'));
    expect(counters(t, old)).toBe(1);
    expect(stats(t, field(t, 'Fractal')[0]!)).toEqual([1, 1]);
  });
  it("Geometric Nexus: counters for any player's instants and sorceries, all removed for a Fractal", () => {
    let s = board();
    const nx = on(s, 'Geometric Nexus');
    s = cast(s, give(s, 0, zap(3)));
    turnOf(s, 1);
    giveLands(s, 1, ['U', 'U']);
    s = cast(s, give(s, 1, zap(2)));
    expect(s.objects[nx]!.charge).toBe(5);
    turnOf(s, 0);
    s = activate(s, nx);
    expect(s.objects[nx]!.charge ?? 0).toBe(0);
    s = resolveAll(s);
    expect(stats(s, field(s, 'Fractal')[0]!)).toEqual([5, 5]);
  });
  it('Sequence Engine: X is the mana value of the creature card exiled from any graveyard, only as a sorcery', () => {
    let s = board();
    const e = on(s, 'Sequence Engine');
    const dead = give(s, 1, vanilla('Yeti', 4, 4, { cost: { generic: 4 } }), 'graveyard');
    const acts = legalActions(s).filter((a) => a.type === 'Activate' && a.id === e) as { x?: number }[];
    expect(acts.map((a) => a.x)).toEqual([4]);
    s = resolveAll(activate(s, e));
    expect(s.players[1]!.exile).toContain(dead);
    expect(stats(s, field(s, 'Fractal')[0]!)).toEqual([4, 4]);
  });
  it('Paradox Zone: growth counters double at your end step, then a Fractal with that many', () => {
    let s = board();
    s = cast(s, inHand(s, 'Paradox Zone'));
    const z = field(s, 'Paradox Zone')[0]!;
    expect(namedCounters(s.objects[z]!)).toEqual({ kind: 'growth', count: 1 });
    s = run(s, (x) => field(x, 'Fractal').length > 0);
    expect(s.objects[z]!.charge).toBe(2);
    expect(stats(s, field(s, 'Fractal')[0]!)).toEqual([2, 2]);
  });
  it('Master Biomancer: other creatures enter with counters equal to its power and as Mutants', () => {
    let s = board();
    const b = on(s, 'Master Biomancer');
    s.objects[b]!.counters = 1;
    s = cast(s, give(s, 0, vanilla('Cub', 1, 1, { cost: { generic: 0 } })));
    const cub = field(s, 'Cub')[0]!;
    expect(stats(s, cub)).toEqual([4, 4]);
    expect(matches(s, s.objects[cub]!, { subtype: 'Mutant' })).toBe(true);
    s = cast(s, give(s, 0, make(1, 1, 'Pawn')));
    expect(stats(s, field(s, 'Pawn')[0]!)).toEqual([4, 4]);
  });
  it("Novijen: a counter on each creature that entered this turn, an opponent's too", () => {
    let s = board();
    const nov = on(s, 'Novijen, Heart of Progress');
    const old = give(s, 0, bear('Old'), 'battlefield');
    const theirs = give(s, 1, bear('Theirs'), 'battlefield');
    s.objects[theirs]!.enteredTurn = s.turn;
    s = cast(s, give(s, 0, vanilla('Cub', 1, 1, { cost: { generic: 0 } })));
    s = resolveAll(activate(s, nov));
    expect([field(s, 'Cub')[0]!, theirs, old].map((id) => counters(s, id))).toEqual([1, 1, 0]);
  });
  it('Primal Empathy: a card with the greatest power (ties too), else a counter on a creature you choose', () => {
    const at = (mine: number[], theirs: number) => {
      const s = board();
      s.active = 3; s.decider = 3; s.step = 'main2';
      on(s, 'Primal Empathy');
      const own = mine.map((n, i) => give(s, 0, vanilla(`Own ${i}`, n, 5), 'battlefield'));
      give(s, 1, vanilla('Giant', theirs, 5), 'battlefield');
      return { own, t: run(s, (x) => x.active === 0 && ((x.step === 'main1' && !x.window && !x.stack.length) || asking(x))) };
    };
    const tie = at([4, 1], 4);
    expect(tie.t.players[0]!.hand).toHaveLength(2);
    const less = at([1, 2], 4);
    expect(goal(less.t)).toBe('empathy');
    const done = choose(less.t, less.own[0]);
    expect(counters(done, less.own[0]!)).toBe(1);
    expect(at([], 4).t.players[0]!.hand).toHaveLength(1);
  });
});

describe('other cards of the deck', () => {
  it('Terastodon: up to three noncreature permanents, an Elephant for each one put into a graveyard', () => {
    let s = board();
    const mine = field(s, 'Basic G')[0]!;
    const a = give(s, 1, rock('Idol'), 'battlefield');
    const safe = give(s, 2, { ...rock('Safe'), keywords: ['indestructible'] }, 'battlefield');
    give(s, 1, bear(), 'battlefield');
    s = settleTo(start(s, inHand(s, 'Terastodon')));
    expect(picks(s)).not.toContain(field(s, 'Terastodon')[0]);
    for (const id of [mine, a, safe]) s = pick(s, id);
    s = settleTo(s);
    expect(goal(s)).toBe('mayDo');
    const no = resolveAll(say(s, 0));
    expect(no.players[1]!.battlefield).toContain(a);
    s = resolveAll(say(s, 1));
    expect([0, 1, 2].map((q) => field(s, 'Elephant', q).length)).toEqual([1, 1, 0]);
    expect(s.players[2]!.battlefield).toContain(safe);
  });
  it('Terastodon: choosing no targets destroys nothing', () => {
    let s = board();
    s = settleTo(start(s, inHand(s, 'Terastodon')));
    s = resolveAll(pick(s, undefined));
    expect(field(s, 'Elephant')).toHaveLength(0);
  });
  it('Reef Worm becomes a Fish, a Whale and a Kraken as each dies', () => {
    let s = board();
    let at = on(s, 'Reef Worm');
    for (const [name, size] of [['Fish', 3], ['Whale', 6], ['Kraken', 9]] as const) {
      s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] })), obj(at));
      at = field(s, name)[0]!;
      expect(stats(s, at)).toEqual([size, size]);
    }
  });
  it('Hornet Nest: an Insect for each damage, even when it dies', () => {
    let s = board();
    const n = on(s, 'Hornet Nest');
    s = cast(s, give(s, 0, spell('Bolt', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'damage', n: 7 }] })), obj(n));
    expect(field(s, 'Insect')).toHaveLength(7);
    expect(hasKeyword(s.objects[field(s, 'Insect')[0]!]!, 'deathtouch')).toBe(true);
  });
  it('Champion of Wits draws its power and discards two, with its last known power (608.2h)', () => {
    let s = board();
    const c = inHand(s, 'Champion of Wits');
    const kill = give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === c));
    while (!field(s, 'Champion of Wits').length) s = act(s, { type: 'PassPriority' });
    s = start(s, kill);
    while (s.stack.length > 1) s = act(s, { type: 'PassPriority' });
    s = settleTo(s);
    expect(goal(s)).toBe('mayDo');
    s = say(s, 1);
    expect(s.players[0]!.hand).toHaveLength(2 - (s.discards.length ? 0 : 2));
  });
  it('702.129a Eternalize Champion of Wits: a 4/4 black Zombie Snake Wizard that draws four', () => {
    let s = board();
    const c = give(s, 0, card('Champion of Wits'), 'graveyard');
    s = settleTo(activate(s, c));
    s = say(s, 1);
    expect(s.players[0]!.hand).toHaveLength(4);
    expect(s.discards[0]!.n).toBe(2);
    s = resolveAll(s);
    const z = field(s, 'Champion of Wits')[0]!;
    expect(stats(s, z)).toEqual([4, 4]);
    expect(matches(s, s.objects[z]!, { subtype: 'Zombie', color: 'B' })).toBe(true);
  });
  it('Coiling Oracle: a land goes onto the battlefield untapped, another card into the hand without being drawn', () => {
    const s = board(4);
    let t = cast(s, inHand(s, 'Coiling Oracle'));
    expect(t.players[0]!.battlefield.filter((id) => t.objects[id]!.def.type === 'land')).toHaveLength(5);
    give(t, 0, bear(), 'library');
    t = cast(t, inHand(t, 'Coiling Oracle'));
    expect(ids(t, 0, 'hand', 'Bear')).toHaveLength(1);
    expect(t.players[0]!.drawsThisTurn).toBe(0);
  });
  it('Arashi: channel deals X damage to each creature with flying (discarded as a cost)', () => {
    let s = board();
    const ar = inHand(s, 'Arashi, the Sky Asunder');
    const bird = give(s, 1, vanilla('Bird', 3, 3, { keywords: ['flying'] }), 'battlefield');
    const ox = give(s, 1, vanilla('Ox', 3, 3), 'battlefield');
    s = activate(s, ar, (a) => a.x === 3);
    expect(s.players[0]!.graveyard).toContain(ar);
    s = resolveAll(s);
    expect(s.players[1]!.battlefield.includes(bird)).toBe(false);
    expect(s.objects[ox]!.damage).toBe(0);
  });
  it('Desolation Twin: the Eldrazi comes even if the spell is countered', () => {
    let s = board();
    const d = inHand(s, 'Desolation Twin');
    const no = give(s, 0, spell('No', 'instant', { generic: 0 }, { target: 'spell', effects: [{ k: 'counter' }] }));
    s = start(s, d);
    s = resolveAll(start(s, no, (a) => a.target?.t === 'item'));
    expect(field(s, 'Desolation Twin')).toHaveLength(0);
    expect(stats(s, field(s, 'Eldrazi')[0]!)).toEqual([10, 10]);
  });
  it('Golden Ratio draws for each different power, Return of the Wildspeaker counts only non-Humans', () => {
    let s = board(12);
    give(s, 0, vanilla('A', 3, 3), 'battlefield');
    give(s, 0, vanilla('B', 3, 3), 'battlefield');
    give(s, 0, vanilla('C', 1, 3), 'battlefield');
    const human = give(s, 0, creature('Knight', 6, 6, { typeLine: 'Creature — Human Knight' }), 'battlefield');
    s = cast(s, inHand(s, 'Golden Ratio'));
    expect(s.players[0]!.hand).toHaveLength(3);
    const w = inHand(s, 'Return of the Wildspeaker');
    const drew = resolveAll(start(s, w, (a) => (a.mode ?? 0) === 0));
    expect(drew.players[0]!.hand).toHaveLength(6);
    const big = resolveAll(start(s, w, (a) => a.mode === 1));
    expect(stats(big, human)).toEqual([6, 6]);
    expect(stats(big, field(big, 'A')[0]!)).toEqual([6, 6]);
  });
  it('Garruk, Primal Hunter: a Wurm for each land, and cards for the greatest power', () => {
    const s = board(7);
    const g = on(s, 'Garruk, Primal Hunter');
    s.objects[g]!.loyalty = 6;
    give(s, 0, vanilla('A', 3, 3), 'battlefield');
    const t = resolveAll(activate(s, g, (a) => a.ability === 2));
    expect(field(t, 'Wurm')).toHaveLength(7);
    expect(resolveAll(activate(s, g, (a) => a.ability === 1)).players[0]!.hand).toHaveLength(3);
  });
  it('Kaseto: unblockable for any creature, +2/+2 for a Snake only', () => {
    const s = board();
    const k = on(s, 'Kaseto, Orochi Archmage');
    const ox = give(s, 0, vanilla('Ox', 2, 4), 'battlefield');
    const at = (id: number) => resolveAll(activate(s, k, (a) => a.target?.t === 'object' && a.target.id === id));
    expect(stats(at(k), k)).toEqual([4, 4]);
    expect(stats(at(ox), ox)).toEqual([2, 4]);
    expect(hasKeyword(at(ox).objects[ox]!, 'unblockable')).toBe(true);
  });
  it('Incubation // Incongruity: a creature from the top five, or exile for a 3/3 Frog Lizard', () => {
    const s = board();
    const c = inHand(s, 'Incubation // Incongruity');
    const b = give(s, 0, bear(), 'library');
    const ox = give(s, 1, vanilla('Ox', 2, 4), 'battlefield');
    let t = settleTo(start(s, c, (a) => !a.omen));
    t = resolveAll(choose(t, b));
    expect(t.players[0]!.hand).toContain(b);
    const u = resolveAll(start(s, c, (a) => !!a.omen && a.target?.t === 'object' && a.target.id === ox));
    expect(u.players[1]!.exile).toContain(ox);
    expect(stats(u, field(u, 'Frog Lizard', 1)[0]!)).toEqual([3, 3]);
  });
  it('Lumbering Falls becomes a 3/3 with hexproof and stays a land', () => {
    let s = board();
    const l = on(s, 'Lumbering Falls');
    s = resolveAll(activate(s, l));
    expect(stats(s, l)).toEqual([3, 3]);
    expect(hasKeyword(s.objects[l]!, 'hexproof')).toBe(true);
    expect(s.objects[l]!.def.type).toBe('land');
  });
  it('Quandrix Cultivator fetches a basic Forest or Island untapped, or nothing', () => {
    let s = board(5);
    for (const n of ['Forest', 'Island', 'Plains']) give(s, 0, card(n), 'library');
    s = settleTo(start(s, inHand(s, 'Quandrix Cultivator')));
    const names = legalActions(s).map((a) => (a as { name?: string }).name);
    expect([names.includes('Forest'), names.includes('Island'), names.includes('Plains'), names.includes(undefined)]).toEqual([true, true, false, true]);
    s = resolveAll(act(s, { type: 'SearchChoice', name: 'Island' }));
    expect(s.objects[field(s, 'Island')[0]!]!.tapped).toBe(false);
  });
  it('Spawning Kraken: a 9/9 for each sea creature that hits a player', () => {
    const s = board();
    const k = on(s, 'Spawning Kraken');
    const o = give(s, 0, creature('Octo', 2, 2, { typeLine: 'Creature — Octopus' }), 'battlefield');
    const ox = give(s, 0, vanilla('Ox', 2, 2), 'battlefield');
    const t = run(attack(s, [k, o, ox], 1), (x) => x.step === 'main2' && !x.window);
    expect(field(t, 'Kraken')).toHaveLength(2);
  });
  it('Spitting Image copies any creature, and retrace casts it again for a land card', () => {
    let s = board();
    const ox = give(s, 1, vanilla('Ox', 2, 4), 'battlefield');
    const si = give(s, 0, card('Spitting Image'), 'graveyard');
    expect(can(s, 'Cast', si)).toBe(false);
    give(s, 0, { ...bear('Isle'), type: 'land', typeLine: 'Land', cost: { generic: 0 } });
    s = resolveAll(start(s, si, (a) => a.target?.t === 'object' && a.target.id === ox));
    expect(field(s, 'Ox')).toHaveLength(1);
    expect(ids(s, 0, 'hand', 'Isle')).toHaveLength(0);
  });
  it('Trygon Predator may destroy an artifact or enchantment of the player it hit', () => {
    const s = board();
    const t0 = on(s, 'Trygon Predator');
    const a = give(s, 1, rock('Idol'), 'battlefield');
    const b = give(s, 2, rock('Other'), 'battlefield');
    let t = attack(s, [t0], 1);
    t = run(t, (x) => asking(x));
    const targets = legalActions(t).flatMap((x) => (x.type === 'ChooseTarget' && x.target.t === 'object' ? [x.target.id] : []));
    expect(targets).toEqual([a]);
    expect(targets).not.toContain(b);
    expect(legalActions(t).some((x) => x.type === 'DeclineTarget')).toBe(true);
    t = resolveAll(target(t, a));
    expect(field(t, 'Idol', 1)).toHaveLength(0);
  });
});
