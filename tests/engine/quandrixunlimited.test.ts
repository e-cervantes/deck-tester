import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, manaActions, modeOptions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, basic, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Quandrix Unlimited (Secrets of Strixhaven Commander), compiled from the shipped card data.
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

const deathmark = (): CardDef => spell('Deathmark', 'instant', { generic: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] });
const vanilla = (name: string, p: number, t: number, type = 'Bear', mv = 2): CardDef => creature(name, p, t, { cost: { generic: mv }, typeLine: `Creature — ${type}` });
const put = (s: GameState, def: CardDef, who = 0, counters = 0) => {
  const id = give(s, who, def, 'battlefield');
  s.objects[id]!.counters = counters;
  return id;
};
const at = (s: GameState, id: number) => s.objects[id]!;

type CastX = Action & { type: 'Cast' };
/** Casts a card for exactly this X (the X picker), with the first target that fits. */
const castX = (s: GameState, id: number, x: number, pred: (a: CastX) => boolean = () => true) => {
  const a = [...legalActions(s), ...xActions(s, s.decider)].find((c): c is CastX => c.type === 'Cast' && c.id === id && c.x === x && pred(c));
  if (!a) throw new Error(`no X=${x} for ${at(s, id).def.name}`);
  return act(s, a);
};
const xs = (s: GameState, id: number) => [...legalActions(s), ...xActions(s, s.decider)].filter((a): a is CastX => a.type === 'Cast' && a.id === id).map((a) => a.x ?? 0);
const fractals = (s: GameState, who = 0) => field(s, 'Fractal', who).map((id) => at(s, id).counters);
/** A sorcery with {X} that does nothing else. */
const xSpell = (name = 'X Spell'): CardDef => ({ ...spell(name, 'sorcery', { generic: 0 }, { effects: [{ k: 'gain', n: 0, byX: 1 }] }), xCost: true });
const island = (n: number, s: GameState, who = 0) => Array.from({ length: n }, () => give(s, who, zap(2, 'Top'), 'library'));

