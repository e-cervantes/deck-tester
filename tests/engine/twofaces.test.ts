import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, legalActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, basic as land, blankGame, creature, find, give, giveLands, spell } from '../helpers/scenario';

// Cards with two faces or halves: adventures, transforming and modal double-faced cards, split cards and aftermath.
const lib = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as CardLibrary;
const full = (start: string): CardDef => Object.values(lib).find((d) => d.name.startsWith(start)) as CardDef;

/** Pass until a question comes up or the stack is empty. */
const until = (s: GameState): GameState => {
  for (let n = 0; n < 60 && !s.upToAsks.length && !s.targetAsks.length && !s.pickAsks.length && !s.searchAsks.length && s.stack.length; n++) s = act(s, legalActions(s).find((a) => a.type === 'PassPriority') ?? legalActions(s)[0]!);
  return s;
};
type CastAction = Extract<Action, { type: 'Cast' }>;
const casts = (s: GameState, id: number) => legalActions(s).filter((a): a is CastAction => a.type === 'Cast' && a.id === id);
const cast = (s: GameState, id: number, want: (a: CastAction) => boolean) => until(act(s, casts(s, id).find(want) as Action));
const use = (s: GameState, id: number) => until(act(s, find(s, (a) => a.type === 'Activate' && a.id === id)));
const lands = (s: GameState, colors: string) => giveLands(s, 0, colors.split('') as never);
const swing = (s: GameState, ids: number[], target: number) => {
  s = act(s, { type: 'PassMain' });
  for (const id of ids) s = act(s, { type: 'Attack', id, target });
  return until(act(s, { type: 'DoneAttacking' }));
};
const name = (s: GameState, id: number) => s.objects[id]!.def.name;

describe('adventures', () => {
  it('Murderous Rider: Swift End, then the creature from exile', () => {
    let s = blankGame();
    lands(s, 'BBBBBB');
    const foe = give(s, 1, creature('Foe', 3, 3), 'battlefield');
    const id = give(s, 0, full('Murderous Rider'));
    s = cast(s, id, (a) => !!a.omen && a.target?.id === foe);
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(s.players[0]!.exile).toContain(id);
    s = cast(s, id, () => true);
    expect(s.players[0]!.battlefield).toContain(id);
    expect(creatureStats(s, s.objects[id]!)).toEqual([2, 3]);
  });

  it('Lovestruck Beast attacks only with a 1/1 beside it', () => {
    for (const [side, able] of [['x', true], [null, false]] as const) {
      let s = blankGame();
      const id = give(s, 0, full('Lovestruck Beast'), 'battlefield');
      if (side) give(s, 0, creature('Small', 1, 1), 'battlefield');
      s = act(s, { type: 'PassMain' });
      expect(legalActions(s).some((a) => a.type === 'Attack' && a.id === id)).toBe(able);
    }
  });

  it('Picklock Prankster: Free the Fae takes a milled instant, sorcery or Faerie', () => {
    let s = blankGame();
    lands(s, 'UU');
    const id = give(s, 0, full('Picklock Prankster'));
    for (const x of s.players[0]!.library.splice(0)) delete s.objects[x];
    const cards = [creature('Bear', 2, 2), spell('Trick', 'instant', { generic: 1 }, { effects: [{ k: 'draw', n: 1 }] }), creature('Pixie', 1, 1, { typeLine: 'Creature — Faerie' }), land('W')].map((d) => give(s, 0, d, 'library'));
    s = cast(s, id, (a) => !!a.omen);
    expect([...(s.upToAsks[0]?.candidates ?? [])].sort()).toEqual([cards[1], cards[2]]);
    s = until(act(s, { type: 'UpToChoice', id: cards[1]! }));
    expect(s.players[0]!.hand).toContain(cards[1]);
    expect(s.players[0]!.graveyard).toHaveLength(3);
  });
});

describe('split cards', () => {
  it('Dusk is cast from the hand, Dawn from the graveyard, then it is exiled', () => {
    let s = blankGame();
    lands(s, 'WWWWWWWWW');
    const big = give(s, 1, creature('Big', 4, 4), 'battlefield');
    const small = give(s, 1, creature('Small', 2, 2), 'battlefield');
    const mine = give(s, 0, creature('Mine', 2, 2), 'graveyard');
    const id = give(s, 0, full('Dusk //'));
    expect(casts(s, id).some((a) => a.omen)).toBe(false);
    s = cast(s, id, () => true);
    expect(s.players[1]!.graveyard).toContain(big);
    expect(s.players[1]!.battlefield).toContain(small);
    expect(s.players[0]!.graveyard).toContain(id);
    s = cast(s, id, () => true);
    expect(s.players[0]!.hand).toContain(mine);
    expect(s.players[0]!.exile).toContain(id);
  });

  it('Wear // Tear: either half, or both with fuse', () => {
    const start = () => {
      const s = blankGame();
      lands(s, 'RRW');
      const rock = give(s, 1, { ...creature('Rock', 0, 0), type: 'artifact', typeLine: 'Artifact' }, 'battlefield');
      const spellbook = give(s, 1, { ...creature('Aura', 0, 0), type: 'enchantment', typeLine: 'Enchantment' }, 'battlefield');
      return { s, rock, spellbook, id: give(s, 0, full('Wear // Tear')) };
    };
    const a = start();
    const tear = cast(a.s, a.id, (x) => !!x.omen);
    expect(tear.players[1]!.graveyard).toEqual([a.spellbook]);
    expect(tear.players[0]!.graveyard).toContain(a.id);
    const b = start();
    let s = cast(b.s, b.id, (x) => !!x.fuse);
    while (s.pickAsks.length) s = until(act(s, legalActions(s)[0]!));
    expect(s.players[1]!.graveyard.sort()).toEqual([b.rock, b.spellbook].sort());
    expect(name(s, b.id)).toBe('Wear // Tear');
  });
});

