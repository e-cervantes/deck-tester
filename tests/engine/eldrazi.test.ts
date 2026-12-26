import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { annihilators, castCost, creatureStats, explainUnavailable, hasKeyword, legalActions, manaActions, modeOptions, modeTriples, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, basic, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Eldrazi Incursion (Modern Horizons 3 Commander), compiled from the shipped card data.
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
/** A colorless Eldrazi creature. */
const drazi = (name = 'Drazi', mv = 1, p = 1, t = 1, more: Partial<CardDef> = {}): CardDef => creature(name, p, t, { typeLine: 'Creature — Eldrazi', colors: [], cost: { generic: mv }, ...more });
const rock = (name: string, more: Partial<CardDef> = {}): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: 1 }, power: 0, toughness: 0, ...more });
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
const turnOf = (s: GameState, who: number) => { s.active = who; s.decider = who; };
const zap = (name = 'Zap'): CardDef => spell(name, 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] });
const make = (kind: 'Scion' | 'Spawn', n: number): CardDef => spell(`Make ${kind}`, 'sorcery', { generic: 0 }, { effects: [{ k: 'token', n, power: kind === 'Scion' ? 1 : 0, toughness: 1, name: `Eldrazi ${kind}`, subtypes: ['Eldrazi', kind], colors: [], mana: { colors: [], amount: 1, sacrifice: true, sacOnly: true } }] });

describe('colorless mana (107.4c)', () => {
  it('{C} is paid only with colorless mana, never with coloured mana', () => {
    const s = blankGame();
    lands(s, 'WUBRG');
    const e = inHand(s, 'Glaring Fleshraker');
    expect(can(s, 'Cast', e)).toBe(false);
    wastes(s, 1);
    expect(can(s, 'Cast', e)).toBe(true);
    const t = cast(s, e);
    expect(field(t, 'Wastes').every((id) => t.objects[id]!.tapped)).toBe(true);
  });
  it('a painland pays {C} with its colorless ability and deals no damage', () => {
    const s = blankGame();
    give(s, 0, card('Battlefield Forge'), 'battlefield', { ready: true });
    const e = give(s, 0, zap(), 'hand');
    s.objects[e]!.def = { ...zap(), cost: { generic: 0, C: 1 } };
    const t = cast(s, e);
    expect(t.players[0]!.life).toBe(41);
  });
  it('mana of any colour is not colorless mana', () => {
    const s = blankGame();
    give(s, 0, card('Command Tower'), 'battlefield', { ready: true });
    s.players[0]!.identity = ['W', 'U'];
    const e = give(s, 0, { ...zap(), cost: { generic: 0, C: 1 } }, 'hand');
    expect(can(s, 'Cast', e)).toBe(false);
  });
  it('107.4e Ulalek: each {C/W}-like symbol is paid with colorless mana or its colour', () => {
    for (const [colors, c, ok] of [['WUBRG', 0, true], ['', 5, true], ['WU', 3, true], ['WWWWW', 0, false]] as const) {
      const s = blankGame();
      lands(s, colors);
      wastes(s, c);
      expect(can(s, 'Cast', inHand(s, 'Ulalek, Fused Atrocity')), `${colors} + ${c}`).toBe(ok);
    }
  });
  it('111.10 an Eldrazi Spawn that is tapped and new still gives {C} by being sacrificed', () => {
    const s = blankGame();
    const t = cast(s, give(s, 0, make('Spawn', 1), 'hand'));
    const [spawn] = field(t, 'Eldrazi Spawn');
    t.objects[spawn!]!.tapped = true;
    const e = give(t, 0, { ...zap(), cost: { generic: 0, C: 1 } }, 'hand');
    const u = cast(t, e);
    expect(field(u, 'Eldrazi Spawn')).toHaveLength(0);
    expect(u.players[0]!.life).toBe(41);
  });
  it('Forsaken Monument adds nothing to a sacrificed Scion: it is not tapped for mana', () => {
    const s = blankGame();
    on(s, 'Forsaken Monument');
    const t = cast(s, give(s, 0, make('Scion', 1), 'hand'));
    expect(can(t, 'Cast', give(t, 0, { ...zap(), cost: { generic: 2 } }, 'hand'))).toBe(false);
  });
});

