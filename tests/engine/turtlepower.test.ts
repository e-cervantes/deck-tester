import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, manaActions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Turtle Power! (Teenage Mutant Ninja Turtles Commander), compiled from the shipped card data.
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
const lands = (s: GameState, n = 12, who = 0) => giveLands(s, who, Array.from({ length: n }, (_, i): Color => ((['W', 'U', 'B', 'R', 'G'] as const)[i % 5] as Color)));
const board = (n = 12, setup = {}) => {
  const s = blankGame(setup);
  lands(s, n);
  return s;
};

const mutagens = (s: GameState, who = 0) => field(s, 'Mutagen', who).length;
const deathmark = (): CardDef => spell('Deathmark', 'instant', { generic: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] });
const wipe = (): CardDef => spell('Wipe', 'sorcery', { generic: 1 }, { effects: [{ k: 'wrath' }] });
const bolt = (n = 3): CardDef => spell('Bolt', 'instant', { generic: 1 }, { target: 'any', effects: [{ k: 'damage', n }] });
const vanilla = (name: string, p: number, t: number, type = 'Bear', mv = 2): CardDef => creature(name, p, t, { cost: { generic: mv }, typeLine: `Creature — ${type}` });
const put = (s: GameState, def: CardDef, who = 0, counters = 0) => {
  const id = give(s, who, def, 'battlefield');
  s.objects[id]!.counters = counters;
  return id;
};
const at = (s: GameState, id: number) => s.objects[id]!;
const chooseColor = (s: GameState, c: Color) => {
  const names = s.upToAsks[0]!.names!;
  return act(s, find(s, (a) => a.type === 'UpToChoice' && a.x === names.indexOf(c)));
};
const toEnd = (s: GameState) => run(s, (x) => x.active !== 0);
const passes = (s: GameState, n = 4) => {
  for (let k = 0; k < n; k++) s = act(s, { type: 'PassPriority' });
  return s;
};

