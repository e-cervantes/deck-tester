import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Doom Prevails (Marvel Super Heroes Commander), batch 2: the cards that needed new engine pieces.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const villain = (name: string, p: number, t: number, extra: Partial<CardDef> = {}) => creature(name, p, t, { typeLine: 'Creature — Human Villain', ...extra });
const artifact = (name: string): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: 2 }, power: 0, toughness: 0 });
const land = (name = 'Swamp'): CardDef => ({ id: name, name, type: 'land', typeLine: `Basic Land — ${name}`, cost: { generic: 0 }, power: 0, toughness: 0 });
const draw1 = spell('Peek', 'sorcery', { generic: 0 }, { effects: [{ k: 'draw', n: 1 }] });
const shock = spell('Zap', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 2 }] });
const tokens = (s: GameState, seat: number, name: string) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === name);

/** Resolve everything; discards take `pick` (or the engine's pick) and trigger targets aim at `aim` when it is offered. */
function settle(s: GameState, pick?: (s: GameState) => number | undefined, aim?: number): GameState {
  for (let n = 0; n < 200 && (s.stack.length || s.discards.length || s.targetAsks.length || s.upToAsks.length || s.modeAsks.length); n++) {
    const acts = legalActions(s);
    if (s.discards.length) {
      const id = pick?.(s);
      s = act(s, id !== undefined ? { type: 'Discard', id } : (acts.find((a) => a.type === 'Discard') as Action));
      continue;
    }
    if (s.targetAsks.length) {
      s = act(s, acts.find((a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === aim) ?? (acts[0] as Action));
      continue;
    }
    if (s.upToAsks.length || s.modeAsks.length) {
      s = act(s, acts[0] as Action);
      continue;
    }
    s = act(s, { type: 'PassPriority' });
  }
  return resolveAll(s);
}

/** Pass until it is `seat`'s turn again, in its first main phase (everyone else does nothing). */
function untilTurnOf(s: GameState, seat: number, skipCurrent = true): GameState {
  let left = skipCurrent;
  for (let n = 0; n < 2000; n++) {
    if (s.active === seat && s.step === 'main1' && !left) return s;
    if (s.active !== seat) left = false;
    const acts = legalActions(s);
    const a = acts.find((x) => x.type === 'PassPriority' || x.type === 'PassMain' || x.type === 'DoneAttacking' || x.type === 'DoneBlocking') ?? (acts[0] as Action);
    s = act(s, a);
  }
  throw new Error('never got there');
}

/** Pass through the rest of combat to the active player's second main phase, resolving what comes up. */
function toMain2(s: GameState, aim?: number): GameState {
  for (let n = 0; n < 200 && s.step !== 'main2'; n++) {
    const acts = legalActions(s);
    s = settle(act(s, acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (acts[0] as Action)), undefined, aim);
  }
  return s;
}
const ability = (s: GameState, id: number, k: string) => (a: Action) => a.type === 'Activate' && a.id === id && JSON.stringify(s.objects[id]!.def.activated?.[a.ability]?.effects).includes(k);

describe('Doom Prevails, batch 2: cards from exile and free casts', () => {
  it('Molecule Man: the first card drawn each turn can be cast for {0}', () => {
    let s = blankGame();
    give(s, 0, card('Molecule Man'), 'battlefield');
    const peek = give(s, 0, draw1, 'hand');
    const bear = give(s, 0, creature('Bear', 2, 2, { cost: { generic: 4 } }), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === peek)));
    expect(s.players[0]!.battlefield).toContain(bear);
  });

  it('Extract Power: the top card of each library can be played free, a permanent under your control', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const ep = give(s, 0, card('Extract Power'), 'hand');
    const theirs = give(s, 1, creature('Ogre', 3, 3, { cost: { generic: 5 } }), 'library');
    const theirLand = give(s, 2, land('Island'), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === ep)));
    expect(s.players[1]!.exile).toContain(theirs);
    const cast = legalActions(s).find((a) => a.type === 'Cast' && a.id === theirs);
    expect(cast).toBeDefined();
    s = settle(act(s, cast as Action));
    expect(s.players[0]!.battlefield).toContain(theirs);
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === theirLand));
    expect(s.players[0]!.battlefield).toContain(theirLand);
    expect(s.players[2]!.exile).not.toContain(theirLand);
  });

  it('Glorious Purpose: the sixth plan counter sacrifices it and exiles four cards to cast free; the rest go to hand', () => {
    let s = blankGame();
    const kang = give(s, 0, card('Kang, Temporal Tyrant'), 'battlefield', { ready: true });
    const gp = give(s, 0, card('Glorious Purpose'), 'battlefield');
    s.objects[gp]!.counters = 5;
    const big = give(s, 0, creature('Big', 6, 6, { cost: { generic: 8 } }), 'library');
    const lnd = give(s, 0, land(), 'library');
    give(s, 0, creature('A', 1, 1), 'library');
    give(s, 0, creature('B', 1, 1), 'library');
    const junk = give(s, 0, creature('Junk', 1, 1), 'library'); // drawn by conniving
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: kang, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s, () => junk);
    expect(s.players[0]!.graveyard).toContain(gp);
    expect(s.objects[kang]!.counters).toBe(2);
    expect(s.players[0]!.hand).toContain(lnd);
    expect(s.objects[big]!.impulse?.free).toBe(true);
    // Back in main 2 the 8-drop is cast for nothing.
    while (s.step !== 'main2') s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === big)));
    expect(s.players[0]!.battlefield).toContain(big);
  });

  it('Helmut Zemo: casts an instant from the graveyard when attacking, exiles it after and gets a counter', () => {
    let s = blankGame();
    giveLands(s, 0, ['R']);
    const zemo = give(s, 0, card('Helmut Zemo, Mastermind'), 'battlefield', { ready: true });
    const zap = give(s, 0, shock, 'graveyard');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: zemo, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s, undefined, zap);
    expect(s.objects[zap]!.zemoFrom).toBe(zemo);
    s = toMain2(s);
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === zap)));
    expect(s.objects[zemo]!.counters).toBe(1);
    expect(s.players[0]!.exile).toContain(zap);
  });

  it('Klaw: combat damage exiles their top card, castable with any mana; playing it gives Klaw indestructible', () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    const klaw = give(s, 0, card('Klaw, Master of Sound'), 'battlefield', { ready: true });
    const zap = give(s, 1, shock, 'library');
    s = settle(attack(s, [klaw], 1));
    while (!s.players[1]!.exile.includes(zap) && s.status === 'playing') s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    s = settle(s);
    expect(s.objects[zap]!.impulse?.by).toBe(0);
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === zap)));
    expect(s.objects[klaw]!.tempKeywords).toContain('indestructible');
    expect(s.players[1]!.graveyard).toContain(zap);
  });

  it('Lady Loki: exiles the first instant, finds a nonland card, deals the difference and casts it free', () => {
    let s = blankGame();
    give(s, 0, card('Lady Loki, Agent of Chaos'), 'battlefield');
    const peek = give(s, 0, draw1, 'hand');
    const ogre = give(s, 0, creature('Ogre', 3, 3, { cost: { generic: 4 } }), 'library');
    give(s, 0, land(), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === peek)));
    expect(s.players[0]!.exile).toContain(peek);
    expect(s.players[0]!.battlefield).toContain(ogre);
    expect(s.players[1]!.life).toBe(36);
  });

  it('Kang Prime: suspends a nonland card from the top, cast free with haste two upkeeps later', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'B', 'B', 'B', 'B']);
    const kp = give(s, 0, card('Kang Prime'), 'hand');
    const ogre = give(s, 0, creature('Ogre', 3, 3, { cost: { generic: 4 } }), 'library');
    give(s, 0, land(), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === kp)));
    expect(s.players[0]!.suspended).toEqual([{ id: ogre, time: 2 }]);
    s = untilTurnOf(s, 0);
    expect(s.players[0]!.suspended).toEqual([{ id: ogre, time: 1 }]);
    s = settle(untilTurnOf(s, 0));
    expect(s.players[0]!.battlefield).toContain(ogre);
    expect(s.objects[ogre]!.tempKeywords).toContain('haste');
  });

  it("Doom's Time Platform: attacking suspends a nonland card from your graveyard", () => {
    let s = blankGame();
    give(s, 0, card("Doom's Time Platform"), 'battlefield');
    const atk = give(s, 0, creature('Grunt', 1, 1), 'battlefield', { ready: true });
    const ogre = give(s, 0, creature('Ogre', 3, 3, { cost: { generic: 4 } }), 'graveyard');
    s = settle(attack(s, [atk], 1), undefined, ogre);
    expect(s.players[0]!.exile).toContain(ogre);
    expect(s.players[0]!.suspended).toEqual([{ id: ogre, time: 2 }]);
  });

  it('Moonstone: a discarded card is exiled and playable until the end of your next turn', () => {
    let s = blankGame();
    give(s, 0, card('Moonstone, Harsh Mistress'), 'battlefield');
    const kang = give(s, 0, card('Kang, Temporal Tyrant'), 'battlefield', { ready: true });
    const ogre = give(s, 0, creature('Ogre', 3, 3, { cost: { generic: 1 } }), 'hand');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: kang, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s, () => ogre);
    expect(s.players[0]!.exile).toContain(ogre);
    expect(s.objects[ogre]!.impulse?.until).toBeGreaterThan(s.turn);
  });

  it('Currency Converter: keeps discarded cards; {T} turns a nonland one into a 2/2 Rogue', () => {
    let s = blankGame();
    const cc = give(s, 0, card('Currency Converter'), 'battlefield');
    const kang = give(s, 0, card('Kang, Temporal Tyrant'), 'battlefield', { ready: true });
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'hand');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: kang, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s, () => ogre);
    expect(s.objects[cc]!.stash).toEqual([ogre]);
    s = toMain2(s);
    s = settle(act(s, find(s, ability(s, cc, 'unstash'))));
    expect(s.players[0]!.graveyard).toContain(ogre);
    expect(tokens(s, 0, 'Rogue')).toHaveLength(1);
  });

  it('Superior Foes of Spider-Man: a spell of mana value 4+ exiles the top card to play', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    give(s, 0, card('Superior Foes of Spider-Man'), 'battlefield');
    const ogre = give(s, 0, creature('Ogre', 3, 3, { cost: { generic: 4 } }), 'hand');
    const top = give(s, 0, land('Mountain'), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === ogre)));
    expect(s.players[0]!.exile).toContain(top);
    expect(legalActions(s).some((a) => a.type === 'PlayLand' && a.id === top)).toBe(true);
  });
});

