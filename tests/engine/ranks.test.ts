import { describe, expect, it } from 'vitest';
import { creatureStats, legalActions, type Action, type CardDef, type Effect } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const zombie = (name = 'Zombie', p = 2, t = 2, extra: Partial<CardDef> = {}): CardDef =>
  creature(name, p, t, { typeLine: 'Creature — Zombie', colors: ['B'], ...extra });
const stats = (s: ReturnType<typeof blankGame>, id: number) => creatureStats(s, s.objects[id]!);
const zombieTokenSpec: Extract<Effect, { k: 'token' }> = { k: 'token', n: 1, power: 2, toughness: 2, name: 'Zombie', colors: ['B'] };
const names = (s: ReturnType<typeof blankGame>, seat: number) => s.players[seat]!.battlefield.map((id) => s.objects[id]!.def.name);

describe('flashback and kicker', () => {
  it('flashback casts from the graveyard once, then exiles', () => {
    let s = blankGame();
    const army = give(s, 0, { ...spell('Army', 'sorcery', { generic: 5 }, { effects: [{ ...zombieTokenSpec, n: 2 }] }), flashback: { generic: 1 } }, 'graveyard');
    giveLands(s, 0, ['B']);
    const a = find(s, (x) => x.type === 'Cast' && x.id === army);
    expect(a).toMatchObject({ gy: 'flashback' });
    s = resolveAll(act(s, a));
    expect(names(s, 0).filter((n) => n === 'Zombie')).toHaveLength(2);
    expect(s.players[0]!.exile).toContain(army);
    expect(s.players[0]!.graveyard).not.toContain(army);
  });
  it('kicker is an optional extra cost that enables the enters trigger', () => {
    let s = blankGame();
    const josu: CardDef = {
      ...creature('Josu', 5, 5, { cost: { generic: 0, B: 1 } }), kicker: { generic: 2 },
      triggers: [{ on: 'etb', cond: { kicked: true }, effects: [{ ...zombieTokenSpec, n: 3 }] }],
    };
    const j = give(s, 0, josu);
    giveLands(s, 0, ['B', 'B', 'B']);
    const casts = legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === j);
    expect(casts.map((c) => !!c.kicked).sort()).toEqual([false, true]);
    const plain = resolveAll(act(s, casts.find((c) => !c.kicked)!));
    expect(names(plain, 0).filter((n) => n === 'Zombie')).toHaveLength(0);
    s = resolveAll(act(s, casts.find((c) => c.kicked)!));
    expect(names(s, 0).filter((n) => n === 'Zombie')).toHaveLength(3);
  });
  it('Gravecrawler style: castable from the graveyard only while you control a Zombie', () => {
    const mk = (withZombie: boolean) => {
      const s = blankGame();
      give(s, 0, zombie('Crawler', 2, 1, { castFromGy: { controls: { subtype: 'Zombie' } } }), 'graveyard');
      if (withZombie) give(s, 0, zombie('Friend'), 'battlefield');
      giveLands(s, 0, ['B']);
      return legalActions(s).some((a) => a.type === 'Cast');
    };
    expect(mk(false)).toBe(false);
    expect(mk(true)).toBe(true);
  });
});

