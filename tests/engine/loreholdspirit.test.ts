import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, basic, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Lorehold Spirit (Secrets of Strixhaven Commander), compiled from the shipped card data.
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
const spirits = (s: GameState, seat = 0) => ids(s, seat, 'battlefield', 'Spirit');
const rock = (name: string, mv = 1, extra: Partial<CardDef> = {}): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: mv }, power: 0, toughness: 0, ...extra });
const spirit = (name: string, power: number, toughness: number): CardDef => creature(name, power, toughness, { typeLine: 'Creature — Spirit' });
const bear = (name = 'Bear', mv = 2): CardDef => creature(name, 2, 2, { cost: { generic: mv }, typeLine: 'Creature — Bear' });
const bolt = (name: string, color: 'R' | 'W' = 'R', mv = 1): CardDef => spell(name, 'instant', { generic: mv - 1, [color]: 1 }, { effects: [{ k: 'gain', n: 0 }] });
const choose = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
const yes = (s: GameState) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.x === 1));
const no = (s: GameState) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.x !== 1));
const target = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target?.t === 'object' && a.target.id === id));
const asking = (s: GameState) => s.upToAsks.length + s.targetAsks.length + s.searchAsks.length + s.discards.length + s.modeAsks.length > 0;
/** Everyone passes until a choice comes up or the stack is empty. */
function settleTo(s: GameState): GameState {
  for (let n = 0; !asking(s) && s.stack.length; n++) {
    if (n > 60) throw new Error('nothing happened');
    s = act(s, { type: 'PassPriority' });
  }
  return s;
}
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
/** Pass, taking the engine's pick for any choice on the way, until `done`. */
function run(s: GameState, done: (s: GameState) => boolean): GameState {
  for (let n = 0; !done(s); n++) {
    if (n > 900) throw new Error('never happened');
    const acts = legalActions(s);
    s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
  }
  return s;
}
const castIt = (s: GameState, id: number) => settleTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === id)));
const activate = (s: GameState, id: number, pred: (a: Action & { type: 'Activate' }) => boolean = () => true) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id && pred(a)));
const canCast = (s: GameState, id: number) => legalActions(s).some((a) => a.type === 'Cast' && a.id === id);
/** The turn goes round to seat 0's first main phase, with nothing cast on the way. */
const nextMain = (s: GameState, stop: (s: GameState) => boolean = () => false) => {
  const turn = s.turn;
  return run(s, (x) => (x.turn > turn && x.active === 0 && x.step === 'main1' && !x.stack.length && !asking(x) && !x.window) || stop(x));
};
const wide = (s: GameState, seat = 0, n = 8) => giveLands(s, seat, Array.from({ length: n }, (_, i) => (i % 2 ? 'W' : 'R')));

describe('cards leaving your graveyard', () => {
  it('several cards leaving together make one Spirit; a second event makes another', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card('Quintorius, Field Historian'), 'battlefield');
    for (let i = 0; i < 3; i++) give(s, 0, bear(`Bear ${i}`), 'graveyard');
    const wipe = spell('Wipe', 'sorcery', { generic: 0, R: 1 }, { target: 'player', effects: [{ k: 'exileGraveyard' }] });
    s = cast(s, give(s, 0, wipe), { t: 'player', id: 0 });
    expect(spirits(s)).toHaveLength(1);
    expect(stats(s, spirits(s)[0]!)).toEqual([4, 2]);
    // The Wipe card itself is in the graveyard now.
    s = cast(s, give(s, 0, wipe), { t: 'player', id: 0 });
    expect(spirits(s)).toHaveLength(2);
  });

  it('casting a card from the graveyard counts, and so does an opponent taking it', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card('Quintorius, Field Historian'), 'battlefield');
    give(s, 0, bear(), 'graveyard');
    const rec = give(s, 0, card("Sevinne's Reclamation"), 'graveyard');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === rec));
    // The trigger is above the spell.
    expect(s.stack.at(-1)!.kind).toBe('trigger');
    expect(s.players[0]!.gyLeftTurn).toBe(s.turn);
  });

  it('Relic Retriever makes a Treasure at each end step after a card left', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card('Relic Retriever'), 'battlefield');
    give(s, 0, bear(), 'graveyard');
    const t = run(s, (x) => x.active === 1);
    expect(ids(t, 0, 'battlefield', 'Treasure')).toHaveLength(0);
    s = cast(s, give(s, 0, spell('Raise', 'sorcery', { generic: 0, R: 1 }, { target: 'graveyardCreature', effects: [{ k: 'reanimate' }] })));
    s = run(s, (x) => x.active === 1);
    expect(ids(s, 0, 'battlefield', 'Treasure')).toHaveLength(1);
  });

  it('Primary Research returns a nonland permanent, then draws at your end step', () => {
    let s = blankGame();
    wide(s);
    const three = give(s, 0, bear('Three', 3), 'graveyard');
    const four = give(s, 0, bear('Four', 4), 'graveyard');
    const pr = give(s, 0, card('Primary Research'));
    s = castIt(s, pr);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(three);
    expect(s.players[0]!.graveyard).toContain(four);
    const hand = s.players[0]!.hand.length;
    s = run(s, (x) => x.active === 1);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Spirit of Resilience gets a counter and may become a copy of a card that left until end of turn', () => {
    let s = blankGame();
    wide(s);
    const res = give(s, 0, card('Spirit of Resilience'), 'battlefield');
    const big = give(s, 0, creature('Big', 6, 6, { cost: { generic: 6 }, keywords: ['trample'] }), 'graveyard');
    const inst = give(s, 0, bolt('Zap'), 'graveyard');
    const wipe = spell('Wipe', 'sorcery', { generic: 0, R: 1 }, { target: 'player', effects: [{ k: 'exileGraveyard' }] });
    const w = give(s, 0, wipe);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === w && a.target?.t === 'player' && a.target.id === 0));
    s = settleTo(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'becomeLeft', player: 0 });
    // Only artifact and creature cards, and it may decline.
    expect(s.upToAsks[0]!.candidates).toEqual([big]);
    expect(s.upToAsks[0]!.candidates).not.toContain(inst);
    const kept = choose(s, undefined);
    expect(kept.objects[res]!.def.name).toBe('Spirit of Resilience');
    s = choose(s, big);
    expect(s.objects[res]!.def.name).toBe('Big');
    expect(stats(s, res)).toEqual([7, 7]);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[res]!.def.name).toBe('Spirit of Resilience');
    expect(stats(s, res)).toEqual([3, 3]);
  });
});

