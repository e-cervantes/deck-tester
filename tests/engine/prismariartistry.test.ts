import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, manaActions, mustAttackNow, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Prismari Artistry (Secrets of Strixhaven Commander), compiled from the shipped card data.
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
const grow = (mv = 1): CardDef => spell('Grow', 'instant', { generic: mv }, { target: 'creature', effects: [{ k: 'pump', power: 1, toughness: 1 }] });
const obj = (id: number) => ({ t: 'object' as const, id });
const seat = (id: number) => ({ t: 'player' as const, id });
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
const lands = (s: GameState, n = 12, who = 0) => giveLands(s, who, Array.from({ length: n }, (_, i): Color => (i % 2 ? 'U' : 'R')));
const board = (n = 12, setup = {}) => {
  const s = blankGame(setup);
  lands(s, n);
  return s;
};
const combat = (s: GameState) => settleTo(act(s, { type: 'PassMain' }));
const nextUpkeep = (s: GameState) => run(s, (x) => x.active === 0 && x.turn > s.turn && asking(x));

describe('counting instants and sorceries', () => {
  it('Rootha makes an X/X for the greatest one cast this turn, or nothing', () => {
    let s = board();
    give(s, 0, card('Rootha, Mastering the Moment'), 'battlefield');
    expect(field(resolveAll(combat(s)), 'Elemental')).toHaveLength(0);
    s = cast(s, give(s, 0, zap(2)));
    s = cast(s, give(s, 0, zap(4)));
    s = resolveAll(combat(s));
    const [e] = field(s, 'Elemental');
    expect(stats(s, e!)).toEqual([4, 4]);
    expect(hasKeyword(s.objects[e!]!, 'haste')).toBe(true);
  });

  it('Rionya copies another creature once plus once for each one cast, until the end step', () => {
    let s = board();
    give(s, 0, card('Rionya, Fire Dancer'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s = cast(s, give(s, 0, zap()));
    s = combat(s);
    if (s.targetAsks.length) s = target(s, b);
    s = resolveAll(s);
    expect(field(s, 'Bear')).toHaveLength(3);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'Bear')).toEqual([b]);
  });

  it('Volcanic Torrent counts every spell, itself too', () => {
    let s = board();
    const foe = give(s, 1, creature('Wall', 0, 6), 'battlefield');
    const mine = give(s, 0, bear(), 'battlefield');
    s = cast(s, give(s, 0, bear('Cub', 1)));
    s = cast(s, give(s, 0, card('Volcanic Torrent')));
    expect(s.objects[foe]!.damage).toBe(2);
    expect(s.objects[mine]!.damage).toBe(0);
  });

  it('Hall of Oracles needs one cast this turn', () => {
    let s = board();
    const hall = give(s, 0, card('Hall of Oracles'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    const grows = (x: GameState) => legalActions(x).some((a) => a.type === 'Activate' && a.id === hall && a.target?.t === 'object');
    expect(grows(s)).toBe(false);
    s = cast(s, give(s, 0, zap(0)));
    expect(grows(s)).toBe(true);
    s = resolveAll(activate(s, hall, (a) => a.target?.t === 'object' && a.target.id === b));
    expect(s.objects[b]!.counters).toBe(1);
  });
});

describe('cast triggers', () => {
  it('Prismari Pianist makes one Elemental, or three at mana value 5', () => {
    let s = board();
    give(s, 0, card('Prismari Pianist'), 'battlefield');
    s = cast(s, give(s, 0, zap(4)));
    expect(field(s, 'Elemental')).toHaveLength(1);
    s = cast(s, give(s, 0, zap(5)));
    expect(field(s, 'Elemental')).toHaveLength(4);
  });

  it('Erratic Cyclops gets +X/+0', () => {
    let s = board();
    const c = give(s, 0, card('Erratic Cyclops'), 'battlefield');
    const [p, t] = stats(s, c);
    s = cast(s, give(s, 0, zap(3)));
    expect(stats(s, c)).toEqual([p + 3, t]);
  });

  it('Leitmotif Composer copies itself, even when it has left, and all of them get past blockers', () => {
    let s = board();
    const l = give(s, 0, card('Leitmotif Composer'), 'battlefield');
    const wall = give(s, 1, creature('Wall', 0, 6), 'battlefield');
    s = cast(s, give(s, 0, zap(5)));
    expect(field(s, 'Leitmotif Composer')).toHaveLength(2);
    s = resolveAll(activate(s, l));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: l, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = run(s, (x) => x.step === 'blockers' || x.step === 'main2');
    if (s.step === 'blockers') expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === wall)).toBe(false);
  });

  it('Dirgur Focusmage is prepared only by a spell from the hand', () => {
    let s = board();
    const f = give(s, 0, card('Dirgur Focusmage // Braingeyser'), 'battlefield');
    s = cast(s, give(s, 0, zap(4)));
    expect(s.objects[f]!.prepared).toBeFalsy();
    s = cast(s, give(s, 0, zap(5)));
    expect(s.objects[f]!.prepared).toBeTruthy();
  });

  it('Manaform Hellkite: X is the mana spent, not the mana value', () => {
    let s = board();
    give(s, 0, card('Manaform Hellkite'), 'battlefield');
    give(s, 0, card('Dirgur Focusmage // Braingeyser'), 'battlefield');
    s = cast(s, give(s, 0, zap(4)));
    const [d] = field(s, 'Dragon Illusion');
    expect(stats(s, d!)).toEqual([3, 3]);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'Dragon Illusion')).toHaveLength(0);
  });

  it('Harmonic Prodigy doubles other Wizards and Shamans, not itself or Bears', () => {
    const make = (typeLine: string) => {
      const s = board();
      give(s, 0, card('Harmonic Prodigy'), 'battlefield');
      give(s, 0, creature('Caster', 1, 1, { typeLine, triggers: [{ on: 'cast', effects: [{ k: 'gain', n: 5 }] }] }), 'battlefield');
      const was = s.players[0]!.life;
      return cast(s, give(s, 0, bear('Cub', 1))).players[0]!.life - was;
    };
    expect(make('Creature — Human Shaman')).toBe(10);
    expect(make('Creature — Elf Wizard')).toBe(10);
    expect(make('Creature — Bear')).toBe(5);
  });

  it('Veyran doubles magecraft, for casting and for copying', () => {
    let s = board();
    const v = give(s, 0, card('Veyran, Voice of Duality'), 'battlefield');
    s = cast(s, give(s, 0, zap()));
    expect(stats(s, v)).toEqual([4, 4]);
    const z = give(s, 0, zap());
    const copy = give(s, 0, card('Rootha, Mercurial Artist'), 'battlefield');
    s = start(s, z);
    s = resolveAll(activate(s, copy));
    expect(s.players[0]!.hand).toContain(copy);
    // Two for the cast, two for the copy.
    expect(stats(s, v)).toEqual([8, 8]);
  });

  it('Faerie Mastermind draws on an opponent\'s second card', () => {
    let s = board();
    give(s, 0, card('Faerie Mastermind'), 'battlefield');
    const draw = spell('Gift', 'sorcery', { generic: 0 }, { target: 'player', effects: [{ k: 'draw', n: 1, who: 'target' }] });
    s = cast(s, give(s, 0, draw), seat(1));
    expect(s.players[0]!.hand).toHaveLength(0);
    s = cast(s, give(s, 0, draw), seat(1));
    expect(s.players[0]!.hand).toHaveLength(1);
    s = cast(s, give(s, 0, draw), seat(1));
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Thunderclap Drake copies the next one for each commander cast', () => {
    let s = board(12, { commanders: [creature('Boss', 1, 1, { legendary: true })] });
    const boss = s.players[0]!.command[0]!;
    s = cast(s, boss);
    const d = give(s, 0, card('Thunderclap Drake'), 'battlefield');
    s = resolveAll(activate(s, d));
    const was = s.players[0]!.life;
    s = cast(s, give(s, 0, zap(2)));
    expect(s.players[0]!.life - was).toBe(2);
    s = cast(s, give(s, 0, zap(2)));
    expect(s.players[0]!.life - was).toBe(3);
  });
});

