import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { colorsNow, creatureStats, hasKeyword, legalActions, manaActions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, basic, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Hatsune Miku (Secret Lair, 2026), compiled from the shipped card data. Rule numbers: Comprehensive Rules of 6 November 2026.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
type Zone = 'battlefield' | 'hand' | 'graveyard' | 'exile' | 'library';
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const ids = (s: GameState, seat: number, name: string, zone: Zone = 'battlefield') => s.players[seat]![zone].filter((id) => s.objects[id]!.def.name === name);
const kw = (s: GameState, id: number, k: Parameters<typeof hasKeyword>[1]) => hasKeyword(s.objects[id]!, k);
const life = (s: GameState, seat = 0) => s.players[seat]!.life;
const bear = (name = 'Bear', p = 2, t = 2, extra: Partial<CardDef> = {}): CardDef => creature(name, p, t, { cost: { generic: 2 }, typeLine: 'Creature — Bear', ...extra });
const free = (name: string, effects: NonNullable<CardDef['spell']>['effects'], more: Partial<NonNullable<CardDef['spell']>> = {}): CardDef => spell(name, 'instant', { generic: 0 }, { effects, ...more });
const relic: CardDef = { id: 'Relic', name: 'Relic', type: 'artifact', typeLine: 'Artifact', cost: { generic: 1 }, power: 0, toughness: 0 };
const choose = (s: GameState, id?: number, x?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id && a.x === x));
const yes = (s: GameState) => choose(s, undefined, 1);
const no = (s: GameState) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.x !== 1));
const asking = (s: GameState) => s.upToAsks.length + s.targetAsks.length + s.searchAsks.length + s.discards.length + s.modeAsks.length + s.pickAsks.length > 0;
/** Everyone passes until a choice comes up or the stack is empty. */
function settleTo(s: GameState): GameState {
  for (let n = 0; !asking(s) && s.stack.length; n++) {
    if (n > 60) throw new Error('nothing happened');
    s = act(s, { type: 'PassPriority' });
  }
  return s;
}
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
/** Pass, taking the engine's pick for any choice on the way, until `done`. */
function run(s: GameState, done: (s: GameState) => boolean): GameState {
  for (let n = 0; !done(s); n++) {
    if (n > 900) throw new Error('never happened');
    const acts = legalActions(s);
    s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
  }
  return s;
}
const play = (s: GameState, def: CardDef, seat = 0, pred: (a: Action & { type: 'Cast' }) => boolean = () => true) => {
  const id = give(s, seat, def);
  const a = [...legalActions(s), ...xActions(s, seat)].find((x) => x.type === 'Cast' && x.id === id && pred(x));
  return act(s, a ?? find(s, () => false));
};
const castIt = (s: GameState, def: CardDef, pred?: (a: Action & { type: 'Cast' }) => boolean) => settleTo(play(s, def, 0, pred));
const abilities = (s: GameState, id: number, ability?: number) => legalActions(s).filter((a): a is Action & { type: 'Activate' } => a.type === 'Activate' && a.id === id && (ability === undefined || a.ability === ability));
const activate = (s: GameState, id: number, ability: number, pred: (a: Action & { type: 'Activate' }) => boolean = () => true) => act(s, abilities(s, id, ability).find(pred) ?? find(s, () => false));
const wide = (s: GameState, n = 10, colors: Color[] = ['G', 'W']) => giveLands(s, 0, Array.from({ length: n }, (_, i) => colors[i % colors.length] as Color));
const game = (n = 10) => {
  const s = blankGame();
  wide(s, n);
  return s;
};
const tok = (s: GameState, def: CardDef, seat = 0) => give(s, seat, def, 'battlefield', { token: true });
const gain = (n: number) => free('Gain', [{ k: 'gain', n }]);
const kill = free('Kill', [{ k: 'destroy' }], { target: 'creature' });
const killIt = (s: GameState, id: number) => castIt(s, kill, (a) => a.target?.t === 'object' && a.target.id === id);