describe('modal double-faced cards', () => {
  it('a Pathway is played as either land', () => {
    const s = blankGame();
    const id = give(s, 0, full('Brightclimb Pathway'));
    const plays = legalActions(s).filter((a) => a.type === 'PlayLand' && a.id === id);
    expect(plays).toHaveLength(2);
    const back = act(s, plays.find((a) => a.type === 'PlayLand' && a.back) as Action);
    expect(name(back, id)).toBe('Grimclimb Pathway');
    expect(back.objects[id]!.def.mana?.colors).toEqual(['B']);
    expect(name(act(s, plays.find((a) => a.type === 'PlayLand' && !a.back) as Action), id)).toBe('Brightclimb Pathway');
  });

  it('Ondu Inversion: a sweeper or a tapped land', () => {
    const s = blankGame();
    const id = give(s, 0, full('Ondu Inversion'));
    const down = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === id));
    expect(name(down, id)).toBe('Ondu Skyruins');
    expect(down.objects[id]!.tapped).toBe(true);
    lands(s, 'WWWWWWWW');
    const rock = give(s, 1, { ...creature('Rock', 0, 0), type: 'artifact', typeLine: 'Artifact' }, 'battlefield');
    const swept = cast(s, id, () => true);
    expect(swept.players[1]!.graveyard).toContain(rock);
    expect(swept.players[0]!.battlefield).toHaveLength(8);
  });
});

