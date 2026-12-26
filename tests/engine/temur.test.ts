import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { castCost, creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

// Temur Roar (Tarkir: Dragonstorm Commander) cards, compiled from the shipped card data.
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
const PASS = (s: GameState) => legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking' || a.type === 'PassMain') ?? (legalActions(s)[0] as Action);

/** Pass priority (taking target asks aimed at `aim`) until an up-to choice is waiting or everything resolved. */
function untilUpTo(s: GameState, aim?: number): GameState {
  for (let n = 0; (s.stack.length > 0 || s.targetAsks.length > 0 || s.modeAsks.length > 0) && !s.upToAsks.length; n++) {
    if (n > 100) throw new Error('stack never emptied');
    const acts = legalActions(s);
    const pick = aim === undefined ? undefined : acts.find((a) => a.type === 'ChooseTarget' && ((a.target.t === 'object' && a.target.id === aim) || (a.target.t === 'player' && a.target.id === aim)));
    s = act(s, pick ?? (s.targetAsks.length || s.modeAsks.length ? (acts[0] as Action) : { type: 'PassPriority' }));
  }
  return s;
}

/** Finish seat 0's turn (through combat with no attackers) and resolve what is left. */
function endTurn(s: GameState): GameState {
  if (s.step === 'main1') s = act(s, { type: 'PassMain' });
  if (s.step === 'attackers') s = act(s, { type: 'DoneAttacking' });
  for (let n = 0; s.active === 0 && n < 60; n++) s = act(s, PASS(s));
  return resolveAll(s);
}

/** Through combat after attacking with `ids` at `target`. */
function fight(s: GameState, ids: number[], target: number): GameState {
  s = attack(s, ids, target);
  for (let n = 0; s.step !== 'main2' && s.status === 'playing' && n < 30; n++) s = resolveAll(act(s, PASS(s)));
  return s;
}

describe('Temur Roar, batch 1', () => {
  it('Eshki grows on each creature spell; power 4+ draws, power 6+ hits each opponent', () => {
    let s = blankGame();
    const e = give(s, 0, card('Eshki, Temur\'s Roar'), 'battlefield', { ready: true });
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'G', 'G']);
    const small = give(s, 0, creature('Small', 1, 1), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === small)));
    expect(s.objects[e]!.counters).toBe(1);
    const hand = s.players[0]!.hand.length;
    const big = give(s, 0, creature('Big', 6, 6, { cost: { generic: 3 } }), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === big)));
    expect(s.objects[e]!.counters).toBe(2);
    expect(s.players[0]!.hand.length).toBe(hand + 1 - 0);
    // Eshki is a 4/4 now: 4 damage to each opponent.
    expect(s.players[1]!.life).toBe(36);
    expect(s.players[3]!.life).toBe(36);
  });

  it('Hammerhead Tyrant bounces up to one permanent with mana value up to the spell\'s', () => {
    let s = blankGame();
    give(s, 0, card('Hammerhead Tyrant'), 'battlefield', { ready: true });
    const cheap = give(s, 1, creature('Cheap', 1, 1, { cost: { generic: 2 } }), 'battlefield', { ready: true });
    const dear = give(s, 1, creature('Dear', 5, 5, { cost: { generic: 6 } }), 'battlefield', { ready: true });
    giveLands(s, 0, ['G', 'G', 'G']);
    const spell = give(s, 0, creature('Three', 2, 2, { cost: { generic: 3 } }), 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === spell));
    const aims = legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a.type === 'ChooseTarget' && a.target.t === 'object' ? a.target.id : -1));
    expect(aims).toContain(cheap);
    expect(aims).not.toContain(dear);
    s = untilUpTo(s, cheap);
    s = resolveAll(s);
    expect(names(s, 1, 'hand')).toContain('Cheap');
  });

  it('Become the Avalanche draws per big creature, then pumps by hand size', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    const b = give(s, 0, creature('Big', 4, 4), 'battlefield', { ready: true });
    give(s, 0, creature('Small', 1, 1), 'battlefield', { ready: true });
    const av = give(s, 0, card('Become the Avalanche'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === av)));
    const h = s.players[0]!.hand.length;
    expect(stats(s, b)).toEqual([4 + h, 4 + h]);
  });

  it('Broodcaller Scourge puts a permanent with mana value up to the Dragons\' total damage from hand', () => {
    let s = blankGame();
    const b = give(s, 0, card('Broodcaller Scourge'), 'battlefield', { ready: true });
    const d = give(s, 0, dragon('Whelp', 2, 2), 'battlefield', { ready: true });
    give(s, 0, creature('Seven', 7, 7, { cost: { generic: 7 } }), 'hand');
    give(s, 0, creature('Eight', 8, 8, { cost: { generic: 8 } }), 'hand');
    s = attack(s, [b, d], 1);
    for (let n = 0; !s.upToAsks.length && n < 30; n++) s = act(s, PASS(s));
    const ask = s.upToAsks[0]!;
    expect(ask.what).toBe('toBattlefield');
    expect(ask.candidates.map((id) => s.objects[id]!.def.name)).toEqual(['Seven']);
    s = resolveAll(act(s, legalActions(s)[0] as Action));
    expect(names(s, 0, 'battlefield')).toContain('Seven');
  });

  it('Keiga steals a creature when it dies', () => {
    let s = blankGame();
    const k = give(s, 0, card('Keiga, the Tide Star'), 'battlefield', { ready: true });
    const foe = give(s, 1, creature('Ogre', 3, 3), 'battlefield', { ready: true });
    s.objects[k]!.damage = 99;
    s = untilUpTo(act(s, { type: 'PassMain' }), foe);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(foe);
  });

  it('Gadrak can\'t attack without four artifacts and makes Treasures for nontoken deaths', () => {
    let s = blankGame();
    const g = give(s, 0, card('Gadrak, the Crown-Scourge'), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === g)).toBe(false);
    s = blankGame();
    give(s, 0, card('Gadrak, the Crown-Scourge'), 'battlefield', { ready: true });
    const a = give(s, 1, creature('A', 1, 1), 'battlefield');
    const b = give(s, 2, creature('B', 1, 1), 'battlefield');
    s.objects[a]!.damage = 5;
    s.objects[b]!.damage = 5;
    s = endTurn(s);
    expect(names(s, 0, 'battlefield').filter((n) => n === 'Treasure').length).toBe(2);
  });

  it('Glorybringer may exert to deal 4 to a non-Dragon; it then skips an untap', () => {
    let s = blankGame();
    const g = give(s, 0, card('Glorybringer'), 'battlefield', { ready: true });
    const ogre = give(s, 1, creature('Ogre', 4, 4), 'battlefield', { ready: true });
    const drake = give(s, 1, dragon('Drake', 2, 2), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: g, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    const aims = legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a.type === 'ChooseTarget' && a.target.t === 'object' ? a.target.id : -1));
    expect(aims).toContain(ogre);
    expect(aims).not.toContain(drake);
    expect(legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
    s = resolveAll(untilUpTo(s, ogre));
    expect(names(s, 1, 'graveyard')).toContain('Ogre');
    expect(s.objects[g]!.exerted).toBe(true);
  });

  it('Nesting Dragon lays an Egg; the Egg hatches a firebreathing Dragon', () => {
    let s = blankGame();
    give(s, 0, card('Nesting Dragon'), 'battlefield', { ready: true });
    const land = give(s, 0, card('Forest'), 'hand');
    s = resolveAll(act(s, { type: 'PlayLand', id: land }));
    const egg = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Dragon Egg')!;
    expect(creatureStats(s, egg)).toEqual([0, 2]);
    egg.damage = 5;
    s = resolveAll(act(s, { type: 'PassMain' }));
    const whelp = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Dragon')!;
    expect(creatureStats(s, whelp)).toEqual([2, 2]);
    expect(whelp.def.activated?.length).toBe(1);
  });

  it('Skarrgan Hellkite: riot is a choice; with a counter it divides 2 damage', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R']);
    const sk = give(s, 0, card('Skarrgan Hellkite'), 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === sk));
    for (let n = 0; !s.upToAsks.length && n < 10; n++) s = act(s, { type: 'PassPriority' });
    // It enters with the choice (702.136a): nothing is on the stack to respond to.
    expect(s.upToAsks[0]).toMatchObject({ goal: 'riot', names: ['A +1/+1 counter', 'Haste'] });
    expect(s.stack).toEqual([]);
    s = resolveAll(act(s, { type: 'UpToChoice', x: 0 }));
    const id = s.players[0]!.battlefield.find((x) => s.objects[x]!.def.name === 'Skarrgan Hellkite')!;
    expect(s.objects[id]!.counters).toBe(1);
    const a = give(s, 1, creature('A', 1, 1), 'battlefield', { ready: true });
    const b = give(s, 2, creature('B', 1, 1), 'battlefield', { ready: true });
    s = untilUpTo(act(s, find(s, (x) => x.type === 'Activate' && x.id === id)));
    expect(s.upToAsks[0]!.what).toBe('divide');
    s = act(s, { type: 'UpToChoice', id: a, x: 1 });
    // Only one more target may share it.
    s = act(s, { type: 'UpToChoice', id: b, x: 1 });
    s = resolveAll(s);
    expect(names(s, 1, 'graveyard')).toContain('A');
    expect(names(s, 2, 'graveyard')).toContain('B');
  });

  it("Storm's Wrath hits each creature and planeswalker for 4", () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    give(s, 1, creature('Ogre', 4, 4), 'battlefield');
    give(s, 1, creature('Giant', 5, 5), 'battlefield');
    const w = give(s, 0, card("Storm's Wrath"), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === w)));
    expect(names(s, 1, 'graveyard')).toEqual(['Ogre']);
  });

  it('Stormbreath Dragon: protection from white, and monstrosity burns by hand size once', () => {
    let s = blankGame();
    const sb = give(s, 0, card('Stormbreath Dragon'), 'battlefield', { ready: true });
    const white = give(s, 1, creature('Knight', 2, 2, { colors: ['W'], keywords: ['flying'] }), 'battlefield', { ready: true });
    for (let k = 0; k < 3; k++) give(s, 1, creature('Card', 1, 1), 'hand');
    expect(s.players[1]!.hand.length).toBe(3);
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === sb)));
    expect(s.objects[sb]!.counters).toBe(3);
    expect(s.players[1]!.life).toBe(37);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === sb)));
    expect(s.objects[sb]!.counters).toBe(3);
    expect(s.players[1]!.life).toBe(37);
    // The white flier can't block it.
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: sb, target: 1 });
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === white)).toBe(false);
  });

  it('Vengeful Ancestor goads; a goaded creature must attack someone else and pings its controller', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const foe = give(s, 1, creature('Ogre', 3, 3), 'battlefield', { ready: true });
    const va = give(s, 0, card('Vengeful Ancestor'), 'hand');
    s = untilUpTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === va)), foe);
    s = resolveAll(s);
    expect(s.objects[foe]!.goaded?.by).toBe(0);
    s = endTurn(s);
    expect(s.active).toBe(1);
    s = act(s, { type: 'PassMain' });
    const attacks = legalActions(s).filter((a) => a.type === 'Attack' && a.id === foe);
    expect(attacks.length).toBeGreaterThan(0);
    expect(attacks.every((a) => a.type === 'Attack' && a.target !== 0)).toBe(true);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(false);
    s = act(s, attacks[0] as Action);
    s = resolveAll(act(s, { type: 'DoneAttacking' }));
    expect(s.players[1]!.life).toBe(39);
  });

  it('Dragonlord Atarka divides 5 damage among opponents\' creatures, chosen', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'G', 'G', 'G', 'G', 'G', 'G']);
    const a = give(s, 1, creature('A', 2, 2), 'battlefield');
    const b = give(s, 2, creature('B', 3, 3), 'battlefield');
    const c = give(s, 3, creature('C', 9, 9), 'battlefield');
    const da = give(s, 0, card('Dragonlord Atarka'), 'hand');
    s = untilUpTo(act(s, find(s, (x) => x.type === 'Cast' && x.id === da)));
    expect(s.upToAsks[0]!.what).toBe('divide');
    // The engine kills the most it can.
    const first = legalActions(s)[0] as Extract<Action, { type: 'UpToChoice' }>;
    expect([a, b]).toContain(first.id);
    s = act(s, { type: 'UpToChoice', id: c, x: 5 });
    s = resolveAll(s);
    expect(s.objects[c]!.damage).toBe(5);
    expect(s.objects[a]!.damage).toBe(0);
  });

  it('Kessig Wolf Run pumps by X with trample', () => {
    let s = blankGame();
    const w = give(s, 0, card('Kessig Wolf Run'), 'battlefield', { ready: true });
    const b = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'G', 'G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === w && a.x === 2 && a.target?.t === 'object' && a.target.id === b)));
    expect(stats(s, b)).toEqual([4, 2]);
    expect(s.objects[b]!.tempKeywords).toContain('trample');
  });

  it('Temple of the Dragon Queen enters untapped with a Dragon in hand; Draconic Lore is cheaper with a Dragon', () => {
    let s = blankGame();
    const t = give(s, 0, card('Temple of the Dragon Queen'), 'hand');
    give(s, 0, dragon('Hand Drake', 2, 2), 'hand');
    s = act(s, { type: 'PlayLand', id: t });
    s = act(s, { type: 'UpToChoice', x: 1 }); // reveal the Dragon
    expect(s.objects[t]!.tapped).toBe(false);
    s = blankGame();
    const t2 = give(s, 0, card('Temple of the Dragon Queen'), 'hand');
    s = act(s, { type: 'PlayLand', id: t2 });
    expect(s.objects[t2]!.tapped).toBe(true);
    const lore = give(s, 0, card('Draconic Lore'), 'hand');
    expect(castCost(s, s.objects[lore]!, 0).generic).toBe(5);
    give(s, 0, dragon('Drake', 2, 2), 'battlefield');
    expect(castCost(s, s.objects[lore]!, 0).generic).toBe(3);
  });

  it('Rapid Hybridization leaves its controller a 3/3 Frog Lizard', () => {
    let s = blankGame();
    giveLands(s, 0, ['U']);
    const foe = give(s, 1, creature('Titan', 9, 9), 'battlefield');
    const rh = give(s, 0, card('Rapid Hybridization'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === rh && a.target?.t === 'object' && a.target.id === foe)));
    expect(names(s, 1, 'graveyard')).toContain('Titan');
    const frog = s.players[1]!.battlefield.map((id) => s.objects[id]!).find((o) => o.def.name === 'Frog Lizard')!;
    expect(creatureStats(s, frog)).toEqual([3, 3]);
  });

  it('Fellwar Stone makes the colours of opponents\' lands; Bountiful Landscape fetches', () => {
    expect(card('Fellwar Stone').mana).toMatchObject({ oppColors: true });
    let s = blankGame();
    const bl = give(s, 0, card('Bountiful Landscape'), 'battlefield', { ready: true });
    const mtn = give(s, 0, card('Mountain'), 'library');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === bl)));
    while (s.searchAsks.length) s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'SearchChoice' && 'name' in a && a.name === 'Mountain') ?? (legalActions(s)[0] as Action)));
    expect(s.players[0]!.battlefield).toContain(mtn);
    expect(s.objects[mtn]!.tapped).toBe(true);
  });

  it('Zenith Festival exiles X cards to play until the end of the next turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const z = give(s, 0, card('Zenith Festival'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === z && a.x === 3)));
    expect(s.players[0]!.exile.filter((id) => s.objects[id]!.impulse).length).toBe(3);
  });
});