describe('Quintorius', () => {
  it('History Chaser is a planeswalker commander: discard to draw two and mill one, and his Spirits', () => {
    let s = blankGame({ commanders: [card('Quintorius, History Chaser')] });
    wide(s);
    const q = s.players[0]!.command[0]!;
    s = cast(s, q);
    expect(s.objects[q]!.loyalty).toBe(s.objects[q]!.def.loyalty);
    const junk = give(s, 0, bear(), 'hand');
    const loyalty = s.objects[q]!.loyalty;
    s = settleTo(activate(s, q, (a) => s.objects[q]!.def.activated![a.ability]!.loyalty === 1));
    const gy = s.players[0]!.graveyard.length;
    expect(legalActions(s).some((a) => a.type === 'DeclineDiscard')).toBe(true);
    const declined = act(s, { type: 'DeclineDiscard' });
    expect(declined.players[0]!.hand).toEqual([junk]);
    expect(declined.players[0]!.graveyard.length).toBe(gy);
    s = act(s, find(s, (a) => a.type === 'Discard' && a.id === junk));
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.players[0]!.graveyard.length).toBe(gy + 2);
    expect(s.objects[q]!.loyalty).toBe(loyalty + 1);
  });

  it('History Chaser gives Spirits double strike and vigilance', () => {
    let s = blankGame();
    const q = give(s, 0, card('Quintorius, History Chaser'), 'battlefield');
    const sp = give(s, 0, spirit('Ghost', 1, 1), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s = resolveAll(activate(s, q, (a) => s.objects[q]!.def.activated![a.ability]!.loyalty === -4));
    expect(hasKeyword(s.objects[sp]!, 'doubleStrike') && hasKeyword(s.objects[sp]!, 'vigilance')).toBe(true);
    expect(hasKeyword(s.objects[b]!, 'doubleStrike')).toBe(false);
  });

  it('Loremaster exiles a card for a Spirit, and lets you cast it free later, to the bottom of the library', () => {
    let s = blankGame();
    wide(s);
    const q = give(s, 0, card('Quintorius, Loremaster'), 'battlefield');
    const zap = give(s, 0, spell('Drawing', 'sorcery', { generic: 8 }, { effects: [{ k: 'draw', n: 1 }] }), 'graveyard');
    give(s, 0, bear(), 'graveyard');
    s = nextMain(s);
    expect(s.players[0]!.exile).toContain(zap);
    expect(s.objects[q]!.linked).toEqual([zap]);
    expect(spirits(s)).toHaveLength(1);
    s = resolveAll(activate(s, q));
    expect(spirits(s)).toHaveLength(0);
    expect(canCast(s, zap)).toBe(true);
    s = cast(s, zap);
    expect(s.players[0]!.library[0]).toBe(zap);
    expect(s.players[0]!.graveyard).not.toContain(zap);
  });
});