describe('the Turtles and their partners', () => {
  it('the deck is fully supported', () => {
    const decks = JSON.parse(readFileSync('public/data/decks.json', 'utf8')) as unknown;
    expect(JSON.stringify(decks)).toContain('TurtlePower_TMC');
    for (const n of ['Heroes in a Half Shell', 'Leonardo, the Balance', 'Donatello, the Brains', 'Splinter, the Mentor', 'Raphael, the Muscle', 'Michelangelo, the Heart']) card(n);
  });

  it('Heroes in a Half Shell: one trigger per damaged player, counters only on the Mutants, Ninjas and Turtles that hit them', () => {
    let s = board();
    const h = put(s, card('Heroes in a Half Shell'));
    const ninja = put(s, vanilla('Shinobi', 1, 1, 'Human Ninja'));
    const b = put(s, bear());
    const far = put(s, vanilla('Mutt', 1, 1, 'Dog Mutant'));
    s = act(s, { type: 'PassMain' });
    for (const [id, target] of [[h, 1], [ninja, 1], [b, 1], [far, 2]] as const) s = act(s, { type: 'Attack', id, target });
    s = act(s, { type: 'DoneAttacking' });
    const hand = s.players[0]!.hand.length;
    s = run(s, (x) => x.step === 'main2');
    expect([h, ninja, b, far].map((id) => at(s, id).counters)).toEqual([1, 1, 0, 1]);
    expect(s.players[0]!.hand.length).toBe(hand + 2);
  });

  it('Leonardo: a token may put a counter on each creature, once each turn; saying no keeps it for later', () => {
    let s = board();
    const leo = put(s, card('Leonardo, the Balance'));
    const mk = spell('Make', 'instant', { generic: 1 }, { effects: [{ k: 'treasure', n: 1 }] });
    s = settleTo(start(s, give(s, 0, mk)));
    s = settleTo(say(s, 0));
    expect(at(s, leo).counters).toBe(0);
    s = settleTo(start(s, give(s, 0, mk)));
    s = settleTo(say(s, 1));
    expect(at(s, leo).counters).toBe(1);
    s = resolveAll(start(s, give(s, 0, mk)));
    expect(at(s, leo).counters).toBe(1);
  });

  it('Leonardo: five colours give menace, trample and lifelink', () => {
    let s = board();
    const leo = put(s, card('Leonardo, the Balance'));
    s = resolveAll(activate(s, leo));
    for (const k of ['menace', 'trample', 'lifelink'] as const) expect(hasKeyword(at(s, leo), k)).toBe(true);
  });

  it('Donatello: tokens come with one Mutagen, however many are created together', () => {
    let s = board();
    put(s, card('Donatello, the Brains'));
    s = cast(s, give(s, 0, spell('Horde', 'sorcery', { generic: 1 }, { effects: [{ k: 'token', n: 3, power: 1, toughness: 1, name: 'Rat', colors: ['B'] }] })));
    expect(field(s, 'Rat')).toHaveLength(3);
    expect(mutagens(s)).toBe(1);
    s = cast(s, give(s, 0, spell('Ooze', 'sorcery', { generic: 1 }, { effects: [{ k: 'mutagen', n: 1 }] })));
    expect(mutagens(s)).toBe(3);
  });

  it('Mutagen (111.10v): {1}, tap, sacrifice: a +1/+1 counter, only as a sorcery', () => {
    let s = board();
    const b = put(s, bear());
    s = cast(s, give(s, 0, spell('Ooze', 'sorcery', { generic: 1 }, { effects: [{ k: 'mutagen', n: 1 }] })));
    const m = field(s, 'Mutagen')[0]!;
    s = activate(s, m, (a) => a.target?.t === 'object' && a.target.id === b);
    expect(mutagens(s)).toBe(0);
    s = resolveAll(s);
    expect(at(s, b).counters).toBe(1);
    s = cast(s, give(s, 0, spell('Ooze', 'sorcery', { generic: 1 }, { effects: [{ k: 'mutagen', n: 1 }] })));
    s = act(s, { type: 'PassMain' });
    expect(can(s, 'Activate', field(s, 'Mutagen')[0]!)).toBe(false);
  });

  it('Splinter sees nontoken creatures leave with him, and his own leaving (603.10a)', () => {
    let s = board();
    put(s, card('Splinter, the Mentor'));
    put(s, bear());
    put(s, bear('Token Bear'));
    at(s, field(s, 'Token Bear')[0]!).isToken = true;
    s = cast(s, give(s, 0, wipe()));
    expect(mutagens(s)).toBe(2);
  });

  it('Rat King makes a Rat for a creature returned to hand, and turns a token into a card', () => {
    let s = board();
    const king = put(s, card('Rat King, Pale Piper'));
    const b = put(s, bear());
    s = cast(s, give(s, 0, spell('Boom', 'instant', { generic: 1 }, { target: 'creature', effects: [{ k: 'bounce' }] })), obj(b));
    expect(field(s, 'Rat')).toHaveLength(1);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(activate(s, king));
    expect(field(s, 'Rat')).toHaveLength(0);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(can(s, 'Activate', king)).toBe(false);
  });

  it('Tokka & Rahzar: a counter and a Treasure, once each turn', () => {
    let s = board();
    const tr = put(s, card('Tokka & Rahzar, Unsupervised'));
    const [a, b] = [put(s, bear('A')), put(s, bear('B'))];
    s = cast(s, give(s, 0, deathmark()), obj(a));
    s = cast(s, give(s, 0, deathmark()), obj(b));
    expect(at(s, tr).counters).toBe(1);
    expect(field(s, 'Treasure')).toHaveLength(1);
  });

  it('Raphael doubles damage from creatures with counters: combat after it is assigned, fights, and twice for two of him', () => {
    let s = board();
    put(s, card('Raphael, the Muscle'));
    const big = put(s, { ...vanilla('Rhino', 4, 4), keywords: ['trample'] }, 0, 1);
    const wall = put(s, vanilla('Wall', 0, 2), 1);
    const plain = put(s, bear());
    s = attack(s, [big, plain], 1, [[wall, big]]);
    s = run(s, (x) => x.step === 'main2');
    // 5 power: 2 to the blocker, 3 trample through, doubled to 6, plus the bear's 2.
    expect(s.players[1]!.life).toBe(40 - 6 - 2);

    s = board();
    put(s, card('Raphael, the Muscle'));
    put(s, { ...card('Raphael, the Muscle'), legendary: false });
    const c = put(s, bear(), 0, 1);
    const foe = put(s, vanilla('Titan', 0, 20), 1);
    const bite = give(s, 0, spell('Bite', 'sorcery', { generic: 1 }, { target: 'opponentCreature', effects: [{ k: 'bite' }] }));
    s = resolveAll(start(s, bite, (a) => a.with === c));
    expect(at(s, foe).damage).toBe(12);
    expect(at(s, c).counters).toBe(1);
  });

  it('Michelangelo: at the second main phase, only if you attacked', () => {
    let s = board();
    put(s, card('Michelangelo, the Heart'));
    const b = put(s, bear());
    let t = run(s, (x) => x.step === 'main2' && !x.stack.length);
    expect(field(t, 'Food')).toHaveLength(0);
    t = attack(s, [b], 1);
    t = run(t, (x) => x.step === 'main2' && x.targetAsks.length > 0);
    t = resolveAll(target(t, b));
    expect(at(t, b).counters).toBe(1);
    expect(field(t, 'Food')).toHaveLength(1);
  });
});