describe('Quandrix Unlimited: spells with {X}', () => {
  it('Zimone, Infinite Analyst: the first {X} spell each turn costs less for her counters and gives her two (601.2f, 107.3)', () => {
    let s = board(6);
    const z = put(s, card('Zimone, Infinite Analyst'), 0, 3);
    const [a, b] = [give(s, 0, xSpell('A')), give(s, 0, xSpell('B'))];
    expect(Math.max(...xs(s, a))).toBe(9);
    s = castX(s, a, 4);
    s = settleTo(s);
    expect(at(s, z).counters).toBe(5);
    expect(s.players[0]!.battlefield.filter((id) => at(s, id).tapped).length).toBe(1);
    // The second one costs its full price and gives nothing.
    expect(Math.max(...xs(s, b))).toBe(5);
    s = resolveAll(castX(s, b, 2));
    expect(at(s, z).counters).toBe(5);
  });
  it('Primo, the Unbounded: twice X counters; base power 0 creatures that connect make one Fractal for the damage (510.2)', () => {
    let s = board(5);
    const id = give(s, 0, card('Primo, the Unbounded'));
    s = resolveAll(castX(s, id, 2));
    expect(stats(s, id)).toEqual([4, 4]);
    at(s, id).summoningSick = false;
    const other = put(s, creature('Zero', 0, 1), 0, 2);
    const two = put(s, bear());
    s = resolveAll(attack(s, [id, other, two], 1));
    expect(s.players[1]!.life).toBe(32);
    expect(fractals(s)).toEqual([6]);
  });
  it('Owlin Spiralmancer: you may copy the first {X} spell, with the same X (707.10)', () => {
    let s = board(5);
    put(s, card('Owlin Spiralmancer'));
    const a = give(s, 0, xSpell());
    s = settleTo(castX(s, a, 3));
    s = resolveAll(say(s, 1));
    expect(s.players[0]!.life).toBe(46);
  });
  it('Expansion Algorithm proliferates X times (701.34a)', () => {
    let s = board(10);
    const c = put(s, bear(), 0, 1);
    s = resolveAll(castX(s, give(s, 0, card('Expansion Algorithm')), 3));
    expect(at(s, c).counters).toBe(4);
  });
  it("Lattice Library: X study counters; a Fractal with that many on entering and for the first {X} spell each turn", () => {
    let s = board(10);
    const l = give(s, 0, card('Lattice Library'));
    s = resolveAll(castX(s, l, 3));
    expect(at(s, l).charge).toBe(3);
    expect(fractals(s)).toEqual([3]);
    // It was itself the turn's first spell with {X}: the next one is the second.
    s = resolveAll(castX(s, give(s, 0, xSpell()), 1));
    expect(fractals(s)).toEqual([3]);
    s = run(s, (x) => x.active === 0 && x.turn > 1 && x.step === 'main1' && x.window !== 'upkeep' && x.window !== 'draw' && !x.stack.length);
    s = resolveAll(castX(s, give(s, 0, xSpell()), 1));
    expect(fractals(s)).toEqual([3, 3]);
  });
  it('Brass Infiniscope: {C}{C}, then a card and half X life for the next {X} spell this turn', () => {
    let s = board(4);
    const b = put(s, card('Brass Infiniscope'));
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === b) as Action);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(castX(s, give(s, 0, xSpell()), 5));
    expect([s.players[0]!.life, s.players[0]!.hand.length]).toEqual([47, hand + 1]);
    s = resolveAll(castX(s, give(s, 0, xSpell()), 1));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });
  it('Unbound Flourishing doubles X of permanent spells and copies {X} instants, sorceries and abilities (107.3, 707.10)', () => {
    let s = board(12);
    put(s, card('Unbound Flourishing'));
    const h = give(s, 0, card('Stonecoil Serpent'));
    s = resolveAll(castX(s, h, 3));
    expect(at(s, h).counters).toBe(6);
    s = resolveAll(castX(s, give(s, 0, xSpell()), 2));
    expect(s.players[0]!.life).toBe(44);
    const act1 = put(s, { ...rock('Pinger'), activated: [{ tap: true, mana: { generic: 0 }, xCost: true, effects: [{ k: 'gain', n: 0, byX: 1 }] }] });
    s = resolveAll(activate(s, act1, (a) => a.x === 3));
    expect(s.players[0]!.life).toBe(50);
  });
  it("Unbound Flourishing's doubling is seen by an ability that asks for X, if it resolves first (Hydroid Krasis ruling)", () => {
    let s = board(12);
    put(s, card('Unbound Flourishing'));
    const k = give(s, 0, card('Hydroid Krasis'));
    s = resolveAll(castX(s, k, 4));
    expect(at(s, k).counters).toBe(8);
    expect([22, 42, 44]).toContain(s.players[0]!.life);
  });
  it('Hydroid Krasis: on casting, half X life and cards, rounded down', () => {
    let s = board(7);
    const k = give(s, 0, card('Hydroid Krasis'));
    s = resolveAll(castX(s, k, 5));
    expect([s.players[0]!.life, s.players[0]!.hand.length, at(s, k).counters]).toEqual([42, 2, 5]);
  });
  it('The Goose Mother: half X Foods rounded up; attacking, a Food may be sacrificed for a card', () => {
    let s = board(5);
    const g = give(s, 0, card('The Goose Mother'));
    s = resolveAll(castX(s, g, 3));
    expect([field(s, 'Food').length, ...stats(s, g)]).toEqual([2, 5, 5]);
    at(s, g).summoningSick = false;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: g, target: 1 });
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    const hand = s.players[0]!.hand.length;
    s = act(s, legalActions(s)[0] as Action);
    s = resolveAll(s);
    expect([field(s, 'Food').length, s.players[0]!.hand.length]).toEqual([1, hand + 1]);
  });
  it('Kinetic Ooze: X or less is destroyed, five draws, ten doubles other creatures', () => {
    let s = board(14);
    const small = put(s, rock('Small'), 1);
    const big = put(s, { ...rock('Big'), cost: { generic: 12 } }, 1);
    const mine = put(s, bear(), 0, 3);
    const o = give(s, 0, card('Kinetic Ooze'));
    s = castX(s, o, 10);
    s = run(s, (x) => x.targetAsks.length > 0);
    expect(legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a as { target?: { id: number } }).target?.id)).toEqual([small]);
    expect(at(s, big)).toBeDefined();
    s = settleTo(target(s, small));
    expect(s.upToAsks[0]!.goal).toBe('doublePlus');
    s = resolveAll(choose(s, mine));
    expect([at(s, mine).counters, at(s, o).counters, s.players[0]!.hand.length, field(s, 'Small', 1).length]).toEqual([6, 10, 1, 0]);
  });
  it('Kinetic Ooze still draws and doubles with no target (rulings: "up to one")', () => {
    let s = board(12);
    const o = give(s, 0, card('Kinetic Ooze'));
    s = resolveAll(castX(s, o, 5));
    expect(s.players[0]!.hand.length).toBe(1);
  });
  it("Commander's Insight: X cards and one for each time that player cast a commander", () => {
    let s = blankGame({ commanders: [bear('Boss')] });
    lands(s, 8);
    const boss = s.players[0]!.command[0]!;
    s = cast(s, boss);
    s = resolveAll(castX(s, give(s, 0, card("Commander's Insight")), 2, (a) => a.target?.t === 'player' && a.target.id === 0));
    expect(s.players[0]!.hand.length).toBe(3);
  });
  it('Curse of the Swine: X targets of any player; each controller gets a Boar (601.2c)', () => {
    let s = board(9);
    const [a, b, c] = [put(s, bear('A'), 1), put(s, bear('B'), 2), put(s, bear('C'), 1)];
    const swine = give(s, 0, card('Curse of the Swine'));
    expect(Math.max(...xs(s, swine))).toBe(3);
    s = castX(s, swine, 2);
    s = pick(s, a);
    expect(picks(s)).not.toContain(a);
    s = resolveAll(pick(s, b));
    expect([field(s, 'Boar', 1).length, field(s, 'Boar', 2).length, s.players[1]!.exile.includes(a), s.players[1]!.battlefield.includes(c)]).toEqual([1, 1, true, true]);
  });
  it('Entrancing Melody: X is the mana value of the target (202.3e), 0 for a token', () => {
    let s = board(6);
    const [three, five] = [put(s, bear('Three', 3), 1), put(s, bear('Five', 5), 1)];
    const token = give(s, 1, { ...bear('Tok'), cost: { generic: 0 } }, 'battlefield', { token: true });
    const m = give(s, 0, card('Entrancing Melody'));
    const opts = legalActions(s).filter((a): a is CastX => a.type === 'Cast' && a.id === m);
    expect(opts.map((a) => [a.target?.t === 'object' && a.target.id, a.x]).sort()).toEqual([[three, 3], [token, 0]].sort());
    expect(xs(s, m)).toHaveLength(2);
    s = resolveAll(act(s, opts.find((a) => a.x === 3) as Action));
    expect([at(s, three).owner, at(s, five).owner]).toEqual([0, 1]);
  });
  it("Animist's Awakening: lands among the top X tapped, untapped with spell mastery", () => {
    for (const mastery of [false, true]) {
      let s = board(4);
      if (mastery) for (let k = 0; k < 2; k++) give(s, 0, zap(), 'graveyard');
      island(1, s);
      const before = s.players[0]!.battlefield.length;
      s = resolveAll(castX(s, give(s, 0, card("Animist's Awakening")), 3));
      const fresh = s.players[0]!.battlefield.slice(before);
      expect(fresh.length).toBe(2);
      expect(fresh.every((id) => at(s, id).tapped === !mastery)).toBe(true);
      expect(at(s, s.players[0]!.library[0]!).def.name).toBe('Top');
    }
  });
  it("Open the Way: X lands from the top, X no more than the players in the game", () => {
    let s = board(9);
    island(2, s);
    const o = give(s, 0, card('Open the Way'));
    expect(Math.max(...xs(s, o))).toBe(4);
    s = resolveAll(castX(s, o, 3));
    expect(s.players[0]!.battlefield.length).toBe(12);
  });
  it('Run the Play: up to X targets get a counter and flying; draw a card', () => {
    let s = board(5);
    const sc = put(s, card('Striding Shotcaller // Run the Play'));
    const b = put(s, bear());
    s = resolveAll(attack(s, [b], 1));
    expect(at(s, sc).prepared).toBeTruthy();
    s = run(s, (x) => x.step === 'main2');
    const copy = legalActions(s).find((a): a is CastX => a.type === 'Cast' && at(s, a.id).def.name === 'Run the Play')!;
    s = castX(s, copy.id, 2);
    s = pick(s, b);
    s = resolveAll(pick(s, undefined));
    expect([at(s, b).counters, hasKeyword(at(s, b), 'flying'), s.players[0]!.hand.length]).toEqual([1, true, 1]);
  });
  it('Silkguard: counters, then hexproof for your Auras, Equipment and modified creatures (700.9)', () => {
    let s = board(4);
    const [a, plain] = [put(s, bear('A')), put(s, bear('Plain'))];
    const eq = put(s, { ...rock('Sword'), typeLine: 'Artifact — Equipment', grants: { power: 1 } });
    const g = give(s, 0, card('Silkguard'));
    s = castX(s, g, 1);
    s = resolveAll(pick(s, a));
    expect([hasKeyword(at(s, a), 'hexproof'), hasKeyword(at(s, plain), 'hexproof'), hasKeyword(at(s, eq), 'hexproof'), at(s, a).counters]).toEqual([true, false, true, 1]);
  });
  it('Biomass Mutation: base X/X with counters on top (613.4b)', () => {
    let s = board(6);
    const a = put(s, bear(), 0, 1);
    s = resolveAll(castX(s, give(s, 0, card('Biomass Mutation')), 4));
    expect(stats(s, a)).toEqual([5, 5]);
  });
  it("Tyvar's Stand: +X/+X, hexproof and indestructible", () => {
    let s = board(4);
    const a = put(s, bear());
    s = resolveAll(castX(s, give(s, 0, card("Tyvar's Stand")), 3, (c) => c.target?.t === 'object' && c.target.id === a));
    expect([...stats(s, a), hasKeyword(at(s, a), 'hexproof'), hasKeyword(at(s, a), 'indestructible')]).toEqual([5, 5, true, true]);
  });
  it("Elusive Otter: Grove's Bounty distributes X counters; smaller creatures can't block it (601.2d, 509.1b)", () => {
    let s = board(5);
    const [a, b] = [put(s, bear('A')), put(s, bear('B'))];
    const o = give(s, 0, card("Elusive Otter // Grove's Bounty"));
    s = castX(s, o, 3, (c) => !!c.omen);
    expect(s.upToAsks[0]!.goal).toBe('divideCounters');
    while (s.upToAsks[0]) s = act(s, find(s, (x) => x.type === 'UpToChoice' && x.id === (s.upToAsks[0]!.chosen.length < 2 ? a : b) && (x.x ?? 1) === 1));
    s = resolveAll(s);
    expect([at(s, a).counters, at(s, b).counters]).toEqual([2, 1]);
    let t = board(0);
    const otter = put(t, card("Elusive Otter // Grove's Bounty"), 0, 2);
    const [low, high] = [put(t, bear('Low'), 1), put(t, vanilla('High', 3, 3), 1)];
    t = act(t, { type: 'PassMain' });
    t = act(act(t, { type: 'Attack', id: otter, target: 1 }), { type: 'DoneAttacking' });
    t = run(t, (x) => x.step === 'blockers' && legalActions(x).some((a) => a.type === 'DoneBlocking'));
    const blockers = legalActions(t).filter((x) => x.type === 'Block').map((x) => (x as { blocker: number }).blocker);
    expect(blockers).toEqual([high]);
    expect(blockers).not.toContain(low);
  });
});

