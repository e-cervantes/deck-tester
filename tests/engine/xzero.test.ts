import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { parseManaCost } from '../../src/data/compile';
import { creatureStats, explainUnavailable, legalActions, manaActions, usefulZeroCasts, xActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { costText } from '../../src/ui/describe';
import { act, basic, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// X = 0, multikicker paid no times, and {C} in costs, with the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  return d;
};
type CastX = Extract<Action, { type: 'Cast' }>;
const casts = (s: GameState, id: number): CastX[] => [...legalActions(s), ...xActions(s, s.decider)].filter((a): a is CastX => a.type === 'Cast' && a.id === id);
const xs = (s: GameState, id: number) => casts(s, id).map((a) => a.x).sort();
const castX = (s: GameState, id: number, x: number) => act(s, casts(s, id).find((a) => a.x === x)!);
const lands = (s: GameState, colors: string, seat = 0) => giveLands(s, seat, colors.split('') as Color[]);
const bear = () => creature('Bear', 2, 2);

describe('multikicker is optional (702.33c)', () => {
  it('Everflowing Chalice is cast for nothing, without kicking, and makes no mana', () => {
    let s = blankGame();
    lands(s, 'G');
    const c = give(s, 0, card('Everflowing Chalice'));
    expect(xs(s, c)).toEqual([0]);
    s.logging = true;
    s = resolveAll(castX(s, c, 0));
    expect(s.players[0]!.battlefield).toContain(c);
    expect(s.objects[c]!.charge ?? 0).toBe(0);
    expect(manaActions(s, 0).some((a) => a.type === 'TapMana' && a.id === c)).toBe(false);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.tapped)).toEqual([]);
    expect(s.log.some((l) => l.includes('casts Everflowing Chalice without kicking'))).toBe(true);
  });

  it('Batroc the Leaper is cast for {1}{R}: a 2/2 that asks for no targets', () => {
    let s = blankGame();
    lands(s, 'RR');
    give(s, 1, bear(), 'battlefield');
    const b = give(s, 0, card('Batroc the Leaper'));
    expect(xs(s, b)).toEqual([0]);
    s = resolveAll(castX(s, b, 0));
    expect(creatureStats(s, s.objects[b]!)).toEqual([2, 2]);
    expect(s.upToAsks).toEqual([]);
  });

  it('with more mana every number of kicks is offered, none of them first for the bots', () => {
    const s = blankGame();
    lands(s, 'RRRRRR');
    const b = give(s, 0, card('Batroc the Leaper'));
    expect(xs(s, b)).toEqual([0, 1, 2]);
    expect(legalActions(s).filter((a): a is CastX => a.type === 'Cast').map((a) => a.x)).toEqual([2]);
  });
});

describe('X can be 0 (107.3a, 601.2b)', () => {
  it('Altered Ego with X = 0 is a plain copy (its ruling: "X can be 0")', () => {
    let s = blankGame();
    lands(s, 'GUGU');
    const foe = give(s, 1, bear(), 'battlefield');
    const e = give(s, 0, card('Altered Ego'));
    expect(xs(s, e)).toEqual([0]);
    s = castX(s, e, 0);
    for (let n = 0; !s.upToAsks.length && n < 20; n++) s = act(s, find(s, (a) => a.type === 'PassPriority'));
    s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === foe));
    while (s.upToAsks.length) s = act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === undefined));
    expect(s.objects[e]!.def.name).toBe('Bear');
    expect(creatureStats(s, s.objects[e]!)).toEqual([2, 2]);
  });

  it('a 0/0 creature with X = 0 dies at once (704.5f), and the sheet says X = 0 is all there is', () => {
    let s = blankGame();
    const w = give(s, 0, card('Hangarback Walker'));
    expect(xs(s, w)).toEqual([0]);
    expect(usefulZeroCasts(s, 0)).toEqual([]);
    expect(explainUnavailable(s, 0, w)).toEqual([{ kind: 'cast', reason: 'You can pay only for X = 0 now' }]);
    s = resolveAll(castX(s, w, 0));
    expect(s.players[0]!.graveyard).toContain(w);
  });

  it('is offered for a spell with targets, and not when the rest of the cost is too much', () => {
    const s = blankGame();
    const stroke = give(s, 0, card('Stroke of Genius'));
    expect(xs(s, stroke)).toEqual([]);
    lands(s, 'UUU');
    expect(casts(s, stroke).map((a) => [a.x, a.target])).toEqual([0, 1, 2, 3].map((id) => [0, { t: 'player', id }]));
  });

  it("is never offered in the opponent's main phase for a sorcery-speed card, but is for an instant", () => {
    const s = blankGame();
    lands(s, 'GGGGG');
    lands(s, 'GGG', 1);
    const mine = give(s, 1, bear(), 'battlefield');
    const stand = give(s, 1, card("Tyvar's Stand"));
    const goose = give(s, 1, card('Batroc the Leaper'));
    const bolt = give(s, 0, spell('Bolt', 'instant', { generic: 1 }, { target: 'creature', effects: [{ k: 'damage', n: 3 }] }));
    let t = act(s, find(s, (a) => a.type === 'Cast' && a.id === bolt && a.target?.t === 'object' && a.target.id === mine));
    if (t.decider === 0) t = act(t, { type: 'PassPriority' });
    // Two spare lands: X can be 1 or 2. Tap them, and only X = 0 is left.
    for (const id of t.players[1]!.battlefield.filter((x) => t.objects[x]!.def.type === 'land').slice(0, 2)) t.objects[id]!.tapped = true;
    expect(t.decider).toBe(1);
    expect(casts(t, goose)).toEqual([]);
    expect(xs(t, stand)).toEqual([0]);
    expect(usefulZeroCasts(t, 1).map((a) => (a as CastX).id)).toEqual([stand]);
    t = resolveAll(castX(t, stand, 0));
    // Hexproof: Bolt has no legal target left (608.2b).
    expect(t.players[1]!.battlefield).toContain(mine);
  });

  it('every {X} spell of the shipped cards can be cast with X = 0 without stopping the game', () => {
    for (const def of Object.values(lib)) {
      if (!def.xCost || def.paidTimes || def.strive || def.spell?.mvX || def.type === 'land') continue;
      const s = blankGame();
      lands(s, 'WWWWWUUUUUBBBBBRRRRRGGGGG');
      for (let n = 0; n < 6; n++) give(s, 0, basic('G'), 'library');
      give(s, 0, bear(), 'battlefield');
      give(s, 1, bear(), 'battlefield');
      const id = give(s, 0, def);
      const zero = casts(s, id).find((a) => a.x === 0);
      if (zero) expect(() => resolveAll(act(s, zero)), def.name).not.toThrow();
    }
  });
});