describe('lands of the deck', () => {
  it('Eldrazi Temple makes {C}{C} only for colorless Eldrazi spells and abilities', () => {
    const s = blankGame();
    give(s, 0, card('Eldrazi Temple'), 'battlefield', { ready: true });
    expect(can(s, 'Cast', give(s, 0, drazi('Two', 2), 'hand'))).toBe(true);
    expect(can(s, 'Cast', give(s, 0, rock('Two rock', { cost: { generic: 2 } }), 'hand'))).toBe(false);
    expect(can(s, 'Cast', give(s, 0, drazi('Green', 2, 1, 1, { colors: ['G'] }), 'hand'))).toBe(false);
    const e = on(s, 'Endbringer');
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === e && a.ability === 2)).toBe(true);
  });
  it('Shrine of the Forsaken Gods needs seven lands for its second ability', () => {
    for (const n of [5, 6]) {
      const s = blankGame();
      const w = wastes(s, n);
      for (const id of w) s.objects[id]!.tapped = true;
      give(s, 0, card('Shrine of the Forsaken Gods'), 'battlefield', { ready: true });
      expect(can(s, 'Cast', give(s, 0, rock('Two rock', { cost: { generic: 2 } }), 'hand'))).toBe(n === 6);
    }
  });
  it('tapped by hand, the limited mana of Eldrazi Temple stays for a colorless Eldrazi', () => {
    const s = blankGame();
    const l = give(s, 0, card('Eldrazi Temple'), 'battlefield', { ready: true });
    const a = manaActions(s, 0).find((x) => x.type === 'TapMana' && x.id === l && (x as { limited?: boolean }).limited);
    expect(a).toBeDefined();
    const t = act(s, a!);
    expect(can(t, 'Cast', give(t, 0, drazi('Two', 2), 'hand'))).toBe(true);
    expect(can(t, 'Cast', give(t, 0, rock('Rock'), 'hand'))).toBe(false);
  });
  it('Corrupted Crossroads: coloured mana costs 1 life and only pays for a spell with devoid', () => {
    const s = blankGame();
    give(s, 0, card('Corrupted Crossroads'), 'battlefield', { ready: true });
    const red = { ...zap('Red devoid'), cost: { generic: 0, R: 1 }, devoid: true, colors: [] };
    expect(can(s, 'Cast', give(s, 0, { ...zap('Red'), cost: { generic: 0, R: 1 } }, 'hand'))).toBe(false);
    const t = cast(s, give(s, 0, red, 'hand'));
    expect(t.players[0]!.life).toBe(40);
  });
  it('Tendo Ice Bridge enters with a charge counter, which pays for one mana of any colour', () => {
    const s = blankGame();
    const l = inHand(s, 'Tendo Ice Bridge');
    let t = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === l));
    expect(t.objects[l]!.charge).toBe(1);
    t = cast(t, give(t, 0, { ...zap(), cost: { generic: 0, R: 1 } }, 'hand'));
    expect(t.objects[l]!.charge).toBe(0);
    t.objects[l]!.tapped = false;
    expect(can(t, 'Cast', give(t, 0, { ...zap(), cost: { generic: 0, R: 1 } }, 'hand'))).toBe(false);
    expect(can(t, 'Cast', give(t, 0, { ...zap(), cost: { generic: 1 } }, 'hand'))).toBe(true);
  });
  it('Tectonic Edge works only while an opponent controls four lands (602.5b)', () => {
    const s = board();
    const e = on(s, 'Tectonic Edge');
    const l = give(s, 1, card('Spawning Bed'), 'battlefield');
    wastes(s, 2, 1);
    expect(can(s, 'Activate', e)).toBe(false);
    expect(JSON.stringify(explainUnavailable(s, 0, e))).toMatch(/4 or more lands/);
    lands(s, 'W', 1);
    const t = resolveAll(activate(s, e, (a) => a.target?.t === 'object' && a.target.id === l));
    expect(field(t, 'Spawning Bed', 1)).toHaveLength(0);
    expect(field(t, 'Tectonic Edge')).toHaveLength(0);
  });
  it('Tectonic Edge can only destroy a nonbasic land', () => {
    const s = board();
    const e = on(s, 'Tectonic Edge');
    lands(s, 'WWWW', 1);
    expect(legalActions(s).filter((a) => a.type === 'Activate' && a.id === e).map((a) => (a as { target?: { id: number } }).target?.id)).toEqual([e]);
  });
  it('Ruins of Oran-Rief: a counter only on a colorless creature that entered this turn', () => {
    const s = board();
    const r = on(s, 'Ruins of Oran-Rief');
    on(s, 'Endbringer');
    const c = give(s, 0, drazi('New', 0), 'hand');
    const t = cast(s, c);
    const u = resolveAll(activate(t, r));
    expect(stats(u, c)).toEqual([2, 2]);
    expect(legalActions(t).filter((a) => a.type === 'Activate' && a.id === r)).toHaveLength(1);
  });
  it('Spawning Bed, Tomb of the Spirit Dragon and Cascading Cataracts', () => {
    const s = board(8);
    const b = on(s, 'Spawning Bed');
    let t = resolveAll(activate(s, b));
    expect(field(t, 'Eldrazi Scion')).toHaveLength(3);
    t = resolveAll(activate(t, on(t, 'Tomb of the Spirit Dragon')));
    expect(t.players[0]!.life).toBe(43);
    t = settle(activate(t, on(t, 'Cascading Cataracts')));
    while (asking(t)) t = act(t, legalActions(t)[0]!);
    expect(Object.values(t.players[0]!.pool ?? {}).filter((x) => typeof x === 'number').length + Object.keys(t.players[0]!.pool ?? {}).length).toBeGreaterThan(0);
  });
});

describe('annihilator (702.86)', () => {
  it('702.86a the defending player chooses that many permanents, before blocks', () => {
    const s = board();
    const c = on(s, "Ulamog's Crusher");
    const w = wastes(s, 3, 1);
    const b = give(s, 1, bear(), 'battlefield');
    let t = act(s, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: c, target: 1 });
    t = settle(act(t, { type: 'DoneAttacking' }));
    expect(goal(t)).toBe('annihilate');
    expect(t.upToAsks[0]!.player).toBe(1);
    expect(t.upToAsks[0]!.candidates).toHaveLength(4);
    t = choose(choose(t, b), w[0]);
    expect(field(t, 'Bear', 1)).toHaveLength(0);
    expect(field(t, 'Wastes', 1)).toHaveLength(2);
  });
  it('702.86b two instances trigger separately: Eldrazi Conscription on a creature with annihilator', () => {
    const s = board(8);
    const c = on(s, "Ulamog's Crusher");
    const t = cast(s, inHand(s, 'Eldrazi Conscription'), obj(c));
    expect(annihilators(t, t.objects[c]!)).toEqual([2, 2]);
    expect(stats(t, c)).toEqual([18, 18]);
    expect(hasKeyword(t.objects[c]!, 'trample')).toBe(true);
    wastes(t, 6, 1);
    const u = attack(t, [c], 1);
    expect(field(u, 'Wastes', 1)).toHaveLength(2);
  });
  it('with fewer permanents than that, all of them go', () => {
    const s = board();
    const c = on(s, 'Artisan of Kozilek');
    wastes(s, 1, 1);
    const t = attack(s, [c], 1);
    expect(t.players[1]!.battlefield).toHaveLength(0);
  });
  it('sacrificed creatures see each other die, and a sacrifice trigger works', () => {
    const s = board();
    const c = on(s, "Ulamog's Crusher");
    const z = on(s, 'Azlask, the Swelling Scourge', 1);
    const d = give(s, 1, drazi(), 'battlefield');
    const t = attack(s, [c], 1);
    expect(t.players[1]!.graveyard).toEqual(expect.arrayContaining([z, d]));
    expect(t.players[1]!.experience).toBe(2);
  });
});

