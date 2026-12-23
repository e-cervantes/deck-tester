import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Wakanda Forever (Marvel Super Heroes Commander): Vibranium, the monarch and the cards that needed new engine pieces.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const artifact = (name: string, generic = 2): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic }, power: 0, toughness: 0 });
const tokens = (s: GameState, seat: number, name: string) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === name);

/** Resolve everything, taking the first offered choice (or aiming at `aim`). */
function settle(s: GameState, aim?: number): GameState {
  for (let n = 0; n < 200 && (s.stack.length || s.discards.length || s.targetAsks.length || s.upToAsks.length || s.modeAsks.length || s.searchAsks.length); n++) {
    const acts = legalActions(s);
    if (s.targetAsks.length) {
      s = act(s, acts.find((a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === aim) ?? (acts[0] as Action));
      continue;
    }
    if (s.discards.length || s.upToAsks.length || s.modeAsks.length || s.searchAsks.length) {
      s = act(s, acts[0] as Action);
      continue;
    }
    s = act(s, { type: 'PassPriority' });
  }
  return resolveAll(s);
}

/** Pass until it is `seat`'s turn again, in its first main phase. */
function untilTurnOf(s: GameState, seat: number): GameState {
  let left = true;
  for (let n = 0; n < 2000; n++) {
    if (s.active === seat && s.step === 'main1' && !left) return s;
    if (s.active !== seat) left = false;
    const acts = legalActions(s);
    s = act(s, acts.find((x) => x.type === 'PassPriority' || x.type === 'PassMain' || x.type === 'DoneAttacking' || x.type === 'DoneBlocking') ?? (acts[0] as Action));
  }
  throw new Error('never got there');
}

function toMain2(s: GameState, aim?: number): GameState {
  for (let n = 0; n < 200 && s.step !== 'main2'; n++) {
    const acts = legalActions(s);
    s = settle(act(s, acts.find((a) => a.type === 'PassPriority' || a.type === 'DoneBlocking') ?? (acts[0] as Action)), aim);
  }
  return s;
}
const cast = (s: GameState, id: number, extra: (a: Action) => boolean = () => true, aim?: number) => settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && extra(a))), aim);
const canCast = (s: GameState, id: number) => legalActions(s).some((a) => a.type === 'Cast' && a.id === id);
const zap = spell('Zap', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 2 }] });

describe('Wakanda Forever: Vibranium', () => {
  it("T'Challa makes a tapped Vibranium token, its mana pays only for artifact spells, and big artifacts grow him", () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'W']);
    s = cast(s, give(s, 0, card("T'Challa, the Black Panther"), 'hand'));
    const tchalla = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === "T'Challa, the Black Panther")!;
    const [vib] = tokens(s, 0, 'Vibranium');
    expect(vib).toBeDefined();
    expect(s.objects[vib!]!.tapped).toBe(true);
    s.objects[vib!]!.tapped = false;
    const ponder = give(s, 0, spell('Ponder1', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    const trinket = give(s, 0, artifact('Trinket', 1), 'hand');
    expect(canCast(s, ponder)).toBe(false);
    expect(canCast(s, trinket)).toBe(true);
    // A mana value 4 artifact puts two counters on T'Challa.
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s = cast(s, give(s, 0, artifact('Big Thing', 4), 'hand'));
    expect(s.objects[tchalla]!.counters).toBe(2);
  });

  it('Dora Milaje Elite makes Vibranium only when an opponent has more lands', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'W', 'W']);
    s = cast(s, give(s, 0, card('Dora Milaje Elite'), 'hand'));
    expect(tokens(s, 0, 'Vibranium')).toHaveLength(0);
    giveLands(s, 0, ['W', 'W', 'W']);
    giveLands(s, 1, ['G', 'G', 'G', 'G', 'G', 'G', 'G', 'G']);
    s = cast(s, give(s, 0, card('Dora Milaje Elite'), 'hand'));
    expect(tokens(s, 0, 'Vibranium')).toHaveLength(1);
  });
});

