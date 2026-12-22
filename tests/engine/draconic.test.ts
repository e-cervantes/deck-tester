import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, manaAvailable, type Action, type CardDef, type GameState } from '../../src/engine';
import { isCreature } from '../../src/engine/game';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

// Draconic Destruction (Starter Commander Decks) cards, compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};

const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const names = (s: GameState, seat: number, zone: 'battlefield' | 'hand' | 'graveyard' | 'exile') => s.players[seat]![zone].map((id) => s.objects[id]!.def.name);
const dragon = (name: string, p: number, t: number, extra: Partial<CardDef> = {}) => creature(name, p, t, { typeLine: 'Creature — Dragon', keywords: ['flying'], ...extra });

/** Pass priority (taking target asks aimed at `aim`) until an up-to choice is waiting or everything resolved. */
function untilUpTo(s: GameState, aim?: number): GameState {
  for (let n = 0; (s.stack.length > 0 || s.targetAsks.length > 0) && !s.upToAsks.length; n++) {
    if (n > 100) throw new Error('stack never emptied');
    const acts = legalActions(s);
    const pick = aim === undefined ? undefined : acts.find((a) => a.type === 'ChooseTarget' && ((a.target.t === 'object' && a.target.id === aim) || (a.target.t === 'player' && a.target.id === aim)));
    s = act(s, pick ?? (s.targetAsks.length ? (acts[0] as Action) : { type: 'PassPriority' }));
  }
  return s;
}

