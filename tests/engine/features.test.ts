import { describe, expect, it } from 'vitest';
import { creatureStats, hasKeyword, legalActions, type CardDef, type Action } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const statsOf = (s: ReturnType<typeof blankGame>, id: number) => creatureStats(s, s.objects[id]!);

describe('X spells', () => {
  const fireball: CardDef = {
    ...spell('Fireball', 'sorcery', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 0, byX: 1 }] }),
    xCost: true,
  };

  it('offers the largest affordable X and scales the damage', () => {
    let s = blankGame();
    const f = give(s, 0, fireball);
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const casts = (s.players, find(s, (a) => a.type === 'Cast' && a.id === f && a.target?.t === 'player' && a.target.id === 1));
    expect(casts).toMatchObject({ x: 3 });
    s = act(s, casts);
    s = resolveAll(s);
    expect(s.players[1]!.life).toBe(37);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toHaveLength(4);
  });

  it('is not castable with no mana left over for X', () => {
    const s = blankGame();
    give(s, 0, fireball);
    giveLands(s, 0, ['R']);
    expect(legalActions(s).some((a) => a.type === 'Cast')).toBe(false);
  });

  it('X counters on a permanent', () => {
    let s = blankGame();
    const hydra: CardDef = { ...creature('Hydra', 0, 0, { cost: { generic: 0, G: 1 } }), xCost: true, xCounters: true };
    const h = give(s, 0, hydra);
    giveLands(s, 0, ['G', 'G', 'G', 'G']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === h));
    s = resolveAll(s);
    expect(statsOf(s, h)).toEqual([3, 3]);
  });
});

describe('modal spells', () => {
  const charm: CardDef = {
    ...spell('Charm', 'instant', { generic: 0, U: 1 }, {
      effects: [],
      modes: [
        { effects: [{ k: 'draw', n: 2 }] },
        { target: 'creature', effects: [{ k: 'bounce' }] },
      ],
    }),
  };

  it('offers each mode and resolves only the chosen one', () => {
    let s = blankGame();
    const c = give(s, 0, charm);
    const victim = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    giveLands(s, 0, ['U']);
    const modes = legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === c);
    expect(modes.map((m) => m.mode)).toEqual([0, 1]);
    const handBefore = s.players[0]!.hand.length;
    s = resolveAll(act(s, modes[1]!));
    expect(s.players[1]!.hand).toContain(victim);
    expect(s.players[0]!.hand.length).toBe(handBefore - 1);
  });

  it('draw mode draws two', () => {
    let s = blankGame();
    const c = give(s, 0, charm);
    giveLands(s, 0, ['U']);
    const handBefore = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === c && a.mode === 0)));
    expect(s.players[0]!.hand.length).toBe(handBefore - 1 + 2);
  });
});

describe('auras', () => {
  const pacifism: CardDef = {
    id: 'Pacifism', name: 'Pacifism', type: 'enchantment', cost: { generic: 1, W: 1 }, power: 0, toughness: 0,
    attach: 'creature', grants: { cantAttack: true, cantBlock: true },
  };
  const mantle: CardDef = {
    id: 'Mantle', name: 'Mantle', type: 'enchantment', cost: { generic: 0, G: 1 }, power: 0, toughness: 0,
    attach: 'ownCreature', grants: { power: 2, toughness: 2, keywords: ['trample'] },
  };

  it('buffs the enchanted creature and goes away with it', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const m = give(s, 0, mantle);
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === m && a.target?.t === 'object' && a.target.id === bear)));
    expect(statsOf(s, bear)).toEqual([4, 4]);
    expect(hasKeyword(s.objects[bear]!, 'trample')).toBe(true);
    // Kill the bear: the aura goes to the graveyard.
    s.objects[bear]!.damage = 10;
    s = act(s, { type: 'PassMain' });
    expect(s.players[0]!.graveyard).toContain(m);
    expect(s.players[0]!.battlefield).not.toContain(m);
  });

  it('Pacifism stops attacking and blocking', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const p = give(s, 0, pacifism);
    giveLands(s, 0, ['W', 'W']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === p && a.target?.t === 'object' && a.target.id === bear)));
    expect(s.objects[bear]!.noAttack).toBe(true);
    expect(s.objects[bear]!.noBlock).toBe(true);
    // The enchanted creature cannot block.
    const mine = give(s, 0, creature('Runner', 1, 1), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: mine, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(legalActions(s).some((a) => a.type === 'Block')).toBe(false);
  });

  it('fizzles when the creature is gone before it resolves', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const p = give(s, 0, pacifism);
    giveLands(s, 0, ['W', 'W']);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === p && a.target?.t === 'object' && a.target.id === bear));
    s.objects[bear]!.damage = 5;
    s = resolveAll(act(s, { type: 'PassPriority' })); // pass; SBA kills the bear first
    expect(s.players[0]!.graveyard).toContain(p);
  });
});