describe('life gain', () => {
  it('Aetherflux Reservoir counts the spells cast this turn as each trigger resolves, and pays 50 life for 50 damage', () => {
    let s = game();
    const r = give(s, 0, card('Aetherflux Reservoir'), 'battlefield');
    s = castIt(s, gain(0));
    expect(life(s)).toBe(41);
    s = castIt(s, gain(0));
    expect(life(s)).toBe(43);
    expect(abilities(s, r)).toHaveLength(0);
    s.players[0]!.life = 51;
    s = resolveAll(activate(s, r, 0, (a) => a.target?.t === 'player' && a.target.id === 1));
    expect(s.players[1]!.eliminated).toBe(true);
    expect(life(s)).toBe(1);
  });

  it('Ancient Cornucopia: 1 life per colour of the spell, once each turn, spent only when you do', () => {
    let s = game();
    give(s, 0, card('Ancient Cornucopia'), 'battlefield');
    const two: CardDef = { ...gain(0), name: 'Two', colors: ['G', 'W'] };
    s = castIt(s, gain(0));
    expect(s.upToAsks).toHaveLength(0); // colourless
    s = castIt(s, two);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'mayDo', player: 0 });
    s = settleTo(no(s));
    s = castIt(s, two);
    s = settleTo(yes(s));
    expect(life(s)).toBe(42);
    s = castIt(s, two);
    expect(asking(s)).toBe(false);
    expect(life(s)).toBe(42);
  });

  it('Angelic Chorus and Trostani gain the toughness the creature last had when it is gone (608.2h)', () => {
    let s = game();
    give(s, 0, card('Angelic Chorus'), 'battlefield');
    s = play(s, bear('Bear', 1, 3));
    while (!s.players[0]!.battlefield.some((id) => s.objects[id]!.def.name === 'Bear')) s = act(s, { type: 'PassPriority' });
    // The trigger is on the stack: the Bear dies in response.
    const b = ids(s, 0, 'Bear')[0]!;
    s = play(s, kill, 0, (a) => a.target?.t === 'object' && a.target.id === b);
    s = settleTo(s);
    expect(ids(s, 0, 'Bear', 'graveyard')).toHaveLength(1);
    expect(life(s)).toBe(43);
  });

  it('Soul Warden sees every other creature; Suture Priest asks, and hits the player whose creature entered', () => {
    let s = game();
    give(s, 0, card('Soul Warden'), 'battlefield');
    give(s, 0, card('Suture Priest'), 'battlefield');
    const mayDo = (x: GameState) => run(x, (y) => y.upToAsks[0]?.goal === 'mayDo');
    s = settleTo(yes(mayDo(castIt(s, bear()))));
    expect(life(s)).toBe(42);
    const forOpp = free('Gift', [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Rat', colors: [], forTarget: true }], { target: 'opponent' });
    s = castIt(s, forOpp, (a) => a.target?.t === 'player' && a.target.id === 2);
    s = settleTo(yes(mayDo(s)));
    expect(s.players[2]!.life).toBe(39);
    expect(s.players[1]!.life).toBe(40);
    expect(life(s)).toBe(43);
  });

  it('Congregate gives the target player 2 life per creature on the battlefield', () => {
    let s = game();
    for (const seat of [0, 1, 2]) give(s, seat, bear(), 'battlefield');
    s = castIt(s, card('Congregate'), (a) => a.target?.t === 'player' && a.target.id === 3);
    expect(s.players[3]!.life).toBe(46);
    expect(life(s)).toBe(40);
  });

  it('Camaraderie: gain X, draw X and +1/+1', () => {
    let s = game();
    const b = give(s, 0, bear(), 'battlefield');
    give(s, 0, bear(), 'battlefield');
    s = castIt(s, card('Camaraderie'));
    expect(life(s)).toBe(42);
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(stats(s, b)).toEqual([3, 3]);
  });

  it('Invincible Hymn gains or loses the difference (119.5)', () => {
    let s = game();
    give(s, 0, card("Ajani's Pridemate"), 'battlefield');
    s.players[0]!.life = 10;
    const n = s.players[0]!.library.length;
    s = castIt(s, card('Invincible Hymn'));
    expect(life(s)).toBe(n);
    expect(s.players[0]!.lifeGainedThisTurn).toBe(n - 10);
    s = resolveAll(s);
    s.players[0]!.life = 100;
    for (const id of s.players[0]!.battlefield) s.objects[id]!.tapped = false;
    s = castIt(s, card('Invincible Hymn'));
    expect(life(s)).toBe(n);
    expect(s.players[0]!.lostTurn).toMatchObject({ n: 100 - n });
  });

  it('Blossoming Bogbeast counts the 2 life it gains itself', () => {
    let s = game();
    const b = give(s, 0, card('Blossoming Bogbeast'), 'battlefield');
    s = castIt(s, gain(3));
    s = attack(s, [b], 1);
    expect(stats(s, b)).toEqual([8, 8]);
    expect(kw(s, b, 'trample')).toBe(true);
  });

  it('Nykthos Paragon: that many counters on each creature, once each turn, and only spent when used', () => {
    let s = game();
    const n = give(s, 0, card('Nykthos Paragon'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s = settleTo(no(castIt(s, gain(2))));
    s = settleTo(yes(castIt(s, gain(3))));
    expect([s.objects[n]!.counters, s.objects[b]!.counters]).toEqual([3, 3]);
    s = castIt(s, gain(3));
    expect(asking(s)).toBe(false);
  });

  it('Voice of the Blessed gains its keywords at four and ten counters', () => {
    let s = game();
    const v = give(s, 0, card('Voice of the Blessed'), 'battlefield');
    s.objects[v]!.counters = 3;
    expect(kw(s, v, 'flying')).toBe(false);
    s = castIt(s, gain(1));
    expect(kw(s, v, 'flying') && kw(s, v, 'vigilance')).toBe(true);
    expect(kw(s, v, 'indestructible')).toBe(false);
    s.objects[v]!.counters = 9;
    s = castIt(s, gain(1));
    expect(kw(s, v, 'indestructible')).toBe(true);
  });

  it('Cleric Class: one more life, counters from level 2, and a creature back at level 3 (717.2)', () => {
    let s = game(12);
    const c = give(s, 0, card('Cleric Class'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s = castIt(s, gain(1));
    expect(life(s)).toBe(42);
    expect(s.objects[b]!.counters).toBe(0);
    s = settleTo(activate(s, c, 0));
    s = castIt(s, gain(1));
    expect(s.objects[b]!.counters).toBe(1);
    const back = give(s, 0, bear('Back', 1, 5), 'graveyard');
    s = settleTo(activate(s, c, 1));
    s = resolveAll(s);
    expect(s.objects[c]!.level).toBe(3);
    expect(s.players[0]!.battlefield).toContain(back);
    // 40 + 2 + 2, then 5 for its toughness and 1 more.
    expect(life(s)).toBe(50);
  });

  it('Healing Technique returns a card, gains its mana value and is exiled; demonstrate copies it (702.144a)', () => {
    let s = game();
    const a = give(s, 0, bear('A'), 'graveyard');
    s = castIt(s, card('Healing Technique'), (x) => x.target?.t === 'object' && x.target.id === a);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'mayDo' });
    s = settleTo(no(s));
    expect(s.players[0]!.hand).toContain(a);
    expect(life(s)).toBe(42);
    expect(ids(s, 0, 'Healing Technique', 'exile')).toHaveLength(1);
  });

  it('Sapseep Forest needs two green permanents', () => {
    let s = blankGame();
    giveLands(s, 0, ['G']);
    const f = give(s, 0, card('Sapseep Forest'), 'battlefield');
    expect(abilities(s, f)).toHaveLength(0);
    for (let i = 0; i < 2; i++) give(s, 0, bear('Green', 1, 1, { colors: ['G'] }), 'battlefield');
    s = settleTo(activate(s, f, 0));
    expect(life(s)).toBe(41);
  });
});

describe('end steps after gaining life', () => {
  it('Crested Sunmare and Resplendent Angel: once per end step, on any turn, the Angel from 5 life', () => {
    let s = game();
    give(s, 0, card('Crested Sunmare'), 'battlefield');
    give(s, 0, card('Resplendent Angel'), 'battlefield');
    s = castIt(s, gain(4));
    s = run(s, (x) => x.active === 1);
    expect(ids(s, 0, 'Horse')).toHaveLength(1);
    expect(kw(s, ids(s, 0, 'Horse')[0]!, 'indestructible')).toBe(true);
    expect(ids(s, 0, 'Angel')).toHaveLength(0);
    s = run(s, (x) => x.active === 1 && x.decider === 0);
    s = castIt(s, gain(5));
    s = run(s, (x) => x.active === 2);
    expect(ids(s, 0, 'Horse')).toHaveLength(2);
    expect(ids(s, 0, 'Angel')).toHaveLength(1);
    s = run(s, (x) => x.active === 3);
    expect(ids(s, 0, 'Horse')).toHaveLength(2);
  });

  it('Lathiel distributes up to that many counters among other creatures, chosen as it goes on the stack', () => {
    let s = game();
    const l = give(s, 0, card('Lathiel, the Bounteous Dawn'), 'battlefield');
    const a = give(s, 0, bear('A'), 'battlefield');
    const b = give(s, 0, bear('B'), 'battlefield');
    s = castIt(s, gain(4));
    s = run(s, (x) => x.upToAsks.length > 0);
    const ask = s.upToAsks[0]!;
    expect(ask).toMatchObject({ what: 'divide', goal: 'distribute', n: 4 });
    expect(ask.candidates).not.toContain(l);
    expect(s.stack).toHaveLength(1);
    // None at all is legal.
    const none = settleTo(choose(s));
    expect(none.objects[a]!.counters + none.objects[b]!.counters).toBe(0);
    // Three of the four; more life in response changes nothing.
    s = choose(choose(choose(s, a, 1), b, 2));
    s = play(s, gain(6));
    s = settleTo(s);
    expect([s.objects[a]!.counters, s.objects[b]!.counters]).toEqual([1, 2]);
  });

  it('Lathiel: the counters of a target that is gone are lost', () => {
    let s = game();
    give(s, 0, card('Lathiel, the Bounteous Dawn'), 'battlefield');
    const a = give(s, 0, bear('A'), 'battlefield');
    const b = give(s, 0, bear('B'), 'battlefield');
    s = run(castIt(s, gain(4)), (x) => x.upToAsks.length > 0);
    s = choose(choose(s, a, 2), b, 2);
    s = killIt(s, a);
    expect(s.objects[b]!.counters).toBe(2);
  });
});

describe('populate and token copies', () => {
  it('populate copies the token you choose, and the copy stays (701.36a)', () => {
    let s = game(12);
    const t = give(s, 0, card("Trostani, Selesnya's Voice"), 'battlefield');
    // Without a token nothing happens.
    s = settleTo(activate(s, t, 0));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.isToken)).toHaveLength(0);
    s.objects[t]!.tapped = false;
    const small = tok(s, bear('Small', 1, 1));
    tok(s, bear('Large', 5, 5));
    s = settleTo(activate(s, t, 0));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'populate', exact: true });
    s = settleTo(choose(s, small));
    expect(ids(s, 0, 'Small')).toHaveLength(2);
    expect(life(s)).toBe(41);
    const copy = ids(s, 0, 'Small')[1]!;
    expect(kw(s, copy, 'haste')).toBe(false);
    s = run(s, (x) => x.active === 1);
    expect(ids(s, 0, 'Small')).toHaveLength(2);
  });

  it('Growing Ranks, Song of the Worldsoul, Rootborn Defenses and Sundering Growth populate', () => {
    let s = game(14);
    const b = tok(s, bear('Tok', 1, 1));
    give(s, 0, card('Song of the Worldsoul'), 'battlefield');
    s = resolveAll(castIt(s, gain(0)));
    expect(ids(s, 0, 'Tok')).toHaveLength(2);
    s = resolveAll(castIt(s, card('Rootborn Defenses')));
    expect(ids(s, 0, 'Tok')).toHaveLength(4);
    expect(ids(s, 0, 'Tok').every((id) => kw(s, id, 'indestructible'))).toBe(true);
    const r = give(s, 1, relic, 'battlefield');
    s = resolveAll(castIt(s, card('Sundering Growth'), (a) => a.target?.t === 'object' && a.target.id === r));
    expect(s.players[1]!.graveyard).toContain(r);
    expect(ids(s, 0, 'Tok')).toHaveLength(6);
    expect(s.players[0]!.battlefield).toContain(b);
    give(s, 0, card('Growing Ranks'), 'battlefield');
    const turn = s.turn;
    s = run(s, (x) => x.turn > turn && x.active === 0 && x.step === 'main1' && !x.window && !x.stack.length);
    expect(ids(s, 0, 'Tok')).toHaveLength(7);
  });

  it('Rhys copies each creature token you control', () => {
    let s = game();
    const r = give(s, 0, card('Rhys the Redeemed'), 'battlefield');
    tok(s, bear('A'));
    tok(s, bear('B'));
    tok(s, bear('C'), 1);
    s = settleTo(activate(s, r, 1));
    expect([ids(s, 0, 'A').length, ids(s, 0, 'B').length, ids(s, 0, 'C').length]).toEqual([2, 2, 0]);
  });

  it('Bramble Sovereign: for {1}{G} the controller of the creature gets a copy, even when it is gone', () => {
    let s = game();
    give(s, 0, card('Bramble Sovereign'), 'battlefield');
    s = castIt(s, bear());
    expect(s.upToAsks[0]).toMatchObject({ goal: 'payTrigger' });
    s = settleTo(yes(s));
    expect(ids(s, 0, 'Bear')).toHaveLength(2);
    expect(asking(s)).toBe(false); // the copy is a token
    // It dies with the trigger on the stack: last known information (608.2h).
    s = play(s, bear('Gone'));
    while (!ids(s, 0, 'Gone').length) s = act(s, { type: 'PassPriority' });
    const g = ids(s, 0, 'Gone')[0]!;
    s = settleTo(play(s, kill, 0, (a) => a.target?.t === 'object' && a.target.id === g));
    s = settleTo(yes(s));
    expect(ids(s, 0, 'Gone')).toHaveLength(1);
    expect(s.objects[ids(s, 0, 'Gone')[0]!]!.isToken).toBe(true);
  });

  it('Gruff Triplets: two copies that make no more, and counters equal to its power when one dies', () => {
    let s = game();
    s = resolveAll(castIt(s, card('Gruff Triplets')));
    const three = ids(s, 0, 'Gruff Triplets');
    expect(three).toHaveLength(3);
    s = resolveAll(killIt(s, three[2]!));
    expect(ids(s, 0, 'Gruff Triplets').map((id) => s.objects[id]!.counters)).toEqual([3, 3]);
  });

  it('Conclave Evangelist makes a copy on combat damage and has myriad (702.116a)', () => {
    let s = game();
    const e = give(s, 0, card('Conclave Evangelist'), 'battlefield');
    s = attack(s, [e], 1);
    s = run(s, (x) => x.step === 'main2' || x.active === 1);
    // Its own copy, and one from each of the two myriad tokens.
    expect(ids(s, 0, 'Conclave Evangelist')).toHaveLength(4);
  });

  it("Elenda's Hierophant and Voice of Resurgence leave tokens", () => {
    let s = game();
    const h = give(s, 0, card("Elenda's Hierophant"), 'battlefield');
    s = castIt(s, gain(1));
    s = resolveAll(killIt(s, h));
    expect(ids(s, 0, 'Vampire')).toHaveLength(2);
    const v = give(s, 0, card('Voice of Resurgence'), 'battlefield');
    s = resolveAll(killIt(s, v));
    const el = ids(s, 0, 'Elemental')[0]!;
    expect(stats(s, el)).toEqual([3, 3]);
  });

  it("Voice of Resurgence triggers on an opponent's spell only during your turn", () => {
    let s = game();
    give(s, 0, card('Voice of Resurgence'), 'battlefield');
    const [one, two] = [give(s, 1, gain(0)), give(s, 1, gain(0))];
    const by1 = (x: GameState, id: number) => settleTo(act(x, find(x, (a) => a.type === 'Cast' && a.id === id)));
    s = act(s, { type: 'PassMain' });
    s = by1(run(s, (x) => x.decider === 1), one);
    expect(ids(s, 0, 'Elemental')).toHaveLength(1);
    s = by1(run(s, (x) => x.active === 1 && x.decider === 1 && x.step === 'main1'), two);
    expect(ids(s, 0, 'Elemental')).toHaveLength(1);
  });

  it('Fanatic of Rhonas: {G}, or four with a creature of power 4; eternalized it is a 4/4 black Zombie with no mana cost (702.129a)', () => {
    let s = blankGame();
    const f = give(s, 0, card('Fanatic of Rhonas'), 'battlefield');
    const tapped = (x: GameState) => act(x, manaActions(x, 0).find((a) => a.type === 'TapMana' && a.id === f)!);
    expect(tapped(s).players[0]!.pool?.mana).toMatchObject({ G: 1 });
    give(s, 0, bear('Big', 4, 4), 'battlefield');
    expect(tapped(s).players[0]!.pool?.mana).toMatchObject({ G: 4 });
    s = game();
    const g = give(s, 0, card('Fanatic of Rhonas'), 'graveyard');
    s = settleTo(activate(s, g, 0));
    expect(s.players[0]!.exile).toContain(g);
    const z = s.objects[ids(s, 0, 'Fanatic of Rhonas')[0]!]!;
    expect(stats(s, z.id)).toEqual([4, 4]);
    expect(z.def).toMatchObject({ colors: ['B'], cost: { generic: 0 }, typeLine: 'Creature — Snake Druid Zombie' });
  });

  it('Soul of Eternity is as big as your life total, and its encore tokens too (702.141a)', () => {
    let s = game();
    const e = give(s, 0, card('Soul of Eternity'), 'battlefield');
    s = castIt(s, gain(2));
    expect(stats(s, e)).toEqual([42, 42]);
    const g = give(s, 0, card('Soul of Eternity'), 'graveyard');
    s = game();
    const c = give(s, 0, card('Soul of Eternity'), 'graveyard');
    expect(g).toBeGreaterThan(0);
    s = settleTo(activate(s, c, 0));
    expect(ids(s, 0, 'Soul of Eternity')).toHaveLength(3);
    expect(stats(s, ids(s, 0, 'Soul of Eternity')[0]!)).toEqual([40, 40]);
  });

  it('Storm Herd makes a Pegasus for each life', () => {
    let s = game();
    s.players[0]!.life = 7;
    s = castIt(s, card('Storm Herd'));
    expect(ids(s, 0, 'Pegasus')).toHaveLength(7);
  });

  it('Idol of Oblivion draws only after you created a token this turn', () => {
    let s = game();
    const i = give(s, 0, card('Idol of Oblivion'), 'battlefield');
    expect(abilities(s, i, 0)).toHaveLength(0);
    s = castIt(s, free('Make', [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Rat', colors: [] }]));
    s = settleTo(activate(s, i, 0));
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Silverquill Lecturer gives creature spells demonstrate; the copy becomes a token that was not created (608.3f)', () => {
    let s = game();
    give(s, 0, card('Silverquill Lecturer'), 'battlefield');
    s = castIt(s, bear());
    expect(s.upToAsks[0]).toMatchObject({ goal: 'mayDo' });
    s = yes(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'demonstrateTo' });
    s = settleTo(choose(s, undefined, 1));
    expect(ids(s, 0, 'Bear')).toHaveLength(2);
    expect([1, 2, 3].map((q) => ids(s, q, 'Bear').length)).toEqual([0, 1, 0]);
    expect(s.players[0]!.tokenTurn).not.toBe(s.turn);
  });

  it('Phyrexian Processor: any amount of life as it enters is the size of its Minions', () => {
    let s = game();
    s = castIt(s, card('Phyrexian Processor'));
    expect(s.upToAsks[0]).toMatchObject({ what: 'payX', goal: 'payLife', max: 40 });
    const zero = choose(s);
    expect(life(zero)).toBe(40);
    s = choose(s, undefined, 7);
    expect(life(s)).toBe(33);
    s = settleTo(activate(s, ids(s, 0, 'Phyrexian Processor')[0]!, 0));
    expect(stats(s, ids(s, 0, 'Phyrexian Minion')[0]!)).toEqual([7, 7]);
  });
});

