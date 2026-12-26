import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, manaActions, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Prismari Performance (Commander 2021), compiled from the shipped card data.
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
const choose = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
const say = (s: GameState, x: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && (a.x ?? 0) === x));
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

const top = (s: GameState, def: CardDef, who = 0) => give(s, who, def, 'library');
const spells = (s: GameState, ...mvs: number[]) => mvs.map((mv) => give(s, 0, zap(mv), 'graveyard'));
const goal = (s: GameState) => s.upToAsks[0]?.goal;
/** Cast a card and stop at the first question it asks. */
const ask = (s: GameState, id: number, pred: (a: Action & { type: 'Cast' }) => boolean = () => true) => settleTo(start(s, id, pred));
/** Cast the card the current question offers free. */
const free = (s: GameState) => act(s, find(s, (a) => a.type === 'Cast'));
const discard = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'Discard' && a.id === id));
const hit = (s: GameState, id: number, blocks: [number, number][] = []) => attack(s, [id], 1, blocks);

describe('Zaffai, Thunder Conductor', () => {
  it('scry 1; a 4/4 Elemental at mana value 5; 10 damage to a random opponent at 10', () => {
    let s = board();
    give(s, 0, card('Zaffai, Thunder Conductor'), 'battlefield');
    s = cast(s, give(s, 0, zap(4)));
    expect(field(s, 'Elemental')).toHaveLength(0);
    s = cast(s, give(s, 0, zap(5)));
    expect(field(s, 'Elemental')).toHaveLength(1);
    expect(stats(s, field(s, 'Elemental')[0]!)).toEqual([4, 4]);
    let b = board();
    give(b, 0, card('Zaffai, Thunder Conductor'), 'battlefield');
    b = cast(b, give(b, 0, zap(10)));
    expect(field(b, 'Elemental')).toHaveLength(1);
    expect(b.players.slice(1).map((p) => p.life).sort((x, y) => x - y)).toEqual([30, 40, 40]);
  });
  it('counts copies too (magecraft), with the mana value of the copy (707.10)', () => {
    let s = board(14);
    give(s, 0, card('Zaffai, Thunder Conductor'), 'battlefield');
    give(s, 0, card('Swarm Intelligence'), 'battlefield');
    s = cast(s, give(s, 0, zap(5)));
    expect(field(s, 'Elemental')).toHaveLength(2);
  });
});