describe('equipment', () => {
  const sword: CardDef = {
    id: 'Sword', name: 'Sword', type: 'artifact', cost: { generic: 1 }, power: 0, toughness: 0,
    grants: { power: 2, toughness: 0, keywords: ['firstStrike'] },
    activated: [{ tap: false, sorcery: true, mana: { generic: 2 }, target: 'ownCreature', effects: [{ k: 'attach' }] }],
  };

  it('equips at sorcery speed, buffs, and stays when the creature dies', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const w = give(s, 0, sword, 'battlefield');
    giveLands(s, 0, ['G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === w)));
    expect(s.objects[w]!.attachedTo).toBe(bear);
    expect(statsOf(s, bear)).toEqual([4, 2]);
    expect(hasKeyword(s.objects[bear]!, 'firstStrike')).toBe(true);
    s.objects[bear]!.damage = 9;
    s = act(s, { type: 'PassMain' });
    expect(s.players[0]!.battlefield).toContain(w);
    expect(s.objects[w]!.attachedTo).toBeUndefined();
  });

  it('cannot be activated while something is on the stack', () => {
    let s = blankGame();
    give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    const w = give(s, 0, sword, 'battlefield');
    giveLands(s, 0, ['G', 'G', 'G']);
    const bolt = give(s, 0, spell('Bolt', 'instant', { generic: 0, G: 1 }, { target: 'player', effects: [{ k: 'lose', n: 1, who: 'target' }] }));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === bolt));
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === w)).toBe(false);
  });
});

describe('planeswalkers', () => {
  const walker: CardDef = {
    id: 'Jace', name: 'Walker', type: 'planeswalker', cost: { generic: 2, U: 1 }, power: 0, toughness: 0, loyalty: 3,
    activated: [
      { tap: false, loyalty: 1, effects: [{ k: 'draw', n: 1 }] },
      { tap: false, loyalty: -2, target: 'creature', effects: [{ k: 'bounce' }] },
      { tap: false, loyalty: -4, effects: [{ k: 'draw', n: 5 }] },
    ],
  };

  it('enters with loyalty, activates once a turn, and dies at 0', () => {
    let s = blankGame();
    const w = give(s, 0, walker);
    giveLands(s, 0, ['U', 'U', 'U']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === w)));
    expect(s.objects[w]!.loyalty).toBe(3);
    const acts = legalActions(s).filter((a) => a.type === 'Activate' && a.id === w);
    expect(acts.some((a) => a.type === 'Activate' && a.ability === 2)).toBe(false); // -4 needs loyalty 4
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === w && a.ability === 0)));
    expect(s.objects[w]!.loyalty).toBe(4);
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === w)).toBe(false); // already used
    // A burn effect at 'any' can hit it.
    s.objects[w]!.loyalty = 0;
    s = act(s, { type: 'PassMain' });
    expect(s.players[0]!.graveyard).toContain(w);
  });

  it('is damaged by targeted damage', () => {
    let s = blankGame();
    const w = give(s, 1, walker, 'battlefield');
    const shock = give(s, 0, spell('Shock', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 2 }] }));
    giveLands(s, 0, ['R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === shock && a.target?.t === 'object' && a.target.id === w)));
    expect(s.objects[w]!.loyalty).toBe(1);
  });
});