describe('prepare', () => {
  it('Lorehold Archivist becomes prepared in your upkeep with three artifact or creature cards, and Restore Relic copies one', () => {
    let s = blankGame();
    wide(s);
    const arch = give(s, 0, card('Lorehold Archivist // Restore Relic'), 'battlefield');
    give(s, 0, bear('One'), 'graveyard');
    give(s, 0, rock('Two'), 'graveyard');
    const two = nextMain(s);
    expect(two.objects[arch]!.prepared).toBeUndefined();
    const big = give(s, 0, creature('Big', 5, 5, { cost: { generic: 5 } }), 'graveyard');
    s = nextMain(s);
    const copy = s.objects[arch]!.prepared!;
    expect(s.players[0]!.exile).toContain(copy);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === copy && a.target?.t === 'object' && a.target.id === big));
    // Casting it unprepares the creature.
    expect(s.objects[arch]!.prepared).toBeUndefined();
    s = resolveAll(s);
    expect(s.players[0]!.exile).toContain(big);
    expect(ids(s, 0, 'battlefield', 'Big').map((id) => s.objects[id]!.isToken)).toEqual([true]);
    // The copy is not a card: it is gone.
    expect(s.objects[copy]).toBeUndefined();
  });

  it('the copy is gone when the prepared creature leaves, and being prepared twice makes one copy', () => {
    let s = blankGame();
    wide(s);
    const kirol = give(s, 0, card('Kirol, History Buff // Pack a Punch'), 'battlefield');
    for (let i = 0; i < 2; i++) {
      give(s, 0, bear(), 'graveyard');
      s = cast(s, give(s, 0, spell('Raise', 'sorcery', { generic: 0, R: 1 }, { target: 'graveyardCreature', effects: [{ k: 'reanimate' }] })));
    }
    expect(s.players[0]!.exile).toHaveLength(1);
    const copy = s.objects[kirol]!.prepared!;
    const punched = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === copy && a.target?.t === 'object' && a.target.id === kirol)));
    expect(stats(punched, kirol)).toEqual([4, 5]);
    expect(hasKeyword(punched.objects[kirol]!, 'trample')).toBe(true);
    s = cast(s, give(s, 0, spell('Kill', 'sorcery', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] })), { t: 'object', id: kirol });
    expect(s.players[0]!.exile).toHaveLength(0);
    expect(s.objects[copy]).toBeUndefined();
  });

  it('Naktamun Lorespinner is prepared when any player has one card or fewer, and wheels', () => {
    let s = blankGame();
    wide(s);
    const n = give(s, 0, card('Naktamun Lorespinner // Wheel of Fortune'), 'battlefield');
    s = nextMain(s);
    s = cast(s, s.objects[n]!.prepared!);
    expect(s.players.map((p) => p.hand.length)).toEqual([7, 7, 7, 7]);
  });
});

describe('Advanced Reconstruction (Class)', () => {
  it('gains its levels in order at sorcery speed', () => {
    let s = blankGame();
    wide(s);
    const cls = give(s, 0, card('Advanced Reconstruction'), 'battlefield');
    const levels = (g: GameState) => legalActions(g).filter((a) => a.type === 'Activate' && a.id === cls).map((a) => g.objects[cls]!.def.activated![(a as { ability: number }).ability]!.levelTo);
    expect(levels(s)).toEqual([2]);
    s = resolveAll(activate(s, cls));
    expect(s.objects[cls]!.level).toBe(2);
    expect(levels(s)).toEqual([3]);
    s = resolveAll(activate(s, cls));
    expect(levels(s)).toEqual([]);
  });

  it('mills and exiles a random card to play this turn; level 2 deals 2 damage when a card leaves', () => {
    let s = blankGame();
    const cls = give(s, 0, card('Advanced Reconstruction'), 'battlefield');
    s.objects[cls]!.level = 2;
    s = nextMain(s);
    expect(s.players[0]!.exile).toHaveLength(1);
    expect(s.objects[s.players[0]!.exile[0]!]!.impulse?.until).toBe(s.turn);
    expect(s.players.map((p) => p.life)).toEqual([40, 38, 38, 38]);
  });

  it('level 3 makes spells from the command zone, graveyard and exile cost {2} less, not those from hand', () => {
    const boss = creature('Boss', 3, 3, { cost: { generic: 3, R: 1 }, legendary: true, identity: ['R', 'W'] });
    const s = blankGame({ commanders: [boss] });
    giveLands(s, 0, ['R', 'W']);
    const cls = give(s, 0, card('Advanced Reconstruction'), 'battlefield');
    const same = give(s, 0, { ...boss, legendary: false, id: 'Other', name: 'Other' }, 'hand');
    const cmd = s.players[0]!.command[0]!;
    s.objects[cls]!.level = 2;
    expect(canCast(s, cmd)).toBe(false);
    s.objects[cls]!.level = 3;
    expect(canCast(s, cmd)).toBe(true);
    expect(canCast(s, same)).toBe(false);
  });
});