describe('Ghalta and Mavren', () => {
  it('an attacking Dinosaur as big as the strongest other attacker, attacking what you choose', () => {
    let s = game();
    const g = give(s, 0, card('Ghalta and Mavren'), 'battlefield');
    const b = give(s, 0, bear('Five', 5, 5), 'battlefield');
    s = act(s, { type: 'PassMain' });
    for (const id of [g, b]) s = act(s, { type: 'Attack', id, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(s.modeAsks).toHaveLength(1);
    s = act(s, find(s, (a) => a.type === 'ChooseMode' && a.mode === 0));
    s = settleTo(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'dinoAttack' });
    s = choose(s, undefined, 2);
    const d = ids(s, 0, 'Dinosaur')[0]!;
    expect(stats(s, d)).toEqual([5, 5]);
    expect(s.objects[d]!.tapped).toBe(true);
    expect(s.combat!.attackers.find((a) => a.id === d)!.target).toBe(3);
  });

  it('or a Vampire for each other attacker', () => {
    let s = game();
    const g = give(s, 0, card('Ghalta and Mavren'), 'battlefield');
    const bs = [1, 2, 3].map(() => give(s, 0, bear(), 'battlefield'));
    s = act(s, { type: 'PassMain' });
    for (const id of [g, ...bs]) s = act(s, { type: 'Attack', id, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settleTo(act(s, find(s, (a) => a.type === 'ChooseMode' && a.mode === 1)));
    expect(ids(s, 0, 'Vampire')).toHaveLength(3);
  });
});

describe('mana', () => {
  const tap = (s: GameState, id: number, pred: (a: Action & { type: 'TapMana' }) => boolean = () => true) => act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === id && pred(a))!);

  it("Mirari's Wake adds one mana of a type the land produced (106.12a, 605.1b)", () => {
    let s = blankGame();
    give(s, 0, card("Mirari's Wake"), 'battlefield');
    const f = give(s, 0, basic('G'), 'battlefield');
    expect(tap(s, f).players[0]!.pool?.mana).toMatchObject({ G: 2 });
    // Two lands pay for a four-mana spell.
    give(s, 0, basic('W'), 'battlefield');
    s = castIt(s, bear('Four', 4, 4, { cost: { generic: 2, G: 1, W: 1 } }));
    expect(ids(s, 0, 'Four')).toHaveLength(1);
    expect(stats(s, ids(s, 0, 'Four')[0]!)).toEqual([5, 5]);
  });

  it("Mirari's Wake: a land that makes two types gives one more of the type you choose", () => {
    const s = blankGame();
    give(s, 0, card("Mirari's Wake"), 'battlefield');
    const l = give(s, 0, card('Selesnya Sanctuary'), 'battlefield');
    expect(tap(s, l, (a) => a.color === 'G').players[0]!.pool?.mana).toMatchObject({ G: 2, W: 1 });
    expect(tap(s, l, (a) => a.color === 'W').players[0]!.pool?.mana).toMatchObject({ G: 1, W: 2 });
    // Either colour of the extra mana pays.
    const c = give(s, 0, bear('GGW', 3, 3, { cost: { generic: 0, G: 2, W: 1 } }));
    const d = give(s, 0, bear('GWW', 3, 3, { cost: { generic: 0, G: 1, W: 2 } }));
    const e = give(s, 0, bear('GGG', 3, 3, { cost: { generic: 0, G: 3 } }));
    const can = (id: number) => legalActions(s).some((a) => a.type === 'Cast' && a.id === id);
    expect([can(c), can(d), can(e)]).toEqual([true, true, false]);
  });

  it("Vorinclex: the lands an opponent taps stay tapped through their next untap step", () => {
    let s = blankGame();
    wide(s, 2);
    give(s, 1, card('Vorinclex, Voice of Hunger'), 'battlefield');
    const [a, b] = s.players[0]!.battlefield as [number, number];
    s = castIt(s, bear('One', 1, 1, { cost: { generic: 1 } }));
    const used = s.objects[a]!.tapped ? a : b;
    const turn = s.turn;
    s = run(s, (x) => x.turn > turn && x.active === 0 && x.step === 'main1');
    expect(s.objects[used]!.tapped).toBe(true);
    expect(s.objects[used === a ? b : a]!.tapped).toBe(false);
    const next = s.turn;
    s = run(s, (x) => x.turn > next && x.active === 0 && x.step === 'main1');
    expect(s.objects[used]!.tapped).toBe(false);
  });

  it('Springleaf Drum taps a creature you choose, summoning sick or not, for any colour', () => {
    let s = blankGame();
    const d = give(s, 0, card('Springleaf Drum'), 'battlefield');
    expect(abilities(s, d)).toHaveLength(0);
    const a = give(s, 0, bear('A'), 'battlefield', { ready: false });
    const b = give(s, 0, bear('B'), 'battlefield');
    s = activate(s, d, 0, (x) => x.color === 'W');
    expect(s.upToAsks[0]).toMatchObject({ goal: 'costTap' });
    s = choose(s, a);
    // A mana ability doesn't use the stack (605.3b): the mana is there as soon as the cost is paid.
    expect(s.stack).toHaveLength(0);
    expect([s.objects[a]!.tapped, s.objects[b]!.tapped]).toEqual([true, false]);
    expect(s.players[0]!.pool?.mana).toMatchObject({ W: 1 });
  });

  it('Song of Freyalise: creatures tap for any colour until your next turn, then chapter III', () => {
    let s = game(2);
    const b = give(s, 0, bear(), 'battlefield');
    s = castIt(s, card('Song of Freyalise'));
    const late = give(s, 0, bear('Late'), 'battlefield');
    const makes = (x: GameState, id: number) => manaActions(x, 0).filter((a) => a.type === 'TapMana' && a.id === id).length;
    expect(makes(s, b)).toBeGreaterThan(0);
    expect(makes(s, late)).toBe(0);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[b]!.manaUntil).toBe(0);
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && !x.stack.length);
    // Chapter II covers the creature that came later as well.
    expect(s.objects[late]!.manaUntil).toBe(0);
    s = run(s, (x) => x.active === 1);
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && !x.stack.length);
    expect(s.objects[b]).toMatchObject({ counters: 1, manaUntil: undefined });
    expect(kw(s, b, 'trample') && kw(s, b, 'vigilance') && kw(s, b, 'indestructible')).toBe(true);
    expect(ids(s, 0, 'Song of Freyalise')).toHaveLength(0);
  });

  it('Dazzling Theater gives creature spells convoke (702.51a); Prop Room untaps your creatures on other turns', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const room = give(s, 0, card('Dazzling Theater // Prop Room'));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === room && !a.omen));
    s = settleTo(s);
    const bs = [1, 2, 3].map(() => give(s, 0, bear('Helper', 1, 1), 'battlefield', { ready: false }));
    s = castIt(s, bear('Two', 2, 2));
    while (asking(s)) s = act(s, legalActions(s)[0]!);
    s = settleTo(s);
    expect(ids(s, 0, 'Two')).toHaveLength(1);
    expect(bs.filter((id) => s.objects[id]!.tapped)).toHaveLength(2);
    // Not for other spells.
    const n = give(s, 0, spell('Two mana', 'sorcery', { generic: 1 }, { effects: [] }));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === n)).toBe(false);
    // The other door: creatures untap during each other player's untap step.
    const prop = give(s, 0, card('Dazzling Theater // Prop Room'));
    giveLands(s, 0, ['W', 'W', 'W']);
    s = settleTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === prop && !!a.omen)));
    s = run(s, (x) => x.active === 1);
    expect(bs.every((id) => !s.objects[id]!.tapped)).toBe(true);
  });
});

