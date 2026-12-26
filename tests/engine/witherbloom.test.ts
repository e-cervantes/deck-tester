import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, explainUnavailable, hasKeyword, legalActions, modeOptions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Witherbloom Pestilence (Secrets of Strixhaven Commander), compiled from the shipped card data.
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
const on = (s: GameState, name: string, who = 0) => give(s, who, card(name), 'battlefield');
const inHand = (s: GameState, name: string, who = 0) => give(s, who, card(name), 'hand');
const bear = (name = 'Bear', p = 2, t = 2, more: Partial<CardDef> = {}): CardDef => creature(name, p, t, { typeLine: 'Creature — Bear', colors: ['G'], ...more });
const obj = (id: number) => ({ t: 'object' as const, id });
const choose = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
const pick = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'PickTarget' && a.id === id));
const target = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target?.t === 'object' && a.target.id === id));
const asking = (s: GameState) => s.upToAsks.length + s.targetAsks.length + s.pickAsks.length + s.searchAsks.length + s.scryAsks.length + s.discards.length + s.modeAsks.length > 0;
function settle(s: GameState): GameState {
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
const goal = (s: GameState) => s.upToAsks[0]?.goal;
const say = (s: GameState, x: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && (a.x ?? 0) === x));
const lands = (s: GameState, colors: string, who = 0) => giveLands(s, who, colors.split('') as Color[]);
const board = (setup = {}) => {
  const s = blankGame(setup);
  lands(s, 'BG'.repeat(6));
  return s;
};
const turnOf = (s: GameState, who: number) => { s.active = who; s.decider = who; };
/** Seat `who` begins the next turn's upkeep, with its triggers resolved. */
const upkeepOf = (s: GameState, who: number) => run(s, (t) => t.active === who && t.step === 'main1' && !t.stack.length && !asking(t));
const endOf = (s: GameState) => { const who = s.active; return run(s, (t) => t.active !== who); };
const free = (name: string, effects: NonNullable<CardDef['spell']>['effects'], more = {}): CardDef => spell(name, 'instant', { generic: 0 }, { effects, ...more });
const kill = (): CardDef => free('Kill', [{ k: 'destroy' }], { target: 'permanent' });
const outlet = (): CardDef => ({ id: 'Altar', name: 'Altar', type: 'artifact', typeLine: 'Artifact', cost: { generic: 1 }, power: 0, toughness: 0, activated: [{ tap: false, sacCreature: { other: false }, effects: [{ k: 'gain', n: 1 }] }] });
const pest = (): CardDef => creature('Pest', 1, 1, { typeLine: 'Token Creature — Pest', colors: ['B', 'G'], cost: { generic: 0 } });
const pests = (s: GameState, n: number, who = 0) => Array.from({ length: n }, () => give(s, who, pest(), 'battlefield', { token: true }));
const life = (s: GameState) => s.players.map((p) => p.life);
const sacAt = (s: GameState, altar: number, sac: number) => resolveAll(activate(s, altar, (a) => a.sac === sac));