describe('returning cards from the graveyard', () => {
  it('Excava brings a card back as a 1/1 flying Spirit with a finality counter', () => {
    let s = blankGame();
    const exc = give(s, 0, card('Excava, the Risen Past'), 'battlefield');
    const r = give(s, 0, rock('Relic', 3, { activated: [{ tap: true, effects: [{ k: 'gain', n: 1 }] }] }), 'graveyard');
    give(s, 0, rock('Dear', 4), 'graveyard');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: exc, target: 1 });
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    if (s.targetAsks.length) {
      expect(legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
      s = target(s, r);
    }
    s = resolveAll(s);
    expect(stats(s, r)).toEqual([1, 1]);
    expect(hasKeyword(s.objects[r]!, 'flying')).toBe(true);
    expect(s.objects[r]!.def.typeLine).toBe('Artifact Creature — Spirit');
    expect(s.objects[r]!.finality).toBe(true);
    const kill = give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    s = run(s, (x) => canCast(x, kill));
    s = cast(s, kill, { t: 'object', id: r });
    expect(s.players[0]!.exile).toContain(r);
    expect(s.objects[r]!.def.type).toBe('artifact');
  });

  it('Guardian Scalelord backs up another creature, which gains flying and the attack trigger for the turn', () => {
    let s = blankGame();
    wide(s);
    const b = give(s, 0, bear(), 'battlefield');
    const small = give(s, 0, rock('Small', 3), 'graveyard');
    const dear = give(s, 0, rock('Dear', 4), 'graveyard');
    s = castIt(s, give(s, 0, card('Guardian Scalelord')));
    s = target(s, b);
    s = resolveAll(s);
    expect(stats(s, b)).toEqual([3, 3]);
    expect(hasKeyword(s.objects[b]!, 'flying')).toBe(true);
    s = attack(s, [b], 1);
    expect(s.players[0]!.battlefield).toContain(small);
    expect(s.players[0]!.graveyard).toContain(dear);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[b]!.tempTriggers).toBeUndefined();
    expect(hasKeyword(s.objects[b]!, 'flying')).toBe(false);
  });

  it('Guardian Scalelord may take its own counter', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, bear(), 'battlefield');
    const g = give(s, 0, card('Guardian Scalelord'));
    s = castIt(s, g);
    s = resolveAll(target(s, g));
    expect(stats(s, g)).toEqual([4, 5]);
    expect(s.objects[g]!.tempTriggers).toBeUndefined();
  });

  it("Sevinne's Reclamation cast from the graveyard may be copied with a new target", () => {
    let s = blankGame();
    wide(s);
    const a = give(s, 0, bear('A'), 'graveyard');
    const b = give(s, 0, bear('B'), 'graveyard');
    const land = give(s, 0, { ...card('Lotus Field'), triggers: undefined }, 'graveyard');
    const rec = give(s, 0, card("Sevinne's Reclamation"), 'graveyard');
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === rec && x.target?.t === 'object' && x.target.id === a));
    s = settleTo(s);
    expect(s.upToAsks[0]).toMatchObject({ what: 'may', player: 0 });
    const one = resolveAll(no(s));
    expect(one.players[0]!.battlefield).toContain(a);
    expect(one.players[0]!.battlefield).not.toContain(b);
    s = yes(s);
    s = target(s, land);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([a, land]));
    expect(s.players[0]!.graveyard).toEqual([b]);
    expect(s.players[0]!.exile).toContain(rec);
  });

  it("Sevinne's Reclamation from hand is not copied", () => {
    let s = blankGame();
    wide(s);
    give(s, 0, bear('A'), 'graveyard');
    give(s, 0, bear('B'), 'graveyard');
    s = cast(s, give(s, 0, card("Sevinne's Reclamation")));
    expect(s.players[0]!.graveyard).toHaveLength(2);
  });

  it('Serra Paragon plays one land or cheap permanent a turn, which is exiled for 2 life when it dies', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card('Serra Paragon'), 'battlefield');
    const b = give(s, 0, bear(), 'graveyard');
    const four = give(s, 0, bear('Four', 4), 'graveyard');
    const land = give(s, 0, { ...card('Lotus Field'), triggers: undefined, entersTapped: false }, 'graveyard');
    expect(canCast(s, four)).toBe(false);
    const played = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === land));
    expect(played.players[0]!.battlefield).toContain(land);
    expect(canCast(played, b)).toBe(false);
    s = cast(s, b);
    expect(legalActions(s).some((a) => a.type === 'PlayLand')).toBe(false);
    s = cast(s, give(s, 0, spell('Kill', 'sorcery', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] })), { t: 'object', id: b });
    expect(s.players[0]!.exile).toContain(b);
    expect(s.players[0]!.life).toBe(42);
  });

  it('Venerable Warsinger returns a creature no dearer than its damage', () => {
    let s = blankGame();
    const w = give(s, 0, card('Venerable Warsinger'), 'battlefield');
    const three = give(s, 0, bear('Three', 3), 'graveyard');
    give(s, 0, bear('Four', 4), 'graveyard');
    s = attack(s, [w], 1);
    s = run(s, (x) => x.targetAsks.length > 0 || x.players[0]!.battlefield.includes(three));
    if (s.targetAsks.length) {
      expect(legalActions(s).filter((a) => a.type === 'ChooseTarget')).toHaveLength(1);
      s = target(s, three);
    }
    expect(resolveAll(s).players[0]!.battlefield).toContain(three);
  });

  it('Emeria needs seven Plains; Squee returns to hand each upkeep if you like', () => {
    let s = blankGame();
    give(s, 0, card('Emeria, the Sky Ruin'), 'battlefield');
    for (let i = 0; i < 6; i++) give(s, 0, lib['Plains']!, 'battlefield');
    const b = give(s, 0, bear(), 'graveyard');
    const squee = give(s, 0, card('Squee, Goblin Nabob'), 'graveyard');
    const six = nextMain(s);
    expect(six.players[0]!.graveyard).toContain(b);
    expect(six.players[0]!.hand).toContain(squee);
    give(s, 0, lib['Plains']!, 'battlefield');
    s = nextMain(s, (x) => x.active === 0 && x.targetAsks.length > 0);
    s = resolveAll(target(s, b));
    expect(s.players[0]!.battlefield).toContain(b);
  });

  it('Teshar returns a cheap creature for a historic spell only', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card("Teshar, Ancestor's Apostle"), 'battlefield');
    const b = give(s, 0, bear(), 'graveyard');
    s = cast(s, give(s, 0, bear('Plain')));
    expect(s.players[0]!.graveyard).toContain(b);
    s = cast(s, give(s, 0, rock('Relic')));
    expect(s.players[0]!.battlefield).toContain(b);
  });
});