describe('Ulalek, Fused Atrocity', () => {
  it('702.114a devoid: it is colorless although its cost has colours', () => {
    const s = board();
    const u = on(s, 'Ulalek, Fused Atrocity');
    expect(s.objects[u]!.def.devoid).toBe(true);
    const t = cast(s, inHand(s, 'Tomb of the Spirit Dragon') && inHand(s, 'Skittering Invasion'));
    expect(field(t, 'Eldrazi Spawn').length).toBeGreaterThanOrEqual(5);
  });
  it('707.10 paying {C}{C} copies the spell and its cast trigger; the copied creature is a token', () => {
    const s = board(8);
    on(s, 'Ulalek, Fused Atrocity');
    const v = inHand(s, "Titans' Vanguard");
    const t = cast(s, v);
    const all = field(t, "Titans' Vanguard");
    expect(all).toHaveLength(2);
    expect(all.filter((id) => t.objects[id]!.isToken)).toHaveLength(1);
    // The cast trigger and its copy both put a counter on Ulalek, before the Vanguards arrive.
    expect(t.objects[field(t, 'Ulalek, Fused Atrocity')[0]!]!.counters).toBe(2);
  });
  it('without {C}{C} nothing is copied', () => {
    const s = blankGame();
    lands(s, 'WUBRG'.repeat(2));
    on(s, 'Ulalek, Fused Atrocity');
    const t = cast(s, inHand(s, "Titans' Vanguard"));
    expect(field(t, "Titans' Vanguard")).toHaveLength(1);
  });
  it('copies every spell and ability you control, not only the Eldrazi', () => {
    const s = board(8);
    on(s, 'Ulalek, Fused Atrocity');
    const e = on(s, 'Endbringer');
    let t = activate(s, e, (a) => a.ability === 0 && a.target?.t === 'player' && a.target.id === 1);
    t = start(t, give(t, 0, zap(), 'hand'));
    t = start(t, inHand(t, 'Vile Redeemer'));
    t = resolveAll(t);
    expect(t.players[1]!.life).toBe(38);
    expect(t.players[0]!.life).toBe(42);
    expect(field(t, 'Vile Redeemer')).toHaveLength(2);
  });
  it('a copy may get a new target (707.10c)', () => {
    const s = board(8);
    on(s, 'Ulalek, Fused Atrocity');
    const e = on(s, 'Endbringer');
    let t = activate(s, e, (a) => a.ability === 0 && a.target?.t === 'player' && a.target.id === 1);
    t = settle(start(t, give(t, 0, drazi('Any', 1, 1, 1, { keywords: ['flash'] }), 'hand')));
    for (let n = 0; !t.targetAsks.length && n < 20; n++) t = act(t, legalActions(t).find((a) => a.type === 'UpToChoice' && a.x === 1) ?? legalActions(t).find((a) => a.type === 'PassPriority') ?? legalActions(t)[0]!);
    t = resolveAll(act(t, find(t, (a) => a.type === 'ChooseTarget' && a.target?.t === 'player' && a.target.id === 2)));
    expect([t.players[1]!.life, t.players[2]!.life]).toEqual([39, 39]);
  });
});

describe('Azlask, the Swelling Scourge', () => {
  it('122.1 counts its own death and other colorless creatures, not coloured ones', () => {
    const s = board();
    on(s, 'Azlask, the Swelling Scourge');
    give(s, 0, drazi(), 'battlefield');
    give(s, 0, bear(), 'battlefield');
    give(s, 1, drazi(), 'battlefield');
    const t = cast(s, give(s, 0, spell('Wrath', 'sorcery', { generic: 0 }, { effects: [{ k: 'wrath' }] }), 'hand'));
    expect(t.players[0]!.experience).toBe(2);
  });
  it('the ability gives +X/+X, and annihilator 1 and indestructible to Scions and Spawns', () => {
    const s = board();
    s.players[0]!.experience = 3;
    const z = on(s, 'Azlask, the Swelling Scourge');
    let t = cast(s, give(s, 0, make('Scion', 1), 'hand'));
    const [c] = field(t, 'Eldrazi Scion');
    t = resolveAll(activate(t, z));
    expect(stats(t, z)).toEqual([5, 5]);
    expect(stats(t, c!)).toEqual([4, 4]);
    expect(annihilators(t, t.objects[c!]!)).toEqual([1]);
    expect(annihilators(t, t.objects[z]!)).toEqual([]);
    expect(hasKeyword(t.objects[c!]!, 'indestructible')).toBe(true);
    t = run(t, (x) => x.active === 1);
    expect(annihilators(t, t.objects[c!]!)).toEqual([]);
  });
  it('701.34a proliferate adds an experience counter', () => {
    const s = board();
    s.players[0]!.experience = 1;
    let t = settle(start(s, give(s, 0, spell('Proliferate', 'sorcery', { generic: 0 }, { effects: [{ k: 'proliferate' }] }), 'hand')));
    expect(t.upToAsks[0]!.candidates).toContain(-1);
    t = resolveAll(t);
    expect(t.players[0]!.experience).toBe(2);
  });
});