describe('sacrifice triggers', () => {
  it('603.2 Mazirek sees every player sacrifice another permanent', () => {
    const s = board();
    const m = on(s, 'Mazirek, Kraul Death Priest');
    const b = give(s, 0, bear(), 'battlefield');
    const theirs = give(s, 1, bear(), 'battlefield');
    const altar = give(s, 1, outlet(), 'battlefield');
    turnOf(s, 1);
    const t = sacAt(s, altar, theirs);
    expect([t.objects[m]!.counters, t.objects[b]!.counters]).toEqual([1, 1]);
  });
  it('a sacrificed Treasure counts for Merchant of Venom', () => {
    const s = blankGame();
    const m = on(s, 'Merchant of Venom');
    lands(s, 'B');
    const t = cast(s, give(s, 0, free('Make', [{ k: 'treasure', n: 1 }]), 'hand'));
    const u = cast(t, give(t, 0, spell('Two', 'sorcery', { generic: 2 }, { effects: [{ k: 'gain', n: 1 }] }), 'hand'));
    expect(field(u, 'Treasure')).toHaveLength(0);
    expect(u.objects[m]!.counters).toBe(1);
  });
  it('101.4 Merchant of Venom: the players choose in turn order, then all creatures go at the same time', () => {
    const s = board();
    const mine = [give(s, 0, bear('A'), 'battlefield'), give(s, 0, bear('B'), 'battlefield')];
    const theirs = [give(s, 1, bear('C'), 'battlefield'), give(s, 1, bear('D'), 'battlefield')];
    let t = start(s, inHand(s, 'Merchant of Venom'));
    for (let n = 0; !t.sacrifices.length; n++) { if (n > 20) throw new Error('no ask'); t = act(t, { type: 'PassPriority' }); }
    expect(t.sacrifices[0]!.player).toBe(0);
    t = act(t, { type: 'SacrificeChoice', id: mine[0]! });
    // Still there: the next player chooses first.
    expect(field(t, 'A')).toHaveLength(1);
    expect(t.sacrifices[0]!.player).toBe(1);
    t = act(t, { type: 'SacrificeChoice', id: theirs[1]! });
    expect(field(t, 'A').length + field(t, 'D', 1).length).toBe(0);
    t = resolveAll(t);
    expect(t.objects[field(t, 'Merchant of Venom')[0]!]!.counters).toBe(2);
  });
  it('Dina, Essence Brewer: one card each turn, and also for sacrificing herself (603.10a)', () => {
    const s = board();
    const d = on(s, 'Dina, Essence Brewer');
    const altar = give(s, 0, outlet(), 'battlefield');
    const [a, b] = pests(s, 2);
    let t = sacAt(s, altar, a!);
    expect(t.players[0]!.hand).toHaveLength(1);
    t = sacAt(t, altar, b!);
    expect(t.players[0]!.hand).toHaveLength(1);
    const u = sacAt(s, altar, d);
    expect(u.players[0]!.hand).toHaveLength(1);
  });
  it("Dina, Essence Brewer: X is the sacrificed creature's power", () => {
    const s = board();
    const d = on(s, 'Dina, Essence Brewer');
    const big = give(s, 0, bear('Big', 5, 5), 'battlefield');
    const t = resolveAll(activate(s, d, (a) => a.sac === big && a.target?.t === 'object' && a.target.id === d));
    expect(t.players[0]!.life).toBe(45);
    expect(stats(t, d)).toEqual([7, 8]);
  });
  it('Dina, Soul Steeper gets +X/+0', () => {
    const s = board();
    const d = on(s, 'Dina, Soul Steeper');
    const big = give(s, 0, bear('Big', 5, 5), 'battlefield');
    const t = resolveAll(activate(s, d, (a) => a.sac === big));
    expect(stats(t, d)).toEqual([6, 3]);
  });
  it('Smothering Abomination must sacrifice at upkeep, itself if it is alone, and draws', () => {
    const s = board();
    on(s, 'Smothering Abomination');
    turnOf(s, 3);
    const t = upkeepOf(s, 0);
    expect(field(t, 'Smothering Abomination')).toHaveLength(0);
    expect(t.players[0]!.hand).toHaveLength(2); // the trigger and the draw step
  });
  it('714.4 a Saga sacrificed after its last chapter is a sacrifice', () => {
    const s = board();
    const m = on(s, 'Merchant of Venom');
    const saga: CardDef = { id: 'Saga', name: 'Saga', type: 'enchantment', typeLine: 'Enchantment — Saga', cost: { generic: 0 }, power: 0, toughness: 0, saga: [{ effects: [{ k: 'gain', n: 1 }] }] } as unknown as CardDef;
    const t = cast(s, give(s, 0, saga, 'hand'));
    expect(field(t, 'Saga')).toHaveLength(0);
    expect(t.objects[m]!.counters).toBe(1);
  });
  it('Umbral Collar Zealot: an artifact or another creature, never itself', () => {
    const s = board();
    const z = on(s, 'Umbral Collar Zealot');
    expect(can(s, 'Activate', z)).toBe(false);
    const a = give(s, 0, outlet(), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    const sacs = legalActions(s).flatMap((x) => (x.type === 'Activate' && x.id === z ? [x.sac] : []));
    expect(sacs.sort()).toEqual([a, b].sort());
  });
});

describe('devour (702.82)', () => {
  it('702.82a any number of creatures as it enters: N counters for each', () => {
    const s = board();
    const p = pests(s, 3);
    let t = settle(start(s, inHand(s, 'Mycoloth')));
    expect(goal(t)).toBe('devour');
    expect(t.upToAsks[0]!.candidates).toEqual(expect.arrayContaining(p));
    t = choose(choose(t, p[0]), p[1]);
    t = resolveAll(choose(t));
    const m = field(t, 'Mycoloth')[0]!;
    expect(t.objects[m]!.counters).toBe(4);
    expect(field(t, 'Pest')).toHaveLength(1);
    // Four Saprolings at the next upkeep.
    turnOf(t, 3);
    expect(field(upkeepOf(t, 0), 'Saproling')).toHaveLength(4);
  });
  it('devouring nothing is allowed, and an opponent\'s creatures are never offered', () => {
    const s = board();
    const mine = pests(s, 1);
    pests(s, 2, 1);
    let t = settle(start(s, inHand(s, 'Ribtruss Roaster')));
    expect(t.upToAsks[0]!.candidates).toEqual(mine);
    t = resolveAll(choose(t));
    expect(t.objects[field(t, 'Ribtruss Roaster')[0]!]!.counters).toBe(0);
    expect(field(t, 'Pest')).toHaveLength(1);
  });
  it('608.2h Ribtruss Roaster: Pests for the counters it had if it died in response', () => {
    const s = board();
    const r = on(s, 'Ribtruss Roaster');
    s.objects[r]!.counters = 3;
    const k = give(s, 0, kill(), 'hand');
    let t = act(s, { type: 'PassMain' });
    t = run(t, (x) => x.stack.some((i) => i.source === r));
    t = cast(t, k, obj(r));
    expect(field(t, 'Ribtruss Roaster')).toHaveLength(0);
    expect(field(t, 'Pest')).toHaveLength(3);
  });
  it('707.5 a copy of a creature with devour devours as it enters', () => {
    const s = board();
    give(s, 1, card('Mycoloth'), 'battlefield');
    const p = pests(s, 2);
    const clone = give(s, 0, { ...card('Altered Ego'), cost: { generic: 0 }, xCost: false } as CardDef, 'hand');
    let t = settle(start(s, clone));
    t = choose(t, field(t, 'Mycoloth', 1)[0]);
    t = goal(t) === 'devour' ? t : settle(t);
    expect(goal(t)).toBe('devour');
    t = resolveAll(choose(choose(t, p[0]), p[1]));
    expect(t.objects[clone]!.counters).toBe(4);
  });
  it('the devoured creatures count for a trigger that sees them die', () => {
    const s = board();
    give(s, 0, bear('Watcher', 1, 1, { triggers: [{ on: 'anyDies', yours: true, effects: [{ k: 'gain', n: 1 }] }] }), 'battlefield');
    const p = pests(s, 2);
    let t = settle(start(s, inHand(s, 'Mycoloth')));
    t = resolveAll(choose(choose(choose(t, p[0]), p[1])));
    expect(t.players[0]!.life).toBe(42);
  });
});

describe("ascend and the city's blessing (702.131)", () => {
  it('702.131b-c ten permanents give the blessing for the rest of the game', () => {
    const s = blankGame();
    lands(s, 'G'.repeat(8));
    on(s, 'Tendershoot Dryad');
    turnOf(s, 3);
    let t = upkeepOf(s, 0);
    expect(t.players[0]!.blessing).toBe(true);
    const sap = field(t, 'Saproling')[0]!;
    expect(stats(t, sap)).toEqual([3, 3]);
    // Fewer permanents later: the blessing stays.
    t = cast(t, give(t, 0, kill(), 'hand'), obj(field(t, 'Basic G')[0]!));
    t = cast(t, give(t, 0, kill(), 'hand'), obj(field(t, 'Basic G')[0]!));
    expect(t.players[0]!.battlefield.length).toBeLessThan(10);
    expect(stats(t, sap)).toEqual([3, 3]);
  });
  it('without an ascend permanent ten permanents give nothing', () => {
    const s = board();
    const t = cast(s, give(s, 0, bear(), 'hand'));
    expect(t.players[0]!.blessing).toBeFalsy();
  });
  it("a Saproling at each player's upkeep", () => {
    const s = blankGame();
    on(s, 'Tendershoot Dryad');
    const t = upkeepOf(s, 2);
    expect(field(t, 'Saproling')).toHaveLength(2);
  });
});

describe('escape (702.138)', () => {
  const grave = (n: number) => {
    const s = board();
    const w = give(s, 0, card('Woe Strider'), 'graveyard');
    const others = Array.from({ length: n }, (_, k) => give(s, 0, bear(`G${k}`), 'graveyard'));
    return { s, w, others };
  };
  it('702.138a needs four other cards in the graveyard; you choose which are exiled', () => {
    expect(can(grave(3).s, 'Cast', grave(3).w)).toBe(false);
    const { s, w, others } = grave(5);
    let t = start(s, w, (a) => a.gy === 'escape');
    expect(goal(t)).toBe('escape');
    for (const id of others.slice(1)) t = choose(t, id);
    t = resolveAll(t);
    expect(t.players[0]!.exile.sort()).toEqual(others.slice(1).sort());
    expect(t.players[0]!.graveyard).toEqual([others[0]]);
    const c = t.objects[field(t, 'Woe Strider')[0]!]!;
    expect(c.counters).toBe(2);
    expect(field(t, 'Goat')).toHaveLength(1);
    expect(field(t, 'Basic B').concat(field(t, 'Basic G')).filter((id) => t.objects[id]!.tapped)).toHaveLength(5);
  });
  it('cast from the hand it has no counters, and after it dies again it can escape again', () => {
    const s = board();
    const t = cast(s, inHand(s, 'Woe Strider'));
    const w = field(t, 'Woe Strider')[0]!;
    expect(t.objects[w]!.counters).toBe(0);
    const { s: s2, w: w2 } = grave(9);
    lands(s2, 'BBBBB');
    let u = resolveAll(start(s2, w2, (a) => a.gy === 'escape'));
    u = cast(u, give(u, 0, kill(), 'hand'), obj(w2));
    expect(u.players[0]!.graveyard).toContain(w2);
    expect(can(u, 'Cast', w2)).toBe(true);
  });
  it('exactly four others are exiled without a question', () => {
    const { s, w } = grave(4);
    const t = resolveAll(start(s, w));
    expect(t.players[0]!.exile).toHaveLength(4);
  });
});

describe('gravestorm (702.69)', () => {
  it('702.69a a copy for each permanent that went to any graveyard from the battlefield this turn', () => {
    const s = board();
    const altar = give(s, 0, outlet(), 'battlefield');
    const theirs = give(s, 1, bear(), 'battlefield');
    let t = sacAt(s, altar, pests(s, 1)[0]!);
    t = cast(t, give(t, 0, kill(), 'hand'), obj(theirs));
    const hand = t.players[0]!.hand.length;
    t = start(t, inHand(t, 'Ominous Harvest'), (a) => a.target?.t === 'player' && a.target.id === 0);
    t = resolveAll(t);
    // The spell itself and two copies.
    expect(t.players[0]!.hand).toHaveLength(hand + 3);
  });
  it('a card discarded or a spell that resolved is not counted', () => {
    const s = board();
    const t = cast(s, give(s, 0, free('Gain', [{ k: 'gain', n: 1 }]), 'hand'));
    const u = cast(t, inHand(t, 'Ominous Harvest'), { t: 'player', id: 0 });
    expect(u.players[0]!.hand).toHaveLength(1);
  });
  it('707.10c the copies may get new targets', () => {
    const s = board();
    const altar = give(s, 0, outlet(), 'battlefield');
    let t = sacAt(s, altar, pests(s, 1)[0]!);
    t = settle(start(t, inHand(t, 'Ominous Harvest'), (a) => a.target?.t === 'player' && a.target.id === 0));
    expect(asking(t)).toBe(true);
    t = act(t, find(t, (a) => (a.type === 'ChooseTarget' && a.target?.t === 'player' && a.target.id === 1)));
    t = resolveAll(t);
    expect(t.players[1]!.hand).toHaveLength(1);
    expect(t.players[1]!.life).toBe(39);
  });
});

describe('creatures sacrificed to cast a spell (601.2b)', () => {
  it('Immoral Bargain: X is the number sacrificed, then X targets are chosen', () => {
    const s = board();
    const p = pests(s, 3);
    const foes = [give(s, 1, bear('A'), 'battlefield'), give(s, 2, outlet(), 'battlefield'), give(s, 3, bear('C'), 'battlefield')];
    let t = start(s, inHand(s, 'Immoral Bargain'));
    expect(goal(t)).toBe('sacAny');
    t = choose(choose(choose(t, p[0]), p[1]));
    expect(field(t, 'Pest')).toHaveLength(1);
    expect(t.pickAsks).toHaveLength(1);
    t = pick(pick(t, foes[1]), foes[2]);
    t = resolveAll(t);
    expect(foes.map((id) => t.players.some((q) => q.battlefield.includes(id)))).toEqual([true, false, false]);
  });
  it('is not offered without a creature, and says why', () => {
    const s = board();
    give(s, 1, bear(), 'battlefield');
    const c = inHand(s, 'Immoral Bargain');
    expect(can(s, 'Cast', c)).toBe(false);
    expect(JSON.stringify(explainUnavailable(s, 0, c))).toMatch(/creature to sacrifice/);
  });
  it('608.2b a target that is gone is skipped, the others are destroyed together', () => {
    const s = board();
    const p = pests(s, 2);
    const foes = [give(s, 1, bear('A'), 'battlefield'), give(s, 2, bear('B'), 'battlefield')];
    let t = start(s, inHand(s, 'Immoral Bargain'));
    t = pick(pick(choose(choose(t, p[0]), p[1]), foes[0]), foes[1]);
    t = cast(t, give(t, 0, kill(), 'hand'), obj(foes[0]!));
    expect(field(t, 'B', 2)).toHaveLength(0);
  });
  it('Plumb the Forbidden: a copy for each creature sacrificed, and none is fine', () => {
    const s = board();
    const p = pests(s, 3);
    const c = inHand(s, 'Plumb the Forbidden');
    let t = start(s, c);
    t = resolveAll(choose(choose(choose(t, p[0]), p[1])));
    expect(t.players[0]!.hand).toHaveLength(3);
    // Three life lost; the Pests here have no ability.
    expect(t.players[0]!.life).toBe(37);
    const u = resolveAll(choose(start(s, c)));
    expect(u.players[0]!.hand).toHaveLength(1);
    expect(field(u, 'Pest')).toHaveLength(3);
  });
});

describe('each player sacrifices (101.4)', () => {
  it('Deadly Brew: choices in turn order, together, and another permanent card comes back', () => {
    const s = board();
    const mine = [give(s, 0, bear('A'), 'battlefield'), give(s, 0, bear('B'), 'battlefield')];
    const old = give(s, 0, bear('Old'), 'graveyard');
    const junk = give(s, 0, kill(), 'graveyard');
    give(s, 1, bear('C'), 'battlefield');
    let t = settle(start(s, inHand(s, 'Deadly Brew')));
    expect(goal(t)).toBe('eachSac');
    t = choose(t, mine[0]);
    expect(field(t, 'C', 1)).toHaveLength(0);
    expect(goal(t)).toBe('brewBack');
    // Not the one just sacrificed, and not an instant.
    expect(t.upToAsks[0]!.candidates).toEqual([old]);
    expect(t.upToAsks[0]!.candidates).not.toContain(junk);
    t = resolveAll(choose(t, old));
    expect(t.players[0]!.hand).toContain(old);
  });
  it('Deadly Brew: nothing comes back when you sacrificed nothing', () => {
    const s = board();
    give(s, 0, bear('Old'), 'graveyard');
    give(s, 1, bear('C'), 'battlefield');
    const t = cast(s, inHand(s, 'Deadly Brew'));
    expect(t.players[0]!.hand).toHaveLength(0);
    expect(field(t, 'C', 1)).toHaveLength(0);
  });
  it('Priest of Forgotten Gods: any number of target players', () => {
    const s = board();
    const pr = on(s, 'Priest of Forgotten Gods');
    pests(s, 2);
    for (const q of [1, 2, 3]) give(s, q, bear(), 'battlefield');
    let t = activate(s, pr);
    expect(t.pickAsks).toHaveLength(1);
    t = pick(pick(pick(t, -2), -3));
    t = resolveAll(t);
    expect(life(t)).toEqual([40, 38, 38, 40]);
    expect([1, 2, 3].map((q) => field(t, 'Bear', q).length)).toEqual([0, 0, 1]);
    expect(t.players[0]!.pool?.mana.B).toBe(2);
    expect(t.players[0]!.hand).toHaveLength(1);
    expect(field(t, 'Pest')).toHaveLength(0);
  });
  it('Priest of Forgotten Gods: no targets at all still gives mana and a card', () => {
    const s = board();
    const pr = on(s, 'Priest of Forgotten Gods');
    pests(s, 2);
    const t = resolveAll(pick(activate(s, pr)));
    expect(life(t)).toEqual([40, 40, 40, 40]);
    expect(t.players[0]!.hand).toHaveLength(1);
  });
});

describe('shadow (702.28)', () => {
  it('702.28b shadow blocks and is blocked by shadow only', () => {
    const s = board();
    const n = on(s, 'Nether Traitor');
    const b = give(s, 1, bear(), 'battlefield');
    const x = give(s, 1, bear('Shade', 1, 1, { keywords: ['shadow'] }), 'battlefield');
    let t = act(s, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: n, target: 1 });
    t = run(act(t, { type: 'DoneAttacking' }), (g) => g.step === 'blockers' && !g.window);
    const blockers = legalActions(t).flatMap((a) => (a.type === 'Block' ? [a.blocker] : []));
    expect(blockers).toEqual([x]);
    expect(blockers).not.toContain(b);
    const u = board();
    const plain = give(u, 0, bear(), 'battlefield');
    give(u, 1, card('Nether Traitor'), 'battlefield');
    const v = attack(u, [plain], 1);
    expect(v.players[1]!.life).toBe(38);
  });
});