describe('copies', () => {
  it('Muddle becomes a copy with myriad until end of turn, or stays', () => {
    let s = board();
    const m = give(s, 0, card('Muddle, the Ever-Changing'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s = settleTo(start(s, give(s, 0, zap())));
    expect(legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
    s = resolveAll(target(s, b));
    expect(s.objects[m]!.def.name).toBe('Bear');
    s = act(s, { type: 'PassMain' });
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === m && a.target === 1));
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    expect(s.upToAsks.map((a) => a.goal)).toEqual(['myriad', 'myriad']);
    s = say(say(s, 0), 0);
    expect(field(s, 'Bear')).toHaveLength(4);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[m]!.def.name).toBe('Muddle, the Ever-Changing');
  });

  it('Inspired Skypainter is prepared on entering and by token combat damage; the gift has haste', () => {
    let s = board();
    s = cast(s, give(s, 0, card("Inspired Skypainter // Maestro's Gift")));
    const [k] = s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name.startsWith('Inspired'));
    expect(s.objects[k!]!.prepared).toBeTruthy();
    const b = give(s, 0, bear(), 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === b)));
    expect(s.objects[k!]!.prepared).toBeFalsy();
    const copy = field(s, 'Bear').find((id) => id !== b)!;
    expect(hasKeyword(s.objects[copy]!, 'haste')).toBe(true);
    s = attack(s, [copy], 1);
    s = run(s, (x) => x.step === 'main2');
    expect(s.objects[k!]!.prepared).toBeTruthy();
  });

  it('Determined Iteration populates the token you choose, with haste, until the end step', () => {
    let s = board();
    give(s, 0, card('Determined Iteration'), 'battlefield');
    const a = give(s, 0, bear('Ape'), 'battlefield', { token: true });
    give(s, 0, creature('Boar', 5, 5), 'battlefield', { token: true });
    s = combat(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'populate' });
    s = choose(s, a);
    expect(field(s, 'Ape')).toHaveLength(2);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'Ape')).toEqual([a]);
  });

  it('Replication Technique copies a permanent; Twinflame copies one creature for each target paid for', () => {
    let s = board(5);
    const [a, b, c] = [give(s, 0, bear('A'), 'battlefield'), give(s, 0, bear('B'), 'battlefield'), give(s, 0, bear('C'), 'battlefield')];
    const t = give(s, 0, card('Twinflame'));
    // {1}{R} + {2}{R}: five lands pay for two targets, not three.
    expect(legalActions(s).filter((x) => x.type === 'Cast' && x.id === t).every((x) => (x as { x?: number }).x === 2)).toBe(true);
    const one = xActions(s, 0).filter((x) => x.type === 'Cast' && x.id === t && x.target?.t === 'object' && x.target.id === a);
    expect(one.some((x) => (x as { x?: number }).x === 1)).toBe(true);
    s = start(s, t, (x) => x.target?.t === 'object' && x.target.id === a);
    expect(picks(s).sort()).toEqual([b, c].sort());
    s = resolveAll(pick(s, c));
    expect([field(s, 'A').length, field(s, 'B').length, field(s, 'C').length]).toEqual([2, 1, 2]);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land' && !s.objects[id]!.tapped)).toHaveLength(0);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'A')).toEqual([a]);
  });

  it('Redoubled Stormsinger copies the creature tokens that entered this turn, each at a player you choose', () => {
    let s = board();
    const r = give(s, 0, card('Redoubled Stormsinger'), 'battlefield');
    give(s, 0, bear('Old'), 'battlefield', { token: true });
    s = cast(s, give(s, 0, spell('Make', 'sorcery', { generic: 1 }, { effects: [{ k: 'token', n: 1, power: 3, toughness: 3, name: 'New', colors: [] }] })));
    s = act(s, { type: 'PassMain' });
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === r && a.target === 1));
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'stormsinger' });
    s = say(s, 1);
    expect(field(s, 'New')).toHaveLength(2);
    expect(field(s, 'Old')).toHaveLength(1);
    const copy = field(s, 'New')[1]!;
    expect(s.combat!.attackers.find((a) => a.id === copy)!.target).toBe(2);
    s = run(s, (x) => x.active === 1);
    expect(field(s, 'New')).toHaveLength(1);
  });

  it('Brudiclad: each other token becomes a copy of the chosen one, for good', () => {
    let s = board();
    give(s, 0, card('Brudiclad, Telchor Engineer'), 'battlefield');
    const a = give(s, 0, creature('Big', 6, 6), 'battlefield', { token: true });
    const b = give(s, 0, bear('Small'), 'battlefield', { token: true });
    s = combat(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'tokenModel' });
    expect(field(choose(s, undefined), 'Small')).toEqual([b]);
    s = choose(s, a);
    expect(field(s, 'Big')).toHaveLength(3);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[b]!.def.name).toBe('Big');
  });

  it('Mirrorwing Dragon spreads a spell that targets only it, whoever cast it', () => {
    let s = board();
    const m = give(s, 0, card('Mirrorwing Dragon'), 'battlefield');
    const a = give(s, 0, bear('A'), 'battlefield');
    const other = give(s, 1, bear('Other'), 'battlefield');
    s = cast(s, give(s, 0, grow()), obj(m));
    expect(stats(s, a)).toEqual([3, 3]);
    expect(stats(s, other)).toEqual([2, 2]);
    s = cast(s, give(s, 0, grow()), obj(a));
    expect(stats(s, a)).toEqual([4, 4]);
    expect(stats(s, m)).toEqual([5, 6]);
  });

  it('Furygale Flocking: two hasty Elementals for each opponent, which must attack that opponent', () => {
    let s = board();
    for (let i = 0; i < 4; i++) give(s, 0, zap(), 'graveyard');
    s = cast(s, give(s, 0, card('Furygale Flocking')));
    const e = field(s, 'Elemental');
    expect(e).toHaveLength(6);
    s = act(s, { type: 'PassMain' });
    const at = (id: number) => legalActions(s).filter((a) => a.type === 'Attack' && a.id === id).map((a) => (a as { target: number }).target);
    expect(e.map((id) => at(id))).toEqual([[1], [1], [2], [2], [3], [3]]);
    // The screen names the creatures that must still attack from this.
    expect(e.every((id) => mustAttackNow(s, s.objects[id]!))).toBe(true);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(false);
    s.players[1]!.eliminated = true;
    expect(e.map((id) => mustAttackNow(s, s.objects[id]!))).toEqual([false, false, true, true, true, true]);
  });
});

