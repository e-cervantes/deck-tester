import { describe, expect, it } from 'vitest';
import { compileCard } from '../../src/data/compile';
import { creatureStats, enumTargets, legalActions, type Action, type CardDef, type Effect } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const angel = (name = 'Angel', p = 2, t = 2, extra: Partial<CardDef> = {}): CardDef =>
  creature(name, p, t, { typeLine: 'Creature — Angel', colors: ['W'], ...extra });
const artifact = (name: string, mv = 1): CardDef => ({ id: name, name, type: 'artifact', cost: { generic: mv }, power: 0, toughness: 0 });
const enchant = (name: string, mv = 1): CardDef => ({ id: name, name, type: 'enchantment', cost: { generic: mv }, power: 0, toughness: 0 });
const stats = (s: ReturnType<typeof blankGame>, id: number) => creatureStats(s, s.objects[id]!);
const names = (s: ReturnType<typeof blankGame>, seat: number) => s.players[seat]!.battlefield.map((id) => s.objects[id]!.def.name);
const gain = (n: number): CardDef => spell('Heal', 'instant', { generic: 0, W: 1 }, { effects: [{ k: 'gain', n }] });
const kill = (): CardDef => spell('Kill', 'instant', { generic: 0, B: 1 }, { target: 'permanent', effects: [{ k: 'destroy' }] });
const token = (n: number, name: string): Effect => ({ k: 'token', n, power: 1, toughness: 1, name, colors: ['W'] });
const target = (id: number) => ({ t: 'object' as const, id });

/** End the active player's turn (no attacks) and settle the next player's upkeep triggers. */
function endTurn(s: ReturnType<typeof blankGame>) {
  s = act(s, { type: 'PassMain' });
  s = act(s, { type: 'DoneAttacking' });
  s = act(s, { type: 'PassMain' });
  return resolveAll(s);
}