describe('decayed (702.147)', () => {
  it("702.147a can't block, and is sacrificed at end of combat after it attacks", () => {
    const s = board();
    on(s, 'Jadar, Ghoulcaller of Nephalia');
    let t = endOf(s);
    const z = field(t, 'Zombie')[0]!;
    expect(hasKeyword(t.objects[z]!, 'decayed')).toBe(true);
    // Seat 1 attacks: the Zombie isn't offered as a blocker.
    const foe = give(t, 1, bear(), 'battlefield');
    t = run(t, (g) => g.step === 'main1' && !g.stack.length);
    t = act(t, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: foe, target: 0 });
    t = act(t, { type: 'DoneAttacking' });
    expect(legalActions(t).some((a) => a.type === 'Block' && a.blocker === z)).toBe(false);
    t = upkeepOf(t, 0);
    t = attack(t, [z], 2);
    t = run(t, (g) => g.step === 'main2' || g.active !== 0);
    expect(t.players[2]!.life).toBe(38);
    expect(field(t, 'Zombie')).toHaveLength(0);
  });
  it('603.4 Jadar makes no second Zombie while a decayed creature is there', () => {
    const s = board();
    on(s, 'Jadar, Ghoulcaller of Nephalia');
    let t = upkeepOf(endOf(s), 0);
    expect(field(t, 'Zombie')).toHaveLength(1);
    t = endOf(t);
    expect(field(t, 'Zombie')).toHaveLength(1);
  });
});