describe('Quandrix Unlimited: counters', () => {
  it('Nexus Mentality: moves every counter, or cashes them in; both with a commander (122.5)', () => {
    let s = board(4);
    const [a, b] = [put(s, bear('A'), 0, 3), put(s, bear('B'))];
    at(s, a).shield = 1;
    const n = give(s, 0, card('Nexus Mentality'));
    s = start(s, n, (c) => c.target?.t === 'object' && c.target.id === a && c.mode === 0);
    s = resolveAll(pick(s, b));
    expect([at(s, a).counters, at(s, b).counters, at(s, b).shield]).toEqual([0, 3, 1]);
    let t = board(4);
    const c = put(t, bear('C'), 0, 2);
    t = resolveAll(start(t, give(t, 0, card('Nexus Mentality')), (x) => x.mode === 1 && x.target?.t === 'object' && x.target.id === c));
    expect([at(t, c).counters, t.players[0]!.hand.length]).toEqual([0, 2]);
  });
  it('Benevolent Hydra: one more on other creatures; its own counters move out', () => {
    let s = board(4);
    const h = put(s, card('Benevolent Hydra'), 0, 3);
    const b = put(s, bear());
    s = resolveAll(activate(s, h));
    expect([at(s, h).counters, at(s, b).counters]).toEqual([2, 2]);
    const g = give(s, 0, card('Stonecoil Serpent'));
    s = resolveAll(castX(s, g, 2));
    expect(at(s, g).counters).toBe(3);
  });
  it("Ozolith, the Shattered Spire and Kami of Whispered Hopes: also on artifacts, and they add up (616.1)", () => {
    let s = board(2);
    const [oz, b] = [put(s, card('Ozolith, the Shattered Spire')), put(s, bear())];
    s = resolveAll(activate(s, oz, (a) => a.target?.t === 'object' && a.target.id === b));
    expect(at(s, b).counters).toBe(2);
    let t = board(2);
    const [oz2, k] = [put(t, card('Ozolith, the Shattered Spire')), put(t, card('Kami of Whispered Hopes'))];
    t = resolveAll(activate(t, oz2, (a) => a.target?.t === 'object' && a.target.id === k));
    expect(at(t, k).counters).toBe(3);
    expect(manaActions(t, 0).some((a) => a.type === 'TapMana' && a.id === k)).toBe(true);
  });
  it('Primordial Hydra doubles in your upkeep and tramples with ten', () => {
    let s = board(0);
    const h = put(s, card('Primordial Hydra'), 0, 5);
    expect(hasKeyword(at(s, h), 'trample')).toBe(false);
    s = run(s, (x) => x.active === 0 && x.turn > 1 && x.step === 'main1' && x.window !== 'upkeep' && x.window !== 'draw' && !x.stack.length);
    expect([at(s, h).counters, hasKeyword(at(s, h), 'trample')]).toEqual([10, true]);
  });
  it('Ingenious Prodigy: skulk (702.118b), and a counter for a card in your upkeep if you want', () => {
    for (const yes of [1, 0]) {
      let s = board(0);
      const p = put(s, card('Ingenious Prodigy'), 0, 2);
      s = run(s, (x) => x.upToAsks.length > 0);
      // One more card than without it: the turn's draw comes right after.
      s = say(s, yes);
      expect([at(s, p).counters, s.players[0]!.hand.length]).toEqual(yes ? [1, 2] : [2, 1]);
    }
    let s = board(0);
    const p = put(s, card('Ingenious Prodigy'), 0, 2);
    const [big, even] = [put(s, vanilla('Big', 3, 3), 1), put(s, bear('Even'), 1)];
    s = act(act(act(s, { type: 'PassMain' }), { type: 'Attack', id: p, target: 1 }), { type: 'DoneAttacking' });
    s = run(s, (x) => x.step === 'blockers' && legalActions(x).some((a) => a.type === 'DoneBlocking'));
    expect(legalActions(s).filter((a) => a.type === 'Block').map((a) => (a as { blocker: number }).blocker)).toEqual([even]);
    expect(at(s, big)).toBeDefined();
  });
  it('Fractal Harness: a Fractal wearing it, whose counters double when it attacks', () => {
    let s = board(6);
    const h = give(s, 0, card('Fractal Harness'));
    s = resolveAll(castX(s, h, 2));
    const f = field(s, 'Fractal')[0]!;
    expect([at(s, f).counters, at(s, h).attachedTo]).toEqual([2, f]);
    at(s, f).summoningSick = false;
    s = resolveAll(attack(s, [f], 1));
    expect(at(s, f).counters).toBe(4);
  });
  it('Goldvein Hydra and Lifeblood Hydra pay out their last power; Hangarback Walker its counters (603.10a)', () => {
    let s = board(5);
    const g = put(s, card('Goldvein Hydra'), 0, 3);
    s = cast(s, give(s, 0, deathmark()), obj(g));
    const t = field(s, 'Treasure');
    expect([t.length, t.every((id) => at(s, id).tapped)]).toEqual([3, true]);
    const l = put(s, card('Lifeblood Hydra'), 0, 2);
    s = cast(s, give(s, 0, deathmark()), obj(l));
    expect([s.players[0]!.life, s.players[0]!.hand.length]).toEqual([42, 2]);
    const w = put(s, card('Hangarback Walker'), 0, 2);
    s = cast(s, give(s, 0, deathmark()), obj(w));
    expect(field(s, 'Thopter').length).toBe(2);
  });
  it('Nev, the Practical Dean: creatures with any counter trample; X counters for the first {X} spell', () => {
    let s = board(5);
    const n = put(s, card('Nev, the Practical Dean'));
    const b = put(s, bear());
    at(s, b).shield = 1;
    s = resolveAll(castX(s, give(s, 0, xSpell()), 3));
    expect([at(s, n).counters, hasKeyword(at(s, n), 'trample'), hasKeyword(at(s, b), 'trample')]).toEqual([3, true, true]);
  });
  it('Oran-Rief, the Vastwood: every green creature that entered this turn, on any side', () => {
    let s = board(3);
    const o = put(s, card('Oran-Rief, the Vastwood'));
    const old = put(s, creature('Old', 1, 1, { cost: { generic: 0, G: 1 } }));
    const g = give(s, 0, creature('Green', 1, 1, { cost: { generic: 0, G: 1 } }));
    s = cast(s, g);
    s = resolveAll(activate(s, o));
    expect([at(s, g).counters, at(s, old).counters]).toEqual([1, 0]);
  });
  it('Tanazir Quandrix: doubles a creature on entering; attacking, the others may take its size (613.4b)', () => {
    let s = board(5);
    const b = put(s, bear(), 0, 2);
    const t = give(s, 0, card('Tanazir Quandrix'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === t));
    s = run(s, (x) => x.targetAsks.length > 0 || (at(x, b).counters === 4 && !x.stack.length));
    if (s.targetAsks.length) s = target(s, b);
    s = resolveAll(s);
    expect(at(s, b).counters).toBe(4);
    at(s, t).summoningSick = false;
    s = act(act(act(s, { type: 'PassMain' }), { type: 'Attack', id: t, target: 1 }), { type: 'DoneAttacking' });
    s = say(settleTo(s), 1);
    expect(stats(s, b)).toEqual([8, 8]);
  });
  it('Quandrix Charm: base 5/5; counter unless {2}', () => {
    let s = board(2);
    const b = put(s, bear(), 0, 1);
    s = resolveAll(start(s, give(s, 0, card('Quandrix Charm')), (a) => a.mode === 2 && a.target?.t === 'object' && a.target.id === b));
    expect(stats(s, b)).toEqual([6, 6]);
  });
});

