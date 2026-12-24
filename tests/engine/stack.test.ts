import { describe, expect, it } from 'vitest';
import { legalActions, type GameState } from '../../src/engine';
import {
  act,
  attack,
  basic,
  blankGame,
  cast,
  creature,
  find,
  give,
  giveLands,
  resolveAll,
  spell,
  withActivated,
  withTriggers,
} from '../helpers/scenario';

const bolt = spell('Bolt', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] });
const counterspell = spell('Counterspell', 'instant', { generic: 0, U: 2 }, {
  target: 'spell',
  effects: [{ k: 'counter' }],
});
const unsummon = spell('Unsummon', 'instant', { generic: 0, U: 1 }, {
  target: 'creature',
  effects: [{ k: 'bounce' }],
});

const logged = (s: GameState) => {
  s.logging = true;
  return s;
};

const castAt = (s: GameState, id: number, t: { t: 'player' | 'object'; id: number }) =>
  find(s, (a) => a.type === 'Cast' && a.id === id && a.target?.t === t.t && a.target.id === t.id);

describe('stack and priority', () => {
  it('a spell goes on the stack, every player may respond, then it resolves', () => {
    let s = blankGame();
    giveLands(s, 0, ['R']);
    const b = give(s, 0, bolt);
    s = act(s, castAt(s, b, { t: 'player', id: 1 }));
    expect(s.stack).toHaveLength(1);
    expect(s.players[1]!.life).toBe(40);
    // Priority passes seat 0 -> 1 -> 2 -> 3, and only then does the spell resolve.
    for (const seat of [0, 1, 2]) {
      expect(s.decider).toBe(seat);
      s = act(s, { type: 'PassPriority' });
    }
    expect(s.decider).toBe(3);
    s = act(s, { type: 'PassPriority' });
    expect(s.stack).toHaveLength(0);
    expect(s.players[1]!.life).toBe(37);
    expect(s.players[0]!.graveyard).toContain(b);
    expect(s.decider).toBe(0);
  });

  it('resolves last in, first out', () => {
    let s = logged(blankGame());
    giveLands(s, 0, ['R', 'R']);
    const b = give(s, 0, bolt);
    const g = give(s, 0, spell('Instant Gain', 'instant', { generic: 0, R: 1 }, { effects: [{ k: 'gain', n: 5 }] }));
    s = act(s, castAt(s, b, { t: 'player', id: 1 }));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === g));
    expect(s.stack.map((i) => i.sourceName)).toEqual(['Bolt', 'Instant Gain']);
    s = resolveAll(s);
    const order = s.log.filter((l) => l.includes('resolves')).map((l) => l.split(': ')[1]);
    expect(order).toEqual(['Instant Gain resolves', 'Bolt resolves']);
  });

  it('only instants and flash spells can be cast while the stack is non-empty', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R']);
    const b = give(s, 0, bolt);
    const bear = give(s, 0, creature('Bear', 2, 2));
    s = act(s, castAt(s, b, { t: 'player', id: 1 }));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === bear)).toBe(false);
  });

  it('a counterspell cast in response counters the spell', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    giveLands(s, 1, ['U', 'U']);
    const bear = give(s, 0, creature('Bear', 2, 2, { cost: { generic: 2 } }));
    const c = give(s, 1, counterspell);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === bear));
    s = act(s, { type: 'PassPriority' }); // seat 0 passes, seat 1 now has priority
    expect(s.decider).toBe(1);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === c));
    s = resolveAll(s);
    expect(s.players[0]!.graveyard).toContain(bear);
    expect(s.players[0]!.battlefield).not.toContain(bear);
    expect(s.players[1]!.graveyard).toContain(c);
  });

  it('a spell whose target disappears fizzles', () => {
    let s = blankGame();
    giveLands(s, 0, ['R']);
    giveLands(s, 1, ['U']);
    const victim = give(s, 1, creature('Victim', 2, 2), 'battlefield');
    const b = give(s, 0, bolt);
    const u = give(s, 1, unsummon);
    s = act(s, castAt(s, b, { t: 'object', id: victim }));
    s = act(s, { type: 'PassPriority' });
    s = act(s, castAt(s, u, { t: 'object', id: victim }));
    s = resolveAll(s);
    expect(s.players[1]!.hand).toContain(victim);
    expect(s.players[0]!.graveyard).toContain(b);
    expect(s.players[1]!.life).toBe(40);
  });
});

