import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { cloneState, findPayment, legalActions, manaActions, manaAvailable, poolOf, poolTagged, type Action, type CardDef, type Color, type Cost, type GameState } from '../../src/engine';
import { makeHeuristicBot } from '../../src/ai';
import { act, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Nonbasic lands on the fully supported precons (docs/MECHANICS.md, section 3, "Lands").
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const activations = (s: GameState, id: number) => legalActions(s).filter((a) => a.type === 'Activate' && a.id === id);
const play = (s: GameState, id: number) => act(s, legalActions(s).find((a) => a.type === 'PlayLand' && a.id === id) as Action);
/** A creature of `subtype` with "{R}: Draw a card." */
const drawer = (name: string, subtype: string): CardDef =>
  ({ ...creature(name, 1, 1), typeLine: `Creature — ${subtype}`, activated: [{ tap: false, mana: { generic: 0, R: 1 }, effects: [{ k: 'draw', n: 1 }] }] }) as CardDef;

describe('lands', () => {
  it('Command Beacon puts the commander from the command zone into its owner\'s hand', () => {
    const cmd = { ...creature('Captain', 3, 3), legendary: true, cost: { generic: 5 } };
    let s = blankGame({ commanders: [cmd] });
    const beacon = give(s, 0, card('Command Beacon'), 'battlefield');
    const c = s.players[0]!.command[0]!;
    s = resolveAll(act(s, activations(s, beacon)[0]!));
    expect(s.players[0]!.hand).toContain(c);
    expect(s.players[0]!.command).not.toContain(c);
    expect(s.players[0]!.graveyard).toContain(beacon);
  });

  it("Avengers Tower's coloured mana pays a Hero's ability, not another creature's", () => {
    const s = blankGame();
    give(s, 0, card('Avengers Tower'), 'battlefield');
    const hero = give(s, 0, drawer('Hero', 'Hero'), 'battlefield');
    const ogre = give(s, 0, drawer('Ogre', 'Ogre'), 'battlefield');
    expect(activations(s, hero)).toHaveLength(1);
    expect(activations(s, ogre)).toHaveLength(0);
    const t = resolveAll(act(cloneState(s), activations(s, hero)[0]!));
    expect(t.players[0]!.hand).toHaveLength(1);
  });

  it("Villainous Hideout pays a Villain's ability", () => {
    const s = blankGame();
    give(s, 0, card('Villainous Hideout'), 'battlefield');
    const villain = give(s, 0, drawer('Villain', 'Villain'), 'battlefield');
    expect(activations(s, villain)).toHaveLength(1);
  });

  it("Secluded Courtyard pays an ability of the chosen type; Unclaimed Territory and Haven pay only spells", () => {
    const s = blankGame();
    const court = give(s, 0, card('Secluded Courtyard'), 'battlefield');
    s.objects[court]!.chosen = 'Elf';
    const elf = give(s, 0, drawer('Elf', 'Elf'), 'battlefield');
    expect(activations(s, elf)).toHaveLength(1);

    const t = blankGame();
    const terr = give(t, 0, card('Unclaimed Territory'), 'battlefield');
    t.objects[terr]!.chosen = 'Elf';
    give(t, 0, card('Haven of the Spirit Dragon'), 'battlefield');
    const elf2 = give(t, 0, drawer('Elf', 'Elf'), 'battlefield');
    const dragon = give(t, 0, drawer('Dragon', 'Dragon'), 'battlefield');
    expect(activations(t, elf2)).toHaveLength(0);
    expect(activations(t, dragon)).toHaveLength(0);
    const spell = give(t, 0, { ...creature('Elf Spell', 1, 1), typeLine: 'Creature — Elf', cost: { generic: 0, R: 1 } });
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === spell)).toBe(true);
  });

  it('a pain land taps by hand for {C} without damage, and for a colour with 1 damage', () => {
    const s = blankGame();
    const reef = give(s, 0, card('Shivan Reef'), 'battlefield');
    const options = manaActions(s, 0).filter((a) => a.type === 'TapMana' && a.id === reef).map((a) => (a as { color: string }).color);
    expect(options.sort()).toEqual(['C', 'R', 'U']);
    const c = act(cloneState(s), { type: 'TapMana', id: reef, color: 'C' });
    expect(c.players[0]!.life).toBe(40);
    const r = act(cloneState(s), { type: 'TapMana', id: reef, color: 'R' });
    expect(r.players[0]!.life).toBe(39);
  });

  it('entry conditions: check, battle, fast, slow and snarl lands', () => {
    const entered = (name: string, field: string[], hand: string[] = []) => {
      let s = blankGame();
      for (const b of field) give(s, 0, card(b), 'battlefield');
      for (const b of hand) give(s, 0, card(b));
      const id = give(s, 0, card(name));
      s = play(s, id);
      if (s.upToAsks[0]?.goal === 'revealLand') s = act(s, { type: 'UpToChoice', x: 1 });
      return s.objects[id]!.tapped ? 'tapped' : 'untapped';
    };
    expect(entered('Clifftop Retreat', ['Island'])).toBe('tapped');
    expect(entered('Clifftop Retreat', ['Mountain'])).toBe('untapped');
    expect(entered('Canopy Vista', ['Forest'])).toBe('tapped');
    expect(entered('Canopy Vista', ['Forest', 'Plains'])).toBe('untapped');
    expect(entered('Razorverge Thicket', ['Forest', 'Forest'])).toBe('untapped');
    expect(entered('Razorverge Thicket', ['Forest', 'Forest', 'Forest'])).toBe('tapped');
    expect(entered('Rockfall Vale', ['Forest'])).toBe('tapped');
    expect(entered('Rockfall Vale', ['Forest', 'Forest'])).toBe('untapped');
    expect(entered('Furycalm Snarl', [], ['Mountain'])).toBe('untapped');
    expect(entered('Furycalm Snarl', [], ['Island'])).toBe('tapped');
    expect(entered('Sea of Clouds', [])).toBe('untapped');
  });

  it('a Landscape finds only its three basic types', () => {
    let s = blankGame();
    for (const b of ['Forest', 'Swamp', 'Island']) give(s, 0, card(b), 'library');
    giveLands(s, 0, []);
    const land = give(s, 0, card('Tranquil Landscape'), 'battlefield');
    s = act(s, activations(s, land)[0]!);
    for (let n = 0; n < 10 && s.stack.length && !s.searchAsks.length; n++) s = act(s, { type: 'PassPriority' });
    const names = legalActions(s).filter((a) => a.type === 'SearchChoice').map((a) => (a as { name?: string }).name);
    expect(names).toContain('Forest');
    expect(names).toContain('Island');
    expect(names).not.toContain('Swamp');
  });
});

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });
const castable = (s: GameState, id: number) => legalActions(s).some((a) => a.type === 'Cast' && a.id === id);
const taps = (s: GameState, id: number) => manaActions(s, 0).filter((a): a is Extract<Action, { type: 'TapMana' }> => a.type === 'TapMana' && a.id === id);
const untapped = (s: GameState) => s.players[0]!.battlefield.filter((id) => !s.objects[id]!.tapped).length;
/** Seat 0 with these lands. */
const field = (...names: string[]) => {
  const s = blankGame();
  return { s, ids: names.map((n) => give(s, 0, card(n), 'battlefield')) };
};
const pays = (names: string[], c: Cost) => {
  const p = findPayment(field(...names).s, 0, c);
  return p && { taps: p.length, excess: p.excess ?? {} };
};