describe('Kalitas', () => {
  it('exiles dying opposing nontoken creatures and gives you a Zombie', () => {
    let s = blankGame();
    give(s, 0, creature('Kalitas', 3, 4, { exileOppDying: true }), 'battlefield');
    const victim = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    const kill = give(s, 0, spell('Kill', 'instant', { generic: 0, B: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    giveLands(s, 0, ['B']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && a.target?.t === 'object' && a.target.id === victim)));
    expect(s.players[1]!.exile).toContain(victim);
    expect(s.players[1]!.graveyard).not.toContain(victim);
    expect(names(s, 0)).toContain('Zombie');
  });
});

describe('sacrifice costs', () => {
  it('Ghoulcaller Gisa makes X Zombies, X being the sacrificed power', () => {
    let s = blankGame();
    const gisa = give(s, 0, creature('Gisa', 2, 2, { activated: [{ tap: true, mana: { generic: 0, B: 1 }, sacCreature: { other: true }, effects: [{ ...zombieTokenSpec, n: 0, byX: 1 }] }] }), 'battlefield');
    give(s, 0, creature('Ogre', 4, 4), 'battlefield');
    giveLands(s, 0, ['B']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === gisa)));
    expect(names(s, 0).filter((n) => n === 'Zombie')).toHaveLength(4);
    expect(names(s, 0)).not.toContain('Ogre');
  });
  it("Cryptbreaker discards a card, and taps three Zombies for a card", () => {
    let s = blankGame();
    const cb = give(s, 0, zombie('Cryptbreaker', 1, 1, {
      activated: [
        { tap: true, mana: { generic: 1, B: 1 }, discard: 1, effects: [zombieTokenSpec] },
        { tap: false, tapFilter: { n: 3, filter: { type: 'creature', subtype: 'Zombie' } }, effects: [{ k: 'draw', n: 1 }, { k: 'lose', n: 1, who: 'you' }] },
      ],
    }), 'battlefield');
    give(s, 0, zombie('Z2'), 'battlefield');
    give(s, 0, zombie('Z3'), 'battlefield');
    const before = s.players[0]!.hand.length;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === cb && a.ability === 1)));
    expect(s.players[0]!.hand.length).toBe(before + 1);
    expect(s.players[0]!.life).toBe(39);
    expect(legalActions(s).some((a) => a.type === 'Activate' && a.ability === 1)).toBe(false);
  });
});

describe('triggers', () => {
  it('Noxious Ghoul shrinks non-Zombies when a Zombie enters, whoever controls it', () => {
    let s = blankGame();
    give(s, 0, zombie('Ghoul', 3, 3, { triggers: [{ on: 'anyEtb', filter: { subtype: 'Zombie' }, includeSelf: true, effects: [{ k: 'pumpAll', all: true, power: -1, toughness: -1, filter: { notSubtype: 'Zombie' } }] }] }), 'battlefield');
    const elf = give(s, 1, creature('Elf', 2, 2), 'battlefield');
    const z = give(s, 1, zombie('Rival Zombie'));
    s.active = 1;
    s.decider = 1;
    giveLands(s, 1, ['B', 'B']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === z)));
    expect(stats(s, elf)).toEqual([1, 1]);
  });
  it("Marchesa's Decree makes each attacker's controller lose 1 life", () => {
    let s = blankGame();
    give(s, 1, { id: 'dec', name: 'Decree', type: 'enchantment', cost: { generic: 0 }, power: 0, toughness: 0, triggers: [{ on: 'attackedYou', effects: [{ k: 'lose', n: 1, who: 'target' }] }] }, 'battlefield');
    const a = give(s, 0, creature('A', 1, 1), 'battlefield');
    const b = give(s, 0, creature('B', 1, 1), 'battlefield');
    s = attack(s, [a, b], 1);
    expect(s.players[0]!.life).toBe(38);
  });
  it("Liliana's Reaver makes the player discard and you get a tapped Zombie", () => {
    let s = blankGame();
    const r = give(s, 0, zombie('Reaver', 2, 1, { triggers: [{ on: 'combatDamage', self: true, effects: [{ k: 'discard', n: 1, who: 'target' }, { ...zombieTokenSpec, tapped: true }] }] }), 'battlefield');
    give(s, 1, creature('Card', 1, 1), 'hand');
    s = resolveAll(attack(s, [r], 1));
    expect(s.players[1]!.hand).toHaveLength(0);
    expect(names(s, 0)).toContain('Zombie');
  });
  it('God-Eternal Bontu style: goes third from the top when it dies or is exiled', () => {
    let s = blankGame();
    const bontu = give(s, 0, creature('Bontu', 5, 6, { triggers: [{ on: 'dies', effects: [{ k: 'libraryThird' }] }, { on: 'leavesToExile', effects: [{ k: 'libraryThird' }] }] }), 'battlefield');
    const kill = give(s, 1, spell('Kill', 'instant', { generic: 0, B: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    giveLands(s, 1, ['B']);
    s.active = 1;
    s.decider = 1;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && a.target?.t === 'object' && a.target.id === bontu)));
    const lib = s.players[0]!.library;
    expect(lib[lib.length - 3]).toBe(bontu);
  });
  it('Oversold Cemetery returns a creature card only with four creature cards in the graveyard', () => {
    const mk = (n: number) => {
      const s = blankGame();
      give(s, 0, { id: 'oc', name: 'Cemetery', type: 'enchantment', cost: { generic: 0 }, power: 0, toughness: 0, triggers: [{ on: 'upkeep', cond: { gyCreatures: 4 }, target: 'graveyardCreature', effects: [{ k: 'regrow' }] }] }, 'battlefield');
      for (let i = 0; i < n; i++) give(s, 0, creature(`D${i}`, 1, 1), 'graveyard');
      s.active = 3;
      let t = act({ ...s, active: 3, decider: 3 }, { type: 'PassMain' });
      t = act(t, { type: 'DoneAttacking' });
      t = act(t, { type: 'PassMain' });
      return resolveAll(t).players[0]!.hand.length;
    };
    expect(mk(3)).toBe(1); // just the draw step
    expect(mk(4)).toBe(2);
  });
  it('Undead Butler exiles itself and returns another creature card', () => {
    let s = blankGame();
    const butler = give(s, 0, creature('Butler', 1, 1, { triggers: [{ on: 'dies', target: 'graveyardCreatureOther', effects: [{ k: 'exileSelfFromGy' }, { k: 'regrow' }] }] }), 'battlefield');
    const old = give(s, 0, creature('Old', 3, 3), 'graveyard');
    const kill = give(s, 1, spell('Kill', 'instant', { generic: 0, B: 1 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    giveLands(s, 1, ['B']);
    s.active = 1;
    s.decider = 1;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && a.target?.t === 'object' && a.target.id === butler)));
    expect(s.players[0]!.hand).toContain(old);
    expect(s.players[0]!.exile).toContain(butler);
  });
});

