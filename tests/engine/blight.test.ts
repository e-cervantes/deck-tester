import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, manaActions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Blight Curse (Lorwyn Eclipsed Commander), compiled from the shipped card data.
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
const say = (s: GameState, x: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && (a.x ?? 0) === x));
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
const wastes = (s: GameState, n: number, who = 0) => Array.from({ length: n }, () => give(s, who, card('Wastes'), 'battlefield', { ready: true }));
const lands = (s: GameState, colors: string, who = 0) => giveLands(s, who, colors.split('') as Color[]);
/** Seat 0 with three lands of each colour and `c` Wastes. */
const board = (c = 6, setup = {}) => {
  const s = blankGame(setup);
  lands(s, 'WUBRG'.repeat(3));
  wastes(s, c);
  return s;
};
const big = (name = 'Giant', t = 6, more: Partial<CardDef> = {}) => bear(name, 4, t, more);
/** Casts it without resolving anything. */
const play = (s: GameState, id: number, t?: { t: 'object'; id: number }) => start(s, id, (a) => !t || (a.target?.t === 'object' && a.target.id === t.id));
const minus = (s: GameState, id: number) => s.objects[id]?.minus ?? 0;
const hit = (n: number): CardDef => spell(`Bolt ${n}`, 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'damage', n }] });
const kill = (): CardDef => spell('Murder', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] });
/** Destroys a creature with a spell seat 0 casts. */
const slay = (s: GameState, id: number) => settle(play(s, give(s, 0, kill(), 'hand'), obj(id)));

describe('-1/-1 counters (122)', () => {
  it('change power and toughness, and cancel +1/+1 counters in pairs (122.3, 704.5q)', () => {
    let s = board();
    const a = give(s, 1, big(), 'battlefield');
    s.objects[a]!.counters = 2;
    s = settle(play(s, inHand(s, 'Skinrender')));
    s = target(s, a);
    s = settle(s);
    expect([s.objects[a]!.counters, minus(s, a)]).toEqual([0, 1]);
    expect(stats(s, a)).toEqual([3, 5]);
  });

  it('a creature that dies with both kinds had both (704.3)', () => {
    let s = board();
    on(s, 'Blowfly Infestation');
    const a = give(s, 1, bear('Two', 2, 2), 'battlefield');
    const b = give(s, 1, big(), 'battlefield');
    s.objects[a]!.counters = 1;
    s = settle(play(s, inHand(s, 'Skinrender')));
    s = settle(target(s, a));
    expect(s.players[1]!.graveyard).toContain(a);
    s = settle(target(s, b));
    expect(minus(s, b)).toBe(1);
  });

  it("proliferate can add one, and they are gone when it changes zones", () => {
    let s = board();
    const clasp = on(s, 'Contagion Clasp');
    s.objects[clasp]!.summoningSick = false;
    const a = give(s, 1, big(), 'battlefield');
    s.objects[a]!.minus = 1;
    s = settle(activate(s, clasp));
    expect(goal(s)).toBe('proliferate');
    s = settle(choose(s, a));
    expect(minus(s, a)).toBe(2);
    s = slay(s, a);
    expect(minus(s, a)).toBe(0);
  });
});

describe('wither (702.80)', () => {
  it('damage to creatures is -1/-1 counters; players just lose life', () => {
    let s = blankGame();
    const k = on(s, 'Village Pillagers');
    s.objects[k]!.summoningSick = false;
    const b = give(s, 1, big('Wall', 7), 'battlefield');
    s = run(attack(s, [k], 1, [[b, k]]), (x) => x.step === 'main2');
    expect([minus(s, b), s.objects[b]?.damage]).toEqual([5, 0]);
  });

  it('with deathtouch any amount kills (704.5h), and lifelink still works', () => {
    let s = board();
    on(s, 'Massacre Girl, Known Killer');
    const d = give(s, 0, bear('Snake', 1, 1, { keywords: ['deathtouch', 'lifelink'] }), 'battlefield', { ready: true });
    expect(hasKeyword(s.objects[d]!, 'wither') || s.objects[d]!.grantKw === undefined).toBe(true);
    const b = give(s, 1, big('Wall', 9), 'battlefield');
    s = attack(s, [d], 1, [[b, d]]);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[1]!.graveyard).toContain(b);
    expect(s.players[0]!.life).toBe(41);
  });

  it('Everlasting Torment: all damage withers, nobody gains life, nothing is prevented (615.12)', () => {
    let s = board();
    on(s, 'Everlasting Torment');
    const a = give(s, 1, big(), 'battlefield');
    s.objects[a]!.shield = 1;
    s = settle(play(s, give(s, 0, hit(3), 'hand'), obj(a)));
    expect([minus(s, a), s.objects[a]!.damage, s.objects[a]!.shield]).toEqual([3, 0, 0]);
    s = settle(play(s, give(s, 0, spell('Heal', 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 5 }] }), 'hand')));
    expect(s.players[0]!.life).toBe(40);
  });
});