describe('spells with other costs', () => {
  it('702.96a Eldritch Immunity with overload protects each creature and targets nothing', () => {
    const s = board();
    const a = give(s, 0, bear('A'), 'battlefield');
    const b = give(s, 0, bear('B'), 'battlefield');
    const e = inHand(s, 'Eldritch Immunity');
    const t = resolveAll(start(s, e, (x) => !!x.alt));
    expect(t.objects[a]!.tmpProtection).toHaveLength(5);
    expect(t.objects[b]!.tmpProtection).toHaveLength(5);
    const u = resolveAll(start(s, e, (x) => !x.alt && x.target?.t === 'object' && x.target.id === a));
    expect(u.objects[a]!.tmpProtection).toHaveLength(5);
    expect(u.objects[b]!.tmpProtection).toBeUndefined();
  });
  it('601.2f what makes a spell cheaper also applies to its overload cost', () => {
    const s = blankGame();
    wastes(s, 3);
    const e = inHand(s, 'Eldritch Immunity');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === e && a.alt)).toBe(false);
    s.objects[on(s, 'Ugin, the Ineffable')]!.loyalty = 4;
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === e && a.alt)).toBe(true);
  });
  it("702.119a emerge: the sacrificed creature's mana value comes off the generic part only", () => {
    const s = blankGame();
    lands(s, 'UU');
    const big = give(s, 0, bear('Big', 1, 1, { cost: { generic: 9 } }), 'battlefield');
    const small = give(s, 0, bear('Small', 1, 1, { cost: { generic: 1 } }), 'battlefield');
    const d = inHand(s, 'Elder Deep-Fiend');
    const ways = legalActions(s).filter((a) => a.type === 'Cast' && a.id === d) as (Action & { type: 'Cast' })[];
    expect(ways.map((a) => a.sac)).toEqual([big]);
    expect(ways[0]!.emerge).toBe(true);
    const t = start(s, d);
    expect(t.players[0]!.graveyard).toContain(big);
    expect(t.players[0]!.battlefield).toContain(small);
  });
  it('Elder Deep-Fiend taps up to four target permanents of any type', () => {
    const s = board();
    const l = wastes(s, 2, 1);
    const b = give(s, 2, bear(), 'battlefield');
    const d = inHand(s, 'Elder Deep-Fiend');
    let t = settle(start(s, d));
    expect(t.upToAsks[0]!.max).toBe(4);
    for (const id of [...l, b]) t = choose(t, id);
    t = resolveAll(choose(t));
    expect([...l, b].every((id) => t.objects[id]!.tapped)).toBe(true);
    expect(field(t, 'Elder Deep-Fiend')).toHaveLength(1);
  });
  it('702.33c Wastescape Battlemage: either kicker, or both', () => {
    const s = board();
    const r = give(s, 1, rock('Rock'), 'battlefield');
    const b = give(s, 1, bear(), 'battlefield');
    const w = inHand(s, 'Wastescape Battlemage');
    const ways = legalActions(s).filter((a) => a.type === 'Cast' && a.id === w).map((a) => (a as { kicks?: number }).kicks);
    expect(ways).toEqual([undefined, 1, 2, 3]);
    const first = resolveAll(start(s, w, (a) => a.kicks === 1));
    expect(first.players[1]!.exile).toContain(r);
    expect(first.players[1]!.battlefield).toContain(b);
    const both = resolveAll(start(s, w, (a) => a.kicks === 3));
    expect(both.players[1]!.exile).toContain(r);
    expect(both.players[1]!.hand).toContain(b);
    const none = resolveAll(start(s, w, (a) => !a.kicked));
    expect(none.players[1]!.battlefield).toEqual(expect.arrayContaining([r, b]));
  });
  it('Morophon takes one mana of each colour off spells of the chosen type, never generic mana', () => {
    const s = board();
    const m = on(s, 'Morophon, the Boundless');
    s.objects[m]!.chosen = 'Eldrazi';
    lands(s, '');
    const cheap = blankGame();
    const n = on(cheap, 'Morophon, the Boundless');
    cheap.objects[n]!.chosen = 'Eldrazi';
    wastes(cheap, 3);
    const v = inHand(cheap, "Titans' Vanguard");
    expect(can(cheap, 'Cast', v)).toBe(true);
    // {C/W}{C/U}{C/B}{C/R}{C/G}: each symbol as its colour, so all five are free.
    expect(can(cheap, 'Cast', inHand(cheap, 'Ulalek, Fused Atrocity'))).toBe(true);
    cheap.objects[field(cheap, 'Wastes')[0]!]!.tapped = true;
    expect(can(cheap, 'Cast', v)).toBe(false);
    cheap.objects[n]!.chosen = 'Goblin';
    expect(can(cheap, 'Cast', inHand(cheap, 'Ulalek, Fused Atrocity'))).toBe(false);
  });
  it('Morophon asks for its type as it is cast, and helps other creatures of that type', () => {
    const s = board();
    const c = give(s, 0, drazi(), 'battlefield');
    const m = inHand(s, 'Morophon, the Boundless');
    const t = resolveAll(start(s, m, (a) => a.choose === 'Eldrazi'));
    expect(stats(t, c)).toEqual([2, 2]);
    expect(stats(t, m)).toEqual([6, 6]);
  });
  it('Mutated Cultist removes counters, and the next spell costs that much less', () => {
    const s = board();
    const b = give(s, 1, bear(), 'battlefield');
    s.objects[b]!.counters = 3;
    s.objects[b]!.stun = 1;
    let t = settle(start(s, inHand(s, 'Mutated Cultist')));
    t = target(t, b);
    t = resolveAll(t);
    expect(t.objects[b]!.counters + t.objects[b]!.stun).toBe(0);
    const c = inHand(t, "Ulamog's Crusher");
    expect(castCost(t, t.objects[c]!).generic).toBe(4);
    const u = cast(t, c);
    expect(castCost(u, u.objects[inHand(u, "Ulamog's Crusher")]!).generic).toBe(8);
  });
  it('Mutated Cultist can take the counters of an opponent', () => {
    const s = board();
    s.players[2]!.poison = 4;
    let t = settle(start(s, inHand(s, 'Mutated Cultist')));
    t = resolveAll(act(t, find(t, (a) => a.type === 'ChooseTarget' && a.target?.t === 'player' && a.target.id === 2)));
    expect(t.players[2]!.poison).toBe(0);
    expect(t.players[0]!.nextSpellCut?.n).toBe(4);
  });
  it('Suffer the Past: X cards from one graveyard, life lost and gained together', () => {
    const s = board();
    const g = Array.from({ length: 4 }, () => give(s, 1, bear(), 'graveyard'));
    give(s, 2, bear('Other'), 'graveyard');
    const sp = inHand(s, 'Suffer the Past');
    expect((find(s, (a) => a.type === 'Cast' && a.id === sp && a.target?.t === 'player' && a.target.id === 1) as { x?: number }).x).toBe(4);
    const three = xActions(s, 0).find((a) => a.type === 'Cast' && a.id === sp && a.x === 3 && a.target?.t === 'player' && a.target.id === 1)!;
    let t = act(s, three);
    for (const id of g.slice(0, 3)) t = pick(t, id);
    t = resolveAll(t);
    expect([t.players[0]!.life, t.players[1]!.life]).toEqual([43, 37]);
    expect(t.players[1]!.graveyard).toEqual([g[3]]);
  });
});