describe('spells', () => {
  it('Mutilate gives all creatures -1/-1 for each Swamp you control', () => {
    let s = blankGame();
    const m = give(s, 0, spell('Mutilate', 'sorcery', { generic: 2, B: 2 }, { effects: [{ k: 'pumpAll', all: true, power: 0, toughness: 0, byX: -1, xFrom: { of: 'permanents', filter: { subtype: 'Swamp' } } }] }));
    const swamp: CardDef = { id: 'swamp', name: 'Swamp', type: 'land', typeLine: 'Basic Land — Swamp', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['B'], amount: 1 }, basic: true };
    for (let i = 0; i < 4; i++) give(s, 0, swamp, 'battlefield');
    const big = give(s, 1, creature('Big', 5, 5), 'battlefield');
    const small = give(s, 1, creature('Small', 2, 2), 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === m)));
    expect(s.players[1]!.graveyard).toContain(small);
    expect(s.players[1]!.battlefield).toContain(big);
    expect(stats(s, big)).toEqual([1, 1]);
  });
  it('Necrotic Hex: each player sacrifices six creatures, you get six tapped Zombies', () => {
    let s = blankGame();
    const hex = give(s, 0, spell('Hex', 'sorcery', { generic: 0, B: 1 }, { effects: [{ k: 'sacrifice', who: 'each', n: 6 }, { ...zombieTokenSpec, n: 6, tapped: true }] }));
    for (let i = 0; i < 6; i++) give(s, 1, creature(`C${i}`, 1, 1), 'battlefield');
    giveLands(s, 0, ['B']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === hex)));
    expect(s.players[1]!.battlefield).toHaveLength(0);
    expect(names(s, 0).filter((n) => n === 'Zombie')).toHaveLength(6);
  });
  it('Consumed by Greed: the gift makes the opponent draw and returns your best creature', () => {
    let s = blankGame();
    const spellDef: CardDef = { ...spell('Greed', 'instant', { generic: 0, B: 1 }, { target: 'opponent', effects: [{ k: 'sacrifice', who: 'target', greatest: true }, { k: 'regrowBest' }] }), gift: true };
    const g = give(s, 0, spellDef);
    const small = give(s, 1, creature('Small', 1, 1), 'battlefield');
    const big = give(s, 1, creature('Big', 5, 5), 'battlefield');
    const dead = give(s, 0, creature('Dead', 4, 4, { cost: { generic: 4 } }), 'graveyard');
    giveLands(s, 0, ['B', 'B']);
    const gifted = find(s, (a) => a.type === 'Cast' && a.id === g && !!a.gift && a.target?.t === 'player' && a.target.id === 1);
    const handBefore = s.players[1]!.hand.length;
    s = resolveAll(act(s, gifted));
    expect(s.players[1]!.hand.length).toBe(handBefore + 1);
    expect(s.players[1]!.graveyard).toContain(big);
    expect(s.players[1]!.battlefield).toContain(small);
    expect(s.players[0]!.hand).toContain(dead);
  });
  it('Syphon Flesh gives you a Zombie for each creature sacrificed', () => {
    let s = blankGame();
    const f = give(s, 0, spell('Syphon', 'sorcery', { generic: 0, B: 1 }, { effects: [{ k: 'sacrifice', who: 'eachOpp', zombies: true }] }));
    give(s, 1, creature('A', 1, 1), 'battlefield');
    give(s, 2, creature('B', 1, 1), 'battlefield');
    giveLands(s, 0, ['B']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === f)));
    expect(names(s, 0).filter((n) => n === 'Zombie')).toHaveLength(2);
  });
});

