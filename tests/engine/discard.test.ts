import { describe, expect, it } from 'vitest';
import { legalActions } from '../../src/engine';
import { act, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

describe('choosing discards', () => {
  it('discarding to hand size lets the player choose, then the turn ends', () => {
    let s = blankGame();
    const hand = Array.from({ length: 9 }, (_, i) => give(s, 0, creature(`Card ${i}`, 1, 1), 'hand'));
    s.step = 'main2';
    s = act(s, { type: 'PassMain' });
    // Still seat 0's turn until two cards are chosen.
    expect(s.active).toBe(0);
    expect(s.discards).toEqual([{ player: 0, n: 2, endTurn: true }]);
    const legal = legalActions(s);
    expect(legal.every((a) => a.type === 'Discard')).toBe(true);
    expect(legal).toHaveLength(9);
    s = act(s, { type: 'Discard', id: hand[0]! });
    expect(s.active).toBe(0);
    s = act(s, { type: 'Discard', id: hand[4]! });
    expect(s.players[0]!.graveyard).toEqual([hand[0], hand[4]]);
    expect(s.players[0]!.hand).toHaveLength(7);
    expect(s.discards).toEqual([]);
    expect(s.active).toBe(1);
  });

  it('a discard effect waits for the choice, and a rummage draws only afterwards', () => {
    let s = blankGame();
    giveLands(s, 0, ['R']);
    const keep = give(s, 0, creature('Keep', 1, 1), 'hand');
    const toss = give(s, 0, creature('Toss', 1, 1), 'hand');
    const sp = give(s, 0, spell('Rummage', 'sorcery', { generic: 0, R: 1 }, { effects: [{ k: 'rummage', n: 2 }] }), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === sp)));
    expect(s.discards).toEqual([{ player: 0, n: 1, draw: 2 }]);
    expect(s.players[0]!.hand).toEqual([keep, toss]);
    s = act(s, { type: 'Discard', id: toss });
    expect(s.players[0]!.graveyard).toContain(toss);
    expect(s.players[0]!.hand).toHaveLength(3);
    expect(s.players[0]!.hand[0]).toBe(keep);
  });

  it('with no real choice the cards are discarded at once', () => {
    let s = blankGame();
    giveLands(s, 0, ['B']);
    const only = give(s, 1, creature('Only', 1, 1), 'hand');
    const sp = give(s, 0, spell('Mind Rot', 'sorcery', { generic: 0, B: 1 }, { target: 'player', effects: [{ k: 'discard', n: 2, who: 'target' }] }), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === sp && a.target?.t === 'player' && a.target.id === 1)));
    expect(s.discards).toEqual([]);
    expect(s.players[1]!.graveyard).toEqual([only]);
  });
});

describe('choosing the mode of a "choose one" trigger', () => {
  it('the controller picks the mode as the trigger goes on the stack', () => {
    let s = blankGame();
    const options = [[{ k: 'gain', n: 3 }], [{ k: 'draw', n: 1 }]] as never;
    const g = give(s, 0, creature('Garg', 6, 6, { triggers: [{ on: 'attacks', effects: [{ k: 'pickOne', options }] }] }), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: g, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(s.modeAsks).toHaveLength(1);
    expect(s.decider).toBe(0);
    const legal = legalActions(s);
    expect(legal.map((a) => a.type === 'ChooseMode' && a.mode)).toEqual([1, 0]); // the engine would draw (small hand)
    s = act(s, { type: 'ChooseMode', item: s.stack[0]!.id, mode: 0 });
    expect(s.modeAsks).toEqual([]);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(43);
    expect(s.players[0]!.hand).toHaveLength(0);
  });
});