describe('several targets', () => {
  it('Prismari Charm hits one or two different targets, players too', () => {
    let s = board();
    const foe = give(s, 1, bear('Foe'), 'battlefield');
    const c = give(s, 0, card('Prismari Charm'));
    s = start(s, c, (a) => a.mode === 1 && a.target?.t === 'player' && a.target.id === 1);
    expect(picks(s)).toContain(undefined);
    expect(picks(s)).toContain(foe);
    expect(picks(s)).toContain(-3);
    expect(picks(s)).not.toContain(-2);
    const lone = resolveAll(pick(s, undefined));
    expect([1, 2].map((i) => lone.players[i]!.life)).toEqual([39, 40]);
    s = resolveAll(pick(s, -3));
    expect([1, 2].map((i) => s.players[i]!.life)).toEqual([39, 39]);
  });

  it('Prismari Command: two players can each get their own mode', () => {
    let s = board();
    const c = give(s, 0, card('Prismari Command'));
    const hand = s.players[2]!.hand.length;
    // Modes 2 and 3 (loot, Treasure) are the fourth pair.
    s = start(s, c, (a) => a.mode === 3 && a.target?.t === 'player' && a.target.id === 2);
    s = resolveAll(pick(s, -1));
    expect(field(s, 'Treasure')).toHaveLength(1);
    expect(s.players[2]!.graveyard).toHaveLength(2);
    expect(s.players[2]!.hand).toHaveLength(hand);
  });

  it('Volcanic Salvo hits up to two different targets', () => {
    let s = board();
    const a = give(s, 1, creature('A', 6, 6), 'battlefield');
    const b = give(s, 2, creature('B', 6, 6), 'battlefield');
    s = start(s, give(s, 0, card('Volcanic Salvo')));
    s = pick(s, b);
    expect(picks(s)).not.toContain(b);
    s = resolveAll(pick(s, a));
    expect([field(s, 'A', 1), field(s, 'B', 2)]).toEqual([[], []]);
  });

  it('Aether Gale needs six different nonland permanents', () => {
    let s = board();
    const gale = give(s, 0, card('Aether Gale'));
    const rocks = Array.from({ length: 5 }, (_, i) => give(s, 1, rock(`Rock ${i}`), 'battlefield'));
    expect(can(s, 'Cast', gale)).toBe(false);
    rocks.push(give(s, 2, rock('Rock 5'), 'battlefield'));
    expect(can(s, 'Cast', gale)).toBe(true);
    s = start(s, gale, (a) => a.target?.t === 'object' && a.target.id === rocks[0]);
    for (const r of rocks.slice(1)) s = pick(s, r);
    s = resolveAll(s);
    expect(s.players[1]!.hand).toHaveLength(5);
    expect(s.players[2]!.hand).toHaveLength(1);
  });

  it('Magma Opus divides 4, taps two targets, makes a 4/4 and draws two; it can be discarded for a Treasure', () => {
    let s = board();
    const [a, b] = [give(s, 1, rock('A'), 'battlefield'), give(s, 1, rock('B'), 'battlefield')];
    const opus = give(s, 0, card('Magma Opus'));
    const t = resolveAll(activate(s, opus));
    expect(field(t, 'Treasure')).toHaveLength(1);
    expect(t.players[0]!.graveyard).toContain(opus);
    s = start(s, opus);
    // The damage is divided and the targets are chosen as it is cast.
    expect(s.upToAsks[0]).toMatchObject({ what: 'divide', n: 4 });
    while (s.upToAsks[0]?.what === 'divide') s = act(s, legalActions(s)[0]!);
    s = pick(pick(s, a), b);
    s = resolveAll(s);
    expect([a, b].map((id) => s.objects[id]!.tapped)).toEqual([true, true]);
    expect(stats(s, field(s, 'Elemental')[0]!)).toEqual([4, 4]);
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.players.slice(1).reduce((n, p) => n + 40 - p.life, 0)).toBe(4);
  });

  it('a copy of a spell with several targets keeps them or gets new ones', () => {
    let s = board();
    const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n) => give(s, 1, creature(n, 6, 6), 'battlefield')) as [number, number, number, number];
    const r = give(s, 0, card('Rootha, Mercurial Artist'), 'battlefield');
    lands(s, 4);
    s = pick(pick(start(s, give(s, 0, card('Volcanic Salvo'))), a), b);
    s = settleTo(activate(s, r));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'newTargets' });
    s = say(s, 1);
    s = resolveAll(pick(pick(s, c), d));
    expect(['A', 'B', 'C', 'D'].flatMap((n) => field(s, n, 1))).toEqual([]);
  });
});

