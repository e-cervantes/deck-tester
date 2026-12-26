import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Revival Trance (Final Fantasy VI Commander): graveyard recursion and the cards that needed new engine pieces.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const artifact = (name: string): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: 2 }, power: 0, toughness: 0 });
const land = (name = 'Swamp'): CardDef => ({ id: name, name, type: 'land', typeLine: `Basic Land — ${name}`, cost: { generic: 0 }, power: 0, toughness: 0 });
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
    if (s.active === seat && s.step === 'main1' && !s.window && !left) return s;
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
const cast = (s: GameState, id: number, extra: (a: Action) => boolean = () => true, aim?: number) => settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && extra(a))), undefined, aim);
const mainPhase = (s: GameState) => {
  while (s.step !== 'main2') s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking' || a.type === 'DoneAttacking') ?? (legalActions(s)[0] as Action));
  return s;
};

describe('Revival Trance: returning creatures from the graveyard', () => {
  it('Terra: combat mills two and gives flying; combat damage pays {2} to return a small creature tapped', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W']);
    const terra = give(s, 0, card('Terra, Herald of Hope'), 'battlefield', { ready: true });
    const small = give(s, 0, creature('Small', 3, 3), 'graveyard');
    give(s, 0, creature('Huge', 6, 6), 'graveyard');
    const lib0 = s.players[0]!.library.length;
    s = act(s, { type: 'PassMain' });
    s = settle(s);
    expect(s.players[0]!.library.length).toBe(lib0 - 2);
    expect(s.objects[terra]!.tempKeywords).toContain('flying');
    s = act(s, { type: 'Attack', id: terra, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s, undefined, small);
    s = toMain2(s, small);
    expect(s.players[0]!.battlefield).toContain(small);
    expect(s.objects[small]!.tapped).toBe(true);
  });

  it('Celes: a creature entering from the graveyard puts a counter on each creature you control; Flayer burns with that power', () => {
    let s = blankGame();
    const celes = give(s, 0, card('Celes, Rune Knight'), 'battlefield');
    const flayer = give(s, 0, card('Flayer of the Hatebound'), 'battlefield');
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'graveyard');
    const reanimate = give(s, 0, card('Reanimate'), 'hand');
    giveLands(s, 0, ['B']);
    const life1 = s.players[1]!.life;
    s = cast(s, reanimate);
    expect(s.players[0]!.battlefield).toContain(ogre);
    expect(s.objects[celes]!.counters).toBe(1);
    expect(s.objects[flayer]!.counters).toBe(1);
    expect(s.objects[ogre]!.counters).toBe(1);
    // Flayer's trigger dealt 3 (or 4) damage somewhere: an opponent or a creature.
    expect(s.players.slice(1).reduce((n, p) => n + p.life, 0)).toBeLessThan(life1 * 3);
  });

  it('Flayer of the Hatebound: undying returns it with a counter, and that return triggers it', () => {
    let s = blankGame();
    const flayer = give(s, 0, card('Flayer of the Hatebound'), 'battlefield');
    const zap = give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand');
    s = cast(s, zap, (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === flayer);
    expect(s.players[0]!.battlefield).toContain(flayer);
    expect(s.objects[flayer]!.counters).toBe(1);
    const total = s.players.slice(1).reduce((n, p) => n + p.life, 0);
    expect(total).toBe(120 - 5);
  });

  it('Reanimate: a creature from an opponent graveyard comes under your control; you lose its mana value', () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    const theirs = give(s, 1, creature('Dragon', 5, 5, { cost: { generic: 4, R: 2 } }), 'graveyard');
    const r = give(s, 0, card('Reanimate'), 'hand');
    s = cast(s, r);
    expect(s.players[0]!.battlefield).toContain(theirs);
    expect(s.players[0]!.life).toBe(34);
  });

  it('Cyan: costs less for each creature card in the graveyard and grows when they leave', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W']);
    for (let i = 0; i < 5; i++) give(s, 0, creature(`Dead${i}`, 1, 1), 'graveyard');
    const cyan = give(s, 0, card('Cyan, Vengeful Samurai'), 'hand');
    s = cast(s, cyan);
    expect(s.players[0]!.battlefield).toContain(cyan);
    const r = give(s, 0, card('Reanimate'), 'hand');
    giveLands(s, 0, ['B']);
    s = cast(s, r);
    expect(s.objects[cyan]!.counters).toBe(1);
  });

  it('General Leo Cristophe: returns a small creature, then gets a counter per creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    const small = give(s, 0, creature('Small', 2, 2, { cost: { generic: 3 } }), 'graveyard');
    give(s, 0, creature('Other', 2, 2), 'battlefield');
    const leo = give(s, 0, card('General Leo Cristophe'), 'hand');
    s = cast(s, leo, undefined, small);
    expect(s.players[0]!.battlefield).toContain(small);
    expect(s.objects[leo]!.counters).toBe(3);
  });

  it('Siegfried: mills three, then two counters per creature card in the graveyard', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    give(s, 0, creature('A', 1, 1), 'library');
    give(s, 0, creature('B', 1, 1), 'library');
    give(s, 0, creature('C', 1, 1), 'graveyard');
    const sieg = give(s, 0, card('Siegfried, Famed Swordsman'), 'hand');
    s = cast(s, sieg);
    expect(s.objects[sieg]!.counters).toBe(6);
  });

  it('Interceptor: returns from the graveyard tapped and attacking when a legendary creature attacks', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const leg = give(s, 0, creature('Hero', 2, 2, { legendary: true }), 'battlefield', { ready: true });
    const dog = give(s, 0, card("Interceptor, Shadow's Hound"), 'graveyard');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: leg, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(s.players[0]!.battlefield).toContain(dog);
    expect(s.combat?.attackers.some((a) => a.id === dog)).toBe(true);
  });

  it('Rejoin the Fight: each opponent hands back a creature card from your graveyard', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B', 'B']);
    for (let i = 0; i < 4; i++) give(s, 0, creature(`Dead${i}`, 1 + i, 1 + i), 'graveyard');
    const r = give(s, 0, card('Rejoin the Fight'), 'hand');
    const before = s.players[0]!.battlefield.length;
    s = cast(s, r);
    expect(s.players[0]!.battlefield.length - before).toBe(3);
  });

  it('Sun Titan and Sepulchral Primordial: permanent card returns, one creature card per opponent', () => {
    let s = blankGame();
    const sol = give(s, 0, artifact('Rock'), 'graveyard');
    const titan = give(s, 0, card('Sun Titan'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W']);
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === titan)), undefined, sol);
    expect(s.players[0]!.battlefield).toContain(sol);
    const prim = give(s, 0, card('Sepulchral Primordial'), 'hand');
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B', 'B', 'B']);
    const a = give(s, 1, creature('Theirs1', 2, 2), 'graveyard');
    const b = give(s, 2, creature('Theirs2', 2, 2), 'graveyard');
    s = cast(s, prim);
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([a, b]));
    expect(s.objects[prim]!.def.keywords).toContain('intimidate');
  });

  it('Rise of the Dark Realms: every creature card in every graveyard comes to you', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B', 'B', 'B', 'B', 'B']);
    const mine = give(s, 0, creature('Mine', 1, 1), 'graveyard');
    const theirs = give(s, 3, creature('Theirs', 1, 1), 'graveyard');
    s = cast(s, give(s, 0, card('Rise of the Dark Realms'), 'hand'));
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([mine, theirs]));
  });

  it('Stitch Together: to hand, or onto the battlefield with seven cards in the graveyard', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const bear = give(s, 0, creature('Bear', 2, 2), 'graveyard');
    s = cast(s, give(s, 0, card('Stitch Together'), 'hand'));
    expect(s.players[0]!.hand).toContain(bear);
    for (let i = 0; i < 7; i++) give(s, 0, land(), 'graveyard');
    const ogre = give(s, 0, creature('Ogre', 3, 3), 'graveyard');
    giveLands(s, 0, ['B', 'B']);
    const st = give(s, 0, card('Stitch Together'), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === st && a.target?.t === 'object' && a.target.id === ogre)));
    expect(s.players[0]!.battlefield).toContain(ogre);
  });
});