describe('triggers', () => {
  it('enter-the-battlefield triggers go on the stack and resolve', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const visionary = give(
      s,
      0,
      withTriggers(creature('Visionary', 1, 1, { cost: { generic: 2 } }), [{ on: 'etb', effects: [{ k: 'draw', n: 1 }] }]),
    );
    const handBefore = s.players[0]!.hand.length;
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === visionary));
    for (let i = 0; i < 4; i++) s = act(s, { type: 'PassPriority' }); // spell resolves
    expect(s.players[0]!.battlefield).toContain(visionary);
    expect(s.stack).toHaveLength(1);
    expect(s.stack[0]!.kind).toBe('trigger');
    s = resolveAll(s);
    expect(s.players[0]!.hand.length).toBe(handBefore); // cast one, drew one
  });

  it('targeted enter triggers pick an opposing creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const small = give(s, 1, creature('Small', 1, 1), 'battlefield');
    const big = give(s, 2, creature('Big', 4, 4), 'battlefield');
    const chupacabra = give(
      s,
      0,
      withTriggers(creature('Chupacabra', 2, 2, { cost: { generic: 1, B: 2 } }), [
        { on: 'etb', target: 'opponentCreature', effects: [{ k: 'destroy' }] },
      ]),
    );
    s = cast(s, chupacabra);
    s = resolveAll(s);
    expect(s.players[2]!.graveyard).toContain(big);
    expect(s.players[1]!.battlefield).toContain(small);
  });

  it('dies triggers fire from combat damage', () => {
    let s = blankGame();
    const bomb = give(
      s,
      0,
      withTriggers(creature('Bomb', 1, 1), [{ on: 'dies', effects: [{ k: 'lose', n: 2, who: 'eachOpp' }] }]),
      'battlefield',
    );
    const killer = give(s, 1, creature('Killer', 3, 3), 'battlefield');
    s = attack(s, [bomb], 1, [[killer, bomb]]);
    s = resolveAll(s);
    expect(s.players[0]!.graveyard).toContain(bomb);
    for (const seat of [1, 2, 3]) expect(s.players[seat]!.life).toBe(38);
  });

  it('a trigger with no legal target is removed instead of stalling', () => {
    let s = blankGame();
    giveLands(s, 0, ['B', 'B', 'B']);
    const chupacabra = give(
      s,
      0,
      withTriggers(creature('Chupacabra', 2, 2, { cost: { generic: 1, B: 2 } }), [
        { on: 'etb', target: 'opponentCreature', effects: [{ k: 'destroy' }] },
      ]),
    );
    s = cast(s, chupacabra);
    expect(s.stack).toHaveLength(0);
    expect(s.players[0]!.battlefield).toContain(chupacabra);
  });

  it('puts the active player triggers on the stack first so they resolve last', () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    give(s, 0, withTriggers(creature('Mine', 1, 1), [{ on: 'anyDies', effects: [{ k: 'gain', n: 1 }] }]), 'battlefield');
    give(s, 2, withTriggers(creature('Theirs', 1, 1), [{ on: 'anyDies', effects: [{ k: 'gain', n: 1 }] }]), 'battlefield');
    const wrath = give(s, 0, spell('Wrath', 'sorcery', { generic: 0, B: 1 }, { effects: [{ k: 'wrath' }] }));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === wrath));
    for (let i = 0; i < 4; i++) s = act(s, { type: 'PassPriority' }); // wrath resolves, triggers queue
    const owners = s.stack.map((i) => i.controller);
    expect(owners).toEqual([0, 0, 2, 2]);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(42);
    expect(s.players[2]!.life).toBe(42);
  });

  it('landfall and draw triggers fire', () => {
    let s = blankGame();
    giveLands(s, 0, ['G']);
    give(s, 0, withTriggers(creature('Tatyova', 1, 1), [{ on: 'landfall', effects: [{ k: 'gain', n: 1 }] }]), 'battlefield');
    give(
      s,
      1,
      withTriggers(creature('Sheoldred', 4, 5), [
        { on: 'youDraw', effects: [{ k: 'gain', n: 2 }] },
        { on: 'oppDraw', target: 'opponent', effects: [{ k: 'lose', n: 2, who: 'target' }] },
      ]),
      'battlefield',
    );
    const land = give(s, 0, basic('G'));
    s = act(s, { type: 'PlayLand', id: land });
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(41);
    // Seat 1 draws at the start of its turn: Sheoldred gives them 2 life.
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    s = resolveAll(s);
    expect(s.active).toBe(1);
    expect(s.players[1]!.life).toBe(42);
  });

  it('upkeep triggers fire at the start of the controller turn', () => {
    let s = blankGame();
    give(
      s,
      1,
      withTriggers(creature('Arena', 0, 1), [{ on: 'upkeep', effects: [{ k: 'draw', n: 1 }, { k: 'lose', n: 1, who: 'you' }] }]),
      'battlefield',
    );
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    expect(s.active).toBe(1);
    expect(s.stack).toHaveLength(1);
    // The trigger resolves in the upkeep, before the draw step's card.
    const before = s.players[1]!.hand.length;
    expect(s.window).toBe('upkeep');
    s = resolveAll(s);
    expect(s.players[1]!.hand.length).toBe(before + 2);
    expect(s.players[1]!.life).toBe(39);
  });
});