describe('free casts', () => {
  const library = (s: GameState, defs: CardDef[], who = 0) => {
    for (const id of s.players[who]!.library) delete s.objects[id];
    s.players[who]!.library = [];
    // The first card is on top.
    for (const d of [...defs].reverse()) give(s, who, d, 'library');
  };

  it('Creative Technique casts the first nonland card from a shuffled library', () => {
    let s = board();
    library(s, [zap(7)]);
    s = settleTo(start(s, give(s, 0, card('Creative Technique'))));
    // Demonstrate first.
    s = settleTo(say(s, 0));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'freeCast' });
    s = act(s, find(s, (a) => a.type === 'Cast'));
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(41);
  });

  it('Dance with Calamity: stop at 13 or less and cast them all; past 13 none', () => {
    const go = (stop: number) => {
      let s = board();
      library(s, [zap(6, 'S1'), zap(6, 'S2'), zap(6, 'S3')]);
      s = settleTo(start(s, give(s, 0, card('Dance with Calamity'))));
      for (let i = 0; i < stop; i++) {
        expect(s.upToAsks[0]).toMatchObject({ goal: 'calamity', n: 6 * i });
        s = say(s, 1);
      }
      if (s.upToAsks[0]?.goal === 'calamity') s = say(s, 0);
      return s;
    };
    const over = resolveAll(go(3));
    expect(over.players[0]!.life).toBe(40);
    expect(over.players[0]!.exile).toHaveLength(3);
    let s = go(2);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'castAmong' });
    for (let i = 0; i < 2; i++) {
      s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.id !== undefined));
      s = act(s, find(s, (a) => a.type === 'Cast'));
    }
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(42);
  });

  it('Plargg and Nassari: an opponent takes one nonland card away, you cast up to two of the others', () => {
    let s = board();
    give(s, 0, card('Plargg and Nassari'), 'battlefield');
    const top = [0, 1, 2, 3].map((i) => give(s, i, zap(i + 2, `P${i}`), 'library'));
    for (const p of s.players) p.graveyard.push(p.library.pop()!);
    s = run(s, (x) => x.turn > s.turn && x.active === 3 && x.step === 'main2');
    s.players.forEach((p, i) => {
      p.graveyard = p.graveyard.filter((id) => id !== top[i]);
      p.library.push(top[i]!);
    });
    s = nextUpkeep(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'whichOpp', player: 0 });
    s = say(s, 1);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'plarggPick', player: 2 });
    s = choose(s, top[3]);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'castAmong', player: 0 });
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([top[0], top[1], top[2]].sort());
    s = choose(s, top[2]);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === top[2]));
    s = choose(s, top[1]);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === top[1]));
    expect(s.upToAsks).toHaveLength(0);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(42);
  });

  it('Abstract Performance: an opponent bins a pile, you cast from the other and keep the rest', () => {
    let s = board();
    library(s, [zap(6, 'D1'), zap(2, 'D2'), bear('D3'), bear('D4'), zap(1, 'U1'), zap(2, 'U2'), bear('U3'), bear('U4'), bear('Rest')]);
    s = settleTo(start(s, give(s, 0, card('Abstract Performance'))));
    s = say(s, 0);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'pilePick', player: 1 });
    expect(s.players[0]!.exile.filter((id) => s.objects[id]!.faceDown !== undefined)).toHaveLength(4);
    s = say(s, 1);
    expect(ids(s, 0, 'graveyard', 'U1')).toHaveLength(1);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'pileCast', player: 0 });
    const d1 = ids(s, 0, 'exile', 'D1')[0]!;
    s = choose(s, d1);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === d1));
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[0]!.hand.map((id) => s.objects[id]!.def.name).sort()).toEqual(['D2', 'D3', 'D4']);
    expect(s.players[0]!.exile).toHaveLength(0);
  });

  it('Renegade Bull copies a card from the graveyard on attacking', () => {
    let s = board();
    const b = give(s, 0, card('Renegade Bull'), 'battlefield');
    const z = give(s, 0, zap(6), 'graveyard');
    s = act(s, { type: 'PassMain' });
    s = act(s, find(s, (a) => a.type === 'Attack' && a.id === b && a.target === 1));
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    if (s.targetAsks.length) s = settleTo(target(s, z));
    expect(s.players[0]!.exile).toContain(z);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === z));
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[0]!.exile).toContain(z);
  });

  it('Surge to Victory: +X/+0 and a free copy for each creature that connects', () => {
    let s = board();
    const [a, b] = [give(s, 0, bear('A'), 'battlefield'), give(s, 0, bear('B'), 'battlefield')];
    const z = give(s, 0, zap(3), 'graveyard');
    s = cast(s, give(s, 0, card('Surge to Victory')), obj(z));
    expect(stats(s, a)).toEqual([5, 2]);
    s = attack(s, [a, b], 1);
    for (let i = 0; i < 2; i++) {
      s = run(s, (x) => asking(x) || x.step === 'main2');
      s = act(s, find(s, (x) => x.type === 'Cast' && x.id === z));
    }
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[0]!.life).toBe(42);
    expect(s.players[1]!.life).toBe(30);
    expect(s.players[0]!.exile).toContain(z);
  });
});