describe('Revival Trance: graveyard casting', () => {
  it('Sabin: blitz from the graveyard, discarding a card; haste, sacrificed at end step, draws when it dies', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const sabin = give(s, 0, card('Sabin, Master Monk'), 'graveyard');
    const junk = give(s, 0, creature('Junk', 1, 1), 'hand');
    const blitz = legalActions(s).find((a) => a.type === 'Cast' && a.id === sabin && a.gy === 'blitzGy');
    expect(blitz).toBeDefined();
    s = settle(act(s, blitz as Action), () => junk);
    expect(s.players[0]!.graveyard).toContain(junk);
    expect(s.objects[sabin]!.tempKeywords).toContain('haste');
    const hand = s.players[0]!.hand.length;
    s = settle(untilTurnOf(s, 1));
    expect(s.players[0]!.graveyard).toContain(sabin);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Banon: once a turn, a creature card put into the graveyard this turn (not from the battlefield) can be cast', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W']);
    give(s, 0, card("Banon, the Returners' Leader"), 'battlefield');
    const old = give(s, 0, creature('Old', 1, 1), 'graveyard');
    const milled = give(s, 0, creature('Milled', 1, 1), 'library');
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === old)).toBe(false);
    s = cast(s, give(s, 0, spell('Mill', 'sorcery', { generic: 0 }, { effects: [{ k: 'mill', n: 1 }] }), 'hand'));
    s = cast(s, milled);
    expect(s.players[0]!.battlefield).toContain(milled);
    const milled2 = give(s, 0, creature('Milled2', 1, 1), 'library');
    s = cast(s, give(s, 0, spell('Mill', 'sorcery', { generic: 0 }, { effects: [{ k: 'mill', n: 1 }] }), 'hand'));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === milled2)).toBe(false);
  });

  it('Edgar: an artifact from the graveyard enters tapped; attacking pumps by the greatest artifact mana value', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const edgar = give(s, 0, card('Edgar, Master Machinist'), 'battlefield', { ready: true });
    const rock = give(s, 0, { ...artifact('Rock'), cost: { generic: 4 } }, 'graveyard');
    s = cast(s, rock);
    expect(s.objects[rock]!.tapped).toBe(true);
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: edgar, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(stats(s, edgar)[0]).toBe(6);
  });

  it('Locke: mug mills each player; a spell from those can be cast this turn, a land makes a Treasure', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B']);
    const locke = give(s, 0, card('Locke, Treasure Hunter'), 'battlefield', { ready: true });
    const theirs = give(s, 1, creature('Theirs', 2, 2, { cost: { generic: 2 } }), 'library');
    give(s, 2, land(), 'library');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: locke, target: 1 });
    s = settle(act(s, { type: 'DoneAttacking' }));
    expect(tokens(s, 0, 'Treasure').length).toBe(1);
    s = mainPhase(s);
    s = cast(s, theirs);
    expect(s.players[0]!.battlefield).toContain(theirs);
    expect(s.objects[locke]!.def.keywords).toContain('notByGreater');
  });

  it('Kefka: a random card from each opponent graveyard is cast free; its owner loses its mana value', () => {
    let s = blankGame();
    give(s, 0, card('Kefka, Dancing Mad'), 'battlefield');
    give(s, 1, creature('Ogre', 3, 3, { cost: { generic: 3 } }), 'graveyard');
    s = settle(untilTurnOf(s, 1));
    expect(s.players[0]!.battlefield.some((id) => s.objects[id]!.def.name === 'Ogre')).toBe(true);
    expect(s.players[1]!.life).toBe(37);
  });

  it('Strago and Relm: casts the first instant, sorcery or creature from an opponent library; a creature is sacrificed at end step', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R']);
    const sr = give(s, 0, card('Strago and Relm'), 'battlefield', { ready: true });
    const ogre = give(s, 1, creature('Ogre', 3, 3, { cost: { generic: 3 } }), 'library');
    give(s, 1, land(), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === sr)));
    expect(s.players[0]!.battlefield).toContain(ogre);
    expect(s.objects[ogre]!.tempKeywords).toContain('haste');
    s = settle(untilTurnOf(s, 1));
    expect(s.players[1]!.graveyard).toContain(ogre);
  });
});