describe('lords, cost reduction and counted values', () => {
  const zombie = (name: string, extra: Partial<CardDef> = {}): CardDef => ({
    ...creature(name, 2, 2, { cost: { generic: 0, B: 1 } }), typeLine: 'Creature — Zombie', ...extra,
  });

  it('a type lord pumps only matching creatures and keeps working after others die', () => {
    const s = blankGame();
    const lord = give(s, 0, zombie('Lord', { anthem: { power: 1, toughness: 1, other: true, filter: { subtype: 'Zombie' }, keywords: ['menace'] } }), 'battlefield');
    const z = give(s, 0, zombie('Z'), 'battlefield');
    const bear = give(s, 0, { ...creature('Bear', 2, 2), typeLine: 'Creature — Bear' }, 'battlefield');
    act(s, { type: 'PassMain' }); // runs settle
    const after = act(s, { type: 'PassMain' });
    expect(statsOf(after, z)).toEqual([3, 3]);
    expect(statsOf(after, lord)).toEqual([2, 2]);
    expect(statsOf(after, bear)).toEqual([2, 2]);
    expect(hasKeyword(after.objects[z]!, 'menace')).toBe(true);
  });

  it('cost reducers and affinity lower generic cost', () => {
    const s = blankGame();
    give(s, 0, { ...creature('Smith', 1, 1), reduce: { filter: { subtype: 'Dragon' }, n: 2 } }, 'battlefield');
    const dragon = give(s, 0, { ...creature('Drake', 4, 4, { cost: { generic: 4, R: 1 } }), typeLine: 'Creature — Dragon' });
    giveLands(s, 0, ['R', 'R', 'R']);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === dragon)).toBe(true);

    const s2 = blankGame();
    const rock = (n: string): CardDef => ({ id: n, name: n, type: 'artifact', cost: { generic: 0 }, power: 0, toughness: 0, typeLine: 'Artifact' });
    give(s2, 0, rock('A'), 'battlefield');
    give(s2, 0, rock('B'), 'battlefield');
    const aff = give(s2, 0, { ...spell('Thoughtcast', 'sorcery', { generic: 4, U: 1 }, { effects: [{ k: 'draw', n: 2 }] }), selfReduce: { count: { of: 'permanents', filter: { artifact: true } }, per: 1 } });
    giveLands(s2, 0, ['U', 'U', 'U']);
    expect(legalActions(s2).some((a) => a.type === 'Cast' && a.id === aff)).toBe(true);
  });

  it('a counted amount scales a sweeper and a drain', () => {
    let s = blankGame();
    give(s, 1, creature('A', 2, 2), 'battlefield');
    give(s, 2, creature('B', 3, 3), 'battlefield');
    const mine = give(s, 0, creature('Mine', 1, 1), 'battlefield');
    const chain = give(s, 0, spell('Chain', 'sorcery', { generic: 0, R: 1 }, { effects: [{ k: 'sweep', n: 0, xFrom: { of: 'permanents', filter: { type: 'creature' }, scope: 'all' } }] }));
    giveLands(s, 0, ['R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === chain)));
    // 3 creatures on the battlefield -> 3 damage to each: all of them die except the 3/3? 3 damage kills a 3/3 too.
    expect(s.objects[mine]!.damage).toBe(0);
    expect(s.players[0]!.graveyard).toContain(mine);
  });
});

describe('triggers with filters, cast triggers, monarch, investigate', () => {
  it('cast triggers respect the type filter', () => {
    let s = blankGame();
    give(s, 0, { ...creature('Reader', 1, 1), triggers: [{ on: 'cast', filter: { type: 'creature' }, effects: [{ k: 'draw', n: 1 }] }] }, 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2, { cost: { generic: 0, G: 1 } }));
    const bolt = give(s, 0, spell('Bolt', 'instant', { generic: 0, G: 1 }, { target: 'player', effects: [{ k: 'lose', n: 1, who: 'target' }] }));
    giveLands(s, 0, ['G', 'G']);
    const before = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === bolt)));
    expect(s.players[0]!.hand.length).toBe(before - 1);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === bear)));
    expect(s.players[0]!.hand.length).toBe(before - 1); // cast bear (-1), drew one (+1)
  });

  it('the monarch draws at end step and loses the crown to combat damage', () => {
    let s = blankGame();
    const crown = give(s, 0, spell('Crown', 'sorcery', { generic: 0, W: 1 }, { effects: [{ k: 'monarch' }] }));
    giveLands(s, 0, ['W']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === crown)));
    expect(s.players[0]!.monarch).toBe(true);
    const handBefore = s.players[0]!.hand.length;
    const runner = give(s, 1, creature('Runner', 2, 2), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' }); // to combat; P0 has no attackers
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' }); // end turn: the monarch draws
    expect(s.stack.map((i) => i.sourceName)).toEqual(['The monarch']);
    s = resolveAll(s);
    expect(s.players[0]!.hand.length).toBe(handBefore + 1);
    // P1 attacks P0 and steals the crown.
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: runner, target: 0 });
    s = act(s, { type: 'DoneAttacking' });
    s = resolveAll(act(s, { type: 'DoneBlocking' }));
    expect(s.players[1]!.monarch).toBe(true);
    expect(s.players[0]!.monarch).toBe(false);
  });

  it('investigate makes a Clue that draws when sacrificed', () => {
    let s = blankGame();
    const spellId = give(s, 0, spell('Look', 'sorcery', { generic: 0, U: 1 }, { effects: [{ k: 'investigate', n: 1 }] }));
    giveLands(s, 0, ['U', 'U', 'U']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === spellId)));
    const clue = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Clue')!;
    const before = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === clue)));
    expect(s.players[0]!.hand.length).toBe(before + 1);
  });

  it('destroys artifacts and respects can\'t be countered', () => {
    let s = blankGame();
    const rock: CardDef = { id: 'Rock', name: 'Rock', type: 'artifact', cost: { generic: 0 }, power: 0, toughness: 0, typeLine: 'Artifact' };
    const target = give(s, 1, rock, 'battlefield');
    const smash = give(s, 0, spell('Smash', 'instant', { generic: 0, R: 1 }, { target: 'artifact', effects: [{ k: 'destroy' }] }));
    giveLands(s, 0, ['R']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === smash && a.target?.t === 'object' && a.target.id === target)));
    expect(s.players[1]!.graveyard).toContain(target);

    let t = blankGame();
    const big = give(t, 0, { ...creature('Tyrant', 7, 7, { cost: { generic: 0, G: 1 } }), uncounterable: true });
    const negate = give(t, 1, spell('Cancel', 'instant', { generic: 0, U: 1 }, { target: 'spell', effects: [{ k: 'counter' }] }));
    giveLands(t, 0, ['G']);
    giveLands(t, 1, ['U']);
    t = act(t, find(t, (a) => a.type === 'Cast' && a.id === big));
    t = act(t, { type: 'PassPriority' });
    t = act(t, find(t, (a) => a.type === 'Cast' && a.id === negate));
    t = resolveAll(t);
    expect(t.players[0]!.battlefield).toContain(big);
  });
});