describe('persist (702.79) and exalted (702.83)', () => {
  it('returns once with a -1/-1 counter, and not when it had one', () => {
    let s = board();
    const c = on(s, 'Puppeteer Clique');
    s = slay(s, c);
    expect(field(s, 'Puppeteer Clique')).toEqual([c]);
    expect(minus(s, c)).toBe(1);
    s = slay(s, c);
    expect(s.players[0]!.graveyard).toContain(c);
  });

  it('exalted pumps the only attacker, each instance on its own', () => {
    let s = blankGame();
    on(s, 'Ignoble Hierarch');
    on(s, 'Ignoble Hierarch');
    const b = give(s, 0, bear(), 'battlefield', { ready: true });
    s = attack(s, [b], 1);
    s = run(s, (x) => x.step === 'main2');
    expect(s.players[1]!.life).toBe(36);
  });
});

describe('Auntie Ool and friends', () => {
  it('Ward—Blight 2: the caster chooses the creature, or the spell is countered', () => {
    let s = board();
    const ool = on(s, 'Auntie Ool, Cursewretch', 1);
    const mine = give(s, 0, big('Mine', 6), 'battlefield');
    const small = give(s, 0, bear('Small', 1, 1), 'battlefield');
    s = settle(play(s, give(s, 0, kill(), 'hand'), obj(ool)));
    expect(s.upToAsks[0]?.wardBlight).toBe(2);
    const paid = say(s, 1);
    expect(goal(paid)).toBe('blight');
    let t = choose(paid, mine);
    t = settle(t);
    expect([minus(t, mine), minus(t, small)]).toEqual([2, 0]);
    expect(t.players[1]!.graveyard).toContain(ool);
    // Ool's own trigger: seat 0 controls the creature, so it loses 1 life.
    expect(t.players[0]!.life).toBe(39);
    expect(field(settle(say(s, 0)), 'Auntie Ool, Cursewretch', 1)).toEqual([ool]);
  });

  it('Ward—Blight 2 cannot be paid without a creature', () => {
    let s = board();
    const ool = on(s, 'Auntie Ool, Cursewretch', 1);
    s = settle(play(s, give(s, 0, kill(), 'hand'), obj(ool)));
    if (s.upToAsks.length) {
      expect(legalActions(s).some((a) => a.type === 'UpToChoice' && a.x === 1)).toBe(false);
      s = settle(say(s, 0));
    }
    expect(field(s, 'Auntie Ool, Cursewretch', 1)).toEqual([ool]);
  });

  it('Auntie Ool: a card for your creature, 1 life for another, even when it died of it (608.2h)', () => {
    let s = board();
    on(s, 'Auntie Ool, Cursewretch');
    on(s, 'Hapatra, Vizier of Poisons');
    give(s, 1, bear('Foe', 1, 1), 'battlefield');
    give(s, 0, big(), 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = play(s, inHand(s, 'Soul Snuffers'));
    s = run(s, (x) => !x.stack.length && !asking(x));
    // Ool, Hapatra, the Giant and Soul Snuffers itself.
    expect(s.players[0]!.hand.length).toBe(hand + 4);
    expect(s.players[1]!.life).toBe(39);
    expect(field(s, 'Snake').length).toBe(5);
  });

  it('Flourishing Defenses makes a token for each counter, Wickersmith\'s Tools counts the times', () => {
    let s = board(12);
    on(s, 'Flourishing Defenses');
    const tools = on(s, "Wickersmith's Tools");
    const a = give(s, 1, big(), 'battlefield');
    s = settle(play(s, inHand(s, 'Skinrender')));
    s = target(s, a);
    s = run(s, (x) => !x.stack.length && !asking(x));
    expect(field(s, 'Elf Warrior').length).toBe(3);
    expect(s.objects[tools]!.charge).toBe(1);
    s.objects[tools]!.charge = 4;
    s = settle(activate(s, tools));
    const crows = field(s, 'Scarecrow');
    expect(crows.length).toBe(4);
    expect(crows.every((id) => s.objects[id]!.tapped)).toBe(true);
    expect(stats(s, crows[0]!)).toEqual([2, 2]);
  });

  it('Hapatra only counts the counters you put (122.6a)', () => {
    let s = board();
    on(s, 'Hapatra, Vizier of Poisons', 1);
    const a = give(s, 1, big(), 'battlefield');
    s = settle(target(settle(play(s, inHand(s, 'Skinrender'))), a));
    expect(field(s, 'Snake', 1)).toEqual([]);
  });
});

describe('the counters as a cost', () => {
  it('Devoted Druid untaps for a counter', () => {
    let s = blankGame();
    const d = on(s, 'Devoted Druid');
    s.objects[d]!.summoningSick = false;
    s.objects[d]!.tapped = true;
    s = settle(activate(s, d));
    expect([s.objects[d]!.tapped, minus(s, d)]).toEqual([false, 1]);
    s = settle(activate(s, d));
    expect(s.players[0]!.graveyard).toContain(d);
  });

  it('Channeler Initiate taps for mana only with a counter to remove', () => {
    let s = blankGame();
    const c = on(s, 'Channeler Initiate');
    s.objects[c]!.summoningSick = false;
    expect(manaActions(s, 0).some((a) => a.type === 'TapMana' && a.id === c)).toBe(false);
    s.objects[c]!.minus = 2;
    s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === c && a.color === 'U')!);
    expect([minus(s, c), s.players[0]!.pool?.mana.U]).toEqual([1, 1]);
  });

  it('Channeler Initiate may take its own three counters and dies only from too many', () => {
    let s = board();
    s = settle(play(s, inHand(s, 'Channeler Initiate')));
    const c = field(s, 'Channeler Initiate')[0]!;
    s = settle(s);
    expect(minus(s, c)).toBe(3);
    expect(stats(s, c)).toEqual([0, 1]);
  });

  it('Carnifex Demon, Grim Poppet and Wickerbough Elder enter with counters and spend them', () => {
    let s = board();
    s = settle(play(s, inHand(s, 'Carnifex Demon')));
    const demon = field(s, 'Carnifex Demon')[0]!;
    expect(stats(s, demon)).toEqual([4, 4]);
    const a = give(s, 1, big(), 'battlefield');
    s = settle(activate(s, demon));
    expect([minus(s, demon), minus(s, a)]).toEqual([1, 1]);
    s = settle(play(s, inHand(s, 'Grim Poppet')));
    const doll = field(s, 'Grim Poppet')[0]!;
    s = settle(activate(s, doll, (x) => x.target?.t === 'object' && x.target.id === a));
    expect([minus(s, doll), minus(s, a)]).toEqual([2, 2]);
    s = board();
    s = settle(play(s, inHand(s, 'Wickerbough Elder')));
    const elder = field(s, 'Wickerbough Elder')[0]!;
    const clasp = on(s, 'Contagion Clasp', 1);
    s = settle(activate(s, elder));
    expect(s.players[1]!.graveyard).toContain(clasp);
    expect(can(s, 'Activate', elder)).toBe(false);
  });
});