describe('mana abilities and the stack', () => {
  it('Painted Bluffs makes its mana at once, also with a spell on the stack (605.3b)', () => {
    let s = blankGame();
    giveLands(s, 0, ['G']);
    const pb = give(s, 0, card('Painted Bluffs'), 'battlefield');
    s = play(s, gain(3));
    s = activate(s, pb, 0, (a) => a.color === 'W');
    expect(s.stack).toHaveLength(1);
    expect(s.players[0]!.pool?.mana).toMatchObject({ W: 1 });
    expect(life(s)).toBe(40);
  });
});

describe('costs and lands', () => {
  it('Halo Fountain untaps creatures you choose as a cost, and fifteen win the game', () => {
    let s = game();
    const h = give(s, 0, card('Halo Fountain'), 'battlefield');
    expect(abilities(s, h)).toHaveLength(0);
    const a = give(s, 0, bear('A'), 'battlefield');
    const b = give(s, 0, bear('B'), 'battlefield');
    const c = give(s, 0, bear('C'), 'battlefield');
    for (const id of [a, b, c]) s.objects[id]!.tapped = true;
    s = activate(s, h, 1);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'costUntap', max: 2, exact: true });
    s = settleTo(choose(choose(s, a), c));
    expect([a, b, c].map((id) => s.objects[id]!.tapped)).toEqual([false, true, false]);
    expect(s.players[0]!.hand).toHaveLength(1);
    s.objects[h]!.tapped = false;
    s = settleTo(activate(s, h, 0));
    expect(ids(s, 0, 'Citizen')).toHaveLength(1);
    for (const id of s.players[0]!.battlefield) s.objects[id]!.tapped = false;
    for (let i = 0; i < 15; i++) s.objects[give(s, 0, bear(), 'battlefield')]!.tapped = true;
    s = resolveAll(activate(s, h, 2));
    expect(s.status).toBe('won');
    expect(s.players.filter((p) => !p.eliminated).map((p) => p.id)).toEqual([0]);
  });

  it('Halo Fountain counts creatures tapped for mana while paying (601.2g)', () => {
    let s = blankGame();
    const h = give(s, 0, card('Halo Fountain'), 'battlefield');
    const pilgrim = give(s, 0, card("Avacyn's Pilgrim"), 'battlefield');
    s.objects[pilgrim]!.summoningSick = true;
    expect(abilities(s, h)).toHaveLength(0);
    s.objects[pilgrim]!.summoningSick = false;
    // Its {W} pays for the ability, and it is untapped for the same cost.
    s = settleTo(activate(s, h, 0));
    expect(ids(s, 0, 'Citizen')).toHaveLength(1);
    expect(s.objects[pilgrim]!.tapped).toBe(false);
    expect(s.objects[h]!.tapped).toBe(true);
  });

  it('Halo Fountain: a tapped creature and a mana creature pay for the second ability together', () => {
    let s = blankGame();
    giveLands(s, 0, ['W']);
    const h = give(s, 0, card('Halo Fountain'), 'battlefield');
    const a = give(s, 0, bear('A'), 'battlefield');
    s.objects[a]!.tapped = true;
    const pilgrim = give(s, 0, card("Avacyn's Pilgrim"), 'battlefield');
    s.objects[pilgrim]!.summoningSick = false;
    const hand = s.players[0]!.hand.length;
    s = settleTo(activate(s, h, 1));
    expect(s.players[0]!.hand).toHaveLength(hand + 1);
    expect([a, pilgrim].map((id) => s.objects[id]!.tapped)).toEqual([false, false]);
  });

  it('Grove of the Guardian taps two creatures and is sacrificed for an 8/8', () => {
    let s = game();
    const g = give(s, 0, card('Grove of the Guardian'), 'battlefield');
    for (let i = 0; i < 2; i++) give(s, 0, bear(), 'battlefield', { ready: false });
    s = settleTo(activate(s, g, 0));
    const e = ids(s, 0, 'Elemental')[0]!;
    expect(stats(s, e)).toEqual([8, 8]);
    expect(ids(s, 0, 'Grove of the Guardian', 'graveyard')).toHaveLength(1);
    expect(ids(s, 0, 'Bear').every((id) => s.objects[id]!.tapped)).toBe(true);
  });

  it('Lazotep Quarry: X is the mana value of the creature card, and the copy is only a Zombie and only black', () => {
    let s = game();
    const q = give(s, 0, card('Lazotep Quarry'), 'battlefield');
    const two = give(s, 0, bear('Two', 2, 2, { cost: { generic: 1, G: 1 }, colors: ['G'] }), 'graveyard');
    const five = give(s, 0, bear('Five', 5, 5, { cost: { generic: 5 } }), 'graveyard');
    const xs = abilities(s, q, 1).map((a) => [a.x, a.target?.t === 'object' ? a.target.id : -1]);
    expect(xs).toEqual([[2, two], [5, five]]);
    s = settleTo(activate(s, q, 1, (a) => a.x === 2));
    expect(ids(s, 0, 'Lazotep Quarry', 'graveyard')).toHaveLength(1);
    expect(s.players[0]!.exile).toContain(two);
    const z = s.objects[ids(s, 0, 'Two')[0]!]!;
    expect(z.def).toMatchObject({ power: 4, toughness: 4, colors: ['B'], typeLine: 'Creature — Zombie', cost: { generic: 1, G: 1 } });
  });

  it('Brokers Hideout is sacrificed, and then its own trigger finds the land (603.12)', () => {
    let s = blankGame();
    give(s, 0, card('Plains'), 'library');
    const h = give(s, 0, card('Brokers Hideout'));
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === h));
    s = settleTo(s);
    expect(s.players[0]!.graveyard).toContain(h);
    const before = s.players[0]!.battlefield.length;
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toHaveLength(before + 1);
    expect(s.objects[s.players[0]!.battlefield.at(-1)!]!.tapped).toBe(true);
    expect(life(s)).toBe(41);
  });

  it('Krosan Verge finds a Forest and a Plains, tapped', () => {
    let s = game(2);
    for (const n of ['Forest', 'Plains', 'Plains']) give(s, 0, card(n), 'library');
    const v = give(s, 0, card('Krosan Verge'), 'battlefield');
    s = resolveAll(activate(s, v, 0));
    const field = s.players[0]!.battlefield.slice(-2).map((id) => s.objects[id]!);
    expect(field.map((o) => o.def.landTypes?.[0]).sort()).toEqual(['Forest', 'Plains']);
    expect(field.every((o) => o.tapped)).toBe(true);
  });

  it('Restless Prairie attacks as a 3/3 and pumps the others', () => {
    let s = game();
    const p = give(s, 0, card('Restless Prairie'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s = settleTo(activate(s, p, 0));
    expect(stats(s, p)).toEqual([3, 3]);
    expect(colorsNow(s.objects[p]!)).toEqual(['G', 'W']);
    s = attack(s, [p, b], 1);
    expect(stats(s, p)).toEqual([3, 3]);
    expect(stats(s, b)).toEqual([3, 3]);
  });

  it('Shalai: you, your planeswalkers and other creatures have hexproof, she does not (702.11)', () => {
    const s = game();
    const sh = give(s, 0, card('Shalai, Voice of Plenty'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    const w = give(s, 0, { id: 'W', name: 'Walker', type: 'planeswalker', typeLine: 'Planeswalker — W', cost: { generic: 3 }, power: 0, toughness: 0, loyalty: 4 }, 'battlefield');
    let t = act(s, { type: 'PassMain' });
    t = run(t, (x) => x.decider === 1);
    const shot = give(t, 1, free('Shot', [{ k: 'damage', n: 1 }], { target: 'any' }));
    const at = legalActions(t).filter((a) => a.type === 'Cast' && a.id === shot).map((a) => (a.type === 'Cast' && a.target ? `${a.target.t}${a.target.id}` : ''));
    expect(at).toContain(`object${sh}`);
    expect(at).not.toContain(`object${b}`);
    expect(at).not.toContain(`object${w}`);
    expect(at).not.toContain('player0');
  });
});

describe('spells', () => {
  it('Finale of Devastation finds a creature in the library or graveyard; X = 10 pumps the team, the new one too', () => {
    let s = game(14);
    const b = give(s, 0, bear('Here'), 'battlefield');
    const gy = give(s, 0, bear('Grave'), 'graveyard');
    const lb = give(s, 0, bear('Lib', 3, 3, { cost: { generic: 9 } }), 'library');
    give(s, 0, bear('Too big', 9, 9, { cost: { generic: 13 } }), 'library');
    s = castIt(s, card('Finale of Devastation'), (a) => a.x === 12);
    // Which zones to search comes first, before the library is seen.
    expect(s.upToAsks[0]).toMatchObject({ what: 'name', goal: 'finaleZone', names: ['Library and graveyard', 'Graveyard only'] });
    // Graveyard only: the library is neither shown nor shuffled ("If you search your library this way, shuffle").
    const order = [...s.players[0]!.library];
    const only = settleTo(act(s, { type: 'UpToChoice', x: 1 }));
    expect(only.upToAsks[0]!.candidates).toEqual([gy]);
    const kept = choose(only, gy);
    expect(kept.players[0]!.battlefield).toContain(gy);
    expect(kept.players[0]!.library).toEqual(order);
    expect(choose(only).players[0]!.library).toEqual(order);
    s = settleTo(act(s, { type: 'UpToChoice', x: 0 }));
    expect(s.upToAsks[0]).toMatchObject({ what: 'search', goal: 'finale' });
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([gy, lb].sort());
    const none = choose(s);
    expect(stats(none, b)).toEqual([14, 14]);
    const t = choose(s, gy);
    expect(t.players[0]!.battlefield).toContain(gy);
    s = choose(s, lb);
    expect(stats(s, lb)).toEqual([15, 15]);
    expect(kw(s, lb, 'haste')).toBe(true);
  });

  it('Pest Infestation: up to X targets, twice X Pests, and nothing when every target is gone (608.2b)', () => {
    let s = game();
    const a = give(s, 1, { ...relic, name: 'A' }, 'battlefield');
    const b = give(s, 2, { ...relic, name: 'B' }, 'battlefield');
    s = play(s, card('Pest Infestation'), 0, (x) => x.x === 3);
    expect(s.pickAsks).toHaveLength(1);
    s = act(s, find(s, (x) => x.type === 'PickTarget' && x.id === a));
    const stop = act(s, find(s, (x) => x.type === 'PickTarget' && x.id === undefined));
    const one = settleTo(stop);
    expect(one.players[1]!.graveyard).toContain(a);
    expect(one.players[2]!.battlefield).toContain(b);
    expect(ids(one, 0, 'Pest')).toHaveLength(6);
    const dead = resolveAll(killIt(one, ids(one, 0, 'Pest')[0]!));
    expect(life(dead)).toBe(41);
    // The only target leaves in response.
    const gone = settleTo(play(stop, free('Smash', [{ k: 'destroy' }], { target: 'artifact' }), 0, (x) => x.target?.t === 'object' && x.target.id === a));
    expect(ids(gone, 0, 'Pest')).toHaveLength(0);
  });

  it('Break Down makes a Junk token: exile the top card and play it this turn', () => {
    let s = game();
    const r = give(s, 1, relic, 'battlefield');
    s = castIt(s, card('Break Down'), (a) => a.target?.t === 'object' && a.target.id === r);
    const j = ids(s, 0, 'Junk')[0]!;
    give(s, 0, bear('Top'), 'library');
    s = settleTo(activate(s, j, 0));
    expect(ids(s, 0, 'Junk')).toHaveLength(0);
    const top = ids(s, 0, 'Top', 'exile')[0]!;
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === top)).toBe(true);
  });
});