describe('Draconic Destruction', () => {
  it('Atarka gives an attacking Dragon double strike, not other attackers', () => {
    let s = blankGame();
    give(s, 0, card('Atarka, World Render'), 'battlefield', { ready: true });
    const d = give(s, 0, dragon('Whelp', 2, 2), 'battlefield', { ready: true });
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: d, target: 1 });
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    expect(s.objects[d]!.tempKeywords).toContain('doubleStrike');
    expect(s.objects[bear]!.tempKeywords).not.toContain('doubleStrike');
  });

  it('Akoum Hellkite deals 2 damage when a Mountain enters, 1 for another land', () => {
    let s = blankGame();
    give(s, 0, card('Akoum Hellkite'), 'battlefield', { ready: true });
    const foe = give(s, 1, creature('Ogre', 3, 5), 'battlefield', { ready: true });
    const mountain = give(s, 0, card('Mountain'), 'hand');
    s = untilUpTo(act(s, { type: 'PlayLand', id: mountain }), foe);
    expect(s.objects[foe]!.damage).toBe(2);
    s = blankGame();
    give(s, 0, card('Akoum Hellkite'), 'battlefield', { ready: true });
    const foe2 = give(s, 1, creature('Ogre', 3, 5), 'battlefield', { ready: true });
    const forest = give(s, 0, card('Forest'), 'hand');
    s = untilUpTo(act(s, { type: 'PlayLand', id: forest }), foe2);
    expect(s.objects[foe2]!.damage).toBe(1);
  });

  it('Demanding Dragon: the opponent sacrifices a creature of their choice or takes 5', () => {
    const setup = () => {
      const s = blankGame();
      giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
      give(s, 1, creature('Squire', 1, 1), 'battlefield', { ready: true });
      give(s, 1, creature('Titan', 6, 6), 'battlefield', { ready: true });
      const dd = give(s, 0, card('Demanding Dragon'), 'hand');
      return untilUpTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === dd)), 1);
    };
    let s = setup();
    const ask = s.upToAsks[0]!;
    expect(ask.player).toBe(1);
    expect(ask.what).toBe('punish');
    // The engine gives up the small creature.
    expect(legalActions(s)[0]).toEqual({ type: 'UpToChoice', id: ask.best![0] });
    const titan = s.players[1]!.battlefield.find((id) => s.objects[id]!.def.name === 'Titan')!;
    s = resolveAll(act(s, { type: 'UpToChoice', id: titan }));
    expect(names(s, 1, 'graveyard')).toContain('Titan');
    expect(s.players[1]!.life).toBe(40);
    s = setup();
    s = resolveAll(act(s, { type: 'UpToChoice' }));
    expect(s.players[1]!.life).toBe(35);
    expect(s.players[1]!.battlefield.length).toBe(2);
  });

  it('Dragonkin Berserker boasts only after attacking, once a turn, {1} cheaper per Dragon', () => {
    let s = blankGame();
    const b = give(s, 0, card('Dragonkin Berserker'), 'battlefield', { ready: true });
    give(s, 0, dragon('Whelp', 2, 2), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const boast = (st: GameState) => legalActions(st).find((a) => a.type === 'Activate' && a.id === b && st.objects[b]!.def.activated![a.ability]!.boast);
    expect(boast(s)).toBeUndefined();
    // {4}{R} with four lands: the Dragon makes it {3}{R}.
    s = attack(s, [b], 1);
    while (s.step !== 'main2') s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    expect(boast(s)).toBeDefined();
    s = resolveAll(act(s, boast(s)!));
    expect(names(s, 0, 'battlefield').filter((n) => n.includes('Dragon')).length).toBeGreaterThan(0);
    expect(boast(s)).toBeUndefined();
  });

  it('Dream Pillager exiles that many cards, castable this turn (spells only)', () => {
    let s = blankGame();
    const p = give(s, 0, card('Dream Pillager'), 'battlefield', { ready: true });
    s = resolveAll(attack(s, [p], 1));
    while (s.stack.length || s.step === 'blockers') s = act(s, legalActions(s).find((a) => a.type === 'PassPriority') ?? (legalActions(s)[0] as Action));
    s = resolveAll(s);
    const exiled = s.players[0]!.exile.filter((id) => s.objects[id]!.impulse);
    expect(exiled.length).toBe(4);
    expect(s.objects[exiled[0]!]!.impulse!.spellsOnly).toBe(true);
    // The library is all Forests: none of them can be played from exile.
    expect(legalActions(s).some((a) => a.type === 'PlayLand' && exiled.includes(a.id))).toBe(false);
  });

  it('Flameblast Dragon pays {X}{R}: the player picks X, the engine suggests enough to kill', () => {
    let s = blankGame();
    const f = give(s, 0, card('Flameblast Dragon'), 'battlefield', { ready: true });
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: f, target: 1 });
    s = untilUpTo(act(s, { type: 'DoneAttacking' }), ogre);
    expect(s.upToAsks[0]!.what).toBe('payX');
    const acts = legalActions(s);
    expect(acts[0]).toEqual({ type: 'UpToChoice', x: 3 });
    expect(acts).toContainEqual({ type: 'UpToChoice', x: 5 });
    expect(acts).toContainEqual({ type: 'UpToChoice' });
    s = resolveAll(act(s, { type: 'UpToChoice', x: 5 }));
    expect(names(s, 1, 'graveyard')).toContain('Ogre');
    expect(manaAvailable(s, 0).total).toBe(0);
  });

  it('Flameblast Dragon can decline to pay', () => {
    let s = blankGame();
    const f = give(s, 0, card('Flameblast Dragon'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R', 'R']);
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: f, target: 1 });
    s = untilUpTo(act(s, { type: 'DoneAttacking' }), 1);
    s = resolveAll(act(s, { type: 'UpToChoice' }));
    expect(s.players[1]!.life).toBe(40);
    expect(manaAvailable(s, 0).total).toBe(3);
  });

  it('Hoard-Smelter Dragon destroys an artifact and gets +X/+0', () => {
    let s = blankGame();
    const h = give(s, 0, card('Hoard-Smelter Dragon'), 'battlefield', { ready: true });
    const rock = give(s, 1, { id: 'Rock', name: 'Rock', type: 'artifact', cost: { generic: 3 }, power: 0, toughness: 0 } as CardDef, 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === h && a.target?.t === 'object' && a.target.id === rock)));
    expect(names(s, 1, 'graveyard')).toContain('Rock');
    expect(stats(s, h)[0]).toBe(5 + 3);
  });

  it('Mordant Dragon deals its combat damage again to a creature that player controls', () => {
    let s = blankGame();
    const m = give(s, 0, card('Mordant Dragon'), 'battlefield', { ready: true });
    const big = give(s, 1, creature('Wall', 0, 5, { keywords: ['defender'] }), 'battlefield', { ready: true });
    s = attack(s, [m], 1);
    s = resolveAll(s);
    for (let n = 0; s.step !== 'main2' && n < 20; n++) s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.players[1]!.life).toBe(35);
    expect(names(s, 1, 'graveyard')).toContain('Wall');
    expect(s.objects[big]).toBeDefined();
  });

  it('Runehorn Hellkite: activated from the graveyard, it is exiled and each player wheels', () => {
    let s = blankGame();
    const r = give(s, 0, card('Runehorn Hellkite'), 'graveyard');
    give(s, 1, creature('A', 1, 1), 'hand');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === r)));
    expect(s.players[0]!.exile).toContain(r);
    for (const q of s.players) expect(q.hand.length).toBe(7);
    expect(names(s, 1, 'graveyard')).toContain('A');
  });

  it('Sarkhan +1 becomes a 4/4 flying Dragon until end of turn; -6 gives the emblem', () => {
    let s = blankGame();
    const sk = give(s, 0, card('Sarkhan, the Dragonspeaker'), 'battlefield', { ready: true });
    s.objects[sk]!.loyalty = 4;
    const plus = s.objects[sk]!.def.activated!.findIndex((a) => a.loyalty === 1);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === sk && a.ability === plus)));
    const o = s.objects[sk]!;
    expect(isCreature(o)).toBe(true);
    expect(stats(s, sk)).toEqual([4, 4]);
    expect(o.tempKeywords).toEqual(expect.arrayContaining(['flying', 'indestructible', 'haste']));
    expect(legalActions(act(s, { type: 'PassMain' })).some((a) => a.type === 'Attack' && a.id === sk)).toBe(true);
    // The emblem: two more cards each draw step, discard the hand at the end step.
    let e = blankGame();
    const sk2 = give(e, 0, card('Sarkhan, the Dragonspeaker'), 'battlefield', { ready: true });
    e.objects[sk2]!.loyalty = 6;
    const minus = e.objects[sk2]!.def.activated!.findIndex((a) => a.loyalty === -6);
    e = resolveAll(act(e, find(e, (a) => a.type === 'Activate' && a.id === sk2 && a.ability === minus)));
    expect(e.players[0]!.emblems).toEqual(['sarkhan']);
    give(e, 0, creature('Kept', 1, 1), 'hand');
    e = act(e, { type: 'PassMain' });
    e = act(e, { type: 'DoneAttacking' });
    for (let n = 0; e.active === 0 && n < 50; n++) e = act(e, legalActions(e).find((a) => a.type === 'PassPriority' || a.type === 'PassMain') ?? (legalActions(e)[0] as Action));
    expect(e.players[0]!.hand.length).toBe(0);
    expect(names(e, 0, 'graveyard')).toContain('Kept');
  });

  it('Sarkhan stops being a creature at end of turn', () => {
    let s = blankGame();
    const sk = give(s, 0, card('Sarkhan, the Dragonspeaker'), 'battlefield', { ready: true });
    s.objects[sk]!.loyalty = 4;
    const plus = s.objects[sk]!.def.activated!.findIndex((a) => a.loyalty === 1);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === sk && a.ability === plus)));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; s.active === 0 && n < 50; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'PassMain') ?? (legalActions(s)[0] as Action));
    expect(isCreature(s.objects[sk]!)).toBe(false);
    expect(s.objects[sk]!.loyalty).toBe(5);
  });

  it('Thundermaw Hellkite pings and taps only the opponents\' fliers', () => {
    let s = blankGame();
    const mine = give(s, 0, dragon('Mine', 1, 1), 'battlefield', { ready: true });
    const theirs = give(s, 1, dragon('Theirs', 1, 3), 'battlefield', { ready: true });
    const ground = give(s, 1, creature('Ground', 1, 1), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const t = give(s, 0, card('Thundermaw Hellkite'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === t)));
    expect(s.objects[theirs]!.damage).toBe(1);
    expect(s.objects[theirs]!.tapped).toBe(true);
    expect(s.objects[mine]!.damage).toBe(0);
    expect(s.objects[ground]!.damage).toBe(0);
  });

  it('Verix Bladewing kicked creates the legendary Karox Bladewing', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R']);
    const v = give(s, 0, card('Verix Bladewing'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === v && a.kicked === true)));
    const karox = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Karox Bladewing');
    expect(karox?.def.legendary).toBe(true);
    expect(creatureStats(s, karox!)).toEqual([4, 4]);
  });

  it('Foe-Razer Regent fights on entering, and the fighter gets two counters at the end step', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G', 'G']);
    const foe = give(s, 1, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const f = give(s, 0, card('Foe-Razer Regent'), 'hand');
    s = untilUpTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === f)), foe);
    s = resolveAll(s);
    expect(names(s, 1, 'graveyard')).toContain('Bear');
    const regent = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Foe-Razer Regent')!;
    expect(s.objects[regent]!.endCounters).toBe(2);
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; s.active === 0 && n < 50; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'PassMain') ?? (legalActions(s)[0] as Action));
    expect(s.objects[regent]!.counters).toBe(2);
  });

  it('Frontier Siege (Khans) adds {G}{G} at the beginning of each main phase', () => {
    let s = blankGame();
    const fs = give(s, 0, card('Frontier Siege'), 'battlefield');
    s.objects[fs]!.chosen = 'Khans';
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(s);
    expect(s.step).toBe('main2');
    expect(s.players[0]!.pool?.mana.G).toBe(2);
  });

  it('Frontier Siege (Dragons) lets an entering flier fight', () => {
    let s = blankGame();
    const fs = give(s, 0, card('Frontier Siege'), 'battlefield');
    s.objects[fs]!.chosen = 'Dragons';
    const foe = give(s, 1, creature('Elf', 1, 1), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R']);
    const d = give(s, 0, dragon('Drake', 3, 3, { cost: { generic: 2 } }), 'hand');
    s = untilUpTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === d)), foe);
    s = resolveAll(s);
    expect(names(s, 1, 'graveyard')).toContain('Elf');
  });

  it("Hunter's Prowess: +3/+3, trample, and combat damage to a player draws that many", () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G']);
    const b = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const hp = give(s, 0, card("Hunter's Prowess"), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === hp && a.target?.t === 'object' && a.target.id === b)));
    expect(stats(s, b)).toEqual([5, 5]);
    const hand = s.players[0]!.hand.length;
    s = attack(s, [b], 1);
    for (let n = 0; s.step !== 'main2' && n < 20; n++) s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.players[1]!.life).toBe(35);
    expect(s.players[0]!.hand.length).toBe(hand + 5);
  });

  it('Primal Might pumps by X, then the creature fights up to one creature, chosen', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    const b = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const foe = give(s, 1, creature('Ogre', 4, 4), 'battlefield', { ready: true });
    const pm = give(s, 0, card('Primal Might'), 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === pm && a.x === 3 && a.target?.t === 'object' && a.target.id === b));
    s = untilUpTo(s);
    expect(s.upToAsks[0]!.what).toBe('fight');
    expect(legalActions(s)[0]).toEqual({ type: 'UpToChoice', id: foe });
    s = resolveAll(act(s, { type: 'UpToChoice', id: foe }));
    expect(names(s, 1, 'graveyard')).toContain('Ogre');
    expect(s.objects[b]!.damage).toBe(4);
    expect(stats(s, b)).toEqual([5, 5]);
  });

  it('Clan Defiance targets fliers and non-fliers by mode', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'G', 'G', 'G']);
    const flier = give(s, 1, dragon('Drake', 2, 2), 'battlefield', { ready: true });
    const ground = give(s, 1, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const cd = give(s, 0, card('Clan Defiance'), 'hand');
    const casts = legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === cd);
    expect(casts.some((a) => a.target?.t === 'object' && a.target.id === flier && a.mode === 0)).toBe(true);
    expect(casts.some((a) => a.target?.t === 'object' && a.target.id === ground && a.mode === 0)).toBe(false);
    expect(casts.some((a) => a.target?.t === 'object' && a.target.id === ground && a.mode === 1)).toBe(true);
    const hit = casts.find((a) => a.target?.t === 'object' && a.target.id === ground && a.mode === 1 && a.x === 2)!;
    s = resolveAll(act(s, hit));
    expect(names(s, 1, 'graveyard')).toContain('Bear');
  });

  it('Harbinger of the Hunt pings non-fliers or other fliers', () => {
    let s = blankGame();
    const h = give(s, 0, card('Harbinger of the Hunt'), 'battlefield', { ready: true });
    const flier = give(s, 1, dragon('Drake', 1, 1), 'battlefield', { ready: true });
    const ground = give(s, 1, creature('Elf', 1, 1), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R', 'R', 'G', 'G', 'G']);
    const acts = s.objects[h]!.def.activated!;
    const ri = acts.findIndex((a) => a.mana?.R);
    const gi = acts.findIndex((a) => a.mana?.G);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === h && a.ability === ri)));
    expect(names(s, 1, 'graveyard')).toEqual(['Elf']);
    expect(s.objects[h]!.damage).toBe(0);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === h && a.ability === gi)));
    expect(names(s, 1, 'graveyard')).toContain('Drake');
    expect(s.objects[h]!.damage).toBe(0);
    expect(s.objects[flier]).toBeDefined();
    expect(s.objects[ground]).toBeDefined();
  });

  it('Dragon Mage wheels on combat damage', () => {
    let s = blankGame();
    const m = give(s, 0, card('Dragon Mage'), 'battlefield', { ready: true });
    s = attack(s, [m], 1);
    for (let n = 0; s.step !== 'main2' && n < 20; n++) s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    for (const q of s.players) expect(q.hand.length).toBe(7);
  });

  it('Provoke the Trolls, Unleash Fury', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    const b = give(s, 0, creature('Ogre', 3, 4), 'battlefield', { ready: true });
    const pt = give(s, 0, card('Provoke the Trolls'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === pt && a.target?.t === 'object' && a.target.id === b)));
    expect(s.objects[b]!.damage).toBe(3);
    expect(stats(s, b)[0]).toBe(8);
    const uf = give(s, 0, card('Unleash Fury'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === uf && a.target?.t === 'object' && a.target.id === b)));
    expect(stats(s, b)[0]).toBe(16);
  });

  it('Drumhunter draws at the end step with a power 5 creature', () => {
    let s = blankGame();
    give(s, 0, card('Drumhunter'), 'battlefield', { ready: true });
    give(s, 0, creature('Titan', 5, 5), 'battlefield', { ready: true });
    const hand = s.players[0]!.hand.length;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    for (let n = 0; s.active === 0 && n < 50; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'PassMain') ?? (legalActions(s)[0] as Action));
    s = resolveAll(s);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it("Loaming Shaman shuffles the chosen cards from a player's graveyard into their library", () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G']);
    const a = give(s, 1, creature('A', 1, 1), 'graveyard');
    const b = give(s, 1, creature('B', 1, 1), 'graveyard');
    const ls = give(s, 0, card('Loaming Shaman'), 'hand');
    s = untilUpTo(act(s, find(s, (x) => x.type === 'Cast' && x.id === ls)), 1);
    expect(s.upToAsks[0]!.what).toBe('shuffleIn');
    s = act(s, { type: 'UpToChoice', id: a });
    s = resolveAll(act(s, { type: 'UpToChoice' }));
    expect(s.players[1]!.graveyard).toEqual([b]);
    expect(s.players[1]!.library).toContain(a);
  });

  it('Savage Ventmaw adds {R}{R}{R}{G}{G}{G} that lasts the whole turn', () => {
    let s = blankGame();
    const v = give(s, 0, card('Savage Ventmaw'), 'battlefield', { ready: true });
    s = attack(s, [v], 1);
    for (let n = 0; s.step !== 'main2' && n < 20; n++) s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action)));
    expect(s.step).toBe('main2');
    expect(s.players[0]!.pool?.mana).toEqual({ R: 3, G: 3 });
    const big = give(s, 0, creature('Big', 6, 6, { cost: { generic: 6 } }), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === big)));
    expect(names(s, 0, 'battlefield')).toContain('Big');
  });

  it('Atarka Monument becomes a 4/4 flying Dragon; Talisman of Impulse pings you', () => {
    let s = blankGame();
    const m = give(s, 0, card('Atarka Monument'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'G', 'G', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === m && s.objects[m]!.def.activated![a.ability]!.effects[0]!.k === 'animate')));
    expect(isCreature(s.objects[m]!)).toBe(true);
    expect(stats(s, m)).toEqual([4, 4]);
    const t = card('Talisman of Impulse');
    expect(t.mana).toMatchObject({ colors: ['R', 'G'], pain: true });
  });
});