describe('encore and echo', () => {
  it('Angel of Indemnity returns a permanent card, and encores for each opponent', () => {
    let s = blankGame();
    wide(s);
    const angel = give(s, 0, card('Angel of Indemnity'), 'graveyard');
    for (let i = 0; i < 4; i++) give(s, 0, bear(`Bear ${i}`), 'graveyard');
    s = settleTo(activate(s, angel));
    expect(s.players[0]!.exile).toContain(angel);
    // Each token returns a card of its own.
    for (let i = 0; s.targetAsks.length; i++) s = act(s, legalActions(s).filter((a) => a.type === 'ChooseTarget')[i]!);
    s = resolveAll(s);
    const toks = ids(s, 0, 'battlefield', 'Angel of Indemnity');
    expect(toks).toHaveLength(3);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.name.startsWith('Bear'))).toHaveLength(3);
    s = act(s, { type: 'PassMain' });
    // Each attacks its own opponent and has haste.
    const may = legalActions(s).filter((a) => a.type === 'Attack') as Extract<Action, { type: 'Attack' }>[];
    expect(toks.map((t) => may.filter((a) => a.id === t).map((a) => a.target))).toEqual([[1], [2], [3]]);
    expect(legalActions(s).some((a) => a.type === 'DoneAttacking')).toBe(false);
    for (const t of toks) s = act(s, find(s, (a) => a.type === 'Attack' && a.id === t));
    s = run(act(s, { type: 'DoneAttacking' }), (x) => x.active === 1);
    expect(ids(s, 0, 'battlefield', 'Angel of Indemnity')).toHaveLength(0);
  });

  it('Karmic Guide asks for its echo once, and is sacrificed when it is not paid', () => {
    let s = blankGame();
    wide(s, 0, 10);
    const back = give(s, 0, bear(), 'graveyard');
    const guide = give(s, 0, card('Karmic Guide'));
    s = cast(s, guide);
    expect(s.players[0]!.battlefield).toContain(back);
    s = nextMain(s, (x) => x.upToAsks[0]?.goal === 'echo');
    expect(s.upToAsks[0]).toMatchObject({ goal: 'echo', player: 0 });
    expect(no(s).players[0]!.graveyard).toContain(guide);
    s = yes(s);
    expect(s.players[0]!.battlefield).toContain(guide);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(5);
    const later = nextMain(run(s, (x) => x.active === 1), (x) => x.upToAsks[0]?.goal === 'echo');
    expect(later.upToAsks).toHaveLength(0);
    expect(later.players[0]!.battlefield).toContain(guide);
  });

  it('Karmic Guide is sacrificed when the echo cannot be paid', () => {
    let s = blankGame();
    wide(s, 0, 4);
    const g = give(s, 0, card('Karmic Guide'), 'battlefield');
    s.objects[g]!.echoDue = true;
    s = nextMain(s);
    expect(s.players[0]!.graveyard).toContain(g);
  });
});