describe('cast triggers', () => {
  it('Hideous Taskmaster borrows one creature of each opponent, with annihilator 1', () => {
    const s = board();
    const bs = [1, 2, 3].map((w) => give(s, w, bear(`B${w}`), 'battlefield'));
    for (const id of bs) s.objects[id]!.tapped = true;
    let t = settle(start(s, inHand(s, 'Hideous Taskmaster')));
    for (let n = 0; t.targetAsks.length && n < 5; n++) t = act(t, legalActions(t).find((a) => a.type === 'ChooseTarget')!);
    t = resolveAll(t);
    for (const id of bs) {
      expect(t.players[0]!.battlefield).toContain(id);
      expect(t.objects[id]!.tapped).toBe(false);
      expect(annihilators(t, t.objects[id]!)).toEqual([1]);
      expect(hasKeyword(t.objects[id]!, 'haste') && hasKeyword(t.objects[id]!, 'trample')).toBe(true);
    }
    const u = run(t, (x) => x.active === 1);
    expect(u.players[1]!.battlefield).toContain(bs[0]);
    expect(annihilators(u, u.objects[bs[0]!]!)).toEqual([]);
  });
  it('Benthic Anomaly: a creature of each opponent, a copy of one with their total size', () => {
    const s = board();
    const a = give(s, 1, bear('A', 2, 3, { keywords: ['flying'] }), 'battlefield');
    give(s, 1, bear('A2', 5, 5), 'battlefield');
    const b = give(s, 2, bear('B', 4, 1), 'battlefield');
    let t = settle(start(s, inHand(s, 'Benthic Anomaly')));
    expect(goal(t)).toBe('benthic');
    t = choose(t, a);
    expect(goal(t)).toBe('benthicModel');
    expect(t.upToAsks[0]!.candidates).toEqual([a, b]);
    t = choose(t, a);
    const tok = field(t, 'A')[0]!;
    expect(stats(t, tok)).toEqual([6, 4]);
    expect(t.objects[tok]!.def.typeLine).toBe('Token Creature — Eldrazi');
    expect(t.objects[tok]!.def.colors).toEqual([]);
    expect(hasKeyword(t.objects[tok]!, 'flying')).toBe(true);
  });
  it("Oblivion Sower takes any of that player's lands in exile, older ones too", () => {
    const s = board();
    const old = give(s, 1, basic('R'), 'exile');
    const nonland = give(s, 1, bear(), 'exile');
    const other = give(s, 2, basic('U'), 'exile');
    let t = start(s, inHand(s, 'Oblivion Sower'));
    t = settle(act(t, find(t, (a) => a.type === 'ChooseTarget' && a.target?.t === 'player' && a.target.id === 1)));
    expect(goal(t)).toBe('sower');
    const cs = t.upToAsks[0]!.candidates;
    expect(cs).toHaveLength(5);
    expect(cs).toContain(old);
    expect(cs).not.toContain(nonland);
    expect(cs).not.toContain(other);
    t = resolveAll(choose(choose(t, old)));
    expect(t.players[0]!.battlefield).toContain(old);
    expect(t.players[1]!.exile.filter((id) => t.objects[id]!.def.type === 'land')).toHaveLength(4);
  });
  it('World Breaker exiles on casting and comes back for a land', () => {
    const s = board();
    const l = wastes(s, 1, 1)[0]!;
    let t = start(s, inHand(s, 'World Breaker'));
    t = resolveAll(target(t, l));
    expect(t.players[1]!.exile).toContain(l);
    const g = give(t, 0, card('World Breaker'), 'graveyard');
    for (const id of t.players[0]!.battlefield) t.objects[id]!.tapped = false;
    const n = t.players[0]!.battlefield.filter((id) => t.objects[id]!.def.type === 'land').length;
    const u = resolveAll(activate(t, g));
    expect(u.players[0]!.hand).toContain(g);
    expect(u.players[0]!.battlefield.filter((id) => u.objects[id]!.def.type === 'land')).toHaveLength(n - 1);
  });
  it('Vile Redeemer: pay {C} for a Scion for each nontoken creature that died under your control', () => {
    const s = board();
    give(s, 0, bear(), 'battlefield');
    give(s, 0, bear('B'), 'battlefield');
    give(s, 1, bear('C'), 'battlefield');
    let t = cast(s, give(s, 0, spell('Wrath', 'sorcery', { generic: 0 }, { effects: [{ k: 'wrath' }] }), 'hand'));
    t = cast(t, inHand(t, 'Vile Redeemer'));
    expect(field(t, 'Eldrazi Scion')).toHaveLength(2);
  });
  it('Artisan of Kozilek may return a creature card', () => {
    const s = board();
    const b = give(s, 0, bear(), 'graveyard');
    const t = resolveAll(target(settle(start(s, inHand(s, 'Artisan of Kozilek'))), b));
    expect(t.players[0]!.battlefield).toContain(b);
  });
  it("Kozilek's Return works from the graveyard for an Eldrazi of mana value 7 or more", () => {
    const s = board(10);
    const k = give(s, 0, card("Kozilek's Return"), 'graveyard');
    const b = give(s, 1, bear('Tough', 1, 5), 'battlefield');
    let t = settle(start(s, give(s, 0, drazi('Six', 6, 6, 6), 'hand')));
    expect(goal(t)).toBeUndefined();
    t = settle(start(t, inHand(t, 'Twins of Discord')));
    expect(t.upToAsks[0]!.what).toBe('may');
    const no = resolveAll(say(t, 0));
    expect(no.players[0]!.graveyard).toContain(k);
    t = resolveAll(say(t, 1));
    expect(t.players[0]!.exile).toContain(k);
    expect(t.players[1]!.graveyard).toContain(b);
    expect(field(t, 'Twins of Discord')).toHaveLength(1);
  });
  it('Glaring Fleshraker: a Spawn for a colorless spell, 1 damage for each colorless creature', () => {
    const s = board();
    on(s, 'Glaring Fleshraker');
    const t = cast(s, give(s, 0, rock('Rock'), 'hand'));
    expect(field(t, 'Eldrazi Spawn')).toHaveLength(1);
    expect(t.players.map((p) => p.life)).toEqual([40, 39, 39, 39]);
  });
});

