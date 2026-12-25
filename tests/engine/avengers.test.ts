import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, hasKeyword, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Avengers Assemble (Marvel Super Heroes Commander): Heroes, combat-damage triggers and the cards that needed new engine pieces.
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
const hero = (name: string, p: number, t: number): CardDef => ({ ...creature(name, p, t), typeLine: 'Creature — Human Hero' });
const zapAt = (seat: number) => (a: Action) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === seat;
const zapObj = (id: number) => (a: Action) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === id;

describe('Avengers Assemble: damage', () => {
  it('Thor adds 1 to damage your other sources deal to opponents and their creatures', () => {
    let s = blankGame();
    give(s, 0, card("Thor, Asgard's Avenger"), 'battlefield');
    giveLands(s, 0, ['R', 'R']);
    s = cast(s, give(s, 0, zap, 'hand'), zapAt(1));
    expect(s.players[1]!.life).toBe(37);
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield');
    s = cast(s, give(s, 0, zap, 'hand'), zapObj(ogre));
    expect(s.players[1]!.graveyard).toContain(ogre);
  });

  it('Heroic Sacrifice: the redirect this turn, then the counters pass on', () => {
    let s = blankGame();
    const wall = give(s, 0, creature('Wall', 1, 3), 'battlefield');
    s.objects[wall]!.counters = 2;
    const other = give(s, 0, creature('Other', 2, 2), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'R', 'R', 'R']);
    s = cast(s, give(s, 0, card('Heroic Sacrifice'), 'hand'), zapObj(wall));
    // Zap at yourself and at the other creature: both go to the wall (5 toughness with counters).
    s = cast(s, give(s, 0, zap, 'hand'), zapAt(0));
    expect(s.players[0]!.life).toBe(40);
    expect(s.objects[wall]!.damage).toBe(2);
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, zap, 'hand'), zapObj(other));
    s = cast(s, give(s, 0, zap, 'hand'), zapObj(other));
    expect(s.players[0]!.graveyard).toContain(wall);
    expect(s.objects[other]!.counters).toBe(2);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });

  it('Hawkeye draws when a creature it damaged this turn dies', () => {
    let s = blankGame();
    const hawk = give(s, 0, card('Hawkeye, Avenging Archer'), 'battlefield', { ready: true });
    const elf = give(s, 1, creature('Elf', 1, 1), 'battlefield');
    const hand = s.players[0]!.hand.length;
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === hawk && a.target?.t === 'object' && a.target.id === elf)));
    expect(s.players[1]!.graveyard).toContain(elf);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
  });
});

