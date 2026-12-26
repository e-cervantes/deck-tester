import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { legalActions, type CardDef, type GameState } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

// "You may reselect which player or permanent target attacking creature is attacking" (claude-todo.md item 23).
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const walker: CardDef = { ...creature('Walker', 0, 0), type: 'planeswalker', typeLine: 'Legendary Planeswalker — Test', loyalty: 5 };
const open = (s: GameState) => s.upToAsks.length || s.targetAsks.length;
const until = (s: GameState) => {
  for (let n = 0; n < 60 && s.stack.length && !open(s); n++) s = act(s, { type: 'PassPriority' });
  return s;
};
const pick = (s: GameState, target: number, pw?: number) => {
  const x = s.upToAsks[0]!.attack!.to.findIndex((o) => o.target === target && o.pw === pw);
  expect(x).toBeGreaterThanOrEqual(0);
  return act(s, { type: 'UpToChoice', x });
};
const attacker = (s: GameState, id: number) => s.combat!.attackers.find((a) => a.id === id)!;

/** Seat 0 attacks seat 1 with creatures, then `who` casts the flash card. Seat 2 has a planeswalker and seat 3 is at 10 life. */
function flash(name: string, who: number, n = 1, hexproof = false) {
  let s = blankGame();
  const bears = Array.from({ length: n }, (_, k) => give(s, 0, creature(`Bear ${k}`, 2 + k, 2, hexproof ? { keywords: ['hexproof'] } : {}), 'battlefield'));
  const pw = give(s, 2, walker, 'battlefield');
  s.objects[pw]!.loyalty = 5;
  s.players[3]!.life = 10;
  const id = give(s, who, card(name), 'hand');
  giveLands(s, who, ['W', 'U', 'U', 'U', 'U']);
  s = act(s, { type: 'PassMain' });
  for (const b of bears) s = act(s, { type: 'Attack', id: b, target: 1 });
  s = act(s, { type: 'DoneAttacking' });
  while (s.decider !== who) s = act(s, { type: 'PassPriority' });
  s = until(act(s, find(s, (a) => a.type === 'Cast' && a.id === id)));
  return { s, bears, pw };
}

describe('reselecting what a creature attacks', () => {
  for (const name of ['Misleading Signpost', 'Portal Mage']) {
    it(`${name}: the defender sends an opponent's attacker at a planeswalker`, () => {
      let { s, bears, pw } = flash(name, 1);
      const ask = s.upToAsks[0]!;
      expect(ask).toMatchObject({ player: 1, what: 'name', goal: 'redirect' });
      // What it attacks now, then everyone but its controller, and their planeswalkers.
      expect(ask.attack).toEqual({ id: bears[0], to: [{ target: 1 }, { target: 2 }, { target: 2, pw }, { target: 3 }] });
      // The engine's pick comes first: the lowest life.
      expect(legalActions(s)[0]).toEqual({ type: 'UpToChoice', x: 3 });
      s = pick(s, 2, pw);
      expect(attacker(s, bears[0]!)).toMatchObject({ target: 2, pw });
      s = resolveAll(s);
      for (let k = 0; k < 40 && s.combat; k++) s = act(s, s.combat.pendingDefenders.length ? { type: 'DoneBlocking' } : { type: 'PassPriority' });
      expect(s.objects[pw]!.loyalty).toBe(3);
      expect(s.players.map((p) => p.life)).toEqual([40, 40, 40, 10]);
    });
  }

  it('may leave the attack as it is', () => {
    let { s, bears } = flash('Portal Mage', 1);
    s = act(s, { type: 'UpToChoice', x: 0 });
    expect(attacker(s, bears[0]!)).toMatchObject({ target: 1 });
    expect(s.upToAsks).toEqual([]);
  });

  it('works on your own attacker, but not on an opponent\'s with hexproof', () => {
    let { s, bears } = flash('Portal Mage', 0);
    s = pick(s, 2);
    expect(attacker(s, bears[0]!).target).toBe(2);
    const other = flash('Portal Mage', 1, 1, true).s;
    expect(open(other)).toBeFalsy();
    expect(attacker(other, other.combat!.attackers[0]!.id).target).toBe(1);
  });

  it('Portal Mage lets you choose the target among several attackers', () => {
    let { s, bears } = flash('Portal Mage', 1, 2);
    expect(s.targetAsks).toHaveLength(1);
    expect(legalActions(s)[0]).toMatchObject({ target: { id: bears[1] } });
    s = until(act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === bears[0])));
    s = pick(s, 3);
    expect(s.combat!.attackers.map((a) => a.target)).toEqual([3, 1]);
  });

  it('Tuvok asks for each chosen creature on its own', () => {
    let { s, bears, pw } = flash('Tuvok, Chief Tactical Officer', 1, 2);
    expect(s.upToAsks[0]!.what).toBe('reselect');
    for (const id of bears) s = act(s, { type: 'UpToChoice', id });
    s = until(s);
    expect(s.upToAsks.map((a) => a.attack!.id)).toEqual(bears);
    s = pick(s, 3);
    s = pick(s, 2, pw);
    expect(attacker(s, bears[0]!)).toMatchObject({ target: 3 });
    expect(attacker(s, bears[1]!)).toMatchObject({ target: 2, pw });
    expect(s.upToAsks).toEqual([]);
  });

  it('does not trigger outside the declare attackers step', () => {
    let s = blankGame();
    const id = give(s, 0, card('Portal Mage'), 'hand');
    giveLands(s, 0, ['U', 'U', 'U']);
    s = until(act(s, find(s, (a) => a.type === 'Cast' && a.id === id)));
    expect(s.players[0]!.battlefield).toContain(id);
    expect(open(s)).toBeFalsy();
    expect(s.stack).toEqual([]);
  });
});