describe('permanents of the deck', () => {
  it('701.21 Ulamog’s Dreadsire: ward is paid with a permanent of mana value 1 or greater', () => {
    const s = board();
    const u = on(s, "Ulamog's Dreadsire", 1);
    const kill = spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] });
    const poor = cast(s, give(s, 0, kill, 'hand'), obj(u));
    expect(poor.players[1]!.battlefield).toContain(u);
    const r = give(s, 0, rock('Rock'), 'battlefield');
    let t = settle(start(s, give(s, 0, kill, 'hand'), (a) => a.target?.t === 'object' && a.target.id === u));
    t = resolveAll(say(t, 1));
    expect(t.players[0]!.graveyard).toContain(r);
    expect(t.players[1]!.graveyard).toContain(u);
  });
  it('Angelic Aberration: base power or toughness 1 or less, whatever the creature is now', () => {
    const s = board();
    const spawnish = give(s, 0, bear('Wall', 0, 4), 'battlefield');
    const grown = give(s, 0, bear('Grown', 1, 1), 'battlefield');
    s.objects[grown]!.counters = 3;
    const big = give(s, 0, bear('Big', 2, 2), 'battlefield');
    let t = settle(start(s, inHand(s, 'Angelic Aberration')));
    expect(goal(t)).toBe('aberration');
    expect([...t.upToAsks[0]!.candidates].sort()).toEqual([spawnish, grown].sort());
    expect(t.upToAsks[0]!.candidates).not.toContain(big);
    t = resolveAll(choose(choose(t, spawnish)));
    const [angel] = field(t, 'Eldrazi Angel');
    expect(field(t, 'Eldrazi Angel')).toHaveLength(1);
    expect(stats(t, angel!)).toEqual([4, 4]);
    expect(t.players[0]!.battlefield).toContain(grown);
  });
  it('Bismuth Mindrender: cast the exiled card for life equal to its mana value', () => {
    const s = board();
    const m = on(s, 'Bismuth Mindrender');
    const spellCard = give(s, 1, bear('Prize', 5, 5, { cost: { generic: 3, R: 2 } }), 'library');
    const land = give(s, 1, basic('G'), 'library');
    let t = attack(s, [m], 1);
    t = settle(t);
    expect(goal(t)).toBe('freeCast');
    expect(t.players[1]!.exile).toEqual(expect.arrayContaining([spellCard, land]));
    const yes = resolveAll(act(t, find(t, (a) => a.type === 'Cast' && a.id === spellCard)));
    expect(yes.players[0]!.life).toBe(35);
    expect(yes.players[0]!.battlefield).toContain(spellCard);
    const no = resolveAll(choose(t));
    expect(no.players[1]!.exile).toContain(spellCard);
    expect(no.players[0]!.life).toBe(40);
  });
  it('119.4 Bismuth Mindrender: no offer when the life can’t be paid', () => {
    const s = board();
    const m = on(s, 'Bismuth Mindrender');
    s.players[0]!.life = 4;
    give(s, 1, bear('Prize', 5, 5, { cost: { generic: 5 } }), 'library');
    const t = settle(attack(s, [m], 1));
    expect(goal(t)).toBeUndefined();
  });
  it('Twins of Discord: odd or even mana values can’t block, tokens that arrive later neither', () => {
    const s = board();
    const w = on(s, 'Twins of Discord');
    const odd = give(s, 1, bear('Odd', 1, 1, { cost: { generic: 3 } }), 'battlefield');
    const even = give(s, 1, bear('Even', 1, 1, { cost: { generic: 2 } }), 'battlefield');
    let t = act(s, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: w, target: 1 });
    t = settle(act(t, { type: 'DoneAttacking' }));
    expect(goal(t)).toBe('discord');
    t = run(say(t, 1), (x) => x.step === 'blockers' && !x.window);
    const blockers = legalActions(t).filter((a) => a.type === 'Block').map((a) => (a as { blocker: number }).blocker);
    expect(blockers).toContain(odd);
    expect(blockers).not.toContain(even);
  });
  it('702.54 Twins of Discord gives other colorless creatures bloodthirst 2, only after damage', () => {
    const s = board(10);
    on(s, 'Twins of Discord');
    const c = give(s, 0, drazi('Late', 0), 'hand');
    expect(stats(cast(s, c), c)).toEqual([1, 1]);
    const lost = cast(s, give(s, 0, spell('Drain', 'sorcery', { generic: 0 }, { effects: [{ k: 'lose', who: 'eachOpp', n: 1 }] }), 'hand'));
    expect(stats(cast(lost, c), c)).toEqual([1, 1]);
    const hurt = cast(s, give(s, 0, spell('Burn', 'sorcery', { generic: 0 }, { effects: [{ k: 'lose', who: 'eachOpp', n: 1, dealt: true }] }), 'hand'));
    expect(stats(cast(hurt, c), c)).toEqual([3, 3]);
    const g = give(hurt, 0, bear('Green', 1, 1), 'hand');
    expect(stats(cast(hurt, g), g)).toEqual([1, 1]);
  });
  it('613.4d Inversion Behemoth switches power and toughness after everything else', () => {
    const s = board();
    const i = on(s, 'Inversion Behemoth');
    const b = give(s, 1, bear('B', 1, 4), 'battlefield');
    let t = run(s, (x) => goal(x) === 'switchPT');
    t = choose(choose(t, i), b);
    t = run(t, (x) => !x.stack.length && !x.upToAsks.length);
    expect(stats(t, i)).toEqual([9, 2]);
    expect(stats(t, b)).toEqual([4, 1]);
    t.objects[i]!.counters = 1;
    t.objects[i]!.modPower = 2;
    expect(stats(t, i)).toEqual([10, 5]);
    t = run(t, (x) => x.active === 1);
    expect(stats(t, b)).toEqual([1, 4]);
  });
  it('Ugin, the Ineffable: the exiled card comes back when the Spirit leaves', () => {
    const s = board();
    const u = on(s, 'Ugin, the Ineffable');
    s.objects[u]!.loyalty = 4;
    const top = give(s, 0, bear('Top'), 'library');
    let t = resolveAll(activate(s, u, (a) => a.ability === 0));
    expect(t.players[0]!.exile).toContain(top);
    expect(t.objects[top]!.faceDown).toBe(0);
    const [spirit] = field(t, 'Spirit');
    t = cast(t, give(t, 0, spell('Bounce', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'bounce' }] }), 'hand'), obj(spirit!));
    expect(t.players[0]!.hand).toContain(top);
    expect(t.objects[top]!.faceDown).toBeUndefined();
  });
  it('Ugin, the Ineffable: −3 destroys only a permanent with a colour, and colorless spells cost {2} less', () => {
    const s = board();
    const u = on(s, 'Ugin, the Ineffable');
    s.objects[u]!.loyalty = 4;
    const b = give(s, 1, bear(), 'battlefield');
    give(s, 1, rock('Rock'), 'battlefield');
    const targets = legalActions(s).filter((a) => a.type === 'Activate' && a.id === u && a.ability === 1).map((a) => (a as { target?: { id: number } }).target?.id);
    expect(targets).toEqual([b]);
    expect(castCost(s, s.objects[inHand(s, "Ulamog's Crusher")]!).generic).toBe(6);
    expect(castCost(s, s.objects[inHand(s, "Titans' Vanguard")]!).generic).toBe(1);
  });
  it('Eldrazi Monument: sacrifice a creature, or else the Monument', () => {
    const s = board();
    turnOf(s, 3);
    const m = on(s, 'Eldrazi Monument');
    const a = give(s, 0, bear('A'), 'battlefield');
    const b = give(s, 0, bear('B'), 'battlefield');
    expect(stats(s, a)).toEqual([2, 2]);
    let t = run(s, (x) => goal(x) === 'monument');
    t = choose(t, b);
    expect(t.players[0]!.graveyard).toContain(b);
    expect(t.players[0]!.battlefield).toContain(m);
    const alone = board();
    turnOf(alone, 3);
    on(alone, 'Eldrazi Monument');
    const u = run(alone, (x) => x.active === 0 && x.step === 'main1' && !x.stack.length && x.window !== 'upkeep');
    expect(field(u, 'Eldrazi Monument')).toHaveLength(0);
  });
  it('Sire of Stagnation: that player exiles two cards and you draw two', () => {
    const s = board();
    on(s, 'Sire of Stagnation');
    turnOf(s, 1);
    const l = give(s, 1, basic('R'), 'hand');
    const [lib1, hand0] = [s.players[1]!.library.length, s.players[0]!.hand.length];
    const t = resolveAll(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === l)));
    expect(t.players[1]!.library.length).toBe(lib1 - 2);
    expect(t.players[1]!.exile).toHaveLength(2);
    expect(t.players[0]!.hand.length).toBe(hand0 + 2);
  });
  it('Imprisoned in the Moon: a legendary creature becomes a colorless land with {T}: Add {C}', () => {
    const s = board();
    const e = on(s, 'Endbringer', 1);
    s.objects[e]!.counters = 2;
    let t = cast(s, inHand(s, 'Imprisoned in the Moon'), obj(e));
    const o = t.objects[e]!;
    expect(o.def.type).toBe('land');
    expect(o.def.colors).toEqual([]);
    expect(o.counters).toBe(2);
    expect(o.def.activated).toBeUndefined();
    const [aura] = field(t, 'Imprisoned in the Moon');
    expect(aura).toBeDefined();
    turnOf(t, 1);
    expect(can(t, 'Cast', give(t, 1, { ...zap(), cost: { generic: 0, C: 1 } }, 'hand'))).toBe(true);
    turnOf(t, 0);
    t = cast(t, give(t, 0, spell('Break', 'instant', { generic: 0 }, { target: 'enchantment', effects: [{ k: 'destroy' }] }), 'hand'), obj(aura!));
    expect(t.objects[e]!.def.name).toBe('Endbringer');
    expect(t.objects[e]!.def.activated).toHaveLength(3);
    expect(stats(t, e)).toEqual([7, 7]);
  });
  it('704.5m, 704.5n Imprisoned in the Moon: other Auras go to the graveyard and Equipment comes off', () => {
    const s = board();
    const e = on(s, 'Endbringer', 1);
    const aura = on(s, 'Eldrazi Conscription', 1);
    const gear = on(s, 'Behemoth Sledge', 1);
    s.objects[aura]!.attachedTo = e;
    s.objects[gear]!.attachedTo = e;
    const t = cast(s, inHand(s, 'Imprisoned in the Moon'), obj(e));
    expect(t.objects[e]!.def.type).toBe('land');
    expect(t.players[1]!.graveyard).toContain(aura);
    expect(t.players[1]!.battlefield).toContain(gear);
    expect(t.objects[gear]!.attachedTo).toBeUndefined();
  });
  it('Imprisoned in the Moon: a land keeps its types but only makes {C}; a planeswalker can’t use its abilities', () => {
    const s = board();
    const f = give(s, 1, { ...basic('G'), typeLine: 'Basic Land — Forest', landTypes: ['Forest'] }, 'battlefield');
    const t = cast(s, inHand(s, 'Imprisoned in the Moon'), obj(f));
    expect(t.objects[f]!.def.mana).toEqual({ colors: [], amount: 1 });
    expect(t.objects[f]!.def.typeLine).toContain('Forest');
    const u = on(t, 'Ugin, the Ineffable');
    t.objects[u]!.loyalty = 4;
    const w = cast(t, inHand(t, 'Imprisoned in the Moon'), obj(u));
    expect(w.players[0]!.battlefield).toContain(u);
    expect(legalActions(w).some((a) => a.type === 'Activate' && a.id === u)).toBe(false);
  });
  it('Endbringer untaps in other players’ untap steps, and its second ability stops attacks and blocks', () => {
    const s = board();
    const e = on(s, 'Endbringer');
    const b = give(s, 1, bear(), 'battlefield');
    let t = resolveAll(activate(s, e, (a) => a.ability === 0 && a.target?.t === 'player' && a.target.id === 1));
    expect(t.objects[e]!.tapped).toBe(true);
    t = run(t, (x) => x.active === 1 && x.step === 'main1');
    expect(t.objects[e]!.tapped).toBe(false);
    t = run(t, (x) => x.decider === 0 && x.active === 1 && can(x, 'Activate', e));
    t = resolveAll(activate(t, e, (a) => a.ability === 1 && a.target?.t === 'object' && a.target.id === b));
    t = run(t, (x) => x.step !== 'main1' || x.active !== 1);
    expect(legalActions(t).some((a) => a.type === 'Attack' && a.id === b)).toBe(false);
  });
  it('Eldrazi Displacer: a new object under its owner’s control, tapped (400.7)', () => {
    const s = board();
    const d = on(s, 'Eldrazi Displacer');
    const b = give(s, 1, bear(), 'battlefield');
    s.objects[b]!.counters = 2;
    const tok = give(s, 1, bear('Token'), 'battlefield', { token: true });
    const t = resolveAll(activate(s, d, (a) => a.target?.t === 'object' && a.target.id === b));
    expect(t.players[1]!.battlefield).toContain(b);
    expect(t.objects[b]!.tapped).toBe(true);
    expect(t.objects[b]!.counters).toBe(0);
    const u = resolveAll(activate(s, d, (a) => a.target?.t === 'object' && a.target.id === tok));
    expect(u.players[1]!.battlefield).not.toContain(tok);
  });
  it('Mystic Forge: artifact and colorless spells from the top, not lands, and no haste', () => {
    const s = board();
    const f = on(s, 'Mystic Forge');
    const c = give(s, 0, drazi('Top'), 'library');
    let t = resolveAll(start(s, c));
    expect(t.players[0]!.battlefield).toContain(c);
    expect(hasKeyword(t.objects[c]!, 'haste')).toBe(false);
    const g = give(t, 0, bear('Green'), 'library');
    expect(can(t, 'Cast', g)).toBe(false);
    t = resolveAll(activate(t, f));
    expect(t.players[0]!.exile).toContain(g);
    expect(t.players[0]!.life).toBe(39);
    const w = give(t, 0, card('Wastes'), 'library');
    expect(can(t, 'PlayLand', w)).toBe(false);
  });
  it('Mystic Forge: kickers and emerge can be paid for a spell from the top', () => {
    const s = board();
    on(s, 'Mystic Forge');
    give(s, 1, bear(), 'battlefield');
    const w = give(s, 0, card('Wastescape Battlemage'), 'library');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === w && a.gy === 'top' && a.kicks === 2)).toBe(true);
  });
  it("Ulamog's Nullifier: two cards from exile, then the spell is countered; declining counters nothing", () => {
    const s = board();
    turnOf(s, 1);
    const ex = [give(s, 1, bear('X1'), 'exile'), give(s, 2, bear('X2'), 'exile'), give(s, 3, bear('X3'), 'exile')];
    let t = start(s, give(s, 1, drazi('Victim', 0), 'hand'));
    t = run(t, (x) => x.decider === 0);
    t = start(t, inHand(t, "Ulamog's Nullifier"));
    t = settle(t);
    if (t.targetAsks.length) t = settle(act(t, legalActions(t)[0]!));
    expect(t.upToAsks[0]!.what).toBe('may');
    const no = resolveAll(say(t, 0));
    expect(field(no, 'Victim', 1)).toHaveLength(1);
    t = say(t, 1);
    expect(goal(t)).toBe('process');
    t = resolveAll(choose(choose(t, ex[0]), ex[2]));
    expect(t.players[1]!.graveyard).toEqual(expect.arrayContaining([ex[0]]));
    expect(t.players[3]!.graveyard).toContain(ex[2]);
    expect(field(t, 'Victim', 1)).toHaveLength(0);
  });
  it('Spawnbed Protector: the target is optional, the Scions are not', () => {
    const s = board();
    on(s, 'Spawnbed Protector');
    const none = run(s, (x) => x.active === 1);
    expect(field(none, 'Eldrazi Scion')).toHaveLength(2);
    const g = give(s, 0, drazi('Back'), 'graveyard');
    give(s, 0, bear(), 'graveyard');
    let t = run(s, (x) => x.targetAsks.length > 0);
    const u = run(act(t, find(t, (a) => a.type === 'DeclineTarget')), (x) => x.active === 1);
    expect(field(u, 'Eldrazi Scion')).toHaveLength(2);
    expect(u.players[0]!.graveyard).toContain(g);
    t = run(target(t, g), (x) => x.active === 1);
    expect(t.players[0]!.hand).toContain(g);
    expect(field(t, 'Eldrazi Scion')).toHaveLength(2);
  });
  it('Chittering Dispatcher leaves a Spawn wherever it goes', () => {
    const s = board();
    const d = on(s, 'Chittering Dispatcher');
    const t = cast(s, give(s, 0, spell('Bounce', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'bounce' }] }), 'hand'), obj(d));
    expect(field(t, 'Eldrazi Spawn')).toHaveLength(1);
  });
  it('Sifter of Skulls, Drowner of Hope and Awakening Zone', () => {
    const s = board();
    on(s, 'Sifter of Skulls');
    const b = give(s, 0, bear(), 'battlefield');
    let t = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand'), obj(b));
    expect(field(t, 'Eldrazi Scion')).toHaveLength(1);
    t = cast(t, inHand(t, 'Drowner of Hope'));
    expect(field(t, 'Eldrazi Scion')).toHaveLength(3);
    const foe = give(t, 1, bear(), 'battlefield');
    t = resolveAll(activate(t, field(t, 'Drowner of Hope')[0]!, (a) => a.target?.t === 'object' && a.target.id === foe));
    expect(t.objects[foe]!.tapped).toBe(true);
    // The Scion died too, but it is a token: Sifter of Skulls sees nothing.
    expect(field(t, 'Eldrazi Scion')).toHaveLength(2);
    on(t, 'Awakening Zone');
    turnOf(t, 3);
    t = run(t, (x) => x.active === 0 && x.upToAsks.length > 0);
    t = resolveAll(say(t, 1));
    expect(field(t, 'Eldrazi Spawn')).toHaveLength(1);
  });
});