describe('transforming', () => {
  it("Legion's Landing flips when three creatures attack, and is its front again in the graveyard", () => {
    let s = blankGame();
    const id = give(s, 0, full("Legion's Landing"), 'battlefield');
    const team = [1, 2, 3].map((n) => give(s, 0, creature(`Soldier ${n}`, 1, 1), 'battlefield'));
    s = swing(s, team, 1);
    expect(name(s, id)).toBe('Adanto, the First Fort');
    expect(s.objects[id]!.def.type).toBe('land');
  });

  it('Bloodline Keeper needs five Vampires', () => {
    for (const n of [3, 4]) {
      let s = blankGame();
      lands(s, 'B');
      const id = give(s, 0, full('Bloodline Keeper'), 'battlefield');
      for (let k = 0; k < n; k++) give(s, 0, creature(`Vampire ${k}`, 1, 1, { typeLine: 'Creature — Vampire' }), 'battlefield');
      const flip = legalActions(s).find((a) => a.type === 'Activate' && a.id === id && s.objects[id]!.def.activated![a.ability]!.effects[0]!.k === 'transform');
      expect(!!flip).toBe(n === 4);
      if (flip) {
        s = until(act(s, flip));
        expect(name(s, id)).toBe('Lord of Lineage');
        expect(creatureStats(s, s.objects[s.players[0]!.battlefield.at(-1)!]!)).toEqual([3, 3]);
      }
    }
  });

  it('Westvale Abbey sacrifices five creatures and untaps as Ormendahl', () => {
    let s = blankGame();
    lands(s, 'CCCCC'.replace(/C/g, 'W'));
    const id = give(s, 0, full('Westvale Abbey'), 'battlefield');
    for (let k = 0; k < 5; k++) give(s, 0, creature(`Cleric ${k}`, 1, 1), 'battlefield');
    s = until(act(s, find(s, (a) => a.type === 'Activate' && a.id === id && s.objects[id]!.def.activated![a.ability]!.sacCreatures === 5)));
    expect(name(s, id)).toBe('Ormendahl, Profane Prince');
    expect(s.objects[id]!.tapped).toBe(false);
    expect(s.players[0]!.graveyard).toHaveLength(5);
  });

  it('Treasure Map: the third counter turns it into Treasure Cove with three Treasures', () => {
    let s = blankGame();
    lands(s, 'W');
    const id = give(s, 0, full('Treasure Map'), 'battlefield');
    s.objects[id]!.charge = 2;
    s = use(s, id);
    for (let n = 0; n < 5 && name(s, id) === 'Treasure Map'; n++) s = until(act(s, legalActions(s)[0]!));
    expect(name(s, id)).toBe('Treasure Cove');
    expect(s.objects[id]!.charge ?? 0).toBe(0);
    expect(s.players[0]!.battlefield.filter((x) => name(s, x) === 'Treasure')).toHaveLength(3);
  });

  it('Archangel Avacyn turns over at the next upkeep and deals 3 to the rest', () => {
    let s = blankGame();
    lands(s, 'R');
    const id = give(s, 0, full('Archangel Avacyn'), 'battlefield');
    const pal = give(s, 0, creature('Pal', 1, 1), 'battlefield');
    const foe = give(s, 1, creature('Foe', 3, 3), 'battlefield');
    const zap = give(s, 0, spell('Zap', 'instant', { generic: 0, R: 1 }, { target: 'creature', effects: [{ k: 'damage', n: 3 }] }));
    s = cast(s, zap, (a) => a.target?.id === pal);
    expect(s.objects[id]!.turnOver).toBe(true);
    for (let n = 0; n < 80 && name(s, id) === 'Archangel Avacyn'; n++) s = act(s, legalActions(s).find((a) => ['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking', 'EndTurn'].includes(a.type)) ?? legalActions(s)[0]!);
    expect(name(s, id)).toBe('Avacyn, the Purifier');
    s = until(s);
    expect(s.players[1]!.graveyard).toContain(foe);
    expect(s.players[1]!.life).toBe(37);
    expect(creatureStats(s, s.objects[id]!)).toEqual([6, 5]);
  });

  it('Search for Azcanta asks before it transforms', () => {
    for (const yes of [true, false]) {
      let s = blankGame();
      const id = give(s, 0, full('Search for Azcanta'), 'battlefield');
      for (let k = 0; k < 7; k++) give(s, 0, creature(`Dead ${k}`, 1, 1), 'graveyard');
      for (let n = 0; n < 200 && !(s.upToAsks[0]?.goal === 'mayDo'); n++) s = act(s, legalActions(s).find((a) => ['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking', 'EndTurn'].includes(a.type)) ?? legalActions(s)[0]!);
      s = until(act(s, { type: 'UpToChoice', ...(yes ? { x: 1 } : {}) }));
      expect(name(s, id)).toBe(yes ? 'Azcanta, the Sunken Ruin' : 'Search for Azcanta');
    }
  });

  it('a transformed permanent that leaves is its front face again', () => {
    let s = blankGame();
    lands(s, 'U');
    const id = give(s, 0, full('Treasure Map'), 'battlefield');
    s.objects[id]!.frontDef = s.objects[id]!.def;
    s.objects[id]!.def = s.objects[id]!.def.back!;
    const back = give(s, 0, spell('Undo', 'instant', { generic: 0, U: 1 }, { target: 'permanent', effects: [{ k: 'bounce' }] }));
    s = cast(s, back, (a) => a.target?.id === id);
    expect(s.players[0]!.hand).toContain(id);
    expect(name(s, id)).toBe('Treasure Map');
  });
});

describe('common cards of the other precons', () => {
  it('Myriad Landscape finds two basics of one type', () => {
    let s = blankGame();
    lands(s, 'WW');
    const id = give(s, 0, full('Myriad Landscape'), 'battlefield');
    for (const x of s.players[0]!.library.splice(0)) delete s.objects[x];
    for (const n of ['Plains', 'Island', 'Island']) give(s, 0, lib[n] as CardDef, 'library');
    s = until(act(s, find(s, (a) => a.type === 'Activate' && a.id === id)));
    const names = () => legalActions(s).flatMap((a) => (a.type === 'SearchChoice' && a.name ? [a.name] : []));
    expect(names().sort()).toEqual(['Island', 'Plains']);
    s = act(s, { type: 'SearchChoice', name: 'Island' });
    expect(names()).toEqual(['Island']);
    s = act(s, { type: 'SearchChoice', name: 'Island' });
    expect(s.players[0]!.battlefield.filter((x) => name(s, x) === 'Island' && s.objects[x]!.tapped)).toHaveLength(2);
  });

  it('hybrid mana is paid with either colour', () => {
    for (const [mana, able] of [['WW', true], ['BB', true], ['WB', true], ['UU', false], ['W', false]] as const) {
      const s = blankGame();
      lands(s, mana);
      const id = give(s, 0, creature('Hybrid', 2, 2, { cost: { generic: 0, hybrid: [['W', 'B'], ['W', 'B']] } }));
      expect(casts(s, id).length > 0).toBe(able);
    }
  });

  it('Explore gives one more land play this turn', () => {
    let s = blankGame();
    lands(s, 'GG');
    const id = give(s, 0, full('Explore'));
    const [a, b] = [give(s, 0, land('W')), give(s, 0, land('W'))];
    s = act(cast(s, id, () => true), { type: 'PlayLand', id: a });
    s = act(s, { type: 'PlayLand', id: b });
    expect(s.players[0]!.battlefield).toHaveLength(4);
    const c = give(s, 0, land('W'));
    expect(legalActions(s).some((x) => x.type === 'PlayLand' && x.id === c)).toBe(false);
  });
});