describe('filter lands', () => {
  it('Fetid Heath alone makes only {C}', () => {
    expect(pays(['Fetid Heath'], cost(1))).toEqual({ taps: 1, excess: {} });
    expect(pays(['Fetid Heath'], cost(0, { W: 1 }))).toBeNull();
  });

  it('Fetid Heath turns {W} or {B} into two mana in any mix, and nothing else', () => {
    for (const c of [{ W: 2 }, { W: 1, B: 1 }, { B: 2 }]) expect(pays(['Fetid Heath', 'Swamp'], cost(0, c))).toEqual({ taps: 2, excess: {} });
    expect(pays(['Fetid Heath', 'Island'], cost(0, { W: 1 }))).toBeNull();
    expect(pays(['Fetid Heath', 'Swamp'], cost(1, { B: 2 }))).toBeNull();
    expect(pays(['Fetid Heath', 'Island'], cost(2))).toEqual({ taps: 2, excess: {} });
  });

  it('Skycloud Expanse needs {1} and makes exactly {W}{U}', () => {
    expect(pays(['Skycloud Expanse'], cost(1))).toBeNull();
    expect(pays(['Skycloud Expanse', 'Skycloud Expanse'], cost(1))).toBeNull();
    expect(pays(['Skycloud Expanse', 'Swamp'], cost(0, { W: 1, U: 1 }))).toEqual({ taps: 2, excess: {} });
    expect(pays(['Skycloud Expanse', 'Swamp'], cost(0, { W: 2 }))).toBeNull();
    expect(pays(['Skycloud Expanse', 'Swamp'], cost(2))).toEqual({ taps: 2, excess: {} });
  });

  it('mana made and not needed stays in the pool', () => {
    expect(pays(['Skycloud Expanse', 'Swamp'], cost(0, { W: 1 }))).toEqual({ taps: 2, excess: { U: 1 } });
    // Sol Ring pays {1}, its other mana floats.
    expect(pays(['Skycloud Expanse', 'Sol Ring'], cost(0, { W: 1, U: 1 }))).toEqual({ taps: 2, excess: { C: 1 } });
    const { s } = field('Skycloud Expanse', 'Swamp');
    const id = give(s, 0, creature('Knight', 2, 2, { cost: cost(0, { W: 1 }) }));
    const t = cast(s, id);
    expect(poolOf(t, t.players[0]!)).toEqual({ U: 1 });
    expect(untapped(t) - 1).toBe(0);
  });

  it('filter lands feed each other', () => {
    // Swamp -> {W}{U}; {U} -> two of {G}{U} (Flooded Grove).
    expect(pays(['Skycloud Expanse', 'Flooded Grove', 'Swamp'], cost(0, { W: 1, G: 2 }))).toEqual({ taps: 3, excess: {} });
    expect(pays(['Flooded Grove', 'Skycloud Expanse', 'Swamp'], cost(0, { G: 3 }))).toBeNull();
  });

  it('a pain land feeding a filter land hurts only for coloured mana', () => {
    const feed = (land: string, c: Cost) => findPayment(field(land, 'Shivan Reef').s, 0, c)?.pain ?? [];
    expect(feed('Skycloud Expanse', cost(0, { W: 1, U: 1 }))).toHaveLength(0);
    expect(feed('Flooded Grove', cost(0, { G: 2 }))).toHaveLength(1);
  });

  it('spending-limited mana does not pay for a filter land', () => {
    const { s } = field('Avengers Tower', 'Graven Cairns');
    const hero = give(s, 0, { ...creature('Hero', 2, 2, { cost: cost(0, { B: 2 }) }), typeLine: 'Creature — Hero' });
    s.players[0]!.identity = ['B', 'R'];
    expect(castable(s, hero)).toBe(false);
  });

  it('counts as one more mana only when something can pay for it', () => {
    const total = (...n: string[]) => manaAvailable(field(...n).s, 0).total;
    expect(total('Skycloud Expanse')).toBe(0);
    expect(total('Skycloud Expanse', 'Swamp')).toBe(2);
    expect(total('Fetid Heath')).toBe(1);
    expect(manaAvailable(field('Fetid Heath', 'Swamp').s, 0).colors).toEqual({ W: 1, B: 2 });
    expect(manaAvailable(field('Fetid Heath', 'Island').s, 0).colors).toEqual({ C: 1, U: 1 });
  });

  it('taps by hand: {C}, or two mana paid from the pool', () => {
    const { s, ids } = field('Fetid Heath', 'Swamp', 'Skycloud Expanse');
    const [heath, swamp, sky] = ids as [number, number, number];
    expect(taps(s, heath).map((a) => a.color)).toEqual(['C']);
    expect(taps(s, sky)).toEqual([]);
    let t = act(s, { type: 'TapMana', id: swamp, color: 'B' });
    expect(taps(t, heath).filter((a) => a.pay).map((a) => `${a.pay}:${a.color}${a.color2}`)).toEqual(['B:WW', 'B:WB', 'B:BB']);
    t = act(t, { type: 'TapMana', id: heath, color: 'W', color2: 'W', pay: 'B' });
    expect(poolOf(t, t.players[0]!)).toMatchObject({ W: 2, B: 0 });
    t = act(t, { type: 'TapMana', id: sky, color: 'W', color2: 'U', pay: 'W' });
    expect(poolOf(t, t.players[0]!)).toMatchObject({ W: 2, U: 1 });
    expect(untapped(t)).toBe(0);
  });

  it('many filter lands stay fast', () => {
    const { s } = field('Skycloud Expanse', 'Flooded Grove', 'Fetid Heath', 'Mossfire Valley', 'Graven Cairns', 'Sunken Ruins', 'Rugged Prairie', 'Forest', 'Command Tower', 'Shivan Reef');
    s.players[0]!.identity = ['W', 'U', 'B', 'R', 'G'];
    const start = performance.now();
    findPayment(s, 0, cost(0, { W: 2, U: 2, B: 2, R: 2, G: 2 }));
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('mana with a spending limit, tapped by hand', () => {
  const setup = (land: string) => {
    const { s, ids } = field(land);
    s.players[0]!.identity = ['R', 'W'];
    return { s, id: ids[0]! };
  };
  const typed = (name: string, typeLine: string, extra = {}) => ({ ...creature(name, 2, 2, { cost: cost(0, { R: 1 }), ...extra }), typeLine });

  it('Avengers Tower: red mana for Hero spells and abilities only, or {C} for anything', () => {
    const { s, id } = setup('Avengers Tower');
    const hero = give(s, 0, typed('Hero', 'Creature — Hero'));
    const ogre = give(s, 0, typed('Ogre', 'Creature — Ogre'));
    const heroOn = give(s, 0, drawer('Hero2', 'Hero'), 'battlefield');
    const ogreOn = give(s, 0, drawer('Ogre2', 'Ogre'), 'battlefield');
    expect(taps(s, id)).toEqual([
      { type: 'TapMana', id, color: 'C' },
      { type: 'TapMana', id, color: 'R', limited: true },
      { type: 'TapMana', id, color: 'W', limited: true },
    ]);
    const t = act(s, { type: 'TapMana', id, color: 'R', limited: true });
    expect(poolOf(t, t.players[0]!)).toEqual({});
    expect(poolTagged(t, t.players[0]!)).toHaveLength(1);
    expect([castable(t, hero), castable(t, ogre)]).toEqual([true, false]);
    expect([activations(t, heroOn).length, activations(t, ogreOn).length]).toEqual([1, 0]);
    const done = cast(t, hero);
    expect(poolTagged(done, done.players[0]!)).toEqual([]);
    // The limit ends with the step, like all pool mana.
    const next = act(t, { type: 'PassMain' });
    expect(poolTagged(next, next.players[0]!)).toEqual([]);
  });

  it('Haven of the Spirit Dragon pays Dragon spells, not Dragon abilities', () => {
    const { s, id } = setup('Haven of the Spirit Dragon');
    const drake = give(s, 0, typed('Drake', 'Creature — Dragon'));
    const on = give(s, 0, drawer('Dragon', 'Dragon'), 'battlefield');
    const t = act(s, { type: 'TapMana', id, color: 'R', limited: true });
    expect(castable(t, drake)).toBe(true);
    expect(activations(t, on)).toHaveLength(0);
  });

  it('Unclaimed Territory keeps the type chosen when the mana was made', () => {
    const { s, id } = setup('Unclaimed Territory');
    expect(taps(s, id).map((a) => a.color)).toEqual(['C']);
    s.objects[id]!.chosen = 'Elf';
    const elf = give(s, 0, typed('Elf', 'Creature — Elf'));
    const ogre = give(s, 0, typed('Ogre', 'Creature — Ogre'));
    const t = act(s, { type: 'TapMana', id, color: 'R', limited: true });
    t.objects[id]!.chosen = 'Ogre';
    expect([castable(t, elf), castable(t, ogre)]).toEqual([true, false]);
  });

  it('Plaza of Heroes: a colour of your legends is free, other colours are for legendary spells', () => {
    const { s, id } = setup('Plaza of Heroes');
    give(s, 0, { ...creature('Legend', 1, 1, { cost: cost(0, { W: 1 }) }), legendary: true }, 'battlefield');
    expect(taps(s, id).map((a) => [a.color, !!a.limited])).toEqual([['C', false], ['W', false], ['R', true]]);
    const ogre = give(s, 0, typed('Ogre', 'Creature — Ogre'));
    const king = give(s, 0, typed('King', 'Legendary Creature — Ogre', { legendary: true }));
    const t = act(s, { type: 'TapMana', id, color: 'R', limited: true });
    expect([castable(t, ogre), castable(t, king)]).toEqual([false, true]);
  });

  it('two limited mana are spent one at a time', () => {
    const { s, ids } = field('Avengers Tower', 'Avengers Tower');
    s.players[0]!.identity = ['R', 'W'];
    const hero = give(s, 0, typed('Hero', 'Creature — Hero'));
    let t = act(s, { type: 'TapMana', id: ids[0]!, color: 'W', limited: true });
    t = act(t, { type: 'TapMana', id: ids[1]!, color: 'R', limited: true });
    t = cast(t, hero);
    expect(poolTagged(t, t.players[0]!).map((x) => x.color)).toEqual(['W']);
  });
});

describe('Path of Ancestry', () => {
  const setup = (typeLine = 'Creature — Elf') => {
    const s = blankGame({ commanders: [{ ...creature('Chief', 3, 3), typeLine: 'Legendary Creature — Elf', legendary: true, cost: cost(9, { G: 1 }) }] });
    const path = give(s, 0, card('Path of Ancestry'), 'battlefield');
    const elf = give(s, 0, { ...creature('Scout', 1, 1, { cost: cost(0, { G: 1 }) }), typeLine });
    return { s, path, elf };
  };

  it('its trigger goes on the stack above the spell and scries when it resolves', () => {
    const { s, elf } = setup();
    let t = act(s, find(s, (a) => a.type === 'Cast' && a.id === elf));
    expect(t.scryAsks).toHaveLength(0);
    expect(t.stack.map((i) => [i.kind, i.sourceName])).toEqual([['spell', 'Scout'], ['trigger', 'Path of Ancestry']]);
    for (let n = 0; n < 8 && !t.scryAsks.length; n++) t = act(t, { type: 'PassPriority' });
    expect(t.scryAsks).toHaveLength(1);
    expect(t.stack.map((i) => i.sourceName)).toEqual(['Scout']);
    t = resolveAll(t);
    expect(t.players[0]!.battlefield).toContain(elf);
  });

  it('also scries for its mana tapped by hand, and not for another type', () => {
    for (const [type, n] of [['Creature — Elf', 2], ['Creature — Ogre', 1]] as const) {
      const { s, path, elf } = setup(type);
      let t = act(s, { type: 'TapMana', id: path, color: 'G' });
      t = act(t, find(t, (a) => a.type === 'Cast' && a.id === elf));
      expect(t.stack).toHaveLength(n);
      expect(poolTagged(t, t.players[0]!)).toEqual([]);
    }
  });

  it('does not scry when its mana paid for a filter land', () => {
    const { s, elf } = setup();
    s.players[0]!.identity = ['B'];
    s.objects[elf]!.def = { ...s.objects[elf]!.def, cost: cost(0, { W: 1, U: 1 }) };
    give(s, 0, card('Skycloud Expanse'), 'battlefield');
    const t = act(s, find(s, (a) => a.type === 'Cast' && a.id === elf));
    expect(t.stack.map((i) => i.kind)).toEqual(['spell']);
  });
});

describe('Spinerock Knoll and Bojuka Bog', () => {
  it('Spinerock Knoll counts damage, not life loss', () => {
    const hit = (effects: Parameters<typeof spell>[3]['effects']) => {
      let s = blankGame();
      giveLands(s, 0, ['R', 'R']);
      const k = give(s, 0, card('Spinerock Knoll'), 'battlefield');
      s = cast(s, give(s, 0, spell('Hit', 'sorcery', cost(1), { target: 'opponent', effects })), { t: 'player', id: 1 });
      expect(s.players[1]!.life).toBe(33);
      return activations(s, k).length;
    };
    expect(hit([{ k: 'lose', who: 'target', n: 7 }])).toBe(0);
    expect(hit([{ k: 'damage', n: 7 }])).toBe(1);
  });

  it('Bojuka Bog may target any player; the engine and bots pick the opponent with the largest graveyard', () => {
    let s = blankGame();
    for (const [seat, n] of [[0, 5], [1, 1], [2, 3]] as const) for (let k = 0; k < n; k++) give(s, seat, creature('Dead', 1, 1), 'graveyard');
    s = play(s, give(s, 0, card('Bojuka Bog')));
    const options = legalActions(s).filter((a) => a.type === 'ChooseTarget').map((a) => (a as { target: { id: number } }).target.id);
    expect([...options].sort()).toEqual([0, 1, 2, 3]);
    expect(makeHeuristicBot(1)(s, legalActions(s))).toMatchObject({ type: 'ChooseTarget', target: { t: 'player', id: 2 } });
    const own = resolveAll(act(cloneState(s), find(s, (a) => a.type === 'ChooseTarget' && a.target.id === 0)));
    expect(own.players[0]!.graveyard).toHaveLength(0);
    expect(own.players[2]!.graveyard).toHaveLength(3);
  });

  it('a bot never exiles its own graveyard with Jund Charm', () => {
    const s = blankGame();
    giveLands(s, 0, ['B', 'R', 'G']);
    give(s, 0, card('Jund Charm'));
    give(s, 0, creature('Dead', 1, 1), 'graveyard');
    const a = makeHeuristicBot(1)(s, legalActions(s));
    expect(a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 0).toBe(false);
  });
});