describe('spells of the deck', () => {
  it('700.2d Eldrazi Confluence offers every set of three modes, repeats included', () => {
    expect(modeTriples(3)).toHaveLength(10);
    expect(modeOptions(card('Eldrazi Confluence').spell)).toHaveLength(10);
    const s = board();
    const e = inHand(s, 'Eldrazi Confluence');
    // Three Scions.
    const t = resolveAll(start(s, e, (a) => a.mode === 9));
    expect(field(t, 'Eldrazi Scion')).toHaveLength(3);
  });
  it('Eldrazi Confluence: the same mode twice can have the same target or two', () => {
    const s = board();
    const a = give(s, 1, bear('A', 6, 6), 'battlefield');
    const b = give(s, 1, bear('B', 5, 5), 'battlefield');
    const e = inHand(s, 'Eldrazi Confluence');
    // +3/-3 twice and a Scion.
    const mode = modeTriples(3).findIndex((x) => x.join() === '0,0,2');
    let t = start(s, e, (x) => x.mode === mode && x.target?.t === 'object' && x.target.id === a);
    const same = resolveAll(pick(t, a));
    expect(same.players[1]!.graveyard).toContain(a);
    t = resolveAll(pick(t, b));
    expect(stats(t, a)).toEqual([9, 3]);
    expect(stats(t, b)).toEqual([8, 2]);
    expect(field(t, 'Eldrazi Scion')).toHaveLength(1);
  });
  it('Warping Wail: each of its three modes', () => {
    const s = board();
    const small = give(s, 1, bear('Tall', 5, 1), 'battlefield');
    const big = give(s, 1, bear('Big', 2, 2), 'battlefield');
    const w = inHand(s, 'Warping Wail');
    const aims = legalActions(s).filter((a) => a.type === 'Cast' && a.id === w && a.mode === 0).map((a) => (a as { target: { id: number } }).target.id);
    expect(aims).toContain(small);
    expect(aims).not.toContain(big);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === w && a.mode === 1)).toBe(false);
    let t = start(s, give(s, 0, spell('Slow', 'sorcery', { generic: 0 }, { effects: [{ k: 'gain', n: 5 }] }), 'hand'));
    t = resolveAll(start(t, w, (a) => a.mode === 1));
    expect(t.players[0]!.life).toBe(40);
    expect(field(resolveAll(start(s, w, (a) => a.mode === 2)), 'Eldrazi Scion')).toHaveLength(1);
  });
  it('101.4 Selective Obliteration: colours are chosen in turn order; multicoloured permanents go', () => {
    const s = board();
    const g = give(s, 1, bear('G'), 'battlefield');
    const r = give(s, 1, bear('R', 1, 1, { colors: ['R'] }), 'battlefield');
    const gold = give(s, 1, bear('Gold', 1, 1, { colors: ['G', 'R'] }), 'battlefield');
    const grey = give(s, 1, drazi(), 'battlefield');
    let t = settle(start(s, inHand(s, 'Selective Obliteration')));
    const order: number[] = [];
    while (goal(t) === 'obliterate') {
      order.push(t.upToAsks[0]!.player);
      t = say(t, 4);
    }
    expect(order).toEqual([0, 1, 2, 3]);
    expect(t.players[1]!.battlefield).toEqual([g, grey]);
    expect(t.players[1]!.exile).toEqual(expect.arrayContaining([r, gold]));
    expect(field(t, 'Wastes')).toHaveLength(6);
  });
  it("Ugin's Insight: scry the greatest mana value, then draw three", () => {
    const s = board();
    give(s, 0, rock('Three', { cost: { generic: 3 } }), 'battlefield');
    const t = settle(start(s, inHand(s, "Ugin's Insight")));
    expect(t.scryAsks[0]).toBeDefined();
    const u = resolveAll(t);
    expect(u.players[0]!.hand).toHaveLength(3);
  });
  it('Ancient Stirrings finds a colorless card, a land too', () => {
    const s = board();
    const w = give(s, 0, card('Wastes'), 'library');
    give(s, 0, bear('Green'), 'library');
    let t = settle(start(s, inHand(s, 'Ancient Stirrings')));
    expect(t.upToAsks[0]!.candidates).toContain(w);
    t = resolveAll(choose(t, w));
    expect(t.players[0]!.hand).toContain(w);
  });
  it("Skittering Invasion and Kozilek's Return", () => {
    const s = board();
    let t = cast(s, inHand(s, 'Skittering Invasion'));
    expect(field(t, 'Eldrazi Spawn')).toHaveLength(5);
    t = cast(t, inHand(t, "Kozilek's Return"));
    expect(field(t, 'Eldrazi Spawn')).toHaveLength(0);
  });
});