describe('triggers from the graveyard', () => {
  it('Nether Traitor: pay {B} when another creature is put into your graveyard', () => {
    const s = board();
    const n = give(s, 0, card('Nether Traitor'), 'graveyard');
    const b = give(s, 0, bear(), 'battlefield');
    let t = cast(s, give(s, 0, kill(), 'hand'), obj(b));
    expect(t.players[0]!.battlefield).toContain(n);
    // An opponent's creature goes to another graveyard.
    const s2 = board();
    const n2 = give(s2, 0, card('Nether Traitor'), 'graveyard');
    t = cast(s2, give(s2, 0, kill(), 'hand'), obj(give(s2, 1, bear(), 'battlefield')));
    expect(t.players[0]!.graveyard).toContain(n2);
  });
  it('Nether Traitor doesn\'t return for a creature that dies at the same time', () => {
    const s = board();
    const n = on(s, 'Nether Traitor');
    give(s, 0, bear(), 'battlefield');
    const t = cast(s, give(s, 0, free('Wrath', [{ k: 'wrath' }]), 'hand'));
    expect(t.players[0]!.graveyard).toContain(n);
  });
  it('Bloodghast: landfall in the graveyard, haste at 10 life, no blocking', () => {
    const s = board();
    const b = give(s, 0, card('Bloodghast'), 'graveyard');
    let t = act(s, { type: 'PlayLand', id: give(s, 0, card('Swamp'), 'hand') } as Action);
    t = settle(t);
    expect(goal(t)).toBe('mayDo');
    const no = resolveAll(say(t, 0));
    expect(no.players[0]!.graveyard).toContain(b);
    t = resolveAll(say(t, 1));
    expect(t.players[0]!.battlefield).toContain(b);
    expect(hasKeyword(t.objects[b]!, 'haste')).toBe(false);
    t.players[2]!.life = 10;
    t = cast(t, give(t, 0, free('Gain', [{ k: 'gain', n: 1 }]), 'hand'));
    expect(hasKeyword(t.objects[b]!, 'haste')).toBe(true);
  });
  it('400.7 a card exiled in response does not come back', () => {
    const s = board();
    const b = give(s, 0, card('Bloodghast'), 'graveyard');
    const ex = give(s, 0, free('Remove', [{ k: 'exileCard' }], { target: 'graveyardCard' }), 'hand');
    let t = act(s, { type: 'PlayLand', id: give(s, 0, card('Swamp'), 'hand') } as Action);
    t = cast(t, ex, obj(b));
    expect(t.players[0]!.exile).toContain(b);
    expect(t.players[0]!.battlefield).not.toContain(b);
  });
});