describe('Doom Prevails, batch 2: combat and choices', () => {
  it('Kang Dynasty: chapter I taps and goads up to one creature of each opponent', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U']);
    const kd = give(s, 0, card('Kang Dynasty'), 'hand');
    const foes = [1, 2, 3].map((seat) => give(s, seat, creature(`Foe${seat}`, 2, 2), 'battlefield'));
    const second = give(s, 1, creature('Foe1b', 1, 1), 'battlefield');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === kd));
    s = act(s, { type: 'PassPriority' });
    // Opponent 1's copy can only target that player's two creatures, or none.
    for (let n = 0; n < 20 && !s.targetAsks.length; n++) s = act(s, { type: 'PassPriority' });
    const opts = legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a.type === 'ChooseTarget' && a.target.t === 'object' ? a.target.id : -1));
    expect(opts.sort()).toEqual([foes[0], second].sort());
    expect(legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
    s = settle(s, undefined, foes[0]);
    for (const f of foes) {
      expect(s.objects[f]!.tapped).toBe(true);
      expect(s.objects[f]!.goaded?.by).toBe(0);
    }
    expect(s.players[0]!.dynasty?.ids.sort()).toEqual(foes.sort());
  });

  it('Kang Dynasty: a marked creature dealing combat damage to a player draws its controller a card', () => {
    let s = blankGame();
    const atk = give(s, 0, creature('Grunt', 1, 1), 'battlefield', { ready: true });
    s.players[0]!.dynasty = { until: s.turn + 4, ids: [atk] };
    const hand = s.players[0]!.hand.length;
    s = settle(attack(s, [atk], 1));
    while (s.step !== 'main2') s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Age of Ultron: chapter I destroys up to one nonartifact creature of each opponent', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B']);
    const au = give(s, 0, card('Age of Ultron'), 'hand');
    const foes = [1, 2, 3].map((seat) => give(s, seat, creature(`Foe${seat}`, 2, 2), 'battlefield'));
    const mine = give(s, 0, creature('Mine', 2, 2), 'battlefield');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === au)));
    for (const f of foes) expect(s.players[s.objects[f]!.owner]!.graveyard).toContain(f);
    expect(s.players[0]!.battlefield).toContain(mine);
  });

  it('Damocles Base: villainous choice, a sacrifice or 2 life and two cards', () => {
    const base = card('Damocles Base, Sword of Kang');
    let s = blankGame();
    const atk = give(s, 0, villain('Base', 5, 5, { triggers: base.triggers }), 'battlefield', { ready: true });
    const victim = give(s, 1, creature('Squire', 1, 1), 'battlefield');
    s = settle(attack(s, [atk], 1));
    while (s.step !== 'main2') s = settle(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.players[1]!.graveyard).toContain(victim);

    let t = blankGame();
    const atk2 = give(t, 0, villain('Base', 5, 5, { triggers: base.triggers }), 'battlefield', { ready: true });
    const hand = t.players[0]!.hand.length;
    t = settle(attack(t, [atk2], 1));
    while (t.step !== 'main2') t = settle(act(t, legalActions(t).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(t)[0] as Action)));
    expect(t.players[1]!.life).toBe(40 - 5 - 2);
    expect(t.players[0]!.hand.length).toBe(hand + 2);
  });

  it('Killmonger: +1/+0 per defending artifact; combat damage makes them sacrifice one and gives a Treasure', () => {
    let s = blankGame();
    const km = give(s, 0, card('Killmonger, Ruthless Usurper'), 'battlefield', { ready: true });
    give(s, 1, artifact('Relic'), 'battlefield');
    give(s, 1, artifact('Idol'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: km, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(stats(s, km)[0]).toBe(5);
    while (s.step !== 'main2') s = settle(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.players[1]!.life).toBe(35);
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.def.type === 'artifact')).toHaveLength(1);
    expect(tokens(s, 0, 'Treasure')).toHaveLength(1);
  });

  it('Batroc: multikicker twice, two counters, then damage equal to its power to up to two creatures', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    const bat = give(s, 0, card('Batroc the Leaper'), 'hand');
    const a = give(s, 1, creature('A', 3, 3), 'battlefield');
    const b = give(s, 2, creature('B', 4, 4), 'battlefield');
    s = settle(act(s, find(s, (x) => x.type === 'Cast' && x.id === bat && x.x === 2)));
    expect(s.objects[bat]!.counters).toBe(2);
    expect(s.players[1]!.graveyard).toContain(a);
    expect(s.players[2]!.graveyard).toContain(b);
  });

  it('Living Laser: an attacking nonlegendary token copy for each card discarded this turn, exiled at end', () => {
    let s = blankGame();
    const ll = give(s, 0, card('Living Laser'), 'battlefield', { ready: true });
    s.players[0]!.discarded = { turn: s.turn, ids: [give(s, 0, land(), 'graveyard'), give(s, 0, land(), 'graveyard')] };
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: ll, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    const copies = tokens(s, 0, 'Living Laser').filter((id) => id !== ll);
    expect(copies).toHaveLength(2);
    expect(s.objects[copies[0]!]!.def.legendary).toBeFalsy();
    expect(s.combat?.attackers.map((x) => x.id)).toEqual(expect.arrayContaining(copies));
    s = toMain2(s);
    expect(s.players[1]!.life).toBe(40 - 12);
  });

  it('Loki, the Deceiver: an attacking Illusion copy of another Villain; Villain damage draws a card', () => {
    let s = blankGame();
    const loki = give(s, 0, card('Loki, the Deceiver'), 'battlefield', { ready: true });
    const goon = give(s, 0, villain('Goon', 3, 3), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: loki, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }), undefined, goon);
    const copy = tokens(s, 0, 'Goon').find((id) => id !== goon) as number;
    expect(copy).toBeDefined();
    expect(s.objects[copy]!.def.typeLine).toContain('Illusion');
    const hand = s.players[0]!.hand.length;
    while (s.step !== 'main2') s = settle(act(s, legalActions(s).find((x) => x.type === 'PassPriority' || x.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it("Loki's Scepter: steals a creature until end of turn, untapped, a hasty Villain", () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R']);
    const sc = give(s, 0, card("Loki's Scepter"), 'hand');
    const ogre = give(s, 1, creature('Ogre', 5, 5), 'battlefield');
    s.objects[ogre]!.tapped = true;
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === sc)), undefined, ogre);
    expect(s.players[0]!.battlefield).toContain(ogre);
    expect(s.objects[ogre]!.tapped).toBe(false);
    expect(s.objects[ogre]!.tempKeywords).toContain('haste');
    s = untilTurnOf(s, 1, false);
    expect(s.players[1]!.battlefield).toContain(ogre);
  });

  it('Puppet Master: goads a creature that can\'t block; goaded creatures hitting an opponent make a Treasure', () => {
    let s = blankGame();
    give(s, 0, card('Puppet Master, String Puller'), 'battlefield');
    const atk = give(s, 0, creature('Grunt', 1, 1), 'battlefield', { ready: true });
    const ogre = give(s, 1, creature('Ogre', 5, 5), 'battlefield');
    s = settle(attack(s, [atk], 1), undefined, ogre);
    expect(s.objects[ogre]!.goaded?.by).toBe(0);
    expect(s.objects[ogre]!.tempKeywords).toContain('cantBlock');

    let t = blankGame();
    give(t, 0, card('Puppet Master, String Puller'), 'battlefield');
    const g = give(t, 2, creature('Goaded', 2, 2), 'battlefield', { ready: true });
    t.objects[g]!.goaded = { by: 0, until: t.turn + 8 };
    t.active = 2;
    t.decider = 2;
    t = settle(attack(t, [g], 1));
    while (t.step !== 'main2') t = settle(act(t, legalActions(t).find((x) => x.type === 'PassPriority' || x.type === 'DoneBlocking') ?? (legalActions(t)[0] as Action)));
    expect(tokens(t, 0, 'Treasure')).toHaveLength(1);
  });

  it('Stilt-Man: Villain combat damage steals a noncreature, nonland permanent until the end of your next turn', () => {
    let s = blankGame();
    const sm = give(s, 0, card('Stilt-Man, Towering Terror'), 'battlefield', { ready: true });
    const relic = give(s, 1, artifact('Relic'), 'battlefield');
    give(s, 2, artifact('Other'), 'battlefield');
    s = settle(attack(s, [sm], 1));
    while (s.step !== 'main2') s = settle(act(s, legalActions(s).find((x) => x.type === 'PassPriority' || x.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)), undefined, relic);
    expect(s.players[0]!.battlefield).toContain(relic);
    expect(s.objects[relic]!.returnTurn2).toBeGreaterThan(s.turn);
  });

  it('Archnemesis: attacking the enchanted player drains 2, draws a card and gains 2', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'B', 'B']);
    const an = give(s, 0, card('Archnemesis'), 'hand');
    const atk = give(s, 0, creature('Grunt', 1, 1), 'battlefield', { ready: true });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === an && a.target?.t === 'player' && a.target.id === 2)));
    expect(s.objects[an]!.enchantedPlayer).toBe(2);
    const hand = s.players[0]!.hand.length;
    s = settle(attack(s, [atk], 2));
    expect(s.players[2]!.life).toBe(40 - 2 - 1);
    expect(s.players[0]!.life).toBe(42);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Typhoid Mary: a random mode without a discard this turn, chosen after one', () => {
    let s = blankGame();
    const tm = give(s, 0, card('Typhoid Mary, Fractured'), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: tm, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(s.modeAsks).toHaveLength(0);

    let t = blankGame();
    const tm2 = give(t, 0, card('Typhoid Mary, Fractured'), 'battlefield', { ready: true });
    t.players[0]!.discarded = { turn: t.turn, ids: [give(t, 0, land(), 'graveyard')] };
    t = act(t, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: tm2, target: 1 });
    t = act(t, { type: 'DoneAttacking' });
    expect(t.modeAsks).toHaveLength(1);
  });

  it('Tri-Sentinel: 3 damage to up to one creature of each opponent; unearth returns it hasty, exiled at end of turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W']);
    const ts = give(s, 0, card('Tri-Sentinel, Act of Vengeance'), 'hand');
    const foes = [1, 2, 3].map((seat) => give(s, seat, creature(`Foe${seat}`, 3, 3), 'battlefield'));
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === ts)));
    for (const f of foes) expect(s.players[s.objects[f]!.owner]!.graveyard).toContain(f);

    let t = blankGame();
    giveLands(t, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W']);
    const ts2 = give(t, 0, card('Tri-Sentinel, Act of Vengeance'), 'graveyard');
    t = settle(act(t, find(t, (a) => a.type === 'Activate' && a.id === ts2)));
    expect(t.players[0]!.battlefield).toContain(ts2);
    expect(t.objects[ts2]!.tempKeywords).toContain('haste');
    t = untilTurnOf(t, 1, false);
    expect(t.players[0]!.exile).toContain(ts2);
  });
});