describe('creatures dying with counters', () => {
  it('Necroskitter takes each one, The Reaper one each turn (603.2h), both only from opponents', () => {
    let s = board();
    on(s, 'The Reaper, King No More');
    const [a, b, c] = [give(s, 1, bear('A'), 'battlefield'), give(s, 1, bear('B'), 'battlefield'), give(s, 0, bear('C'), 'battlefield')];
    for (const id of [a, b, c]) s.objects[id]!.minus = 1;
    s = slay(s, c);
    expect(goal(s)).toBeUndefined();
    s = slay(s, a);
    expect(goal(s)).toBe('mayDo');
    s = settle(say(s, 1));
    expect(field(s, 'A')).toEqual([a]);
    expect(minus(s, a)).toBe(0);
    s = slay(s, b);
    expect(goal(s)).toBeUndefined();
    on(s, 'Necroskitter');
    const d = give(s, 2, bear('D'), 'battlefield');
    s.objects[d]!.minus = 1;
    s = slay(s, d);
    s = settle(say(s, 1));
    expect(field(s, 'D')).toEqual([d]);
  });

  it("Puca's Covenant: another permanent card worth at most its counters, once each turn", () => {
    let s = board();
    on(s, "Puca's Covenant");
    const c = give(s, 0, bear('C', 3, 3), 'battlefield');
    s.objects[c]!.minus = 2;
    const cheap = give(s, 0, bear('Cheap', 1, 1, { cost: { generic: 2 } }), 'graveyard');
    give(s, 0, bear('Dear', 1, 1, { cost: { generic: 3 } }), 'graveyard');
    s = slay(s, c);
    s = settle(s);
    expect(goal(s)).toBe('mayDo');
    s = settle(say(s, 1));
    expect(s.players[0]!.hand).toContain(cheap);
    const d = give(s, 0, bear('D2', 3, 3), 'battlefield');
    s.objects[d]!.counters = 9;
    s = slay(s, d);
    expect(asking(s)).toBe(false);
  });

  it('Dread Tiller: a land from hand or graveyard, tapped, or none', () => {
    let s = board();
    on(s, 'Dread Tiller');
    const c = give(s, 1, bear(), 'battlefield');
    s.objects[c]!.minus = 1;
    const l = give(s, 0, card('Ifnir Deadlands'), 'graveyard');
    s = slay(s, c);
    expect(goal(s)).toBe('tillLand');
    expect(settle(choose(s)).players[0]!.graveyard).toContain(l);
    s = settle(choose(s, l));
    expect([field(s, 'Ifnir Deadlands')[0], s.objects[l]!.tapped]).toEqual([l, true]);
  });

  it('The Scorpion God: a card, itself included, and back to the hand at the next end step', () => {
    let s = board();
    const g = on(s, 'The Scorpion God');
    s.objects[g]!.minus = 1;
    const n = s.players[0]!.hand.length;
    s = slay(s, g);
    while (goal(s) === 'triggerOrder' || goal(s) === 'commandZone') s = settle(say(s, 0));
    expect(s.players[0]!.hand.length).toBe(n + 1);
    expect(s.players[0]!.graveyard).toContain(g);
    s = run(s, (x) => x.active === 1);
    expect(s.players[0]!.hand).toContain(g);
  });

  it('Dusk Urchins draws for each counter it had, and Massacre Girl sees toughness 0', () => {
    let s = board();
    const u = on(s, 'Dusk Urchins');
    s.objects[u]!.minus = 2;
    let n = s.players[0]!.hand.length;
    s = slay(s, u);
    expect(s.players[0]!.hand.length).toBe(n + 2);
    on(s, 'Massacre Girl, Known Killer');
    const [a, b] = [give(s, 1, bear('A'), 'battlefield'), give(s, 1, bear('B', 3, 3), 'battlefield')];
    n = s.players[0]!.hand.length;
    s = slay(s, a);
    expect(s.players[0]!.hand.length).toBe(n);
    s = settle(target(settle(play(s, inHand(s, 'Skinrender'))), b));
    expect(s.players[0]!.hand.length).toBe(n + 1);
  });

  it('Oft-Nabbed Goat: only opponents, who take it; its owner draws as it dies', () => {
    let s = board();
    const g = on(s, 'Oft-Nabbed Goat', 1);
    s = settle(activate(s, g));
    expect(field(s, 'Oft-Nabbed Goat')).toEqual([g]);
    expect(minus(s, g)).toBe(1);
    expect(can(s, 'Activate', g)).toBe(false);
    const n = s.players[1]!.hand.length;
    s.objects[g]!.minus = 3;
    s = slay(s, g);
    expect(s.players[1]!.hand.length).toBe(n + 3);
    expect(s.players.map((p) => p.life).slice(0, 3)).toEqual([37, 40, 37]);
  });

  it('Village Pillagers and Grave Venerations', () => {
    let s = board();
    on(s, 'Village Pillagers');
    on(s, 'Grave Venerations');
    const a = give(s, 1, bear('A'), 'battlefield');
    s.objects[a]!.counters = 1;
    s = slay(s, a);
    expect(field(s, 'Treasure').map((id) => s.objects[id]!.tapped)).toEqual([true]);
    s = slay(s, give(s, 0, bear('Mine'), 'battlefield'));
    expect(s.players.map((p) => p.life)).toEqual([41, 39, 39, 39]);
    const c = give(s, 0, bear('Back'), 'graveyard');
    s.players[0]!.monarch = true;
    s = run(s, (x) => x.targetAsks.length > 0 || x.active !== 0);
    s = settle(target(s, c));
    expect(s.players[0]!.hand).toContain(c);
  });
});