describe('life gain', () => {
  it('"whenever you gain life" triggers, and counters drawing triggers once each turn', () => {
    let s = blankGame();
    const ex = give(s, 0, creature('Exemplar', 1, 1, { triggers: [
      { on: 'youGainLife', effects: [{ k: 'counters', n: 1 }] },
      { on: 'countersAdded', oncePerTurn: true, effects: [{ k: 'draw', n: 1 }] },
    ] }), 'battlefield');
    const h1 = give(s, 0, gain(2));
    const h2 = give(s, 0, gain(2));
    giveLands(s, 0, ['W', 'W']);
    s = cast(s, h1);
    expect(s.objects[ex]!.counters).toBe(1);
    expect(s.players[0]!.hand).toHaveLength(2); // one Heal left plus a drawn card
    s = cast(s, h2);
    expect(s.objects[ex]!.counters).toBe(2);
    expect(s.players[0]!.hand).toHaveLength(1); // no second draw this turn
  });
  it('a lifegain replacement adds its bonus', () => {
    let s = blankGame();
    give(s, 0, creature('Vitality', 2, 2, { lifeBonus: 1 }), 'battlefield');
    const h = give(s, 0, gain(3));
    giveLands(s, 0, ['W']);
    s = cast(s, h);
    expect(s.players[0]!.life).toBe(44);
  });
  it('"first time each turn" fires once', () => {
    let s = blankGame();
    give(s, 0, creature('Seraph', 2, 2, { triggers: [{ on: 'youGainLife', cond: { firstGain: true }, effects: [{ k: 'draw', n: 1 }] }] }), 'battlefield');
    const h1 = give(s, 0, gain(1));
    const h2 = give(s, 0, gain(1));
    giveLands(s, 0, ['W', 'W']);
    s = cast(cast(s, h1), h2);
    expect(s.players[0]!.hand).toHaveLength(1);
  });
  it('lifelink damage counts as gaining life', () => {
    let s = blankGame();
    give(s, 0, creature('Exemplar', 1, 1, { triggers: [{ on: 'youGainLife', effects: [{ k: 'counters', n: 1 }] }] }), 'battlefield');
    const link = give(s, 0, creature('Linker', 2, 2, { keywords: ['lifelink'] }), 'battlefield');
    s = attack(s, [link], 1);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(42);
    expect(s.objects[s.players[0]!.battlefield[0]!]!.counters).toBe(1);
  });
  it('Righteous Valkyrie style: gain life equal to the toughness of the entering Angel', () => {
    let s = blankGame();
    give(s, 0, creature('Valkyrie', 2, 4, { triggers: [{ on: 'creatureEtb', filter: { subtypeAny: ['Angel', 'Cleric'] }, effects: [{ k: 'gainToughness' }] }] }), 'battlefield');
    const a = give(s, 0, angel('Bright', 2, 3));
    const bear = give(s, 0, creature('Bear', 2, 2));
    giveLands(s, 0, ['W', 'W']);
    s = cast(s, a);
    expect(s.players[0]!.life).toBe(43);
    s = cast(s, bear);
    expect(s.players[0]!.life).toBe(43);
  });
  it('life-total anthems switch on at the threshold', () => {
    let s = blankGame();
    const lord = give(s, 0, creature('Lord', 2, 2, { anthem: { power: 2, toughness: 2, cond: { lifeOver: 7 } } }), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s.players[0]!.life = 46;
    let t = act(s, { type: 'PassMain' });
    expect(stats(t, bear)).toEqual([2, 2]);
    s.players[0]!.life = 47;
    t = act(s, { type: 'PassMain' });
    expect(stats(t, bear)).toEqual([4, 4]);
    expect(stats(t, lord)).toEqual([4, 4]);
    const vit = give(s, 0, creature('Vit', 2, 2, { anthem: { power: 2, toughness: 2, self: true, cond: { life: 25 } } }), 'battlefield');
    expect(stats(act(s, { type: 'PassMain' }), vit)).toEqual([6, 6]);
  });
});

describe('enters with counters', () => {
  it('Giada: one counter for each Angel already controlled', () => {
    let s = blankGame();
    give(s, 0, angel('Giada', 2, 2, { enterBonus: { filter: { subtype: 'Angel' }, n: 1, perMatching: true } }), 'battlefield');
    give(s, 0, angel('Friend'), 'battlefield');
    const a = give(s, 0, angel('Newcomer'));
    const bear = give(s, 0, creature('Bear', 2, 2));
    giveLands(s, 0, ['W', 'W']);
    s = cast(s, a);
    expect(s.objects[a]!.counters).toBe(2);
    s = cast(s, bear);
    expect(s.objects[bear]!.counters).toBe(0);
  });
  it('Metallic Mimic: creatures of the chosen type get one counter', () => {
    let s = blankGame();
    const m = give(s, 0, creature('Mimic', 2, 2, { enterBonus: { filter: { type: 'creature', chosen: 'type' }, n: 1 } }), 'battlefield');
    s.objects[m]!.chosen = 'Elf';
    const elf = give(s, 0, creature('Elf', 1, 1, { typeLine: 'Creature — Elf' }));
    const bear = give(s, 0, creature('Bear', 2, 2, { typeLine: 'Creature — Bear' }));
    giveLands(s, 0, ['G', 'G']);
    s = cast(cast(s, elf), bear);
    expect(s.objects[elf]!.counters).toBe(1);
    expect(s.objects[bear]!.counters).toBe(0);
  });
  it('a permanent can enter with its own counters', () => {
    let s = blankGame();
    const tome = give(s, 0, { ...artifact('Tome'), entersWith: 1 });
    giveLands(s, 0, ['G']);
    s = cast(s, tome);
    expect(s.objects[tome]!.counters).toBe(1);
  });
});

describe('special mana', () => {
  it('Giada: white mana only for Angel spells', () => {
    const mk = (spellDef: CardDef) => {
      const s = blankGame();
      give(s, 0, angel('Giada', 2, 2, { mana: { colors: ['W'], amount: 1, only: { subtype: 'Angel' } } }), 'battlefield');
      give(s, 0, spellDef);
      return legalActions(s).some((a) => a.type === 'Cast');
    };
    expect(mk(angel('Cherub'))).toBe(true);
    expect(mk(creature('Bear', 2, 2))).toBe(false);
  });
  it('Heraldic Banner: taps for the chosen colour and pumps that colour', () => {
    let s = blankGame();
    const b = give(s, 0, { ...artifact('Banner'), mana: { colors: [], amount: 1, chosen: true }, anthem: { power: 1, toughness: 0, filter: { chosen: 'color' } } }, 'battlefield');
    s.objects[b]!.chosen = 'R';
    const red = give(s, 0, creature('Red', 2, 2, { colors: ['R'] }), 'battlefield');
    const green = give(s, 0, creature('Green', 2, 2, { colors: ['G'] }), 'battlefield');
    const spellRed = give(s, 0, creature('Needs Red', 1, 1, { cost: { generic: 0, R: 1 }, colors: ['R'] }));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === spellRed)).toBe(true);
    const t = act(s, { type: 'PassMain' });
    expect(stats(t, red)).toEqual([3, 2]);
    expect(stats(t, green)).toEqual([2, 2]);
  });
  it('Temple of the False God: two colourless mana with five lands', () => {
    const mk = (extra: number) => {
      const s = blankGame();
      give(s, 0, { id: 'Temple', name: 'Temple', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: [], amount: 2, minLands: 5 } }, 'battlefield');
      giveLands(s, 0, Array(extra).fill('G'));
      give(s, 0, creature('Fatty', 5, 5, { cost: { generic: 5 } }));
      return legalActions(s).some((a) => a.type === 'Cast');
    };
    expect(mk(3)).toBe(false);
    expect(mk(4)).toBe(true);
  });
});