describe('effects', () => {
  it('ramp fetches a basic land tapped', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G']);
    const forest = give(s, 0, basic('G'), 'library');
    const grow = give(s, 0, spell('Rampant', 'sorcery', { generic: 1, G: 1 }, { effects: [{ k: 'ramp', n: 1, tapped: true }] }));
    s = cast(s, grow);
    expect(s.players[0]!.battlefield).toContain(forest);
    expect(s.objects[forest]!.tapped).toBe(true);
  });

  it('creates tokens, pumps and puts counters on creatures', () => {
    let s = blankGame();
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    const tok = give(s, 0, spell('Raise', 'instant', { generic: 1, G: 1 }, { effects: [{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Soldier' }] }));
    s = cast(s, tok);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.isToken)).toHaveLength(2);

    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const growth = give(s, 0, spell('Giant Growth', 'instant', { generic: 0, G: 1 }, { target: 'creature', effects: [{ k: 'pump', power: 3, toughness: 3 }, { k: 'counters', n: 1 }] }));
    s = cast(s, growth, { t: 'object', id: bear });
    expect(s.objects[bear]!.modPower).toBe(3);
    expect(s.objects[bear]!.counters).toBe(1);
  });

  it('pumps wear off at end of turn', () => {
    let s = blankGame();
    giveLands(s, 0, ['G']);
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const growth = give(s, 0, spell('Giant Growth', 'instant', { generic: 0, G: 1 }, { target: 'creature', effects: [{ k: 'pump', power: 3, toughness: 3 }] }));
    s = cast(s, growth, { t: 'object', id: bear });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    expect(s.objects[bear]!.modPower).toBe(0);
  });

  it('tokens cease to exist when they die', () => {
    let s = blankGame();
    giveLands(s, 0, ['R']);
    const tok = give(s, 0, creature('Token', 1, 1), 'battlefield', { token: true });
    const b = give(s, 0, bolt);
    s = cast(s, b, { t: 'object', id: tok });
    expect(s.objects[tok]).toBeUndefined();
  });

  it('anthems boost creatures', () => {
    let s = blankGame();
    give(s, 0, { id: 'anthem', name: 'Anthem', type: 'enchantment', cost: { generic: 0 }, power: 0, toughness: 0, anthem: { power: 1, toughness: 1 } }, 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s = attack(s, [bear], 1);
    expect(s.players[1]!.life).toBe(37);
  });

  it('mana creatures pay for spells, but not while summoning sick', () => {
    const t = blankGame();
    const elf = give(t, 0, creature('Elf', 1, 1, { mana: { colors: ['G'], amount: 1 } }), 'battlefield', { ready: false });
    const needsG = give(t, 0, creature('Needs G', 1, 1, { cost: { generic: 0, G: 1 } }));
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === needsG)).toBe(false);
    t.objects[elf]!.summoningSick = false;
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === needsG)).toBe(true);
  });

  it('any-colour sources are limited to the commander colour identity', () => {
    const cmd = creature('Red Cmdr', 2, 2, { cost: { generic: 1, R: 1 }, legendary: true });
    const s = blankGame({ commanders: [cmd, undefined, undefined, undefined] });
    give(s, 0, { id: 'tower', name: 'Tower', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: [], any: true, amount: 1 } }, 'battlefield');
    const red = give(s, 0, creature('Red', 1, 1, { cost: { generic: 0, R: 1 } }));
    const blue = give(s, 0, creature('Blue', 1, 1, { cost: { generic: 0, U: 1 } }));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === red)).toBe(true);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === blue)).toBe(false);
  });

  it('activated abilities tap, use the stack, and respect summoning sickness', () => {
    let s = blankGame();
    const pinger = give(
      s,
      0,
      withActivated(creature('Pinger', 1, 1), [{ tap: true, target: 'any', effects: [{ k: 'damage', n: 1 }] }]),
      'battlefield',
      { ready: false },
    );
    expect(legalActions(s).some((a) => a.type === 'Activate')).toBe(false);
    s.objects[pinger]!.summoningSick = false;
    s = act(s, find(s, (a) => a.type === 'Activate' && a.target?.t === 'player' && a.target.id === 2));
    expect(s.objects[pinger]!.tapped).toBe(true);
    s = resolveAll(s);
    expect(s.players[2]!.life).toBe(39);
    expect(legalActions(s).some((a) => a.type === 'Activate')).toBe(false);
  });

  it('exile can give the controller life equal to power; reanimate returns a creature', () => {
    let s = blankGame();
    giveLands(s, 0, ['W', 'B']);
    const big = give(s, 1, creature('Big', 5, 5), 'battlefield');
    const swords = give(s, 0, spell('Swords', 'instant', { generic: 0, W: 1 }, { target: 'creature', effects: [{ k: 'exile', lifeToController: true }] }));
    s = cast(s, swords, { t: 'object', id: big });
    expect(s.players[1]!.exile).toContain(big);
    expect(s.players[1]!.life).toBe(45);

    const dead = give(s, 0, creature('Dead', 3, 3), 'graveyard');
    const reanimate = give(s, 0, spell('Raise Dead', 'sorcery', { generic: 0, B: 1 }, { target: 'graveyardCreature', effects: [{ k: 'reanimate' }] }));
    s = cast(s, reanimate, { t: 'object', id: dead });
    expect(s.players[0]!.battlefield).toContain(dead);
  });
});