describe('Pests, Snakes and Saprolings', () => {
  it('Beledros: a Pest at each upkeep that gains 1 life as it dies; 10 life untaps all lands once a turn', () => {
    const s = board();
    const b = on(s, 'Beledros Witherbloom');
    let t = upkeepOf(s, 1);
    const p = field(t, 'Pest')[0]!;
    t = cast(t, give(t, t.decider, kill(), 'hand'), obj(p));
    expect(t.players[0]!.life).toBe(41);
    const u = board();
    const b2 = on(u, 'Beledros Witherbloom');
    for (const id of u.players[0]!.battlefield) if (u.objects[id]!.def.type === 'land') u.objects[id]!.tapped = true;
    const v = resolveAll(activate(u, b2));
    expect(v.players[0]!.life).toBe(30);
    expect(v.players[0]!.battlefield.some((id) => v.objects[id]!.def.type === 'land' && v.objects[id]!.tapped)).toBe(false);
    expect(can(v, 'Activate', b2)).toBe(false);
    expect(b).toBeDefined();
  });
  it('603.4 Ophiomancer and Pest Rescuer only without a Snake or a Pest token', () => {
    const s = board();
    on(s, 'Ophiomancer');
    on(s, 'Pest Rescuer');
    let t = upkeepOf(s, 1);
    expect([field(t, 'Snake').length, field(t, 'Pest').length]).toEqual([1, 1]);
    t = upkeepOf(t, 2);
    expect([field(t, 'Snake').length, field(t, 'Pest').length]).toEqual([1, 1]);
    expect(hasKeyword(t.objects[field(t, 'Snake')[0]!]!, 'deathtouch')).toBe(true);
    // Pest Rescuer: one more life each time.
    t = cast(t, give(t, t.decider, kill(), 'hand'), obj(field(t, 'Pest')[0]!));
    expect(t.players[0]!.life).toBe(42);
  });
  it('Blight Mound: attacking Pests get +1/+0 and menace; nontoken creatures leave a Pest', () => {
    const s = board();
    on(s, 'Blight Mound');
    const [p] = pests(s, 1);
    const b = give(s, 0, bear(), 'battlefield');
    let t = cast(s, give(s, 0, kill(), 'hand'), obj(b));
    expect(field(t, 'Pest')).toHaveLength(2);
    expect(stats(t, p!)).toEqual([1, 1]);
    t = act(t, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: p!, target: 1 });
    expect(stats(t, p!)).toEqual([2, 1]);
    expect(hasKeyword(t.objects[p!]!, 'menace')).toBe(true);
  });
  it('Feral Appetite: a Pest only for a creature card', () => {
    const s = board();
    const f = on(s, 'Feral Appetite');
    const c = give(s, 1, bear(), 'graveyard');
    const i = give(s, 1, kill(), 'graveyard');
    let t = resolveAll(activate(s, f, (a) => a.target?.t === 'object' && a.target.id === i));
    expect(field(t, 'Pest')).toHaveLength(0);
    t = resolveAll(activate(t, f, (a) => a.target?.t === 'object' && a.target.id === c));
    expect(field(t, 'Pest')).toHaveLength(1);
    expect(t.players[1]!.exile.sort()).toEqual([c, i].sort());
  });
  it('Pawn of Ulamog: you may, for itself and other nontoken creatures', () => {
    const s = board();
    const p = on(s, 'Pawn of Ulamog');
    let t = settle(start(s, give(s, 0, kill(), 'hand'), (a) => a.target?.t === 'object' && a.target.id === p));
    expect(goal(t)).toBe('mayDo');
    t = resolveAll(say(t, 1));
    expect(field(t, 'Eldrazi Spawn')).toHaveLength(1);
  });
  it('Eccentric Pestfinder: prepared at an end step after gaining life; Turn Stones makes a Pest per opponent', () => {
    const s = board();
    const e = on(s, 'Eccentric Pestfinder // Turn Stones');
    let t = cast(s, give(s, 0, free('Gain', [{ k: 'gain', n: 1 }]), 'hand'));
    t = upkeepOf(endOf(t), 0);
    const copy = t.objects[e]!.prepared!;
    expect(copy).toBeDefined();
    t = cast(t, copy);
    expect(field(t, 'Pest')).toHaveLength(3);
  });
});