describe('players', () => {
  it("Herald of Eternal Dawn: a player at 0 life does not lose until it leaves", () => {
    let s = blankGame();
    const h = give(s, 1, angel('Herald', 2, 2, { cantLose: true }), 'battlefield');
    s.players[1]!.life = -3;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    expect(s.players[1]!.eliminated).toBe(false);
    const k = give(s, 0, kill());
    giveLands(s, 0, ['B']);
    s = cast(s, k, target(h));
    expect(s.players[1]!.eliminated).toBe(true);
  });
  it('a player with hexproof cannot be targeted by opponents', () => {
    const s = blankGame();
    give(s, 0, creature('Reformer', 2, 2, { playerHexproof: true }), 'battlefield');
    expect(enumTargets(s, 'player', 1).some((t) => t.t === 'player' && t.id === 0)).toBe(false);
    expect(enumTargets(s, 'any', 1).some((t) => t.t === 'player' && t.id === 0)).toBe(false);
    expect(enumTargets(s, 'player', 0).some((t) => t.t === 'player' && t.id === 0)).toBe(true);
  });
  it('"is dealt damage" triggers once with the amount', () => {
    let s = blankGame();
    give(s, 0, creature('Reformer', 2, 6, { triggers: [{ on: 'dealtDamage', effects: [{ k: 'gainDamage' }] }] }), 'battlefield');
    const boom = give(s, 1, spell('Boom', 'instant', { generic: 0, R: 1 }, { effects: [{ k: 'sweep', n: 3 }] }));
    s.decider = 1;
    giveLands(s, 1, ['R']);
    s.active = 1;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === boom)));
    expect(s.players[0]!.life).toBe(43);
  });
  it("Cut a Deal: each opponent draws, then you draw for each who did", () => {
    let s = blankGame();
    const c = give(s, 0, spell('Cut', 'sorcery', { generic: 1 }, { effects: [{ k: 'oppDraw', n: 1 }, { k: 'draw', n: 0, xFrom: { of: 'opponents' } }] }));
    giveLands(s, 0, ['W']);
    s = cast(s, c);
    expect(s.players[0]!.hand).toHaveLength(3);
    expect(s.players[1]!.hand).toHaveLength(1);
  });
});