describe('vehicles, living weapon, bite, mass pump, extra costs', () => {
  const ship: CardDef = { ...creature('Ship', 4, 4, { cost: { generic: 2 } }), typeLine: 'Artifact — Vehicle', vehicle: true, activated: [{ tap: false, crew: 2, effects: [{ k: 'crew' }] }] };

  it('a vehicle is only a creature while crewed, tapping the crew', () => {
    let s = blankGame();
    const v = give(s, 0, ship, 'battlefield', { ready: true });
    const crew = give(s, 0, creature('Pilot', 2, 2), 'battlefield', { ready: true });
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === v)).toBe(true);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === v)));
    expect(s.objects[crew]!.tapped).toBe(true);
    expect(s.objects[v]!.crewed).toBe(true);
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === v)).toBe(true);
    // At end of turn it stops being a creature again.
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    expect(s.objects[v]!.crewed).toBe(false);
  });

  it('cannot crew without enough power', () => {
    const s = blankGame();
    const v = give(s, 0, ship, 'battlefield', { ready: true });
    give(s, 0, creature('Tiny', 1, 1), 'battlefield', { ready: true });
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.id === v)).toBe(false);
  });

  it('living weapon makes a Germ and attaches', () => {
    let s = blankGame();
    const blade: CardDef = {
      id: 'Blade', name: 'Blade', type: 'artifact', cost: { generic: 1 }, power: 0, toughness: 0, typeLine: 'Artifact — Equipment',
      grants: { power: 1, toughness: 1 },
      triggers: [{ on: 'etb', effects: [{ k: 'livingWeapon' }] }],
    };
    const b = give(s, 0, blade);
    giveLands(s, 0, ['G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === b)));
    const germ = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Phyrexian Germ')!;
    expect(s.objects[b]!.attachedTo).toBe(germ);
    expect(statsOf(s, germ)).toEqual([1, 1]);
  });

  it('bite uses the strongest creature; mass pump and extra discard work', () => {
    let s = blankGame();
    const big = give(s, 0, creature('Big', 5, 5), 'battlefield', { ready: true });
    const target = give(s, 1, creature('Foe', 3, 5), 'battlefield');
    const bite = give(s, 0, spell('Bite', 'instant', { generic: 0, G: 1 }, { target: 'opponentCreature', effects: [{ k: 'bite' }] }));
    giveLands(s, 0, ['G', 'G']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === bite)));
    expect(s.players[1]!.graveyard).toContain(target);
    expect(s.objects[big]!.damage).toBe(0); // one-sided

    const rally = give(s, 0, spell('Rally', 'instant', { generic: 0, G: 1 }, { effects: [{ k: 'pumpAll', power: 2, toughness: 2, keywords: ['trample'] }] }));
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === rally)));
    expect(statsOf(s, big)).toEqual([7, 7]);
    expect(hasKeyword(s.objects[big]!, 'trample')).toBe(true);

    const t = blankGame();
    const loot: CardDef = { ...spell('Loot', 'instant', { generic: 0, U: 1 }, { effects: [{ k: 'draw', n: 2 }] }), extraDiscard: 1 };
    const l = give(t, 0, loot);
    give(t, 0, creature('Spare', 1, 1));
    giveLands(t, 0, ['U']);
    const hand = t.players[0]!.hand.length;
    const after = resolveAll(act(t, find(t, (a) => a.type === 'Cast' && a.id === l)));
    // -1 cast, -1 discarded, +2 drawn
    expect(after.players[0]!.hand.length).toBe(hand - 2 + 2);
    expect(after.players[0]!.graveyard.length).toBe(2);
  });
});