describe('Wakanda Forever: the monarch', () => {
  it('Queen Mother Ramonda: small creatures cannot attack her monarch controller', () => {
    let s = blankGame();
    give(s, 1, card('Queen Mother Ramonda'), 'battlefield');
    s.players[1]!.monarch = true;
    const small = give(s, 0, creature('Small', 2, 2), 'battlefield', { ready: true });
    const big = give(s, 0, creature('Big', 3, 3), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    const acts = legalActions(s);
    expect(acts.some((a) => a.type === 'Attack' && a.id === small && a.target === 1)).toBe(false);
    expect(acts.some((a) => a.type === 'Attack' && a.id === small && a.target === 2)).toBe(true);
    expect(acts.some((a) => a.type === 'Attack' && a.id === big && a.target === 1)).toBe(true);
  });

  it("M'Baku: creatures attacking the monarch get +1/+1 and trample; Okoye's target gets double strike", () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'W', 'G', 'W']);
    give(s, 0, card("M'Baku, Jabari Chieftain"), 'battlefield');
    s.players[1]!.monarch = true;
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    give(s, 0, card('Okoye, Mighty and Adored'), 'battlefield');
    s.players[0]!.monarch = false;
    s.players[1]!.monarch = true;
    // Okoye's combat trigger aims at the bear.
    s = act(s, { type: 'PassMain' });
    s = settle(s, bear);
    s = act(s, { type: 'Attack', id: bear, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = settle(s);
    // 2/2 + counter + M'Baku = 4/4 with double strike: 8 damage.
    expect(stats(s, bear)).toEqual([4, 4]);
    s = toMain2(s);
    expect(s.players[1]!.life).toBe(32);
    expect(s.players[0]!.monarch).toBe(true);
  });

  it("M'Baku makes an opponent the monarch at your end step when there is none", () => {
    let s = blankGame();
    give(s, 0, card("M'Baku, Jabari Chieftain"), 'battlefield');
    s = settle(untilTurnOf(s, 1));
    expect(s.players.some((p) => p.id !== 0 && p.monarch)).toBe(true);
    expect(s.players[0]!.monarch).toBe(false);
  });

  it('The Spear of Bashenga destroys a tapped permanent of the monarch it attacks', () => {
    let s = blankGame();
    const spear = give(s, 0, card('The Spear of Bashenga'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    s.objects[spear]!.attachedTo = bear;
    s.players[1]!.monarch = true;
    const rock = give(s, 1, artifact('Rock'), 'battlefield');
    s.objects[rock]!.tapped = true;
    s = settle(attack(s, [bear], 1), rock);
    expect(s.players[1]!.graveyard).toContain(rock);
  });
});

describe('Wakanda Forever: protection and counters', () => {
  it('Heart-Shaped Herb prevents 1 damage from each opponent source, in combat and from spells', () => {
    let s = blankGame();
    give(s, 1, card('Heart-Shaped Herb'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 3, 3), 'battlefield', { ready: true });
    s = toMain2(attack(s, [bear], 1));
    expect(s.players[1]!.life).toBe(38);
    giveLands(s, 0, ['R']);
    s = cast(s, give(s, 0, zap, 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 1);
    expect(s.players[1]!.life).toBe(37);
  });

  it('Panther Habit turns damage to the equipped creature into +1/+1 counters', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const habit = give(s, 1, card('Panther Habit'), 'battlefield');
    s.objects[habit]!.attachedTo = bear;
    giveLands(s, 0, ['R']);
    s = cast(s, give(s, 0, zap, 'hand'), (a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === bear);
    expect(s.objects[bear]!.damage).toBe(0);
    expect(s.objects[bear]!.counters).toBe(2);
  });

  it("Shuri's Fabricator returns an artifact with a finality counter: it is exiled when it would die", () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    const fab = give(s, 0, card("Shuri's Fabricator"), 'battlefield', { ready: true });
    const rock = give(s, 0, artifact('Rock'), 'graveyard');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === fab)), rock);
    expect(s.players[0]!.battlefield).toContain(rock);
    const shatter = give(s, 0, spell('Shatter', 'instant', { generic: 0 }, { target: 'artifact', effects: [{ k: 'destroy' }] }), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === shatter && a.target?.t === 'object' && a.target.id === rock)));
    expect(s.players[0]!.exile).toContain(rock);
  });
});