describe('copies of spells and abilities', () => {
  it('Swarm Intelligence: you may copy each instant or sorcery you cast', () => {
    let s = board();
    give(s, 0, card('Swarm Intelligence'), 'battlefield');
    const id = give(s, 0, zap(1));
    s = ask(s, id);
    expect(goal(s)).toBe('mayDo');
    expect(resolveAll(say(s, 1)).players[0]!.life).toBe(42);
    expect(resolveAll(say(s, 0)).players[0]!.life).toBe(41);
  });
  it('Dualcaster Mage copies any instant or sorcery spell, an opponent\'s too; Naru Meha only yours', () => {
    for (const [name, count] of [['Dualcaster Mage', 2], ['Naru Meha, Master Wizard', 1]] as const) {
      let s = board();
      lands(s, 4, 1);
      const theirs = give(s, 1, zap(1));
      s = run(s, (x) => x.active === 1 && x.step === 'main1' && !x.window && x.decider === 1);
      s = start(s, theirs);
      s = act(s, { type: 'PassPriority' });
      while (s.decider !== 0) s = act(s, { type: 'PassPriority' });
      const life = s.players[0]!.life;
      s = resolveAll(start(s, give(s, 0, card(name))));
      expect(s.players[0]!.life - life).toBe(count - 1);
      expect(s.players[1]!.life).toBe(41);
    }
  });
  it('Naru Meha copies your own spell and gives other Wizards +1/+1', () => {
    let s = board();
    s = start(s, give(s, 0, zap(1)));
    s = resolveAll(start(s, give(s, 0, card('Naru Meha, Master Wizard'))));
    expect(s.players[0]!.life).toBe(42);
    const w = give(s, 0, creature('Wiz', 1, 1, { typeLine: 'Creature — Wizard' }), 'battlefield');
    s = cast(s, give(s, 0, zap(0)));
    expect(stats(s, w)).toEqual([2, 2]);
  });
  it('Radiant Performer: one copy for each other permanent it could target, none without a cast from the hand (707.10d)', () => {
    let s = board();
    const bears = [0, 1, 2].map((who) => give(s, who, bear(`Bear ${who}`), 'battlefield'));
    const g = give(s, 0, grow(1));
    s = start(s, g, (a) => a.target?.t === 'object' && a.target.id === bears[0]);
    const r = give(s, 0, card('Radiant Performer'));
    s = ask(s, r);
    expect(goal(s)).toBe('radiantOrder');
    expect([...s.upToAsks[0]!.candidates].sort((x, y) => x - y)).toEqual([bears[1], bears[2], r].sort((x, y) => x! - y!));
    s = resolveAll(s);
    for (const b of bears) expect(stats(s, b)).toEqual([3, 3]);
    expect(stats(s, r)).toEqual([3, 3]);
  });
  it('Radiant Performer copies an ability that targets a player for each other player', () => {
    let s = board();
    const pinger: CardDef = { ...creature('Pinger', 1, 1), activated: [{ tap: true, target: 'player', effects: [{ k: 'damage', n: 1 }] }] };
    const p = give(s, 0, pinger, 'battlefield');
    s = activate(s, p, (a) => a.target?.t === 'player' && a.target.id === 1);
    s = resolveAll(start(s, give(s, 0, card('Radiant Performer'))));
    expect(s.players.map((q) => q.life)).toEqual([39, 39, 39, 39]);
  });
  it('Radiant Performer put onto the battlefield without being cast copies nothing', () => {
    let s = board();
    const b = give(s, 0, bear(), 'battlefield');
    give(s, 1, bear(), 'battlefield');
    const back = spell('Return', 'instant', { generic: 1 }, { target: 'graveyardCreature', effects: [{ k: 'reanimate' }] });
    const r = give(s, 0, card('Radiant Performer'), 'graveyard');
    s = start(s, give(s, 0, grow(1)), (a) => a.target?.t === 'object' && a.target.id === b);
    s = resolveAll(start(s, give(s, 0, back), (a) => a.target?.t === 'object' && a.target.id === r));
    expect(s.players[0]!.battlefield).toContain(r);
    expect(stats(s, field(s, 'Bear', 1)[0]!)).toEqual([2, 2]);
  });
  it("Pyromancer's Goggles copies a red instant or sorcery its mana is spent on, by hand or automatically", () => {
    const red = spell('Red', 'instant', { generic: 0, R: 1 }, { effects: [{ k: 'gain', n: 1 }] });
    for (const hand of [false, true]) {
      let s = blankGame();
      const g = give(s, 0, card("Pyromancer's Goggles"), 'battlefield');
      const id = give(s, 0, red);
      if (hand) s = act(s, manaActions(s, 0).find((a) => a.type === 'TapMana' && a.id === g)!);
      s = cast(s, id);
      expect(s.players[0]!.life).toBe(42);
    }
    let s = blankGame();
    give(s, 0, card("Pyromancer's Goggles"), 'battlefield');
    s = cast(s, give(s, 0, zap(1)));
    expect(s.players[0]!.life).toBe(41);
    // Not when other mana paid for it, and its own mana goes first for a red spell.
    s = board(4);
    const g = give(s, 0, card("Pyromancer's Goggles"), 'battlefield');
    s = cast(s, give(s, 0, red));
    expect(s.objects[g]!.tapped).toBe(true);
    s = cast(s, give(s, 0, red));
    expect(s.players[0]!.life).toBe(43);
  });
});