describe('combat rules', () => {
  it('Seraph of the Sword takes no combat damage', () => {
    let s = blankGame();
    const big = give(s, 0, creature('Big', 5, 5), 'battlefield');
    const sw = give(s, 1, angel('Seraph', 2, 2, { preventCombat: true }), 'battlefield');
    s = attack(s, [big], 1, [[sw, big]]);
    expect(s.players[1]!.battlefield).toContain(sw);
    expect(s.objects[sw]!.damage).toBe(0);
    expect(s.objects[big]!.damage).toBe(2);
  });
  it('Archangel of Tithes: attacking costs {1} while it is untapped, blocking costs {1} while it attacks', () => {
    const mk = (lands: number, tapped = false) => {
      const s = blankGame();
      give(s, 0, creature('Raider', 2, 2), 'battlefield');
      const a = give(s, 1, angel('Archangel', 3, 5, { attackTax: 1, taxUntapped: true }), 'battlefield');
      s.objects[a]!.tapped = tapped;
      giveLands(s, 0, Array(lands).fill('G'));
      const t = act(s, { type: 'PassMain' });
      return legalActions(t).some((x) => x.type === 'Attack' && x.target === 1);
    };
    expect(mk(0)).toBe(false);
    expect(mk(1)).toBe(true);
    expect(mk(0, true)).toBe(true);

    const blk = (lands: number) => {
      let s = blankGame();
      const arch = give(s, 0, angel('Archangel', 3, 5, { blockTax: 1 }), 'battlefield');
      const guard = give(s, 1, creature('Guard', 2, 2), 'battlefield');
      giveLands(s, 1, Array(lands).fill('G'));
      s = act(s, { type: 'PassMain' });
      s = act(s, { type: 'Attack', id: arch, target: 1 });
      s = act(s, { type: 'DoneAttacking' });
      return legalActions(s).some((x) => x.type === 'Block' && x.blocker === guard);
    };
    expect(blk(0)).toBe(false);
    expect(blk(1)).toBe(true);
  });
  it('Merchant of Truth: each Clue gives a lone attacker +1/+1', () => {
    let s = blankGame();
    give(s, 0, angel('Merchant', 2, 2, { cluesExalted: true }), 'battlefield');
    for (let i = 0; i < 2; i++) give(s, 0, { id: 'Clue', name: 'Clue', type: 'artifact', typeLine: 'Token Artifact — Clue', cost: { generic: 0 }, power: 0, toughness: 0 }, 'battlefield', { token: true });
    const lone = give(s, 0, creature('Lone', 2, 2), 'battlefield');
    s = attack(s, [lone], 1);
    expect(s.players[1]!.life).toBe(36);
  });
  it('Firemane Commando: draws when you attack with two, and for another player who attacks with two elsewhere', () => {
    const run = (commandoSeat: number) => {
      let s = blankGame();
      give(s, commandoSeat, angel('Commando', 2, 2, { triggers: [
        { on: 'youAttack2', effects: [{ k: 'draw', n: 1 }] },
        { on: 'otherAttack2', effects: [{ k: 'draw', n: 1, who: 'target' }] },
      ] }), 'battlefield', { ready: false });
      const a = give(s, 0, creature('A', 2, 2), 'battlefield');
      const b = give(s, 0, creature('B', 2, 2), 'battlefield');
      s = attack(s, [a, b], 1);
      return s.players[0]!.hand.length;
    };
    expect(run(0)).toBe(1); // your own attack
    expect(run(2)).toBe(1); // seat 2 was not attacked
    expect(run(1)).toBe(0); // seat 1 was attacked
  });
});