describe('Lorehold Spirit creatures', () => {
  it('Augusta: each player exiles a card, and the nonland ones become counters', () => {
    let s = blankGame();
    const aug = give(s, 0, card('Augusta, Order Returned'), 'battlefield');
    const mate = give(s, 0, bear(), 'battlefield');
    const m1 = give(s, 0, bear('Mine 1'), 'graveyard');
    give(s, 0, bear('Mine 2'), 'graveyard');
    give(s, 1, bear('Theirs'), 'graveyard');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: aug, target: 1 });
    s = act(s, { type: 'Attack', id: mate, target: 1 });
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'gyEach', player: 0, exact: true });
    s = settleTo(choose(s, m1));
    expect(s.players[0]!.exile).toEqual([m1]);
    expect(s.players[1]!.exile).toHaveLength(1);
    s = resolveAll(target(s, mate));
    expect(s.objects[mate]!.counters).toBe(2);
  });

  it('Ceaseless Conflict makes a Spirit for each nontoken creature you lost', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, bear(), 'battlefield');
    give(s, 0, bear(), 'battlefield');
    give(s, 0, bear('Tok'), 'battlefield', { token: true });
    const rockMan = give(s, 0, creature('Rock', 1, 1, { keywords: ['indestructible'] }), 'battlefield');
    give(s, 1, bear(), 'battlefield');
    s = cast(s, give(s, 0, card('Ceaseless Conflict')));
    expect(spirits(s)).toHaveLength(2);
    expect(s.players[0]!.battlefield).toContain(rockMan);
    expect(s.players[1]!.battlefield).toHaveLength(0);
  });

  it('Vanguard of the Restless grows Spirits with each commander cast, and returns for {2}{W} from the graveyard', () => {
    let s = blankGame({ commanders: [creature('Boss', 2, 2, { cost: { generic: 9 }, legendary: true })] });
    wide(s);
    const v = give(s, 0, card('Vanguard of the Restless'), 'graveyard');
    s = castIt(s, give(s, 0, spirit('Ghost', 1, 1)));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'payTrigger' });
    expect(no(s).players[0]!.graveyard).toContain(v);
    s = resolveAll(yes(s));
    expect(s.players[0]!.battlefield).toContain(v);
    expect(stats(s, v)).toEqual([2, 2]);
    s.objects[s.players[0]!.command[0]!]!.castCount = 2;
    s = cast(s, give(s, 0, bear()));
    expect(stats(s, v)).toEqual([4, 4]);
  });

  it('Moonshaker Cavalry gives +X/+X and flying', () => {
    let s = blankGame();
    wide(s);
    const b = give(s, 0, bear(), 'battlefield');
    s = cast(s, give(s, 0, card('Moonshaker Cavalry')));
    expect(stats(s, b)).toEqual([4, 4]);
    expect(hasKeyword(s.objects[b]!, 'flying')).toBe(true);
  });

  it('Staff of the Storyteller counts token making once and draws for a counter', () => {
    let s = blankGame();
    wide(s);
    const staff = give(s, 0, card('Staff of the Storyteller'));
    s = cast(s, staff);
    expect(s.objects[staff]!.charge).toBe(1);
    s = cast(s, give(s, 0, spell('Two', 'sorcery', { generic: 0, R: 1 }, { effects: [{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Elf' }] })));
    expect(s.objects[staff]!.charge).toBe(2);
    const hand = s.players[0]!.hand.length;
    s = resolveAll(activate(s, staff));
    expect(s.objects[staff]!.charge).toBe(1);
    expect(s.players[0]!.hand).toHaveLength(hand + 1);
  });

  it('Wave of Reckoning: only creatures with power below toughness live', () => {
    let s = blankGame();
    wide(s);
    const wall = give(s, 1, creature('Wall', 1, 4), 'battlefield');
    const b = give(s, 1, bear(), 'battlefield');
    s = cast(s, give(s, 0, card('Wave of Reckoning')));
    expect(s.players[1]!.battlefield).toEqual([wall]);
    expect(s.players[1]!.graveyard).toContain(b);
  });

  it('Claim Jumper searches twice while an opponent has more lands', () => {
    let s = blankGame();
    wide(s, 0, 3);
    wide(s, 1, 5);
    const plains = Array.from({ length: 3 }, () => give(s, 0, lib['Plains']!, 'library'));
    s = castIt(s, give(s, 0, card('Claim Jumper')));
    s = yes(s);
    s = act(s, find(s, (a) => a.type === 'SearchChoice' && a.name === 'Plains'));
    // Four lands against five: the process repeats once.
    expect(s.upToAsks[0]).toMatchObject({ what: 'may', player: 0 });
    const stop = no(s);
    expect(plains.filter((id) => stop.players[0]!.battlefield.includes(id))).toHaveLength(1);
    s = yes(s);
    s = act(s, find(s, (a) => a.type === 'SearchChoice' && a.name === 'Plains'));
    const got = plains.filter((id) => s.players[0]!.battlefield.includes(id));
    expect(got).toHaveLength(2);
    expect(got.every((id) => s.objects[id]!.tapped)).toBe(true);
    expect(s.upToAsks).toHaveLength(0);
  });

  it('Claim Jumper does not repeat once you have caught up', () => {
    let s = blankGame();
    wide(s, 0, 3);
    wide(s, 1, 4);
    give(s, 0, lib['Plains']!, 'library');
    give(s, 0, lib['Plains']!, 'library');
    s = yes(castIt(s, give(s, 0, card('Claim Jumper'))));
    s = act(s, find(s, (a) => a.type === 'SearchChoice' && a.name === 'Plains'));
    expect(asking(s)).toBe(false);
  });

  it("Drumbellower untaps your creatures in other players' untap steps", () => {
    let s = blankGame();
    give(s, 0, card('Drumbellower'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    s.objects[b]!.tapped = true;
    s = run(s, (x) => x.active === 1);
    expect(s.objects[b]!.tapped).toBe(false);
  });

  it('Guardian of Faith phases out the other creatures you choose', () => {
    let s = blankGame();
    wide(s);
    const a = give(s, 0, bear('A'), 'battlefield');
    const b = give(s, 0, bear('B'), 'battlefield');
    const g = give(s, 0, card('Guardian of Faith'));
    s = castIt(s, g);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'phaseOut' });
    expect([...s.upToAsks[0]!.candidates].sort()).toEqual([a, b].sort());
    s = settleTo(choose(choose(s, a), undefined));
    expect(s.objects[a]!.phasedUntil).toBeDefined();
    expect(s.objects[b]!.phasedUntil).toBeUndefined();
  });

  it('Skyclave Apparition gives the owner an Illusion when it leaves', () => {
    let s = blankGame();
    wide(s);
    const theirs = give(s, 1, bear('Prize', 4), 'battlefield');
    give(s, 1, bear('Dear', 5), 'battlefield');
    const app = give(s, 0, card('Skyclave Apparition'));
    s = castIt(s, app);
    if (s.targetAsks.length) s = target(s, theirs);
    s = resolveAll(s);
    expect(s.players[1]!.exile).toContain(theirs);
    s = cast(s, give(s, 0, spell('Kill', 'sorcery', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'bounce' }] })), { t: 'object', id: app });
    expect(ids(s, 1, 'battlefield', 'Illusion').map((id) => stats(s, id))).toEqual([[4, 4]]);
    expect(s.players[1]!.exile).toContain(theirs);
  });

  it("Tocasia's Welcome draws once a turn for a cheap creature", () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card("Tocasia's Welcome"), 'battlefield');
    s = cast(s, give(s, 0, bear('Four', 4)));
    expect(s.players[0]!.hand).toHaveLength(0);
    s = cast(s, give(s, 0, bear('A', 1)));
    expect(s.players[0]!.hand).toHaveLength(1);
    s = cast(s, give(s, 0, bear('B', 1)));
    expect(s.players[0]!.hand).toHaveLength(1);
  });

  it('White Orchid Phantom destroys a nonbasic land and its controller may search', () => {
    let s = blankGame();
    wide(s);
    const field = give(s, 1, card('Mistveil Plains'), 'battlefield');
    const pl = give(s, 1, lib['Plains']!, 'library');
    s = castIt(s, give(s, 0, card('White Orchid Phantom')));
    if (s.targetAsks.length) {
      expect(legalActions(s).some((a) => a.type === 'DeclineTarget')).toBe(true);
      s = target(s, field);
    }
    s = settleTo(s);
    expect(s.players[1]!.graveyard).toContain(field);
    expect(s.searchAsks[0]).toMatchObject({ player: 1 });
    s = act(s, find(s, (a) => a.type === 'SearchChoice' && a.name === 'Plains'));
    expect(s.players[1]!.battlefield).toContain(pl);
    expect(s.objects[pl]!.tapped).toBe(true);
  });

  it('Conspiracy Theorist rummages for {1} and lets you cast the discarded card', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R']);
    const th = give(s, 0, card('Conspiracy Theorist'), 'battlefield');
    const zap = give(s, 0, bolt('Zap'), 'hand');
    give(s, 0, basic('R'), 'hand');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: th, target: 1 });
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'payTrigger' });
    s = settleTo(yes(s));
    s = settleTo(act(s, find(s, (a) => a.type === 'Discard' && a.id === zap)));
    expect(s.players[0]!.hand).toHaveLength(2);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'exilePlay', candidates: [zap] });
    expect(choose(s, undefined).players[0]!.graveyard).toContain(zap);
    s = choose(s, zap);
    expect(s.players[0]!.exile).toContain(zap);
    expect(canCast(s, zap)).toBe(true);
  });

  it('Conspiracy Theorist does not ask with an empty hand', () => {
    let s = blankGame();
    wide(s, 0, 2);
    const th = give(s, 0, card('Conspiracy Theorist'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: th, target: 1 });
    s = settleTo(act(s, { type: 'DoneAttacking' }));
    expect(asking(s)).toBe(false);
  });

  it('Balefire Liege: 3 damage to a player or planeswalker for red, 3 life for white', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card('Balefire Liege'), 'battlefield');
    const pw = give(s, 1, card('Quintorius, History Chaser'), 'battlefield');
    const loyalty = s.objects[pw]!.loyalty;
    s = castIt(s, give(s, 0, bolt('Zap')));
    expect(legalActions(s).filter((a) => a.type === 'ChooseTarget')).toHaveLength(5);
    s = resolveAll(target(s, pw));
    expect(s.objects[pw]!.loyalty).toBe(loyalty - 3);
    s = cast(s, give(s, 0, bolt('Heal', 'W')));
    expect(s.players[0]!.life).toBe(43);
  });

  it('Hofri exiles a dying creature for a Spirit copy, and the card returns when the token leaves', () => {
    let s = blankGame();
    wide(s);
    give(s, 0, card('Hofri Ghostforge'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    const kill = spell('Kill', 'sorcery', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] });
    s = cast(s, give(s, 0, kill), { t: 'object', id: b });
    expect(s.players[0]!.exile).toContain(b);
    const tok = ids(s, 0, 'battlefield', 'Bear')[0]!;
    expect(s.objects[tok]!.isToken).toBe(true);
    expect(s.objects[tok]!.def.typeLine).toContain('Spirit');
    expect(stats(s, tok)).toEqual([3, 3]);
    expect(hasKeyword(s.objects[tok]!, 'haste')).toBe(true);
    s = cast(s, give(s, 0, kill), { t: 'object', id: tok });
    expect(s.players[0]!.exile).not.toContain(b);
    expect(s.players[0]!.graveyard).toContain(b);
    // A token dying makes no copy.
    expect(ids(s, 0, 'battlefield', 'Bear')).toHaveLength(0);
  });
});