describe('creatures', () => {
  it('Endless Foot Assault: squad {1}{W} (702.157a) copies it; attacking makes a Ninja attacking each opponent', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W', 'W']);
    const id = give(s, 0, card('Endless Foot Assault'));
    const offer = legalActions(s).find((a) => a.type === 'Cast' && a.id === id) as { x?: number };
    expect(offer.x).toBeGreaterThanOrEqual(1);
    expect(xActions(s, 0).some((a) => a.type === 'Cast' && a.id === id && a.x === 0)).toBe(true);
    s = resolveAll(act(s, { type: 'Cast', id, x: 1 }));
    expect(field(s, 'Endless Foot Assault')).toHaveLength(2);
    const b = put(s, bear());
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: b, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    expect(field(s, 'Ninja')).toHaveLength(6);
    expect(s.combat!.attackers.filter((a) => a.id !== b).map((a) => a.target).sort()).toEqual([1, 1, 2, 2, 3, 3]);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players.map((p) => p.life)).toEqual([40, 36, 38, 38]);
  });

  it('a squad cast for 0 makes no trigger, and the squad still comes if the creature is gone', () => {
    let s = board();
    const id = give(s, 0, card('Roadkill Rodney'));
    let t = act(s, { type: 'Cast', id, x: 0 });
    t = passes(t);
    expect(t.stack).toHaveLength(0);
    expect(field(t, 'Roadkill Rodney')).toHaveLength(1);
    t = act(s, { type: 'Cast', id, x: 2 });
    t = passes(t);
    expect(t.stack).toHaveLength(1);
    t = start(t, give(t, 0, deathmark()), (a) => a.target?.t === 'object' && a.target.id === id);
    t = resolveAll(t);
    expect(field(t, 'Roadkill Rodney')).toHaveLength(2);
  });

  it('Roadkill Rodney makes a Mutagen when it hits a player', () => {
    let s = board();
    const r = put(s, card('Roadkill Rodney'));
    s = run(attack(s, [r], 1), (x) => x.step === 'main2');
    expect(mutagens(s)).toBe(1);
  });

  it("April O'Neil investigates for each Mutant, Ninja or Turtle", () => {
    let s = board();
    put(s, card("April O'Neil, Live on the Scene"));
    s = cast(s, give(s, 0, vanilla('Shinobi', 1, 1, 'Ninja')));
    s = cast(s, give(s, 0, bear()));
    expect(field(s, 'Clue')).toHaveLength(1);
  });

  it('Baxter gives flying to creatures with any counter, keyword counters too (122.1b)', () => {
    let s = board();
    const a = put(s, bear('A'), 0, 1);
    const b = put(s, bear('B'));
    const c = put(s, bear('C'));
    at(s, c).counterKeywords = ['trample'];
    s = cast(s, give(s, 0, card('Baxter, Fly in the Ointment')));
    expect([a, b, c].map((id) => hasKeyword(at(s, id), 'flying'))).toEqual([true, false, true]);
  });

  it('Irma becomes a copy of another creature, keeps her name and ability, and gets a counter; no target, just the counter', () => {
    let s = board();
    const irma = put(s, card('Irma, Part-Time Mutant'));
    const t0 = put(s, vanilla('Titan', 6, 6, 'Giant'));
    s = act(s, { type: 'PassMain' });
    let t = act(s, find(s, (a) => a.type === 'DeclineTarget'));
    t = resolveAll(t);
    expect(at(t, irma).def.name).toBe('Irma, Part-Time Mutant');
    expect(at(t, irma).counters).toBe(1);
    t = resolveAll(target(s, t0));
    expect(at(t, irma).def.name).toBe('Irma, Part-Time Mutant');
    expect(stats(t, irma)).toEqual([7, 7]);
    expect(at(t, irma).def.triggers).toHaveLength(1);
    // An illegal target: nothing happens at all.
    t = target(s, t0);
    t = start(t, give(t, 0, deathmark()), (a) => a.target?.t === 'object' && a.target.id === t0);
    t = resolveAll(t);
    expect(at(t, irma).counters).toBe(0);
  });

  it('Krang doubles triggers from drawing, his own second-card trigger too', () => {
    let s = board();
    const k = put(s, card('Krang, the All-Powerful'));
    const watcher = put(s, { ...bear('Watcher'), triggers: [{ on: 'youDraw', effects: [{ k: 'countersSelf', n: 1 }] }] });
    s = cast(s, give(s, 0, spell('Read', 'instant', { generic: 1 }, { effects: [{ k: 'draw', n: 2 }] })));
    expect(at(s, k).counters).toBe(2);
    expect(at(s, watcher).counters).toBe(4);
    s = cast(s, give(s, 0, spell('Gift', 'instant', { generic: 1 }, { target: 'player', effects: [{ k: 'draw', n: 2, who: 'target' }] })), seat(2));
    expect(at(s, k).counters).toBe(4);
  });

  it('Ray Fillet draws for each creature with a counter that hits', () => {
    let s = board();
    put(s, card('Ray Fillet, Wave Warrior'));
    const [a, b] = [put(s, bear('A'), 0, 1), put(s, bear('B'))];
    s = attack(s, [a, b], 1);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Bebop may draw X and lose X, X being his counters', () => {
    let s = board();
    const b = put(s, card('Bebop, Skull & Crossbones'), 0, 3);
    s = attack(s, [b], 1);
    s = run(s, (x) => asking(x));
    const no = run(say(s, 0), (x) => x.step === 'main2');
    expect([no.players[0]!.hand.length, no.players[0]!.life]).toEqual([0, 40]);
    const yes = run(say(s, 1), (x) => x.step === 'main2');
    expect([yes.players[0]!.hand.length, yes.players[0]!.life]).toEqual([3, 37]);
  });

  it('Dimension X Pizzasaur: two counters, then a second trigger destroys a creature within the counters you have (603.12)', () => {
    let s = board();
    const small = put(s, vanilla('Small', 1, 1, 'Bear', 2), 1);
    const big = put(s, vanilla('Big', 1, 1, 'Bear', 3), 1);
    const b = put(s, bear());
    s = start(s, give(s, 0, card('Dimension X Pizzasaur')));
    s = settleTo(s);
    s = settleTo(target(s, b));
    expect(at(s, b).counters).toBe(2);
    const offered = legalActions(s).flatMap((a) => (a.type === 'ChooseTarget' && a.target.t === 'object' ? [a.target.id] : []));
    expect(offered).toContain(small);
    expect(offered).not.toContain(big);
    expect(legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
    s = resolveAll(target(s, small));
    expect(s.players[1]!.graveyard).toContain(small);
  });

  it('Shredder: a copy attacks each other opponent, sacrificed at end of combat; a hit halves the life total, rounded up', () => {
    let s = board();
    const sh = put(s, card('Shredder, Shadow Master'));
    s.players[1]!.life = 25;
    s = attack(s, [sh], 1);
    expect(field(s, 'Shredder, Shadow Master')).toHaveLength(3);
    expect(s.combat!.attackers.map((a) => a.target).sort()).toEqual([1, 2, 3]);
    const p = stats(s, sh)[0];
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[1]!.life).toBe(Math.floor((25 - p) / 2));
    expect(s.players[2]!.life).toBe(Math.floor((40 - p) / 2));
    expect(field(s, 'Shredder, Shadow Master')).toEqual([sh]);
  });

  it('Shredder: Donatello adds a Mutagen that is tapped and goes at end of combat too', () => {
    let s = board();
    put(s, card('Donatello, the Brains'));
    const sh = put(s, card('Shredder, Shadow Master'));
    s = attack(s, [sh], 1);
    expect(mutagens(s)).toBe(1);
    expect(at(s, field(s, 'Mutagen')[0]!).tapped).toBe(true);
    s = run(s, (x) => x.step === 'main2');
    expect(mutagens(s)).toBe(0);
  });

  it('Casey Jones: his attack counter deals that much damage to an opponent, more with High Score', () => {
    let s = board();
    const c = put(s, card('Casey Jones, Back Alley Brute'));
    put(s, card('High Score'));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: c, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = run(s, (x) => x.targetAsks.length > 0);
    s = act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'player' && a.target.id === 2));
    s = resolveAll(s);
    expect(at(s, c).counters).toBe(2);
    expect(s.players[2]!.life).toBe(38);
  });

  it('Electric Seaweed: until end of turn each other death deals 1 to each non-Wall creature', () => {
    let s = board();
    const weed = give(s, 0, card('Electric Seaweed'));
    const one = put(s, vanilla('One', 1, 1), 1);
    const two = put(s, vanilla('Two', 2, 2), 1);
    const nine = put(s, vanilla('Nine', 9, 9), 2);
    const wall = put(s, vanilla('Fence', 0, 1, 'Wall'), 1);
    const x = put(s, bear());
    s = cast(s, weed);
    s = cast(s, give(s, 0, deathmark()), obj(x));
    // The bear dies: One dies (1 damage), then Two (2 damage) ...
    expect(field(s, 'One', 1)).not.toContain(one);
    expect(field(s, 'Two', 1)).not.toContain(two);
    expect(field(s, 'Fence', 1)).toEqual([wall]);
    expect(at(s, nine).damage).toBe(3);
  });

  it('Tempestra: sacrifices the chosen artifact for a hasty nonlegendary copy until the end step', () => {
    let s = board();
    const t = put(s, card('Tempestra, Dame of Games'));
    const r = put(s, rock('Rock'));
    const leo = put(s, card('Leonardo, the Balance'));
    s = resolveAll(activate(s, t, (a) => a.sac === r && a.target?.t === 'object' && a.target.id === leo));
    const copy = field(s, 'Leonardo, the Balance').find((id) => id !== leo)!;
    expect(hasKeyword(at(s, copy), 'haste')).toBe(true);
    expect(ids(s, 0, 'graveyard', 'Rock')).toEqual([r]);
    s = toEnd(s);
    expect(field(s, 'Leonardo, the Balance')).toEqual([leo]);
  });

  it('Leatherhead puts two counters on each creature; Big Mother Mouser doubles hers and leaves Robots', () => {
    let s = board();
    const l = put(s, card('Leatherhead, Iron Gator'));
    const m = put(s, card('Big Mother Mouser'), 0, 2);
    let t = attack(s, [l], 1);
    expect([at(t, l).counters, at(t, m).counters]).toEqual([2, 4]);
    t = attack(s, [m], 1);
    expect(at(t, m).counters).toBe(4);
    t = cast(t, give(t, 0, deathmark()), obj(m));
    expect(field(t, 'Robot')).toHaveLength(4);
  });

  it('Mole Module mills four and may put a permanent card from among them onto the battlefield', () => {
    let s = board();
    const m = put(s, card('Mole Module'));
    put(s, vanilla('Driver', 5, 5));
    const lib0 = s.players[0]!.library;
    const top = give(s, 0, vanilla('Buried', 5, 5), 'library');
    expect(lib0[lib0.length - 1]).toBe(top);
    if (can(s, 'Activate', m)) s = resolveAll(activate(s, m));
    s = attack(s, [m], 1);
    s = run(s, (x) => asking(x));
    expect(s.upToAsks[0]!.candidates).toHaveLength(4);
    const none = run(act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === undefined)), (x) => x.step === 'main2');
    expect(none.players[0]!.graveyard).toContain(top);
    s = run(choose(s, top), (x) => x.step === 'main2');
    expect(field(s, 'Buried')).toEqual([top]);
  });

  it('Biogenic Ooze grows each Ooze at your end step', () => {
    let s = board();
    s = cast(s, give(s, 0, card('Biogenic Ooze')));
    s = toEnd(s);
    for (const id of s.players[0]!.battlefield.filter((x) => /Ooze/.test(at(s, x).def.typeLine ?? ''))) expect(at(s, id).counters).toBe(1);
  });

  it('Vigor turns damage to your other creatures into counters, and shuffles away from any zone', () => {
    let s = board();
    const v = put(s, card('Vigor'));
    const b = put(s, bear());
    s = cast(s, give(s, 0, bolt(5)), obj(b));
    expect([at(s, b).damage, at(s, b).counters]).toEqual([0, 5]);
    s = cast(s, give(s, 0, bolt(5)), obj(v));
    expect(at(s, v).damage).toBe(5);
    s = cast(s, give(s, 0, deathmark()), obj(v));
    expect(s.players[0]!.library).toContain(v);
    // Milled from the library: the same.
    s = board();
    const w = give(s, 0, card('Vigor'), 'library');
    s = cast(s, give(s, 0, spell('Mill', 'sorcery', { generic: 1 }, { target: 'player', effects: [{ k: 'mill', n: 1 }] })), seat(0));
    expect(s.players[0]!.library).toContain(w);
    expect(s.players[0]!.graveyard).not.toContain(w);
  });

  it('Voracious Hydra: doubles its counters or fights; without a target only the counters', () => {
    let s = board();
    const id = give(s, 0, card('Voracious Hydra'));
    let t = resolveAll(act(s, { type: 'Cast', id, x: 3 }));
    expect(at(t, id).counters).toBe(6);
    const foe = put(s, vanilla('Foe', 2, 3), 1);
    t = settleTo(act(s, { type: 'Cast', id, x: 3 }));
    t = act(t, find(t, (a) => a.type === 'ChooseMode' && a.mode === 1));
    t = resolveAll(t);
    expect(t.players[1]!.graveyard).toContain(foe);
    expect([at(t, id).counters, at(t, id).damage]).toEqual([3, 2]);
  });

  it('Corpsejack Menace doubles counters, also its own, after High Score', () => {
    let s = board();
    const c = put(s, card('Corpsejack Menace'));
    const g = spell('Plus', 'instant', { generic: 1 }, { target: 'creature', effects: [{ k: 'counters', n: 1 }] });
    s = cast(s, give(s, 0, g), obj(c));
    expect(at(s, c).counters).toBe(2);
    put(s, card('High Score'));
    s = cast(s, give(s, 0, g), obj(c));
    expect(at(s, c).counters).toBe(6);
  });

  it("Lita: each option once a turn, chosen as each trigger goes on the stack (603.3c)", () => {
    let s = board();
    const l = put(s, card('Lita, Little Orphan Amphibian'));
    for (let k = 0; k < 4; k++) {
      s = settleTo(start(s, give(s, 0, vanilla(`N${k}`, 1, 1, 'Bear', 1))));
      if (k < 3) {
        expect(legalActions(s).filter((a) => a.type === 'ChooseMode')).toHaveLength(3 - k);
        s = resolveAll(act(s, find(s, (a) => a.type === 'ChooseMode' && a.mode === k)));
      } else expect(asking(s) || s.stack.length).toBeFalsy();
    }
    expect(at(s, l).counters).toBe(1);
    expect(field(s, 'Food')).toHaveLength(1);
    s = run(s, (x) => x.active === 0 && x.turn > 4 && x.step === 'main1' && !x.window && !x.stack.length && !asking(x));
    giveLands(s, 0, ['G']);
    s = settleTo(start(s, give(s, 0, vanilla('Later', 1, 1, 'Bear', 1))));
    expect(legalActions(s).filter((a) => a.type === 'ChooseMode')).toHaveLength(3);
  });

  it('Lita: two creatures at once can not take the same option', () => {
    let s = board();
    const l = put(s, card('Lita, Little Orphan Amphibian'));
    s = settleTo(start(s, give(s, 0, spell('Two', 'sorcery', { generic: 1 }, { effects: [{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Rat', colors: [] }] }))));
    s = act(s, find(s, (a) => a.type === 'ChooseMode' && a.mode === 0));
    expect(legalActions(s).filter((a) => a.type === 'ChooseMode').map((a) => (a as { mode: number }).mode)).not.toContain(0);
    s = resolveAll(act(s, find(s, (a) => a.type === 'ChooseMode' && a.mode === 1)));
    expect(at(s, l).counters).toBe(1);
    expect(field(s, 'Food')).toHaveLength(1);
  });

  it('Mona Lisa taps for X mana of one colour, X being her power', () => {
    let s = blankGame();
    const m = put(s, card('Mona Lisa, Science Geek'), 0, 2);
    const p = stats(s, m)[0];
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === m && a.color === 'R') ?? manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === m)!);
    expect(Object.values(s.players[0]!.pool!.mana).reduce((a, b) => a + (b ?? 0), 0)).toBe(p);
  });
});

describe('spells', () => {
  it('Continue? returns up to four creature cards that died this turn, not ones that got there another way', () => {
    let s = board();
    const old = give(s, 0, bear('Old'), 'graveyard');
    const dead = Array.from({ length: 3 }, (_, k) => put(s, bear(`D${k}`)));
    s = cast(s, give(s, 0, wipe()));
    s = start(s, give(s, 0, card('Continue?')));
    expect(picks(s)).not.toContain(old);
    s = pick(s, dead[0]);
    s = pick(s, dead[2]);
    s = pick(s, undefined);
    s = resolveAll(s);
    expect(dead.map((id) => s.players[0]!.battlefield.includes(id))).toEqual([true, false, true]);
  });

  it('Here Comes a New Hero!: X cards and a token of up to one creature with mana value X or less', () => {
    let s = board();
    const two = put(s, vanilla('Two', 2, 2, 'Bear', 2), 1);
    const five = put(s, vanilla('Five', 5, 5, 'Bear', 5), 1);
    const id = give(s, 0, card('Here Comes a New Hero!'));
    s = act(s, { type: 'Cast', id, target: seat(0), x: 2 });
    expect(picks(s)).toContain(two);
    expect(picks(s)).not.toContain(five);
    const hand = s.players[0]!.hand.length;
    const t = resolveAll(pick(s, two));
    expect(t.players[0]!.hand.length).toBe(hand + 2);
    expect(field(t, 'Two')).toHaveLength(1);
    expect(field(resolveAll(pick(s, undefined)), 'Two')).toHaveLength(0);
  });

  it('Game Over costs {2} less when a player has half their starting life or less', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const id = give(s, 0, card('Game Over'));
    expect(can(s, 'Cast', id)).toBe(false);
    s.players[2]!.life = 20;
    expect(can(s, 'Cast', id)).toBe(true);
    s = cast(s, id);
    expect(s.players[0]!.graveyard).toContain(id);
  });

  it("Swift Demise destroys each creature you don't control that was dealt damage this turn", () => {
    let s = board();
    const [a, b, c, mine] = [put(s, vanilla('A', 5, 5), 1), put(s, vanilla('B', 5, 5), 2), put(s, vanilla('C', 5, 5), 2), put(s, vanilla('M', 5, 5))];
    s = cast(s, give(s, 0, bolt(1)), obj(b));
    s = cast(s, give(s, 0, bolt(1)), obj(mine));
    s = cast(s, give(s, 0, card('Swift Demise')), obj(a));
    expect([a, b, c, mine].map((id) => s.players.some((p) => p.battlefield.includes(id)))).toEqual([false, false, true, true]);
  });

  it("Fast Forward goads your opponents' creatures", () => {
    let s = board();
    const [a, mine] = [put(s, bear(), 1), put(s, bear())];
    s = cast(s, give(s, 0, card('Fast Forward')));
    expect(at(s, a).goaded).toBeTruthy();
    expect(at(s, mine).goaded).toBeFalsy();
  });

  it('Shellshock: up to one creature of each opponent, a Mutagen for each one dealt damage', () => {
    let s = board();
    const a = put(s, vanilla('A', 2, 2), 1);
    const b = put(s, vanilla('B', 2, 2), 2);
    const c = put(s, { ...vanilla('C', 2, 9), triggers: [] }, 3);
    at(s, c).shield = 1;
    const id = give(s, 0, card('Shellshock'));
    s = act(s, { type: 'Cast', id, x: 3 });
    expect(picks(s)).toContain(a);
    // Leaving out one opponent's creature doesn't end the choice.
    s = pick(s, undefined);
    expect(picks(s)).toContain(b);
    s = pick(s, b);
    s = resolveAll(pick(s, c));
    expect(field(s, 'A', 1)).toEqual([a]);
    expect(s.players[2]!.graveyard).toContain(b);
    // The shield counter prevented C's damage.
    expect(mutagens(s)).toBe(1);
  });

  it('Special Move: Foot Toss deals its power to any other target and sacrifices it, together with Jump Kick', () => {
    let s = board();
    const r = put(s, rock('Rock'), 1);
    const mine = put(s, vanilla('Thrown', 4, 4));
    const id = give(s, 0, card('Special Move'));
    const casts = legalActions(s).filter((a) => a.type === 'Cast' && a.id === id);
    expect(new Set(casts.map((a) => (a as { mode?: number }).mode))).toEqual(new Set([1])); // no attacking creature: Jump Kick and Foot Toss
    s = act(s, casts.find((a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === r)!);
    s = pick(s, mine);
    expect(picks(s)).not.toContain(mine);
    s = resolveAll(pick(s, -(2 + 1)));
    expect(s.players[1]!.graveyard).toContain(r);
    expect(s.players[0]!.graveyard).toContain(mine);
    expect(s.players[2]!.life).toBe(36);
  });

  it('Special Move: Dash Attack and Foot Toss may use the same creature, which grows first', () => {
    let s = board();
    const mine = put(s, vanilla('Runner', 2, 2));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: mine, target: 1 });
    const id = give(s, 0, card('Special Move'));
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === id && a.mode === 2));
    s = pick(s, mine);
    s = resolveAll(pick(s, -(3 + 1)));
    expect(s.players[3]!.life).toBe(36);
  });

  it('Super Combo: replicate {2} (702.56a) copies it for each time paid', () => {
    let s = board();
    put(s, vanilla('Fist', 3, 3));
    const foe = put(s, vanilla('Foe', 0, 9), 1);
    const id = give(s, 0, card('Super Combo'));
    s = act(s, find({ ...s }, (a) => a.type === 'Cast' && a.id === id && a.x !== undefined && a.x >= 2) && { ...(find(s, (a) => a.type === 'Cast' && a.id === id) as Action & { type: 'Cast' }), x: 2 });
    s = resolveAll(s);
    expect(at(s, foe).damage || s.players[1]!.graveyard.length).toBeTruthy();
    expect(s.players[1]!.graveyard).toContain(foe);
  });

  it('Double Jump: a flying counter that stays, 5/5 until end of turn; fused with Flying Kick it bites with 5 (702.102d)', () => {
    let s = board();
    const b = put(s, bear());
    const foe = put(s, vanilla('Foe', 1, 5), 1);
    const id = give(s, 0, card('Double Jump // Flying Kick'));
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && !!a.fuse)));
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(stats(s, b)).toEqual([5, 5]);
    s = toEnd(s);
    expect(stats(s, b)).toEqual([2, 2]);
    expect(hasKeyword(at(s, b), 'flying')).toBe(true);
  });

  it('Wave Goodbye returns only creatures without a +1/+1 counter', () => {
    let s = board();
    const [a, b, c] = [put(s, bear('A'), 0, 1), put(s, bear('B')), put(s, bear('C'), 1)];
    s = cast(s, give(s, 0, card('Wave Goodbye')));
    expect(s.players[0]!.battlefield).toContain(a);
    expect(s.players[0]!.hand).toContain(b);
    expect(s.players[1]!.hand).toContain(c);
  });

  it("Assassin's Trophy: its controller may search for a basic land, even if it is indestructible", () => {
    let s = board();
    const a = put(s, { ...bear(), keywords: ['indestructible'] }, 1);
    const id = give(s, 0, card("Assassin's Trophy"));
    expect(legalActions(s).some((x) => x.type === 'Cast' && x.id === id && x.target?.t === 'object' && at(s, x.target.id).owner === 0)).toBe(false);
    s = settleTo(start(s, id, (x) => x.target?.t === 'object' && x.target.id === a));
    expect(s.searchAsks[0]!.player).toBe(1);
    const n = s.players[1]!.battlefield.length;
    s = resolveAll(s);
    expect(s.players[1]!.battlefield.length).toBe(n + 1);
    expect(at(s, s.players[1]!.battlefield[n]!).tapped).toBe(false);
  });

  it('Lessons from Life: three cards, then a land from your hand may enter tapped', () => {
    let s = board();
    s = settleTo(start(s, give(s, 0, card('Lessons from Life'))));
    expect(s.players[0]!.hand).toHaveLength(3);
    const n = s.players[0]!.battlefield.length;
    s = resolveAll(s);
    expect(s.players[0]!.battlefield.length).toBe(n + 1);
    expect(at(s, s.players[0]!.battlefield[n]!).tapped).toBe(true);
  });
});