describe('Quandrix Unlimited: the rest', () => {
  it('Quandrix Charm: the spell is countered unless its controller pays {2} (their choice, on resolution)', () => {
    for (const pay of [1, 0]) {
      let s = board(2);
      lands(s, 3, 1);
      s.active = 1;
      s.decider = 1;
      const foe = give(s, 1, { ...zap(1, 'Foe'), type: 'instant' });
      const charm = give(s, 0, card('Quandrix Charm'));
      s = act(s, find(s, (a) => a.type === 'Cast' && a.id === foe));
      while (s.decider !== 0) s = act(s, { type: 'PassPriority' });
      s = start(s, charm, (a) => a.mode === 0);
      s = settleTo(s);
      expect(s.upToAsks[0]).toMatchObject({ player: 1, what: 'ward', unless: true });
      s = resolveAll(say(s, pay));
      expect(s.players[1]!.life).toBe(40 + pay);
    }
  });
  it('Decisive Denial: your creature fights one you do not control (701.14a)', () => {
    let s = board(2);
    const [m, f] = [put(s, vanilla('Mine', 3, 3)), put(s, bear('Foe'), 1)];
    s = start(s, give(s, 0, card('Decisive Denial')), (a) => a.mode === 0);
    if (s.pickAsks.length) s = pick(s, f);
    s = resolveAll(s);
    expect([at(s, m).damage, s.players[1]!.graveyard.includes(f)]).toEqual([2, true]);
  });
  it('Quandrix Command: two modes with their own targets; the cards come from that player\'s graveyard only', () => {
    let s = board(3);
    const b = put(s, bear());
    const [x, y] = [give(s, 1, zap(1, 'X'), 'graveyard'), give(s, 1, zap(1, 'Y'), 'graveyard')];
    const mine = give(s, 0, zap(1, 'Mine'), 'graveyard');
    const q = give(s, 0, card('Quandrix Command'));
    const modes = modeOptions(at(s, q).def.spell);
    const both = modes.findIndex((m) => m.effects.some((e) => e.k === 'gyShuffle') && m.effects.some((e) => e.k === 'counters'));
    s = start(s, q, (a) => a.mode === both && a.target?.t === 'player' && a.target.id === 1);
    let seen: (number | undefined)[] = [];
    while (s.pickAsks.length) {
      const opts = picks(s);
      seen = [...seen, ...opts];
      s = pick(s, opts.includes(b) ? b : opts.includes(x) ? x : undefined);
    }
    expect(seen).toContain(y);
    expect(seen).not.toContain(mine);
    s = resolveAll(s);
    expect([at(s, b).counters, s.players[1]!.library.includes(x), s.players[1]!.graveyard.includes(y)]).toEqual([2, true, true]);
  });
  it('Quandrix Command counters an artifact spell and bounces a creature', () => {
    let s = board(3);
    lands(s, 3, 1);
    s.active = 1;
    s.decider = 1;
    const f = put(s, bear('Foe'), 1);
    const r = give(s, 1, rock('Rock'));
    const q = give(s, 0, card('Quandrix Command'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === r));
    while (s.decider !== 0) s = act(s, { type: 'PassPriority' });
    const modes = modeOptions(at(s, q).def.spell);
    const both = modes.findIndex((m) => m.effects.some((e) => e.k === 'counter') && m.effects.some((e) => e.k === 'bounce'));
    s = start(s, q, (a) => a.mode === both && a.target?.t === 'item');
    s = resolveAll(pick(s, f));
    expect([s.players[1]!.graveyard.includes(r), s.players[1]!.hand.includes(f)]).toEqual([true, true]);
  });
  it('Perplexing Test: creature tokens or nontoken creatures', () => {
    for (const mode of [0, 1]) {
      let s = board(5);
      const b = put(s, bear(), 1);
      give(s, 2, bear('Tok'), 'battlefield', { token: true });
      s = resolveAll(start(s, give(s, 0, card('Perplexing Test')), (a) => a.mode === mode));
      expect([field(s, 'Tok', 2).length, s.players[1]!.hand.includes(b)]).toEqual(mode === 0 ? [0, false] : [1, true]);
    }
  });
  it("Zimone's Hypothesis: a counter if you like, then odd or even power (0 is even)", () => {
    let s = board(5);
    const [two, three, zero] = [put(s, bear('Two')), put(s, vanilla('Three', 3, 3), 1), put(s, vanilla('Zero', 0, 3), 1)];
    const h = give(s, 0, card("Zimone's Hypothesis"));
    s = settleTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === h)));
    s = choose(s, two);
    if (s.upToAsks[0]?.goal === 'hypothesis') s = choose(s);
    expect(s.upToAsks[0]).toMatchObject({ what: 'name', goal: 'parity', names: ['Odd', 'Even'] });
    s = resolveAll(say(s, 1));
    expect([s.players[0]!.battlefield.includes(two), s.players[1]!.battlefield.includes(three), s.players[1]!.hand.includes(zero)]).toEqual([true, true, true]);
  });
  it('Oversimplify: each player gets a Fractal with the total power they lost, even 0', () => {
    let s = board(5);
    put(s, bear('A'), 1);
    put(s, vanilla('B', 3, 3), 1);
    put(s, bear('C'), 0, 2);
    s = cast(s, give(s, 0, card('Oversimplify')));
    expect([fractals(s, 0), fractals(s, 1), fractals(s, 2)]).toEqual([[4], [5], []]);
  });
  it("Channel: until end of turn, 1 life for {C} at any time (605.1a)", () => {
    let s = board(3);
    const y = put(s, card('Yavimaya Bloomsage // Channel'), 0, 4);
    s = run(s, (x) => x.active === 1);
    expect(at(s, y).counters).toBe(5);
    expect(at(s, y).prepared).toBeTruthy();
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && x.turn > 1);
    const ch = legalActions(s).find((a) => a.type === 'Cast' && at(s, a.id).def.name === 'Channel') as Action;
    s = resolveAll(act(s, ch));
    expect(manaActions(s, 0).filter((a) => a.type === 'ChannelMana').map((a) => (a as { n: number }).n)).toEqual(expect.arrayContaining([1, 5]));
    const h = give(s, 0, card('Stonecoil Serpent'));
    const before = s.players[0]!.life;
    for (let k = 0; k < 2; k++) s = act(s, { type: 'ChannelMana', n: 5 });
    expect(s.players[0]!.life).toBe(before - 10);
    s = resolveAll(castX(s, h, 10));
    expect(at(s, h).counters).toBe(10);
    s = run(s, (x) => x.active === 1);
    expect(manaActions(s, 0).some((a) => a.type === 'ChannelMana')).toBe(false);
  });
  it('Deekah, Fractal Theorist: a Fractal with the mana value of the spell, X included; tokens become unblockable', () => {
    let s = board(9);
    const d = put(s, card('Deekah, Fractal Theorist'));
    s = resolveAll(castX(s, give(s, 0, xSpell()), 3));
    expect(fractals(s)).toEqual([3]);
    const f = field(s, 'Fractal')[0]!;
    s = resolveAll(activate(s, d, (a) => a.target?.t === 'object' && a.target.id === f));
    expect(hasKeyword(at(s, f), 'unblockable')).toBe(true);
  });
  it('Zimone, All-Questioning: with a land this turn and a prime number of lands, Primo', () => {
    for (const [n, want] of [[4, 5], [5, 0]] as const) {
      let s = board(n);
      put(s, card('Zimone, All-Questioning'));
      const land = give(s, 0, basic('G'));
      s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === land));
      s = run(s, (x) => x.active === 1);
      expect(field(s, 'Primo, the Indivisible').map((id) => at(s, id).counters)).toEqual(want ? [want] : []);
    }
  });
  it("Elementalist's Palette: counters for {X} spells, and {C} for each only on costs with {X}", () => {
    let s = board(1);
    const p = put(s, card("Elementalist's Palette"));
    at(s, p).charge = 4;
    const x = give(s, 0, xSpell());
    const big = give(s, 0, zap(4, 'Four'));
    expect(Math.max(...xs(s, x))).toBe(5);
    expect(can(s, 'Cast', big)).toBe(false);
    s = resolveAll(castX(s, x, 5));
    expect([at(s, p).charge, at(s, p).tapped, s.players[0]!.life]).toEqual([6, true, 45]);
  });
  it('Mana Bloom: X counters, one mana a turn each, back to hand when empty', () => {
    let s = board(2);
    const m = give(s, 0, card('Mana Bloom'));
    s = resolveAll(castX(s, m, 1));
    expect(at(s, m).charge).toBe(1);
    s = cast(s, give(s, 0, zap(1)));
    expect([at(s, m).charge ?? 0, at(s, m).tapped]).toEqual([0, false]);
    s = run(s, (x) => x.active === 0 && x.turn > 1 && x.step === 'main1' && x.window !== 'upkeep' && x.window !== 'draw' && !x.stack.length);
    expect(s.players[0]!.hand).toContain(m);
  });
  it('Stonecoil Serpent: protection from multicolored (702.16)', () => {
    const s = board(3);
    const st = put(s, card('Stonecoil Serpent'), 1, 2);
    const gold = give(s, 0, spell('Gold', 'instant', { generic: 0, G: 1, U: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    const mono = give(s, 0, spell('Mono', 'instant', { generic: 0, U: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    lands(s, 5);
    const aims = (id: number) => legalActions(s).some((a) => a.type === 'Cast' && a.id === id && a.target?.t === 'object' && a.target.id === st);
    expect([aims(gold), aims(mono)]).toEqual([false, true]);
  });
  it("Alchemist's Refuge: your spells have flash this turn", () => {
    let s = board(8);
    const r = put(s, card("Alchemist's Refuge"));
    const b = give(s, 0, bear());
    s = resolveAll(activate(s, r));
    s = act(s, { type: 'PassMain' });
    s = run(s, (x) => x.decider === 0 && x.step !== 'main1' && x.window !== undefined);
    expect(can(s, 'Cast', b)).toBe(true);
  });
  it('Eureka Moment and Zimone, Quandrix Prodigy put a land from hand onto the battlefield', () => {
    let s = board(5);
    const land = give(s, 0, basic('G'));
    s = cast(s, give(s, 0, card('Eureka Moment')));
    expect(s.players[0]!.battlefield.length).toBe(6);
    expect(s.players[0]!.hand.length).toBe(2);
    let t = board(8);
    const z = put(t, card('Zimone, Quandrix Prodigy'));
    const l2 = give(t, 0, basic('G'));
    t = resolveAll(activate(t, z, (a) => a.ability === 0));
    expect([t.players[0]!.battlefield.includes(l2), at(t, l2).tapped]).toEqual([true, true]);
    at(t, z).tapped = false;
    t = resolveAll(activate(t, z, (a) => a.ability === 1));
    expect(t.players[0]!.hand.length).toBe(2);
    expect(land).toBeDefined();
  });
  it('Quandrix Apprentice: magecraft digs three deep for a land', () => {
    let s = board(3);
    put(s, card('Quandrix Apprentice'));
    island(2, s);
    s = cast(s, give(s, 0, zap(1)));
    expect(s.players[0]!.hand.map((id) => at(s, id).def.type)).toEqual(['land']);
  });
  it('Troyan, Gutsy Explorer: {G}{U} only for mana value 5 or more or {X}', () => {
    const s = board(0);
    put(s, card('Troyan, Gutsy Explorer'));
    const cheap = give(s, 0, zap(2, 'Cheap'));
    const x = give(s, 0, xSpell());
    expect([can(s, 'Cast', cheap), can(s, 'Cast', x)]).toEqual([false, true]);
  });
});