describe('removal and sweepers', () => {
  it('Austere Command: choose two offers every pair and runs both', () => {
    const austere = (): CardDef => spell('Austere', 'sorcery', { generic: 6 }, {
      effects: [],
      pick: 2,
      modes: [
        { effects: [{ k: 'destroyAllTypes', types: ['artifact'] }] },
        { effects: [{ k: 'destroyAllTypes', types: ['enchantment'] }] },
        { effects: [{ k: 'destroyAll', filter: { type: 'creature', maxMv: 3 } }] },
        { effects: [{ k: 'destroyAll', filter: { type: 'creature', minMv: 4 } }] },
      ],
    });
    const setup = () => {
      const s = blankGame();
      const a = give(s, 1, artifact('Rock'), 'battlefield');
      const e = give(s, 1, enchant('Wall'), 'battlefield');
      const small = give(s, 1, creature('Small', 1, 1, { cost: { generic: 2 } }), 'battlefield');
      const big = give(s, 1, creature('Big', 5, 5, { cost: { generic: 5 } }), 'battlefield');
      const c = give(s, 0, austere());
      giveLands(s, 0, Array(6).fill('W'));
      return { s, a, e, small, big, c };
    };
    const { s, a, e, small, big, c } = setup();
    const casts = legalActions(s).filter((x): x is Extract<Action, { type: 'Cast' }> => x.type === 'Cast' && x.id === c);
    expect(casts.map((x) => x.mode)).toEqual([0, 1, 2, 3, 4, 5]);
    const r1 = resolveAll(act(s, casts[0]!)); // artifacts + enchantments
    expect(r1.players[1]!.battlefield).not.toContain(a);
    expect(r1.players[1]!.battlefield).not.toContain(e);
    expect(r1.players[1]!.battlefield).toContain(small);
    const r2 = resolveAll(act(s, casts[3]!)); // enchantments + small creatures: indexes (1,2)
    expect(r2.players[1]!.battlefield).toContain(a);
    expect(r2.players[1]!.battlefield).not.toContain(e);
    expect(r2.players[1]!.battlefield).not.toContain(small);
    expect(r2.players[1]!.battlefield).toContain(big);
    const r3 = resolveAll(act(s, casts[5]!)); // both creature modes
    expect(r3.players[1]!.battlefield).toContain(a);
    expect(r3.players[1]!.battlefield).not.toContain(small);
    expect(r3.players[1]!.battlefield).not.toContain(big);
  });
  it('Fateful Absence: the controller investigates', () => {
    let s = blankGame();
    const v = give(s, 1, creature('Victim', 2, 2), 'battlefield');
    const f = give(s, 0, spell('Absence', 'instant', { generic: 0, W: 1 }, { target: 'creature', effects: [{ k: 'destroy' }, { k: 'investigate', n: 1, who: 'targetOwner' }] }));
    giveLands(s, 0, ['W']);
    s = cast(s, f, target(v));
    expect(names(s, 1)).toEqual(['Clue']);
    expect(names(s, 0)).not.toContain('Clue');
  });
  it('Exorcise: artifacts, enchantments and creatures with power 4 or more', () => {
    const s = blankGame();
    const big = give(s, 1, creature('Big', 4, 4), 'battlefield');
    const small = give(s, 1, creature('Small', 3, 3), 'battlefield');
    const rock = give(s, 1, artifact('Rock'), 'battlefield');
    const ids = enumTargets(s, 'artEnchBig', 0).map((t) => (t.t === 'object' ? t.id : -1));
    expect(ids).toContain(big);
    expect(ids).toContain(rock);
    expect(ids).not.toContain(small);
  });
  it('Angel of the Ruins: exiles up to two artifacts or enchantments, but never your own', () => {
    const ruins = (): CardDef => angel('Ruins', 3, 3, { triggers: [{ on: 'etb', target: 'artifactOrEnchantment', optional: true, effects: [{ k: 'exile' }, { k: 'exileExtra', n: 1 }] }] });
    let s = blankGame();
    const r = give(s, 0, ruins());
    giveLands(s, 0, ['W']);
    const a = give(s, 1, artifact('Big Rock', 4), 'battlefield');
    const b = give(s, 1, enchant('Aura Wall', 2), 'battlefield');
    const c = give(s, 1, artifact('Small Rock', 1), 'battlefield');
    s = cast(s, r);
    expect(s.players[1]!.exile.sort()).toEqual([a, b].sort());
    expect(s.players[1]!.battlefield).toContain(c);

    let t = blankGame();
    const r2 = give(t, 0, ruins());
    giveLands(t, 0, ['W']);
    const mine = give(t, 0, artifact('Mine'), 'battlefield');
    t = cast(t, r2);
    expect(t.players[0]!.battlefield).toContain(mine);
    expect(t.players[0]!.exile).toHaveLength(0);
  });
  it('Grasp of Fate: exiles each opponent\'s best permanent until it leaves', () => {
    let s = blankGame();
    const g = give(s, 0, { ...enchant('Grasp'), holdsExile: true, triggers: [{ on: 'etb', effects: [{ k: 'holdExile' }] }] });
    const big1 = give(s, 1, creature('Big1', 5, 5), 'battlefield');
    const big2 = give(s, 2, creature('Big2', 6, 6), 'battlefield');
    giveLands(s, 0, ['W', 'B']);
    s = cast(s, g);
    expect(s.players[1]!.exile).toContain(big1);
    expect(s.players[2]!.exile).toContain(big2);
    const k = give(s, 0, kill());
    s = cast(s, k, target(g));
    expect(s.players[1]!.battlefield).toContain(big1);
    expect(s.players[2]!.battlefield).toContain(big2);
  });
  it('Sleuth style: investigates when a permanent with counters leaves', () => {
    let s = blankGame();
    give(s, 0, angel('Sleuth', 1, 3, { triggers: [{ on: 'permLeaves', cond: { hadCounters: true }, effects: [{ k: 'investigate', n: 1 }] }] }), 'battlefield');
    const plain = give(s, 0, creature('Plain', 2, 2), 'battlefield');
    const grown = give(s, 0, creature('Grown', 2, 2), 'battlefield');
    s.objects[grown]!.counters = 1;
    const k1 = give(s, 0, kill());
    const k2 = give(s, 0, kill());
    giveLands(s, 0, ['B', 'B']);
    s = cast(s, k1, target(plain));
    expect(names(s, 0)).not.toContain('Clue');
    s = cast(s, k2, target(grown));
    expect(names(s, 0)).toContain('Clue');
  });
});