describe('targets of older spells', () => {
  it('Feed the Swarm, Putrefy and Annihilate target only what they say (115.1a)', () => {
    const s = board();
    const [mine, theirs] = [put(s, bear('Mine')), put(s, bear('Theirs'), 1)];
    const black = put(s, { ...bear('Black'), cost: { generic: 1, B: 1 }, colors: ['B'] } as CardDef, 1);
    const stone = put(s, rock('Stone'), 1);
    const land = s.players[0]!.battlefield.find((id) => at(s, id).def.type === 'land')!;
    const targets = (name: string) => {
      const id = give(s, 0, card(name));
      return legalActions(s).flatMap((a) => (a.type === 'Cast' && a.id === id && a.target?.t === 'object' ? [a.target.id] : []));
    };
    expect(targets('Feed the Swarm').sort()).toEqual([theirs, black].sort());
    const putrefy = targets('Putrefy');
    expect(putrefy).toContain(stone);
    expect(putrefy).toContain(mine);
    expect(putrefy).not.toContain(land);
    expect(targets('Annihilate')).not.toContain(black);
  });
});

describe('artifacts, enchantments and lands', () => {
  it('Foot Chopper comes with a Ninja; its hit may be traded for cards equal to its power', () => {
    let s = board();
    s = cast(s, give(s, 0, card('Foot Chopper')));
    const ninja = field(s, 'Ninja')[0]!;
    expect(at(s, field(s, 'Foot Chopper')[0]!).attachedTo).toBe(ninja);
    at(s, ninja).summoningSick = false;
    const p = stats(s, ninja)[0];
    s = attack(s, [ninja], 1);
    s = run(s, (x) => asking(x));
    const keep = run(say(s, 0), (x) => x.step === 'main2');
    expect(field(keep, 'Ninja')).toHaveLength(1);
    s = run(say(s, 1), (x) => x.step === 'main2');
    expect(field(s, 'Ninja')).toHaveLength(0);
    expect(s.players[0]!.hand).toHaveLength(p);
  });

  it('High Score: an extra counter, and a card at the end step for a creature with the greatest power', () => {
    let s = board();
    put(s, card('High Score'));
    let t = toEnd(s);
    expect(t.players[0]!.hand).toHaveLength(0);
    put(s, bear());
    t = toEnd(s);
    expect(t.players[0]!.hand).toHaveLength(1);
    put(s, vanilla('Big', 5, 5), 2);
    t = toEnd(s);
    expect(t.players[0]!.hand).toHaveLength(0);
  });

  it('Level Up: a counter, doubled whenever it attacks, and a card at 10 power', () => {
    let s = board();
    const b = put(s, vanilla('Hero', 4, 4), 0, 2);
    s = cast(s, give(s, 0, card('Level Up')), obj(b));
    expect(at(s, b).counters).toBe(3);
    s = attack(s, [b], 1);
    expect(at(s, b).counters).toBe(6);
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('Ninja Pizza: a Food each second main phase, and Foods pay for spells, but after lands', () => {
    let s = blankGame();
    put(s, card('Ninja Pizza'));
    s = run(s, (x) => x.step === 'main2' && !x.stack.length);
    expect(field(s, 'Food')).toHaveLength(1);
    giveLands(s, 0, ['R']);
    let t = cast(s, give(s, 0, zap(1)));
    expect(field(t, 'Food')).toHaveLength(1);
    t = cast(t, give(t, 0, spell('Blue', 'instant', { generic: 0, G: 1 }, { effects: [{ k: 'gain', n: 1 }] })));
    expect(field(t, 'Food')).toHaveLength(0);
  });

  it('Arcade Cabinet: counters on up to four creatures; a token doubles every kind of counter', () => {
    let s = board();
    const cs = Array.from({ length: 5 }, (_, k) => put(s, bear(`C${k}`)));
    s = cast(s, give(s, 0, card('Arcade Cabinet')));
    expect(cs.map((id) => at(s, id).counters).reduce((a, b) => a + b, 0)).toBe(4);
    const cab = field(s, 'Arcade Cabinet')[0]!;
    expect(can(s, 'Activate', cab)).toBe(false);
    s = cast(s, give(s, 0, spell('Make', 'instant', { generic: 1 }, { effects: [{ k: 'food', n: 1 }] })));
    at(s, cs[0]!).shield = 1;
    at(s, cs[0]!).counters = 3;
    s = resolveAll(activate(s, cab, (a) => a.target?.t === 'object' && a.target.id === cs[0]));
    expect([at(s, cs[0]!).counters, at(s, cs[0]!).shield]).toEqual([6, 2]);
    expect(field(s, 'Food')).toHaveLength(0);
  });

  it('Coin of Mastery: a counter for each mana from artifacts spent on a creature, hand-tapped mana too', () => {
    let s = blankGame();
    put(s, card('Coin of Mastery'));
    put(s, card('Sol Ring'));
    giveLands(s, 0, ['G']);
    let t = cast(s, give(s, 0, bear('Three', 3)));
    expect(at(t, field(t, 'Three')[0]!).counters).toBe(2);
    // Only one of the Sol Ring's two mana is spent.
    t = cast(s, give(s, 0, bear('One', 1)));
    const ring = field(t, 'Sol Ring')[0]!;
    expect(at(t, field(t, 'One')[0]!).counters).toBe(at(t, ring).tapped ? 1 : 0);
    t = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === ring)!);
    t = cast(t, give(t, 0, bear('Pool', 2)));
    expect(at(t, field(t, 'Pool')[0]!).counters).toBe(2);
  });

  it('Exploding Barrel: a pressure counter for each tap; {8} less one each: 20 damage', () => {
    let s = board(8);
    const b = put(s, card('Exploding Barrel'));
    const foe = put(s, vanilla('Foe', 5, 19), 1);
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === b)!);
    expect(at(s, b).charge).toBe(1);
    at(s, b).tapped = false;
    at(s, b).charge = 3;
    s = resolveAll(activate(s, b, (a) => a.target?.t === 'object' && a.target.id === foe));
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(s.players[0]!.battlefield.filter((id) => at(s, id).tapped)).toHaveLength(4); // {5}: four lands and the mana already in the pool
  });

  it('Everything Pizza: a different target for each part', () => {
    let s = board();
    const p = put(s, card('Everything Pizza'));
    const b = put(s, bear());
    for (const q of [1, 2, 3]) give(s, q, zap());
    s = activate(s, p, (a) => a.target?.t === 'player' && a.target.id === 0);
    s = pick(s, -(2 + 1));
    s = resolveAll(pick(s, b));
    expect([s.players[0]!.life, s.players[0]!.hand.length]).toEqual([43, 1]);
    expect(s.players.slice(1).map((q) => q.hand.length)).toEqual([0, 0, 0]);
    expect(s.players[2]!.life).toBe(37);
    expect(at(s, b).counters).toBe(3);
  });

  it('Thriving lands: tapped, a colour other than their own, then either colour', () => {
    let s = blankGame();
    const id = give(s, 0, card('Thriving Grove'));
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === id));
    expect(at(s, id).tapped).toBe(true);
    expect(s.upToAsks[0]!.names).toEqual(['W', 'U', 'B', 'R']);
    s = chooseColor(s, 'R');
    at(s, id).tapped = false;
    expect(manaActions(s, 0).flatMap((a) => (a.type === 'TapMana' ? [a.color] : [])).sort()).toEqual(['G', 'R']);
  });

  it('Big Apple, 3 a.m.: a Rat for each opponent', () => {
    let s = board();
    const id = put(s, card('Big Apple, 3 a.m.'));
    s = resolveAll(activate(s, id));
    expect(field(s, 'Rat')).toHaveLength(3);
  });

  it('City of Brass deals 1 damage whenever it becomes tapped', () => {
    let s = blankGame({ commanders: [vanilla('Boss', 1, 1), undefined, undefined, undefined] });
    const id = put(s, card('City of Brass'));
    s.players[0]!.identity = ['R'];
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === id)!);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(39);
  });

  it('Hidden Hideout, Escape Tunnel and Turtle Lair target only what they say', () => {
    let s = board();
    const plain = put(s, bear('Plain'));
    const countered = put(s, bear('Countered'), 0, 1);
    const big = put(s, vanilla('Big', 5, 5, 'Turtle'));
    const targets = (id: number) => legalActions(s).flatMap((a) => (a.type === 'Activate' && a.id === id && a.target?.t === 'object' ? [a.target.id] : []));
    expect(targets(put(s, card('Hidden Hideout')))).toEqual([countered]);
    expect(targets(put(s, card('Escape Tunnel')))).toEqual([plain]);
    expect(targets(put(s, card('Turtle Lair')))).toEqual([big]);
  });

  it("Turtle Lair's coloured mana pays only for Ninja and Turtle spells", () => {
    const s = blankGame();
    put(s, card('Turtle Lair'));
    s.players[0]!.identity = ['U'];
    const t = give(s, 0, creature('Tortoise', 1, 1, { cost: { generic: 0, U: 1 }, typeLine: 'Creature — Turtle' }));
    const f = give(s, 0, creature('Fish', 1, 1, { cost: { generic: 0, U: 1 }, typeLine: 'Creature — Fish' }));
    expect(can(s, 'Cast', t)).toBe(true);
    expect(can(s, 'Cast', f)).toBe(false);
  });
});