describe('mana', () => {
  it('Goldspan Dragon makes Treasures on attacking and when a spell targets it, and they make two mana', () => {
    let s = board(1);
    const d = give(s, 0, card('Goldspan Dragon'), 'battlefield');
    s = cast(s, give(s, 0, grow()), obj(d));
    expect(field(s, 'Treasure')).toHaveLength(1);
    const z = give(s, 0, zap(2));
    expect(can(s, 'Cast', z)).toBe(true);
    s = cast(s, z);
    expect(field(s, 'Treasure')).toHaveLength(0);
    s = attack(s, [d], 1);
    expect(field(s, 'Treasure')).toHaveLength(1);
  });

  it('Galazeth Prismari: artifacts tap for instants and sorceries only, and Treasures stay', () => {
    let s = board(4);
    s = cast(s, give(s, 0, card('Galazeth Prismari')));
    give(s, 0, rock('Rock'), 'battlefield');
    expect(can(s, 'Cast', give(s, 0, bear('Cub', 2)))).toBe(false);
    const z = give(s, 0, zap(2));
    s = cast(s, z);
    expect(field(s, 'Treasure')).toHaveLength(1);
    expect(s.objects[field(s, 'Rock')[0]!]!.tapped).toBe(true);
  });

  it('Galazeth Prismari: an artifact tapped by hand gives mana only instants and sorceries can spend', () => {
    let s = board(0);
    give(s, 0, card('Galazeth Prismari'), 'battlefield');
    const r = give(s, 0, rock('Rock'), 'battlefield');
    const [z, b] = [give(s, 0, zap(1)), give(s, 0, bear('Cub', 1))];
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === r)!);
    expect(can(s, 'Cast', b)).toBe(false);
    s = cast(s, z);
    expect(s.players[0]!.life).toBe(41);
  });

  it('Galazeth and Goldspan: Treasures are sacrificed for two mana each only when tapping is not enough', () => {
    let s = board(0);
    give(s, 0, card('Galazeth Prismari'), 'battlefield');
    give(s, 0, card('Goldspan Dragon'), 'battlefield');
    const treasure = spell('Hoard', 'sorcery', { generic: 0 }, { effects: [{ k: 'treasure', n: 2 }] });
    s = cast(s, give(s, 0, treasure));
    s = cast(s, give(s, 0, zap(3)));
    expect(field(s, 'Treasure')).toHaveLength(1);
  });

  it('Rousing Refrain adds {R} for each card in hand, keeps it, and comes back in three turns', () => {
    let s = board();
    for (let i = 0; i < 4; i++) give(s, 1, bear(), 'hand');
    const r = give(s, 0, card('Rousing Refrain'));
    s = cast(s, r, seat(1));
    expect(s.players[0]!.exile).toContain(r);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[0]!.pool?.mana?.R ?? JSON.stringify(s.players[0]!.pool)).toBe(4);
  });

  it('Storm-Kiln Artist grows with artifacts and makes a Treasure for each instant or sorcery', () => {
    let s = board();
    const a = give(s, 0, card('Storm-Kiln Artist'), 'battlefield');
    s = cast(s, give(s, 0, zap()));
    expect(field(s, 'Treasure')).toHaveLength(1);
    expect(stats(s, a)).toEqual([3, 2]);
  });
});