describe('recursion', () => {
  it('Defy Death: two counters on an Angel', () => {
    const run = (def: CardDef) => {
      let s = blankGame();
      const dead = give(s, 0, def, 'graveyard');
      const d = give(s, 0, spell('Defy', 'sorcery', { generic: 1 }, { target: 'graveyardCreature', effects: [{ k: 'reanimate', counterIf: { subtype: 'Angel', n: 2 } }] }));
      giveLands(s, 0, ['W']);
      s = cast(s, d, target(dead));
      return s.objects[dead]!.counters;
    };
    expect(run(angel('Dead Angel'))).toBe(2);
    expect(run(creature('Dead Bear', 2, 2))).toBe(0);
  });
  it('Emeria Shepherd: a Plains puts the card onto the battlefield, other lands return it to hand', () => {
    const run = (landType: string) => {
      let s = blankGame();
      give(s, 0, angel('Emeria', 3, 3, { triggers: [{ on: 'landfall', target: 'graveyardPermanent', effects: [{ k: 'regrowPerm', plainsToField: true }] }] }), 'battlefield');
      const dead = give(s, 0, creature('Dead', 2, 2), 'graveyard');
      const land = give(s, 0, { id: landType, name: landType, type: 'land', typeLine: `Basic Land — ${landType}`, cost: { generic: 0 }, power: 0, toughness: 0, basic: true, landTypes: [landType], mana: { colors: ['W'], amount: 1 } });
      s = resolveAll(act(s, { type: 'PlayLand', id: land }));
      return { field: s.players[0]!.battlefield.includes(dead), hand: s.players[0]!.hand.includes(dead) };
    };
    expect(run('Plains')).toEqual({ field: true, hand: false });
    expect(run('Forest')).toEqual({ field: false, hand: true });
  });
  it('Angelic Destiny: grants the Angel type and comes back to hand when the creature dies', () => {
    let s = blankGame();
    const host = give(s, 0, creature('Host', 2, 2), 'battlefield');
    const aura = give(s, 0, { ...enchant('Destiny'), attach: 'creature', returnOnDeath: true, grants: { power: 4, toughness: 4, keywords: ['flying', 'firstStrike'], addSubtype: 'Angel' } });
    const k = give(s, 0, kill());
    giveLands(s, 0, ['W', 'W', 'B']);
    s = cast(s, aura, target(host));
    expect(stats(s, host)).toEqual([6, 6]);
    expect(s.objects[host]!.grantTypes).toEqual(['Angel']);
    s = cast(s, k, target(host));
    expect(s.players[0]!.graveyard).toContain(host);
    expect(s.players[0]!.hand).toContain(aura);
    expect(s.players[0]!.graveyard).not.toContain(aura);
  });
  it('Court of Grace: a Spirit, or a 4/4 Angel for the monarch', () => {
    const run = (monarch: boolean) => {
      let s = blankGame();
      s.players[1]!.monarch = monarch;
      give(s, 1, enchant('Court'), 'battlefield');
      s.objects[s.players[1]!.battlefield[0]!]!.def = {
        ...enchant('Court'),
        triggers: [
          { on: 'upkeep', cond: { monarch: false }, effects: [{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Spirit', colors: ['W'], keywords: ['flying'] }] },
          { on: 'upkeep', cond: { monarch: true }, effects: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Angel', colors: ['W'], keywords: ['flying'] }] },
        ],
      };
      s = endTurn(s);
      return names(s, 1).filter((n) => n !== 'Court' && n !== 'Basic G');
    };
    expect(run(false)).toEqual(['Spirit']);
    expect(run(true)).toEqual(['Angel']);
  });
  it('Wojek Investigator: one Clue per opponent with more cards in hand', () => {
    let s = blankGame();
    give(s, 1, angel('Wojek', 1, 3, { triggers: [{ on: 'upkeep', effects: [{ k: 'investigate', n: 0, xFrom: { of: 'oppMoreCards' } }] }] }), 'battlefield');
    for (let i = 0; i < 3; i++) give(s, 0, { id: 'x', name: 'x', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0 });
    s = endTurn(s);
    expect(names(s, 1).filter((n) => n === 'Clue')).toHaveLength(1);
  });
  it('Linvala: gains life and makes an Angel only when an opponent is ahead', () => {
    const run = (oppLife: number, oppCreatures: number) => {
      let s = blankGame();
      const l = give(s, 0, angel('Linvala', 5, 5, { triggers: [
        { on: 'etb', cond: { oppMoreLife: true }, effects: [{ k: 'gain', n: 5 }] },
        { on: 'etb', cond: { oppMoreCreatures: true }, effects: [token(1, 'Angel')] },
      ] }));
      s.players[1]!.life = oppLife;
      for (let i = 0; i < oppCreatures; i++) give(s, 1, creature(`C${i}`, 1, 1), 'battlefield');
      giveLands(s, 0, ['W']);
      s = cast(s, l);
      return { life: s.players[0]!.life, angels: names(s, 0).filter((n) => n === 'Angel').length };
    };
    expect(run(41, 2)).toEqual({ life: 45, angels: 1 });
    expect(run(40, 1)).toEqual({ life: 40, angels: 0 });
  });
});

describe('casting restrictions', () => {
  it("Sephara: pay {W} and tap four untapped flyers instead of the mana cost", () => {
    const mk = (flyers: number) => {
      const s = blankGame();
      const sep = give(s, 0, angel('Sephara', 7, 7, { cost: { generic: 4, W: 3 }, altCost: { mana: { generic: 0, W: 1 }, tap: { n: 4, filter: { type: 'creature', keyword: 'flying' } } } }));
      for (let i = 0; i < flyers; i++) give(s, 0, creature(`Flyer${i}`, 1, 1, { keywords: ['flying'] }), 'battlefield');
      giveLands(s, 0, ['W']);
      return { s, sep };
    };
    const { s, sep } = mk(4);
    const alt = legalActions(s).find((a) => a.type === 'Cast' && a.id === sep && a.alt);
    expect(alt).toBeTruthy();
    const after = resolveAll(act(s, alt as Action));
    expect(after.players[0]!.battlefield).toContain(sep);
    expect(after.players[0]!.battlefield.filter((id) => after.objects[id]!.tapped && after.objects[id]!.def.name.startsWith('Flyer'))).toHaveLength(4);
    expect(legalActions(mk(3).s).some((a) => a.type === 'Cast')).toBe(false);
  });
  it("Serra Avenger can't be cast during your first three turns", () => {
    const mk = (turns: number) => {
      const s = blankGame();
      s.players[0]!.turns = turns;
      give(s, 0, angel('Avenger', 3, 3, { noCastBefore: 4 }));
      giveLands(s, 0, ['W']);
      return legalActions(s).some((a) => a.type === 'Cast');
    };
    expect(mk(3)).toBe(false);
    expect(mk(4)).toBe(true);
  });
});

describe('conditional abilities', () => {
  it('Speaker of the Heavens: needs 7 life more than the starting life, at sorcery speed', () => {
    const mk = (life: number) => {
      const s = blankGame();
      s.players[0]!.life = life;
      give(s, 0, creature('Speaker', 1, 1, { activated: [{ tap: true, sorcery: true, cond: { lifeOver: 7 }, effects: [{ k: 'token', n: 1, power: 4, toughness: 4, name: 'Angel', colors: ['W'], keywords: ['flying'] }] }] }), 'battlefield');
      return legalActions(s).some((a) => a.type === 'Activate');
    };
    expect(mk(46)).toBe(false);
    expect(mk(47)).toBe(true);
  });
  it('Endless Atlas: three lands with the same name; Bonders Enclave: a creature with power 4', () => {
    const atlas = (names: ('G' | 'W')[]) => {
      const s = blankGame();
      give(s, 0, { ...artifact('Atlas', 3), activated: [{ tap: true, mana: { generic: 2 }, cond: { sameNameLands: 3 }, effects: [{ k: 'draw', n: 1 }] }] }, 'battlefield');
      giveLands(s, 0, names);
      return legalActions(s).some((a) => a.type === 'Activate');
    };
    expect(atlas(['G', 'G', 'G', 'G'])).toBe(true);
    expect(atlas(['G', 'G', 'W', 'W'])).toBe(false);
    const enclave = (power: number) => {
      const s = blankGame();
      give(s, 0, { id: 'Enclave', name: 'Enclave', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, activated: [{ tap: true, mana: { generic: 0 }, cond: { creaturePower: 4 }, effects: [{ k: 'draw', n: 1 }] }] }, 'battlefield');
      give(s, 0, creature('Guy', power, power), 'battlefield');
      return legalActions(s).some((a) => a.type === 'Activate');
    };
    expect(enclave(3)).toBe(false);
    expect(enclave(4)).toBe(true);
  });
  it('Tome of Legends and Norn\'s Choirmaster: commanders entering and attacking', () => {
    let s = blankGame();
    const tome = give(s, 0, { ...artifact('Tome'), triggers: [
      { on: 'permanentEtb', filter: { commander: true }, effects: [{ k: 'counters', n: 1 }] },
      { on: 'creatureAttacks', filter: { commander: true }, effects: [{ k: 'counters', n: 1 }] },
    ], activated: [{ tap: true, mana: { generic: 0 }, removeCounter: true, effects: [{ k: 'draw', n: 1 }] }] }, 'battlefield');
    s.objects[tome]!.counters = 1;
    const choir = give(s, 0, creature('Choirmaster', 1, 1, { triggers: [{ on: 'permanentEtb', filter: { commander: true }, effects: [{ k: 'proliferate' }] }] }), 'battlefield');
    const cmd = give(s, 0, creature('Cmdr', 2, 2));
    s.objects[cmd]!.isCommander = true;
    giveLands(s, 0, ['G']);
    s = cast(s, cmd);
    expect(s.objects[tome]!.counters).toBe(3); // entered (+1) then proliferated (+1)
    expect(s.objects[choir]!.counters).toBe(0); // proliferate only grows what already has counters
    s.objects[cmd]!.summoningSick = false;
    s = attack(s, [cmd], 1);
    expect(s.objects[tome]!.counters).toBe(4);
    const before = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === tome)));
    expect(s.objects[tome]!.counters).toBe(3);
    expect(s.players[0]!.hand).toHaveLength(before + 1);
  });
});

describe('compiled Calling All Angels cards', () => {
  const raw = (name: string, text: string, extra: Record<string, unknown> = {}) => ({ name, type: 'Creature — Angel', types: ['Creature'], subtypes: ['Angel'], text, power: '2', toughness: '2', manaCost: '{2}{W}', ...extra });
  it('compiles the static and trigger lines', () => {
    const seraph = compileCard(raw('Seraph of the Sword', 'Flying\nPrevent all combat damage that would be dealt to Seraph of the Sword.'));
    expect(seraph.issues).toEqual([]);
    expect(seraph.def.preventCombat).toBe(true);
    const exemplar = compileCard(raw('Exemplar of Light', 'Flying\nWhenever you gain life, put a +1/+1 counter on Exemplar of Light.\nWhenever you put one or more +1/+1 counters on Exemplar of Light, draw a card. This ability triggers only once each turn.'));
    expect(exemplar.issues).toEqual([]);
    expect(exemplar.def.triggers?.map((t) => [t.on, !!t.oncePerTurn])).toEqual([['youGainLife', false], ['countersAdded', true]]);
    const austere = compileCard({ name: 'Austere Command', type: 'Sorcery', types: ['Sorcery'], manaCost: '{4}{W}{W}', text: 'Choose two —\n• Destroy all artifacts.\n• Destroy all enchantments.\n• Destroy all creatures with mana value 3 or less.\n• Destroy all creatures with mana value 4 or greater.' });
    expect(austere.issues).toEqual([]);
    expect(austere.def.spell?.pick).toBe(2);
    expect(austere.def.spell?.modes).toHaveLength(4);
    const temple = compileCard({ name: 'Temple of the False God', type: 'Land', types: ['Land'], text: '{T}: Add {C}{C}. Activate only if you control five or more lands.' });
    expect(temple.issues).toEqual([]);
    expect(temple.def.mana).toMatchObject({ amount: 2, minLands: 5 });
    const speaker = compileCard(raw('Speaker of the Heavens', '{T}: Create a 4/4 white Angel creature token with flying. Activate only if you have at least 7 life more than your starting life total and only as a sorcery.'));
    expect(speaker.issues).toEqual([]);
    expect(speaker.def.activated?.[0]).toMatchObject({ sorcery: true, tap: true, cond: { lifeOver: 7 } });
  });
});