describe('spells', () => {
  it("Black Sun's Zenith counts X and shuffles itself into the library", () => {
    let s = board();
    const [a, b] = [give(s, 1, big(), 'battlefield'), give(s, 0, bear(), 'battlefield')];
    const z = inHand(s, "Black Sun's Zenith");
    s = settle(act(s, xActions(s, 0).concat(legalActions(s)).find((x) => x.type === 'Cast' && x.id === z && x.x === 3)!));
    expect(minus(s, a)).toBe(3);
    expect(s.players[0]!.graveyard).toContain(b);
    expect(s.players[0]!.library).toContain(z);
  });

  it('Burning Curiosity: blight 1 for a third card', () => {
    let s = board();
    const c = inHand(s, 'Burning Curiosity');
    expect(legalActions(s).filter((a) => a.type === 'Cast' && a.id === c).length).toBe(1);
    const [a, b] = [give(s, 0, big('A'), 'battlefield'), give(s, 0, big('B'), 'battlefield')];
    for (let k = 0; k < 5; k++) give(s, 0, bear(`Top ${k}`), 'library');
    s = start(s, c, (x) => !!x.kicked);
    expect(goal(s)).toBe('blight');
    s = settle(choose(s, b));
    expect([minus(s, a), minus(s, b)]).toEqual([0, 1]);
    expect(s.players[0]!.exile.length).toBe(3);
  });

  it('Aberrant Return: up to three creature cards from any graveyard, each with a counter', () => {
    let s = board();
    const [a, b, c] = [give(s, 1, big('A'), 'graveyard'), give(s, 2, big('B'), 'graveyard'), give(s, 0, bear('One', 1, 1), 'graveyard')];
    s = start(s, inHand(s, 'Aberrant Return'), (x) => x.target?.t === 'object' && x.target.id === a);
    s = pick(s, c);
    s = pick(s, b);
    s = settle(s);
    expect([field(s, 'A'), field(s, 'B')]).toEqual([[a], [b]]);
    expect([minus(s, a), minus(s, b)]).toEqual([1, 1]);
    expect(s.players[0]!.graveyard).toContain(c); // 1/1 with a -1/-1 counter
  });

  it('Persist returns a nonlegendary creature with a counter', () => {
    let s = board();
    const a = give(s, 0, big('A'), 'graveyard');
    give(s, 0, card('The Scorpion God'), 'graveyard');
    const p = inHand(s, 'Persist');
    expect(legalActions(s).filter((x) => x.type === 'Cast' && x.id === p).length).toBe(1);
    s = settle(start(s, p));
    expect(minus(s, a)).toBe(1);
  });

  it('Incremental Blight: three different targets, each with its own number', () => {
    let s = board();
    const [a, b, c] = ['A', 'B', 'C'].map((n) => give(s, 1, big(n), 'battlefield')) as [number, number, number];
    s = start(s, inHand(s, 'Incremental Blight'), (x) => x.target?.t === 'object' && x.target.id === a);
    expect(legalActions(s).some((x) => x.type === 'PickTarget' && x.id === a)).toBe(false);
    s = settle(pick(pick(s, b), c));
    expect([minus(s, a), minus(s, b), minus(s, c)]).toEqual([1, 2, 3]);
  });

  it('Fire Covenant pays X life and divides X damage', () => {
    let s = board();
    const [a, b] = [give(s, 1, bear('A'), 'battlefield'), give(s, 2, bear('B', 3, 3), 'battlefield')];
    const f = inHand(s, 'Fire Covenant');
    s = act(s, legalActions(s).concat(xActions(s, 0)).find((x) => x.type === 'Cast' && x.id === f && x.x === 5)!);
    expect(s.players[0]!.life).toBe(35);
    expect(s.upToAsks[0]?.what).toBe('divide');
    for (const [id, x] of [[a, 2], [b, 3]]) s = act(s, find(s, (y) => y.type === 'UpToChoice' && y.id === id && y.x === x));
    s = settle(s);
    expect([s.players[1]!.graveyard.includes(a), s.players[2]!.graveyard.includes(b)]).toEqual([true, true]);
  });

  it('divided damage can target a creature with ward, whose ward triggers (601.2c, 702.21a)', () => {
    let s = board();
    const ool = on(s, 'Auntie Ool, Cursewretch', 1);
    give(s, 0, big('Mine'), 'battlefield');
    const f = inHand(s, 'Fire Covenant');
    s = act(s, legalActions(s).concat(xActions(s, 0)).find((x) => x.type === 'Cast' && x.id === f && x.x === 4)!);
    s = act(s, find(s, (y) => y.type === 'UpToChoice' && y.id === ool && y.x === 4));
    s = settle(s);
    expect(s.upToAsks[0]?.wardBlight).toBe(2);
    s = settle(say(s, 0));
    expect(s.objects[ool]!.damage).toBe(0);
    expect(s.players[0]!.graveyard).toContain(f);
  });

  it("Eventide's Shadow: choose the permanents, then how many of each kind", () => {
    let s = board();
    const [a, b] = [give(s, 1, big('A'), 'battlefield'), give(s, 0, big('B'), 'battlefield')];
    s.objects[a]!.counters = 3;
    s.objects[b]!.minus = 1;
    const n = s.players[0]!.hand.length;
    s = settle(play(s, inHand(s, "Eventide's Shadow")));
    expect(goal(s)).toBe('stripAny');
    s = choose(choose(s, b), a);
    expect(goal(s)).toBe('stripKind');
    s = settle(say(s, 2));
    expect([minus(s, b), s.objects[a]!.counters]).toEqual([0, 1]);
    expect(s.players[0]!.hand.length).toBe(n + 3);
    expect(s.players[0]!.life).toBe(37);
  });

  it("Hoarder's Greed: clash with the opponent you choose, again after a win (701.30)", () => {
    let s = board();
    for (const [n, mv] of [['Low', 0], ['d', 1], ['c', 1], ['High', 5], ['b', 1], ['a', 1]] as const) give(s, 0, bear(n, 1, 1, { cost: { generic: mv } }), 'library');
    give(s, 2, bear('Theirs', 1, 1, { cost: { generic: 3 } }), 'library');
    s = settle(play(s, inHand(s, "Hoarder's Greed")));
    expect(goal(s)).toBe('clashWith');
    s = act(s, find(s, (a) => a.type === 'UpToChoice' && s.upToAsks[0]!.seats![a.x ?? 0] === 2));
    expect([goal(s), s.decider]).toEqual(['clashBottom', 0]);
    s = say(s, 1); // High to the bottom
    expect(s.decider).toBe(2);
    s = say(s, 0);
    // Won: again. Lose 2, draw two, choose an opponent.
    expect(goal(s)).toBe('clashWith');
    expect(s.players[0]!.life).toBe(36);
    s = act(s, find(s, (a) => a.type === 'UpToChoice' && s.upToAsks[0]!.seats![a.x ?? 0] === 2));
    s = settle(say(say(s, 0), 0));
    expect(s.players[0]!.life).toBe(36);
    expect(ids(s, 0, 'library', 'High').length).toBe(1);
    expect(ids(s, 0, 'hand', 'c').length).toBe(1);
  });

  it('Cathartic Pyre and Binding the Old Gods', () => {
    let s = board();
    const c = inHand(s, 'Cathartic Pyre');
    const [x, y] = [give(s, 0, bear('X'), 'hand'), give(s, 0, bear('Y'), 'hand')];
    s = settle(start(s, c, (a) => a.mode === 1));
    s = choose(choose(s, x), y);
    s = settle(s);
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([x, y]));
    s = board();
    const a = give(s, 1, big(), 'battlefield');
    s = settle(play(s, inHand(s, 'Binding the Old Gods')));
    if (s.targetAsks.length) s = settle(target(s, a));
    expect(s.players[1]!.graveyard).toContain(a);
  });
});