describe('other cards', () => {
  it('Throes of Chaos has retrace: discard a land you choose to cast it from the graveyard', () => {
    let s = board();
    const t = give(s, 0, card('Throes of Chaos'), 'graveyard');
    expect(can(s, 'Cast', t)).toBe(false);
    giveLands(s, 0, []);
    const land = card('Restless Spire');
    const [a, b] = [give(s, 0, land), give(s, 0, { ...land, name: 'Other Spire' })];
    s = start(s, t);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'costDiscard' });
    s = choose(s, b);
    expect(s.players[0]!.hand).toContain(a);
    expect(s.players[0]!.graveyard).toContain(b);
    s = resolveAll(s);
    expect(s.players[0]!.graveyard).toContain(t);
  });

  it('Resculpt exiles an artifact or creature and its controller gets a 4/4', () => {
    let s = board();
    const r = give(s, 1, rock('Rock'), 'battlefield');
    s = cast(s, give(s, 0, card('Resculpt')), obj(r));
    expect(s.players[1]!.exile).toContain(r);
    expect(stats(s, field(s, 'Elemental', 1)[0]!)).toEqual([4, 4]);
  });

  it('Restless Spire is a 2/1 with first strike during your turn', () => {
    let s = board();
    const l = give(s, 0, card('Restless Spire'), 'battlefield');
    s = resolveAll(activate(s, l));
    expect(stats(s, l)).toEqual([2, 1]);
    expect(hasKeyword(s.objects[l]!, 'firstStrike')).toBe(true);
  });

  it('Mystic Sanctuary enters untapped with three other Islands and puts a card on top', () => {
    const go = (n: number) => {
      const s = board();
      for (let i = 0; i < n; i++) give(s, 0, card('Island'), 'battlefield');
      const z = give(s, 0, zap(), 'graveyard');
      const m = give(s, 0, card('Mystic Sanctuary'));
      return { s: settleTo(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === m))), z, m };
    };
    const slow = go(2);
    expect(slow.s.objects[slow.m]!.tapped).toBe(true);
    expect(slow.s.targetAsks).toHaveLength(0);
    const fast = go(3);
    expect(fast.s.objects[fast.m]!.tapped).toBe(false);
    const s = resolveAll(fast.s.targetAsks.length ? target(fast.s, fast.z) : fast.s);
    expect(s.players[0]!.library.at(-1)).toBe(fast.z);
  });

  it('Curiosity Crafter draws for each creature token that connects', () => {
    let s = board();
    give(s, 0, card('Curiosity Crafter'), 'battlefield');
    const [a, b, c] = [give(s, 0, bear('A'), 'battlefield', { token: true }), give(s, 0, bear('B'), 'battlefield', { token: true }), give(s, 0, bear('C'), 'battlefield')];
    const hand = s.players[0]!.hand.length;
    s = run(attack(s, [a, b, c], 1), (x) => x.step === 'main2');
    expect(s.players[0]!.hand).toHaveLength(hand + 2);
  });
});