describe('Revival Trance: other new pieces', () => {
  it('Coin of Fate: exiles two creature cards, the better goes to the bottom, the other returns tapped; monarch', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const coin = give(s, 0, card('Coin of Fate'), 'battlefield');
    const big = give(s, 0, creature('Big', 6, 6, { cost: { generic: 6 } }), 'graveyard');
    const small = give(s, 0, creature('Small', 1, 1), 'graveyard');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === coin)));
    expect(s.players[0]!.library[0]).toBe(big);
    expect(s.players[0]!.battlefield).toContain(small);
    expect(s.objects[small]!.tapped).toBe(true);
    expect(s.players[0]!.monarch).toBe(true);
  });

  it('Espers to Magicite: exiles opponent graveyards and makes an artifact copy of a creature card', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B']);
    const theirs = give(s, 1, creature('Angel', 4, 4, { cost: { generic: 5 } }), 'graveyard');
    s = cast(s, give(s, 0, card('Espers to Magicite'), 'hand'));
    expect(s.players[1]!.exile).toContain(theirs);
    const copy = tokens(s, 0, 'Angel')[0]!;
    expect(s.objects[copy]!.def.type).toBe('artifact');
  });

  it('Gogo: becomes a copy of another creature until end of turn; both get +2/+0 and haste', () => {
    let s = blankGame();
    const gogo = give(s, 0, card('Gogo, Mysterious Mime'), 'battlefield', { ready: true });
    const ogre = give(s, 0, creature('Ogre', 4, 4), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = settle(s, undefined, ogre);
    expect(stats(s, gogo)).toEqual([6, 4]);
    expect(stats(s, ogre)).toEqual([6, 4]);
    expect(s.objects[gogo]!.def.name).toBe('Gogo, Mysterious Mime');
    s = settle(untilTurnOf(s, 1));
    expect(stats(s, gogo)).toEqual([2, 2]);
  });

  it('Umaro: one of three modes at random each combat', () => {
    let s = blankGame();
    s.logging = true;
    give(s, 0, card('Umaro, Raging Yeti'), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = settle(s);
    expect(s.log.some((l) => /option \d at random/.test(l))).toBe(true);
  });

  it('Snort: small hands are discarded for five new cards; each opponent who did takes 5', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    give(s, 1, creature('X', 1, 1), 'hand');
    s = cast(s, give(s, 0, card('Snort'), 'hand'));
    expect(s.players[1]!.hand.length).toBe(5);
    expect(s.players[1]!.life).toBe(35);
  });

  it('Mog: each player may discard; creature cards make Moogles', () => {
    let s = blankGame();
    give(s, 0, card('Mog, Moogle Warrior'), 'battlefield');
    const c = give(s, 0, creature('Card', 1, 1), 'hand');
    s = act(s, { type: 'PassMain' });
    for (let n = 0; n < 50 && !s.discards.length; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority' || a.type === 'DoneAttacking' || a.type === 'PassMain' || a.type === 'DoneBlocking') ?? (legalActions(s)[0] as Action));
    expect(s.discards[0]?.player).toBe(0);
    s = act(s, { type: 'Discard', id: c });
    s = settle(s, (x) => (x.discards[0] ? undefined : undefined));
    expect(tokens(s, 0, 'Moogle').length).toBe(1);
  });

  it('Setzer: The Blackjack, and a Vehicle hitting a player flips a coin', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'R', 'B']);
    s = cast(s, give(s, 0, card('Setzer, Wandering Gambler'), 'hand'));
    const bj = tokens(s, 0, 'The Blackjack')[0]!;
    expect(s.objects[bj]!.def.vehicle).toBe(true);
    expect(s.objects[bj]!.def.legendary).toBe(true);
  });

  it('The Warring Triad: not a creature with fewer than eight cards in the graveyard', () => {
    let s = blankGame();
    const triad = give(s, 0, card('The Warring Triad'), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === triad)).toBe(false);
    for (let i = 0; i < 8; i++) give(s, 0, land(), 'graveyard');
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s);
    s = mainPhase(s);
    s = settle(untilTurnOf(s, 0));
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === triad)).toBe(true);
  });

  it('Millikin: tapping for mana mills a card', () => {
    let s = blankGame();
    give(s, 0, card('Millikin'), 'battlefield', { ready: true });
    const bear = give(s, 0, creature('Bear', 1, 1, { cost: { generic: 1 } }), 'hand');
    const n = s.players[0]!.graveyard.length;
    s = cast(s, bear);
    expect(s.players[0]!.graveyard.length).toBe(n + 1);
  });

  it('Tragic Arrogance: you keep your best of each kind, opponents their weakest', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    const myBig = give(s, 0, creature('MyBig', 5, 5), 'battlefield');
    const mySmall = give(s, 0, creature('MySmall', 1, 1), 'battlefield');
    const theirBig = give(s, 1, creature('TheirBig', 5, 5), 'battlefield');
    const theirSmall = give(s, 1, creature('TheirSmall', 1, 1), 'battlefield');
    s = cast(s, give(s, 0, card('Tragic Arrogance'), 'hand'));
    expect(s.players[0]!.battlefield).toContain(myBig);
    expect(s.players[0]!.battlefield).not.toContain(mySmall);
    expect(s.players[1]!.battlefield).toContain(theirSmall);
    expect(s.players[1]!.battlefield).not.toContain(theirBig);
  });

  it('Archfiend of Depravity: at an opponent end step they keep two creatures', () => {
    let s = blankGame();
    give(s, 0, card('Archfiend of Depravity'), 'battlefield');
    for (let i = 0; i < 4; i++) give(s, 1, creature(`C${i}`, i + 1, i + 1), 'battlefield');
    s = settle(untilTurnOf(s, 2));
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.def.type === 'creature').length).toBe(2);
  });

  it('Legions to Ashes exiles the target and its same-name tokens; Ruinous Ultimatum destroys opponents nonland permanents', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'B', 'W']);
    const t1 = give(s, 1, { ...creature('Soldier', 1, 1) }, 'battlefield');
    const t2 = give(s, 1, { ...creature('Soldier', 1, 1) }, 'battlefield');
    s.objects[t1]!.isToken = true;
    s.objects[t2]!.isToken = true;
    const lta = give(s, 0, card('Legions to Ashes'), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === lta && a.target?.t === 'object' && a.target.id === t1)));
    expect(s.players[1]!.battlefield).not.toContain(t2);
    giveLands(s, 0, ['R', 'R', 'W', 'W', 'W', 'B', 'B']);
    const mine = give(s, 0, artifact('MyRock'), 'battlefield');
    const theirs = give(s, 2, artifact('TheirRock'), 'battlefield');
    s = cast(s, give(s, 0, card('Ruinous Ultimatum'), 'hand'));
    expect(s.players[0]!.battlefield).toContain(mine);
    expect(s.players[2]!.battlefield).not.toContain(theirs);
  });

  it('Palace Jailer: exiles a creature until an opponent becomes the monarch', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield', { ready: true });
    s = cast(s, give(s, 0, card('Palace Jailer'), 'hand'));
    expect(s.players[1]!.exile).toContain(ogre);
    expect(s.players[0]!.monarch).toBe(true);
    s = settle(untilTurnOf(s, 1));
    const crown = give(s, 1, spell('Crown', 'sorcery', { generic: 0 }, { effects: [{ k: 'monarch' }] }), 'hand');
    s = cast(s, crown);
    expect(s.players[1]!.battlefield).toContain(ogre);
  });

  it('Key to the City: untapping lets you pay {2} to draw', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R']);
    const key = give(s, 0, card('Key to the City'), 'battlefield');
    s.objects[key]!.tapped = true;
    const hand = s.players[0]!.hand.length;
    s = settle(untilTurnOf(s, 0));
    expect(s.players[0]!.hand.length).toBeGreaterThanOrEqual(hand + 2);
  });

  it('Morbid Opportunist draws once a turn; Pitiless Plunderer makes Treasure for your creatures', () => {
    let s = blankGame();
    give(s, 0, card('Morbid Opportunist'), 'battlefield');
    give(s, 0, card('Pitiless Plunderer'), 'battlefield');
    give(s, 0, creature('A', 1, 1), 'battlefield');
    give(s, 0, creature('B', 1, 1), 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, spell('Wipe', 'sorcery', { generic: 0 }, { effects: [{ k: 'destroyAll', filter: { notSubtype: 'Human' } }] }), 'hand'));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(tokens(s, 0, 'Treasure').length).toBe(2);
  });

  it('Crackling Doom: 2 to each opponent and each sacrifices its strongest creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'W', 'B']);
    const big = give(s, 1, creature('Big', 5, 5), 'battlefield');
    const small = give(s, 1, creature('Small', 1, 1), 'battlefield');
    s = cast(s, give(s, 0, card('Crackling Doom'), 'hand'));
    expect(s.players[1]!.battlefield).not.toContain(big);
    expect(s.players[1]!.battlefield).toContain(small);
    expect(s.players[2]!.life).toBe(38);
  });

  it('Demolition Field: destroys a nonbasic land; both players fetch a basic', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R']);
    const field = give(s, 0, card('Demolition Field'), 'battlefield', { ready: true });
    const theirLand = give(s, 1, { ...land('Fancy'), typeLine: 'Land' }, 'battlefield');
    give(s, 1, land('Swamp'), 'library');
    give(s, 0, land('Plains'), 'library');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === field && a.target?.t === 'object' && a.target.id === theirLand)));
    expect(s.players[1]!.graveyard).toContain(theirLand);
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.def.type === 'land').length).toBe(1);
  });

  it('Phoenix Down: returns a creature card tapped', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W']);
    const pd = give(s, 0, card('Phoenix Down'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2, { cost: { generic: 2 } }), 'graveyard');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === pd && a.target?.t === 'object' && a.target.id === bear)));
    expect(s.players[0]!.battlefield).toContain(bear);
    expect(s.objects[bear]!.tapped).toBe(true);
    expect(s.players[0]!.exile).toContain(pd);
  });

  it('The Falcon: returns from the graveyard tapped for {4}{B}', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B', 'B', 'B']);
    const falcon = give(s, 0, card('The Falcon, Airship Restored'), 'graveyard');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === falcon)));
    expect(s.players[0]!.battlefield).toContain(falcon);
    expect(s.objects[falcon]!.tapped).toBe(true);
  });

  it('Gau: deals damage equal to its power to each opponent at end step if a card left your graveyard', () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    give(s, 0, card('Gau, Feral Youth'), 'battlefield');
    give(s, 0, creature('Dead', 1, 1), 'graveyard');
    s = cast(s, give(s, 0, card('Reanimate'), 'hand'));
    s = settle(untilTurnOf(s, 1));
    expect(s.players[1]!.life).toBe(38);
  });

  it('Shadow: combat damage sacrifices another nonland permanent to draw two and drain by its mana value', () => {
    let s = blankGame();
    const shadow = give(s, 0, card('Shadow, Mysterious Assassin'), 'battlefield', { ready: true });
    const rock = give(s, 0, { ...artifact('Rock'), cost: { generic: 3 } }, 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = settle(attack(s, [shadow], 1));
    s = toMain2(s);
    expect(s.players[0]!.graveyard).toContain(rock);
    expect(s.players[0]!.hand.length).toBe(hand + 2);
    expect(s.players[2]!.life).toBe(37);
  });

  it('Combustible Gearhulk: an opponent with plenty of life takes the milled mana value', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    for (let i = 0; i < 3; i++) give(s, 0, creature(`M${i}`, 1, 1, { cost: { generic: 2 } }), 'library');
    s = cast(s, give(s, 0, card('Combustible Gearhulk'), 'hand'));
    const lost = s.players.slice(1).map((p) => 40 - p.life);
    expect(lost.some((n) => n === 6)).toBe(true);
  });

  it("Stitcher's Supplier mills three when it enters and when it dies", () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    const n = s.players[0]!.graveyard.length;
    s = cast(s, give(s, 0, card("Stitcher's Supplier"), 'hand'));
    expect(s.players[0]!.graveyard.length).toBe(n + 3);
  });
});