describe('Ao, the Dawn Sky', () => {
  const dying = () => {
    let s = blankGame();
    wide(s);
    const ao = give(s, 0, card('Ao, the Dawn Sky'), 'battlefield');
    const b = give(s, 0, bear(), 'battlefield');
    const top = [bear('One', 1), bear('Two', 2), bear('Three', 3), bear('Five', 5), lib['Plains']!].map((d) => give(s, 0, d, 'library'));
    const kill = give(s, 0, spell('Kill', 'sorcery', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && a.target?.t === 'object' && a.target.id === ao));
    s = run(s, (x) => x.modeAsks.length > 0);
    return { s, b, top };
  };

  it('puts permanents with total mana value 4 or less onto the battlefield', () => {
    const { s: start, top } = dying();
    let s = settleTo(act(start, find(start, (a) => a.type === 'ChooseMode' && a.mode === 0)));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'aoField', budget: 4 });
    const offered = (g: GameState) => legalActions(g).flatMap((a) => (a.type === 'UpToChoice' && a.id !== undefined ? [a.id] : [])).sort();
    expect(offered(s)).toEqual(top.slice(0, 3));
    s = choose(s, top[2]);
    // Three spent: only the one-drop still fits.
    expect(offered(s)).toEqual([top[0]]);
    s = choose(s, top[0]);
    if (s.upToAsks.length) s = choose(s, undefined);
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([top[0], top[2]]));
    expect(s.players[0]!.library.slice(0, 5)).toEqual(expect.arrayContaining([top[1], top[3], top[4]]));
  });

  it('or puts two counters on each creature you control', () => {
    const { s: start, b } = dying();
    const s = resolveAll(act(start, find(start, (a) => a.type === 'ChooseMode' && a.mode === 1)));
    expect(s.objects[b]!.counters).toBe(2);
  });
});