describe('Avengers Assemble: combat', () => {
  it('Falcon and Redwing makes that many Birds and grows', () => {
    let s = blankGame();
    const falcon = give(s, 0, card('Falcon and Redwing'), 'battlefield', { ready: true });
    s = toMain2(attack(s, [falcon], 1));
    expect(tokens(s, 0, 'Bird')).toHaveLength(1);
    expect(s.objects[falcon]!.counters).toBe(1);
  });

  it('Hercules gets a counter and indestructible when he attacks', () => {
    let s = blankGame();
    const herc = give(s, 0, card('Hercules, Olympian Hero'), 'battlefield', { ready: true });
    s = settle(attack(s, [herc], 1));
    expect(s.objects[herc]!.counters).toBe(1);
    expect(hasKeyword(s.objects[herc]!, 'indestructible')).toBe(true);
  });

  it('Hercules gets counters for damage the first time each turn', () => {
    let s = blankGame();
    const herc = give(s, 0, card('Hercules, Olympian Hero'), 'battlefield');
    giveLands(s, 0, ['R', 'R']);
    s = cast(s, give(s, 0, zap, 'hand'), zapObj(herc));
    expect(s.objects[herc]!.counters).toBe(2);
    s = cast(s, give(s, 0, zap, 'hand'), zapObj(herc));
    expect(s.objects[herc]!.counters).toBe(2);
  });

  it("Winter Soldier returns a creature card with mana value up to his power", () => {
    let s = blankGame();
    const ws = give(s, 0, card('Winter Soldier, Reborn Avenger'), 'battlefield', { ready: true });
    const small = give(s, 0, hero('Small Hero', 2, 2), 'graveyard');
    s = settle(attack(s, [ws], 1), small);
    expect(s.players[0]!.battlefield).toContain(small);
    expect(s.objects[small]!.counters).toBe(1);
  });

  it('War Machine gives modified attackers double strike', () => {
    let s = blankGame();
    const wm = give(s, 0, card('War Machine, Avenging Arsenal'), 'battlefield', { ready: true });
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    s.objects[bear]!.counters = 1;
    s = toMain2(attack(s, [wm, bear], 1));
    // War Machine 3 (unmodified) + bear 3 twice.
    expect(s.players[1]!.life).toBe(40 - 3 - 6);
  });

  it('The Wasp taps a creature the defending player controls', () => {
    let s = blankGame();
    const wasp = give(s, 0, card('The Wasp, Winsome Avenger'), 'battlefield', { ready: true });
    const ogre = give(s, 1, creature('Ogre', 3, 3), 'battlefield');
    give(s, 2, creature('Other Ogre', 3, 3), 'battlefield');
    s = settle(attack(s, [wasp], 1), ogre);
    expect(s.objects[ogre]!.tapped).toBe(true);
  });

  it('She-Hulk: a blocked Hero gets a counter for each blocker', () => {
    let s = blankGame();
    give(s, 0, card('She-Hulk, Wallbreaker'), 'battlefield');
    const h = give(s, 0, hero('Hero', 2, 2), 'battlefield', { ready: true });
    const a = give(s, 1, creature('A', 1, 1), 'battlefield');
    const b = give(s, 1, creature('B', 1, 1), 'battlefield');
    s = toMain2(attack(s, [h], 1, [[a, h], [b, h]]));
    expect(s.objects[h]!.counters).toBe(2);
  });

  it('Love on the Battlefield: two attackers get first strike, you draw, and hits grow them', () => {
    let s = blankGame();
    give(s, 0, card('Love on the Battlefield'), 'battlefield');
    const x = give(s, 0, creature('X', 2, 2), 'battlefield', { ready: true });
    const y = give(s, 0, creature('Y', 2, 2), 'battlefield', { ready: true });
    const hand = s.players[0]!.hand.length;
    s = toMain2(attack(s, [x, y], 1));
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.objects[x]!.counters).toBe(1);
    expect(s.objects[y]!.counters).toBe(1);
  });

  it('Captain America, Living Legend untaps attackers the first time they tap', () => {
    let s = blankGame();
    give(s, 0, card('Captain America, Living Legend'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    s = settle(attack(s, [bear], 1));
    expect(s.objects[bear]!.tapped).toBe(false);
  });

  it('Jocasta returns from the graveyard tapped and attacking with your commander', () => {
    let s = blankGame();
    const cmd = give(s, 0, creature('Cmdr', 2, 2), 'battlefield', { ready: true });
    s.objects[cmd]!.isCommander = true;
    const jo = give(s, 0, card('Jocasta, Automaton Avenger'), 'graveyard');
    s = toMain2(attack(s, [cmd], 1));
    expect(s.players[0]!.battlefield).toContain(jo);
    expect(s.players[1]!.life).toBe(40 - 2 - 2);
  });

  it('Photon adds that much mana, which lasts all turn', () => {
    let s = blankGame();
    const photon = give(s, 0, card('Photon, Mighty Marvel'), 'battlefield', { ready: true });
    s = toMain2(attack(s, [photon], 1));
    const pool = s.players[0]!.pool;
    expect(Object.values(pool?.mana ?? {}).reduce((a, b) => a + (b ?? 0), 0)).toBe(2);
    expect(pool?.allTurn).toBe(true);
  });
});

describe('Avengers Assemble: counters and draws', () => {
  it('Captain Marvel copies counters you put on another non-Kree creature', () => {
    let s = blankGame();
    const cm = give(s, 0, card('Captain Marvel, Apex Avenger'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    giveLands(s, 0, ['G']);
    s = cast(s, give(s, 0, spell('Grow', 'instant', { generic: 0, G: 1 }, { target: 'creature', effects: [{ k: 'counters', n: 2 }] }), 'hand'), zapObj(bear));
    expect(s.objects[bear]!.counters).toBe(2);
    expect(s.objects[cm]!.counters).toBe(2);
  });

  it('Shang-Chi draws five and gains 5 when the tenth counter is put on him', () => {
    let s = blankGame();
    const sc = give(s, 0, card('Shang-Chi and the Ten Rings'), 'battlefield');
    s.objects[sc]!.counters = 9;
    for (let k = 0; k < 6; k++) give(s, 0, creature(`L${k}`, 1, 1), 'library');
    giveLands(s, 0, ['U']);
    const hand = s.players[0]!.hand.length;
    s = cast(s, give(s, 0, spell('Peek', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand'));
    // The tenth counter draws five, and each of those draws adds a counter too.
    expect(s.objects[sc]!.counters).toBe(15);
    expect(s.players[0]!.hand.length).toBe(hand + 6);
    expect(s.players[0]!.life).toBe(45);
  });

  it("Black Widow grows and draws on an opponent's second draw of the turn", () => {
    let s = blankGame();
    const bw = give(s, 0, card('Black Widow, Agile Avenger'), 'battlefield');
    for (let k = 0; k < 4; k++) give(s, 1, creature(`L${k}`, 1, 1), 'library');
    giveLands(s, 1, ['U']);
    s = untilTurnOf(s, 1);
    s = cast(s, give(s, 1, spell('Peek', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand'));
    expect(s.objects[bw]!.counters).toBe(1);
  });

  it('Vision chooses a mode when a spell is cast off its caster\'s turn', () => {
    let s = blankGame();
    const vision = give(s, 1, card('Vision, Synthezoid Avenger'), 'battlefield');
    giveLands(s, 0, ['U']);
    s = cast(s, give(s, 0, spell('Peek', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand'));
    expect(s.objects[vision]!.counters).toBe(0);
    s = untilTurnOf(s, 1);
    giveLands(s, 0, ['U']);
    s.decider = 0;
    const peek = give(s, 0, spell('Peek2', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === peek)));
    expect(s.objects[vision]!.counters + (s.objects[vision]!.phasedUntil !== undefined ? 1 : 0)).toBe(1);
  });

  it('Door of Destinies counts spells of the chosen type and pumps that type', () => {
    let s = blankGame();
    const bear = give(s, 0, { ...creature('Bear', 2, 2), typeLine: 'Creature — Bear' }, 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G']);
    s = cast(s, give(s, 0, card('Door of Destinies'), 'hand'));
    const door = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Door of Destinies')!;
    expect(s.objects[door]!.chosen).toBe('Bear');
    s = cast(s, give(s, 0, { ...creature('Bear 2', 2, 2), typeLine: 'Creature — Bear', cost: { generic: 2 } }, 'hand'));
    expect(s.objects[door]!.charge).toBe(1);
    expect(stats(s, bear)).toEqual([3, 3]);
  });
});

describe('Avengers Assemble: spells', () => {
  it('Avenge costs 2 less after you were attacked, and gains life per creature destroyed', () => {
    let s = blankGame();
    const avenge = give(s, 0, card('Avenge'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    give(s, 0, creature('A', 1, 1), 'battlefield');
    give(s, 1, creature('B', 1, 1), 'battlefield');
    expect(canCast(s, avenge)).toBe(false);
    s.players[0]!.attackedSince = true;
    expect(canCast(s, avenge)).toBe(true);
    s = cast(s, avenge);
    expect(s.players[0]!.life).toBe(42);
  });

  it('Make Your Move cannot target a small creature', () => {
    const s = blankGame();
    give(s, 0, card('Make Your Move'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W']);
    const small = give(s, 1, creature('Small', 3, 3), 'battlefield');
    const big = give(s, 1, creature('Big', 4, 4), 'battlefield');
    const acts = legalActions(s).filter((a) => a.type === 'Cast');
    expect(acts.some((a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === small)).toBe(false);
    expect(acts.some((a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === big)).toBe(true);
  });

  it('Methods of the Mighty only destroys a tapped creature', () => {
    const s = blankGame();
    give(s, 0, card('Methods of the Mighty'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const untapped = give(s, 1, creature('Up', 3, 3), 'battlefield');
    const tapped = give(s, 1, creature('Down', 3, 3), 'battlefield');
    s.objects[tapped]!.tapped = true;
    const acts = legalActions(s).filter((a) => a.type === 'Cast');
    expect(acts.some((a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === untapped)).toBe(false);
    expect(acts.some((a) => a.type === 'Cast' && a.target?.t === 'object' && a.target.id === tapped)).toBe(true);
  });

  it('West Coast Expansion for 5 casts a Hero from your hand for free', () => {
    let s = blankGame();
    for (let k = 0; k < 6; k++) give(s, 0, creature(`L${k}`, 1, 1), 'library');
    const big = give(s, 0, { ...hero('Big Hero', 6, 6), cost: { generic: 8 } }, 'hand');
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U', 'U', 'U']);
    s = cast(s, give(s, 0, card('West Coast Expansion'), 'hand'), (a) => a.type === 'Cast' && a.x === 5);
    expect(s.players[0]!.battlefield).toContain(big);
  });

  it('Arcane Denial counters; its controller may draw up to two and you draw one at the next upkeep', () => {
    let s = blankGame();
    giveLands(s, 1, ['U', 'U']);
    const denial = give(s, 1, card('Arcane Denial'), 'hand');
    giveLands(s, 0, ['R']);
    const z = give(s, 0, zap, 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === z && zapAt(2)(a)));
    for (let n = 0; n < 5 && s.decider !== 1; n++) s = act(s, { type: 'PassPriority' });
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === denial)));
    expect(s.players[2]!.life).toBe(40);
    expect(s.players[0]!.upkeepDraws).toMatchObject({ n: 0, may: 2 });
    expect(s.players[1]!.upkeepDraws?.n).toBe(1);
    for (let k = 0; k < 3; k++) give(s, 0, creature(`L${k}`, 1, 1), 'library');
    const hand = s.players[0]!.hand.length;
    s = untilTurnOf(s, 1);
    // Both are triggered abilities of that upkeep.
    expect(s.stack.map((i) => i.sourceName)).toEqual(['Arcane Denial', 'Arcane Denial']);
    while (!s.upToAsks.length) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks[0]).toMatchObject({ player: 0, goal: 'drawUpTo' });
    // Drawing one of the two is allowed; the engine's pick is both.
    expect(act(s, { type: 'UpToChoice', x: 1 }).players[0]!.hand.length).toBe(hand + 1);
    s = settle(s);
    expect(s.players[0]!.hand.length).toBe(hand + 2);
    expect(s.players[0]!.upkeepDraws).toBeUndefined();
  });

  it('Raise the Palisade keeps your most common creature type and bounces the rest', () => {
    let s = blankGame();
    const e1 = give(s, 0, { ...creature('Elf1', 1, 1), typeLine: 'Creature — Elf' }, 'battlefield');
    const e2 = give(s, 0, { ...creature('Elf2', 1, 1), typeLine: 'Creature — Elf' }, 'battlefield');
    const ogre = give(s, 1, { ...creature('Ogre', 3, 3), typeLine: 'Creature — Ogre' }, 'battlefield');
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U']);
    s = cast(s, give(s, 0, card('Raise the Palisade'), 'hand'));
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([e1, e2]));
    expect(s.players[1]!.hand).toContain(ogre);
  });

  it('Dismantling Wave can be cycled from the hand to destroy all artifacts and enchantments', () => {
    let s = blankGame();
    const wave = give(s, 0, card('Dismantling Wave'), 'hand');
    const rock = give(s, 1, artifact('Rock'), 'battlefield');
    give(s, 0, creature('L', 1, 1), 'library');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W', 'W', 'W']);
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === wave)));
    expect(s.players[0]!.graveyard).toContain(wave);
    expect(s.players[1]!.graveyard).toContain(rock);
  });

  it('Dismantling Wave asks for up to one artifact or enchantment per opponent', () => {
    let s = blankGame();
    const r1 = give(s, 1, artifact('R1'), 'battlefield');
    const r2 = give(s, 2, artifact('R2'), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W']);
    s = cast(s, give(s, 0, card('Dismantling Wave'), 'hand'));
    expect(s.players[1]!.graveyard).toContain(r1);
    expect(s.players[2]!.graveyard).toContain(r2);
  });

  it('Rescue returns your artifact and grows', () => {
    let s = blankGame();
    const rock = give(s, 0, artifact('Rock'), 'battlefield');
    giveLands(s, 0, ['U', 'U']);
    s = cast(s, give(s, 0, card('Rescue, Pepper Potts'), 'hand'), () => true, rock);
    const rescue = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Rescue, Pepper Potts')!;
    expect(s.players[0]!.hand).toContain(rock);
    expect(s.objects[rescue]!.counters).toBe(1);
  });
});

describe('Avengers Assemble: permanents', () => {
  it('Quicksilver lets you cast sorceries at instant speed while tapped', () => {
    let s = blankGame();
    const qs = give(s, 0, card('Quicksilver, Speedster'), 'battlefield');
    s.objects[qs]!.tapped = true;
    giveLands(s, 0, ['G', 'R']);
    const sorc = give(s, 0, spell('Sorc', 'sorcery', { generic: 1 }, { effects: [{ k: 'draw', n: 1 }] }), 'hand');
    // With a spell on the stack, only instant-speed spells can be cast.
    const z = give(s, 0, zap, 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === z && zapAt(1)(a)));
    expect(canCast(s, sorc)).toBe(true);
    s.objects[qs]!.tapped = false;
    expect(canCast(s, sorc)).toBe(false);
  });

  it('Hulkbuster Armor makes the equipped creature a 9/9 flyer; Equip Hero costs 3', () => {
    let s = blankGame();
    const armor = give(s, 0, card('Hulkbuster Armor'), 'battlefield');
    const h = give(s, 0, hero('Hero', 2, 2), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G']);
    const acts = legalActions(s).filter((a) => a.type === 'Activate' && a.id === armor);
    expect(acts.some((a) => a.type === 'Activate' && a.target?.t === 'object' && a.target.id === bear)).toBe(false);
    s = settle(act(s, find(s, (a) => a.type === 'Activate' && a.id === armor && a.target?.t === 'object' && a.target.id === h)));
    expect(stats(s, h)).toEqual([9, 9]);
    expect(hasKeyword(s.objects[h]!, 'flying')).toBe(true);
  });

  it('Plaza of Heroes makes any colour for legendary spells and the colours of your legends otherwise', () => {
    let s = blankGame();
    s.players[0]!.identity = ['W', 'B'];
    give(s, 0, card('Plaza of Heroes'), 'battlefield', { ready: true });
    const legend = give(s, 0, { ...creature('Legend', 2, 2), legendary: true, cost: { generic: 0, B: 1 }, colors: ['B'] }, 'hand');
    const plain = give(s, 0, { ...creature('Plain', 2, 2), cost: { generic: 0, B: 1 }, colors: ['B'] }, 'hand');
    expect(canCast(s, legend)).toBe(true);
    expect(canCast(s, plain)).toBe(false);
    give(s, 0, { ...creature('Black Legend', 1, 1), legendary: true, colors: ['B'] }, 'battlefield');
    expect(canCast(s, plain)).toBe(true);
    void s;
  });

  it('Avengers Quinjet puts a Hero from your hand onto the battlefield', () => {
    let s = blankGame();
    const h = give(s, 0, hero('Hero', 3, 3), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    s = cast(s, give(s, 0, card('Avengers Quinjet'), 'hand'));
    expect(s.players[0]!.battlefield).toContain(h);
  });

  it('Gift of Immortality returns the creature, then itself at the end step', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const gift = give(s, 0, card('Gift of Immortality'), 'battlefield');
    s.objects[gift]!.attachedTo = bear;
    giveLands(s, 0, ['R', 'R']);
    s = cast(s, give(s, 0, zap, 'hand'), zapObj(bear));
    expect(s.players[0]!.battlefield).toContain(bear);
    expect(s.players[0]!.graveyard).toContain(gift);
    s = untilTurnOf(s, 1);
    expect(s.players[0]!.battlefield).toContain(gift);
    expect(s.objects[gift]!.attachedTo).toBe(bear);
  });

  it('Speed: pay 1 after a noncreature spell and a haste creature can only be blocked by haste', () => {
    let s = blankGame();
    const speed = give(s, 0, card('Speed, Young Avenger'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R']);
    s = cast(s, give(s, 0, zap, 'hand'), zapAt(2), speed);
    expect(s.objects[speed]!.hasteOnlyTurn).toBe(s.turn);
  });
});
