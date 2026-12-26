import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { applyAction, creatureStats, legalActions, xActions, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const artifact = (name: string): CardDef => ({ id: name, name, type: 'artifact', cost: { generic: 2 }, power: 0, toughness: 0 });
const castIt = (s: GameState, id: number) => act(s, find(s, (a) => a.type === 'Cast' && a.id === id));
/** Pass priority until the Duplicant trigger asks for its target. */
function toTargetAsk(s: GameState): GameState {
  for (let i = 0; i < 20 && !s.targetAsks.length; i++) s = act(s, { type: 'PassPriority' });
  expect(s.targetAsks).toHaveLength(1);
  return s;
}

describe('Duplicant', () => {
  it('copies a creature whose power and toughness come from its rules text, and shows the card under it', () => {
    let s = blankGame();
    const soulless = give(s, 1, card('Soulless One'), 'battlefield');
    give(s, 1, card('Soulless One'), 'graveyard'); // a Zombie card in a graveyard
    give(s, 1, creature('Zombie', 2, 2, { typeLine: 'Creature — Zombie' }), 'battlefield');
    give(s, 1, creature('Zombie', 2, 2, { typeLine: 'Creature — Zombie' }), 'battlefield');
    const dup = give(s, 0, card('Duplicant'), 'hand');
    giveLands(s, 0, Array(6).fill('C'));
    s = toTargetAsk(castIt(s, dup));
    s = resolveAll(act(s, { type: 'ChooseTarget', item: s.targetAsks[0]!, target: { t: 'object', id: soulless } }));
    expect(s.players[1]!.exile).toContain(soulless);
    expect(s.players[0]!.battlefield).toContain(dup);
    // Soulless One is now in exile; Duplicant is a Zombie too now: three Zombies on the battlefield plus one Zombie card in a graveyard.
    expect(s.objects[dup]!.def.typeLine).toContain('Zombie');
    expect(creatureStats(s, s.objects[dup]!)).toEqual([4, 4]);
    expect(s.objects[soulless]!.imprintedOn).toBe(dup);
  });

  it('the imprinted card stays in its owner’s exile when Duplicant leaves', () => {
    let s = blankGame();
    const foe = give(s, 1, creature('Foe', 5, 5), 'battlefield');
    const dup = give(s, 0, card('Duplicant'), 'hand');
    giveLands(s, 0, Array(6).fill('C'));
    s = toTargetAsk(castIt(s, dup));
    s = resolveAll(act(s, { type: 'ChooseTarget', item: s.targetAsks[0]!, target: { t: 'object', id: foe } }));
    expect(creatureStats(s, s.objects[dup]!)).toEqual([5, 5]);
    const kill = give(s, 0, { id: 'Kill', name: 'Kill', type: 'instant', cost: { generic: 0 }, power: 0, toughness: 0, spell: { target: 'creature', effects: [{ k: 'destroy' }] } }, 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && a.target?.t === 'object' && a.target.id === dup)));
    expect(s.players[0]!.graveyard).toContain(dup);
    expect(s.players[1]!.exile).toContain(foe);
    expect(s.objects[foe]!.imprintedOn).toBeUndefined();
  });

  it('"you may": the player can choose no target, and the engine declines rather than exile its own creature', () => {
    let s = blankGame();
    const foe = give(s, 1, creature('Foe', 5, 5), 'battlefield');
    const dup = give(s, 0, card('Duplicant'), 'hand');
    giveLands(s, 0, Array(6).fill('C'));
    s = toTargetAsk(castIt(s, dup));
    const legal = legalActions(s);
    expect(legal[0]).toMatchObject({ type: 'ChooseTarget', target: { t: 'object', id: foe } });
    expect(legal.at(-1)).toEqual({ type: 'DeclineTarget', item: s.targetAsks[0] });
    s = resolveAll(act(s, legal.at(-1)!));
    expect(s.players[1]!.battlefield).toContain(foe);
    expect(creatureStats(s, s.objects[dup]!)).toEqual([2, 4]);

    let t = blankGame();
    const mine = give(t, 0, creature('Mine', 3, 3), 'battlefield');
    const dup2 = give(t, 0, card('Duplicant'), 'hand');
    giveLands(t, 0, Array(6).fill('C'));
    t = toTargetAsk(castIt(t, dup2));
    expect(legalActions(t)[0]).toEqual({ type: 'DeclineTarget', item: t.targetAsks[0] });
    t = resolveAll(t);
    expect(t.players[0]!.battlefield).toContain(mine);
  });
});

describe('Thirst for Knowledge', () => {
  it('the player discards one artifact, or any two cards', () => {
    const setup = () => {
      const s = blankGame();
      const tfk = give(s, 0, card('Thirst for Knowledge'), 'hand');
      const art = give(s, 0, artifact('Gear'), 'hand');
      const a = give(s, 0, creature('A', 1, 1), 'hand');
      const b = give(s, 0, creature('B', 1, 1), 'hand');
      giveLands(s, 0, ['U', 'U', 'U']);
      return { s: resolveAll(castIt(s, tfk)), art, a, b };
    };
    let { s, art, a, b } = setup();
    expect(s.discards).toMatchObject([{ player: 0, n: 2, artifactEnds: true }]);
    expect(legalActions(s)[0]).toEqual({ type: 'Discard', id: art }); // the engine's pick: the cheap artifact alone
    s = act(s, { type: 'Discard', id: art });
    expect(s.discards).toEqual([]);
    expect(s.players[0]!.graveyard).toContain(art);

    ({ s, art, a, b } = setup());
    s = act(s, { type: 'Discard', id: a });
    expect(s.discards).toHaveLength(1);
    s = act(s, { type: 'Discard', id: b });
    expect(s.discards).toEqual([]);
    expect(s.players[0]!.hand).toContain(art);
  });
});

describe('choosing X', () => {
  it('legal actions offer the largest X; xActions adds every smaller X down to 0 (107.3a)', () => {
    let s = blankGame();
    const pft = give(s, 0, card('Pull from Tomorrow'), 'hand');
    giveLands(s, 0, ['U', 'U', 'U', 'U', 'U']);
    const casts = legalActions(s).filter((a): a is Extract<Action, { type: 'Cast' }> => a.type === 'Cast' && a.id === pft);
    expect(casts.map((a) => a.x)).toEqual([3]);
    expect(xActions(s, 0).map((a) => (a as Extract<Action, { type: 'Cast' }>).x)).toEqual([0, 1, 2]);
    const hand = s.players[0]!.hand.length - 1;
    s = resolveAll(applyAction(s, { type: 'Cast', id: pft, x: 1 }));
    expect(s.players[0]!.hand.length).toBe(hand + 1 - 1); // drew 1, discarded 1
    expect(s.players[0]!.battlefield.filter((id) => !s.objects[id]!.tapped)).toHaveLength(2);
    expect(() => applyAction(blankGame(), { type: 'Cast', id: pft, x: 1 })).toThrow();
  });
});