describe('Doom Prevails, batch 2: lands, artifacts and spells', () => {
  it('Black Market Connections: choosing all three modes', () => {
    let s = blankGame();
    give(s, 0, card('Black Market Connections'), 'battlefield');
    s = untilTurnOf(s, 0);
    for (let n = 0; n < 10 && !s.modeAsks.length; n++) s = act(s, { type: 'PassPriority' });
    const modes = legalActions(s).filter((a) => a.type === 'ChooseMode');
    expect(modes).toHaveLength(7);
    const hand = s.players[0]!.hand.length;
    s = settle(act(s, modes.find((a) => a.type === 'ChooseMode' && a.mode === 6) as Action));
    expect(s.players[0]!.life).toBe(40 - 6);
    expect(tokens(s, 0, 'Treasure')).toHaveLength(1);
    expect(tokens(s, 0, 'Shapeshifter')).toHaveLength(1);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Lethal Scheme: destroys the target and each creature that convoked it connives', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B']);
    const ls = give(s, 0, card('Lethal Scheme'), 'hand');
    const helpers = [give(s, 0, villain('H1', 1, 1), 'battlefield'), give(s, 0, villain('H2', 1, 1), 'battlefield')];
    const foe = give(s, 1, creature('Foe', 5, 5), 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === ls && a.target?.t === 'object' && a.target.id === foe)));
    expect(s.players[1]!.graveyard).toContain(foe);
    for (const h of helpers) expect(s.objects[h]!.tapped).toBe(true);
    // Two connives: two cards drawn, two discarded (the hand loses Lethal Scheme itself).
    expect(s.players[0]!.hand.length).toBe(hand - 1);
    expect(s.players[0]!.graveyard.length).toBeGreaterThanOrEqual(3);
  });

  it("Progenitor's Icon: the next spell of the chosen type can be cast at instant speed", () => {
    let s = blankGame();
    const icon = give(s, 0, card("Progenitor's Icon"), 'battlefield');
    s.objects[icon]!.chosen = 'Villain';
    giveLands(s, 0, ['B', 'B']);
    const goon = give(s, 0, villain('Goon', 2, 2, { cost: { generic: 1 } }), 'hand');
    const nop = give(s, 0, spell('Nothing', 'instant', { generic: 0 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    s = act(s, find(s, ability(s, icon, 'flashNext')));
    s = resolveAll(s);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === nop));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === goon)).toBe(true);
  });

  it('Spark Double: a nonlegendary copy of your creature with an extra +1/+1 counter', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U']);
    give(s, 0, card('Kang, Temporal Tyrant'), 'battlefield');
    const sd = give(s, 0, card('Spark Double'), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === sd)));
    expect(s.objects[sd]!.def.name).toBe('Kang, Temporal Tyrant');
    expect(s.objects[sd]!.def.legendary).toBeFalsy();
    expect(s.objects[sd]!.counters).toBe(1);
    expect(s.players[0]!.battlefield).toHaveLength(6);
  });

  it('Titan of Littjara: draws a card per other creature sharing a type, then discards one', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U']);
    const ti = give(s, 0, card('Titan of Littjara'), 'hand');
    give(s, 0, creature('Mirror', 1, 1, { typeLine: 'Creature — Illusion' }), 'battlefield');
    give(s, 0, creature('Mask', 1, 1, { typeLine: 'Creature — Illusion' }), 'battlefield');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === ti)));
    expect(s.players[0]!.hand).toHaveLength(1);
    expect(s.players[0]!.graveyard).toHaveLength(1);
  });

  it('Villainous Hideout: any colour for Villain spells only; {3},{T} makes a Villain connive', () => {
    let s = blankGame();
    const vh = give(s, 0, card('Villainous Hideout'), 'battlefield');
    const goon = give(s, 0, villain('Goon', 2, 2, { cost: { generic: 0, R: 1 }, colors: ['R'] }), 'hand');
    const bear = give(s, 0, creature('Bear', 2, 2, { cost: { generic: 0, R: 1 }, colors: ['R'] }), 'hand');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === goon)).toBe(true);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === bear)).toBe(false);
    giveLands(s, 0, ['B', 'B', 'B']);
    const v = give(s, 0, villain('Thug', 2, 2), 'battlefield');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === vh && a.target?.t === 'object' && a.target.id === v)), () => bear);
    expect(s.objects[v]!.counters).toBe(1);
  });

  it('Endless Ranks of HYDRA: a token per opponent; returns to hand for {1}{B} when your commander attacks', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const er = give(s, 0, card('Endless Ranks of HYDRA'), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === er)));
    expect(tokens(s, 0, 'Villain')).toHaveLength(3);
    expect(s.players[0]!.graveyard).toContain(er);

    let t = blankGame();
    giveLands(t, 0, ['B', 'B']);
    const er2 = give(t, 0, card('Endless Ranks of HYDRA'), 'graveyard');
    const cmd = give(t, 0, creature('Boss', 3, 3), 'battlefield', { ready: true });
    t.objects[cmd]!.isCommander = true;
    t = settle(attack(t, [cmd], 1));
    expect(t.players[0]!.hand).toContain(er2);
  });
});