describe('{C} is paid only with colorless mana (107.4c)', () => {
  const contortion = (s: GameState) => give(s, 0, card('Spatial Contortion'));
  const wastes: CardDef = { ...basic('G'), id: 'wastes', name: 'Wastes', typeLine: 'Basic Land — Wastes', mana: { colors: [], amount: 1 } };
  const can = (build: (s: GameState) => void) => {
    const s = blankGame();
    give(s, 1, bear(), 'battlefield');
    const id = contortion(s);
    build(s);
    return casts(s, id).length > 0;
  };
  const put = (s: GameState, def: CardDef) => give(s, 0, def, 'battlefield');

  it('reads it in mana costs and abilities, counts it in the mana value and shows it', () => {
    expect(parseManaCost('{3}{C}{C}').cost).toEqual({ generic: 3, C: 2 });
    expect(costText(card('Spatial Contortion').cost)).toBe('1 C');
    expect(card('Deepfathom Skulker').activated![0]!.mana).toEqual({ generic: 3, C: 1 });
  });

  it('two Forests do not pay {1}{C}; a Wastes, a Sol Ring or a pain land does', () => {
    expect(can((s) => lands(s, 'GG'))).toBe(false);
    expect(can((s) => { lands(s, 'G'); put(s, wastes); })).toBe(true);
    expect(can((s) => { put(s, card('Sol Ring')); })).toBe(true);
    expect(can((s) => { lands(s, 'G'); put(s, card('Brushland')); })).toBe(true);
  });

  it('a pain land makes {C} without damage, and its mana by hand pays too', () => {
    let s = blankGame();
    const foe = give(s, 1, bear(), 'battlefield');
    const id = contortion(s);
    lands(s, 'G');
    const land = put(s, card('Brushland'));
    s = act(s, { type: 'TapMana', id: land, color: 'C' });
    s = resolveAll(act(s, casts(s, id).find((a) => a.target?.t === 'object' && a.target.id === foe)!));
    expect(s.players[0]!.life).toBe(40);
    expect(s.players[1]!.graveyard).toContain(foe);
  });

  it('tapping the same land for a colour by hand does not', () => {
    let s = blankGame();
    give(s, 1, bear(), 'battlefield');
    const id = contortion(s);
    lands(s, 'G');
    s = act(s, { type: 'TapMana', id: put(s, card('Brushland')), color: 'G' });
    expect(casts(s, id)).toEqual([]);
  });

  it('leaves the land that makes both for the symbol that needs it', () => {
    const def: CardDef = { ...bear(), id: 'both', name: 'Both', cost: { generic: 0, W: 1, C: 1 } };
    for (const order of [[card('Brushland'), basic('W')], [basic('W'), card('Brushland')], [wastes, card('Brushland')], [card('Brushland'), card('Brushland')]]) {
      const s = blankGame();
      for (const d of order) put(s, d);
      expect(casts(s, give(s, 0, def))).toHaveLength(1);
    }
  });

  it('convoke and improvise do not pay {C} (702.51a, 702.126a)', () => {
    const rock: CardDef = { id: 'rock', name: 'Rock', type: 'artifact', typeLine: 'Artifact', cost: { generic: 1 }, power: 0, toughness: 0 };
    const s = blankGame();
    put(s, rock);
    const id = give(s, 0, { ...bear(), id: 'imp', name: 'Imp', cost: { generic: 0, C: 1 }, improvise: true });
    expect(casts(s, id)).toEqual([]);
    const easy = give(s, 0, { ...bear(), id: 'imp2', name: 'Imp 2', cost: { generic: 1 }, improvise: true });
    expect(casts(s, easy)).toHaveLength(1);
  });

  it('the mana a rock makes beyond {C} stays colorless in the pool (106.4)', () => {
    let s = blankGame();
    put(s, card('Sol Ring'));
    s = act(s, casts(s, give(s, 0, { ...bear(), id: 'one', name: 'One', cost: { generic: 0, C: 1 } }))[0]!);
    expect(s.players[0]!.pool?.mana).toEqual({ C: 1 });
  });
});