describe('Wakanda Forever: other cards', () => {
  it('Divine Visitation turns Martial Coup Soldiers into 4/4 Angels; X of 5 destroys the other creatures', () => {
    let s = blankGame();
    give(s, 0, card('Divine Visitation'), 'battlefield');
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W']);
    s = cast(s, give(s, 0, card('Martial Coup'), 'hand'), (a) => a.type === 'Cast' && a.x === 5);
    expect(tokens(s, 0, 'Angel')).toHaveLength(5);
    expect(stats(s, tokens(s, 0, 'Angel')[0]!)).toEqual([4, 4]);
    expect(s.players[1]!.graveyard).toContain(ogre);
  });

  it("King Solomon's Frogs exiles only when cast, and the exiled permanent's controller draws", () => {
    let s = blankGame();
    const big = give(s, 1, artifact('Big Rock', 3), 'battlefield');
    give(s, 0, card("King Solomon's Frogs"), 'battlefield');
    s = settle(s);
    expect(s.players[1]!.battlefield).toContain(big);
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const hand = s.players[1]!.hand.length;
    s = cast(s, give(s, 0, card("King Solomon's Frogs"), 'hand'), () => true, big);
    expect(s.players[1]!.exile).toContain(big);
    expect(s.players[1]!.hand.length).toBe(hand + 1);
  });

  it('Kimoyo Beads chooses a mode not yet chosen at each end step; blinking it starts over', () => {
    let s = blankGame();
    const beads = give(s, 0, card('Kimoyo Beads'), 'battlefield');
    s = untilTurnOf(s, 0);
    expect(s.objects[beads]!.modesUsed).toEqual([0]);
    s = untilTurnOf(s, 0);
    expect(s.objects[beads]!.modesUsed).toEqual([0, 1]);
    expect(tokens(s, 0, 'Soldier')).toHaveLength(2);
    // The last mode gains 3 life and blinks the Beads: a new object with no modes chosen.
    s = untilTurnOf(s, 0);
    expect(s.players[0]!.life).toBe(43);
    expect(s.objects[beads]!.modesUsed).toBeUndefined();
    expect(s.players[0]!.battlefield).toContain(beads);
  });

  it('Conduit of Worlds: cast a permanent card from your graveyard, then no more spells this turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G']);
    const conduit = give(s, 0, card('Conduit of Worlds'), 'battlefield', { ready: true });
    const bear = give(s, 0, creature('Bear', 2, 2), 'graveyard');
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === conduit)), bear);
    s = cast(s, bear);
    expect(s.players[0]!.battlefield).toContain(bear);
    const ponder = give(s, 0, spell('Ponder0', 'sorcery', { generic: 0 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    expect(canCast(s, ponder)).toBe(false);
  });

  it('Conduit of Worlds lets you play lands from your graveyard', () => {
    const s = blankGame();
    give(s, 0, card('Conduit of Worlds'), 'battlefield');
    const forest = give(s, 0, { id: 'Forest', name: 'Forest', type: 'land', typeLine: 'Basic Land — Forest', cost: { generic: 0 }, power: 0, toughness: 0, basic: true, landTypes: ['Forest'], mana: { colors: ['G'], amount: 1 } }, 'graveyard');
    expect(legalActions(s).some((a) => a.type === 'PlayLand' && a.id === forest)).toBe(true);
  });

  it('Bast cannot attack without three creatures', () => {
    let s = blankGame();
    const bast = give(s, 0, card('Bast, Panther Goddess'), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === bast)).toBe(false);
  });

  it('Storm deals damage equal to her power to a flying creature that attacks you', () => {
    let s = blankGame();
    give(s, 1, card('Storm, Queen of Wakanda'), 'battlefield');
    const bird = give(s, 0, { ...creature('Bird', 2, 2), keywords: ['flying'] }, 'battlefield', { ready: true });
    s = toMain2(attack(s, [bird], 1));
    expect(s.players[0]!.graveyard).toContain(bird);
  });

  it('Razorverge Thicket enters tapped with three other lands', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'W']);
    const thicket = give(s, 0, card('Razorverge Thicket'), 'hand');
    s = act(s, { type: 'PlayLand', id: thicket });
    expect(s.objects[thicket]!.tapped).toBe(true);
  });

  it('Fleecemane Lion gains hexproof and indestructible once monstrous', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'W', 'G', 'W', 'G']);
    const lion = give(s, 0, card('Fleecemane Lion'), 'battlefield', { ready: true });
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === lion)));
    expect(s.objects[lion]!.monstrous).toBe(true);
    expect(s.objects[lion]!.counters).toBe(1);
    expect(hasKeyword(s.objects[lion]!, 'hexproof')).toBe(true);
    expect(hasKeyword(s.objects[lion]!, 'indestructible')).toBe(true);
  });

  it('Metalwork Colossus costs less for each noncreature artifact mana value', () => {
    const s = blankGame();
    give(s, 0, artifact('Big Rock', 6), 'battlefield');
    give(s, 0, artifact('Small Rock', 3), 'battlefield');
    giveLands(s, 0, ['G', 'G']);
    const colossus = give(s, 0, card('Metalwork Colossus'), 'hand');
    expect(canCast(s, colossus)).toBe(true);
  });

  it('Wakanda Forever! puts one permanent onto the battlefield with an indestructible counter and one into your hand', () => {
    let s = blankGame();
    for (let k = 0; k < 6; k++) give(s, 0, creature(`Lib${k}`, k + 1, k + 1), 'library');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    const field = s.players[0]!.battlefield.length;
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, card('Wakanda Forever!'), 'hand'));
    expect(s.players[0]!.battlefield.length).toBe(field + 1);
    const put = s.objects[s.players[0]!.battlefield[s.players[0]!.battlefield.length - 1]!]!;
    expect(put.counterKeywords).toContain('indestructible');
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.players[0]!.graveyard.length).toBeGreaterThanOrEqual(5);
  });

  it('Hatut Zeraze Strike Force is copied for each time the commander was cast from the command zone', () => {
    let s = blankGame();
    const cmd = give(s, 0, creature('Cmdr', 2, 2), 'battlefield');
    s.objects[cmd]!.isCommander = true;
    s.objects[cmd]!.castCount = 2;
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W']);
    s = cast(s, give(s, 0, card('Hatut Zeraze Strike Force'), 'hand'));
    expect(tokens(s, 0, 'Hatut Zeraze Strike Force')).toHaveLength(3);
  });
});