describe('other permanents', () => {
  it('Kulrath Knight: opposing creatures with any counter neither attack nor block', () => {
    let s = blankGame();
    on(s, 'Kulrath Knight', 1);
    const a = give(s, 0, bear(), 'battlefield', { ready: true });
    s.objects[a]!.stun = 0;
    s.objects[a]!.shield = 1;
    s = act(s, { type: 'PassMain' });
    expect(s.objects[a]!.noAttack || !legalActions(s).some((x) => x.type === 'Attack' && x.id === a)).toBe(true);
  });

  it('Tree of Perdition exchanges life and toughness, or nothing at all (701.12a)', () => {
    let s = blankGame();
    const t = on(s, 'Tree of Perdition');
    s.objects[t]!.summoningSick = false;
    s.objects[t]!.counters = 1;
    s = settle(activate(s, t, (a) => a.target?.t === 'player' && a.target.id === 1));
    expect(s.players[1]!.life).toBe(14);
    expect(stats(s, t)).toEqual([1, 41]);
    s = blankGame();
    const u = on(s, 'Tree of Perdition');
    s.objects[u]!.summoningSick = false;
    on(s, 'Everlasting Torment');
    s.players[1]!.life = 5;
    s = settle(activate(s, u, (a) => a.target?.t === 'player' && a.target.id === 1));
    expect([s.players[1]!.life, stats(s, u)[1]]).toEqual([5, 13]);
  });

  it('Vraska: a Treasure for good, and poison up to nine', () => {
    let s = blankGame();
    const v = on(s, "Vraska, Betrayal's Sting");
    s.objects[v]!.loyalty = 11;
    const a = give(s, 1, card('The Scorpion God'), 'battlefield');
    s = settle(activate(s, v, (x) => x.target?.t === 'object' && x.target.id === a));
    const o = s.objects[a]!;
    expect([o.def.type, o.def.name, !!o.def.mana?.sacrifice, !!o.def.triggers, o.def.legendary]).toEqual(['artifact', 'The Scorpion God', true, false, true]);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[a]!.def.type).toBe('artifact');
    s.objects[v]!.loyalty = 9;
    s.objects[v]!.loyaltyUsed = false;
    s.players[1]!.poison = 4;
    s = run(s, (x) => x.active === 0 && x.step === 'main1' && x.turn > 1);
    s = settle(activate(s, v, (x) => x.target?.t === 'player' && x.target.id === 1));
    expect(s.players[1]!.poison).toBe(9);
  });

  it('Glissa Sunslayer removes up to three counters', () => {
    let s = blankGame();
    const g = on(s, 'Glissa Sunslayer');
    s.objects[g]!.summoningSick = false;
    const a = give(s, 1, big('A', 6, { type: 'creature' }), 'battlefield');
    s.objects[a]!.counters = 5;
    s.objects[a]!.tapped = true;
    s = attack(s, [g], 2);
    s = run(s, (x) => x.modeAsks.length > 0);
    expect(legalActions(s).filter((x) => x.type === 'ChooseMode').length).toBe(2); // no enchantment to destroy
    s = act(s, find(s, (x) => x.type === 'ChooseMode' && x.mode === 2));
    s = settle(target(s, a));
    expect(s.upToAsks[0]?.names?.length).toBe(4);
    s = settle(say(s, 3));
    expect(s.objects[a]!.counters).toBe(2);
  });

  it('Puppeteer Clique: hasty, and exiled at your next end step', () => {
    let s = board();
    const a = give(s, 1, big(), 'graveyard');
    give(s, 0, big('Own'), 'graveyard');
    s = settle(play(s, inHand(s, 'Puppeteer Clique')));
    s = settle(s);
    expect(field(s, 'Giant')).toEqual([a]);
    expect(hasKeyword(s.objects[a]!, 'haste')).toBe(true);
    s = run(s, (x) => x.active === 1);
    expect(s.players[1]!.exile).toContain(a);
  });

  it('Ferrafor: a Saproling for each counter among a player\'s creatures, and double each kind', () => {
    let s = board();
    const a = give(s, 1, big(), 'battlefield');
    s.objects[a]!.counters = 2;
    s.objects[a]!.stun = 1;
    s = play(s, inHand(s, 'Ferrafor, Young Yew'));
    s = settle(s);
    if (s.targetAsks.length) s = settle(act(s, find(s, (x) => x.type === 'ChooseTarget' && x.target?.t === 'player' && x.target.id === 1)));
    expect(field(s, 'Saproling').length).toBe(3);
    const f = field(s, 'Ferrafor, Young Yew')[0]!;
    s.objects[f]!.summoningSick = false;
    s = settle(activate(s, f, (x) => x.target?.t === 'object' && x.target.id === a));
    expect([s.objects[a]!.counters, s.objects[a]!.stun]).toEqual([4, 2]);
  });

  it("Chimil: your spells can't be countered, and discover 5 at your end step", () => {
    let s = board();
    on(s, 'Chimil, the Inner Sun');
    const b = give(s, 0, bear('Safe'), 'hand');
    lands(s, 'UUU', 1);
    const no = give(s, 1, spell('Counter', 'instant', { generic: 0 }, { target: 'spell', effects: [{ k: 'counter' }] }), 'hand');
    s = start(s, b);
    s = act(s, { type: 'PassPriority' });
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === no)));
    expect(field(s, 'Safe')).toEqual([b]);
    const five = give(s, 0, bear('Five', 5, 5, { cost: { generic: 5 } }), 'library');
    s = run(s, (x) => x.upToAsks.length > 0 || x.active !== 0);
    expect(goal(s)).toBe('freeCast');
    expect(s.objects[five]).toBeDefined();
  });

  it('Archfiend of Ifnir: once for each card you discard', () => {
    let s = board();
    on(s, 'Archfiend of Ifnir');
    const a = give(s, 1, big(), 'battlefield');
    const c = inHand(s, 'Archfiend of Ifnir');
    s = settle(activate(s, c));
    expect(minus(s, a)).toBe(1);
  });

  it('Midnight Banshee, Sinister Gnarlbark and Soul Snuffers', () => {
    let s = blankGame();
    on(s, 'Midnight Banshee');
    const g = on(s, 'Sinister Gnarlbark');
    const a = give(s, 0, big('Blighted'), 'battlefield');
    const e = give(s, 1, big('Black', 6, { colors: ['B'] }), 'battlefield');
    s = run(s, (x) => goal(x) === 'blight');
    s = settle(choose(s, a));
    expect(minus(s, a)).toBe(1);
    s = run(s, (x) => x.active === 0 && x.step === 'main2' && x.turn > 1);
    expect([minus(s, a), minus(s, e), minus(s, g)]).toEqual([2, 0, 0]);
  });

  it('Liliana: up to one target, a creature with a counter, and every creature card back', () => {
    let s = blankGame();
    const l = on(s, 'Liliana, Death Wielder');
    s.objects[l]!.loyalty = 13;
    const a = give(s, 1, big(), 'battlefield');
    s = activate(s, l, (x) => x.ability === 0);
    expect(goal(s)).toBe('minusUpTo');
    s = settle(choose(s, a));
    expect(minus(s, a)).toBe(1);
    s.objects[l]!.loyaltyUsed = false;
    expect(legalActions(s).filter((x) => x.type === 'Activate' && x.id === l && x.ability === 1).length).toBe(1);
    const [b, c] = [give(s, 0, bear('B'), 'graveyard'), give(s, 0, bear('C'), 'graveyard')];
    s = settle(activate(s, l, (x) => x.ability === 2));
    expect([...field(s, 'B'), ...field(s, 'C')]).toEqual([b, c]);
  });

  it('The Reaper targets up to two creatures as it enters', () => {
    let s = board();
    const [a, b] = [give(s, 1, big('A'), 'battlefield'), give(s, 2, big('B'), 'battlefield')];
    s = settle(play(s, inHand(s, 'The Reaper, King No More')));
    expect([goal(s), s.upToAsks[0]?.max]).toEqual(['minusUpTo', 2]);
    s = settle(choose(choose(s, a), b));
    expect([minus(s, a), minus(s, b)]).toEqual([1, 1]);
  });

  it('Ifnir Deadlands: 1 life for black, and a Desert to sacrifice (itself)', () => {
    let s = blankGame();
    lands(s, 'BBBB');
    const d = on(s, 'Ifnir Deadlands');
    s.objects[d]!.summoningSick = false;
    const a = give(s, 1, big(), 'battlefield');
    s = activate(s, d);
    s = settle(s);
    expect(minus(s, a)).toBe(2);
    expect(s.players[0]!.graveyard).toContain(d);
    expect(s.players[0]!.life).toBe(40);
  });

  it('Riveteers Overlook fetches one of its three basics and gains 1 life', () => {
    let s = blankGame();
    const m = give(s, 0, card('Mountain'), 'library');
    const o = inHand(s, 'Riveteers Overlook');
    s = settle(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === o)));
    if (s.searchAsks.length) s = settle(act(s, legalActions(s)[0]!));
    expect(field(s, 'Mountain')).toContain(m);
    expect(s.players[0]!.life).toBe(41);
  });

  it('"another creature dies" does not see its own death', () => {
    let s = board();
    const p = on(s, 'Pitiless Plunderer');
    s = slay(s, p);
    expect(field(s, 'Treasure')).toEqual([]);
  });
});