describe('combat keywords', () => {
  it('flying can only be blocked by flying or reach', () => {
    let s = blankGame();
    const flyer = give(s, 0, creature('Flyer', 2, 2, { keywords: ['flying'] }), 'battlefield');
    const ground = give(s, 1, creature('Ground', 2, 2), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: flyer, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(legalActions(s).some((a) => a.type === 'Block' && a.blocker === ground)).toBe(false);

    let t = blankGame();
    const flyer2 = give(t, 0, creature('Flyer', 2, 2, { keywords: ['flying'] }), 'battlefield');
    const spider = give(t, 1, creature('Spider', 1, 3, { keywords: ['reach'] }), 'battlefield');
    t = act(t, { type: 'PassMain' });
    t = act(t, { type: 'Attack', id: flyer2, target: 1 });
    t = act(t, { type: 'DoneAttacking' });
    expect(legalActions(t).some((a) => a.type === 'Block' && a.blocker === spider)).toBe(true);
  });

  it('first strike kills the blocker before it deals damage', () => {
    let s = blankGame();
    const fs = give(s, 0, creature('Knight', 2, 2, { keywords: ['firstStrike'] }), 'battlefield');
    const blocker = give(s, 1, creature('Blocker', 2, 2), 'battlefield');
    s = attack(s, [fs], 1, [[blocker, fs]]);
    expect(s.players[1]!.graveyard).toContain(blocker);
    expect(s.players[0]!.battlefield).toContain(fs);
  });

  it('double strike deals damage twice', () => {
    let s = blankGame();
    const ds = give(s, 0, creature('Duelist', 3, 3, { keywords: ['doubleStrike'] }), 'battlefield');
    s = attack(s, [ds], 1);
    expect(s.players[1]!.life).toBe(34);
  });

  it('deathtouch kills any blocker, lifelink gains life, vigilance does not tap', () => {
    let s = blankGame();
    const hawk = give(s, 0, creature('Nighthawk', 2, 2, { keywords: ['deathtouch', 'lifelink', 'vigilance'] }), 'battlefield');
    const wall = give(s, 1, creature('Wall', 0, 9), 'battlefield');
    s = attack(s, [hawk], 1, [[wall, hawk]]);
    expect(s.players[1]!.graveyard).toContain(wall);
    expect(s.players[0]!.life).toBe(42);
    expect(s.objects[hawk]!.tapped).toBe(false);
  });

  it('trample assigns excess damage to the player', () => {
    let s = blankGame();
    const trampler = give(s, 0, creature('Trampler', 5, 5, { keywords: ['trample'] }), 'battlefield');
    const chump = give(s, 1, creature('Chump', 1, 2), 'battlefield');
    s = attack(s, [trampler], 1, [[chump, trampler]]);
    expect(s.players[1]!.life).toBe(37);
    expect(s.players[1]!.graveyard).toContain(chump);
  });

  it('haste lets a creature attack immediately; defender never attacks', () => {
    let s = blankGame();
    const hasty = give(s, 0, creature('Hasty', 2, 1, { keywords: ['haste'] }), 'battlefield', { ready: false });
    const wall = give(s, 0, creature('Wall', 0, 4, { keywords: ['defender'] }), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    const attackers = legalActions(s).flatMap((a) => (a.type === 'Attack' ? [a.id] : []));
    expect(attackers).toContain(hasty);
    expect(attackers).not.toContain(wall);
  });

  it('a blocked attacker without trample deals no damage to the player when its blocker dies first', () => {
    let s = blankGame();
    const atk = give(s, 0, creature('Atk', 3, 3), 'battlefield');
    const blocker = give(s, 1, creature('Chump', 1, 1, { keywords: ['firstStrike'] }), 'battlefield');
    // The first-strike chump deals 1 and survives nothing; attacker is still blocked either way.
    s = attack(s, [atk], 1, [[blocker, atk]]);
    expect(s.players[1]!.life).toBe(40);
  });
});