describe('graveyard abilities and counts', () => {
  it('Razorlash Transmogrant returns from the graveyard, cheaper against four nonbasic lands', () => {
    let s = blankGame();
    const raz = give(s, 0, creature('Raz', 4, 4, { activated: [{ tap: false, fromGraveyard: true, mana: { generic: 4, B: 2 }, reduceFlat: { count: { of: 'permanents', filter: { nonbasic: true }, scope: 'opp' }, atLeast: 4, n: 4 }, effects: [{ k: 'returnSelf', counters: 1 }] }] }), 'graveyard');
    giveLands(s, 0, ['B', 'B']);
    expect(legalActions(s).some((a) => a.type === 'Activate')).toBe(false);
    const nonbasic: CardDef = { id: 'nb', name: 'Odd Land', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['C' as never], amount: 1 } };
    for (let i = 0; i < 4; i++) give(s, 1, nonbasic, 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === raz)));
    expect(s.players[0]!.battlefield).toContain(raz);
    expect(stats(s, raz)).toEqual([5, 5]);
  });
  it('Zul Ashur lets you cast a Zombie from the graveyard this turn, and has ward—pay 2 life', () => {
    let s = blankGame();
    const zul = give(s, 0, zombie('Zul', 3, 3, { wardLife: 2, activated: [{ tap: true, target: 'graveyardZombie', effects: [{ k: 'allowCast' }] }] }), 'battlefield');
    const dead = give(s, 0, zombie('Dead', 2, 2, { cost: { generic: 0, B: 1 } }), 'graveyard');
    giveLands(s, 0, ['B']);
    expect(legalActions(s).some((a) => a.type === 'Cast')).toBe(false);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === zul)));
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === dead)));
    expect(s.players[0]!.battlefield).toContain(dead);
    // Ward—pay 2 life: an opponent targeting Zul loses 2 life.
    const s2 = blankGame();
    const z2 = give(s2, 0, zombie('Zul', 3, 3, { wardLife: 2 }), 'battlefield');
    const bolt = give(s2, 1, spell('Bolt', 'instant', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'damage', n: 1 }] }));
    giveLands(s2, 1, ['R']);
    s2.active = 1;
    s2.decider = 1;
    const out = resolveAll(act(s2, find(s2, (a) => a.type === 'Cast' && a.id === bolt && a.target?.t === 'object' && a.target.id === z2)));
    expect(out.players[1]!.life).toBe(38);
  });
  it('enters with counters, counts both zones, and half rounds down', () => {
    let s = blankGame();
    give(s, 0, zombie('Dead1'), 'graveyard');
    give(s, 0, zombie('Dead2'), 'graveyard');
    const colossus = give(s, 0, zombie('Colossus', 4, 4, { cost: { generic: 0 }, entersCounters: { of: 'graveyard', filter: { subtype: 'Zombie' } } }));
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === colossus)));
    expect(stats(s, colossus)).toEqual([6, 6]);
    s = blankGame();
    give(s, 0, zombie('Dead'), 'graveyard');
    give(s, 1, zombie('Dead'), 'graveyard');
    const soulless = give(s, 0, zombie('Soulless', 0, 0, { dynamicPT: { of: 'permanents', filter: { subtype: 'Zombie' }, scope: 'all', plus: { of: 'graveyard', filter: { subtype: 'Zombie' }, scope: 'all' } } }), 'battlefield');
    s = act(s, { type: 'PassMain' });
    expect(stats(s, soulless)).toEqual([3, 3]); // itself plus two Zombie cards in graveyards
  });
  it('Witch\'s Cottage enters tapped unless you control three other Swamps', () => {
    const swamp: CardDef = { id: 'swamp', name: 'Swamp', type: 'land', typeLine: 'Basic Land — Swamp', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['B'], amount: 1 }, basic: true };
    const cottage: CardDef = { id: 'wc', name: 'Cottage', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: ['B'], amount: 1 }, entersTappedUnless: { otherSubtype: { name: 'Swamp', n: 3 } }, triggers: [{ on: 'etb', cond: { untapped: true }, target: 'graveyardCreature', effects: [{ k: 'topdeck' }] }] };
    const play = (swamps: number) => {
      let s = blankGame();
      for (let i = 0; i < swamps; i++) give(s, 0, swamp, 'battlefield');
      const dead = give(s, 0, creature('Dead', 1, 1), 'graveyard');
      const c = give(s, 0, cottage);
      s = resolveAll(act(s, { type: 'PlayLand', id: c }));
      return { tapped: s.objects[c]!.tapped, top: s.players[0]!.library[s.players[0]!.library.length - 1] === dead };
    };
    expect(play(2)).toEqual({ tapped: true, top: false });
    expect(play(3)).toEqual({ tapped: false, top: true });
  });
  it('Geier Reach Sanitarium loots every player', () => {
    let s = blankGame();
    const land = give(s, 0, { id: 'gr', name: 'Sanitarium', type: 'land', cost: { generic: 0 }, power: 0, toughness: 0, activated: [{ tap: true, mana: { generic: 2 }, effects: [{ k: 'eachLoot' }] }] }, 'battlefield');
    giveLands(s, 0, ['B', 'B']);
    const card = give(s, 1, creature('Card', 1, 1), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === land)));
    // Seat 1 drew, so it holds two cards and chooses which to discard.
    expect(s.decider).toBe(1);
    s = act(s, { type: 'Discard', id: card });
    expect(s.players[1]!.hand).toHaveLength(1);
    expect(s.players[1]!.graveyard).toEqual([card]);
  });
  it('Endless Ranks of the Dead makes half the number of Zombies, rounded down', () => {
    let s = blankGame();
    give(s, 0, { id: 'er', name: 'Ranks', type: 'enchantment', cost: { generic: 0 }, power: 0, toughness: 0, triggers: [{ on: 'upkeep', effects: [{ ...zombieTokenSpec, n: 0, xFrom: { of: 'permanents', filter: { subtype: 'Zombie' }, half: true } }] }] }, 'battlefield');
    for (let i = 0; i < 5; i++) give(s, 0, zombie(), 'battlefield');
    s.active = 3;
    s.decider = 3;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    expect(s.active).toBe(0);
    s = resolveAll(s);
    expect(names(s, 0).filter((n) => n === 'Zombie')).toHaveLength(7);
  });
});
