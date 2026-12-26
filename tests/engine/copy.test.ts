import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { copyClash, legalActions, type Action, type CardDef, type Color, type GameState } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands } from '../helpers/scenario';

// Copies and the legend rule. Rule 707.2: a copy has the name and the supertypes (legendary) of what it copies, except where the
// copying card says otherwise. Rule 704.5j: a player with two or more legendary permanents of one name keeps one of them.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => lib[name]!;
const big = (legendary: boolean): CardDef => creature('Big Dragon', 5, 5, { cost: { generic: 4 }, legendary, typeLine: `${legendary ? 'Legendary ' : ''}Artifact Creature — Dragon` });
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
type Where = 'mine' | 'theirs';

function setup(legendary: boolean, where: Where) {
  const s = blankGame();
  giveLands(s, 0, (['W', 'U', 'B', 'R', 'G'] as Color[]).flatMap((c) => [c, c, c, c]));
  const model = give(s, where === 'mine' ? 0 : 1, big(legendary), 'battlefield', { ready: true });
  return { s, model };
}
/** Plays on, copying the model wherever that is asked, until the legend rule asks or nothing is left to happen. */
function settle(s: GameState, model: number, until = 'main1'): GameState {
  for (let n = 0; n < 60; n++) {
    const u = s.upToAsks[0];
    if (u?.what === 'legend') return s;
    const legal = legalActions(s);
    const on = (a: Action) => (a.type === 'UpToChoice' && a.id === model) || (a.type === 'ChooseTarget' && a.target?.t === 'object' && a.target.id === model);
    if (u || s.targetAsks.length) s = act(s, legal.find(on) ?? legal[0]!);
    else if (s.stack.length || (until === 'combat' && s.step === 'main1')) s = act(s, legal.find((a) => PASSES.has(a.type)) ?? legal[0]!);
    else return s;
  }
  throw new Error('never settled');
}
function castCopy(name: string, legendary: boolean, where: Where) {
  const { s, model } = setup(legendary, where);
  const id = give(s, 0, card(name));
  const s2 = act(s, find(s, (a) => a.type === 'Cast' && a.id === id && (a.target?.t !== 'object' || a.target.id === model)));
  return { s: settle(s2, model), model, id };
}
const dragons = (s: GameState, seat = 0) => s.players[seat]!.battlefield.filter((id) => s.objects[id]!.def.name === 'Big Dragon');

describe('copying a legendary creature you control', () => {
  it.each(['Altered Ego', 'Deceptive Frostkite', 'Cursed Mirror', 'Sculpting Steel', 'Rite of Replication', 'Will of the Temur', 'Twinflame'])('%s: you decide which of the two stays', (name) => {
    const { s, model } = castCopy(name, true, 'mine');
    const ask = s.upToAsks[0]!;
    expect(ask).toMatchObject({ player: 0, what: 'legend', sourceName: 'Big Dragon' });
    expect(ask.candidates).toHaveLength(2);
    const copy = ask.candidates.find((id) => id !== model)!;
    for (const keep of [model, copy]) {
      const after = act(s, { type: 'UpToChoice', id: keep });
      expect(dragons(after)).toEqual([keep]);
      expect(after.upToAsks.filter((a) => a.what === 'legend')).toEqual([]);
    }
  });
});

describe('copies that stay beside a legendary creature you control', () => {
  it('Chameleon keeps its own name', () => {
    const { s, id } = castCopy('Chameleon, Master of Disguise', true, 'mine');
    expect(s.upToAsks).toEqual([]);
    expect(s.objects[id]!.def).toMatchObject({ name: 'Chameleon, Master of Disguise', legendary: true, power: 5 });
    expect(dragons(s)).toHaveLength(1);
  });

  it.each(['Spark Double', 'Colossal Clone Master', 'Quantum Misalignment'])("%s: the copy isn't legendary", (name) => {
    const { s } = castCopy(name, true, 'mine');
    expect(s.upToAsks).toEqual([]);
    expect(dragons(s)).toHaveLength(2);
    expect(dragons(s).filter((id) => s.objects[id]!.def.legendary)).toHaveLength(1);
  });
});

describe('copies with nothing to clash with', () => {
  it.each(['Altered Ego', 'Cursed Mirror', 'Rite of Replication', 'Will of the Temur'])("%s: a copy of an opponent's legendary creature stays, and so does theirs", (name) => {
    const { s } = castCopy(name, true, 'theirs');
    expect(s.upToAsks).toEqual([]);
    expect(dragons(s, 0)).toHaveLength(1);
    expect(dragons(s, 1)).toHaveLength(1);
  });

  it.each(['Altered Ego', 'Deceptive Frostkite', 'Cursed Mirror', 'Sculpting Steel', 'Rite of Replication', 'Twinflame'])('%s: a copy of a nonlegendary creature stays', (name) => {
    const { s } = castCopy(name, false, 'mine');
    expect(s.upToAsks).toEqual([]);
    expect(dragons(s)).toHaveLength(2);
  });
});

describe('what is copied', () => {
  it.each([true, false])('Gogo keeps only its name: legendary %s like the creature it copies', (legendary) => {
    const { s, model } = setup(legendary, 'mine');
    const gogo = give(s, 0, card('Gogo, Mysterious Mime'), 'battlefield', { ready: true });
    const after = settle(s, model, 'combat');
    expect(after.upToAsks).toEqual([]);
    expect(after.objects[gogo]!.def).toMatchObject({ name: 'Gogo, Mysterious Mime', power: 5 });
    expect(!!after.objects[gogo]!.def.legendary).toBe(legendary);
    expect(dragons(after)).toHaveLength(1);
  });

  it('a face-down creature is copied as a 2/2 with no name or abilities', () => {
    let s = blankGame();
    giveLands(s, 0, (['U', 'R', 'U', 'R', 'U', 'R', 'U', 'R', 'U', 'U'] as Color[]));
    const akroma = give(s, 0, card('Akroma, Angel of Fury'));
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === akroma && !!a.morph)), akroma);
    const rite = give(s, 0, card('Rite of Replication'));
    s = settle(act(s, find(s, (a) => a.type === 'Cast' && a.id === rite && a.target?.t === 'object' && a.target.id === akroma)), akroma);
    const token = s.players[0]!.battlefield.map((id) => s.objects[id]!).find((o) => o.isToken)!;
    expect(token.def).toMatchObject({ name: 'Face-down creature', power: 2, toughness: 2 });
    expect(token.def.legendary).toBeFalsy();
    expect(token.def.activated).toBeUndefined();
    expect(token.def.keywords).toBeUndefined();
  });
});

describe('copyClash: the warning before you copy', () => {
  it('is true only for a legendary permanent whose name you would have twice', () => {
    const { s, model } = setup(true, 'mine');
    const plain = give(s, 0, creature('Grunt', 1, 1), 'battlefield');
    const theirs = give(s, 1, creature('Other Legend', 3, 3, { legendary: true }), 'battlefield');
    const source = give(s, 0, card('Altered Ego'), 'battlefield');
    const ask = { player: 0, source };
    expect([model, plain, theirs].map((id) => copyClash(s, ask, id))).toEqual([true, false, false]);
    expect(copyClash(s, { ...ask, copyMods: { nonLegendary: true } }, model)).toBe(false);
    expect(copyClash(s, { ...ask, copyMods: { name: 'Chameleon' } }, model)).toBe(false);
    give(s, 0, card('Council of Reeds'), 'battlefield');
    expect(copyClash(s, ask, model)).toBe(false);
  });
});