describe('storm (702.40a)', () => {
  it("Fiery Encore: a copy for each spell cast before it, an opponent's too; each discards, draws and burns for the mana value", () => {
    let s = board(10);
    const foe = give(s, 1, creature('Wall', 0, 20), 'battlefield');
    s = cast(s, give(s, 0, zap(1)));
    s.players[1]!.spellsTurn = { turn: s.turn, n: 1 };
    s.players[0]!.hand = [];
    const id = give(s, 0, card('Fiery Encore'));
    const cards = [4, 3, 2].map((mv) => give(s, 0, zap(mv)));
    s = start(s, id);
    for (const c of cards) {
      s = settleTo(s);
      s = discard(s, c);
      s = settleTo(s);
      if (s.targetAsks.length) s = target(s, foe);
    }
    s = resolveAll(s);
    expect(s.objects[foe]!.damage).toBe(9);
    expect(s.players[0]!.hand).toHaveLength(3);
  });
  it('Fiery Encore: a land discarded deals nothing, and an empty hand still draws (603.12)', () => {
    let s = board(10);
    const foe = give(s, 1, creature('Wall', 0, 20), 'battlefield');
    s.players[0]!.hand = [];
    s = cast(s, give(s, 0, card('Fiery Encore')));
    expect(s.players[0]!.hand).toHaveLength(1);
    s = cast(s, give(s, 0, { ...card('Fiery Encore'), cost: { generic: 0 } }));
    expect(s.objects[foe]!.damage).toBe(0);
  });
  it("Mind's Desire: shuffles, exiles the top card and lets you play it free this turn, once for each copy", () => {
    let s = board(8);
    for (const id of s.players[0]!.library.splice(0)) delete s.objects[id];
    for (let k = 0; k < 5; k++) top(s, zap(9));
    s = cast(s, give(s, 0, zap(1)));
    s = cast(s, give(s, 0, card("Mind's Desire")));
    const out = ids(s, 0, 'exile', 'Zap 9');
    expect(out).toHaveLength(2);
    s = cast(s, out[0]!);
    expect(s.players[0]!.life).toBe(42);
    s = run(s, (x) => x.active === 1);
    expect(can(s, 'Cast', out[1]!)).toBe(false);
  });
});

describe('cards from the top of a library', () => {
  it('Epic Experiment: cast any with mana value X or less, X is 0 for a free {X} (107.3b), the rest go to the graveyard', () => {
    let s = board(5);
    const [a, b, c] = [zap(2), zap(3), bear()].map((d) => top(s, d));
    s = start(s, give(s, 0, card('Epic Experiment')), (x) => x.x === 3);
    s = settleTo(s);
    expect(goal(s)).toBe('castAmong');
    expect(s.upToAsks[0]!.candidates).toEqual([b, a]);
    s = choose(s, a);
    if (goal(s) === 'freeCast') s = free(s);
    expect(goal(s)).toBe('castAmong');
    s = resolveAll(choose(s, undefined));
    expect(s.players[0]!.life).toBe(41);
    for (const id of [a, b, c]) expect(s.players[0]!.graveyard).toContain(id);
  });
  it('Muse Vortex: one spell; the other instants and sorceries go to your hand, the rest to the bottom', () => {
    let s = board(5);
    const [a, b, c] = [zap(2), zap(3), bear()].map((d) => top(s, d));
    s = settleTo(start(s, give(s, 0, card('Muse Vortex')), (x) => x.x === 3));
    s = choose(s, b);
    if (goal(s) === 'freeCast') s = free(s);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[0]!.hand).toContain(a);
    expect(s.players[0]!.library[0]).toBe(c);
    expect(s.players[0]!.graveyard).toContain(b);
  });
  it("Etali: the top card of each player's library, any number of them free", () => {
    let s = board(0);
    const e = give(s, 0, card('Etali, Primal Storm'), 'battlefield');
    const cards = [0, 1, 2, 3].map((who) => top(s, who === 3 ? bear('Stolen') : zap(9), who));
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: e, target: 1 });
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    expect(goal(s)).toBe('castAmong');
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([...cards].sort());
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(43);
    expect(field(s, 'Stolen')).toEqual([cards[3]]);
    expect(s.players[1]!.graveyard).toContain(cards[1]);
  });
  it("Sunbird's Invocation: reveals X cards for a spell from the hand; one may be cast, the rest go to the bottom unexiled", () => {
    let s = board();
    give(s, 0, card("Sunbird's Invocation"), 'battlefield');
    const [a, b, c] = [zap(4), zap(2), bear()].map((d) => top(s, d));
    s = ask(s, give(s, 0, zap(3)));
    expect(goal(s)).toBe('invocation');
    expect(s.upToAsks[0]!.candidates.sort()).toEqual([b, c].sort());
    s = choose(s, b);
    if (goal(s) === 'freeCast') s = free(s);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(42);
    expect([...s.players[0]!.library.slice(0, 2)].sort()).toEqual([a, c].sort());
    expect(s.players[0]!.exile).toHaveLength(0);
  });
  it("Dazzling Sphinx: the damaged player's first instant or sorcery is yours to cast; the others go to the bottom", () => {
    let s = board(0);
    const x = give(s, 0, card('Dazzling Sphinx'), 'battlefield');
    const z = top(s, zap(6), 1);
    const b = top(s, bear(), 1);
    s = resolveAll(hit(s, x));
    expect(s.players[1]!.life).toBe(36);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[1]!.library[0]).toBe(b);
    expect(s.players[1]!.graveyard).toContain(z);
  });
  it('Apex of Power: spells from seven cards this turn, and ten mana of one colour only when cast from the hand', () => {
    let s = board(10);
    const z = top(s, spell('Big', 'sorcery', { generic: 9, U: 1 }, { effects: [{ k: 'gain', n: 10 }] }));
    s = settleTo(start(s, give(s, 0, card('Apex of Power'))));
    expect(goal(s)).toBe('poolColor');
    s = resolveAll(say(s, 1));
    expect(s.players[0]!.exile).toHaveLength(7);
    expect(can(s, 'PlayLand', s.players[0]!.exile[0]!)).toBe(false);
    s = cast(s, z);
    expect(s.players[0]!.life).toBe(50);
  });
});