describe('counts of this turn', () => {
  it('Gorma: a +1/+1 counter for each creature that died under your control this turn', () => {
    const s = board();
    const g = on(s, 'Gorma, the Gullet');
    const altar = give(s, 0, outlet(), 'battlefield');
    const p = pests(s, 2);
    let t = sacAt(sacAt(s, altar, p[0]!), altar, p[1]!);
    expect(t.objects[g]!.counters).toBe(2);
    const b = give(t, 0, bear(), 'hand');
    t = cast(t, b);
    expect(t.objects[b]!.counters).toBe(2);
    // Next turn it starts again.
    t = run(upkeepOf(t, 1), (g) => g.active === 0 && legalActions(g).some((a) => a.type === 'PassMain'));
    const c = give(t, 0, bear('Late'), 'hand');
    t = cast(t, c);
    expect(t.objects[c]!.counters).toBe(0);
  });
  it('Gyome: a Food for each nontoken creature that entered this turn, himself included', () => {
    const s = board();
    let t = cast(s, inHand(s, 'Gyome, Master Chef'));
    t = cast(t, give(t, 0, bear(), 'hand'));
    t = cast(t, give(t, 0, free('Tok', [{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Tok', colors: ['G'] }]), 'hand'));
    t = endOf(t);
    expect(field(t, 'Food')).toHaveLength(2);
    const g = field(t, 'Gyome, Master Chef')[0]!;
    t = upkeepOf(t, 0);
    t = resolveAll(activate(t, g, (a) => a.target?.t === 'object' && a.target.id === g));
    expect(hasKeyword(t.objects[g]!, 'indestructible')).toBe(true);
    expect(t.objects[g]!.tapped).toBe(true);
  });
  it('Defiling Daemogoth: X is the life gained this turn', () => {
    const s = board();
    on(s, 'Defiling Daemogoth');
    let t = cast(s, give(s, 0, free('Gain', [{ k: 'gain', n: 3 }]), 'hand'));
    t = endOf(t);
    expect(life(t)).toEqual([43, 37, 37, 37]);
  });
  it('Mortality Spear costs {2} less after gaining life', () => {
    const s = blankGame();
    lands(s, 'BG');
    give(s, 1, outlet(), 'battlefield');
    const c = inHand(s, 'Mortality Spear');
    expect(can(s, 'Cast', c)).toBe(false);
    const t = cast(s, give(s, 0, free('Gain', [{ k: 'gain', n: 1 }]), 'hand'));
    expect(can(t, 'Cast', c)).toBe(true);
    expect(field(cast(t, c), 'Altar', 1)).toHaveLength(0);
  });
  it('Witch of the Moors: each opponent sacrifices, and up to one creature card returns', () => {
    const s = board();
    on(s, 'Witch of the Moors');
    const dead = give(s, 0, bear('Dead'), 'graveyard');
    for (const q of [1, 2]) give(s, q, bear(), 'battlefield');
    let t = cast(s, give(s, 0, free('Gain', [{ k: 'gain', n: 1 }]), 'hand'));
    t = run(t, (g) => g.targetAsks.length > 0);
    const yes = endOf(target(t, dead));
    expect(yes.players[0]!.hand).toContain(dead);
    expect([1, 2].map((q) => field(yes, 'Bear', q).length)).toEqual([0, 0]);
    const no = endOf(act(t, find(t, (a) => a.type === 'DeclineTarget')));
    expect(no.players[0]!.graveyard).toContain(dead);
    expect([1, 2].map((q) => field(no, 'Bear', q).length)).toEqual([0, 0]);
  });
  it('Yahenni: a counter for an opponent\'s creature, indestructible for another one of yours', () => {
    const s = board();
    const y = on(s, 'Yahenni, Undying Partisan');
    const theirs = give(s, 1, bear(), 'battlefield');
    const [p] = pests(s, 1);
    let t = cast(s, give(s, 0, kill(), 'hand'), obj(theirs));
    expect(t.objects[y]!.counters).toBe(1);
    t = resolveAll(activate(t, y, (a) => a.sac === p));
    expect(hasKeyword(t.objects[y]!, 'indestructible')).toBe(true);
    expect(t.objects[y]!.counters).toBe(1);
  });
});

describe('attacks', () => {
  it('Ohran Frostfang: attacking creatures have deathtouch, and combat damage to a player draws', () => {
    const s = board();
    on(s, 'Ohran Frostfang');
    const b = give(s, 0, bear(), 'battlefield');
    const big = give(s, 1, bear('Big', 9, 9), 'battlefield');
    const t = attack(s, [b], 1, [[big, b]]);
    expect(field(t, 'Big', 1)).toHaveLength(0);
    const u = resolveAll(attack(s, [b], 2));
    expect(u.players[0]!.hand).toHaveLength(1);
  });
  it('Stensian Sanguinist: prepared when the target deals combat damage to a player; Exsanguinate drains', () => {
    const s = board();
    const v = on(s, 'Stensian Sanguinist // Exsanguinate');
    const b = give(s, 0, bear(), 'battlefield');
    let t = act(s, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: b, target: 1 });
    t = act(t, { type: 'DoneAttacking' });
    t = resolveAll(target(t, b));
    expect(hasKeyword(t.objects[b]!, 'deathtouch')).toBe(true);
    t = run(t, (g) => g.step === 'main2' && !g.stack.length);
    const copy = t.objects[v]!.prepared!;
    expect(copy).toBeDefined();
    t = resolveAll(act(t, [...xActions(t, 0), ...legalActions(t)].find((a) => a.type === 'Cast' && a.id === copy && a.x === 3)!));
    expect(life(t)).toEqual([49, 35, 37, 37]);
  });
  it('Stensian Sanguinist: not prepared when the damage is dealt to a blocker', () => {
    const s = board();
    const v = on(s, 'Stensian Sanguinist // Exsanguinate');
    const b = give(s, 0, bear(), 'battlefield');
    const w = give(s, 1, bear('Wall', 0, 5), 'battlefield');
    let t = act(s, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: b, target: 1 });
    t = resolveAll(target(act(t, { type: 'DoneAttacking' }), b));
    t = run(t, (g) => legalActions(g).some((a) => a.type === 'Block'));
    t = act(t, { type: 'Block', blocker: w, attacker: b });
    t = run(t, (g) => g.step === 'main2');
    expect(field(t, 'Wall', 1)).toHaveLength(0);
    expect(t.objects[v]!.prepared).toBeUndefined();
  });
});

describe('spells', () => {
  it('Culling Ritual: {B} or {G} for each permanent destroyed, split as you like', () => {
    const s = board();
    pests(s, 2);
    give(s, 1, outlet(), 'battlefield');
    const safe = give(s, 1, bear('Big', 5, 5, { cost: { generic: 5 } }), 'battlefield');
    let t = settle(start(s, inHand(s, 'Culling Ritual')));
    expect(goal(t)).toBe('cullSplit');
    expect(t.upToAsks[0]!.names).toHaveLength(4);
    t = resolveAll(say(t, 1));
    expect([t.players[0]!.pool?.mana.B, t.players[0]!.pool?.mana.G]).toEqual([1, 2]);
    expect(t.players[1]!.battlefield).toEqual([safe]);
  });
  it('700.2d Casualties of War: one or more modes, each with its target', () => {
    const s = board();
    const a = give(s, 1, outlet(), 'battlefield');
    const c = give(s, 1, bear(), 'battlefield');
    const l = give(s, 2, card('Swamp'), 'battlefield');
    const e = give(s, 0, card('Casualties of War'), 'hand');
    lands(s, 'BG');
    const options = modeOptions(s.objects[e]!.def.spell);
    expect(options).toHaveLength(31);
    const m = options.findIndex((o) => (o.extraTargets?.length ?? 0) === 2 && o.target === 'artifact' && o.extraTargets?.[0]?.target === 'creature' && o.extraTargets[1]?.targetFilter?.type === 'land');
    let t = start(s, e, (x) => x.mode === m);
    while (t.pickAsks.length) t = act(t, legalActions(t).find((x) => x.type === 'PickTarget' && (x.id === l || x.id === c || x.id === a)) as Action);
    t = resolveAll(t);
    expect([a, c, l].filter((id) => t.players.some((q) => q.battlefield.includes(id)))).toEqual([]);
  });
  it('Final Act: the planeswalker mode destroys planeswalkers and nothing else', () => {
    const s = board();
    const walker = give(s, 1, card('Garruk, Primal Hunter'), 'battlefield');
    const b = give(s, 1, bear(), 'battlefield');
    const t = resolveAll(start(s, inHand(s, 'Final Act'), (a) => a.mode === 1));
    expect(t.players[1]!.graveyard).toContain(walker);
    expect(t.players[1]!.battlefield).toEqual([b]);
  });
  it('Final Act: all five modes at once', () => {
    const s = board();
    give(s, 1, bear(), 'battlefield');
    give(s, 1, bear('Dead'), 'graveyard');
    s.players[1]!.poison = 4;
    s.players[0]!.poison = 2;
    const f = inHand(s, 'Final Act');
    const all = modeOptions(s.objects[f]!.def.spell).length - 1;
    const best = legalActions(s).filter((a) => a.type === 'Cast' && a.id === f);
    expect(best).toHaveLength(all + 1);
    const n = modeOptions(s.objects[f]!.def.spell).findIndex((o) => o.effects.length === 5);
    const t = resolveAll(start(s, f, (a) => a.mode === n));
    expect(field(t, 'Bear', 1)).toHaveLength(0);
    expect(t.players[1]!.graveyard).toHaveLength(0);
    expect([t.players[0]!.poison, t.players[1]!.poison ?? 0]).toEqual([2, 0]);
  });
  it('Witherbloom Command: the target player mills, you return the land', () => {
    const s = board();
    const land = give(s, 0, card('Swamp'), 'graveyard');
    give(s, 1, outlet(), 'battlefield');
    const c = inHand(s, 'Witherbloom Command');
    const m = modeOptions(s.objects[c]!.def.spell).findIndex((o) => o.effects.some((e) => e.k === 'mill') && JSON.stringify(o).includes('"destroy"'));
    let t = start(s, c, (a) => a.mode === m && a.target?.t === 'player' && a.target.id === 1);
    t = resolveAll(t);
    expect(t.players[1]!.graveyard).toHaveLength(4);
    expect(t.players[0]!.hand).toContain(land);
    expect(field(t, 'Altar', 1)).toHaveLength(0);
  });
  it('Witherbloom Charm: you may sacrifice a permanent for two cards', () => {
    const s = board();
    const [p] = pests(s, 1);
    const c = inHand(s, 'Witherbloom Charm');
    let t = settle(start(s, c, (a) => a.mode === 0));
    const no = resolveAll(say(t, 0));
    expect(no.players[0]!.hand).toHaveLength(0);
    t = settle(say(t, 1));
    t = resolveAll(choose(t, p));
    expect(t.players[0]!.hand).toHaveLength(2);
    expect(field(t, 'Pest')).toHaveLength(0);
  });
  it('Springbloom Druid: a land for two basics, tapped', () => {
    const s = board();
    for (const n of ['Swamp', 'Forest']) give(s, 0, card(n), 'library');
    const n = s.players[0]!.battlefield.length;
    let t = settle(start(s, inHand(s, 'Springbloom Druid')));
    expect(goal(t)).toBe('mayDo');
    t = resolveAll(say(t, 1));
    expect(t.players[0]!.battlefield).toHaveLength(n + 2);
  });
  it('Wight of the Reliquary: any land card, and +1/+1 per creature card in the graveyard', () => {
    const s = board();
    const w = on(s, 'Wight of the Reliquary');
    const b = give(s, 0, bear(), 'battlefield');
    const tower = give(s, 0, card('Command Tower'), 'library');
    let t = settle(activate(s, w, (a) => a.sac === b));
    expect(stats(t, w)).toEqual([3, 3]);
    t = resolveAll(act(t, find(t, (a) => a.type === 'SearchChoice' && a.name === 'Command Tower')));
    expect(t.objects[tower]!.tapped).toBe(true);
    expect(t.players[0]!.battlefield).toContain(tower);
  });
  it('Gilded Goose: a Food becomes one mana of any colour, without the stack (605.3b)', () => {
    const s = blankGame();
    s.players[0]!.identity = ['B', 'G'];
    const t = cast(s, give(s, 0, { ...card('Gilded Goose'), cost: { generic: 0 } }, 'hand'));
    const g = field(t, 'Gilded Goose')[0]!;
    t.objects[g]!.summoningSick = false;
    const u = resolveAll(activate(t, g));
    expect(field(u, 'Food')).toHaveLength(0);
    expect(Object.values(u.players[0]!.pool ?? {}).reduce((n: number, v) => n + (typeof v === 'number' ? v : 0), 0)).toBe(1);
  });
  it('Haywire Mite: a noncreature artifact or enchantment only', () => {
    const s = board();
    const h = on(s, 'Haywire Mite');
    const a = give(s, 1, outlet(), 'battlefield');
    give(s, 1, { ...bear('Robot'), typeLine: 'Artifact Creature', artifact: true } as CardDef, 'battlefield');
    const targets = legalActions(s).flatMap((x) => (x.type === 'Activate' && x.id === h && x.target?.t === 'object' ? [x.target.id] : []));
    expect(targets).toEqual([a]);
    const t = resolveAll(activate(s, h));
    expect(t.players[1]!.exile).toEqual([a]);
    expect(t.players[0]!.life).toBe(42);
  });
});