describe('Lorehold Spirit spells and lands', () => {
  it('Fateful Tempest: every player votes; past mills for damage, present exiles cards to play', () => {
    let s = blankGame();
    wide(s);
    for (let i = 0; i < 6; i++) give(s, 0, bear(`Three ${i}`, 3), 'library');
    s = castIt(s, give(s, 0, card('Fateful Tempest')));
    for (const [seat, vote] of [[0, 1], [1, 0], [2, 0], [3, 1]] as const) {
      expect(s.upToAsks[0]).toMatchObject({ goal: 'voteTime', player: seat });
      s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.x === vote));
    }
    expect(s.players.map((p) => p.life)).toEqual([40, 34, 34, 34]);
    expect(s.players[0]!.exile).toHaveLength(2);
    expect(canCast(s, s.players[0]!.exile[0]!)).toBe(true);
    // Until the end of your next turn.
    s = nextMain(s);
    expect(canCast(s, s.players[0]!.exile[0]!)).toBe(true);
  });

  it('Lorehold Charm: artifacts sacrificed, a cheap card returned, or +1/+1 and trample', () => {
    const s = blankGame();
    wide(s);
    const charm = give(s, 0, card('Lorehold Charm'));
    const keep = give(s, 1, rock('Keep', 5), 'battlefield');
    const toss = give(s, 1, rock('Toss', 1), 'battlefield');
    give(s, 1, rock('Tok'), 'battlefield', { token: true });
    const back = give(s, 0, rock('Back', 2), 'graveyard');
    const b = give(s, 0, bear(), 'battlefield');
    const mode = (n: number) => settleTo(act(s, find(s, (a) => a.type === 'Cast' && a.id === charm && a.mode === n)));
    const sac = mode(0);
    expect(sac.upToAsks[0]).toMatchObject({ goal: 'costSac', player: 1 });
    expect([...sac.upToAsks[0]!.candidates].sort()).toEqual([keep, toss].sort());
    expect(choose(sac, toss).players[1]!.graveyard).toContain(toss);
    expect(mode(1).players[0]!.battlefield).toContain(back);
    const big = mode(2);
    expect(stats(big, b)).toEqual([3, 3]);
    expect(hasKeyword(big.objects[b]!, 'trample')).toBe(true);
  });

  it('Lotus Field asks which two lands to sacrifice', () => {
    let s = blankGame();
    wide(s, 0, 3);
    const mine = [...s.players[0]!.battlefield];
    const field = give(s, 0, card('Lotus Field'));
    s = settleTo(act(s, { type: 'PlayLand', id: field }));
    expect(s.upToAsks[0]).toMatchObject({ goal: 'costSac', max: 2, exact: true });
    s = choose(choose(s, mine[0]), mine[2]);
    expect(s.players[0]!.battlefield).toEqual([mine[1], field]);
  });

  it('Perpetual Timepiece shuffles the cards you choose into the library', () => {
    let s = blankGame();
    wide(s, 0, 2);
    const t = give(s, 0, card('Perpetual Timepiece'), 'battlefield');
    const a = give(s, 0, bear('A'), 'graveyard');
    const b = give(s, 0, bear('B'), 'graveyard');
    s = settleTo(activate(s, t, (x) => !!s.objects[t]!.def.activated![x.ability]!.exileSelf));
    expect(s.players[0]!.exile).toContain(t);
    s = settleTo(choose(choose(s, a), undefined));
    expect(s.players[0]!.library).toContain(a);
    expect(s.players[0]!.graveyard).toEqual([b]);
  });

  it('Mistveil Plains needs two white permanents', () => {
    let s = blankGame();
    wide(s, 0, 2);
    const m = give(s, 0, card('Mistveil Plains'), 'battlefield');
    const a = give(s, 0, bear('A'), 'graveyard');
    const uses = (g: GameState) => legalActions(g).some((x) => x.type === 'Activate' && x.id === m);
    give(s, 0, creature('W1', 1, 1, { colors: ['W'] }), 'battlefield');
    expect(uses(s)).toBe(false);
    give(s, 0, creature('W2', 1, 1, { colors: ['W'] }), 'battlefield');
    expect(uses(s)).toBe(true);
    s = resolveAll(activate(s, m));
    expect(s.players[0]!.library[0]).toBe(a);
  });
});