describe('graveyards', () => {
  it('Diluvian Primordial: up to one from each opponent, exiled afterwards', () => {
    let s = board();
    const cards = [1, 2].map((who) => give(s, who, zap(9), 'graveyard'));
    const own = give(s, 0, zap(9), 'graveyard');
    s = cast(s, give(s, 0, card('Diluvian Primordial')));
    for (let n = 0; asking(s) || s.stack.length; n++) {
      if (n > 40) throw new Error('stuck');
      s = s.targetAsks.length ? act(s, find(s, (a) => a.type === 'ChooseTarget')) : resolveAll(s);
    }
    expect(s.players[0]!.life).toBe(42);
    expect(s.players[1]!.exile).toContain(cards[0]);
    expect(s.players[2]!.exile).toContain(cards[1]);
    expect(s.players[0]!.graveyard).toContain(own);
  });
  it('Charmbreaker Devils: one at random back each upkeep, and +4/+0 for each cast', () => {
    let s = board();
    const d = give(s, 0, card('Charmbreaker Devils'), 'battlefield');
    s = cast(s, give(s, 0, zap(1)));
    expect(stats(s, d)).toEqual([8, 4]);
    const z = s.players[0]!.graveyard[0]!;
    give(s, 0, bear(), 'graveyard');
    s = run(s, (x) => x.active === 0 && x.turn > 1 && x.players[0]!.hand.length > 1);
    expect(s.players[0]!.hand).toContain(z);
    expect(ids(s, 0, 'graveyard', 'Bear')).toHaveLength(1);
  });
  it('Wildfire Devils: a random player exiles one; its copy is cast free and leaves no card behind', () => {
    let s = blankGame({ seats: 2 });
    lands(s, 6);
    const z = give(s, 0, zap(7), 'graveyard');
    const y = give(s, 1, zap(7), 'graveyard');
    s = cast(s, give(s, 0, card('Wildfire Devils')));
    expect(s.players[0]!.life).toBe(41);
    expect(Number(s.players[0]!.exile.includes(z)) + Number(s.players[1]!.exile.includes(y))).toBe(1);
    expect(s.players[0]!.graveyard.length + s.players[1]!.graveyard.length).toBe(1);
  });
  it('Wildfire Devils: the chosen player picks the card', () => {
    let s = blankGame({ seats: 2 });
    lands(s, 6);
    for (const who of [0, 1]) for (const mv of [6, 7]) give(s, who, zap(mv), 'graveyard');
    s = ask(s, give(s, 0, card('Wildfire Devils')));
    expect(goal(s)).toBe('devilsPick');
    expect(s.objects[s.upToAsks[0]!.candidates[0]!]!.owner).toBe(s.decider);
    expect(find(s, (a) => a.type === 'UpToChoice')).toBeTruthy();
    expect(legalActions(s).some((a) => a.type === 'UpToChoice' && a.id === undefined)).toBe(false);
  });
  it('Volcanic Vision: the card returns, its mana value hits only the opponents\' creatures, and it exiles itself', () => {
    let s = board();
    const [z] = spells(s, 4);
    const foe = give(s, 1, creature('Wall', 0, 6), 'battlefield');
    const mine = give(s, 0, creature('Mine', 0, 6), 'battlefield');
    const v = give(s, 0, card('Volcanic Vision'));
    s = cast(s, v, obj(z!));
    expect(s.players[0]!.hand).toContain(z);
    expect([s.objects[foe]!.damage, s.objects[mine]!.damage]).toEqual([4, 0]);
    expect(s.players[0]!.exile).toContain(v);
  });
  it('Crackling Drake, Inferno Project and Octavia count your graveyard', () => {
    let s = board(12);
    const d = give(s, 0, card('Crackling Drake'), 'battlefield');
    spells(s, 1, 2, 3, 4, 1, 1, 1);
    give(s, 0, zap(1), 'exile');
    const o = give(s, 0, card('Octavia, Living Thesis'));
    const inf = give(s, 0, card('Inferno Project'));
    s = cast(s, inf);
    expect(stats(s, d)).toEqual([8, 4]);
    expect(stats(s, inf)).toEqual([13, 13]);
    expect(can(s, 'Cast', o)).toBe(false);
    spells(s, 1);
    s = cast(s, o);
    expect(field(s, 'Octavia, Living Thesis')).toHaveLength(1);
  });
  it('Octavia: magecraft makes any creature 8/8 until end of turn, before counters (613.4b)', () => {
    let s = board();
    give(s, 0, card('Octavia, Living Thesis'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s.objects[b]!.counters = 1;
    s = settleTo(start(s, give(s, 0, zap(1))));
    s = resolveAll(target(s, b));
    expect(stats(s, b)).toEqual([9, 9]);
  });
});

describe('Living Lore', () => {
  const lore = () => {
    const s = board();
    return { s, cards: spells(s, 3, 6), id: give(s, 0, card('Living Lore')) };
  };
  it('you choose the card as it enters, and it is as big as its mana value', () => {
    const g = lore();
    let s = ask(g.s, g.id);
    expect(goal(s)).toBe('loreExile');
    expect(s.players[0]!.battlefield).toContain(g.id);
    s = resolveAll(choose(s, g.cards[0]));
    expect(stats(s, g.id)).toEqual([3, 3]);
    expect(s.players[0]!.exile).toEqual([g.cards[0]]);
  });
  it('dies without a card to exile (704.5f)', () => {
    let s = board();
    const id = give(s, 0, card('Living Lore'));
    s = cast(s, id);
    expect(s.players[0]!.graveyard).toContain(id);
  });
  it('combat damage to a player or a creature: sacrifice it to cast the card, or keep it', () => {
    for (const blocked of [false, true]) {
      const g = lore();
      let s = resolveAll(choose(ask(g.s, g.id), g.cards[1]));
      s.objects[g.id]!.summoningSick = false;
      const wall = give(s, 1, creature('Wall', 0, 9), 'battlefield');
      s = settleTo(hit(s, g.id, blocked ? [[wall, g.id]] : []));
      expect(goal(s)).toBe('mayDo');
      const kept = resolveAll(say(s, 0));
      expect(kept.players[0]!.battlefield).toContain(g.id);
      s = resolveAll(say(s, 1));
      expect(s.players[0]!.graveyard).toContain(g.id);
      expect(s.players[0]!.life).toBe(41);
      expect(s.players[0]!.graveyard).toContain(g.cards[1]);
    }
  });
});

describe('Jaya Ballard', () => {
  const jaya = (loyalty = 5) => {
    const s = board(2);
    const id = give(s, 0, card('Jaya Ballard'), 'battlefield');
    s.objects[id]!.loyalty = loyalty;
    return { s, id };
  };
  it('+1: {R}{R}{R} only for instants and sorceries (106.6)', () => {
    const g = jaya();
    const z = give(g.s, 0, zap(5));
    const c = give(g.s, 0, bear('Big bear', 5));
    let s = resolveAll(activate(g.s, g.id, (a) => a.ability === 0));
    expect(can(s, 'Cast', z)).toBe(true);
    expect(can(s, 'Cast', c)).toBe(false);
    s = cast(s, z);
    expect(s.players[0]!.life).toBe(41);
  });
  it('+1: discard up to three, then draw that many', () => {
    const g = jaya();
    for (let k = 0; k < 4; k++) give(g.s, 0, zap(k));
    let s = settleTo(activate(g.s, g.id, (a) => a.ability === 1));
    const [a, b] = s.players[0]!.hand;
    s = choose(choose(s, a), b);
    s = resolveAll(choose(s, undefined));
    expect(s.players[0]!.graveyard).toEqual([a, b]);
    expect(s.players[0]!.hand).toHaveLength(4);
  });
  it('-8: the emblem lets you cast them from your graveyard, and they are exiled, countered or not (702.34a wording)', () => {
    const g = jaya(8);
    const z = give(g.s, 0, zap(1), 'graveyard');
    const c = give(g.s, 0, bear('Dead', 1), 'graveyard');
    expect(can(g.s, 'Cast', z)).toBe(false);
    let s = resolveAll(activate(g.s, g.id, (a) => a.ability === 2));
    expect(s.players[0]!.battlefield).not.toContain(g.id);
    expect(can(s, 'Cast', c)).toBe(false);
    s = cast(s, z);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[0]!.exile).toContain(z);
  });
});

describe('mana', () => {
  it('Seething Song adds {R}{R}{R}{R}{R}', () => {
    let s = board(4);
    s = cast(s, give(s, 0, card('Seething Song')));
    expect(s.players[0]!.pool?.mana.R).toBe(5);
  });
  it("Brass's Bounty: a Treasure for each land you control", () => {
    let s = board(8);
    s = cast(s, give(s, 0, card("Brass's Bounty")));
    expect(field(s, 'Treasure')).toHaveLength(8);
  });
  it('Mage-Ring Network: store counters, then remove any number of them for {C} each, a mana ability (605.3b)', () => {
    let s = board(1);
    const m = give(s, 0, card('Mage-Ring Network'), 'battlefield');
    s = resolveAll(activate(s, m));
    expect(s.objects[m]!.charge).toBe(1);
    expect(s.objects[m]!.tapped).toBe(true);
    s.objects[m]!.charge = 4;
    s.objects[m]!.tapped = false;
    const xs = [...legalActions(s), ...xActions(s, 0)].filter((a) => a.type === 'Activate' && a.id === m && a.x !== undefined).map((a) => (a as { x: number }).x);
    expect([...new Set(xs)].sort()).toEqual([1, 2, 3, 4]);
    s = act(s, [...legalActions(s), ...xActions(s, 0)].find((a) => a.type === 'Activate' && a.id === m && a.x === 3)!);
    expect(s.stack).toHaveLength(0);
    expect(s.objects[m]!.charge).toBe(1);
    expect(s.players[0]!.pool?.mana.C).toBe(3);
  });
});

describe('the other cards', () => {
  it('Aetherspouts: each owner chooses top or bottom for their attackers, in turn order, then all move together', () => {
    let s = board(0);
    lands(s, 5, 1);
    const [a, b] = ['A', 'B'].map((n) => give(s, 0, bear(n), 'battlefield'));
    const spouts = give(s, 1, card('Aetherspouts'));
    s = act(s, { type: 'PassMain' });
    for (const id of [a, b]) s = act(s, { type: 'Attack', id: id!, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    s = run(s, (x) => can(x, 'Cast', spouts));
    s = settleTo(start(s, spouts));
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'spoutsTop' });
    s = resolveAll(choose(choose(s, b), undefined));
    const lib0 = s.players[0]!.library;
    expect(lib0[lib0.length - 1]).toBe(b);
    expect(lib0[0]).toBe(a);
    expect(s.players[0]!.battlefield).toHaveLength(0);
  });
  it("Aetherspouts: a token attacking for its owner's opponent stops existing, and nobody is asked for it", () => {
    let s = board(0);
    lands(s, 5, 1);
    const t = give(s, 0, bear('Tok'), 'battlefield');
    s.objects[t]!.isToken = true;
    const spouts = give(s, 1, card('Aetherspouts'));
    s = act(s, { type: 'PassMain' });
    s = act(act(s, { type: 'Attack', id: t, target: 1 }), { type: 'DoneAttacking' });
    s = run(s, (x) => can(x, 'Cast', spouts));
    s = settleTo(start(s, spouts));
    expect(s.upToAsks).toHaveLength(0);
    expect(s.players[0]!.battlefield).toHaveLength(0);
    expect(s.players[0]!.library).not.toContain(t);
  });
  it('Reinterpret: counter it, then one from your hand with mana value up to its own, chosen X included (202.3e)', () => {
    let s = board(4);
    lands(s, 6, 1);
    const xs: CardDef = { ...spell('X spell', 'sorcery', { generic: 1 }, { effects: [{ k: 'gain', n: 0, byX: 1 }] }), xCost: true };
    const theirs = give(s, 1, xs);
    const [small, big] = [give(s, 0, zap(6, 'Small')), give(s, 0, zap(7, 'Big'))];
    const r = give(s, 0, card('Reinterpret'));
    s = run(s, (x) => x.active === 1 && x.step === 'main1' && !x.window && x.decider === 1);
    s = start(s, theirs, (a) => a.x === 5);
    s = act(s, { type: 'PassPriority' });
    while (s.decider !== 0) s = act(s, { type: 'PassPriority' });
    s = settleTo(start(s, r));
    expect(goal(s)).toBe('freePick');
    expect(s.upToAsks[0]!.candidates).toEqual([small]);
    s = resolveAll(s);
    expect(s.players[1]!.life).toBe(40);
    expect(s.players[0]!.life).toBe(41);
    expect(s.players[0]!.hand).toContain(big);
  });
  it('Humble Defector: two cards, then an opponent has it; only during your turn', () => {
    let s = board();
    const h = give(s, 0, card('Humble Defector'), 'battlefield', { ready: true });
    s = resolveAll(activate(s, h, (a) => a.target?.t === 'player' && a.target.id === 2));
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.players[2]!.battlefield).toContain(h);
    s.objects[h]!.tapped = false;
    s.objects[h]!.summoningSick = false;
    give(s, 2, zap(0));
    s = run(s, (x) => x.active === 1 && x.decider === 2);
    expect(can(s, 'Activate', h)).toBe(false);
  });
  it("Sly Instigator: goads it, and it can't be blocked until your next turn (701.15b)", () => {
    let s = board();
    const i = give(s, 0, card('Sly Instigator'), 'battlefield', { ready: true });
    const b = give(s, 1, bear(), 'battlefield');
    const w = give(s, 2, creature('Wall', 0, 6), 'battlefield');
    s = resolveAll(activate(s, i, (a) => a.target?.t === 'object' && a.target.id === b));
    s = run(s, (x) => x.active === 1 && x.step === 'attackers' && x.decider === 1);
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.target === 0)).toBe(false);
    s = act(s, find(s, (a) => a.type === 'Attack' && a.target === 2));
    s = act(s, { type: 'DoneAttacking' });
    s = run(s, (x) => x.active !== 1 || x.step === 'main2' || (x.step === 'blockers' && x.decider === 2 && legalActions(x).some((a) => a.type === 'DoneBlocking')));
    expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === w)).toBe(false);
    s = run(s, (x) => x.active === 0 && x.turn > 1);
    expect(s.objects[b]!.slipUntil! <= s.turn).toBe(true);
  });
  it('Metallurgic Summonings: X/X Constructs, and all of them back with six artifacts', () => {
    let s = board();
    const m = give(s, 0, card('Metallurgic Summonings'), 'battlefield');
    s = cast(s, give(s, 0, zap(3)));
    expect(stats(s, field(s, 'Construct')[0]!)).toEqual([3, 3]);
    for (let k = 0; k < 4; k++) give(s, 0, rock(`Rock ${k}`), 'battlefield');
    expect(can(s, 'Activate', m)).toBe(false);
    give(s, 0, rock('Rock 5'), 'battlefield');
    s = resolveAll(activate(s, m));
    expect(s.players[0]!.exile).toContain(m);
    expect(ids(s, 0, 'hand', 'Zap 3')).toHaveLength(1);
  });
  it('Inspiring Refrain: draws two and is suspended again with three time counters (702.62a)', () => {
    let s = board();
    const r = give(s, 0, card('Inspiring Refrain'));
    s = cast(s, r);
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.players[0]!.exile).toContain(r);
    expect(s.players[0]!.suspended).toEqual([{ id: r, time: 3 }]);
  });
});