describe('Temur Roar dragons in play', () => {
  it('combat with Glorybringer exerted keeps it tapped through the next untap', () => {
    let s = blankGame();
    const g = give(s, 0, card('Glorybringer'), 'battlefield', { ready: true });
    give(s, 1, creature('Ogre', 4, 4), 'battlefield', { ready: true });
    s = fight(s, [g], 1);
    expect(s.objects[g]!.exerted).toBe(true);
    for (let n = 0; s.active !== 0 || s.turn < 5; n++) {
      if (n > 400) throw new Error('never came back');
      s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'PassMain' || a.type === 'DoneAttacking' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    }
    expect(s.objects[g]!.tapped).toBe(true);
    expect(s.objects[g]!.exerted).toBeUndefined();
  });
});

describe('Temur Roar, batch 2', () => {
  const castIt = (s: GameState, pred: (a: Extract<Action, { type: 'Cast' }>) => boolean) => act(s, find(s, (a) => a.type === 'Cast' && pred(a)));

  it('Ureni puts a Dragon from the top eight onto the battlefield; the rest go to the bottom', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'U', 'U', 'R', 'R']);
    const lib0 = s.players[0]!.library.length;
    const d = give(s, 0, dragon('Deep Dragon', 5, 5), 'library');
    for (let k = 0; k < 3; k++) give(s, 0, creature('Bear', 2, 2), 'library');
    const u = give(s, 0, card('Ureni of the Unwritten'), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === u));
    expect(s.upToAsks[0]!.what).toBe('fromTop');
    expect(legalActions(s)[0]).toMatchObject({ type: 'UpToChoice', id: d });
    s = resolveAll(act(s, { type: 'UpToChoice', id: d }));
    expect(names(s, 0, 'battlefield')).toContain('Deep Dragon');
    // The other seven looked-at cards (3 Bears, 4 basics) are now at the bottom.
    expect(s.players[0]!.library.length).toBe(lib0 + 3);
    expect(s.players[0]!.library.slice(0, 7).filter((id) => s.objects[id]!.def.name === 'Bear').length).toBe(3);
  });

  it('Deceptive Frostkite copies only your power-4 creatures, as a flying Dragon', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U', 'U', 'U']);
    give(s, 0, creature('Small', 2, 2), 'battlefield');
    const big = give(s, 0, creature('Rhino', 4, 4, { typeLine: 'Creature — Rhino' }), 'battlefield');
    give(s, 1, creature('Their Giant', 8, 8), 'battlefield');
    const f = give(s, 0, card('Deceptive Frostkite'), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === f));
    expect(s.upToAsks[0]!.candidates).toEqual([big]);
    s = resolveAll(act(s, { type: 'UpToChoice', id: big }));
    const o = s.objects[f]!;
    expect(o.def.name).toBe('Rhino');
    expect(o.def.typeLine).toContain('Dragon');
    expect(o.def.keywords).toContain('flying');
  });

  it('Will of the Temur: one mode without a commander, both with one', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'U', 'R', 'R', 'R', 'R']);
    const art = give(s, 0, { ...creature('Relic', 0, 0), type: 'artifact', typeLine: 'Artifact', cost: { generic: 5 } }, 'battlefield');
    const w = give(s, 0, card('Will of the Temur'), 'hand');
    const casts = legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === w);
    expect(casts.some((a) => a.mode === 2)).toBe(false);
    s = resolveAll(castIt(s, (a) => a.id === w && a.mode === 0 && a.target?.t === 'object' && a.target.id === art));
    const token = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.isToken && o.def.name === 'Relic')!;
    expect(token.def.type).toBe('creature');
    expect(stats(s, token.id)).toEqual([4, 4]);
    expect(token.def.keywords).toContain('flying');

    let t = blankGame();
    giveLands(t, 0, ['G', 'U', 'R', 'R', 'R', 'R']);
    const c = give(t, 0, creature('Boss', 3, 3, { cost: { generic: 6 } }), 'battlefield');
    t.objects[c]!.isCommander = true;
    const w2 = give(t, 0, card('Will of the Temur'), 'hand');
    // Both modes: the player mode takes the Cast's target, the permanent is chosen right after casting.
    t = castIt(t, (a) => a.id === w2 && a.mode === 2 && a.target?.t === 'player' && a.target.id === 0);
    expect(legalActions(t)[0]).toEqual({ type: 'PickTarget', id: c });
    t = resolveAll(act(t, { type: 'PickTarget', id: c }));
    // Both: a token copy of Boss, and the caster draws 6 (Boss's mana value).
    expect(t.players[0]!.battlefield.filter((id) => t.objects[id]!.isToken).length).toBe(1);
    expect(t.players[0]!.hand.length).toBe(6);
  });

  it('Zenith Festival harmonizes from the graveyard: a tapped creature pays its power, then it is exiled', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R']);
    const ogre = give(s, 0, creature('Ogre', 4, 4), 'battlefield');
    const z = give(s, 0, card('Zenith Festival'), 'graveyard');
    const h = find(s, (a) => a.type === 'Cast' && a.id === z && a.harmonize === ogre) as Extract<Action, { type: 'Cast' }>;
    // {X}{R}{R} with 3 lands and a 4-power creature: X = 5.
    expect(h.x).toBe(5);
    s = resolveAll(act(s, h));
    expect(s.objects[ogre]!.tapped).toBe(true);
    expect(s.players[0]!.exile.filter((id) => s.objects[id]!.impulse).length).toBe(5);
    expect(s.players[0]!.exile).toContain(z);
  });

  it('Reflections of Littjara copies spells of the chosen type as tokens', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G']);
    const r = give(s, 0, card('Reflections of Littjara'), 'battlefield');
    s.objects[r]!.chosen = 'Dragon';
    const d = give(s, 0, dragon('Whelp', 2, 2, { cost: { generic: 2 } }), 'hand');
    s = resolveAll(castIt(s, (a) => a.id === d));
    expect(names(s, 0, 'battlefield').filter((n) => n === 'Whelp').length).toBe(2);
  });

  it('Hellkite Courser brings the commander out with haste until the end step', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    const c = give(s, 0, creature('Boss', 5, 5), 'hand');
    s.players[0]!.hand = s.players[0]!.hand.filter((id) => id !== c);
    s.players[0]!.command.push(c);
    s.objects[c]!.isCommander = true;
    const h = give(s, 0, card('Hellkite Courser'), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === h && !a.gy));
    expect(s.upToAsks[0]!.what).toBe('courser');
    s = resolveAll(act(s, { type: 'UpToChoice', id: c }));
    expect(s.players[0]!.battlefield).toContain(c);
    expect(s.objects[c]!.tempKeywords).toContain('haste');
    s = endTurn(s);
    expect(s.players[0]!.command).toContain(c);
  });

  it('Opportunistic Dragon takes a Human, muted, until the Dragon leaves', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const hu = give(s, 1, creature('Knight', 3, 3, { typeLine: 'Creature — Human Knight', keywords: ['vigilance'] }), 'battlefield');
    give(s, 1, creature('Wolf', 3, 3, { typeLine: 'Creature — Wolf' }), 'battlefield');
    const od = give(s, 0, card('Opportunistic Dragon'), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === od), hu);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(hu);
    expect(s.objects[hu]!.noAttack && s.objects[hu]!.noBlock && s.objects[hu]!.blank).toBe(true);
    // The Dragon dies: the Knight goes back, with its abilities.
    const killer = give(s, 0, { ...creature('Doom', 0, 0), type: 'sorcery', typeLine: 'Sorcery', cost: { generic: 0 }, spell: { target: 'creature', effects: [{ k: 'destroy' }] } }, 'hand');
    s = resolveAll(castIt(s, (a) => a.id === killer && a.target?.t === 'object' && a.target.id === od));
    expect(s.players[1]!.battlefield).toContain(hu);
    expect(s.objects[hu]!.blank).toBe(false);
  });

  it('Territorial Hellkite must attack a random opponent, a different one next turn', () => {
    let s = blankGame();
    const h = give(s, 0, card('Territorial Hellkite'), 'battlefield', { ready: true });
    s = resolveAll(act(s, { type: 'PassMain' }));
    for (let n = 0; s.step !== 'attackers' && n < 20; n++) s = resolveAll(act(s, PASS(s)));
    const must = s.objects[h]!.mustAttackP!.player;
    const atk = legalActions(s).filter((a) => a.type === 'Attack' && a.id === h);
    expect(atk.map((a) => (a as Extract<Action, { type: 'Attack' }>).target)).toEqual([must]);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(false);
    s = act(s, atk[0]!);
    expect(s.objects[h]!.lastAttack).toEqual({ turns: s.players[0]!.turns, target: must });
  });

  it("Selvala's Stampede: wild votes bring creatures from the library, free votes from hand", () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    for (let k = 0; k < 2; k++) give(s, 0, creature('Elk', 3, 3), 'library');
    const big = give(s, 0, creature('Titan', 7, 7, { cost: { generic: 7 } }), 'hand');
    const st = give(s, 0, card("Selvala's Stampede"), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === st));
    expect(s.upToAsks[0]!.what).toBe('vote');
    // Caster: free; then the three opponents vote wild.
    s = act(s, { type: 'UpToChoice', x: 1 });
    for (let k = 0; k < 3; k++) s = act(s, { type: 'UpToChoice', x: 0 });
    expect(names(s, 0, 'battlefield').filter((n) => n === 'Elk').length).toBe(2);
    expect(s.upToAsks[0]!.what).toBe('toBattlefield');
    s = resolveAll(act(s, { type: 'UpToChoice', id: big }));
    expect(s.players[0]!.battlefield).toContain(big);
  });

  it('Sarkhan, Soul Aflame may become a copy of an entering Dragon until end of turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const sk = give(s, 0, card('Sarkhan, Soul Aflame'), 'battlefield');
    const d = give(s, 0, dragon('Huge Dragon', 6, 6, { cost: { generic: 2 } }), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === d));
    expect(s.upToAsks[0]!.what).toBe('copy');
    s = resolveAll(act(s, { type: 'UpToChoice', id: d }));
    expect(s.objects[sk]!.def.name).toBe('Sarkhan, Soul Aflame');
    expect(s.objects[sk]!.def.legendary).toBe(true);
    expect(stats(s, sk)).toEqual([6, 6]);
    s = endTurn(s);
    expect(s.objects[sk]!.def.name).toBe('Sarkhan, Soul Aflame');
    expect(stats(s, sk)).toEqual([2, 4]);
    expect(s.objects[sk]!.baseDef).toBeUndefined();
  });

  it('Omens: Flush Out and Dynamic Soar are cast as sorceries, then shuffled into the library', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'G', 'G', 'G']);
    const fe = give(s, 0, card('Stormshriek Feral // Flush Out'), 'hand');
    give(s, 0, creature('Junk', 1, 1), 'hand');
    s = untilUpTo(castIt(s, (a) => a.id === fe && !!a.omen));
    s = resolveAll(s);
    if (s.discards.length) s = resolveAll(act(s, legalActions(s).find((a) => a.type === 'Discard')!));
    expect(s.players[0]!.library).toContain(fe);
    expect(s.objects[fe]!.def.name).toBe('Stormshriek Feral // Flush Out');
    expect(names(s, 0, 'graveyard')).toEqual(['Junk']);
    expect(s.players[0]!.hand.length).toBe(2);

    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const wh = give(s, 0, card('Whirlwing Stormbrood // Dynamic Soar'), 'hand');
    s = resolveAll(castIt(s, (a) => a.id === wh && !!a.omen && a.target?.t === 'object' && a.target.id === bear));
    expect(s.objects[bear]!.counters).toBe(3);
    expect(s.players[0]!.library).toContain(wh);
  });

  it('Whirlwing Stormbrood lets you cast sorceries and Dragons at instant speed', () => {
    let s = blankGame();
    giveLands(s, 1, ['G', 'G']);
    give(s, 1, card('Whirlwing Stormbrood // Dynamic Soar'), 'battlefield');
    const d = give(s, 1, dragon('Whelp', 2, 2, { cost: { generic: 2 } }), 'hand');
    const sorc = give(s, 1, { ...creature('Sorc', 0, 0), type: 'sorcery', typeLine: 'Sorcery', cost: { generic: 1 }, spell: { effects: [{ k: 'draw', n: 1 }] } }, 'hand');
    const bear = give(s, 1, creature('Bear', 2, 2, { cost: { generic: 2 } }), 'hand');
    const atk = give(s, 0, creature('Atk', 2, 2), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: atk, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    const ids = legalActions(s).filter((a) => a.type === 'Cast').map((a) => (a as Extract<Action, { type: 'Cast' }>).id);
    expect(ids).toContain(d);
    expect(ids).toContain(sorc);
    expect(ids).not.toContain(bear);
  });

  it('Reality Shift exiles a creature and its controller manifests a 2/2 that can turn face up', () => {
    let s = blankGame();
    giveLands(s, 0, ['U', 'U']);
    const ogre = give(s, 1, creature('Ogre', 4, 4), 'battlefield');
    const top = give(s, 1, creature('Hidden Beast', 5, 5, { cost: { generic: 1 } }), 'library');
    const r = give(s, 0, card('Reality Shift'), 'hand');
    s = resolveAll(castIt(s, (a) => a.id === r && a.target?.t === 'object' && a.target.id === ogre));
    expect(s.players[1]!.exile).toContain(ogre);
    expect(s.players[1]!.battlefield).toContain(top);
    expect(s.objects[top]!.def.name).toBe('Manifested card');
    expect(stats(s, top)).toEqual([2, 2]);
    expect(s.objects[top]!.def.activated?.length).toBe(1);
  });
});
